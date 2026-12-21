# LTS & Deprecation Policy

Covers hardening item **0967**. Industrial teams need to pin a known-good
Studio version.

## Version model

Semantic versioning `MAJOR.MINOR.PATCH` (`package.json` is the source of truth;
`npm run version:check` verifies `public/sw.js` and `crates/sim-core/Cargo.toml`
match).

- **MAJOR** — breaking project schema, UI workflow removal, or changed
  manufacturing output semantics.
- **MINOR** — new features, backward-compatible schema additions, solver
  accuracy improvements (called out in release notes).
- **PATCH** — fixes, security, performance; no intentional behaviour change.

## Support windows

| Channel | Designation | Support |
|---|---|---|
| Latest release | Current | Full fixes |
| Previous minor | Maintenance | Security + critical data/fab fixes, 12 months |
| **LTS** (one per 12 months, every Q1) | Long-term | Security + critical fixes for **36 months** |
| Older | End of life | No fixes; upgrade advised |

- LTS versions are announced in the release notes and listed in
  `docs/support/VENDOR-SUPPORT-MATRIX.md`.
- A critical fabrication-safety fix is backported to every supported line.
- Environment requirements (Node for building, browser APIs) may change only in
  a MAJOR release.

## Deprecation process

1. Mark the feature/API/format deprecated in docs and UI, with the replacement.
2. Keep it working for at least **two MINOR releases or 6 months**, whichever
   is longer.
3. Remove it only in the next MAJOR, with a migration note.
4. Project formats: see `SCHEMA-COMPATIBILITY.md` (3-year read guarantee).

## Pinning guidance for industrial teams

- Pin a specific version and archive its release artifacts.
- Validate Gerber/drill output for your fab before switching versions.
- Keep project JSON exports with the release manifest.
- Subscribe to security advisories via `SECURITY.md`.
