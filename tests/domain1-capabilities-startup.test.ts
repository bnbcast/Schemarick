import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectBrowserCapabilities, currentBrowserEnvironment, hasCapability,
  describeCapabilities, type BrowserEnvironment
} from '../src/studio/browser-capabilities.ts';
import { runStartupSequence, summarizeStartupReport, type StartupProgress, type StartupStep } from '../src/studio/startup-sequence.ts';
import { LifecycleController, LifecycleRegistry } from '../src/studio/lifecycle.ts';
import { SelectionStore } from '../src/studio/selection-state.ts';

/* --------------------------- Browser capabilities --------------------------- */

test('Capabilities: fully featured secure context enables every optional API', () => {
  const env: BrowserEnvironment = {
    navigator: { gpu: {}, serial: {}, usb: {}, clipboard: {}, storage: { getDirectory: {} } },
    WebGL2RenderingContext: {},
    WebAssembly: {},
    SharedArrayBuffer: {},
    OffscreenCanvas: {},
    AudioContext: {},
    Worker: {},
    indexedDB: {},
    localStorage: {},
    Notification: {},
    crossOriginIsolated: true,
    isSecureContext: true
  };
  const report = detectBrowserCapabilities(env);
  assert.deepEqual(report.missing, []);
  assert.equal(hasCapability(report, 'webserial'), true);
  assert.equal(report.degradation.renderer3d, 'webgl2');
  assert.equal(report.degradation.workerTransfer, 'shared-array-buffer');
  assert.match(describeCapabilities(report), /All optional browser APIs available/);
});

test('Capabilities: bare environment degrades to canvas, memory, main thread and no serial', () => {
  const report = detectBrowserCapabilities({});
  assert.equal(report.missing.length, 14);
  assert.deepEqual(report.degradation, {
    renderer3d: 'canvas2d',
    serial: 'none',
    storage: 'memory',
    workerTransfer: 'copy',
    canvas: 'main-thread',
    audio: 'silent',
    worker: 'main-thread'
  });
  assert.match(describeCapabilities(report), /Degraded:/);
});

test('Capabilities: non-secure contexts block serial/clipboard but keep webgl2 and localStorage', () => {
  const report = detectBrowserCapabilities({
    navigator: { serial: {}, clipboard: {} },
    WebGL2RenderingContext: {},
    localStorage: {},
    indexedDB: {},
    isSecureContext: false
  });
  assert.equal(report.capabilities.webserial.supported, false);
  assert.equal(report.capabilities.webserial.blocked, true);
  assert.equal(report.capabilities.clipboard.blocked, true);
  assert.equal(report.capabilities.webgl2.supported, true);
  assert.equal(report.degradation.storage, 'indexeddb');
  assert.equal(report.degradation.renderer3d, 'webgl2');
  // Node has no browser globals: environment detection must stay safe.
  assert.equal(typeof currentBrowserEnvironment(), 'object');
});

/* ------------------------------ Startup sequence ------------------------------ */

const okStep = (id: string, log: string[], optional = false): StartupStep => ({
  id,
  label: `Step ${id}`,
  required: !optional,
  run: () => { log.push(id); }
});

test('Startup: runs steps in declared order and emits a deterministic progress sequence', async () => {
  const log: string[] = [];
  const phases: string[] = [];
  const report = await runStartupSequence([
    okStep('catalog', log),
    okStep('storage', log),
    okStep('wasm', log)
  ], { onProgress: (progress) => phases.push(`${progress.phase}:${progress.stepId ?? '-'}:${progress.index}/${progress.total}`) });
  assert.deepEqual(log, ['catalog', 'storage', 'wasm']);
  assert.equal(report.ok, true);
  assert.equal(report.degraded, false);
  assert.deepEqual(report.steps.map((step) => step.status), ['ok', 'ok', 'ok']);
  assert.deepEqual(phases, [
    'start:-:0/3',
    'step-start:catalog:0/3', 'step-ok:catalog:0/3',
    'step-start:storage:1/3', 'step-ok:storage:1/3',
    'step-start:wasm:2/3', 'step-ok:wasm:2/3',
    'complete:-:3/3'
  ]);
});

test('Startup: required failure stops the sequence and reports recovery', async () => {
  const log: string[] = [];
  const progress: StartupProgress[] = [];
  const report = await runStartupSequence([
    okStep('first', log),
    { id: 'boom', label: 'Boom', run: () => { throw new Error('kaput'); } },
    okStep('never', log)
  ], { onProgress: (entry) => progress.push(entry) });
  assert.equal(report.ok, false);
  assert.deepEqual(log, ['first']);
  assert.deepEqual(report.steps.map((step) => step.status), ['ok', 'failed', 'skipped']);
  assert.match(report.recovery[0] ?? '', /Boom failed/);
  assert.equal(progress.some((entry) => entry.phase === 'step-failed' && entry.stepId === 'boom'), true);
  assert.equal(progress.at(-1)?.phase, 'complete');
});

test('Startup: optional failure degrades but continues; allowDegraded keeps required failures going', async () => {
  const log: string[] = [];
  const optional = await runStartupSequence([
    { id: 'opt', label: 'Optional', required: false, run: () => { throw new Error('nope'); } },
    okStep('after', log)
  ]);
  assert.equal(optional.ok, true);
  assert.equal(optional.degraded, true);
  assert.deepEqual(log, ['after']);
  assert.deepEqual(optional.steps.map((step) => step.status), ['failed', 'ok']);

  const degraded = await runStartupSequence([
    { id: 'req', label: 'Required', run: () => { throw new Error('nope'); } },
    okStep('after', log)
  ], { allowDegraded: true });
  assert.equal(degraded.ok, true);
  assert.equal(degraded.degraded, true);
  assert.deepEqual(degraded.steps.map((step) => step.status), ['failed', 'ok']);
});

test('Startup: a hung step times out and does not block with allowDegraded', async () => {
  const report = await runStartupSequence([
    { id: 'hang', label: 'Hanging', required: false, timeoutMs: 10, run: () => new Promise<void>(() => {}) },
    { id: 'quick', label: 'Quick', run: () => {} }
  ]);
  assert.deepEqual(report.steps.map((step) => step.status), ['timed-out', 'ok']);
  assert.equal(report.degraded, true);
  assert.equal(report.ok, true);
  assert.match(report.recovery[0] ?? '', /reduced functionality/);
});

test('Startup: pre-aborted signal skips every step without running it', async () => {
  const controller = new AbortController();
  controller.abort();
  let ran = 0;
  const report = await runStartupSequence([
    { id: 'a', label: 'A', run: () => { ran += 1; } },
    { id: 'b', label: 'B', run: () => { ran += 1; } }
  ], { signal: controller.signal });
  assert.equal(ran, 0);
  assert.equal(report.aborted, true);
  assert.equal(report.ok, false);
  assert.deepEqual(report.steps.map((step) => step.status), ['skipped', 'skipped']);
});

test('Startup: retries recover a flaky step and report the attempt count', async () => {
  let calls = 0;
  const phases: string[] = [];
  const report = await runStartupSequence([
    {
      id: 'flaky',
      label: 'Flaky',
      retries: 2,
      run: () => { calls += 1; if (calls < 3) throw new Error('try again'); }
    }
  ], { onProgress: (progress) => phases.push(progress.phase) });
  assert.equal(calls, 3);
  assert.equal(report.ok, true);
  assert.equal(report.steps[0]?.attempts, 3);
  assert.deepEqual(report.steps[0]?.status, 'ok');
  assert.equal(phases.filter((phase) => phase === 'step-retry').length, 2);
  assert.match(summarizeStartupReport(report), /startup OK/);
});

test('Startup: a timed-out step is cancelled through its per-step AbortSignal', async () => {
  let sawAbort = false;
  const report = await runStartupSequence([
    {
      id: 'hang',
      label: 'Hanging',
      required: false,
      timeoutMs: 10,
      run: ({ signal }) => new Promise<void>((resolve) => {
        signal?.addEventListener('abort', () => { sawAbort = true; resolve(); }, { once: true });
      })
    }
  ]);
  assert.equal(sawAbort, true);
  assert.equal(report.steps[0]?.status, 'timed-out');
  assert.match(summarizeStartupReport(report), /startup degraded: hang=timed-out/);
});

test('Startup: progress carries a monotonic percent and mid-sequence abort skips the rest', async () => {
  const percents: number[] = [];
  const controller = new AbortController();
  const report = await runStartupSequence([
    { id: 'first', label: 'First', run: () => { controller.abort(); } },
    { id: 'second', label: 'Second', run: () => { throw new Error('must not run'); } }
  ], { signal: controller.signal, onProgress: (progress) => percents.push(progress.percent) });
  assert.equal(report.aborted, true);
  assert.deepEqual(report.steps.map((step) => step.status), ['skipped', 'skipped']);
  assert.equal(percents[0], 0);
  assert.equal(percents.at(-1), 100);
  assert.deepEqual(percents, [...percents].sort((a, b) => a - b));
  assert.match(summarizeStartupReport(report), /aborted/);
});

test('Startup: duplicate step ids are rejected and a throwing progress listener is ignored', async () => {
  await assert.rejects(runStartupSequence([
    { id: 'same', label: 'One', run: () => {} },
    { id: 'same', label: 'Two', run: () => {} }
  ]), /Duplicate startup step id/);
  const report = await runStartupSequence([okStep('only', [])], { onProgress: () => { throw new Error('listener'); } });
  assert.equal(report.ok, true);
});

/* --------------------------------- Lifecycle --------------------------------- */

test('Lifecycle: mount/suspend/resume/dispose transition once and are idempotent', async () => {
  const calls: string[] = [];
  const controller = new LifecycleController('engine', {
    mount: () => { calls.push('mount'); },
    suspend: () => { calls.push('suspend'); },
    resume: () => { calls.push('resume'); },
    dispose: () => { calls.push('dispose'); }
  });
  const transitions: string[] = [];
  controller.subscribe((transition) => transitions.push(`${transition.from}->${transition.to}`));
  await controller.mount();
  await controller.mount();
  assert.equal(controller.state, 'mounted');
  await controller.suspend();
  await controller.suspend();
  assert.equal(controller.state, 'suspended');
  await controller.resume();
  await controller.resume();
  assert.equal(controller.state, 'resumed');
  await controller.dispose();
  await controller.dispose();
  assert.equal(controller.state, 'disposed');
  assert.deepEqual(calls, ['mount', 'suspend', 'resume', 'dispose']);
  assert.deepEqual(transitions, ['created->mounted', 'mounted->suspended', 'suspended->resumed', 'resumed->disposed']);
});

test('LifecycleRegistry: disposes in reverse order and isolates hook failures', async () => {
  const order: string[] = [];
  const registry = new LifecycleRegistry();
  registry.register(new LifecycleController('audio', { dispose: () => { order.push('audio'); } }));
  registry.register(new LifecycleController('wasm', { dispose: () => { order.push('wasm'); throw new Error('wasm stuck'); } }));
  registry.register(new LifecycleController('idb', { dispose: () => { order.push('idb'); } }));
  await registry.mountAll();
  const report = await registry.disposeAll();
  assert.deepEqual(order, ['idb', 'wasm', 'audio']);
  assert.deepEqual(report.disposed, ['idb', 'audio']);
  assert.equal(report.errors.length, 1);
  assert.equal(report.errors[0]?.context.lifecycleId, 'wasm');
  assert.throws(() => registry.register(new LifecycleController('audio')), /Duplicate lifecycle id/);
});

/* ------------------------------- Selection store ------------------------------- */

test('SelectionStore: single/multi/toggle selection with a consistent active id', () => {
  const store = new SelectionStore();
  let emitted = 0;
  store.subscribe(() => { emitted += 1; });
  store.select('a');
  assert.deepEqual([...store.get().selected], ['a']);
  assert.equal(store.get().activeId, 'a');
  store.select('b');
  assert.deepEqual([...store.get().selected], ['b']);
  store.select('a', { additive: true });
  assert.deepEqual([...store.get().selected], ['b', 'a']);
  assert.equal(store.get().activeId, 'a');
  store.select('a', { toggle: true });
  assert.deepEqual([...store.get().selected], ['b']);
  assert.equal(store.get().activeId, 'b');
  store.deselect('b');
  assert.equal(store.get().activeId, null);
  assert.equal(emitted, 5);
  assert.deepEqual(store.validate(), []);
});

test('SelectionStore: hover/highlight/lock are independent channels', () => {
  const store = new SelectionStore();
  store.select('a');
  store.hover('a');
  store.highlight('a');
  store.lock('a');
  assert.equal(store.isHovered('a'), true);
  assert.equal(store.isHighlighted('a'), true);
  assert.equal(store.isLocked('a'), true);
  store.clearSelection();
  assert.equal(store.isSelected('a'), false);
  assert.equal(store.isHovered('a'), true);
  assert.equal(store.isHighlighted('a'), true);
  assert.equal(store.isLocked('a'), true);
  store.hover(null);
  store.clearHighlights();
  store.unlock('a');
  assert.deepEqual([...store.get().highlighted], []);
  assert.deepEqual([...store.get().locked], []);
});

test('SelectionStore: prune drops dangling ids and replace installs a snapshot', () => {
  const store = new SelectionStore();
  store.selectMany(['a', 'b', 'c']);
  store.hover('b');
  store.highlight('c');
  store.lock('gone');
  assert.equal(store.prune(['a', 'c']), 3);
  assert.deepEqual([...store.get().selected], ['a', 'c']);
  assert.equal(store.get().hovered, null);
  assert.deepEqual([...store.get().highlighted], ['c']);
  assert.deepEqual([...store.get().locked], []);
  store.replace({ selected: new Set(['x']), activeId: 'x', hovered: 'x' });
  assert.deepEqual([...store.get().selected], ['x']);
  assert.equal(store.get().activeId, 'x');
  // No-op updates must not notify listeners.
  let emitted = 0;
  store.subscribe(() => { emitted += 1; });
  store.select('x');
  store.hover('x');
  assert.equal(emitted, 0);
});
