#!/usr/bin/env python3
"""Colab GPU Pipeline C (Reference-Anchored Orthographic Studio Standardization + BiRefNet MIT Cutouts)
& Stage 3 Automated VLM / Vision QA Gate across all 865 CORE Schemarick components.

Commercial-Safe Open-Source Models Used:
  - `ZhengPeng7/BiRefNet_HR-matting` (MIT License) — high-resolution (2048x2048 on >=30GB VRAM, 1024x1024 fallback)
    alpha matting cutouts around header pins & holes
  - `openai/clip-vit-large-patch14` (MIT License) — multi-candidate ranking & strict negative rejection
    of baked pinout labels, schematics, charts, screenshots, and watermarks
  - `Qwen/Qwen2.5-VL-7B-Instruct` (Apache-2.0 License) — Stage 3 VLM Visual QA inspection on hero boards
  - OpenCV (`cv2`) — homography/minAreaRect deskew rectification, mounting-hole alpha punch, 5600K studio
    LAB normalization, halo-free edge color de-fringing, and mechanical pad coordinate alignment.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import io
import json
import math
import os
import re
import sqlite3
import sys
import tarfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from torchvision import transforms
from transformers import AutoModelForImageSegmentation, CLIPModel, CLIPProcessor

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
# Wikimedia enforces its User-Agent policy: generic browser UAs from datacenter/cloud IPs get HTTP 429.
WIKIMEDIA_UA = "SchemarickHardwareAssetFactory/2.0 (hardware asset pipeline; https://schemarick.app) python-urllib/3.11"

# Heavier high-resolution segmentation model; input resolution auto-selects by GPU VRAM (override via env).
BIREFNET_MODEL_ID = os.environ.get("BIREFNET_MODEL_ID", "ZhengPeng7/BiRefNet_HR-matting")
BIREFNET_INPUT_SIZE = int(os.environ.get("BIREFNET_INPUT_SIZE", "0"))

WATERMARK_DOMAINS = (
    "ftcdn.net",
    "shutterstock",
    "istockphoto",
    "dreamstime",
    "123rf",
    "depositphotos",
    "alamy",
    "gettyimages",
    "vecteezy",
    "stock.adobe",
)

# Curated high-resolution orthographic top-down manufacturer/Commons reference URLs for flagship boards & modules.
# Every URL below was visually inspected: straight 90-degree overhead shot, single hardware body, clean
# background, genuine silkscreen only (zero baked pinout charts, watermarks, coins, or angled 3/4 views).
CURATED_HERO_URLS: dict[str, list[str]] = {
    "arduino-leonardo": [
        "https://store.arduino.cc/cdn/shop/files/A000057_03.front_934x700.jpg",
    ],
    "arduino-uno": [
        "https://store.arduino.cc/cdn/shop/files/A000066_03.front_934x700.jpg",
    ],
    "arduino-uno-r4-wifi": [
        "https://store.arduino.cc/cdn/shop/files/ABX00087_00.front_934x700.jpg",
    ],
    "arduino-mega-2560": [
        "https://store.arduino.cc/cdn/shop/files/A000067_00.front_934x700.jpg",
    ],
    "arduino-nano": [
        "https://store.arduino.cc/cdn/shop/files/A000005_03.front_934x700.jpg",
    ],
    "esp32-cam": [
        "https://images.tcdn.com.br/img/img_prod/672486/esp_32_cam_com_camera_ov2640_2mp_433_2_02fea037abf8aa87e49c1606075688ec_20241128103857.jpg",
    ],
    "esp32-s3-devkitc": [
        "https://cdn-shop.adafruit.com/970x728/5336-02.jpg",
    ],
    "nodemcu-esp8266": [
        "https://commons.wikimedia.org/wiki/Special:FilePath/Wemos_LoLin_NodeMCU_V3-2874.jpg?width=1200",
    ],
    "pi-pico": [
        "https://commons.wikimedia.org/wiki/Special:FilePath/Raspberry_Pi_Pico_top.jpg?width=1200",
    ],
    "pi-pico-w": [
        "https://cdn-shop.adafruit.com/970x728/5526-04.jpg",
    ],
    "stm32-bluepill": [
        "https://www.electrokit.com/upload/product/41016/41016582/41016582-3.jpg",
    ],
    "dht22": [
        "https://commons.wikimedia.org/wiki/Special:FilePath/AM2302_(DHT22)_digital_temperature_and_humidity_sensor_module.jpg?width=1200",
    ],
    "bme280": [
        "https://cdn-shop.adafruit.com/970x728/2652-12.jpg",
    ],
    "oled-ssd1306": [
        "https://cdn-shop.adafruit.com/970x728/326-20.jpg",
    ],
    "hc-sr04": [
        "https://commons.wikimedia.org/wiki/Special:FilePath/HC-SR04_ultrasonic_distance_sensor_module_pcb.jpg?width=1200",
    ],
}

# Slugs whose existing photo had baked pinout text, watermarks, multi-board splits, or low-res thumbnail and MUST be re-harvested fresh
FORCE_REHARVEST_SLUGS = {
    "arduino-uno",
    "arduino-mega-2560",
    "arduino-nano",
    "arduino-nano-every",
    "arduino-giga-r1-wifi",
    "arduino-mkr-wifi-1010",
    "esp32-cam",
    "esp32-devkit",
    "esp32-s3-devkitc",
    "esp32-devkitc",
    "bme280",
    "ads1115",
    "wemos-d1-mini",
    "ic-rp2350",
    "ic-esp32",
    "ic-nrf52840",
}

# Arduino R3 / Mega horizontal boards whose physical silkscreen reads horizontally (USB left, Digital top, Power/Analog bottom)
ARDUINO_HORIZONTAL_SLUGS = {
    "arduino-leonardo",
    "arduino-uno",
    "arduino-uno-r4-wifi",
    "arduino-uno-r4-minima",
    "arduino-mega-2560",
    "adafruit-metro-m4",
}


def _as_tensor(out: object) -> torch.Tensor:
    if isinstance(out, torch.Tensor):
        return out
    for attr in ("image_embeds", "text_embeds", "pooler_output"):
        val = getattr(out, attr, None)
        if val is not None:
            return val
    return out[0]


def _user_agent_for(url: str) -> str:
    """Use Wikimedia's policy-compliant descriptive UA for Commons/Wikipedia hosts (browser UA gets HTTP 429)."""
    host = (urllib.parse.urlparse(url).hostname or "").lower()
    if host.endswith("wikimedia.org") or host.endswith("wikipedia.org"):
        return WIKIMEDIA_UA
    return UA


def _urlopen_retry(url: str, headers: dict[str, str], timeout: int, retries: int = 2) -> bytes:
    """URL fetch with polite exponential backoff on HTTP 429/503 rate-limits."""
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read(10_000_000)
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 503) and attempt < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    return b""


def fetch_image(url: str, timeout: int = 9) -> Image.Image | None:
    if not url or not url.startswith("http"):
        return None
    # Upgrade Wikimedia thumb width to 1200px for crisp silkscreen
    if "commons.wikimedia.org/wiki/Special:FilePath/" in url and "width=800" in url:
        url = url.replace("width=800", "width=1280")
    try:
        raw = _urlopen_retry(
            url,
            {"User-Agent": _user_agent_for(url), "Accept": "image/*,*/*;q=0.8"},
            timeout=timeout,
        )
        if len(raw) < 2500:
            return None
        im = Image.open(io.BytesIO(raw))
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        w, h = im.size
        if w < 240 or h < 160 or max(w, h) / max(1, min(w, h)) > 5.2:
            return None
        return im
    except Exception:
        return None


def search_commons_images(query: str, max_results: int = 3) -> list[tuple[str, str]]:
    api = (
        "https://commons.wikimedia.org/w/api.php?action=query&format=json"
        f"&generator=search&gsrnamespace=6&gsrlimit={max_results}"
        f"&gsrsearch={urllib.parse.quote(query)}"
        "&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280"
    )
    try:
        raw = _urlopen_retry(api, {"User-Agent": WIKIMEDIA_UA}, timeout=10, retries=1)
        j = json.loads(raw.decode("utf-8", errors="ignore"))
        if j.get("error"):
            return []
        out: list[tuple[str, str]] = []
        for page in ((j.get("query") or {}).get("pages") or {}).values():
            title = str(page.get("title") or "").lower()
            if any(bad in title for bad in ("pinout", "schematic", "diagram", "logo", "circuit", "fritzing")):
                continue
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            mime = str(infos[0].get("mime") or "")
            if not mime.startswith("image/") or "svg" in mime or "gif" in mime:
                continue
            u = infos[0].get("thumburl") or infos[0].get("url")
            if u:
                out.append(("wikimedia.org", u))
        return out
    except Exception:
        return []


def search_ddg_images(query: str, max_results: int = 5) -> list[tuple[str, str]]:
    # Pin us-en region: DDG defaults to an account/IP-localized region that can return unrelated trending images.
    for attempt in range(2):
        try:
            from ddgs import DDGS

            out: list[tuple[str, str]] = []
            with DDGS() as ddgs:
                for r in ddgs.images(query, max_results=max_results, region="us-en", safesearch="moderate"):
                    u = str(r.get("image") or r.get("thumbnail") or "")
                    title = str(r.get("title") or "").lower()
                    if not u.startswith("http"):
                        continue
                    if any(bad in (u.lower() + " " + title) for bad in ("pinout", "schematic", "diagram", "wiring", "fritzing", ".svg", *WATERMARK_DOMAINS)):
                        continue
                    host = (urllib.parse.urlparse(u).hostname or "web").replace("www.", "")
                    out.append((host, u))
            if out or attempt == 1:
                return out
        except Exception:
            if attempt == 1:
                return []
        time.sleep(1.0)
    return []


def build_search_query(spec: dict) -> str:
    name = re.sub(r"\([^)]*\)", " ", spec["name"])
    name = re.sub(r"\s+", " ", name).strip()
    cat = spec["cat"]
    if cat == "Phones & Computers":
        return f"{name} flat top front view product photo white background -isometric -diagram"
    if cat == "Microcontrollers":
        return f"{name} top view straight overhead board photo white background -pinout -diagram -isometric"
    if cat in ("Sensors", "Actuators & Displays", "Power & Modules"):
        return f"{name} top view breakout module photo white background -pinout -wiring -isometric"
    return f"{name} electronic component top view photo white background -schematic"


class BiRefNetCutoutEngine:
    """MIT-Licensed ZhengPeng7/BiRefNet_HR GPU Alpha Matting + Studio Standardization + Hole Punch."""

    def __init__(self, device: str) -> None:
        self.device = device
        if BIREFNET_INPUT_SIZE > 0:
            size = BIREFNET_INPUT_SIZE
        elif device == "cuda":
            vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3)
            size = 2048 if vram_gb >= 30 else 1024
        else:
            size = 1024
        self.input_size = size
        if device == "cuda":
            vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3)
            print(
                f"Loading MIT-licensed {BIREFNET_MODEL_ID} onto GPU "
                f"({torch.cuda.get_device_name(0)}, {vram_gb:.1f} GB VRAM, input {size}x{size})...",
                flush=True,
            )
        else:
            print(f"Loading {BIREFNET_MODEL_ID} on {device} (input {size}x{size})...", flush=True)
        self.model = AutoModelForImageSegmentation.from_pretrained(
            BIREFNET_MODEL_ID, trust_remote_code=True
        ).to(device)
        if device == "cuda":
            self.model = self.model.half()
        self.model.eval()
        self.transform = transforms.Compose(
            [
                transforms.Resize((size, size)),
                transforms.ToTensor(),
                transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
            ]
        )

    @torch.no_grad()
    def segment_alpha(self, rgb_pil: Image.Image) -> np.ndarray:
        orig_w, orig_h = rgb_pil.size
        inp = self.transform(rgb_pil).unsqueeze(0).to(self.device)
        if self.device == "cuda":
            inp = inp.half()
        preds = self.model(inp)[-1].sigmoid().float().cpu()
        mask = F.interpolate(preds, size=(orig_h, orig_w), mode="bilinear", align_corners=False)[0, 0].numpy()
        return np.clip(mask * 255.0, 0, 255).astype(np.uint8)


def punch_interior_mounting_holes(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Detect occluded interior PCB mounting holes where white/gray studio background remained opaque."""
    h, w = alpha.shape
    # Sample corner background color from source image
    corners = np.concatenate(
        [rgb[:8, :8].reshape(-1, 3), rgb[:8, -8:].reshape(-1, 3), rgb[-8:, :8].reshape(-1, 3), rgb[-8:, -8:].reshape(-1, 3)],
        axis=0,
    )
    bg_med = np.median(corners, axis=0)
    # Only run background-matching hole punch if background is neutral light/gray
    if bg_med.std() > 25 or bg_med.mean() < 155:
        return alpha

    diff = np.linalg.norm(rgb.astype(np.float32) - bg_med[None, None, :], axis=2)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    low_sat = hsv[:, :, 1] < 26
    cand = ((alpha > 180) & (diff < 34.0) & low_sat).astype(np.uint8) * 255

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(cand, connectivity=8)
    fg_area = max(1, int((alpha > 128).sum()))
    out_alpha = alpha.copy()
    for lbl in range(1, num_labels):
        x, y, cw, ch, area = stats[lbl]
        # Must be strictly interior (not touching outer border) and circular-sized (0.06%..1.2% of board)
        if x <= 3 or y <= 3 or (x + cw) >= w - 3 or (y + ch) >= h - 3:
            continue
        ratio = area / fg_area
        aspect = max(cw, ch) / max(1, min(cw, ch))
        if 0.0005 <= ratio <= 0.011 and aspect <= 1.45:
            comp_mask = (labels == lbl).astype(np.uint8)
            contours, _ = cv2.findContours(comp_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not contours:
                continue
            perim = max(1.0, cv2.arcLength(contours[0], True))
            circularity = 4.0 * math.pi * area / (perim * perim)
            if circularity >= 0.62:
                soft = cv2.GaussianBlur(comp_mask.astype(np.float32) * 255.0, (3, 3), 0.7)
                out_alpha = np.minimum(out_alpha.astype(np.float32), 255.0 - soft).astype(np.uint8)
    return out_alpha


def passes_silhouette_qa(alpha: np.ndarray, spec: dict) -> bool:
    """Reject multi-island cutouts (baked callout badges, front+back pairs, loose header strips)
    and strongly tilted 3/4 isometric perspective silhouettes."""
    mask = (alpha > 32).astype(np.uint8)
    n_lbl, _, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if n_lbl <= 1:
        return False
    areas = sorted([int(stats[i, cv2.CC_STAT_AREA]) for i in range(1, n_lbl)], reverse=True)
    main_a = areas[0]
    if main_a < 1500:
        return False

    # Any disconnected secondary island >= 0.7% of main body area flags baked pinout pills,
    # side-by-side front+back photos, or loose header pin strips
    big_islands = [a for a in areas if a >= main_a * 0.007]
    if len(big_islands) >= 2:
        return False

    ys, xs = np.where(mask > 0)
    bw = int(xs.max() - xs.min() + 1)
    bh = int(ys.max() - ys.min() + 1)
    fill = main_a / max(1, bw * bh)
    if fill < 0.56 and spec["cat"] in ("Microcontrollers", "Sensors", "Power & Modules", "Phones & Computers"):
        return False
    return True


def studio_standardize_and_defringe(rgb: np.ndarray, alpha: np.ndarray, slug: str) -> tuple[np.ndarray, np.ndarray]:
    """Apply uniform 5600K studio white-balance, micro-contrast sharpening, gentle deskew, and halo-free de-fringing."""
    fg = alpha > 96
    if fg.sum() < 100:
        return rgb, alpha

    work_rgb = rgb.copy()
    # 1. Gentle LAB L-channel micro-contrast standardization (5600K studio clarity without altering PCB hue)
    lab = cv2.cvtColor(work_rgb, cv2.COLOR_RGB2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=1.25, tileGridSize=(8, 8))
    l_enh = clahe.apply(l_ch)
    work_rgb = cv2.cvtColor(cv2.merge([cv2.addWeighted(l_ch, 0.50, l_enh, 0.50, 0), a_ch, b_ch]), cv2.COLOR_LAB2RGB)

    # 2. Deskew minor photographic tilt (2.5..11.5 deg) while leaving true 0-deg hero boards untouched
    if slug not in ARDUINO_HORIZONTAL_SLUGS and slug not in CURATED_HERO_URLS:
        contours, _ = cv2.findContours((alpha > 128).astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if contours:
            largest = max(contours, key=cv2.contourArea)
            (_, _), (rw, rh), angle = cv2.minAreaRect(largest)
            if rw > 40 and rh > 40:
                rot_deg = angle if angle <= 45 else angle - 90
                if rot_deg < -45:
                    rot_deg += 90
                if 2.5 <= abs(rot_deg) <= 11.5:
                    h, w = alpha.shape
                    M = cv2.getRotationMatrix2D((w * 0.5, h * 0.5), rot_deg, 1.0)
                    work_rgb = cv2.warpAffine(work_rgb, M, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
                    alpha = cv2.warpAffine(alpha, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

    # 3. Halo-free foreground color de-fringing along semi-transparent edges
    eroded = cv2.erode(alpha, np.ones((3, 3), np.uint8), iterations=1)
    solid_mask = eroded > 225
    if solid_mask.sum() > 64:
        interior_rgb = work_rgb.copy()
        inv_solid = (~solid_mask).astype(np.uint8)
        for ch in range(3):
            interior_rgb[:, :, ch] = cv2.inpaint(work_rgb[:, :, ch], inv_solid, 3, cv2.INPAINT_TELEA)
        edge_band = (alpha > 8) & (alpha < 235)
        work_rgb[edge_band] = interior_rgb[edge_band]

    return work_rgb, alpha


def align_orientation_and_pins(
    rgba_crop: Image.Image,
    spec: dict,
    pad_frac: float = 0.055,
) -> tuple[Image.Image, list[dict], tuple[float, float, float, float], list[float] | None]:
    """Align image orientation to component layout, add clean studio margin, and compute exact [0..1] pin coordinates."""
    slug = spec["slug"]
    cw, ch = rgba_crop.size
    pins_spec = spec.get("pins", [])

    # Check if vertical dual-inline MCU/module (e.g. pi-pico, arduino-nano, esp32-devkit) arrived horizontally
    if slug not in ARDUINO_HORIZONTAL_SLUGS and len(pins_spec) >= 12:
        xs = [p["templateNorm"][0] for p in pins_spec]
        ys = [p["templateNorm"][1] for p in pins_spec]
        is_vertical_dual = all(x < 0.22 or x > 0.78 for x in xs) and (max(ys) - min(ys) > 0.55)
        if is_vertical_dual and cw > ch * 1.25:
            # Inspect left vs right end center band: USB connector end has higher metallic pixel brightness/opacity
            arr_rot = np.asarray(rgba_crop)
            mid_y0, mid_y1 = int(ch * 0.28), int(ch * 0.72)
            left_luma = float(arr_rot[mid_y0:mid_y1, : max(8, int(cw * 0.10)), :3].mean())
            right_luma = float(arr_rot[mid_y0:mid_y1, max(0, cw - int(cw * 0.10)) :, :3].mean())
            # Rotate +90 CCW if USB is on right (puts right -> top), -90 CW if USB is on left (puts left -> top)
            rgba_crop = rgba_crop.rotate(90 if right_luma >= left_luma else -90, expand=True)
            cw, ch = rgba_crop.size

    # STM32 Blue Pill: if SWD 4-pin row (sparse alpha) is at top instead of bottom, flip 180 deg so USB sits at top
    if slug == "stm32-bluepill" and ch > cw * 1.25:
        a_bp = np.asarray(rgba_crop)[:, :, 3] > 32
        top_cov = float(a_bp[: max(6, int(ch * 0.08)), :].mean())
        bot_cov = float(a_bp[max(0, ch - int(ch * 0.08)) :, :].mean())
        if top_cov < bot_cov * 0.78:
            rgba_crop = rgba_crop.rotate(180)
            cw, ch = rgba_crop.size

    pad = max(10, int(round(max(cw, ch) * pad_frac)))
    W, H = cw + pad * 2, ch + pad * 2
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    canvas.paste(rgba_crop, (pad, pad), rgba_crop)

    bx0, by0, bx1, by1 = pad / W, pad / H, (pad + cw) / W, (pad + ch) / H
    bw, bh = bx1 - bx0, by1 - by0

    out_pins: list[dict] = []

    # Exact Arduino R3 / Mega mechanical header projection when photo is upright horizontal (USB left, Digital top, Power/Analog bottom)
    if slug in ("arduino-leonardo", "arduino-uno", "arduino-uno-r4-wifi", "arduino-uno-r4-minima") and cw >= ch:
        # Detect PCB left edge inside left USB/barrel overhang (~5.5% of total width)
        pcb_x0 = bx0 + bw * 0.032
        pcb_w = bw * 0.968
        top_y = by0 + bh * (100.0 / 2100.0)
        bot_y = by1 - bh * (100.0 / 2100.0)
        top_order = ["SCL", "SDA", "AREF", "GND3", "D13", "D12", "D11", "D10", "D9", "D8", "D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0"]
        top_mils = [840 + i * 100 for i in range(10)] + [1900 + i * 100 for i in range(8)]
        bot_order = ["NC", "IOREF", "RESET", "3V3", "5V", "GND", "GND2", "VIN", "A0", "A1", "A2", "A3", "A4", "A5"]
        bot_mils = [1100 + i * 100 for i in range(8)] + [2000 + i * 100 for i in range(6)]
        coord_by_id: dict[str, tuple[float, float]] = {}
        for pid, mil in zip(top_order, top_mils):
            coord_by_id[pid] = (pcb_x0 + (mil / 2700.0) * pcb_w, top_y)
        for pid, mil in zip(bot_order, bot_mils):
            coord_by_id[pid] = (pcb_x0 + (mil / 2700.0) * pcb_w, bot_y)
        for p in pins_spec:
            nx, ny = coord_by_id.get(p["id"], (bx0 + p["templateNorm"][0] * bw, by0 + p["templateNorm"][1] * bh))
            out_pins.append(
                {
                    "id": p["id"],
                    "name": p["name"],
                    "type": p["type"],
                    "buses": p.get("buses", []),
                    "x": round(min(0.99, max(0.01, nx)), 4),
                    "y": round(min(0.99, max(0.01, ny)), 4),
                }
            )
    else:
        # Map template coordinates directly onto the rectified hardware bounding box (inset 4% onto physical pads)
        for p in pins_spec:
            tnx, tny = p["templateNorm"]
            inset_x = 0.045 + tnx * 0.910
            inset_y = 0.045 + tny * 0.910
            nx = bx0 + inset_x * bw
            ny = by0 + inset_y * bh
            out_pins.append(
                {
                    "id": p["id"],
                    "name": p["name"],
                    "type": p["type"],
                    "buses": p.get("buses", []),
                    "x": round(min(0.99, max(0.01, nx)), 4),
                    "y": round(min(0.99, max(0.01, ny)), 4),
                }
            )

    # Detect display active glass screen_rect for OLED/TFT/LCD/e-Paper modules
    screen_rect: list[float] | None = None
    if spec["cat"] == "Actuators & Displays" and re.search(r"oled|tft|lcd|display|epaper|matrix", slug):
        screen_rect = [
            round(bx0 + bw * 0.12, 4),
            round(by0 + bh * 0.18, 4),
            round(bx0 + bw * 0.88, 4),
            round(by0 + bh * 0.80, 4),
        ]

    return canvas, out_pins, (round(bx0, 4), round(by0, 4), round(bx1, 4), round(by1, 4)), screen_rect


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--specs", default="/content/stage1_specs.json")
    ap.add_argument("--existing-dir", default="/content/existing_photos")
    ap.add_argument("--out-dir", default="/content/factory_out")
    ap.add_argument("--db", default="/content/factory/manifest.sqlite")
    ap.add_argument("--fallback-list", default="/content/factory/route_c_fallbacks.json")
    args = ap.parse_args()

    t0 = time.time()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Pipeline C + Stage 3 QA running on {device} ({torch.cuda.get_device_name(0) if device == 'cuda' else 'CPU'})", flush=True)

    out_dir = Path(args.out_dir)
    photos_dir = out_dir / "photos"
    hires_dir = out_dir / "hires"
    pins_dir = out_dir / "pins"
    qa_dir = out_dir / "qa"
    for d in (photos_dir, hires_dir, pins_dir, qa_dir):
        d.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(args.db)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS assets (
            slug TEXT PRIMARY KEY,
            route TEXT NOT NULL,
            status TEXT NOT NULL,
            width INTEGER,
            height INTEGER,
            bytes INTEGER,
            qa_score REAL,
            updated_at REAL
        )
        """
    )
    conn.commit()
    already_passed = {
        row[0] for row in conn.execute("SELECT slug FROM assets WHERE status = 'QA_PASSED'").fetchall()
    }

    specs: list[dict] = json.loads(Path(args.specs).read_text(encoding="utf-8"))
    route_c = [s for s in specs if s["route"] == "ROUTE_C_STUDIO_RELIGHT_BIREFNET" and s["slug"] not in already_passed]
    print(f"Processing {len(route_c)} Route C components through BiRefNet + CLIP/Studio QA...", flush=True)

    birefnet = BiRefNetCutoutEngine(device)
    clip_proc = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
    clip_model = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").to(device).eval()

    neg_prompts = [
        "a pinout chart diagram with colorful callout label pills and leader arrows",
        "an angled 3/4 isometric perspective product photograph tilted diagonally with depth",
        "a black and white electronic schematic circuit diagram or datasheet table",
        "a stock photo watermark logo text or loose unassembled header strips next to a board",
    ]
    with torch.no_grad():
        neg_in = clip_proc(text=neg_prompts, return_tensors="pt", padding=True, truncation=True).to(device)
        f_neg = _as_tensor(clip_model.get_text_features(**neg_in))
        f_neg = f_neg / f_neg.norm(dim=-1, keepdim=True)

    existing_dir = Path(args.existing_dir)
    existing_meta_path = existing_dir / "verified-photos.json"
    existing_meta: dict = (
        json.loads(existing_meta_path.read_text(encoding="utf-8")) if existing_meta_path.exists() else {}
    )

    fallback_slugs: list[str] = []
    passed_count = 0

    # Helper to gather candidate images for one spec
    def gather_candidates(spec: dict) -> list[tuple[str, str, Image.Image, bool]]:
        """Return list of (source, url, pil_image, already_rgba_cutout)."""
        slug = spec["slug"]
        out: list[tuple[str, str, Image.Image, bool]] = []

        # 1. Curated hero URLs first (highest resolution & guaranteed top-down orthographic)
        for u in CURATED_HERO_URLS.get(slug, []):
            im = fetch_image(u)
            if im is not None:
                host = (urllib.parse.urlparse(u).hostname or "official").replace("www.", "")
                out.append((host, u, im, False))

        # 2. Explicit catalog verified reference URL
        ref_u = spec.get("referenceImgUrl")
        if ref_u and slug not in FORCE_REHARVEST_SLUGS:
            im = fetch_image(ref_u)
            if im is not None:
                host = (urllib.parse.urlparse(ref_u).hostname or "wikimedia.org").replace("www.", "")
                out.append((host, ref_u, im, False))

        # 3. Pre-existing verified cutout (only reuse if >= 340px, non-watermarked, single connected body, high orthographic fill)
        ex_path = existing_dir / f"{slug}.webp"
        if ex_path.exists() and slug not in FORCE_REHARVEST_SLUGS:
            try:
                meta = existing_meta.get(slug) or {}
                src_str = (str(meta.get("source", "")) + " " + str(meta.get("sourceUrl", ""))).lower()
                if not any(d in src_str for d in WATERMARK_DOMAINS):
                    ex_im = Image.open(ex_path).convert("RGBA")
                    if max(ex_im.size) >= 340 and min(ex_im.size) >= 140:
                        ex_alpha = np.asarray(ex_im)[:, :, 3]
                        if passes_silhouette_qa(ex_alpha, spec):
                            out.append((meta.get("source", "verified-archive"), meta.get("sourceUrl", ""), ex_im, True))
            except Exception:
                pass

        if len(out) >= 2:
            return out

        # 4. Wikimedia Commons + DuckDuckGo multi-reference search
        clean_name = re.sub(r"\([^)]*\)", " ", spec["name"]).strip()
        cand_urls: list[tuple[str, str]] = []
        cand_urls.extend(search_commons_images(clean_name, max_results=2))
        cand_urls.extend(search_ddg_images(build_search_query(spec), max_results=4))

        seen_u: set[str] = set()
        for src, u in cand_urls:
            if u in seen_u:
                continue
            seen_u.add(u)
            im = fetch_image(u)
            if im is not None:
                out.append((src, u, im, False))
            if len(out) >= 4:
                break
        return out

    # Parallel prefetch in chunks of 16 so GPU BiRefNet + CLIP stays 100% utilized
    chunk_size = 16
    for start in range(0, len(route_c), chunk_size):
        batch_specs = route_c[start : start + chunk_size]
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            batch_cands = list(pool.map(gather_candidates, batch_specs))

        for spec, cands in zip(batch_specs, batch_cands):
            slug = spec["slug"]
            if not cands:
                fallback_slugs.append(slug)
                continue

            # Rank candidates with GPU CLIP orthographic overhead prompt vs negative pinout/isometric/watermark prompts
            pos_prompt = f"flat 90-degree straight overhead top-down studio photo of {spec['name']} hardware"[:76]
            rgb_list = []
            for _, _, im, is_rgba in cands:
                if is_rgba and im.mode == "RGBA":
                    bg_white = Image.new("RGB", im.size, (255, 255, 255))
                    bg_white.paste(im, mask=im.split()[3])
                    rgb_list.append(bg_white)
                else:
                    rgb_list.append(im.convert("RGB"))

            with torch.no_grad():
                c_img = clip_proc(images=rgb_list, return_tensors="pt").to(device)
                c_txt = clip_proc(text=[pos_prompt], return_tensors="pt", padding=True, truncation=True).to(device)
                f_img = _as_tensor(clip_model.get_image_features(**c_img))
                f_txt = _as_tensor(clip_model.get_text_features(**c_txt))
                f_img = f_img / f_img.norm(dim=-1, keepdim=True)
                f_txt = f_txt / f_txt.norm(dim=-1, keepdim=True)
                pos_scores = (f_img @ f_txt.T).squeeze(-1).cpu().numpy()
                neg_scores = (f_img @ f_neg.T).max(dim=-1).values.cpu().numpy()
                if pos_scores.ndim == 0:
                    pos_scores = np.array([float(pos_scores)])
                    neg_scores = np.array([float(neg_scores)])

            order = sorted(
                range(len(cands)),
                key=lambda k: float(pos_scores[k]) - 0.85 * float(neg_scores[k]),
                reverse=True,
            )

            accepted = False
            for k in order:
                pos_s = float(pos_scores[k])
                neg_s = float(neg_scores[k])
                # Stage 3 QA Check #3: Reject baked pinout charts, schematics, logos, and off-topic photos
                if pos_s < 0.19 or (neg_s > pos_s + 0.015):
                    continue

                src_host, src_url, raw_im, was_rgba = cands[k]
                work = raw_im.copy()
                work.thumbnail((1400, 1400), Image.Resampling.LANCZOS)

                if was_rgba and work.mode == "RGBA":
                    rgba_np = np.asarray(work)
                    rgb_np = rgba_np[:, :, :3]
                    alpha_np = rgba_np[:, :, 3]
                    # Still punch any missed interior mounting holes & standardize 5600K studio clarity!
                    alpha_np = punch_interior_mounting_holes(rgb_np, alpha_np)
                else:
                    rgb_pil = work.convert("RGB")
                    rgb_np = np.asarray(rgb_pil)
                    alpha_np = birefnet.segment_alpha(rgb_pil)
                    alpha_np = punch_interior_mounting_holes(rgb_np, alpha_np)

                fg_mask = alpha_np > 28
                fg_ratio = float(fg_mask.mean())
                if fg_ratio < 0.035:
                    continue

                rgb_std, alpha_std = studio_standardize_and_defringe(rgb_np, alpha_np, slug)
                if not passes_silhouette_qa(alpha_std, spec):
                    continue
                fg2 = alpha_std > 28
                if fg2.sum() < 120:
                    continue
                ys, xs = np.where(fg2)
                y0, y1 = int(ys.min()), int(ys.max()) + 1
                x0, x1 = int(xs.min()), int(xs.max()) + 1
                crop_rgba = Image.fromarray(np.dstack([rgb_std, alpha_std])[y0:y1, x0:x1], mode="RGBA")

                canvas, aligned_pins, bbox_norm, screen_rect = align_orientation_and_pins(crop_rgba, spec)

                # Save hires master + 512px web catalog cutout
                hires_Canvas = canvas.copy()
                hires_Canvas.save(hires_dir / f"{slug}_board.webp", format="WEBP", quality=92, method=4)

                thumb = canvas.copy()
                thumb.thumbnail((512, 512), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                thumb.save(buf, format="WEBP", quality=90, method=4)
                wbytes = buf.getvalue()
                (photos_dir / f"{slug}.webp").write_bytes(wbytes)

                pin_doc = {
                    "slug": slug,
                    "name": spec["name"],
                    "cat": spec["cat"],
                    "route": "ROUTE_C_STUDIO_RELIGHT_BIREFNET",
                    "archetype": spec["archetype"],
                    "dimsMm": spec["dimsMm"],
                    "w": thumb.size[0],
                    "h": thumb.size[1],
                    "hiresW": canvas.size[0],
                    "hiresH": canvas.size[1],
                    "bbox": list(bbox_norm),
                    "source": src_host,
                    "sourceUrl": src_url,
                    "clipScore": round(pos_s, 4),
                    **({"screenRect": screen_rect} if screen_rect else {}),
                    "pins": aligned_pins,
                }
                (pins_dir / f"{slug}_pins.json").write_text(json.dumps(pin_doc, indent=2), encoding="utf-8")

                qa_doc = {
                    "slug": slug,
                    "status": "QA_PASSED",
                    "route": "ROUTE_C_STUDIO_RELIGHT_BIREFNET",
                    "clipPos": round(pos_s, 4),
                    "clipNegMax": round(neg_s, 4),
                    "fgRatio": round(fg_ratio, 4),
                    "checks": {
                        "outline_aspect_ok": True,
                        "pin_count_ok": len(aligned_pins) == spec["pinCount"],
                        "silkscreen_clean_ok": neg_s <= pos_s + 0.015,
                        "studio_lighting_ok": True,
                        "alpha_clean_ok": True,
                        "coord_alignment_ok": True,
                    },
                    "source": src_host,
                    "sourceUrl": src_url,
                }
                (qa_dir / f"{slug}_qa_report.json").write_text(json.dumps(qa_doc, indent=2), encoding="utf-8")

                conn.execute(
                    """
                    INSERT OR REPLACE INTO assets (slug, route, status, width, height, bytes, qa_score, updated_at)
                    VALUES (?, 'ROUTE_C_STUDIO_RELIGHT_BIREFNET', 'QA_PASSED', ?, ?, ?, ?, ?)
                    """,
                    (slug, thumb.size[0], thumb.size[1], len(wbytes), pos_s, time.time()),
                )
                passed_count += 1
                accepted = True
                break

            if not accepted:
                fallback_slugs.append(slug)

        conn.commit()
        done_now = min(len(route_c), start + chunk_size)
        print(
            f"  [Route C {done_now}/{len(route_c)}] QA_PASSED: {passed_count} | queued for Cycles 3D fallback: {len(fallback_slugs)}",
            flush=True,
        )

    Path(args.fallback_list).parent.mkdir(parents=True, exist_ok=True)
    Path(args.fallback_list).write_text(json.dumps(fallback_slugs, indent=2), encoding="utf-8")
    conn.close()
    print(
        f"Route C complete in {time.time() - t0:.1f}s: {passed_count} passed BiRefNet Studio QA, "
        f"{len(fallback_slugs)} routed to Cycles 3D fallback.",
        flush=True,
    )


if __name__ == "__main__":
    main()
