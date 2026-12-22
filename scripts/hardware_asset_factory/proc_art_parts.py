#!/usr/bin/env python3
"""Reusable component primitives for the self-authored art renderer."""
from __future__ import annotations

import math
from typing import Sequence

import numpy as np
from PIL import Image, ImageDraw

from proc_art_core import Art, Color, darken, lighten, mix, rgba

METAL_V = [(0.0, (251, 253, 255)), (0.18, (221, 227, 235)), (0.46, (174, 183, 196)), (0.74, (207, 214, 224)), (1.0, (122, 131, 145))]
METAL_H = [(0.0, (126, 135, 148)), (0.2, (206, 213, 223)), (0.48, (238, 242, 248)), (0.72, (183, 191, 203)), (1.0, (122, 131, 145))]
GOLD_V = [(0.0, (255, 245, 190)), (0.3, (242, 206, 108)), (0.62, (196, 150, 58)), (1.0, (126, 88, 26))]
GOLD_H = [(0.0, (140, 100, 34)), (0.25, (232, 192, 94)), (0.55, (255, 232, 158)), (0.8, (197, 150, 58)), (1.0, (120, 82, 24))]
SILVER_PAD = [(0.0, (244, 247, 251)), (0.45, (186, 194, 205)), (1.0, (118, 126, 138))]


def poly_mask(art: Art, pts: Sequence[tuple[float, float]]) -> Image.Image:
    m = art._mask()
    ImageDraw.Draw(m).polygon([(art._s(x), art._s(y)) for x, y in pts], fill=255)
    return m


def draw_pcb(art: Art, pts: Sequence[tuple[float, float]], base: Color = "#0B8589", edge: Color | None = None,
             depth: float = 2.6, shadow: bool = True, noise: float = 4.5, inner_line: bool = True) -> None:
    edge = edge or darken(base, 0.48)
    sp = [(x, y + depth) for x, y in pts]
    art.poly(sp, fill=darken(edge, 0.25), outline=darken(edge, 0.42), width=1.0,
             shadow=(0, 3.2, 5.0, 0.34) if shadow else None)
    art.poly(pts, gradient=[(0.0, lighten(base, 0.10)), (0.42, base), (1.0, darken(base, 0.10))],
             direction="d2", outline=darken(edge, 0.2), width=1.05)
    if inner_line:
        art.line(pts, lighten(base, 0.28), width=0.55, opacity=0.55, closed=True, caps=False)
        art.line([(p[0], p[1] + depth) for p in pts], darken(edge, 0.35), width=0.9, opacity=0.8, closed=True, caps=False)
    if noise > 0:
        art.add_noise(poly_mask(art, pts), strength=noise, seed=int(sum(abs(x) + abs(y) for x, y in pts[:4])) + 7)


def copper_trace(art: Art, pts: Sequence[tuple[float, float]], color: Color = "#23A79B", width: float = 1.35,
                 opacity: float = 0.82) -> None:
    if len(pts) < 2:
        return
    art.line(pts, darken(color, 0.28), width=width + 0.7, opacity=opacity * 0.75, caps=False)
    art.line(pts, color, width=width, opacity=opacity, caps=False)
    art.line(pts, lighten(color, 0.32), width=max(0.45, width * 0.30), opacity=opacity * 0.7, caps=False)


def copper_bus(art: Art, start: tuple[float, float], end: tuple[float, float], count: int, spacing: float = 2.6,
               color: Color = "#23A79B", width: float = 1.1, bend: float = 0.35, axis: str = "v") -> None:
    """Parallel 45-degree routed traces between two points."""
    sx, sy = start
    ex, ey = end
    dx, dy = ex - sx, ey - sy
    for i in range(count):
        off = (i - (count - 1) / 2) * spacing
        if axis == "v":
            x0, x1 = sx + off, ex + off
            b = sy + (ey - sy) * bend
            diag = min(abs(dy) * 0.22, 26.0)
            sgn = 1.0 if x1 >= x0 else -1.0
            pts = [(x0, sy), (x0, b), (x0 + sgn * abs(x1 - x0) * 0.5, b + diag * 0.5), (x1 - sgn * abs(x1 - x0) * 0.5, b + diag * 0.5), (x1, b + diag), (x1, ey)]
        else:
            y0, y1 = sy + off, ey + off
            b = sx + (ex - sx) * bend
            diag = min(abs(dx) * 0.22, 26.0)
            sgn = 1.0 if y1 >= y0 else -1.0
            pts = [(sx, y0), (b, y0), (b + diag * 0.5, y0 + sgn * abs(y1 - y0) * 0.5), (b + diag * 0.5, y1 - sgn * abs(y1 - y0) * 0.5), (b + diag, y1), (ex, y1)]
        copper_trace(art, pts, color=color, width=width, opacity=0.62)


def via(art: Art, x: float, y: float, r: float = 2.0, ring: Color = "#D8B45F", hole: Color = "#0A1B1D") -> None:
    art.circle(x, y, r + 0.7, gradient=GOLD_V, outline=darken(ring, 0.35), width=0.45)
    art.circle(x, y, r * 0.48, fill=hole, outline=(0, 0, 0, 110), width=0.35)
    art.arc(x - r * 0.7, y - r * 0.7, x + r * 0.7, y + r * 0.7, 200, 310, lighten(ring, 0.55), width=0.4, opacity=0.85)


def solder_pad(art: Art, x: float, y: float, w: float = 5.0, h: float = 5.0, kind: str = "round", gold: bool = False) -> None:
    grad = GOLD_V if gold else SILVER_PAD
    grad_h = GOLD_H if gold else METAL_H
    if kind == "round":
        art.circle(x, y, min(w, h) / 2, gradient=grad, outline=(86, 66, 26) if gold else (80, 88, 100), width=0.45)
    else:
        art.rrect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, r=min(w, h) * 0.18, gradient=grad, outline=(86, 66, 26) if gold else (80, 88, 100), width=0.45)


def mounting_hole(art: Art, x: float, y: float, r: float = 6.0, board: Color = "#0B8589") -> None:
    art.circle(x, y, r + 1.8, fill=darken(board, 0.22), outline=darken(board, 0.42), width=0.55)
    art.circle(x, y, r + 1.1, gradient=GOLD_V, opacity=0.95)
    art.circle(x, y, r, fill="#0D1116", outline=(0, 0, 0, 200), width=0.6)
    art.ellipse(x - r * 0.82, y - r * 0.82, x + r * 0.18, y + r * 0.18, fill=(0, 0, 0, 0))
    art.arc(x - r * 1.10, y - r * 1.10, x + r * 1.10, y + r * 1.10, 185, 305, lighten(board, 0.56), width=0.55, opacity=0.8)
    art.arc(x - r, y - r, x + r, y + r, 10, 120, (255, 255, 255), width=0.6, opacity=0.18)


def group_pins(pins: Sequence[tuple[float, float, str]], axis: str) -> list[list[tuple[float, float, str]]]:
    if not pins:
        return []
    ordered = sorted(pins, key=lambda p: (p[0], p[1]) if axis == "h" else (p[1], p[0]))
    coords = [p[0] if axis == "h" else p[1] for p in ordered]
    diffs = [b - a for a, b in zip(coords, coords[1:]) if b - a > 0.5]
    pitch = float(np.median(diffs)) if diffs else 14.0
    groups: list[list[tuple[float, float, str]]] = [[ordered[0]]]
    for p, prev in zip(ordered[1:], ordered[:-1]):
        d = (p[0] - prev[0]) if axis == "h" else (p[1] - prev[1])
        if d > pitch * 1.72 or d < -0.5:
            groups.append([p])
        else:
            groups[-1].append(p)
    return groups


def pin_header(art: Art, pins: Sequence[tuple[float, float, str]], axis: str = "h", kind: str = "female",
               body: Color = "#14161B", gold: bool = True, pad_scale: float = 1.0) -> None:
    groups = group_pins(pins, axis)
    for grp in groups:
        if axis == "h":
            coords = [p[0] for p in grp]
            cy = float(np.mean([p[1] for p in grp]))
            pitch = float(np.median(np.diff(sorted(coords)))) if len(coords) > 1 else 14.0
            half_body = min(9.0, max(5.4, pitch * 0.52))
            x0, x1 = min(coords) - half_body, max(coords) + half_body
            y0, y1 = cy - half_body, cy + half_body
            art.rrect(x0, y0, x1, y1, r=1.8, gradient=[(0, lighten(body, 0.24)), (0.35, body), (1, darken(body, 0.28))],
                      outline=darken(body, 0.4), width=0.75, shadow=(0, 1.6, 2.2, 0.38), bevel=False)
            art.line([(x0 + 2, y0 + 1.2), (x1 - 2, y0 + 1.2)], lighten(body, 0.48), width=0.5, opacity=0.55, caps=False)
        else:
            coords = [p[1] for p in grp]
            cx = float(np.mean([p[0] for p in grp]))
            pitch = float(np.median(np.diff(sorted(coords)))) if len(coords) > 1 else 14.0
            half_body = min(9.0, max(5.4, pitch * 0.52))
            x0, x1 = cx - half_body, cx + half_body
            y0, y1 = min(coords) - half_body, max(coords) + half_body
            art.rrect(x0, y0, x1, y1, r=1.8, gradient=[(0, lighten(body, 0.24)), (0.35, body), (1, darken(body, 0.28))],
                      outline=darken(body, 0.4), width=0.75, shadow=(0, 1.6, 2.2, 0.38), bevel=False)
            art.line([(x0 + 1.2, y0 + 2), (x0 + 1.2, y1 - 2)], lighten(body, 0.48), width=0.5, opacity=0.55, caps=False)
        for x, y, _ in grp:
            if kind == "female":
                r = 3.0 * pad_scale
                art.rrect(x - r - 0.8, y - r - 0.8, x + r + 0.8, y + r + 0.8, r=1.0, fill=darken(body, 0.25),
                          outline=lighten(body, 0.25), width=0.4)
                art.rrect(x - r, y - r, x + r, y + r, r=0.8, fill="#030405", outline="#2C3038", width=0.4)
                if axis == "h":
                    art.rrect(x - r * 0.75, y - r * 0.5, x + r * 0.75, y - r * 0.08, r=0.35, gradient=GOLD_V, opacity=0.92)
                    art.rrect(x - r * 0.75, y + r * 0.22, x + r * 0.75, y + r * 0.55, r=0.3, gradient=GOLD_H, opacity=0.75)
                else:
                    art.rrect(x - r * 0.5, y - r * 0.75, x - r * 0.08, y + r * 0.75, r=0.35, gradient=GOLD_H, opacity=0.92)
                    art.rrect(x + r * 0.22, y - r * 0.75, x + r * 0.55, y + r * 0.75, r=0.3, gradient=GOLD_V, opacity=0.75)
            elif kind == "cast":
                art.circle(x, y, 3.2 * pad_scale, gradient=GOLD_V if gold else SILVER_PAD, outline="#5F4617" if gold else "#5A626E", width=0.45)
                art.circle(x, y, 1.25 * pad_scale, fill="#0B0D10")
            else:
                s = 2.6 * pad_scale
                art.rrect(x - s - 0.7, y - s - 0.7, x + s + 0.7, y + s + 0.7, r=0.5, fill=darken(body, 0.3))
                art.rrect(x - s, y - s, x + s, y + s, r=0.45, gradient=GOLD_H if axis == "h" else GOLD_V,
                          outline="#6E511B", width=0.4)
                art.line([(x - s * 0.55, y - s * 0.55), (x + s * 0.45, y - s * 0.55)], (255, 250, 215, 180), width=0.45, caps=False)


def silk_labels(art: Art, labels: Sequence[tuple[float, float, str]], size: float = 5.0, color: Color = "#F1F3EC",
                rotate: float = 0.0, opacity: float = 0.92, kind: str = "sans-bold", anchors: str = "mm") -> None:
    for x, y, txt in labels:
        if txt:
            art.text(x, y, txt, size=size, color=color, opacity=opacity, rotate=rotate, kind=kind, anchor=anchors)


def dip_ic(art: Art, cx: float, cy: float, body_w: float, body_h: float, pins_left: Sequence[tuple[float, float]],
           pins_right: Sequence[tuple[float, float]], label: str = "", sub: str = "", socket: bool = False,
           lead_len: float = 12.0, font_size: float = 11.0, notch: bool = True, label_rotate: float = 0.0) -> None:
    x0, x1 = cx - body_w / 2, cx + body_w / 2
    y0, y1 = cy - body_h / 2, cy + body_h / 2
    # Leads + solder pads
    for px, py in list(pins_left) + list(pins_right):
        sx = x0 - lead_len if px < cx else x1
        ex = px - 3.0 if px < cx else px + 3.0
        art.rrect(min(sx, ex), py - 2.1, max(sx, ex), py + 2.1, r=0.8,
                  gradient=METAL_V, outline="#5E6672", width=0.45, shadow=(0, 1.0, 1.2, 0.28))
        art.rrect(px - 3.6, py - 3.2, px + 3.6, py + 3.2, r=1.0, gradient=SILVER_PAD, outline="#69717D", width=0.45)
        art.line([(px - 2.6, py - 1.9), (px + 2.3, py - 1.9)], (255, 255, 255, 150), width=0.45, caps=False)
    if socket:
        sk = 4.2
        art.rrect(x0 - sk, y0 - sk, x1 + sk, y1 + sk, r=4.0, fill="#101215", outline="#3C414A", width=0.8,
                  shadow=(0, 2.4, 3.0, 0.42), bevel=True)
        # socket pin receptacles
        for px, py in list(pins_left) + list(pins_right):
            if x0 - sk < px < x1 + sk:
                art.rrect(px - 2.5, py - 2.0, px + 2.5, py + 2.0, r=0.6, fill="#060708", outline="#4A4F59", width=0.35)
    art.rrect(x0, y0, x1, y1, r=3.0, gradient=[(0.0, (68, 73, 83)), (0.16, (43, 47, 55)), (0.55, (29, 32, 38)), (1.0, (16, 18, 22))],
              direction="d2", outline="#0C0D10", width=1.0, shadow=(0, 2.2, 3.0, 0.42))
    # beveled top face
    art.rrect(x0 + 1.2, y0 + 1.2, x1 - 1.2, y1 - 1.2, r=2.4, gradient=[(0, (96, 103, 115, 95)), (0.13, (50, 54, 62, 30)), (0.8, (0, 0, 0, 0))],
              outline=None, width=0.4)
    art.line([(x0 + 3.2, y0 + 1.8), (x1 - 3.2, y0 + 1.8)], (210, 218, 230), width=0.6, opacity=0.35, caps=False)
    art.line([(x1 - 1.8, y0 + 3.2), (x1 - 1.8, y1 - 3.2)], (0, 0, 0), width=0.6, opacity=0.35, caps=False)
    if notch:
        nr = min(body_w * 0.18, 8.5)
        art.ellipse(cx - nr, y0 - nr * 0.62, cx + nr, y0 + nr * 0.82, gradient=[(0, (8, 9, 12)), (1, (33, 36, 43))],
                    outline="#555C68", width=0.55)
        art.arc(cx - nr, y0 - nr * 0.45, cx + nr, y0 + nr * 0.95, 10, 170, (190, 198, 211), width=0.45, opacity=0.35)
    # pin 1 index
    art.circle(x0 + max(7.0, body_w * 0.18), y0 + max(8.0, body_h * 0.075), 2.2, gradient=[(0, (80, 86, 97)), (1, (12, 13, 16))],
               outline="#6C7482", width=0.45)
    if label:
        art.text(cx, cy - (2.0 if sub else 0.0), label, size=font_size, color=(218, 223, 231), kind="mono-bold", opacity=0.88, rotate=label_rotate)
    if sub:
        art.text(cx, cy + font_size * 0.92, sub, size=max(4.5, font_size * 0.62), color=(150, 158, 171), kind="mono", opacity=0.85, rotate=label_rotate)


def qfp_ic(art: Art, cx: float, cy: float, body: float, pins_per_side: int, label: str = "", sub: str = "",
           lead: float = 6.0) -> None:
    h = body / 2
    # leads on four sides
    for side in range(4):
        for i in range(pins_per_side):
            t = (i + 0.5) / pins_per_side
            if side == 0:
                x, y = cx - h + t * body, cy - h
                art.rrect(x - 1.0, y - lead, x + 1.0, y + 1.5, r=0.35, gradient=METAL_V, outline="#5A626D", width=0.3)
            elif side == 1:
                x, y = cx + h, cy - h + t * body
                art.rrect(x - 1.5, y - 1.0, x + lead, y + 1.0, r=0.35, gradient=METAL_H, outline="#5A626D", width=0.3)
            elif side == 2:
                x, y = cx - h + t * body, cy + h
                art.rrect(x - 1.0, y - 1.5, x + 1.0, y + lead, r=0.35, gradient=METAL_V, outline="#5A626D", width=0.3)
            else:
                x, y = cx - h, cy - h + t * body
                art.rrect(x - lead, y - 1.0, x + 1.5, y + 1.0, r=0.35, gradient=METAL_H, outline="#5A626D", width=0.3)
    art.rrect(cx - h, cy - h, cx + h, cy + h, r=3.0, gradient=[(0, (65, 70, 80)), (0.18, (42, 46, 54)), (0.6, (27, 30, 36)), (1, (14, 16, 20))],
              direction="d2", outline="#0A0B0E", width=1.0, shadow=(0, 2.0, 2.6, 0.4))
    art.rrect(cx - h + 1.2, cy - h + 1.2, cx + h - 1.2, cy + h - 1.2, r=2.4, outline=(140, 150, 166, 55), width=0.5)
    art.circle(cx - h + body * 0.2, cy - h + body * 0.2, max(1.6, body * 0.035), fill="#0B0C0F", outline="#69707D", width=0.4)
    if label:
        art.text(cx, cy - (1.5 if sub else 0), label, size=max(6.0, body * 0.22), color=(212, 218, 226), kind="mono-bold", opacity=0.86)
    if sub:
        art.text(cx, cy + body * 0.18, sub, size=max(4.5, body * 0.12), color=(148, 155, 168), kind="mono", opacity=0.8)


def soic_ic(art: Art, cx: float, cy: float, w: float, h: float, pins_per_side: int, label: str = "", lead: float = 6.0) -> None:
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    pitch = h * 0.78 / max(1, pins_per_side - 1) if pins_per_side > 1 else 0
    for i in range(pins_per_side):
        py = cy + (i - (pins_per_side - 1) / 2) * pitch if pins_per_side > 1 else cy
        for sx in (x0 - lead, x1):
            art.rrect(sx, py - 1.4, sx + lead, py + 1.4, r=0.45, gradient=METAL_H, outline="#5C6470", width=0.3)
    art.rrect(x0, y0, x1, y1, r=2.0, gradient=[(0, (62, 67, 77)), (0.25, (37, 41, 48)), (1, (17, 19, 23))],
              outline="#0B0C0F", width=0.8, shadow=(0, 1.6, 2.0, 0.35))
    art.line([(x0 + 2, y0 + 1.0), (x1 - 2, y0 + 1.0)], (230, 235, 245), width=0.45, opacity=0.35, caps=False)
    art.circle(x0 + w * 0.16, y0 + h * 0.22, min(1.8, h * 0.08), fill="#0A0B0E", outline="#6A7280", width=0.35)
    if label:
        art.text(cx, cy, label, size=max(5.0, min(w * 0.2, h * 0.28)), color=(212, 218, 226), kind="mono-bold", opacity=0.85)


def smd_chip(art: Art, cx: float, cy: float, w: float, h: float, body: Color = "#1B1E24", vertical: bool = False,
             label: str = "") -> None:
    pad = max(1.8, min(w, h) * 0.20)
    if vertical:
        art.rrect(cx - w / 2, cy - h / 2, cx + w / 2, cy - h / 2 + pad, r=0.5, gradient=SILVER_PAD, outline="#69717D", width=0.3)
        art.rrect(cx - w / 2, cy + h / 2 - pad, cx + w / 2, cy + h / 2, r=0.5, gradient=SILVER_PAD, outline="#69717D", width=0.3)
        art.rrect(cx - w / 2, cy - h / 2 + pad * 0.6, cx + w / 2, cy + h / 2 - pad * 0.6, r=1.0,
                  gradient=[(0, lighten(body, 0.22)), (0.5, body), (1, darken(body, 0.3))], outline="#0C0D10", width=0.4)
    else:
        art.rrect(cx - w / 2, cy - h / 2, cx - w / 2 + pad, cy + h / 2, r=0.5, gradient=SILVER_PAD, outline="#69717D", width=0.3)
        art.rrect(cx + w / 2 - pad, cy - h / 2, cx + w / 2, cy + h / 2, r=0.5, gradient=SILVER_PAD, outline="#69717D", width=0.3)
        art.rrect(cx - w / 2 + pad * 0.6, cy - h / 2, cx + w / 2 - pad * 0.6, cy + h / 2, r=1.0,
                  gradient=[(0, lighten(body, 0.22)), (0.5, body), (1, darken(body, 0.3))], outline="#0C0D10", width=0.4)
    if label:
        art.text(cx, cy, label, size=max(3.8, min(w, h) * 0.32), color=(205, 210, 218), kind="mono", opacity=0.8)


def tact_button(art: Art, cx: float, cy: float, size: float = 18.0, label: str = "") -> None:
    s = size / 2
    art.rrect(cx - s, cy - s, cx + s, cy + s, r=2.2, fill="#D7DCE4", outline="#737B87", width=0.55, opacity=0.85)
    art.rrect(cx - s * 0.85, cy - s * 0.85, cx + s * 0.85, cy + s * 0.85, r=1.8, gradient=METAL_H, outline="#5C6470", width=0.7,
              shadow=(0, 1.6, 1.8, 0.35))
    art.circle(cx, cy, s * 0.43, gradient=[(0, (48, 52, 60)), (0.5, (24, 27, 32)), (1, (9, 10, 13))], outline="#5D6572", width=0.55)
    art.arc(cx - s * 0.45, cy - s * 0.45, cx + s * 0.45, cy + s * 0.45, 205, 310, (170, 178, 190), width=0.45, opacity=0.55)
    if label:
        art.text(cx, cy + s + 6.0, label, size=max(4.8, size * 0.29), color="#F0F2EC", opacity=0.9)


def usb_connector(art: Art, cx: float, cy: float, w: float, h: float, kind: str = "micro") -> None:
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    art.rrect(x0, y0, x1, y1, r=min(3.2, h * 0.14), gradient=METAL_H if w >= h else METAL_V, outline="#505865", width=0.95,
              shadow=(0, 2.0, 2.6, 0.42), bevel=False)
    art.line([(x0 + 2.2, y0 + 1.5), (x1 - 2.2, y0 + 1.5)], (255, 255, 255), width=0.65, opacity=0.65, caps=False)
    art.line([(x0 + 2.0, y1 - 1.2), (x1 - 2.0, y1 - 1.2)], (40, 46, 54), width=0.7, opacity=0.55, caps=False)
    if kind == "usb-b":
        art.rrect(x0 + w * 0.08, y0 + h * 0.14, x1 - w * 0.08, y1 - h * 0.14, r=1.4, outline=(80, 88, 100, 120), width=0.55)
        art.line([(cx, y0 + 2), (cx, y1 - 2)], (90, 98, 110), width=0.5, opacity=0.45, caps=False)
        for yy in (y0 + h * 0.18, y0 + h * 0.34, y0 + h * 0.66, y0 + h * 0.82):
            art.rrect(x0 - 1.2, yy - 1.2, x0 + 2.2, yy + 1.2, r=0.5, fill="#8D96A4", outline="#59616D", width=0.3)
            art.rrect(x1 - 2.2, yy - 1.2, x1 + 1.2, yy + 1.2, r=0.5, fill="#8D96A4", outline="#59616D", width=0.3)
    elif kind == "micro":
        for sx in (x0 + w * 0.13, x1 - w * 0.13):
            art.rrect(sx - w * 0.035, y0 + h * 0.18, sx + w * 0.035, y0 + h * 0.38, r=0.6, fill="#626B78", outline="#454C57", width=0.35)
        art.rrect(cx - w * 0.14, y1 - h * 0.30, cx + w * 0.14, y1 - h * 0.17, r=0.7, fill="#2A2F37", outline="#4E5662", width=0.4)
        art.rrect(x0 + w * 0.10, y0 + h * 0.10, x1 - w * 0.10, y0 + h * 0.20, r=0.6, fill=(245, 248, 252, 130))
    elif kind == "usb-c":
        art.rrect(cx - w * 0.22, cy - h * 0.24, cx + w * 0.22, cy + h * 0.24, r=h * 0.22, fill="#171A20", outline="#5B6370", width=0.5)
        for i in range(4):
            px = cx - w * 0.16 + i * w * 0.105
            art.rrect(px - 0.8, cy - h * 0.17, px + 0.8, cy - h * 0.09, r=0.3, fill=(240, 206, 108, 230))
            art.rrect(px - 0.8, cy + h * 0.09, px + 0.8, cy + h * 0.17, r=0.3, fill=(240, 206, 108, 230))
    else:
        # generic top shield seam
        art.line([(cx, y0 + 1.6), (cx, y1 - 1.6)], (83, 91, 103), width=0.55, opacity=0.55, caps=False)


def crystal(art: Art, cx: float, cy: float, w: float, h: float) -> None:
    art.rrect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, r=h * 0.32, gradient=METAL_H if w >= h else METAL_V,
              outline="#5E6672", width=0.8, shadow=(0, 1.5, 2.0, 0.35))
    art.rrect(cx - w * 0.38, cy - h * 0.30, cx + w * 0.38, cy + h * 0.30, r=h * 0.22, outline=(255, 255, 255, 105), width=0.5)
    art.line([(cx - w * 0.25, cy - h * 0.20), (cx + w * 0.22, cy - h * 0.20)], (255, 255, 255), width=0.55, opacity=0.65, caps=False)


def smd_led(art: Art, cx: float, cy: float, w: float, h: float, color: Color = "#E8452F", lit: bool = False) -> None:
    art.rrect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, r=0.9, fill="#ECEEF2", outline="#8A919D", width=0.4)
    art.rrect(cx - w * 0.26, cy - h * 0.30, cx + w * 0.26, cy + h * 0.30, r=0.8, fill=color, opacity=0.88 if lit else 0.65)
    art.circle(cx, cy, max(0.8, min(w, h) * 0.13), fill=lighten(color, 0.5), opacity=0.7)


def pcb_footprint_text(art: Art, x: float, y: float, s: str, size: float = 6.0, color: Color = "#F1F3EC",
                       rotate: float = 0.0, opacity: float = 0.9, kind: str = "sans-bold") -> None:
    art.text(x, y, s, size=size, color=color, opacity=opacity, rotate=rotate, kind=kind)
