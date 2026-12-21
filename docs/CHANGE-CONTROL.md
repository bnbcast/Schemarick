# Change Control for Safety-Critical Code

Covers hardening item **0994**: electrical math, DRC rules, Gerber/Excellon output.

## In scope

Any change to:

- `src/studio/industrial-engine.ts` (net classes, thermal, impedance, BOM risk, release gate)
- `crates/sim-core/src/**` solver math, `drc.rs`, `erc.rs`, `gerber*`, `excellon*`, `ipc356*`
- `src/studio/schematic.ts` export functions (`exportGerber`, `exportBomCsv`, `exportIpcD356`, …)
- `src/studio/pcb-export-helpers.ts`, `pcb-autoroute.ts`, `src/wasm/*` solver ABI
- BOM/CPL generation and any default clearance/net-class constant

## Required evidence in the PR

1. **Why** the change is needed and what electrical behaviour changes.
2. **Before/after** on a golden board (Gerber diff summary, DRC counts, BOM rows).
3. **Independent cross-check** where possible (KiCad/gerbv/datasheet calculation).
4. **Regression test** that fails before and passes after.
5. **Risk assessment** and whether a DRC waiver is needed.
6. **Sign-off** from a second reviewer; if unavailable, the PR states
   "self-reviewed, no independent reviewer" (tracked risk R-010).

## Review rules

- CODEOWNERS review is mandatory for `crates/sim-core`, `src/wasm`,
  `industrial-engine.ts`, `drc*`, and `.github/` (see `.github/CODEOWNERS`).
- A manufacturing-output change also needs a sample Gerber verified in an
  independent viewer before release.
- Never mix a refactor with a math change in one PR.

## Emergency changes

A SEV-1 fix may skip the full gate only with:
- incident link and severity,
- minimal diff,
- post-merge verification and a follow-up test within 5 business days,
- a post-mortem (`docs/sre/POSTMORTEM-PROCESS.md`).

## Records

PR description + `docs/compliance/templates/engineering-signoff.md` + release
manifest. Retained per `docs/compliance/AUDIT-TRAILS.md`.
