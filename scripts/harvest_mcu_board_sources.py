#!/usr/bin/env python3
"""Clone verified open-source MCU board repos and copy board files into the project.

Keeps only KiCad project/board files + licenses/readmes + local footprint/symbol
libraries (no datasheets/gerbers/3D blobs) under:
    scratch/kicad-mcu/vendor/boards/<repo-name>/

Writes:
    scratch/kicad-mcu/vendor/boards/inventory.json
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / "scratch" / "kicad-mcu" / "vendor" / "boards"
TMP = Path(os.environ.get("TEMP", "/tmp")) / "opencode" / "boards-src"
TMP.mkdir(parents=True, exist_ok=True)
DEST.mkdir(parents=True, exist_ok=True)

REPOS = [
    ("sirboard", "https://github.com/vul-os/sirboard.git", "Apache-2.0", "main"),
    ("pcb-corpus", "https://github.com/punkfab/pcb-corpus.git", "varies (per-board)", "main"),
    ("pcbreflux-espressif", "https://github.com/pcbreflux/espressif.git", "GPL-3.0", "master"),
    ("EnvOpenPico", "https://github.com/Envious-Data/EnvOpenPico.git", "GPL-3.0", "main"),
    ("ESP32-DevKit-LiPo", "https://github.com/OLIMEX/ESP32-DevKit-LiPo.git", "Apache-2.0", "master"),
    ("Mitayi-Pico-D1", "https://github.com/CIRCUITSTATE/Mitayi-Pico-D1.git", "MIT", "master"),
    ("pinguino-cad", "https://github.com/PinguinoIDE/pinguino-cad.git", "GPL-2.0", "master"),
]

COPY_EXT = {
    ".kicad_pcb", ".kicad_pro", ".kicad_sch", ".kicad_sym", ".kicad_mod",
    ".kicad_wks", ".kicad_prl", ".kicad_dru", ".brd", ".sch", ".lbr",
    ".lib", ".dcm", ".pro", ".net", ".step", ".stp", ".wrl",
}
KEEP_NAMES = {"license", "license.txt", "license.md", "copying", "copying.txt",
              "readme", "readme.md", "readme.txt", "notice", "notice.txt",
              "license-cc-by-sa", "license.md"}


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def clone(name: str, url: str, branch: str) -> Path:
    d = TMP / name
    if (d / ".git").exists():
        log(f"{name}: reuse existing clone {d}")
        return d
    if d.exists():
        shutil.rmtree(d)
    log(f"{name}: cloning {url}")
    subprocess.run(["git", "clone", "--depth", "1", "--branch", branch, url, str(d)],
                   check=True, text=True, capture_output=True)
    return d


def is_keep(rel: Path) -> bool:
    name = rel.name.lower()
    if name in KEEP_NAMES or name.startswith(("license", "copying", "readme", "notice")):
        return True
    if rel.suffix.lower() in COPY_EXT:
        return True
    return False


def copy_repo(name: str, src: Path) -> list[str]:
    out = DEST / name
    if out.exists():
        shutil.rmtree(out)
    copied = []
    total = 0
    for dirpath, dirnames, filenames in os.walk(src):
        dirnames[:] = [d for d in dirnames if d not in (".git", "node_modules", "Datasheets", "Datasheet", "PDF", "pdf", "Gerbers", "gerbers", "Photos", "photos", "Outputs", "ProductionFiles")]
        for fn in filenames:
            p = Path(dirpath) / fn
            rel = p.relative_to(src)
            if not is_keep(rel):
                continue
            dst = out / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)
            copied.append(rel.as_posix())
            total += p.stat().st_size
    return copied


def main() -> None:
    inv = {"generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "repos": {}}
    for name, url, lic, branch in REPOS:
        t0 = time.time()
        try:
            src = clone(name, url, branch)
            all_pcb = [p.relative_to(src).as_posix() for p in src.rglob("*.kicad_pcb")]
            all_brd = [p.relative_to(src).as_posix() for p in src.rglob("*.brd")]
            copied = copy_repo(name, src)
            pcb = [c for c in copied if c.lower().endswith(".kicad_pcb")]
            brd = [c for c in copied if c.lower().endswith(".brd")]
            entry = {
                "repo": url,
                "license": lic,
                "branch": branch,
                "kicad_pcb_total": len(all_pcb),
                "kicad_pcb_copied": len(pcb),
                "eagle_brd_total": len(all_brd),
                "files_copied": len(copied),
                "boards": pcb,
                "eagle_boards": brd,
                "seconds": round(time.time() - t0, 1),
            }
            inv["repos"][name] = entry
            log(f"{name}: kicad_pcb={len(pcb)} (repo total {len(all_pcb)}), eagle_brd={len(brd)}, files={len(copied)}, {entry['seconds']}s")
        except Exception as e:  # noqa: BLE001
            inv["repos"][name] = {"repo": url, "license": lic, "error": str(e)}
            log(f"{name}: FAILED {e}")
    (DEST / "inventory.json").write_text(json.dumps(inv, indent=2), encoding="utf-8")
    total_pcb = sum(v.get("kicad_pcb_copied", 0) for v in inv["repos"].values())
    total_brd = sum(v.get("eagle_brd_total", 0) for v in inv["repos"].values())
    log(f"TOTAL kicad_pcb copied: {total_pcb}, eagle .brd total: {total_brd}")
    log(f"inventory: {DEST / 'inventory.json'}")


if __name__ == "__main__":
    main()
