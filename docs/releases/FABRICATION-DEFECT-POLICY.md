# Fabrication Defect Policy (Top-Priority Blockers)

Covers hardening item **0982**. Reporting form: `.github/ISSUE_TEMPLATE/export_defect.yml`.

## Principle

A real-world fabrication defect is a **release blocker** until disproven or fixed. Wrong manufacturing data is worse than a missing feature: it costs boards, money, and trust.

## What counts

- Gerber layer missing, mirrored, offset, or wrong polarity/aperture
- Drill file missing holes, wrong tool sizes, or wrong units
- CPL rotation/offset wrong, missing or extra parts
- BOM wrong quantity/value/footprint/MPN
- Silkscreen or mask error that affects assembly
- Board outline or stack-up mismatch

## Triage (SEV-1 by default)

1. Ask the reporter to stop the order and share only the exported archive plus board dimensions (never the schematic unless they choose to).
2. Reproduce with the reported version/commit.
3. Determine: user error, export bug, DRC gap, or fab misinterpretation. Document the evidence.
4. If it is our bug: fix, add the case to the regression corpus, and block the release.
5. If it is user/fab error: explain with a minimal example, and still add a guard (warning, DRC rule, or doc) when reasonable.

## Labels

`sev-1`, `fab-defect`, `export`, `blocker`, `needs-repro`, `regression-corpus`.

## Regression corpus

Every confirmed defect adds a minimal, non-proprietary fixture (board dimensions + generated archive) under the test corpus so the same bug can never ship twice.

## Closing criteria

- Fix merged with a regression test, or
- Root cause proven external with the evidence recorded, and
- Reporter confirms the resolution.

## Release notes

Every fab defect fixed in a release is listed under "Manufacturing" with the affected layers, even if no user data is included.
