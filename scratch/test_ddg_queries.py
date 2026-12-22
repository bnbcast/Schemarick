import time
from ddgs import DDGS

tests = [
    ("Raspberry Pi Pico W top view straight overhead board photo white background -pinout -diagram -isometric", "pico-w full"),
    ("Raspberry Pi Pico W top view white background", "pico-w short"),
    ("Samsung 990 EVO Plus 2TB NVMe SSD flat top front view product photo white background -isometric -diagram", "ssd full"),
    ("Samsung 990 EVO Plus 2TB NVMe SSD product photo white background", "ssd short"),
    ("DHT22 AM2302 top view breakout module photo white background -pinout -wiring -isometric", "dht22 full"),
    ("DHT22 AM2302 top view white background", "dht22 short"),
    ("GeForce RTX 5060 flat top front view product photo white background -isometric -diagram", "gpu full"),
    ("GeForce RTX 5060 product photo white background", "gpu short"),
]
for q, label in tests:
    t0 = time.time()
    try:
        with DDGS() as ddgs:
            res = list(ddgs.images(q, max_results=4, region="us-en", safesearch="moderate"))
        print("==", label, len(res), round(time.time() - t0, 1), "s", flush=True)
        for r in res[:3]:
            print("   ", str(r.get("title", ""))[:50], "|", str(r.get("image", ""))[:95], flush=True)
    except Exception as e:
        print("==", label, "ERR", type(e).__name__, str(e)[:120], flush=True)
    time.sleep(0.8)
