#!/usr/bin/env python3
"""Fast blobless/sparse clone harvester for KiCad board repos.

Only downloads trees + the blobs for board/EDA files and licenses, so large
repos (hundreds of MB of images/3D/gerbers) clone in seconds.

Usage:
    python scripts/harvest_fast_boards.py [--only name1,name2] [--count-only]
"""
from __future__ import annotations

import argparse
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

# (name, url, license, branch-or-None)
REPOS = [
    ("OnBoard", "https://github.com/hackclub/OnBoard.git", "see repo", None),
    ("KiCad-Arduino-Boards", "https://github.com/sabogalc/KiCad-Arduino-Boards.git", "WTFPL", None),
    ("guanix-boards", "https://github.com/guanix/boards.git", "NOASSERTION", None),
    ("acorn-robot-electronics", "https://github.com/Twisted-Fields/acorn-robot-electronics.git", "unknown", None),
    ("Duet-2-Hardware", "https://github.com/Duet3D/Duet-2-Hardware.git", "NOASSERTION", None),
    ("bit-preserve", "https://github.com/baldengineer/bit-preserve.git", "NOASSERTION", None),
    ("piantor", "https://github.com/beekeeb/piantor.git", "GPL-3.0", None),
    ("HadesFCS", "https://github.com/pms67/HadesFCS.git", "BSD-3-Clause", None),
    ("ZSWatch", "https://github.com/ZSWatch/ZSWatch.git", "see repo", None),
    ("bitaxe", "https://github.com/skot/bitaxe.git", "see repo", None),
    ("pslab-hardware", "https://github.com/fossasia/pslab-hardware.git", "see repo", None),
    ("logicanalyzer", "https://github.com/gusmanb/logicanalyzer.git", "see repo", None),
    ("RPI_DEV", "https://github.com/sector07-dev/RPI_DEV.git", "see repo", None),
    ("amiga2000-gfxcard", "https://github.com/mntmn/amiga2000-gfxcard.git", "see repo", None),
    ("Glider", "https://github.com/Modos-Labs/Glider.git", "see repo", None),
    ("b-parasite", "https://github.com/rbaron/b-parasite.git", "see repo", None),
    ("copperhead", "https://github.com/copperheadhq/copperhead.git", "see repo", None),
    ("SmartBMS", "https://github.com/Green-bms/SmartBMS.git", "see repo", None),
    ("OpenTendo", "https://github.com/Redherring32/OpenTendo.git", "see repo", None),
    ("pcb-edge-usb-c", "https://github.com/AnasMalas/pcb-edge-usb-c.git", "see repo", None),
    ("pilet", "https://github.com/soulscircuit/pilet.git", "see repo", None),
    ("atopile", "https://github.com/atopile/atopile.git", "see repo", None),
    ("qmk_firmware", "https://github.com/qmk/qmk_firmware.git", "GPL-2.0", None),
    ("crkbd", "https://github.com/foostan/crkbd.git", "MIT", None),
    ("Lily58", "https://github.com/kata0510/Lily58.git", "MIT", None),
    ("keebio-iris", "https://github.com/keebio/iris.git", "see repo", None),
    ("keebio-nyquist", "https://github.com/keebio/nyquist.git", "see repo", None),
    ("keebio-quefrency", "https://github.com/keebio/quefrency.git", "see repo", None),
    ("keebio-sinc", "https://github.com/keebio/sinc.git", "see repo", None),
    ("keebio-bdn9", "https://github.com/keebio/bdn9.git", "see repo", None),
    ("keebio-fourier", "https://github.com/keebio/fourier.git", "see repo", None),
    ("keebio-levinson", "https://github.com/keebio/levinson.git", "see repo", None),
    ("keebio-viterbi", "https://github.com/keebio/viterbi.git", "see repo", None),
    ("keebio-kbo5000", "https://github.com/keebio/kbo5000.git", "see repo", None),
    ("OLINUXINO", "https://github.com/OLIMEX/OLINUXINO.git", "see repo", None),
    ("ESP32-EVB", "https://github.com/OLIMEX/ESP32-EVB.git", "see repo", None),
    ("ESP32-POE", "https://github.com/OLIMEX/ESP32-POE.git", "see repo", None),
    ("STM32-H405", "https://github.com/OLIMEX/STM32-H405.git", "see repo", None),
    ("A20-OLinuXino-LIME", "https://github.com/OLIMEX/A20-OLinuXino-LIME.git", "see repo", None),
    ("autorouter-bench", "https://github.com/Koppar-AI/autorouter-bench.git", "MIT", None),
]

EXT = {".kicad_pcb", ".kicad_pro", ".kicad_sch", ".kicad_sym", ".kicad_mod", ".kicad_wks",
       ".kicad_prl", ".kicad_dru", ".brd", ".sch", ".lbr", ".lib", ".dcm", ".pro", ".net"}


def log(m: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {m}", flush=True)


def git(args, cwd=None, timeout=300):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True,
                          timeout=timeout, encoding="utf-8", errors="replace")


def keep(rel: str) -> bool:
    n = os.path.basename(rel).lower()
    return (n.startswith(("license", "copying", "readme", "notice"))
            or Path(rel).suffix.lower() in EXT)


def rmtree_force(p: Path) -> None:
    def onerr(func, path, exc):
        try:
            os.chmod(path, 0o700)
            func(path)
        except Exception:
            pass
    if p.exists():
        shutil.rmtree(p, onerror=onerr)


def harvest(item, count_only=False):
    name, url, lic, branch = item
    t0 = time.time()
    src = TMP / name
    # fresh blobless clone (no checkout)
    if src.exists():
        rmtree_force(src)
    args = ["clone", "--depth", "1", "--filter=blob:none", "--no-checkout"]
    if branch:
        args += ["--branch", branch]
    args += [url, str(src)]
    r = git(args, timeout=240)
    if r.returncode != 0:
        log(f"{name}: CLONE FAIL {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else '?'}")
        return name, {"repo": url, "license": lic, "error": r.stderr.strip()[-400:]}
    r = git(["-C", str(src), "ls-tree", "-r", "--name-only", "HEAD"], timeout=120)
    files = [x for x in r.stdout.splitlines() if x]
    pcbs = [f for f in files if f.lower().endswith(".kicad_pcb")]
    brds = [f for f in files if f.lower().endswith(".brd")]
    if count_only or not pcbs:
        dt = round(time.time() - t0, 1)
        log(f"{name}: files={len(files)} kicad_pcb={len(pcbs)} brd={len(brds)} ({dt}s)")
        return name, {"repo": url, "license": lic, "files": len(files),
                      "kicad_pcb_total": len(pcbs), "eagle_brd_total": len(brds),
                      "kicad_pcb_copied": 0, "seconds": dt, "count_only": count_only}
    # sparse checkout: boards + project files + license/readme
    patterns = ["/**/*.kicad_pcb", "/**/*.kicad_pro", "/**/*.kicad_sch", "/**/*.kicad_sym",
                "/**/*.kicad_mod", "/**/*.kicad_wks", "/**/*.kicad_dru",
                "/**/LICENSE*", "/**/README*", "/**/COPYING*", "/**/NOTICE*"]
    git(["-C", str(src), "sparse-checkout", "init", "--no-cone"], timeout=60)
    git(["-C", str(src), "sparse-checkout", "set", "--no-cone", *patterns], timeout=60)
    r = git(["-C", str(src), "checkout", "HEAD"], timeout=600)
    if r.returncode != 0:
        log(f"{name}: CHECKOUT FAIL {r.stderr.strip()[-200:]}")
        return name, {"repo": url, "license": lic, "error": r.stderr.strip()[-400:]}
    out = DEST / name
    if out.exists():
        shutil.rmtree(out)
    copied = 0
    for dp, dn, fn in os.walk(src):
        dn[:] = [d for d in dn if d != ".git"]
        for f in fn:
            p = Path(dp) / f
            rel = p.relative_to(src).as_posix()
            if not keep(rel):
                continue
            dst = out / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)
            if rel.lower().endswith(".kicad_pcb"):
                copied += 1
    dt = round(time.time() - t0, 1)
    log(f"{name}: DONE kicad_pcb={copied} (repo total {len(pcbs)}) brd={len(brds)} in {dt}s")
    return name, {"repo": url, "license": lic, "files": len(files),
                  "kicad_pcb_total": len(pcbs), "kicad_pcb_copied": copied,
                  "eagle_brd_total": len(brds), "seconds": dt}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--count-only", action="store_true")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--out", default="inventory-fast.json")
    args = ap.parse_args()
    repos = REPOS
    if args.only:
        names = set(args.only.split(","))
        repos = [r for r in REPOS if r[0] in names]
    res = {}
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(harvest, r, args.count_only): r[0] for r in repos}
        for fut in cf.as_completed(futs):
            try:
                n, e = fut.result()
                res[n] = e
            except Exception as e:  # noqa: BLE001
                log(f"FAILED {futs[fut]}: {e}")
    (DEST / args.out).write_text(json.dumps(res, indent=2), encoding="utf-8")
    total = sum(v.get("kicad_pcb_copied", 0) for v in res.values())
    log(f"harvested total kicad_pcb={total}")


if __name__ == "__main__":
    main()
