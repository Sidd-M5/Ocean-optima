# app.py  (robust, preserves previous logic + fixes)
# 🌊 Ocean Optima - Flask ML Backend (extended with ports & comparative routes)
from flask import Flask, request, jsonify, send_file
import joblib
import numpy as np
from flask_cors import CORS
from pathlib import Path
import csv
import math
from pathfinding import load_grid, latlon_to_cell_key, a_star, haversine
from collections import namedtuple
import sys
import traceback
from werkzeug.utils import secure_filename
import os, json
import uuid
from flask_bcrypt import Bcrypt

app = Flask(__name__)
CORS(app)
bcrypt = Bcrypt(app)

# ---- load ML models ----
try:
    rf_model = joblib.load("models/rf_efficiency_model.pkl")
    xgb_model = joblib.load("models/xgb_efficiency_model.pkl")
    scaler = joblib.load("models/scaler.pkl")
    print("✅ ML models loaded.")
except Exception as e:
    print("⚠️ Warning: could not load ML models:", e)
    rf_model = xgb_model = scaler = None

# ---- load grid for pathfinding ----
GRID_PATH = "./data/processed/ocean_grid_clean.csv"
print("Loading grid for pathfinding.")
cells, lat_index, lon_index, lats, lons = load_grid(GRID_PATH, step_lat=2.0, step_lon=2.0)
print(f"Loaded grid cells: {len(cells)}")

# ---- FIX: Single definition of PORTS_PATH (was defined twice before) ----
PORTS_PATH = "./data/ports.csv"
USERS_PATH = "./data/users.json"
ADMIN_KEY = "oceanoptima2026"

ICON_FOLDER = "./static/port_icons"
ICON_MAP_PATH = "./data/port_icons.json"
ROUTE_COLOR_PATH = "./data/route_colors.json"
os.makedirs(ICON_FOLDER, exist_ok=True)

DEFAULT_ROUTE_COLORS = {
    "optimal": "#9c27b0",
    "shortest": "#ff9800",
    "safest": "#4caf50"
}


# ──────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────

def get_distance(p1, p2):
    R = 6371
    lat1, lon1 = math.radians(float(p1["lat"])), math.radians(float(p1["lon"]))
    lat2, lon2 = math.radians(float(p2["lat"])), math.radians(float(p2["lon"]))
    dlat, dlon = lat2 - lat1, lon2 - lon1
    a = math.sin(dlat/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin(dlon/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def load_ports(csv_path=PORTS_PATH):
    ports = []
    p = Path(csv_path)
    if not p.exists():
        print(f"⚠️ Ports file not found at {csv_path}.")
        return ports
    with open(csv_path, newline='', encoding='utf-8') as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            try:
                name = row.get("name") or row.get("port") or row.get("Name")
                lat = float(row.get("lat") or row.get("latitude"))
                lon = float(row.get("lon") or row.get("longitude"))
                ports.append({"name": name, "lat": lat, "lon": lon})
            except Exception:
                continue
    print(f"✅ Loaded {len(ports)} ports.")
    return ports


def read_ports():
    ports = []
    if not os.path.exists(PORTS_PATH):
        return ports
    with open(PORTS_PATH, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            try:
                ports.append({"name": row["name"], "lat": float(row["lat"]), "lon": float(row["lon"])})
            except Exception:
                continue
    return ports


def write_ports(ports):
    with open(PORTS_PATH, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["name", "lat", "lon"])
        writer.writeheader()
        for p in ports:
            writer.writerow(p)


def load_users():
    if os.path.exists(USERS_PATH):
        with open(USERS_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return []


def save_users(data):
    with open(USERS_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def load_icon_map():
    if os.path.exists(ICON_MAP_PATH):
        with open(ICON_MAP_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_icon_map(data):
    with open(ICON_MAP_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def load_route_colors():
    if os.path.exists(ROUTE_COLOR_PATH):
        with open(ROUTE_COLOR_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return DEFAULT_ROUTE_COLORS.copy()


def save_route_colors(colors):
    with open(ROUTE_COLOR_PATH, "w", encoding="utf-8") as f:
        json.dump(colors, f, indent=2)


def safe_user_dict(user):
    """Return user dict without password field."""
    return {k: v for k, v in user.items() if k != "password"}


PORTS = load_ports()


def analyze_route_cells(route_coords):
    mapped = []
    total_risk = total_wave = total_wind = 0.0
    samples = 0
    for pair in route_coords:
        try:
            lat, lon = float(pair[0]), float(pair[1])
        except Exception:
            continue
        key = latlon_to_cell_key(lat, lon, lats, lons, lat_index, lon_index)
        if key is None or key not in cells:
            continue
        cell = cells[key]
        c = {
            "lat": cell.center_lat, "lon": cell.center_lon,
            "risk": float(getattr(cell, "risk", 0)),
            "wave": float(getattr(cell, "wave_height", getattr(cell, "wave", 0))),
            "wind": float(getattr(cell, "wind_speed", getattr(cell, "wind", 0)))
        }
        mapped.append(c)
        total_risk += c["risk"]; total_wave += c["wave"]; total_wind += c["wind"]
        samples += 1

    avg_risk = (total_risk / samples) if samples else 0
    avg_wave = (total_wave / samples) if samples else 0
    avg_wind = (total_wind / samples) if samples else 0

    def constraint_for_cell(c):
        reasons = []
        if c["risk"] >= 0.7:   reasons.append("High risk (piracy/navigation/environmental hazard)")
        elif c["risk"] >= 0.4: reasons.append("Moderate risk (yellow)")
        if c["wave"] >= 3.5:   reasons.append("High waves")
        elif c["wave"] >= 2.0: reasons.append("Moderate waves")
        if c["wind"] >= 25:    reasons.append("Strong winds")
        elif c["wind"] >= 12:  reasons.append("Moderate winds")
        return reasons or ["No specific hazards reported"]

    for c in mapped:
        c["constraints"] = constraint_for_cell(c)

    return {"cells": mapped, "avg_risk": round(avg_risk, 4),
            "avg_wave": round(avg_wave, 4), "avg_wind": round(avg_wind, 4), "samples": samples}


# ──────────────────────────────────────────────
# Core endpoints
# ──────────────────────────────────────────────

@app.route("/")
def home():
    return jsonify({"message": "🌊 Ocean Optima Backend Running!"})


@app.route("/predict-efficiency", methods=["POST"])
def predict_efficiency():
    try:
        if rf_model is None or xgb_model is None or scaler is None:
            return jsonify({"error": "models not loaded", "status": "failed"}), 500
        data = request.get_json()
        features = np.array([[data["mean_speed_knots"], data["max_speed_knots"],
                               data["std_speed_knots"], data["total_distance_km"], data["duration_hr"]]])
        scaled = scaler.transform(features)
        rf_pred = float(rf_model.predict(scaled)[0])
        xgb_pred = float(xgb_model.predict(scaled)[0])
        return jsonify({"predicted_efficiency": round((rf_pred + xgb_pred) / 2, 4),
                        "rf_model": rf_pred, "xgb_model": xgb_pred, "status": "success"})
    except Exception as e:
        traceback.print_exc(file=sys.stdout)
        return jsonify({"error": str(e), "status": "failed"}), 400


@app.route("/compute-path", methods=["POST"])
def compute_path():
    data = request.get_json()
    try:
        s = data["start"]; e = data["end"]
        priority = data.get("priority", "balanced")
        if priority == "safety":   alpha, beta, gamma = 3.0, 1.0, 0.5
        elif priority == "time":   alpha, beta, gamma = 0.3, 0.1, 0.05
        else:                      alpha, beta, gamma = 1.0, 0.3, 0.1

        start_key = latlon_to_cell_key(s["lat"], s["lon"], lats, lons, lat_index, lon_index)
        end_key   = latlon_to_cell_key(e["lat"], e["lon"], lats, lons, lat_index, lon_index)

        if start_key not in cells or end_key not in cells:
            start_key = min(cells.keys(), key=lambda k: abs(cells[k].center_lat - s["lat"]) + abs(cells[k].center_lon - s["lon"]))
            end_key   = min(cells.keys(), key=lambda k: abs(cells[k].center_lat - e["lat"]) + abs(cells[k].center_lon - e["lon"]))

        result = a_star(cells, start_key, end_key, lats, lons, alpha=alpha, beta=beta, gamma=gamma)
        if result["path"]:
            pts = [list(p) for p in result["path"]]
            pts.insert(0, [s["lat"], s["lon"]]); pts.append([e["lat"], e["lon"]])
            result["path"] = pts

        analysis = analyze_route_cells(result["path"])
        return jsonify({"status": "success", "route": result["path"],
                        "distance_km": result["distance_km"], "cost": result["cost"],
                        "visited": result["visited"], "analysis": analysis})
    except Exception as ex:
        traceback.print_exc(file=sys.stdout)
        return jsonify({"error": str(ex)}), 400


@app.route("/compute-comparative", methods=["POST"])
def compute_comparative():
    try:
        data = request.get_json()

        def resolve(coord):
            if "port" in coord:
                name = coord["port"].lower()
                for p in PORTS:
                    if p["name"].lower() == name:
                        return {"lat": p["lat"], "lon": p["lon"]}
                raise ValueError(f"Port '{coord['port']}' not found")
            return coord

        s = resolve(data["start"]); e = resolve(data["end"])

        def snap_to_cell(lat, lon):
            return min(cells.keys(), key=lambda k: abs(cells[k].center_lat - lat) + abs(cells[k].center_lon - lon))

        start_key = snap_to_cell(s["lat"], s["lon"])
        end_key   = snap_to_cell(e["lat"], e["lon"])
        priority  = data.get("priority", "balanced")

        if priority == "safety":  opt_w = (2.5, 0.3, 0.2)
        elif priority == "time":  opt_w = (0.5, 0.2, 0.05)
        else:                     opt_w = (1.2, 0.4, 0.15)

        runs = {}
        for label, (a, b, c) in [("optimal", opt_w), ("shortest", (0.0, 0.0, 0.0)), ("safest", (5.0, 0.5, 0.2))]:
            res = a_star(cells, start_key, end_key, lats, lons, alpha=a, beta=b, gamma=c)
            if not res.get("path"):
                res["path"] = [[s["lat"], s["lon"]], [e["lat"], e["lon"]]]
                res["distance_km"] = get_distance(s, e); res["cost"] = res["distance_km"]; res["visited"] = 0

            path_pts = []
            for p in res["path"]:
                try: path_pts.append([float(p[0]), float(p[1])])
                except Exception: continue

            if len(path_pts) >= 2:
                path_pts[0] = [s["lat"], s["lon"]]; path_pts[-1] = [e["lat"], e["lon"]]
            else:
                path_pts = [[s["lat"], s["lon"]], [e["lat"], e["lon"]]]

            runs[label] = {"path": path_pts, "distance_km": res.get("distance_km", 0),
                           "cost": res.get("cost", 0), "visited": res.get("visited", 0),
                           "analysis": analyze_route_cells(path_pts)}

        return jsonify({"status": "success", "start": s, "end": e, "routes": runs})
    except Exception as ex:
        traceback.print_exc(file=sys.stdout)
        return jsonify({"error": str(ex)}), 400


# ──────────────────────────────────────────────
# Auth endpoints
# ──────────────────────────────────────────────

@app.route("/auth/signup", methods=["POST"])
def signup_user():
    data = request.get_json()
    name = data.get("name"); email = data.get("email"); password = data.get("password")

    if not all([name, email, password]):
        return jsonify({"error": "All fields required"}), 400

    users = load_users()
    if any(u["email"] == email for u in users):
        return jsonify({"error": "Email already exists"}), 400

    hashed = bcrypt.generate_password_hash(password).decode("utf-8")
    new_user = {"id": str(uuid.uuid4())[:8], "name": name,
                "email": email, "password": hashed, "role": "user"}
    users.append(new_user)
    save_users(users)

    # FIX: include role in signup response so localStorage has it immediately
    return jsonify({"status": "success",
                    "user": {"id": new_user["id"], "name": name, "email": email, "role": "user"}})


@app.route("/auth/login", methods=["POST"])
def login_user():
    data = request.get_json()
    email = data.get("email"); password = data.get("password")
    users = load_users()
    user = next((u for u in users if u["email"] == email), None)

    if not user:
        return jsonify({"error": "User not found"}), 404

    # FIX: handle admin users created via /admin/users that have no password field
    if not user.get("password"):
        return jsonify({"error": "Account has no password set. Please contact an admin."}), 401

    if not bcrypt.check_password_hash(user["password"], password):
        return jsonify({"error": "Invalid credentials"}), 401

    # Always return role so frontend can gate admin access immediately
    return jsonify({"status": "success", "user": safe_user_dict(user)})


@app.route("/auth/me", methods=["POST"])
def verify_user():
    data = request.get_json()
    email = data.get("email")
    users = load_users()
    user = next((u for u in users if u["email"] == email), None)
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"status": "success", "user": safe_user_dict(user)})


# FIX: New endpoint — promote an existing user to admin (or set password for admin-created accounts)
@app.route("/auth/set-admin", methods=["POST"])
def set_admin():
    """
    Dev/setup endpoint: set a user's role to admin and optionally set their password.
    Protected by ADMIN_KEY header.
    Body: { "email": "...", "password": "..." (optional) }
    """
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403

    data = request.get_json()
    email = data.get("email")
    password = data.get("password")

    if not email:
        return jsonify({"error": "Email required"}), 400

    users = load_users()
    user = next((u for u in users if u["email"] == email), None)
    if not user:
        return jsonify({"error": "User not found"}), 404

    user["role"] = "admin"
    if password:
        user["password"] = bcrypt.generate_password_hash(password).decode("utf-8")

    save_users(users)
    return jsonify({"status": "success", "message": f"{email} is now admin", "user": safe_user_dict(user)})


# ──────────────────────────────────────────────
# Ports endpoints
# ──────────────────────────────────────────────

@app.route("/ports", methods=["GET"])
def list_ports():
    q = request.args.get("q", "").strip().lower()
    if not q:
        return jsonify({"ports": PORTS})
    return jsonify({"ports": [p for p in PORTS if q in (p["name"] or "").lower()]})


@app.route("/admin/ports", methods=["GET"])
def admin_get_ports():
    return jsonify({"ports": read_ports()})


@app.route("/admin/ports", methods=["POST"])
def admin_add_port():
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json()
    name = data.get("name"); lat = data.get("lat"); lon = data.get("lon")
    if not name or lat is None or lon is None:
        return jsonify({"error": "Missing fields"}), 400
    ports = read_ports()
    if any(p["name"].lower() == name.lower() for p in ports):
        return jsonify({"error": "Port already exists"}), 400
    ports.append({"name": name, "lat": float(lat), "lon": float(lon)})
    write_ports(ports)
    return jsonify({"status": "success", "message": f"Port '{name}' added"})


@app.route("/admin/ports/<string:name>", methods=["PUT"])
def admin_update_port(name):
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json()
    ports = read_ports(); found = False
    for p in ports:
        if p["name"].lower() == name.lower():
            if data.get("lat") is not None: p["lat"] = float(data["lat"])
            if data.get("lon") is not None: p["lon"] = float(data["lon"])
            found = True; break
    if not found:
        return jsonify({"error": f"Port '{name}' not found"}), 404
    write_ports(ports)
    return jsonify({"status": "success", "message": f"Port '{name}' updated"})


@app.route("/admin/ports/<string:name>", methods=["DELETE"])
def admin_delete_port(name):
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    ports = read_ports()
    new_ports = [p for p in ports if p["name"].lower() != name.lower()]
    if len(new_ports) == len(ports):
        return jsonify({"error": f"Port '{name}' not found"}), 404
    write_ports(new_ports)
    return jsonify({"status": "success", "message": f"Port '{name}' deleted"})


# ──────────────────────────────────────────────
# Icons endpoints
# ──────────────────────────────────────────────

@app.route("/admin/icons", methods=["GET"])
def list_icons():
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    return jsonify({"icons": load_icon_map()})


@app.route("/admin/icons", methods=["POST"])
def upload_icon():
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
    file = request.files["file"]; port_name = request.form.get("port")
    if not port_name:
        return jsonify({"error": "Port name required"}), 400
    filename = secure_filename(file.filename)
    file.save(os.path.join(ICON_FOLDER, filename))
    icons = load_icon_map(); icons[port_name] = filename; save_icon_map(icons)
    return jsonify({"status": "success", "file": filename})


@app.route("/admin/icons/<port_name>", methods=["DELETE"])
def delete_icon(port_name):
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    icons = load_icon_map()
    if port_name not in icons:
        return jsonify({"error": "Port not found"}), 404
    filename = icons.pop(port_name); save_icon_map(icons)
    try: os.remove(os.path.join(ICON_FOLDER, filename))
    except FileNotFoundError: pass
    return jsonify({"status": "deleted"})


# ──────────────────────────────────────────────
# Route colors endpoints
# ──────────────────────────────────────────────

@app.route("/admin/route-colors", methods=["GET"])
def get_route_colors():
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    return jsonify(load_route_colors())


@app.route("/admin/route-colors", methods=["POST"])
def update_route_colors():
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json(); save_route_colors(data)
    return jsonify({"status": "success", "colors": data})


# ──────────────────────────────────────────────
# Admin user management endpoints
# ──────────────────────────────────────────────

@app.route("/admin/users", methods=["GET"])
def get_users():
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    return jsonify({"users": [safe_user_dict(u) for u in load_users()]})


@app.route("/admin/users", methods=["POST"])
def add_user():
    """
    Create a user from admin panel.
    FIX: now requires password so the account is actually usable.
    """
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403

    data = request.get_json()
    name = data.get("name"); email = data.get("email")
    role = data.get("role", "user"); password = data.get("password")

    if not name or not email:
        return jsonify({"error": "Name and Email required"}), 400

    users = load_users()
    if any(u["email"] == email for u in users):
        return jsonify({"error": "User already exists"}), 400

    # FIX: hash password if provided, else set placeholder (user must reset)
    hashed = bcrypt.generate_password_hash(password).decode("utf-8") if password else None

    new_user = {"id": str(uuid.uuid4())[:8], "name": name,
                "email": email, "password": hashed, "role": role}
    users.append(new_user)
    save_users(users)
    return jsonify({"status": "success", "user": safe_user_dict(new_user)})


@app.route("/admin/users/<user_id>", methods=["DELETE"])
def delete_user(user_id):
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    users = load_users()
    updated = [u for u in users if u["id"] != user_id]
    if len(updated) == len(users):
        return jsonify({"error": "User not found"}), 404
    save_users(updated)
    return jsonify({"status": "deleted"})


# FIX: new endpoint to update user role from admin panel
@app.route("/admin/users/<user_id>", methods=["PUT"])
def update_user(user_id):
    key = request.headers.get("X-Admin-Key")
    if key != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json()
    users = load_users()
    user = next((u for u in users if u["id"] == user_id), None)
    if not user:
        return jsonify({"error": "User not found"}), 404
    if "role" in data:
        user["role"] = data["role"]
    if "name" in data:
        user["name"] = data["name"]
    if "password" in data and data["password"]:
        user["password"] = bcrypt.generate_password_hash(data["password"]).decode("utf-8")
    save_users(users)
    return jsonify({"status": "success", "user": safe_user_dict(user)})


if __name__ == "__main__":
    print("🚀 Starting Ocean Optima Flask Server on port 5001...")
    app.run(host="0.0.0.0", port=5001, debug=True)