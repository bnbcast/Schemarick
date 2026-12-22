#!/usr/bin/env python3
"""Fast Qwen-Image-Edit-2511 board-art generator (A100 80GB + 165GB RAM tuned).

Optimizations vs colab_mcu_ai_qwen_edit.py:
  * all target inputs (condition/target/mask/silk) preloaded into RAM once -> zero disk stall
  * post-processing (silk composite, alpha mask, PNG encode, meta, copies) runs in a
    background thread pool overlapped with GPU generation of the next board
  * optional torch.compile of the DiT transformer (--compile / --compile-mode)
  * TF32 + SDPA flash attention flags, configurable steps / true-cfg
  * keeps the same output layout / cache semantics as the original generator

Usage:
  python colab_mcu_ai_qwen_edit_fast.py --ids-file ids.txt --style vector \
      --steps 24 --res 1024 --out-subdir qwen_vector --compile --compile-mode reduce-overhead
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import json
import os
import pathlib
import re
import shutil
import threading
import time
from typing import Any

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path("/content/mcu_ai")
DS = ROOT / "dataset" / "boards"
OUT = pathlib.Path(os.environ.get("MCU_AI_OUT", str(ROOT / "out"))) / "qwen_edit_2511"
GEN = OUT / "generated"
LOG = ROOT / "qwen_edit.log"
MODEL_ID = "Qwen/Qwen-Image-Edit-2511"

PIPELINE = "clean-silk-v4"
PIPELINE_VECTOR = "clean-silk-v5-vector"

PROMPT_VECTOR = (
    "Redraw this CAD circuit board as a clean, crisp, flat vector illustration in the style of a "
    "premium Fritzing / Studio electronics poster. Picture 1 is the 2D PCB layout with copper traces, "
    "pads, solder mask and board outline (no silkscreen); Picture 2 is the KiCad 3D CAD render of the "
    "same board with blank solder mask and no printed text. Preserve the EXACT board shape, aspect "
    "ratio, notch and mounting-hole positions, component placement and scale: every IC package and "
    "pin count, crystal, copper trace, via, plated through-hole, gold pin-header contact, connector, "
    "button, LED, resistor, capacitor, inductor and small passive must stay exactly where the CAD "
    "shows it - do not omit, merge, move, duplicate or invent parts. Render it as a high-detail "
    "vector-style product illustration: smooth teal-green PCB gradient, crisp darker outlines around "
    "every part, subtle lighter-teal copper traces visible under the glossy solder mask, shiny gold "
    "ENIG pads and plated rings, matte charcoal IC bodies with fine silver pin legs, brushed "
    "medium-gray stainless-steel connectors (clearly metallic gray with darker seams, never white), "
    "black female pin headers with neat rows of gold holes, tiny SMD resistors and "
    "capacitors with metallic end caps. Render every USB port, micro-USB/mini-USB/USB-B shell, barrel "
    "jack and metal shield as brushed steel gray (#9AA2AC to #BFC6CE) with visible seams, recessed "
    "slots and subtle darker shading - NOT white, NOT blown-out or overexposed white metal, NOT plain "
    "white plastic. Keep the solder mask completely BLANK: absolutely NO text, NO "
    "lettering, NO numbers, NO labels, NO logos, NO watermarks, NO chip markings anywhere on the "
    "board. Centered, isolated on a pure white background with a very subtle soft drop shadow, clean "
    "studio lighting, ultra sharp edges, 1:1 layout fidelity, no perspective, no blur."
)
NEG_PROMPT_VECTOR = (
    "text, lettering, letters, numbers, silkscreen text, labels, logos, watermark, signature, URL, "
    "gibberish text, chip markings, printed characters, pure white USB port, blown-out white metal "
    "connector, overexposed white connector, white plastic USB port, glowing white connector, "
    "photorealistic photo, camera noise, blurry, "
    "low resolution, distorted geometry, changed board outline, moved components, extra components, "
    "missing components, dark background, colored background, perspective tilt, cropped, CAD viewport, "
    "multiple boards, cartoon mascot, hands, wires"
)
PROMPT_CLEAN = (
    "Convert this CAD circuit board into a photorealistic top-down studio product photograph of the "
    "finished assembled PCB. Picture 1 is the 2D PCB layout with copper traces, pads, solder mask and "
    "board outline (no silkscreen); Picture 2 is the KiCad 3D CAD render of the same board with blank "
    "solder mask and no printed text. Preserve the exact board shape and aspect ratio, component "
    "placement and scale. Keep every functional detail visible in the CAD: IC packages and pin counts, "
    "crystal oscillators and resonators, copper traces and vias, plated through-holes, gold pin-header "
    "contacts, connectors, buttons, LEDs, resistors, capacitors, inductors and other small passives. "
    "Do not omit, merge, move, duplicate or invent parts. Render the solder "
    "mask as a clean, completely BLANK surface: absolutely NO text, NO lettering, NO numbers, NO "
    "silkscreen labels, NO logos, NO watermarks, NO chip markings, NO printed characters anywhere on the "
    "board. Use realistic materials: glossy teal-green solder mask, shiny gold ENIG pads, silver solder "
    "joints, matte black epoxy ICs, metal pins and black female pin headers with visible rows of gold "
    "pin holes. Copper traces run UNDER the glossy solder mask and appear only as subtle raised lighter "
    "tracks - do NOT render bare exposed gold traces; only pads, vias and through-hole rings are gold. "
    "Centered, isolated on pure white background, soft studio softbox lighting, subtle realistic "
    "shadows, macro product photography, sharp focus, high detail, 1:1 layout fidelity."
)
NEG_PROMPT_CLEAN = (
    "text, lettering, letters, numbers, silkscreen text, labels, logos, watermark, signature, URL, "
    "gibberish text, chip markings, printed characters, blurry, low resolution, distorted geometry, "
    "changed board outline, moved components, extra components, missing components, warped silkscreen, "
    "dark background, colored background, perspective tilt, cropped, illustration, cartoon, CAD viewport, "
    "flat untextured colors, multiple boards"
)


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def slugify(s: str) -> str:
    s = re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-").lower()
    return s[:64] or "board"


def trim_pad_rgba_mask(img: Image.Image, res: int, bg=(255, 255, 255)) -> Image.Image:
    rgba = img.convert("RGBA")
    canvas = Image.new("RGBA", rgba.size, bg + (255,))
    canvas.alpha_composite(rgba)
    rgb = canvas.convert("RGB")
    arr = np.asarray(rgb, dtype=np.int16)
    diff = np.abs(arr - np.array(bg, dtype=np.int16)).max(axis=2)
    ys, xs = (diff > 12).nonzero()
    if len(xs) and len(ys):
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        if (x1 - x0) > 8 and (y1 - y0) > 8:
            rgba = rgba.crop((int(x0), int(y0), int(x1), int(y1)))
            w0, h0 = int(x1 - x0), int(y1 - y0)
        else:
            w0, h0 = rgba.size
    else:
        w0, h0 = rgba.size
    margin = 0.06
    scale = min((res * (1 - 2 * margin)) / max(w0, 1), (res * (1 - 2 * margin)) / max(h0, 1))
    nw, nh = max(1, int(round(w0 * scale))), max(1, int(round(h0 * scale)))
    alpha_r = rgba.getchannel("A").resize((nw, nh), Image.LANCZOS)
    mask = Image.new("L", (res, res), 0)
    mask.paste(alpha_r, ((res - nw) // 2, (res - nh) // 2))
    return mask


def collect_targets(limit: int = 0, ids: str = "", ids_file: str = "") -> list[dict[str, Any]]:
    wanted: set[str] = set()
    if ids_file and pathlib.Path(ids_file).exists():
        wanted |= {x.strip() for x in pathlib.Path(ids_file).read_text().splitlines() if x.strip()}
    if ids:
        wanted |= {x.strip() for x in ids.split(",") if x.strip()}
    boards: list[dict[str, Any]] = []
    for d in sorted(DS.iterdir()) if DS.exists() else []:
        if not d.is_dir():
            continue
        mp = d / "meta.json"
        if not mp.exists() or not (d / "condition.png").exists() or not (d / "target.png").exists():
            continue
        try:
            m = json.loads(mp.read_text(encoding="utf-8"))
        except Exception:
            continue
        bid = m.get("id", d.name)
        if wanted and bid not in wanted:
            continue
        boards.append({"id": bid, "repo": m.get("repo"), "relpath": m.get("relpath"), "dir": str(d)})
    if ids_file and pathlib.Path(ids_file).exists():
        order = {x.strip(): i for i, x in enumerate(pathlib.Path(ids_file).read_text().splitlines()) if x.strip()}
        boards.sort(key=lambda b: order.get(b["id"], 10**9))
    if limit:
        boards = boards[:limit]
    return boards


def make_sheet(items: list[dict[str, Any]], path: pathlib.Path, cols: int = 4, cell: int = 360) -> None:
    if not items:
        return
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell, rows * cell), (245, 247, 250))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
    except Exception:
        font = ImageFont.load_default()
    for i, it in enumerate(items):
        r, c = divmod(i, cols)
        img = Image.open(it["path"]).convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        bg.alpha_composite(img)
        im = bg.convert("RGB").resize((cell, cell), Image.LANCZOS)
        sheet.paste(im, (c * cell, r * cell))
        label = it.get("label", "")[:40]
        draw.rectangle([c * cell, r * cell + cell - 22, (c + 1) * cell, (r + 1) * cell], fill=(20, 26, 38))
        draw.text((c * cell + 6, r * cell + cell - 18), label, fill=(255, 255, 255), font=font)
    sheet.save(path, optimize=True)
    log(f"sheet saved {path} ({sheet.size[0]}x{sheet.size[1]})")


def make_compare_sheet(pairs: list[dict[str, str]], path: pathlib.Path, cell: int = 384) -> None:
    if not pairs:
        return
    cols, rows = 2, len(pairs)
    sheet = Image.new("RGB", (cols * cell, rows * cell), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 12)
    except Exception:
        font = ImageFont.load_default()
    for i, p in enumerate(pairs):
        for j, key in enumerate(("cad", "ai")):
            im = Image.open(p[key]).convert("RGBA")
            bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
            bg.alpha_composite(im)
            sheet.paste(bg.convert("RGB").resize((cell, cell), Image.LANCZOS), (j * cell, i * cell))
        draw.rectangle([0, i * cell + cell - 22, cols * cell, (i + 1) * cell], fill=(20, 26, 38))
        draw.text((6, i * cell + cell - 18), f"CAD  |  AI: {p['label']}"[:80], fill=(255, 255, 255), font=font)
    sheet.save(path, optimize=True)
    log(f"compare sheet saved {path} ({sheet.size[0]}x{sheet.size[1]})")


def prepare_input(p: dict[str, Any], args) -> dict[str, Any]:
    """CPU-side load of all inputs for one board (runs in RAM preload pool)."""
    bid = p["id"]
    d = pathlib.Path(p["dir"])
    name = pathlib.Path(p.get("relpath") or bid).stem
    slug = slugify(f"{p.get('repo', '')}-{name}")
    outdir = GEN / f"{bid}__{slug}"
    use_clean = (not args.no_clean) and (d / "condition_clean.png").exists() and (d / "target_clean.png").exists()
    pipeline_tag = (PIPELINE_VECTOR if args.style == "vector" else PIPELINE) if use_clean else "legacy-v1"
    existing = sorted(outdir.glob("ai_*.png"))
    cached_ok = False
    if len(existing) >= args.variants:
        try:
            old_meta = json.loads((outdir / "meta.json").read_text(encoding="utf-8"))
            cached_ok = old_meta.get("pipeline") == pipeline_tag and old_meta.get("res") == args.res
        except Exception:
            cached_ok = False
    rec = {"p": p, "bid": bid, "name": name, "slug": slug, "outdir": outdir,
           "use_clean": use_clean, "pipeline_tag": pipeline_tag, "cached_ok": cached_ok,
           "existing": existing, "cond_img": None, "target_img": None, "mask": None, "silk": None}
    if cached_ok and not args.force:
        return rec
    rec["cond_img"] = Image.open(d / ("condition_clean.png" if use_clean else "condition.png")).convert("RGB")
    rec["target_img"] = Image.open(d / ("target_clean.png" if use_clean else "target.png")).convert("RGB")
    rec["mask"] = trim_pad_rgba_mask(Image.open(d / "render.png"), args.res)
    silk_src = d / "silk_1024.png"
    if use_clean and silk_src.exists():
        silk_img = Image.open(silk_src).convert("RGBA")
        if silk_img.size != (args.res, args.res):
            silk_img = silk_img.resize((args.res, args.res), Image.LANCZOS)
        rec["silk"] = silk_img
    return rec


def fix_silk_overlay(silk: Image.Image, mask: Image.Image,
                     on_color=(255, 255, 255), off_color=(31, 77, 70),
                     thresh: int = 40) -> Image.Image:
    """Deterministic silkscreen cleanup before compositing.

    1. Inverted/knockout silk labels (large filled silk boxes with board-colored text,
       e.g. the Arduino Nano/Uno GND markers) are converted back to normal white text
       on a transparent background.
    2. Silkscreen components lying mostly outside the board silhouette are recolored
       dark teal so edge labels stay legible on the white poster background instead of
       appearing as clipped white-on-white fragments.
    """
    import numpy as _np
    arr = _np.asarray(silk.convert("RGBA")).astype(_np.float32)
    a = arr[..., 3].copy()
    m = a > thresh
    try:
        from scipy import ndimage as _ndi
    except Exception:
        _ndi = None
    if _ndi is None or not m.any():
        arr[..., 0] = on_color[0]
        arr[..., 1] = on_color[1]
        arr[..., 2] = on_color[2]
        arr[..., 3] = a
        return Image.fromarray(_np.clip(arr, 0, 255).astype(_np.uint8), "RGBA")

    max_alpha = float(a.max()) if a.max() > 0 else 182.0
    structure = _np.ones((3, 3), dtype=bool)
    lab, _n = _ndi.label(m, structure=structure)
    objs = _ndi.find_objects(lab)
    for i, sl in enumerate(objs, 1):
        if sl is None:
            continue
        ys, xs = sl
        bh, bw = ys.stop - ys.start, xs.stop - xs.start
        if bh < 10 or bw < 14:
            continue
        sub_lab = lab[ys, xs] == i
        area = int(sub_lab.sum())
        fill = area / float(bw * bh)
        # Filled box (inverted/knockout label): solid silk rectangle with knocked-out glyphs.
        if area >= 700 and fill >= 0.5 and bw >= 16 and bh >= 12:
            sub_a = a[ys, xs]
            inner = _np.zeros_like(sub_lab)
            inner[2:-2, 2:-2] = True
            hole = inner & (~sub_lab) & (sub_a < 80)
            if int(hole.sum()) >= 10:
                sub = arr[ys, xs]
                sub[..., 3] = 0.0
                sub[..., 0][hole] = on_color[0]
                sub[..., 1][hole] = on_color[1]
                sub[..., 2][hole] = on_color[2]
                sub[..., 3][hole] = max_alpha
                arr[ys, xs] = sub
                a[ys, xs] = sub[..., 3]

    # Recolor components by whether they sit on the board silhouette.
    bm = _np.asarray(mask.convert("L")) > 128
    m2 = a > thresh
    lab2, _n2 = _ndi.label(m2, structure=structure)
    objs2 = _ndi.find_objects(lab2)
    for i, sl in enumerate(objs2, 1):
        if sl is None:
            continue
        ys, xs = sl
        comp = lab2[ys, xs] == i
        on_frac = float(bm[ys, xs][comp].mean())
        sub = arr[ys, xs]
        if on_frac < 0.5:
            sub[..., 0][comp] = off_color[0]
            sub[..., 1][comp] = off_color[1]
            sub[..., 2][comp] = off_color[2]
            sub[..., 3][comp] = _np.maximum(sub[..., 3][comp], 235.0)
        else:
            sub[..., 0][comp] = on_color[0]
            sub[..., 1][comp] = on_color[1]
            sub[..., 2][comp] = on_color[2]
        arr[ys, xs] = sub
    arr[..., 3] = _np.clip(a, 0, 255)
    return Image.fromarray(_np.clip(arr, 0, 255).astype(_np.uint8), "RGBA")


def tone_blown_metals(img: Image.Image, mask: Image.Image,
                      thresh: float = 200.0, sat_max: float = 28.0,
                      min_area: int = 120, max_frac: float = 0.16,
                      darken: float = 0.74) -> Image.Image:
    """Tone near-white blown-out metal (USB shells, shields) down to brushed steel gray.

    Only large, low-saturation bright regions inside the board silhouette are toned
    (multiplicative shading keeps seams/highlights); tiny specular highlights and
    boards with a genuinely white solder mask (huge bright component) are untouched.
    """
    import numpy as _np
    arr = _np.asarray(img.convert("RGB")).astype(_np.float32)
    bm = _np.asarray(mask.convert("L")) > 128
    board_area = int(bm.sum())
    if board_area < 100:
        return img
    lum = arr.mean(axis=2)
    sat = arr.max(axis=2) - arr.min(axis=2)
    cand = bm & (lum > thresh) & (sat < sat_max)
    if not cand.any():
        return img
    try:
        from scipy import ndimage as _ndi
    except Exception:
        return img
    lab, _n = _ndi.label(cand)
    areas = _np.bincount(lab.ravel())
    keep_ids = [i for i in range(1, len(areas))
                if min_area <= areas[i] <= max_frac * board_area]
    if not keep_ids:
        return img
    keep = _np.isin(lab, keep_ids)
    w = _ndi.gaussian_filter(keep.astype(_np.float32), sigma=1.2)
    soft = (_np.clip((lum - 170.0) / 50.0, 0.0, 1.0)
            * _np.clip((sat_max + 12.0 - sat) / 12.0, 0.0, 1.0)
            * w * bm)
    factor = 1.0 - soft * (1.0 - darken)
    out = arr * factor[..., None]
    out[..., 2] += soft * 6.0
    return Image.fromarray(_np.clip(out, 0, 255).astype(_np.uint8), "RGB")


def postprocess_board(rec: dict[str, Any], raw_imgs: list[Image.Image], args, prompt: str,
                      neg_prompt: str, ti: int) -> dict[str, Any]:
    """Composite silk, alpha mask, save PNGs + meta (runs in background thread pool)."""
    import numpy as _np
    d = pathlib.Path(rec["p"]["dir"])
    outdir: pathlib.Path = rec["outdir"]
    outdir.mkdir(parents=True, exist_ok=True)
    for stale in outdir.glob("*.png"):
        stale.unlink(missing_ok=True)
    silk_src = rec["silk"]
    silk_img = silk_src
    if silk_src is not None and not getattr(args, "no_silk_fix", False):
        try:
            silk_img = fix_silk_overlay(silk_src, rec["mask"])
        except Exception as e:  # noqa: BLE001
            log(f"silk fix fail {rec['bid']}: {type(e).__name__}: {str(e)[:200]}")
            silk_img = silk_src
    mask = rec["mask"]
    bb = mask.getbbox()
    board_bbox = ([round(bb[0] / args.res, 4), round(bb[1] / args.res, 4),
                   round(bb[2] / args.res, 4), round(bb[3] / args.res, 4)]
                  if bb else [0.06, 0.06, 0.94, 0.94])
    mask_arr = _np.asarray(mask)
    silk_alpha_arr = _np.asarray(silk_img.getchannel("A")) if silk_img is not None else None
    made: list[str] = []
    gen_items: list[dict[str, Any]] = []
    for vi, raw in enumerate(raw_imgs):
        img = raw.convert("RGB").resize((args.res, args.res), Image.LANCZOS)
        img.save(outdir / f"raw_notext_{vi:02d}.png", optimize=True)
        if not getattr(args, "no_metal_tone", False):
            try:
                img = tone_blown_metals(img, mask)
            except Exception as e:  # noqa: BLE001
                log(f"metal tone fail {rec['bid']}: {type(e).__name__}: {str(e)[:200]}")
        if silk_img is not None:
            base = img.convert("RGBA")
            base.alpha_composite(silk_img)
            img = base.convert("RGB")
        img.save(outdir / f"raw_{vi:02d}.png", optimize=True)
        rgba = img.convert("RGBA")
        if silk_alpha_arr is not None:
            rgba.putalpha(Image.fromarray(_np.maximum(mask_arr, silk_alpha_arr), "L"))
        else:
            rgba.putalpha(mask)
        out_path = outdir / f"ai_{vi:02d}.png"
        rgba.save(out_path, optimize=True)
        made.append(str(out_path))
        gen_items.append({"path": str(out_path), "label": f"{rec['name']} #{vi}"})
    use_clean = rec["use_clean"]
    shutil.copy2(d / ("condition_clean.png" if use_clean else "condition.png"), outdir / "condition.png")
    shutil.copy2(d / "render.png", outdir / "cad_render.png")
    shutil.copy2(d / ("target_clean.png" if use_clean else "target.png"), outdir / "cad_render_white.png")
    if silk_img is not None:
        silk_img.save(outdir / "silk_overlay.png", optimize=True)
    (outdir / "meta.json").write_text(json.dumps({
        "id": rec["bid"], "slug": rec["slug"], "repo": rec["p"].get("repo"), "relpath": rec["p"].get("relpath"),
        "model": MODEL_ID, "pipeline": rec["pipeline_tag"], "style": args.style,
        "prompt": prompt, "negative_prompt": neg_prompt,
        "seed_base": args.seed + ti * 101, "steps": args.steps, "true_cfg_scale": args.true_cfg,
        "res": args.res, "outputs": [pathlib.Path(x).name for x in made],
        "board_bbox": board_bbox,
        "silkscreen": "deterministic KiCad F.Silkscreen overlay (URL/credit watermarks stripped; knockout labels normalized; off-board labels tinted for white background)" if use_clean else "inline model",
        "metal_tone": not getattr(args, "no_metal_tone", False),
        "provenance": "ai-cad-hybrid (Qwen-Image-Edit-2511 multi-image restyle of KiCad 2D layout + 3D render; alpha mask from KiCad 3D render)",
        "compile": args.compile, "compile_mode": args.compile_mode if args.compile else None,
        "lora_repo": args.lora_repo or None, "lora_weight": args.lora_weight or None,
    }, indent=2), encoding="utf-8")
    compare = None
    if made:
        compare = {"cad": str(d / "target.png"), "ai": made[0], "label": rec["name"]}
    return {"gen_items": gen_items, "compare": compare}


def main() -> None:
    global OUT, GEN
    ap = argparse.ArgumentParser()
    ap.add_argument("--model-dir", default="/content/models/Qwen-Image-Edit-2511")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--ids", default="")
    ap.add_argument("--ids-file", default="")
    ap.add_argument("--variants", type=int, default=1)
    ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--true-cfg", type=float, default=4.0)
    ap.add_argument("--res", type=int, default=1024)
    ap.add_argument("--seed", type=int, default=20261223)
    ap.add_argument("--max-sequence-length", type=int, default=512)
    ap.add_argument("--no-clean", action="store_true")
    ap.add_argument("--style", choices=["photo", "vector"], default="photo")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--out-subdir", default="")
    ap.add_argument("--compile", action="store_true", help="torch.compile the transformer")
    ap.add_argument("--compile-mode", default="reduce-overhead",
                    choices=["default", "reduce-overhead", "max-autotune", "max-autotune-no-cudagraphs"])
    ap.add_argument("--lora-repo", default="", help="HF repo id for distilled LoRA (e.g. lightning)")
    ap.add_argument("--lora-weight", default="", help="LoRA weight filename inside --lora-repo")
    ap.add_argument("--fuse-lora", action="store_true", help="fuse LoRA weights into transformer")
    ap.add_argument("--no-silk-fix", action="store_true", help="disable knockout/off-board silkscreen cleanup")
    ap.add_argument("--no-metal-tone", action="store_true", help="disable blown-out white metal toning")
    ap.add_argument("--post-workers", type=int, default=4)
    ap.add_argument("--prefetch-workers", type=int, default=12)
    args = ap.parse_args()
    if args.out_subdir:
        OUT = pathlib.Path(os.environ.get("MCU_AI_OUT", str(ROOT / "out"))) / args.out_subdir
        GEN = OUT / "generated"

    ROOT.mkdir(parents=True, exist_ok=True)
    GEN.mkdir(parents=True, exist_ok=True)
    targets = collect_targets(args.limit, args.ids, args.ids_file)
    log(f"torch={torch.__version__} cuda={torch.cuda.is_available()} targets={len(targets)} variants={args.variants} "
        f"steps={args.steps} res={args.res} style={args.style} compile={args.compile}/{args.compile_mode}")
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    try:
        torch.set_float32_matmul_precision("high")
        torch.backends.cuda.enable_flash_sdp(True)
        torch.backends.cuda.enable_mem_efficient_sdp(True)
    except Exception:
        pass
    try:
        torch._dynamo.config.cache_size_limit = 32
    except Exception:
        pass

    from diffusers import QwenImageEditPlusPipeline
    model_path = args.model_dir if pathlib.Path(args.model_dir).exists() else MODEL_ID
    log(f"loading pipeline model={model_path}")
    t_load = time.time()
    pipe = QwenImageEditPlusPipeline.from_pretrained(model_path, torch_dtype=torch.bfloat16)
    pipe.to("cuda")
    pipe.set_progress_bar_config(disable=True)
    try:
        pipe.vae.enable_tiling()
    except Exception:
        pass
    log(f"pipeline ready in {time.time() - t_load:.0f}s vram={torch.cuda.memory_allocated() / 1e9:.1f}GB")
    if args.lora_repo and args.lora_weight:
        t_l = time.time()
        try:
            pipe.load_lora_weights(args.lora_repo, weight_name=args.lora_weight, adapter_name="lightning")
            if args.fuse_lora:
                pipe.fuse_lora(adapter_names=["lightning"])
            log(f"loaded LoRA {args.lora_repo}/{args.lora_weight} fuse={args.fuse_lora} in {time.time() - t_l:.0f}s")
        except Exception as e:  # noqa: BLE001
            log(f"LoRA load FAILED: {type(e).__name__}: {str(e)[:300]}")
    if args.compile:
        log(f"torch.compile transformer mode={args.compile_mode} ...")
        t_c = time.time()
        pipe.transformer = torch.compile(pipe.transformer, mode=args.compile_mode, fullgraph=False)
        log(f"compile wrapper ready in {time.time() - t_c:.1f}s (first generation triggers compilation)")

    # RAM preload of all inputs (parallel CPU)
    t_pre = time.time()
    with cf.ThreadPoolExecutor(max_workers=args.prefetch_workers) as ex:
        recs = list(ex.map(lambda p: prepare_input(p, args), targets))
    n_pre = sum(1 for r in recs if not r["cached_ok"] or args.force)
    log(f"preloaded {len(recs)} board inputs into RAM in {time.time() - t_pre:.1f}s (to_generate={n_pre})")

    gen_items: list[dict[str, Any]] = []
    compare: list[dict[str, str]] = []
    post_pool = cf.ThreadPoolExecutor(max_workers=args.post_workers)
    pending: list[cf.Future] = []
    t0 = time.time()
    done = 0
    try:
        for ti, rec in enumerate(recs):
            if rec["cached_ok"] and not args.force:
                for e in rec["existing"][: args.variants]:
                    gen_items.append({"path": str(e), "label": f"{rec['name']} (cached)"})
                compare.append({"cad": str(pathlib.Path(rec["p"]["dir"]) / "target.png"), "ai": str(rec["existing"][0]),
                                "label": rec["name"]})
                continue
            cond = rec["cond_img"]
            target = rec["target_img"]
            if args.style == "vector":
                prompt, neg_prompt = PROMPT_VECTOR, NEG_PROMPT_VECTOR
            else:
                use_clean = rec["use_clean"]
                prompt = PROMPT_CLEAN if use_clean else PROMPT_CLEAN + f" Board: {rec['name'].replace('_', ' ')}."
                neg_prompt = NEG_PROMPT_CLEAN
            raw_imgs: list[Image.Image] = []
            for vi in range(args.variants):
                seed = args.seed + ti * 101 + vi
                g = torch.Generator(device="cuda").manual_seed(seed)
                t_b = time.time()
                try:
                    img = pipe(
                        image=[cond, target], prompt=prompt, negative_prompt=neg_prompt,
                        height=args.res, width=args.res, num_inference_steps=args.steps,
                        true_cfg_scale=args.true_cfg, max_sequence_length=args.max_sequence_length,
                        generator=g,
                    ).images[0]
                except Exception as e:  # noqa: BLE001
                    log(f"generate fail {rec['bid']} v{vi}: {type(e).__name__}: {str(e)[:300]}")
                    break
                raw_imgs.append(img)
                log(f"gpu board={rec['bid']} v{vi} steps={args.steps} {time.time() - t_b:.1f}s "
                    f"({(time.time() - t_b) / max(1, args.steps):.2f}s/step)")
            if raw_imgs:
                fut = post_pool.submit(postprocess_board, rec, raw_imgs, args, prompt, neg_prompt, ti)
                pending.append(fut)
            done += 1
            el = time.time() - t0
            if done % 1 == 0:
                log(f"generated {ti + 1}/{len(targets)} board={rec['bid']} elapsed={el:.0f}s")
            # drain finished post tasks
            still: list[cf.Future] = []
            for f in pending:
                if f.done():
                    try:
                        res = f.result()
                        gen_items.extend(res["gen_items"])
                        if res["compare"]:
                            compare.append(res["compare"])
                    except Exception as e:  # noqa: BLE001
                        log(f"postprocess fail: {type(e).__name__}: {str(e)[:200]}")
                else:
                    still.append(f)
            pending = still
            if done % 8 == 0:
                make_sheet(gen_items[:24], OUT / "showcase_contact_sheet.png")
                make_compare_sheet(compare[:8], OUT / "compare_cad_vs_ai.png")
    finally:
        for f in pending:
            try:
                res = f.result()
                gen_items.extend(res["gen_items"])
                if res["compare"]:
                    compare.append(res["compare"])
            except Exception as e:  # noqa: BLE001
                log(f"postprocess fail at drain: {type(e).__name__}: {str(e)[:200]}")
        post_pool.shutdown(wait=True)

    make_sheet(gen_items[:24], OUT / "showcase_contact_sheet.png")
    make_sheet(gen_items[:64], OUT / "showcase_contact_sheet_64.png")
    make_compare_sheet(compare[:16], OUT / "compare_cad_vs_ai.png")
    summary = {
        "model": MODEL_ID, "targets": len(targets), "images": len(gen_items),
        "seconds": round(time.time() - t0, 1), "steps": args.steps,
        "style": args.style, "pipeline": PIPELINE_VECTOR if args.style == "vector" else PIPELINE,
        "true_cfg_scale": args.true_cfg, "res": args.res,
        "compile": args.compile, "compile_mode": args.compile_mode if args.compile else None,
        "lora_repo": args.lora_repo or None, "lora_weight": args.lora_weight or None,
        "prompt": PROMPT_VECTOR if args.style == "vector" else PROMPT_CLEAN,
        "negative_prompt": NEG_PROMPT_VECTOR if args.style == "vector" else NEG_PROMPT_CLEAN,
        "provenance": "ai-cad-hybrid", "items": gen_items,
    }
    (OUT / "generation_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    log(f"GENERATION DONE images={len(gen_items)} seconds={summary['seconds']}")


if __name__ == "__main__":
    main()
