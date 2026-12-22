#!/usr/bin/env python3
"""Stage a deduplicated KiCad board corpus + manifest for Colab training.

Outputs:
  scratch/mcu_ai_dataset/boards/<repo>/<relpath>.kicad_pcb
  scratch/mcu_ai_dataset/licenses/<repo>/...
  scratch/mcu_ai_dataset/index.json
  scratch/mcu_ai_corpus.tar.gz
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "scratch" / "kicad-mcu" / "vendor" / "boards"
STAGE = ROOT / "scratch" / "mcu_ai_dataset"
TAR = ROOT / "scratch" / "mcu_ai_corpus.tar.gz"


def log(m):
    print(f"[{time.strftime('%H:%M:%S')}] {m}", flush=True)


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    if STAGE.exists():
        shutil.rmtree(STAGE)
    (STAGE / "boards").mkdir(parents=True)
    (STAGE / "licenses").mkdir(parents=True)

    # repo -> license from inventory files
    licenses = {}
    for inv in SRC.glob("inventory*.json"):
        try:
            j = json.loads(inv.read_text(encoding="utf-8"))
        except Exception:
            continue
        for name, e in (j.get("repos") or j).items():
            if isinstance(e, dict) and e.get("license"):
                licenses[name] = e["license"]

    seen = set()
    entries = []
    dup = 0
    t0 = time.time()
    for p in sorted(SRC.rglob("*.kicad_pcb")):
        rel = p.relative_to(SRC)
        repo = rel.parts[0]
        digest = sha256(p)
        if digest in seen:
            dup += 1
            continue
        seen.add(digest)
        dst = STAGE / "boards" / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dst)
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            text = ""
        entry = {
            "id": f"b{len(entries) + 1:05d}",
            "repo": repo,
            "relpath": rel.as_posix(),
            "filename": p.name,
            "license": licenses.get(repo, "see repo"),
            "bytes": p.stat().st_size,
            "sha256": digest,
            "footprints": len(re.findall(r"\(footprint\s", text)),
            "segments": len(re.findall(r"\(segment\b", text)),
            "vias": len(re.findall(r"\(via\b", text)),
            "zones": len(re.findall(r"\(zone\b", text)),
            "version": (re.search(r"\(version\s+(\d+)\)", text) or [None, None])[1],
        }
        entries.append(entry)
    # license/readme files per repo
    for repo_dir in sorted(SRC.iterdir()):
        if not repo_dir.is_dir():
            continue
        out = STAGE / "licenses" / repo_dir.name
        for f in repo_dir.rglob("*"):
            if not f.is_file():
                continue
            n = f.name.lower()
            if n.startswith(("license", "copying", "readme", "notice")):
                dst = out / f.relative_to(repo_dir)
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(f, dst)

    (STAGE / "index.json").write_text(json.dumps({
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "boards": entries,
        "uniqueBoards": len(entries),
        "duplicatesSkipped": dup,
        "repos": sorted({e["repo"] for e in entries}),
    }, indent=2), encoding="utf-8")
    log(f"staged {len(entries)} unique boards (skipped {dup} dupes) in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
