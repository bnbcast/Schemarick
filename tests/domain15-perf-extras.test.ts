/* Domain 15 extras: list virtualization, input normalization, renderer fallback,
 * Web Vitals collection, 3D alignment audit and z-fight-free render plans. */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clampListScrollTop,
  computeVirtualWindow,
  sliceVirtualItems,
  trailingSpacerHeight
} from '../src/studio/perf-list.ts';
import { normalizeWheelDeltaY, isPinchGesture, resolveDragIntent, gridCellAt } from '../src/studio/perf-input.ts';
import {
  canUseOffscreenCanvas,
  createGraphicsSurface,
  estimateRgbaBytes,
  selectRendererBackend
} from '../src/studio/perf-renderer.ts';
import {
  WebVitalsCollector,
  WEB_VITAL_THRESHOLDS,
  rateWebVital,
  readNavigationVitals
} from '../src/studio/perf-vitals.ts';
import { formatPerfOverlayLines, PerfOverlayState } from '../src/studio/perf-utils.ts';
import {
  CanvasSurfaceController,
  isSoftwareRenderer,
  probeRendererSupport
} from '../src/studio/display-shader-helpers.ts';
import { K_MAX, K_MIN, clampCamera, planViewportExport, zoomToFit } from '../src/studio/camera.ts';
import { audit3dFeatureAlignment, compute3dFitScale } from '../src/studio/viewer3d-tools.ts';
import { buildViewer3dRenderPlan } from '../src/studio/viewer3d-extras.ts';

/* ---------- list virtualization ---------- */

test('virtual window covers the viewport with overscan and exposes spacer heights', () => {
  const win = computeVirtualWindow({ itemCount: 1000, rowHeight: 20, viewportHeight: 200, scrollTop: 0, overscan: 4 });
  assert.deepEqual({ start: win.startIndex, end: win.endIndex, top: win.offsetTop, total: win.totalHeight }, { start: 0, end: 14, top: 0, total: 20000 });
  assert.equal(trailingSpacerHeight(win, 20), 20000 - 0 - 14 * 20);

  const scrolled = computeVirtualWindow({ itemCount: 1000, rowHeight: 20, viewportHeight: 200, scrollTop: 405, overscan: 2 });
  assert.equal(scrolled.startIndex, 18); // floor(405/20)=20 minus 2
  assert.equal(scrolled.endIndex, 33); // 20 + ceil((200+5)/20)=11 + 2
  assert.equal(scrolled.offsetTop, 360);
});

test('virtual window is safe for empty, tiny and garbage inputs', () => {
  const empty = computeVirtualWindow({ itemCount: 0, rowHeight: 20, viewportHeight: 200, scrollTop: 0 });
  assert.equal(empty.endIndex, 0);
  assert.equal(empty.totalHeight, 0);
  assert.equal(trailingSpacerHeight(empty, 20), 0);

  const tiny = computeVirtualWindow({ itemCount: 3, rowHeight: 20, viewportHeight: 500, scrollTop: 0 });
  assert.deepEqual([tiny.startIndex, tiny.endIndex], [0, 3]);

  const garbage = computeVirtualWindow({
    itemCount: Number.NaN,
    rowHeight: -5,
    viewportHeight: Number.NaN,
    scrollTop: Number.NaN,
    overscan: Number.NaN
  });
  assert.deepEqual(garbage, { startIndex: 0, endIndex: 0, offsetTop: 0, totalHeight: 0, renderedCount: 0 });

  const pastEnd = computeVirtualWindow({ itemCount: 10, rowHeight: 20, viewportHeight: 100, scrollTop: 99999 });
  assert.equal(pastEnd.endIndex, 10);
  assert.ok(pastEnd.startIndex < 10);

  assert.equal(clampListScrollTop(99999, 10, 20, 100), 100);
  assert.equal(clampListScrollTop(-5, 10, 20, 100), 0);
  assert.equal(clampListScrollTop(Number.NaN, 10, 20, 100), 0);

  const items = Array.from({ length: 100 }, (_, i) => i);
  const win = computeVirtualWindow({ itemCount: items.length, rowHeight: 10, viewportHeight: 50, scrollTop: 100 });
  assert.deepEqual(sliceVirtualItems(items, win), items.slice(win.startIndex, win.endIndex));
});

/* ---------- input normalization ---------- */

test('wheel deltas normalize lines and pages to pixels', () => {
  assert.equal(normalizeWheelDeltaY({ deltaY: 3 }), 3);
  assert.equal(normalizeWheelDeltaY({ deltaY: 3, deltaMode: 1 }), 48);
  assert.equal(normalizeWheelDeltaY({ deltaY: 3, deltaMode: 1 }, { lineHeightPx: 10 }), 30);
  assert.equal(normalizeWheelDeltaY({ deltaY: 2, deltaMode: 2 }, { pageHeightPx: 300 }), 600);
  assert.equal(normalizeWheelDeltaY({ deltaY: Number.NaN }), 0);
  assert.equal(isPinchGesture({ deltaY: 0, ctrlKey: true }), true);
  assert.equal(isPinchGesture({ deltaY: 0 }), false);
});

test('drag intent is consistent for select, pan, orbit and gesture buttons', () => {
  assert.equal(resolveDragIntent({ button: 0, surface: 'pan' }), 'select');
  assert.equal(resolveDragIntent({ button: 0, surface: 'orbit' }), 'orbit');
  assert.equal(resolveDragIntent({ button: 1, surface: 'orbit' }), 'pan');
  assert.equal(resolveDragIntent({ button: 2, surface: 'orbit' }), 'pan');
  assert.equal(resolveDragIntent({ button: 2, surface: 'pan' }), 'ignore');
  assert.equal(resolveDragIntent({ button: 0, spaceHeld: true, surface: 'orbit' }), 'pan');
  assert.equal(resolveDragIntent({ button: 0, shiftKey: true, surface: 'orbit' }), 'pan');
  assert.equal(resolveDragIntent({ button: 0, cursorMode: 'pan' }), 'pan');
  assert.equal(resolveDragIntent({ button: 3 }), 'ignore');
  assert.equal(resolveDragIntent({ button: Number.NaN }), 'select');
  assert.deepEqual(gridCellAt(25, 45, 0, 0, 10, 20), { col: 2, row: 2 });
  assert.deepEqual(gridCellAt(Number.NaN, 1, 0, 0, 0, 0), { col: 0, row: 1 });
});

/* ---------- renderer backend / OffscreenCanvas fallback ---------- */

test('renderer backend prefers WebGL2 then WebGL1 and falls back to 2D for software GL', () => {
  assert.equal(selectRendererBackend({ webgl2: true, webgl1: true }), 'webgl2');
  assert.equal(selectRendererBackend({ webgl2: false, webgl1: true }), 'webgl1');
  assert.equal(selectRendererBackend({}), 'canvas2d');
  assert.equal(selectRendererBackend({ webgl2: true, software: true }), 'canvas2d');
});

test('OffscreenCanvas is preferred when available and the main-thread canvas is the fallback', () => {
  interface FakeSurface { kind: string; width: number; height: number }
  class FakeOffscreen implements FakeSurface {
    kind = 'offscreen';
    width: number;
    height: number;
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
    }
  }
  const fallback = (w: number, h: number): FakeSurface => ({ kind: 'dom', width: w, height: h });
  const off = createGraphicsSurface(800, 600, { OffscreenCanvasCtor: FakeOffscreen, fallback });
  assert.equal(off.offscreen, true);
  assert.ok(off.surface instanceof FakeOffscreen);
  assert.deepEqual([off.width, off.height], [800, 600]);

  const noSupport = createGraphicsSurface(320, 240, { OffscreenCanvasCtor: null, fallback });
  assert.equal(noSupport.offscreen, false);
  assert.deepEqual(noSupport.surface, { kind: 'dom', width: 320, height: 240 });

  const blocked = createGraphicsSurface(100, 100, {
    OffscreenCanvasCtor: class { constructor() { throw new Error('blocked'); } } as unknown as new (w: number, h: number) => FakeSurface,
    fallback
  });
  assert.equal(blocked.offscreen, false);

  const capped = createGraphicsSurface(99999, Number.NaN, { OffscreenCanvasCtor: FakeOffscreen, fallback, maxDim: 4096 });
  assert.deepEqual([capped.width, capped.height], [4096, 1]);

  assert.equal(canUseOffscreenCanvas({ OffscreenCanvas: FakeOffscreen }), true);
  assert.equal(canUseOffscreenCanvas({}), false);
  assert.equal(estimateRgbaBytes(100, 50), 20000);
  assert.equal(estimateRgbaBytes(Number.NaN, 50), 0);
});

/* ---------- Web Vitals ---------- */

test('web vitals rate against field thresholds and flag regressions', () => {
  assert.equal(rateWebVital('LCP', 1200), 'good');
  assert.equal(rateWebVital('LCP', WEB_VITAL_THRESHOLDS.LCP.good), 'good');
  assert.equal(rateWebVital('LCP', 3000), 'needs-improvement');
  assert.equal(rateWebVital('LCP', 9000), 'poor');
  assert.equal(rateWebVital('CLS', 0.05), 'good');
  assert.equal(rateWebVital('CLS', 0.2), 'needs-improvement');
  assert.equal(rateWebVital('INP', Number.NaN), 'poor');

  const collector = new WebVitalsCollector();
  assert.equal(collector.record('LCP', 1000), true);
  assert.equal(collector.record('LCP', 3000), true);
  assert.equal(collector.record('LCP', Number.NaN), false);
  assert.equal(collector.record('INP', 100), true);
  assert.equal(collector.value('LCP'), 2000);
  assert.equal(collector.rating('LCP'), 'good');

  const baseline = collector.snapshot();
  assert.equal(baseline.worst, 'good');
  assert.equal(baseline.recorded, 2);

  collector.record('INP', 650);
  const after = collector.snapshot();
  assert.equal(after.worst, 'needs-improvement');
  const regressions = collector.regressionsFrom(baseline);
  assert.ok(regressions.some((r) => r.name === 'INP' && r.regressed));
  assert.ok(!regressions.some((r) => r.name === 'LCP' && r.regressed));

  collector.reset();
  assert.equal(collector.value('LCP'), null);
});

test('navigation vitals read buffered TTFB/FCP without observers', () => {
  const vitals = readNavigationVitals({
    navigation: { startTime: 0, responseStart: 123.4 },
    paint: [
      { name: 'first-paint', startTime: 300 },
      { name: 'first-contentful-paint', startTime: 480.6 }
    ]
  });
  assert.deepEqual(vitals, { TTFB: 123, FCP: 481 });
  assert.deepEqual(readNavigationVitals({ navigation: null, paint: [{ name: 'first-paint', startTime: 90 }] }), { FCP: 90 });
  assert.deepEqual(readNavigationVitals({}), {});
});

test('perf overlay lines format FPS, p95 and entity count defensively', () => {
  const overlay = new PerfOverlayState();
  overlay.toggle(true);
  overlay.setEntityCount(2000);
  overlay.recordFrame(10);
  const lines = formatPerfOverlayLines(overlay.snapshot());
  assert.match(lines.fps, /^\d+\.\d FPS$/);
  assert.match(lines.p95, /^p95 \d+\.\d{2} ms$/);
  assert.equal(lines.entities, '2000 entities');
  const fallback = formatPerfOverlayLines({ visible: true, fps: Number.NaN, p95Ms: Number.NaN, entityCount: Number.NaN });
  assert.equal(fallback.fps, '0.0 FPS');
  assert.equal(fallback.entities, '0 entities');
});

/* ---------- camera zoom limits ---------- */

test('camera clamps respect explicit zoom limits', () => {
  const cam = { x: 0, y: 0, k: 50 };
  clampCamera(cam, { minK: 0.08, maxK: 120 });
  assert.equal(cam.k, 50);
  clampCamera(cam, { minK: 0.08, maxK: 4 });
  assert.equal(cam.k, 4);
  cam.k = 0.0001;
  clampCamera(cam, { minK: 0.08, maxK: 120 });
  assert.equal(cam.k, 0.08);

  const defaultCam = { x: 0, y: 0, k: 100 };
  clampCamera(defaultCam);
  assert.equal(defaultCam.k, K_MAX);

  const fit = zoomToFit({ minX: -75, minY: -42.5, maxX: 75, maxY: 42.5 }, 960, 640, 20, { minK: 0.08, maxK: 120 });
  assert.ok(fit.k > K_MAX, `PCB zoom range must not be capped at schematic K_MAX (got ${fit.k})`);
  assert.ok(fit.k <= 120);
  const defaultFit = zoomToFit({ minX: -75, minY: -42.5, maxX: 75, maxY: 42.5 }, 960, 640, 20);
  assert.ok(defaultFit.k <= K_MAX);
  assert.ok(defaultFit.k >= K_MIN);
});

test('export viewport plan never mutates the live camera and clamps the copy', () => {
  const live = { x: 120, y: -40, k: 2 };
  const plan = planViewportExport(live, { w: 800, h: 600 }, { dpr: 2, maxDim: 4096, zoomLimits: { minK: 0.08, maxK: 120 } });
  assert.deepEqual(live, { x: 120, y: -40, k: 2 }, 'live camera must be untouched');
  assert.notEqual(plan.camera, live);
  assert.deepEqual(plan.camera, { x: 120, y: -40, k: 2 });
  assert.deepEqual(plan.viewBox, { x: 120, y: -40, w: 400, h: 300 });
  assert.deepEqual(plan.backing, { width: 1600, height: 1200, dpr: 2 });

  const clamped = planViewportExport({ x: Number.NaN, y: 0, k: 1000 }, { w: 100, h: 100 }, { dpr: 9, maxDim: 150 });
  assert.equal(clamped.camera.k, K_MAX);
  assert.equal(clamped.backing.dpr, 3);
  assert.deepEqual([clamped.backing.width, clamped.backing.height], [150, 150]);
});

/* ---------- 3D fit & alignment audit ---------- */

test('3D fit scale frames the board inside the viewport within scale clamps', () => {
  assert.equal(compute3dFitScale(1000, 500, 500, 250, 0.1), 1.8);
  assert.equal(compute3dFitScale(100, 100, 1000, 1000, 0.1, 0.12, 8), 0.12);
  assert.equal(compute3dFitScale(10000, 10000, 10, 10, 0.1, 0.12, 8), 8);
  assert.equal(compute3dFitScale(Number.NaN, 0, 0, Number.NaN, Number.NaN), 0.92);
});

test('alignment audit reports per-kind max error and worst offenders', () => {
  const features = [
    { id: 'pad-1', kind: 'pad' as const, nominal: { x: 10, y: 10 }, rendered: { x: 10, y: 10 } },
    { id: 'pad-2', kind: 'pad' as const, nominal: { x: 20, y: 10 }, rendered: { x: 20.03, y: 10.04 } },
    { id: 'hole-1', kind: 'hole' as const, nominal: { x: 2, y: 2 }, rendered: { x: 2, y: 2.2 } },
    { id: 'silk-1', kind: 'silkscreen' as const, nominal: { x: 0, y: 0 }, rendered: { x: 0, y: 0.01 } },
    { id: 'body-1', kind: 'body3d' as const, nominal: { x: 5, y: 5, z: 1 }, rendered: { x: 5, y: 5, z: 1.4 } }
  ];
  const audit = audit3dFeatureAlignment(features, 0.1);
  assert.equal(audit.ok, false);
  assert.equal(audit.byKind.pad.count, 2);
  assert.equal(audit.byKind.pad.maxErrorMm, 0.05);
  assert.equal(audit.byKind.pad.worstId, 'pad-2');
  assert.equal(audit.byKind.hole.maxErrorMm, 0.2);
  assert.equal(audit.byKind.body3d.maxErrorMm, 0.4);
  assert.equal(audit.maxErrorMm, 0.4);
  assert.deepEqual(audit.offenders.map((o) => o.id), ['body-1', 'hole-1']);

  const clean = audit3dFeatureAlignment(features.slice(0, 4), 0.25);
  assert.equal(clean.ok, true);
  assert.deepEqual(audit3dFeatureAlignment([], 0.05).byKind.pad, { count: 0, maxErrorMm: 0, worstId: null });
});

/* ---------- canvas backend probe & context recovery ---------- */

type ContextEvent = { preventDefault?: () => void };

function fakeCanvas(contexts: Record<string, unknown>) {
  const listeners = new Map<string, Set<(ev: ContextEvent) => void>>();
  return {
    getContext: (type: string) => contexts[type] ?? null,
    addEventListener: (type: string, fn: (ev: ContextEvent) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: ContextEvent) => void) => {
      listeners.get(type)?.delete(fn);
    },
    dispatch: (type: string, ev: ContextEvent) => {
      for (const fn of listeners.get(type) ?? []) fn(ev);
    },
    listenerCount: () => [...listeners.values()].reduce((n, set) => n + set.size, 0)
  };
}

function fakeGl(renderer: string) {
  return {
    getExtension: (name: string) => (name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 37446 } : null),
    getParameter: () => renderer
  };
}

test('renderer support probes WebGL2, WebGL1 and 2D fallback on a scratch canvas', () => {
  assert.equal(probeRendererSupport(() => fakeCanvas({ webgl2: {} })).backend, 'webgl2');
  assert.equal(probeRendererSupport(() => fakeCanvas({ webgl: {} })).backend, 'webgl1');
  assert.equal(probeRendererSupport(() => fakeCanvas({})).backend, 'canvas2d');
  const software = probeRendererSupport(() => fakeCanvas({ webgl2: fakeGl('Google SwiftShader') }));
  assert.equal(software.backend, 'canvas2d');
  assert.equal(software.software, true);
  assert.equal(probeRendererSupport(() => null).backend, 'canvas2d');
  assert.equal(probeRendererSupport(() => { throw new Error('no document'); }).backend, 'canvas2d');
});

test('software renderers are detected and treated as unavailable', () => {
  assert.equal(isSoftwareRenderer(fakeGl('ANGLE (NVIDIA GeForce RTX 3060)')), false);
  assert.equal(isSoftwareRenderer(fakeGl('Google SwiftShader')), true);
  assert.equal(isSoftwareRenderer(fakeGl('Mesa llvmpipe (LLVM 15.0.7)')), true);
  assert.equal(isSoftwareRenderer(null), false);
  assert.equal(isSoftwareRenderer({}), false);
  assert.equal(isSoftwareRenderer({ getExtension: () => { throw new Error('lost'); }, getParameter: () => '' }), false);
});

test('canvas surface controller acquires a backend and recovers from context loss', () => {
  const gl = { id: 'gl2' };
  const canvas = fakeCanvas({ webgl2: gl });
  const scratch = fakeCanvas({ webgl2: {} });
  const events: string[] = [];
  let disposedWith: unknown = null;
  let invalidated = 0;
  let backendAtInit: string | null = null;
  const controller = new CanvasSurfaceController({
    canvas,
    scratchCanvas: () => scratch,
    shaderCache: { invalidate: () => { invalidated++; return 1; } },
    resources: { disposeAll: (ctx) => { disposedWith = ctx; return 0; } },
    onBackend: (backend, context) => { backendAtInit = backend; events.push(`backend:${backend}:${context === gl ? 'gl' : 'other'}`); },
    onLost: () => events.push('lost'),
    onRestored: (backend) => events.push(`restored:${backend}`)
  });
  assert.equal(controller.currentBackend, 'webgl2');
  assert.equal(controller.currentContext, gl);
  assert.equal(backendAtInit, 'webgl2');

  let prevented = false;
  canvas.dispatch('webglcontextlost', { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(controller.recovery.contextLost, true);
  assert.equal(invalidated, 1);
  assert.equal(disposedWith, gl);
  assert.deepEqual(events, ['backend:webgl2:gl', 'lost']);

  canvas.dispatch('webglcontextrestored', {});
  assert.equal(controller.recovery.contextLost, false);
  assert.deepEqual(events, ['backend:webgl2:gl', 'lost', 'restored:webgl2']);

  controller.dispose();
  assert.equal(canvas.listenerCount(), 0);
  canvas.dispatch('webglcontextlost', {});
  assert.equal(controller.recovery.lossCount, 1);
});

test('canvas surface controller falls back to 2D when no WebGL context can be created', () => {
  const ctx2d = { id: '2d' };
  const canvas = fakeCanvas({ '2d': ctx2d });
  const seen: string[] = [];
  const controller = new CanvasSurfaceController({
    canvas,
    scratchCanvas: () => fakeCanvas({}),
    onBackend: (backend) => seen.push(backend)
  });
  assert.equal(controller.currentBackend, 'canvas2d');
  assert.equal(controller.currentContext, ctx2d);
  assert.deepEqual(seen, ['canvas2d']);
  controller.dispose();
});

/* ---------- 3D render plan (mask / cutaway / thermal) ---------- */

test('render plan drives mask opacity, cutaway clipping and a z-fight-free thermal overlay', () => {
  const layers = [
    { id: 'core', zMm: 0, kind: 'substrate' as const },
    { id: 'mask-top', zMm: 0.9, kind: 'mask' as const },
    { id: 'copper-top', zMm: 0.6, kind: 'copper' as const },
    { id: 'silk-top', zMm: 1.0, kind: 'silk' as const },
    { id: 'mask-bottom', zMm: -0.9, kind: 'mask' as const }
  ];
  const normal = buildViewer3dRenderPlan(layers, { boardThicknessMm: 1.6 });
  const topMask = normal.find((s) => s.id === 'mask-top');
  assert.equal(topMask?.opacity, 0.95);
  assert.ok(normal.every((s) => !s.clipped));
  assert.ok(normal.every((s) => !s.thermal));

  const xray = buildViewer3dRenderPlan(layers, { boardThicknessMm: 1.6, xray: true });
  assert.equal(xray.find((s) => s.id === 'mask-top')?.opacity, 0.32);

  const cut = buildViewer3dRenderPlan(layers, { boardThicknessMm: 1.6, cutawayZMm: 0.5 });
  assert.equal(cut.find((s) => s.id === 'core')?.clipped, false);
  assert.equal(cut.find((s) => s.id === 'copper-top')?.clipped, true);
  assert.equal(cut.find((s) => s.id === 'silk-top')?.clipped, true);

  const thermal = buildViewer3dRenderPlan(layers, { boardThicknessMm: 1.6, cutawayZMm: 0.5, thermalOverlay: true });
  const last = thermal[thermal.length - 1];
  assert.equal(last?.thermal, true);
  assert.equal(last?.id, '__thermal__');
  assert.equal(last?.clipped, false);
  const offsets = thermal.map((s) => `${s.polygonOffset.factor}:${s.polygonOffset.units}`);
  assert.equal(new Set(offsets).size, offsets.length, 'every layer gets a unique polygon offset');
  assert.equal(thermal.filter((s) => s.id !== '__thermal__').length, layers.length);
  const order = thermal.map((s) => s.order);
  assert.deepEqual(order, order.map((_, i) => i).sort((a, b) => a - b));
});
