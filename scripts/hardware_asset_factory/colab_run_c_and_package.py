#!/usr/bin/env python3
"""Execute Pipeline C (Reference-Anchored Studio Standardization + BiRefNet MIT Cutouts),
render any web-unavailable fallbacks in Headless Blender Cycles GPU, run Stage 3 Qwen2.5-VL-7B
Visual QA Gate, and package `/content/schemarick-hardware-factory-bundle.tar.gz`."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

env = os.environ.copy()
env["PYTHONUNBUFFERED"] = "1"


def stream_cmd(cmd: list[str], filter_blender: bool = False) -> int:
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
    assert p.stdout is not None
    for line in p.stdout:
        if filter_blender:
            if any(k in line for k in ("Saved Golden", "Rendering ", "  [", "DONE Cycles", "Error", "Traceback")):
                print(line.rstrip(), flush=True)
        else:
            print(line.rstrip(), flush=True)
    return p.wait()


print("=== [1/3] Running Pipeline C: BiRefNet MIT Cutouts + Studio Standardization + CLIP QA ===", flush=True)
rc = stream_cmd([sys.executable, "-u", "/content/colab_route_c_and_vlm_qa.py"])
if rc != 0:
    raise SystemExit(rc)

fb_path = Path("/content/factory/route_c_fallbacks.json")
if fb_path.exists():
    fallbacks = json.loads(fb_path.read_text(encoding="utf-8"))
    if fallbacks:
        print(f"=== [2/3] Rendering {len(fallbacks)} Web-Unavailable/QA-Rejected Parts via Blender Cycles 3D Fallback ===", flush=True)
        rc2 = stream_cmd(
            [
                "/content/tools/blender/blender",
                "-b",
                "-P",
                "/content/colab_golden_studio_and_cycles.py",
                "--",
                "--specs",
                "/content/stage1_specs.json",
                "--out-dir",
                "/content/factory_out",
                "--db",
                "/content/factory/manifest.sqlite",
                "--slugs-file",
                str(fb_path),
                "--render-res",
                "768",
            ],
            filter_blender=True,
        )
        if rc2 != 0:
            raise SystemExit(rc2)

print("=== [3/3] Running Stage 3 Qwen2.5-VL-7B Visual QA Gate & Stage 4 Web Packaging ===", flush=True)
rc3 = stream_cmd([sys.executable, "-u", "/content/colab_vlm_qa_and_package.py"])
if rc3 != 0:
    raise SystemExit(rc3)
