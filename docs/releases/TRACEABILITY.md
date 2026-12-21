# Export Traceability: Schematic → PCB → Firmware → BOM

Covers hardening item **0997**. Defines the traceability links a release package must carry.

## Chain

```text
schematic revision (sha256 of canonical schematic JSON)
   -> PCB revision (sha256 of canonical board JSON + stack-up)
       -> firmware hash (sha256 of the built sketch/ELF, or "none")
           -> BOM hash (sha256 of canonical BOM rows)
```

Each link is stored with the artifact so any fab package can be traced back to the exact design inputs and forward to the assembled board.

## Canonicalization

- JSON keys sorted, numbers normalized (no `-0`, fixed precision), line endings LF.
- BOM hash covers `refdes, part slug, quantity, footprint` in sorted order (not price or supplier).
- Firmware hash covers the built binary, not the source; also record the source commit.

## Manifest template

```json
{
  "schema": "schemarick.traceability/v1",
  "version": "3.5.2",
  "gitCommit": "<7-40 hex>",
  "schematicRevision": "<sha256>",
  "pcbRevision": "<sha256>",
  "firmwareHash": "<sha256 or none>",
  "bomHash": "<sha256>",
  "gerberZipSha256": "<sha256>",
  "drillSha256": "<sha256>",
  "cplSha256": "<sha256>",
  "createdAt": "ISO-8601",
  "verifiedBy": "<name>",
  "notes": ""
}
```

## Generator and verifier (implemented)

`src/studio/observability-traceability.ts` builds and checks the manifest:

```ts
import {
  buildTraceabilityManifest, traceabilityManifestJson,
  parseTraceabilityManifest, verifyTraceabilityManifest
} from './observability-traceability.ts';

const manifest = buildTraceabilityManifest({
  version: '3.5.2',
  gitCommit: 'abc1234',
  schematic: schematicJson,        // parsed JSON or raw JSON text
  pcb: boardJson,                  // board JSON including stack-up
  firmware: firmwareBytes ?? null,  // null => "none"
  bom: [{ refdes: 'R1', slug: 'r-1k', quantity: 1, footprint: '0603' }],
  gerberZip, drill, cpl,            // optional artifact bytes
  createdAt: new Date().toISOString(),
  verifiedBy: 'qa-engineer'
});

const json = traceabilityManifestJson(manifest); // write traceability.json beside the package
const parsed = parseTraceabilityManifest(json);
const check = verifyTraceabilityManifest(manifest, { schematic: schematicJson, pcb: boardJson, firmware: firmwareBytes, bom });
```

Hash rules match the canonicalization section: design values are hashed as
canonical JSON (raw JSON strings are parsed first), BOM rows are normalized and
sorted by refdes then slug (no price/supplier), and firmware is either a SHA-256
of the built bytes or `"none"`. Verification recomputes every link from the
actual artifacts and reports mismatches, missing artifacts, and unexpected
optional artifacts.

## Verification procedure

1. Export schematic JSON, board JSON, firmware binary, and BOM from the same commit.
2. Compute the four hashes with the canonicalization rules.
3. Export the fab package and record its hashes.
4. Fill the manifest and store it beside the archive (`RELEASE-ARCHIVE.md`).
5. A second person recomputes at least the Gerber and BOM hashes.

## Status

The code half is complete: the generator and verifier are implemented and
tested (`tests/observability-traceability.test.ts`), and
`buildManufacturingPackage()` in `src/studio/export-package.ts` accepts a
`traceability` input: it adds a validated `traceability.json` to the release ZIP
and to the package manifest's file list, and returns the manifest on the result
(`tests/domain9-package.test.ts`, test "0997"). Producing and archiving a real
tagged release remains operational work tracked by `RELEASE-ARCHIVE.md` (0986)
and the Go/No-Go review (0999).
