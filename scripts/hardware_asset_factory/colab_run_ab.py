#!/usr/bin/env python3
"""Run Pipeline A (Open-Source CAD -> Blender Cycles GPU) + Pipeline B (JEDEC/IEC Parametric -> Blender Cycles GPU)."""
from __future__ import annotations

import os
import subprocess
import sys
import tarfile
from pathlib import Path

env = os.environ.copy()
env["PYTHONUNBUFFERED"] = "1"

ex_tar = Path("/content/existing_photos.tar.gz")
ex_dir = Path("/content/existing_photos")
if ex_tar.exists() and not (ex_dir / "verified-photos.json").exists():
    ex_dir.mkdir(parents=True, exist_ok=True)
    with tarfile.open(ex_tar, "r:gz") as tf:
        tf.extractall(ex_dir)
    print(f"Extracted {len(list(ex_dir.glob('*.webp')))} existing cutouts to {ex_dir}", flush=True)

photos_now = len(list(Path("/content/factory_out/photos").glob("*.webp"))) if Path("/content/factory_out/photos").exists() else 0
print(f"Pre-existing factory_out photos before resume: {photos_now}", flush=True)

print("=== Running Route A CAD STEP/WRL -> GLB Preparation ===", flush=True)
p1 = subprocess.Popen([sys.executable, "-u", "/content/colab_prepare_route_a_cad.py"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
assert p1.stdout is not None
for line in p1.stdout:
    print(line.rstrip(), flush=True)
if p1.wait() != 0:
    print("Warning: Route A CAD prep had non-zero exit; proceeding with available GLBs", flush=True)

print("=== Running Headless Blender 4.2 Cycles GPU (Golden Studio Rig: Route A + Route B) ===", flush=True)
cmd = [
    "/content/tools/blender/blender",
    "-b",
    "-P",
    "/content/colab_golden_studio_and_cycles.py",
    "--",
    "--specs",
    "/content/stage1_specs.json",
    "--cad-dir",
    "/content/cad_glbs",
    "--out-dir",
    "/content/factory_out",
    "--db",
    "/content/factory/manifest.sqlite",
    "--routes",
    "ROUTE_A_CAD_CYCLES,ROUTE_B_PARAMETRIC_CYCLES",
    "--render-res",
    "544",
]
p2 = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
assert p2.stdout is not None
for line in p2.stdout:
    if any(k in line for k in ("Saved Golden", "Rendering ", "  [", "DONE Cycles", "Error", "Traceback", "[cad-")):
        print(line.rstrip(), flush=True)
rc = p2.wait()
if rc != 0:
    raise SystemExit(rc)
