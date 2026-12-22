#!/usr/bin/env python3
"""Colab GPU bootstrap for the MCU board AI training pipeline.

- Verifies GPU (L4/A100/G4) and CUDA torch
- Installs KiCad 10 CLI + footprint/symbol/3D libraries (for dataset synthesis)
- Installs diffusers/peft/accelerate/cairosvg/opencv etc.
- Unpacks /content/mcu_ai_corpus.tar.gz and /content/hardware_photos.tar.gz if present
"""
from __future__ import annotations

import os
import pathlib
import shutil
import subprocess
import sys
import time

ROOT = pathlib.Path("/content/mcu_ai")
LOG = ROOT / "setup.log"
PPA = "ppa:kicad/kicad-10.0-releases"


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    ROOT.mkdir(parents=True, exist_ok=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def run(cmd: str, check: bool = False, stream: bool = False, timeout: int | None = None) -> tuple[int, str]:
    log("$ " + cmd)
    env = {**os.environ, "DEBIAN_FRONTEND": "noninteractive"}
    if stream:
        p = subprocess.Popen(cmd, shell=True, env=env, text=True,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=1)
        chunks = []
        assert p.stdout is not None
        for line in p.stdout:
            chunks.append(line)
            s = line.rstrip()
            if s and any(k in s for k in ("Get:", "Setting up", "Unpacking", "Fetched", "Err", "E:", "error", "Error", "fatal", "Successfully", "Installing", "Building wheel")):
                print("  | " + s[:220], flush=True)
        rc = p.wait()
        out = "".join(chunks)
    else:
        p = subprocess.run(cmd, shell=True, env=env, text=True,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout)
        rc, out = p.returncode, p.stdout or ""
    with LOG.open("a", encoding="utf-8") as f:
        f.write(out[-4000:] + "\n")
    if check and rc != 0:
        raise RuntimeError(f"failed rc={rc}: {cmd}\n{out[-1200:]}")
    return rc, out


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    log("=== GPU / system info ===")
    run("nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader", check=False)
    run("nproc; free -h | head -2; df -h /content | tail -1", check=False)
    run(f"{sys.executable} -c \"import torch; print('torch', torch.__version__, 'cuda', torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else '')\"", check=False)

    log("=== install KiCad 10 ===")
    if not shutil.which("kicad-cli"):
        run("apt-get update -qq", stream=True)
        run("apt-get install -y -qq software-properties-common ca-certificates curl git xvfb libgl1-mesa-dri libegl1", stream=True)
        run(f"add-apt-repository -y {PPA}", stream=True)
        run("apt-get update -qq", stream=True)
        run("apt-get install -y kicad kicad-footprints kicad-symbols kicad-templates kicad-packages3d", stream=True)
    run("kicad-cli --version", check=False)
    run("du -sh /usr/share/kicad/3dmodels 2>/dev/null || true", check=False)

    log("=== install Python AI stack ===")
    pkgs = [
        "diffusers>=0.31.0", "transformers>=4.44.0", "peft>=0.12.0",
        "accelerate>=0.33.0", "safetensors", "datasets", "cairosvg",
        "opencv-python-headless", "scikit-image", "einops", "huggingface_hub",
        "Pillow", "tqdm",
    ]
    run(f"{sys.executable} -m pip install -q --upgrade " + " ".join(f'"{p}"' for p in pkgs), stream=True, timeout=900)
    run(f"{sys.executable} -c \"import diffusers, transformers, peft, accelerate, cairosvg, cv2; print('diffusers', diffusers.__version__, 'transformers', transformers.__version__, 'peft', peft.__version__)\"", check=False)

    log("=== unpack corpus ===")
    for tar, dest in [("/content/mcu_ai_corpus.tar.gz", "/content/mcu_ai_dataset"),
                      ("/content/hardware_photos.tar.gz", "/content")]:
        if pathlib.Path(tar).exists():
            if dest == "/content/mcu_ai_dataset" and (pathlib.Path(dest) / "index.json").exists():
                log(f"skip unpack {tar} (already present)")
            else:
                pathlib.Path(dest).mkdir(parents=True, exist_ok=True)
                run(f"tar -xzf {tar} -C {dest}", check=False, timeout=600)
                log(f"unpacked {tar} -> {dest}")
        else:
            log(f"WARN missing {tar}")
    idx = pathlib.Path("/content/mcu_ai_dataset/index.json")
    if idx.exists():
        import json
        j = json.loads(idx.read_text(encoding="utf-8"))
        log(f"corpus: {j.get('uniqueBoards')} unique boards across {len(j.get('repos', []))} repos")
    photos = pathlib.Path("/content/hardware-photos")
    if photos.exists():
        log(f"hardware photos: {len(list(photos.glob('*.webp')))} webp")
    log("=== SETUP DONE ===")


if __name__ == "__main__":
    main()
