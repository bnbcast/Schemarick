/* Search indexing, spatial hit-testing, adaptive timing, autosave & SEO helpers (strict TS, zero deps). */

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
export class SpatialGridIndex {
  private buckets = new Map<string, Set<BBox2D>>();

  constructor(private readonly cellSize = 64) {}

  private cellKey(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  insert(box: BBox2D): void {
    const x0 = Math.floor(box.minX / this.cellSize);
    const x1 = Math.floor(box.maxX / this.cellSize);
    const y0 = Math.floor(box.minY / this.cellSize);
    const y1 = Math.floor(box.maxY / this.cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = this.cellKey(cx, cy);
        let s = this.buckets.get(k);
        if (!s) {
          s = new Set<BBox2D>();
          this.buckets.set(k, s);
        }
        s.add(box);
      }
    }
  }

  query(minX: number, minY: number, maxX: number, maxY: number): BBox2D[] {
    const x0 = Math.floor(minX / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const y0 = Math.floor(minY / this.cellSize);
    const y1 = Math.floor(maxY / this.cellSize);
    const seen = new Set<BBox2D>();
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

export interface TelemetrySnapshot {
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
