# ADR 0001: Local-First Static SPA Architecture

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

Users design circuits and PCBs that are often proprietary. Hosting user data
would create privacy, security, and compliance obligations (GDPR, export
control, air-gapped customers). The team is small and the app must run offline
on modest hardware.

## Decision

Schemarick Studio is a static single-page app with no backend. Projects live in
the browser (`localStorage`/IndexedDB), are processed locally, and leave the
device only through explicit user exports. The only optional network service is
a consent-gated error-tracking sink.

## Consequences

### Positive

- No server-side store to breach, no account system, no per-user hosting cost.
- Works air-gapped and on GitHub Pages.
- Deletion is simple and complete: clear site data.

### Negative / trade-offs

- No cloud sync or multi-device continuity without a future service.
- Browser storage can be evicted; users must export backups.
- No server-side telemetry unless the user opts in.
- Collaboration is limited to local/CRDT experiments.

### Follow-ups

- Document backup/export guidance (`docs/legal/DATA-PORTABILITY.md`).
- Keep the telemetry boundary strict (`docs/adr/0004`).

## Alternatives considered

| Alternative | Why not |
|---|---|
| SaaS backend with accounts | Privacy/compliance burden, unused by most users, contradicts offline-first |
| Desktop-only app | Loses easy sharing and cross-platform reach |
| Peer-to-peer sync only | Unreliable discovery/NAT, no persistence guarantees |
