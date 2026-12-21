import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLogs, getLogRetention, getRecentLogs, logEvent, pruneLogs } from '../src/studio/diagnostics.ts';
import {
  DEFAULT_RETENTION_SETTINGS,
  RETENTION_DATA_CLASSES,
  RETENTION_SETTINGS_KEY,
  RetentionController,
  applyRetentionSettings,
  applyRetentionToEntries,
  describeRetentionSettings,
  isRetentionExpired,
  loadRetentionSettings,
  resolveRetention,
  sanitizeRetentionSettings,
  saveRetentionSettings,
  splitRetention,
  type RetentionDataClass,
  type RetentionStorage
} from '../src/studio/observability-retention.ts';

function memoryStorage(seed: Record<string, string> = {}): RetentionStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    }
  };
}

test('defaults cover every data class and sanitize to the same shape', () => {
  const clean = sanitizeRetentionSettings(undefined);
  assert.deepEqual(RETENTION_DATA_CLASSES, ['autosave', 'diagnostic_logs', 'captures', 'collab_history']);
  for (const dataClass of RETENTION_DATA_CLASSES) assert.ok(clean.policies[dataClass]);
  assert.equal(clean.policies.diagnostic_logs.maxEntries, 200);
  assert.equal(clean.policies.collab_history.maxAgeDays, 90);
});

test('values are clamped to per-class safety limits', () => {
  const clean = sanitizeRetentionSettings({
    policies: {
      diagnostic_logs: { maxAgeDays: 99999, maxEntries: 5 },
      autosave: { maxAgeDays: 0, maxEntries: 999999 },
      captures: { maxAgeDays: null, maxEntries: null },
      collab_history: { maxAgeDays: -4, maxEntries: -1 }
    }
  });
  assert.equal(clean.policies.diagnostic_logs.maxAgeDays, 365);
  assert.equal(clean.policies.diagnostic_logs.maxEntries, 10);
  assert.equal(clean.policies.autosave.maxAgeDays, 1);
  assert.equal(clean.policies.autosave.maxEntries, 10000);
  assert.equal(clean.policies.captures.maxAgeDays, null);
  assert.equal(clean.policies.captures.maxEntries, null);
  assert.equal(clean.policies.collab_history.maxAgeDays, 1);
  assert.equal(clean.policies.collab_history.maxEntries, 1);
});

test('the log ring cannot be configured to unlimited entries', () => {
  const clean = sanitizeRetentionSettings({ diagnostic_logs: { maxEntries: null } });
  assert.equal(clean.policies.diagnostic_logs.maxEntries, 200);
});

test('settings persist and corrupt storage falls back to defaults', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadRetentionSettings(storage), sanitizeRetentionSettings(DEFAULT_RETENTION_SETTINGS));
  const custom = sanitizeRetentionSettings({ policies: { captures: { maxAgeDays: 30, maxEntries: 5 } } });
  assert.equal(saveRetentionSettings(storage, custom), true);
  assert.match(storage.data.get(RETENTION_SETTINGS_KEY) ?? '', /schemarick-retention-settings/);
  assert.equal(loadRetentionSettings(storage).policies.captures.maxAgeDays, 30);

  storage.data.set(RETENTION_SETTINGS_KEY, 'not json');
  assert.deepEqual(loadRetentionSettings(storage), sanitizeRetentionSettings(DEFAULT_RETENTION_SETTINGS));
});

test('resolved policy distinguishes configured values from defaults', () => {
  const settings = sanitizeRetentionSettings({ policies: { captures: { maxAgeDays: 30, maxEntries: 5 } } });
  assert.equal(resolveRetention('captures', settings).source, 'configured');
  assert.equal(resolveRetention('captures', settings).maxAgeDays, 30);
  assert.equal(resolveRetention('autosave', settings).source, 'default');
});

test('expiry checks age limits and treats unlimited as never expired', () => {
  const day = 24 * 60 * 60 * 1000;
  assert.equal(isRetentionExpired(0, 30, 31 * day), true);
  assert.equal(isRetentionExpired(0, 30, 29 * day), false);
  assert.equal(isRetentionExpired(0, null, 10000 * day), false);
  assert.equal(isRetentionExpired(Number.NaN, 30, 31 * day), false);
});

test('entry trimming drops expired records and keeps the newest N', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;
  const entries = [
    { id: 'old', at: 10 * day },
    { id: 'mid', at: 80 * day },
    { id: 'new', at: 90 * day },
    { id: 'newest', at: 99 * day }
  ];
  const kept = applyRetentionToEntries(entries, { maxAgeDays: 30, maxEntries: 2 }, (entry) => entry.at, now);
  assert.deepEqual(kept.map((entry) => entry.id), ['new', 'newest']);

  const split = splitRetention(entries, { maxAgeDays: 30, maxEntries: 2 }, (entry) => entry.at, now);
  assert.deepEqual(split.keep.map((entry) => entry.id), ['new', 'newest']);
  assert.deepEqual(split.remove.map((entry) => entry.id), ['old', 'mid']);

  const unlimited = applyRetentionToEntries(entries, { maxAgeDays: null, maxEntries: null }, (entry) => entry.at, now);
  assert.equal(unlimited.length, 4);
});

test('age-based log pruning removes only entries older than the policy', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;
  clearLogs();
  logEvent('INFO', 'test', 'old entry', 10 * day);
  logEvent('INFO', 'test', 'recent entry', 99 * day);
  assert.equal(getRecentLogs(10).length, 2);
  assert.equal(pruneLogs(30, now), 1);
  assert.deepEqual(getRecentLogs(10).map((entry) => entry.message), ['recent entry']);
  assert.equal(pruneLogs(null, now), 0);
  clearLogs();
});

test('the controller applies every data-class policy to registered stores', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;
  const settings = sanitizeRetentionSettings({
    autosave: { maxAgeDays: 30, maxEntries: 2 },
    diagnostic_logs: { maxAgeDays: null, maxEntries: 10 },
    captures: { maxAgeDays: 30, maxEntries: null },
    collab_history: { maxAgeDays: null, maxEntries: 2 }
  });
  const controller = new RetentionController(settings);
  const makeStore = (dataClass: RetentionDataClass, entries: Array<{ id: string; at: number }>) => {
    const removed: string[] = [];
    const adapter = {
      dataClass,
      list: () => entries,
      timestampOf: (entry: { id: string; at: number }) => entry.at,
      remove: (items: readonly { id: string; at: number }[]) => {
        for (const item of items) removed.push(item.id);
      }
    };
    return { adapter, removed };
  };
  const autosave = makeStore('autosave', [{ id: 'a-old', at: 10 * day }, { id: 'a-mid', at: 80 * day }, { id: 'a-new', at: 90 * day }]);
  const logs = makeStore('diagnostic_logs', Array.from({ length: 12 }, (_v, i) => ({ id: `l${i}`, at: (89 + i) * day })));
  const captures = makeStore('captures', [{ id: 'c-old', at: 10 * day }, { id: 'c-new', at: 90 * day }]);
  const collab = makeStore('collab_history', [{ id: 'h1', at: 90 * day }, { id: 'h2', at: 91 * day }, { id: 'h3', at: 92 * day }]);
  for (const store of [autosave, logs, captures, collab]) controller.register(store.adapter);

  const results = controller.run(now);
  assert.deepEqual(results.map((result) => [result.dataClass, result.removed, result.skipped]), [
    ['autosave', 1, false],
    ['diagnostic_logs', 2, false],
    ['captures', 1, false],
    ['collab_history', 1, false]
  ]);
  assert.deepEqual(autosave.removed, ['a-old']);
  assert.deepEqual(logs.removed, ['l0', 'l1']);
  assert.deepEqual(captures.removed, ['c-old']);
  assert.deepEqual(collab.removed, ['h1']);

  const unregister = controller.register(makeStore('captures', []).adapter);
  unregister();
  assert.equal(controller.run(now).find((result) => result.dataClass === 'captures')?.skipped, true);
});

test('applying settings wires the diagnostic log ring and can be restored', () => {
  const previous = getLogRetention();
  const settings = sanitizeRetentionSettings({ diagnostic_logs: { maxEntries: 50 } });
  assert.deepEqual(applyRetentionSettings(settings), { logEntries: 50, prunedLogs: 0 });
  assert.equal(getLogRetention(), 50);
  applyRetentionSettings(DEFAULT_RETENTION_SETTINGS);
  assert.equal(getLogRetention(), DEFAULT_RETENTION_SETTINGS.policies.diagnostic_logs.maxEntries ?? previous);
});

test('the summary names every class and its effective limits', () => {
  const text = describeRetentionSettings(DEFAULT_RETENTION_SETTINGS);
  for (const dataClass of RETENTION_DATA_CLASSES) assert.match(text, new RegExp(dataClass));
  assert.match(text, /max 200 entries/);
  assert.match(text, /90 days/);
});
