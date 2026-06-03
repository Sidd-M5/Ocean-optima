# app.py — Ocean Optima Backend (Enhanced)
from flask import Flask, request, jsonify, send_file
import joblib
import numpy as np
from flask_cors import CORS
from pathlib import Path
import csv, math, sys, traceback, os, json, uuid, io
from pathfinding import load_grid, latlon_to_cell_key, a_star, haversine
from werkzeug.utils import secure_filename
from flask_bcrypt import Bcrypt

app = Flask(__name__)
CORS(app)
bcrypt = Bcrypt(app)

# ── ML models ────────────────────────────────────────────────────────
try:
    rf_model  = joblib.load("models/rf_efficiency_model.pkl")
    xgb_model = joblib.load("models/xgb_efficiency_model.pkl")
    scaler    = joblib.load("models/scaler.pkl")
    print("✅ ML models loaded.")
except Exception as e:
    print("⚠️ ML models not loaded:", e)
    rf_model = xgb_model = scaler = None

# ── Grid ─────────────────────────────────────────────────────────────
GRID_PATH = "./data/processed/ocean_grid_clean.csv"
print("Loading grid...")
cells, lat_index, lon_index, lats, lons = load_grid(GRID_PATH, step_lat=2.0, step_lon=2.0)
print(f"Grid loaded: {len(cells)} cells")

# ── Constants ─────────────────────────────────────────────────────────
PORTS_PATH      = "./data/ports.csv"
USERS_PATH      = "./data/users.json"
ADMIN_KEY       = "oceanoptima2026"
ICON_FOLDER     = "./static/port_icons"
ICON_MAP_PATH   = "./data/port_icons.json"
ROUTE_COLOR_PATH= "./data/route_colors.json"
SAVED_ROUTES_PATH = "./data/saved_routes.json"
SHIP_SPEED_KNOTS  = 12.0        # assumed average vessel speed
FUEL_COST_PER_KM  = 0.85        # USD per km base (scaled by cell fuel_cost)

os.makedirs(ICON_FOLDER, exist_ok=True)

DEFAULT_ROUTE_COLORS = {
    "optimal": "#9c27b0", "shortest": "#ff9800", "safest": "#4caf50"
}

# ── Helpers ───────────────────────────────────────────────────────────

def get_distance(p1, p2):
    R = 6371
    lat1, lon1 = math.radians(float(p1["lat"])), math.radians(float(p1["lon"]))
    lat2, lon2 = math.radians(float(p2["lat"])), math.radians(float(p2["lon"]))
    dlat, dlon = lat2 - lat1, lon2 - lon1
    a = math.sin(dlat/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin(dlon/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))


def load_ports(csv_path=PORTS_PATH):
    ports = []
    if not Path(csv_path).exists():
        return ports
    with open(csv_path, newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            try:
                name = row.get("name") or row.get("port") or row.get("Name")
                lat  = float(row.get("lat") or row.get("latitude"))
                lon  = float(row.get("lon") or row.get("longitude"))
                ports.append({"name": name, "lat": lat, "lon": lon})
            except Exception:
                continue
    return ports


def read_ports():
    ports = []
    if not os.path.exists(PORTS_PATH):
        return ports
    with open(PORTS_PATH, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            try:
                ports.append({"name": row["name"], "lat": float(row["lat"]), "lon": float(row["lon"])})
            except Exception:
                continue
    return ports


def write_ports(ports):
    with open(PORTS_PATH, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["name","lat","lon"])
        w.writeheader(); w.writerows(ports)


def load_users():
    if os.path.exists(USERS_PATH):
        with open(USERS_PATH, encoding="utf-8") as f:
            return json.load(f)
    return []


def save_users(data):
    with open(USERS_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def safe_user_dict(user):
    return {k: v for k, v in user.items() if k != "password"}


def load_icon_map():
    if os.path.exists(ICON_MAP_PATH):
        with open(ICON_MAP_PATH, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_icon_map(data):
    with open(ICON_MAP_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def load_route_colors():
    if os.path.exists(ROUTE_COLOR_PATH):
        with open(ROUTE_COLOR_PATH, encoding="utf-8") as f:
            return json.load(f)
    return DEFAULT_ROUTE_COLORS.copy()


def save_route_colors(colors):
    with open(ROUTE_COLOR_PATH, "w", encoding="utf-8") as f:
        json.dump(colors, f, indent=2)


def load_saved_routes():
    if os.path.exists(SAVED_ROUTES_PATH):
        with open(SAVED_ROUTES_PATH, encoding="utf-8") as f:
            return json.load(f)
    return []


def save_saved_routes(data):
    with open(SAVED_ROUTES_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


PORTS = load_ports()


# ── NEW: Rich route analysis ──────────────────────────────────────────

def analyze_route_cells(route_coords):
    """
    Analyse all cells along a route.
    Returns: averages, per-cell data, waypoints (5 evenly spaced), fuel estimate.
    """
    mapped = []
    total_risk = total_wave = total_wind = total_fuel = 0.0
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
            "lat":        cell.center_lat,
            "lon":        cell.center_lon,
            "risk":       float(getattr(cell, "risk",        0)),
            "wave":       float(getattr(cell, "wave_height", getattr(cell, "wave", 0))),
            "wind":       float(getattr(cell, "wind_speed",  getattr(cell, "wind", 0))),
            "fuel_cost":  float(getattr(cell, "fuel_cost",   1.0)),
        }
        mapped.append(c)
        total_risk  += c["risk"]
        total_wave  += c["wave"]
        total_wind  += c["wind"]
        total_fuel  += c["fuel_cost"]
        samples += 1

    avg_risk  = (total_risk  / samples) if samples else 0
    avg_wave  = (total_wave  / samples) if samples else 0
    avg_wind  = (total_wind  / samples) if samples else 0
    avg_fuel  = (total_fuel  / samples) if samples else 1.0

    # ── Waypoints: pick 5 evenly spaced cells ─────────────────────────
    waypoints = []
    if len(mapped) >= 2:
        indices = [int(i * (len(mapped) - 1) / 4) for i in range(5)]
        for idx in indices:
            c = mapped[idx]
            hazards = []
            if c["risk"]  >= 0.7: hazards.append("⚠️ High risk")
            elif c["risk"] >= 0.4: hazards.append("🟡 Moderate risk")
            if c["wave"]  >= 3.0:  hazards.append("🌊 Rough seas")
            elif c["wave"] >= 2.0: hazards.append("🌊 Choppy seas")
            if c["wind"]  >= 25:   hazards.append("💨 Strong winds")
            elif c["wind"] >= 12:  hazards.append("💨 Moderate winds")
            waypoints.append({
                "lat":      round(c["lat"],  4),
                "lon":      round(c["lon"],  4),
                "risk":     round(c["risk"],  3),
                "wave":     round(c["wave"],  2),
                "wind":     round(c["wind"],  1),
                "hazards":  hazards or ["✅ Clear"],
            })

    # ── Constraint summary per cell ───────────────────────────────────
    def constraints_for(c):
        r = []
        if c["risk"]  >= 0.7: r.append("High risk zone")
        elif c["risk"] >= 0.4: r.append("Moderate risk zone")
        if c["wave"]  >= 3.5:  r.append("High waves")
        elif c["wave"] >= 2.0: r.append("Moderate waves")
        if c["wind"]  >= 25:   r.append("Strong winds")
        elif c["wind"] >= 12:  r.append("Moderate winds")
        return r or ["No hazards"]

    for c in mapped:
        c["constraints"] = constraints_for(c)

    return {
        "cells":        mapped,
        "avg_risk":     round(avg_risk,  4),
        "avg_wave":     round(avg_wave,  4),
        "avg_wind":     round(avg_wind,  4),
        "avg_fuel":     round(avg_fuel,  4),
        "samples":      samples,
        "waypoints":    waypoints,
    }


def estimate_travel_time(distance_km, speed_knots=SHIP_SPEED_KNOTS):
    """Return travel time as dict {days, hours, total_hours}."""
    speed_kmh   = speed_knots * 1.852
    total_hours = distance_km / speed_kmh if speed_kmh > 0 else 0
    days        = int(total_hours // 24)
    hours       = int(total_hours % 24)
    return {"days": days, "hours": hours, "total_hours": round(total_hours, 2)}


def estimate_fuel_cost(distance_km, avg_fuel_factor):
    """Estimate total fuel cost in USD."""
    return round(distance_km * FUEL_COST_PER_KM * avg_fuel_factor, 2)


# ── Ocean corridor routing ────────────────────────────────────────────
#
# The 2-degree grid has three critical gaps that cause routes to go overland:
#
#  1. Persian Gulf → no grid cells exist inside the Gulf
#  2. Arabian Sea ↔ Bay of Bengal → no cells at lat 6-12, lon 76-80
#     (India landmass blocks direct A* crossing)
#  3. Bay of Bengal ↔ SE Asia → no cells at lat 0-6, lon 96-104
#     (Malacca Strait area missing from grid)
#
# For each gap we inject explicit shipping-lane waypoints traced along
# the real sea route. A* is only used within well-connected grid regions.

_PERSIAN_GULF_BBOX = (23.0, 47.0, 31.0, 57.5)  # lat_min, lon_min, lat_max, lon_max

def _in_persian_gulf(lat, lon):
    return (_PERSIAN_GULF_BBOX[0] <= lat <= _PERSIAN_GULF_BBOX[2] and
            _PERSIAN_GULF_BBOX[1] <= lon <= _PERSIAN_GULF_BBOX[3])

# ── Gap 1: Strait of Hormuz (Persian Gulf exit) ───────────────────────
_HORMUZ_EXIT = [
    (26.0, 56.5),   # Strait of Hormuz (water between Oman & Iran)
    (24.5, 58.0),   # Gulf of Oman, clear of Musandam Peninsula
    (22.0, 60.0),   # Open Arabian Sea (grid cell exists here)
]

# ── Gap 2: South India / Sri Lanka bypass (Arabian Sea ↔ Bay of Bengal)
# Needed for any route crossing lon ~76 (the Indian subcontinent barrier).
# All points are verified open ocean south of India's tip.
_INDIA_BYPASS_WE = [          # west → east
    (8.0,  72.0),   # Lakshadweep Sea (grid cell exists)
    (5.0,  74.0),   # SW of India tip, open sea
    (2.0,  77.0),   # West of Sri Lanka's southern tip, open Indian Ocean
    (1.0,  80.0),   # South of Sri Lanka, open Indian Ocean
    (2.0,  84.0),   # Bay of Bengal entry (grid cell exists at 2,84)
]

# ── Gap 3: Malacca Strait passage (Bay of Bengal ↔ SE Asia) ──────────
# Needed for any route crossing lon ~100 (Malay Peninsula barrier).
_MALACCA_WE = [               # west → east
    (6.0,  94.0),   # Andaman Sea (grid cell exists at 6,94)
    (4.0,  99.0),   # Malacca Strait northern approach
    (1.5, 103.5),   # Malacca Strait / Singapore Strait
]

def _calc_segment_dist(pts):
    return sum(
        haversine(pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1])
        for i in range(len(pts) - 1)
    )

def _astar_seg(s_lat, s_lon, e_lat, e_lon, alpha, beta, gamma):
    """Run A* between two lat/lon positions. Returns (path_pts, dist_km)."""
    sk = latlon_to_cell_key(s_lat, s_lon, lats, lons, lat_index, lon_index, cells)
    ek = latlon_to_cell_key(e_lat, e_lon, lats, lons, lat_index, lon_index, cells)
    res = a_star(cells, sk, ek, lats, lons, alpha=alpha, beta=beta, gamma=gamma)
    pts = [[p[0], p[1]] for p in res.get("path", [])]
    if pts:
        pts[0]  = [s_lat, s_lon]
        pts[-1] = [e_lat, e_lon]
    else:
        pts = [[s_lat, s_lon], [e_lat, e_lon]]
    return pts, res.get("distance_km", haversine(s_lat, s_lon, e_lat, e_lon))


def _build_route(s, e, alpha, beta, gamma):
    """
    Build a complete ocean route from s → e.
    Handles Persian Gulf, Indian subcontinent, and Malacca barriers by
    injecting explicit shipping-lane waypoints wherever the grid has gaps.
    Returns (path_pts_list, distance_km).
    """
    s_lat, s_lon = s["lat"], s["lon"]
    e_lat, e_lon = e["lat"], e["lon"]

    # ── 1. Persian Gulf ───────────────────────────────────────────────
    s_gulf = _in_persian_gulf(s_lat, s_lon)
    e_gulf = _in_persian_gulf(e_lat, e_lon)

    prefix = [[s_lat, s_lon]]
    suffix = []
    if s_gulf:
        prefix += [[w[0], w[1]] for w in _HORMUZ_EXIT]
        s_lat, s_lon = _HORMUZ_EXIT[-1]   # now route from open Arabian Sea
    if e_gulf:
        suffix = [[w[0], w[1]] for w in reversed(_HORMUZ_EXIT[:-1])] + [[e_lat, e_lon]]
        e_lat, e_lon = _HORMUZ_EXIT[-1]   # route to open Arabian Sea

    # ── 2. Determine which ocean passages are required ────────────────
    # India barrier: route crosses lon 76 (Indian subcontinent)
    needs_india = (s_lon < 76 < e_lon) or (e_lon < 76 < s_lon)
    # Malacca barrier: route crosses lon 100 (Malay Peninsula)
    needs_malacca = (s_lon < 100 < e_lon) or (e_lon < 100 < s_lon)

    # ── 3. Build middle section ───────────────────────────────────────
    if not needs_india and not needs_malacca:
        # Same ocean region — A* can handle it directly
        mid_pts, mid_dist = _astar_seg(s_lat, s_lon, e_lat, e_lon, alpha, beta, gamma)
    else:
        # Build explicit waypoint chain through required passages
        chain = []
        going_east = (e_lon >= s_lon)

        if going_east:
            if needs_india:
                chain += _INDIA_BYPASS_WE
            if needs_malacca:
                chain += _MALACCA_WE
        else:  # going west — reverse passages
            if needs_malacca:
                chain += list(reversed(_MALACCA_WE))
            if needs_india:
                chain += list(reversed(_INDIA_BYPASS_WE))

        # Run A* between each consecutive waypoint pair so that
        # fast/safe/optimal weights actually influence the path within
        # each ocean segment (waypoints only ensure geographic correctness).
        waypoints = [(s_lat, s_lon)] + [(w[0], w[1]) for w in chain] + [(e_lat, e_lon)]
        mid_pts = []
        for i in range(len(waypoints) - 1):
            wa, wb = waypoints[i], waypoints[i + 1]
            seg_pts, _ = _astar_seg(wa[0], wa[1], wb[0], wb[1], alpha, beta, gamma)
            if i == 0:
                mid_pts.extend(seg_pts)
            else:
                mid_pts.extend(seg_pts[1:])  # skip duplicate junction point
        mid_dist = _calc_segment_dist(mid_pts)

    # ── 4. Stitch prefix + middle + suffix ───────────────────────────
    # prefix ends at s_lat/s_lon which equals mid_pts[0] → skip first mid point
    full = prefix + mid_pts[1:]
    if suffix:
        # suffix starts at (24.5, 58) — the step back into the Gulf after (22, 60)
        # full already ends at (22, 60) so no duplicate
        full = full + suffix
    return full, _calc_segment_dist(full)


# ── Core endpoints ────────────────────────────────────────────────────

@app.route("/")
def home():
    return jsonify({"message": "🌊 Ocean Optima Backend Running!"})


@app.route("/predict-efficiency", methods=["POST"])
def predict_efficiency():
    try:
        if not all([rf_model, xgb_model, scaler]):
            return jsonify({"error": "models not loaded", "status": "failed"}), 500
        data = request.get_json()
        features = np.array([[
            data["mean_speed_knots"], data["max_speed_knots"], data["std_speed_knots"],
            data["total_distance_km"], data["duration_hr"]
        ]])
        scaled    = scaler.transform(features)
        rf_pred   = float(rf_model.predict(scaled)[0])
        xgb_pred  = float(xgb_model.predict(scaled)[0])
        return jsonify({"predicted_efficiency": round((rf_pred + xgb_pred) / 2, 4),
                        "rf_model": rf_pred, "xgb_model": xgb_pred, "status": "success"})
    except Exception as e:
        traceback.print_exc(file=sys.stdout)
        return jsonify({"error": str(e), "status": "failed"}), 400


@app.route("/compute-path", methods=["POST"])
def compute_path():
    data = request.get_json()
    try:
        s, e = data["start"], data["end"]
        priority = data.get("priority", "balanced")
        if priority == "safety":  alpha, beta, gamma = 3.0, 1.0, 0.5
        elif priority == "time":  alpha, beta, gamma = 0.3, 0.1, 0.05
        else:                     alpha, beta, gamma = 1.0, 0.3, 0.1

        pts, dist_km = _build_route(s, e, alpha, beta, gamma)
        analysis = analyze_route_cells(pts)
        return jsonify({"status": "success", "route": pts,
                        "distance_km": dist_km, "analysis": analysis})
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

        priority  = data.get("priority", "balanced")

        if priority == "safety":  opt_w = (2.5, 0.3, 0.2)
        elif priority == "time":  opt_w = (0.5, 0.2, 0.05)
        else:                     opt_w = (1.2, 0.4, 0.15)

        runs = {}
        for label, (a, b, c) in [("optimal", opt_w), ("shortest", (0.0, 0.0, 0.0)), ("safest", (5.0, 0.5, 0.2))]:
            path_pts, dist_km = _build_route(s, e, a, b, c)
            analysis = analyze_route_cells(path_pts)
            travel   = estimate_travel_time(dist_km)
            fuel_usd = estimate_fuel_cost(dist_km, analysis.get("avg_fuel", 1.0))

            runs[label] = {
                "path":        path_pts,
                "distance_km": dist_km,
                "cost":        dist_km,
                "visited":     0,
                "analysis":    analysis,
                # ── NEW fields ──
                "travel_time": travel,
                "fuel_usd":    fuel_usd,
                "waypoints":   analysis.get("waypoints", []),
            }

        return jsonify({"status": "success", "start": s, "end": e, "routes": runs})
    except Exception as ex:
        traceback.print_exc(file=sys.stdout)
        return jsonify({"error": str(ex)}), 400


# ── NEW: Route export endpoint (CSV) ─────────────────────────────────

@app.route("/export/route-csv", methods=["POST"])
def export_route_csv():
    """
    Export a single route's waypoints as a downloadable CSV.
    Body: { label, startPort, endPort, distance_km, fuel_usd, travel_time, waypoints }
    """
    try:
        data     = request.get_json()
        label    = data.get("label", "route")
        waypoints = data.get("waypoints", [])

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["#", "Latitude", "Longitude", "Risk", "Wave (m)", "Wind (kn)", "Hazards"])
        for i, wp in enumerate(waypoints, 1):
            writer.writerow([
                i, wp["lat"], wp["lon"],
                wp["risk"], wp["wave"], wp["wind"],
                " | ".join(wp.get("hazards", []))
            ])
        writer.writerow([])
        writer.writerow(["Route",     label])
        writer.writerow(["From",      data.get("startPort", "")])
        writer.writerow(["To",        data.get("endPort", "")])
        writer.writerow(["Distance",  f"{data.get('distance_km', 0):.1f} km"])
        writer.writerow(["Est. Time", f"{data.get('travel_time', {}).get('days', 0)}d {data.get('travel_time', {}).get('hours', 0)}h"])
        writer.writerow(["Fuel Cost", f"${data.get('fuel_usd', 0):.2f}"])

        output.seek(0)
        return send_file(
            io.BytesIO(output.getvalue().encode()),
            mimetype="text/csv",
            as_attachment=True,
            download_name=f"ocean_optima_{label}_route.csv"
        )
    except Exception as ex:
        traceback.print_exc(file=sys.stdout)
        return jsonify({"error": str(ex)}), 400


# ── NEW: Port info endpoint ───────────────────────────────────────────

@app.route("/ports/<string:name>", methods=["GET"])
def port_info(name):
    """Return details for a single port by name."""
    ports = read_ports()
    port  = next((p for p in ports if p["name"].lower() == name.lower()), None)
    if not port:
        return jsonify({"error": "Port not found"}), 404

    # Snap to nearest grid cell to get local conditions
    key  = latlon_to_cell_key(port["lat"], port["lon"], lats, lons, lat_index, lon_index, cells)
    cell = cells.get(key)
    conditions = {}
    if cell:
        conditions = {
            "risk":      round(getattr(cell, "risk",        0),   3),
            "wave":      round(getattr(cell, "wave_height", getattr(cell, "wave", 0)), 2),
            "wind":      round(getattr(cell, "wind_speed",  getattr(cell, "wind", 0)), 1),
            "fuel_cost": round(getattr(cell, "fuel_cost",   1.0), 3),
        }

    return jsonify({
        "name":       port["name"],
        "lat":        port["lat"],
        "lon":        port["lon"],
        "conditions": conditions,
    })


# ── Auth endpoints ────────────────────────────────────────────────────

@app.route("/auth/signup", methods=["POST"])
def signup_user():
    data = request.get_json()
    name, email, password = data.get("name"), data.get("email"), data.get("password")
    if not all([name, email, password]):
        return jsonify({"error": "All fields required"}), 400
    users = load_users()
    if any(u["email"] == email for u in users):
        return jsonify({"error": "Email already exists"}), 400
    hashed   = bcrypt.generate_password_hash(password).decode("utf-8")
    new_user = {"id": str(uuid.uuid4())[:8], "name": name, "email": email, "password": hashed, "role": "user"}
    users.append(new_user); save_users(users)
    return jsonify({"status": "success", "user": {"id": new_user["id"], "name": name, "email": email, "role": "user"}})


@app.route("/auth/login", methods=["POST"])
def login_user():
    data  = request.get_json()
    email, password = data.get("email"), data.get("password")
    users = load_users()
    user  = next((u for u in users if u["email"] == email), None)
    if not user:
        return jsonify({"error": "User not found"}), 404
    if not user.get("password"):
        return jsonify({"error": "Account has no password set. Contact an admin."}), 401
    if not bcrypt.check_password_hash(user["password"], password):
        return jsonify({"error": "Invalid credentials"}), 401
    return jsonify({"status": "success", "user": safe_user_dict(user)})


@app.route("/auth/me", methods=["POST"])
def verify_user():
    data  = request.get_json()
    users = load_users()
    user  = next((u for u in users if u["email"] == data.get("email")), None)
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"status": "success", "user": safe_user_dict(user)})


@app.route("/auth/set-admin", methods=["POST"])
def set_admin():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data  = request.get_json()
    email, password = data.get("email"), data.get("password")
    if not email:
        return jsonify({"error": "Email required"}), 400
    users = load_users()
    user  = next((u for u in users if u["email"] == email), None)
    if not user:
        return jsonify({"error": "User not found"}), 404
    user["role"] = "admin"
    if password:
        user["password"] = bcrypt.generate_password_hash(password).decode("utf-8")
    save_users(users)
    return jsonify({"status": "success", "message": f"{email} is now admin", "user": safe_user_dict(user)})


@app.route("/auth/forgot-password", methods=["POST"])
def forgot_password():
    """Placeholder — returns success. Hook up email sending here."""
    data  = request.get_json()
    email = data.get("email")
    users = load_users()
    user  = next((u for u in users if u["email"] == email), None)
    # Always return success for security (don't reveal if email exists)
    return jsonify({"status": "success", "message": "If this email exists, a reset link was sent."})


# ── Ports endpoints ───────────────────────────────────────────────────

@app.route("/ports", methods=["GET"])
def list_ports():
    q = request.args.get("q", "").strip().lower()
    return jsonify({"ports": [p for p in PORTS if q in p["name"].lower()] if q else PORTS})


@app.route("/admin/ports", methods=["GET"])
def admin_get_ports():
    return jsonify({"ports": read_ports()})


@app.route("/admin/ports", methods=["POST"])
def admin_add_port():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json()
    name, lat, lon = data.get("name"), data.get("lat"), data.get("lon")
    if not name or lat is None or lon is None:
        return jsonify({"error": "Missing fields"}), 400
    ports = read_ports()
    if any(p["name"].lower() == name.lower() for p in ports):
        return jsonify({"error": "Port already exists"}), 400
    ports.append({"name": name, "lat": float(lat), "lon": float(lon)}); write_ports(ports)
    return jsonify({"status": "success", "message": f"Port '{name}' added"})


@app.route("/admin/ports/<string:name>", methods=["PUT"])
def admin_update_port(name):
    if request.headers.get("X-Admin-Key") != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json(); ports = read_ports(); found = False
    for p in ports:
        if p["name"].lower() == name.lower():
            if data.get("lat") is not None: p["lat"] = float(data["lat"])
            if data.get("lon") is not None: p["lon"] = float(data["lon"])
            found = True; break
    if not found: return jsonify({"error": f"Port '{name}' not found"}), 404
    write_ports(ports)
    return jsonify({"status": "success"})


@app.route("/admin/ports/<string:name>", methods=["DELETE"])
def admin_delete_port(name):
    if request.headers.get("X-Admin-Key") != ADMIN_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    ports = read_ports()
    new_ports = [p for p in ports if p["name"].lower() != name.lower()]
    if len(new_ports) == len(ports): return jsonify({"error": "Not found"}), 404
    write_ports(new_ports)
    return jsonify({"status": "success"})


# ── Icons ──────────────────────────────────────────────────────────────

@app.route("/admin/icons", methods=["GET"])
def list_icons():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    return jsonify({"icons": load_icon_map()})

@app.route("/admin/icons", methods=["POST"])
def upload_icon():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    if "file" not in request.files: return jsonify({"error": "No file"}), 400
    file = request.files["file"]; port_name = request.form.get("port")
    if not port_name: return jsonify({"error": "Port name required"}), 400
    filename = secure_filename(file.filename)
    file.save(os.path.join(ICON_FOLDER, filename))
    icons = load_icon_map(); icons[port_name] = filename; save_icon_map(icons)
    return jsonify({"status": "success", "file": filename})

@app.route("/admin/icons/<port_name>", methods=["DELETE"])
def delete_icon(port_name):
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    icons = load_icon_map()
    if port_name not in icons: return jsonify({"error": "Not found"}), 404
    filename = icons.pop(port_name); save_icon_map(icons)
    try: os.remove(os.path.join(ICON_FOLDER, filename))
    except: pass
    return jsonify({"status": "deleted"})


# ── Route colors ───────────────────────────────────────────────────────

@app.route("/admin/route-colors", methods=["GET"])
def get_route_colors():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    return jsonify(load_route_colors())

@app.route("/admin/route-colors", methods=["POST"])
def update_route_colors():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json(); save_route_colors(data)
    return jsonify({"status": "success", "colors": data})


# ── User management ───────────────────────────────────────────────────

@app.route("/admin/users", methods=["GET"])
def get_users():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    return jsonify({"users": [safe_user_dict(u) for u in load_users()]})

@app.route("/admin/users", methods=["POST"])
def add_user():
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json()
    name, email, role = data.get("name"), data.get("email"), data.get("role", "user")
    password = data.get("password")
    if not name or not email: return jsonify({"error": "Name and Email required"}), 400
    users = load_users()
    if any(u["email"] == email for u in users): return jsonify({"error": "User exists"}), 400
    hashed = bcrypt.generate_password_hash(password).decode("utf-8") if password else None
    new_user = {"id": str(uuid.uuid4())[:8], "name": name, "email": email, "password": hashed, "role": role}
    users.append(new_user); save_users(users)
    return jsonify({"status": "success", "user": safe_user_dict(new_user)})

@app.route("/admin/users/<user_id>", methods=["DELETE"])
def delete_user(user_id):
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    users = load_users()
    updated = [u for u in users if u["id"] != user_id]
    if len(updated) == len(users): return jsonify({"error": "Not found"}), 404
    save_users(updated); return jsonify({"status": "deleted"})

@app.route("/admin/users/<user_id>", methods=["PUT"])
def update_user(user_id):
    if request.headers.get("X-Admin-Key") != ADMIN_KEY: return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json(); users = load_users()
    user = next((u for u in users if u["id"] == user_id), None)
    if not user: return jsonify({"error": "Not found"}), 404
    if "role"     in data: user["role"]     = data["role"]
    if "name"     in data: user["name"]     = data["name"]
    if data.get("password"): user["password"] = bcrypt.generate_password_hash(data["password"]).decode("utf-8")
    save_users(users)
    return jsonify({"status": "success", "user": safe_user_dict(user)})


if __name__ == "__main__":
    print("🚀 Starting Ocean Optima Flask Server on port 5001...")
    app.run(host="0.0.0.0", port=5001, debug=True)