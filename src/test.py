import pandas as pd
import zstandard as zstd
import io

# Load a few rows from the compressed AIS file
file_path = "data/raw/ais-2025-01-01.csv.zst"  # <- match the real name here

with open(file_path, "rb") as fh:
    dctx = zstd.ZstdDecompressor()
    stream_reader = dctx.stream_reader(fh)
    text_stream = io.TextIOWrapper(stream_reader, encoding="utf-8")
    df = pd.read_csv(text_stream, nrows=50000)

print("✅ Rows:", len(df))
print(df.head())
print("🌍 Lat range:", df['latitude'].min(), "→", df['latitude'].max())
print("🌍 Lon range:", df['longitude'].min(), "→", df['longitude'].max())
