# Vendor & Platform Support Matrix

Covers hardening item **0991**. Updated with each release; entries without a check are targets, not verified results.

## Browsers

| Browser | Min version | Tier | Verified |
|---|---|---|---|
| Chrome / Edge (Chromium) | current | 1 - primary | manual each release |
| Firefox | current ESR | 1 - primary | manual each release |
| Safari (macOS/iOS) | 17+ | 2 - supported | best effort |
| Opera / Brave / Vivaldi | current | 2 - supported | inherits Chromium |
| Other Chromium | current | 3 - best effort | no |
| IE / legacy Edge | - | unsupported | no |

Tier 1 = blocks release if broken. Tier 2 = bug accepted with workaround. Tier 3 =
no guarantee. WebSerial is Chromium-only; WebGPU depends on the browser.

## Operating systems

| OS | Build | Use | Verified |
|---|---|---|---|
| Windows 10/11 | supported | dev + use | dev environment (this repo) |
| macOS 13+ | supported | dev + use | best effort |
| Ubuntu LTS | supported | dev + use | CI (`ubuntu-latest`) |
| iOS / iPadOS 17+ | supported | use | best effort |
| Android Chrome | supported | use | best effort |
| WSL2 | supported | dev | best effort |

Node 22+ is required for development on any OS.

## Fab houses

| Fab | Support | Notes |
|---|---|---|
| Generic RS-274X/Excellon | full | Any fab that accepts standard Gerber + drill |
| JLCPCB | full | Dedicated BOM/CPL exports (`exportJlcpcbBomCsv`) |
| PCBWay / OSH Park / Aisler | full | Use the generic Gerber ZIP + drill |
| Assembly (any) | best effort | Always verify rotation/offset in their viewer |

Always confirm the fab's current capability (min trace/space, drill, annular ring,
stack-up) before ordering.

## Hardware interfaces

| Interface | Support |
|---|---|
| WebSerial (Chromium) | supported where the browser offers it |
| USB/serial via bridge | documented in hardware panel |
| Bluetooth | not supported |

## How entries get verified

A browser/OS entry is verified when the release checklist ran on it and recorded the result (`docs/releases/QUALITY-KPIS.md`). Since there is no automated browser matrix yet, unverified entries are labeled as targets.
