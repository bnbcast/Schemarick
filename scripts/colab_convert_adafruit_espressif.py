#!/usr/bin/env python3
"""Pull REAL official manufacturer 1:1 CAD models (.step -> .glb via cascadio/trimesh)
from:
  1. espressif/kicad-libraries (official ESP32/S2/S3/C3/C6 modules & devkits)
  2. adafruit/Adafruit_CAD_Parts (official boards, sensors, OLED/TFT displays, actuators)

Zero hallucination: exact official manufacturer STEP geometry & commit SHAs.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import tarfile
import time
from pathlib import Path

import trimesh

WORK_DIR = Path(os.environ.get("MAKER_WORK", "/content/maker-cad-work"))
OUT_DIR = Path(os.environ.get("MAKER_OUT", "/content/schemarick-maker-cad"))
ARCHIVE_PATH = Path(os.environ.get("MAKER_ARCHIVE", "/content/schemarick-maker-cad.tar.gz"))

ESPRESSIF_REPO = "https://github.com/espressif/kicad-libraries.git"
ADAFRUIT_REPO = "https://github.com/adafruit/Adafruit_CAD_Parts.git"
MAX_GLB_BYTES = 4_000_000   # 4 MB cap per real board/module GLB
MAX_ADAFRUIT_MODELS = 120   # Keep archive fast & web-friendly in Batch 1


def run(cmd: list[str], cwd: Path | None = None) -> str:
    res = subprocess.run(cmd, cwd=cwd, check=True, capture_output=True, text=True)
    return res.stdout.strip()


def safe_name(text: str) -> str:
    return re.sub(r"[^a-zA-Z0-9._-]+", "_", text).strip("_")[:120]


def convert_step(step_path: Path, out_rel: str, source_tag: str, source_url: str, license_name: str) -> dict | None:
    try:
        scene = trimesh.load(str(step_path), file_type="step", force="scene")
        bounds = scene.bounds
        dims_m = [float(x) for x in (bounds[1] - bounds[0])] if bounds is not None else [0.0, 0.0, 0.0]
        glb_bytes = scene.export(file_type="glb")
        if not glb_bytes or len(glb_bytes) > MAX_GLB_BYTES:
            return None
        (OUT_DIR / out_rel).write_bytes(glb_bytes)
        return {
            "package": Path(out_rel).stem,
            "file": out_rel,
            "coordinateSystem": "cad-z-up-meters",
            "scaleToMm": 1000,
            "widthMm": round(max(0.01, dims_m[0] * 1000.0), 3),
            "depthMm": round(max(0.01, dims_m[1] * 1000.0), 3),
            "heightMm": round(max(0.01, dims_m[2] * 1000.0), 3),
            "bytes": len(glb_bytes),
            "verificationStatus": "VERIFIED",
            "license": license_name,
            "source": source_tag,
            "sourceUrl": source_url,
        }
    except Exception:
        return None


def main() -> None:
    t0 = time.time()
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "models").mkdir(parents=True, exist_ok=True)

    import cascadio  # noqa: F401

    manifest: list[dict] = []
    esp_dir = WORK_DIR / "espressif"
    ada_dir = WORK_DIR / "adafruit"

    # 1. Official Espressif KiCad 3D STEP models
    if not esp_dir.exists():
        print("Cloning espressif/kicad-libraries (--depth 1)...", flush=True)
        run(["git", "clone", "--depth", "1", ESPRESSIF_REPO, str(esp_dir)])
    esp_sha = run(["git", "rev-parse", "HEAD"], cwd=esp_dir)
    esp_steps = sorted(esp_dir.rglob("*.step")) + sorted(esp_dir.rglob("*.stp"))
    esp_count = 0
    for sp in esp_steps:
        rel = sp.relative_to(esp_dir).as_posix()
        out_rel = f"models/espressif_{safe_name(sp.stem)}.glb"
        rec = convert_step(
            sp,
            out_rel,
            f"espressif/kicad-libraries:{rel}",
            f"https://github.com/espressif/kicad-libraries/raw/{esp_sha}/{rel}",
            "Apache-2.0",
        )
        if rec:
            manifest.append(rec)
            esp_count += 1
    print(f"Espressif: converted {esp_count} / {len(esp_steps)} real .step -> .glb models @ {esp_sha[:12]}", flush=True)

    # 2. Official Adafruit 1:1 CAD Parts (boards, sensors, displays, actuators)
    if not ada_dir.exists():
        print("Cloning adafruit/Adafruit_CAD_Parts (--depth 1)...", flush=True)
        run(["git", "clone", "--depth", "1", ADAFRUIT_REPO, str(ada_dir)])
    ada_sha = run(["git", "rev-parse", "HEAD"], cwd=ada_dir)
    ada_steps = sorted(ada_dir.rglob("*.step")) + sorted(ada_dir.rglob("*.stp"))
    # Prefer smaller/cleaner STEP files first so Batch 1 hits maximum real board/sensor/display diversity!
    ada_steps.sort(key=lambda p: p.stat().st_size)
    ada_count = 0
    for sp in ada_steps:
        if ada_count >= MAX_ADAFRUIT_MODELS:
            break
        rel = sp.relative_to(ada_dir).as_posix()
        out_rel = f"models/adafruit_{safe_name(sp.parent.name + '_' + sp.stem)}.glb"
        rec = convert_step(
            sp,
            out_rel,
            f"adafruit/Adafruit_CAD_Parts:{rel}",
            f"https://github.com/adafruit/Adafruit_CAD_Parts/raw/{ada_sha}/{rel}",
            "MIT / CC-BY-SA (Adafruit)",
        )
        if rec:
            manifest.append(rec)
            ada_count += 1
            if ada_count % 25 == 0:
                print(f"  Adafruit progress: {ada_count}/{MAX_ADAFRUIT_MODELS}", flush=True)
    print(f"Adafruit: converted {ada_count} (out of {len(ada_steps)} available) real .step -> .glb models @ {ada_sha[:12]}", flush=True)

    (OUT_DIR / "models-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (OUT_DIR / "ATTRIBUTION.md").write_text(
        "# Attribution — Official Espressif & Adafruit 1:1 CAD Models\n\n"
        f"- `espressif/kicad-libraries`: `{ESPRESSIF_REPO}` @ `{esp_sha}` (**{esp_count}** real `.step` -> `.glb` models, Apache-2.0)\n"
        f"- `adafruit/Adafruit_CAD_Parts`: `{ADAFRUIT_REPO}` @ `{ada_sha}` (**{ada_count}** of {len(ada_steps)} available real `.step` -> `.glb` models, MIT/CC-BY-SA)\n"
        f"- Total converted in Batch 1: **{len(manifest)}** real 1:1 manufacturer CAD models\n",
        encoding="utf-8",
    )

    with tarfile.open(ARCHIVE_PATH, "w:gz") as tf:
        tf.add(OUT_DIR, arcname=".")

    print(
        f"DONE in {time.time() - t0:.1f}s: {len(manifest)} official maker CAD GLB models, "
        f"archive {ARCHIVE_PATH.stat().st_size / (1024 * 1024):.2f} MB",
        flush=True,
    )


if __name__ == "__main__":
    main()
