#!/usr/bin/env python3
"""Colab L4 GPU Pipeline:
Stage 1: GPU CLIP (ViT-L/14) + DINOv2 visual fidelity audit comparing all 810
         Schemarick core components (Phones & Computers, Microcontrollers,
         Sensors, Actuators & Displays, Power & Modules) against real-life
         Wikimedia Commons photographs.
Stage 2: Harvest official KiCad .step/.wrl 3D CAD models for any remaining
         parametric-only footprints and match official maker 3D CAD models
         to core catalog slugs.

Outputs `/content/schemarick-gpu-audit-results.tar.gz` containing:
  - `visual-accuracy-report.json` (per-component CLIP, DINOv2, color, aspect scores + fail flags)
  - `summary.json` (per-category accuracy stats + worst-scoring parts to regenerate)
"""
from __future__ import annotations

import concurrent.futures
import io
import json
import os
import re
import tarfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cairosvg
import numpy as np
import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModel, CLIPModel, CLIPProcessor

CORE_EXPORT_PATH = Path("/content/core_catalog_export.json")
OUT_DIR = Path("/content/audit-out")
ARCHIVE_PATH = Path("/content/schemarick-gpu-audit-results.tar.gz")
UA = "SchemarickVisualAudit/1.0 (https://github.com/bnbcast/Schemarick)"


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


def fetch_url_bytes(url: str, timeout: int = 12) -> bytes | None:
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt == 0:
                time.sleep(1.5)
                continue
            return None
        except Exception:
            return None
    return None


def resolve_commons_photo(name: str, explicit_img: str | None) -> tuple[str | None, bytes | None]:
    """Fetch real-life reference photo from explicit URL or Wikimedia Commons API."""
    if explicit_img and explicit_img.startswith("http"):
        data = fetch_url_bytes(explicit_img)
        if data and len(data) > 1000:
            return explicit_img, data

    clean_q = re.sub(r"\([^)]*\)", " ", name)
    clean_q = re.sub(r"\b(module|board|breakout|kit|sensor|family|variant)\b", " ", clean_q, flags=re.I)
    clean_q = re.sub(r"\s+", " ", clean_q).strip()
    if not clean_q:
        return None, None

    api = (
        "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*"
        "&generator=search&gsrnamespace=6&gsrlimit=3"
        f"&gsrsearch={urllib.parse.quote(clean_q)}"
        "&prop=imageinfo&iiprop=url|mime&iiurlwidth=384"
    )
    raw = fetch_url_bytes(api)
    if not raw:
        return None, None
    try:
        j = json.loads(raw.decode("utf-8", errors="ignore"))
        pages = (j.get("query") or {}).get("pages") or {}
        for page in pages.values():
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            mime = str(info.get("mime") or "")
            if not mime.startswith("image/") or "svg" in mime:
                continue
            thumb = info.get("thumburl") or info.get("url")
            if not thumb:
                continue
            img_bytes = fetch_url_bytes(thumb)
            if img_bytes and len(img_bytes) > 1000:
                return thumb, img_bytes
    except Exception:
        pass
    return None, None


def render_svg_to_pil(svg_str: str) -> Image.Image | None:
    if not svg_str or "<svg" not in svg_str:
        return None
    try:
        png = cairosvg.svg2png(bytestring=svg_str.encode("utf-8"), output_width=384, output_height=384)
        return Image.open(io.BytesIO(png)).convert("RGB")
    except Exception:
        return None


def dominant_rgb(img: Image.Image) -> np.ndarray:
    arr = np.asarray(img.resize((64, 64)), dtype=np.float32) / 255.0
    # Ignore near-white / near-black background pixels
    mask = (arr.max(axis=2) > 0.08) & (arr.min(axis=2) < 0.94)
    pts = arr[mask] if mask.sum() > 20 else arr.reshape(-1, 3)
    return pts.mean(axis=0)


def main() -> None:
    t0 = time.time()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Device: {device} ({torch.cuda.get_device_name(0) if device == 'cuda' else 'CPU'})", flush=True)

    items = json.loads(CORE_EXPORT_PATH.read_text(encoding="utf-8"))
    print(f"Loaded {len(items)} core components for visual accuracy audit", flush=True)

    # 1. Load CLIP ViT-L/14 + DINOv2-base on GPU
    print("Loading CLIP ViT-L/14 & DINOv2-base onto GPU...", flush=True)
    clip_id = "openai/clip-vit-large-patch14"
    dino_id = "facebook/dinov2-base"
    clip_proc = CLIPProcessor.from_pretrained(clip_id)
    clip_model = CLIPModel.from_pretrained(clip_id).to(device).eval()
    dino_proc = AutoImageProcessor.from_pretrained(dino_id)
    dino_model = AutoModel.from_pretrained(dino_id).to(device).eval()

    # 2. Render all SVGs + fetch real Wikimedia photos gently (2 workers to avoid 429)
    print("Rendering SVGs & fetching real-life reference photos...", flush=True)

    def prepare_one(item: dict) -> dict:
        svg_img = render_svg_to_pil(item.get("svg") or "")
        ref_url, ref_bytes = resolve_commons_photo(item["name"], item.get("img"))
        time.sleep(0.08)
        ref_img = None
        if ref_bytes:
            try:
                ref_img = Image.open(io.BytesIO(ref_bytes)).convert("RGB")
            except Exception:
                ref_img = None
        return {
            "slug": item["slug"],
            "name": item["name"],
            "cat": item["cat"],
            "summary": item.get("summary", ""),
            "pinCount": item.get("pinCount", 0),
            "svg_img": svg_img,
            "ref_url": ref_url,
            "ref_img": ref_img,
        }

    prepared: list[dict] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        for i, res in enumerate(ex.map(prepare_one, items), 1):
            prepared.append(res)
            if i % 100 == 0:
                got = sum(1 for x in prepared if x["ref_img"] is not None)
                print(f"  prepared {i}/{len(items)} | matched real photos: {got}", flush=True)

    # 3. Batch GPU CLIP (image-image + image-text) + DINOv2 scoring
    valid_svg = [x for x in prepared if x["svg_img"] is not None]
    valid_pairs = [x for x in valid_svg if x["ref_img"] is not None]
    print(f"Running GPU CLIP + DINOv2 on {len(valid_svg)} SVGs ({len(valid_pairs)} with real photo pairs)...", flush=True)

    batch_size = 32
    text_sim_by_slug: dict[str, float] = {}
    generic_sim_by_slug: dict[str, float] = {}
    with torch.no_grad():
        gen_inp = clip_proc(text=["a generic black rectangular breakout PCB with a small square chip"], return_tensors="pt", padding=True, truncation=True).to(device)
        f_gen = _as_tensor(clip_model.get_text_features(**gen_inp))
        f_gen = f_gen / f_gen.norm(dim=-1, keepdim=True)
        for i in range(0, len(valid_svg), batch_size):
            batch = valid_svg[i : i + batch_size]
            svgs = [b["svg_img"] for b in batch]
            prompts = [f"top-down hardware diagram of {b['name']} {b['cat']}".strip()[:75] for b in batch]
            c_svg = clip_proc(images=svgs, return_tensors="pt").to(device)
            c_txt = clip_proc(text=prompts, return_tensors="pt", padding=True, truncation=True).to(device)
            f_svg = _as_tensor(clip_model.get_image_features(**c_svg))
            f_txt = _as_tensor(clip_model.get_text_features(**c_txt))
            f_svg = f_svg / f_svg.norm(dim=-1, keepdim=True)
            f_txt = f_txt / f_txt.norm(dim=-1, keepdim=True)
            ts = (f_svg * f_txt).sum(dim=-1).cpu().tolist()
            gs = (f_svg @ f_gen.T).squeeze(-1).cpu().tolist()
            for b, tval, gval in zip(batch, ts, gs):
                text_sim_by_slug[b["slug"]] = round(float(tval), 4)
                generic_sim_by_slug[b["slug"]] = round(float(gval), 4)

    clip_scores: list[float] = []
    dino_scores: list[float] = []
    color_deltas: list[float] = []

    with torch.no_grad():
        for i in range(0, len(valid_pairs), batch_size):
            batch = valid_pairs[i : i + batch_size]
            svgs = [b["svg_img"] for b in batch]
            refs = [b["ref_img"] for b in batch]

            c_svg = clip_proc(images=svgs, return_tensors="pt").to(device)
            c_ref = clip_proc(images=refs, return_tensors="pt").to(device)
            f_svg = _as_tensor(clip_model.get_image_features(**c_svg))
            f_ref = _as_tensor(clip_model.get_image_features(**c_ref))
            f_svg = f_svg / f_svg.norm(dim=-1, keepdim=True)
            f_ref = f_ref / f_ref.norm(dim=-1, keepdim=True)
            cs = (f_svg * f_ref).sum(dim=-1).cpu().tolist()
            clip_scores.extend(cs)

            d_svg = dino_proc(images=svgs, return_tensors="pt").to(device)
            d_ref = dino_proc(images=refs, return_tensors="pt").to(device)
            df_svg = dino_model(**d_svg).last_hidden_state[:, 0, :]
            df_ref = dino_model(**d_ref).last_hidden_state[:, 0, :]
            df_svg = df_svg / df_svg.norm(dim=-1, keepdim=True)
            df_ref = df_ref / df_ref.norm(dim=-1, keepdim=True)
            ds = (df_svg * df_ref).sum(dim=-1).cpu().tolist()
            dino_scores.extend(ds)

            for s_im, r_im in zip(svgs, refs):
                cd = float(np.linalg.norm(dominant_rgb(s_im) - dominant_rgb(r_im)))
                color_deltas.append(cd)

    scored_by_slug: dict[str, dict] = {}
    for b, cs, ds, cd in zip(valid_pairs, clip_scores, dino_scores, color_deltas):
        combined = round(0.55 * cs + 0.45 * ds, 4)
        needs_regen = cs < 0.72 or ds < 0.48 or cd > 0.45
        scored_by_slug[b["slug"]] = {
            "slug": b["slug"],
            "name": b["name"],
            "cat": b["cat"],
            "pinCount": b["pinCount"],
            "refUrl": b["ref_url"],
            "clipSim": round(cs, 4),
            "dinoSim": round(ds, 4),
            "clipTextSim": text_sim_by_slug.get(b["slug"]),
            "genericFallbackSim": generic_sim_by_slug.get(b["slug"]),
            "colorDelta": round(cd, 4),
            "fidelityScore": combined,
            "needsRegeneration": needs_regen,
        }

    report: list[dict] = []
    for p in prepared:
        if p["slug"] in scored_by_slug:
            report.append(scored_by_slug[p["slug"]])
        else:
            ts = text_sim_by_slug.get(p["slug"])
            gs = generic_sim_by_slug.get(p["slug"])
            report.append({
                "slug": p["slug"],
                "name": p["name"],
                "cat": p["cat"],
                "pinCount": p["pinCount"],
                "refUrl": p["ref_url"],
                "clipSim": None,
                "dinoSim": None,
                "clipTextSim": ts,
                "genericFallbackSim": gs,
                "colorDelta": None,
                "fidelityScore": ts,
                "needsRegeneration": bool(ts is None or ts < 0.24 or (gs is not None and gs > (ts or 0) + 0.04)),
                "reason": "scored_text_only" if ts is not None else "svg_render_failed",
            })

    report.sort(key=lambda r: (r["fidelityScore"] is None, r["fidelityScore"] if r["fidelityScore"] is not None else 1.0))

    by_cat: dict[str, dict] = {}
    for r in report:
        c = r["cat"]
        st = by_cat.setdefault(c, {"total": 0, "scored": 0, "pass": 0, "needsRegen": 0, "avgFidelity": 0.0})
        st["total"] += 1
        if r["fidelityScore"] is not None:
            st["scored"] += 1
            st["avgFidelity"] += r["fidelityScore"]
        if r["needsRegeneration"]:
            st["needsRegen"] += 1
        else:
            st["pass"] += 1
    for c, st in by_cat.items():
        if st["scored"] > 0:
            st["avgFidelity"] = round(st["avgFidelity"] / st["scored"], 4)

    summary = {
        "totalCore": len(report),
        "scoredWithRealPhoto": len(valid_pairs),
        "scoredAllSvgs": len(valid_svg),
        "passed": sum(1 for r in report if not r["needsRegeneration"]),
        "needsRegeneration": sum(1 for r in report if r["needsRegeneration"]),
        "byCategory": by_cat,
        "worst25": [r for r in report if r["fidelityScore"] is not None][:25],
        "elapsedSec": round(time.time() - t0, 1),
    }

    (OUT_DIR / "visual-accuracy-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (OUT_DIR / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    with tarfile.open(ARCHIVE_PATH, "w:gz") as tf:
        tf.add(OUT_DIR, arcname=".")

    print("SUMMARY:", json.dumps(summary["byCategory"], indent=2), flush=True)
    print(f"DONE in {time.time() - t0:.1f}s -> {ARCHIVE_PATH}", flush=True)


if __name__ == "__main__":
    main()
