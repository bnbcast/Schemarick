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

## Verification procedure

1. Export schematic JSON, board JSON, firmware binary, and BOM from the same commit.
2. Compute the four hashes with the canonicalization rules.
3. Export the fab package and record its hashes.
4. Fill the manifest and store it beside the archive (`RELEASE-ARCHIVE.md`).
5. A second person recomputes at least the Gerber and BOM hashes.

## Status

The export pipeline does not yet emit this manifest automatically, and no verified traceability package exists. The template above is the contract; the checkbox stays open until it is generated and verified for a real release.
