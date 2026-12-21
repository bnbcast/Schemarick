import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSystemHealthSnapshot,
  clearWorkerHealth,
  formatBugReportInfo,
  getLogRetention,
  getWorkerHealth,
  isErrorTrackingActive,
  isOnline,
  percentile,
  reportWorkerHealth,
  setConnectivityProbe,
  setErrorTrackingSink,
  setTelemetryConsent,
  type SystemHealthSnapshot
} from '../src/studio/diagnostics.ts';
import {
  copyTextToClipboard,
  formatAge,
  formatAnomalySummary,
  formatLatencySummary,
  formatStorageSummary,
  formatWorkerHealth,
  summarizeSystemHealth
} from '../src/studio/observability-support.ts';

const baseSnapshot: SystemHealthSnapshot = {
  timestamp: '2026-12-21T00:00:00.000Z',
  build: { appVersion: '3.5.2', gitCommit: 'abc1234', wasmMode: 'wasm' },
  browser: { userAgent: 'UA', browser: 'Chromium', os: 'Windows', online: true, language: 'en-US' },
  capabilities: {
    wasm: 'available',
    webgl2: 'available',
    webgpu: 'unavailable',
    webSerial: 'unavailable',
    sharedArrayBuffer: 'available',
    offscreenCanvas: 'available',
    serviceWorker: 'available',
    indexedDb: 'available',
    webWorker: 'available'
  },
  storage: { usageMb: 10, quotaMb: 100, persisted: true },
  workers: [],
  logs: { entries: 0, capacity: 200 },
  telemetry: { consent: 'denied', errorTrackingActive: false },
  latency: {},
  anomalies: { quota_exceeded: 0, wasm_trap: 0, webgl_context_lost: 0 }
};

afterEach(() => {
  setConnectivityProbe(null);
  setTelemetryConsent('denied');
  setErrorTrackingSink(null);
  clearWorkerHealth();
});

test('health summary is ok for a healthy snapshot and flags the worst problem', () => {
  const healthy = summarizeSystemHealth(baseSnapshot);
  assert.equal(healthy.overall, 'ok');
  assert.equal(healthy.checks.length >= 10, true);

  const missingWebgl = summarizeSystemHealth({
    ...baseSnapshot,
    capabilities: { ...baseSnapshot.capabilities, webgl2: 'unavailable' }
  });
  assert.equal(missingWebgl.overall, 'warn');

  const failedWorker = summarizeSystemHealth({
    ...baseSnapshot,
    workers: [{ name: 'solver', state: 'failed', detail: 'trap', ts: baseSnapshot.timestamp }]
  });
  assert.equal(failedWorker.overall, 'bad');
  assert.match(failedWorker.checks.find((check) => check.id === 'workers')?.detail ?? '', /solver/);
});

test('health summary warns when offline, storage is full, or the build is unknown', () => {
  assert.equal(summarizeSystemHealth({ ...baseSnapshot, browser: { ...baseSnapshot.browser, online: false } }).overall, 'warn');
  assert.equal(summarizeSystemHealth({ ...baseSnapshot, storage: { usageMb: 96, quotaMb: 100, persisted: false } }).overall, 'bad');
  assert.equal(summarizeSystemHealth({ ...baseSnapshot, build: { ...baseSnapshot.build, gitCommit: 'unknown' } }).overall, 'warn');
  assert.equal(
    summarizeSystemHealth({ ...baseSnapshot, anomalies: { quota_exceeded: 2, wasm_trap: 0, webgl_context_lost: 0 } }).overall,
    'warn'
  );
});

test('anomaly, storage, latency, worker, and age formatters stay compact', () => {
  assert.equal(formatAnomalySummary({ quota_exceeded: 2, wasm_trap: 0, webgl_context_lost: 1 }), 'quota 2, WebGL context loss 1');
  assert.equal(formatAnomalySummary({ quota_exceeded: 0, wasm_trap: 0, webgl_context_lost: 0 }), 'none');
  assert.equal(formatStorageSummary({ usageMb: 12.5, quotaMb: 100, persisted: true }), '12.5 MB of 100 MB used - persisted');
  assert.equal(formatStorageSummary({ usageMb: null, quotaMb: null, persisted: null }), '? MB of ? MB used - unknown');
  assert.equal(formatLatencySummary({ count: 0, p50: 0, p95: 0, p99: 0, max: 0 }), 'no samples');
  assert.equal(formatLatencySummary({ count: 4, p50: 1, p95: 2, p99: 3, max: 5 }), 'p50 1 ms · p95 2 ms · p99 3 ms · max 5 ms (n=4)');
  assert.equal(formatWorkerHealth([]), 'No worker reports.');
  assert.match(formatWorkerHealth([{ name: 'solver', state: 'ok', detail: '', ts: baseSnapshot.timestamp }]), /solver: ok/);
  const now = Date.parse('2026-12-21T12:00:00Z');
  assert.equal(formatAge('2026-12-21T11:59:30Z', now), '30s ago');
  assert.equal(formatAge('2026-12-21T11:00:00Z', now), '1h ago');
  assert.equal(formatAge('bad', now), 'unknown');
});

test('clipboard copy prefers the async API, falls back, and reports failure', async () => {
  assert.equal(await copyTextToClipboard('abc', { writeText: async () => undefined }), true);
  assert.equal(await copyTextToClipboard('abc', { writeText: async () => { throw new Error('denied'); } }, () => true), true);
  assert.equal(await copyTextToClipboard('abc', { writeText: async () => { throw new Error('denied'); } }, () => false), false);
  assert.equal(await copyTextToClipboard('abc', null, () => { throw new Error('nope'); }), false);
  assert.equal(await copyTextToClipboard('', { writeText: async () => undefined }), false);
});

test('worker health registry redacts details and keeps the latest report per worker', () => {
  clearWorkerHealth();
  const first = reportWorkerHealth('solver', 'ok', 'ready at C:\\Users\\Alice\\proj');
  assert.equal(first.detail.includes('Alice'), false);
  reportWorkerHealth('solver', 'degraded', 'timeout');
  reportWorkerHealth('export', 'failed', 'crash');
  const reports = getWorkerHealth();
  assert.deepEqual(reports.map((report) => report.name), ['export', 'solver']);
  assert.equal(reports.find((report) => report.name === 'solver')?.state, 'degraded');
  clearWorkerHealth();
  assert.deepEqual(getWorkerHealth(), []);
});

test('connectivity probe overrides navigator.onLine and a throwing probe means offline', () => {
  setConnectivityProbe(() => false);
  assert.equal(isOnline(), false);
  setConnectivityProbe(() => {
    throw new Error('probe failed');
  });
  assert.equal(isOnline(), false);
  setConnectivityProbe(() => true);
  assert.equal(isOnline(), true);
  setConnectivityProbe(null);
  assert.equal(isOnline(), true);
});

test('error tracking needs consent, a sink, connectivity, and the kill switch', () => {
  setTelemetryConsent('granted');
  setErrorTrackingSink(() => undefined);
  setConnectivityProbe(() => true);
  assert.equal(isErrorTrackingActive(), true);
  setConnectivityProbe(() => false);
  assert.equal(isErrorTrackingActive(), false);
  setConnectivityProbe(() => true);
  setErrorTrackingSink(null);
  assert.equal(isErrorTrackingActive(), false);
  setTelemetryConsent('denied');
  assert.equal(isErrorTrackingActive(), false);
});

test('nearest-rank percentiles handle empty, bounds, and unsorted input expectations', () => {
  assert.equal(percentile([], 50), 0);
  assert.equal(percentile([1, 2, 3, 4], 0), 1);
  assert.equal(percentile([1, 2, 3, 4], 50), 2);
  assert.equal(percentile([1, 2, 3, 4], 95), 4);
  assert.equal(percentile([1, 2, 3, 4], 100), 4);
  assert.equal(percentile([5], 99), 5);
});

test('bug report info contains environment context and a privacy warning', () => {
  const text = formatBugReportInfo();
  assert.match(text, /### Environment/);
  assert.match(text, /App version:/);
  assert.match(text, /Git commit:/);
  assert.match(text, /Browser \/ OS:/);
  assert.match(text, /WASM mode:/);
  assert.match(text, /Session ID:/);
  assert.match(text, /Do not paste proprietary schematics/);
  assert.match(text, /### Steps to reproduce/);
});

test('system health snapshot collects capabilities, storage placeholders, workers, logs, and consent', async () => {
  reportWorkerHealth('solver', 'ok', 'ready');
  const snapshot = await buildSystemHealthSnapshot();
  assert.equal(snapshot.build.wasmMode, 'unknown');
  assert.equal(snapshot.capabilities.wasm, 'available');
  assert.equal(snapshot.capabilities.webgl2, 'unavailable');
  assert.equal(snapshot.workers[0]?.name, 'solver');
  assert.equal(snapshot.logs.capacity, getLogRetention());
  assert.equal(snapshot.telemetry.consent, 'denied');
  assert.equal(snapshot.telemetry.errorTrackingActive, false);
  assert.equal(snapshot.storage.quotaMb, null);
  assert.equal(typeof snapshot.browser.userAgent, 'string');
  assert.equal(typeof snapshot.anomalies.wasm_trap, 'number');
});
