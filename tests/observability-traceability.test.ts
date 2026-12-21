import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACEABILITY_SCHEMA,
  buildTraceabilityManifest,
  hashArtifact,
  hashBomRows,
  hashCanonical,
  hashDesignValue,
  normalizeBomRows,
  parseTraceabilityManifest,
  summarizeTraceability,
  traceabilityChain,
  traceabilityManifestJson,
  verifyTraceabilityManifest,
  type TraceabilityInput
} from '../src/studio/observability-traceability.ts';

const input: TraceabilityInput = {
  version: '3.5.2',
  gitCommit: 'abc1234',
  schematic: { instances: [{ k: 'R1', slug: 'r-1k' }], wires: [] },
  pcb: { outline: [[0, 0], [10, 0]], stackup: { layers: 2 } },
  firmware: 'firmware-binary',
  bom: [
    { refdes: 'R1', slug: 'r-1k', quantity: 1, footprint: '0603' },
    { refdes: 'C1', slug: 'c-100n', quantity: 2, footprint: '0402' }
  ],
  gerberZip: 'zip-bytes',
  drill: 'drill-bytes',
  cpl: 'cpl-bytes',
  createdAt: '2026-12-21T00:00:00.000Z',
  verifiedBy: 'qa-engineer'
};

test('SHA-256 helpers match known values and canonicalize design JSON', () => {
  assert.equal(hashArtifact('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(hashCanonical({ b: 2, a: 1 }), hashArtifact('{"a":1,"b":2}'));
  assert.equal(hashDesignValue('{"b":2,"a":1}'), hashCanonical({ a: 1, b: 2 }));
  assert.equal(hashDesignValue('not json'), hashArtifact('not json'));
});

test('manifest hashes are deterministic regardless of object key and BOM row order', () => {
  const first = buildTraceabilityManifest(input);
  const second = buildTraceabilityManifest({
    ...input,
    schematic: { wires: [], instances: [{ slug: 'r-1k', k: 'R1' }] },
    bom: [...input.bom].reverse()
  });
  assert.equal(first.schema, TRACEABILITY_SCHEMA);
  assert.equal(first.schematicRevision, second.schematicRevision);
  assert.equal(first.bomHash, second.bomHash);
  assert.equal(first.pcbRevision, second.pcbRevision);
  assert.match(first.schematicRevision, /^[0-9a-f]{64}$/);
  assert.equal(first.firmwareHash, hashArtifact('firmware-binary'));
  assert.equal(first.gerberZipSha256, hashArtifact('zip-bytes'));
});

test('a design without firmware records "none"', () => {
  const manifest = buildTraceabilityManifest({ ...input, firmware: null });
  assert.equal(manifest.firmwareHash, 'none');
});

test('invalid manifest inputs are rejected with actionable errors', () => {
  assert.throws(() => buildTraceabilityManifest({ ...input, version: ' ' }), /version is required/);
  assert.throws(() => buildTraceabilityManifest({ ...input, gitCommit: 'not-hex' }), /gitCommit/);
  assert.throws(() => buildTraceabilityManifest({ ...input, createdAt: '2026-12-21 00:00' }), /createdAt/);
  assert.throws(() => buildTraceabilityManifest({ ...input, verifiedBy: '' }), /verifiedBy/);
  assert.throws(() => buildTraceabilityManifest({ ...input, bom: [{ refdes: 'R1', slug: 'r', quantity: 0, footprint: 'f' }] }), /quantity/);
  assert.throws(() => buildTraceabilityManifest({ ...input, bom: [{ refdes: '', slug: 'r', quantity: 1, footprint: 'f' }] }), /refdes/);
});

test('BOM rows normalize and sort by refdes then slug', () => {
  const rows = normalizeBomRows([
    { refdes: 'R2', slug: 'r-2k', quantity: 1, footprint: '0603' },
    { refdes: 'R1', slug: 'r-1k', quantity: 1, footprint: '0603' },
    { refdes: 'R1', slug: 'r-0k', quantity: 1, footprint: '0603' }
  ]);
  assert.deepEqual(rows.map((row) => `${row.refdes}:${row.slug}`), ['R1:r-0k', 'R1:r-1k', 'R2:r-2k']);
  assert.equal(hashBomRows(rows), hashBomRows([...rows].reverse()));
});

test('manifest JSON round-trips through the parser', () => {
  const manifest = buildTraceabilityManifest(input);
  const json = traceabilityManifestJson(manifest);
  assert.match(json, /\n$/);
  const parsed = parseTraceabilityManifest(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.manifest, manifest);

  assert.equal(parseTraceabilityManifest('{').ok, false);
  assert.equal(parseTraceabilityManifest(JSON.stringify({ ...manifest, schema: 'other/v1' })).ok, false);
  assert.equal(parseTraceabilityManifest(JSON.stringify({ ...manifest, bomHash: 'xyz' })).ok, false);
  assert.equal(parseTraceabilityManifest(JSON.stringify({ ...manifest, firmwareHash: 'nope' })).ok, false);
});

test('verification accepts matching artifacts and rejects tampering', () => {
  const manifest = buildTraceabilityManifest(input);
  const artifacts = {
    schematic: input.schematic,
    pcb: input.pcb,
    firmware: input.firmware ?? null,
    bom: input.bom,
    ...(input.gerberZip !== undefined ? { gerberZip: input.gerberZip } : {}),
    ...(input.drill !== undefined ? { drill: input.drill } : {}),
    ...(input.cpl !== undefined ? { cpl: input.cpl } : {})
  };
  const good = verifyTraceabilityManifest(manifest, artifacts);
  assert.equal(good.ok, true, good.errors.join('; '));
  assert.deepEqual(good.checked, ['schematic', 'pcb', 'firmware', 'bom', 'gerberZip', 'drill', 'cpl']);

  const tampered = verifyTraceabilityManifest(manifest, {
    ...artifacts,
    bom: [{ refdes: 'R1', slug: 'r-1k', quantity: 9, footprint: '0603' }]
  });
  assert.equal(tampered.ok, false);
  assert.match(tampered.errors.join(' '), /bom mismatch/);
});

test('verification reports missing and unexpected artifacts', () => {
  const manifest = buildTraceabilityManifest(input);
  const missing = verifyTraceabilityManifest(manifest, { schematic: input.schematic });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => /missing pcb/.test(error)));
  assert.ok(missing.errors.some((error) => /missing firmware/.test(error)));
  assert.ok(missing.errors.some((error) => /missing bom/.test(error)));

  const noFirmware = buildTraceabilityManifest({ ...input, firmware: null });
  const unexpectedFirmware = verifyTraceabilityManifest(noFirmware, {
    schematic: input.schematic,
    pcb: input.pcb,
    firmware: 'extra',
    bom: input.bom,
    ...(input.gerberZip !== undefined ? { gerberZip: input.gerberZip } : {}),
    ...(input.drill !== undefined ? { drill: input.drill } : {}),
    ...(input.cpl !== undefined ? { cpl: input.cpl } : {})
  });
  assert.equal(unexpectedFirmware.ok, false);
  assert.match(unexpectedFirmware.errors.join(' '), /manifest says none/);

  const plainInput: TraceabilityInput = { ...input };
  delete plainInput.gerberZip;
  delete plainInput.drill;
  delete plainInput.cpl;
  const plain = buildTraceabilityManifest(plainInput);
  const extra = verifyTraceabilityManifest(plain, {
    schematic: input.schematic,
    pcb: input.pcb,
    firmware: input.firmware ?? null,
    bom: input.bom,
    gerberZip: 'unexpected'
  });
  assert.equal(extra.ok, false);
  assert.match(extra.errors.join(' '), /gerberZip artifact provided/);
});

test('the chain and summary render in schematic -> PCB -> firmware -> BOM order', () => {
  const manifest = buildTraceabilityManifest(input);
  const chain = traceabilityChain(manifest);
  assert.equal(chain.length, 4);
  assert.match(chain[0] ?? '', /^schematic [0-9a-f]{12}$/);
  assert.match(chain[1] ?? '', /^-> pcb /);
  assert.match(chain[2] ?? '', /^-> firmware /);
  assert.match(chain[3] ?? '', /^-> bom /);
  assert.match(summarizeTraceability(manifest), /schemarick\.traceability\/v1 v3\.5\.2 @ abc1234/);
});
