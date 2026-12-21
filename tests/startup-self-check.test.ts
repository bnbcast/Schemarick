import test from 'node:test';
import assert from 'node:assert/strict';
import { runStartupSelfCheck, summarizeStartupReport, type StartupSelfCheckInput } from '../src/studio/startup-self-check.ts';

const base: StartupSelfCheckInput = {
  catalogSize: 13_195,
  storage: { localStorage: true, indexedDb: true },
  wasm: { loaded: true },
  latestProjectSchema: 2,
  supportedProjectSchema: 2
};

test('startup self-check reports ok when every invariant holds', () => {
  const report = runStartupSelfCheck(base);
  assert.equal(report.status, 'ok');
  assert.equal(report.checks.length, 5);
  assert.equal(summarizeStartupReport(report), 'startup self-check OK (5 checks)');
});

test('an empty catalog is a hard startup failure', () => {
  const report = runStartupSelfCheck({ ...base, catalogSize: 0 });
  assert.equal(report.status, 'fail');
  assert.equal(report.checks.find((c) => c.id === 'catalog')?.status, 'fail');
});

test('missing storage degrades gracefully with warnings, not failures', () => {
  const report = runStartupSelfCheck({ ...base, storage: { localStorage: false, indexedDb: false } });
  assert.equal(report.status, 'degraded');
  assert.equal(report.checks.find((c) => c.id === 'local-storage')?.status, 'warn');
  assert.equal(report.checks.find((c) => c.id === 'indexeddb')?.status, 'warn');
});

test('WASM absence is a warning (JS fallback), not a failure; fault-disabled is explained', () => {
  const fallback = runStartupSelfCheck({ ...base, wasm: { loaded: false } });
  assert.equal(fallback.status, 'degraded');
  const disabled = runStartupSelfCheck({ ...base, wasm: { loaded: false, faultCount: 3, disabledDueToFaults: true } });
  assert.match(disabled.checks.find((c) => c.id === 'wasm')?.detail || '', /3 fault/);
});

test('a saved project newer than the app schema fails clearly', () => {
  const report = runStartupSelfCheck({ ...base, latestProjectSchema: 3 });
  assert.equal(report.status, 'fail');
  const schema = report.checks.find((c) => c.id === 'schema');
  assert.equal(schema?.status, 'fail');
  assert.match(schema?.detail || '', /newer than this app/);
  assert.match(summarizeStartupReport(report), /schema=fail/);
});

test('no saved projects still validates the supported schema', () => {
  const report = runStartupSelfCheck({ ...base, latestProjectSchema: null });
  assert.equal(report.status, 'ok');
  assert.match(report.checks.find((c) => c.id === 'schema')?.detail || '', /no saved projects/);
});
