#!/usr/bin/env python3
"""Colab L4 GPU Environment Bootstrap for Schemarick 3-Pipeline Hardware Asset Factory.

Installs:
1. Portable Headless Blender 4.2.4 LTS (Linux x64 with built-in CUDA & OptiX Cycles GPU kernels)
   + Pillow inside Blender's bundled Python.
2. CAD conversion stack (`trimesh`, `cascadio` OpenCASCADE STEP/WRL -> GLB importer).
3. GPU Vision & Studio Cutout stack (`ZhengPeng7/BiRefNet_HR-matting` MIT License dependencies:
   `timm`, `kornia`, `einops`, `opencv-python-headless`, `ddgs`, `transformers`, `accelerate`).
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

BLENDER_VERSION = "4.2.4"
BLENDER_TAR_URL = f"https://download.blender.org/release/Blender4.2/blender-{BLENDER_VERSION}-linux-x64.tar.xz"
BLENDER_DIR = Path("/content/tools/blender")
BLENDER_BIN = BLENDER_DIR / "blender"


def run(cmd: list[str], check: bool = True) -> str:
    print(f"+ {' '.join(cmd)}", flush=True)
    res = subprocess.run(cmd, check=check, text=True, capture_output=True)
    if res.stdout.strip():
        print(res.stdout.strip()[-600:], flush=True)
    if res.returncode != 0 and res.stderr.strip():
        print(res.stderr.strip()[-600:], file=sys.stderr, flush=True)
    return res.stdout


def main() -> None:
    t0 = time.time()
    print("=== [1/4] Checking Colab GPU Hardware ===", flush=True)
    run(["nvidia-smi", "--query-gpu=name,memory.total,driver_version", "--format=csv,noheader"], check=False)

    print("=== [2/4] Installing Headless Blender 4.2 LTS (Cycles CUDA/OptiX GPU) ===", flush=True)
    if not BLENDER_BIN.exists():
        BLENDER_DIR.parent.mkdir(parents=True, exist_ok=True)
        tar_path = Path("/content/tools/blender.tar.xz")
        if not tar_path.exists():
            run(["curl", "-L", "--fail", "--retry", "3", "-o", str(tar_path), BLENDER_TAR_URL])
        extract_tmp = Path("/content/tools/_extract")
        extract_tmp.mkdir(parents=True, exist_ok=True)
        run(["tar", "-xf", str(tar_path), "-C", str(extract_tmp)])
        extracted = next(extract_tmp.glob("blender-*"))
        if BLENDER_DIR.exists():
            run(["rm", "-rf", str(BLENDER_DIR)])
        extracted.rename(BLENDER_DIR)
        tar_path.unlink(missing_ok=True)
    run([str(BLENDER_BIN), "--version"])

    # Ensure Pillow is available inside Blender's bundled Python for dynamic laser-marking textures & WebP export
    b_py = next((BLENDER_DIR / "4.2" / "python" / "bin").glob("python3*"))
    run([str(b_py), "-m", "pip", "install", "-q", "Pillow", "numpy"])

    print("=== [3/4] Installing Open-Source CAD & Vision Packages on Host Kernel ===", flush=True)
    pkgs = [
        "trimesh",
        "cascadio",
        "timm",
        "kornia",
        "einops",
        "opencv-python-headless",
        "ddgs",
        "scikit-image",
        "accelerate",
        "qwen-vl-utils",
        "bitsandbytes",
    ]
    run([sys.executable, "-m", "pip", "install", "-q", *pkgs])

    # Ensure DejaVu fonts & libxi/libxxf86vm/libxfixes/libgl1 exist for headless Blender on minimal Linux containers
    if Path("/usr/bin/apt-get").exists():
        env = os.environ.copy()
        env["DEBIAN_FRONTEND"] = "noninteractive"
        subprocess.run(
            ["apt-get", "update", "-qq"],
            env=env,
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                "apt-get",
                "install",
                "-y",
                "-qq",
                "libxi6",
                "libxxf86vm1",
                "libxfixes3",
                "libxrender1",
                "libgl1",
                "libxkbcommon0",
                "libsm6",
                "fonts-dejavu-core",
            ],
            env=env,
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    print("=== [4/4] Verifying Blender Cycles GPU Device Detection ===", flush=True)
    probe = (
        "import bpy; "
        "prefs = bpy.context.preferences.addons['cycles'].preferences; "
        "prefs.get_devices(); "
        "for bt in ('OPTIX', 'CUDA'): "
        "  prefs.compute_device_type = bt; prefs.get_devices(); "
        "  devs = [(d.name, d.type) for d in prefs.devices]; "
        "  print('Backend', bt, '->', devs)"
    )
    run([str(BLENDER_BIN), "-b", "--python-expr", probe])
    print(f"Environment ready in {time.time() - t0:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
