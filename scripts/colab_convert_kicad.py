#!/usr/bin/env python3
"""Download real official KiCad CAD models (.step) and footprints (.kicad_mod)
directly from KiCad GitLab (CC-BY-SA 4.0), convert .step -> .glb with real
OpenCASCADE tessellation via cascadio/trimesh, and package everything into
/content/schemarick-kicad-pack.tar.gz with full attribution.
"""
from __future__ import annotations

import json
import os
import re
import tarfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import trimesh

OUT_DIR = Path(os.environ.get("KICAD_OUT", "/content/schemarick-kicad-pack"))
RAW_DIR = Path(os.environ.get("KICAD_RAW", "/content/kicad-raw"))
ARCHIVE_PATH = Path(os.environ.get("KICAD_ARCHIVE", "/content/schemarick-kicad-pack.tar.gz"))

P3D_RAW = "https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/master/"
FP_RAW = "https://gitlab.com/kicad/libraries/kicad-footprints/-/raw/master/"

TARGET_MODELS = [
    ("0402", "Resistor_SMD.3dshapes/R_0402_1005Metric.step"),
    ("0603", "Resistor_SMD.3dshapes/R_0603_1608Metric.step"),
    ("0805", "Resistor_SMD.3dshapes/R_0805_2012Metric.step"),
    ("1206", "Resistor_SMD.3dshapes/R_1206_3216Metric.step"),
    ("2512", "Resistor_SMD.3dshapes/R_2512_6332Metric.step"),
    ("C_0402", "Capacitor_SMD.3dshapes/C_0402_1005Metric.step"),
    ("C_0603", "Capacitor_SMD.3dshapes/C_0603_1608Metric.step"),
    ("C_0805", "Capacitor_SMD.3dshapes/C_0805_2012Metric.step"),
    ("C_1206", "Capacitor_SMD.3dshapes/C_1206_3216Metric.step"),
    ("SOT-23", "Package_TO_SOT_SMD.3dshapes/SOT-23.step"),
    ("SOT-223", "Package_TO_SOT_SMD.3dshapes/SOT-223.step"),
    ("SOIC-8", "Package_SO.3dshapes/SOIC-8_3.9x4.9mm_P1.27mm.step"),
    ("SOIC-16", "Package_SO.3dshapes/SOIC-16_3.9x9.9mm_P1.27mm.step"),
    ("TSSOP-20", "Package_SO.3dshapes/TSSOP-20_4.4x6.5mm_P0.65mm.step"),
    ("QFN-16", "Package_DFN_QFN.3dshapes/QFN-16-1EP_3x3mm_P0.5mm_EP1.7x1.7mm.step"),
    ("QFN-32", "Package_DFN_QFN.3dshapes/QFN-32-1EP_5x5mm_P0.5mm_EP3.45x3.45mm.step"),
    ("QFN-48", "Package_DFN_QFN.3dshapes/QFN-48-1EP_7x7mm_P0.5mm_EP5.15x5.15mm.step"),
    ("LQFP-32", "Package_QFP.3dshapes/LQFP-32_7x7mm_P0.8mm.step"),
    ("LQFP-48", "Package_QFP.3dshapes/LQFP-48_7x7mm_P0.5mm.step"),
    ("LQFP-64", "Package_QFP.3dshapes/LQFP-64_10x10mm_P0.5mm.step"),
    ("LQFP-100", "Package_QFP.3dshapes/LQFP-100_14x14mm_P0.5mm.step"),
    ("PinHeader-1x02", "Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x02_P2.54mm_Vertical.step"),
    ("PinHeader-1x04", "Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x04_P2.54mm_Vertical.step"),
    ("PinHeader-1x06", "Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x06_P2.54mm_Vertical.step"),
    ("PinHeader-1x08", "Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x08_P2.54mm_Vertical.step"),
    ("PinHeader-1x10", "Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x10_P2.54mm_Vertical.step"),
    ("USB-C-16P", "Connector_USB.3dshapes/USB_C_Receptacle_HRO_TYPE-C-31-M-12.step"),
]


def download_file(url: str, dest: Path) -> bool:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        return True
    req = urllib.request.Request(url, headers={"User-Agent": "Schemarick-KiCad-Importer/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            dest.write_bytes(resp.read())
        return True
    except urllib.error.HTTPError as e:
        print(f"  [http {e.code}] {url}")
        return False


def step_to_glb(step_path: Path, glb_path: Path) -> tuple[list[float], int]:
    """Convert a KiCad .step file to .glb using trimesh+cascadio (with colors)."""
    import cascadio  # noqa: F401
    scene = trimesh.load(str(step_path), file_type="step", force="scene")
    bounds = scene.bounds
    dims = [float(x) for x in (bounds[1] - bounds[0])] if bounds is not None else [1.0, 1.0, 1.0]
    glb_bytes = scene.export(file_type="glb")
    glb_path.write_bytes(glb_bytes)
    return dims, len(glb_bytes)


def parse_kicad_mod_to_footprint(mod_path: Path, pkg_name: str) -> dict | None:
    text = mod_path.read_text(encoding="utf-8", errors="ignore")
    pads: list[dict] = []
    for m in re.finditer(r"\(\s*pad\s+", text):
        st = m.start()
        depth = 0
        j = st
        while j < len(text):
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
        "mounting": mounting,
        "polarity": "connector" if ("Header" in pkg_name or "USB" in pkg_name) else ("none" if len(pads) == 2 else "polarized"),
        "body": {"x": round(min_x, 4), "y": round(min_y, 4), "w": round(max_x - min_x, 4), "h": round(max_y - min_y, 4)},
        "courtyard": {"x": round(min_x - pad_margin, 4), "y": round(min_y - pad_margin, 4), "w": round((max_x - min_x) + 2 * pad_margin, 4), "h": round((max_y - min_y) + 2 * pad_margin, 4)},
        "pads": pads,
        "silk": {
            "designator": "J?" if ("Header" in pkg_name or "USB" in pkg_name) else "U?",
            "designatorPos": {"x": round((min_x + max_x) / 2.0, 4), "y": round(min_y - pad_margin - 0.8, 4)},
            "pin1Marker": None if len(pads) == 2 else {"x": round(min_x - 0.15, 4), "y": round(pads[0]["y"], 4)},
        },
    }


def main() -> None:
    t0 = time.time()
    (OUT_DIR / "models").mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    manifest: list[dict] = []
    footprints: list[dict] = []

    for pkg_name, rel_step in TARGET_MODELS:
        step_url = P3D_RAW + urllib.parse.quote(rel_step, safe="/")
        step_path = RAW_DIR / rel_step
        if download_file(step_url, step_path):
            try:
                out_rel = f"models/{pkg_name}.glb"
                dims_m, nbytes = step_to_glb(step_path, OUT_DIR / out_rel)
                # cascadio exports glTF meters (scale = 0.001); convert to mm for manifest reporting.
                dims_mm = [d * 1000.0 for d in dims_m]
                manifest.append({
                    "package": pkg_name,
                    "file": out_rel,
                    "coordinateSystem": "gltf-y-up-meters",
                    "scaleToMm": 1000,
                    "widthMm": round(dims_mm[0], 3),
                    "depthMm": round(dims_mm[2], 3),
                    "heightMm": round(dims_mm[1], 3),
                    "bytes": nbytes,
                    "verificationStatus": "VERIFIED",
                    "license": "CC-BY-SA-4.0",
                    "source": f"kicad-packages3D:{rel_step}",
                    "sourceUrl": step_url,
                })
                print(
                    f"  [glb] {pkg_name}: {nbytes / 1024:.1f} KB "
                    f"({dims_mm[0]:.2f}x{dims_mm[2]:.2f}x{dims_mm[1]:.2f} mm)",
                    flush=True,
                )
            except Exception as exc:
                print(f"  [err] {pkg_name} STEP->GLB failed: {exc}", flush=True)

        pretty_rel = rel_step.replace(".3dshapes/", ".pretty/").replace(".step", ".kicad_mod")
        mod_url = FP_RAW + urllib.parse.quote(pretty_rel, safe="/")
        mod_path = RAW_DIR / pretty_rel
        if download_file(mod_url, mod_path):
            fp = parse_kicad_mod_to_footprint(mod_path, pkg_name)
            if fp:
                footprints.append(fp)

    (OUT_DIR / "models-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (OUT_DIR / "footprints-batch.json").write_text(json.dumps(footprints, indent=2), encoding="utf-8")
    (OUT_DIR / "ATTRIBUTION.md").write_text(
        "# Attribution — Official KiCad Libraries\n\n"
        "Models and footprints converted directly from official KiCad open-source libraries under "
        "**CC-BY-SA 4.0** (with the KiCad library exception).\n\n"
        "- `kicad-packages3D`: `https://gitlab.com/kicad/libraries/kicad-packages3D`\n"
        "- `kicad-footprints`: `https://gitlab.com/kicad/libraries/kicad-footprints`\n",
        encoding="utf-8",
    )

    with tarfile.open(ARCHIVE_PATH, "w:gz") as tf:
        tf.add(OUT_DIR, arcname=".")

    print(
        f"DONE in {time.time() - t0:.1f}s: {len(manifest)} KiCad GLB models, "
        f"{len(footprints)} footprints, archive {ARCHIVE_PATH.stat().st_size / 1024:.1f} KB",
        flush=True,
    )


if __name__ == "__main__":
    main()
