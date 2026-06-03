import pandas as pd
import numpy as np
import os
from math import radians, sin, cos, sqrt, atan2

# --- helper: haversine distance (km) ---
def haversine(lat1, lon1, lat2, lon2):
    """Calculate the great-circle distance between two coordinates (km)."""
    R = 6371
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
    return 2 * R * atan2(sqrt(a), sqrt(1 - a))

# --- compute distance & travel metrics between consecutive points ---
def compute_travel_features(df):
    """Adds distance, time delta, and cumulative travel metrics per ship."""
    df = df.sort_values("BASE_DATE_TIME").reset_index(drop=True)
    dist = [0]
    for i in range(1, len(df)):
        dist.append(haversine(
            df.loc[i-1, "LATITUDE"], df.loc[i-1, "LONGITUDE"],
            df.loc[i, "LATITUDE"], df.loc[i, "LONGITUDE"]
        ))
    df["DIST_KM"] = dist
    df["DELTA_T_HR"] = df["BASE_DATE_TIME"].diff().dt.total_seconds() / 3600
    df["AVG_SPEED_KNOTS"] = df["SOG"]  # direct AIS speed
    df["CUM_DIST_KM"] = df["DIST_KM"].cumsum()
    return df

# --- main trajectory builder ---
def extract_trajectories(input_path, output_path, min_points=20):
    print("📂 Loading filtered AIS data...")
    df = pd.read_csv(input_path, parse_dates=["BASE_DATE_TIME"])
    print(f"✅ Records loaded: {len(df)}")
    print("🧾 Columns available:", df.columns.tolist())

    # Keep only essential columns (ignore missing ones gracefully)
    expected_cols = ["MMSI", "BASE_DATE_TIME", "LATITUDE", "LONGITUDE", "SOG", "COG", "VESSEL_TYPE"]
    df = df[[col for col in expected_cols if col in df.columns]].dropna(subset=["MMSI", "LATITUDE", "LONGITUDE"])

    print(f"🔍 Unique vessels in dataset: {df['MMSI'].nunique()}")
    print(df.groupby("MMSI").size().describe())

    grouped = []
    for mmsi, grp in df.groupby("MMSI"):
        if len(grp) < min_points:
            continue
        grp = compute_travel_features(grp)
        grouped.append(grp)

    if not grouped:
        print(f"⚠️ No valid trajectories found! Try lowering min_points or loading more data.")
        print(f"Tip: For small samples, use min_points=3 or load more rows in load_ais_data.py")
        return None

    result = pd.concat(grouped, ignore_index=True)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    result.to_csv(output_path, index=False)
    print(f"💾 Saved trajectories: {output_path}")
    print(f"🚢 Total unique vessels processed: {result['MMSI'].nunique()}")
    print("📊 Trajectory length summary (points per vessel):")
    print(result.groupby('MMSI').size().describe())

    return result

if __name__ == "__main__":
    input_csv = "data/processed/indian_sample.csv"
    output_csv = "data/processed/indian_trajectories.csv"
    # Lower min_points for small test samples
    extract_trajectories(input_csv, output_csv, min_points=3)
