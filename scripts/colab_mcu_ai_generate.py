#!/usr/bin/env python3
"""Generate photoreal board artwork with the trained LoRA + ControlNet.

Uses /content/mcu_ai/out/lora_board_style and
/content/mcu_ai/out/controlnet_layout2render, plus paired boards from
/content/mcu_ai/dataset/boards/<id>/{condition.png,render.png,target.png}.

Outputs under /content/mcu_ai/out/generated/:
  <id>__<slug>/ai_00.png, ai_01.png, ... (RGBA cutout), cad_render.png,
  condition.png, meta.json
and /content/mcu_ai/out/showcase_contact_sheet.png.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import random
import re
import shutil
import time
from typing import Any

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path("/content/mcu_ai")
DS = ROOT / "dataset" / "boards"
OUT = pathlib.Path(os.environ.get("MCU_AI_OUT", str(ROOT / "out")))
GEN = OUT / "generated"
LOG = ROOT / "generate.log"

PROMPT = ("top-down studio photograph of a printed circuit board, isolated on white background, "
          "macro product photography, 5600K softbox lighting, high detail, sharp focus")
NEG_PROMPT = "blurry, low quality, text, watermark, illustration, cartoon, distorted, dark background, multiple boards"

MCU_RE = re.compile(
    r"arduino|leonardo|uno|mega|nano|micro|pro\s*mini|due|mkr|teensy|"
    r"esp32|esp8266|esp-?12|wemos|nodemcu|wroom|"
    r"pico|rp2040|rp2350|raspberry|"
    r"stm32|bluepill|blackpill|nucleo|discovery|"
    r"msp430|nrf52|nrf52840|xiao|feather|itsybitsy|metro|qt\s*py|"
    r"attiny|atmega|pic18|pinguino|saml|samd|ch32|ch55|stc|"
    r"olimex|siriot|sirmicro|seeed|adafruit|sparkfun|devkit|dev[-_ ]?board|"
    r"keyboard|macropad|breakout|module",
    re.I,
)


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def slugify(s: str) -> str:
    s = re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-").lower()
    return s[:64] or "board"


def trim_pad_rgba(img: Image.Image, res: int, bg=(255, 255, 255)) -> tuple[Image.Image, Image.Image]:
    """Return (RGB on bg, alpha mask) with the exact trim/pad used in prepare.py."""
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
            rgb = rgb.crop((int(x0), int(y0), int(x1), int(y1)))
            rgba = rgba.crop((int(x0), int(y0), int(x1), int(y1)))
    w, h = rgb.size
    margin = 0.06
    scale = min((res * (1 - 2 * margin)) / max(w, 1), (res * (1 - 2 * margin)) / max(h, 1))
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    rgb_r = rgb.resize((nw, nh), Image.LANCZOS)
    alpha_r = rgba.getchannel("A").resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGB", (res, res), bg)
    mask = Image.new("L", (res, res), 0)
    pos = ((res - nw) // 2, (res - nh) // 2)
    out.paste(rgb_r, pos)
    mask.paste(alpha_r, pos)
    return out, mask


def collect_targets(limit: int = 0) -> list[dict[str, Any]]:
    manifest_p = ROOT / "dataset_manifest.json"
    manifest = json.loads(manifest_p.read_text(encoding="utf-8")) if manifest_p.exists() else {}
    pairs = manifest.get("pairs") or []
    if not pairs:
        # fall back to scanning dirs
        for d in sorted(DS.iterdir()):
            if (d / "condition.png").exists() and (d / "render.png").exists() and (d / "target.png").exists():
                m = json.loads((d / "meta.json").read_text(encoding="utf-8"))
                pairs.append({"id": m["id"], "image": str(d / "target.png"),
                              "condition": str(d / "condition.png"),
                              "repo": m.get("repo"), "relpath": m.get("relpath")})
    targets = []
    for p in pairs:
        rel = f"{p.get('repo', '')}/{p.get('relpath', '')}"
        if MCU_RE.search(rel):
            targets.append(p)
    # fallback: if too few MCU matches, include everything
    if len(targets) < 8:
        targets = list(pairs)
    # sort so known showcase boards come first
    priority = ["leonardo", "uno", "nano", "mega", "micro", "esp32", "pico", "rp2040", "bluepill", "stm32"]
    def rank(p):
        s = f"{p.get('repo','')}/{p.get('relpath','')}".lower()
        for i, k in enumerate(priority):
            if k in s:
                return i
        return len(priority)
    targets.sort(key=rank)
    if limit:
        targets = targets[:limit]
    return targets


def make_sheet(items: list[dict[str, Any]], path: pathlib.Path, cols: int = 4, cell: int = 320) -> None:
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
        label = it.get("label", "")[:38]
        draw.rectangle([c * cell, r * cell + cell - 22, (c + 1) * cell, (r + 1) * cell], fill=(20, 26, 38))
        draw.text((c * cell + 6, r * cell + cell - 18), label, fill=(255, 255, 255), font=font)
    sheet.save(path, optimize=True)
    log(f"sheet saved {path} ({sheet.size[0]}x{sheet.size[1]})")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--variants", type=int, default=2)
    ap.add_argument("--steps", type=int, default=28)
    ap.add_argument("--guidance", type=float, default=7.5)
    ap.add_argument("--cn-scale", type=float, default=0.9)
    ap.add_argument("--res", type=int, default=512)
    ap.add_argument("--seed", type=int, default=1234)
    ap.add_argument("--base-model", default="Lykon/dreamshaper-8")
    ap.add_argument("--lora-dir", default=str(OUT / "lora_board_style"))
    ap.add_argument("--controlnet-dir", default=str(OUT / "controlnet_layout2render"))
    args = ap.parse_args()

    ROOT.mkdir(parents=True, exist_ok=True)
    GEN.mkdir(parents=True, exist_ok=True)
    log(f"torch={torch.__version__} cuda={torch.cuda.is_available()} device={torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'cpu'}")

    from diffusers import ControlNetModel, DPMSolverMultistepScheduler, StableDiffusionControlNetPipeline

    lora_dir = pathlib.Path(args.lora_dir)
    cn_dir = pathlib.Path(args.controlnet_dir)
    if not cn_dir.exists():
        raise RuntimeError(f"missing controlnet dir {cn_dir}")
    base = args.base_model
    # use base saved in lora meta if present
    try:
        lm = json.loads((lora_dir / "training_meta.json").read_text(encoding="utf-8"))
        if lm.get("base_model"):
            base = lm["base_model"]
    except Exception:
        pass
    log(f"loading pipeline base={base} lora={lora_dir} controlnet={cn_dir}")
    controlnet = ControlNetModel.from_pretrained(str(cn_dir), torch_dtype=torch.float16)
    pipe = StableDiffusionControlNetPipeline.from_pretrained(
        base, controlnet=controlnet, torch_dtype=torch.float16,
        safety_checker=None, requires_safety_checker=False,
    )
    if (lora_dir / "pytorch_lora_weights.safetensors").exists():
        try:
            pipe.unet.load_attn_procs(str(lora_dir), weight_name="pytorch_lora_weights.safetensors")
            log("loaded LoRA weights")
        except Exception as e:  # noqa: BLE001
            log(f"WARN LoRA load failed: {e}")
    elif (lora_dir / "lora_raw_state.pt").exists():
        try:
            from peft import LoraConfig
            rank = 16
            try:
                lm = json.loads((lora_dir / "training_meta.json").read_text(encoding="utf-8"))
                rank = int(lm.get("rank", 16))
            except Exception:
                pass
            pipe.unet.add_adapter(LoraConfig(r=rank, lora_alpha=rank * 2,
                                             init_lora_weights="gaussian",
                                             target_modules=["to_k", "to_q", "to_v", "to_out.0"]))
            sd = torch.load(lora_dir / "lora_raw_state.pt", map_location="cpu")
            missing, unexpected = pipe.unet.load_state_dict(sd, strict=False)
            log(f"loaded raw LoRA state: {len(sd)} tensors missing={len(missing)} unexpected={len(unexpected)}")
        except Exception as e:  # noqa: BLE001
            log(f"WARN raw LoRA load failed: {e}")
    try:
        pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True)
    except Exception as e:  # noqa: BLE001
        log(f"scheduler fallback: {e}")
    pipe.set_progress_bar_config(disable=True)
    pipe.enable_vae_slicing()
    pipe.enable_attention_slicing()
    pipe.to("cuda")

    targets = collect_targets(args.limit)
    log(f"targets={len(targets)} variants={args.variants} steps={args.steps}")

    gen_items: list[dict[str, Any]] = []
    t0 = time.time()
    for ti, p in enumerate(targets):
        bid = p["id"]
        d = DS / bid
        rel = f"{p.get('repo', '')}/{p.get('relpath', '')}"
        name = pathlib.Path(p.get("relpath", bid)).stem
        slug = slugify(f"{p.get('repo', '')}-{name}")
        outdir = GEN / f"{bid}__{slug}"
        outdir.mkdir(parents=True, exist_ok=True)
        # skip if already generated with requested variants
        existing = sorted(outdir.glob("ai_*.png"))
        if len(existing) >= args.variants:
            for e in existing[: args.variants]:
                gen_items.append({"path": str(e), "label": f"{name} (cached)"})
            continue
        cond_path = d / "condition.png"
        render_path = d / "render.png"
        if not cond_path.exists() or not render_path.exists():
            continue
        cond = Image.open(cond_path).convert("RGB").resize((args.res, args.res), Image.LANCZOS)
        _, mask = trim_pad_rgba(Image.open(render_path), args.res)
        prompt = PROMPT + f", {name.replace('_', ' ')} board"
        made = []
        for vi in range(args.variants):
            seed = args.seed + ti * 17 + vi
            g = torch.Generator("cuda").manual_seed(seed)
            try:
                img = pipe(prompt=prompt, negative_prompt=NEG_PROMPT, image=cond,
                           num_inference_steps=args.steps, guidance_scale=args.guidance,
                           controlnet_conditioning_scale=args.cn_scale, generator=g).images[0]
            except Exception as e:  # noqa: BLE001
                log(f"generate fail {bid}: {e}")
                break
            img = img.resize((args.res, args.res), Image.LANCZOS)
            rgba = img.convert("RGBA")
            rgba.putalpha(mask)
            out_path = outdir / f"ai_{vi:02d}.png"
            rgba.save(out_path, optimize=True)
            made.append(str(out_path))
            gen_items.append({"path": str(out_path), "label": f"{name} #{vi}"})
        shutil.copy2(cond_path, outdir / "condition.png")
        shutil.copy2(render_path, outdir / "cad_render.png")
        (outdir / "meta.json").write_text(json.dumps({
            "id": bid, "slug": slug, "repo": p.get("repo"), "relpath": p.get("relpath"),
            "prompt": prompt, "negative_prompt": NEG_PROMPT, "seed_base": args.seed + ti * 17,
            "steps": args.steps, "guidance": args.guidance, "controlnet_scale": args.cn_scale,
            "outputs": [pathlib.Path(x).name for x in made],
            "provenance": "ai-cad-hybrid (KiCad 2D layers + ControlNet + LoRA; alpha mask from KiCad 3D render)",
        }, indent=2), encoding="utf-8")
        if (ti + 1) % 5 == 0 or ti == 0:
            el = time.time() - t0
            log(f"generated {ti + 1}/{len(targets)} ({len(gen_items)} imgs) elapsed={el:.0f}s")
        if (ti + 1) % 24 == 0:
            make_sheet(gen_items[:24], OUT / "showcase_contact_sheet.png")

    # contact sheets: first 24 and all (up to 64)
    make_sheet(gen_items[:24], OUT / "showcase_contact_sheet.png")
    make_sheet(gen_items[:64], OUT / "showcase_contact_sheet_64.png")
    summary = {"targets": len(targets), "images": len(gen_items), "seconds": round(time.time() - t0, 1),
               "prompt": PROMPT, "negative_prompt": NEG_PROMPT, "steps": args.steps,
               "guidance": args.guidance, "controlnet_scale": args.cn_scale, "base_model": base,
               "items": gen_items}
    (OUT / "generation_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    log(f"GENERATION DONE images={len(gen_items)} seconds={summary['seconds']}")


if __name__ == "__main__":
    main()
