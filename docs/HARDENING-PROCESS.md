# Hardening Backlog Execution Process

Covers hardening item **1000** (ongoing program; the checkbox stays open until every critical gate is green).

## Source of truth

`docs/HARDENING-1000.md` - 1,000 items across 20 domains. Checked only with evidence.

## Prioritization

| Priority | Criteria | Examples |
|---|---|---|
| **P0** | Can cause data loss, wrong fabrication output, security compromise, or total app failure | Export bugs, solver crashes, prototype pollution, XSS, corrupt autosave |
| **P1** | Blocks a core workflow or a release gate | Broken save, DRC false negative, missing release manifest |
| **P2** | Hardening, observability, docs, and polish | SLO docs, ADRs, issue templates, a11y improvements |

Within a priority, do items in numeric order unless an item is blocked.

## Waves

1. **Inventory** - mark every item `done` / `todo` / `blocked` with a reason.
2. **P0 wave** - fix, add regression tests, update the checkbox only with evidence.
3. **P1 wave** - same.
4. **P2 wave** - same.
5. **Gate review** - typecheck, unit, smoke, Rust, security, release readiness.
6. Repeat until the critical gates are green.

## Evidence rules

- A checked item must point to a file/line, command output, or a recorded operational result.
- A policy document counts for policy/governance items; it does **not** count for code or operational items that still need implementation/execution.
- Never check an item to inflate the count. Blocked items are listed with an exact reason.

## Blocked items

Reasons must be specific: missing dependency, file outside the current task scope, requires external party, requires production hosting, needs human sign-off, etc. Revisit blocked items each wave.

## Review

Every wave ends with `npm run typecheck` + `npm run test:unit` (+ Rust when touched) and a diff review of checked boxes against evidence.

## Current state

The checklist is the source of truth for counts. Domain 20 (observability, SRE,
compliance, release governance) was worked in the current pass: the code-backed
items (0954, 0956, 0961, 0962, 0966, 0968) ship with tests, and supporting
tooling for the remaining items was added (synthetic monitoring probe,
traceability manifest generator/verifier, retention controller). Operational,
conditional, and externally-signed items remain open with exact reasons in the
final report and their supporting documents in `docs/`.

Item **1000** (this ongoing program) stays unchecked until every critical
manufacturing and reliability gate is green. Each wave repeats the inventory,
P0 -> P1 -> P2, and gate-review steps above; no item is checked without the
evidence required by the evidence rules.
