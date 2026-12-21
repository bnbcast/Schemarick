# Release Artifact Archive

Covers hardening item **0986** (operational: the archive must actually be stored
outside the repo; this is the procedure and manifest spec).

## What must be archived per release

| Artifact | Why |
|---|---|
| Exact `dist/` build output (zip) | Reproduce what shipped |
| Source tag + commit SHA | Rebuild from source |
| WASM binary (`sim-core_bg.wasm`) and its hash | Solver used in production |
| Project schema spec / version | Open old projects |
| Test report (typecheck, unit, smoke, Rust) | Prove the gate passed |
| Signed SBOM (CycloneDX/SPDX) | Supply-chain evidence |
| Release manifest (see below) | Index of everything |
| Sample fab export + sign-off | Manufacturing evidence |
| Release notes | User record |

## Manifest

Use `docs/compliance/templates/release-manifest.schema.json`. Every artifact needs
`name`, `sha256`, and `bytes`; the manifest records check results and sign-offs.

## Storage layout

```text
archive/
  3.5.2/
    manifest.json
    dist-3.5.2.zip
    schemarick-sim-core-3.5.2.wasm
    sbom.cdx.json
    test-report.txt
    fab-sample.zip
    signoff.pdf
```

Two independent copies (primary + offline mirror) with checksums. Access is
read-only after publication; corrections create a new manifest revision.

## Integrity

- Verify with `sha256sum -c` (or PowerShell `Get-FileHash`) before restore.
- The manifest is itself hash-chained in the audit trail
  (`docs/compliance/AUDIT-TRAILS.md`).
- Tags are immutable: no force-push, no tag reuse.

## Restore procedure

1. Download `manifest.json` plus all artifacts.
2. Verify every SHA-256.
3. Serve `dist/` and run the smoke checklist.
4. If restoring for a rebuild, check out the source tag and compare the WASM hash.

## Status

No release archive exists in this repository (there are no release tags yet), so
the checkbox stays open until the first release is archived and verified.
