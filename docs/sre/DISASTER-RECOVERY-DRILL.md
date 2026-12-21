# Quarterly Disaster-Recovery Drill

Covers hardening item **0976** (operational: the drill itself must be executed
by the team; this runbook is the supporting deliverable).

## Scope

Verify three promises every quarter:

1. Backups of release artifacts, docs, and the project archive restore.
2. Rollback to the previous release works.
3. An offline archive of a project opens in the current build.

## Prerequisites

- Two independent copies of the release archive (see `docs/releases/RELEASE-ARCHIVE.md`).
- The previous two released builds available locally.
- At least three sample project JSON files (one old schema, one current, one large).
- A clean machine/VM without dev caches.

## Procedure (target: < 4 hours)

### A. Backup restore

1. Pick a random release from the archive manifest.
2. Restore the artifact, source tag, WASM binary, schema spec, and test report to
   a clean directory.
3. Verify SHA-256 checksums against the manifest.
4. Serve the restored `dist/` and confirm the app boots.

### B. Rollback

1. Deploy (locally preview) the current release.
2. Roll back to the previous release using the documented procedure.
3. Confirm the app boots and a project saved by the current release still opens
   (forward compatibility) or is rejected with a clear migration message.
4. Measure and record rollback time. Target: **< 5 minutes**.

### C. Offline archive reopening

1. Disconnect the network.
2. Open each sample project from a local file.
3. Run a simulation and export Gerber + BOM.
4. Confirm no network requests are required for core editing.

## Results record

Copy this template into `docs/sre/drills/YYYY-QN.md` after running:

```md
# DR Drill YYYY-QN
- Date / operator:
- Release restored (version, SHA, checksum OK?):
- Rollback time:
- Sample projects reopened (old/current/large):
- Export result:
- Issues found:
- Follow-up tasks (links):
```

## Pass criteria

All three scenarios succeed with no data loss. Any failed scenario becomes a
SEV-2 (or SEV-1 if a backup is unrecoverable) and blocks the next release until
fixed.

## Status

No drill has been executed in this repository yet; the checkbox stays open.
