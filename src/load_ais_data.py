import pandas as pd
import zstandard as zstd
from tqdm import tqdm
import io, os

def load_ais_zst(file_path, n_rows=50000):
    """Read a compressed AIS .csv.zst file (first n_rows for sampling)."""
    with open(file_path, 'rb') as fh:
        dctx = zstd.ZstdDecompressor()
        stream_reader = dctx.stream_reader(fh)
        text_stream = io.TextIOWrapper(stream_reader, encoding='utf-8')
        df = pd.read_csv(text_stream, nrows=n_rows)
    return df

def normalize_columns(df):
    """Standardize column names for consistent downstream processing."""
    df.columns = [c.strip().upper() for c in df.columns]
    return df


def filter_indian_ocean(df):
    """Filter AIS records roughly within the Indian Ocean region."""
    # Support multiple column name styles (LAT, LATITUDE, etc.)
    lat_col = next((c for c in df.columns if 'LAT' in c), None)
    lon_col = next((c for c in df.columns if 'LON' in c), None)

    if not lat_col or not lon_col:
        raise KeyError(f"Latitude/Longitude columns not found. Columns: {df.columns.tolist()}")

    lat_min, lat_max = -40, 25
    lon_min, lon_max = 20, 120

    return df[
        (df[lat_col] >= lat_min) & (df[lat_col] <= lat_max) &
        (df[lon_col] >= lon_min) & (df[lon_col] <= lon_max)
    ]
    
def auto_filter_region(df):
    """Automatically detects dataset region and filters accordingly."""
    lat_min, lat_max = df["LATITUDE"].min(), df["LATITUDE"].max()
    lon_min, lon_max = df["LONGITUDE"].min(), df["LONGITUDE"].max()
    print(f"📍 Dataset coordinate range → LAT: {lat_min:.2f}–{lat_max:.2f}, LON: {lon_min:.2f}–{lon_max:.2f}")

    # --- Detect region ---
    if lon_min < -60 and lon_max < -10:
        region = "US/Atlantic-Pacific"
        bounds = (15, 50, -160, -60)
    elif lon_min > 20 and lon_max < 120:
        region = "Indian Ocean"
        bounds = (-40, 25, 20, 120)
    else:
        region = "Global"
        bounds = (lat_min, lat_max, lon_min, lon_max)

    print(f"🌎 Detected region: {region}")
    lat_lo, lat_hi, lon_lo, lon_hi = bounds
    filtered = df[
        (df["LATITUDE"] >= lat_lo) & (df["LATITUDE"] <= lat_hi) &
        (df["LONGITUDE"] >= lon_lo) & (df["LONGITUDE"] <= lon_hi)
    ]
    print(f"✅ Filtered {len(filtered)} records in region: {region}")
    return filtered


if __name__ == "__main__":
    path = "data/raw/ais-2025-01-01.csv.zst"  # change filename if needed
    print("📦 Loading AIS data...")
    df = load_ais_zst(path)
    print("✅ Loaded rows:", len(df))
    print("🧾 Columns in dataset:", list(df.columns))


    # Normalize columns to uppercase
    df = normalize_columns(df)

    print("🌊 Filtering Indian Ocean region...")
    indian_df = auto_filter_region(df)
    print("🌊 Indian Ocean samples:", len(indian_df))

    os.makedirs("data/processed", exist_ok=True)
    indian_df.to_csv("data/processed/indian_sample.csv", index=False)
    print("💾 Saved to data/processed/indian_sample.csv")


