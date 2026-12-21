import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCHEMA_SUPPORT_POLICY,
  SCHEMA_SUPPORT_YEARS,
  checkArchivedProjectCompatibility,
  isWithinSchemaSupportWindow,
  summarizeCompatibilityReport,
  unknownTopLevelFields,
  type ArchivedProjectFixture
} from '../src/studio/observability-schema-compat.ts';
import { LATEST_PROJECT_SCHEMA } from '../src/studio/project-schema.ts';

/* Archived documents representing what old releases wrote. Keep every entry:
 * each historical schema version must stay openable forever. */
const ARCHIVED: ArchivedProjectFixture[] = [
  {
    id: 'v1-2023-legacy-flat',
    appVersion: '1.0.0',
    savedAt: '2023-06-01T00:00:00.000Z',
    document: {
      instances: [
        { k: 'R1', slug: 'r-1k', x: 12, y: 8 },
        { k: 'U1', slug: 'uno', params: { pins: [1, 2] } }
      ],
      wires: [{ a: { k: 'R1', pin: 1 }, b: { k: 'U1', pin: 'D2' } }],
      code: 'void setup() {}'
    }
  },
  {
    id: 'v1-2024-with-vendor-fields',
    appVersion: '2.1.0',
    savedAt: '2024-03-15T00:00:00.000Z',
    document: {
      schema: 'schemarick/circuit',
      version: 1,
      instances: [{ k: 'C1', slug: 'c-100n', rot: 90, scale: 2 }],
      files: { 'main.ino': 'void loop() {}' },
      vendorExt: { thermal: { maxC: 85 } },
      metadata: { author: 'archived' }
    }
  },
  {
    id: 'v2-2026-current',
    appVersion: '3.5.2',
    savedAt: '2026-12-01T00:00:00.000Z',
    document: {
      schema: 'schemarick/circuit',
      version: 2,
      instances: [],
      wires: [],
      sheetStack: [{ id: 'sheet-1' }]
    }
  }
];

test('the support policy encodes the 3-year guarantee and the latest schema', () => {
  assert.equal(SCHEMA_SUPPORT_YEARS, 3);
  assert.equal(SCHEMA_SUPPORT_POLICY.minimumYears, 3);
  assert.equal(SCHEMA_SUPPORT_POLICY.latestVersion, LATEST_PROJECT_SCHEMA);
  assert.equal(SCHEMA_SUPPORT_POLICY.documentSchema, 'schemarick/circuit');
  assert.ok(SCHEMA_SUPPORT_POLICY.rules.length >= 5);
});

test('every archived fixture migrates to the latest schema and preserves unknown fields', () => {
  const report = checkArchivedProjectCompatibility(ARCHIVED);
  assert.equal(report.ok, true, JSON.stringify(report.results, null, 2));
  assert.equal(report.checked, 3);
  assert.equal(report.failures, 0);
  assert.equal(report.latestSchema, LATEST_PROJECT_SCHEMA);

  const legacy = report.results.find((result) => result.id === 'v1-2023-legacy-flat');
  assert.equal(legacy?.fromVersion, 1);
  assert.deepEqual(legacy?.applied, [1]);

  const vendor = report.results.find((result) => result.id === 'v1-2024-with-vendor-fields');
  assert.deepEqual(vendor?.preservedFields, ['vendorExt']);

  const current = report.results.find((result) => result.id === 'v2-2026-current');
  assert.equal(current?.fromVersion, 2);
  assert.deepEqual(current?.applied, []);
  assert.deepEqual(current?.preservedFields, ['sheetStack']);
});

test('a corrupt archived fixture fails the report instead of being skipped', () => {
  const report = checkArchivedProjectCompatibility([
    ...ARCHIVED,
    { id: 'broken', appVersion: '0.9.0', savedAt: '2022-01-01T00:00:00.000Z', document: { version: 1 } }
  ]);
  assert.equal(report.ok, false);
  assert.equal(report.failures, 1);
  assert.match(report.results.find((result) => result.id === 'broken')?.error ?? '', /instances/);
  assert.match(summarizeCompatibilityReport(report), /FAILED: 1\/4/);
});

test('an empty fixture set is not considered a pass', () => {
  const report = checkArchivedProjectCompatibility([]);
  assert.equal(report.ok, false);
  assert.match(summarizeCompatibilityReport(report), /no fixtures/);
});

test('the support window is exactly three years and rejects future timestamps', () => {
  const now = new Date('2026-12-21T00:00:00.000Z');
  assert.equal(isWithinSchemaSupportWindow('2023-12-22T00:00:00.000Z', now), true);
  assert.equal(isWithinSchemaSupportWindow('2023-12-20T00:00:00.000Z', now), false);
  assert.equal(isWithinSchemaSupportWindow('2027-01-01T00:00:00.000Z', now), false);
  assert.equal(isWithinSchemaSupportWindow('not a date', now), false);
});

test('unknown top-level fields are listed deterministically', () => {
  assert.deepEqual(unknownTopLevelFields({ version: 2, instances: [], zeta: 1, alpha: 2 }), ['alpha', 'zeta']);
  assert.deepEqual(unknownTopLevelFields(null), []);
  assert.deepEqual(unknownTopLevelFields([1, 2]), []);
});
