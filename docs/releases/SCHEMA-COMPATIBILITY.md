# Project Schema Compatibility (3-Year Guarantee)

Covers hardening item **0968**. This is the policy; the enforcement code is not
yet present (see Status).

## Guarantee

A project saved by any Schemarick Studio release will remain **readable** by
releases published within **three years** of it. Reading never silently changes
electrical meaning: migrations are explicit and logged.

## Schema rules

1. Every persisted project carries `schemaVersion` (integer) and `appVersion`.
2. Loaders run migrations sequentially `vN -> vN+1` and stop on failure with a
   user-visible error, never a half-loaded board.
3. Unknown future fields are preserved on round-trip (forward compatibility).
4. Removed fields are kept in a `legacy` map for at least 3 years.
5. A MAJOR version may change the schema, but must still provide a read path
   for projects younger than 3 years.
6. Round-trip test fixtures exist for every historical schema version.

## Migration contract

| Step | Behaviour |
|---|---|
| Detect version | Missing version = v1 (earliest). |
| Backup | Autosave/export JSON before migration. |
| Migrate | Pure functions, unit-tested per step. |
| Validate | Referential integrity, units, enum ranges. |
| Report | Migration log in the Support Bundle. |

## Status

The current project index stores opaque JSON (`schemarick:projects:v1`) without
a schema version, and there is no migration pipeline in the loaders yet. This
policy cannot be guaranteed until the project store and importers implement
version detection and sequential migrations. Those files
(`src/studio/projects.ts`, `src/studio/eda-interchange.ts`, Studio import
handlers) are outside this hardening task's file scope, so the checkbox stays
open.
