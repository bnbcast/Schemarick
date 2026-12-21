/* Domain 18: error-branch coverage (0871).
 *
 * Behavioral: WebGL context lost/restored, WebSerial unplug, and the failed-WASM
 * fallback (see domain18-wasm-loader.test.ts).
 * Source-audited: ErrorBoundary and lazy chunk loads render through JSX, and the
 * suite runs in plain Node without a JSX transform or DOM, so their branches are
 * asserted structurally here and exercised end-to-end by the Playwright suite.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  attachWebGlContextRecovery,
  CanvasSurfaceController,
  WebGlRecoveryState,
  type ContextEventTarget
} from '../src/studio/display-shader-helpers.ts';
import { HardwareSessionState, openWebSerial } from '../src/studio/hardware-bridge.ts';
import { initSimCoreWasm } from '../src/wasm/sim-core-loader.ts';
import { REPO_ROOT } from './domain18-helpers.ts';

function fakeTarget(): ContextEventTarget & { fire(type: string, event?: { preventDefault?: () => void }): void; listeners: Map<string, (event: { preventDefault?: () => void }) => void> } {
  const listeners = new Map<string, (event: { preventDefault?: () => void }) => void>();
  return {
    listeners,
    addEventListener(type, listener) { listeners.set(type, listener); },
    removeEventListener(type) { listeners.delete(type); },
    fire(type, event = {}) { listeners.get(type)?.(event); }
  };
}

test('0871: WebGL context loss invalidates shaders, disposes resources, and restore re-inits the owner', () => {
  const canvas = fakeTarget();
  const recovery = new WebGlRecoveryState();
  let invalidated = 0;
  let disposed = 0;
  const restored: string[] = [];
  const controller = new CanvasSurfaceController({
    canvas: { ...canvas, getContext: (type: string) => (type === '2d' ? { twoD: true } : null) },
    shaderCache: { invalidate: () => { invalidated++; return 1; } },
    resources: { disposeAll: () => { disposed++; return 1; } },
    onLost: () => restored.push('lost'),
    onRestored: (backend) => restored.push(`restored:${backend}`)
  });
  assert.equal(controller.recovery.contextLost, false);
  let prevented = false;
  // CanvasSurfaceController attaches its own listeners to the canvas.
  canvas.fire('webglcontextlost', { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, 'context loss default action is prevented so the browser can restore it');
  assert.equal(controller.recovery.contextLost, true);
  assert.equal(controller.recovery.lossCount, 1);
  assert.equal(invalidated, 1);
  assert.equal(disposed, 1);
  canvas.fire('webglcontextrestored');
  assert.equal(controller.recovery.contextLost, false);
  assert.deepEqual(restored, ['lost', 'restored:canvas2d']);
  controller.dispose();
  assert.equal(canvas.listeners.size, 0, 'dispose detaches every listener');
});

test('0871: attachWebGlContextRecovery detaches cleanly and tolerates a missing preventDefault', () => {
  const target = fakeTarget();
  const recovery = new WebGlRecoveryState();
  let lost = 0;
  let restored = 0;
  const detach = attachWebGlContextRecovery(target, recovery, { onLost: () => lost++, onRestored: () => restored++ });
  target.fire('webglcontextlost', {});
  assert.equal(recovery.contextLost, true);
  assert.equal(lost, 1);
  target.fire('webglcontextrestored');
  assert.equal(recovery.contextLost, false);
  assert.equal(restored, 1);
  detach();
  assert.equal(target.listeners.size, 0);
});

test('0871: serial unplug flips status immediately, releases resources once and notifies subscribers', async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const disconnect: Array<() => void> = [];
  let portCloseCalls = 0;
  const port = {
    open: async () => {},
    close: async () => { portCloseCalls++; },
    readable: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode('boot\n')); c.close(); } }),
    writable: new WritableStream<Uint8Array>(),
    addEventListener: (type: string, listener: () => void) => { if (type === 'disconnect') disconnect.push(listener); },
    removeEventListener: (type: string, listener: () => void) => {
      const index = disconnect.indexOf(listener);
      if (index >= 0) disconnect.splice(index, 1);
    }
  };
  Object.defineProperty(globalThis, 'navigator', { value: { serial: { requestPort: async () => port } }, configurable: true });
  try {
    const handle = await openWebSerial(115200);
    assert.ok(handle);
    assert.equal(handle.status(), 'open');
    const reasons: string[] = [];
    handle.onUnplug((reason) => reasons.push(reason));
    assert.equal(disconnect.length, 1, 'disconnect listener registered');
    disconnect[0]?.();
    assert.equal(handle.status(), 'unplugged');
    assert.deepEqual(reasons, ['USB cable unplugged']);
    assert.equal(disconnect.length, 0, 'listener removed by session cleanup');
    handle.onUnplug((reason) => reasons.push(`late:${reason}`));
    assert.deepEqual(reasons, ['USB cable unplugged', 'late:USB cable unplugged'], 'late subscribers are told immediately');
    await assert.rejects(handle.write('after unplug'), /Serial port is not open/);
    await handle.close();
    await handle.close();
    assert.equal(portCloseCalls, 1, 'close is idempotent');
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete (globalThis as { navigator?: unknown }).navigator;
  }
});

test('0871: hardware session state releases each resource exactly once', () => {
  const session = new HardwareSessionState();
  let released = 0;
  session.onDispose(() => { released++; });
  session.onDispose(() => { throw new Error('cleanup blew up'); });
  session.beginRequest();
  session.connect();
  const first = session.unplug();
  assert.deepEqual(first, { status: 'unplugged', released: 1 }, 'throwing cleanup is reported, not fatal');
  assert.equal(released, 1);
  assert.deepEqual(session.unplug(), { status: 'unplugged', released: 0 }, 'second unplug releases nothing');
  assert.equal(session.reason, 'USB cable unplugged');
  session.fail('port vanished');
  assert.equal(session.status, 'error');
  assert.equal(session.resourceCount, 0);
});

test('0871: failed WASM load without a browser falls back to the pure-JS solver', async () => {
  assert.equal(typeof window, 'undefined', 'this suite runs in plain Node');
  assert.equal(await initSimCoreWasm('http://localhost/'), null);
  assert.equal(await initSimCoreWasm('http://localhost/'), null, 'the failed load is cached, not retried in a loop');
});

test('0871: ErrorBoundary and lazy chunk-load failure paths are wired in source', () => {
  const boundary = readFileSync(join(REPO_ROOT, 'src', 'app', 'ErrorBoundary.tsx'), 'utf8');
  assert.match(boundary, /getDerivedStateFromError/);
  assert.match(boundary, /componentDidCatch/);
  assert.match(boundary, /reportCaughtError\('app-ErrorBoundary'/);
  assert.match(boundary, /Recover pane/);
  assert.match(boundary, /Download error report/);
  assert.match(boundary, /catch \(caught\) \{ reportCaughtError/);

  const main = readFileSync(join(REPO_ROOT, 'src', 'main.tsx'), 'utf8');
  assert.match(main, /addEventListener\('error'/);
  assert.match(main, /addEventListener\('unhandledrejection'/);
  assert.match(main, /showErrBanner/);

  const app = readFileSync(join(REPO_ROOT, 'src', 'App.tsx'), 'utf8');
  assert.match(app, /<Suspense fallback=\{<ViewSkeleton \/>\}>/);
  assert.match(app, /loadStudio\(\)\.catch\(\(\) => \{\}\)/);
  assert.match(app, /loadLearn\(\)\.catch\(\(\) => \{\}\)/);
  assert.match(app, /loadTools\(\)\.catch\(\(\) => \{\}\)/);

  const lazy = readFileSync(join(REPO_ROOT, 'src', 'app', 'lazy.ts'), 'utf8');
  for (const loader of ['loadStudio', 'loadLearn', 'loadTools']) assert.match(lazy, new RegExp(`${loader} = \\(\\) => import`));
});
