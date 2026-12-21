import test from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/core/data.ts';
import {
  KNOWN_CATALOG_SCHEMA_DEBT,
  auditCatalogCompleteness,
  samePinSet,
  unexplainedSchemaErrors,
  validateCatalog,
  validateCatalogEntry,
  validateCustomPartRecord
} from '../src/studio/library-schema.ts';
import {
  LazyCatalogIndex,
  LibraryChangeFeed,
  buildAliasIndex,
  derivePartAttributes,
  matchesParametricFilters,
  normalizePartNumber,
  parseTempRangeC,
  parseVoltageV,
  placementWarning,
  resolvePartAlias,
  searchCatalog,
  type SearchablePart
} from '../src/studio/library-search.ts';
import {
  PART_LIFECYCLE_BADGES,
  checkPinPadConsistency,
  createPartReviewRecord,
  forkCatalogPart,
  isDeprecatedLifecycle,
  isVerifiedIndustrial,
  lifecycleBadge,
  validateCustomPartForSave,
  type PartLifecycleStatus
} from '../src/studio/part-library-tools.ts';

const catalog = D.generateCatalog();

test('0801: every built-in catalog entry validates against the strict schema', () => {
  const report = validateCatalog(catalog);
  assert.equal(report.entries, catalog.length);
  assert.ok(catalog.length > 13000);
  // Existing catalog debt is explicit and ratcheted; nothing new may appear.
  assert.deepEqual(unexplainedSchemaErrors(report), []);
  assert.deepEqual(report.byCode, { ...KNOWN_CATALOG_SCHEMA_DEBT });
  assert.deepEqual(unexplainedSchemaErrors(validateCatalog(D.CORE)), []);
  assert.equal(validateCatalogEntry({ slug: 'Bad Slug', name: '', cat: '', pins: 'x' }).length > 0, true);
  const badPins = validateCatalogEntry({
    slug: 'x', name: 'X', cat: 'C',
    pins: [{ id: '1', name: 'P', type: 'not-a-type', pos: [1, 'y'] }, { id: '1', name: '', type: 'power' }]
  }).map((i) => i.code);
  assert.ok(badPins.includes('pin-unknown-type'));
  assert.ok(badPins.includes('pin-bad-position'));
  assert.ok(badPins.includes('pin-duplicate-id'));
  assert.ok(badPins.includes('pin-missing-name'));
});

test('0801: custom part records are schema validated', () => {
  assert.deepEqual(validateCustomPartRecord({ id: 'p1', name: 'Pot', category: 'Passive', pins: ['1', '2'] }), []);
  const issues = validateCustomPartRecord({ id: '', name: '', category: '', pins: ['1', '1'], lifecycle: 'Gone' }).map((i) => i.code);
  assert.ok(issues.includes('missing-id'));
  assert.ok(issues.includes('missing-name'));
  assert.ok(issues.includes('missing-category'));
  assert.ok(issues.includes('pin-duplicate'));
  assert.ok(issues.includes('lifecycle-state'));
});

test('0816: completeness audit flags missing description/footprint/ratings/MPN', () => {
  const report = auditCatalogCompleteness([
    { slug: 'ok', name: 'OK', cat: 'C', summary: 'has summary', specs: [['Package', '0805'], ['Voltage', '50V'], ['MPN', 'ABC']] },
    { slug: 'bare', name: 'Bare', cat: 'C' }
  ]);
  assert.equal(report.total, 2);
  assert.equal(report.complete, 1);
  assert.deepEqual(report.gaps.description, ['bare']);
  assert.deepEqual(report.gaps.footprint, ['bare']);
  assert.deepEqual(report.gaps.package, ['bare']);
  assert.deepEqual(report.gaps.ratings, ['bare']);
  assert.deepEqual(report.gaps.mpn, ['bare']);
  assert.equal(report.coverage, 0.5);
  const real = auditCatalogCompleteness(catalog);
  assert.equal(real.total, catalog.length);
  assert.ok(real.coverage >= 0 && real.coverage <= 1);
  assert.equal(real.gaps.mpn.length, catalog.length, 'catalog has no MPN field, so the audit must report every part');
});

test('0809: verification flags distinguish Verified Industrial from unverified', () => {
  const approved = createPartReviewRecord('p1', true, { reviewer: 'qa', reviewedAt: '2026-01-01' });
  const pending = createPartReviewRecord('p2', false);
  assert.equal(isVerifiedIndustrial(approved), true);
  assert.equal(isVerifiedIndustrial(pending), false);
  assert.equal(isVerifiedIndustrial(null), false);
  assert.equal(approved.level, 'verified-industrial');
  assert.equal(pending.level, 'community-unverified');
});

test('0814: lifecycle states carry badges and deprecation warnings', () => {
  const states: PartLifecycleStatus[] = ['Active', 'NRND', 'EOL', 'Obsolete', 'Custom'];
  for (const s of states) {
    assert.ok(PART_LIFECYCLE_BADGES[s].label);
    assert.match(PART_LIFECYCLE_BADGES[s].color, /^#[0-9a-f]{6}$/i);
    assert.deepEqual(lifecycleBadge(s), PART_LIFECYCLE_BADGES[s]);
  }
  assert.equal(isDeprecatedLifecycle('Active'), false);
  assert.equal(isDeprecatedLifecycle('Custom'), false);
  for (const s of ['NRND', 'EOL', 'Obsolete'] as PartLifecycleStatus[]) assert.equal(isDeprecatedLifecycle(s), true);
  assert.equal(lifecycleBadge(undefined).label, 'Custom');
});

test('0820: live pin-to-pad consistency rejects mismatched custom parts', () => {
  assert.deepEqual(checkPinPadConsistency({ pins: ['1', '2'], pads: ['1', '2'] }), { ok: true, issues: [] });
  assert.equal(checkPinPadConsistency({ pins: ['1', '2'], pads: ['1'] }).ok, false);
  assert.equal(checkPinPadConsistency({ pins: ['1', '1'], pads: ['1', '1'] }).ok, false);
  assert.equal(checkPinPadConsistency({ pins: ['1'], pads: [] }).ok, false);
  assert.equal(validateCustomPartForSave({ id: 'p', name: 'P', category: 'C', pins: ['1', '2'], pads: ['1'] }).some((i) => i.code === 'pin-pad-mismatch'), true);
  assert.deepEqual(validateCustomPartForSave({ id: 'p', name: 'P', category: 'C', pins: ['1', '2'], pads: ['1', '2'] }), []);
  const forked = forkCatalogPart({ id: 'src', name: 'LED', category: 'Actuators', pins: ['A', 'K'], pads: ['1', '2'] }, 'led-custom');
  assert.notEqual(forked, undefined);
  assert.deepEqual(forked.pads, ['1', '2']);
  assert.equal(forked.forkedFrom, 'src');
});

test('0817: parametric filters narrow by package, voltage, dielectric, mounting and RoHS', () => {
  assert.equal(parseVoltageV('100V'), 100);
  assert.equal(parseVoltageV('6.3 V'), 6.3);
  assert.equal(parseVoltageV('3V3'), 3.3);
  assert.equal(parseVoltageV('no voltage'), null);
  assert.deepEqual(parseTempRangeC('-40 to 85 °C'), [-40, 85]);
  assert.deepEqual(parseTempRangeC('85°C'), [85, 85]);
  assert.equal(parseTempRangeC('n/a'), null);

  const smd0805 = searchCatalog(catalog, '', { category: 'Passive Components', package: ['0805 SMD'], mounting: 'SMD' });
  assert.ok(smd0805.length > 0);
  assert.ok(smd0805.every((p) => p.params?.pkg === '0805 SMD'));
  const x7r50 = searchCatalog(catalog, '', { minVoltageV: 50, maxVoltageV: 50, dielectric: ['X7R'] });
  assert.ok(x7r50.length > 0);
  assert.ok(x7r50.every((p) => p.params?.dielectric === 'X7R' && p.params?.wv === '50V'));
  const tht = searchCatalog(catalog, '', { mounting: 'THT' });
  assert.ok(tht.length > 0);
  assert.ok(tht.every((p) => matchesParametricFilters(p, { mounting: 'THT' })));
  const onePct = searchCatalog(catalog, '', { tolerancePct: 1 });
  assert.ok(onePct.length > 0);
  assert.ok(onePct.every((p) => derivePartAttributes(p).tolerancePct === 1));
  const hot = searchCatalog(catalog, '', { minTempC: -40, maxTempC: 85 });
  assert.ok(hot.every((p) => matchesParametricFilters(p, { minTempC: -40, maxTempC: 85 })));
  const tempPart = { slug: 'tp', name: 'TP', specs: [['Operating temperature', '-40 to 85 °C']] as Array<[string, string]> };
  assert.equal(matchesParametricFilters(tempPart, { minTempC: -40, maxTempC: 85 }), true);
  assert.equal(matchesParametricFilters(tempPart, { minTempC: 0 }), true, 'part covers 0 °C');
  assert.equal(matchesParametricFilters(tempPart, { maxTempC: 125 }), false, 'part does not cover 125 °C');
  assert.equal(matchesParametricFilters({ slug: 'a', name: 'A', params: { pkg: '0805 SMD', rohs: true } }, { rohs: true }), true);
  assert.equal(matchesParametricFilters({ slug: 'a', name: 'A', params: { pkg: '0805 SMD', rohs: true } }, { rohs: false }), false);
  assert.equal(matchesParametricFilters({ slug: 'a', name: 'A' }, { minVoltageV: 1 }), false, 'unknown voltage must not pass a voltage filter');
});

test('0819: part-number normalization handles case, SI shorthand and MPN aliases', () => {
  assert.equal(normalizePartNumber('10K'), normalizePartNumber('10k'));
  assert.equal(normalizePartNumber('10K'), '10k');
  assert.equal(normalizePartNumber('4K7'), '4.7k');
  assert.equal(normalizePartNumber('0R1'), '0.1');
  assert.equal(normalizePartNumber(' 100 nF '), '100nf');
  assert.equal(normalizePartNumber('grm188r71h104ka93d'), 'GRM188R71H104KA93D');
  assert.notEqual(normalizePartNumber('1N4148'), '1.4148n');
  const index = buildAliasIndex([
    { slug: 'a', name: 'A', aliases: ['10K'] },
    { slug: 'b', name: 'B', aliases: ['10k'] },
    { slug: 'c', name: 'C', aliases: ['GRM188'] }
  ]);
  assert.deepEqual(resolvePartAlias(index, '10k'), ['a', 'b']);
  assert.deepEqual(resolvePartAlias(index, 'grm188'), ['c']);
  assert.equal(index.duplicateAliases.find((d) => d.alias === '10k')?.slugs.length, 2);
  assert.deepEqual(resolvePartAlias(index, 'nothing'), []);
});

test('0827: deprecated parts produce placement warnings', () => {
  assert.match(placementWarning({ slug: 'x', lifecycle: 'Obsolete' })!, /Obsolete/);
  assert.match(placementWarning({ slug: 'x', lifecycle: 'NRND' })!, /NRND/);
  assert.match(placementWarning({ slug: 'x', lifecycle: 'EOL' })!, /End-of-Life/);
  assert.equal(placementWarning({ slug: 'x', lifecycle: 'Active' }), null);
  assert.equal(placementWarning({ slug: 'x' }), null);
});

test('0839: search refreshes immediately after create, rename, edit and import', () => {
  const feed = new LibraryChangeFeed<SearchablePart>([{ slug: 'old', name: 'Old', aliases: [] }]);
  const events: string[] = [];
  feed.subscribe((rev, mutation) => events.push(`${rev}:${mutation}`));
  assert.equal(feed.search('old').length, 1);
  feed.upsert({ slug: 'new', name: 'New' });
  assert.equal(feed.search('new')[0]?.slug, 'new');
  assert.equal(feed.rename('old', 'older', 'Older Name'), true);
  assert.equal(feed.search('older')[0]?.name, 'Older Name');
  assert.equal(feed.search('old').length >= 1, true, 'old slug stays searchable as an alias');
  feed.importMany([{ slug: 'imported', name: 'Imported' }]);
  assert.equal(feed.search('imported').length, 1);
  feed.remove('new');
  assert.equal(feed.search('new').length, 0);
  assert.deepEqual(events, ['1:create', '2:rename', '3:import', '4:remove']);
  assert.equal(feed.revision, 4);
});

test('0845: catalog index is lazy and only builds on first use', () => {
  const lazy = new LazyCatalogIndex(catalog);
  assert.equal(lazy.size, catalog.length);
  assert.equal(lazy.built, false);
  assert.deepEqual(lazy.stats(), { entries: catalog.length, built: false, builds: 0, estimatedBytes: 0 });
  const first = lazy.get('resistor');
  assert.equal(first?.slug, 'resistor');
  const after = lazy.stats();
  assert.equal(after.built, true);
  assert.equal(after.builds, 1);
  assert.ok(after.estimatedBytes > 0);
  lazy.search('', { package: ['0805 SMD'] });
  assert.equal(lazy.stats().builds, 1, 'second query must reuse the index');
  lazy.invalidate();
  assert.equal(lazy.stats().built, false);
  lazy.resolve('uno');
  assert.equal(lazy.stats().builds, 2);
});

test('0809/0814/0820: pin-set helper compares unique pin ids', () => {
  assert.equal(samePinSet({ pins: ['1', '2'] }, { pins: ['2', '1'] }), true);
  assert.equal(samePinSet({ pins: ['1', '2'] }, { pins: ['1'] }), false);
  assert.equal(samePinSet({}, {}), true);
});
