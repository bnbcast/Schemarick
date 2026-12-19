/* Lightweight debugger primitives for conditional breakpoints, logpoints, hit counts, watches & memory view.
   Strict TypeScript, zero deps, no eval(). */

/** Evaluate simple conditional breakpoint expressions (`x == 42`, `i > 10`, `flag != 0`). */
export function evaluateBreakpointCondition(expr: string, vars: Record<string, number | boolean | string>): boolean {
  const m = expr.trim().match(/^([A-Za-z_]\w*)\s*(==|!=|<=|>=|<|>)\s*(.+)$/);
  if (!m) return Boolean(vars[expr.trim()]);
  const lhs = vars[m[1]];
  const rawRhs = m[3].trim();
  const rhs = rawRhs === 'true' ? true
    : rawRhs === 'false' ? false
      : /^["'].*["']$/.test(rawRhs) ? rawRhs.slice(1, -1)
        : Number.isFinite(Number(rawRhs)) ? Number(rawRhs)
          : vars[rawRhs];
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
  return template.replace(/\{([A-Za-z_]\w*)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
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
    value: name in vars ? String(vars[name]) : '(undefined)'
  }));
}

/** Inspect a byte/number array as rows with index, hex value, decimal value, and printable ASCII char. */
export function inspectMemoryArray(values: ArrayLike<number>): Array<{ index: number; hex: string; dec: number; ascii: string }> {
  const rows: Array<{ index: number; hex: string; dec: number; ascii: string }> = [];
  for (let i = 0; i < values.length; i++) {
    const b = Math.trunc(values[i]) & 0xff;
    rows.push({
      index: i,
      hex: `0x${b.toString(16).padStart(2, '0').toUpperCase()}`,
      dec: values[i],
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
    return this.frames[this.cursor];
  }

  stepForward(): T | null {
    if (this.cursor >= this.frames.length - 1) return null;
    this.cursor++;
    return this.frames[this.cursor];
  }

  current(): T | null { return this.cursor >= 0 ? this.frames[this.cursor] : null; }
}

export interface AssertResult {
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
    while ((m = re.exec(src)) !== null) deps.push(m[1]);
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

export interface BoardProfile {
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
  return arr[i];
}

/** Lint check warning when variables assigned inside `ISR(...)` lack the `volatile` qualifier. */
export function findMissingVolatileInIsr(source: string): string[] {
  const volatileVars = new Set<string>();
  const volRe = /\bvolatile\s+[A-Za-z_]\w*\s+([A-Za-z_]\w*)/g;
  let vm: RegExpExecArray | null;
  while ((vm = volRe.exec(source)) !== null) volatileVars.add(vm[1]);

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
      if (!volatileVars.has(am[1])) missing.add(am[1]);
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
