#!/usr/bin/env python3
"""Self-authored breakout-module illustrations: BME280 sensor and SSD1306 OLED."""
from __future__ import annotations

from typing import Sequence

import numpy as np
from PIL import Image, ImageDraw

from proc_art_core import Art, darken, lighten
from proc_art_parts import (
    GOLD_H, GOLD_V, METAL_H, METAL_V, SILVER_PAD, copper_trace, draw_pcb, mounting_hole, pin_header,
    poly_mask, smd_chip, solder_pad, via,
)
from proc_art_boards import fan_traces, route45


def chamfer_poly(x0: float, y0: float, x1: float, y1: float, ch: float = 8.0) -> list[tuple[float, float]]:
    return [(x0 + ch, y0), (x1 - ch, y0), (x1, y0 + ch), (x1, y1 - ch), (x1 - ch, y1), (x0 + ch, y1), (x0, y1 - ch), (x0, y0 + ch)]


def bme280(width: int, height: int, pins_norm: Sequence[tuple[str, float, float]], ss: int = 3) -> Art:
    art = Art(width, height, ss=ss, seed=44)
    w, h = float(width), float(height)
    pins = [(name, xn * w, yn * h) for name, xn, yn in pins_norm]
    bx0, bx1, by0, by1 = 0.066 * w, 0.934 * w, 0.073 * h, 0.927 * h
    outline = chamfer_poly(bx0, by0, bx1, by1, 9.0)
    base = "#5E2D94"
    draw_pcb(art, outline, base=base, edge="#2B1149", depth=2.8, noise=4.5)
    trace_col = "#B489EB"
    silk = "#F3F0F7"
    # mounting holes
    for hx, hy in [(bx0 + 17, by0 + 17), (bx1 - 17, by0 + 17), (bx0 + 17, by1 - 17), (bx1 - 17, by1 - 17)]:
        mounting_hole(art, hx, hy, 5.2, base)
    # copper traces under sensor and passives to header
    cy = h * 0.44
    cx = w * 0.50
    header_y = float(np.mean([p[2] for p in pins]))
    for i, (name, px, py) in enumerate(pins):
        sx = cx - 22 + i * 14.5
        sy = cy + 50
        pts = route45(sx, sy, px, py - 12)
        copper_trace(art, pts, color=trace_col, width=1.35, opacity=0.56)
    # extra routed traces to pull-up / decoupling parts
    fan_traces(art, [(cx - 30, cy + 44), (cx - 18, cy + 44), (cx - 4, cy + 44), (cx + 12, cy + 44)],
               [(308, 235), (318, 244), (310, 264), (300, 276)], trace_col, width=1.15, opacity=0.5)
    fan_traces(art, [(cx - 40, cy - 36), (cx - 38, cy - 20), (cx - 38, cy - 4)],
               [(152, 96), (145, 112), (150, 128)], trace_col, width=1.1, opacity=0.48)
    copper_trace(art, [(cx + 44, cy - 26), (319, 118), (319, 180), (322, 200)], color=trace_col, width=1.2, opacity=0.5)
    for x, y in [(176, 208), (285, 94), (322, 160), (296, 258), (188, 268), (345, 218), (134, 184), (112, 250), (290, 298), (365, 270)]:
        via(art, x, y, r=1.9, ring="#E1BD64", hole="#2A1046")
    # ---- metal-lid MEMS sensor ----
    can = 86.0
    x0, y0 = cx - can / 2, cy - can / 2
    art.rrect(x0 + 2.5, y0 + 4.5, x0 + can + 3.5, y0 + can + 5.5, r=5, fill=(0, 0, 0, 88))
    # solder land under can
    art.rrect(x0 - 4.5, y0 - 4.5, x0 + can + 4.5, y0 + can + 4.5, r=4.0, fill="#A88743", opacity=0.52)
    art.rrect(x0, y0, x0 + can, y0 + can, r=4.0,
              gradient=[(0.0, "#F7F8FA"), (0.2, "#D9DDE3"), (0.48, "#B7BDC7"), (0.72, "#D4D8DF"), (1.0, "#8B93A0")],
              direction="d2", outline="#555D69", width=1.15, bevel=False)
    art.rrect(x0 + 3.0, y0 + 3.0, x0 + can - 3.0, y0 + can - 3.0, r=2.4, outline=(255, 255, 255, 135), width=0.65)
    art.rrect(x0 + 3.0, y0 + 3.0, x0 + can - 3.0, y0 + can - 3.0, r=2.4, outline=(86, 94, 105, 95), width=0.5)
    # subtle brushed-metal streaks
    for i in range(7):
        yy = y0 + 8 + i * 11.5
        art.line([(x0 + 8, yy), (x0 + can - 8, yy + 1.0)], (255, 255, 255), width=0.45, opacity=0.16, caps=False)
    # vent hole (barometric pressure port)
    vx, vy = cx + 15, cy + 12
    art.circle(vx, vy, 7.4, gradient=[(0, "#7E8794"), (1, "#CFD5DD")], outline="#535B67", width=0.75)
    art.circle(vx, vy, 4.8, fill="#12151A", outline="#373D46", width=0.65)
    art.circle(vx - 1.2, vy - 1.3, 1.5, fill=(255, 255, 255), opacity=0.25)
    # marking
    art.text(x0 + can * 0.38, y0 + 22, "BME280", size=9.6, color=(72, 80, 92), kind="mono-bold", opacity=0.88)
    art.text(x0 + can * 0.38, y0 + 34, "2.5 × 2.5 mm", size=4.4, color=(92, 100, 112), kind="mono", opacity=0.82)
    art.text(x0 + 15, y0 + can - 15, "3.3V", size=5.4, color=(84, 92, 104), kind="mono-bold", opacity=0.82)
    art.circle(x0 + can - 13, y0 + can - 13, 2.2, fill=(92, 100, 112), opacity=0.8)
    # tiny castellation notches on the can corners
    for px, py in [(x0 + 7, y0 + 7), (x0 + can - 7, y0 + 7), (x0 + 7, y0 + can - 7), (x0 + can - 7, y0 + can - 7)]:
        art.circle(px, py, 2.0, fill="#8B93A0", outline="#626A77", width=0.35)
    # ---- SMD passives (original detailed node) ----
    passives = [
        (cx - 66, cy - 42, 20, 10, False, "C1"), (cx - 61, cy + 52, 18, 9, False, "C2"),
        (cx + 66, cy - 42, 20, 10, True, "R1"), (cx + 86, cy - 22, 19, 9, True, "R2"),
        (cx + 72, cy + 43, 20, 10, False, "R3"), (cx + 52, cy + 68, 18, 9, False, "R4"),
        (cx - 74, cy + 12, 18, 9, True, "C3"), (cx - 92, cy - 18, 16, 8, False, "D1"),
        (cx + 88, cy + 20, 16, 8, True, "C4"), (cx - 40, cy - 62, 16, 8, False, "R5"),
        (cx + 20, cy + 76, 16, 8, False, "R6"),
    ]
    for px, py, pw, ph, vert, lab in passives:
        art.rrect(px - pw / 2 - 2, py - ph / 2 - 2, px + pw / 2 + 2, py + ph / 2 + 2, r=1.2, fill=(0, 0, 0, 46))
        smd_chip(art, px, py, pw, ph, vertical=vert)
        # tiny resistor/cap marking text
        if not vert:
            art.text(px, py, "1002" if lab.startswith("R") else "104", size=min(3.8, ph * 0.36), color=(188, 194, 204), kind="mono-bold", opacity=0.66)
        art.text(px, py + (ph / 2 + 5.0 if not vert else 0), lab, size=4.0, color=silk, opacity=0.8)
    # 3.3V regulator tiny SOT-23-5 near bottom-right
    rx, ry = cx + 86, cy + 70
    art.rrect(rx - 10, ry - 7, rx + 10, ry + 7, r=1.5, gradient=[(0, "#4A505B"), (0.4, "#282C34"), (1, "#121418")], outline="#08090B", width=0.7, shadow=(0, 1.2, 1.5, 0.3))
    for i in range(3):
        art.rrect(rx - 7 + i * 7 - 1.6, ry + 6.5, rx - 7 + i * 7 + 1.6, ry + 12, r=0.4, gradient=SILVER_PAD, outline="#66707C", width=0.3)
    art.text(rx, ry, "3V3", size=3.8, color=(198, 204, 214), kind="mono-bold", opacity=0.72)
    # small i2c level shifter / passives on right side
    # ---- 4-pin header ----
    pin_header(art, sorted([(p[1], p[2], p[0]) for p in pins], key=lambda p: p[0]), axis="h", kind="male", pad_scale=1.0)
    for name, x, y in pins:
        art.text(x, y - 17.5, name, size=5.2, color=silk, opacity=0.94)
    # silk group text
    art.text(bx1 - 56, by1 - 43, "BME280", size=10.0, color=silk, opacity=0.93)
    art.text(bx1 - 56, by1 - 29, "TEMP • HUMIDITY • PRESSURE", size=4.35, color=silk, opacity=0.86)
    art.text(bx1 - 56, by1 - 20, "I2C  •  3.3V", size=4.6, color=silk, opacity=0.82, kind="mono-bold")
    art.text(bx0 + 27, by1 - 13, "GND  VCC  SCL  SDA", size=4.2, color=silk, opacity=0.75)
    # corner silk marks
    for hx, hy in [(bx0 + 17, by0 + 17), (bx1 - 17, by0 + 17), (bx0 + 17, by1 - 17), (bx1 - 17, by1 - 17)]:
        art.arc(hx - 9, hy - 9, hx + 9, hy + 9, 190, 260, silk, width=0.55, opacity=0.45)
    return art


def oled_ssd1306(width: int, height: int, pins_norm: Sequence[tuple[str, float, float]], ss: int = 3) -> Art:
    art = Art(width, height, ss=ss, seed=55)
    w, h = float(width), float(height)
    pins = [(name, xn * w, yn * h) for name, xn, yn in pins_norm]
    bx0, bx1, by0, by1 = 0.068 * w, 0.932 * w, 0.071 * h, 0.929 * h
    outline = chamfer_poly(bx0, by0, bx1, by1, 9.0)
    base = "#1B4F9E"
    draw_pcb(art, outline, base=base, edge="#09204B", depth=2.8, noise=4.2)
    trace_col = "#72ADF2"
    silk = "#F2F4F7"
    # mounting holes
    for hx, hy in [(bx0 + 18, by0 + 18), (bx1 - 18, by0 + 18), (bx0 + 18, by1 - 18), (bx1 - 18, by1 - 18)]:
        mounting_hole(art, hx, hy, 5.6, base)
    # traces from header pins down to ribbon / display
    hdr_y = float(np.mean([p[2] for p in pins]))
    for i, (name, px, py) in enumerate(pins):
        mid_x = 150 + i * 70
        pts = route45(px, py + 12, mid_x, 96.0) + route45(mid_x, 96.0, mid_x + (i - 1.5) * 6, 110.0)
        copper_trace(art, pts, color=trace_col, width=1.4, opacity=0.58)
    # ribbon connector traces around bottom
    fan_traces(art, [(212, 354), (226, 356), (240, 357), (254, 357), (268, 357), (282, 356), (298, 354)],
               [(190, 372), (208, 374), (226, 375), (244, 375), (262, 375), (280, 374), (304, 370)], trace_col, width=1.2, opacity=0.5)
    fan_traces(art, [(100, 355), (115, 356), (130, 357)], [(168, 378), (178, 379), (188, 380)], trace_col, width=1.15, opacity=0.48)
    fan_traces(art, [(402, 356), (417, 356), (432, 355)], [(336, 379), (346, 378), (356, 378)], trace_col, width=1.15, opacity=0.48)
    for x, y in [(140, 94), (170, 96), (204, 100), (304, 100), (342, 96), (374, 94), (410, 118), (96, 130), (100, 330),
                 (418, 130), (414, 328), (384, 352), (122, 352), (190, 390), (318, 390), (332, 266), (176, 262)]:
        via(art, x, y, r=1.9, ring="#D7B25A", hole="#0D2A59")
    # ---- header ----
    pin_header(art, sorted([(p[1], p[2], p[0]) for p in pins], key=lambda p: p[0]), axis="h", kind="female", pad_scale=1.0)
    for name, x, y in pins:
        art.text(x, y - 18.0, name, size=6.0, color=silk, opacity=0.95)
    # ---- OLED glass assembly ----
    gx0, gx1, gy0, gy1 = 58.0, 454.0, 102.0, 364.0
    # glass module shadow
    art.rrect(gx0 + 3, gy0 + 5, gx1 + 5, gy1 + 6, r=9, fill=(0, 0, 0, 96))
    # outer metal/black bezel
    art.rrect(gx0, gy0, gx1, gy1, r=8.5, gradient=[(0.0, "#50555F"), (0.05, "#262A31"), (0.18, "#0B0D11"), (0.86, "#0A0C10"), (1.0, "#30343C")],
              outline="#030405", width=1.3)
    art.rrect(gx0 + 2.0, gy0 + 2.0, gx1 - 2.0, gy1 - 2.0, r=7.0, outline=(155, 165, 180, 95), width=0.6)
    # active glass
    ix0, ix1, iy0, iy1 = gx0 + 13, gx1 - 13, gy0 + 11, gy1 - 13
    glass_mask = art._mask()
    ImageDraw.Draw(glass_mask).rounded_rectangle(art._box(ix0, iy0, ix1, iy1), radius=art._s(3.2), fill=255)
    art._fill(glass_mask, gradient=[(0.0, "#17253B"), (0.24, "#0B1322"), (0.6, "#050A13"), (1.0, "#0A0F19")], direction="d2")
    # subtle pixel-matrix texture and off-state pixels
    def glass_detail(t: Art) -> None:
        # faint row/column grid
        for gx in np.arange(ix0 + 3, ix1, 6.2):
            t.line([(float(gx), iy0 + 1), (float(gx), iy1 - 1)], (92, 122, 158), width=0.32, opacity=0.14, caps=False)
        for gy in np.arange(iy0 + 3, iy1, 6.2):
            t.line([(ix0 + 1, float(gy)), (ix1 - 1, float(gy))], (92, 122, 158), width=0.32, opacity=0.12, caps=False)
        # diagonal glossy reflection bands
        t.poly([(ix0 + 20, iy0), (ix0 + 130, iy0), (ix0 + 40, iy1), (ix0, iy1), (ix0, iy1 - 84)], fill=(150, 190, 235), opacity=0.10)
        t.poly([(ix0 + 152, iy0), (ix0 + 206, iy0), (ix0 + 118, iy1), (ix0 + 66, iy1)], fill=(190, 220, 250), opacity=0.055)
        t.poly([(ix1 - 30, iy0), (ix1, iy0), (ix1, iy0 + 32)], fill=(220, 235, 255), opacity=0.12)
        # thin bright edge bounce
        t.rrect(ix0 + 1.5, iy0 + 1.5, ix1 - 1.5, iy1 - 1.5, r=2.5, outline=(130, 170, 220, 90), width=0.6)
        # ribbon shadow over glass bottom
        t.rrect(230, iy1 - 4, 282, iy1 + 18, r=2, fill=(0, 0, 0, 80))
    art.clipped(glass_mask, glass_detail)
    # inner glossy bezel highlights
    art.line([(gx0 + 8, gy0 + 2.6), (gx1 - 8, gy0 + 2.6)], (233, 238, 246), width=0.8, opacity=0.42, caps=False)
    art.line([(gx0 + 3.0, gy0 + 8), (gx0 + 3.0, gy1 - 8)], (220, 228, 240), width=0.65, opacity=0.28, caps=False)
    art.line([(gx0 + 8, gy1 - 2.6), (gx1 - 8, gy1 - 2.6)], (0, 0, 0), width=1.2, opacity=0.75, caps=False)
    # glass protection film tab (small blue pull-tab at top-right corner)
    art.poly([(gx1 - 29, gy0 + 1.5), (gx1 - 4, gy0 + 1.5), (gx1 - 7, gy0 + 12), (gx1 - 31, gy0 + 10)], fill="#4E8AD1", opacity=0.85, outline="#234E84", width=0.45)
    art.text(gx1 - 17, gy0 + 6.4, "PULL", size=3.8, color="#EAF2FF", opacity=0.95, kind="sans-bold")
    # FPC ribbon cable below glass
    art.rrect(222, gy1 - 4, 290, gy1 + 27, r=3.0, gradient=[(0, "#D4913A"), (0.35, "#B97628"), (0.8, "#92571B"), (1, "#6C3B10")],
              outline="#4A280A", width=0.8, shadow=(0, 1.8, 2.2, 0.36))
    # polyimide darker stiffener band
    art.rrect(226, gy1 + 16, 286, gy1 + 25, r=1.8, fill="#2A211D", outline="#15100E", width=0.5, opacity=0.9)
    for i in range(14):
        px = 233 + i * 3.55
        art.line([(px, gy1 + 17.5), (px, gy1 + 25)], "#E1BB62", width=1.1, opacity=0.85, caps=False)
    # tiny SMD decoupling/charge-pump parts on PCB
    for px, py, pw, ph, vert, lab in [(118, 341, 17, 9, False, "C1"), (394, 341, 17, 9, False, "C2"),
                                     (442, 110, 10, 6, True, "C3"), (72, 110, 10, 6, True, "C4"),
                                     (398, 382, 16, 8, False, "C5"), (105, 382, 16, 8, False, "R1"),
                                     (414, 378, 15, 8, False, "R2")]:
        smd_chip(art, px, py, pw, ph, vertical=vert)
        art.text(px, py + (ph / 2 + 4.5 if not vert else 0), lab, size=4.1, color=silk, opacity=0.8)
    # tiny SOT-23 regulator near bottom left
    art.rrect(150, 372, 168, 384, r=1.4, gradient=[(0, "#4B515C"), (0.4, "#282C33"), (1, "#111316")], outline="#08090B", width=0.6, shadow=(0, 1.0, 1.4, 0.3))
    for i in range(3):
        art.rrect(153 + i * 6 - 1.5, 383, 153 + i * 6 + 1.5, 389, r=0.4, gradient=SILVER_PAD, outline="#66707C", width=0.3)
    # silk text
    art.text(256, 384, '0.96" OLED  •  SSD1306', size=7.2, color=silk, opacity=0.93)
    art.text(256, 395, "128 × 64  •  I2C  •  3.3V", size=4.9, color=silk, opacity=0.86, kind="mono-bold")
    # small header pin labels on board silk already above
    return art
