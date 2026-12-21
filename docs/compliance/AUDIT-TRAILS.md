# Audit Trails for Regulated Workflows

Covers hardening item **0971**. Targets ISO 9001 / AS9100 / IEC 61508-friendly
record keeping for engineering releases, DRC waivers, and sign-offs.

## Principles

1. **Append-only** records; corrections are new entries, never edits.
2. **Tamper-evident** via a hash chain (JSONL: each line carries `prevHash` and
   `hash`).
3. **Traceable** to a person, tool version, and input artifact.
4. **Retained** for at least the product's support life (see retention below).

## Existing implementation

- `IndustrialAuditLog` (`src/studio/industrial-engine.ts`) records
  `{ ts, level, subsystem, event, meta, prevHash, hash }`, caps retained entries,
  and `verifyChain()` reports `{ valid, brokenIndex }`.
- The Industrial Console exports the audit log as JSONL and the sign-off as
  Markdown.

## Required records per release

| Record | Template | Stored with |
|---|---|---|
| Release manifest (version, tag, SHA-256 of every artifact) | `templates/release-manifest.schema.json` | Release archive |
| DRC waiver (rule, ref/area, justification, approver) | `templates/drc-waiver.md` | Release archive |
| Engineering sign-off (ERC/DRC/export/fab sample) | `templates/engineering-signoff.md` | Release archive |
| Audit event stream (JSONL hash chain) | `templates/audit-event.example.jsonl` | Release archive |
| Post-mortems and corrective actions | `docs/sre/POSTMORTEM-TEMPLATE.md` | Internal tracker |
| Dependency/license review | `docs/sre/DEPENDENCY-REVIEW.md` | `docs/sre/reviews/` |

## Hash-chain verification

```text
entry.hash = SHA-256(prevHash | ts | level | subsystem | event | canonical(meta))
```

Any modification of an earlier line breaks verification at that index. A broken
chain invalidates the release record until the cause is documented.

## Roles

- **Author** produces the artifact and signs.
- **Reviewer** independently re-runs the checks and signs.
- **Approver** accepts residual risk (waivers, release).

For a single-maintainer team the same person may hold multiple roles, but the
record must state that explicitly ("self-reviewed, no independent reviewer
available"). This is a known bus-factor risk in `docs/risk/RISK-REGISTER.md`.

## Retention

Release manifests, waivers, sign-offs, and audit streams: **at least 10 years**
after the last shipment supported by that release, or longer if a customer
contract requires it. Post-mortems: at least 3 years.
