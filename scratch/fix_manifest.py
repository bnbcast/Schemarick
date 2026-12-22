import pathlib, shutil, sqlite3, urllib.request

src = pathlib.Path('/content/manifest.sqlite')
dst = pathlib.Path('/content/factory/manifest.sqlite')
if src.exists():
    shutil.move(str(src), str(dst))
print('manifest at', dst.exists(), dst.stat().st_size if dst.exists() else 0)
conn = sqlite3.connect(str(dst))
print('DB status:', conn.execute('SELECT status, COUNT(*) FROM assets GROUP BY status').fetchall())
print('DB routes:', conn.execute('SELECT route, COUNT(*) FROM assets GROUP BY route').fetchall())
conn.close()

WUA = "SchemarickHardwareAssetFactory/2.0 (hardware asset pipeline; https://schemarick.app) python-urllib/3.11"
BUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
for name, ua in [("commons_descriptive", WUA), ("commons_browser", BUA)]:
    u = "https://commons.wikimedia.org/wiki/Special:FilePath/Raspberry_Pi_Pico_top.jpg?width=1200"
    try:
        req = urllib.request.Request(u, headers={"User-Agent": ua, "Accept": "image/*,*/*;q=0.8"})
        raw = urllib.request.urlopen(req, timeout=20).read(5_000_000)
        print(name, 'OK', len(raw))
    except Exception as e:
        print(name, 'ERR', type(e).__name__, str(e)[:100])
