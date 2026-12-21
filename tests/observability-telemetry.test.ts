import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getTelemetryConsent, reportError, setConnectivityProbe, setErrorTrackingSink, setTelemetryCategoryGate, setTelemetryConsent } from '../src/studio/diagnostics.ts';
import {
  DEFAULT_TELEMETRY_PREFERENCES,
  TELEMETRY_SETTINGS_KEY,
  applyTelemetryPreferences,
  createHttpTelemetrySink,
  describeTelemetryFields,
  getActiveTelemetryPreferences,
  initializeTelemetry,
  isTelemetryCategoryEnabled,
  loadTelemetryPreferences,
  preferencesToConsent,
  sanitizeTelemetryPreferences,
  saveTelemetryPreferences,
  sendTelemetry,
  updateTelemetryPreferences,
  validateTelemetryEndpoint,
  type FetchLike,
  type TelemetryStorage
} from '../src/studio/observability-telemetry.ts';
import { KILL_SWITCH_STORAGE_KEY } from '../src/studio/observability-kill-switch.ts';

function memoryStorage(seed: Record<string, string> = {}): TelemetryStorage & { data: Map<string, string> } {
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

interface FetchCall {
  url: string;
  body: string;
}

function fakeFetch(calls: FetchCall[], behaviour: 'ok' | 'fail' | 'reject' = 'ok'): FetchLike {
  return async (url, init) => {
    calls.push({ url, body: init.body });
    if (behaviour === 'reject') throw new Error('network down');
    if (behaviour === 'fail') return { ok: false, status: 503 };
    return { ok: true, status: 200 };
  };
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

afterEach(() => {
  setConnectivityProbe(null);
  setTelemetryConsent('denied');
  setTelemetryCategoryGate(null);
  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES });
  setErrorTrackingSink(null);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test('preferences are opt-in and sanitize unknown input', () => {
  const defaults = sanitizeTelemetryPreferences(undefined);
  assert.equal(defaults.enabled, false);
  assert.equal(defaults.crashReports, true);
  assert.equal(defaults.usageEvents, false);
  assert.equal(preferencesToConsent(defaults), 'denied');
  assert.equal(preferencesToConsent({ ...defaults, enabled: true }), 'granted');

  const coerced = sanitizeTelemetryPreferences({ enabled: 'yes', crashReports: false, usageEvents: true, extra: 1 });
  assert.equal(coerced.enabled, false);
  assert.equal(coerced.crashReports, false);
  assert.equal(coerced.usageEvents, true);
  assert.equal('extra' in coerced, false);
});

test('preferences persist under the versioned key and survive corrupt storage', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadTelemetryPreferences(storage), { ...DEFAULT_TELEMETRY_PREFERENCES });
  assert.equal(saveTelemetryPreferences(storage, { ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true }), true);
  assert.match(storage.data.get(TELEMETRY_SETTINGS_KEY) ?? '', /schemarick-telemetry-settings/);
  assert.equal(loadTelemetryPreferences(storage).enabled, true);

  storage.data.set(TELEMETRY_SETTINGS_KEY, '{broken');
  assert.equal(loadTelemetryPreferences(storage).enabled, false);
});

test('applying preferences drives the diagnostics consent gate immediately', () => {
  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true });
  assert.equal(getTelemetryConsent(), 'granted');
  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES, enabled: false });
  assert.equal(getTelemetryConsent(), 'denied');
});

test('updating preferences persists and applies the new consent', () => {
  const storage = memoryStorage();
  const next = updateTelemetryPreferences({ enabled: true, usageEvents: true }, storage);
  assert.equal(next.enabled, true);
  assert.equal(getTelemetryConsent(), 'granted');
  assert.equal(loadTelemetryPreferences(storage).usageEvents, true);
  assert.equal(getActiveTelemetryPreferences().enabled, true);
});

test('category gating respects the master switch, category toggles, and the kill switch', () => {
  const base = { ...DEFAULT_TELEMETRY_PREFERENCES };
  assert.equal(isTelemetryCategoryEnabled('crash_reports', { ...base, enabled: true }), true);
  assert.equal(isTelemetryCategoryEnabled('crash_reports', { ...base, enabled: true, crashReports: false }), false);
  assert.equal(isTelemetryCategoryEnabled('usage_events', { ...base, enabled: true }), false);
  assert.equal(isTelemetryCategoryEnabled('usage_events', { ...base, enabled: true, usageEvents: true }), true);
  assert.equal(isTelemetryCategoryEnabled('crash_reports', base), false);

  const storage = memoryStorage({ [KILL_SWITCH_STORAGE_KEY]: JSON.stringify({ disable: ['telemetry.error-tracking'] }) });
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  assert.equal(isTelemetryCategoryEnabled('crash_reports', { ...base, enabled: true }), false);
  assert.equal(isTelemetryCategoryEnabled('performance_metrics', { ...base, enabled: true }), true);
});

test('the field description is transparent and lists prohibited data', () => {
  const text = describeTelemetryFields();
  for (const field of ['event', 'sessionId', 'appVersion', 'wasmMode', 'message', 'metrics']) assert.match(text, new RegExp(field));
  assert.match(text, /Never collected/);
  assert.match(text, /Net names/);
  assert.match(text, /MPNs/);
});

test('endpoint validation accepts https and localhost http only', () => {
  assert.equal(validateTelemetryEndpoint('https://telemetry.example.com/collect'), 'https://telemetry.example.com/collect');
  assert.equal(validateTelemetryEndpoint('http://localhost:4318/v1/logs'), 'http://localhost:4318/v1/logs');
  assert.equal(validateTelemetryEndpoint('http://telemetry.example.com/collect'), null);
  assert.equal(validateTelemetryEndpoint('not a url'), null);
  assert.equal(validateTelemetryEndpoint(''), null);
  assert.equal(validateTelemetryEndpoint(null), null);
});

test('the HTTP sink posts sanitized JSON once and reports the outcome', async () => {
  const calls: FetchCall[] = [];
  const outcomes: Array<{ ok: boolean; status?: number | undefined }> = [];
  const sink = createHttpTelemetrySink('https://telemetry.example.com/collect', {
    fetchImpl: fakeFetch(calls),
    onResult: (outcome) => outcomes.push(outcome)
  });
  assert.ok(sink);
  sink!({ event: 'error', timestamp: 't', sessionId: 's', appVersion: '1', gitCommit: 'abc', browser: 'Chromium', os: 'Windows', wasmMode: 'wasm', message: 'boom' });
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.url, 'https://telemetry.example.com/collect');
  assert.match(calls[0]!.body, /"event":"error"/);
  assert.deepEqual(outcomes, [{ ok: true, status: 200 }]);
});

test('the HTTP sink swallows failures and never throws', async () => {
  const calls: FetchCall[] = [];
  const outcomes: Array<{ ok: boolean; error?: string }> = [];
  const sink = createHttpTelemetrySink('https://telemetry.example.com/collect', {
    fetchImpl: fakeFetch(calls, 'reject'),
    onResult: (outcome) => outcomes.push(outcome)
  });
  assert.doesNotThrow(() => sink!({ event: 'e', timestamp: 't', sessionId: 's', appVersion: '1', gitCommit: 'c', browser: 'B', os: 'O', wasmMode: 'unknown' }));
  await tick();
  assert.equal(outcomes[0]?.ok, false);
  assert.match(outcomes[0]?.error ?? '', /network down/);
});

test('initializeTelemetry registers the transport and forwards only after opt-in', async () => {
  const storage = memoryStorage();
  saveTelemetryPreferences(storage, { ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true });
  const calls: FetchCall[] = [];
  initializeTelemetry({ storage, endpoint: 'https://telemetry.example.com/collect', fetchImpl: fakeFetch(calls) });

  assert.equal(sendTelemetry('crash_reports', 'error', { level: 'ERROR', module: 'drc', message: 'boom', metrics: { 'drc.ms': 12, 'net names': 3 } }), true);
  await tick();
  assert.equal(calls.length, 1);
  const payload = JSON.parse(calls[0]!.body) as Record<string, unknown>;
  assert.equal(payload.event, 'error');
  assert.equal(payload.level, 'ERROR');
  assert.deepEqual(payload.metrics, { drcms: 12 });
  assert.equal('schematic' in payload, false);
});

test('reportError honours the crash-report category toggle', () => {
  const seen: string[] = [];
  setErrorTrackingSink((payload) => seen.push(payload.event));
  setConnectivityProbe(() => true);
  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true, crashReports: false });
  reportError('ERROR', 'drc', new Error('boom'));
  assert.deepEqual(seen, []);

  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true, crashReports: true });
  reportError('ERROR', 'drc', new Error('boom'));
  reportError('WARN', 'drc', new Error('not forwarded'));
  assert.deepEqual(seen, ['error']);
});

test('offline, opted-out, and killed sessions never forward or queue', async () => {
  const storage = memoryStorage();
  saveTelemetryPreferences(storage, { ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true });
  const calls: FetchCall[] = [];
  initializeTelemetry({ storage, endpoint: 'https://telemetry.example.com/collect', fetchImpl: fakeFetch(calls) });

  setConnectivityProbe(() => false);
  assert.equal(sendTelemetry('crash_reports', 'offline.event'), false);
  setConnectivityProbe(() => true);
  assert.equal(sendTelemetry('crash_reports', 'online.event'), true);
  await tick();

  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES, enabled: false });
  assert.equal(sendTelemetry('crash_reports', 'opted.out.event'), false);
  await tick();

  applyTelemetryPreferences({ ...DEFAULT_TELEMETRY_PREFERENCES, enabled: true });
  const killStorage = memoryStorage({ [KILL_SWITCH_STORAGE_KEY]: JSON.stringify({ disable: ['telemetry.error-tracking'] }) });
  Object.defineProperty(globalThis, 'localStorage', { value: killStorage, configurable: true });
  assert.equal(sendTelemetry('crash_reports', 'killed.event'), false);
  await tick();

  assert.deepEqual(calls.map((call) => JSON.parse(call.body).event), ['online.event']);
});
