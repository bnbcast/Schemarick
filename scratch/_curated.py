
import urllib.request, io, re, json, pathlib, tarfile, os
from PIL import Image
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
out = pathlib.Path('/content/curated_check'); out.mkdir(exist_ok=True)
src = pathlib.Path('/content/colab_route_c_and_vlm_qa.py').read_text(encoding='utf-8')
m = re.search(r'CURATED_HERO_URLS: dict\[str, list\[str\]\] = \{(.*?)\n\}', src, re.S)
cur = eval('{' + m.group(1) + '}')
man = []
for slug, urls in cur.items():
    for k, u in enumerate(urls):
        try:
            req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"})
            raw = urllib.request.urlopen(req, timeout=25).read(10_000_000)
            im = Image.open(io.BytesIO(raw)).convert('RGB')
            fn = out / f'{slug}_{k}.jpg'
            fn.write_bytes(raw)
            man.append({'slug': slug, 'k': k, 'url': u, 'w': im.size[0], 'h': im.size[1], 'bytes': len(raw)})
            print('OK', slug, k, im.size, len(raw))
        except Exception as e:
            man.append({'slug': slug, 'k': k, 'url': u, 'err': f'{type(e).__name__}: {e}'})
            print('ERR', slug, k, type(e).__name__, e)
(out / 'manifest.json').write_text(json.dumps(man, indent=1))
try:
    from ddgs import DDGS
    cands = {}
    for key, q in {
        'esp32-s3-devkitc': 'ESP32-S3-DevKitC-1 top view straight board white background',
        'esp32-s3-devkitc-b': 'ESP32-S3-DevKitC-1-N8R8 product photo',
        'esp32-devkit': 'ESP32-DevKitC V4 top view white background',
        'dht22': 'DHT22 AM2302 module top view white background',
        'oled-ssd1306': '0.96 inch OLED I2C SSD1306 module top view white background',
        'nodemcu-esp8266': 'NodeMCU ESP8266 V3 top view white background',
        'pi-pico': 'Raspberry Pi Pico top view white background',
        'stm32-bluepill': 'STM32F103C8T6 blue pill top view white background',
        'hc-sr04': 'HC-SR04 ultrasonic module top view white background',
    }.items():
        try:
            with DDGS() as ddgs:
                cands[key] = [{'w': r.get('width'), 'h': r.get('height'), 'title': r.get('title'), 'image': r.get('image')} for r in ddgs.images(q, max_results=14)]
        except Exception as e:
            cands[key] = [{'err': str(e)}]
        print('ddg', key, len(cands[key]))
    (out / 'ddg_cands.json').write_text(json.dumps(cands, indent=1))
except Exception as e:
    print('ddg failed', e)
with tarfile.open('/content/curated_check.tar.gz', 'w:gz') as tf:
    tf.add(out, arcname='curated_check')
print('tarball written')
