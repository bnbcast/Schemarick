import test from 'node:test';
import assert from 'node:assert/strict';
import { LATEST_PROJECT_SCHEMA, migrateProjectDocument } from '../src/studio/project-schema.ts';

const v1 = () => ({
  schema: 'schemarick/circuit',
  version: 1,
  instances: [{ k: 'U1', slug: 'uno', x: 10, y: 20, params: { ohms: 1000 } }],
  wires: [{ a: { k: 'U1', pin: 'D13' }, b: { k: 'D1', pin: 'A' } }],
  code: 'void setup() {}'
});

test('v1 documents migrate sequentially to the latest schema', () => {
  const res = migrateProjectDocument(v1());
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.fromVersion, 1);
  assert.equal(res.toVersion, LATEST_PROJECT_SCHEMA);
  assert.deepEqual(res.applied, [1]);
  assert.equal(res.document.version, 2);
  assert.equal(res.document.schema, 'schemarick/circuit');
  const inst = (res.document.instances as Array<Record<string, unknown>>)[0];
  assert.equal(inst?.rot, 0);
  assert.equal(inst?.scale, 1);
  assert.deepEqual(inst?.params, { ohms: 1000 });
  assert.deepEqual(res.document.files, { 'main.ino': 'void setup() {}' });
  assert.equal((res.document.wires as unknown[]).length, 1);
});

test('a missing version is treated as legacy v1, and migration is idempotent', () => {
  const first = migrateProjectDocument({ instances: [], code: 'x' });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.fromVersion, 1);
  const second = migrateProjectDocument(first.document);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.fromVersion, 2);
  assert.deepEqual(second.applied, []);
  assert.deepEqual(second.document, first.document);
});

test('current v2 documents pass through preserving unknown forward-compatible fields', () => {
  const doc = { schema: 'schemarick/circuit', version: 2, instances: [], wires: [], vendorExt: { keep: true } };
  const res = migrateProjectDocument(doc);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.applied, []);
  assert.deepEqual(res.document.vendorExt, { keep: true });
  assert.deepEqual(res.document, doc);
});

test('documents from a newer app are rejected instead of half-parsed', () => {
  const res = migrateProjectDocument({ version: 99, instances: [] });
  assert.equal(res.ok, false);
  if (res.ok) return;
  assert.match(res.error, /newer than this app/);
});

test('malformed documents are rejected with actionable errors', () => {
  for (const bad of [null, undefined, 42, 'x', [], {}, { instances: 'nope' }, { instances: [], version: 0 }, { instances: [], version: 1.5 }, { instances: [], schema: 'other/format' }]) {
    const res = migrateProjectDocument(bad);
    assert.equal(res.ok, false, `should reject ${JSON.stringify(bad)}`);
  }
});

test('prototype-polluting keys are stripped during migration', () => {
  const payload = JSON.parse('{"version":1,"instances":[{"k":"U1","__proto__":{"polluted":true}}],"constructor":"bad","deep":{"prototype":{"x":1},"ok":2}}');
  const res = migrateProjectDocument(payload);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(Object.prototype.hasOwnProperty.call(res.document, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(res.document.deep, 'prototype'), false);
  assert.deepEqual(res.document.deep, { ok: 2 });
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});
