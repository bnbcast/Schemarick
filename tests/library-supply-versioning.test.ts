import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNKNOWN_PRICE_LABEL,
  alternateMpns,
  applyPartEdits,
  formatUnitPrice,
  isVirtualPart,
  mergeAvl,
  parseAvlCsv,
  parseCsvRows,
  parsePartEditCsv,
  priceState,
  rankAlternates,
  rollupBomCost,
  selectPriceBreak,
  validatePriceBreaks
} from '../src/studio/library-supply-chain.ts';
import {
  PartIdAliasRegistry,
  bumpAssetVersion,
  changedAssets,
  compareVersions,
  diffEmbeddedAgainstLibrary,
  parseVersion,
  readEmbeddedSnapshot,
  snapshotLibraryParts,
  type LibraryPartSnapshot
} from '../src/studio/library-versioning.ts';
import {
  NamespacedLibrary,
  buildLibraryBundle,
  checkPartDeletion,
  detectThirdPartyFormat,
  parseLibraryBundle,
  readStoredZip,
  validateThirdPartyImport
} from '../src/studio/library-bundle.ts';

test('0813: alternate MPNs are deduplicated, normalized and ranked by availability', () => {
  assert.deepEqual(alternateMpns({ mpn: 'ABC-1', alternates: ['abc-1', 'XYZ-2', ' xyz-2 '] }), ['ABC-1', 'XYZ-2']);
  assert.deepEqual(alternateMpns({}), []);
  const ranked = rankAlternates(['ABC-1', 'XYZ-2', 'OLD-3'], [
    { mpn: 'ABC-1', stock: 0, lifecycle: 'Active', unitPrice: 1 },
    { mpn: 'XYZ-2', stock: 100, lifecycle: 'NRND', unitPrice: 2 },
    { mpn: 'OLD-3', stock: 0, lifecycle: 'Obsolete', unitPrice: 0.5 }
  ]);
  assert.equal(ranked[0]?.mpn, 'XYZ-2', 'in-stock alternate wins');
  assert.equal(ranked[2]?.mpn, 'OLD-3', 'obsolete part ranks last');
  assert.equal(rankAlternates(['UNKNOWN'], [])[0]?.stock, 0);
});

test('0815: company AVL CSV imports with validation and merge', () => {
  const csv = 'MPN,Manufacturer,Supplier,Preferred,Notes\nRC0603-10K,Yageo,DigiKey,yes,main\nRC0603-10K,Yageo,Mouser,no,second\nBAD,,,maybe,oops';
  const parsed = parseAvlCsv(csv);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0]?.preferred, true);
  assert.equal(parsed.entries[1]?.preferred, false);
  assert.deepEqual(parsed.errors, ['row 4: invalid Preferred value "maybe"']);
  const merged = mergeAvl([{ mpn: 'rc0603-10k', supplier: 'DigiKey', preferred: false }], parsed.entries);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((e) => e.supplier === 'DigiKey')?.preferred, true);
  const dup = parseAvlCsv('MPN\nA\nA');
  assert.deepEqual(dup.duplicates, ['A']);
});

test('0828: bulk CSV edits preview and apply only validated changes', () => {
  const current = [{ slug: 'p1', fields: { MPN: 'OLD', Stock: '1' } }, { slug: 'p2', fields: {} }];
  const preview = parsePartEditCsv('Slug,Field,Value\np1,mpn,NEW\np1,Cost,-5\np1,Stock,10\np2,Notes,"quoted, note"\nnope,MPN,X\np1,Unknown,1\n', current);
  assert.deepEqual(preview.errors, [
    'row 3: Cost must be a non-negative number',
    'row 6: unknown part "nope"',
    'row 7: unknown field "Unknown"'
  ]);
  assert.deepEqual(preview.missing, ['nope']);
  assert.deepEqual(preview.changes.map((c) => [c.slug, c.field, c.from, c.to]), [
    ['p1', 'MPN', 'OLD', 'NEW'],
    ['p1', 'Stock', '1', 10],
    ['p2', 'Notes', null, 'quoted, note']
  ]);
  const next = applyPartEdits(current, preview);
  assert.equal(next[0]?.fields.MPN, 'NEW');
  assert.equal(next[0]?.fields.Stock, '10');
  assert.equal(next[1]?.fields.Notes, 'quoted, note');
  assert.equal(current[0]?.fields.MPN, 'OLD', 'apply must not mutate input');
});

test('0829/0830: price breaks, MOQ and unknown/stale pricing roll up with currency tags', () => {
  const breaks = [{ qty: 1, unitPrice: 0.5, currency: 'USD' }, { qty: 10, unitPrice: 0.4, currency: 'USD' }, { qty: 100, unitPrice: 0.25, currency: 'USD' }];
  assert.deepEqual(validatePriceBreaks(breaks), []);
  assert.deepEqual(selectPriceBreak(breaks, 5), breaks[0]);
  assert.deepEqual(selectPriceBreak(breaks, 10), breaks[1]);
  assert.deepEqual(selectPriceBreak(breaks, 99), breaks[1]);
  assert.equal(selectPriceBreak(breaks, 0), null);
  assert.ok(validatePriceBreaks([{ qty: 0, unitPrice: -1 }, { qty: 10, unitPrice: 1, currency: 'EUR' }, { qty: 5, unitPrice: 2, currency: 'USD' }]).length >= 3);

  assert.equal(formatUnitPrice({ ref: 'R1', qty: 1 }), UNKNOWN_PRICE_LABEL);
  assert.equal(formatUnitPrice({ ref: 'R1', qty: 1, unitPrice: 0 }), 'USD 0.0000');
  assert.equal(formatUnitPrice({ ref: 'R1', qty: 1, unitPrice: 0.01 }), 'USD 0.01');
  assert.equal(formatUnitPrice({ ref: 'R1', qty: 1, unitPrice: 1.5, currency: 'eur' }), 'EUR 1.50');
  const stale = formatUnitPrice({ ref: 'R1', qty: 1, unitPrice: 1, updatedAt: '2020-01-01T00:00:00Z' }, '2026-12-20T00:00:00Z');
  assert.match(stale, /stale/);
  assert.equal(priceState({ ref: 'R', qty: 1 }, '2026-01-01T00:00:00Z'), 'unknown');
  assert.equal(priceState({ ref: 'R', qty: 1, unitPrice: 1, updatedAt: '2026-12-01T00:00:00Z' }, '2026-12-20T00:00:00Z'), 'known');
  assert.equal(priceState({ ref: 'R', qty: 1, unitPrice: 1, updatedAt: '2026-01-01T00:00:00Z' }, '2026-12-20T00:00:00Z'), 'stale');

  const rollup = rollupBomCost([
    { ref: 'R1', qty: 10, unitPrice: 0.01, moq: 100, currency: 'USD' },
    { ref: 'R2', qty: 1 },
    { ref: 'R3', qty: 5, priceBreaks: breaks, updatedAt: '2026-12-01T00:00:00Z' },
    { ref: 'TP1', qty: 1, kind: 'testpoint' }
  ], '2026-12-20T00:00:00Z');
  assert.deepEqual(rollup.totalsByCurrency, { USD: 3.5 });
  assert.equal(rollup.lines[0]?.orderQty, 100, 'MOQ raises the purchase quantity');
  assert.equal(rollup.lines[0]?.purchase, 1);
  assert.equal(rollup.lines[0]?.extended, 0.1);
  assert.deepEqual(rollup.unknownLines, ['R2']);
  assert.deepEqual(rollup.excludedVirtual, ['TP1']);
  assert.equal(rollup.mixedCurrency, false);
  const mixed = rollupBomCost([{ ref: 'A', qty: 1, unitPrice: 1, currency: 'USD' }, { ref: 'B', qty: 1, unitPrice: 2, currency: 'EUR' }]);
  assert.equal(mixed.mixedCurrency, true);
  assert.deepEqual(mixed.totalsByCurrency, { USD: 1, EUR: 2 });
  assert.ok(mixed.warnings.some((w) => /Multiple currencies/.test(w)));
});

test('0847: virtual / non-physical parts are excluded from BOM cost', () => {
  for (const kind of ['testpoint', 'fiducial', 'net-tie', 'mounting-hole', 'mechanical', 'virtual'] as const) {
    assert.equal(isVirtualPart({ kind }), true, kind);
  }
  assert.equal(isVirtualPart({ kind: 'part' }), false);
  assert.equal(isVirtualPart({ virtual: true }), true);
  assert.equal(isVirtualPart({ cat: 'Mechanical frame' }), true);
  const rollup = rollupBomCost([{ ref: 'FID1', qty: 4, kind: 'fiducial', unitPrice: 1 }, { ref: 'R1', qty: 2, unitPrice: 0.5 }]);
  assert.equal(rollup.lines[0]?.excluded, true);
  assert.equal(rollup.lines[0]?.purchase, null);
  assert.deepEqual(rollup.totalsByCurrency, { USD: 1 });
});

test('0810: symbol, footprint and 3D model versions move independently', () => {
  assert.deepEqual(parseVersion('v1.2.3'), [1, 2, 3]);
  assert.equal(parseVersion('bad'), null);
  assert.ok(compareVersions('1.0.0', '1.0.1') < 0);
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  const base = { slug: 'p1', symbol: { version: '1.0.0' }, footprint: { version: '2.0.0' }, model3d: { version: '3.0.0' } };
  const bumped = bumpAssetVersion(base, 'footprint', { version: '2.1.0' });
  assert.equal(bumped.footprint.version, '2.1.0');
  assert.equal(bumped.symbol.version, '1.0.0');
  assert.equal(bumped.model3d?.version, '3.0.0');
  assert.equal(base.footprint.version, '2.0.0', 'bump must be immutable');
  assert.deepEqual(changedAssets(base, bumped), ['footprint']);
  assert.deepEqual(changedAssets(base, base), []);
});

test('0811/0812: embedded snapshots round-trip and diff against newer library revisions', () => {
  const libraryParts = new Map<string, LibraryPartSnapshot>([
    ['p1', { slug: 'p1', name: 'P1', symbol: { version: '1.0.0' }, footprint: { version: '1.0.0' }, model3d: { version: '1.0.0' } }],
    ['p2', { slug: 'p2', name: 'P2', symbol: { version: '1.0.0' }, footprint: { version: '1.0.0' } }]
  ]);
  const library = { get: (s: string) => libraryParts.get(s) ?? null, list: () => [...libraryParts.values()] };
  const snap = snapshotLibraryParts('proj-1', ['p1', 'p2', 'p1', 'missing'], library, '2026-01-01T00:00:00Z');
  assert.equal(snap.parts.length, 2);
  assert.equal(snap.parts[0]?.slug, 'p1');
  const read = readEmbeddedSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.deepEqual(read, snap);
  assert.equal(readEmbeddedSnapshot({ format: 'other' }), null);

  const newer = {
    get: (s: string) => s === 'p1'
      ? { slug: 'p1', name: 'P1', symbol: { version: '1.1.0' }, footprint: { version: '1.0.0' }, model3d: { version: '1.0.0' } }
      : s === 'p2' ? { slug: 'p2', name: 'P2', symbol: { version: '1.1.0' }, footprint: { version: '0.9.0' } } : null,
    list: () => []
  };
  const diff = diffEmbeddedAgainstLibrary(snap, newer);
  assert.deepEqual(diff.newerInLibrary, ['p1']);
  assert.deepEqual(diff.diverged, ['p2']);
  assert.equal(diff.unchanged, 0);
  const missing = diffEmbeddedAgainstLibrary(snap, { get: () => null, list: () => [] });
  assert.deepEqual(missing.missingInLibrary, ['p1', 'p2']);
  const same = diffEmbeddedAgainstLibrary(snap, library);
  assert.equal(same.unchanged, 2);
});

test('0849: deprecation aliases resolve chains and reject cycles', () => {
  const reg = new PartIdAliasRegistry();
  reg.register({ oldId: 'old', newId: 'mid', reason: 'rename', deprecatedAt: '2025-01-01' });
  reg.register({ oldId: 'mid', newId: 'new', reason: 'rename', deprecatedAt: '2025-06-01' });
  assert.deepEqual(reg.resolve('old'), {
    id: 'old', canonicalId: 'new', deprecated: true,
    record: { oldId: 'old', newId: 'mid', reason: 'rename', deprecatedAt: '2025-01-01' }
  });
  assert.equal(reg.resolve('new').deprecated, false);
  assert.equal(reg.resolve('unknown').canonicalId, 'unknown');
  assert.throws(() => reg.register({ oldId: 'new', newId: 'old', reason: 'bad', deprecatedAt: '2026-01-01' }), /cycle/i);
  assert.throws(() => reg.register({ oldId: 'x', newId: 'x', reason: 'self', deprecatedAt: '2026-01-01' }), /itself/);
  assert.deepEqual(reg.list().map((r) => r.oldId), ['mid', 'old']);
});

test('0837: namespaced collections export and re-import deterministic .schemarick-lib.zip bundles', () => {
  const lib = new NamespacedLibrary('Acme');
  assert.equal(lib.namespace, 'acme');
  lib.add({ slug: 'part-a', name: 'Part A', data: '{"pins":["1","2"]}', license: 'MIT', attribution: 'Acme' });
  lib.add({ slug: 'part-b', name: 'Part B', data: '{"pins":[]}' });
  assert.deepEqual(lib.keys(), ['acme:part-a', 'acme:part-b']);
  const zip = buildLibraryBundle(lib, '2026-01-01T00:00:00.000Z');
  const files = readStoredZip(zip);
  assert.deepEqual([...files.keys()], ['manifest.json', 'parts/part-a.json', 'parts/part-b.json']);
  const parsed = parseLibraryBundle(zip);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.bundle?.manifest.namespace, 'acme');
  assert.deepEqual(parsed.bundle?.parts.map((p) => p.slug), ['part-a', 'part-b']);
  assert.equal(parsed.bundle?.parts[0]?.license, 'MIT');
  assert.deepEqual(buildLibraryBundle(lib, '2026-01-01T00:00:00.000Z'), zip, 'bundles must be byte-deterministic');
  assert.throws(() => new NamespacedLibrary('../bad'), /Invalid library namespace/);
  assert.equal(parseLibraryBundle(new Uint8Array([1, 2, 3])).ok, false);
  const corrupt = zip.slice();
  corrupt[50] = (corrupt[50] ?? 0) ^ 0xff;
  assert.equal(parseLibraryBundle(corrupt).ok, false);
});

test('0838: deleting a referenced part requires a safe replacement', () => {
  const projects = [{ projectId: 'p1', slugs: ['r1', 'part-a'] }, { projectId: 'p2', slugs: ['part-a'] }];
  const unreferenced = checkPartDeletion('part-z', projects);
  assert.equal(unreferenced.allowed, true);
  const blocked = checkPartDeletion('part-a', projects);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.references.length, 2);
  assert.match(blocked.reason, /referenced by 2 project/);
  assert.equal(checkPartDeletion('part-a', projects, { replacement: 'part-a' }).allowed, false);
  assert.equal(checkPartDeletion('part-a', projects, { replacement: 'gone', replacementExists: false }).allowed, false);
  const ok = checkPartDeletion('part-a', projects, { replacement: 'part-b', replacementExists: true });
  assert.equal(ok.allowed, true);
  assert.equal(ok.replacement, 'part-b');
});

test('0822: third-party import gate detects format and rejects unsafe payloads', () => {
  const kicad = [
    { name: 'sym.kicad_sym', content: '(symbol "X" (pin input line 0 0 0 0) (pin output line 0 0 0 0))' },
    { name: 'fp.kicad_mod', content: '(module X (pad "1" smd rect) (pad "2" smd rect))' }
  ];
  assert.equal(detectThirdPartyFormat(kicad), 'kicad');
  const ok = validateThirdPartyImport(kicad);
  assert.equal(ok.ok, true);
  assert.equal(ok.format, 'kicad');
  assert.equal(ok.pinCount, 2);
  assert.equal(ok.padCount, 2);

  const mismatch = validateThirdPartyImport([
    { name: 'sym.kicad_sym', content: '(symbol "X" (pin input line 0 0 0 0))' },
    { name: 'fp.kicad_mod', content: '(module X (pad "1" smd rect) (pad "2" smd rect))' }
  ]);
  assert.equal(mismatch.ok, false);
  assert.ok(mismatch.errors.some((e) => /does not match footprint pad count/.test(e)));

  const evil = validateThirdPartyImport([{ name: '../evil.exe', content: 'MZ' }]);
  assert.equal(evil.ok, false);
  assert.ok(evil.errors.some((e) => /Unsafe import path/.test(e)));
  assert.ok(evil.errors.some((e) => /Executable/.test(e)));
  const script = validateThirdPartyImport([{ name: 'x.kicad_sym', content: '<script>alert(1)</script> (symbol)' }]);
  assert.ok(script.errors.some((e) => /Scriptable/.test(e)));
  const leak = validateThirdPartyImport([{ name: 'x.lib', content: 'DEF X U 0 40 Y Y 1 F N\nC:\\Users\\alice\\secret' }]);
  assert.ok(leak.warnings.some((w) => /Absolute local path/.test(w)));
  assert.equal(validateThirdPartyImport([]).ok, false);
  assert.equal(validateThirdPartyImport([{ name: 'blob.bin', content: 'x' }]).format, 'unknown');
  const ultra = validateThirdPartyImport([{ name: 'part.bxl', content: 'Ultra Librarian export' }]);
  assert.equal(ultra.format, 'ultra-librarian');
  const expected = validateThirdPartyImport(kicad, { expectedPinCount: 4 });
  assert.equal(expected.ok, false);
  assert.ok(expected.errors.some((e) => /Expected 4 pins/.test(e)));
});

test('CSV parser handles quoting, embedded commas/newlines and CRLF', () => {
  assert.deepEqual(parseCsvRows('a,"b,c","d""e"\r\n1,2,3'), [['a', 'b,c', 'd"e'], ['1', '2', '3']]);
  assert.deepEqual(parseCsvRows('a,"line1\nline2",c'), [['a', 'line1\nline2', 'c']]);
  assert.deepEqual(parseCsvRows(''), []);
});
