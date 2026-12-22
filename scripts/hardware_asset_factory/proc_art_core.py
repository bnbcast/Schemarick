#!/usr/bin/env python3
"""Original procedural 2.5D art primitives (Pillow + NumPy).

Self-authored shapes, gradients, lighting and materials. Nothing is downloaded or
traced from third-party artwork; geometry comes from component dimensions and
standard package conventions.
"""
from __future__ import annotations

import math
from pathlib import Path
from typing import Iterable, Sequence

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

Color = tuple[int, int, int] | tuple[int, int, int, int] | str

FONT_CANDIDATES = {
    "sans": [
        "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ],
    "sans-bold": [
        "C:/Windows/Fonts/arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ],
    "mono": [
        "C:/Windows/Fonts/consola.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
    ],
    "mono-bold": [
        "C:/Windows/Fonts/consolab.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    ],
}
_FONT_FILES: dict[str, str | None] = {}
_FONT_CACHE: dict[tuple[str, int], ImageFont.FreeTypeFont | ImageFont.ImageFont] = {}


def font(kind: str, size: float):
    size_i = max(4, int(round(size)))
    key = (kind, size_i)
    hit = _FONT_CACHE.get(key)
    if hit is not None:
        return hit
    if kind not in _FONT_FILES:
        found = None
        for p in FONT_CANDIDATES.get(kind, []):
            if Path(p).exists():
                found = p
                break
        _FONT_FILES[kind] = found
    path = _FONT_FILES.get(kind)
    try:
        f = ImageFont.truetype(path, size_i) if path else ImageFont.load_default()
    except Exception:
        f = ImageFont.load_default()
    _FONT_CACHE[key] = f
    return f


def rgba(c: Color, a: int | None = None) -> tuple[int, int, int, int]:
    if isinstance(c, str):
        s = c.lstrip("#")
        if len(s) == 3:
            s = "".join(ch * 2 for ch in s)
        r, g, b = int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)
        al = int(s[6:8], 16) if len(s) >= 8 else 255
        return (r, g, b, al if a is None else max(0, min(255, a)))
    if len(c) == 4:
        return (int(c[0]), int(c[1]), int(c[2]), int(c[3] if a is None else a))
    return (int(c[0]), int(c[1]), int(c[2]), 255 if a is None else max(0, min(255, a)))


def mix(c1: Color, c2: Color, t: float) -> tuple[int, int, int, int]:
    a, b = rgba(c1), rgba(c2)
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(4))  # type: ignore[return-value]


def lighten(c: Color, t: float) -> tuple[int, int, int, int]:
    return mix(c, (255, 255, 255, 255), t)


def darken(c: Color, t: float) -> tuple[int, int, int, int]:
    return mix(c, (0, 0, 0, 255), t)


def gradient_array(w: int, h: int, stops: Sequence[tuple[float, Color]], direction: str = "v", center=(0.5, 0.5)) -> np.ndarray:
    st = sorted((float(p), np.array(rgba(c), dtype=np.float32)) for p, c in stops)
    if not st:
        raise ValueError("empty gradient")
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    if direction == "h":
        t = xx / max(1, w - 1)
    elif direction == "v":
        t = yy / max(1, h - 1)
    elif direction == "d":
        t = (xx / max(1, w - 1) + yy / max(1, h - 1)) * 0.5
    elif direction == "d2":
        t = (xx / max(1, w - 1) * 0.55 + (1.0 - yy / max(1, h - 1)) * 0.45)
    elif direction == "radial":
        cx, cy = center[0] * max(1, w - 1), center[1] * max(1, h - 1)
        dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        t = dist / max(1e-6, float(dist.max()))
    else:
        t = yy / max(1, h - 1)
    out = np.zeros((h, w, 4), dtype=np.float32)
    out[...] = st[0][1]
    for i in range(len(st) - 1):
        p0, c0 = st[i]
        p1, c1 = st[i + 1]
        mask = ((t >= p0) & (t <= p1))[..., None]
        if mask.any():
            u = np.clip((t - p0) / max(1e-6, p1 - p0), 0.0, 1.0)[..., None]
            val = c0[None, None, :] + (c1 - c0)[None, None, :] * u
            out = np.where(mask, val, out)
    p_first, c_first = st[0]
    out = np.where((t <= p_first)[..., None], c_first[None, None, :], out)
    p_last, c_last = st[-1]
    out = np.where((t >= p_last)[..., None], c_last[None, None, :], out)
    return np.clip(out, 0, 255).astype(np.uint8)


class Art:
    """Supersampled transparent RGBA drawing surface. Coordinates are in final pixels."""

    def __init__(self, width: int, height: int, ss: int = 3, seed: int = 1):
        self.fw, self.fh = int(width), int(height)
        self.ss = int(ss)
        self.W, self.H = self.fw * self.ss, self.fh * self.ss
        self.img = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))
        self.rng = np.random.default_rng(seed)

    # ---------- low level ----------
    def _s(self, v: float) -> float:
        return float(v) * self.ss

    def _box(self, x0, y0, x1, y1):
        return [self._s(x0), self._s(y0), self._s(x1), self._s(y1)]

    def _full(self, im: Image.Image) -> None:
        if im.size != self.img.size:
            raise ValueError("size mismatch")
        self.img = Image.alpha_composite(self.img, im)

    def _fill(self, mask: Image.Image, fill: Color | None = None, gradient: Sequence[tuple[float, Color]] | None = None,
              direction: str = "v", opacity: float = 1.0, center=(0.5, 0.5)) -> Image.Image:
        bbox = mask.getbbox()
        if not bbox:
            return self.img
        x0, y0, x1, y1 = bbox
        w, h = x1 - x0, y1 - y0
        if gradient is not None:
            arr = gradient_array(w, h, gradient, direction, center)
            layer = Image.fromarray(arr, "RGBA").crop((0, 0, w, h))
        else:
            layer = Image.new("RGBA", (w, h), rgba(fill or (128, 128, 128)))
        m = mask.crop(bbox)
        if opacity < 0.999:
            m = m.point(lambda v: int(v * opacity))
        if layer.mode == "RGBA":
            r, g, b, a = layer.split()
            a = Image.fromarray(np.minimum(np.asarray(a, dtype=np.uint16), np.asarray(m, dtype=np.uint16)).astype(np.uint8))
            layer.putalpha(a)
        else:
            layer = layer.convert("RGBA")
            layer.putalpha(m)
        self.img.alpha_composite(layer, dest=(x0, y0))
        return self.img

    def _mask(self) -> Image.Image:
        return Image.new("L", (self.W, self.H), 0)

    def shadow_from_mask(self, mask: Image.Image, dx: float = 0, dy: float = 2.5, blur: float = 3.0,
                         opacity: float = 0.35, color: Color = (0, 0, 0)) -> None:
        if dx or dy:
            shifted = Image.new("L", mask.size, 0)
            shifted.paste(mask, (int(round(self._s(dx))), int(round(self._s(dy)))))
            mask = shifted
        if blur > 0:
            mask = mask.filter(ImageFilter.GaussianBlur(self._s(blur)))
        if opacity < 0.999:
            mask = mask.point(lambda v: int(v * opacity))
        c = rgba(color)
        layer = Image.new("RGBA", self.img.size, (c[0], c[1], c[2], 255))
        layer.putalpha(mask)
        self.img.alpha_composite(layer)

    def add_noise(self, mask: Image.Image, strength: float = 5.0, seed: int | None = None) -> None:
        bbox = mask.getbbox()
        if not bbox:
            return
        x0, y0, x1, y1 = bbox
        w, h = x1 - x0, y1 - y0
        rng = self.rng if seed is None else np.random.default_rng(seed)
        n = rng.normal(0, strength, (h, w, 1))
        base = np.full((h, w, 3), 128.0) + n
        arr = np.clip(base, 0, 255).astype(np.uint8)
        layer = Image.fromarray(arr, "RGB").convert("RGBA")
        m = mask.crop(bbox).point(lambda v: int(v * 0.16))
        layer.putalpha(m)
        # soft-light-ish overlay via alpha compositing mid-gray is subtle
        self.img.alpha_composite(layer, dest=(x0, y0))

    # ---------- shapes ----------
    def rrect(self, x0, y0, x1, y1, r=2.0, fill: Color | None = None, gradient: Sequence[tuple[float, Color]] | None = None,
              direction: str = "v", outline: Color | None = None, width: float = 1.0, opacity: float = 1.0,
              shadow: tuple[float, float, float, float] | None = None, bevel: bool = False, center=(0.5, 0.5)) -> None:
        x0, y0, x1, y1 = sorted((x0, x1))[0], sorted((y0, y1))[0], sorted((x0, x1))[1], sorted((y0, y1))[1]
        mask = self._mask()
        d = ImageDraw.Draw(mask)
        d.rounded_rectangle(self._box(x0, y0, x1, y1), radius=self._s(r), fill=255)
        if shadow:
            dx, dy, blur, op = shadow
            self.shadow_from_mask(mask, dx, dy, blur, op)
        self._fill(mask, fill, gradient, direction, opacity, center)
        if outline is not None:
            w = max(1, int(round(self._s(width))))
            d2 = ImageDraw.Draw(self.img)
            d2.rounded_rectangle(self._box(x0, y0, x1, y1), radius=self._s(r), outline=rgba(outline), width=w)
        if bevel:
            d2 = ImageDraw.Draw(self.img)
            hi = lighten(fill if isinstance(fill, (str, tuple)) and not gradient else gradient[0][1], 0.45)
            hi = (hi[0], hi[1], hi[2], 140)
            lo = (0, 0, 0, 90)
            inset = max(0.7, width * 0.85)
            d2.rounded_rectangle(self._box(x0 + inset, y0 + inset, x1 - inset, y1 - inset), radius=max(0.5, self._s(r) and r - inset),
                                 outline=hi, width=max(1, int(round(self._s(0.45)))))
            d2.rounded_rectangle(self._box(x0 + 0.2, y0 + 0.2, x1 - 0.2, y1 - 0.2), radius=self._s(r), outline=lo,
                                 width=max(1, int(round(self._s(0.45)))))

    def poly(self, pts: Sequence[tuple[float, float]], fill: Color | None = None, gradient: Sequence[tuple[float, Color]] | None = None,
             direction: str = "v", outline: Color | None = None, width: float = 1.0, opacity: float = 1.0,
             shadow: tuple[float, float, float, float] | None = None, center=(0.5, 0.5)) -> None:
        if len(pts) < 3:
            return
        sp = [(self._s(x), self._s(y)) for x, y in pts]
        mask = self._mask()
        ImageDraw.Draw(mask).polygon(sp, fill=255)
        if shadow:
            dx, dy, blur, op = shadow
            self.shadow_from_mask(mask, dx, dy, blur, op)
        self._fill(mask, fill, gradient, direction, opacity, center)
        if outline is not None:
            ImageDraw.Draw(self.img).line(sp + [sp[0]], fill=rgba(outline), width=max(1, int(round(self._s(width)))), joint="curve")

    def ellipse(self, x0, y0, x1, y1, fill: Color | None = None, gradient: Sequence[tuple[float, Color]] | None = None,
                direction: str = "radial", outline: Color | None = None, width: float = 1.0, opacity: float = 1.0,
                shadow: tuple[float, float, float, float] | None = None, center=(0.5, 0.5)) -> None:
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        mask = self._mask()
        ImageDraw.Draw(mask).ellipse(self._box(x0, y0, x1, y1), fill=255)
        if shadow:
            dx, dy, blur, op = shadow
            self.shadow_from_mask(mask, dx, dy, blur, op)
        self._fill(mask, fill, gradient, direction, opacity, center)
        if outline is not None:
            ImageDraw.Draw(self.img).ellipse(self._box(x0, y0, x1, y1), outline=rgba(outline), width=max(1, int(round(self._s(width)))))

    def circle(self, cx, cy, r, **kw) -> None:
        self.ellipse(cx - r, cy - r, cx + r, cy + r, **kw)

    def line(self, pts: Sequence[tuple[float, float]], color: Color, width: float = 1.0, opacity: float = 1.0,
             closed: bool = False, caps: bool = True) -> None:
        if len(pts) < 2:
            return
        w = max(1, int(round(self._s(width))))
        c = rgba(color, int(rgba(color)[3] * opacity) if opacity < 0.999 else None)
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        sp = [(self._s(x), self._s(y)) for x, y in pts]
        if closed:
            sp = sp + [sp[0]]
        d.line(sp, fill=c, width=w, joint="curve")
        if caps:
            rr = w / 2.0
            for x, y in (sp[0], sp[-1]):
                d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=c)
        self.img.alpha_composite(layer)

    def arc(self, x0, y0, x1, y1, start, end, color: Color, width: float = 1.0, opacity: float = 1.0) -> None:
        w = max(1, int(round(self._s(width))))
        c = rgba(color, int(rgba(color)[3] * opacity) if opacity < 0.999 else None)
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).arc(self._box(x0, y0, x1, y1), start=start, end=end, fill=c, width=w)
        self.img.alpha_composite(layer)

    def clipped(self, mask: Image.Image, draw_fn) -> None:
        """Draw on a temporary transparent layer, clip to mask and composite."""
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        tmp = Art.__new__(Art)
        tmp.fw, tmp.fh, tmp.ss, tmp.W, tmp.H = self.fw, self.fh, self.ss, self.W, self.H
        tmp.img = layer
        tmp.rng = self.rng
        draw_fn(tmp)
        r, g, b, a = tmp.img.split()
        a = Image.fromarray(np.minimum(np.asarray(a, dtype=np.uint16), np.asarray(mask, dtype=np.uint16)).astype(np.uint8))
        tmp.img.putalpha(a)
        self.img.alpha_composite(tmp.img)

    def text(self, x, y, s: str, size: float = 8.0, color: Color = (245, 245, 245), anchor: str = "mm",
             kind: str = "sans-bold", opacity: float = 1.0, rotate: float = 0.0, spacing: float = 1.0,
             align: str = "center") -> None:
        if not s:
            return
        f = font(kind, size * self.ss * 1.04)
        lines = str(s).split("\n")
        line_gap = int(f.size * 1.16 * spacing) if hasattr(f, "size") else int(self._s(size) * 1.2)
        max_w = 0
        bboxes = []
        for ln in lines:
            bb = f.getbbox(ln) if hasattr(f, "getbbox") else (0, 0, int(size * self.ss * len(ln) * 0.6), int(size * self.ss))
            bboxes.append(bb)
            max_w = max(max_w, bb[2] - bb[0])
        line_h = max((bb[3] - bb[1]) for bb in bboxes)
        total_w = max_w + 8
        total_h = line_h * len(lines) + line_gap * max(0, len(lines) - 1) + 8
        layer = Image.new("RGBA", (max(4, total_w), max(4, total_h)), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        c = rgba(color, int(rgba(color)[3] * opacity) if opacity < 0.999 else None)
        cy = 4
        for ln, bb in zip(lines, bboxes):
            lw = bb[2] - bb[0]
            if align == "left":
                tx = 4 - bb[0]
            elif align == "right":
                tx = 4 + max_w - lw - bb[0]
            else:
                tx = 4 + (max_w - lw) / 2 - bb[0]
            d.text((tx, cy - bb[1]), ln, font=f, fill=c)
            cy += line_gap
        if abs(rotate) > 0.01:
            layer = layer.rotate(rotate, expand=True, resample=Image.Resampling.BICUBIC)
        px = self._s(x)
        py = self._s(y)
        if anchor == "mm":
            pos = (int(round(px - layer.width / 2)), int(round(py - layer.height / 2)))
        elif anchor == "lm":
            pos = (int(round(px - 4)), int(round(py - layer.height / 2)))
        elif anchor == "rm":
            pos = (int(round(px - layer.width + 4)), int(round(py - layer.height / 2)))
        elif anchor == "mt":
            pos = (int(round(px - layer.width / 2)), int(round(py - 4)))
        elif anchor == "mb":
            pos = (int(round(px - layer.width / 2)), int(round(py - layer.height + 4)))
        else:
            pos = (int(round(px - layer.width / 2)), int(round(py - layer.height / 2)))
        self.img.alpha_composite(layer, dest=pos)

    def finish(self, background: Color | None = None) -> Image.Image:
        out = self.img.resize((self.fw, self.fh), Image.Resampling.LANCZOS)
        if background is not None:
            bg = Image.new("RGBA", out.size, rgba(background))
            bg.alpha_composite(out)
            return bg
        return out
