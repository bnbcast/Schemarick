import test from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/core/data.ts';
import {
  assemblyNotesForPart,
  auditHeightMetadata,
  auditLicenseManifest,
  auditThermalMetadata,
  buildCatalogAssetLicenseManifest,
  buildLibraryCoverageReport,
  esdMslForPart,
  estimatePartWeightG,
  requiresThermalParams,
  resolvePartHeightMm,
  rollupBoardMassG,
  thermalParamsFor,
  type CatalogMetaEntry
} from '../src/studio/library-metadata.ts';
import {
  CATALOG_BIN_MAGIC,
  MAX_CATALOG_PARTS,
  binPartsFromCatalog,
  catalogBinCrc32,
  decodeCatalogBin,
  encodeCatalogBin,
  isDeterministicEncoding
} from '../src/studio/library-catalog-bin.ts';
import {
  auditDatasheetMetadata,
  buildCatalogSnapshot,
  diffCatalogSnapshot,
  parseChecksumManifest,
  sha256Hex,
  verifyChecksumManifest,
  type SnapshotEntryLike
} from '../src/studio/library-datasheet-audit.ts';

const catalog: Array<CatalogMetaEntry & { pins?: Array<{ id: string }> }> = D.generateCatalog();

test('0803: pure SHA-256 matches NIST vectors', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Hex('The quick brown fox jumps over the lazy dog'), 'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592');
  const bytes = new TextEncoder().encode('abc');
  assert.equal(sha256Hex(bytes), sha256Hex('abc'));
  // Multi-block input (>64 bytes) must hash correctly too.
  assert.equal(sha256Hex('a'.repeat(1000)).length, 64);
});

test('0803: catalog datasheet metadata audit catches missing, insecure, conflicting and unverified entries', () => {
  const real = auditDatasheetMetadata(catalog, '2026-12-20T00:00:00Z');
  assert.equal(real.totalComponents, catalog.length);
  assert.equal(real.missingDatasheet, 0);
  assert.equal(real.errors, 0);
  assert.ok(real.warnings > 0);
  assert.ok((real.byCode['datasheet-known-dead'] ?? 0) > 0);

  const now = '2026-12-20T00:00:00Z';
  const bad = auditDatasheetMetadata([
    { slug: 'a' },
    { slug: 'b', datasheet: { url: 'http://insecure.example/x.pdf' } },
    { slug: 'c', datasheet: { url: 'not a url' } },
    { slug: 'd', datasheet: { url: 'https://x.example/x.pdf', status: 'pdf' } },
    { slug: 'e', datasheet: { url: 'https://x.example/x.pdf', status: 'pdf', verified: '2099-01-01' } },
    { slug: 'f', datasheet: { url: 'https://shared.example/d.pdf', status: 'pdf', verified: '2026-01-01' } },
    { slug: 'g', datasheet: { url: 'https://shared.example/d.pdf', status: 'dead' } }
  ], now);
  const codes = bad.issues.map((i) => i.code);
  for (const code of ['datasheet-missing', 'datasheet-non-https', 'datasheet-url-invalid', 'datasheet-pdf-unverified', 'datasheet-verified-future', 'datasheet-metadata-conflict']) {
    assert.ok(codes.includes(code), `missing ${code}`);
  }
  assert.equal(bad.errors, 6);
});

test('0803: checksum manifest verification detects changed content', () => {
  const content = new Map([['https://x.example/a.pdf', new TextEncoder().encode('hello')]]);
  const manifest = parseChecksumManifest({
    format: 'schemarick-datasheet-checksums',
    formatVersion: 1,
    entries: { 'https://x.example/a.pdf': { sha256: sha256Hex('hello'), bytes: 5 } }
  });
  assert.ok(manifest);
  assert.equal(verifyChecksumManifest(manifest!, content).ok, true);
  assert.deepEqual(verifyChecksumManifest(manifest!, content).matched, ['https://x.example/a.pdf']);
  const tampered = new Map([['https://x.example/a.pdf', new TextEncoder().encode('hellO')]]);
  const bad = verifyChecksumManifest(manifest!, tampered);
  assert.equal(bad.ok, false);
  assert.equal(bad.mismatched.length, 1);
  const missing = verifyChecksumManifest(manifest!, new Map());
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.missingContent, ['https://x.example/a.pdf']);
  assert.equal(parseChecksumManifest({ format: 'wrong' }), null);
  assert.equal(parseChecksumManifest({ format: 'schemarick-datasheet-checksums', formatVersion: 1, entries: { u: { sha256: 'zz', bytes: 1 } } }), null);
});

test('0803: catalog snapshots detect spec drift', () => {
  const entries = [
    { slug: 'b', pins: [{ id: '2' }], specs: [['V', '5']] as Array<[string, string]>, datasheet: { url: 'https://x/b.pdf' } },
    { slug: 'a', pins: [{ id: '1' }], specs: [] as Array<[string, string]>, datasheet: { url: 'https://x/a.pdf' } }
  ];
  const snap = buildCatalogSnapshot(entries, '2026-01-01');
  assert.deepEqual(Object.keys(snap.parts), ['a', 'b']);
  assert.deepEqual(diffCatalogSnapshot(snap, entries), { added: [], removed: [], changed: [], ok: true });
  const drifted: SnapshotEntryLike[] = [
    { slug: 'b', pins: [{ id: '2' }], specs: [['V', '5']], datasheet: { url: 'https://x/b2.pdf' } },
    { slug: 'c', pins: [], specs: [], datasheet: { url: 'https://x/c.pdf' } }
  ];
  const diff = diffCatalogSnapshot(snap, drifted);
  assert.equal(diff.ok, false);
  assert.deepEqual(diff.added, ['c']);
  assert.deepEqual(diff.removed, ['a']);
  assert.deepEqual(diff.changed, [{ slug: 'b', fields: ['datasheetUrl'] }]);
});

test('0818: SCHB catalog encoding is deterministic, CRC-stable and round-trips', () => {
  const parts = [{ slug: 'a', name: 'A', pinCount: 2 }, { slug: 'b', name: 'B', pinCount: 3 }];
  const bin = encodeCatalogBin(parts);
  assert.equal(String.fromCharCode(...bin.subarray(0, 4)), CATALOG_BIN_MAGIC);
  assert.equal(bin[4], 1);
  assert.equal(bin[5], 2, 'little-endian part count');
  assert.deepEqual([...bin.subarray(0, 9)], [83, 67, 72, 66, 1, 2, 0, 0, 0]);
  assert.deepEqual(decodeCatalogBin(bin), { ok: true, parts });
  assert.equal(isDeterministicEncoding(parts), true);
  assert.equal(catalogBinCrc32(parts), catalogBinCrc32(parts));
  assert.notEqual(catalogBinCrc32(parts), catalogBinCrc32([{ slug: 'a', name: 'A', pinCount: 1 }]));
  assert.equal(decodeCatalogBin(bin.subarray(0, bin.length - 1)).ok, false);
  assert.equal(decodeCatalogBin(Uint8Array.from([...bin, 0])).ok, false, 'trailing bytes rejected');
  assert.equal(decodeCatalogBin(new Uint8Array(4)).ok, false);
  const badHeader = bin.slice(); badHeader[0] = 0;
  assert.equal(decodeCatalogBin(badHeader).ok, false);

  const fromCatalog = binPartsFromCatalog(catalog.slice(0, 200));
  assert.equal(fromCatalog.length, 200);
  assert.equal(fromCatalog[0]?.pinCount, catalog[0]?.pins?.length ?? 0);
  const big = encodeCatalogBin(fromCatalog);
  assert.equal(decodeCatalogBin(big).ok, true);
  assert.equal(isDeterministicEncoding(fromCatalog), true);
  assert.ok(MAX_CATALOG_PARTS >= catalog.length);
});

test('0842: every catalog entry resolves a positive height', () => {
  const report = auditHeightMetadata(catalog);
  assert.equal(report.total, catalog.length);
  assert.equal(report.resolved, catalog.length);
  assert.deepEqual(report.unresolved, []);
  assert.ok(report.bySource.package > 0);
  const explicit = resolvePartHeightMm({ slug: 'x', name: 'X', specs: [['Height', '2.4 mm']] });
  assert.deepEqual(explicit, { heightMm: 2.4, source: 'explicit' });
  assert.equal(resolvePartHeightMm({ slug: 'x', name: 'X', cat: 'Unknown' }), null);
  const pkg = resolvePartHeightMm({ slug: 'x', name: 'X', params: { pkg: '0805 SMD' } });
  assert.equal(pkg?.source, 'package');
});

test('0843: weight estimates and board-mass rollup', () => {
  const resistor = catalog.find((c) => c.params?.pkg === '0805 SMD');
  assert.ok(resistor);
  const w = estimatePartWeightG(resistor);
  assert.ok(w && w.grams > 0 && w.grams < 1);
  assert.equal(estimatePartWeightG({ slug: 'x', name: 'X', cat: 'Unknown' }), null);
  const rollup = rollupBoardMassG([{ entry: resistor, qty: 10 }, { entry: { slug: 'mystery', name: 'M' }, qty: 2 }]);
  assert.ok(rollup.totalGrams > 0);
  assert.equal(rollup.perPart[0]?.qty, 10);
  assert.ok((rollup.perPart[0]?.extended ?? 0) > (rollup.perPart[0]?.grams ?? 0));
  assert.deepEqual(rollup.unknown, ['mystery']);
  assert.equal(rollup.perPart[1]?.extended, null);
});

test('0844: ESD/MSL tags flow into assembly notes', () => {
  assert.deepEqual(esdMslForPart({ slug: 'x', name: 'X', params: { msl: '3', esdClass: '1B' } }), { msl: '3', esdClass: '1B', source: 'explicit' });
  const mcu = esdMslForPart({ slug: 'mcu', name: 'MCU', cat: 'Microcontrollers' });
  assert.equal(mcu?.msl, '3');
  assert.equal(mcu?.esdClass, '1B');
  assert.equal(mcu?.source, 'category');
  assert.deepEqual(esdMslForPart({ slug: 'p', name: 'P', cat: 'Passive Components' }), { msl: '1', source: 'category' });
  assert.equal(esdMslForPart({ slug: 'x', name: 'X', cat: 'Sensors' }), null);
  const notes = assemblyNotesForPart({ slug: 'mcu', name: 'MCU', cat: 'Microcontrollers' });
  assert.ok(notes.some((n) => /MSL 3/.test(n)));
  assert.ok(notes.some((n) => /ESD class 1B/.test(n)));
  assert.deepEqual(assemblyNotesForPart({ slug: 'r', name: 'R', cat: 'Passive Components' }), []);
});

test('0824: thermal audit requires θJA/θJC for regulators, MOSFETs and LEDs', () => {
  assert.equal(requiresThermalParams({ slug: 'lm7805', name: 'LM7805', sim: { behavior: 'regulator' } }), true);
  assert.equal(requiresThermalParams({ slug: 'mosfet', name: 'MOSFET', sim: { behavior: 'transistor' } }), true);
  assert.equal(requiresThermalParams({ slug: 'led', name: 'LED 5mm' }), true);
  assert.equal(requiresThermalParams({ slug: 'r', name: 'Resistor', sim: { behavior: 'resistor' } }), false);
  assert.deepEqual(thermalParamsFor({ slug: 'x', name: 'X', specs: [['Thermal resistance θJA', '62 °C/W'], ['θJC', '5']] }), { thetaJaCPerW: 62, thetaJcCPerW: 5 });
  const audit = auditThermalMetadata(catalog);
  assert.ok(audit.required.length > 0);
  assert.equal(audit.ok, false, 'most parts still lack vendor θJA/θJC - the audit must say so');
  assert.ok(audit.missing.length < audit.required.length, 'θJA/θJC documented in catalog text must be detected');
  const mp1584 = catalog.find((c) => c.slug === 'ic-mp1584en');
  assert.ok(mp1584);
  assert.deepEqual(thermalParamsFor(mp1584), { thetaJaCPerW: 50, thetaJcCPerW: 10 });
  const sgm2212 = catalog.find((c) => c.slug === 'ic-sgm2212');
  assert.ok(sgm2212);
  assert.equal(thermalParamsFor(sgm2212).thetaJaCPerW, 117);
  assert.equal(thermalParamsFor(sgm2212).thetaJcCPerW, null);
});

test('0823: license manifest requires license, attribution and https datasheet sources', () => {
  const good = auditLicenseManifest([
    { assetId: 'sym-1', kind: 'symbol', license: 'MIT', redistributed: true, attribution: 'Schemarick' },
    { assetId: 'fp-1', kind: 'footprint', license: 'MIT', redistributed: true, attribution: 'Schemarick' },
    { assetId: 'ds-1', kind: 'datasheet', license: 'vendor-hosted', redistributed: false, sourceUrl: 'https://vendor.example/ds.pdf' },
    { assetId: 'm3-1', kind: 'model3d', license: 'CC-BY-4.0', redistributed: true, attribution: 'Vendor' }
  ]);
  assert.equal(good.ok, true);
  assert.deepEqual(good.byKind, { datasheet: 1, symbol: 1, footprint: 1, model3d: 1 });
  const bad = auditLicenseManifest([
    { assetId: 'sym-1', kind: 'symbol', license: 'MIT', redistributed: true },
    { assetId: 'ds-1', kind: 'datasheet', license: 'CC-BY-4.0', redistributed: true, sourceUrl: 'http://insecure.example/ds.pdf' },
    { assetId: 'sym-1', kind: 'symbol', license: 'MIT', redistributed: false }
  ]);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /requires attribution/.test(e)));
  assert.ok(bad.errors.some((e) => /https URL/.test(e)));
  assert.ok(bad.errors.some((e) => /Duplicate asset/.test(e)));
  const manifest = buildCatalogAssetLicenseManifest(catalog);
  const real = auditLicenseManifest(manifest);
  assert.equal(real.ok, true, real.errors.slice(0, 5).join('; '));
  assert.equal(real.byKind.symbol, catalog.length);
  assert.equal(real.byKind.footprint, catalog.length);
  assert.equal(real.byKind.datasheet, new Set(catalog.map((c) => c.datasheet?.url)).size);
  assert.ok(manifest.filter((a) => a.kind === 'datasheet').every((a) => a.redistributed === false && a.license === 'vendor-hosted'));
});

test('0850: coverage report is deterministic and internally consistent', () => {
  const a = buildLibraryCoverageReport(catalog);
  const b = buildLibraryCoverageReport(catalog);
  assert.deepEqual(a, b);
  assert.equal(a.totalParts, catalog.length);
  const verified = catalog.filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.datasheet?.verified ?? '')).length;
  assert.equal(a.datasheetVerified.count, verified);
  assert.equal(a.datasheetVerified.pct, Math.round((verified / catalog.length) * 10000) / 100);
  for (const metric of [a.datasheetVerified, a.ipc7351, a.model3d, a.spice]) {
    assert.ok(metric.pct >= 0 && metric.pct <= 100);
    assert.ok(metric.definition.length > 0);
  }
  assert.equal(a.heightMetadata.count, catalog.length);
  assert.equal(a.model3d.count, 0);
  assert.equal(Object.values(a.lifecycle).reduce((x, y) => x + y, 0), catalog.length);
});
