"""
🌊 Ocean Optima - Pathfinding Module
A* Search with land-crossing prevention using Natural Earth shapefile.
"""

import heapq
import math
import os
from shapely.geometry import LineString
import geopandas as gpd
import pandas as pd
from collections import namedtuple

# --------------------------------------------------------------------
# 🌍 Load Land Polygons (used to detect crossings)
# --------------------------------------------------------------------
LAND_PATH = os.path.join(os.path.dirname(__file__), "shapefiles/ne_110m_land.shp")

land = None
if os.path.exists(LAND_PATH):
    print("🗺️ Loading land polygons for path validation...")
    land = gpd.read_file(LAND_PATH).to_crs(epsg=4326)
else:
    print("⚠️ Land shapefile not found, continuing without land checks.")

# --------------------------------------------------------------------
# 🧩 Cell Definition — now includes wave, wind, fuel
# --------------------------------------------------------------------

Cell = namedtuple("Cell", [
    "lat", "lon", "center_lat", "center_lon",
    "risk", "wave_height", "wind_speed", "fuel_cost"
])

def load_grid(csv_path, step_lat=2.0, step_lon=2.0):
    """Load grid CSV and return grid cells + lookup structures."""
    print(f"📦 Loading grid from {csv_path} ...")
    df = pd.read_csv(csv_path)

    # Normalise column names to lowercase
    df.columns = [c.lower().strip() for c in df.columns]

    cells = {}
    lats = sorted(df["lat"].unique())
    lons = sorted(df["lon"].unique())
    lat_index = {v: i for i, v in enumerate(lats)}
    lon_index = {v: i for i, v in enumerate(lons)}

    for _, row in df.iterrows():
        r = lat_index[row["lat"]]
        c = lon_index[row["lon"]]
        cells[(r, c)] = Cell(
            lat=row["lat"],
            lon=row["lon"],
            center_lat=row["lat"],
            center_lon=row["lon"],
            risk=float(row.get("risk", 0)),
            wave_height=float(row.get("wave_height", row.get("wave", 0))),
            wind_speed=float(row.get("wind_speed", row.get("wind", 0))),
            fuel_cost=float(row.get("fuel_cost", 1.0)),
        )

    print(f"✅ Loaded {len(cells)} cells ({len(lats)}x{len(lons)})")
    return cells, lat_index, lon_index, lats, lons


def latlon_to_cell_key(lat, lon, lats, lons, lat_index, lon_index, cells=None):
    """Find nearest ocean cell key for given coordinates.

    If `cells` is provided the function searches among actual ocean cells
    so it never returns a key that is absent from the dict (land-filtered).
    """
    if cells is not None:
        # Find the existing ocean cell whose centre is geographically closest.
        best_key  = None
        best_dist = float("inf")
        for key, cell in cells.items():
            d = haversine(lat, lon, cell.center_lat, cell.center_lon)
            if d < best_dist:
                best_dist = d
                best_key  = key
        return best_key

    # Fallback: independent nearest-lat / nearest-lon (may miss the cell).
    nearest_lat = min(lats, key=lambda x: abs(x - lat))
    nearest_lon = min(lons, key=lambda x: abs(x - lon))
    return (lat_index[nearest_lat], lon_index[nearest_lon])

# --------------------------------------------------------------------
# 📏 Haversine Distance (km)
# --------------------------------------------------------------------
def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlon / 2) ** 2
    )
    a = max(0.0, min(1.0, a))  # clamp floating-point rounding errors
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# --------------------------------------------------------------------
# Known ocean corridors: bounding boxes where the coarse 110m shapefile
# incorrectly marks water as land (e.g. Persian Gulf / Strait of Hormuz).
# If BOTH endpoints fall inside one of these boxes, skip the land check.
# --------------------------------------------------------------------
OCEAN_CORRIDORS = [
    # Persian Gulf + Strait of Hormuz + Gulf of Oman approach
    # (lon_min, lat_min, lon_max, lat_max)
    (47.0, 23.5, 59.0, 31.0),
    # Arabian Sea (Gulf of Oman → open Arabian Sea → India west coast)
    (56.0, 6.0, 76.0, 24.0),
    # South India / Lakshadweep Sea / Sri Lanka waters
    # The 110m shapefile incorrectly marks these shallow/narrow straits as land
    (68.0, -2.0, 88.0, 12.0),
    # Bay of Bengal south + Malacca Strait / Andaman Sea
    (86.0, -2.0, 106.0, 12.0),
]

def _in_ocean_corridor(p1, p2):
    """Return True if both points lie inside a known ocean corridor."""
    for lon_min, lat_min, lon_max, lat_max in OCEAN_CORRIDORS:
        def inside(p):
            # p is (lon, lat)
            return lon_min <= p[0] <= lon_max and lat_min <= p[1] <= lat_max
        if inside(p1) and inside(p2):
            return True
    return False

# --------------------------------------------------------------------
# 🚫 Land Crossing Check
# --------------------------------------------------------------------
def crosses_land(p1, p2):
    """Return True if the line between two coordinates crosses land polygons."""
    if land is None:
        return False
    if _in_ocean_corridor(p1, p2):
        return False
    line = LineString([p1, p2])
    return land.intersects(line).any()


# --------------------------------------------------------------------
# 🔍 Neighbor Finder
# --------------------------------------------------------------------
def get_neighbors(key, cells, max_r, max_c):
    r, c = key
    directions = [
        (-1, 0), (1, 0), (0, -1), (0, 1),   # N, S, W, E
        (-1, -1), (-1, 1), (1, -1), (1, 1)  # Diagonals
    ]
    neighbors = []
    for dr, dc in directions:
        nr, nc = r + dr, c + dc
        if 0 <= nr < max_r and 0 <= nc < max_c:
            nkey = (nr, nc)
            if nkey in cells:
                neighbors.append(nkey)
    return neighbors


# --------------------------------------------------------------------
# 🧠 A* Search Algorithm
# --------------------------------------------------------------------
def a_star(cells, start_key, end_key, lats, lons, alpha=1.0, beta=0.3, gamma=0.1):
    open_set = []
    heapq.heappush(open_set, (0, start_key))

    came_from = {}
    gscore = {start_key: 0}
    fscore = {start_key: haversine(
        cells[start_key].center_lat, cells[start_key].center_lon,
        cells[end_key].center_lat, cells[end_key].center_lon
    )}

    max_r, max_c = len(lats), len(lons)
    visited_count = 0

    while open_set:
        _, current = heapq.heappop(open_set)
        visited_count += 1

        if current == end_key:
            path_keys = [current]
            while current in came_from:
                current = came_from[current]
                path_keys.append(current)
            path_keys.reverse()

            path_coords = []
            total_dist = 0.0
            for i, k in enumerate(path_keys):
                c = cells[k]
                path_coords.append((c.center_lat, c.center_lon))
                if i > 0:
                    prev = cells[path_keys[i - 1]]
                    d = haversine(prev.center_lat, prev.center_lon, c.center_lat, c.center_lon)
                    total_dist += d

            return {
                "path": path_coords,
                "distance_km": total_dist,
                "cost": gscore.get(end_key, float("inf")),
                "visited": visited_count,
            }

        for neighbor in get_neighbors(current, cells, max_r, max_c):
            c1 = cells[current]
            c2 = cells[neighbor]

            if crosses_land((c1.center_lon, c1.center_lat), (c2.center_lon, c2.center_lat)):
                continue

            d = haversine(c1.center_lat, c1.center_lon, c2.center_lat, c2.center_lon)
            # Now also factor in fuel_cost per cell in the traversal cost
            cost = d * (1 + alpha * c2.risk) * (1 + gamma * c2.fuel_cost)
            tentative_g = gscore[current] + cost

            if neighbor not in gscore or tentative_g < gscore[neighbor]:
                came_from[neighbor] = current
                gscore[neighbor] = tentative_g
                fscore[neighbor] = tentative_g + beta * haversine(
                    c2.center_lat, c2.center_lon,
                    cells[end_key].center_lat, cells[end_key].center_lon
                )
                heapq.heappush(open_set, (fscore[neighbor], neighbor))

    print("❌ No valid ocean path found (possible isolated region).")
    return {"path": [], "distance_km": 0, "cost": float("inf"), "visited": visited_count}