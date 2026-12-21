# ADR 0004: Privacy-First, Opt-In Telemetry

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

Observability is useful for fixing crashes, but Schemarick handles proprietary
hardware designs. Collecting too much would be unacceptable, and collecting
anything without consent would violate the local-first promise.

## Decision

Telemetry is **opt-in** and consent-gated:

1. Default consent is `denied`.
2. A transport must be explicitly registered (`setErrorTrackingSink`).
3. Forwarding is disabled when offline.
4. Payloads are built only by `buildTelemetryPayload()` and scrubbed by
   `scrubTelemetryPayload()`; design content, net names, MPNs, BOMs, and source
   code are prohibited.
5. No queueing or retry while disabled; no hidden storage.

## Consequences

### Positive

- Privacy by design, easy GDPR/CCPA story, trust with industrial users.
- Support bundles are user-initiated and can be redacted.

### Negative / trade-offs

- Sparse production data; SLOs may rely on user-reported bundles.
- Less rich debugging than a full RUM/Sentry rollout.
- Requires a UI toggle for real consent (delivered as
  `TelemetrySettingsPanel.tsx`, item 0956).

### Follow-ups

- Keep the data catalog in sync with every payload change.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Opt-out telemetry | Violates local-first expectations for proprietary designs |
| Anonymous aggregate only | Still needs consent and a backend |
| No telemetry at all | Loses crash visibility entirely |
