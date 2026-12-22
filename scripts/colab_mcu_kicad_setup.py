#!/usr/bin/env python3
"""Colab bootstrap for the MCU KiCad render pipeline.

Stages (idempotent, safe to rerun):
  1. Install KiCad 10 CLI + official footprint/symbol libraries from the KiCad PPA
  2. Clone Hanqaqa/Easyduino (6 KiCad 10 MCU dev boards)
  3. Export layered SVGs + Gerbers + 3D render of the Easyduino ESP32 board
  4. Pack outputs into /content/mcu_proof.tar.gz

Run in Colab:  colab exec -s mcu-kicad -f scripts/colab_mcu_kicad_setup.py --timeout 0
"""
import os
import pathlib
import shutil
import subprocess
import sys
import time

LOG_PATH = pathlib.Path("/content/mcu_setup.log")
OUT = pathlib.Path("/content/mcu_out")
EASYDUINO = pathlib.Path("/content/easyduino")
BOARD_SEL = os.environ.get("EASYDUINO_BOARD", "ESP32")
PPA = "ppa:kicad/kicad-10.0-releases"


def log(msg):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with LOG_PATH.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def run(cmd, check=True, timeout=None, cwd=None, env=None, stream=False):
    """Run a shell command; return (rc, output). Streams output when stream=True."""
    log("$ " + cmd)
    full_env = {**os.environ, **(env or {})}
    full_env.setdefault("DEBIAN_FRONTEND", "noninteractive")
    if stream:
        p = subprocess.Popen(
            cmd, shell=True, cwd=cwd, env=full_env, text=True,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=1,
        )
        chunks = []
        assert p.stdout is not None
        for line in p.stdout:
            chunks.append(line)
            with LOG_PATH.open("a", encoding="utf-8") as f:
                f.write(line)
            s = line.rstrip()
            if s and any(k in s for k in ("Get:", "Setting up", "Unpacking", "Fetched", "Err", "E:", "W:", "error", "Error", "fatal", "Cloning", "Updating files", "Receiving objects", "Resolving deltas")):
                print("  | " + s, flush=True)
        rc = p.wait()
        out = "".join(chunks)
    else:
        p = subprocess.run(cmd, shell=True, cwd=cwd, env=full_env, text=True,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout)
        rc = p.returncode
        out = p.stdout or ""
        with LOG_PATH.open("a", encoding="utf-8") as f:
            f.write(out)
        tail = "\n".join(out.splitlines()[-15:])
        if tail:
            log(tail)
    if check and rc != 0:
        raise RuntimeError(f"command failed (rc={rc}): {cmd}")
    return rc, out


def have(cmd):
    return shutil.which(cmd) is not None


def help_text(cmd):
    rc, out = run(cmd + " --help", check=False)
    return out if rc == 0 else ""


def stage_system_info():
    log("=== stage: system info ===")
    for c in ("cat /etc/os-release | head -3", "uname -a", "nproc", "free -h | head -2",
              "df -h /content | tail -1", f"{sys.executable} --version"):
        run(c, check=False)


def stage_install_kicad():
    log("=== stage: install KiCad 10 ===")
    if have("kicad-cli"):
        run("kicad-cli --version", check=False)
        return
    run("apt-get update -qq", stream=True)
    run("apt-get install -y -qq software-properties-common ca-certificates curl git xvfb libgl1-mesa-dri libegl1",
        stream=True)
    run(f"add-apt-repository -y {PPA}", check=False, stream=True)
    run("apt-get update -qq", stream=True)
    run("apt-cache policy kicad | head -6", check=False)
    run("apt-cache show kicad-footprints kicad-symbols kicad-packages3d kicad-templates 2>/dev/null | grep -E '^(Package|Version|Size|Installed-Size):' | head -20",
        check=False)
    run("apt-get install -y kicad kicad-footprints kicad-symbols kicad-templates kicad-packages3d", stream=True)
    if not have("kicad-cli"):
        # locate it if the package placed it outside PATH
        rc, out = run("find / -name kicad-cli -type f 2>/dev/null | head -5", check=False)
        log("find kicad-cli: " + out.strip())
        raise RuntimeError("kicad-cli not found after install")
    rc, out = run("kicad-cli --version", check=False)
    log("kicad-cli version: " + out.strip())
    rc, _ = run("ls -d /usr/share/kicad/* 2>/dev/null | head -20", check=False)


def stage_easyduino():
    log("=== stage: clone Easyduino ===")
    if not (EASYDUINO / ".git").exists():
        run(f"git clone --depth 1 https://github.com/Hanqaqa/Easyduino.git {EASYDUINO}", stream=True)
    else:
        log("Easyduino already cloned")
    rc, out = run(f"find {EASYDUINO} -name '*.kicad_pcb' -not -path '*/.git/*' | sort", check=False)
    log("boards:\n" + out)


def stage_export_layers():
    log("=== stage: export ESP32 layered SVGs + gerbers ===")
    board = next(EASYDUINO.rglob(f"*{BOARD_SEL}*.kicad_pcb"))
    # exact path for ESP32 is ESP32/Easyduino_ESP32.kicad_pcb
    if BOARD_SEL == "ESP32":
        board = EASYDUINO / "ESP32" / "Easyduino_ESP32.kicad_pcb"
    log(f"board: {board}")
    OUT.mkdir(parents=True, exist_ok=True)
    svg_help = help_text("kicad-cli pcb export svg")
    (OUT / "help_svg.txt").write_text(svg_help)
    log("svg export options:\n" + svg_help[:1200])
    common = ""
    if "--exclude-drawing-sheet" in svg_help:
        common += " --exclude-drawing-sheet"
    if "--page-size-mode" in svg_help:
        common += " --page-size-mode 2"
    elif "--fit-page-to-board" in svg_help:
        common += " --fit-page-to-board"
    layers = ["F.Cu", "In1.Cu", "In2.Cu", "B.Cu", "F.Silkscreen", "B.Silkscreen",
              "F.Mask", "B.Mask", "Edge.Cuts", "F.Paste", "B.Paste"]
    made = []
    for layer in layers:
        out_svg = OUT / f"esp32_{layer.replace('.', '_')}.svg"
        cmd = (f'kicad-cli pcb export svg --layers "{layer}"{common} '
               f'-o "{out_svg}" "{board}"')
        rc, out = run(cmd, check=False)
        if rc == 0 and out_svg.exists() and out_svg.stat().st_size > 200:
            made.append(f"{layer}: {out_svg.stat().st_size} bytes")
        else:
            log(f"layer {layer} export failed (rc={rc})")
    log("SVG layers made:\n" + "\n".join(made))

    # composite front view (best-effort)
    comp = OUT / "esp32_composite_front.svg"
    comp_layers = "F.Cu,In1.Cu,In2.Cu,F.Silkscreen,Edge.Cuts,F.Mask"
    run(f'kicad-cli pcb export svg --layers "{comp_layers}"{common} -o "{comp}" "{board}"',
        check=False)

    # Gerbers
    gdir = OUT / "esp32_gerbers"
    gdir.mkdir(exist_ok=True)
    rc, _ = run(f'kicad-cli pcb export gerbers -o "{gdir}" "{board}"', check=False)
    if rc != 0:
        run(f'kicad-cli pcb export gerber -o "{gdir}" "{board}"', check=False)
    log("gerber files: " + str(len(list(gdir.glob('*')))))

    # PDF (best effort)
    run(f'kicad-cli pcb export pdf -o "{OUT / "esp32_board.pdf"}" "{board}"', check=False)
    return board


def stage_render_3d(board):
    log("=== stage: 3D render (best effort; needs 3D models) ===")
    render_help = help_text("kicad-cli pcb render")
    (OUT / "help_render.txt").write_text(render_help)
    log("render options:\n" + render_help[:1500])
    png = OUT / "esp32_render_top.png"
    env = {"KICAD10_3DMODEL_DIR": "/usr/share/kicad/3dmodels",
           "KICAD9_3DMODEL_DIR": "/usr/share/kicad/3dmodels",
           "KICAD8_3DMODEL_DIR": "/usr/share/kicad/3dmodels"}
    arg_sets = [
        f'kicad-cli pcb render --side top --width 1600 --height 1200 --quality high -o "{png}" "{board}"',
        f'kicad-cli pcb render --side top --width 1600 --height 1200 -o "{png}" "{board}"',
        f'kicad-cli pcb render -o "{png}" "{board}"',
    ]
    for cmd in arg_sets:
        rc, out = run(cmd, check=False, env=env)
        if rc == 0 and png.exists():
            log(f"3D render OK: {png} ({png.stat().st_size} bytes)")
            return png
    log("3D render failed (3D libraries probably not installed yet)")
    return None


def stage_pack(board):
    log("=== stage: pack outputs ===")
    tar_path = pathlib.Path("/content/mcu_proof.tar.gz")
    src = OUT
    if tar_path.exists():
        tar_path.unlink()
    run(f'tar -czf "{tar_path}" -C /content mcu_out', check=False)
    if tar_path.exists():
        log(f"packed {tar_path} ({tar_path.stat().st_size} bytes)")
    run(f'ls -la "{OUT}"', check=False)
    run(f'du -sh {EASYDUINO} 2>/dev/null', check=False)


def main():
    LOG_PATH.write_text("", encoding="utf-8")
    stage_system_info()
    stage_install_kicad()
    stage_easyduino()
    board = stage_export_layers()
    stage_render_3d(board)
    stage_pack(board)
    log("DONE")


if __name__ == "__main__":
    main()
