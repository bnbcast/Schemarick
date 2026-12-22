#!/usr/bin/env python3
"""Original procedural renders of common passives / discrete packages."""
from __future__ import annotations

import math
from typing import Sequence

import numpy as np
from PIL import Image, ImageDraw

from proc_art_core import Art, Color, darken, lighten
from proc_art_parts import GOLD_H, GOLD_V, METAL_H, METAL_V, SILVER_PAD, via

BAND_COLORS = {
    "black": "#111214", "brown": "#6B3D1E", "red": "#C8312B", "orange": "#E47B22", "yellow": "#F2C633",
    "green": "#2E8B4A", "blue": "#2F62C9", "violet": "#7C4BC2", "grey": "#8F96A1", "white": "#F2F2EC",
    "gold": "#C9973E", "silver": "#B8BEC8",
}


def axial_resistor(art: Art, cy: float, x0: float, x1: float, body_x0: float, body_x1: float, body_h: float,
                   bands: Sequence[str] = ("brown", "black", "black", "silver", "brown")) -> None:
    r = body_h / 2
    # soft cast shadow
    art.rrect(body_x0 + 2, cy - r + 5, body_x1 + 5, cy + r + 7, r=r, fill=(0, 0, 0, 70))
    # leads with metallic gradient and shadow
    for sx, ex in ((x0, body_x0 + 10), (body_x1 - 10, x1)):
        art.line([(sx, cy + 2.5), (ex, cy + 2.5)], (0, 0, 0, 58), width=4.8, caps=True)
        art.line([(sx, cy), (ex, cy)], "#8B95A4", width=4.6, caps=True)
        art.line([(sx, cy - 1.1), (ex, cy - 1.1)], "#EEF2F7", width=1.1, caps=True, opacity=0.9)
        art.line([(sx, cy + 1.5), (ex, cy + 1.5)], "#4D5562", width=0.8, caps=True, opacity=0.7)
        art.circle(sx, cy, 3.8, gradient=SILVER_PAD, outline="#6D7581", width=0.5)
        art.circle(sx, cy, 1.6, gradient=METAL_V, outline="#6A7280", width=0.35)
    # body
    art.rrect(body_x0, cy - r, body_x1, cy + r, r=r * 0.92,
              gradient=[(0.0, (118, 92, 55)), (0.10, (188, 155, 101)), (0.30, (238, 210, 157)), (0.52, (222, 190, 133)),
                        (0.78, (173, 139, 88)), (1.0, (105, 80, 46))],
              outline="#5E4A2E", width=1.0, shadow=(0, 2.0, 2.4, 0.3))
    # dipped epoxy end caps
    for ex in (body_x0 + 12, body_x1 - 12):
        art.rrect(ex - 4.5, cy - r + 0.8, ex + 4.5, cy + r - 0.8, r=r * 0.88,
                  gradient=[(0, (120, 96, 60, 70)), (0.5, (255, 244, 214, 65)), (1, (94, 72, 42, 80))], outline=(70, 52, 28, 60), width=0.45)
    # bands clipped to the cylindrical body silhouette
    body_mask = art._mask()
    ImageDraw.Draw(body_mask).rounded_rectangle(art._box(body_x0, cy - r, body_x1, cy + r), radius=art._s(r * 0.92), fill=255)
    n = max(1, len(bands))
    span = body_x1 - body_x0

    def draw_bands(tmp: Art) -> None:
        for i, name in enumerate(bands):
            col = BAND_COLORS.get(str(name).lower(), str(name))
            if i == 3 and str(name).lower() == "silver" and n == 5:
                bx = body_x0 + span * 0.66
            else:
                bx = body_x0 + span * (0.20 + i * (0.58 / max(1, n - 1)))
            bw = max(7.0, body_h * 0.16)
            tmp.rrect(bx - bw / 2, cy - r - 1, bx + bw / 2, cy + r + 1, r=1.2,
                      gradient=[(0, darken(col, 0.35)), (0.28, lighten(col, 0.16)), (0.56, col), (0.84, darken(col, 0.28)), (1, darken(col, 0.42))],
                      outline=darken(col, 0.42), width=0.45, opacity=0.97)
            # specular streak on band
            tmp.line([(bx - bw * 0.2, cy - r * 0.58), (bx - bw * 0.2, cy - r * 0.1)], (255, 255, 255), width=0.8, opacity=0.32, caps=False)

    art.clipped(body_mask, draw_bands)
    # glossy cylinder highlight and lower bounce light
    art.clipped(body_mask, lambda t: (
        t.line([(body_x0 + 22, cy - r * 0.54), (body_x1 - 22, cy - r * 0.54)], (255, 255, 255), width=2.0, opacity=0.28, caps=False),
        t.line([(body_x0 + 26, cy + r * 0.57), (body_x1 - 26, cy + r * 0.57)], (255, 236, 200), width=1.2, opacity=0.30, caps=False),
        t.line([(body_x0 + 10, cy + r * 0.86), (body_x1 - 10, cy + r * 0.86)], (70, 48, 24), width=1.7, opacity=0.34, caps=False),
    ))


def electrolytic_cap(art: Art, cx: float, top_y: float, bottom_y: float, width: float,
                     pin_pos: tuple[float, float], pin_neg: tuple[float, float], marking: str = "470µF 25V") -> None:
    x0, x1 = cx - width / 2, cx + width / 2
    r = min(26.0, width * 0.16)
    # leads down to pins (long enough to be visible below body)
    def lead(px: float, py: float, sx: float, sy: float) -> None:
        art.line([(sx, sy), (px + 1.6, py + 1.6)], (0, 0, 0, 55), width=4.6, caps=True)
        midx = (sx + px) / 2
        art.line([(sx, sy), (px, py)], "#8F99A8", width=4.4, caps=True)
        art.line([(sx - 0.6, sy), (px - 0.6, py - 0.8)], "#F2F5F9", width=1.0, caps=True, opacity=0.9)
        art.line([(px, py), (px, py + 2.0)], "#9EA8B6", width=4.6, caps=True)
        art.circle(px, py, 3.8, gradient=SILVER_PAD, outline="#6B7380", width=0.45)
        art.circle(px, py, 1.5, fill="#4E5662", opacity=0.55)

    lead(pin_neg[0], pin_neg[1], cx - width * 0.18, bottom_y - 4)
    lead(pin_pos[0], pin_pos[1], cx + width * 0.12, bottom_y - 2)
    # body shadow
    art.rrect(x0 + 4, top_y + 8, x1 + 6, bottom_y + 8, r=r + 10, fill=(0, 0, 0, 62))
    # blue PVC sleeve body
    body_mask = art._mask()
    ImageDraw.Draw(body_mask).rounded_rectangle(art._box(x0, top_y + 6, x1, bottom_y), radius=art._s(r + 8), fill=255)
    art._fill(body_mask,
              gradient=[(0.0, "#0A1E45"), (0.12, "#12336B"), (0.27, "#2556A0"), (0.42, "#173D7C"), (0.68, "#0F2B5C"),
                        (0.86, "#081A3B"), (1.0, "#040D21")],
              direction="h", opacity=1.0)
    # bottom concave dark curve for cylindrical silhouette
    art.clipped(body_mask, lambda t: (
        t.ellipse(x0 + 4, bottom_y - 30, x1 - 4, bottom_y + 28, fill="#040C1F", opacity=0.85),
        t.ellipse(x0 + 12, bottom_y - 10, x1 - 12, bottom_y + 26, gradient=[(0, "#1C222D"), (1, "#080A0E")]),
    ))
    # negative stripe on the left side of the sleeve
    stripe_x0, stripe_x1 = x0 + width * 0.085, x0 + width * 0.235
    art.clipped(body_mask, lambda t: (
        t.rrect(stripe_x0, top_y + 42, stripe_x1, bottom_y - 48, r=2.0,
                gradient=[(0, "#D3D8DE"), (0.25, "#F6F7F4"), (0.7, "#C9CED6"), (1, "#9DA4AE")], opacity=0.95),
    ))
    # repeated minus signs in stripe
    for yy in np.linspace(top_y + 90, bottom_y - 90, 7):
        art.rrect(cx - 0.5 - width * 0.36, float(yy) - 2.0, cx + 2.0 - width * 0.36, float(yy) + 2.0, r=0.8, fill="#173B77", opacity=0.9)
    # printed markings on sleeve
    tx = cx + width * 0.055
    fs = max(10.0, width * 0.165)
    def draw_marking(t: Art) -> None:
        t.text(tx, top_y + (bottom_y - top_y) * 0.30, marking.split(" ")[0], size=fs * 1.18, color="#F1F3EE", kind="sans-bold", opacity=0.95)
        rest = " ".join(marking.split(" ")[1:])
        if rest:
            t.text(tx, top_y + (bottom_y - top_y) * 0.31 + fs * 1.25, rest, size=fs, color="#E7EBE7", kind="sans-bold", opacity=0.92)
        t.text(tx, top_y + (bottom_y - top_y) * 0.55, "105°C", size=fs * 0.86, color="#DDE3E0", kind="mono-bold", opacity=0.88)
        t.text(tx, top_y + (bottom_y - top_y) * 0.67, "KY  •  LOW ESR", size=fs * 0.60, color="#BFD0E4", kind="mono", opacity=0.8)
        t.text(tx, top_y + (bottom_y - top_y) * 0.82, "CE  SM", size=fs * 0.56, color="#B7C7DB", kind="mono", opacity=0.75)
    art.clipped(body_mask, draw_marking)
    # sleeve gloss strip
    art.clipped(body_mask, lambda t: (
        t.rrect(x0 + width * 0.31, top_y + 20, x0 + width * 0.375, bottom_y - 24, r=5.0,
                gradient=[(0, (255, 255, 255, 0)), (0.28, (214, 228, 255, 72)), (0.6, (255, 255, 255, 40)), (1, (255, 255, 255, 0))], opacity=1.0),
        t.line([(x0 + width * 0.46, top_y + 46), (x0 + width * 0.46, bottom_y - 42)], (160, 190, 235), width=0.8, opacity=0.22, caps=False),
    ))
    # dark bevel around sleeve
    art.line([(x0 + 7, top_y + 42), (x0 + 7, bottom_y - 42)], "#030A18", width=1.2, opacity=0.6, caps=False)
    art.line([(x1 - 8, top_y + 44), (x1 - 8, bottom_y - 40)], (130, 165, 220), width=0.8, opacity=0.28, caps=False)
    # aluminum top disc
    top_cy = top_y + 18
    art.ellipse(x0 + 2, top_cy - 15, x1 - 2, top_cy + 17, gradient=[(0.0, "#F5F8FB"), (0.45, "#C6CDD7"), (0.8, "#919AA8"), (1.0, "#626B78")], outline="#4B535F", width=1.0)
    art.ellipse(x0 + 9, top_cy - 10, x1 - 9, top_cy + 11, gradient=[(0.0, "#DCE2EA"), (0.55, "#B4BCC8"), (1.0, "#E8ECF1")], opacity=0.85)
    # vent score lines
    for ang in (0, 60, 120):
        a = math.radians(ang)
        dx, dy = math.cos(a) * (width * 0.34), math.sin(a) * 10.5
        art.line([(cx - dx, top_cy - dy), (cx + dx, top_cy + dy)], "#80464A" if ang == 0 else "#8A929D", width=1.0, opacity=0.55, caps=False)
    art.ellipse(cx - width * 0.20, top_cy - 10, cx - width * 0.01, top_cy - 3, fill=(255, 255, 255), opacity=0.42)
    # sleeve lip over top disc
    art.arc(x0 + 1, top_cy - 18, x1 - 1, top_cy + 20, 185, 355, (48, 82, 140), width=3.2, opacity=0.65)
    art.arc(x0 + 4, top_cy - 15, x1 - 4, top_cy + 17, 200, 320, (190, 212, 245), width=0.8, opacity=0.35)


def led_5mm(art: Art, cx: float, top_y: float, body_w: float, body_bottom: float, flange_y: float,
            pin_a: tuple[float, float], pin_k: tuple[float, float], color: str = "#E3392D") -> None:
    x0, x1 = cx - body_w / 2, cx + body_w / 2
    r = body_w / 2
    # legs first (behind flange)
    def leg(px: float, py: float, sx: float, sy: float, longer: bool = False) -> None:
        art.line([(sx, sy), (px + 1.8, py + 1.8)], (0, 0, 0, 60), width=4.6, caps=True)
        art.line([(sx, sy), (px, py)], "#8D97A6", width=4.4, caps=True)
        art.line([(sx - 0.6, sy + 1), (px - 0.6, py - 1)], "#F8FAFD", width=1.0, caps=True, opacity=0.92)
        art.line([(px, py), (px, py + (4.0 if longer else 2.0))], "#A2ACBA", width=4.4, caps=True)
        art.circle(px, py, 3.6, gradient=SILVER_PAD, outline="#68707D", width=0.45)
        art.circle(px, py, 1.4, fill="#4F5763", opacity=0.5)
    leg(pin_k[0], pin_k[1], cx - body_w * 0.16, flange_y - 4, longer=False)
    leg(pin_a[0], pin_a[1], cx + body_w * 0.14, flange_y - 4, longer=True)
    # shadow
    art.ellipse(x0 + 9, top_y + 14, x1 + 12, body_bottom + 14, fill=(0, 0, 0, 58))
    art.rrect(x0 - 13, flange_y - 14, x1 + 13, flange_y + 26, r=11, fill=(0, 0, 0, 55))
    # flange base
    art.rrect(x0 - 12, flange_y - 2, x1 + 12, flange_y + 28, r=10,
              gradient=[(0, darken(color, 0.48)), (0.18, lighten(color, 0.10)), (0.48, color), (0.8, darken(color, 0.28)), (1, darken(color, 0.55))],
              direction="v", outline=darken(color, 0.62), width=1.0)
    art.rrect(x0 - 9, flange_y + 1, x1 + 9, flange_y + 11, r=6, fill=(255, 255, 255, 55), opacity=0.55)
    # dome silhouette mask (capsule upper + slight taper)
    mask = art._mask()
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle(art._box(x0, top_y, x1, body_bottom), radius=art._s(r), fill=255)
    # translucent red epoxy body with depth
    art._fill(mask, gradient=[(0.0, lighten(color, 0.28)), (0.12, lighten(color, 0.12)), (0.34, color), (0.66, darken(color, 0.18)),
                             (0.86, darken(color, 0.42)), (1.0, darken(color, 0.62))], direction="v")
    art._fill(mask, gradient=[(0.0, (255, 210, 190, 70)), (0.12, (255, 255, 255, 90)), (0.28, (255, 255, 255, 20)), (0.62, (90, 0, 0, 35)), (1.0, (40, 0, 0, 90))],
              direction="h", opacity=1.0)
    # inner lead frame / anvil shapes visible through epoxy
    def internals(t: Art) -> None:
        t.rrect(cx - body_w * 0.16, top_y + r * 0.45, cx - body_w * 0.02, body_bottom - 22, r=4,
                gradient=[(0, (255, 215, 185, 100)), (1, (90, 12, 8, 110))], outline=(90, 10, 8, 90), width=0.5)
        t.poly([(cx + 3, body_bottom - 24), (cx + 4, top_y + r * 0.95), (cx + body_w * 0.20, top_y + r * 1.22), (cx + body_w * 0.20, body_bottom - 24)],
               fill=(250, 236, 210, 70), outline=(95, 15, 10, 80), width=0.5)
        t.rrect(cx - 5, top_y + r * 1.65, cx + 5, top_y + r * 1.95, r=1.5, fill=(255, 235, 190, 125), opacity=0.9)
        t.rrect(cx - 11, body_bottom - 62, cx + 11, body_bottom - 50, r=2.0, fill=(60, 5, 5, 95))
        t.line([(cx, top_y + r * 1.98), (cx, body_bottom - 54)], (255, 235, 195, 95), width=0.9, caps=False)

    art.clipped(mask, internals)
    # rim darkening at edges
    art.arc(x0 + 1, top_y + 1, x1 - 1, body_bottom - 1, 20, 160, darken(color, 0.52), width=2.8, opacity=0.7)
    art.arc(x0 + 1, top_y + 1, x1 - 1, body_bottom - 1, 195, 345, lighten(color, 0.46), width=2.0, opacity=0.62)
    # glossy specular highlights
    art.ellipse(x0 + body_w * 0.16, top_y + body_w * 0.18, x0 + body_w * 0.47, top_y + body_w * 0.62,
                gradient=[(0.0, (255, 255, 255, 190)), (0.55, (255, 240, 235, 80)), (1.0, (255, 255, 255, 0))], opacity=0.85)
    art.arc(x0 + body_w * 0.15, top_y + body_w * 0.13, x1 - body_w * 0.19, body_bottom - 14, 195, 262, (255, 255, 255), width=1.5, opacity=0.45)
    art.line([(x0 + body_w * 0.22, top_y + body_w * 0.72), (x0 + body_w * 0.25, body_bottom - 36)], (255, 255, 255), width=1.5, opacity=0.26, caps=False)
    # dark lower inner rim just above flange
    art.ellipse(x0 + 7, body_bottom - 15, x1 - 7, body_bottom + 15, gradient=[(0, (120, 10, 10, 0)), (0.72, (55, 3, 3, 145)), (1, (25, 1, 1, 175))], opacity=0.8)
    # flange rim highlight
    art.arc(x0 - 10, flange_y, x1 + 10, flange_y + 24, 195, 345, (255, 235, 225), width=1.0, opacity=0.35)


def ws2812b(art: Art, cx: float, cy: float, body: float, pins: Sequence[tuple[float, float, str]]) -> None:
    h = body / 2
    # lead frame traces from body corners to pads
    for name, px, py in pins:
        sy = py + (0 if py < cy else 0)
        art.rrect(min(px, cx - h * 0.93) if px < cx else cx + h * 0.93, sy - 8.5,
                  max(px, cx - h * 0.93) if px < cx else px, sy + 8.5, r=2.0,
                  gradient=GOLD_H if abs(px - cx) > h else GOLD_V, outline="#7D5B1F", width=0.6, shadow=(0, 1.4, 1.8, 0.3))
        art.rrect(px - 11.5, py - 13.5, px + 11.5, py + 13.5, r=2.4, gradient=GOLD_V if abs(px - cx) > h else GOLD_H,
                  outline="#75551B", width=0.75, bevel=False)
        art.rrect(px - 8.4, py - 9.8, px + 8.4, py + 9.8, r=1.6, outline=(255, 246, 204, 140), width=0.55)
    # package shadow and body
    art.rrect(cx - h + 2, cy - h + 5, cx + h + 4, cy + h + 7, r=14, fill=(0, 0, 0, 75))
    art.rrect(cx - h, cy - h, cx + h, cy + h, r=13,
              gradient=[(0.0, (71, 76, 86)), (0.10, (47, 51, 60)), (0.45, (28, 31, 37)), (1.0, (12, 13, 17))],
              direction="d2", outline="#050608", width=1.4)
    # inner bevel
    art.rrect(cx - h + 5, cy - h + 5, cx + h - 5, cy + h - 5, r=10, outline=(142, 151, 165, 70), width=0.8)
    art.line([(cx - h + 14, cy - h + 6), (cx + h - 14, cy - h + 6)], (235, 240, 248), width=0.8, opacity=0.32, caps=False)
    # corner orientation chamfer + pin 1 dimple
    art.poly([(cx - h + 14, cy - h + 1), (cx - h + 1, cy - h + 14), (cx - h + 1, cy - h + 1)], fill=(196, 201, 209), opacity=0.85)
    # central circular emitter lens
    lr = body * 0.215
    art.circle(cx, cy, lr + 8, gradient=[(0, (66, 70, 80)), (1, (18, 20, 24))], outline="#08090B", width=1.0)
    art.circle(cx, cy, lr + 4, gradient=[(0.0, (245, 247, 250)), (0.4, (204, 212, 222)), (0.75, (127, 137, 150)), (1.0, (66, 73, 84))], outline="#454B55", width=0.7)
    art.circle(cx, cy, lr, gradient=[(0.0, "#FFF8D6"), (0.35, "#F3E5AA"), (0.68, "#D9BF6A"), (1.0, "#A18437")], outline="#6C5825", width=0.75)
    art.ellipse(cx - lr * 0.68, cy - lr * 0.70, cx + lr * 0.05, cy - lr * 0.05, fill=(255, 255, 255, 175), opacity=0.8)
    # tiny LED dies + bond wires inside lens
    for dx, dy, col in ((-lr * 0.34, -lr * 0.12, "#E5432F"), (lr * 0.26, lr * 0.16, "#3E79DD"), (lr * 0.02, lr * 0.34, "#39A85B")):
        art.rrect(cx + dx - 5, cy + dy - 4, cx + dx + 5, cy + dy + 4, r=1.0, fill=col, opacity=0.85, outline=(30, 20, 10, 110), width=0.35)
        art.line([(cx + dx, cy + dy), (cx, cy - lr * 0.25)], (238, 208, 124), width=0.45, opacity=0.75, caps=False)
    art.circle(cx, cy - lr * 0.25, 2.6, fill="#E7D9A1", opacity=0.75)
    # package marking
    art.text(cx, cy + h * 0.62, "WS2812B", size=max(8.0, body * 0.085), color=(201, 207, 216), kind="mono-bold", opacity=0.72)
    art.text(cx, cy + h * 0.74, "RGB LED  •  5050", size=max(5.5, body * 0.050), color=(139, 147, 160), kind="mono", opacity=0.7)
    # small pin markers near pads
    for name, px, py in pins:
        if name:
            art.text(px - (22 if px > cx else -22), py + (22 if py > cy else -22), name, size=6.0, color="#EDF0E8", opacity=0.85)
