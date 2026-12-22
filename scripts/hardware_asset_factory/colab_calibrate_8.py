#!/usr/bin/env python3
"""Calibrate Golden Studio Rig (AgX + calibrated 5600K softboxes) on 8 representative parts
across Pipeline A (CAD) and Pipeline B (Parametric), and verify Cycles GPU acceleration."""
from __future__ import annotations

import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

# Terminate any stale background Blender render from the previous uncalibrated run
subprocess.run(["pkill", "-f", "/content/tools/blender/blender"], check=False)

# Reset manifest DB and previous uncalibrated factory_out so every item gets the calibrated Golden Rig
db_path = Path("/content/factory/manifest.sqlite")
if db_path.exists():
    db_path.unlink()
for sub in ("photos", "hires", "pins", "qa"):
    d = Path("/content/factory_out") / sub
    if d.exists():
        for f in d.glob("*"):
            f.unlink(missing_ok=True)

cal_slugs = [
    "board-atmega328p",
    "ads1220",
    "resistor",
    "capacitor",
    "diode-1n4148",
    "led-5mm",
    "esp32-s3-wroom-1",
    "dht11",
]
cal_path = Path("/content/cal_slugs.json")
cal_path.write_text(json.dumps(cal_slugs), encoding="utf-8")

# Probe Cycles GPU availability explicitly
probe = (
    "import bpy\n"
    "prefs = bpy.context.preferences.addons['cycles'].preferences\n"
    "for bt in ('OPTIX', 'CUDA'):\n"
    "    try:\n"
    "        prefs.compute_device_type = bt\n"
    "        prefs.get_devices()\n"
    "        print('Cycles', bt, '->', [(d.name, d.type) for d in prefs.devices])\n"
    "    except Exception as e:\n"
    "        print('Cycles', bt, 'ERR:', e)\n"
)
print("=== Cycles GPU Device Probe ===", flush=True)
subprocess.run(["/content/tools/blender/blender", "-b", "--python-expr", probe], check=False)

env = os.environ.copy()
env["PYTHONUNBUFFERED"] = "1"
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
    "--slugs-file",
    str(cal_path),
    "--render-res",
    "768",
]
p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
assert p.stdout is not None
for line in p.stdout:
    if any(k in line for k in ("Saved Golden", "Rendering ", "  [", "DONE Cycles", "Error", "Traceback", "[cad-")):
        print(line.rstrip(), flush=True)
rc = p.wait()
if rc != 0:
    raise SystemExit(rc)
