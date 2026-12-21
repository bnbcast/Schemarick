import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTOSAVE_KEY,
  AUTOSAVE_TIMESTAMP_KEY,
  applyStartupRetention,
  createJsonArrayStorageAdapter,
  noteAutosaveTimestamp,
  pruneAutosave,
  retentionPolicyFor,
  splitRetention,
  type WebStorageLike
} from '../src/studio/retention-storage.ts';
import { RETENTION_SETTINGS_KEY, applyRetentionSettings, sanitizeRetentionSettings } from '../src/studio/observability-retention.ts';
import { getLogRetention } from '../src/studio/diagnostics.ts';

function memoryStorage(seed: Record<string, string> = {}): WebStorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); }
  };
}

const day = 24 * 60 * 60 * 1000;

test('JSON-array adapter lists entries and removes only the selected ones', () => {
  const storage = memoryStorage({
    'cap:v1': JSON.stringify([{ id: 'a', at: 1 }, { id: 'b', at: 2 }, { id: 'c', at: 3 }])
  });
  const adapter = createJsonArrayStorageAdapter<{ id: string; at: number }>({
    dataClass: 'captures',
    storage,
    key: 'cap:v1',
    timestampOf: (entry) => entry.at
  });
  const entries = adapter.list();
  assert.deepEqual(entries.map((entry) => entry.id), ['a', 'b', 'c']);
  assert.equal(adapter.remove([entries[0] as { id: string; at: number }]), 1);
  assert.deepEqual(JSON.parse(storage.data.get('cap:v1') ?? '[]').map((entry: { id: string }) => entry.id), ['b', 'c']);
  assert.equal(adapter.remove([]), 0);

  storage.data.set('cap:v1', 'not json');
  assert.deepEqual(adapter.list(), []);
});

test('autosave timestamp is recorded and a stale snapshot is pruned by policy', () => {
  const storage = memoryStorage({ [AUTOSAVE_KEY]: '{"instances":[]}' });
  const now = 100 * day;
  assert.equal(noteAutosaveTimestamp(storage, 10 * day), true);

  const unlimited = pruneAutosave(storage, undefined, now);
  assert.equal(unlimited.pruned, false);
  assert.equal(unlimited.policy.maxAgeDays, null);

  const oneDay = sanitizeRetentionSettings({ autosave: { maxAgeDays: 1, maxEntries: 50 } });
  const stale = pruneAutosave(storage, oneDay, now);
  assert.equal(stale.pruned, true);
  assert.equal(stale.ageDays, 90);
  assert.equal(storage.data.has(AUTOSAVE_KEY), false);
  assert.equal(storage.data.has(AUTOSAVE_TIMESTAMP_KEY), false);

  const fresh = memoryStorage({ [AUTOSAVE_KEY]: 'x', [AUTOSAVE_TIMESTAMP_KEY]: String(now - 1000) });
  assert.equal(pruneAutosave(fresh, oneDay, now).pruned, false);

  const noTimestamp = memoryStorage({ [AUTOSAVE_KEY]: 'x' });
  assert.equal(pruneAutosave(noTimestamp, oneDay, now).pruned, false);
  assert.equal(noTimestamp.data.get(AUTOSAVE_KEY), 'x');

  const noStorage = pruneAutosave(null, oneDay, now);
  assert.equal(noStorage.pruned, false);
  assert.equal(noStorage.ageDays, null);
});

test('startup retention applies the persisted policy to logs and autosave', () => {
  const previousLogs = getLogRetention();
  const now = 100 * day;
  const settings = sanitizeRetentionSettings({
    diagnostic_logs: { maxAgeDays: null, maxEntries: 50 },
    autosave: { maxAgeDays: 2, maxEntries: 10 }
  });
  const storage = memoryStorage({
    [RETENTION_SETTINGS_KEY]: JSON.stringify(settings),
    [AUTOSAVE_KEY]: '{}',
    [AUTOSAVE_TIMESTAMP_KEY]: String(now - 5 * day)
  });
  const result = applyStartupRetention(storage, now);
  assert.equal(result.logs.logEntries, 50);
  assert.equal(getLogRetention(), 50);
  assert.equal(result.autosave.pruned, true);
  assert.equal(storage.data.has(AUTOSAVE_KEY), false);

  assert.equal(retentionPolicyFor('captures', storage).maxEntries, 20);
  applyRetentionSettings(sanitizeRetentionSettings({ diagnostic_logs: { maxEntries: previousLogs } }));
});

test('splitRetention is re-exported for store callers', () => {
  const split = splitRetention([{ at: 1 }, { at: 2 }, { at: 3 }], { maxAgeDays: null, maxEntries: 2 }, (entry) => entry.at, 10);
  assert.deepEqual(split.keep.map((entry) => entry.at), [2, 3]);
  assert.deepEqual(split.remove.map((entry) => entry.at), [1]);
});
