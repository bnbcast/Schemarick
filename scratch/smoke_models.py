import io, os, subprocess, sys, time, urllib.request
import numpy as np
import torch
from PIL import Image

print("torch", torch.__version__, "cuda", torch.cuda.is_available(), "gpu", torch.cuda.get_device_name(0), flush=True)

# 0. bitsandbytes for 4-bit 7B on T4
try:
    import bitsandbytes as bnb
    print("bitsandbytes", bnb.__version__, flush=True)
except Exception as e:
    print("bitsandbytes import failed:", type(e).__name__, str(e)[:120], "-> installing", flush=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "bitsandbytes"], check=False)
    try:
        import bitsandbytes as bnb
        print("bitsandbytes installed", bnb.__version__, flush=True)
    except Exception as e2:
        print("bitsandbytes still unavailable:", type(e2).__name__, str(e2)[:120], flush=True)
try:
    from transformers import BitsAndBytesConfig
    print("BitsAndBytesConfig available", flush=True)
except Exception as e:
    print("BitsAndBytesConfig ERR", type(e).__name__, str(e)[:120], flush=True)

# 1. ddgs smoke test
try:
    from ddgs import DDGS
    t0 = time.time()
    with DDGS() as ddgs:
        res = list(ddgs.images("STM32F103C8T6 blue pill top view white background", max_results=3))
    print("ddgs OK", len(res), "in", round(time.time() - t0, 1), "s", [r.get("image", "")[:70] for r in res[:3]], flush=True)
except Exception as e:
    print("ddgs ERR", type(e).__name__, str(e)[:160], flush=True)

# 2. BiRefNet_HR-matting smoke test on electrokit Blue Pill
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
try:
    u = "https://www.electrokit.com/upload/product/41016/41016582/41016582-3.jpg"
    req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"})
    raw = urllib.request.urlopen(req, timeout=25).read(12_000_000)
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    print("sample image", im.size, len(raw), flush=True)
except Exception as e:
    print("sample fetch ERR", type(e).__name__, str(e)[:120], flush=True)
    im = Image.new("RGB", (1024, 768), (255, 255, 255))

im.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
try:
    from transformers import AutoModelForImageSegmentation
    from torchvision import transforms
    import torch.nn.functional as F

    t0 = time.time()
    model_id = "ZhengPeng7/BiRefNet_HR-matting"
    model = AutoModelForImageSegmentation.from_pretrained(model_id, trust_remote_code=True).to("cuda")
    model = model.half().eval()
    print("BiRefNet loaded in", round(time.time() - t0, 1), "s", flush=True)
    tf = transforms.Compose([
        transforms.Resize((1024, 1024)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    inp = tf(im).unsqueeze(0).to("cuda").half()
    t1 = time.time()
    with torch.no_grad():
        preds = model(inp)[-1].sigmoid().float().cpu()
    print("BiRefNet inference", round(time.time() - t1, 2), "s, out shape", tuple(preds.shape), flush=True)
    mask = F.interpolate(preds, size=(im.size[1], im.size[0]), mode="bilinear", align_corners=False)[0, 0].numpy()
    alpha = np.clip(mask * 255.0, 0, 255).astype(np.uint8)
    print("alpha fg>28 ratio", round(float((alpha > 28).mean()), 4), "max", int(alpha.max()), "mean", round(float(alpha.mean()), 1), flush=True)
    rgba = np.dstack([np.asarray(im), alpha])
    Image.fromarray(rgba, "RGBA").save("/content/smoke_bluepill.png")
    white = Image.new("RGB", im.size, (255, 255, 255))
    fg = Image.fromarray(rgba, "RGBA")
    white.paste(fg, mask=fg.split()[3])
    white.save("/content/smoke_bluepill_white.jpg", quality=90)
    print("saved /content/smoke_bluepill.png and .jpg", flush=True)
except Exception as e:
    import traceback
    print("BiRefNet ERR", type(e).__name__, str(e)[:250], flush=True)
    traceback.print_exc()

# 3. Import check for the pipeline module
try:
    sys.path.insert(0, "/content")
    import colab_route_c_and_vlm_qa as rc
    print("pipeline module import OK; model id=", rc.BIREFNET_MODEL_ID, "curated=", len(rc.CURATED_HERO_URLS), flush=True)
except Exception as e:
    import traceback
    print("pipeline import ERR", type(e).__name__, str(e)[:200], flush=True)
    traceback.print_exc()
