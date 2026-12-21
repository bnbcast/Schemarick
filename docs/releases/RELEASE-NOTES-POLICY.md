# Release Notes Policy

Covers hardening item **0969**. Current practice: `CHANGELOG.md` (Keep a
Changelog format).

## Required sections for every release

1. **Version & date** (semver, matching `package.json`).
2. **Highlights** — one short paragraph for users.
3. **Breaking changes** — removed/renamed APIs, UI flows, file formats, or
   behaviour changes. Each entry states what breaks and the migration path.
4. **Schema migrations** — project schema version change, whether old projects
   open automatically, and how to back up first.
5. **Solver & DRC accuracy updates** — any change to electrical math, solver
   convergence, DRC rules, or manufacturing output. State direction of change
   and whether results can differ from the previous version.
6. **Added / Changed / Fixed / Removed / Security**.
7. **Known issues** with workarounds and issue links.
8. **Verification** — test counts, typecheck status, and whether a sample fab
   export was reviewed.
9. **Upgrade notes** — backup/export JSON first, then upgrade.

## Rules

- Never publish a release note that claims a fix without a regression test or a
  linked issue.
- Security entries stay vague until the fix is available (coordinated
  disclosure).
- Solver/DRC changes are flagged even when they are "improvements": users may
  have to re-verify previous boards.
- Known issues are never silently dropped; carry them forward until closed.
- The version is single-sourced from `package.json` (`npm run version:check`).

## Template

```md
## [X.Y.Z] - YYYY-MM-DD

### Highlights

### Breaking changes
- ...

### Project schema
- Schema: vN -> vM; old projects are migrated on load. Export a JSON backup first.

### Solver / DRC / manufacturing accuracy
- ...

### Added / Changed / Fixed / Security

### Known issues
- ...

### Verification
- typecheck: pass, unit: N/N, smoke: pass, sample fab export: reviewed/not reviewed
```
