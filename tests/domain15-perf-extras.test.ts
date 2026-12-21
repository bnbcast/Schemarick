/* Domain 15 extras: list virtualization, input normalization, renderer fallback,
 * Web Vitals collection, 3D alignment audit and z-fight-free render plans. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  clampListScrollTop,
  computeVirtualWindow,
  sliceVirtualItems,
  stableListKeys,
  trailingSpacerHeight
} from '../src/studio/perf-list.ts';
import { normalizeWheelDeltaY, isPinchGesture, resolveDragIntent, gridCellAt } from '../src/studio/perf-input.ts';
import {
  canUseOffscreenCanvas,
  createGraphicsSurface,
  estimateRgbaBytes,
  findExpensiveCanvasEffects,
  selectRendererBackend
} from '../src/studio/perf-renderer.ts';
import {
  WebVitalsCollector,
  WEB_VITAL_THRESHOLDS,
  connectWebVitalsObservers,
  loadVitalsBaseline,
  rateWebVital,
  readNavigationVitals,
  reportWebVitals,
  saveVitalsBaseline,
  startWebVitalsMonitoring,
  vitalsSnapshotFromValues
} from '../src/studio/perf-vitals.ts';
import type { PerfEntryLike, PerformanceObserverLike, VitalsEventHost } from '../src/studio/perf-vitals.ts';
import {
  DEFAULT_MEMORY_CEILING_BYTES,
  FRAME_BUDGET_MS,
  FrameTimeStats,
  LONG_TASK_MS,
  LongTaskRecorder,
  MemoryBudget,
  PERF_BUDGETS,
  SessionLeakAudit,
  ViewportCullIndex,
  batchDrawOps,
  crispStrokeCenter,
  evaluatePerfBudget,
  formatPerfBudgetLine,
  formatPerfOverlayLines,
  isCrispStrokeCenter,
  PerfOverlayState,
  runCooperativeSteps,
  shouldRenderDetail
} from '../src/studio/perf-utils.ts';
import { setCaughtErrorSink } from '../src/studio/error-reporting.ts';
import {
  CanvasSurfaceController,
  isSoftwareRenderer,
  probeRendererSupport
} from '../src/studio/display-shader-helpers.ts';
import { K_MAX, K_MIN, clampCamera, planViewportExport, zoomToFit } from '../src/studio/camera.ts';
import { audit3dFeatureAlignment, compute3dFitScale } from '../src/studio/viewer3d-tools.ts';
import { buildViewer3dRenderPlan } from '../src/studio/viewer3d-extras.ts';
import { runDrc, runDrcCooperative } from '../src/studio/drc-checks.ts';
import type { DrcBoardInput } from '../src/studio/drc-checks.ts';
import { cleanReferenceBoard } from '../src/studio/drc-corpus.ts';
import { executeIncrementalRepourCooperative } from '../src/studio/pcb-geometry-pour.ts';
import type { RepourPlan } from '../src/studio/pcb-geometry-pour.ts';
import { ExportJob, runStreamingZipJob } from '../src/studio/export-job.ts';
import { GerberLayerBuilder, assembleGerberLayerSet } from '../src/studio/export-gerber.ts';
import { ParallelRouteModel, driveParallelRouteCooperatively } from '../src/studio/pcb-route-engine.ts';
import type { RouteBoard, RouteNet, RoutePad } from '../src/studio/pcb-route-engine.ts';
import { ThumbnailQueue } from '../src/studio/perf-thumbnails.ts';
import type { IdleDeadlineLike, IdleScheduler } from '../src/studio/perf-thumbnails.ts';
import { RetryableImport, describeChunkLoadError } from '../src/studio/lazy-load.ts';
import { arePcbInspectorPropsEqual } from '../src/studio/inspector-memo.ts';
import type { PcbInspectorPanelProps } from '../src/studio/PcbInspectorPanel.tsx';
import type { GamepadGridSettings, GamepadLayerVisibility } from '../src/studio/PcbGamepadCanvas.tsx';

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

/* ---------- 0701: 2,000-component pan/zoom frame budget ---------- */

interface BenchEntity { id: string; minX: number; minY: number; maxX: number; maxY: number }

test('0701: 2,000-component pan/zoom render prep stays inside the 60 FPS CPU budget', () => {
  const entities: BenchEntity[] = Array.from({ length: 2000 }, (_, i) => {
    const x = (i % 50) * 12;
    const y = Math.floor(i / 50) * 10;
    return { id: `e${i}`, minX: x, minY: y, maxX: x + 4, maxY: y + 3 };
  });
  const cull = new ViewportCullIndex<BenchEntity>(64);
  cull.insertAll(entities);
  const frames = new FrameTimeStats(240);
  let visibleSum = 0;
  let batchSum = 0;
  const FRAMES = 180;
  for (let frame = 0; frame < FRAMES; frame++) {
    const started = performance.now();
    const viewport = { minX: frame * 1.5, minY: frame * 0.5, maxX: frame * 1.5 + 240, maxY: frame * 0.5 + 160 };
    const visible = cull.queryViewport(viewport);
    const ops = visible.map((e, i) => ({
      layer: i % 2 ? 'top' : 'bottom',
      style: e.id.endsWith('0') ? 'pad' : 'wire',
      strokeWidth: i % 3 === 0 ? 2 : 1,
      path: `M${e.minX} ${e.minY}L${e.maxX} ${e.maxY}`
    }));
    const batches = batchDrawOps(ops);
    for (const e of visible) shouldRenderDetail('micro-text', 0.5 + (e.minX % 1));
    frames.record(performance.now() - started);
    visibleSum += visible.length;
    batchSum += batches.length;
  }
  assert.ok(frames.p95() < FRAME_BUDGET_MS, `render-prep p95 ${frames.p95()} ms must stay under ${FRAME_BUDGET_MS.toFixed(2)} ms (measured on Node CPU, no GPU/browser frame timing)`);
  const avgVisible = visibleSum / FRAMES;
  assert.ok(avgVisible > 0 && avgVisible < 2000, `culling keeps a fraction of 2,000 entities visible (avg ${avgVisible})`);
  assert.ok(batchSum < visibleSum, 'batching collapses the draw ops of visible entities');
  assert.equal(evaluatePerfBudget('pan-frame', frames.p95()).ok, true);
});

/* ---------- 0714: cooperative long tasks ---------- */

test('0714: cooperative runner yields whenever the slice budget is spent', async () => {
  let clock = 0;
  const yields: number[] = [];
  const result = await runCooperativeSteps(
    Array.from({ length: 10 }, () => () => {
      clock += 5;
    }),
    { budgetMs: 8, now: () => clock, yieldFn: async () => { yields.push(clock); } }
  );
  assert.equal(result.steps, 10);
  assert.ok(result.yields >= 4, `expected repeated yields, got ${result.yields}`);
  assert.equal(yields.length, result.yields);
  assert.ok(result.maxSliceMs <= 10, `no slice may exceed two 5 ms steps (got ${result.maxSliceMs})`);
});

test('0714: cooperative DRC matches the sync report and yields between checks', async () => {
  const board = cleanReferenceBoard();
  board.pads?.push({ id: 'PX', ref: 'R9', pin: '1', net: 'OTHER', layer: 'top', x: 10.5, y: 10, widthMm: 1, heightMm: 1, smd: true });
  const sync = runDrc(board);
  assert.ok(sync.violations.length > 0, 'the fixture must produce violations');
  let clock = 0;
  const cooperative = await runDrcCooperative(board, {}, {
    budgetMs: 1,
    now: () => { clock += 1; return clock; },
    yieldFn: async () => {}
  });
  const sig = (v: { ruleId: string; message: string }) => `${v.ruleId}:${v.message}`;
  assert.deepEqual(cooperative.report.violations.map(sig), sync.violations.map(sig));
  assert.equal(cooperative.report.stats.checksRun, sync.stats.checksRun);
  assert.equal(cooperative.report.boardFingerprint, sync.boardFingerprint);
  assert.equal(cooperative.report.stats.total, sync.stats.total);
  assert.ok(cooperative.stats.yields >= cooperative.report.stats.checksRun - 1, `yields ${cooperative.stats.yields} for ${cooperative.report.stats.checksRun} checks`);
  assert.ok(cooperative.stats.maxSliceMs <= 10, `each check stays a short slice (max ${cooperative.stats.maxSliceMs})`);
});

test('0714: cooperative repour rebuilds every region in short slices', async () => {
  const plan: RepourPlan = {
    rebuild: Array.from({ length: 6 }, (_, i) => ({ id: `pour-${i}`, points: [{ x: i, y: 0 }, { x: i + 1, y: 0 }, { x: i + 1, y: 1 }] })),
    untouched: [],
    dirtyBoxes: [{ minX: 0, minY: 0, maxX: 10, maxY: 10 }],
    bvhCandidates: 6,
    naiveCandidates: 6
  };
  let clock = 0;
  const rebuilt: string[] = [];
  const { execution, stats } = await executeIncrementalRepourCooperative(plan, (region) => { rebuilt.push(region.id); clock += 4; }, {
    budgetMs: 2,
    now: () => clock,
    yieldFn: async () => {}
  });
  assert.deepEqual(rebuilt, plan.rebuild.map((r) => r.id));
  assert.deepEqual(execution.completedIds, plan.rebuild.map((r) => r.id));
  assert.equal(execution.capped, false);
  assert.ok(stats.yields >= 5, `expected a yield after nearly every region (got ${stats.yields})`);
});

test('0714: cooperative autoroute driver yields between routing ticks', async () => {
  const pad = (x: number, y: number): RoutePad => ({ x, y });
  const net = (id: string, pads: RoutePad[]): RouteNet => ({ id, name: id, classId: 'default', pads });
  const board: RouteBoard = {
    width: 20,
    height: 12,
    layers: ['F.Cu', 'B.Cu'],
    nets: [net('N1', [pad(1, 1), pad(18, 10)]), net('N2', [pad(1, 10), pad(18, 1)]), net('N3', [pad(2, 5), pad(17, 6)]), net('N4', [pad(4, 2), pad(4, 9)])],
    tracks: [],
    vias: []
  };
  let clock = 0;
  const model = new ParallelRouteModel(board, { workerCount: 2, maxIterations: 8000 });
  const result = await driveParallelRouteCooperatively(model, {
    budgetMs: 1,
    now: () => { clock += 3; return clock; },
    yieldFn: async () => {}
  });
  assert.equal(result.done, true);
  assert.equal(result.progress.routed, result.progress.total);
  assert.ok(result.ticks >= 2);
  assert.ok(result.stats.yields >= 1, `expected a yield between ticks (got ${result.stats.yields})`);

  const cancelling = new ParallelRouteModel(board, { workerCount: 1, maxIterations: 8000 });
  cancelling.cancel();
  const stopped = await driveParallelRouteCooperatively(cancelling);
  assert.equal(stopped.canceled, true);
  assert.equal(stopped.ticks, 1, 'a cancelled model completes its first tick immediately');
});

test('0714: streaming export yields the main thread between archive chunks', async () => {
  const entries = Array.from({ length: 24 }, (_, i) => ({ name: `file-${i}.txt`, content: `content ${i}`.repeat(20) }));
  let yields = 0;
  const result = await runStreamingZipJob(new ExportJob('test-job'), entries, undefined, {
    yieldEveryChunks: 4,
    yieldFn: async () => {
      yields++;
    }
  });
  assert.equal(result.status, 'completed');
  assert.ok(result.chunks.length > 4);
  assert.ok(yields >= 1, `expected at least one yield, got ${yields}`);
  const noYield = await runStreamingZipJob(new ExportJob('test-job-2'), entries);
  assert.equal(noYield.status, 'completed');
});

/* ---------- 0726: 4-hour session leak audit ---------- */

test('0726: a simulated 4-hour session keeps listeners, observers, nodes and GPU handles flat', () => {
  const live = new Map<string, Set<string>>();
  const acquire = (kind: string, id: string) => {
    const set = live.get(kind) ?? new Set<string>();
    set.add(id);
    live.set(kind, set);
  };
  const release = (kind: string, id: string) => {
    live.get(kind)?.delete(id);
  };
  const snapshot = () => Object.fromEntries([...live].map(([kind, set]) => [kind, set.size]));
  const audit = new SessionLeakAudit({ listener: 0, observer: 0, node: 0, gpu: 0 });
  const SECONDS = 4 * 60 * 60;
  for (let second = 0; second < SECONDS; second++) {
    for (let frame = 0; frame < 60; frame++) {
      /* RAF loop: one listener acquired and released per frame. */
      acquire('listener', `raf-${second % 7}`);
      release('listener', `raf-${second % 7}`);
    }
    if (second % 10 === 0) {
      /* Dialog / project switch: every resource is disposed on unmount. */
      for (let k = 0; k < 5; k++) {
        acquire('listener', `dialog-${k}`);
        acquire('observer', `resize-${k}`);
        acquire('node', `node-${k}`);
        acquire('gpu', `texture-${k}`);
      }
      for (let k = 0; k < 5; k++) {
        release('listener', `dialog-${k}`);
        release('observer', `resize-${k}`);
        release('node', `node-${k}`);
        release('gpu', `texture-${k}`);
      }
    }
    if (second % 60 === 0) audit.sample(`t+${second}s`, snapshot());
  }
  assert.equal(audit.samples.length, 240, 'one sample per simulated minute');
  assert.equal(audit.clean, true);
  assert.equal(audit.peakGrowth, 0);

  /* Control: the audit must actually catch a leak. */
  const leaky = new SessionLeakAudit({ listener: 0 });
  for (let m = 0; m < 5; m++) {
    acquire('listener', `leak-${m}`);
    leaky.sample(`m${m}`, snapshot());
  }
  assert.equal(leaky.clean, false);
  assert.ok(leaky.peakGrowth >= 5, `leak detection saw ${leaky.peakGrowth}`);
  for (let m = 0; m < 5; m++) release('listener', `leak-${m}`);
});

/* ---------- 0736: sub-pixel alignment at fractional DPR ---------- */

test('0736: 1px strokes stay crisp at 100/125/150/200% scaling', () => {
  for (const dpr of [1, 1.25, 1.5, 2]) {
    for (const width of [1, 2]) {
      for (const raw of [0.4, 10.3, 123.456, -7.77]) {
        const center = crispStrokeCenter(raw, width, dpr);
        assert.ok(isCrispStrokeCenter(center, width, dpr), `dpr=${dpr} width=${width} raw=${raw} -> ${center}`);
        assert.equal(crispStrokeCenter(center, width, dpr), center, 'snapping is idempotent');
      }
    }
  }
  assert.equal(isCrispStrokeCenter(10.5, 1, 1), true);
  assert.equal(isCrispStrokeCenter(10.3, 1, 1), false);
  assert.equal(isCrispStrokeCenter(10.3, 1, 1.25), false);
  assert.equal(crispStrokeCenter(Number.NaN, Number.NaN, Number.NaN), crispStrokeCenter(0, 1, 1));
});

/* ---------- 0740/0741: measured benchmarks and hard budgets ---------- */

/** Deterministic 500/2,000-part board: two pads, one track and one body per part. */
function benchmarkBoard(parts: number): DrcBoardInput {
  const cols = Math.ceil(Math.sqrt(parts) * 1.25);
  const board: DrcBoardInput = {
    widthMm: 600,
    heightMm: 600,
    thicknessMm: 1.6,
    pads: [],
    tracks: [],
    components: [],
    maskExpansionMm: 0.05
  };
  for (let i = 0; i < parts; i++) {
    const x = 10 + (i % cols) * 12;
    const y = 10 + Math.floor(i / cols) * 14;
    board.pads?.push({ id: `P${i}a`, ref: `R${i}`, pin: '1', net: `N${i}`, layer: 'top', x, y, widthMm: 1, heightMm: 1.2, smd: true });
    board.pads?.push({ id: `P${i}b`, ref: `R${i}`, pin: '2', net: `N${i}`, layer: 'top', x: x + 2, y, widthMm: 1, heightMm: 1.2, smd: true });
    board.tracks?.push({ id: `T${i}`, net: `N${i}`, layer: 'top', widthMm: 0.25, points: [{ x, y }, { x: x + 2, y }] });
    board.components?.push({ ref: `R${i}`, x: x + 1, y, widthMm: 3, depthMm: 1.5, heightMm: 0.5, twoPadPassive: true });
  }
  return board;
}

test('0740/0741: DRC and Gerber benchmarks stay inside their hard budgets', () => {
  runDrc(benchmarkBoard(100)); // JIT warm-up so the budget measures steady state
  const drcStart = performance.now();
  const drcReport = runDrc(benchmarkBoard(500));
  const drcBudget = evaluatePerfBudget('drc-500', performance.now() - drcStart);
  assert.equal(drcBudget.ok, true, formatPerfBudgetLine(drcBudget));
  assert.equal(drcReport.stats.checksRun, 24);

  const gerberStart = performance.now();
  const layers: Array<{ name: string; fileFunction: string; content: string }> = [];
  for (let layer = 0; layer < 4; layer++) {
    const builder = new GerberLayerBuilder({ title: `L${layer}`, fileFunction: `Copper,L${layer + 1},Signal` });
    for (let i = 0; i < 1000; i++) {
      const shape = { kind: 'circle' as const, diameterMm: 0.25 + (i % 3) * 0.05 };
      const at = { xMm: (i % 40) * 2.5, yMm: Math.floor(i / 40) * 2.5 };
      builder.flash(at, shape);
      builder.drawLine(at, { xMm: at.xMm + 1, yMm: at.yMm + 1 }, shape);
    }
    layers.push({ name: `L${layer}.gbr`, fileFunction: `Copper,L${layer + 1},Signal`, content: builder.finish() });
  }
  const gerberSet = assembleGerberLayerSet(layers);
  const gerberBudget = evaluatePerfBudget('gerber-export', performance.now() - gerberStart);
  assert.equal(gerberBudget.ok, true, formatPerfBudgetLine(gerberBudget));
  assert.equal(gerberSet.files.length, 4);
  assert.ok(gerberSet.files.every((file) => file.content.length > 1000));

  /* Browser-only budgets are declared and rated, but never faked in Node. */
  assert.equal(PERF_BUDGETS['cold-load']?.scope, 'browser');
  assert.equal(PERF_BUDGETS.tti?.scope, 'browser');
  assert.equal(evaluatePerfBudget('cold-load', 2400).ok, true);
  assert.equal(evaluatePerfBudget('cold-load', 2600).ok, false);
  assert.equal(evaluatePerfBudget('does-not-exist', 1).status, 'unknown');

  /* Cold-load proxy: serialize/parse a 2,000-part project and run its first
   * DRC. It excludes bundle download, script parse and paint (need a browser). */
  const payload = JSON.stringify(benchmarkBoard(2000));
  const coldStart = performance.now();
  const coldBoard = JSON.parse(payload) as DrcBoardInput;
  runDrc(coldBoard);
  const coldProxy = evaluatePerfBudget('cold-load', performance.now() - coldStart);
  assert.equal(coldProxy.ok, true, `cold-load proxy: ${formatPerfBudgetLine(coldProxy)}`);
});

test('0740: long-task recorder reports total blocking time for the diagnostics overlay', () => {
  const recorder = new LongTaskRecorder(10);
  assert.equal(recorder.record(12), false);
  assert.equal(recorder.record(LONG_TASK_MS + 30), true);
  assert.equal(recorder.record(80), true);
  assert.equal(recorder.record(Number.NaN), false);
  const stats = recorder.stats;
  assert.equal(stats.samples, 3);
  assert.equal(stats.overBudget, 2);
  assert.equal(stats.worstMs, 80);
  assert.equal(stats.totalBlockingMs, 60);
  recorder.reset();
  assert.equal(recorder.stats.samples, 0);
});

/* ---------- 0749: memory ceiling ---------- */

test('0749: a 2,000-part board stays under the 512 MB heap ceiling', () => {
  assert.equal(DEFAULT_MEMORY_CEILING_BYTES, 512 * 1024 * 1024);
  const before = process.memoryUsage().heapUsed;
  const board = benchmarkBoard(2000);
  const report = runDrc(board);
  const after = process.memoryUsage().heapUsed;
  const deltaMb = (after - before) / (1024 * 1024);
  assert.ok(after < DEFAULT_MEMORY_CEILING_BYTES, `heapUsed ${(after / (1024 * 1024)).toFixed(1)} MB must stay under 512 MB`);
  assert.ok(deltaMb < 256, `processing a 2,000-part board grew the heap by ${deltaMb.toFixed(1)} MB`);
  assert.ok(report.stats.checksRun >= 24);
  const budget = new MemoryBudget(DEFAULT_MEMORY_CEILING_BYTES);
  assert.equal(budget.allocate(after - before, '2000-part board'), true);
  assert.equal(budget.overBudget, false);
});

/* ---------- 0732/0733: lazy panes and retryable chunk imports ---------- */

test('0732: heavy Studio panes are code-split instead of statically imported', () => {
  const schem = readFileSync('src/studio/SchemPcbView.tsx', 'utf8');
  assert.doesNotMatch(schem, /import\s+IndustrialConsole\s+from/);
  assert.doesNotMatch(schem, /import\s+LibraryBrowserModal\s+from/);
  assert.doesNotMatch(schem, /import\s+\{[^}]*\bPcbPhotoViewCanvas\b[^}]*\}\s+from\s+'\.\/PcbPhotoAnd3DView\.tsx'/s);
  assert.match(schem, /import\('\.\/PcbPhotoAnd3DView\.tsx'\)/);
  assert.match(schem, /import\('\.\/IndustrialConsole\.tsx'\)/);
  assert.match(schem, /import\('\.\/LibraryBrowserModal\.tsx'\)/);
  assert.match(schem, /\{indOpen && \(<IndustrialConsole/, 'the console must only mount when opened');
  assert.match(schem, /\{libOpen && \(<LibraryBrowserModal/, 'the library browser must only mount when opened');
  const studio = readFileSync('src/Studio.tsx', 'utf8');
  assert.doesNotMatch(studio, /import\s+GitVcsModal\s+from/);
  assert.match(studio, /import\('\.\/studio\/GitVcsModal\.tsx'\)/);
  assert.match(studio, /\{gitOpen && \(<GitVcsModal/, 'the Git panel must only mount when opened');
  const settings = readFileSync('src/studio/pcb-view-settings.ts', 'utf8');
  assert.doesNotMatch(settings, /from '\.\/PcbPhotoAnd3DView\.tsx'/, 'viewer settings must not pull in the heavy viewer');
});

test('0733: failed chunk imports surface a friendly message and retry from scratch', async () => {
  let calls = 0;
  const controller = new RetryableImport(async () => {
    calls++;
    if (calls < 3) throw new Error('Failed to fetch dynamically imported module: /assets/GitVcsModal-abc.js');
    return { ok: true };
  });
  await assert.rejects(() => controller.load());
  assert.equal(controller.snapshot.state, 'error');
  assert.match(controller.snapshot.error ?? '', /could not be loaded/i);
  assert.equal(controller.canRetry, true);
  await assert.rejects(() => controller.load());
  assert.equal(controller.snapshot.attempts, 2);
  assert.deepEqual(await controller.load(), { ok: true });
  assert.equal(controller.snapshot.state, 'ready');
  assert.equal(calls, 3);

  const fresh = new RetryableImport(async () => {
    calls++;
    return 'x';
  });
  const [a, b] = await Promise.all([fresh.load(), fresh.load()]);
  assert.equal(a, b);
  assert.equal(calls, 4, 'concurrent loads share one in-flight import');

  const limited = new RetryableImport(async () => {
    throw new Error('offline');
  }, { maxAttempts: 1 });
  await assert.rejects(() => limited.load());
  assert.equal(limited.canRetry, false);
});

test('0733: chunk load errors are classified for the retry prompt', () => {
  assert.equal(describeChunkLoadError(new Error('Failed to fetch dynamically imported module')).kind, 'stale-chunk');
  assert.equal(describeChunkLoadError(new Error('Importing a module script failed.')).kind, 'stale-chunk');
  assert.equal(describeChunkLoadError(new Error('Failed to fetch')).kind, 'offline');
  assert.equal(describeChunkLoadError(new Error('weird')).kind, 'unknown');
  assert.equal(describeChunkLoadError('offline').retryable, true);
  assert.match(describeChunkLoadError(new Error('ChunkLoadError: Loading chunk 12 failed')).message, /updated/i);
  assert.match(describeChunkLoadError(new Error('Failed to fetch')).message, /connection/i);
});

/* ---------- 0734: stable list keys ---------- */

test('0734: list keys follow item identity across reorders and disambiguate duplicates', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(stableListKeys(rows, (r) => r.id), ['a', 'b', 'c']);
  const reordered = [rows[2], rows[0], rows[1]].filter((r): r is { id: string } => r !== undefined);
  assert.deepEqual(stableListKeys(reordered, (r) => r.id), ['c', 'a', 'b'], 'keys move with the items, not the index');
  assert.deepEqual(stableListKeys([{ id: 'x' }, { id: 'x' }, { id: 'x' }], (r) => r.id), ['x', 'x#2', 'x#3']);
  assert.deepEqual(stableListKeys([{}, {}], () => undefined), ['__index-0', '__index-1']);
  assert.deepEqual(stableListKeys([], () => 'x'), []);
});

test('0734: reorderable Studio lists no longer key rows by array index', () => {
  const files = [
    'src/studio/PcbInspectorPanel.tsx',
    'src/studio/DesignManagerPanel.tsx',
    'src/studio/GitVcsModal.tsx',
    'src/studio/WorkspaceProjectPanel.tsx',
    'src/studio/PcbLeftSidebar.tsx'
  ];
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    assert.doesNotMatch(code, /key=\{(?:i|idx|index)\}/, `${file} must key reorderable rows by identity`);
  }
});

/* ---------- 0735: inspector memoization ---------- */

const INSPECTOR_LAYERS: GamepadLayerVisibility = {
  topLayer: true, bottomLayer: true, topSilk: true, bottomSilk: true, outline: true, multiLayer: true,
  doc: true, topAsm: true, copperPour: true, vias: true, pads: true, tracks: true, prefixes: true,
  names: true, dimensions: true, keepouts: true, originAxes: true
};

const inspectorNoop = () => {};
const EMPTY_INSPECTOR_COMPONENTS: PcbInspectorPanelProps['components'] = [];

function inspectorProps(overrides: Partial<PcbInspectorPanelProps> = {}): PcbInspectorPanelProps {
  const noop = inspectorNoop;
  const grid: GamepadGridSettings = { sizeMm: 1, majorMult: 5, style: 'lines', brightness: 1 };
  return {
    components: EMPTY_INSPECTOR_COMPONENTS,
    selectedId: null,
    selectedCount: 0,
    onSelectComponent: noop,
    onUpdateComponent: noop,
    onResetComponent: noop,
    activeNetName: null,
    onSelectNet: noop,
    grid,
    setGrid: noop,
    snapSize: 0.127,
    onChangeSnapSize: noop,
    cursorMm: null,
    layers: INSPECTOR_LAYERS,
    setLayers: noop,
    boardStats: { vias: 0, traces: 0, nets: 0 },
    onCopyText: noop,
    ...overrides
  };
}

test('0735: inspector memo comparator skips equal value objects but re-renders on real changes', () => {
  const base = inspectorProps();
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps()), true);
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ grid: { ...base.grid } })), true, 'a new-but-equal grid object must not re-render');
  assert.equal(arePcbInspectorPropsEqual(inspectorProps({ cursorMm: { x: 1, y: 2 } }), inspectorProps({ cursorMm: { x: 1, y: 2 } })), true);
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ cursorMm: { x: 1, y: 2 } })), false);
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ selectedId: 'U1' })), false);
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ onSelectComponent: () => {} })), false, 'unstable callbacks must re-render');
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ grid: { ...base.grid, sizeMm: 2 } })), false);
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ layers: { ...base.layers, tracks: false } })), false);
  assert.equal(arePcbInspectorPropsEqual(base, inspectorProps({ boardStats: { vias: 1, traces: 0, nets: 0 } })), false);
  assert.equal(arePcbInspectorPropsEqual(base, base), true);
});

/* ---------- 0739: background thumbnail generation ---------- */

test('0739: thumbnails are generated in idle time, deduped, cancellable and isolated', () => {
  const requested: Array<(deadline: IdleDeadlineLike) => void> = [];
  const scheduler: IdleScheduler = {
    request: (callback) => {
      requested.push(callback);
      return requested.length;
    },
    cancel: () => {}
  };
  const queue = new ThumbnailQueue(scheduler, { maxPassMs: 1000 });
  const ready: string[] = [];
  for (let i = 0; i < 100; i++) queue.schedule(`p${i}`, () => `svg${i}`, (value) => ready.push(value));
  assert.equal(queue.schedule('p0', () => 'duplicate', () => ready.push('duplicate')), 'deduped');
  assert.equal(ready.length, 0, 'nothing is generated during the render that queued it');
  assert.equal(queue.stats.deduped, 1);
  assert.equal(queue.pendingCount, 100);

  const deadline = (): IdleDeadlineLike => {
    let left = 2;
    return { timeRemaining: () => left--, didTimeout: false };
  };
  const runPass = () => {
    const callback = requested.shift();
    assert.ok(callback, 'an idle callback must be pending');
    return callback(deadline());
  };
  assert.equal(runPass(), 2, 'one idle pass is bounded by the deadline');
  assert.deepEqual(ready, ['svg0', 'svg1']);
  assert.equal(requested.length, 1, 'a follow-up idle callback is scheduled for the rest');
  for (let pass = 0; pass < 49; pass++) runPass();
  assert.equal(ready.length, 100);
  assert.equal(queue.stats.generated, 100);

  queue.schedule('project-a:1', () => 'a', (value) => ready.push(value));
  queue.schedule('project-a:2', () => 'b', (value) => ready.push(value));
  queue.schedule('project-b:1', () => 'c', (value) => ready.push(value));
  assert.equal(queue.cancel('project-a:'), 2);
  runPass();
  assert.equal(ready[ready.length - 1], 'c');

  const errorScopes: string[] = [];
  setCaughtErrorSink((scope) => { errorScopes.push(scope); });
  try {
    queue.schedule('boom', () => {
      throw new Error('bad svg');
    }, () => ready.push('never'));
    queue.schedule('ok', () => 'fine', (value) => ready.push(value));
    runPass();
  } finally {
    setCaughtErrorSink(null);
  }
  assert.equal(queue.stats.failed, 1);
  assert.deepEqual(errorScopes, ['thumbnail-queue']);
  assert.equal(ready[ready.length - 1], 'fine', 'a failing thumbnail does not block the next one');
});

/* ---------- 0746: no expensive effects over animated canvases ---------- */

test('0746: no blur filters or box shadows sit on animated canvas surfaces', () => {
  const dir = 'src/styles';
  const offenders: string[] = [];
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.css'))) {
    const css = readFileSync(join(dir, file), 'utf8');
    for (const offender of findExpensiveCanvasEffects(css)) offenders.push(`${file}: ${offender.selector} { ${offender.declaration} }`);
  }
  assert.deepEqual(offenders, []);
  const synthetic = findExpensiveCanvasEffects(
    '.canvas-wrap{filter:blur(4px)} [data-testid="pcb-canvas"]{box-shadow:0 0 20px #000} .btn{filter:blur(2px)}'
  );
  assert.deepEqual(synthetic.map((o) => o.reason), ['blur-filter', 'box-shadow']);
  assert.equal(findExpensiveCanvasEffects('/* canvas{filter:blur(1px)} */ .hero{filter:blur(2px)}').length, 0);
});

/* ---------- 0750: production web-vitals monitoring ---------- */

type VitalsCallback = (list: { getEntries(): PerfEntryLike[] }) => void;

function fakeObserverFactory(callbacks: Map<string, VitalsCallback>, observed: string[] = []) {
  return (callback: VitalsCallback): PerformanceObserverLike => ({
    observe: (options) => {
      observed.push(options.type);
      callbacks.set(options.type, callback);
    },
    disconnect: () => {
      callbacks.clear();
    }
  });
}

test('0750: performance observers map entries into LCP/INP/CLS/FCP/TTFB', () => {
  const callbacks = new Map<string, VitalsCallback>();
  const observed: string[] = [];
  const connection = connectWebVitalsObservers(fakeObserverFactory(callbacks, observed));
  assert.deepEqual(observed, ['largest-contentful-paint', 'layout-shift', 'event', 'first-input', 'paint', 'navigation']);
  callbacks.get('largest-contentful-paint')?.({ getEntries: () => [{ startTime: 120, renderTime: 180, loadTime: 0 }] });
  callbacks.get('largest-contentful-paint')?.({ getEntries: () => [{ startTime: 90, renderTime: 100 }] });
  callbacks.get('layout-shift')?.({ getEntries: () => [{ value: 0.05, hadRecentInput: false }, { value: 0.2, hadRecentInput: true }, { value: 0.03, hadRecentInput: false }] });
  callbacks.get('event')?.({ getEntries: () => [{ duration: 120 }, { duration: 40 }] });
  callbacks.get('first-input')?.({ getEntries: () => [{ duration: 80 }] });
  callbacks.get('paint')?.({ getEntries: () => [{ name: 'first-paint', startTime: 50 }, { name: 'first-contentful-paint', startTime: 70 }] });
  callbacks.get('navigation')?.({ getEntries: () => [{ responseStart: 33 }] });
  assert.deepEqual(connection.read(), { LCP: 180, CLS: 0.08, INP: 120, FCP: 70, TTFB: 33 });
  assert.deepEqual([...connection.supported].sort(), ['CLS', 'FCP', 'INP', 'LCP', 'TTFB']);
  connection.disconnect();
  assert.deepEqual(connectWebVitalsObservers(() => { throw new Error('blocked'); }).supported, []);
  assert.deepEqual(connectWebVitalsObservers(null).read(), {});
});

test('0750: vitals report forwards metrics and alerts on poor values and regressions', () => {
  const collector = new WebVitalsCollector();
  collector.record('LCP', 5000);
  collector.record('INP', 150);
  const sent: Array<{ event: string; metrics: Record<string, number>; level?: string }> = [];
  const report = reportWebVitals(collector, {
    baseline: vitalsSnapshotFromValues({ LCP: 1000 }),
    send: (event, metrics, level) => {
      sent.push({ event, metrics, ...(level ? { level } : {}) });
      return true;
    }
  });
  assert.equal(report.snapshot.recorded, 2);
  assert.equal(report.metricsSent, 2);
  const kinds = report.alerts.map((a) => `${a.name}:${a.kind}`).sort();
  assert.deepEqual(kinds, ['LCP:poor', 'LCP:regression']);
  assert.ok(sent.some((s) => s.event === 'web-vitals' && s.metrics['web-vitals.LCP'] === 5000));
  assert.ok(sent.some((s) => s.event === 'web-vitals.poor' && s.level === 'ERROR'));
  assert.ok(sent.some((s) => s.event === 'web-vitals.regression' && s.level === 'WARN'));
  const silent = reportWebVitals(collector);
  assert.equal(silent.metricsSent, 0);
  assert.equal(silent.alertsSent, 0);
});

test('0750: monitoring flushes once on pagehide, persists the baseline and stops cleanly', () => {
  const listeners = new Map<string, Set<() => void>>();
  const host: VitalsEventHost = {
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener);
    }
  };
  const storageMap = new Map<string, string>();
  const storage = { getItem: (key: string) => storageMap.get(key) ?? null, setItem: (key: string, value: string) => { storageMap.set(key, value); } };
  saveVitalsBaseline(storage, vitalsSnapshotFromValues({ LCP: 1000 }));
  assert.equal(loadVitalsBaseline(storage)?.metrics.LCP?.rating, 'good');

  const callbacks = new Map<string, VitalsCallback>();
  const sent: string[] = [];
  const monitoring = startWebVitalsMonitoring({
    send: (event) => {
      sent.push(event);
      return true;
    },
    observerFactory: fakeObserverFactory(callbacks),
    storage,
    eventHost: host,
    isHidden: () => true
  });
  callbacks.get('largest-contentful-paint')?.({ getEntries: () => [{ startTime: 5000 }] });
  for (const listener of listeners.get('pagehide') ?? []) listener();
  assert.ok(sent.includes('web-vitals'));
  assert.ok(sent.includes('web-vitals.poor'));
  assert.ok(sent.includes('web-vitals.regression'));
  assert.ok(storageMap.has('schemarick:web-vitals-baseline:v1'));
  const sentBeforeSecondFlush = sent.length;
  for (const listener of listeners.get('pagehide') ?? []) listener();
  assert.equal(sent.length, sentBeforeSecondFlush, 'a session is reported exactly once');
  for (const listener of listeners.get('visibilitychange') ?? []) listener();
  assert.equal(sent.length, sentBeforeSecondFlush, 'visibilitychange after the flush is a no-op');
  monitoring.stop();
  assert.equal(listeners.get('pagehide')?.size ?? 0, 0);
  assert.equal(listeners.get('visibilitychange')?.size ?? 0, 0);
});

