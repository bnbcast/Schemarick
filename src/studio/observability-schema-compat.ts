/* Project-schema backward-compatibility policy harness (hardening 0968).
 *
 * The 3-year guarantee is enforced by two things this module makes explicit:
 *   1. every archived project fixture must migrate to the latest schema through
 *      the sequential migrations in project-schema.ts, and
 *   2. a save/load round-trip must preserve every unknown top-level field, so a
 *      project written by a newer app survives an older one.
 *
 * It is pure and Node-testable; the archived fixtures live in
 * tests/observability-schema-compatibility.test.ts.
 */
import {
  KNOWN_PROJECT_FIELDS,
  LATEST_PROJECT_SCHEMA,
  PROJECT_SCHEMA_NAME,
  migrateProjectDocument,
  roundTripProjectDocument
} from './project-schema.ts';

/** Minimum support window promised for project documents. */
export const SCHEMA_SUPPORT_YEARS = 3;
export const SCHEMA_SUPPORT_MS = SCHEMA_SUPPORT_YEARS * 365.25 * 24 * 60 * 60 * 1000;

export const SCHEMA_SUPPORT_POLICY = Object.freeze({
  minimumYears: SCHEMA_SUPPORT_YEARS,
  documentSchema: PROJECT_SCHEMA_NAME,
  latestVersion: LATEST_PROJECT_SCHEMA,
  migrationModule: 'src/studio/project-schema.ts',
  rules: Object.freeze([
    'A document saved by any release is readable by releases published within 3 years.',
    'Migrations run sequentially vN -> vN+1 and abort with a visible error, never a half-loaded board.',
    'Unknown future top-level fields survive a load/save round-trip.',
    'A document from a newer schema than the app is rejected with an update message.',
    'Every historical schema version keeps an archived fixture that must migrate cleanly.'
  ])
});

export interface ArchivedProjectFixture {
  /** Stable fixture id, e.g. `v1-2023-legacy`. */
  id: string;
  /** App version that wrote the document. */
  appVersion: string;
  /** ISO timestamp when it was archived. */
  savedAt: string;
  document: unknown;
}

export interface FixtureCompatibilityResult {
  id: string;
  ok: boolean;
  fromVersion: number | null;
  toVersion: number;
  applied: number[];
  preservedFields: string[];
  error?: string;
}

export interface CompatibilityReport {
  ok: boolean;
  latestSchema: number;
  checked: number;
  failures: number;
  results: FixtureCompatibilityResult[];
}

/** True when a document archived at `savedAt` is inside the 3-year support window. */
export function isWithinSchemaSupportWindow(savedAt: string, now: Date = new Date()): boolean {
  const saved = Date.parse(savedAt);
  const at = now.getTime();
  if (!Number.isFinite(saved) || !Number.isFinite(at)) return false;
  if (saved > at) return false;
  return at - saved <= SCHEMA_SUPPORT_MS;
}

/** Unknown top-level keys of a raw document (they must survive a round-trip). */
export function unknownTopLevelFields(document: unknown): string[] {
  if (!document || typeof document !== 'object' || Array.isArray(document)) return [];
  const known = new Set(KNOWN_PROJECT_FIELDS);
  return Object.keys(document as Record<string, unknown>)
    .filter((key) => !known.has(key))
    .sort();
}

/** Migrate and round-trip every archived fixture, reporting per-fixture failures. */
export function checkArchivedProjectCompatibility(fixtures: readonly ArchivedProjectFixture[]): CompatibilityReport {
  const results: FixtureCompatibilityResult[] = [];
  for (const fixture of fixtures) {
    const migrated = migrateProjectDocument(fixture.document);
    if (!migrated.ok) {
      results.push({
        id: fixture.id,
        ok: false,
        fromVersion: null,
        toVersion: LATEST_PROJECT_SCHEMA,
        applied: [],
        preservedFields: [],
        error: migrated.error
      });
      continue;
    }
    const roundTrip = roundTripProjectDocument(fixture.document);
    if (!roundTrip.ok) {
      results.push({
        id: fixture.id,
        ok: false,
        fromVersion: migrated.fromVersion,
        toVersion: migrated.toVersion,
        applied: migrated.applied,
        preservedFields: [],
        error: roundTrip.error
      });
      continue;
    }
    const preservedFields = roundTrip.preserved ?? [];
    const expectedUnknown = unknownTopLevelFields(fixture.document);
    const lost = expectedUnknown.filter((key) => !preservedFields.includes(key));
    results.push({
      id: fixture.id,
      ok: lost.length === 0,
      fromVersion: migrated.fromVersion,
      toVersion: migrated.toVersion,
      applied: migrated.applied,
      preservedFields,
      ...(lost.length ? { error: `round-trip lost unknown fields: ${lost.join(', ')}` } : {})
    });
  }
  const failures = results.filter((result) => !result.ok).length;
  return {
    ok: fixtures.length > 0 && failures === 0,
    latestSchema: LATEST_PROJECT_SCHEMA,
    checked: fixtures.length,
    failures,
    results
  };
}

export function summarizeCompatibilityReport(report: CompatibilityReport): string {
  if (!report.checked) return 'schema compatibility: no fixtures checked';
  const versions = [...new Set(report.results.map((result) => `v${result.fromVersion ?? '?'}->v${result.toVersion}`))].join(', ');
  return report.ok
    ? `schema compatibility OK: ${report.checked} fixture(s) ${versions} (latest v${report.latestSchema})`
    : `schema compatibility FAILED: ${report.failures}/${report.checked} fixture(s) (${versions})`;
}
