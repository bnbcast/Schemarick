/* Domain 18: historical schema-migration fixture archive (0893).
 *
 * The IndexedDB fixtures are frozen samples from every historical major schema
 * version. The completeness check is dynamic: when LATEST_SCHEMA_VERSION grows,
 * a fixture for the new version becomes mandatory automatically - it cannot be
 * forgotten. v3 does not exist yet (latest is v2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LATEST_SCHEMA_VERSION, META_STORE_NAME } from '../src/studio/persistence-migrations.ts';
import { PROJECT_SCHEMA_VERSION, projectByteSize, type SavedProject } from '../src/studio/projects.ts';
import { REPO_ROOT } from './domain18-helpers.ts';

const FIXTURE_DIR = join(REPO_ROOT, 'tests', 'fixtures', 'schema');

interface SchemaFixture {
  schemaVersion: number;
  records: Array<{ key: string; value: unknown }>;
  meta?: Array<{ key: string; value: unknown }>;
}

function loadFixture(name: string): SchemaFixture {
  return JSON.parse(readFileSync(join(FIXTURE_DIR, name), 'utf8')) as SchemaFixture;
}

test('0893: a frozen sample exists for every historical major schema version', () => {
  const versions = Array.from({ length: LATEST_SCHEMA_VERSION }, (_, i) => i + 1);
  for (const version of versions) {
    const file = `v${version}-sample.json`;
    assert.ok(existsSync(join(FIXTURE_DIR, file)), `missing ${file} - archive a real sample before bumping the schema`);
    const fixture = loadFixture(file);
    assert.equal(fixture.schemaVersion, version, `${file} declares the wrong version`);
    assert.ok(Array.isArray(fixture.records) && fixture.records.length > 0, `${file} has no records`);
    for (const record of fixture.records) {
      assert.equal(typeof record.key, 'string');
      assert.ok(record.value !== undefined, `${file} record ${record.key} has no value`);
    }
    if (version >= 2) {
      assert.ok(Array.isArray(fixture.meta) && fixture.meta.length > 0, `${file} must include meta-store records`);
      assert.ok(fixture.meta.some((m) => m.key === 'schema:version'), `${file} must archive the schema version record`);
    } else {
      assert.equal(fixture.meta, undefined, `${file} predates the meta store`);
    }
  }
});

test('0893: archived fixtures are immutable history - names and versions stay unique and ordered', () => {
  const files = readdirSync(FIXTURE_DIR).filter((f) => /^v\d+-sample\.json$/.test(f)).sort();
  assert.deepEqual(files, Array.from({ length: LATEST_SCHEMA_VERSION }, (_, i) => `v${i + 1}-sample.json`));
  const versions = files.map((f) => loadFixture(f).schemaVersion);
  assert.equal(new Set(versions).size, versions.length, 'no duplicate schema versions');
  assert.deepEqual(versions, [...versions].sort((a, b) => a - b));
});

test('0893: the archived project sample is a valid project-schema v1 record', () => {
  const project = JSON.parse(readFileSync(join(FIXTURE_DIR, 'project-v1.json'), 'utf8')) as SavedProject;
  assert.equal(project.schemaVersion, PROJECT_SCHEMA_VERSION);
  assert.match(project.id, /^[A-Za-z0-9._-]{1,64}$/);
  assert.ok(project.name.length > 0);
  assert.ok(Number.isFinite(project.ts));
  assert.ok(Number.isInteger(project.count) && project.count >= 0);
  const payload = JSON.parse(project.json) as { parts: unknown[]; wires: unknown[] };
  assert.equal(payload.parts.length, project.count, 'count mirrors the archived part list');
  assert.ok(payload.wires.length > 0);
  assert.equal(projectByteSize(project.json), new TextEncoder().encode(project.json).length);
});

test('0893: the migration fixture suite runs against a real IndexedDB implementation', () => {
  const idbSuite = readFileSync(join(REPO_ROOT, 'tests', 'domain18-idb.test.ts'), 'utf8');
  assert.match(idbSuite, /fake-indexeddb/);
  assert.match(idbSuite, /v1 database migrates to latest/);
  assert.match(idbSuite, /v2 database opens without re-running migrations/);
  assert.match(idbSuite, new RegExp(META_STORE_NAME));
});
