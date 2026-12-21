# Trust & Status Page

Covers hardening item **0974** (conditional: required when hosting cloud
collaboration or shared services).

> **Status: draft, not published.** There is no hosted status page yet.

## Current service footprint

Schemarick Studio is a static, local-first web app. As of this document:

- No accounts, no cloud sync, no hosted collaboration service.
- No server-side storage of user projects.
- Optional telemetry is off by default and requires a configured sink.
- Hosting is GitHub Pages (or any static host); availability follows that host.

Because there are no shared services, the accurate status today is:

> **All Schemarick Studio services: operational (static app). No shared backend.**

## Status vocabulary

| Status | Meaning |
|---|---|
| Operational | Core app loads and works normally. |
| Degraded | Loads, but a major workflow (save/export/sim) is impaired. |
| Partial outage | Some users or some workflows fail. |
| Major outage | App cannot load or fabrication exports are unsafe/blocked. |
| Maintenance | Planned downtime announced in advance. |

## What a published status page must show

1. Current status per component: web app, simulation (WASM/JS), export,
   optional telemetry sink, customer-hosted deployment.
2. Active incidents with severity (`docs/sre/INCIDENT-SEVERITY.md`), start time,
   impact, and updates.
3. Incident history (90 days minimum) and post-mortem links (redacted).
4. Subscribe/notification method (RSS or e-mail) if a backend exists.
5. Uptime calculation method and the synthetic probe results when item 0993 is
   implemented.

## Trust page contents (when customers are enterprises)

- Security policy (`SECURITY.md`) and disclosure process.
- Data handling summary (`docs/legal/PRIVACY-POLICY.md`).
- Subprocessors list (static host, optional telemetry sink) with regions.
- Audit reports summary (`docs/compliance/AUDIT-PROGRAM.md`).
- Backup and DR summary (`docs/releases/RELEASE-ARCHIVE.md`,
  `docs/sre/DISASTER-RECOVERY-DRILL.md`).
- Contact and SLA terms (`docs/legal/TERMS-OF-SERVICE.md`).

## Why the checkbox stays open

"Publish an accurate page" requires a public URL and ongoing operational data.
The repository has neither, so this document is a specification only.
