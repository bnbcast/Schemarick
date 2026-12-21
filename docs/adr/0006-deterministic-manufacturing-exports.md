# ADR 0006: Deterministic Manufacturing Exports with Audit Trails

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

A wrong Gerber, drill file, CPL, or BOM costs money and can produce a broken or unsafe board. Exports must be reproducible and reviewable.

## Decision

1. Export ordering, number formatting, and file naming are deterministic for the same input.
2. Every manufacturing artifact is hashable (SHA-256) and recorded in a release manifest.
3. DRC waivers and engineering sign-offs use the templates in `docs/compliance/`.
4. Audit events use an append-only JSONL hash chain (`IndustrialAuditLog`).
5. A confirmed fabrication defect is a release blocker (`docs/releases/FABRICATION-DEFECT-POLICY.md`).

## Consequences

### Positive

- Any fab package can be traced to a revision and verified independently.
- Reviews can compare diffs instead of eyeballing files.
- Regulated users get evidence for ISO 9001 / AS9100 / IEC 61508 audits.

### Negative / trade-offs

- Every export change needs golden tests and review.
- Hash/manifest bookkeeping adds release overhead.
- Audit records must be retained for years.

### Follow-ups

- Automate the traceability manifest (hardening item 0997 is still open).

## Alternatives considered

| Alternative | Why not |
|---|---|
| Best-effort exports | Unacceptable for manufacturing |
| Vendor-specific single-format output | Lock-in; standard Gerber/drill is portable |
