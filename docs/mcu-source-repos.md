# MCU Board KiCad Source Inventory

Verified 2026-12-22 via GitHub/GitLab APIs and git tree inspection. Scope: microcontroller
dev boards first (Arduino/AVR, ESP8266/ESP32, RP2040/RP2350, STM32, PIC, nRF, …).

## Board design sources (contain `.kicad_pcb`)

| Repo | Boards | Format | License | Notes |
| --- | ---: | --- | --- | --- |
| [Hanqaqa/Easyduino](https://github.com/Hanqaqa/Easyduino) | 6 | KiCad 10 | CERN-OHL-P-2.0 | Uno, Nano, ESP32, ESP32-S3, RP2040 Pico, STM32F103 Blue Pill. Open re-designs, 4-layer, some part substitutions — **not 1:1 originals**. Includes ProductionFiles (gerbers/STEP/PDF/CPL). |
| [vul-os/sirboard](https://github.com/vul-os/sirboard) | 107 | KiCad | Apache-2.0 | Breakouts, interfaces, SirMicro/SirIoT MCU boards (ESP32/ESP8266/SIM). |
| [pcbreflux/espressif](https://github.com/pcbreflux/espressif) | 18 | KiCad | GPL-3.0 | ESP32 adapter / monitor / e-paper boards (not standard DevKit clones). |
| [Envious-Data/EnvOpenPico](https://github.com/Envious-Data/EnvOpenPico) | 5 | KiCad | GPL-3.0 | RP2040 + RP2350 board family. |
| [CIRCUITSTATE/Mitayi-Pico-D1](https://github.com/CIRCUITSTATE/Mitayi-Pico-D1) | 8 (revisions) | KiCad | MIT | RP2040 dev board. |
| [PinguinoIDE/pinguino-cad](https://github.com/PinguinoIDE/pinguino-cad) | 5 (+5 Eagle) | KiCad + Eagle | GPL-2.0 | PIC (Pinguino) boards. |
| [OLIMEX/ESP32-DevKit-LiPo](https://github.com/OLIMEX/ESP32-DevKit-LiPo) | 1 | KiCad | Apache-2.0 | OSHW ESP32 DevKit-style board, pin-to-pin. |
| [punkfab/pcb-corpus](https://github.com/punkfab/pcb-corpus) | 235 (+ unrouted copies) | KiCad | varies per board | Corpus of real open-hardware KiCad boards; audit each source license. |

## Official KiCad libraries (component data + 3D, no boards)

- [kicad-footprints](https://gitlab.com/kicad/libraries/kicad-footprints) — footprints/pads.
- [kicad-symbols](https://gitlab.com/kicad/libraries/kicad-symbols) — symbols/pin names.
- [kicad-packages3D](https://gitlab.com/kicad/libraries/kicad-packages3D) — STEP/WRL 3D models.

License (verified from `LICENSE.md` on footprints + symbols): **CC-BY-SA 4.0 with design exception** —
designs and generated files that use the library are exempt from share-alike.

- [espressif/kicad-libraries](https://github.com/espressif/kicad-libraries) — KiCad symbols, footprints,
  and 3D for Espressif SoCs, modules, and DevKits.

## Fritzing libraries (style / asset donors, no board geometry)

- [fritzing/fritzing-parts](https://github.com/fritzing/fritzing-parts) — 2,569 `.fzp`, 9,192 SVGs; flat vector
  illustrations (e.g. `Arduino_Leonardo_Rev3_breadboard.svg`: 102 KB, 108 paths, 58 text labels, 0 gradients).
- [adafruit/Fritzing-Library](https://github.com/adafruit/Fritzing-Library) — 1,072 `.fzpz` (Adafruit boards/modules).
- License: **CC BY-SA 3.0** (attribution + share-alike).

## Official vendor sources checked

- `arduino/Arduino` — IDE repo only, no board design files.
- `espressif/esp-dev-kits` — docs, PDF schematics, firmware; **no** `.kicad_pcb` / PCB source files.
- `microbit-foundation/microbit-v2-hardware` — PDF schematic + BOM only.

## Easyduino sample facts (ESP32 board)

- `.kicad_pcb` header: `(version 20260206)`, `(generator_version "10.0")` → KiCad 10 format.
- 29 footprints, 372 track segments, 632 nets, 28 3D model references under `${KICAD10_3DMODEL_DIR}`.
- Board file is ~709 KB.

## Gaps to source next (MCU-first)

- **Arduino**: Mega 2560, Leonardo, Micro, Due, Nano Every, Uno R4, MKR, Nano 33 series
  (official files are older Eagle designs or unpublished).
- **ESP**: ESP8266 NodeMCU / Wemos D1 mini / ESP-01, ESP32-C3/C6/S2/H2 DevKits, ESP32-CAM.
- **RP2040/RP2350**: Pico W, Pico 2, Pico 2 W.
- **STM32**: Black Pill, Nucleo-64/144, Discovery.
- **Other**: Teensy (layout not public), MSP430 LaunchPad, nRF52840, CH32, Seeed XIAO,
  Adafruit Feather/ItsyBitsy/Metro/QT Py (Eagle sources), SparkFun (Eagle sources).

## Next actions

1. Install KiCad 10 CLI (`kicad-cli`) locally or on a Linux box (not installed on this Windows machine yet).
2. Clone Easyduino + point `KICAD10_3DMODEL_DIR` at `kicad-packages3D` (or reuse `public/kicad-pack/models-manifest.json`).
3. Build renderer proof-of-concept on one Easyduino board, compare with `public/exampleIwantedfor.png`.
