import json, os, pathlib, shutil, sqlite3, subprocess, tarfile, time, urllib.request

t0 = time.time()
print("=== GPU INFO ===", flush=True)
print(subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total,driver_version", "--format=csv,noheader"], capture_output=True, text=True).stdout.strip())
try:
    import torch
    if torch.cuda.is_available():
        p = torch.cuda.get_device_properties(0)
        print(f"torch={torch.__version__} cuda={torch.version.cuda} device={p.name} vram={p.total_memory / 1024**3:.1f} GB", flush=True)
except Exception as e:
    print("torch probe ERR", type(e).__name__, str(e)[:120], flush=True)
try:
    import transformers
    from transformers import AutoModelForImageSegmentation, AutoProcessor
    print(f"transformers={transformers.__version__}", flush=True)
    from transformers import Qwen2_5_VLForConditionalGeneration
    print("Qwen2_5_VLForConditionalGeneration: AVAILABLE", flush=True)
except Exception as e:
    print("transformers probe ERR", type(e).__name__, str(e)[:200], flush=True)

pathlib.Path("/content/factory").mkdir(parents=True, exist_ok=True)
pathlib.Path("/content/factory_out").mkdir(parents=True, exist_ok=True)

# 1. Restore Pipeline A+B checkpoint (manifest.sqlite + photos/hires/pins/qa)
if pathlib.Path("/content/ab_checkpoint.tar.gz").exists():
    with tarfile.open("/content/ab_checkpoint.tar.gz", "r:gz") as tf:
        tf.extractall("/content")
    print("Restored A+B checkpoint:", len(list(pathlib.Path("/content/factory_out/photos").glob("*.webp"))), "photos", flush=True)

# Move manifest into /content/factory/manifest.sqlite
src_manifest = pathlib.Path("/content/manifest.sqlite")
dst_manifest = pathlib.Path("/content/factory/manifest.sqlite")
if src_manifest.exists():
    shutil.move(str(src_manifest), str(dst_manifest))
print("manifest exists:", dst_manifest.exists(), dst_manifest.stat().st_size if dst_manifest.exists() else 0, flush=True)
if dst_manifest.exists():
    conn = sqlite3.connect(str(dst_manifest))
    print("DB status:", conn.execute("SELECT status, COUNT(*) FROM assets GROUP BY status").fetchall(), flush=True)
    print("DB routes:", conn.execute("SELECT route, COUNT(*) FROM assets GROUP BY route").fetchall(), flush=True)
    conn.close()

# 2. Restore existing verified photos archive (flat entries)
ex = pathlib.Path("/content/existing_photos")
ex.mkdir(parents=True, exist_ok=True)
if pathlib.Path("/content/existing_photos.tar.gz").exists():
    with tarfile.open("/content/existing_photos.tar.gz", "r:gz") as tf:
        tf.extractall(ex)
print("Restored existing photos:", len(list(ex.glob("*.webp"))), "meta:", (ex / "verified-photos.json").exists(), flush=True)

# 3. Test Wikimedia descriptive UA + API search from this VM IP
WUA = "SchemarickHardwareAssetFactory/2.0 (hardware asset pipeline; https://schemarick.app) python-urllib/3.11"
BUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
for name, ua in [("commons_descriptive", WUA), ("commons_browser", BUA)]:
    u = "https://commons.wikimedia.org/wiki/Special:FilePath/Raspberry_Pi_Pico_top.jpg?width=1200"
    try:
        req = urllib.request.Request(u, headers={"User-Agent": ua, "Accept": "image/*,*/*;q=0.8"})
        raw = urllib.request.urlopen(req, timeout=20).read(5_000_000)
        print(name, "OK", len(raw), flush=True)
    except Exception as e:
        print(name, "ERR", type(e).__name__, str(e)[:100], flush=True)

api = (
    "https://commons.wikimedia.org/w/api.php?action=query&format=json"
    "&generator=search&gsrnamespace=6&gsrlimit=3&gsrsearch=ESP32"
    "&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280"
)
try:
    req = urllib.request.Request(api, headers={"User-Agent": WUA})
    j = json.loads(urllib.request.urlopen(req, timeout=15).read().decode())
    pages = (j.get("query") or {}).get("pages") or {}
    print("commons_api_search", "OK" if pages else "EMPTY", "error:", j.get("error"), "count:", len(pages), flush=True)
except Exception as e:
    print("commons_api_search ERR", type(e).__name__, str(e)[:100], flush=True)

print("bootstrap done in", round(time.time() - t0, 1), "s", flush=True)
