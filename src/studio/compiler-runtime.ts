/* Debugger stepper, call stack, ghost values, safe watch eval, AUnit & Timer0/1 helpers (strict TS, zero deps). */

/** Track Step Over / Step Into / Step Out target call depth for a sketch debugger. */
export class DebugStepController {
  public mode: 'run' | 'pause' | 'step-over' | 'step-into' | 'step-out' = 'run';
  public targetDepth = 0;

  stepInto(): void { this.mode = 'step-into'; }
  stepOver(depth: number): void { this.mode = 'step-over'; this.targetDepth = depth; }
  stepOut(depth: number): void { this.mode = 'step-out'; this.targetDepth = Math.max(0, depth - 1); }

  shouldPause(depth: number): boolean {
    if (this.mode === 'pause' || this.mode === 'step-into') return true;
    if (this.mode === 'step-over' && depth <= this.targetDepth) return true;
    if (this.mode === 'step-out' && depth <= this.targetDepth) return true;
    return false;
  }
}

export interface CallStackFrame {
  fn: string;
  line: number;
}

/** Interactive call stack frame tracker. */
export class CallStackTracker {
  private frames: CallStackFrame[] = [];

  push(fn: string, line: number): void { this.frames.push({ fn, line }); }
  pop(): CallStackFrame | undefined { return this.frames.pop(); }
  depth(): number { return this.frames.length; }
  list(): CallStackFrame[] { return this.frames.slice().reverse(); }
}

/** Format compact inline variable ghost text next to source lines. */
export function formatGhostValueHint(vars: Record<string, unknown>, maxItems = 3): string {
  const entries = Object.entries(vars).slice(0, maxItems);
  return entries.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join('  ');
}

/** Pause-on-uncaught-error state holder capturing exception details. */
export class ErrorPauseState {
  public pauseOnError = true;
  public lastError: { message: string; line?: number } | null = null;

  capture(message: string, line?: number): boolean {
    this.lastError = { message, line };
    return this.pauseOnError;
  }

  clear(): void {
    this.lastError = null;
  }
}

/** Evaluate simple identifier or `a + b` / `a - b` watch expressions safely without `eval`. */
export function evalSafeWatchExpr(expr: string, env: Record<string, number>): number | null {
  const s = expr.trim();
  if (s in env) return env[s];
  const m = /^([A-Za-z_]\w*|\d+(?:\.\d+)?)\s*([+\-*/])\s*([A-Za-z_]\w*|\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return null;
  const resolve = (tok: string) => (tok in env ? env[tok] : Number(tok));
  const a = resolve(m[1]);
  const b = resolve(m[3]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  switch (m[2]) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return b === 0 ? null : a / b;
    default: return null;
  }
}

/** Minimal `AUnit.h`-style unit test suite runner returning pass/fail totals. */
export class AUnitSuite {
  private results: Array<{ name: string; passed: boolean }> = [];

  test(name: string, fn: () => boolean): void {
    try {
      this.results.push({ name, passed: Boolean(fn()) });
    } catch {
      this.results.push({ name, passed: false });
    }
  }

  summary(): { passed: number; failed: number; results: Array<{ name: string; passed: boolean }> } {
    const passed = this.results.filter((r) => r.passed).length;
    return { passed, failed: this.results.length - passed, results: this.results.slice() };
  }
}

/** Deterministic fuzz vector generator for digital/analog input pin stress tests. */
export function generatePinFuzzVectors(pinCount: number, samples: number, seed = 1): number[][] {
  let s = seed >>> 0;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: Math.max(1, samples) }, () =>
    Array.from({ length: Math.max(1, pinCount) }, () => Math.round(next() * 1023))
  );
}

/** Build a canonical overload lookup key from function name and argument type list. */
export function resolveOverloadKey(name: string, argTypes: string[]): string {
  return `${name.trim()}(${argTypes.map((t) => t.trim()).join(',')})`;
}

/** Evaluate `#ifdef` / `#ifndef` conditional directives against a macro map. */
export function evalIfdefDirective(directive: 'ifdef' | 'ifndef', macro: string, defined: Set<string>): boolean {
  const has = defined.has(macro.trim());
  return directive === 'ifdef' ? has : !has;
}

/** Lightweight Timer0/Timer1 hardware clock tracker computing `millis()` and `micros()`. */
export class HardwareTimerState {
  public totalCycles = 0;

  constructor(public readonly clockHz = 16_000_000) {}

  advanceCycles(cycles: number): void {
    this.totalCycles += Math.max(0, cycles);
  }

  micros(): number {
    return Math.floor((this.totalCycles / Math.max(1, this.clockHz)) * 1_000_000);
  }

  millis(): number {
    return Math.floor(this.micros() / 1000);
  }
}
