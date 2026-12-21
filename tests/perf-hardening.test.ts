/* Domain 15 hardening: rendering performance, WebGL resource discipline, 3D helpers. */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FrameScratch,
  FrameTimeStats,
  MemoryBudget,
  NormalizedSearchIndex,
  PerfOverlayState,
  RafCoalescer,
  StaticLayerCache,
  TextMetricsCache,
  ViewportCullIndex,
  alignToDevicePixel,
  batchDrawOps,
  canvasBackingStoreSize,
  capTextureSize,
  clampDevicePixelRatio,
  lodForZoom,
  prefersReducedMotion,
  regionsOverlap,
  runChunkedTask,
  shouldRenderDetail,
  shouldRunAnimationFrame,
  Debouncer
} from '../src/studio/perf-utils.ts';
import { K_MAX, K_MIN, cloneCamera, resetCamera, withIsolatedCamera, worldToScreen, zoomToFit } from '../src/studio/camera.ts';
import { VoiceLimiter, disposeAudioContext, resumeAudioContext } from '../src/studio/audio-synth.ts';
import { computeDynamicClipPlanes, featureAlignmentErrorMm } from '../src/studio/viewer3d-tools.ts';
import { buildMissingModelStandIn, clampCutawayPlane, resolveTransparentLayerOrder } from '../src/studio/viewer3d-extras.ts';
import {
  ShaderProgramCache,
  WebGlRecoveryState,
  WebGlResourceTracker,
  attachWebGlContextRecovery,
  chooseFragmentPrecision,
  readMaxTextureSize
} from '../src/studio/display-shader-helpers.ts';
import { batchJumperWirePaths, jumperWirePath } from '../src/studio/breadboard-visual-extras.ts';
import { sanitizeSvgArtwork } from '../src/studio/svg-art.ts';

/* ---------- fakes ---------- */

function fakeFrameScheduler() {
  let nextId = 1;
  const callbacks = new Map<number, () => void>();
  return {
    scheduler: {
      request: (cb: () => void) => {
        const id = nextId++;
        callbacks.set(id, cb);
        return id;
      },
      cancel: (id: number) => {
        callbacks.delete(id);
      }
    },
    runFrame: () => {
      const pending = [...callbacks.entries()];
      callbacks.clear();
      for (const [, cb] of pending) cb();
    },
    pending: () => callbacks.size
  };
}

function fakeTimerApi() {
  let nextId = 1;
  const timers = new Map<number, () => void>();
  return {
    timers: {
      setTimeout: (fn: () => void, _ms: number) => {
        const id = nextId++;
        timers.set(id, fn);
        return id;
      },
      clearTimeout: (id: unknown) => {
        timers.delete(id as number);
      }
    },
    runAll: () => {
      const pending = [...timers.values()];
      timers.clear();
      for (const fn of pending) fn();
    },
    pending: () => timers.size
  };
}

/* ---------- HiDPI / texture limits ---------- */

test('devicePixelRatio is clamped to 1–3× and backing stores are capped', () => {
  assert.equal(clampDevicePixelRatio(2), 2);
  assert.equal(clampDevicePixelRatio(4), 3);
  assert.equal(clampDevicePixelRatio(0.5), 1);
  assert.equal(clampDevicePixelRatio(Number.NaN), 1);
  assert.equal(clampDevicePixelRatio(4, 1, 2), 2);

  assert.deepEqual(canvasBackingStoreSize(800, 600, 2), { width: 1600, height: 1200, dpr: 2 });
  assert.deepEqual(canvasBackingStoreSize(800, 600, 4), { width: 2400, height: 1800, dpr: 3 });
  assert.deepEqual(canvasBackingStoreSize(8000, 600, 1, 4096), { width: 4096, height: 600, dpr: 1 });
});

test('device-pixel alignment snaps 1px strokes to the physical grid', () => {
  assert.equal(alignToDevicePixel(10.24, 2), 10);
  assert.equal(alignToDevicePixel(10.3, 2), 10.5);
  assert.equal(alignToDevicePixel(10.3, 0), 10);
});

test('texture dimensions are capped against MAX_TEXTURE_SIZE', () => {
  assert.equal(capTextureSize(16384, 8192), 8192);
  assert.equal(capTextureSize(1024, 8192), 1024);
  assert.equal(capTextureSize(-5, 8192), 1);
  assert.equal(capTextureSize(100, Number.NaN), 100);
});

/* ---------- viewport culling & batching ---------- */

test('viewport culling index returns only visible entities and honors margin', () => {
  const cull = new ViewportCullIndex<{ id: string; minX: number; minY: number; maxX: number; maxY: number }>(64);
  for (let i = 0; i < 100; i++) {
    cull.insertAll([{ id: `a${i}`, minX: i * 50, minY: 0, maxX: i * 50 + 10, maxY: 10 }]);
  }
  assert.equal(cull.size, 100);
  const visible = cull.queryViewport({ minX: 0, minY: 0, maxX: 60, maxY: 20 });
  assert.deepEqual(visible.map((b) => b.id).sort(), ['a0', 'a1']);
  const withMargin = cull.queryViewport({ minX: 0, minY: 0, maxX: 60, maxY: 20 }, 50);
  assert.deepEqual(withMargin.map((b) => b.id).sort(), ['a0', 'a1', 'a2']);
  assert.equal(cull.queries, 2);
});

test('draw operations are batched by layer/style/stroke width without losing order', () => {
  const ops = [
    { layer: 'wires', style: 'red', strokeWidth: 2, path: 'M0 0L1 1' },
    { layer: 'wires', style: 'red', strokeWidth: 2, path: 'M2 2L3 3' },
    { layer: 'wires', style: 'blue', strokeWidth: 2, path: 'M4 4L5 5' },
    { layer: 'pads', style: 'red', strokeWidth: 2, path: 'M6 6L7 7' },
    { layer: 'wires', style: 'red', strokeWidth: 2, path: 'M8 8L9 9' }
  ];
  const batches = batchDrawOps(ops);
  assert.equal(batches.length, 3);
  const red = batches.find((b) => b.layer === 'wires' && b.style === 'red');
  assert.ok(red);
  assert.deepEqual(red!.ops.map((o) => o.path), ['M0 0L1 1', 'M2 2L3 3', 'M8 8L9 9']);
});

test('LOD hides micro detail only when zoomed far out', () => {
  assert.equal(lodForZoom(2), 'full');
  assert.equal(lodForZoom(0.8), 'medium');
  assert.equal(lodForZoom(0.1), 'coarse');
  assert.equal(shouldRenderDetail('micro-text', 2), true);
  assert.equal(shouldRenderDetail('micro-text', 0.4), false);
  assert.equal(shouldRenderDetail('pad-label', 0.8), true);
  assert.equal(shouldRenderDetail('pad-label', 0.2), false);
});

/* ---------- static layer cache ---------- */

test('static layer cache invalidates only overlapping dirty regions', () => {
  const cache = new StaticLayerCache<'grid' | 'copper', string>();
  cache.set('grid', 'grid-data', { minX: 0, minY: 0, maxX: 100, maxY: 100 });
  cache.set('copper', 'pour-data', { minX: 200, minY: 200, maxX: 300, maxY: 300 });
  assert.equal(cache.get('grid'), 'grid-data');
  assert.equal(cache.invalidate('grid', { minX: 500, minY: 500, maxX: 600, maxY: 600 }), false);
  assert.equal(cache.get('grid'), 'grid-data');
  assert.equal(cache.invalidate('grid', { minX: 90, minY: 90, maxX: 120, maxY: 120 }), true);
  assert.equal(cache.get('grid'), undefined);
  assert.equal(cache.get('copper'), 'pour-data');
  cache.invalidateAll();
  assert.equal(cache.size, 0);
  assert.equal(regionsOverlap({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: 1, minY: 1, maxX: 2, maxY: 2 }), true);
  assert.equal(regionsOverlap({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: 2, minY: 2, maxX: 3, maxY: 3 }), false);
});

/* ---------- rAF coalescing / visibility ---------- */

test('RAF coalescer collapses a pointermove storm into one frame', () => {
  const fake = fakeFrameScheduler();
  const coalescer = new RafCoalescer(fake.scheduler);
  const seen: number[] = [];
  for (let i = 0; i < 25; i++) coalescer.request(() => seen.push(i));
  assert.equal(fake.pending(), 1);
  assert.equal(coalescer.hasPending, true);
  fake.runFrame();
  assert.deepEqual(seen, [24]);
  assert.equal(coalescer.hasPending, false);

  coalescer.request(() => seen.push(99));
  coalescer.flush();
  assert.deepEqual(seen, [24, 99]);

  coalescer.request(() => seen.push(123));
  coalescer.cancel();
  fake.runFrame();
  assert.deepEqual(seen, [24, 99]);
});

test('hidden-tab frame gate throttles instead of stopping the simulation', () => {
  assert.equal(shouldRunAnimationFrame(false, 0, 16.7), true);
  assert.equal(shouldRunAnimationFrame(true, 4, 16.7), false);
  assert.equal(shouldRunAnimationFrame(true, 200, 16.7), true);
  assert.equal(shouldRunAnimationFrame(true, 40, 16.7, 2), true);
});

/* ---------- frame diagnostics ---------- */

test('frame time stats expose FPS and p95 for the diagnostics overlay', () => {
  const stats = new FrameTimeStats(100);
  for (let i = 0; i < 95; i++) stats.record(10);
  for (let i = 0; i < 5; i++) stats.record(40);
  assert.ok(stats.fps > 0);
  assert.equal(stats.p95(), 10);
  assert.equal(stats.percentile(1), 40);
  stats.reset();
  assert.equal(stats.sampleCount, 0);
  assert.equal(stats.fps, 0);
});

test('perf overlay state toggles and returns a reused snapshot object', () => {
  const overlay = new PerfOverlayState();
  assert.equal(overlay.enabled, false);
  assert.equal(overlay.toggle(), true);
  assert.equal(overlay.toggle(), false);
  overlay.toggle(true);
  overlay.setEntityCount(2048);
  overlay.recordFrame(16);
  const snap = overlay.snapshot();
  assert.equal(snap.visible, true);
  assert.equal(snap.entityCount, 2048);
  assert.equal(overlay.snapshot(), snap);
  overlay.setEntityCount(Number.NaN);
  assert.equal(overlay.snapshot().entityCount, 0);
});

/* ---------- text metrics cache ---------- */

test('text metrics cache avoids repeated measureText calls', () => {
  let calls = 0;
  const ctx = {
    font: '12px sans',
    measureText: (text: string) => {
      calls++;
      return { width: text.length * 6 };
    }
  };
  const cache = new TextMetricsCache(16);
  assert.equal(cache.measure(ctx, 'abc'), 18);
  assert.equal(cache.measure(ctx, 'abc'), 18);
  assert.equal(calls, 1);
  assert.equal(cache.measure(ctx, 'abc', '14px sans'), 18);
  assert.equal(calls, 2);
  assert.equal(cache.size, 2);
});

/* ---------- search index / debounce ---------- */

test('normalized search index filters 10k+ parts case-insensitively with AND terms', () => {
  const parts = Array.from({ length: 10000 }, (_, i) => ({
    id: `p${i}`,
    text: `Part ${i} ${i % 2 ? 'resistor' : 'capacitor'} ${i % 7 === 0 ? 'USB' : ''}`
  }));
  const index = new NormalizedSearchIndex(parts, (p) => p.text);
  assert.equal(index.size, 10000);
  assert.equal(index.search('usb').length, Math.ceil(10000 / 7));
  const resistor123 = index.search('RESISTOR 123');
  assert.ok(resistor123.some((p) => p.id === 'p123'));
  assert.ok(resistor123.every((p) => p.text.toLowerCase().includes('resistor') && p.text.includes('123')));
  assert.equal(index.search('resistor 123')[0]?.id, 'p123');
  assert.equal(index.search('', 5).length, 5);
  assert.equal(index.search('zzz').length, 0);
  index.rebuild([{ id: 'only', text: 'Solo Part' }]);
  assert.equal(index.size, 1);
  assert.equal(index.search('solo')[0]?.id, 'only');
});

test('debouncer fires once with the last arguments and supports flush/cancel', () => {
  const fake = fakeTimerApi();
  const calls: string[] = [];
  const debounced = new Debouncer<[string], void>((value) => { calls.push(value); }, 120, fake.timers);
  debounced.call('a');
  debounced.call('b');
  debounced.call('c');
  assert.equal(fake.pending(), 1);
  assert.equal(debounced.pending, true);
  fake.runAll();
  assert.deepEqual(calls, ['c']);

  debounced.call('d');
  assert.equal(debounced.flush(), undefined);
  assert.deepEqual(calls, ['c', 'd']);
  assert.equal(fake.pending(), 0);

  debounced.call('e');
  debounced.cancel();
  fake.runAll();
  assert.deepEqual(calls, ['c', 'd']);
});

/* ---------- hot-loop scratch / memory ---------- */

test('frame scratch reuses the same array across frames with zero steady-state allocation', () => {
  const scratch = new FrameScratch();
  const first = scratch.array<number>('wires');
  first.push(1, 2, 3);
  const second = scratch.array<number>('wires');
  assert.equal(first, second);
  assert.equal(second.length, 0);
  assert.equal(scratch.pools, 1);
  scratch.clear();
});

test('memory budget enforces a ceiling and tracks per-tag usage', () => {
  const budget = new MemoryBudget(1000);
  assert.equal(budget.allocate(400, 'textures'), true);
  assert.equal(budget.allocate(500, 'buffers'), true);
  assert.equal(budget.allocate(200, 'textures'), false);
  assert.equal(budget.usedBytes, 900);
  assert.equal(budget.tagBytes('textures'), 400);
  assert.equal(budget.overBudget, false);
  assert.equal(budget.utilization, 0.9);
  budget.release(400, 'textures');
  assert.equal(budget.usedBytes, 500);
  assert.equal(budget.allocate(500, 'textures'), true);
  budget.reset();
  assert.equal(budget.usedBytes, 0);
});

test('chunked task yields to the main thread when its time budget is exceeded', async () => {
  let clock = 0;
  const events: string[] = [];
  const processed = await runChunkedTask(
    [1, 2, 3, 4, 5],
    (n) => {
      clock += 3;
      events.push(`p${n}`);
    },
    {
      budgetMs: 5,
      now: () => clock,
      yieldFn: async () => {
        events.push('yield');
      }
    }
  );
  assert.equal(processed, 5);
  assert.deepEqual(events, ['p1', 'p2', 'yield', 'p3', 'p4', 'yield', 'p5']);
});

test('reduced-motion preference is read defensively', () => {
  assert.equal(prefersReducedMotion(() => ({ matches: true })), true);
  assert.equal(prefersReducedMotion(() => ({ matches: false })), false);
  assert.equal(prefersReducedMotion(() => { throw new Error('nope'); }), false);
  assert.equal(prefersReducedMotion(), false);
});

/* ---------- camera: zoom-to-fit, reset, export isolation ---------- */

test('zoom-to-fit frames the board inside the viewport within zoom clamps', () => {
  const bounds = { minX: -500, minY: -300, maxX: 500, maxY: 300 };
  const cam = zoomToFit(bounds, 980, 620, 24);
  assert.ok(cam.k >= K_MIN && cam.k <= K_MAX);
  const [sx0, sy0] = worldToScreen(bounds.minX, bounds.minY, cam);
  const [sx1, sy1] = worldToScreen(bounds.maxX, bounds.maxY, cam);
  assert.ok(sx0 >= -0.001 && sy0 >= -0.001, `top-left inside viewport (${sx0}, ${sy0})`);
  assert.ok(sx1 <= 980.001 && sy1 <= 620.001, `bottom-right inside viewport (${sx1}, ${sy1})`);
});

test('zoom-to-fit survives NaN/degenerate bounds', () => {
  const cam = zoomToFit({ minX: Number.NaN, minY: 0, maxX: Number.NaN, maxY: 0 });
  assert.ok(Number.isFinite(cam.x) && Number.isFinite(cam.y) && Number.isFinite(cam.k));
  assert.ok(cam.k >= K_MIN && cam.k <= K_MAX);
});

test('reset and clone helpers never share camera state', () => {
  assert.deepEqual(resetCamera(), { x: 0, y: 0, k: 1 });
  const live = { x: 12, y: 34, k: 2 };
  const copy = cloneCamera(live);
  copy.x = 999;
  assert.equal(live.x, 12);
  assert.deepEqual(withIsolatedCamera(live, (c) => {
    c.k = 3;
    return c.k;
  }), 3);
  assert.equal(live.k, 2);
});

/* ---------- audio ---------- */

function fakeAudioContext(state = 'suspended') {
  const ctx = {
    state,
    calls: [] as string[],
    resume: async () => {
      ctx.calls.push('resume');
      ctx.state = 'running';
    },
    suspend: async () => {
      ctx.calls.push('suspend');
      ctx.state = 'suspended';
    },
    close: async () => {
      ctx.calls.push('close');
      ctx.state = 'closed';
    }
  };
  return ctx;
}

test('audio context resumes from a gesture and survives autoplay rejection', async () => {
  const ctx = fakeAudioContext('suspended');
  assert.equal(await resumeAudioContext(ctx), 'running');
  const blocked = {
    state: 'suspended',
    resume: async () => {
      throw new Error('NotAllowedError');
    }
  };
  assert.equal(await resumeAudioContext(blocked), 'suspended');
});

test('audio context is suspended then closed exactly once', async () => {
  const ctx = fakeAudioContext('running');
  await disposeAudioContext(ctx);
  assert.deepEqual(ctx.calls, ['suspend', 'close']);
  assert.equal(ctx.state, 'closed');
  await disposeAudioContext(ctx);
  assert.deepEqual(ctx.calls, ['suspend', 'close']);
});

test('voice limiter caps simultaneous voices and steals the oldest', () => {
  const limiter = new VoiceLimiter(2);
  assert.deepEqual(limiter.acquire('a'), { allowed: true, stolenId: null });
  assert.deepEqual(limiter.acquire('b'), { allowed: true, stolenId: null });
  assert.deepEqual(limiter.acquire('c'), { allowed: true, stolenId: 'a' });
  assert.deepEqual(limiter.acquire('c'), { allowed: false, stolenId: null });
  assert.equal(limiter.activeCount, 2);
  assert.deepEqual([...limiter.activeIds], ['b', 'c']);
  assert.equal(limiter.stealCount, 1);
  assert.equal(limiter.release('b'), true);
  assert.deepEqual(limiter.releaseAll(), ['c']);
  assert.equal(limiter.activeCount, 0);
});

/* ---------- 3D viewer helpers ---------- */

test('dynamic clip planes keep a tight near/far ratio for thin boards', () => {
  const thin = computeDynamicClipPlanes({ min: [0, 0, -0.8], max: [200, 150, 0.8] });
  assert.ok(thin.near > 0);
  assert.ok(thin.far > thin.near);
  assert.ok(thin.nearFarRatio < 10, `ratio ${thin.nearFarRatio}`);
  const huge = computeDynamicClipPlanes({ min: [0, 0, 0], max: [2000, 1500, 1.6] });
  assert.ok(huge.near > thin.near);
  assert.ok(huge.nearFarRatio < 10, `ratio ${huge.nearFarRatio}`);
  const manual = computeDynamicClipPlanes({ min: [0, 0, 0], max: [10, 10, 10] }, { distanceMm: 500 });
  assert.ok(manual.far > 500);
});

test('feature alignment error is signed and millimeter-rounded', () => {
  assert.equal(featureAlignmentErrorMm(10.005, 10), 0.005);
  assert.equal(featureAlignmentErrorMm(9.5, 10), -0.5);
  assert.equal(featureAlignmentErrorMm(Number.NaN, 10), -10);
});

test('missing 3D models get dimensioned bounding-box stand-ins', () => {
  const standIn = buildMissingModelStandIn('U7', { w: 5, h: 4, d: 1.2 });
  assert.equal(standIn.ref, 'U7');
  assert.equal(standIn.kind, 'standin');
  assert.equal(standIn.box.maxX - standIn.box.minX, 5);
  assert.equal(standIn.box.maxZ, 1.2);
  assert.ok(standIn.label.includes('U7'));
  const clamped = buildMissingModelStandIn('X1', { w: -2, h: 0, d: Number.NaN });
  assert.ok(clamped.sizeMm.w > 0 && clamped.sizeMm.h > 0 && clamped.sizeMm.d > 0);
});

test('transparent layers render back-to-front with polygon offsets to prevent z-fighting', () => {
  const ordered = resolveTransparentLayerOrder([
    { id: 'mask-top', zMm: 1.0, transparent: true },
    { id: 'copper-top', zMm: 0.5 },
    { id: 'silk-top', zMm: 2.0 },
    { id: 'mask-bottom', zMm: -1.0, transparent: true }
  ]);
  assert.deepEqual(ordered.map((l) => l.id), ['silk-top', 'copper-top', 'mask-bottom', 'mask-top']);
  const mask = ordered.filter((l) => l.id.startsWith('mask'));
  for (const layer of mask) assert.ok(layer.polygonOffset.factor < 0);
  assert.equal(clampCutawayPlane(10, 1.6), 0.8);
  assert.equal(clampCutawayPlane(-10, 1.6), -0.8);
  assert.equal(clampCutawayPlane(0.2, 1.6), 0.2);
});

/* ---------- WebGL resource discipline ---------- */

function fakeGl() {
  const deleted: string[] = [];
  const gl = {
    deleteTexture: (r: object) => deleted.push(`texture:${(r as { id: string }).id}`),
    deleteBuffer: (r: object) => deleted.push(`buffer:${(r as { id: string }).id}`),
    deleteVertexArray: (r: object) => deleted.push(`vertexArray:${(r as { id: string }).id}`),
    deleteFramebuffer: (r: object) => deleted.push(`framebuffer:${(r as { id: string }).id}`),
    deleteRenderbuffer: (r: object) => deleted.push(`renderbuffer:${(r as { id: string }).id}`),
    deleteProgram: (r: object) => deleted.push(`program:${(r as { id: string }).id}`),
    deleteShader: (r: object) => deleted.push(`shader:${(r as { id: string }).id}`)
  };
  return { gl, deleted };
}

test('WebGL resources are tracked per kind and explicitly disposed', () => {
  const tracker = new WebGlResourceTracker();
  const { gl, deleted } = fakeGl();
  tracker.trackTexture({ id: 't1' });
  tracker.trackBuffer({ id: 'b1' });
  tracker.trackVertexArray({ id: 'v1' });
  tracker.trackFramebuffer({ id: 'f1' });
  tracker.trackRenderbuffer({ id: 'r1' });
  tracker.trackProgram({ id: 'p1' });
  tracker.trackShader({ id: 's1' });
  tracker.trackTexture(null);
  assert.equal(tracker.liveCount, 7);
  assert.equal(tracker.liveCountOf('texture'), 1);
  assert.equal(tracker.disposeAll(gl), 7);
  assert.equal(tracker.liveCount, 0);
  assert.equal(deleted.length, 7);
  assert.equal(tracker.stats.allocated, 7);
  assert.equal(tracker.stats.disposed, 7);
});

test('50 repeated project open/close cycles leave zero GPU allocations behind', () => {
  const { gl } = fakeGl();
  const tracker = new WebGlResourceTracker();
  for (let cycle = 0; cycle < 50; cycle++) {
    tracker.trackTexture({ id: `t${cycle}` });
    tracker.trackBuffer({ id: `b${cycle}` });
    tracker.trackVertexArray({ id: `v${cycle}` });
    tracker.trackFramebuffer({ id: `f${cycle}` });
    tracker.trackProgram({ id: `p${cycle}` });
    tracker.disposeAll(gl);
    assert.equal(tracker.liveCount, 0, `cycle ${cycle} leaked`);
  }
  assert.equal(tracker.stats.allocated, 250);
  assert.equal(tracker.stats.disposed, 250);
});

function fakeShaderGl(opts: { compileOk?: boolean; linkOk?: boolean } = {}) {
  let id = 1;
  const stats = { shadersCreated: 0, programsCreated: 0, shadersDeleted: 0, programsDeleted: 0 };
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    createShader: () => {
      stats.shadersCreated++;
      return { id: id++, kind: 'shader' };
    },
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => opts.compileOk !== false,
    getShaderInfoLog: () => null,
    deleteShader: () => {
      stats.shadersDeleted++;
    },
    createProgram: () => {
      stats.programsCreated++;
      return { id: id++, kind: 'program' };
    },
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => opts.linkOk !== false,
    getProgramInfoLog: () => null,
    deleteProgram: () => {
      stats.programsDeleted++;
    }
  };
  return { gl, stats };
}

test('shader program cache compiles once per source pair and invalidates on context loss', () => {
  const { gl, stats } = fakeShaderGl();
  const cache = new ShaderProgramCache(gl);
  const first = cache.getOrCompile('void main(){}', 'void main(){gl_FragColor=vec4(1.);}');
  const second = cache.getOrCompile('void main(){}', 'void main(){gl_FragColor=vec4(1.);}');
  assert.ok(first);
  assert.equal(first, second);
  assert.deepEqual(cache.stats, { size: 1, hits: 1, misses: 1, failures: 0 });
  assert.equal(stats.programsCreated, 1);
  assert.equal(stats.shadersDeleted, 2);

  cache.getOrCompile('void main(){}', 'void main(){gl_FragColor=vec4(0.);}');
  assert.equal(cache.stats.misses, 2);

  assert.equal(cache.invalidate(gl), 2);
  assert.equal(cache.stats.size, 0);
  assert.equal(stats.programsDeleted, 2);
});

test('shader compilation failure is reported without caching a broken program', () => {
  const { gl } = fakeShaderGl({ compileOk: false });
  const cache = new ShaderProgramCache(gl);
  assert.equal(cache.getOrCompile('v', 'f'), null);
  assert.equal(cache.stats.failures, 1);
  assert.equal(cache.stats.size, 0);
});

test('fragment precision falls back to mediump when highp is unsupported', () => {
  const base = { FRAGMENT_SHADER: 1, HIGH_FLOAT: 2 };
  assert.equal(chooseFragmentPrecision({ ...base, getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }) }), 'highp');
  assert.equal(chooseFragmentPrecision({ ...base, getShaderPrecisionFormat: () => ({ precision: 0, rangeMin: 15, rangeMax: 15 }) }), 'mediump');
  assert.equal(chooseFragmentPrecision({ ...base, getShaderPrecisionFormat: () => null }), 'mediump');
  assert.equal(chooseFragmentPrecision({ ...base, getShaderPrecisionFormat: () => { throw new Error('x'); } }), 'mediump');
});

test('WebGL context recovery handlers attach, notify, preventDefault, and detach', () => {
  const listeners = new Map<string, Set<(ev: { preventDefault?: () => void }) => void>>();
  const target = {
    addEventListener: (type: string, fn: (ev: { preventDefault?: () => void }) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: { preventDefault?: () => void }) => void) => {
      listeners.get(type)?.delete(fn);
    }
  };
  const dispatch = (type: string, ev: { preventDefault?: () => void }) => {
    for (const fn of listeners.get(type) ?? []) fn(ev);
  };
  const recovery = new WebGlRecoveryState();
  let lost = 0;
  let restored = 0;
  const detach = attachWebGlContextRecovery(target, recovery, {
    onLost: () => lost++,
    onRestored: () => restored++
  });
  let prevented = false;
  dispatch('webglcontextlost', { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(recovery.contextLost, true);
  assert.equal(recovery.lossCount, 1);
  assert.equal(lost, 1);
  dispatch('webglcontextrestored', {});
  assert.equal(recovery.contextLost, false);
  assert.equal(restored, 1);
  detach();
  dispatch('webglcontextlost', {});
  assert.equal(recovery.lossCount, 1);
});

test('MAX_TEXTURE_SIZE is read safely from the GL context', () => {
  const gl = { MAX_TEXTURE_SIZE: 7, getParameter: () => 16384 };
  assert.equal(readMaxTextureSize(gl), 16384);
  assert.equal(readMaxTextureSize({ ...gl, getParameter: () => undefined }), 4096);
  assert.equal(readMaxTextureSize({ ...gl, getParameter: () => { throw new Error('lost'); } }), 4096);
});

/* ---------- wire rendering optimization ---------- */

test('hundreds of jumper wires batch into a few SVG paths with LOD simplification', () => {
  const wires = Array.from({ length: 240 }, (_, i) => ({
    id: `w${i}`,
    from: [i * 3, 0] as [number, number],
    to: [i * 3 + 10, 20] as [number, number],
    color: i % 3 === 0 ? '#22c55e' : i % 3 === 1 ? '#ef4444' : '#3b82f6',
    strokeWidth: i % 5 === 0 ? 3 : 2
  }));
  const batches = batchJumperWirePaths(wires, { zoom: 1 });
  assert.ok(batches.length <= 6);
  assert.equal(batches.reduce((sum, b) => sum + b.count, 0), 240);
  for (const batch of batches) assert.ok(batch.d.length > 0);

  const far = batchJumperWirePaths(wires, { zoom: 0.25 });
  assert.ok(far.every((b) => !b.d.includes('Q')), 'low zoom uses straight segments');
  assert.ok(batches.some((b) => b.d.includes('Q')), 'full zoom keeps bezier sag');
  assert.equal(jumperWirePath([0, 0], [10, 10], { simplified: true }), 'M0 0L10 10');
});

/* ---------- SVG node budget ---------- */

test('SVG sanitizer caps emitted DOM node counts', () => {
  const many = `<svg>${'<rect/>'.repeat(30000)}</svg>`;
  const out = sanitizeSvgArtwork(many);
  const nodeCount = (out.match(/</g) ?? []).length;
  assert.ok(nodeCount <= 20005, `node count ${nodeCount}`);
  assert.ok(out.startsWith('<svg'));
});
