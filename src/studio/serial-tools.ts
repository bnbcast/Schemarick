/* Serial monitor & plotter utilities (strict TypeScript, zero deps). */
import { escapeCsvCell } from './industrial-engine.ts';

const FORBIDDEN_PLOT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/* ANSI/VT escape sequences: OSC (title, hyperlinks) first, then CSI, C1 CSI and 2-char escapes. */
const ANSI_OSC = /\u001b\][\s\S]*?(?:\u0007|\u001b\\)/g;
const ANSI_CSI = /\u001b\[[0-?]*[ -/]*[@-~]/g;
const ANSI_C1_CSI = /\u009b[0-?]*[ -/]*[@-~]/g;
const ANSI_2CHAR = /\u001b[@-_]/g;
/* C0 controls except TAB/LF/CR, plus DEL and C1 controls. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** Strip ANSI color/cursor/OSC sequences and unsafe control characters from terminal output.
 *  Keeps newlines and tabs, normalizes CRLF, caps output length, and never throws on odd input. */
export function sanitizeTerminalText(text: unknown, maxLength = 200_000): string {
  let s = String(text == null ? '' : text);
  s = s.replace(ANSI_OSC, '').replace(ANSI_CSI, '').replace(ANSI_C1_CSI, '').replace(ANSI_2CHAR, '');
  s = s.replace(CONTROL_CHARS, '').replace(/\r\n?/g, '\n');
  const cap = Number.isFinite(maxLength) && maxLength > 0 ? Math.floor(maxLength) : 200_000;
  return s.length > cap ? s.slice(0, cap) + '… [truncated]' : s;
}

/** Parse a serial line containing `key:value` pairs or whitespace/comma-separated numbers. */
export function parseSerialPlotLine(line: string): Record<string, number> {
  const out: Record<string, number> = {};
  const trimmed = String(line || '').trim();
  if (!trimmed) return out;
  const kvMatches = trimmed.match(/([A-Za-z_][\w-]*)\s*[:=]\s*([-+]?\d*\.?\d+)/g);
  if (kvMatches && kvMatches.length) {
    for (const pair of kvMatches) {
      const m = pair.match(/([A-Za-z_][\w-]*)\s*[:=]\s*([-+]?\d*\.?\d+)/);
      if (!m) continue;
      const key = m[1];
      const raw = m[2];
      if (key === undefined || raw === undefined || FORBIDDEN_PLOT_KEYS.has(key)) continue;
      const val = parseFloat(raw);
      if (Number.isFinite(val)) out[key] = val;
    }
    return out;
  }
  const nums = trimmed.split(/[\s,;]+/).map((t) => parseFloat(t)).filter((n) => Number.isFinite(n));
  nums.forEach((n, idx) => { out[`ch${idx + 1}`] = n; });
  return out;
}

/** Convert buffered Serial Plotter samples to RFC-4180 CSV text with formula-injection protection. */
export function serialSamplesToCsv(samples: Array<Record<string, number>>): string {
  if (!samples.length) return '';
  const keys = Array.from(new Set(samples.flatMap((s) => Object.keys(s))));
  const rows = samples.map((s) => keys.map((k) => (s[k] != null ? escapeCsvCell(s[k]) : '')).join(','));
  return [keys.map(escapeCsvCell).join(','), ...rows].join('\n') + '\n';
}

interface SerialMacro {
  label: string;
  command: string;
}

export const DEFAULT_SERIAL_MACROS: SerialMacro[] = [
  { label: 'AT', command: 'AT\r\n' },
  { label: 'AT+RST', command: 'AT+RST\r\n' },
  { label: 'AT+GMR', command: 'AT+GMR\r\n' },
  { label: 'Help', command: '?\n' },
  { label: 'Status', command: 'STATUS\n' }
];

/** Format raw bytes as a classic 16-byte-per-row hex dump with ASCII side column (width 4..64). */
export function formatHexDump(bytes: Uint8Array, width = 16): string {
  const w = Number.isFinite(width) ? Math.min(64, Math.max(4, Math.floor(width))) : 16;
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i += w) {
    const slice = bytes.subarray(i, i + w);
    const addr = i.toString(16).padStart(6, '0');
    const hexParts: string[] = [];
    let ascii = '';
    for (let j = 0; j < w; j++) {
      if (j < slice.length) {
        const b = slice[j] ?? 0;
        hexParts.push(b.toString(16).padStart(2, '0'));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
      }
    }
    lines.push(`${addr}  ${hexParts.join(' ')}  |${ascii}|`);
  }
  return lines.join('\n');
}

/** Prefix a serial message with an `HH:MM:SS.mmm` timestamp. */
export function formatSerialTimestamp(line: string, now = new Date()): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  const ts = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
  return `[${ts}] ${line}`;
}

/** Find the centroid `(x, y)` of pixels matching a target RGB color within Euclidean `tolerance`. */
export function findColorCentroid(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  target: [number, number, number],
  tolerance = 60
): { x: number; y: number; count: number } | null {
  let sx = 0;
  let sy = 0;
  let count = 0;
  const tolSq = tolerance * tolerance;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const dr = (data[i] ?? 0) - target[0];
      const dg = (data[i + 1] ?? 0) - target[1];
      const db = (data[i + 2] ?? 0) - target[2];
      if (dr * dr + dg * dg + db * db <= tolSq) {
        sx += x; sy += y; count++;
      }
    }
  }
  return count ? { x: sx / count, y: sy / count, count } : null;
}

/** Request browser Pointer Lock on a canvas for first-person 3D camera sketches. */
export function requestCanvasPointerLock(canvas: HTMLCanvasElement): void {
  if (typeof canvas.requestPointerLock === 'function') {
    canvas.requestPointerLock();
  }
}

/** Processing-style cursor helper (`CROSS`, `HAND`, `ARROW`, `NONE`). */
export function setCanvasCursor(canvas: HTMLCanvasElement, mode: 'CROSS' | 'HAND' | 'ARROW' | 'NONE'): void {
  canvas.style.cursor = mode === 'CROSS' ? 'crosshair' : mode === 'HAND' ? 'pointer' : mode === 'NONE' ? 'none' : 'default';
}

/* ---------------------------------------------------------------------------
 * Serial monitor hardening: mixed line endings, batching, scrollback caps,
 * stream-to-file, dropped-byte tracking, hex/binary view and plotter decimation.
 * ------------------------------------------------------------------------- */

export interface LineEndingStats {
  crlf: number;
  lf: number;
  cr: number;
  /** True when more than one line-ending style was observed. */
  mixed: boolean;
}

/** Detect and normalize mixed `\r\n` / `\n` / `\r` line endings. */
export function normalizeLineEndings(text: unknown, eol: '\n' | '\r\n' = '\n'): { text: string; stats: LineEndingStats } {
  const s = String(text == null ? '' : text);
  const stats: LineEndingStats = { crlf: 0, lf: 0, cr: 0, mixed: false };
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\r') {
      if (s[i + 1] === '\n') { stats.crlf++; i++; } else stats.cr++;
    } else if (s[i] === '\n') stats.lf++;
  }
  stats.mixed = [stats.crlf, stats.lf, stats.cr].filter((n) => n > 0).length > 1;
  const normalized = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, eol);
  return { text: normalized, stats };
}

export interface SplitSerialLinesResult {
  lines: string[];
  /** Trailing partial line kept for the next chunk (a lone `\r` is kept so CRLF can span chunks). */
  remainder: string;
  truncatedLines: number;
}

/** Split a serial chunk into complete lines for every line-ending style. */
export function splitSerialLines(text: unknown, opts: { maxLineLength?: number } = {}): SplitSerialLinesResult {
  const s = String(text == null ? '' : text);
  const cap = Number.isFinite(opts.maxLineLength) && (opts.maxLineLength as number) > 0 ? Math.floor(opts.maxLineLength as number) : 65_536;
  const lines: string[] = [];
  let truncatedLines = 0;
  let start = 0;
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && i === s.length - 1) break; // may be the first half of CRLF
      const line = s.slice(start, i);
      lines.push(line.length > cap ? line.slice(0, cap) : line);
      if (line.length > cap) truncatedLines++;
      i += ch === '\r' && s[i + 1] === '\n' ? 2 : 1;
      start = i;
    } else i++;
  }
  let remainder = s.slice(start);
  if (remainder.length > cap) {
    lines.push(remainder.slice(0, cap));
    truncatedLines++;
    remainder = '';
  }
  return { lines, remainder, truncatedLines };
}

/** Explicit counters for bytes dropped by the serial pipeline (never silent). */
export class SerialByteStats {
  private received = 0;
  private dropped = 0;
  private overruns = 0;
  private reasons = new Map<string, number>();

  recordReceived(n: number): void {
    if (Number.isFinite(n) && n > 0) this.received += Math.floor(n);
  }

  recordDropped(n: number, reason = 'buffer-overflow'): void {
    if (!Number.isFinite(n) || n <= 0) return;
    const count = Math.floor(n);
    this.dropped += count;
    this.reasons.set(reason, (this.reasons.get(reason) || 0) + count);
  }

  recordOverrun(): void { this.overruns++; }

  snapshot(): { received: number; dropped: number; overruns: number; dropRatePct: number; reasons: Record<string, number> } {
    const total = this.received + this.dropped;
    return {
      received: this.received,
      dropped: this.dropped,
      overruns: this.overruns,
      dropRatePct: total > 0 ? Math.round((this.dropped / total) * 10000) / 100 : 0,
      reasons: Object.fromEntries(this.reasons)
    };
  }

  reset(): void { this.received = 0; this.dropped = 0; this.overruns = 0; this.reasons.clear(); }
}

export interface LineBatcherOptions {
  onFlush: (lines: string[]) => void;
  /** Flush cadence; 33 ms ≈ 30 Hz, 16 ms ≈ 60 Hz. */
  intervalMs?: number;
  maxLines?: number;
  maxBytes?: number;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}

/**
 * Coalesces high-rate serial lines into 30-60 Hz UI flushes so a 2 Mbps UART
 * flood cannot freeze React. Overflow drops the oldest buffered lines and is
 * counted in `byteStats`.
 */
export class SerialLineBatcher {
  readonly byteStats = new SerialByteStats();
  private pending: string[] = [];
  private pendingBytes = 0;
  private handle: unknown = null;
  private disposed = false;
  private carry = '';
  private readonly onFlush: (lines: string[]) => void;
  private readonly intervalMs: number;
  private readonly maxLines: number;
  private readonly maxBytes: number;
  private readonly schedule: (fn: () => void, ms: number) => unknown;
  private readonly cancel: (handle: unknown) => void;

  constructor(opts: LineBatcherOptions) {
    this.onFlush = typeof opts.onFlush === 'function' ? opts.onFlush : () => { /* noop */ };
    this.intervalMs = Number.isFinite(opts.intervalMs) && (opts.intervalMs as number) > 0 ? Math.max(8, Math.floor(opts.intervalMs as number)) : 33;
    this.maxLines = Number.isFinite(opts.maxLines) && (opts.maxLines as number) > 0 ? Math.floor(opts.maxLines as number) : 2_000;
    this.maxBytes = Number.isFinite(opts.maxBytes) && (opts.maxBytes as number) > 0 ? Math.floor(opts.maxBytes as number) : 1_048_576;
    this.schedule = opts.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.cancel = opts.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  /** Feed a raw serial chunk (any line-ending mix). */
  push(chunk: string): void {
    if (this.disposed) return;
    const text = String(chunk == null ? '' : chunk);
    this.byteStats.recordReceived(text.length);
    const split = splitSerialLines(this.carry + text);
    this.carry = split.remainder;
    for (const line of split.lines) this.enqueue(line);
    if (split.truncatedLines > 0) this.byteStats.recordDropped(split.truncatedLines, 'line-too-long');
    if (this.pending.length > 0) this.ensureScheduled();
  }

  private enqueue(line: string): void {
    this.pending.push(line);
    this.pendingBytes += line.length + 1;
    while (this.pending.length > this.maxLines || this.pendingBytes > this.maxBytes) {
      const dropped = this.pending.shift();
      if (dropped === undefined) break;
      this.pendingBytes -= dropped.length + 1;
      this.byteStats.recordDropped(dropped.length + 1, 'buffer-overflow');
    }
  }

  private ensureScheduled(): void {
    if (this.handle !== null || this.disposed) return;
    this.handle = this.schedule(() => {
      this.handle = null;
      this.flush();
    }, this.intervalMs);
  }

  /** Emit everything buffered now (also called by the scheduled timer). */
  flush(): string[] {
    const lines = this.pending;
    this.pending = [];
    this.pendingBytes = 0;
    if (lines.length > 0) this.onFlush(lines);
    return lines;
  }

  /** Flush the carry as a final partial line (e.g. on disconnect). */
  flushCarry(): string | null {
    if (!this.carry) return null;
    const line = this.carry;
    this.carry = '';
    this.enqueue(line);
    this.flush();
    return line;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.handle !== null) {
      this.cancel(this.handle);
      this.handle = null;
    }
    this.pending = [];
    this.pendingBytes = 0;
    this.carry = '';
  }

  get pendingCount(): number { return this.pending.length; }
  get pendingByteCount(): number { return this.pendingBytes; }
  get scheduled(): boolean { return this.handle !== null; }
}

/** Bounded serial scrollback with line and byte caps plus eviction counters. */
export class SerialScrollback {
  private entries: string[] = [];
  private bytes = 0;
  private evicted = 0;
  private evictedBytes = 0;
  private readonly maxLines: number;
  private readonly maxBytes: number;

  constructor(opts: { maxLines?: number; maxBytes?: number } = {}) {
    this.maxLines = Number.isFinite(opts.maxLines) && (opts.maxLines as number) > 0 ? Math.floor(opts.maxLines as number) : 5_000;
    this.maxBytes = Number.isFinite(opts.maxBytes) && (opts.maxBytes as number) > 0 ? Math.floor(opts.maxBytes as number) : 4 * 1024 * 1024;
  }

  append(line: string): void {
    const text = String(line ?? '');
    this.entries.push(text);
    this.bytes += text.length + 1;
    while (this.entries.length > this.maxLines || this.bytes > this.maxBytes) {
      const old = this.entries.shift();
      if (old === undefined) break;
      this.bytes -= old.length + 1;
      this.evicted++;
      this.evictedBytes += old.length + 1;
    }
  }

  appendMany(lines: string[]): void { for (const line of lines) this.append(line); }
  lines(): string[] { return this.entries.slice(); }
  get lineCount(): number { return this.entries.length; }
  get byteCount(): number { return this.bytes; }
  get evictedLines(): number { return this.evicted; }
  get evictedByteCount(): number { return this.evictedBytes; }
  clear(): void { this.entries = []; this.bytes = 0; }
}

export interface SerialLogSink {
  write: (chunk: string) => void | Promise<void>;
  close?: () => void | Promise<void>;
}

/** Backpressured serial log writer for streaming the monitor directly to disk. */
export class SerialLogStreamer {
  private queue: string[] = [];
  private queuedBytes = 0;
  private writtenBytes = 0;
  private droppedBytes = 0;
  private readonly maxQueuedBytes: number;
  private readonly sink: SerialLogSink;

  constructor(sink: SerialLogSink, opts: { maxQueuedBytes?: number } = {}) {
    this.sink = sink;
    this.maxQueuedBytes = Number.isFinite(opts.maxQueuedBytes) && (opts.maxQueuedBytes as number) > 0 ? Math.floor(opts.maxQueuedBytes as number) : 4 * 1024 * 1024;
  }

  /** Queue one line; returns false when the sink backlog forced a drop. */
  writeLine(line: string): boolean {
    const chunk = String(line ?? '') + '\n';
    if (this.queuedBytes + chunk.length > this.maxQueuedBytes) {
      this.droppedBytes += chunk.length;
      return false;
    }
    this.queue.push(chunk);
    this.queuedBytes += chunk.length;
    return true;
  }

  /** Drain the queue into the sink; returns bytes written. */
  async flush(): Promise<number> {
    let written = 0;
    while (this.queue.length > 0) {
      const chunk = this.queue.shift() as string;
      this.queuedBytes -= chunk.length;
      await this.sink.write(chunk);
      this.writtenBytes += chunk.length;
      written += chunk.length;
    }
    return written;
  }

  async close(): Promise<void> {
    await this.flush();
    if (this.sink.close) await this.sink.close();
  }

  get pendingBytes(): number { return this.queuedBytes; }
  get totalWrittenBytes(): number { return this.writtenBytes; }
  get totalDroppedBytes(): number { return this.droppedBytes; }
}

/** Append a hex/ASCII view over raw serial bytes (binary protocol debugging). */
export class SerialHexView {
  private bytes: number[] = [];
  private capacity: number;

  constructor(maxBytes = 64 * 1024) {
    this.capacity = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : 64 * 1024;
  }

  push(chunk: string | Uint8Array): void {
    const values = typeof chunk === 'string'
      ? Array.from(chunk, (c) => c.charCodeAt(0) & 0xff)
      : Array.from(chunk ?? [], (b) => b & 0xff);
    this.bytes.push(...values);
    if (this.bytes.length > this.capacity) this.bytes.splice(0, this.bytes.length - this.capacity);
  }

  render(width = 16, limit = 4096): string {
    return formatHexDump(Uint8Array.from(this.bytes.slice(0, Math.max(1, limit))), width);
  }

  get length(): number { return this.bytes.length; }
  clear(): void { this.bytes = []; }
}

/** Render bytes as grouped binary with an ASCII column. */
export function formatBinaryDump(bytes: Uint8Array, maxBytes = 256): string {
  const out: string[] = [];
  const data = bytes ?? new Uint8Array(0);
  const cap = Math.min(data.length, Math.max(1, maxBytes));
  for (let i = 0; i < cap; i++) {
    const b = data[i] ?? 0;
    out.push(`${i.toString(16).padStart(4, '0')}  ${b.toString(2).padStart(8, '0')}  ${b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'}`);
  }
  if (data.length > cap) out.push(`… ${data.length - cap} more bytes`);
  return out.join('\n');
}

/** Min-max decimation per pixel column for the serial plotter (keeps spikes visible). */
export function decimateMinMax(points: Array<{ x: number; y: number }>, pixelColumns: number): Array<{ x: number; min: number; max: number; count: number }> {
  const columns = Number.isFinite(pixelColumns) && pixelColumns > 0 ? Math.floor(pixelColumns) : 1;
  const buckets = new Map<number, { min: number; max: number; count: number }>();
  for (const p of points || []) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const col = Math.max(0, Math.min(columns - 1, Math.floor(p.x)));
    const b = buckets.get(col);
    if (!b) buckets.set(col, { min: p.y, max: p.y, count: 1 });
    else { b.min = Math.min(b.min, p.y); b.max = Math.max(b.max, p.y); b.count++; }
  }
  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([x, b]) => ({ x, min: b.min, max: b.max, count: b.count }));
}

/** Coalesces plotter samples to one draw per animation frame interval. */
export class PlotterThrottle<T> {
  private pending: T[] | null = null;
  private lastDrawMs = -Infinity;
  private readonly frameMs: number;
  private readonly draw: (points: T[]) => void;

  constructor(draw: (points: T[]) => void, opts: { fps?: number } = {}) {
    this.draw = draw;
    const fps = Number.isFinite(opts.fps) && (opts.fps as number) > 0 ? Math.min(60, Math.max(1, opts.fps as number)) : 30;
    this.frameMs = 1000 / fps;
  }

  /** Queue the latest sample batch; returns true when it replaced an undrawn batch. */
  request(points: T[]): boolean {
    const replaced = this.pending !== null;
    this.pending = points.slice();
    return replaced;
  }

  /** Draw if a frame interval has elapsed; returns true when drawn. */
  tick(nowMs: number): boolean {
    if (this.pending === null || nowMs - this.lastDrawMs < this.frameMs) return false;
    const batch = this.pending;
    this.pending = null;
    this.lastDrawMs = nowMs;
    this.draw(batch);
    return true;
  }

  get hasPending(): boolean { return this.pending !== null; }
}

/** CSV log rows with exact millisecond timestamps, safe for mixed line endings. */
export function serialLinesToTimestampedCsv(entries: Array<{ line: string; receivedAtMs: number }>): string {
  const rows = (entries || []).map((e) => {
    const ms = Number.isFinite(e.receivedAtMs) ? Math.trunc(e.receivedAtMs) : 0;
    const iso = new Date(ms).toISOString();
    const line = String(e.line ?? '').replace(/\r\n|\r|\n/g, '\\n');
    return `${iso},${ms},${escapeCsvCell(line)}`;
  });
  return ['timestamp_iso,timestamp_ms,line', ...rows].join('\n') + (rows.length ? '\n' : '');
}
