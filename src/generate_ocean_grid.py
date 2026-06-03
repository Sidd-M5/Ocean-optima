import pandas as pd
import numpy as np
import geopandas as gpd
from shapely.geometry import Point
import os

# ── Configuration ──────────────────────────────────────────────────────────
LAT_MIN, LAT_MAX =  -60,  70    # covers all major shipping lanes
LON_MIN, LON_MAX = -180, 180
GRID_SIZE        =   2.0        # degrees

LAND_SHP = os.path.join(os.path.dirname(__file__),
                        "../backend/shapefiles/ne_110m_land.shp")

# ── Load land polygons ─────────────────────────────────────────────────────
print("Loading land shapefile …")
land = gpd.read_file(LAND_SHP).to_crs(epsg=4326)
print(f"  {len(land)} land polygons loaded")

# ── Build candidate grid ───────────────────────────────────────────────────
lats = np.arange(LAT_MIN, LAT_MAX, GRID_SIZE)
lons = np.arange(LON_MIN, LON_MAX, GRID_SIZE)
print(f"Candidate cells: {len(lats)} lats × {len(lons)} lons = {len(lats)*len(lons):,} total")

# ── Filter: keep only cells whose centre is NOT on land ───────────────────
rng = np.random.default_rng(42)   # reproducible random values
ocean_cells = []
skipped = 0

for lat in lats:
    for lon in lons:
        pt = Point(float(lon), float(lat))
        if land.contains(pt).any():
            skipped += 1
            continue

        # Synthetic but geographically plausible values
        abs_lat    = abs(lat)
        base_wave  = 0.5 + 0.03 * abs_lat                 # rougher at high lat
        base_wind  = 8.0 + 0.25 * abs_lat
        base_risk  = 0.1 + 0.007 * abs_lat
        base_fuel  = 1.0 + 0.01 * abs_lat

        # Small random perturbation
        wave_h    = round(float(np.clip(base_wave  + rng.normal(0, 0.3), 0.1, 6.0)), 2)
        wind_spd  = round(float(np.clip(base_wind  + rng.normal(0, 3.0), 1.0, 45.0)), 1)
        risk      = round(float(np.clip(base_risk  + rng.normal(0, 0.1), 0.0, 1.0)), 2)
        fuel_cost = round(float(np.clip(base_fuel  + rng.normal(0, 0.15), 0.8, 3.0)), 2)

        ocean_cells.append({
            "lat":         float(lat),
            "lon":         float(lon),
            "risk":        risk,
            "wave_height": wave_h,
            "wind_speed":  wind_spd,
            "fuel_cost":   fuel_cost,
        })

print(f"Ocean cells: {len(ocean_cells):,}  |  Land cells skipped: {skipped:,}")

df = pd.DataFrame(ocean_cells)
out_path = os.path.join(os.path.dirname(__file__),
                        "../backend/data/processed/ocean_grid.csv")
df.to_csv(out_path, index=False)
print(f"Saved {len(df):,} cells to {out_path}")
