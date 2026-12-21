# Project Schema Compatibility (3-Year Guarantee)

Covers hardening item **0968**.

- Migrations: `src/studio/project-schema.ts`
- Policy harness: `src/studio/observability-schema-compat.ts`
- Archived-fixture test: `tests/observability-schema-compatibility.test.ts`

## Guarantee

A project saved by any Schemarick Studio release remains **readable** by
releases published within **three years** of it. Reading never silently changes
electrical meaning: migrations are explicit and reported.

## Schema rules (as implemented)

1. Canonical project documents carry `schema: "schemarick/circuit"` and an
   integer `version`. A missing `version` is treated as legacy v1
   (`migrateProjectDocument`).
2. The local projects index records an optional `schemaVersion` per saved
   project (`PROJECT_SCHEMA_VERSION` in `projects.ts`); older index entries
   without it are still accepted.
3. Migrations run sequentially `vN -> vN+1`. A failure returns an actionable
   error instead of a half-loaded board.
4. Unknown future fields are preserved on round-trip
   (`serializeProjectDocument` / `roundTripProjectDocument`).
5. A document written by a newer app is rejected with an "update Schemarick"
   message, never partially parsed.
6. Prototype-polluting keys are stripped during migration.

## Migration contract

| Step | Behaviour |
|---|---|
| Detect version | Missing version = v1 (earliest). |
| Migrate | Pure functions, unit-tested per step (`MIGRATIONS`). |
| Validate | Plain object, instances array, integer version, known schema name. |
| Preserve | Unknown fields survive migrate -> serialize -> parse -> migrate. |
| Report | Migration result carries `fromVersion`, `toVersion`, `applied`. |

## Current schema history

| Version | Meaning |
|---|---|
| v1 | Legacy flat circuit: `code` string, no normalized `rot`/`scale`/`files`. |
| v2 | Current document: normalized instances, wire objects, `files` map. |

`LATEST_PROJECT_SCHEMA` is 2. Adding v3 requires a new migration, a new
archived fixture, and updating this table.

## Archived-fixture compatibility check

`checkArchivedProjectCompatibility(fixtures)` migrates every archived document
and round-trips it, reporting per-fixture version path, applied migrations,
preserved unknown fields, and failures. `isWithinSchemaSupportWindow(savedAt)`
encodes the exact three-year window, and `SCHEMA_SUPPORT_POLICY` is the
machine-readable policy.

The test archives documents from app 1.0.0, 2.1.0, and 3.5.2, including unknown
vendor fields, and asserts all of them open cleanly at the latest schema.

## Status

Implemented and verified: `node --experimental-strip-types --test
tests/observability-schema-compatibility.test.ts` passes 6/6. The guarantee
remains a policy commitment over future releases, but every historical schema
version is now exercised by the compatibility harness.
