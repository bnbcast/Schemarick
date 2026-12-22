#!/usr/bin/env python3
"""Self-authored board illustrations: Arduino Uno, ESP32 DevKit, Raspberry Pi Pico."""
from __future__ import annotations

import math
from typing import Sequence

import numpy as np

from proc_art_core import Art, darken, lighten, rgba
from proc_art_parts import (
    GOLD_H, GOLD_V, METAL_H, METAL_V, SILVER_PAD, copper_bus, copper_trace, crystal, dip_ic, draw_pcb,
    mounting_hole, pin_header, poly_mask, qfp_ic, smd_chip, smd_led, soic_ic, solder_pad, tact_button, usb_connector, via,
)

Pin = tuple[str, float, float]


def route45(sx: float, sy: float, ex: float, ey: float) -> list[tuple[float, float]]:
    dx, dy = ex - sx, ey - sy
    if abs(dx) < 0.01 or abs(dy) < 0.01:
        return [(sx, sy), (ex, ey)]
    if abs(dy) >= abs(dx):
        sgn = 1.0 if dy > 0 else -1.0
        m = min(abs(dx), abs(dy) * 0.82)
        a = (dy - sgn * m) / 2.0
        return [(sx, sy), (sx, sy + a), (ex, sy + a + sgn * m), (ex, ey)]
    sgn = 1.0 if dx > 0 else -1.0
    m = min(abs(dy), abs(dx) * 0.82)
    a = (dx - sgn * m) / 2.0
    return [(sx, sy), (sx + a, sy), (sx + a + sgn * m, ey), (ex, ey)]


def fan_traces(art: Art, starts: Sequence[tuple[float, float]], ends: Sequence[tuple[float, float]], color: str,
               width: float = 1.15, opacity: float = 0.62) -> None:
    for (sx, sy), (ex, ey) in zip(starts, ends):
        copper_trace(art, route45(sx, sy, ex, ey), color=color, width=width, opacity=opacity)


def usb_port_b(art: Art, cx: float, cy: float, w: float, h: float) -> None:
    from proc_art_parts import usb_connector

    usb_connector(art, cx, cy, w, h, "usb-b")


def barrel_jack(art: Art, cx: float, cy: float, w: float = 76.0, h: float = 62.0) -> None:
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    art.rrect(x0, y0, x1, y1, r=8, gradient=[(0, (60, 65, 74)), (0.15, (33, 36, 42)), (0.6, (20, 22, 27)), (1, (8, 9, 12))],
              outline="#050608", width=1.2, shadow=(0, 3.0, 3.4, 0.42))
    art.line([(x0 + 6, y0 + 3), (x1 - 8, y0 + 3)], (146, 155, 168), width=0.8, opacity=0.42, caps=False)
    # socket opening facing left
    sx, sy = x0 + w * 0.34, cy
    art.circle(sx, sy, h * 0.39, fill="#0A0C0F", outline="#3E444F", width=1.2)
    art.circle(sx, sy, h * 0.31, gradient=[(0, (8, 9, 12)), (1, (37, 40, 47))], outline="#252930", width=0.8)
    art.circle(sx, sy, 3.2, gradient=GOLD_V, outline="#6C521F", width=0.45)
    art.arc(sx - h * 0.38, sy - h * 0.38, sx + h * 0.38, sy + h * 0.38, 110, 250, (190, 197, 208), width=0.8, opacity=0.36)
    for yy in (y0 + h * 0.25, y1 - h * 0.25):
        art.rrect(x0 + 4, yy - 4, x0 + 10, yy + 4, r=1.2, fill="#5E6672", outline="#383D46", width=0.45)
    art.text(cx + w * 0.23, cy + h * 0.32, "7-12V", size=5.2, color=(205, 211, 220), opacity=0.5, kind="sans-bold")


def elko(art: Art, cx: float, cy: float, r: float = 9.5) -> None:
    art.circle(cx + 1.2, cy + 2.2, r + 0.5, fill=(0, 0, 0, 78))
    art.rrect(cx - r, cy - r, cx + r, cy + r, r=r * 0.35, gradient=[(0, "#262A31"), (0.5, "#16181D"), (1, "#0B0C0F")],
              outline="#060709", width=0.8)
    art.circle(cx, cy, r * 0.86, gradient=[(0.0, "#ECF0F5"), (0.45, "#BCC4D0"), (0.8, "#7F8896"), (1, "#4B525E")], outline="#424852", width=0.6)
    art.line([(cx - r * 0.62, cy - r * 0.2), (cx + r * 0.62, cy - r * 0.2)], "#5A616C", width=0.65, opacity=0.55, caps=False)
    art.line([(cx - r * 0.18, cy - r * 0.62), (cx - r * 0.18, cy + r * 0.56)], "#5A616C", width=0.65, opacity=0.55, caps=False)
    art.arc(cx - r * 0.76, cy - r * 0.76, cx + r * 0.76, cy + r * 0.76, 205, 295, (255, 255, 255), width=0.65, opacity=0.55)


def regulator_sot223(art: Art, cx: float, cy: float, label: str = "NCP1117") -> None:
    # tab up, three gull-wing leads down
    art.rrect(cx - 12, cy - 21, cx + 12, cy - 8, r=1.4, gradient=METAL_V, outline="#5D6572", width=0.6, shadow=(0, 1.2, 1.5, 0.3))
    art.rrect(cx - 15, cy - 11, cx + 15, cy + 11, r=2.0, gradient=[(0, (70, 75, 86)), (0.25, (42, 46, 54)), (1, (18, 20, 24))],
              outline="#08090B", width=0.8, shadow=(0, 1.5, 1.8, 0.34))
    for i in range(3):
        px = cx - 10 + i * 10
        art.rrect(px - 2.4, cy + 9, px + 2.4, cy + 19, r=0.7, gradient=METAL_V, outline="#606875", width=0.4)
        art.rrect(px - 3.3, cy + 17.5, px + 3.3, cy + 22, r=0.6, gradient=SILVER_PAD, outline="#6A727E", width=0.35)
    art.text(cx, cy, label, size=5.2, color=(196, 202, 212), kind="mono-bold", opacity=0.78)


def arduino_uno(width: int, height: int, pins_norm: Sequence[tuple[str, float, float]], ss: int = 3) -> Art:
    art = Art(width, height, ss=ss, seed=11)
    w, h = float(width), float(height)
    pins = [(name, xn * w, yn * h) for name, xn, yn in pins_norm]
    bx0, bx1, by0, by1 = 0.051 * w, 0.949 * w, 0.073 * h, 0.927 * h
    bw, bh = bx1 - bx0, by1 - by0
    outline = [
        (bx0 + 13, by0), (bx1 - 10, by0), (bx1, by0 + 10),
        (bx1, by0 + bh * 0.275), (bx1 - 22, by0 + bh * 0.315), (bx1 - 22, by0 + bh * 0.625), (bx1, by0 + bh * 0.665),
        (bx1, by1 - 13), (bx1 - 13, by1), (bx0 + 14, by1), (bx0, by1 - 13), (bx0, by0 + 13),
    ]
    base = "#0C8A8D"
    draw_pcb(art, outline, base=base, edge="#064B4E", depth=3.0, noise=5.0)
    trace_col = "#42CFC2"
    # ---- copper routing under soldermask ----
    # thick power rail traces
    copper_trace(art, [(bx0 + 14, 0.74 * h), (bx0 + 80, 0.74 * h), (bx0 + 100, 0.69 * h), (bx0 + 100, 0.56 * h)], color=trace_col, width=2.8, opacity=0.45)
    copper_trace(art, [(bx0 + 30, by1 - 14), (bx0 + 160, by1 - 14), (bx0 + 178, by1 - 30)], color=trace_col, width=2.2, opacity=0.42)
    # MCU top pins -> digital header
    top_pins = [p for p in pins if p[2] < h * 0.2]
    bottom_pins = [p for p in pins if p[2] > h * 0.2]
    top_sorted = sorted(top_pins, key=lambda p: p[1])
    starts_top = [(296 + i * 3.1, 136) for i in range(len(top_sorted))]
    fan_traces(art, starts_top, [(p[1], 53.5) for p in top_sorted], trace_col, width=1.05, opacity=0.50)
    # MCU bottom pins -> power/analog headers
    bottom_sorted = sorted(bottom_pins, key=lambda p: p[1])
    starts_bot = [(300 + i * 2.6, 285) for i in range(len(bottom_sorted))]
    fan_traces(art, starts_bot, [(p[1], 326.5) for p in bottom_sorted], trace_col, width=1.05, opacity=0.50)
    # USB interface area -> MCU
    fan_traces(art, [(205, 104), (214, 104), (223, 104), (232, 104), (241, 104)], [(300, 164), (302, 171), (304, 179), (307, 186), (309, 194)],
               trace_col, width=1.0, opacity=0.5)
    fan_traces(art, [(206, 152), (215, 154), (224, 156), (233, 158)], [(297, 206), (297, 214), (299, 222), (299, 230)], trace_col, width=1.0, opacity=0.5)
    # crystal to MCU
    fan_traces(art, [(246, 187), (246, 196), (239, 191)], [(302, 197), (302, 207), (304, 215)], trace_col, width=1.1, opacity=0.55)
    # power regulator to bottom header
    fan_traces(art, [(176, 268), (186, 268), (196, 268), (204, 268)], [(222, 315), (238, 315), (255, 315), (272, 315)], trace_col, width=1.4, opacity=0.48)
    # barrel jack to regulator
    copper_trace(art, [(134, 292), (151, 292), (160, 283), (160, 272)], color=trace_col, width=2.2, opacity=0.5)
    copper_trace(art, [(118, 272), (118, 254), (132, 240), (158, 240), (169, 229)], color=trace_col, width=1.8, opacity=0.45)
    # ICSP & misc signal routing
    fan_traces(art, [(424, 130), (430, 130), (436, 130), (424, 140), (430, 140), (436, 140)], [(455, 118), (462, 122), (468, 128), (457, 145), (462, 151), (469, 156)],
               trace_col, width=1.0, opacity=0.45)
    fan_traces(art, [(342, 150), (348, 148), (354, 154), (360, 150)], [(420, 122), (430, 118), (440, 116), (448, 114)], trace_col, width=0.95, opacity=0.48)
    # long perimeter bus
    for i in range(5):
        off = i * 2.6
        copper_trace(art, [(396 + off, 292), (396 + off, 214), (410 + off, 200), (466, 200)], color=trace_col, width=0.95, opacity=0.4)
    # vias
    for x, y in [(270, 91), (286, 102), (275, 304), (292, 311), (389, 101), (403, 112), (448, 175), (459, 190), (182, 145), (168, 158),
                 (240, 246), (255, 257), (376, 287), (390, 279), (412, 230), (138, 220), (151, 206), (225, 64), (252, 66), (399, 188),
                 (380, 136), (447, 268), (430, 275), (124, 140)]:
        via(art, x, y, r=1.9, ring="#D7B35B", hole="#073F42")
    # mounting holes
    mounting_hole(art, bx0 + 21, by0 + 23, 6.2, base)
    mounting_hole(art, bx0 + 21, by1 - 23, 6.2, base)
    mounting_hole(art, bx1 - 29, by1 - 25, 6.2, base)
    mounting_hole(art, bx1 - 38, by0 + 83, 6.2, base)
    # ---- silk group labels (under parts) ----
    silk = "#F1F3EC"
    art.text(0.648 * w, 80.0, "DIGITAL (PWM~)", size=7.6, color=silk, opacity=0.92, kind="sans-bold")
    art.text(0.535 * w, 300.5, "POWER", size=6.8, color=silk, opacity=0.9, kind="sans-bold")
    art.text(0.806 * w, 300.5, "ANALOG IN", size=6.8, color=silk, opacity=0.9, kind="sans-bold")
    art.text(0.235 * w, 339.5, "ARDUINO UNO", size=10.0, color=silk, opacity=0.92, kind="sans-bold")
    art.text(0.235 * w, 349.2, "www.arduino.cc", size=4.8, color=silk, opacity=0.85, kind="sans-bold")
    # Arduino infinity mark (original geometric mark rendered as two interlocked rings)
    lx, ly = 0.372 * w, 338.5
    art.ellipse(lx - 14, ly - 6.2, lx, ly + 6.2, outline=silk, width=1.9, opacity=0.88)
    art.ellipse(lx, ly - 6.2, lx + 14, ly + 6.2, outline=silk, width=1.9, opacity=0.88)
    art.line([(lx - 6.2, ly - 2.0), (lx + 6.2, ly + 2.0)], silk, width=1.4, opacity=0.88, caps=False)
    # helper silkscreen
    for txt, x, y in [("RESET", 159, 95), ("ICSP", 208, 68), ("ICSP", 435, 111), ("ON", 419, 172), ("L", 411, 190), ("TX", 449, 188), ("RX", 463, 188)]:
        art.text(x, y, txt, size=4.5 if len(txt) > 2 else 4.8, color=silk, opacity=0.84, kind="sans-bold")
    # ---- connectors ----
    usb_port_b(art, 86, 93, 66, 47)
    art.text(86, 121.0, "USB-B", size=4.7, color=silk, opacity=0.8, kind="sans-bold")
    barrel_jack(art, 95, 292, 76, 60)
    tact_button(art, 158, 76, 18)
    # ---- main ATmega328P DIP-28 on socket ----
    cy, body_h, body_w = 210.0, 154.0, 48.0
    ys = np.linspace(cy - body_h * 0.435, cy + body_h * 0.435, 14)
    dip_ic(art, 334, cy, body_w, body_h, [(296, float(y)) for y in ys], [(372, float(y)) for y in ys],
           label="ATMEGA328P", sub="PU  2036", socket=True, lead_len=16.0, font_size=8.2, label_rotate=90)
    # ---- ATmega16U2 + crystal ----
    qfp_ic(art, 218, 130, 32, 8, label="MEGA16U2", sub="", lead=6.0)
    crystal(art, 239, 180, 36, 15)
    # ---- voltage regulator + caps ----
    regulator_sot223(art, 178, 268, "NCP1117")
    elko(art, 177, 201, 9.0)
    elko(art, 200, 207, 8.0)
    elko(art, 165, 238, 7.5)
    # ---- ICSP 2x3 headers ----
    for cx0, cy0 in [(200, 94), (428, 128)]:
        pins_ic = []
        for row in range(2):
            for col in range(3):
                px, py = cx0 + (col - 1) * 8.0, cy0 + (row - 0.5) * 8.0
                pins_ic.append((px, py, f"{row * 3 + col + 1}"))
        pin_header(art, pins_ic, axis="h", kind="male", pad_scale=0.72)
    # reset button housing details / metallic crown already drawn
    # ---- LEDs ----
    for x, y, col in [(414, 176, "#E94532"), (414, 192, "#EDC63D"), (447, 176, "#EDC63D"), (447, 192, "#E94532")]:
        smd_led(art, x, y, 8, 5.5, col, lit=False)
    # ---- SMD passives around board ----
    for x, y, ww, hh, vert, lab in [(264, 128, 10, 5, False, ""), (276, 128, 10, 5, False, ""), (244, 125, 9, 5, False, ""),
                                   (250, 300, 10, 5, False, ""), (262, 300, 10, 5, False, ""), (384, 118, 9, 5, False, ""),
                                   (396, 118, 9, 5, False, ""), (448, 216, 10, 5, True, ""), (460, 216, 10, 5, True, ""),
                                   (170, 166, 9, 5, False, ""), (184, 166, 9, 5, False, ""), (206, 236, 10, 5, False, ""),
                                   (382, 166, 10, 5, True, ""), (394, 166, 10, 5, True, ""), (285, 82, 11, 6, False, ""),
                                   (300, 82, 11, 6, False, ""), (410, 250, 10, 5, False, ""), (423, 250, 10, 5, False, "")]:
        smd_chip(art, x, y, ww, hh, vertical=vert, label=lab)
    # small polyfuse near USB
    art.rrect(144, 108, 162, 119, r=2.0, gradient=[(0, "#E3C240"), (0.5, "#C39C22"), (1, "#8F6D10")], outline="#6E5311", width=0.5, shadow=(0, 1.2, 1.4, 0.3))
    art.text(153, 113.5, "500", size=4.2, color="#3C2C06", kind="mono-bold", opacity=0.75)
    # ---- headers on top of traces ----
    top = sorted(top_pins, key=lambda p: p[1])
    bot = sorted(bottom_pins, key=lambda p: p[1])
    pin_header(art, [(p[1], p[2], p[0]) for p in top], axis="h", kind="female")
    pin_header(art, [(p[1], p[2], p[0]) for p in bot], axis="h", kind="female")
    # pin silkscreen labels
    for name, x, y in top:
        lbl = name.replace("GND3", "GND").replace("GND2", "GND")
        art.text(x, y + 19.5, lbl, size=4.35, color=silk, opacity=0.9, rotate=-90, kind="sans-bold")
    for name, x, y in bot:
        lbl = name.replace("GND2", "GND")
        art.text(x, y - 19.0, lbl, size=4.45, color=silk, opacity=0.9, rotate=-90, kind="sans-bold")
    return art


def esp32_devkit(width: int, height: int, pins_norm: Sequence[tuple[str, float, float]], ss: int = 3) -> Art:
    art = Art(width, height, ss=ss, seed=22)
    w, h = float(width), float(height)
    pins = [(name, xn * w, yn * h) for name, xn, yn in pins_norm]
    bx0, bx1, by0, by1 = 0.079 * w, 0.921 * w, 0.054 * h, 0.946 * h
    # black PCB
    art.rrect(bx0 + 3, by0 + 5, bx1 + 4, by1 + 6, r=10, fill=(0, 0, 0, 88))
    art.rrect(bx0, by0 + 3.0, bx1, by1 + 3.0, r=9, fill="#0A0B0E", outline="#050607", width=1.0)
    board_mask = art._mask()
    from PIL import ImageDraw

    ImageDraw.Draw(board_mask).rounded_rectangle(art._box(bx0, by0, bx1, by1), radius=art._s(9), fill=255)
    art._fill(board_mask, gradient=[(0.0, "#2B303A"), (0.28, "#20232B"), (0.65, "#16181D"), (1.0, "#0E1013")], direction="d2")
    art.add_noise(board_mask, strength=4.0, seed=21)
    art.rrect(bx0 + 0.7, by0 + 0.7, bx1 - 0.7, by1 - 0.7, r=8.6, outline=(125, 137, 155, 80), width=0.65)
    trace_col = "#38506A"
    silk = "#EDF0EA"
    left = sorted([p for p in pins if p[1] < w / 2], key=lambda p: p[2])
    right = sorted([p for p in pins if p[1] >= w / 2], key=lambda p: p[2])
    # copper traces to both headers
    for i, (name, x, y) in enumerate(left):
        sx = 104 + (i % 4) * 5.5
        sy = 232 + (i // 5) * 7.0 + (i % 5) * 2.0
        copper_trace(art, route45(sx, sy, x + 9, y), color=trace_col, width=1.1, opacity=0.56)
    for i, (name, x, y) in enumerate(right):
        sx = 246 - (i % 4) * 5.5
        sy = 232 + (i // 5) * 7.0 + (i % 5) * 2.0
        copper_trace(art, route45(sx, sy, x - 9, y), color=trace_col, width=1.1, opacity=0.56)
    # USB / UART traces to lower chips
    fan_traces(art, [(138, 366), (146, 370), (154, 374), (162, 378)], [(166, 440), (180, 444), (194, 448), (205, 452)], trace_col, width=1.15, opacity=0.54)
    fan_traces(art, [(205, 386), (215, 390), (225, 394), (232, 398)], [(190, 444), (201, 446), (212, 448), (222, 450)], trace_col, width=1.1, opacity=0.5)
    for x, y in [(108, 306), (117, 322), (125, 348), (238, 310), (229, 336), (220, 348), (187, 340), (196, 356), (172, 330),
                 (92, 420), (256, 418), (145, 430), (212, 432), (150, 342), (200, 342), (80, 258), (270, 258)]:
        via(art, x, y, r=1.8, ring="#E0B95D", hole="#0B0C0F")
    # ---- ESP32 WROOM module at top ----
    mx0, mx1, my0, my1 = 96.0, 254.0, 44.0, 230.0
    art.rrect(mx0 + 1, my0 + 3, mx1 + 3, my1 + 3, r=5, fill=(0, 0, 0, 76))
    # antenna substrate
    art.rrect(mx0, my0, mx1, my0 + 52, r=3, gradient=[(0, "#1C2330"), (1, "#10151F")], outline="#080B10", width=0.9)
    # gold meander PCB antenna
    pts = []
    x = mx0 + 13
    y0a, y1a = my0 + 11, my0 + 42
    pts.append((x, y1a))
    up = True
    for i in range(7):
        x += 5.2
        pts.append((x, y0a if up else y1a))
        up = not up
        x += 5.2
        pts.append((x, y0a if up else y1a))
        if i < 6:
            pts.append((x, y0a + 4 if up else y1a - 4))
    pts.extend([(mx1 - 8, y0a), (mx1 - 8, y1a), (mx0 + 8, y1a)])
    art.line(pts, "#B4862E", width=2.6, opacity=0.9, caps=False)
    art.line(pts, "#F3D37A", width=1.45, opacity=0.95, caps=False)
    art.circle(mx0 + 8, my0 + 8, 2.6, gradient=GOLD_V, outline="#6E521B", width=0.4)
    # shield can
    sy0 = my0 + 44
    art.rrect(mx0 + 4, sy0, mx1 - 4, my1 - 4, r=4.5,
              gradient=[(0.0, "#F4F6F9"), (0.18, "#D9DEE6"), (0.48, "#B6BDC8"), (0.76, "#D3D9E2"), (1.0, "#8D95A2")],
              outline="#5D6470", width=1.0, shadow=(0, 2.2, 2.8, 0.42))
    art.rrect(mx0 + 7.5, sy0 + 3.5, mx1 - 7.5, my1 - 7.5, r=3.2, outline=(255, 255, 255, 125), width=0.55)
    art.rrect(mx0 + 7.5, sy0 + 3.5, mx1 - 7.5, my1 - 7.5, r=3.2, outline=(85, 93, 105, 90), width=0.5)
    # brushed metal lines
    for i in range(9):
        yy = sy0 + 14 + i * 13.5
        art.line([(mx0 + 14, yy), (mx1 - 14, yy + 1.2)], (255, 255, 255), width=0.45, opacity=0.14, caps=False)
    art.text(175, 111, "ESP32", size=23, color=(82, 89, 101), kind="sans-bold", opacity=0.86)
    art.text(175, 137, "WROOM-32", size=11.5, color=(95, 103, 116), kind="sans-bold", opacity=0.82)
    art.text(175, 153, "2.4 GHz Wi-Fi + Bluetooth", size=5.4, color=(104, 112, 124), kind="sans-bold", opacity=0.8)
    art.text(175, 166, "CE  •  FCC  •  IC", size=5.0, color=(112, 120, 132), kind="mono-bold", opacity=0.75)
    # QR-like data matrix block + logos (original geometric pattern)
    qx, qy = 120, 180
    for r in range(7):
        for c in range(7):
            if (r * 3 + c * 5 + (r ^ c)) % 3 != 0:
                art.rrect(qx + c * 3.0, qy + r * 3.0, qx + c * 3.0 + 2.2, qy + r * 3.0 + 2.2, r=0.3, fill=(86, 94, 106), opacity=0.8)
    art.text(210, 190, "ESP32-D0WDQ6", size=5.2, color=(98, 106, 119), kind="mono-bold", opacity=0.76)
    art.text(210, 199, "40 MHz  4 MB", size=4.5, color=(108, 116, 128), kind="mono", opacity=0.72)
    # shield corner castellation dimples
    for hx in (mx0 + 9, mx1 - 9):
        for hy in (sy0 + 6, my1 - 10):
            art.circle(hx, hy, 2.2, fill="#8F97A4", outline="#626A77", width=0.4)
            art.circle(hx, hy, 0.9, fill="#5D6572", opacity=0.65)
    # ---- bottom connectors / ICs ----
    usb_connector(art, 175, 454, 54, 29, "micro")
    art.text(175, 476.0, "Micro USB", size=4.5, color=silk, opacity=0.74, kind="sans-bold")
    # CP2102
    qfp_ic(art, 134, 388, 27, 7, label="CP2102", sub="", lead=5.0)
    # AMS1117 regulator body with tab
    art.rrect(208, 378, 244, 398, r=2.0, gradient=[(0, "#3D424C"), (0.3, "#252930"), (1, "#111317")], outline="#08090B", width=0.8, shadow=(0, 1.5, 1.8, 0.35))
    art.rrect(213, 369, 239, 380, r=1.4, gradient=METAL_V, outline="#5E6673", width=0.55)
    for i in range(3):
        px = 216 + i * 8
        art.rrect(px - 2.0, 396, px + 2.0, 406, r=0.5, gradient=METAL_V, outline="#5E6673", width=0.35)
    art.text(226, 388.5, "AMS1117", size=4.6, color=(202, 208, 218), kind="mono-bold", opacity=0.78)
    # EN / BOOT tactile buttons
    tact_button(art, 88, 390, 19)
    tact_button(art, 262, 390, 19)
    art.text(88, 409.5, "EN", size=5.6, color=silk, opacity=0.9)
    art.text(262, 409.5, "BOOT", size=5.6, color=silk, opacity=0.9)
    # SMD passives
    for x, y, ww, hh, vert in [(107, 435, 10, 5, False), (118, 435, 10, 5, False), (84, 360, 9, 5, True), (268, 360, 9, 5, True),
                               (105, 342, 9, 5, False), (115, 342, 9, 5, False), (233, 334, 9, 5, False), (244, 334, 9, 5, False),
                               (153, 408, 8, 4.5, False), (164, 408, 8, 4.5, False), (228, 420, 8, 4.5, False), (240, 420, 8, 4.5, False)]:
        smd_chip(art, x, y, ww, hh, vertical=vert)
    # LEDs
    for x, y, col, lab in [(154, 432, "#EA4B38", "PWR"), (191, 432, "#3E8EE8", "TX")]:
        smd_led(art, x, y, 8, 5.5, col, lit=False)
        art.text(x, y + 8.5, lab, size=4.3, color=silk, opacity=0.82)
    # pin labels inside headers
    for name, x, y in left:
        art.text(x + 13.5, y, name.replace("GPIO", "IO"), size=4.9, color=silk, opacity=0.92, anchor="lm", kind="sans-bold")
    for name, x, y in right:
        art.text(x - 13.5, y, name.replace("GPIO", "IO"), size=4.9, color=silk, opacity=0.92, anchor="rm", kind="sans-bold")
    # headers
    pin_header(art, [(p[1], p[2], p[0]) for p in left], axis="v", kind="female", pad_scale=0.92)
    pin_header(art, [(p[1], p[2], p[0]) for p in right], axis="v", kind="female", pad_scale=0.92)
    # board name near bottom edge / center
    art.text(175, 482.0, "ESP32 DEVKIT V1  •  30-PIN", size=4.8, color=silk, opacity=0.82, kind="sans-bold")
    return art


def pi_pico(width: int, height: int, pins_norm: Sequence[tuple[str, float, float]], ss: int = 3) -> Art:
    art = Art(width, height, ss=ss, seed=33)
    w, h = float(width), float(height)
    pins = [(name, xn * w, yn * h) for name, xn, yn in pins_norm]
    bx0, bx1, by0, by1 = 0.124 * w, 0.876 * w, 0.062 * h, 0.954 * h
    base = "#15704C"
    # board with rounded bottom corners and slightly chamfered top
    outline = [(bx0 + 10, by0), (bx1 - 10, by0), (bx1, by0 + 10), (bx1, by1 - 16), (bx1 - 16, by1), (bx0 + 16, by1), (bx0, by1 - 16), (bx0, by0 + 10)]
    draw_pcb(art, outline, base=base, edge="#083D28", depth=2.6, noise=4.0)
    # inner darker band near edges for soldermask depth
    trace_col = "#45B988"
    silk = "#F0F3ED"
    left = sorted([p for p in pins if p[1] < w / 2], key=lambda p: p[2])
    right = sorted([p for p in pins if p[1] >= w / 2], key=lambda p: p[2])
    # traces from RP2040 to header pads
    for i, (name, x, y) in enumerate(left):
        sx = 91 + (i % 3) * 3.2
        sy = 188 + i * 5.8
        copper_trace(art, route45(sx, sy, x + 7, y), color=trace_col, width=1.0, opacity=0.46)
    for i, (name, x, y) in enumerate(right):
        sx = 144 - (i % 3) * 3.2
        sy = 188 + i * 5.8
        copper_trace(art, route45(sx, sy, x - 7, y), color=trace_col, width=1.0, opacity=0.46)
    # flash/crystal traces + USB
    fan_traces(art, [(108, 250), (114, 252), (120, 254), (126, 256)], [(103, 286), (111, 287), (118, 288), (125, 288)], trace_col, width=1.05, opacity=0.5)
    fan_traces(art, [(101, 160), (99, 166), (103, 171)], [(108, 198), (111, 202), (114, 206)], trace_col, width=1.05, opacity=0.5)
    copper_trace(art, [(100, 56), (100, 74), (105, 82), (116, 94)], color=trace_col, width=1.4, opacity=0.45)
    copper_trace(art, [(135, 56), (135, 74), (131, 82), (126, 94)], color=trace_col, width=1.4, opacity=0.45)
    for x, y in [(80, 116), (87, 132), (155, 120), (148, 136), (94, 170), (142, 176), (84, 240), (152, 236),
                 (96, 342), (140, 344), (86, 376), (150, 378), (102, 408), (134, 410)]:
        via(art, x, y, r=1.7, ring="#DDB95F", hole="#0B3A28")
    # mounting holes (3 on Pico)
    mounting_hole(art, bx0 + 15, by0 + 22, 4.4, base)
    mounting_hole(art, bx1 - 15, by0 + 22, 4.4, base)
    mounting_hole(art, (bx0 + bx1) / 2, by1 - 20, 4.4, base)
    # USB micro top
    usb_connector(art, w / 2, 49, 38, 24, "micro")
    # BOOTSEL button
    tact_button(art, 78, 66, 14)
    art.text(78, 79.5, "BOOTSEL", size=4.1, color=silk, opacity=0.9)
    # RP2040 QFN
    qfp_ic(art, w / 2, 226, 42, 12, label="RP2040", sub="", lead=5.2)
    # flash SOIC-8
    soic_ic(art, w / 2, 286, 27, 32, 4, label="W25Q16", lead=5.0)
    # crystal
    crystal(art, 103, 164, 25, 13)
    art.text(103, 177.5, "12.000", size=4.0, color=silk, opacity=0.82, kind="sans-bold")
    # 3-pin SWD / debug pads
    for i, lab in enumerate(["SWDIO", "GND", "SWCLK"]):
        px, py = 153 + i * 8.5, 330
        art.circle(px, py, 3.1, gradient=SILVER_PAD, outline="#6C7480", width=0.45)
        art.circle(px, py, 1.3, fill="#0A0C0F")
        art.text(px, py + 9.0, lab, size=3.7, color=silk, opacity=0.82)
    # LED
    smd_led(art, w / 2, 360, 8, 5.5, "#E9D34A", lit=False)
    art.text(w / 2, 371.0, "LED", size=4.1, color=silk, opacity=0.85)
    # silk branding and labels
    art.text(w / 2, 392, "Raspberry Pi Pico", size=7.5, color=silk, opacity=0.92)
    art.text(w / 2, 404, "RP2040  •  2 MB", size=4.6, color=silk, opacity=0.85)
    art.text(w / 2, 452, "© 2020 Raspberry Pi", size=4.1, color=silk, opacity=0.72, kind="sans-bold")
    # pin labels inside, horizontal
    for name, x, y in left:
        art.text(x + 12.5, y, name.replace("GND", "GND"), size=4.35, color=silk, opacity=0.93, anchor="lm", kind="sans-bold")
    for name, x, y in right:
        art.text(x - 12.5, y, name, size=4.35, color=silk, opacity=0.93, anchor="rm", kind="sans-bold")
    # castellated edge pads for 40 pins
    for name, x, y in pins:
        edge_x = bx0 if x < w / 2 else bx1
        # edge half-hole notch
        art.circle(edge_x, y, 3.2, fill="#0A2E1E", outline="#0D4A31", width=0.5)
        art.circle(edge_x, y, 2.0, fill="#06170F")
        # plated through pad
        art.circle(x, y, 4.8, gradient=GOLD_V, outline="#7E6025", width=0.55)
        art.circle(x, y, 2.55, fill="#071B12", outline="#4B3C1C", width=0.45)
        art.arc(x - 3.5, y - 3.5, x + 3.5, y + 3.5, 205, 315, (255, 247, 205), width=0.55, opacity=0.72)
    # small SMD passives
    for x, y, ww, hh, vert in [(90, 304, 8, 4.5, False), (100, 304, 8, 4.5, False), (140, 304, 8, 4.5, False),
                               (92, 190, 8, 4.5, True), (144, 188, 8, 4.5, True), (104, 258, 8, 4.5, False),
                               (132, 258, 8, 4.5, False), (92, 426, 9, 5, False), (144, 426, 9, 5, False)]:
        smd_chip(art, x, y, ww, hh, vertical=vert)
    return art
