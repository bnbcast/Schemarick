import json, time, urllib.parse, urllib.request

WUA = "SchemarickHardwareAssetFactory/2.0 (hardware asset pipeline; https://schemarick.app) python-urllib/3.11"
BUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

print("=== DDGS ===", flush=True)
try:
    from ddgs import DDGS
    for q in ["Raspberry Pi Pico board", "Arduino Uno board", "STM32F103C8T6 blue pill", "iPhone 15 front"]:
        t0 = time.time()
        try:
            with DDGS() as ddgs:
                res = list(ddgs.images(q, max_results=5, region="us-en", safesearch="moderate"))
            print(q, "->", len(res), "in", round(time.time() - t0, 1), "s")
            for r in res[:3]:
                print("   ", str(r.get("title", ""))[:45], "|", str(r.get("image", ""))[:100])
        except Exception as e:
            print(q, "ERR", type(e).__name__, str(e)[:120])
except Exception as e:
    print("ddgs import ERR", type(e).__name__, str(e)[:120], flush=True)

print("=== OPENVERSE ===", flush=True)
for q in ["Raspberry Pi Pico", "Arduino Uno"]:
    try:
        u = "https://api.openverse.org/v1/images/?q=" + urllib.parse.quote(q) + "&page_size=3"
        req = urllib.request.Request(u, headers={"User-Agent": WUA, "Accept": "application/json"})
        j = json.loads(urllib.request.urlopen(req, timeout=20).read().decode())
        print(q, "count", j.get("result_count"), "n", len(j.get("results", [])))
        for r in j.get("results", [])[:3]:
            print("   ", str(r.get("title", ""))[:45], "|", str(r.get("url", ""))[:100])
    except Exception as e:
        print(q, "ERR", type(e).__name__, str(e)[:120])

print("=== COMMONS API ===", flush=True)
for q in ["Raspberry Pi Pico", "Arduino Uno", "STM32 Blue Pill"]:
    try:
        api = (
            "https://commons.wikimedia.org/w/api.php?action=query&format=json"
            "&generator=search&gsrnamespace=6&gsrlimit=3"
            f"&gsrsearch={urllib.parse.quote(q)}"
            "&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280"
        )
        req = urllib.request.Request(api, headers={"User-Agent": WUA})
        j = json.loads(urllib.request.urlopen(req, timeout=15).read().decode())
        pages = (j.get("query") or {}).get("pages") or {}
        print(q, "pages", len(pages), "err", str(j.get("error"))[:100])
        for p in list(pages.values())[:2]:
            print("   ", p.get("title"))
    except Exception as e:
        print(q, "ERR", type(e).__name__, str(e)[:120])
