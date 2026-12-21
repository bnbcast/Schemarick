/* Deterministic startup sequence with progress + timeout recovery (hardening 0049).
 *
 * Startup steps (catalog, storage, WASM core, project restore, ...) run in a
 * fixed declared order. Every step is bounded by a timeout, reports progress to
 * the loading screen, and a failing/timing-out step either blocks startup
 * (required) or degrades gracefully with an explicit recovery hint. Aborting
 * (project close, fatal error) stops the sequence without leaving work running.
 */
import { reportCaughtError } from './error-reporting.ts';
import { toStructuredError, type StructuredError } from './errors.ts';
import { withTimeout } from './async-guard.ts';

export type StartupStepStatus = 'pending' | 'running' | 'ok' | 'failed' | 'timed-out' | 'skipped';

export interface StartupStepContext {
  readonly stepId: string;
  readonly index: number;
  readonly signal: AbortSignal | undefined;
}

export interface StartupStep {
  /** Unique, stable id (`catalog`, `storage`, `wasm-core`, ...). */
  id: string;
  /** Human label shown under the loading bar. */
  label: string;
  /** Required steps block startup; optional ones only degrade it (default true). */
  required?: boolean;
  /** Per-step deadline; falls back to the sequence default. */
  timeoutMs?: number;
  run: (context: StartupStepContext) => void | Promise<void>;
}

export type StartupPhase =
  | 'start'
  | 'step-start'
  | 'step-ok'
  | 'step-failed'
  | 'step-timeout'
  | 'step-skipped'
  | 'complete'
  | 'aborted';

export interface StartupProgress {
  phase: StartupPhase;
  index: number;
  total: number;
  stepId?: string;
  label?: string;
  status?: StartupStepStatus;
  elapsedMs: number;
  message?: string;
}

export interface StartupStepResult {
  id: string;
  label: string;
  status: StartupStepStatus;
  elapsedMs: number;
  error?: StructuredError;
}

export interface StartupSequenceOptions {
  signal?: AbortSignal;
  onProgress?: (progress: StartupProgress) => void;
  defaultTimeoutMs?: number;
  /** Continue after a required step fails (safe mode) instead of stopping. */
  allowDegraded?: boolean;
  /** Injectable clock for deterministic elapsed times in tests. */
  now?: () => number;
}

export interface StartupReport {
  ok: boolean;
  aborted: boolean;
  degraded: boolean;
  steps: StartupStepResult[];
  totalElapsedMs: number;
  /** Actionable hints for the recovery UI (retry, safe mode, which feature is off). */
  recovery: string[];
}

const DEFAULT_STEP_TIMEOUT_MS = 15_000;

function validateSteps(steps: readonly StartupStep[]): void {
  const ids = new Set<string>();
  for (const step of steps) {
    if (!step.id) throw new Error('Startup step requires a non-empty id');
    if (ids.has(step.id)) throw new Error(`Duplicate startup step id: ${step.id}`);
    ids.add(step.id);
  }
}

/**
 * Run steps in declared order. Progress events are emitted synchronously in a
 * deterministic sequence so the loading UI (and tests) can assert them exactly.
 */
export async function runStartupSequence(
  steps: readonly StartupStep[],
  options: StartupSequenceOptions = {}
): Promise<StartupReport> {
  validateSteps(steps);
  const now = options.now ?? (() => Date.now());
  const startedAt = now();
  const total = steps.length;
  const signal = options.signal;
  const defaultTimeout = Math.max(1, options.defaultTimeoutMs ?? DEFAULT_STEP_TIMEOUT_MS);
  const results: StartupStepResult[] = [];
  const recovery: string[] = [];
  let aborted = false;
  let degraded = false;
  let blocked = false;
  let stopped = false;

  const emit = (progress: Omit<StartupProgress, 'elapsedMs'>): void => {
    try {
      options.onProgress?.({ ...progress, elapsedMs: Math.max(0, now() - startedAt) });
    } catch (caught) { reportCaughtError('studio-startup-sequence', caught); /* a broken progress listener must not break startup */ }
  };

  emit({ phase: 'start', index: 0, total, message: `Starting ${total} step(s)` });

  for (let index = 0; index < steps.length; index++) {
    const step = steps[index];
    if (!step) continue;

    if (stopped || signal?.aborted) {
      results.push({ id: step.id, label: step.label, status: 'skipped', elapsedMs: 0 });
      emit({ phase: 'step-skipped', index, total, stepId: step.id, label: step.label, status: 'skipped' });
      aborted = aborted || !!signal?.aborted;
      continue;
    }

    const stepStartedAt = now();
    emit({ phase: 'step-start', index, total, stepId: step.id, label: step.label, status: 'running' });
    const timeoutMs = Math.max(1, step.timeoutMs ?? defaultTimeout);
    try {
      await withTimeout(
        Promise.resolve().then(() => step.run({ stepId: step.id, index, signal })),
        timeoutMs,
        { message: `${step.label} timed out after ${timeoutMs} ms`, ...(signal ? { signal } : {}) }
      );
      const elapsedMs = Math.max(0, now() - stepStartedAt);
      results.push({ id: step.id, label: step.label, status: 'ok', elapsedMs });
      emit({ phase: 'step-ok', index, total, stepId: step.id, label: step.label, status: 'ok' });
    } catch (error) {
      const elapsedMs = Math.max(0, now() - stepStartedAt);
      if (signal?.aborted) {
        results.push({ id: step.id, label: step.label, status: 'skipped', elapsedMs });
        emit({ phase: 'step-skipped', index, total, stepId: step.id, label: step.label, status: 'skipped', message: 'startup aborted' });
        aborted = true;
        continue;
      }
      const structured = toStructuredError(error);
      const timedOut = structured.category === 'timeout';
      const status: StartupStepStatus = timedOut ? 'timed-out' : 'failed';
      results.push({ id: step.id, label: step.label, status, elapsedMs, error: structured });
      emit({
        phase: timedOut ? 'step-timeout' : 'step-failed',
        index, total, stepId: step.id, label: step.label, status,
        message: structured.message
      });
      const required = step.required ?? true;
      if (required && !options.allowDegraded) {
        stopped = true;
        blocked = true;
        recovery.push(`${step.label} failed: retry startup or open an empty project.`);
      } else {
        degraded = true;
        recovery.push(`${step.label} unavailable: continuing with reduced functionality.`);
      }
    }
  }

  const totalElapsedMs = Math.max(0, now() - startedAt);
  emit({
    phase: aborted ? 'aborted' : 'complete',
    index: total,
    total,
    message: aborted ? 'Startup aborted' : degraded ? 'Startup finished degraded' : 'Startup complete'
  });

  return {
    ok: !aborted && !blocked,
    aborted,
    degraded,
    steps: results,
    totalElapsedMs,
    recovery
  };
}
