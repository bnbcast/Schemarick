# Migration Guides

Covers hardening item **0984**. Apply this template whenever a MAJOR version or project schema changes.

## Template

```md
# Migrating from vX to vY

## Who is affected
- Projects saved by vX, custom share links, exported netlists.

## Before you start
1. Export every project as JSON (File -> Save/Export) and keep a copy.
2. Note the version: `package.json` or Help/About.

## What changed
- Schema: vX.N -> vY.M
- UI: ...
- Manufacturing output: ...

## Automatic migration
Opening an old project migrates it in memory. A backup is written to
`schemarick:projects:backup` before the first write.

## Manual steps (only if automatic migration fails)
1. Unzip/rename the JSON backup.
2. Replace `"schemaVersion": N` with `M` only if you understand the diff.
3. Open and check ERC/DRC and the netlist before exporting Gerber.

## Rollback
Old versions are archived; reinstall vX and restore the JSON backup. Note that
a project saved by vY may not open in vX (forward incompatibility).

## Verification checklist
- [ ] All projects open.
- [ ] ERC/DRC results are unchanged or explained.
- [ ] BOM quantities unchanged.
- [ ] Gerber layers count unchanged.

## FAQ
- Q: My project is empty after opening. A: restore the backup; report the file.
```

## Rules

- Every schema change ships with a migration test fixture (old JSON -> expected new JSON).
- Migration never silently drops unknown fields.
- A migration guide is required before a MAJOR release, not after.
- The share-link format is versioned separately; old links should decode or fail with a clear message.

## Current status

No MAJOR migration guide is published yet because the project schema is not versioned (see `SCHEMA-COMPATIBILITY.md`). The first schema migration must create one using this template.
