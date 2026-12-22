# MCU KiCad Render Pipeline on Colab (CLI)

Deterministic 1:1-style MCU board artwork from open-source KiCad PCB sources using
**KiCad 10 `kicad-cli`** on a Google Colab CPU VM (`colab` CLI). No GPU training is
required for the CAD/3D render route; all geometry, pads, silkscreen, and components
come from the board file + official KiCad 3D libraries.

## Scripts

| Script | Purpose |
| --- | --- |
| `scripts/colab_mcu_kicad_setup.py` | Install KiCad 10 CLI + footprint/symbol/3D libraries via the KiCad PPA, clone `Hanqaqa/Easyduino`, render the ESP32 proof board. |
| `scripts/colab_mcu_kicad_batch.py` | Loop all 6 Easyduino boards: export per-layer SVGs, front composite SVG, Gerbers, transparent top-down 3D render, optional isometric render, and a manifest. |

## Runbook (verified on Colab, Ubuntu 24.04, 2 vCPU, 12 GB RAM)

```powershell
colab new -s mcu-kicad
colab upload -s mcu-kicad scripts/colab_mcu_kicad_setup.py /content/colab_mcu_kicad_setup.py
colab upload -s mcu-kicad scripts/colab_mcu_kicad_batch.py /content/colab_mcu_kicad_batch.py
colab exec -s mcu-kicad -f scripts/colab_mcu_kicad_setup.py --timeout 0
colab exec -s mcu-kicad -f scripts/colab_mcu_kicad_batch.py --timeout 0
colab download -s mcu-kicad /content/mcu_boards.tar.gz scratch/mcu_boards.tar.gz
colab stop -s mcu-kicad
```

### What the setup installs

```bash
add-apt-repository -y ppa:kicad/kicad-10.0-releases
apt-get install -y kicad kicad-footprints kicad-symbols kicad-templates kicad-packages3d
```

- `kicad` 10.0.9 (`kicad-cli`), `kicad-footprints`, `kicad-symbols`, `kicad-templates` (~160 MB installed),
  `kicad-packages3d` (~3.3 GB installed, 280 MB download).
- Easyduino shallow clone: ~636 MB including datasheets/gerbers/photos.

## Output layout (per board)

`/content/mcu_boards/<slug>/`:

- `render_top.png` — top-down 3D render, **RGBA transparent background**, quality `high`
  (requested 1600x1200; KiCad trims to 1568x1176 at zoom 1).
- `render_iso.png` — isometric render (`--rotate -45,0,45`) for selected boards.
- `layers/*.svg` — individual layer SVGs (`F.Cu`, `In1.Cu`, `In2.Cu`, `B.Cu`,
  `F.Silkscreen`, `B.Silkscreen`, `F.Mask`, `B.Mask`, `Edge.Cuts`, `F.Paste`, `B.Paste`),
  exported with `--exclude-drawing-sheet --page-size-mode 2` (board area only).
- `<slug>_front_composite.svg` — front composite (`F.Cu,In1.Cu,In2.Cu,F.Silkscreen,Edge.Cuts,F.Mask`).
- `gerbers/` — full Gerber set (32 files for ESP32) for 2D mask/silkscreen rasterization.
- `manifest.json` — board stats, Kicad version, file sizes, render timings.
- Top-level `/content/mcu_boards/manifest.json` and `mcu_boards_summary.json`.

### Board → catalog slug mapping

| Easyduino folder | Catalog slug |
| --- | --- |
| `Atmega328p Arduino Uno` | `arduino-uno` |
| `Atmega328p Arduino Nano` | `arduino-nano` |
| `ESP32` | `esp32-devkit` |
| `ESP32S3` | `esp32-s3-devkit` |
| `Raspberry Pi Pico 2040` | `pi-pico` |
| `STM32F103 Bluepill` | `stm32-bluepill` |

## Verified proof render (ESP32, Easyduino)

- Command: `kicad-cli pcb render --side top --width 1600 --height 1200 --quality high -o esp32_render_top.png Easyduino_ESP32.kicad_pcb`
- Render time: **185.1 s** on 2 vCPU (CPU renderer, no GPU needed).
- Output: 478,311 bytes, 1568x1176 RGBA PNG, transparent background.
- Board stats: 29 footprints, 372 track segments, 632 nets, 28 3D model references, all resolved
  against system KiCad 10 3D libraries.
- 11 layer SVGs + 32 Gerbers exported in ~90 s.

## Important caveats

- **Easyduino boards are open re-designs, not 1:1 originals.** 4-layer stackup, USB-C
  replacement, some substituted parts (e.g. CP2102 USB-UART instead of ATmega16U2 on UNO,
  different RP2040 flash/01005 parts). Render output must be labelled **CAD/3D render**
  (`referenceType: cad-3d` / `kicad-3d`), not a photo-identical match to the original.
- **Licensing:** Easyduino = CERN-OHL-P-2.0 (copy license with redistribution); KiCad official
  libraries = CC-BY-SA 4.0 with design exception (generated board files/renders exempt from
  share-alike); Espressif KiCad libs per repo.
- Only 6 MCU boards are covered by Easyduino. Coverage for the full MCU catalog needs additional
  board sources (see `docs/mcu-source-repos.md`) and/or vendor CAD imports
  (Eagle/Altium → KiCad).

## Next steps after batch proof

1. Inspect all 6 renders + composite SVGs; check 3D model coverage per board.
2. Optionally produce **Fritzing-style 2D layered SVG** by stacking the per-layer KiCad SVGs
   (copper + mask + silkscreen) or use the render as the transparent WebP source.
3. Add more KiCad MCU board sources (RP2040/RP2350, ESP32-C3/C6/S2, STM32 Nucleo/Black Pill,
   Arduino Mega/Leonardo/Micro, Teensy, MSP430, nRF, PIC) and repeat.
4. Align outputs to `public/hardware-photos/{slug}.webp` + `public/kicad-pack/hardware-assets.json`
   contract only after QA (never silently overwrite existing photo assets).
