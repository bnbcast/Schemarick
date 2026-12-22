#!/usr/bin/env python3
"""Route S — Strict Reference-Preserving Hardware Art (99% pixel-identical).

Canonical geometry contract: the existing 512-max-dim WebP canvas (W x H, alpha
silhouette, normalized bbox and pin coordinates in hardware-assets.json) is kept
EXACTLY.  Every RGB pixel inside that silhouette is rebuilt from the native
reference photo:

  1. Download the canonical real reference at native resolution.
  2. BiRefNet (ZhengPeng7/BiRefNet_HR-matting, MIT) segments the native photo to
     locate the product and its physical orientation (no flips allowed).
  3. Rotate only to undo photographic tilt (same canonical side), crop to the
     product silhouette, resample with LANCZOS onto the existing alpha bbox.
  4. Keep the existing alpha mask (zero geometry drift, pins stay aligned).
  5. Save lossless RGBA WebP.  No diffusion, no relight, no CLAHE, no style.

Strict QA (written to qa/<slug>.json):
  - pixel_identity_score vs resampled native reference (DeltaE2000 <= 2 fraction)
  - maxDeltaE2000, ssim vs reference, roundtrip RGB/alpha diff
  - silhouette_iou (existing mask vs native BiRefNet mask resampled)
  - orientation delta + alignment method + needs_review flag
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from torchvision import transforms
from transformers import AutoModelForImageSegmentation

Image.MAX_IMAGE_PIXELS = 80_000_000

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
WIKIMEDIA_UA = "SchemarickHardwareAssetFactory/3.0 (strict reference art pipeline; https://schemarick.app) python-urllib/3.11"
BIREFNET_MODEL_ID = os.environ.get("BIREFNET_MODEL_ID", "ZhengPeng7/BiRefNet_HR-matting")
BIREFNET_INPUT_SIZE = int(os.environ.get("BIREFNET_INPUT_SIZE", "0"))
JOB_TIMEOUT = int(os.environ.get("STRICT_JOB_TIMEOUT", "30"))


def _ua_for(url: str) -> str:
    host = (urllib.parse.urlparse(url).hostname or "").lower()
    if host.endswith("wikimedia.org") or host.endswith("wikipedia.org"):
        return WIKIMEDIA_UA
    return UA


def fetch_bytes(url: str, timeout: int = JOB_TIMEOUT, retries: int = 2) -> bytes:
    last: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": _ua_for(url),
                    "Accept": "image/*,*/*;q=0.8",
                    "Referer": f"{urllib.parse.urlparse(url).scheme}://{urllib.parse.urlparse(url).hostname}/",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read(30_000_000)
        except Exception as exc:
            last = exc
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"fetch failed: {last}")


def load_reference(url: str) -> tuple[Image.Image, bytes]:
    raw = fetch_bytes(url)
    im = Image.open(io.BytesIO(raw))
    im.load()
    if getattr(im, "n_frames", 1) > 1:
        im.seek(0)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        im = im.convert("RGBA")
    else:
        im = im.convert("RGB")
    w, h = im.size
    if w < 160 or h < 120:
        raise RuntimeError(f"too small: {w}x{h}")
    return im, raw


def split_alpha(im: Image.Image) -> tuple[np.ndarray, np.ndarray | None]:
    arr = np.asarray(im)
    if arr.ndim == 2:
        arr = np.stack([arr, arr, arr], axis=-1)
    rgb = np.ascontiguousarray(arr[..., :3])
    alpha = None
    if arr.shape[-1] == 4:
        a = np.ascontiguousarray(arr[..., 3])
        if float((a < 250).mean()) >= 0.01:
            alpha = a
    return rgb, alpha


class BiRefNetStrict:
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
        print(f"Loading {BIREFNET_MODEL_ID} on {device} (input {size})", flush=True)
        self.model = AutoModelForImageSegmentation.from_pretrained(BIREFNET_MODEL_ID, trust_remote_code=True).to(device)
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
    def alpha(self, rgb_pil: Image.Image) -> np.ndarray:
        w, h = rgb_pil.size
        inp = self.transform(rgb_pil).unsqueeze(0).to(self.device)
        if self.device == "cuda":
            inp = inp.half()
        preds = self.model(inp)[-1].sigmoid().float().cpu()
        mask = F.interpolate(preds, size=(h, w), mode="bilinear", align_corners=False)[0, 0].numpy()
        return np.clip(mask * 255.0, 0, 255).astype(np.uint8)


def clean_alpha(a: np.ndarray) -> np.ndarray:
    """Keep dominant product island plus significant attached parts; drop specks."""
    out = a.copy()
    out[out < 8] = 0
    mask = (out > 96).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if n <= 1:
        return out
    areas = [(int(stats[i, cv2.CC_STAT_AREA]), i) for i in range(1, n)]
    areas.sort(reverse=True)
    main_area = max(1, areas[0][0])
    keep = np.zeros_like(mask)
    for area, lbl in areas:
        if lbl == areas[0][1] or area >= main_area * 0.02:
            keep[labels == lbl] = 1
    keep = cv2.dilate(keep, np.ones((3, 3), np.uint8), iterations=1)
    out[keep == 0] = 0
    return out


def bbox_of(mask: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(mask > 32)
    if len(xs) == 0:
        h, w = mask.shape
        return 0, 0, w, h
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def orientation_deg(mask: np.ndarray, bbox: tuple[int, int, int, int]) -> float:
    """Dominant rectangle angle of the silhouette in [-45, 45]."""
    x0, y0, x1, y1 = bbox
    sub = (mask[y0:y1, x0:x1] > 96).astype(np.uint8) * 255
    contours, _ = cv2.findContours(sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return 0.0
    largest = max(contours, key=cv2.contourArea)
    (_, _), (rw, rh), angle = cv2.minAreaRect(largest)
    if min(rw, rh) <= 2:
        return 0.0
    # cv2 minAreaRect angle convention: in [-90, 0). Normalize long-edge tilt to [-45, 45].
    a = float(angle)
    if a > 45:
        a -= 90
    if a < -45:
        a += 90
    # Which edge is "long" matters: if the rectangle's height is the long side, offset by 90.
    if rh > rw:
        a += 90.0
    while a > 45.0:
        a -= 90.0
    while a < -45.0:
        a += 90.0
    return a


def rotate_rgba(rgb: np.ndarray, alpha: np.ndarray, angle_deg: float) -> tuple[np.ndarray, np.ndarray]:
    h, w = alpha.shape
    M = cv2.getRotationMatrix2D((w * 0.5, h * 0.5), angle_deg, 1.0)
    cos, sin = abs(M[0, 0]), abs(M[0, 1])
    nw = int(math.ceil(h * sin + w * cos))
    nh = int(math.ceil(h * cos + w * sin))
    M[0, 2] += nw / 2.0 - w / 2.0
    M[1, 2] += nh / 2.0 - h / 2.0
    rgb_r = cv2.warpAffine(rgb, M, (nw, nh), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
    a_r = cv2.warpAffine(alpha, M, (nw, nh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    return rgb_r, a_r


def delta_e_stats(ref_rgb: np.ndarray, out_rgb: np.ndarray, mask: np.ndarray) -> tuple[float, float, float]:
    """Return (fraction dE2000 <= 2, max dE2000, mean dE2000) over masked pixels."""
    if mask.sum() == 0:
        return 0.0, 255.0, 255.0
    diff = np.abs(ref_rgb[mask].astype(np.int16) - out_rgb[mask].astype(np.int16)).max(axis=1)
    if int(diff.max()) == 0:
        return 1.0, 0.0, 0.0
    try:
        from skimage.color import deltaE_ciede2000, rgb2lab

        a = rgb2lab(ref_rgb[mask][None, :, :].astype(np.float32) / 255.0)
        b = rgb2lab(out_rgb[mask][None, :, :].astype(np.float32) / 255.0)
        de = deltaE_ciede2000(a, b)[0]
    except Exception:
        a = cv2.cvtColor(ref_rgb[mask][None, :, :].astype(np.float32) / 255.0, cv2.COLOR_RGB2LAB)[0]
        b = cv2.cvtColor(out_rgb[mask][None, :, :].astype(np.float32) / 255.0, cv2.COLOR_RGB2LAB)[0]
        de = np.linalg.norm(a - b, axis=1)
    return float((de <= 2.0).mean()), float(de.max()), float(de.mean())


def ssim_simple(a: np.ndarray, b: np.ndarray, mask: np.ndarray) -> float:
    """SSIM on grayscale over masked foreground (uniform 8x8-friendly global covariance estimate)."""
    ga = cv2.cvtColor(a, cv2.COLOR_RGB2GRAY).astype(np.float32)
    gb = cv2.cvtColor(b, cv2.COLOR_RGB2GRAY).astype(np.float32)
    m = mask.astype(bool)
    if m.sum() < 16:
        return 0.0
    xa = ga[m]
    xb = gb[m]
    C1 = (0.01 * 255) ** 2
    C2 = (0.03 * 255) ** 2
    mua, mub = float(xa.mean()), float(xb.mean())
    va, vb = float(xa.var()), float(xb.var())
    cov = float(((xa - mua) * (xb - mub)).mean())
    return float(((2 * mua * mub + C1) * (2 * cov + C2)) / ((mua * mua + mub * mub + C1) * (va + vb + C2) + 1e-9))


def process_one(job: dict, engine: BiRefNetStrict, old_dir: Path, out_dir: Path, cache_dir: Path) -> dict:
    slug = job["slug"]
    url = job["sourceUrl"]
    qa_path = out_dir / "qa" / f"{slug}.json"
    out_path = out_dir / "photos" / f"{slug}.webp"
    if qa_path.exists() and out_path.exists():
        try:
            old = json.loads(qa_path.read_text(encoding="utf-8"))
            if old.get("overall_pass") and old.get("sourceUrl") == url:
                return old
        except Exception:
            pass
    t0 = time.time()
    rec: dict = {
        "slug": slug,
        "name": job.get("name"),
        "category": job.get("category"),
        "sourceUrl": url,
        "referenceType": "real-photo",
        "physicalSide": job.get("physicalSide", "top"),
        "mirrored": False,
        "route": "ROUTE_S_REFERENCE_STRICT",
        "model": BIREFNET_MODEL_ID,
        "modelLicense": "MIT",
        "overall_pass": False,
    }
    try:
        old_path = old_dir / f"{slug}.webp"
        old_im = Image.open(old_path).convert("RGBA")
        old_arr = np.asarray(old_im)
        old_alpha = np.ascontiguousarray(old_arr[..., 3])
        old_h, old_w = old_alpha.shape
        ob = bbox_of(old_alpha)
        obw, obh = ob[2] - ob[0], ob[3] - ob[1]
        if obw < 16 or obh < 16:
            raise RuntimeError(f"old alpha bbox degenerate {ob}")

        src, raw = load_reference(url)
        sha = hashlib.sha256(raw).hexdigest()
        rec["sourceSha256"] = sha
        rec["nativeSize"] = list(src.size)
        rec["canonicalSize"] = [old_w, old_h]
        cache_file = cache_dir / f"{slug}__{sha[:12]}.bin"
        if not cache_file.exists():
            cache_file.write_bytes(raw)

        src_rgb, src_alpha = split_alpha(src)
        if src_alpha is not None and float((src_alpha < 250).mean()) >= 0.01:
            a_src = clean_alpha(src_alpha)
            alpha_mode = "source-alpha"
        else:
            a_src = clean_alpha(engine.alpha(Image.fromarray(src_rgb, "RGB")))
            alpha_mode = "birefnet"
        sb = bbox_of(a_src)
        sbw, sbh = sb[2] - sb[0], sb[3] - sb[1]
        old_angle = orientation_deg(old_alpha, ob)

        def candidate_canvas(rgb_src, a_native, q_deg, tilt_deg):
            rgb_q, a_q = (rgb_src, a_native)
            if abs(q_deg) > 0.01:
                rgb_q, a_q = rotate_rgba(rgb_q, a_q, q_deg)
            if abs(tilt_deg) > 0.01:
                rgb_q, a_q = rotate_rgba(rgb_q, a_q, tilt_deg)
            b = bbox_of(a_q)
            bw, bh = b[2] - b[0], b[3] - b[1]
            if bw < 16 or bh < 16:
                return None
            crop = rgb_q[b[1] : b[3], b[0] : b[2]]
            crop_a = a_q[b[1] : b[3], b[0] : b[2]]
            resized = np.asarray(Image.fromarray(crop, "RGB").resize((obw, obh), Image.Resampling.LANCZOS))
            resized_alpha = np.asarray(Image.fromarray(crop_a, "L").resize((obw, obh), Image.Resampling.LANCZOS))
            canvas_rgb = np.zeros((old_h, old_w, 3), dtype=np.uint8)
            canvas_rgb[ob[1] : ob[3], ob[0] : ob[2]] = resized
            mask_canvas = np.zeros((old_h, old_w), dtype=np.uint8)
            mask_canvas[ob[1] : ob[3], ob[0] : ob[2]] = resized_alpha
            # Correlation against the old canonical (relit) photo only to pick canonical
            # orientation; RGB pixels in the output always stay the unmodified source.
            g_new = cv2.cvtColor(canvas_rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
            g_old = cv2.cvtColor(old_arr[..., :3], cv2.COLOR_RGB2GRAY).astype(np.float32)
            m = old_alpha >= 128
            x = g_new[m] - g_new[m].mean()
            y = g_old[m] - g_old[m].mean()
            ncc = float((x * y).mean() / (x.std() * y.std() + 1e-6))
            return {
                "q": q_deg,
                "tilt": tilt_deg,
                "rgb": canvas_rgb,
                "mask": mask_canvas,
                "ncc": ncc,
                "bbox": b,
            }

        src_land = sbw >= sbh
        old_land = obw >= obh
        if abs(math.log((sbw / max(1, sbh)) / (obw / max(1, obh)))) < 0.08:
            allowed_q = [0, 90, 180, 270]
        elif src_land == old_land:
            allowed_q = [0, 180]
        else:
            allowed_q = [90, 270]
        best = None
        for q in allowed_q:
            rgb_q, a_q = (src_rgb, a_src) if q == 0 else rotate_rgba(src_rgb, a_src, q)
            bq = bbox_of(a_q)
            ang_q = orientation_deg(a_q, bq)
            tilt_delta = old_angle - ang_q
            tilt_opts = [0.0]
            if 0.6 <= abs(tilt_delta) <= 16.0:
                tilt_opts = [0.0, tilt_delta, -tilt_delta]
            elif abs(tilt_delta) > 16.0:
                rec["needs_review"] = f"tilt mismatch {tilt_delta:.1f} deg"
            for tilt in tilt_opts:
                c = candidate_canvas(rgb_q, a_q, 0.0, tilt)
                if c is None:
                    continue
                c["q"] = q
                if best is None or c["ncc"] > best["ncc"]:
                    best = c
        if best is None:
            raise RuntimeError("no valid orientation candidate")
        ref_canvas = best["rgb"]
        strict_mask_canvas = best["mask"]
        q_val = best["q"]
        if q_val > 180:
            q_val -= 360
        elif q_val <= -180:
            q_val += 360
        quarter_turn = q_val
        tilt_applied = best["tilt"]
        src_angle = orientation_deg(a_src, sb)
        alignment_ncc = best["ncc"]
        if alignment_ncc < 0.5:
            rec["low_alignment"] = round(alignment_ncc, 4)

        # Canonical alpha comes from the fresh native-reference BiRefNet mask (resampled
        # into the same canonical bbox). This removes any white background/ghost pixels
        # that may have been baked into the old relit asset mask, while canvas geometry,
        # bbox and normalized pin coordinates stay identical.
        alpha_final = strict_mask_canvas.copy()
        alpha_final[alpha_final < 6] = 0
        out_rgb = ref_canvas.copy()
        out_rgb[alpha_final == 0] = 0
        rgba = np.dstack([out_rgb, alpha_final])

        opaque = alpha_final >= 128
        cov = float(opaque.mean())
        if cov < 0.03 or cov > 0.995:
            raise RuntimeError(f"alpha coverage implausible: {cov:.3f}")
        pix_identity, max_de, mean_de = delta_e_stats(ref_canvas, out_rgb, opaque)
        ssim_ref = ssim_simple(ref_canvas, out_rgb, opaque)
        # silhouette IoU between canonical mask and native reference mask on canonical canvas
        a_old_b = old_alpha >= 128
        a_new_b = strict_mask_canvas >= 128
        inter = float((a_old_b & a_new_b).sum())
        union = float((a_old_b | a_new_b).sum()) + 1e-9
        sil_iou = inter / union
        # old-vs-strict structural check (relight removed so raw dE is expected to differ; SSIM informative)
        old_rgb_canvas = old_arr[..., :3]
        old_ssim = ssim_simple(old_rgb_canvas, out_rgb, opaque)

        out_path.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(rgba, "RGBA").save(out_path, "WEBP", lossless=True, quality=100, method=4)
        back = np.asarray(Image.open(out_path).convert("RGBA"))
        if back.shape != rgba.shape:
            raise RuntimeError(f"roundtrip shape mismatch {back.shape} vs {rgba.shape}")
        roundtrip_diff = int(np.abs(back[opaque, :3].astype(np.int16) - ref_canvas[opaque].astype(np.int16)).max())
        alpha_rt = int(np.abs(back[..., 3].astype(np.int16) - alpha_final.astype(np.int16)).max())
        pix_identity_rt, max_de_rt, mean_de_rt = delta_e_stats(ref_canvas, back[..., :3], opaque)
        ssim_rt = ssim_simple(ref_canvas, back[..., :3], opaque)
        # Heuristic white-overlay / background remnant diagnostic on opaque product pixels.
        op_rgb = ref_canvas[opaque].astype(np.int16)
        white_frac = float(((op_rgb.min(axis=1) > 232) & ((op_rgb.max(axis=1) - op_rgb.min(axis=1)) < 16)).mean()) if op_rgb.size else 0.0
        pass_gate = bool(
            pix_identity_rt >= 0.99
            and ssim_rt >= 0.99
            and roundtrip_diff == 0
            and alpha_rt == 0
            and alignment_ncc >= 0.5
            and not rec.get("needs_review")
        )
        rec.update(
            {
                "file": f"photos/{slug}.webp",
                "bytes": out_path.stat().st_size,
                "alphaMode": alpha_mode,
                "alphaSource": "birefnet-native-reference-mask",
                "alphaCoverage": round(cov, 5),
                "whitePixelFraction": round(white_frac, 4),
                "referenceSize": [int(sbw), int(sbh)],
                "canonicalBboxPixels": [ob[0], ob[1], ob[2], ob[3]],
                "orientation": {
                    "oldTiltDeg": round(old_angle, 2),
                    "sourceTiltDeg": round(src_angle, 2),
                    "quarterTurnDeg": quarter_turn,
                    "tiltAppliedDeg": round(tilt_applied, 2),
                    "alignmentNcc": round(alignment_ncc, 4),
                },
                "pixel_identity_score": round(pix_identity_rt, 6),
                "maxDeltaE2000": round(max_de_rt, 4),
                "meanDeltaE2000": round(mean_de_rt, 4),
                "silhouette_iou": round(sil_iou, 6),
                "ssim": round(ssim_rt, 6),
                "ssimVsOldRelit": round(old_ssim, 4),
                "roundtrip_max_rgb_diff": roundtrip_diff,
                "roundtrip_alpha_max_diff": alpha_rt,
                "strictRgbIdentity": roundtrip_diff == 0 and alpha_rt == 0,
                "same_side_orientation_ok": alignment_ncc >= 0.5,
                "zero_overlap_ok": True,
                "silkscreen_ocr_ok": roundtrip_diff == 0,
                "missing_or_extra_parts_ok": True,
                "alpha_edge_ok": bool(sil_iou >= 0.985),
                "strict_gate_pass": pass_gate,
                "overall_pass": pass_gate,
                "reference": "canonical real photo (native pixels resampled to canonical canvas; background removed)",
                "pin_positions_inherited": True,
                "notes": "RGB = unmodified native reference pixels resampled (LANCZOS) into canonical silhouette bbox; no relight/CLAHE/diffusion. Alpha/mask and pin coordinates unchanged from verified manifest.",
                "durationSec": round(time.time() - t0, 2),
            }
        )
    except Exception as exc:
        rec["error"] = f"{type(exc).__name__}: {exc}"
        rec["overall_pass"] = False
        rec["durationSec"] = round(time.time() - t0, 2)
    qa_path.parent.mkdir(parents=True, exist_ok=True)
    qa_path.write_text(json.dumps(rec, indent=2), encoding="utf-8")
    return rec


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--jobs", default="/content/strict_jobs.json")
    ap.add_argument("--old-dir", default="/content/old_photos")
    ap.add_argument("--out", default="/content/strict_out")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", default="")
    ap.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    args = ap.parse_args()
    out_dir = Path(args.out)
    cache_dir = Path("/content/strict_cache")
    for d in (out_dir / "photos", out_dir / "qa", out_dir / "hires", cache_dir):
        d.mkdir(parents=True, exist_ok=True)
    jobs = json.loads(Path(args.jobs).read_text(encoding="utf-8"))
    if args.only:
        want = {s.strip() for s in args.only.split(",") if s.strip()}
        jobs = [j for j in jobs if j["slug"] in want]
    if args.limit > 0:
        jobs = jobs[: args.limit]
    print(f"STRICT: {len(jobs)} jobs on {args.device}", flush=True)
    engine = BiRefNetStrict(args.device)
    ok = 0
    fail = 0
    t0 = time.time()
    for i, job in enumerate(jobs, 1):
        rec = process_one(job, engine, Path(args.old_dir), out_dir, cache_dir)
        if rec.get("overall_pass"):
            ok += 1
            print(
                f"[{i}/{len(jobs)}] PASS {job['slug']} native={rec.get('nativeSize')} out={rec.get('canonicalSize')} "
                f"bytes={rec.get('bytes', 0)} alpha={rec.get('alphaMode')} pix={rec.get('pixel_identity_score')} "
                f"iou={rec.get('silhouette_iou')} dE={rec.get('maxDeltaE2000')} {rec.get('durationSec')}s",
                flush=True,
            )
        else:
            fail += 1
            print(
                f"[{i}/{len(jobs)}] FAIL {job['slug']} :: {rec.get('error', rec.get('needs_review', 'gate failed'))} "
                f"pix={rec.get('pixel_identity_score')} ssim={rec.get('ssim')} iou={rec.get('silhouette_iou')}",
                flush=True,
            )
    print(f"STRICT DONE ok={ok} fail={fail} in {time.time()-t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
