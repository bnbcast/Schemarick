#!/usr/bin/env python3
"""Batch-render all Easyduino MCU boards on Colab with KiCad 10 CLI.

Requires scripts/colab_mcu_kicad_setup.py to have installed KiCad 10 + libraries
and cloned Easyduino to /content/easyduino.

Outputs (per board) under /content/mcu_boards/<slug>/:
  - render_top.png           transparent RGBA top-down 3D render (1600x1200)
  - render_iso.png           isometric 3D render (only when ISO_SLUGS matches)
  - layers/<layer>.svg       individual SVG layer exports
  - <slug>_front_composite.svg
  - manifest.json            sizes, timings, board stats
Also packs /content/mcu_boards.tar.gz and writes /content/mcu_boards_summary.json.
"""
import json
import os
import pathlib
import re
import subprocess
import time

EASYDUINO = pathlib.Path("/content/easyduino")
OUT = pathlib.Path("/content/mcu_boards")
LOG_PATH = pathlib.Path("/content/mcu_batch.log")

BOARDS = [
    ("arduino-uno", "Atmega328p Arduino Uno/Easyduino_Atmega.kicad_pcb"),
    ("arduino-nano", "Atmega328p Arduino Nano/Easyduino_Atmega_Nano.kicad_pcb"),
    ("esp32-devkit", "ESP32/Easyduino_ESP32.kicad_pcb"),
    ("esp32-s3-devkit", "ESP32S3/Easyduino_ESP32S3.kicad_pcb"),
    ("pi-pico", "Raspberry Pi Pico 2040/Easyduino_RP2040.kicad_pcb"),
    ("stm32-bluepill", "STM32F103 Bluepill/Easyduino_STM32F103.kicad_pcb"),
]
ISO_SLUGS = {"arduino-uno", "esp32-devkit", "pi-pico"}
# Zoom < 1 adds margin around the board: at zoom 1 KiCad fits the Edge.Cuts
# outline to ~1160 px on the 1568x1176 canvas, clipping overhanging connectors
# (USB-C) and the soft drop shadow. 0.8 leaves ~125 px vertical margin.
ZOOM_TOP = 0.8
ZOOM_ISO = 0.72
LAYERS = ["F.Cu", "In1.Cu", "In2.Cu", "B.Cu", "F.Silkscreen", "B.Silkscreen",
          "F.Mask", "B.Mask", "Edge.Cuts", "F.Paste", "B.Paste"]
FRONT_COMPOSITE = "F.Cu,In1.Cu,In2.Cu,F.Silkscreen,Edge.Cuts,F.Mask"


def log(msg):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with LOG_PATH.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def run(cmd, check=False, timeout=None, stream=False):
    log("$ " + cmd)
    t0 = time.time()
    if stream:
        p = subprocess.Popen(cmd, shell=True, text=True, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, bufsize=1)
        chunks = []
        for line in p.stdout:
            chunks.append(line)
            with LOG_PATH.open("a", encoding="utf-8") as f:
                f.write(line)
            s = line.rstrip()
            if s and (s.startswith("Rendering:") or "Successfully" in s or "Error" in s or "error" in s):
                print("  | " + s, flush=True)
        rc = p.wait()
        out = "".join(chunks)
    else:
        p = subprocess.run(cmd, shell=True, text=True, stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT, timeout=timeout)
        rc, out = p.returncode, p.stdout or ""
        with LOG_PATH.open("a", encoding="utf-8") as f:
            f.write(out)
    dt = time.time() - t0
    if check and rc != 0:
        raise RuntimeError(f"failed rc={rc} in {dt:.1f}s: {cmd}\n{out[-1500:]}")
    return rc, out, dt


def board_stats(pcb: pathlib.Path):
    txt = pcb.read_text(encoding="utf-8", errors="replace")
    def count(pat):
        return len(re.findall(pat, txt))
    return {
        "kicad_version": (re.search(r'\(version (\d+)\)', txt) or [None, None])[1],
        "generator_version": (re.search(r'\(generator_version "([^"]+)"\)', txt) or [None, None])[1],
        "footprints": count(r"\(footprint "),
        "segments": count(r"\(segment\b"),
        "vias": count(r"\(via\b"),
        "zones": count(r"\(zone\b"),
        "nets": count(r"\(net \d+ \""),
        "models": count(r"\(model \""),
        "size_bytes": pcb.stat().st_size,
    }


def export_board(slug, rel, render_iso=True):
    pcb = EASYDUINO / rel
    assert pcb.exists(), f"missing board {pcb}"
    bdir = OUT / slug
    ldir = bdir / "layers"
    ldir.mkdir(parents=True, exist_ok=True)
    manifest = {"slug": slug, "source_repo": "Hanqaqa/Easyduino", "source_path": rel,
                "stats": board_stats(pcb), "layers": {}, "renders": {}}

    # --- SVG layer exports ---
    for layer in LAYERS:
        out_svg = ldir / f"{layer.replace('.', '_')}.svg"
        cmd = (f'kicad-cli pcb export svg --layers "{layer}" --exclude-drawing-sheet '
               f'--page-size-mode 2 -o "{out_svg}" "{pcb}"')
        rc, out, dt = run(cmd)
        if rc == 0 and out_svg.exists() and out_svg.stat().st_size > 200:
            manifest["layers"][layer] = {"file": f"layers/{out_svg.name}",
                                         "bytes": out_svg.stat().st_size}
        else:
            log(f"WARN layer {layer} failed for {slug}: rc={rc}")

    comp = bdir / f"{slug}_front_composite.svg"
    rc, out, dt = run(
        f'kicad-cli pcb export svg --layers "{FRONT_COMPOSITE}" --exclude-drawing-sheet '
        f'--page-size-mode 2 -o "{comp}" "{pcb}"')
    if rc == 0 and comp.exists():
        manifest["front_composite_svg"] = {"file": comp.name, "bytes": comp.stat().st_size}

    # --- Gerbers (packed as zip for later solder-mask / silkscreen rasterization) ---
    gdir = bdir / "gerbers"
    gdir.mkdir(exist_ok=True)
    rc, out, dt = run(f'kicad-cli pcb export gerbers -o "{gdir}" "{pcb}"')
    manifest["gerbers"] = {"count": len(list(gdir.glob("*"))), "dir": "gerbers"}

    # --- 3D top-down render ---
    png = bdir / "render_top.png"
    cmd = (f'kicad-cli pcb render --side top --background transparent '
           f'--zoom {ZOOM_TOP} --width 1600 --height 1200 --quality high '
           f'-o "{png}" "{pcb}"')
    rc, out, dt = run(cmd, stream=True)
    manifest["renders"]["top"] = {
        "file": png.name if png.exists() else None,
        "bytes": png.stat().st_size if png.exists() else 0,
        "seconds": round(dt, 1), "ok": rc == 0 and png.exists(),
    }
    if not (rc == 0 and png.exists()):
        log(f"ERROR: top render failed for {slug}")

    # --- Optional isometric render ---
    if render_iso and slug in ISO_SLUGS:
        iso = bdir / "render_iso.png"
        cmd = (f'kicad-cli pcb render --side top --background transparent '
               f'--zoom {ZOOM_ISO} --rotate -45,0,45 --width 1200 --height 1200 --quality high '
               f'-o "{iso}" "{pcb}"')
        rc, out, dt = run(cmd, stream=True)
        manifest["renders"]["iso"] = {
            "file": iso.name if iso.exists() else None,
            "bytes": iso.stat().st_size if iso.exists() else 0,
            "seconds": round(dt, 1), "ok": rc == 0 and iso.exists(),
        }

    (bdir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main():
    LOG_PATH.write_text("", encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "manifest.json"
    all_man = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"boards": {}}
    all_man["kicad_cli_version"] = run("kicad-cli --version")[1].strip()
    all_man["kicad_3dmodels"] = subprocess.run("du -sh /usr/share/kicad/3dmodels 2>/dev/null | cut -f1",
                                                shell=True, text=True, capture_output=True).stdout.strip()
    for slug, rel in BOARDS:
        if all_man["boards"].get(slug, {}).get("renders", {}).get("top", {}).get("ok") \
                and os.environ.get("FORCE") != "1":
            log(f"skip {slug} (already rendered; set FORCE=1 to redo)")
            continue
        log(f"=== {slug} ===")
        t0 = time.time()
        try:
            man = export_board(slug, rel)
            all_man["boards"][slug] = man
            manifest_path.write_text(json.dumps(all_man, indent=2), encoding="utf-8")
            log(f"done {slug} in {time.time() - t0:.1f}s")
        except Exception as e:  # keep going with remaining boards
            log(f"FAILED {slug}: {e}")

    # summary for quick local inspection
    summary = {slug: {"top_ok": m.get("renders", {}).get("top", {}).get("ok"),
                      "top_bytes": m.get("renders", {}).get("top", {}).get("bytes"),
                      "seconds": m.get("renders", {}).get("top", {}).get("seconds"),
                      "layers": len(m.get("layers", {})),
                      "stats": m.get("stats")}
               for slug, m in all_man["boards"].items()}
    pathlib.Path("/content/mcu_boards_summary.json").write_text(json.dumps(summary, indent=2))
    log("SUMMARY\n" + json.dumps(summary, indent=2))

    # remove previous tarball then pack (exclude nothing; outputs are small)
    tar_path = pathlib.Path("/content/mcu_boards.tar.gz")
    if tar_path.exists():
        tar_path.unlink()
    run(f'tar -czf "{tar_path}" -C /content mcu_boards')
    log(f"packed {tar_path} ({tar_path.stat().st_size} bytes)")
    run(f'du -sh "{OUT}"')
    log("DONE")


if __name__ == "__main__":
    main()
