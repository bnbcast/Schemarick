/* Simulation runtime primitives: deterministic virtual clock, speed watchdog,
   pause/step/rewind/snapshot sessions, multi-rate scheduling, transient restart after
   topology edits, mixed-mode timestamp unification and convergence telemetry.
   Pure TypeScript, zero dependencies. */

/* ---------------------------------------------------------- virtual clock */

/**
 * Deterministic simulation clock stored as integer nanoseconds. Unlike repeatedly
 * adding floating-point seconds, integer accumulation cannot drift.
 */
export class VirtualClock {
  private timeNs = 0;

  advanceNs(ns: number): number {
    if (Number.isFinite(ns) && ns > 0) this.timeNs += Math.round(ns);
    return this.timeNs;
  }

  advanceSeconds(sec: number): number {
    if (Number.isFinite(sec) && sec > 0) this.timeNs += Math.round(sec * 1e9);
    return this.timeNs;
  }

  get nanoseconds(): number { return this.timeNs; }
  get seconds(): number { return this.timeNs / 1e9; }

  reset(): void { this.timeNs = 0; }
}

/* --------------------------------------------------------------- watchdog */

export interface WatchdogBudget {
  /** Maximum simulated steps per wall-clock second before the watchdog trips. */
  maxStepsPerWallSecond: number;
}

export interface WatchdogVerdict {
  tripped: boolean;
  speed: number;
  reason: string | null;
}

/**
 * Detects runaway simulation speed settings: if steps per wall second exceed the
 * budget, the UI should stop the simulation instead of freezing the tab.
 * Time is passed in explicitly so the watchdog is deterministic in tests.
 */
export class SimulationWatchdog {
  readonly budget: WatchdogBudget;
  tripped = false;
  private windowSteps = 0;
  private windowMs = 0;

  constructor(budget: WatchdogBudget) {
    this.budget = { maxStepsPerWallSecond: Math.max(1, budget.maxStepsPerWallSecond) };
  }

  record(steps: number, wallMs: number): WatchdogVerdict {
    if (Number.isFinite(steps) && steps > 0) this.windowSteps += steps;
    if (Number.isFinite(wallMs) && wallMs > 0) this.windowMs += wallMs;
    if (this.windowMs <= 0) return { tripped: this.tripped, speed: 0, reason: null };
    const speed = this.windowSteps / (this.windowMs / 1000);
    if (speed > this.budget.maxStepsPerWallSecond) {
      this.tripped = true;
      return { tripped: true, speed, reason: `simulation speed ${Math.round(speed)} steps/s exceeds budget ${this.budget.maxStepsPerWallSecond} steps/s` };
    }
    return { tripped: false, speed, reason: null };
  }

  reset(): void {
    this.tripped = false;
    this.windowSteps = 0;
    this.windowMs = 0;
  }
}

/* ------------------------------------------------------ simulation session */

export interface SessionOptions<T> {
  snapshot: () => T;
  restore: (snapshot: T) => void;
  step: () => void;
  historyLimit?: number;
}

/**
 * Pause / single-step / rewind / snapshot controller around any simulation state.
 * Snapshots are opaque to the session; the caller supplies clone and restore.
 */
export class SimulationSession<T> {
  state: 'running' | 'paused' = 'running';
  steps = 0;
  private readonly opts: SessionOptions<T>;
  private undoStack: T[] = [];
  private redoStack: T[] = [];
  private readonly named = new Map<string, T>();

  constructor(opts: SessionOptions<T>) {
    this.opts = opts;
  }

  private get historyLimit(): number { return Math.max(1, this.opts.historyLimit ?? 1000); }

  pause(): void { this.state = 'paused'; }

  resume(): void { this.state = 'running'; }

  /** Advance while running; returns how many steps were taken. */
  advance(count = 1): number {
    if (this.state !== 'running') return 0;
    let done = 0;
    for (let i = 0; i < Math.max(0, Math.floor(count)); i++) {
      this.undoStack.push(this.opts.snapshot());
      if (this.undoStack.length > this.historyLimit) this.undoStack.shift();
      this.redoStack = [];
      this.opts.step();
      this.steps++;
      done++;
    }
    return done;
  }

  /** One step while paused (also works while running without changing state). */
  stepOnce(): boolean {
    this.undoStack.push(this.opts.snapshot());
    if (this.undoStack.length > this.historyLimit) this.undoStack.shift();
    this.redoStack = [];
    this.opts.step();
    this.steps++;
    return true;
  }

  /** Rewind n steps by restoring the stored snapshots. Returns how many were restored. */
  rewind(count = 1): number {
    let done = 0;
    for (let i = 0; i < count && this.undoStack.length; i++) {
      const prev = this.undoStack.pop() as T;
      this.redoStack.push(this.opts.snapshot());
      this.opts.restore(prev);
      this.steps = Math.max(0, this.steps - 1);
      done++;
    }
    return done;
  }

  /** Re-apply rewound steps. */
  redo(count = 1): number {
    let done = 0;
    for (let i = 0; i < count && this.redoStack.length; i++) {
      const next = this.redoStack.pop() as T;
      this.undoStack.push(this.opts.snapshot());
      this.opts.restore(next);
      this.steps++;
      done++;
    }
    return done;
  }

  snapshot(label: string): T {
    const snap = this.opts.snapshot();
    this.named.set(label, snap);
    return snap;
  }

  restoreSnapshot(label: string): boolean {
    if (!this.named.has(label)) return false;
    this.undoStack.push(this.opts.snapshot());
    this.redoStack = [];
    this.opts.restore(this.named.get(label) as T);
    return true;
  }

  snapshotLabels(): string[] { return [...this.named.keys()]; }

  historyDepth(): { undo: number; redo: number } { return { undo: this.undoStack.length, redo: this.redoStack.length }; }
}

/* ------------------------------------------------------- multi-rate loops */

export interface MultiRateTick {
  fastTicks: number;
  slowTicks: number;
  fastTimeSec: number;
  slowTimeSec: number;
  /** Phase error between the fast loop and elapsed wall time (s). */
  driftSec: number;
}

/**
 * Schedules a fast electrical loop and a slower thermal/mechanical loop from one
 * elapsed-time accumulator, so neither loop drifts against the other.
 */
export class MultiRateScheduler {
  readonly fastHz: number;
  readonly slowHz: number;
  private elapsedSec = 0;
  private fastDone = 0;
  private slowDone = 0;

  constructor(fastHz: number, slowHz: number) {
    this.fastHz = Math.max(1e-9, fastHz);
    this.slowHz = Math.max(1e-9, Math.min(slowHz, fastHz));
  }

  advance(dtSec: number): MultiRateTick {
    if (Number.isFinite(dtSec) && dtSec > 0) this.elapsedSec += dtSec;
    const fastDue = Math.floor(this.elapsedSec * this.fastHz + 1e-9);
    const slowDue = Math.floor(this.elapsedSec * this.slowHz + 1e-9);
    const fastTicks = Math.max(0, fastDue - this.fastDone);
    const slowTicks = Math.max(0, slowDue - this.slowDone);
    this.fastDone = fastDue;
    this.slowDone = slowDue;
    return {
      fastTicks,
      slowTicks,
      fastTimeSec: this.fastDone / this.fastHz,
      slowTimeSec: this.slowDone / this.slowHz,
      driftSec: this.elapsedSec - this.fastDone / this.fastHz
    };
  }

  reset(): void {
    this.elapsedSec = 0;
    this.fastDone = 0;
    this.slowDone = 0;
  }
}

/* ------------------------------------------------- transient restart state */

export interface TransientState {
  timeSec: number;
  nodeVoltages: Map<number, number>;
  capacitorVoltages: Map<string, number>;
  inductorCurrents: Map<string, number>;
  filterHistory: Map<string, number[]>;
  integrationHistory: Map<string, number[]>;
}

export function createTransientState(): TransientState {
  return {
    timeSec: 0,
    nodeVoltages: new Map(),
    capacitorVoltages: new Map(),
    inductorCurrents: new Map(),
    filterHistory: new Map(),
    integrationHistory: new Map()
  };
}

/**
 * A topology edit invalidates every stored dynamic quantity: capacitor voltages,
 * inductor currents, filter memories and integration history. Keeping any of them
 * would smear the old circuit into the new one.
 */
export function resetTransientAfterTopologyEdit(
  state: TransientState,
  opts: { restartTime?: boolean } = {}
): { state: TransientState; cleared: string[] } {
  const cleared: string[] = [];
  if (state.capacitorVoltages.size) cleared.push(`${state.capacitorVoltages.size} capacitor voltage(s)`);
  if (state.inductorCurrents.size) cleared.push(`${state.inductorCurrents.size} inductor current(s)`);
  if (state.filterHistory.size) cleared.push(`${state.filterHistory.size} filter history buffer(s)`);
  if (state.integrationHistory.size) cleared.push(`${state.integrationHistory.size} integration history buffer(s)`);
  if (state.nodeVoltages.size) cleared.push(`${state.nodeVoltages.size} node voltage(s)`);
  const next: TransientState = {
    timeSec: opts.restartTime ? 0 : state.timeSec,
    nodeVoltages: new Map(),
    capacitorVoltages: new Map(),
    inductorCurrents: new Map(),
    filterHistory: new Map(),
    integrationHistory: new Map()
  };
  return { state: next, cleared };
}

/* ------------------------------------------------- mixed-mode timestamps */

export interface MixedModeStamp {
  kind: 'analog' | 'digital';
  /** Analog probe time in seconds. */
  timeSec?: number;
  /** Digital tick index and period. */
  tick?: number;
  tickPeriodSec?: number;
  probe: string;
}

export interface UnifiedStamp {
  probe: string;
  timeNs: number;
  /** Difference between the nominal timestamp and the integer-nanosecond representation. */
  driftNs: number;
}

/**
 * Map analog and digital probe timestamps onto one integer-nanosecond timeline.
 * Digital ticks are `tick × period`, so two probes at the same tick yield an exact
 * zero delta instead of a floating-point residue.
 */
export function unifyMixedModeTimestamp(stamp: MixedModeStamp): UnifiedStamp {
  if (stamp.kind === 'digital') {
    const tick = Math.max(0, Math.round(stamp.tick ?? 0));
    const periodSec = Math.max(0, stamp.tickPeriodSec ?? 0);
    const periodNs = Math.round(periodSec * 1e9);
    const nominalNs = tick * periodSec * 1e9;
    const timeNs = tick * periodNs;
    return { probe: stamp.probe, timeNs, driftNs: nominalNs - timeNs };
  }
  const sec = Number.isFinite(stamp.timeSec) ? (stamp.timeSec as number) : 0;
  const nominalNs = sec * 1e9;
  const timeNs = Math.round(nominalNs);
  return { probe: stamp.probe, timeNs, driftNs: nominalNs - timeNs };
}

/** Exact cursor delta in nanoseconds between two unified stamps. */
export function cursorDeltaNs(a: UnifiedStamp, b: UnifiedStamp): number {
  return b.timeNs - a.timeNs;
}

/** Format a nanosecond delta with an SI prefix. */
export function formatTimeDelta(ns: number): string {
  const v = Number.isFinite(ns) ? ns : 0;
  const abs = Math.abs(v);
  if (abs < 1e3) return `${v} ns`;
  if (abs < 1e6) return `${v / 1e3} µs`;
  if (abs < 1e9) return `${v / 1e6} ms`;
  return `${v / 1e9} s`;
}

/* ------------------------------------------------- convergence telemetry */

export interface SolveRecord {
  iterations: number;
  converged: boolean;
  rejected: boolean;
  stepSec: number;
  kclResidual: number;
}

export interface ConvergenceSummary {
  solves: number;
  converged: number;
  failed: number;
  rejectedSteps: number;
  avgIterations: number;
  maxIterations: number;
  minStepSec: number;
  maxStepSec: number;
  avgKclResidual: number;
  maxKclResidual: number;
}

/**
 * Rolling convergence telemetry for the console: Newton iterations, rejected
 * steps, accepted step sizes and KCL residual.
 */
export class ConvergenceTelemetry {
  private readonly records: SolveRecord[] = [];
  readonly capacity: number;

  constructor(capacity = 2000) {
    this.capacity = Math.max(1, Math.floor(capacity));
  }

  record(entry: SolveRecord): void {
    this.records.push({
      iterations: Math.max(0, Math.round(entry.iterations)),
      converged: Boolean(entry.converged),
      rejected: Boolean(entry.rejected),
      stepSec: Number.isFinite(entry.stepSec) ? Math.max(0, entry.stepSec) : 0,
      kclResidual: Number.isFinite(entry.kclResidual) ? Math.abs(entry.kclResidual) : Number.POSITIVE_INFINITY
    });
    if (this.records.length > this.capacity) this.records.shift();
  }

  summary(): ConvergenceSummary {
    const n = this.records.length;
    if (!n) {
      return { solves: 0, converged: 0, failed: 0, rejectedSteps: 0, avgIterations: 0, maxIterations: 0, minStepSec: 0, maxStepSec: 0, avgKclResidual: 0, maxKclResidual: 0 };
    }
    let converged = 0, rejected = 0, iterSum = 0, maxIter = 0, stepMin = Infinity, stepMax = 0, kclSum = 0, kclMax = 0;
    for (const r of this.records) {
      if (r.converged) converged++;
      if (r.rejected) rejected++;
      iterSum += r.iterations;
      maxIter = Math.max(maxIter, r.iterations);
      stepMin = Math.min(stepMin, r.stepSec);
      stepMax = Math.max(stepMax, r.stepSec);
      kclSum += r.kclResidual;
      kclMax = Math.max(kclMax, r.kclResidual);
    }
    return {
      solves: n,
      converged,
      failed: n - converged,
      rejectedSteps: rejected,
      avgIterations: iterSum / n,
      maxIterations: maxIter,
      minStepSec: stepMin,
      maxStepSec: stepMax,
      avgKclResidual: kclSum / n,
      maxKclResidual: kclMax
    };
  }

  /** Console-ready lines for the convergence panel. */
  toConsoleLines(): string[] {
    const s = this.summary();
    return [
      `solves=${s.solves} converged=${s.converged} failed=${s.failed} rejected=${s.rejectedSteps}`,
      `newton iters avg=${s.avgIterations.toFixed(2)} max=${s.maxIterations}`,
      `step min=${s.minStepSec.toExponential(3)}s max=${s.maxStepSec.toExponential(3)}s`,
      `KCL residual avg=${s.avgKclResidual.toExponential(3)} max=${s.maxKclResidual.toExponential(3)}`
    ];
  }

  /** CSV with metadata-free deterministic rows (header + records). */
  toCsv(): string {
    const lines = ['iterations,converged,rejected,step_s,kcl_residual'];
    for (const r of this.records) {
      lines.push(`${r.iterations},${r.converged ? 1 : 0},${r.rejected ? 1 : 0},${r.stepSec.toExponential(6)},${r.kclResidual.toExponential(6)}`);
    }
    return lines.join('\n');
  }

  /** Newest `limit` records (oldest first) as copies, for a console table. */
  recent(limit = 20): SolveRecord[] {
    const n = Math.max(0, Math.floor(limit));
    return this.records.slice(Math.max(0, this.records.length - n)).map((r) => ({ ...r }));
  }

  reset(): void { this.records.length = 0; }
}

export interface ConvergencePanel {
  summary: ConvergenceSummary;
  lines: string[];
  csv: string;
  recent: SolveRecord[];
}

/**
 * Build the console convergence panel from solved-step records: aggregate
 * counters, console lines, CSV export and the newest records for a table.
 */
export function buildConvergencePanel(
  records: readonly SolveRecord[],
  opts: { capacity?: number; recentLimit?: number } = {}
): ConvergencePanel {
  const capacity = Math.max(1, Math.floor(opts.capacity ?? Math.max(records.length, 1)));
  const telemetry = new ConvergenceTelemetry(capacity);
  for (const record of records) telemetry.record(record);
  return {
    summary: telemetry.summary(),
    lines: telemetry.toConsoleLines(),
    csv: telemetry.toCsv(),
    recent: telemetry.recent(opts.recentLimit ?? 20)
  };
}

/* ------------------------------------------------------- plot sanitising */

export interface GuardedPlotValue {
  value: number;
  guarded: boolean;
  reason: 'nan' | 'infinity' | null;
}

/**
 * Never let NaN/Infinity reach a Canvas/WebGL oscilloscope plotter. Finite values,
 * however large, pass through untouched - this is a numeric guard, not a clamp.
 */
export function guardPlotValue(v: number, fallback = 0): GuardedPlotValue {
  if (Number.isNaN(v)) return { value: fallback, guarded: true, reason: 'nan' };
  if (!Number.isFinite(v)) return { value: fallback, guarded: true, reason: 'infinity' };
  return { value: v, guarded: false, reason: null };
}

export function sanitizePlotSamples(values: number[], fallback = 0): { values: number[]; guardedCount: number } {
  let guardedCount = 0;
  const out = values.map((v) => {
    const g = guardPlotValue(v, fallback);
    if (g.guarded) guardedCount++;
    return g.value;
  });
  return { values: out, guardedCount };
}
