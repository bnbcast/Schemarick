# ADR 0007: Release Governance — LTS, Schema Compatibility, Readiness Gate

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

Industrial teams pin versions for years. A surprise breaking change or a project that no longer opens can halt production. A small open-source team must still define clear promises.

## Decision

Adopt a written governance model:

- **Semantic versioning** with `package.json` as the single source of truth.
- **LTS** roughly annually, supported for **36 months**; previous minor for 12 months (`docs/releases/LTS-POLICY.md`).
- **Project schema read compatibility for at least 3 years**, with sequential migrations and preserved unknown fields (`docs/releases/SCHEMA-COMPATIBILITY.md`).
- **Release readiness gate**: green CI, zero open SEV-1, signed SBOM, verified sample fab export, archived artifacts (`docs/releases/RELEASE-READINESS-GATE.md`).
- **Go/No-Go review** with Engineering, QA, Security, and Fabrication sign-off for major releases.
- **Transparent release notes** calling out breaking changes, schema migrations, solver/DRC accuracy changes, and known issues.

## Consequences

### Positive

- Customers can plan upgrades and audits.
- Releases are reproducible and evidence-backed.
- Bad releases are blocked before they reach fabrication.

### Negative / trade-offs

- More process per release and long backport obligations.
- Documentation and archive maintenance.
- Some promises (schema compatibility) are not yet implemented in code.

### Follow-ups

- Implement schema versioning and migrations (item 0968 is open).
- Staff independent reviewers to reduce bus factor (risk R-001/R-010).

## Alternatives considered

| Alternative | Why not |
|---|---|
| Rolling releases only | No stability promise for industrial users |
| No formal gate | Fast but unacceptable manufacturing risk |
