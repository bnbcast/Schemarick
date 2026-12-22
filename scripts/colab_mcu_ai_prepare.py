#!/usr/bin/env python3
"""Synthesize a paired PCB dataset from the KiCad board corpus on Colab.

For every unique board in /content/mcu_ai_dataset:
  - condition.png : 512x512 colored 2D layer composite (F.Cu, F.Silkscreen,
                    Edge.Cuts, F.Mask) on a dark background (via kicad-cli SVG)
  - render.png    : 512x512 transparent top-down KiCad 3D render (optional/time-budgeted)
  - target.png    : render composited on white (for diffusion training)
  - meta.json     : board metadata + timings + success flags

CLI:
  python colab_mcu_ai_prepare.py [--svg-workers 8] [--render-workers 4]
      [--max-render 0] [--render-budget 9000] [--skip-3d] [--skip-2d]
      [--res 512] [--limit 0]
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import io
import json
import os
import pathlib
import shutil
import subprocess
import time
from typing import Any

from PIL import Image

ROOT = pathlib.Path("/content/mcu_ai")
CORPUS = pathlib.Path("/content/mcu_ai_dataset")
DS = ROOT / "dataset" / "boards"
LOG = ROOT / "prepare.log"


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    ROOT.mkdir(parents=True, exist_ok=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def run(cmd: list[str], timeout: int = 120) -> tuple[int, str, float]:
    t0 = time.time()
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout,
                           encoding="utf-8", errors="replace")
        return p.returncode, (p.stdout or "") + (p.stderr or ""), time.time() - t0
    except subprocess.TimeoutExpired:
        return 124, "timeout", time.time() - t0
    except Exception as e:  # noqa: BLE001
        return 1, str(e), time.time() - t0


def trim_and_pad(img: Image.Image, res: int, bg: tuple[int, int, int]) -> Image.Image:
    """Composite RGBA on bg, crop to non-bg bbox, fit into res x res with margin."""
    rgba = img.convert("RGBA")
    canvas = Image.new("RGBA", rgba.size, bg + (255,))
    canvas.alpha_composite(rgba)
    rgb = canvas.convert("RGB")
    # bbox of pixels differing from bg
    import numpy as np
    arr = np.asarray(rgb, dtype=np.int16)
    diff = np.abs(arr - np.array(bg, dtype=np.int16)).max(axis=2)
    ys, xs = (diff > 12).nonzero()
    if len(xs) and len(ys):
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        if (x1 - x0) > 8 and (y1 - y0) > 8:
            rgb = rgb.crop((int(x0), int(y0), int(x1), int(y1)))
    w, h = rgb.size
    margin = 0.06
    scale = min((res * (1 - 2 * margin)) / max(w, 1), (res * (1 - 2 * margin)) / max(h, 1))
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    rgb = rgb.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGB", (res, res), bg)
    out.paste(rgb, ((res - nw) // 2, (res - nh) // 2))
    return out


def make_condition(board: pathlib.Path, outdir: pathlib.Path, res: int) -> tuple[bool, float, str]:
    svg = outdir / "condition.svg"
    rc, out, dt = run([
        "kicad-cli", "pcb", "export", "svg",
        "--layers", "F.Cu,F.Silkscreen,Edge.Cuts,F.Mask",
        "--exclude-drawing-sheet", "--page-size-mode", "2",
        "-o", str(svg), str(board),
    ], timeout=60)
    if rc != 0 or not svg.exists() or svg.stat().st_size < 200:
        return False, dt, f"svg rc={rc} {out[-200:]}"
    try:
        import cairosvg
        png = cairosvg.svg2png(url=str(svg), output_width=768)
        img = Image.open(io.BytesIO(png)).convert("RGBA")
        cond = trim_and_pad(img, res, (10, 16, 28))  # dark navy so white silkscreen shows
        cond.save(outdir / "condition.png", optimize=True)
        svg.unlink(missing_ok=True)
        return True, dt, ""
    except Exception as e:  # noqa: BLE001
        return False, dt, f"cairosvg: {e}"


def make_render(board: pathlib.Path, outdir: pathlib.Path, res: int,
                quality: str, zoom: float) -> tuple[bool, float, str]:
    png = outdir / "render.png"
    cmd = [
        "kicad-cli", "pcb", "render", "--side", "top", "--background", "transparent",
        "--zoom", str(zoom), "--width", str(res), "--height", str(res),
        "--quality", quality, "-o", str(png), str(board),
    ]
    rc, out, dt = run(cmd, timeout=300)
    if rc != 0 or not png.exists() or png.stat().st_size < 500:
        if quality != "high":
            cmd[cmd.index("--quality") + 1] = "high"
            rc, out, dt2 = run(cmd, timeout=300)
            dt += dt2
        if rc != 0 or not png.exists() or png.stat().st_size < 500:
            return False, dt, f"render rc={rc} {out[-300:]}"
    try:
        rgba = Image.open(png).convert("RGBA")
        target = trim_and_pad(rgba, res, (255, 255, 255))
        target.save(outdir / "target.png", optimize=True)
        return True, dt, ""
    except Exception as e:  # noqa: BLE001
        return False, dt, f"post: {e}"


def _do_2d_task(task: tuple[str, str, int]) -> tuple[bool, float, str]:
    """Worker for ProcessPoolExecutor (cairosvg is Python CPU-bound, needs processes)."""
    board_s, outdir_s, res = task
    outdir = pathlib.Path(outdir_s)
    outdir.mkdir(parents=True, exist_ok=True)
    if (outdir / "condition.png").exists() and (outdir / "condition.png").stat().st_size > 1000:
        return True, 0.0, "cached"
    return make_condition(pathlib.Path(board_s), outdir, res)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--svg-workers", type=int, default=8)
    ap.add_argument("--render-workers", type=int, default=4)
    ap.add_argument("--max-render", type=int, default=0)
    ap.add_argument("--render-budget", type=int, default=9000)
    ap.add_argument("--skip-3d", action="store_true")
    ap.add_argument("--skip-2d", action="store_true")
    ap.add_argument("--res", type=int, default=512)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--quality", default=os.environ.get("RENDER_QUALITY", "basic"))
    ap.add_argument("--zoom", type=float, default=0.86)
    ap.add_argument("--include-unrouted", action="store_true")
    args = ap.parse_args()

    ROOT.mkdir(parents=True, exist_ok=True)
    DS.mkdir(parents=True, exist_ok=True)
    idx = json.loads((CORPUS / "index.json").read_text(encoding="utf-8"))
    boards = idx["boards"]
    if not args.include_unrouted:
        before = len(boards)
        boards = [b for b in boards if "unrouted" not in b["relpath"].lower()]
        log(f"skipped unrouted variants: {before - len(boards)}")
    if args.limit:
        boards = boards[: args.limit]
    log(f"boards={len(boards)} svg_workers={args.svg_workers} render_workers={args.render_workers} res={args.res} quality={args.quality}")

    # ensure board dirs + meta
    metas: dict[str, dict[str, Any]] = {}
    for b in boards:
        d = DS / b["id"]
        d.mkdir(parents=True, exist_ok=True)
        mpath = d / "meta.json"
        if mpath.exists():
            try:
                metas[b["id"]] = json.loads(mpath.read_text(encoding="utf-8"))
                continue
            except Exception:
                pass
        metas[b["id"]] = {**b, "condition": False, "render": False}

    def board_path(b: dict) -> pathlib.Path:
        return CORPUS / "boards" / b["relpath"]

    def do_3d(b: dict):
        d = DS / b["id"]
        if (d / "target.png").exists() and (d / "render.png").exists():
            return b["id"], True, 0.0, "cached"
        ok, dt, err = make_render(board_path(b), d, args.res, args.quality, args.zoom)
        return b["id"], ok, dt, err

    t0 = time.time()
    if not args.skip_2d:
        log("=== pass 1: 2D layer composites for all boards ===")
        done = 0
        tasks: list[tuple[str, str, str]] = []
        for b in boards:
            d = DS / b["id"]
            if (d / "condition.png").exists() and (d / "condition.png").stat().st_size > 1000:
                metas[b["id"]]["condition"] = True
                done += 1
                continue
            tasks.append((b["id"], str(board_path(b)), str(d)))
        if done:
            log(f"2D cached={done}")
        with cf.ProcessPoolExecutor(max_workers=args.svg_workers) as ex:
            futs = {ex.submit(_do_2d_task, (bp, dp, args.res)): bid for bid, bp, dp in tasks}
            for fut in cf.as_completed(futs):
                bid = futs[fut]
                try:
                    ok, dt, err = fut.result()
                except Exception as e:  # noqa: BLE001
                    ok, dt, err = False, 0.0, str(e)
                metas[bid]["condition"] = ok
                if not ok:
                    metas[bid]["condition_error"] = err
                done += 1
                if done % 50 == 0 or done == len(boards):
                    okc = sum(1 for m in metas.values() if m.get("condition"))
                    log(f"2D {done}/{len(boards)} ok={okc} elapsed={time.time() - t0:.0f}s")
                (DS / bid / "meta.json").write_text(json.dumps(metas[bid], indent=2), encoding="utf-8")

    if not args.skip_3d:
        log("=== pass 2: 3D top-down renders (time-budgeted) ===")
        # only render boards with a condition (valid board)
        cands = [b for b in boards if metas[b["id"]].get("condition")]
        if args.max_render:
            cands = cands[: args.max_render]
        # skip cached
        todo = [b for b in cands if not ((DS / b["id"] / "target.png").exists() and (DS / b["id"] / "render.png").exists())]
        log(f"render candidates={len(cands)} todo={len(todo)} budget={args.render_budget}s")
        done = 0
        t_start = time.time()
        with cf.ThreadPoolExecutor(max_workers=args.render_workers) as ex:
            pending = {}
            it = iter(todo)
            # submit initial batch
            for _ in range(args.render_workers * 2):
                try:
                    b = next(it)
                    pending[ex.submit(do_3d, b)] = b["id"]
                except StopIteration:
                    break
            while pending:
                # wait for next completed
                done_set, _ = cf.wait(pending.keys(), return_when=cf.FIRST_COMPLETED)
                for fut in done_set:
                    bid = pending.pop(fut)
                    try:
                        bid, ok, dt, err = fut.result()
                    except Exception as e:  # noqa: BLE001
                        ok, err = False, str(e)
                    metas[bid]["render"] = ok
                    if not ok:
                        metas[bid]["render_error"] = err
                    (DS / bid / "meta.json").write_text(json.dumps(metas[bid], indent=2), encoding="utf-8")
                    done += 1
                    if done % 10 == 0:
                        okr = sum(1 for m in metas.values() if m.get("render"))
                        elapsed = time.time() - t_start
                        rate = done / max(elapsed, 1e-6)
                        log(f"3D {done}/{len(todo)} ok={okr} elapsed={elapsed:.0f}s rate={rate * 60:.1f}/min")
                    # submit next if within budget
                    if time.time() - t_start < args.render_budget:
                        try:
                            b = next(it)
                            pending[ex.submit(do_3d, b)] = b["id"]
                        except StopIteration:
                            pass
                if time.time() - t_start >= args.render_budget and pending:
                    log("render budget reached; waiting for in-flight tasks")
                    break
            # let in-flight finish
            for fut in list(pending):
                try:
                    bid, ok, dt, err = fut.result()
                    metas[bid]["render"] = ok
                    if not ok:
                        metas[bid]["render_error"] = err
                    (DS / bid / "meta.json").write_text(json.dumps(metas[bid], indent=2), encoding="utf-8")
                except Exception:
                    pass

    # final summary
    summary = {
        "total": len(boards),
        "condition_ok": sum(1 for m in metas.values() if m.get("condition")),
        "render_ok": sum(1 for m in metas.values() if m.get("render")),
        "seconds": round(time.time() - t0, 1),
        "res": args.res,
        "quality": args.quality,
        "boards": list(metas.values()),
    }
    (ROOT / "dataset_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    log(f"SUMMARY total={summary['total']} condition_ok={summary['condition_ok']} render_ok={summary['render_ok']} seconds={summary['seconds']}")

    # contact sheet of up to 16 condition/render pairs
    try:
        ids = [m["id"] for m in metas.values() if m.get("condition") and m.get("render")][:16]
        if ids:
            cols, rows, cell = 4, min(4, (len(ids) + 3) // 4), 256
            sheet = Image.new("RGB", (cols * cell * 2, rows * cell), (255, 255, 255))
            for i, bid in enumerate(ids):
                r, c = divmod(i, cols)
                cond = Image.open(DS / bid / "condition.png").convert("RGB").resize((cell, cell))
                targ = Image.open(DS / bid / "target.png").convert("RGB").resize((cell, cell))
                sheet.paste(cond, (c * cell * 2, r * cell))
                sheet.paste(targ, (c * cell * 2 + cell, r * cell))
            sheet.save(ROOT / "dataset_contact_sheet.png", optimize=True)
            log("saved dataset_contact_sheet.png")
    except Exception as e:  # noqa: BLE001
        log(f"contact sheet failed: {e}")


if __name__ == "__main__":
    main()
