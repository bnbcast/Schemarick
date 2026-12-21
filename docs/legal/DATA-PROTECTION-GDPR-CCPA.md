# Data Protection: GDPR & CCPA/CPRA Notes

Covers hardening item **0972** (local-first storage, data export, complete
deletion). See also `PRIVACY-POLICY.md`.

> Draft for engineering compliance; not legal advice.

## Roles

Schemarick Studio runs locally. The operator of any hosted instance is the
controller for standard web-server logs; the project itself does not receive
personal data unless a telemetry sink is configured by that operator.

## GDPR checklist

| Requirement | How it is met |
|---|---|
| Lawful basis | Local processing needs no transfer. Optional telemetry relies on explicit **consent** (Art. 6(1)(a)), withdrawable. |
| Data minimisation | No design content, no identity fields. Telemetry allowlist in `TELEMETRY-DATA-CATALOG.md`. |
| Storage limitation | No client-side telemetry storage. Local data is user-controlled; log ring is bounded and configurable. |
| Right of access / portability | User-initiated JSON/KiCad/Gerber/CSV exports (`DATA-PORTABILITY.md`). |
| Right to erasure | "Clear site data" removes localStorage/IndexedDB/service-worker caches. Telemetry is not stored locally. |
| Consent withdrawal | The telemetry settings panel persists the opt-out and applies it immediately (`setTelemetryConsent('denied')` disables forwarding). |
| Data protection by design | Local-first, opt-in telemetry, no accounts, no ads. |
| Processor agreements | Required only if an operator enables a telemetry sink (e.g. Sentry/OTel) — that operator must sign a DPA with the processor. |
| Breach notification | Security advisories via `SECURITY.md`; incident runbook `docs/sre/INCIDENT-RESPONSE-RUNBOOK.md`. |
| International transfers | None by default. A telemetry sink's region is the operator's choice. |

## CCPA/CPRA checklist

- **No sale or sharing** of personal information, no advertising.
- **No sensitive personal information** collected by the app.
- Right to know / delete / correct: satisfied by local export and "clear site
  data"; there is no server-side store to delete.
- **Notice at collection:** `PRIVACY-POLICY.md`.
- If an operator adds telemetry, that operator must provide a "Notice at
  Collection" and honor deletion requests for the sink's data.

## Data inventory

| Category | Where | Retention | Deletion |
|---|---|---|---|
| Projects/autosaves | Browser storage | Until user deletes | Clear site data |
| Diagnostic logs | Memory | Bounded ring (≤1000) | Reload page |
| Captures/photos | IndexedDB | Until user deletes | Clear site data |
| Telemetry | Sink (optional) | Set by sink operator | Sink operator request |
| Release/audit records | Repository archive | ≥10 years | N/A (no personal data) |

## Deletion verification

1. Open devtools → Application.
2. Delete IndexedDB `schemarick*`, localStorage keys `schemarick:*`, and Cache
   Storage / service worker.
3. Reload: no project should reappear, and the app must start fresh.
