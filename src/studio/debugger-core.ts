/* Lightweight debugger primitives for conditional breakpoints, logpoints, hit counts, watches & memory view.
   Strict TypeScript, zero deps, no eval(). */

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Evaluate simple conditional breakpoint expressions (`x == 42`, `i > 10`, `flag != 0`). */
export function evaluateBreakpointCondition(expr: string, vars: Record<string, number | boolean | string>): boolean {
  const s = String(expr || '').trim();
  if (!s || s.length > 256) return false;
  const m = s.match(/^([A-Za-z_]\w*)\s*(==|!=|<=|>=|<|>)\s*(.+)$/);
  if (!m) return hasOwn(vars, s) ? Boolean(vars[s]) : false;
  const lhsName = m[1] ?? '';
  const lhs = hasOwn(vars, lhsName) ? vars[lhsName] : undefined;
  const rawRhs = (m[3] ?? '').trim();
  const rhs = rawRhs === 'true' ? true
    : rawRhs === 'false' ? false
      : /^["'].*["']$/.test(rawRhs) ? rawRhs.slice(1, -1)
        : Number.isFinite(Number(rawRhs)) ? Number(rawRhs)
          : hasOwn(vars, rawRhs) ? vars[rawRhs] : undefined;
  switch (m[2]) {
    case '==': return lhs === rhs;
    case '!=': return lhs !== rhs;
    case '<': return Number(lhs) < Number(rhs);
    case '>': return Number(lhs) > Number(rhs);
    case '<=': return Number(lhs) <= Number(rhs);
    case '>=': return Number(lhs) >= Number(rhs);
    default: return false;
  }
}

/** Interpolate `{varName}` placeholders in a logpoint message template without pausing execution. */
export function formatLogpoint(template: string, vars: Record<string, unknown>): string {
  return String(template || '').replace(/\{([A-Za-z_]\w*)\}/g, (_, k: string) => (hasOwn(vars, k) ? String(vars[k]) : `{${k}}`));
}

/** Track hit counts for breakpoints (`pause on Nth iteration`). */
export class HitCountTracker {
  private counts = new Map<string, number>();

  hit(key: string, targetCount = 1): boolean {
    const next = (this.counts.get(key) || 0) + 1;
    this.counts.set(key, next);
    return next >= Math.max(1, Math.round(targetCount));
  }

  get(key: string): number { return this.counts.get(key) || 0; }
  reset(key?: string): void { if (key) this.counts.delete(key); else this.counts.clear(); }
}

/** Build a live watch variable snapshot for a list of variable names. */
export function evaluateWatches(names: string[], vars: Record<string, unknown>): Array<{ name: string; value: string }> {
  return names.map((name) => ({
    name,
    value: hasOwn(vars, name) ? String(vars[name]) : '(undefined)'
  }));
}

/** Inspect a byte/number array as rows with index, hex value, decimal value, and printable ASCII char. */
export function inspectMemoryArray(values: ArrayLike<number>): Array<{ index: number; hex: string; dec: number; ascii: string }> {
  const rows: Array<{ index: number; hex: string; dec: number; ascii: string }> = [];
  for (let i = 0; i < values.length; i++) {
    const raw = values[i] ?? 0;
    const b = Math.trunc(raw) & 0xff;
    rows.push({
      index: i,
      hex: `0x${b.toString(16).padStart(2, '0').toUpperCase()}`,
      dec: raw,
      ascii: b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'
    });
  }
  return rows;
}

/** Bounded time-travel snapshot buffer for stepping backwards through recent simulation ticks. */
export class TimeTravelBuffer<T> {
  private frames: T[] = [];
  private cursor = -1;
  private maxFrames: number;

  constructor(maxFrames = 64) {
    this.maxFrames = Math.max(2, maxFrames);
  }

  push(snapshot: T): void {
    if (this.cursor < this.frames.length - 1) this.frames.length = this.cursor + 1;
    this.frames.push(snapshot);
    if (this.frames.length > this.maxFrames) this.frames.shift();
    this.cursor = this.frames.length - 1;
  }

  stepBack(): T | null {
    if (this.cursor <= 0) return null;
    this.cursor--;
    return this.frames[this.cursor] ?? null;
  }

  stepForward(): T | null {
    if (this.cursor >= this.frames.length - 1) return null;
    this.cursor++;
    return this.frames[this.cursor] ?? null;
  }

  current(): T | null { return this.cursor >= 0 ? this.frames[this.cursor] ?? null : null; }
}

interface AssertResult {
  pass: boolean;
  label: string;
  message: string;
}

export function assertEqual<T>(actual: T, expected: T, label = 'assertEqual'): AssertResult {
  const pass = Object.is(actual, expected);
  return { pass, label, message: pass ? 'OK' : `Expected ${String(expected)}, got ${String(actual)}` };
}

export function assertNear(actual: number, expected: number, tol = 1e-3, label = 'assertNear'): AssertResult {
  const pass = Math.abs(actual - expected) <= tol;
  return { pass, label, message: pass ? 'OK' : `Expected ${expected} ± ${tol}, got ${actual}` };
}

/** Detect circular `#include "..."` dependencies across project files. */
export function detectCircularIncludes(files: Record<string, string>): string[][] {
  const graph = new Map<string, string[]>();
  const re = /#\s*include\s*"([^"]+)"/g;
  for (const [name, src] of Object.entries(files)) {
    const deps: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
      const dep = m[1];
      if (dep !== undefined) deps.push(dep);
    }
    graph.set(name, deps);
  }
  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const dfs = (node: string, stack: string[]) => {
    if (visiting.has(node)) {
      cycles.push([...stack.slice(stack.indexOf(node)), node]);
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const dep of graph.get(node) || []) {
      if (graph.has(dep)) dfs(dep, [...stack, dep]);
    }
    visiting.delete(node);
    visited.add(node);
  };
  for (const name of graph.keys()) dfs(name, [name]);
  return cycles;
}

interface BoardProfile {
  id: 'uno' | 'nano' | 'mega' | 'esp32' | 'esp8266' | 'rp2040' | 'stm32';
  name: string;
  clockMhz: number;
  logicV: number;
  flashKB: number;
  sramKB: number;
}

export const BOARD_PROFILES: Record<BoardProfile['id'], BoardProfile> = {
  uno: { id: 'uno', name: 'Arduino Uno R3', clockMhz: 16, logicV: 5, flashKB: 32, sramKB: 2 },
  nano: { id: 'nano', name: 'Arduino Nano', clockMhz: 16, logicV: 5, flashKB: 32, sramKB: 2 },
  mega: { id: 'mega', name: 'Arduino Mega 2560', clockMhz: 16, logicV: 5, flashKB: 256, sramKB: 8 },
  esp32: { id: 'esp32', name: 'ESP32 DevKit', clockMhz: 240, logicV: 3.3, flashKB: 4096, sramKB: 520 },
  esp8266: { id: 'esp8266', name: 'ESP8266 NodeMCU', clockMhz: 80, logicV: 3.3, flashKB: 4096, sramKB: 80 },
  rp2040: { id: 'rp2040', name: 'Raspberry Pi Pico', clockMhz: 133, logicV: 3.3, flashKB: 2048, sramKB: 264 },
  stm32: { id: 'stm32', name: 'STM32 Blue Pill', clockMhz: 72, logicV: 3.3, flashKB: 64, sramKB: 20 }
};

/** Detect common hardware timer/pin conflicts (e.g. `Servo` disabling PWM on Uno pins 9 & 10). */
export function detectPinConflicts(source: string, boardId: BoardProfile['id'] = 'uno'): string[] {
  const warnings: string[] = [];
  if (boardId === 'uno' || boardId === 'nano') {
    if (/#\s*include\s*<Servo\.h>/.test(source) && /\banalogWrite\s*\(\s*(9|10)\s*,/.test(source)) {
      warnings.push('Servo library disables Timer1 PWM (`analogWrite`) on pins 9 and 10.');
    }
  }
  return warnings;
}

/** Deterministic integer division with division-by-zero trap. */
export function safeIntDiv(a: number, b: number): number {
  const ia = Math.trunc(a);
  const ib = Math.trunc(b);
  if (ib === 0) throw new RangeError(`Division by zero: ${ia} / 0`);
  return Math.trunc(ia / ib);
}

/** Recursion depth guard preventing stack overflows on untrusted sketches. */
export class RecursionGuard {
  private depth = 0;
  private maxDepth: number;

  constructor(maxDepth = 128) {
    this.maxDepth = Math.max(4, maxDepth);
  }

  enter(fnName: string): void {
    this.depth++;
    if (this.depth > this.maxDepth) {
      throw new RangeError(`Stack overflow in \`${fnName}\` (depth > ${this.maxDepth}).`);
    }
  }

  exit(): void {
    if (this.depth > 0) this.depth--;
  }

  get currentDepth(): number { return this.depth; }
}

/** Bounds-checked array read highlighting exact out-of-range index and length. */
export function safeArrayAt<T>(arr: ArrayLike<T>, index: number, name = 'array'): T {
  const i = Math.trunc(index);
  if (i < 0 || i >= arr.length) {
    throw new RangeError(`Index out of bounds: ${name}[${i}] (length ${arr.length}).`);
  }
  const value = arr[i];
  if (value === undefined) {
    throw new RangeError(`Index out of bounds: ${name}[${i}] (length ${arr.length}).`);
  }
  return value;
}

/** Lint check warning when variables assigned inside `ISR(...)` lack the `volatile` qualifier. */
export function findMissingVolatileInIsr(source: string): string[] {
  const volatileVars = new Set<string>();
  const volRe = /\bvolatile\s+[A-Za-z_]\w*\s+([A-Za-z_]\w*)/g;
  let vm: RegExpExecArray | null;
  while ((vm = volRe.exec(source)) !== null) {
    const name = vm[1];
    if (name !== undefined) volatileVars.add(name);
  }

  const missing = new Set<string>();
  const isrRe = /\bISR\s*\([^)]*\)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = isrRe.exec(source)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    const body = source.slice(m.index + m[0].length, i - 1);
    const assignRe = /\b([A-Za-z_]\w*)\s*(?:\+\+|--|[+\-*/]?=)/g;
    let am: RegExpExecArray | null;
    while ((am = assignRe.exec(body)) !== null) {
      const assigned = am[1];
      if (assigned !== undefined && !volatileVars.has(assigned)) missing.add(assigned);
    }
  }
  return Array.from(missing);
}

/** Watchdog timer catching hung `while(1)` loops during sketch simulation. */
export class WatchdogTimer {
  private lastPetMs = 0;
  private timeoutMs: number;

  constructor(timeoutMs = 2000) {
    this.timeoutMs = Math.max(50, timeoutMs);
  }

  pet(nowMs = performance.now()): void { this.lastPetMs = nowMs; }
  expired(nowMs = performance.now()): boolean { return this.lastPetMs > 0 && nowMs - this.lastPetMs > this.timeoutMs; }
  reset(): void { this.lastPetMs = 0; }
}

/** Track executed instruction/cycle count per `loop()` iteration. */
export class CycleCounter {
  private count = 0;
  private lastLoop = 0;

  tick(n = 1): void { this.count += n; }
  endLoop(): number { this.lastLoop = this.count; this.count = 0; return this.lastLoop; }
  get current(): number { return this.count; }
  get lastLoopCycles(): number { return this.lastLoop; }
}

/** Track per-line execution counts for code coverage gutter highlighting. */
export class LineCoverageTracker {
  private hits = new Map<number, number>();

  mark(line: number): void { this.hits.set(line, (this.hits.get(line) || 0) + 1); }
  count(line: number): number { return this.hits.get(line) || 0; }
  executedLines(): number[] { return Array.from(this.hits.keys()).sort((a, b) => a - b); }
  reset(): void { this.hits.clear(); }
}

/** Apply `-Wall -Wextra` / `-Werror` compiler warning policy over diagnostic lists. */
export function applyWarningPolicy(
  diags: Array<{ severity: 'error' | 'warning'; message: string }>,
  opts: { wAll?: boolean; wError?: boolean } = {}
): Array<{ severity: 'error' | 'warning'; message: string }> {
  const filtered = opts.wAll ? diags : diags;
  return opts.wError ? filtered.map((d) => (d.severity === 'warning' ? { ...d, severity: 'error' as const } : d)) : filtered;
}

/* ---------------------------------------------------------------------------
 * Breakpoint pinning & conditional safety (0606).
 * ------------------------------------------------------------------------- */

export interface Breakpoint {
  id: string;
  file: string;
  line: number;
  column: number;
  condition: string | null;
  enabled: boolean;
  /** Line text captured when the breakpoint was set, used to re-anchor after edits. */
  anchor: string;
}

export interface BreakpointEdit {
  /** First affected line (1-based, inclusive). */
  startLine: number;
  /** Lines removed/replaced in the edit. */
  removedLines: number;
  /** Lines inserted by the edit. */
  insertedLines: number;
}

/** Validate a conditional-breakpoint expression before it is stored/executed. */
export function validateBreakpointCondition(expr: string): { ok: boolean; error?: string } {
  const s = String(expr ?? '').trim();
  if (!s) return { ok: false, error: 'Condition is empty.' };
  if (s.length > 256) return { ok: false, error: 'Condition is longer than 256 characters.' };
  if (/__proto__|constructor|prototype/.test(s)) return { ok: false, error: 'Condition references a forbidden prototype key.' };
  if (/[;{}\[\]\\`]/.test(s)) return { ok: false, error: 'Condition contains unsupported characters (no statements, blocks, or escapes).' };
  if (!/^[A-Za-z0-9_\s().,<>=!+\-*/'"%:&|]+$/.test(s)) return { ok: false, error: 'Condition contains unsupported characters.' };
  return { ok: true };
}

/**
 * Breakpoint store that keeps markers pinned across edits: breakpoints below an
 * edit shift by the line delta, breakpoints inside a replaced block re-anchor to
 * the first line that still matches their captured anchor (or are removed).
 */
export class BreakpointStore {
  private items: Breakpoint[] = [];
  private nextId = 1;

  add(file: string, line: number, anchor = '', condition: string | null = null): Breakpoint | null {
    const lineNo = Math.trunc(Number(line));
    if (!Number.isFinite(lineNo) || lineNo < 1) return null;
    if (condition !== null && !validateBreakpointCondition(condition).ok) return null;
    const bp: Breakpoint = {
      id: `bp-${this.nextId++}`,
      file: String(file || 'sketch.ino'),
      line: lineNo,
      column: 1,
      condition: condition ? condition.trim() : null,
      enabled: true,
      anchor: String(anchor || '')
    };
    this.items.push(bp);
    return { ...bp };
  }

  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((b) => b.id !== id);
    return this.items.length !== before;
  }

  setCondition(id: string, condition: string | null): { ok: boolean; error?: string } {
    const bp = this.items.find((b) => b.id === id);
    if (!bp) return { ok: false, error: 'Breakpoint not found.' };
    if (condition === null || condition.trim() === '') { bp.condition = null; return { ok: true }; }
    const check = validateBreakpointCondition(condition);
    if (!check.ok) return check;
    bp.condition = condition.trim();
    return { ok: true };
  }

  toggle(id: string, enabled?: boolean): boolean {
    const bp = this.items.find((b) => b.id === id);
    if (!bp) return false;
    bp.enabled = enabled === undefined ? !bp.enabled : Boolean(enabled);
    return bp.enabled;
  }

  list(file?: string): Breakpoint[] {
    const filtered = file === undefined ? this.items : this.items.filter((b) => b.file === file);
    return filtered.map((b) => ({ ...b })).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  }

  /** Re-pin breakpoints after a text edit; returns how many moved/removed. */
  applyEdit(file: string, edit: BreakpointEdit, newLines: string[] = []): { moved: number; removed: number } {
    const start = Math.max(1, Math.trunc(Number(edit.startLine) || 1));
    const removed = Math.max(0, Math.trunc(Number(edit.removedLines) || 0));
    const inserted = Math.max(0, Math.trunc(Number(edit.insertedLines) || 0));
    const end = start + removed - 1;
    const delta = inserted - removed;
    let moved = 0;
    let dropped = 0;
    const survivors: Breakpoint[] = [];
    for (const bp of this.items) {
      if (bp.file !== file || bp.line < start) { survivors.push(bp); continue; }
      if (bp.line > end) {
        if (delta !== 0) { bp.line += delta; moved++; }
        survivors.push(bp);
        continue;
      }
      // Breakpoint was inside the edited block: re-anchor to a matching line.
      const anchor = bp.anchor.trim();
      let relocated = -1;
      if (anchor) {
        const searchEnd = Math.min(newLines.length, start + Math.max(inserted, 1) + 20);
        for (let i = start - 1; i < searchEnd; i++) {
          if ((newLines[i] ?? '').trim() === anchor) { relocated = i + 1; break; }
        }
      }
      if (relocated > 0) { bp.line = relocated; moved++; survivors.push(bp); }
      else dropped++;
    }
    this.items = survivors;
    return { moved, removed: dropped };
  }

  /** Evaluate a conditional breakpoint against the current variables. */
  shouldPause(id: string, vars: Record<string, number | boolean | string>): boolean {
    const bp = this.items.find((b) => b.id === id);
    if (!bp || !bp.enabled) return false;
    if (!bp.condition) return true;
    return evaluateBreakpointCondition(bp.condition, vars);
  }

  clear(): void { this.items = []; }
}

/* ---------------------------------------------------------------------------
 * Debugger state machine: step/pause/reset consistency (0607) & keys (0645).
 * ------------------------------------------------------------------------- */

export type DebuggerStatus = 'idle' | 'running' | 'paused' | 'stepping' | 'stopped';

export type DebuggerCommand = 'run' | 'pause' | 'resume' | 'step-into' | 'step-over' | 'step-out' | 'reset' | 'stop';

export interface DebuggerTransition {
  command: DebuggerCommand;
  from: DebuggerStatus;
  to: DebuggerStatus;
  accepted: boolean;
  reason?: string;
}

/** Legal debugger transitions; anything else is rejected without mutating state. */
const DEBUGGER_TRANSITIONS: Record<DebuggerStatus, Partial<Record<DebuggerCommand, DebuggerStatus>>> = {
  idle: { run: 'running', reset: 'idle' },
  running: { pause: 'paused', stop: 'stopped', reset: 'idle' },
  paused: { 'step-into': 'stepping', 'step-over': 'stepping', 'step-out': 'stepping', resume: 'running', run: 'running', stop: 'stopped', reset: 'idle' },
  stepping: { pause: 'paused', resume: 'running', run: 'running', stop: 'stopped', reset: 'idle' },
  stopped: { run: 'running', reset: 'idle' }
};

/** Debugger command state machine guaranteeing a consistent status after any sequence. */
export class DebuggerStateMachine {
  private status: DebuggerStatus = 'idle';
  private stepMode: 'into' | 'over' | 'out' | null = null;
  private history: DebuggerTransition[] = [];

  get state(): DebuggerStatus { return this.status; }
  get currentStepMode(): 'into' | 'over' | 'out' | null { return this.stepMode; }
  get transitions(): DebuggerTransition[] { return this.history.slice(); }

  dispatch(command: DebuggerCommand): DebuggerTransition {
    const from = this.status;
    const to = DEBUGGER_TRANSITIONS[from]?.[command];
    if (!to) {
      const rejected: DebuggerTransition = { command, from, to: from, accepted: false, reason: `Command "${command}" is not valid while ${from}.` };
      this.history.push(rejected);
      return rejected;
    }
    this.status = to;
    if (command === 'step-into' || command === 'step-over' || command === 'step-out') {
      this.stepMode = command === 'step-into' ? 'into' : command === 'step-over' ? 'over' : 'out';
    } else if (command !== 'pause') {
      this.stepMode = null;
    }
    const accepted: DebuggerTransition = { command, from, to, accepted: true };
    this.history.push(accepted);
    return accepted;
  }

  /** Invariant check used by tests/UI: stepping always has a mode; running/idle/stopped never do. */
  invariantsHold(): boolean {
    if (this.status === 'stepping') return this.stepMode !== null;
    if (this.status === 'paused') return true; // paused may keep a step mode until the next resume
    return this.stepMode === null;
  }

  reset(): void {
    this.status = 'idle';
    this.stepMode = null;
    this.history = [];
  }
}

export const DEBUG_KEY_BINDINGS: ReadonlyArray<{ key: string; action: DebuggerCommand; label: string }> = Object.freeze([
  { key: 'F5', action: 'run', label: 'Run / continue' },
  { key: 'F9', action: 'pause', label: 'Toggle breakpoint / pause' },
  { key: 'F10', action: 'step-over', label: 'Step over' },
  { key: 'F11', action: 'step-into', label: 'Step into' },
  { key: 'Shift+F5', action: 'stop', label: 'Stop debugging' }
]);

/** Resolve a keyboard event to a debugger command (F5/F9/F10/F11/Shift+F5). */
export function resolveDebugShortcut(event: { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): DebuggerCommand | null {
  if (!event || typeof event.key !== 'string') return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const shift = Boolean(event.shiftKey);
  const key = event.key;
  if (key === 'F5') return shift ? 'stop' : 'run';
  if (key === 'F9') return 'pause';
  if (key === 'F10') return 'step-over';
  if (key === 'F11') return 'step-into';
  return null;
}

/* ---------------------------------------------------------------------------
 * Large array/buffer inspection pagination (0610).
 * ------------------------------------------------------------------------- */

export interface PagedMemoryRows {
  rows: Array<{ index: number; hex: string; dec: number; ascii: string }>;
  offset: number;
  limit: number;
  total: number;
  hasMore: boolean;
  page: number;
  pageCount: number;
}

/** Page through a huge array so variable inspection stays bounded instead of crashing the pane. */
export function inspectMemoryArrayPaged(
  values: ArrayLike<number>,
  opts: { offset?: number; limit?: number } = {}
): PagedMemoryRows {
  const total = values && Number.isFinite(values.length) ? Math.max(0, values.length) : 0;
  const limit = Number.isFinite(opts.limit) && (opts.limit as number) > 0 ? Math.min(4096, Math.floor(opts.limit as number)) : 256;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const page = Number.isFinite(opts.offset) ? Math.floor((opts.offset as number) / limit) : 0;
  const offset = Math.max(0, Math.min(Math.max(0, total - 1), page * limit));
  const end = Math.min(total, offset + limit);
  const rows: PagedMemoryRows['rows'] = [];
  for (let i = offset; i < end; i++) {
    const raw = values[i] ?? 0;
    const b = Math.trunc(Number.isFinite(raw) ? raw : 0) & 0xff;
    rows.push({
      index: i,
      hex: `0x${b.toString(16).padStart(2, '0').toUpperCase()}`,
      dec: Number.isFinite(raw) ? raw : 0,
      ascii: b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'
    });
  }
  return { rows, offset, limit, total, hasMore: end < total, page, pageCount };
}
