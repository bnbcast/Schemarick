
from ddgs import DDGS
import json
qs = [
  "ESP32-CAM AI-Thinker top view white background",
  "ESP32-CAM development board top view official product image",
  "ESP32-CAM module straight overhead photo",
]
out = []
for q in qs:
    try:
        with DDGS() as d:
            for r in d.images(q, max_results=12):
                out.append({"w": r.get("width"), "h": r.get("height"), "title": r.get("title"), "image": r.get("image"), "url": r.get("url")})
    except Exception as e:
        out.append({"err": str(e), "q": q})
open('/content/esp32cam_cands.json','w').write(json.dumps(out, indent=1))
print('wrote', len(out))
