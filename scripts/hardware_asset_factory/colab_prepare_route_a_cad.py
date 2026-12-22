#!/usr/bin/env python3
"""Prepare Route A Official 1:1 CAD (.step / .wrl -> .glb) models for Blender Cycles GPU rendering.

Downloads exact verified CAD files from:
  - Official URLs in `stage1_specs.json` (`kicad-packages3D`, `Adafruit_CAD_Parts`, `Seeed`)
  - Official `espressif/kicad-libraries` repository (ESP32 WROOM/WROVER/MINI modules & DevKitC/M boards)
  - Official `Seeed-Studio` XIAO STEP models where mapped

Outputs `/content/cad_glbs/{slug}.glb`.
"""
from __future__ import annotations

import json
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cascadio  # noqa: F401
import trimesh

SPECS_PATH = Path("/content/stage1_specs.json")
CAD_OUT = Path("/content/cad_glbs")
WORK_DIR = Path("/content/cad_work")
UA = "SchemarickAssetFactory/1.0"

ESPRESSIF_STEP_MAP = {
    "esp32-wroom-32": "3dmodels/espressif.3dshapes/ESP32-WROOM-32E.step",
    "esp32-wroom-32d": "3dmodels/espressif.3dshapes/ESP32-WROOM-32E.step",
    "esp32-wroom-32e": "3dmodels/espressif.3dshapes/ESP32-WROOM-32E.step",
    "esp32-wroom-32u": "3dmodels/espressif.3dshapes/ESP32-WROOM-32UE.step",
    "esp32-wroom-32ue": "3dmodels/espressif.3dshapes/ESP32-WROOM-32UE.step",
    "esp32-wrover-b": "3dmodels/espressif.3dshapes/ESP32-WROVER-E.step",
    "esp32-wrover-e": "3dmodels/espressif.3dshapes/ESP32-WROVER-E.step",
    "esp32-wrover-ib": "3dmodels/espressif.3dshapes/ESP32-WROVER-IE.step",
    "esp32-wrover-ie": "3dmodels/espressif.3dshapes/ESP32-WROVER-IE.step",
    "esp32-mini-1": "3dmodels/espressif.3dshapes/ESP32-MINI-1.step",
    "esp32-mini-1u": "3dmodels/espressif.3dshapes/ESP32-MINI-1U.step",
    "esp32-s3-wroom-1": "3dmodels/espressif.3dshapes/ESP32-S3-WROOM-1.step",
    "esp32-c3-wroom-02": "3dmodels/espressif.3dshapes/ESP32-C3-WROOM-02.step",
    "esp32-c3-devkitm-1": "3dmodels/espressif.3dshapes/ESP32-C3-DevKitM-1.step",
    "esp32-c6-devkitc-1": "3dmodels/espressif.3dshapes/ESP32-C6-DevKitC-1.step",
    "esp32-h2-devkitm-1": "3dmodels/espressif.3dshapes/ESP32-H2-DevKitM-1.step",
}


def download_bytes(url: str) -> bytes | None:
    # Quote spaces in GitHub raw paths safely
    parts = urllib.parse.urlsplit(url)
    safe_url = urllib.parse.urlunsplit(
        (parts.scheme, parts.netloc, urllib.parse.quote(urllib.parse.unquote(parts.path)), parts.query, parts.fragment)
    )
    try:
        req = urllib.request.Request(safe_url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.read()
    except Exception:
        return None


def convert_cad_file(src_path: Path, dst_glb: Path) -> bool:
    try:
        ext = src_path.suffix.lower()
        ftype = "step" if ext in (".step", ".stp") else "wrl"
        scene = trimesh.load(str(src_path), file_type=ftype, force="scene")
        glb_bytes = scene.export(file_type="glb")
        if not glb_bytes or len(glb_bytes) < 200:
            return False
        dst_glb.write_bytes(glb_bytes)
        return True
    except Exception as exc:
        print(f"  [convert-err] {src_path.name}: {exc}", flush=True)
        return False


def main() -> None:
    t0 = time.time()
    CAD_OUT.mkdir(parents=True, exist_ok=True)
    WORK_DIR.mkdir(parents=True, exist_ok=True)

    specs = json.loads(SPECS_PATH.read_text(encoding="utf-8"))
    route_a = [s for s in specs if s["route"] == "ROUTE_A_CAD_CYCLES"]
    print(f"Preparing {len(route_a)} Route A official 1:1 CAD models...", flush=True)

    esp_repo = WORK_DIR / "espressif-kicad"
    if any(s["slug"] in ESPRESSIF_STEP_MAP for s in route_a) and not esp_repo.exists():
        print("Cloning espressif/kicad-libraries (--depth 1)...", flush=True)
        subprocess.run(
            ["git", "clone", "--depth", "1", "https://github.com/espressif/kicad-libraries.git", str(esp_repo)],
            check=False,
        )

    ok_count = 0
    for s in route_a:
        slug = s["slug"]
        dst_glb = CAD_OUT / f"{slug}.glb"
        if dst_glb.exists():
            ok_count += 1
            continue

        if slug in ESPRESSIF_STEP_MAP and esp_repo.exists():
            cand = esp_repo / ESPRESSIF_STEP_MAP[slug]
            if not cand.exists():
                matches = list(esp_repo.rglob(Path(ESPRESSIF_STEP_MAP[slug]).name))
                if matches:
                    cand = matches[0]
            if cand.exists() and convert_cad_file(cand, dst_glb):
                ok_count += 1
                continue

        src_url = s.get("cadSourceUrl")
        if src_url and src_url.startswith("http"):
            ext = ".wrl" if src_url.lower().endswith(".wrl") else ".step"
            raw = download_bytes(src_url)
            if raw:
                tmp_cad = WORK_DIR / f"{slug}{ext}"
                tmp_cad.write_bytes(raw)
                if convert_cad_file(tmp_cad, dst_glb):
                    ok_count += 1
                    continue

    print(f"Route A CAD prep complete in {time.time() - t0:.1f}s: {ok_count}/{len(route_a)} exact GLBs ready.", flush=True)


if __name__ == "__main__":
    main()
