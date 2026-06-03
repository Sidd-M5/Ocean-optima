"""
🌊 Ocean Optima - Water-Only Grid Generator
Generates a grid of global ocean cells (excludes land areas) using Natural Earth shapefile.
"""

import geopandas as gpd
import pandas as pd
from shapely.geometry import Polygon
import numpy as np
from tqdm import tqdm

# ===== CONFIGURATION =====
GRID_STEP = 2.0   # Grid size in degrees (try 1.0 for higher detail)
LAND_PATH = "shapefiles/ne_110m_land.shp"  # path to your shapefile
OUTPUT_PATH = "../data/processed/ocean_grid_clean.csv"
# =========================

print("🌍 Loading land polygons...")
land = gpd.read_file(LAND_PATH).to_crs(epsg=4326)
land = land.buffer(-0.2)
# Latitude and longitude ranges (roughly global oceans)
lat_range = np.arange(-60, 80, GRID_STEP)
lon_range = np.arange(-180, 180, GRID_STEP)

records = []
print(f"🧭 Generating grid with {len(lat_range) * len(lon_range)} cells...")

for lat in tqdm(lat_range, desc="🌊 Building ocean grid"):
    for lon in lon_range:
        cell = Polygon([
            (lon, lat),
            (lon + GRID_STEP, lat),
            (lon + GRID_STEP, lat + GRID_STEP),
            (lon, lat + GRID_STEP)
        ])

        # Check if this grid cell intersects land polygons
        if land.intersects(cell).any():
            continue  # skip land cells

        # Add mock environmental values (replace later with real data)
        risk = np.random.uniform(0.1, 0.8)
        wave = np.random.uniform(0.5, 3.5)
        wind = np.random.uniform(5, 35)
        fuel = np.random.uniform(1.0, 3.0)

        records.append({
            "lat": lat,
            "lon": lon,
            "risk": risk,
            "wave_height": wave,
            "wind_speed": wind,
            "fuel_cost": fuel
        })

df = pd.DataFrame(records)
df.to_csv(OUTPUT_PATH, index=False)
print(f"✅ Saved {len(df)} ocean-only grid cells to {OUTPUT_PATH}")
