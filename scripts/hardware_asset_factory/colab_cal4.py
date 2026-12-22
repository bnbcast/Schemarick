#!/usr/bin/env python3
"""Quick 4-part CAD orientation + Parametric IC laser check before full Pipeline A+B run."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

cal_slugs = ["esp32-s3-wroom-1", "esp32-c6-devkitc-1", "ws2812b", "ads1220"]
cal_path = Path("/content/cal4_slugs.json")
cal_path.write_text(json.dumps(cal_slugs), encoding="utf-8")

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
    "640",
]
p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
assert p.stdout is not None
for line in p.stdout:
    if any(k in line for k in ("Saved Golden", "Rendering ", "  [", "DONE Cycles", "Error", "Traceback", "[cad-")):
        print(line.rstrip(), flush=True)
rc = p.wait()
if rc != 0:
    raise SystemExit(rc)
