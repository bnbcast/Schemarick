/* Processing-inspired sketch console, structured table formatter & frame profiler (strict TypeScript, zero deps). */

export interface ConsoleEntry {
  level: 'log' | 'warn' | 'error';
  text: string;
  tsMs: number;
}

export class SketchConsole {
  private entries: ConsoleEntry[] = [];
  private maxEntries: number;
  private carry = '';

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  print(text: unknown): void {
    this.carry += String(text);
  }

  println(text: unknown = '', level: ConsoleEntry['level'] = 'log'): void {
    this.entries.push({ level, text: this.carry + String(text), tsMs: Date.now() });
    this.carry = '';
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
  }

  getEntries(): ConsoleEntry[] {
    return this.entries.slice();
  }

  clear(): void {
    this.entries = [];
    this.carry = '';
  }
}

/** Format an array of uniform objects into a crisp aligned ASCII table (`consoleTable`). */
export function formatConsoleTable(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return '(empty table)';
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const widths = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c] ?? '').length)));
  const fmt = (vals: string[]) => vals.map((v, i) => v.padEnd(widths[i])).join(' | ');
  const sep = widths.map((w) => '-'.repeat(w)).join('-+-');
  return [fmt(cols), sep, ...rows.map((r) => fmt(cols.map((c) => String(r[c] ?? ''))))].join('\n');
}

export interface FrameSample {
  updateMs: number;
  renderMs: number;
  totalMs: number;
}

/** Rolling frame-time profiler tracking update ms vs render ms. */
export class FrameProfiler {
  private samples: FrameSample[] = [];
  private maxSamples: number;

  constructor(maxSamples = 120) {
    this.maxSamples = Math.max(10, maxSamples);
  }

  record(updateMs: number, renderMs: number): void {
    this.samples.push({ updateMs, renderMs, totalMs: updateMs + renderMs });
    if (this.samples.length > this.maxSamples) {
      this.samples.splice(0, this.samples.length - this.maxSamples);
    }
  }

  summary(): { avgTotalMs: number; maxTotalMs: number; estFps: number; samples: FrameSample[] } {
    if (!this.samples.length) return { avgTotalMs: 0, maxTotalMs: 0, estFps: 0, samples: [] };
    let sum = 0;
    let max = 0;
    for (const s of this.samples) { sum += s.totalMs; if (s.totalMs > max) max = s.totalMs; }
    const avg = sum / this.samples.length;
    return { avgTotalMs: avg, maxTotalMs: max, estFps: avg > 0 ? Math.min(240, 1000 / avg) : 0, samples: this.samples.slice() };
  }
}

/** Return JS heap stats when exposed by Chromium (`performance.memory`), otherwise `null`. */
export function getHeapSnapshot(): { usedMB: number; totalMB: number; limitMB: number } | null {
  const mem = typeof performance !== 'undefined'
    ? (performance as unknown as { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }).memory
    : undefined;
  if (!mem) return null;
  const mb = (b: number) => Math.round((b / (1024 * 1024)) * 100) / 100;
  return { usedMB: mb(mem.usedJSHeapSize), totalMB: mb(mem.totalJSHeapSize), limitMB: mb(mem.jsHeapSizeLimit) };
}
