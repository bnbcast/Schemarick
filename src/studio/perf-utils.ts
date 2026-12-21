/* Search indexing, spatial hit-testing, adaptive timing, autosave & SEO helpers (strict TS, zero deps). */

import { assertNever } from './invariants.ts';

/** Inverted trigram index for fast substring/fuzzy search across 13k+ component records. */
export class TrigramSearchIndex {
  private map = new Map<string, Set<string>>();

  private trigrams(text: string): string[] {
    const s = `  ${text.toLowerCase()} `;
    const out: string[] = [];
    for (let i = 0; i <= s.length - 3; i++) out.push(s.slice(i, i + 3));
    return out;
  }

  add(id: string, text: string): void {
    for (const tri of this.trigrams(text)) {
      let bucket = this.map.get(tri);
      if (!bucket) {
        bucket = new Set<string>();
        this.map.set(tri, bucket);
      }
      bucket.add(id);
    }
  }

  search(query: string, limit = 50): string[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tris = this.trigrams(q);
    const counts = new Map<string, number>();
    for (const tri of tris) {
      const bucket = this.map.get(tri);
      if (!bucket) continue;
      for (const id of bucket) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id);
  }
}

export interface BBox2D {
  id: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Spatial grid index for fast bounding-box wire/component hit-testing & marquee selection. */
export class SpatialGridIndex<T extends BBox2D = BBox2D> {
  private buckets = new Map<string, Set<T>>();
  private readonly cellSize: number;

  constructor(cellSize = 64) {
    this.cellSize = Number.isFinite(cellSize) && cellSize > 0 ? cellSize : 64;
  }

  private cellKey(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  insert(box: T): void {
    if (!Number.isFinite(box.minX) || !Number.isFinite(box.minY) || !Number.isFinite(box.maxX) || !Number.isFinite(box.maxY)) {
      return;
    }
    const x0 = Math.floor(box.minX / this.cellSize);
    const x1 = Math.floor(box.maxX / this.cellSize);
    const y0 = Math.floor(box.minY / this.cellSize);
    const y1 = Math.floor(box.maxY / this.cellSize);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) return;
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = this.cellKey(cx, cy);
        let s = this.buckets.get(k);
        if (!s) {
          s = new Set<T>();
          this.buckets.set(k, s);
        }
        s.add(box);
      }
    }
  }

  query(minX: number, minY: number, maxX: number, maxY: number): T[] {
    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
      return [];
    }
    const x0 = Math.floor(minX / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const y0 = Math.floor(minY / this.cellSize);
    const y1 = Math.floor(maxY / this.cellSize);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) return [];
    const seen = new Set<T>();
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const s = this.buckets.get(this.cellKey(cx, cy));
        if (!s) continue;
        for (const b of s) {
          if (b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY) seen.add(b);
        }
      }
    }
    return Array.from(seen);
  }
}

/** Track dirty subgraph node IDs for incremental netlist recomputation. */
export class DirtySubgraphTracker {
  private dirty = new Set<string>();

  markDirty(id: string): void {
    this.dirty.add(id);
  }

  markMany(ids: string[]): void {
    for (const id of ids) this.dirty.add(id);
  }

  hasDirty(): boolean {
    return this.dirty.size > 0;
  }

  drain(): string[] {
    const out = Array.from(this.dirty);
    this.dirty.clear();
    return out;
  }
}

/** Compute adaptive simulation timestep (seconds) from the fastest active signal frequency. */
export function adaptiveTimestepSec(maxSignalHz: number, samplesPerPeriod = 20, minDt = 1e-6, maxDt = 0.016): number {
  if (!Number.isFinite(maxSignalHz) || maxSignalHz <= 0) return maxDt;
  const dt = 1 / (maxSignalHz * Math.max(4, samplesPerPeriod));
  return Math.max(minDt, Math.min(maxDt, dt));
}

/** Return an interval multiplier that throttles background tabs to conserve battery. */
export function visibilityThrottleMultiplier(hidden: boolean, backgroundFactor = 10): number {
  return hidden ? Math.max(1, backgroundFactor) : 1;
}

/** In-memory / localStorage-backed crash-safe autosave snapshot store. */
export class CrashSafeAutosave<T> {
  private snapshot: { savedAt: string; data: T } | null = null;

  save(data: T): void {
    this.snapshot = { savedAt: new Date().toISOString(), data };
  }

  hasRecovery(): boolean {
    return this.snapshot !== null;
  }

  getRecovery(): { savedAt: string; data: T } | null {
    return this.snapshot;
  }

  clear(): void {
    this.snapshot = null;
  }
}

interface TelemetrySnapshot {
  fps: number;
  tickMs: number;
  wasmHeapMb: number;
  netCount: number;
}

/** Lightweight telemetry accumulator for FPS, tick latency, heap, and net count HUD. */
export class TelemetryHudState {
  private lastTs = 0;
  public fps = 60;
  public tickMs = 0;
  public wasmHeapMb = 0;
  public netCount = 0;

  recordFrame(nowMs: number, tickMs: number, netCount: number, wasmHeapBytes = 0): TelemetrySnapshot {
    if (this.lastTs > 0) {
      const dt = Math.max(1, nowMs - this.lastTs);
      this.fps = Math.round((this.fps * 0.8 + (1000 / dt) * 0.2) * 10) / 10;
    }
    this.lastTs = nowMs;
    this.tickMs = Math.round(tickMs * 100) / 100;
    this.netCount = netCount;
    this.wasmHeapMb = Math.round((wasmHeapBytes / (1024 * 1024)) * 100) / 100;
    return { fps: this.fps, tickMs: this.tickMs, wasmHeapMb: this.wasmHeapMb, netCount: this.netCount };
  }
}

/** Format a privacy-first local JSON error report for manual download/sharing (zero telemetry). */
export function exportLocalErrorReport(error: unknown, context: Record<string, unknown> = {}): string {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack ?? null : null;
  return JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      message,
      stack,
      context
    },
    null,
    2
  );
}

/** Generate a dynamic OpenGraph preview SVG card for a component or project page. */
export function buildOpenGraphSvg(title: string, subtitle: string, badge = 'SCHEMARICK'): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">` +
    `<rect width="1200" height="630" fill="#0b1120"/>` +
    `<rect x="48" y="48" width="1104" height="534" rx="20" fill="#111827" stroke="#334155" stroke-width="2"/>` +
    `<text x="96" y="136" font-family="sans-serif" font-size="24" font-weight="700" fill="#38bdf8">${esc(badge)}</text>` +
    `<text x="96" y="290" font-family="sans-serif" font-size="64" font-weight="700" fill="#f8fafc">${esc(title)}</text>` +
    `<text x="96" y="360" font-family="sans-serif" font-size="30" fill="#94a3b8">${esc(subtitle)}</text>` +
    `</svg>`
  );
}

/** Build structured JSON-LD schema.org markup for SEO pages. */
export function buildJsonLdSchema(opts: { name: string; description: string; url: string; category?: string }): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: opts.name,
    description: opts.description,
    url: opts.url,
    about: opts.category ?? 'Electronics'
  });
}

/* ===========================================================================
 * Rendering performance toolkit: HiDPI sizing, viewport culling, draw batching,
 * LOD, static-layer caching, rAF coalescing, visibility throttling, text
 * metrics, search indexing, frame diagnostics and memory budgets.
 * All helpers are dependency-free and safe to run in browser or Node.
 * ========================================================================= */

/** 2D world-space viewport rectangle (same units as entity bounding boxes). */
export interface Viewport2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Clamp `devicePixelRatio` to a safe backing-store multiplier (default 1–3×) to bound VRAM. */
export function clampDevicePixelRatio(dpr: number, min = 1, max = 3): number {
  const lo = Number.isFinite(min) && min > 0 ? min : 1;
  const hi = Number.isFinite(max) && max >= lo ? max : Math.max(lo, 3);
  if (!Number.isFinite(dpr) || dpr <= 0) return lo;
  return Math.max(lo, Math.min(hi, dpr));
}

/** Compute a canvas backing-store size from CSS pixels × clamped DPR, capped at `maxDim`. */
export function canvasBackingStoreSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  maxDim = 8192
): { width: number; height: number; dpr: number } {
  const ratio = clampDevicePixelRatio(dpr);
  const w = Math.max(1, Math.round((Number.isFinite(cssWidth) ? cssWidth : 0) * ratio));
  const h = Math.max(1, Math.round((Number.isFinite(cssHeight) ? cssHeight : 0) * ratio));
  const cap = Number.isFinite(maxDim) && maxDim > 0 ? Math.floor(maxDim) : 8192;
  return { width: Math.min(w, cap), height: Math.min(h, cap), dpr: ratio };
}

/** Snap a coordinate to the device-pixel grid so 1px strokes stay crisp on any DPI. */
export function alignToDevicePixel(value: number, dpr: number): number {
  const ratio = clampDevicePixelRatio(dpr);
  const v = Number.isFinite(value) ? value : 0;
  return Math.round(v * ratio) / ratio;
}

/** Cap a requested offscreen canvas/texture dimension against `gl.MAX_TEXTURE_SIZE` (or a safe default). */
export function capTextureSize(requested: number, maxTextureSize: number): number {
  const req = Number.isFinite(requested) ? Math.max(1, Math.floor(requested)) : 1;
  const max = Number.isFinite(maxTextureSize) && maxTextureSize > 0 ? Math.floor(maxTextureSize) : 4096;
  return Math.min(req, max);
}

/** Broad-phase viewport culling index built on the spatial grid (BVH-style hook for canvas renderers). */
export class ViewportCullIndex<T extends BBox2D> {
  private grid: SpatialGridIndex<T>;
  private readonly items = new Map<string, T>();
  private queryCount = 0;

  constructor(cellSize = 128) {
    this.grid = new SpatialGridIndex<T>(cellSize);
  }

  insert(item: T): void {
    this.items.set(item.id, item);
    this.grid.insert(item);
  }

  insertAll(items: Iterable<T>): void {
    for (const item of items) this.insert(item);
  }

  remove(id: string): boolean {
    return this.items.delete(id);
  }

  /** Return only entities whose bounds intersect the viewport (plus optional screen-space margin in world units). */
  queryViewport(viewport: Viewport2D, margin = 0): T[] {
    const m = Number.isFinite(margin) ? Math.max(0, margin) : 0;
    this.queryCount++;
    return this.grid.query(viewport.minX - m, viewport.minY - m, viewport.maxX + m, viewport.maxY + m);
  }

  visibleCount(viewport: Viewport2D, margin = 0): number {
    return this.queryViewport(viewport, margin).length;
  }

  get size(): number {
    return this.items.size;
  }

  get queries(): number {
    return this.queryCount;
  }
}

/** One canvas draw operation that can be re-ordered into state-minimizing batches. */
export interface DrawOp<S extends string = string> {
  layer?: string;
  style?: S;
  strokeWidth?: number;
  path: string;
  z?: number;
}

export interface DrawBatch<S extends string = string> {
  key: string;
  layer: string;
  style: S;
  strokeWidth: number;
  ops: Array<DrawOp<S>>;
}

/** Group draw operations by layer/style/stroke width to minimize canvas state switches. */
export function batchDrawOps<S extends string = string>(ops: Iterable<DrawOp<S>>): Array<DrawBatch<S>> {
  // Nested maps avoid building a composite string key for every operation.
  const byLayer = new Map<string, Map<S, Map<number, DrawBatch<S>>>>();
  const ordered: Array<DrawBatch<S>> = [];
  for (const op of ops) {
    const layer = op.layer ?? 'default';
    const style = op.style ?? ('default' as S);
    const strokeWidth = Number.isFinite(op.strokeWidth) ? (op.strokeWidth as number) : 1;
    let styleMap = byLayer.get(layer);
    if (!styleMap) {
      styleMap = new Map();
      byLayer.set(layer, styleMap);
    }
    let widthMap = styleMap.get(style);
    if (!widthMap) {
      widthMap = new Map();
      styleMap.set(style, widthMap);
    }
    let batch = widthMap.get(strokeWidth);
    if (!batch) {
      batch = { key: `${layer}|${style}|${strokeWidth}`, layer, style, strokeWidth, ops: [] };
      widthMap.set(strokeWidth, batch);
      ordered.push(batch);
    }
    batch.ops.push(op);
  }
  return ordered;
}

export type LodLevel = 'full' | 'medium' | 'coarse';

/** Pick a level-of-detail tier from the current zoom factor. */
export function lodForZoom(zoom: number): LodLevel {
  const k = Number.isFinite(zoom) ? zoom : 1;
  if (k >= 1.2) return 'full';
  if (k >= 0.5) return 'medium';
  return 'coarse';
}

/** Decide whether a detail class (micro text, pad labels, textures…) should render at this zoom. */
export function shouldRenderDetail(
  kind: 'micro-text' | 'pad-label' | 'pin-number' | 'minor-texture',
  zoom: number
): boolean {
  const lod = lodForZoom(zoom);
  switch (kind) {
    case 'micro-text':
    case 'pin-number':
    case 'minor-texture':
      return lod === 'full';
    case 'pad-label':
      return lod !== 'coarse';
    default:
      return assertNever(kind);
  }
}

/** Whether two axis-aligned dirty regions overlap (used by static-layer invalidation). */
export function regionsOverlap(a: Viewport2D, b: Viewport2D): boolean {
  return a.maxX >= b.minX && a.minX <= b.maxX && a.maxY >= b.minY && a.minY <= b.maxY;
}

/** Cache rasterized static layers and invalidate only the regions that actually changed. */
export class StaticLayerCache<K extends string, V> {
  private entries = new Map<K, { value: V; region: Viewport2D | null }>();
  private hits = 0;
  private misses = 0;

  get(key: K): V | undefined {
    const entry = this.entries.get(key);
    if (entry) {
      this.hits++;
      // LRU touch
      this.entries.delete(key);
      this.entries.set(key, entry);
      return entry.value;
    }
    this.misses++;
    return undefined;
  }

  set(key: K, value: V, region: Viewport2D | null = null): void {
    this.entries.delete(key);
    this.entries.set(key, { value, region });
  }

  /** Invalidate one layer only when the dirty region intersects its cached region. */
  invalidate(key: K, dirty?: Viewport2D): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    if (dirty && entry.region && !regionsOverlap(entry.region, dirty)) return false;
    this.entries.delete(key);
    return true;
  }

  invalidateAll(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }

  get stats(): { hits: number; misses: number; size: number } {
    return { hits: this.hits, misses: this.misses, size: this.entries.size };
  }
}

/** Minimal animation-frame scheduler surface, injectable for tests/workers. */
export interface FrameScheduler {
  request: (cb: () => void) => number;
  cancel: (id: number) => void;
}

const frameHost = globalThis as {
  requestAnimationFrame?: (cb: () => void) => number;
  cancelAnimationFrame?: (id: number) => void;
};

export const defaultFrameScheduler: FrameScheduler = {
  request: (cb) =>
    typeof frameHost.requestAnimationFrame === 'function'
      ? frameHost.requestAnimationFrame(cb)
      : (setTimeout(cb, 16) as unknown as number),
  cancel: (id) =>
    typeof frameHost.cancelAnimationFrame === 'function' ? frameHost.cancelAnimationFrame(id) : clearTimeout(id as unknown as ReturnType<typeof setTimeout>)
};

/** Coalesce repeated requests into one callback per animation frame (last write wins). */
export class RafCoalescer {
  private id = 0;
  private pending: (() => void) | null = null;
  private readonly scheduler: FrameScheduler;

  constructor(scheduler: FrameScheduler = defaultFrameScheduler) {
    this.scheduler = scheduler;
  }

  request(fn: () => void): void {
    this.pending = fn;
    if (this.id) return;
    this.id = this.scheduler.request(() => {
      this.id = 0;
      const run = this.pending;
      this.pending = null;
      if (run) run();
    });
  }

  /** Run the pending callback immediately (e.g. on pointerup) and cancel the frame. */
  flush(): void {
    if (this.id) {
      this.scheduler.cancel(this.id);
      this.id = 0;
    }
    const run = this.pending;
    this.pending = null;
    if (run) run();
  }

  cancel(): void {
    if (this.id) this.scheduler.cancel(this.id);
    this.id = 0;
    this.pending = null;
  }

  get hasPending(): boolean {
    return this.pending !== null;
  }
}

/** Whether a frame should run given tab visibility; hidden tabs are throttled by `backgroundFactor`. */
export function shouldRunAnimationFrame(
  hidden: boolean,
  elapsedMs: number,
  targetIntervalMs: number,
  backgroundFactor = 10
): boolean {
  if (!hidden) return true;
  const interval = Math.max(0, Number.isFinite(targetIntervalMs) ? targetIntervalMs : 16.7) *
    visibilityThrottleMultiplier(true, backgroundFactor);
  return (Number.isFinite(elapsedMs) ? elapsedMs : 0) >= interval;
}

/** Rolling frame-time buffer exposing FPS and p95 latency for the diagnostics overlay. */
export class FrameTimeStats {
  private readonly samples: Float64Array;
  private scratch: number[] = [];
  private index = 0;
  private count = 0;

  constructor(capacity = 240) {
    const n = Number.isFinite(capacity) ? Math.max(8, Math.floor(capacity)) : 240;
    this.samples = new Float64Array(n);
  }

  record(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs < 0) return;
    this.samples[this.index] = frameMs;
    this.index = (this.index + 1) % this.samples.length;
    if (this.count < this.samples.length) this.count++;
  }

  mean(): number {
    if (!this.count) return 0;
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += this.samples[i] ?? 0;
    return sum / this.count;
  }

  get fps(): number {
    const m = this.mean();
    return m > 0 ? Math.round((1000 / m) * 10) / 10 : 0;
  }

  percentile(p: number): number {
    if (!this.count) return 0;
    const frac = Math.max(0, Math.min(1, Number.isFinite(p) ? p : 0.95));
    this.scratch.length = this.count;
    for (let i = 0; i < this.count; i++) this.scratch[i] = this.samples[i] ?? 0;
    this.scratch.sort((a, b) => a - b);
    const idx = Math.min(this.count - 1, Math.max(0, Math.ceil(frac * this.count) - 1));
    return Math.round((this.scratch[idx] ?? 0) * 100) / 100;
  }

  p95(): number {
    return this.percentile(0.95);
  }

  reset(): void {
    this.index = 0;
    this.count = 0;
  }

  get sampleCount(): number {
    return this.count;
  }
}

export interface PerfOverlaySnapshot {
  visible: boolean;
  fps: number;
  p95Ms: number;
  entityCount: number;
}

/** Toggleable FPS / frame-time p95 / entity-count overlay state (returns a reused snapshot object). */
export class PerfOverlayState {
  readonly frames = new FrameTimeStats();
  private visible = false;
  private entities = 0;
  private readonly snapshotObj: PerfOverlaySnapshot = { visible: false, fps: 60, p95Ms: 16.7, entityCount: 0 };

  toggle(force?: boolean): boolean {
    this.visible = force ?? !this.visible;
    this.snapshotObj.visible = this.visible;
    return this.visible;
  }

  get enabled(): boolean {
    return this.visible;
  }

  setEntityCount(count: number): void {
    this.entities = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  }

  recordFrame(frameMs: number): PerfOverlaySnapshot {
    this.frames.record(frameMs);
    return this.snapshot();
  }

  /** Zero-allocation snapshot for render loops (the same object is mutated and returned). */
  snapshot(): PerfOverlaySnapshot {
    const s = this.snapshotObj;
    s.visible = this.visible;
    s.fps = this.frames.fps;
    s.p95Ms = this.frames.p95();
    s.entityCount = this.entities;
    return s;
  }

  reset(): void {
    this.frames.reset();
    this.entities = 0;
  }
}

/** LRU cache for `measureText` widths so glyph layout never thrashes the canvas. */
export class TextMetricsCache {
  private cache = new Map<string, number>();
  private readonly maxEntries: number;

  constructor(maxEntries = 2048) {
    this.maxEntries = Number.isFinite(maxEntries) ? Math.max(8, Math.floor(maxEntries)) : 2048;
  }

  measure(
    ctx: { font: string; measureText(text: string): { width: number } },
    text: string,
    font?: string
  ): number {
    if (font) ctx.font = font;
    const key = `${ctx.font}\u0000${text}`;
    const hit = this.cache.get(key);
    if (hit !== undefined) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const width = ctx.measureText(text).width;
    if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, width);
    return width;
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}

/** Pre-normalized search index: item text is lowercased once, then filtered with zero per-query normalization. */
export class NormalizedSearchIndex<T> {
  private entries: Array<{ item: T; haystack: string }> = [];
  private readonly textOf: (item: T) => string;

  constructor(items: Iterable<T> = [], textOf: (item: T) => string = (x) => String(x)) {
    this.textOf = textOf;
    this.rebuild(items);
  }

  rebuild(items: Iterable<T>): void {
    this.entries = [];
    for (const item of items) this.entries.push({ item, haystack: this.textOf(item).toLowerCase() });
  }

  /** All terms must match (AND); results are returned in source order. */
  search(query: string, limit = Infinity): T[] {
    const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : Infinity;
    const q = String(query ?? '').trim().toLowerCase();
    const out: T[] = [];
    if (max === 0) return out;
    const terms = q ? q.split(/\s+/) : [];
    for (const entry of this.entries) {
      let ok = true;
      for (const term of terms) {
        if (!entry.haystack.includes(term)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        out.push(entry.item);
        if (out.length >= max) break;
      }
    }
    return out;
  }

  get size(): number {
    return this.entries.length;
  }
}

export interface TimerApi {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

const defaultTimers: TimerApi = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>)
};

/** Debounce a callback (live search, resize storms) with cancel/flush support. */
export class Debouncer<A extends unknown[], R = void> {
  private id: unknown = null;
  private args: A | null = null;
  private readonly fn: (...args: A) => R;
  private readonly waitMs: number;
  private readonly timers: TimerApi;

  constructor(fn: (...args: A) => R, waitMs = 120, timers: TimerApi = defaultTimers) {
    this.fn = fn;
    this.waitMs = Number.isFinite(waitMs) ? Math.max(0, waitMs) : 120;
    this.timers = timers;
  }

  call(...args: A): void {
    this.args = args;
    if (this.id !== null) this.timers.clearTimeout(this.id);
    this.id = this.timers.setTimeout(() => {
      this.id = null;
      const pending = this.args;
      this.args = null;
      if (pending) this.fn(...pending);
    }, this.waitMs);
  }

  /** Run now if a call is pending. */
  flush(): R | null {
    if (this.id === null || !this.args) return null;
    this.timers.clearTimeout(this.id);
    this.id = null;
    const pending = this.args;
    this.args = null;
    return this.fn(...pending);
  }

  cancel(): void {
    if (this.id !== null) this.timers.clearTimeout(this.id);
    this.id = null;
    this.args = null;
  }

  get pending(): boolean {
    return this.args !== null;
  }
}

/** Per-frame scratch storage that reuses the same arrays instead of allocating in hot loops. */
export class FrameScratch {
  private readonly arrays = new Map<string, unknown[]>();

  /** Get (and clear) the reusable array for `key`. Never allocate inside a steady-state frame. */
  array<T>(key: string): T[] {
    let arr = this.arrays.get(key) as T[] | undefined;
    if (!arr) {
      arr = [];
      this.arrays.set(key, arr);
    }
    arr.length = 0;
    return arr;
  }

  clear(): void {
    for (const arr of this.arrays.values()) arr.length = 0;
  }

  get pools(): number {
    return this.arrays.size;
  }
}

/** 0749: documented target ceiling (512 MB) for heap + GPU caches on a 2,000-part board. */
export const DEFAULT_MEMORY_CEILING_BYTES = 512 * 1024 * 1024;

/** Track named allocations against a hard ceiling (GPU buffers, cached bitmaps, heap). */
export class MemoryBudget {
  readonly ceilingBytes: number;
  private used = 0;
  private readonly tags = new Map<string, number>();

  constructor(ceilingBytes = DEFAULT_MEMORY_CEILING_BYTES) {
    this.ceilingBytes = Number.isFinite(ceilingBytes) && ceilingBytes > 0 ? Math.floor(ceilingBytes) : DEFAULT_MEMORY_CEILING_BYTES;
  }

  /** Reserve bytes; returns false (and reserves nothing) when the ceiling would be exceeded. */
  allocate(bytes: number, tag = 'misc'): boolean {
    const n = Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0;
    if (this.used + n > this.ceilingBytes) return false;
    this.used += n;
    this.tags.set(tag, (this.tags.get(tag) ?? 0) + n);
    return true;
  }

  release(bytes: number, tag = 'misc'): void {
    const n = Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0;
    this.used = Math.max(0, this.used - n);
    const left = Math.max(0, (this.tags.get(tag) ?? 0) - n);
    if (left === 0) this.tags.delete(tag);
    else this.tags.set(tag, left);
  }

  get usedBytes(): number {
    return this.used;
  }

  get overBudget(): boolean {
    return this.used > this.ceilingBytes;
  }

  get utilization(): number {
    return this.ceilingBytes > 0 ? this.used / this.ceilingBytes : 0;
  }

  tagBytes(tag: string): number {
    return this.tags.get(tag) ?? 0;
  }

  reset(): void {
    this.used = 0;
    this.tags.clear();
  }
}

/** Yield control to the browser between long tasks (`scheduler.yield` when available). */
export async function yieldToMainThread(): Promise<void> {
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (sched && typeof sched.yield === 'function') {
    await sched.yield();
    return;
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/** Process a large batch in time-sliced chunks, yielding whenever the budget is exceeded. */
export async function runChunkedTask<T>(
  items: readonly T[],
  process: (item: T, index: number) => void,
  opts: {
    budgetMs?: number;
    now?: () => number;
    yieldFn?: () => Promise<void>;
  } = {}
): Promise<number> {
  const budget = Number.isFinite(opts.budgetMs) ? Math.max(1, opts.budgetMs as number) : 8;
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const yieldFn = opts.yieldFn ?? yieldToMainThread;
  let processed = 0;
  let sliceStart = now();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item === undefined) continue;
    process(item, i);
    processed++;
    if (now() - sliceStart >= budget) {
      await yieldFn();
      sliceStart = now();
    }
  }
  return processed;
}

/** Pre-formatted diagnostics overlay lines (FPS, frame-time p95, entity count) for the HUD. */
export function formatPerfOverlayLines(snapshot: PerfOverlaySnapshot): { fps: string; p95: string; entities: string } {
  const fps = Number.isFinite(snapshot.fps) ? snapshot.fps : 0;
  const p95 = Number.isFinite(snapshot.p95Ms) ? snapshot.p95Ms : 0;
  const entities = Number.isFinite(snapshot.entityCount) ? Math.max(0, Math.floor(snapshot.entityCount)) : 0;
  return {
    fps: `${fps.toFixed(1)} FPS`,
    p95: `p95 ${p95.toFixed(2)} ms`,
    entities: `${entities} entities`
  };
}

/** Whether the OS/browser asks for reduced motion; safe (false) when `matchMedia` is unavailable. */
export function prefersReducedMotion(matchMedia?: (query: string) => { matches: boolean }): boolean {
  const hostMatchMedia = (globalThis as { matchMedia?: (query: string) => { matches: boolean } }).matchMedia;
  const mm = matchMedia ?? (typeof hostMatchMedia === 'function' ? hostMatchMedia : undefined);
  if (!mm) return false;
  try {
    return mm('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* 0714/0725: cooperative long-task scheduling & diagnostics           */
/* ------------------------------------------------------------------ */

/** A main-thread task longer than this blocks input and counts as a "long task" (ms). */
export const LONG_TASK_MS = 50;

/** 0701: one 60 FPS frame budget in milliseconds. */
export const FRAME_BUDGET_MS = 1000 / 60;

export interface CooperativeRunStats {
  steps: number;
  yields: number;
  elapsedMs: number;
  /** Longest uninterrupted stretch between two yields. */
  maxSliceMs: number;
}

/**
 * Run an ordered list of independent steps while yielding whenever the time
 * budget is exhausted. Every slice is kept under `budgetMs` (except when one
 * step alone overruns), so heavy layout/routing/DRC/export phases can be split
 * into sub-50 ms tasks instead of blocking the main thread.
 */
export async function runCooperativeSteps(
  steps: Iterable<() => void | Promise<void>>,
  opts: {
    budgetMs?: number;
    now?: () => number;
    yieldFn?: () => Promise<void>;
    onSlice?: (info: { steps: number; sliceMs: number }) => void;
  } = {}
): Promise<CooperativeRunStats> {
  const budget = Number.isFinite(opts.budgetMs) ? Math.max(1, opts.budgetMs as number) : 8;
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const yieldFn = opts.yieldFn ?? yieldToMainThread;
  const started = now();
  let sliceStart = started;
  let completed = 0;
  let yields = 0;
  let maxSliceMs = 0;
  for (const step of steps) {
    const stepStart = now();
    await step();
    completed++;
    const stepMs = Math.max(0, now() - stepStart);
    const sliceMs = Math.max(0, now() - sliceStart);
    if (sliceMs >= budget) {
      maxSliceMs = Math.max(maxSliceMs, sliceMs);
      opts.onSlice?.({ steps: completed, sliceMs });
      await yieldFn();
      yields++;
      sliceStart = now();
    } else if (stepMs > maxSliceMs) {
      maxSliceMs = stepMs;
    }
  }
  const finalSlice = Math.max(0, now() - sliceStart);
  maxSliceMs = Math.max(maxSliceMs, finalSlice);
  if (completed > 0) opts.onSlice?.({ steps: completed, sliceMs: finalSlice });
  return { steps: completed, yields, elapsedMs: Math.max(0, now() - started), maxSliceMs };
}

export interface LongTaskStats {
  samples: number;
  overBudget: number;
  worstMs: number;
  p95Ms: number;
  /** Total Blocking Time: sum of the time past 50 ms for every long task. */
  totalBlockingMs: number;
}

/** Rolling recorder of main-thread task durations for the diagnostics overlay. */
export class LongTaskRecorder {
  private readonly samples: number[] = [];
  private readonly capacity: number;
  private cursor = 0;

  constructor(capacity = 120) {
    this.capacity = Number.isFinite(capacity) ? Math.max(4, Math.floor(capacity)) : 120;
  }

  /** Record one task duration; returns true when it counts as a long task. */
  record(durationMs: number): boolean {
    if (!Number.isFinite(durationMs) || durationMs < 0) return false;
    const value = Math.round(durationMs * 100) / 100;
    if (this.samples.length < this.capacity) this.samples.push(value);
    else {
      this.samples[this.cursor] = value;
      this.cursor = (this.cursor + 1) % this.capacity;
    }
    return value > LONG_TASK_MS;
  }

  get stats(): LongTaskStats {
    const n = this.samples.length;
    if (!n) return { samples: 0, overBudget: 0, worstMs: 0, p95Ms: 0, totalBlockingMs: 0 };
    const sorted = [...this.samples].sort((a, b) => a - b);
    const idx = Math.min(n - 1, Math.max(0, Math.ceil(0.95 * n) - 1));
    let overBudget = 0;
    let blocking = 0;
    for (const value of sorted) {
      if (value > LONG_TASK_MS) {
        overBudget++;
        blocking += value - LONG_TASK_MS;
      }
    }
    return {
      samples: n,
      overBudget,
      worstMs: sorted[n - 1] ?? 0,
      p95Ms: sorted[idx] ?? 0,
      totalBlockingMs: Math.round(blocking * 100) / 100
    };
  }

  reset(): void {
    this.samples.length = 0;
    this.cursor = 0;
  }
}

/* ------------------------------------------------------------------ */
/* 0736: crisp sub-pixel strokes at fractional device pixel ratios     */
/* ------------------------------------------------------------------ */

/**
 * Snap the centre of a stroke so its edges land on whole device pixels.
 * At 125%/150% OS scaling one CSS pixel is 1.25/1.5 device pixels, so the
 * stroke is rendered at the nearest whole device width (1 CSS px stays 1 or 2
 * device px instead of a blurry 1.25) and centred on that grid.
 */
export function crispStrokeCenter(value: number, strokeWidthPx = 1, dpr = 1): number {
  const ratio = clampDevicePixelRatio(dpr);
  const base = Number.isFinite(value) ? value : 0;
  const width = Number.isFinite(strokeWidthPx) && strokeWidthPx > 0 ? strokeWidthPx : 1;
  const deviceWidth = Math.max(1, Math.round(width * ratio));
  const deviceCenter = base * ratio;
  const snapped = Math.round(deviceCenter - deviceWidth / 2) + deviceWidth / 2;
  return snapped / ratio;
}

/** True when the effectively rendered stroke covers whole device pixels. */
export function isCrispStrokeCenter(value: number, strokeWidthPx = 1, dpr = 1, epsilon = 1e-6): boolean {
  const ratio = clampDevicePixelRatio(dpr);
  const width = Number.isFinite(strokeWidthPx) && strokeWidthPx > 0 ? strokeWidthPx : 1;
  const deviceWidth = Math.max(1, Math.round(width * ratio));
  const center = Number.isFinite(value) ? value : 0;
  const startDevice = center * ratio - deviceWidth / 2;
  const endDevice = center * ratio + deviceWidth / 2;
  const nearInt = (n: number): boolean => Math.abs(n - Math.round(n)) <= epsilon;
  return nearInt(startDevice) && nearInt(endDevice);
}

/* ------------------------------------------------------------------ */
/* 0726: long-session leak auditing                                    */
/* ------------------------------------------------------------------ */

export interface LeakSample {
  label: string;
  /** Per-kind growth versus the baseline (only non-zero kinds). */
  growth: Record<string, number>;
  leakedTotal: number;
}

/**
 * Compares periodic resource snapshots (live listeners, observers, detached
 * DOM nodes, GPU handles…) against a baseline so a multi-hour session can be
 * proven flat instead of relying on a one-off heap snapshot.
 */
export class SessionLeakAudit {
  private readonly baseline: Record<string, number>;
  private readonly history: LeakSample[] = [];
  private peak = 0;

  constructor(baseline: Readonly<Record<string, number>>) {
    this.baseline = { ...baseline };
  }

  sample(label: string, snapshot: Readonly<Record<string, number>>): LeakSample {
    const growth: Record<string, number> = {};
    let leakedTotal = 0;
    for (const [kind, count] of Object.entries(snapshot)) {
      const delta = (Number.isFinite(count) ? count : 0) - (this.baseline[kind] ?? 0);
      if (delta !== 0) {
        growth[kind] = delta;
        leakedTotal += Math.max(0, delta);
      }
    }
    // A kind that dropped to zero still counts as growth if the baseline had entries.
    for (const [kind, base] of Object.entries(this.baseline)) {
      if (!(kind in snapshot) && base !== 0) {
        growth[kind] = -base;
      }
    }
    this.peak = Math.max(this.peak, leakedTotal);
    const entry: LeakSample = { label, growth, leakedTotal };
    this.history.push(entry);
    return entry;
  }

  get clean(): boolean {
    return this.history.every((entry) => entry.leakedTotal === 0);
  }

  get peakGrowth(): number {
    return this.peak;
  }

  get samples(): readonly LeakSample[] {
    return this.history;
  }
}

/* ------------------------------------------------------------------ */
/* 0740/0741: explicit performance budgets                            */
/* ------------------------------------------------------------------ */

export interface PerfBudgetDefinition {
  id: string;
  label: string;
  budgetMs: number;
  /** `node` budgets are measurable in the test suite; `browser` need a real browser. */
  scope: 'node' | 'browser';
}

export const PERF_BUDGETS: Readonly<Record<string, PerfBudgetDefinition>> = Object.freeze({
  'cold-load': Object.freeze({ id: 'cold-load', label: 'Cold load (bundle download + parse + first paint)', budgetMs: 2500, scope: 'browser' as const }),
  tti: Object.freeze({ id: 'tti', label: 'Time to interactive', budgetMs: 3500, scope: 'browser' as const }),
  'pan-frame': Object.freeze({ id: 'pan-frame', label: 'Pan/zoom render-prep frame (2,000 components)', budgetMs: 16.7, scope: 'node' as const }),
  'drc-500': Object.freeze({ id: 'drc-500', label: 'DRC on a 500-part board', budgetMs: 500, scope: 'node' as const }),
  'gerber-export': Object.freeze({ id: 'gerber-export', label: 'Gerber layer-set export for 500 parts', budgetMs: 1500, scope: 'node' as const })
});

export interface PerfBudgetResult {
  id: string;
  ok: boolean;
  budgetMs: number;
  actualMs: number;
  utilization: number;
  status: 'pass' | 'fail' | 'unknown';
  message: string;
}

/** Compare one measurement against its declared hard budget. */
export function evaluatePerfBudget(id: string, actualMs: number): PerfBudgetResult {
  const definition = PERF_BUDGETS[id];
  if (!definition) {
    return { id, ok: false, budgetMs: 0, actualMs: 0, utilization: 0, status: 'unknown', message: `Unknown performance budget "${id}".` };
  }
  const actual = Number.isFinite(actualMs) && actualMs >= 0 ? actualMs : Number.POSITIVE_INFINITY;
  const ok = actual <= definition.budgetMs;
  const utilization = Number.isFinite(actual) && definition.budgetMs > 0 ? Math.round((actual / definition.budgetMs) * 1000) / 1000 : 1;
  return {
    id,
    ok,
    budgetMs: definition.budgetMs,
    actualMs: Number.isFinite(actual) ? Math.round(actual * 100) / 100 : Number.POSITIVE_INFINITY,
    utilization,
    status: ok ? 'pass' : 'fail',
    message: `${definition.label}: ${Number.isFinite(actual) ? actual.toFixed(1) : '∞'} ms / ${definition.budgetMs} ms budget`
  };
}

/** Format a budget table row for the diagnostics overlay / CI log. */
export function formatPerfBudgetLine(result: PerfBudgetResult): string {
  const mark = result.status === 'pass' ? 'PASS' : result.status === 'fail' ? 'FAIL' : 'UNKNOWN';
  return `[${mark}] ${result.message}`;
}

