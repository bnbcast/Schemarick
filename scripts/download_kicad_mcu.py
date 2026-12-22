#!/usr/bin/env python3
"""Download KiCad libraries for every microcontroller available in KiCad.

Scope: there is no finite list of "every MCU ever made". This grabs every MCU
symbol family in the official KiCad library (MCU_*), plus the RF_Module,
CPU_NXP_IMX and Timer_RTC libs, their footprints and 3D models, and a set of
vendor / open-hardware MCU libraries and board projects.

Usage:
    python scripts/download_kicad_mcu.py [--dest scratch/kicad-mcu]
                                         [--skip-projects]

Idempotent: existing clones / extracted folders are reused.
After downloading, build the coverage manifest with:
    node --experimental-strip-types scripts/build_kicad_mcu_manifest.mjs
"""
from __future__ import annotations

import argparse
import re
import subprocess
import urllib.request
import zipfile
from pathlib import Path

SYMBOL_REPO = "https://gitlab.com/kicad/libraries/kicad-symbols.git"
FOOTPRINT_REPO = "https://gitlab.com/kicad/libraries/kicad-footprints.git"
P3D_REPO = "https://gitlab.com/kicad/libraries/kicad-packages3D.git"

EXTRA_SYMBOL_DIRS = [
    "RF_Module.kicad_symdir",
    "CPU_NXP_IMX.kicad_symdir",
    "Timer_RTC.kicad_symdir",
]
FOOTPRINT_DIRS = [
    "Package_QFP.pretty", "Package_DFN_QFN.pretty", "Package_BGA.pretty",
    "Package_SO.pretty", "Package_DIP.pretty", "Package_CSP.pretty",
    "Module.pretty", "Package_TO_SOT_SMD.pretty", "Package_LCC.pretty",
    "Package_LGA.pretty", "Package_SON.pretty", "RF_Module.pretty",
]

VENDOR_LIBRARIES = {
    "espressif-kicad-libraries": "https://github.com/espressif/kicad-libraries/archive/refs/heads/main.zip",
    "seeed-opl-kicad-library": "https://github.com/Seeed-Studio/OPL_Kicad_Library/archive/refs/heads/master.zip",
    "seeed-xiao-rp2040": "https://files.seeedstudio.com/wiki/XIAO-RP2040/res/Seeeduino-xiao-rp2040-KiCAD-Library.zip",
    "seeed-xiao-esp32c3": "https://files.seeedstudio.com/wiki/XIAO_WiFi/Resources/Seeeduino-XIAO-ESP32C3-KiCAD-Library.zip",
    "seeed-xiao-esp32c6": "https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32C6/XIAO-ESP32-C6_v1.0_SCH%26PCB_24028.zip",
    "seeed-xiao-esp32s3": "https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/res/Seeeduino-xiao-ESP32S3-KiCAD-Library.zip",
}
VENDOR_PROJECTS = {
    "pico-kicad-project": "https://github.com/raspberrypipress/raspberry-pi-pico-with-kicad/archive/refs/heads/main.zip",
    "stm32-devboard": "https://github.com/devnithw/stm32-devboard/archive/refs/heads/main.zip",
    "easyduino": "https://github.com/Hanqaqa/Easyduino/archive/refs/heads/master.zip",
}


def run(cmd: list[str], cwd: Path | None = None) -> str:
    print("+", " ".join(cmd), flush=True)
    res = subprocess.run(cmd, cwd=cwd, check=True, text=True, capture_output=True)
    return res.stdout.strip()


def sparse_clone(repo_url: str, dest: Path, dirs: list[str]) -> None:
    if not dest.exists():
        run(["git", "clone", "--depth", "1", "--filter=blob:none", "--no-checkout", repo_url, str(dest)])
    run(["git", "sparse-checkout", "init", "--cone"], cwd=dest)
    run(["git", "sparse-checkout", "set", "--cone", *dirs], cwd=dest)
    run(["git", "checkout"], cwd=dest)


def download_zip(name: str, url: str, vendor_dir: Path) -> None:
    zip_path = vendor_dir / f"{name}.zip"
    out_dir = vendor_dir / name
    if not zip_path.exists():
        print(f"downloading {name} ({url})", flush=True)
        req = urllib.request.Request(url, headers={"User-Agent": "Schemarick-KiCad-MCU/1.0"})
        with urllib.request.urlopen(req, timeout=300) as resp, zip_path.open("wb") as fh:
            while chunk := resp.read(1 << 20):
                fh.write(chunk)
    if not out_dir.exists():
        out_dir.mkdir(parents=True)
        with zipfile.ZipFile(zip_path) as zf:
            zf.extractall(out_dir)


def model_dirs_from_footprints(fp_root: Path) -> list[str]:
    dirs: set[str] = set()
    for lib in FOOTPRINT_DIRS:
        lib_dir = fp_root / lib
        if not lib_dir.exists():
            continue
        for mod in lib_dir.glob("*.kicad_mod"):
            text = mod.read_text(encoding="utf-8", errors="ignore")
            for m in re.finditer(r'\(\s*model\s+"([^"]+)"', text):
                rel = re.sub(r"^\$\{[^}]+\}/", "", m.group(1)).replace("\\", "/")
                top = rel.split("/", 1)[0]
                if top.endswith(".3dshapes"):
                    dirs.add(top)
    return sorted(dirs)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dest", default="scratch/kicad-mcu")
    ap.add_argument("--skip-projects", action="store_true", help="skip large board-project archives")
    args = ap.parse_args()

    root = Path(args.dest).resolve()
    official = root / "official"
    vendor = root / "vendor"
    official.mkdir(parents=True, exist_ok=True)
    vendor.mkdir(parents=True, exist_ok=True)

    # 1) Official KiCad symbols: all MCU_* families + cross-referenced libs
    sym_dir = official / "kicad-symbols"
    if not sym_dir.exists():
        run(["git", "clone", "--depth", "1", "--filter=blob:none", "--no-checkout", SYMBOL_REPO, str(sym_dir)])
    mcu_dirs = [d for d in run(["git", "ls-tree", "-d", "--name-only", "HEAD"], cwd=sym_dir).splitlines() if d.startswith("MCU_")]
    sparse_clone(SYMBOL_REPO, sym_dir, mcu_dirs + EXTRA_SYMBOL_DIRS)

    # 2) Official KiCad footprints used by those symbols
    fp_dir = official / "kicad-footprints"
    sparse_clone(FOOTPRINT_REPO, fp_dir, FOOTPRINT_DIRS)

    # 3) Official KiCad 3D models referenced by those footprints
    p3d_dir = official / "kicad-packages3D"
    sparse_clone(P3D_REPO, p3d_dir, model_dirs_from_footprints(fp_dir))

    # 4) Vendor and open-hardware MCU libraries (and optionally board projects)
    for name, url in VENDOR_LIBRARIES.items():
        download_zip(name, url, vendor)
    if not args.skip_projects:
        for name, url in VENDOR_PROJECTS.items():
            download_zip(name, url, vendor)

    print("Done. Now run: node --experimental-strip-types scripts/build_kicad_mcu_manifest.mjs")


if __name__ == "__main__":
    main()
