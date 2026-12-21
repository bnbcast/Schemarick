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

`src/studio/release-archive.ts` implements that contract:

```ts
import { buildReleaseManifest, releaseManifestJson, parseReleaseManifest, verifyReleaseArchive } from './release-archive.ts';

const manifest = buildReleaseManifest({
  version: '3.5.2', gitTag: 'v3.5.2', gitCommit: 'abc1234',
  builtAt: new Date().toISOString(), nodeVersion: process.version,
  artifacts: [{ name: 'dist-3.5.2.zip', content: distZip }, { name: 'sim-core.wasm', content: wasm }],
  checks: { typecheck: 'pass', unitTests: 'pass', smokeTests: 'pass', rustTests: 'pass', securityScan: 'pass' },
  signOff: { engineering: { ... }, qa: { ... }, security: { ... }, fabrication: { ... } }
});
const json = releaseManifestJson(manifest);          // archive/3.5.2/manifest.json
const check = verifyReleaseArchive(manifest, restoredFiles); // after a restore
```

`buildReleaseManifest()` hashes every artifact, refuses duplicates/unsafe paths
and missing required kinds (`dist`, `wasm`, `schema`, `test-report`), and
validates the metadata. `verifyReleaseArchive()` recomputes the hashes from the
restored files and reports missing, tampered, or unlisted files plus rejected
sign-offs and a failing Rust gate
(`tests/release-archive.test.ts`).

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

The manifest builder, validator, and archive verifier are implemented and
tested (`tests/release-archive.test.ts`). No release archive exists in this
repository yet (there are no release tags with archived artifacts), so the
checkbox stays open until the first release is archived with a manifest and
restored/verified.
