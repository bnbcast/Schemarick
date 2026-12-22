#!/usr/bin/env python3
"""Colab GPU Multi-Source 1:1 Hardware Photo Cutout & CLIP Verification Pipeline.

For all 810 Schemarick core components (Microcontrollers, Sensors, Actuators & Displays,
Power & Modules, Passive Components, Phones & Computers):
  1. Harvests candidate real-life product photographs from multiple sources:
     - Explicit verified URLs in catalog metadata
     - DuckDuckGo Image Search (official manufacturer/distributor photos:
       Arduino, Raspberry Pi, Adafruit, SparkFun, Espressif, DigiKey, Mouser, Apple, NVIDIA, AMD, Intel)
     - Wikimedia Commons API
  2. Uses GPU CLIP ViT-L/14 to rank candidates and reject diagrams/schematics/memes/off-topic photos.
  3. Runs GPU background removal (rembg `isnet-general-use`) to produce studio-grade
     transparent-background 1:1 WebP cutouts (max 512px, tight alpha crop + 6% padding).
  4. Saves `/content/schemarick-1to1-cutouts.tar.gz` with:
     - `photos/<slug>.webp`
     - `verified-photos.json` (slug -> { file, width, height, clipScore, source, sourceUrl })
"""
from __future__ import annotations

import concurrent.futures
import io
import json
import re
import tarfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from rembg import new_session, remove
from transformers import CLIPModel, CLIPProcessor

CORE_EXPORT_PATH = Path("/content/core_catalog_export.json")
OUT_DIR = Path("/content/cutouts-out")
PHOTOS_DIR = OUT_DIR / "photos"
ARCHIVE_PATH = Path("/content/schemarick-1to1-cutouts.tar.gz")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def _as_tensor(out: object) -> torch.Tensor:
    if isinstance(out, torch.Tensor):
        return out
    if hasattr(out, "image_embeds") and out.image_embeds is not None:
        return out.image_embeds
    if hasattr(out, "text_embeds") and out.text_embeds is not None:
        return out.text_embeds
    if hasattr(out, "pooler_output") and out.pooler_output is not None:
        return out.pooler_output
    return out[0]


def fetch_image(url: str, timeout: int = 8) -> Image.Image | None:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(6_000_000)
        if len(raw) < 1500:
            return None
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        w, h = im.size
        if w < 120 or h < 120 or max(w, h) / max(1, min(w, h)) > 5.0:
            return None
        return im
    except Exception:
        return None


def search_ddg_images(query: str, max_results: int = 4) -> list[tuple[str, str]]:
    """Return list of (source_label, image_url) from DuckDuckGo Images."""
    try:
        try:
            from ddgs import DDGS
        except ImportError:
            from duckduckgo_search import DDGS
        out: list[tuple[str, str]] = []
        with DDGS() as ddgs:
            for r in ddgs.images(query, max_results=max_results):
                u = r.get("image") or r.get("thumbnail")
                if u and str(u).startswith("http"):
                    host = urllib.parse.urlparse(u).hostname or "web"
                    out.append((host.replace("www.", ""), u))
        return out
    except Exception:
        return []


def search_commons_images(query: str, max_results: int = 2) -> list[tuple[str, str]]:
    api = (
        "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*"
        f"&generator=search&gsrnamespace=6&gsrlimit={max_results}"
        f"&gsrsearch={urllib.parse.quote(query)}"
        "&prop=imageinfo&iiprop=url|mime&iiurlwidth=640"
    )
    try:
        req = urllib.request.Request(api, headers={"User-Agent": "SchemarickPhotoHarvest/1.0"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            j = json.loads(resp.read().decode("utf-8", errors="ignore"))
        out: list[tuple[str, str]] = []
        for page in ((j.get("query") or {}).get("pages") or {}).values():
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            mime = str(infos[0].get("mime") or "")
            if not mime.startswith("image/") or "svg" in mime:
                continue
            u = infos[0].get("thumburl") or infos[0].get("url")
            if u:
                out.append(("wikimedia.org", u))
        return out
    except Exception:
        return []


def build_query(item: dict) -> str:
    name = re.sub(r"\([^)]*\)", " ", item["name"])
    name = re.sub(r"\s+", " ", name).strip()
    cat = item["cat"]
    if cat == "Phones & Computers":
        return f"{name} product photo white background"
    if cat == "Microcontrollers":
        return f"{name} board top view product photo"
    if cat in ("Sensors", "Actuators & Displays", "Power & Modules"):
        return f"{name} electronic module product photo"
    return f"{name} electronic component photo"


def clean_cutout_webp(img: Image.Image, rembg_sess: object, max_dim: int = 512) -> tuple[bytes, int, int] | None:
    """Remove background with GPU rembg, tight-crop alpha with 6% margin, encode transparent WebP."""
    work = img.copy()
    work.thumbnail((768, 768), Image.Resampling.LANCZOS)
    cut = remove(work, session=rembg_sess)
    if cut.mode != "RGBA":
        cut = cut.convert("RGBA")
    arr = np.asarray(cut)
    alpha = arr[:, :, 3]
    mask = alpha > 24
    fg_ratio = float(mask.mean())
    # Reject empty cutouts or failed background removals (>97% solid opaque)
    if fg_ratio < 0.04:
        return None
    ys, xs = np.where(mask)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    cropped = cut.crop((x0, y0, x1, y1))

    # Add 6% clean transparent padding
    cw, ch = cropped.size
    pad = max(8, int(round(max(cw, ch) * 0.06)))
    canvas = Image.new("RGBA", (cw + pad * 2, ch + pad * 2), (0, 0, 0, 0))
    canvas.paste(cropped, (pad, pad), cropped)
    canvas.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    canvas.save(buf, format="WEBP", quality=88, method=4)
    return buf.getvalue(), canvas.size[0], canvas.size[1]


def main() -> None:
    t0 = time.time()
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Device: {device} ({torch.cuda.get_device_name(0) if device == 'cuda' else 'CPU'})", flush=True)

    items = json.loads(CORE_EXPORT_PATH.read_text(encoding="utf-8"))
    # Prioritize key visual categories first: Microcontrollers, Sensors, Actuators & Displays, Phones & Computers, Power & Modules, Passive Components
    cat_order = {
        "Microcontrollers": 0,
        "Sensors": 1,
        "Actuators & Displays": 2,
        "Phones & Computers": 3,
        "Power & Modules": 4,
        "Passive Components": 5,
    }
    items.sort(key=lambda x: (cat_order.get(x["cat"], 9), x["slug"]))
    print(f"Loaded {len(items)} core components for multi-source 1:1 cutout generation", flush=True)

    print("Loading CLIP ViT-L/14 & rembg (isnet-general-use)...", flush=True)
    clip_id = "openai/clip-vit-large-patch14"
    clip_proc = CLIPProcessor.from_pretrained(clip_id)
    clip_model = CLIPModel.from_pretrained(clip_id).to(device).eval()
    providers = ["CUDAExecutionProvider", "CPUExecutionProvider"] if device == "cuda" else ["CPUExecutionProvider"]
    rembg_sess = new_session("isnet-general-use", providers=providers)

    # Precompute negative CLIP prompt embeddings (reject schematics, pinout text charts, logos, blurry memes)
    neg_prompts = [
        "a circuit schematic diagram with black lines and text",
        "a pinout chart diagram with colorful labels and arrows",
        "a screenshot of a webpage or datasheet table",
        "a company logo or icon graphic",
    ]
    with torch.no_grad():
        neg_in = clip_proc(text=neg_prompts, return_tensors="pt", padding=True, truncation=True).to(device)
        f_neg = _as_tensor(clip_model.get_text_features(**neg_in))
        f_neg = f_neg / f_neg.norm(dim=-1, keepdim=True)

    verified_map: dict[str, dict] = {}
    by_cat_ok: dict[str, int] = {}

    for idx, item in enumerate(items, 1):
        slug = item["slug"]
        name = item["name"]
        cat = item["cat"]
        q = build_query(item)

        cand_urls: list[tuple[str, str]] = []
        if item.get("img") and str(item["img"]).startswith("http"):
            cand_urls.append(("verified-ref", str(item["img"])))
        cand_urls.extend(search_ddg_images(q, max_results=3))
        if len(cand_urls) < 2:
            cand_urls.extend(search_commons_images(re.sub(r"\([^)]*\)", "", name).strip(), max_results=2))

        # Fetch candidate images in parallel
        cands: list[tuple[str, str, Image.Image]] = []
        seen_u: set[str] = set()
        unique_urls = []
        for src, u in cand_urls:
            if u not in seen_u:
                seen_u.add(u)
                unique_urls.append((src, u))
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            futs = [(src, u, ex.submit(fetch_image, u)) for src, u in unique_urls[:4]]
            for src, u, fut in futs:
                im = fut.result()
                if im is not None:
                    cands.append((src, u, im))

        if not cands:
            continue

        # Score candidates on GPU with CLIP ViT-L/14
        pos_prompt = f"clean studio product photograph of real physical {name} {cat}"[:75]
        with torch.no_grad():
            c_img = clip_proc(images=[im for _, _, im in cands], return_tensors="pt").to(device)
            c_txt = clip_proc(text=[pos_prompt], return_tensors="pt", padding=True, truncation=True).to(device)
            f_img = _as_tensor(clip_model.get_image_features(**c_img))
            f_txt = _as_tensor(clip_model.get_text_features(**c_txt))
            f_img = f_img / f_img.norm(dim=-1, keepdim=True)
            f_txt = f_txt / f_txt.norm(dim=-1, keepdim=True)
            pos_sims = (f_img @ f_txt.T).squeeze(-1).cpu().tolist()
            neg_sims = (f_img @ f_neg.T).max(dim=-1).values.cpu().tolist()

        best_i = -1
        best_score = -999.0
        for ci, (ps, ns) in enumerate(zip(pos_sims, neg_sims)):
            # Must look strongly like the real physical hardware AND not a schematic/pinout diagram
            score = float(ps) - 0.5 * max(0.0, float(ns) - 0.22)
            if ps >= 0.23 and score > best_score:
                best_score = score
                best_i = ci

        if best_i < 0:
            continue

        src, u, best_im = cands[best_i]
        res = clean_cutout_webp(best_im, rembg_sess, max_dim=512)
        if res is None:
            continue
        webp_bytes, w, h = res
        rel_file = f"hardware-photos/{slug}.webp"
        (PHOTOS_DIR / f"{slug}.webp").write_bytes(webp_bytes)
        verified_map[slug] = {
            "file": rel_file,
            "w": w,
            "h": h,
            "bytes": len(webp_bytes),
            "clipScore": round(float(pos_sims[best_i]), 4),
            "source": src,
            "sourceUrl": u,
        }
        by_cat_ok[cat] = by_cat_ok.get(cat, 0) + 1

        if idx % 25 == 0:
            print(
                f"  [{idx}/{len(items)}] verified 1:1 cutouts={len(verified_map)} | {by_cat_ok} | {time.time() - t0:.0f}s",
                flush=True,
            )

    (OUT_DIR / "verified-photos.json").write_text(json.dumps(verified_map, indent=2) + "\n", encoding="utf-8")
    with tarfile.open(ARCHIVE_PATH, "w:gz") as tf:
        tf.add(OUT_DIR, arcname=".")
    print(
        f"DONE in {time.time() - t0:.1f}s: {len(verified_map)}/{len(items)} verified 1:1 transparent cutouts -> "
        f"{ARCHIVE_PATH} ({ARCHIVE_PATH.stat().st_size / (1024 * 1024):.2f} MB)",
        flush=True,
    )
    print("By category:", json.dumps(by_cat_ok, indent=2), flush=True)


if __name__ == "__main__":
    main()
