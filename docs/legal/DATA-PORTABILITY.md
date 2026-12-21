# Data Portability Commitment

Covers hardening item **0992**: users can always take their work out in open
formats.

## Commitment

Schemarick Studio will never trap user data. Every project can be exported in a
human-readable JSON format, and manufacturing data is available in standard
open formats. Exports are generated locally and are not gated behind a
subscription, account, or network connection.

## Export surfaces (verified in source)

| Format | Function / UI | Use |
|---|---|---|
| Project JSON | Studio File menu / save | Full round-trip archive |
| KiCad netlist (S-expression) | `exportKicadNetlist`, `exportKicadNetlistSExpr` | Interop with KiCad |
| Gerber RS-274X / X2 | `exportGerber` | Fabrication |
| Excellon drill | export pipeline | Fabrication |
| BOM CSV | `exportBomCsv`, `exportJlcpcbBomCsv` | Assembly |
| CPL CSV | `exportCplCsv` | Assembly placement |
| IPC-D-356 test netlist | `exportIpcD356` | Test fixtures |
| DXF outline | `exportDxfOutline` | Mechanical |
| STL board | `exportBoardStl` | 3D review |
| SPICE / LTspice netlist | `exportSpiceNetlist`, `exportLtspiceAsc` | Simulation interop |
| Wire cut list CSV | `exportWireCutListCsv` | Cable assembly |
| Interactive HTML BOM | `exportInteractiveHtmlBom` | Assembly aid |
| Etch mask SVG / drill legend | `exportEtchMaskSvg`, `exportDrillLegendSvg` | Documentation |
| Share link | `encodeShareCode` | Short, lossy sharing (not archival) |

## Import surfaces

JSON project import, KiCad, Fritzing and EDA interchange formats are handled by
`src/studio/eda-interchange.ts` and related modules.

## Guarantees and non-guarantees

- Exports are generated on-device and are deterministic for the same input.
- Project JSON is the archival format; share links are lossy and must not be
  used as backups.
- Format readers in other tools may not support every extension we emit; the
  Gerber/drill output targets standard RS-274X/Excellon.
- Data deletion is always possible via "clear site data" (no server copy).

See `docs/legal/DATA-RETENTION.md` for retention of local data.
