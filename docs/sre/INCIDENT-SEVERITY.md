# Incident Severity Tiers & Response SLAs

Covers hardening item **0963**. Used by `INCIDENT-RESPONSE-RUNBOOK.md` and the
anomaly detector (`docs/observability/ANOMALY-DETECTION.md`).

## Definitions

| Tier | Definition | Examples |
|---|---|---|
| **SEV-1** | Data loss, silent corruption, or a manufacturing defect: wrong Gerber/Excellon/CPL/BOM output, a board that cannot be fabricated, or loss of a user's project. | Missing drill layer in the Gerber ZIP; BOM qty mismatch; autosave destroys a project; DRC passes a clearance violation that ships. |
| **SEV-2** | A core workflow is broken or blocked with no reasonable workaround: Studio will not load, save fails consistently, solver traps on valid input, export cannot complete. | WASM trap on every simulation; IndexedDB quota error blocking saves; PCB view blank on a supported browser. |
| **SEV-3** | Minor UX or a degraded but usable feature; a workaround exists. | Ruler misalignment, tooltip typo, slow but working autoroute, non-critical WebGL warning. |
| **SEV-4** | Cosmetic or documentation issue with no functional impact. | Broken link in docs, stale screenshot. |

When in doubt between two tiers, choose the more severe tier for anything that
can reach fabrication data.

## Response SLAs

| Tier | Acknowledge | Mitigate / rollback | User update cadence | Post-mortem |
|---|---|---|---|---|
| SEV-1 | 15 min | 4 h (or rollback) | Every 60 min | Mandatory, within 5 business days |
| SEV-2 | 1 h | 24 h | Every 4 h | Mandatory, within 5 business days |
| SEV-3 | 1 business day | Next release | On change | Optional |
| SEV-4 | 5 business days | Backlog | On change | Not required |

These are best-effort targets for a small team; the tier still dictates
priority.

## Escalation

1. Reporter opens a private security advisory for vulnerabilities, or an issue
   with the `severity:sev-1` / `severity:sev-2` label otherwise.
2. Incident commander is paged (currently the on-call maintainer).
3. Engineering lead, QA, and (for fabrication issues) a hardware/fabrication
   reviewer join for SEV-1.
4. Security advisories follow `SECURITY.md` and GitHub private advisories.

## Release blockers

Any open SEV-1 blocks a release. A SEV-2 blocks a release unless the release
readiness gate records an explicit, signed exception
(`docs/releases/RELEASE-READINESS-GATE.md`).
