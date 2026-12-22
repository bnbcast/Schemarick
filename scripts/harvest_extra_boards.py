#!/usr/bin/env python3
"""Parallel clone of extra KiCad board repos into scratch/kicad-mcu/vendor/boards."""
from __future__ import annotations

import concurrent.futures as cf
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / "scratch" / "kicad-mcu" / "vendor" / "boards"
TMP = Path(os.environ.get("TEMP", "/tmp")) / "opencode" / "boards-src"
DEST.mkdir(parents=True, exist_ok=True)
TMP.mkdir(parents=True, exist_ok=True)

REPOS = [
    ("MyKiCad", "https://github.com/CRImier/MyKiCad.git", "GPL-3.0"),
    ("cnhardware", "https://github.com/cnlohr/cnhardware.git", "NOASSERTION"),
    ("GuitarPedalPCBs", "https://github.com/GuitarML/GuitarPedalPCBs.git", "MIT"),
    ("Eurorack-pcbs", "https://github.com/nickajeglin/Eurorack-pcbs.git", "unknown"),
    ("computie", "https://github.com/transistorfet/computie.git", "GPL-3.0"),
]
EXT = {".kicad_pcb", ".kicad_pro", ".kicad_sch", ".kicad_sym", ".kicad_mod", ".kicad_wks",
       ".kicad_prl", ".kicad_dru", ".brd", ".sch", ".lbr", ".lib", ".dcm", ".pro", ".net"}


def log(m):
    print(f"[{time.strftime('%H:%M:%S')}] {m}", flush=True)


def keep(rel: Path) -> bool:
    n = rel.name.lower()
    return (n.startswith(("license", "copying", "readme", "notice"))
            or rel.suffix.lower() in EXT)


def harvest(item):
    name, url, lic = item
    t0 = time.time()
    src = TMP / name
    if not (src / ".git").exists():
        if src.exists():
            shutil.rmtree(src)
        log(f"{name}: clone start")
        subprocess.run(["git", "clone", "--depth", "1", url, str(src)],
                       check=True, capture_output=True, text=True)
    total = len(list(src.rglob("*.kicad_pcb")))
    out = DEST / name
    if out.exists():
        shutil.rmtree(out)
    copied = 0
    for dp, dn, fn in os.walk(src):
        dn[:] = [d for d in dn if d not in (".git", "node_modules")]
        for f in fn:
            p = Path(dp) / f
            rel = p.relative_to(src)
            if not keep(rel):
                continue
            dst = out / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)
            if rel.suffix.lower() == ".kicad_pcb":
                copied += 1
    dt = round(time.time() - t0, 1)
    log(f"{name}: DONE kicad_pcb={copied} (repo total {total}) in {dt}s")
    return name, {"repo": url, "license": lic, "kicad_pcb_total": total,
                  "kicad_pcb_copied": copied, "seconds": dt}


def main():
    res = {}
    with cf.ThreadPoolExecutor(max_workers=5) as ex:
        futs = [ex.submit(harvest, r) for r in REPOS]
        for fut in cf.as_completed(futs):
            try:
                n, e = fut.result()
                res[n] = e
            except Exception as e:  # noqa: BLE001
                log(f"FAILED: {e}")
    (DEST / "inventory-extra.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    log(f"extra total kicad_pcb={sum(v['kicad_pcb_copied'] for v in res.values())}")


if __name__ == "__main__":
    main()
