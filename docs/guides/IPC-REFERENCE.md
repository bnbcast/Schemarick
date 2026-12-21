# IPC & Standards Reference

Covers part of hardening item **0987**. A quick orientation, not a substitute for
the standards themselves: IPC documents are copyrighted and must be purchased
from IPC (ipc.org). IEC/ISO documents likewise.

## Core standards

| Standard | Scope | How Schemarick relates |
|---|---|---|
| **IPC-2221** | Generic PCB design (clearance, conductors, holes) | Net classes, clearance rules, trace width warnings |
| **IPC-2222** | Rigid organic PCBs | Stack-up/thickness assumptions |
| **IPC-2141** | Controlled-impedance design | Microstrip/differential-pair calculator (`industrial-engine.ts`) |
| **IPC-2152** | Current-carrying capacity | Trace-width vs current guidance |
| **IPC-7351** | Land patterns / footprints | Library footprints and pad geometry |
| **IPC-6012** | Qualification of rigid PCBs | Fab notes and acceptance criteria |
| **IPC-A-610** | Acceptability of electronic assemblies | Assembly notes, polarity, silkscreen clarity |
| **J-STD-001** | Soldering requirements | Assembly documentation |
| **IPC-D-356** | Bare-board netlist/test data | `exportIpcD356()` |
| **IPC-2581** | Manufacturing data transfer | Future interop (Gerber is the current output) |
| **IEC 60664** | Insulation coordination (creepage/clearance) | Safety creepage must be checked manually |
| **IPC-1601** | Handling/storage of boards | Documentation only |

## Key concepts

- **Creepage** = shortest path along the surface between conductors.
  **Clearance** = shortest path through air. Both depend on voltage, pollution
  degree, altitude, coating, and material group.
- **Annular ring** = (pad diameter − hole diameter) / 2.
- **Aspect ratio** = board thickness / drill diameter (fab capability limit).
- **Impedance** depends on trace width, dielectric height, Er, copper thickness,
  and solder mask loading.
- **Current capacity** is set by copper cross-section and allowed temperature
  rise (IPC-2152 replaced the older charts).

## How to verify

1. Read the exact standard table for your product category, voltage, and
   pollution degree.
2. Measure from the final Gerber, not from the schematic.
3. Record waivers with a standard clause (`docs/compliance/templates/drc-waiver.md`).
4. Have a second person review safety-critical spacing.

## Disclaimer

Schemarick's DRC/ERC implement a subset of these ideas. Passing them does not
certify IPC compliance. Always verify with the official standard and, for safety
critical designs, a qualified engineer.
