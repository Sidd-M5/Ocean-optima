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
LAND_PATH = os.path.join(os.path.dirname(__file__), "../data/ne_110m_land.shp")

land = None
if os.path.exists(LAND_PATH):
    print("🗺️ Loading land polygons for path validation...")
    land = gpd.read_file(LAND_PATH).to_crs(epsg=4326)
else:
    print("⚠️ Land shapefile not found, continuing without land checks.")

# --------------------------------------------------------------------
# 🧩 Load Grid and Utility Functions
# --------------------------------------------------------------------

Cell = namedtuple("Cell", ["lat", "lon", "center_lat", "center_lon", "risk"])

def load_grid(csv_path, step_lat=2.0, step_lon=2.0):
    """Load grid CSV and return grid cells + lookup structures."""
    print(f"📦 Loading grid from {csv_path} ...")
    df = pd.read_csv(csv_path)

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
            risk=row["risk"],
        )

    print(f"✅ Loaded {len(cells)} cells ({len(lats)}x{len(lons)})")
    return cells, lat_index, lon_index, lats, lons


def latlon_to_cell_key(lat, lon, lats, lons, lat_index, lon_index):
    """Find nearest cell key for given coordinates."""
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
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# --------------------------------------------------------------------
# 🚫 Land Crossing Check
# --------------------------------------------------------------------
def crosses_land(p1, p2):
    """Return True if the line between two coordinates crosses land polygons."""
    if land is None:
        return False
    line = LineString([p1, p2])
    return land.intersects(line).any()


# --------------------------------------------------------------------
# 🔍 Neighbor Finder
# --------------------------------------------------------------------
def get_neighbors(key, cells, max_r, max_c):
    r, c = key
    directions = [
        (-1, 0), (1, 0), (0, -1), (0, 1),  # N, S, W, E
        (-1, -1), (-1, 1), (1, -1), (1, 1) # Diagonals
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

        # ✅ Goal check
        if current == end_key:
            # Reconstruct path as sequence of grid keys (from start to end)
            path_keys = [current]
            while current in came_from:
                current = came_from[current]
                path_keys.append(current)
            path_keys.reverse()

            # Convert to coordinates and compute total distance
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
                "path": path_coords,             # list of (lat, lon)
                "distance_km": total_dist,       # total distance in km
                "cost": gscore.get(end_key, float("inf")),
                "visited": visited_count,
            }
        for neighbor in get_neighbors(current, cells, max_r, max_c):
            c1 = cells[current]
            c2 = cells[neighbor]

            # 🚫 Skip if the line between cells crosses land
            if crosses_land((c1.center_lon, c1.center_lat), (c2.center_lon, c2.center_lat)):
                continue

            d = haversine(c1.center_lat, c1.center_lon, c2.center_lat, c2.center_lon)
            cost = d * (1 + alpha * c2.risk)
            tentative_g = gscore[current] + cost

            if neighbor not in gscore or tentative_g < gscore[neighbor]:
                came_from[neighbor] = current
                gscore[neighbor] = tentative_g
                fscore[neighbor] = tentative_g + beta * haversine(
                    c2.center_lat, c2.center_lon,
                    cells[end_key].center_lat, cells[end_key].center_lon
                )
                heapq.heappush(open_set, (fscore[neighbor], neighbor))

    # ❌ If we reach here, no route found
    print("❌ No valid ocean path found (possible isolated region).")
    return {"path": [], "distance_km": 0, "cost": float("inf"), "visited": visited_count}
