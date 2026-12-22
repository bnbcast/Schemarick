#!/usr/bin/env python3
"""Train SD1.5 LoRA (board photorealism) + ControlNet (layout -> photoreal render) on Colab GPU.

Data:
  /content/mcu_ai/dataset/boards/<id>/{condition.png,target.png,meta.json}
  /content/hardware-photos/*.webp  (real hardware studio photos, unpaired style corpus)

Stages:
  lora       : LoRA on UNet attention layers using synthetic 3D renders + real photos
  controlnet : fine-tune ControlNet (canny init) on paired (2D layout -> 3D render)
  both       : lora then controlnet

Run:
  colab exec -s mcu-train -f scripts/colab_mcu_ai_train.py --timeout 0
"""
from __future__ import annotations

import argparse
import json
import math
import os
import pathlib
import random
import time
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from torch.utils.data import DataLoader, Dataset

ROOT = pathlib.Path("/content/mcu_ai")
DS = ROOT / "dataset"
OUT = pathlib.Path(os.environ.get("MCU_AI_OUT", str(ROOT / "out")))
LOG = ROOT / "train.log"

PROMPT = ("top-down studio photograph of a printed circuit board, isolated on white background, "
          "macro product photography, 5600K softbox lighting, high detail, sharp focus")
NEG_PROMPT = "blurry, low quality, text, watermark, illustration, cartoon, distorted"

BASE_MODELS = [
    os.environ.get("BASE_MODEL", "").strip(),
    "Lykon/dreamshaper-8",
    "emilianJR/epiCRealism",
    "stable-diffusion-v1-5/stable-diffusion-v1-5",
    "CompVis/stable-diffusion-v1-4",
]
CONTROLNET_MODELS = [
    os.environ.get("CONTROLNET_MODEL", "").strip(),
    "lllyasviel/control_v11p_sd15_canny",
    "lllyasviel/control_v11p_sd15_lineart",
    "lllyasviel/control_v11p_sd15_scribble",
]


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    ROOT.mkdir(parents=True, exist_ok=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def pick_first(candidates: list[str], label: str) -> str:
    from huggingface_hub import HfApi
    api = HfApi()
    for c in candidates:
        if not c:
            continue
        try:
            info = api.model_info(c)
            log(f"{label}: using {c} (sha {getattr(info, 'sha', '?')[:8]})")
            return c
        except Exception as e:  # noqa: BLE001
            log(f"{label}: candidate {c} unavailable: {str(e)[:120]}")
    raise RuntimeError(f"no accessible {label} model found")


def trim_pad_rgb(img: Image.Image, res: int, bg=(255, 255, 255)) -> Image.Image:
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
    w, h = rgb.size
    margin = 0.06
    scale = min((res * (1 - 2 * margin)) / max(w, 1), (res * (1 - 2 * margin)) / max(h, 1))
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    rgb = rgb.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGB", (res, res), bg)
    out.paste(rgb, ((res - nw) // 2, (res - nh) // 2))
    return out


def build_manifest(res: int, max_pairs: int = 0) -> dict[str, Any]:
    """Scan board dataset + real photos, preprocess real photos, write manifest."""
    boards_dir = DS / "boards"
    photos_out = DS / "photos"
    photos_out.mkdir(parents=True, exist_ok=True)
    synthetic: list[dict[str, Any]] = []
    pairs: list[dict[str, Any]] = []
    for d in sorted(boards_dir.iterdir()) if boards_dir.exists() else []:
        if not d.is_dir():
            continue
        mp = d / "meta.json"
        if not mp.exists():
            continue
        try:
            m = json.loads(mp.read_text(encoding="utf-8"))
        except Exception:
            continue
        target = d / "target.png"
        cond = d / "condition.png"
        if target.exists():
            synthetic.append({"id": m["id"], "image": str(target), "source": "synthetic",
                              "repo": m.get("repo"), "relpath": m.get("relpath")})
        if target.exists() and cond.exists():
            pairs.append({"id": m["id"], "image": str(target), "condition": str(cond),
                          "repo": m.get("repo"), "relpath": m.get("relpath")})
    if max_pairs:
        pairs = pairs[:max_pairs]

    real_photos: list[dict[str, Any]] = []
    hp = pathlib.Path("/content/hardware-photos")
    if hp.exists():
        for i, p in enumerate(sorted(hp.glob("*.webp"))):
            out = photos_out / (p.stem + ".png")
            if not out.exists():
                try:
                    img = Image.open(p)
                    trim_pad_rgb(img, res).save(out, optimize=True)
                except Exception as e:  # noqa: BLE001
                    log(f"photo skip {p.name}: {e}")
                    continue
            real_photos.append({"id": f"photo_{i:04d}", "image": str(out), "source": "real",
                                "repo": "hardware-photos", "relpath": p.name})
    manifest = {"generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "res": res, "synthetic": synthetic, "real_photos": real_photos, "pairs": pairs}
    (ROOT / "dataset_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    log(f"manifest: synthetic={len(synthetic)} real_photos={len(real_photos)} pairs={len(pairs)}")
    return manifest


class ImageDataset(Dataset):
    def __init__(self, items: list[dict], key: str, res: int, augment: bool = True):
        self.items = items
        self.key = key
        self.res = res
        self.augment = augment

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        it = self.items[i]
        img = Image.open(it[self.key]).convert("RGB").resize((self.res, self.res), Image.LANCZOS)
        if self.augment and random.random() < 0.5:
            img = img.transpose(Image.FLIP_LEFT_RIGHT)
        arr = np.asarray(img, dtype=np.float32) / 127.5 - 1.0
        return torch.from_numpy(arr).permute(2, 0, 1)


class PairDataset(Dataset):
    def __init__(self, items: list[dict], res: int, augment: bool = True):
        self.items = items
        self.res = res
        self.augment = augment

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        it = self.items[i]
        c = Image.open(it["condition"]).convert("RGB").resize((self.res, self.res), Image.LANCZOS)
        if self.augment and random.random() < 0.5:
            c = c.transpose(Image.FLIP_LEFT_RIGHT)
        ca = torch.from_numpy(np.asarray(c, dtype=np.float32) / 127.5 - 1.0).permute(2, 0, 1)
        return ca, it["image"]


def save_lora(unet, out_dir: pathlib.Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    saved = False
    try:
        unet.save_attn_procs(str(out_dir), weight_name="pytorch_lora_weights.safetensors")
        saved = True
        log(f"saved diffusers LoRA -> {out_dir}/pytorch_lora_weights.safetensors")
    except Exception as e:  # noqa: BLE001
        log(f"save_attn_procs failed: {e}")
    try:
        from peft import get_peft_model_state_dict
        sd = get_peft_model_state_dict(unet)
        if sd:
            from safetensors.torch import save_file
            save_file({k: v.detach().cpu().contiguous() for k, v in sd.items()},
                      str(out_dir / "adapter_model.safetensors"))
            log(f"saved PEFT LoRA ({len(sd)} tensors) -> {out_dir}/adapter_model.safetensors")
            saved = True
    except Exception as e:  # noqa: BLE001
        log(f"peft save failed: {e}")
    if not saved:
        raw = {k: v.detach().cpu() for k, v in unet.state_dict().items() if "lora" in k.lower()}
        if raw:
            torch.save(raw, out_dir / "lora_raw_state.pt")
            log(f"saved raw LoRA state ({len(raw)} tensors) -> {out_dir}/lora_raw_state.pt")
        else:
            raise RuntimeError("could not save LoRA weights")


def make_grid(images: list[torch.Tensor], path: pathlib.Path, cols: int = 4) -> None:
    from torchvision.utils import save_image
    grid = torch.stack(images)
    save_image(grid, str(path), nrow=cols, normalize=True, value_range=(-1, 1))


def train_lora(args, manifest: dict[str, Any]) -> pathlib.Path:
    from diffusers import AutoencoderKL, DDPMScheduler, StableDiffusionPipeline, UNet2DConditionModel
    from transformers import CLIPTextModel, CLIPTokenizer
    from peft import LoraConfig

    device = "cuda"
    base = pick_first(BASE_MODELS, "base model")
    out_dir = OUT / "lora_board_style"
    out_dir.mkdir(parents=True, exist_ok=True)
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    log(f"lora: base={base} dtype={dtype}")
    log("lora: loading tokenizer/text encoder/vae/unet/scheduler")
    tokenizer = CLIPTokenizer.from_pretrained(base, subfolder="tokenizer")
    text_encoder = CLIPTextModel.from_pretrained(base, subfolder="text_encoder", torch_dtype=dtype).to(device).eval()
    vae = AutoencoderKL.from_pretrained(base, subfolder="vae", torch_dtype=torch.float32).to(device).eval()
    unet = UNet2DConditionModel.from_pretrained(base, subfolder="unet", torch_dtype=dtype).to(device)
    scheduler = DDPMScheduler.from_pretrained(base, subfolder="scheduler")
    for p in vae.parameters():
        p.requires_grad_(False)
    for p in text_encoder.parameters():
        p.requires_grad_(False)
    vae.enable_slicing()
    vae.enable_tiling()
    unet.enable_gradient_checkpointing()
    unet.add_adapter(LoraConfig(
        r=args.lora_rank, lora_alpha=args.lora_rank * 2,
        init_lora_weights="gaussian", target_modules=["to_k", "to_q", "to_v", "to_out.0"],
    ))
    trainable = [p for p in unet.parameters() if p.requires_grad]
    n_train = sum(p.numel() for p in trainable)
    log(f"lora: trainable params={n_train:,} ({len(trainable)} tensors)")
    optimizer = torch.optim.AdamW(trainable, lr=args.lora_lr, weight_decay=0.01, betas=(0.9, 0.999))

    # dataset: mix synthetic renders and real photos
    items = manifest["synthetic"] + manifest["real_photos"]
    if args.max_lora_items:
        items = items[: args.max_lora_items]
    random.shuffle(items)
    random.seed(42)
    if len(items) > 20:
        val_items = items[: max(4, len(items) // 30)]
        train_items = items[len(val_items):]
    else:
        val_items, train_items = items[:1], items
    ds = ImageDataset(train_items, "image", args.res, augment=True)
    dl = DataLoader(ds, batch_size=args.lora_batch, shuffle=True, num_workers=2, pin_memory=True, drop_last=True)

    # text embeddings (cached)
    def embed(texts: list[str]) -> torch.Tensor:
        tok = tokenizer(texts, padding="max_length", max_length=tokenizer.model_max_length,
                        truncation=True, return_tensors="pt")
        with torch.no_grad():
            return text_encoder(tok.input_ids.to(device))[0].to(dtype)

    emb_prompt = embed([PROMPT])
    emb_empty = embed([""])
    log(f"lora: embeds {tuple(emb_prompt.shape)}")

    # latent encode cache (by image path)
    latent_cache: dict[str, torch.Tensor] = {}
    cache_path = ROOT / "latents_lora.pt"
    if cache_path.exists():
        try:
            latent_cache = torch.load(cache_path, map_location="cpu")
            log(f"lora: loaded latent cache {len(latent_cache)}")
        except Exception:
            latent_cache = {}
    missing = [it["image"] for it in items if it["image"] not in latent_cache]
    if missing:
        log(f"lora: encoding {len(missing)} images with VAE")
        from torchvision import transforms
        tf = transforms.Compose([transforms.Resize((args.res, args.res)), transforms.ToTensor(),
                                 transforms.Normalize([0.5] * 3, [0.5] * 3)])
        bs = 8
        with torch.no_grad():
            for i in range(0, len(missing), bs):
                chunk = missing[i:i + bs]
                x = torch.stack([tf(Image.open(p).convert("RGB")) for p in chunk]).to(device, dtype=torch.float32)
                lat = vae.encode(x).latent_dist.sample() * vae.config.scaling_factor
                lat = lat.detach().to("cpu", dtype=torch.float16)
                for p, l in zip(chunk, lat):
                    latent_cache[p] = l
                if (i // bs) % 25 == 0:
                    log(f"lora: encoded {min(i + bs, len(missing))}/{len(missing)}")
        torch.save(latent_cache, cache_path)
        log(f"lora: saved latent cache {len(latent_cache)}")
    lat_list = [latent_cache[it["image"]] for it in items]

    # training loop
    steps = args.lora_steps
    warmup = max(10, int(steps * 0.05))
    def lr_lambda(step: int) -> float:
        if step < warmup:
            return step / max(1, warmup)
        return 0.5 * (1 + math.cos(math.pi * (step - warmup) / max(1, steps - warmup))) * 0.9 + 0.1
    sched = torch.optim.lr_scheduler.LambdaLR(optimizer, lr_lambda)
    pred_type = getattr(scheduler.config, "prediction_type", "epsilon")
    log(f"lora: start steps={steps} batch={args.lora_batch} pred={pred_type} lr={args.lora_lr}")
    unet.train()
    step = 0
    t0 = time.time()
    losses: list[float] = []
    n_items = len(lat_list)
    while step < steps:
        idx = torch.randint(0, n_items, (args.lora_batch,))
        lat = torch.stack([lat_list[int(i)] for i in idx]).to(device, dtype=dtype)
        # cheap horizontal flip augmentation in latent space
        for bi in range(lat.shape[0]):
            if random.random() < 0.5:
                lat[bi] = torch.flip(lat[bi], dims=[-1])
        noise = torch.randn_like(lat)
        bsz = lat.shape[0]
        ts = torch.randint(0, scheduler.config.num_train_timesteps, (bsz,), device=device, dtype=torch.long)
        noisy = scheduler.add_noise(lat, noise, ts)
        emb = (emb_empty if random.random() < 0.1 else emb_prompt).expand(bsz, -1, -1)
        with torch.autocast(device_type="cuda", dtype=dtype):
            pred = unet(noisy, ts, encoder_hidden_states=emb).sample
            if pred_type == "v_prediction":
                target = scheduler.get_velocity(lat, noise, ts)
            elif pred_type == "sample":
                target = lat
            else:
                target = noise
            loss = F.mse_loss(pred.float(), target.float())
        loss.backward()
        torch.nn.utils.clip_grad_norm_(trainable, 1.0)
        optimizer.step()
        sched.step()
        optimizer.zero_grad(set_to_none=True)
        step += 1
        losses.append(float(loss.detach()))
        if step % 20 == 0 or step == 1:
            avg = sum(losses[-20:]) / len(losses[-20:])
            el = time.time() - t0
            log(f"lora step {step}/{steps} loss={avg:.4f} lr={sched.get_last_lr()[0]:.2e} elapsed={el:.0f}s ({step / max(el, 1e-6):.2f} it/s)")
        if step % args.lora_save_every == 0:
            save_lora(unet, out_dir)
            log(f"lora: checkpoint at step {step}")
    save_lora(unet, out_dir)
    meta = {"base_model": base, "steps": step, "train_items": len(train_items), "val_items": len(val_items),
            "batch_size": args.lora_batch, "rank": args.lora_rank, "lr": args.lora_lr,
            "res": args.res, "prompt": PROMPT, "final_loss": float(np.mean(losses[-50:])),
            "seconds": round(time.time() - t0, 1)}
    (out_dir / "training_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    log(f"lora: DONE {meta}")
    return out_dir


def train_controlnet(args, manifest: dict[str, Any], base: str, lora_dir: pathlib.Path | None) -> pathlib.Path:
    from diffusers import AutoencoderKL, ControlNetModel, DDPMScheduler, UNet2DConditionModel
    from transformers import CLIPTextModel, CLIPTokenizer

    device = "cuda"
    out_dir = OUT / "controlnet_layout2render"
    out_dir.mkdir(parents=True, exist_ok=True)
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    cn_id = pick_first(CONTROLNET_MODELS, "controlnet")
    log(f"controlnet: base={base} init={cn_id} dtype={dtype}")
    tokenizer = CLIPTokenizer.from_pretrained(base, subfolder="tokenizer")
    text_encoder = CLIPTextModel.from_pretrained(base, subfolder="text_encoder", torch_dtype=dtype).to(device).eval()
    vae = AutoencoderKL.from_pretrained(base, subfolder="vae", torch_dtype=torch.float32).to(device).eval()
    unet = UNet2DConditionModel.from_pretrained(base, subfolder="unet", torch_dtype=dtype).to(device).eval()
    if lora_dir is not None and (lora_dir / "pytorch_lora_weights.safetensors").exists():
        try:
            unet.load_attn_procs(str(lora_dir), weight_name="pytorch_lora_weights.safetensors")
            log("controlnet: loaded style LoRA into frozen UNet")
        except Exception as e:  # noqa: BLE001
            log(f"controlnet: LoRA load skipped: {e}")
    controlnet = ControlNetModel.from_pretrained(cn_id, torch_dtype=dtype).to(device)
    scheduler = DDPMScheduler.from_pretrained(base, subfolder="scheduler")
    for p in vae.parameters():
        p.requires_grad_(False)
    for p in text_encoder.parameters():
        p.requires_grad_(False)
    for p in unet.parameters():
        p.requires_grad_(False)
    vae.enable_slicing()
    vae.enable_tiling()
    unet.enable_gradient_checkpointing()
    controlnet.enable_gradient_checkpointing()
    controlnet.train()
    n_train = sum(p.numel() for p in controlnet.parameters() if p.requires_grad)
    log(f"controlnet: trainable params={n_train:,}")

    pairs = manifest["pairs"]
    if not pairs:
        raise RuntimeError("no paired (condition,target) data found; run prepare stage with 3D renders")
    random.seed(42)
    random.shuffle(pairs)
    val_pairs = pairs[: max(4, len(pairs) // 25)]
    train_pairs = pairs[len(val_pairs):]
    ds = PairDataset(train_pairs, args.res, augment=True)
    dl = DataLoader(ds, batch_size=args.cn_batch, shuffle=True, num_workers=2, pin_memory=True, drop_last=True)

    def embed(texts: list[str]) -> torch.Tensor:
        tok = tokenizer(texts, padding="max_length", max_length=tokenizer.model_max_length,
                        truncation=True, return_tensors="pt")
        with torch.no_grad():
            return text_encoder(tok.input_ids.to(device))[0].to(dtype)
    emb_prompt = embed([PROMPT])
    emb_empty = embed([""])

    # cache target latents and condition tensors? condition is RGB 512; keep dataset; encode latents cache
    cache_path = ROOT / "latents_pairs.pt"
    latent_cache: dict[str, torch.Tensor] = {}
    if cache_path.exists():
        try:
            latent_cache = torch.load(cache_path, map_location="cpu")
            log(f"controlnet: loaded latent cache {len(latent_cache)}")
        except Exception:
            latent_cache = {}
    missing = [it["image"] for it in pairs if it["image"] not in latent_cache]
    if missing:
        log(f"controlnet: encoding {len(missing)} target renders")
        from torchvision import transforms
        tf = transforms.Compose([transforms.Resize((args.res, args.res)), transforms.ToTensor(),
                                 transforms.Normalize([0.5] * 3, [0.5] * 3)])
        bs = 8
        with torch.no_grad():
            for i in range(0, len(missing), bs):
                chunk = missing[i:i + bs]
                x = torch.stack([tf(Image.open(p).convert("RGB")) for p in chunk]).to(device, dtype=torch.float32)
                lat = vae.encode(x).latent_dist.sample() * vae.config.scaling_factor
                lat = lat.detach().to("cpu", dtype=torch.float16)
                for p, l in zip(chunk, lat):
                    latent_cache[p] = l
                if (i // bs) % 25 == 0:
                    log(f"controlnet: encoded {min(i + bs, len(missing))}/{len(missing)}")
        torch.save(latent_cache, cache_path)

    optimizer = torch.optim.AdamW([p for p in controlnet.parameters() if p.requires_grad],
                                  lr=args.cn_lr, weight_decay=0.01, betas=(0.9, 0.999))
    steps = args.cn_steps
    warmup = max(10, int(steps * 0.05))
    def lr_lambda(step: int) -> float:
        if step < warmup:
            return step / max(1, warmup)
        return 0.5 * (1 + math.cos(math.pi * (step - warmup) / max(1, steps - warmup))) * 0.9 + 0.1
    sched = torch.optim.lr_scheduler.LambdaLR(optimizer, lr_lambda)
    pred_type = getattr(scheduler.config, "prediction_type", "epsilon")
    accum = max(1, args.cn_grad_accum)
    log(f"controlnet: start steps={steps} batch={args.cn_batch} accum={accum} pairs={len(train_pairs)} pred={pred_type} lr={args.cn_lr}")
    t0 = time.time()
    step = 0
    losses: list[float] = []
    optimizer.zero_grad(set_to_none=True)
    while step < steps:
        for cond, paths in dl:
            if step >= steps:
                break
            cond = cond.to(device, dtype=dtype)
            bsz = cond.shape[0]
            lat = torch.stack([latent_cache[p] for p in paths]).to(device, dtype=dtype)
            noise = torch.randn_like(lat)
            ts = torch.randint(0, scheduler.config.num_train_timesteps, (bsz,), device=device, dtype=torch.long)
            noisy = scheduler.add_noise(lat, noise, ts)
            emb = (emb_empty if random.random() < 0.1 else emb_prompt).expand(bsz, -1, -1)
            with torch.autocast(device_type="cuda", dtype=dtype):
                down_res, mid_res = controlnet(noisy, ts, encoder_hidden_states=emb,
                                               controlnet_cond=cond, return_dict=False)
                pred = unet(noisy, ts, encoder_hidden_states=emb,
                            down_block_additional_residuals=down_res,
                            mid_block_additional_residual=mid_res).sample
                if pred_type == "v_prediction":
                    target = scheduler.get_velocity(lat, noise, ts)
                elif pred_type == "sample":
                    target = lat
                else:
                    target = noise
                loss = F.mse_loss(pred.float(), target.float()) / accum
            loss.backward()
            if (step + 1) % accum == 0:
                torch.nn.utils.clip_grad_norm_(controlnet.parameters(), 1.0)
                optimizer.step()
                sched.step()
                optimizer.zero_grad(set_to_none=True)
            step += 1
            losses.append(float(loss.detach()) * accum)
            if step % 10 == 0 or step == 1:
                avg = sum(losses[-20:]) / len(losses[-20:])
                el = time.time() - t0
                log(f"controlnet step {step}/{steps} loss={avg:.4f} lr={sched.get_last_lr()[0]:.2e} elapsed={el:.0f}s ({step / max(el, 1e-6):.2f} it/s)")
            if step % args.cn_save_every == 0:
                controlnet.save_pretrained(str(out_dir))
                log(f"controlnet: checkpoint at step {step}")
    controlnet.save_pretrained(str(out_dir))
    meta = {"base_model": base, "controlnet_init": cn_id, "steps": step, "pairs": len(train_pairs),
            "val_pairs": len(val_pairs), "batch_size": args.cn_batch, "grad_accum": accum,
            "lr": args.cn_lr, "res": args.res, "prompt": PROMPT, "final_loss": float(np.mean(losses[-50:])),
            "seconds": round(time.time() - t0, 1)}
    (out_dir / "training_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    log(f"controlnet: DONE {meta}")
    return out_dir


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["lora", "controlnet", "both"], default="both")
    ap.add_argument("--res", type=int, default=512)
    ap.add_argument("--lora-steps", type=int, default=1200)
    ap.add_argument("--lora-batch", type=int, default=4)
    ap.add_argument("--lora-lr", type=float, default=1e-4)
    ap.add_argument("--lora-rank", type=int, default=16)
    ap.add_argument("--lora-save-every", type=int, default=400)
    ap.add_argument("--max-lora-items", type=int, default=0)
    ap.add_argument("--cn-steps", type=int, default=600)
    ap.add_argument("--cn-batch", type=int, default=2)
    ap.add_argument("--cn-grad-accum", type=int, default=4)
    ap.add_argument("--cn-lr", type=float, default=1e-5)
    ap.add_argument("--cn-save-every", type=int, default=300)
    ap.add_argument("--max-pairs", type=int, default=0)
    args = ap.parse_args()

    ROOT.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    log(f"torch={torch.__version__} cuda={torch.cuda.is_available()} device={torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'cpu'}")
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA GPU required")
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    manifest = build_manifest(args.res, args.max_pairs)
    base = pick_first(BASE_MODELS, "base model")
    lora_dir = None
    if args.stage in ("lora", "both"):
        lora_dir = train_lora(args, manifest)
    if args.stage in ("controlnet", "both"):
        if lora_dir is None:
            lora_dir = OUT / "lora_board_style"
        train_controlnet(args, manifest, base, lora_dir if lora_dir.exists() else None)
    log("=== TRAIN DONE ===")


if __name__ == "__main__":
    main()
