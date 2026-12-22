#!/usr/bin/env python3
"""Schemarick self-rendered procedural art factory.

All artwork is generated locally by original code (Pillow + NumPy) from package
dimensions, pin coordinates and standard industry conventions. No scraped photos,
no third-party raster images, no diffusion, no license-encumbered source artwork.

Usage:
  python procedural_art_renderer.py --out scratch/pilot_art --slugs arduino-uno,ne555,...
  python procedural_art_renderer.py --out public/hardware-photos --all-core
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np
from PIL import Image

from proc_art_core import Art
from proc_art_boards import arduino_uno, esp32_devkit, pi_pico
from proc_art_modules import bme280, oled_ssd1306
from proc_art_passives import axial_resistor, electrolytic_cap, led_5mm, ws2812b
from proc_art_parts import dip_ic

ASSETS_PATH = ROOT / "public" / "kicad-pack" / "hardware-assets.json"


def render_resistor(w: int, h: int, pins, ss: int = 3) -> Art:
    art = Art(w, h, ss=ss, seed=101)
    cy = float(np.mean([p[2] for p in pins])) if pins else h * 0.5
    sx = sorted([p[1] for p in pins]) if pins else [w * 0.06, w * 0.94]
    x0, x1 = sx[0], sx[-1]
    body_x0, body_x1 = w * 0.255, w * 0.745
    body_h = min(h * 0.46, 58.0)
    axial_resistor(art, cy, x0, x1, body_x0, body_x1, body_h, ("brown", "black", "black", "silver", "brown"))
    return art


def render_capacitor(w: int, h: int, pins, ss: int = 3) -> Art:
    art = Art(w, h, ss=ss, seed=102)
    pos = next((p for p in pins if p[0] == "+"), pins[0] if pins else ("+", w * 0.66, h * 0.92))
    neg = next((p for p in pins if p[0] == "-"), pins[1] if len(pins) > 1 else ("-", w * 0.34, h * 0.87))
    cx = w * 0.5
    top_y = h * 0.082
    bottom_y = h * 0.805
    width = w * 0.70
    electrolytic_cap(art, cx, top_y, bottom_y, width, (pos[1], pos[2]), (neg[1], neg[2]), "470µF 25V")
    return art


def render_led5(w: int, h: int, pins, ss: int = 3) -> Art:
    art = Art(w, h, ss=ss, seed=103)
    a = next((p for p in pins if p[0] == "A"), pins[0] if pins else ("A", w * 0.34, h * 0.93))
    k = next((p for p in pins if p[0] == "K"), pins[1] if len(pins) > 1 else ("K", w * 0.66, h * 0.86))
    body_w = w * 0.59
    cx = w * 0.5
    led_5mm(art, cx, h * 0.078, body_w, h * 0.615, h * 0.598, (a[1], a[2]), (k[1], k[2]), "#E43C2F")
    return art


def render_ws2812b(w: int, h: int, pins, ss: int = 3) -> Art:
    art = Art(w, h, ss=ss, seed=104)
    cx, cy = w * 0.5, h * 0.5
    body = min(w, h) * 0.64
    ws2812b(art, cx, cy, body, pins)
    return art


def render_ne555(w: int, h: int, pins, ss: int = 3) -> Art:
    art = Art(w, h, ss=ss, seed=105)
    left = sorted([p for p in pins if p[1] < w * 0.5], key=lambda p: p[2])
    right = sorted([p for p in pins if p[1] >= w * 0.5], key=lambda p: p[2])
    body_w = w * 0.655
    body_h = h * 0.845
    # Align the body between the top/bottom pin rows.
    pin_ys = [p[2] for p in pins]
    cy = (min(pin_ys) + max(pin_ys)) / 2.0 if pin_ys else h * 0.5
    cx = w * 0.5
    dip_ic(art, cx, cy, body_w, body_h, [(p[1], p[2]) for p in left], [(p[1], p[2]) for p in right],
           label="NE555", sub="TIMER  •  IC", socket=False, lead_len=abs(left[0][1] - (cx - body_w / 2)) + 5.0 if left else 36.0,
           font_size=27.0)
    # tiny pin-1 index and laser batch text near bottom
    art.text(cx, cy - body_h * 0.26, "555", size=17.0, color=(118, 126, 140), kind="mono-bold", opacity=0.62)
    art.text(cx, cy + body_h * 0.33, "TEXAS INSTRUMENTS\nNE555P  •  BATCH 2026", size=7.2, color=(120, 128, 142), kind="mono", opacity=0.62, spacing=1.15)
    return art


SPECIFIC = {
    "arduino-uno": arduino_uno,
    "esp32-devkit": esp32_devkit,
    "pi-pico": pi_pico,
    "bme280": bme280,
    "oled-ssd1306": oled_ssd1306,
}
SPECIAL = {
    "resistor": render_resistor,
    "capacitor": render_capacitor,
    "led-5mm": render_led5,
    "ws2812b": render_ws2812b,
    "ne555": render_ne555,
}


def render_slug(slug: str, rec: dict, ss: int = 3) -> Art:
    w, h = int(rec["w"]), int(rec["h"])
    pins = [(str(p[0]), float(p[1]) * w, float(p[2]) * h) for p in rec.get("pins", [])]
    if slug in SPECIFIC:
        return SPECIFIC[slug](w, h, pins, ss=ss)
    if slug in SPECIAL:
        return SPECIAL[slug](w, h, pins, ss=ss)
    raise KeyError(f"no procedural template yet for {slug}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "scratch" / "pilot_art"))
    ap.add_argument("--slugs", default="arduino-uno,esp32-devkit,pi-pico,bme280,oled-ssd1306,ne555,resistor,capacitor,led-5mm,ws2812b")
    ap.add_argument("--ss", type=int, default=3)
    ap.add_argument("--quality", type=int, default=92)
    ap.add_argument("--png", action="store_true")
    ap.add_argument("--all-core", action="store_true")
    args = ap.parse_args()

    assets = json.loads(ASSETS_PATH.read_text(encoding="utf-8"))
    out = Path(args.out)
    photos = out / "photos"
    qa = out / "qa"
    pngs = out / "png"
    photos.mkdir(parents=True, exist_ok=True)
    qa.mkdir(parents=True, exist_ok=True)
    if args.png:
        pngs.mkdir(parents=True, exist_ok=True)

    slugs = list(assets.keys()) if args.all_core else [s.strip() for s in args.slugs.split(",") if s.strip()]
    t0 = time.time()
    for i, slug in enumerate(slugs, 1):
        if slug not in assets:
            print(f"[{i}/{len(slugs)}] SKIP missing manifest rec {slug}", flush=True)
            continue
        rec = assets[slug]
        t1 = time.time()
        art = render_slug(slug, rec, ss=args.ss)
        rgba = art.finish()
        arr = np.asarray(rgba)
        alpha = arr[..., 3]
        ys, xs = np.where(alpha > 12)
        bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1] if len(xs) else [0, 0, 0, 0]
        cov = float((alpha >= 128).mean())
        webp_path = photos / f"{slug}.webp"
        rgba.save(webp_path, "WEBP", quality=args.quality, method=6, alpha_quality=100)
        if args.png:
            rgba.save(pngs / f"{slug}.png")
        back = np.asarray(Image.open(webp_path).convert("RGBA"))
        rt = int(np.abs(back.astype(np.int16) - arr.astype(np.int16)).max())
        meta = {
            "slug": slug,
            "name": rec.get("name"),
            "w": int(rec["w"]),
            "h": int(rec["h"]),
            "artBbox": bbox,
            "alphaCoverage": round(cov, 5),
            "maxAlpha": int(alpha.max()),
            "file": f"photos/{slug}.webp",
            "bytes": int(webp_path.stat().st_size),
            "route": "ROUTE_SELF_PROCEDURAL",
            "referenceType": "procedural-3d-2.5d",
            "license": "original-self-authored",
            "source": "self-rendered procedural geometry (Pillow/NumPy)",
            "roundtripMaxDiff": rt,
            "qaPassed": bool(alpha.max() > 200 and 0.02 <= cov <= 0.985),
            "renderSec": round(time.time() - t1, 2),
        }
        (qa / f"{slug}.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        print(f"[{i}/{len(slugs)}] {'PASS' if meta['qaPassed'] else 'FAIL'} {slug} {rgba.size} cov={cov:.3f} bytes={meta['bytes']} {meta['renderSec']}s rt={rt}", flush=True)
    print(f"DONE {len(slugs)} in {time.time() - t0:.1f}s -> {photos}", flush=True)


if __name__ == "__main__":
    main()
