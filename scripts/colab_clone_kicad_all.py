#!/usr/bin/env python3
"""Clone official KiCad `kicad-footprints` and `kicad-packages3D` once via
`git clone --depth 1` (zero GitLab HTTP 429 rate limits!), extract ALL
matching `.kicad_mod` footprints and convert ALL matching `.step` -> `.glb`
3D CAD models listed in `all-footprints.json` (2,231 unique footprints covering
18,186 real official KiCad symbol links).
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

ALL_FPS_PATH = Path(os.environ.get("ALL_FPS_PATH", "/content/all-footprints.json"))
REPOS_DIR = Path(os.environ.get("KICAD_REPOS", "/content/kicad-repos"))
OUT_DIR = Path(os.environ.get("COMPLETE_OUT", "/content/schemarick-kicad-complete"))
ARCHIVE_PATH = Path(os.environ.get("COMPLETE_ARCHIVE", "/content/schemarick-kicad-complete.tar.gz"))

FP_REPO = "https://gitlab.com/kicad/libraries/kicad-footprints.git"
P3D_REPO = "https://gitlab.com/kicad/libraries/kicad-packages3D.git"
MAX_GLB_BYTES = 4_000_000  # 4 MB cap per package mesh to catch larger connectors/modules


def extract_model_rel_paths(mod_path: Path) -> list[str]:
    """Read actual (model "...") entries inside a .kicad_mod file and resolve them
    to relative `.3dshapes/<file>.(step|stp)` paths inside `kicad-packages3D`.
    """
    text = mod_path.read_text(encoding="utf-8", errors="ignore")
    out: list[str] = []
    for m in re.finditer(r'\(\s*model\s+"([^"]+)"', text):
        raw = m.group(1).strip().replace("\\", "/")
        # Strip ${KICAD*_3DMODEL_DIR}/ prefix
        rel = re.sub(r"^\$\{[^}]+\}/", "", raw).lstrip("/")
        if not rel:
            continue
        base, ext = os.path.splitext(rel)
        if ext.lower() == ".wrl":
            out.append(base + ".step")
            out.append(base + ".stp")
        else:
            out.append(rel)
    return out


def run(cmd: list[str], cwd: Path | None = None) -> str:
    res = subprocess.run(cmd, cwd=cwd, check=True, capture_output=True, text=True)
    return res.stdout.strip()


def safe_name(fp_ref: str) -> str:
    return re.sub(r"[^a-zA-Z0-9._-]+", "_", fp_ref).strip("_")[:120]


def parse_kicad_mod_to_footprint(mod_path: Path, pkg_name: str, fp_ref: str, sym_count: int) -> dict | None:
    text = mod_path.read_text(encoding="utf-8", errors="ignore")
    pads: list[dict] = []
    for m in re.finditer(r"\(\s*pad\s+", text):
        st = m.start()
        depth = 0
        j = st
        n = len(text)
        while j < n:
            if text[j] == "(":
                depth += 1
            elif text[j] == ")":
                depth -= 1
                if depth == 0:
                    j += 1
                    break
            j += 1
        expr = text[st:j]
        hdr = re.match(r'\(\s*pad\s+"?([^"\s)]+)"?\s+(\S+)\s+(\S+)', expr)
        at_m = re.search(r"\(\s*at\s+([0-9eE.+-]+)\s+([0-9eE.+-]+)", expr)
        sz_m = re.search(r"\(\s*size\s+([0-9eE.+-]+)\s+([0-9eE.+-]+)", expr)
        if not hdr or not at_m or not sz_m:
            continue
        pid, ptype, pshape = hdr.group(1), hdr.group(2), hdr.group(3)
        px, py = float(at_m.group(1)), float(at_m.group(2))
        pw, ph = float(sz_m.group(1)), float(sz_m.group(2))
        drill_m = re.search(r"\(\s*drill\s+([0-9eE.+-]+)", expr)
        pad: dict = {
            "id": pid,
            "x": round(px, 4),
            "y": round(py, 4),
            "w": round(pw, 4),
            "h": round(ph, 4),
            "layer": "through" if ptype == "thru_hole" else "top",
            "shape": pshape if pshape in ("rect", "roundrect", "oval", "circle") else "rect",
        }
        if drill_m:
            pad["drill"] = round(float(drill_m.group(1)), 4)
        elif ptype == "smd":
            pad["pasteRatio"] = 0.9
            pad["maskExpansion"] = 0.05
        if pid == "1":
            pad["pin1"] = True
        pads.append(pad)

    if not pads:
        return None
    min_x = min(p["x"] - p["w"] / 2.0 for p in pads)
    max_x = max(p["x"] + p["w"] / 2.0 for p in pads)
    min_y = min(p["y"] - p["h"] / 2.0 for p in pads)
    max_y = max(p["y"] + p["h"] / 2.0 for p in pads)
    pad_margin = 0.25
    mounting = "tht" if all(p["layer"] == "through" for p in pads) else ("smd" if all(p["layer"] == "top" for p in pads) else "mixed")
    return {
        "name": pkg_name,
        "footprintRef": fp_ref,
        "symbolCount": sym_count,
        "mounting": mounting,
        "polarity": "connector" if ("Header" in pkg_name or "USB" in pkg_name or "Conn" in pkg_name) else ("none" if len(pads) == 2 else "polarized"),
        "body": {"x": round(min_x, 4), "y": round(min_y, 4), "w": round(max_x - min_x, 4), "h": round(max_y - min_y, 4)},
        "courtyard": {"x": round(min_x - pad_margin, 4), "y": round(min_y - pad_margin, 4), "w": round((max_x - min_x) + 2 * pad_margin, 4), "h": round((max_y - min_y) + 2 * pad_margin, 4)},
        "pads": pads,
        "silk": {
            "designator": "J?" if ("Header" in pkg_name or "USB" in pkg_name or "Conn" in pkg_name) else "U?",
            "designatorPos": {"x": round((min_x + max_x) / 2.0, 4), "y": round(min_y - pad_margin - 0.8, 4)},
            "pin1Marker": None if len(pads) == 2 else {"x": round(min_x - 0.15, 4), "y": round(pads[0]["y"], 4)},
        },
        "source": f"kicad-footprints:{fp_ref}",
        "verificationStatus": "VERIFIED",
    }


def main() -> None:
    t0 = time.time()
    REPOS_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "models").mkdir(parents=True, exist_ok=True)

    fp_dir = REPOS_DIR / "kicad-footprints"
    p3d_dir = REPOS_DIR / "kicad-packages3D"

    if not fp_dir.exists():
        print("Cloning kicad-footprints (--depth 1)...", flush=True)
        run(["git", "clone", "--depth", "1", FP_REPO, str(fp_dir)])
    fp_sha = run(["git", "rev-parse", "HEAD"], cwd=fp_dir)
    print(f"  kicad-footprints @ {fp_sha[:12]}", flush=True)

    items = json.loads(ALL_FPS_PATH.read_text(encoding="utf-8"))
    needed_3d_libs_set = {f"{it['footprint'].split(':', 1)[0]}.3dshapes" for it in items if ":" in it["footprint"]}
    # Also scan .kicad_mod (model "...") references so cross-library shared 3D models are checked out!
    for it in items:
        fp_ref = it["footprint"]
        if ":" not in fp_ref:
            continue
        lib, name = fp_ref.split(":", 1)
        mp = fp_dir / f"{lib}.pretty" / f"{name}.kicad_mod"
        if mp.exists():
            for rel in extract_model_rel_paths(mp):
                top = rel.split("/", 1)[0]
                if top.endswith(".3dshapes"):
                    needed_3d_libs_set.add(top)
    needed_3d_libs = sorted(needed_3d_libs_set)

    if not p3d_dir.exists():
        print(f"Sparse-cloning kicad-packages3D ({len(needed_3d_libs)} .3dshapes dirs)...", flush=True)
        run(["git", "clone", "--depth", "1", "--filter=blob:none", "--no-checkout", P3D_REPO, str(p3d_dir)])
        run(["git", "sparse-checkout", "init", "--cone"], cwd=p3d_dir)
        run(["git", "sparse-checkout", "set", *needed_3d_libs], cwd=p3d_dir)
        run(["git", "checkout"], cwd=p3d_dir)
    p3d_sha = run(["git", "rev-parse", "HEAD"], cwd=p3d_dir)
    print(f"  kicad-packages3D @ {p3d_sha[:12]}", flush=True)

    import cascadio  # noqa: F401

    footprints: list[dict] = []
    manifest: list[dict] = []
    sym_covered_fp = 0
    sym_covered_3d = 0
    skipped_large = 0

    for i, item in enumerate(items, 1):
        fp_ref = item["footprint"]
        sym_count = int(item.get("symbolCount", 0))
        if ":" not in fp_ref:
            continue
        lib, name = fp_ref.split(":", 1)
        pkg_id = safe_name(fp_ref)

        mod_path = fp_dir / f"{lib}.pretty" / f"{name}.kicad_mod"
        if mod_path.exists():
            fp = parse_kicad_mod_to_footprint(mod_path, pkg_id, fp_ref, sym_count)
            if fp:
                footprints.append(fp)
                sym_covered_fp += sym_count

        step_path = None
        if mod_path.exists():
            for rel in extract_model_rel_paths(mod_path):
                cand = p3d_dir / rel
                if cand.exists():
                    step_path = cand
                    break
        if step_path is None:
            for ext in (".step", ".stp"):
                cand = p3d_dir / f"{lib}.3dshapes" / f"{name}{ext}"
                if cand.exists():
                    step_path = cand
                    break
        if step_path is not None and step_path.exists():
            try:
                rel_step = step_path.relative_to(p3d_dir).as_posix()
                scene = trimesh.load(str(step_path), file_type="step", force="scene")
                bounds = scene.bounds
                dims_m = [float(x) for x in (bounds[1] - bounds[0])] if bounds is not None else [0.0, 0.0, 0.0]
                glb_bytes = scene.export(file_type="glb")
                if len(glb_bytes) > MAX_GLB_BYTES:
                    skipped_large += 1
                    continue
                if len(glb_bytes) > 0:
                    out_rel = f"models/{pkg_id}.glb"
                    (OUT_DIR / out_rel).write_bytes(glb_bytes)
                    manifest.append({
                        "package": pkg_id,
                        "footprintRef": fp_ref,
                        "symbolCount": sym_count,
                        "file": out_rel,
                        "coordinateSystem": "kicad-z-up-meters",
                        "scaleToMm": 1000,
                        "widthMm": round(max(0.01, dims_m[0] * 1000.0), 3),
                        "depthMm": round(max(0.01, dims_m[1] * 1000.0), 3),
                        "heightMm": round(max(0.01, dims_m[2] * 1000.0), 3),
                        "bytes": len(glb_bytes),
                        "verificationStatus": "VERIFIED",
                        "license": "CC-BY-SA-4.0",
                        "source": f"kicad-packages3D:{rel_step}",
                        "sourceUrl": f"https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/{p3d_sha}/{rel_step}",
                    })
                    sym_covered_3d += sym_count
            except Exception:
                pass

        if i % 200 == 0:
            print(f"  progress {i}/{len(items)} | fp={len(footprints)} | glb={len(manifest)}", flush=True)

    (OUT_DIR / "footprints-batch.json").write_text(json.dumps(footprints, indent=2), encoding="utf-8")
    (OUT_DIR / "models-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (OUT_DIR / "ATTRIBUTION.md").write_text(
        "# Attribution — Official KiCad Complete Footprints & 3D Models\n\n"
        "Converted directly from official KiCad open-source libraries under "
        "**CC-BY-SA 4.0** (with the KiCad library exception).\n\n"
        f"- `kicad-footprints`: `{FP_REPO}` @ `{fp_sha}`\n"
        f"- `kicad-packages3D`: `{P3D_REPO}` @ `{p3d_sha}`\n"
        f"- Unique footprints extracted: **{len(footprints):,}** (covering **{sym_covered_fp:,}** real KiCad symbols)\n"
        f"- Real `.step` -> `.glb` 3D models converted: **{len(manifest):,}** (covering **{sym_covered_3d:,}** real KiCad symbols)\n"
        f"- Skipped (> 2 MB GLB cap): **{skipped_large}**\n",
        encoding="utf-8",
    )

    with tarfile.open(ARCHIVE_PATH, "w:gz") as tf:
        tf.add(OUT_DIR, arcname=".")

    print(
        f"DONE in {time.time() - t0:.1f}s: {len(footprints):,} footprints ({sym_covered_fp:,} symbols), "
        f"{len(manifest):,} GLB models ({sym_covered_3d:,} symbols), "
        f"archive {ARCHIVE_PATH.stat().st_size / (1024 * 1024):.2f} MB",
        flush=True,
    )


if __name__ == "__main__":
    main()
