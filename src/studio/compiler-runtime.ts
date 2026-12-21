/* Debugger stepper, call stack, ghost values, safe watch eval, AUnit & Timer0/1 helpers (strict TS, zero deps). */

import { reportCaughtError } from './error-reporting.ts';
import { SchemarickError } from './errors.ts';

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

interface CallStackFrame {
  fn: string;
  line: number;
}

const MAX_CALL_STACK_DEPTH = 512;

/** Interactive call stack frame tracker with depth cap to prevent runaway recursion. */
export class CallStackTracker {
  private frames: CallStackFrame[] = [];
  public overflowed = false;

  push(fn: string, line: number): boolean {
    if (this.frames.length >= MAX_CALL_STACK_DEPTH) {
      this.overflowed = true;
      return false;
    }
    this.frames.push({ fn, line });
    return true;
  }
  pop(): CallStackFrame | undefined { return this.frames.pop(); }
  depth(): number { return this.frames.length; }
  list(): CallStackFrame[] { return this.frames.slice().reverse(); }
  clear(): void { this.frames.length = 0; this.overflowed = false; }
}

/** Format compact inline variable ghost text next to source lines. */
export function formatGhostValueHint(vars: Record<string, unknown>, maxItems = 3): string {
  const entries = Object.entries(vars).slice(0, maxItems);
  return entries.map(([k, v]) => {
    try {
      return `${k}=${JSON.stringify(v)}`;
    } catch {
      return `${k}=[unserializable]`;
    }
  }).join('  ');
}

/** Pause-on-uncaught-error state holder capturing exception details. */
export class ErrorPauseState {
  public pauseOnError = true;
  public lastError: { message: string; line?: number | undefined } | null = null;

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
  const s = String(expr || '').trim();
  if (s.length === 0 || s.length > 128) return null;
  const hasOwn = (k: string) => Object.prototype.hasOwnProperty.call(env, k);
  if (hasOwn(s)) {
    const val = env[s];
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  }
  const m = /^([A-Za-z_]\w*|\d+(?:\.\d+)?)\s*([+\-*/])\s*([A-Za-z_]\w*|\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return null;
  const resolve = (tok: string): number => (hasOwn(tok) ? env[tok] ?? Number.NaN : Number(tok));
  const a = resolve(m[1] ?? '');
  const b = resolve(m[3] ?? '');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  let result: number;
  switch (m[2] ?? '') {
    case '+': result = a + b; break;
    case '-': result = a - b; break;
    case '*': result = a * b; break;
    case '/': return b === 0 ? null : (Number.isFinite(a / b) ? a / b : null);
    default: return null;
  }
  return Number.isFinite(result) ? result : null;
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
  public readonly clockHz: number;

  constructor(clockHz = 16_000_000) {
    this.clockHz = Number.isFinite(clockHz) && clockHz > 0 ? clockHz : 16_000_000;
  }

  advanceCycles(cycles: number): void {
    if (!Number.isFinite(cycles) || cycles <= 0) return;
    this.totalCycles += cycles;
  }

  micros(): number {
    return Math.floor((this.totalCycles / Math.max(1, this.clockHz)) * 1_000_000);
  }

  millis(): number {
    return Math.floor(this.micros() / 1000);
  }
}

/* ---------------------------------------------------------------------------
 * Isolated sketch sandbox: typed postMessage protocol, watchdog CPU timeouts,
 * and memory/output budgets. User source is treated as data for the trusted
 * interpreter running inside the worker - it is never passed to eval/new
 * Function. The worker bootstrap strips ambient DOM/storage/network access.
 * ------------------------------------------------------------------------- */

export const SKETCH_SANDBOX_CHANNEL = 'schemarick-sketch-sandbox';
export const SKETCH_SANDBOX_PROTOCOL_VERSION = 1;
export const SKETCH_SANDBOX_MAX_SOURCE_CHARS = 512 * 1024;
export const SKETCH_SANDBOX_MAX_MESSAGE_BYTES = 1024 * 1024;
export const SKETCH_SANDBOX_DEFAULT_TIMEOUT_MS = 4_000;
export const SKETCH_SANDBOX_DEFAULT_MAX_LIFETIME_MS = 60_000;
export const SKETCH_SANDBOX_DEFAULT_MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

export const SKETCH_SANDBOX_HOST_KINDS = ['init', 'input', 'resize', 'pause', 'resume', 'dispose'] as const;
export const SKETCH_SANDBOX_WORKER_KINDS = ['ready', 'frame', 'log', 'metrics', 'error', 'done'] as const;

export type SketchSandboxHostKind = (typeof SKETCH_SANDBOX_HOST_KINDS)[number];
export type SketchSandboxWorkerKind = (typeof SKETCH_SANDBOX_WORKER_KINDS)[number];
export type SketchSandboxKind = SketchSandboxHostKind | SketchSandboxWorkerKind;

export interface SketchSandboxMessage {
  channel: typeof SKETCH_SANDBOX_CHANNEL;
  version: number;
  nonce: string;
  kind: SketchSandboxKind;
  seq: number;
  payload: Record<string, unknown> | null;
}

export type SandboxLimitCode = 'timeout' | 'lifetime' | 'memory' | 'message' | 'rate' | 'disposed';

/** Raised when a sketch exceeds an execution, memory, or message budget. */
export class SandboxLimitError extends SchemarickError {
  declare readonly code: SandboxLimitCode;

  constructor(code: SandboxLimitCode, message: string) {
    super(code, message, { recoverable: code !== 'disposed', context: { code } });
    this.name = 'SandboxLimitError';
  }
}

const SANDBOX_FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SANDBOX_MESSAGE_KEYS = new Set(['channel', 'version', 'nonce', 'kind', 'seq', 'payload']);
const SANDBOX_MAX_DEPTH = 8;
const SANDBOX_MAX_KEYS = 256;
const SANDBOX_MAX_STRING = 512 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sandboxByteLength(value: unknown): number {
  try {
    const json = JSON.stringify(value);
    return typeof json === 'string' ? new TextEncoder().encode(json).byteLength : Number.POSITIVE_INFINITY;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/** Recursively cap depth/size and drop prototype-polluting keys from sandbox payloads. */
export function sanitizeSandboxPayload(value: unknown, depth = 0): unknown {
  if (depth > SANDBOX_MAX_DEPTH) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.length <= SANDBOX_MAX_STRING ? value : value.slice(0, SANDBOX_MAX_STRING);
  if (Array.isArray(value)) {
    return value.slice(0, SANDBOX_MAX_KEYS).map((v) => sanitizeSandboxPayload(v, depth + 1)).filter((v) => v !== undefined);
  }
  if (isPlainRecord(value)) {
    const out: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(value).slice(0, SANDBOX_MAX_KEYS)) {
      if (!key || key.length > 128 || SANDBOX_FORBIDDEN_KEYS.has(key)) continue;
      const v = sanitizeSandboxPayload(value[key], depth + 1);
      if (v !== undefined) out[key] = v;
    }
    return { ...out };
  }
  return undefined;
}

export interface SandboxMessagePolicy {
  /** Per-run random nonce; messages from a different run are rejected. */
  nonce: string;
  /** Exact set of accepted message kinds for this direction. */
  allowedKinds?: readonly SketchSandboxKind[];
  maxBytes?: number;
}

/**
 * Validate one postMessage payload against the exact sandbox schema: fixed
 * channel/version, matching nonce, known kind, bounded sequence number, no
 * unexpected top-level fields, and a size-capped sanitized payload.
 */
export function validateSandboxMessage(raw: unknown, policy: SandboxMessagePolicy): SketchSandboxMessage {
  if (!isPlainRecord(raw)) throw new SandboxLimitError('message', 'Sandbox message must be a plain object.');
  for (const key of Object.keys(raw)) {
    if (!SANDBOX_MESSAGE_KEYS.has(key)) throw new SandboxLimitError('message', `Sandbox message has an unexpected field "${key.slice(0, 64)}".`);
  }
  if (raw.channel !== SKETCH_SANDBOX_CHANNEL) throw new SandboxLimitError('message', 'Sandbox message has an unknown channel.');
  if (raw.version !== SKETCH_SANDBOX_PROTOCOL_VERSION) throw new SandboxLimitError('message', 'Sandbox message has an unsupported protocol version.');
  if (typeof raw.nonce !== 'string' || raw.nonce.length < 16 || raw.nonce.length > 128 || raw.nonce !== policy.nonce) {
    throw new SandboxLimitError('message', 'Sandbox message has an invalid run nonce.');
  }
  const allowed = policy.allowedKinds;
  if (typeof raw.kind !== 'string' || (allowed && !allowed.includes(raw.kind as SketchSandboxKind))) {
    throw new SandboxLimitError('message', 'Sandbox message has an unsupported kind.');
  }
  if (!Number.isInteger(raw.seq) || (raw.seq as number) < 0 || (raw.seq as number) > 2 ** 31) {
    throw new SandboxLimitError('message', 'Sandbox message has an invalid sequence number.');
  }
  if (raw.payload !== null && raw.payload !== undefined && !isPlainRecord(raw.payload)) {
    throw new SandboxLimitError('message', 'Sandbox message payload must be a plain object.');
  }
  const maxBytes = policy.maxBytes ?? SKETCH_SANDBOX_MAX_MESSAGE_BYTES;
  if (sandboxByteLength(raw) > maxBytes) throw new SandboxLimitError('message', `Sandbox message exceeds the ${maxBytes}-byte limit.`);
  const payload = raw.payload == null ? null : (sanitizeSandboxPayload(raw.payload) as Record<string, unknown>);
  return Object.freeze({
    channel: SKETCH_SANDBOX_CHANNEL,
    version: SKETCH_SANDBOX_PROTOCOL_VERSION,
    nonce: raw.nonce,
    kind: raw.kind as SketchSandboxKind,
    seq: raw.seq as number,
    payload
  });
}

/** Explicit byte budget for sketch allocations, frame buffers, and emitted output. */
export class SandboxMemoryBudget {
  readonly maxBytes: number;
  private used = 0;

  constructor(maxBytes = 64 * 1024 * 1024) {
    this.maxBytes = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : 64 * 1024 * 1024;
  }

  reserve(bytes: number, label = 'allocation'): void {
    const n = Number.isFinite(bytes) && bytes > 0 ? Math.ceil(bytes) : 0;
    if (n === 0) return;
    if (this.used + n > this.maxBytes) {
      throw new SandboxLimitError('memory', `Sketch sandbox ${label} (${n} bytes) exceeds the ${this.maxBytes}-byte memory budget.`);
    }
    this.used += n;
  }

  release(bytes: number): void {
    const n = Number.isFinite(bytes) && bytes > 0 ? Math.ceil(bytes) : 0;
    this.used = Math.max(0, this.used - n);
  }

  get usedBytes(): number {
    return this.used;
  }

  get remainingBytes(): number {
    return Math.max(0, this.maxBytes - this.used);
  }

  reset(): void {
    this.used = 0;
  }
}

export interface SketchWorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  addEventListener(type: 'message' | 'error' | 'messageerror', listener: (event: unknown) => void): void;
  removeEventListener(type: 'message' | 'error' | 'messageerror', listener: (event: unknown) => void): void;
}

export interface SandboxTimerApi {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface SketchSandboxOptions {
  workerFactory: () => SketchWorkerLike;
  nonce?: string;
  /** Inactivity (CPU watchdog) timeout: no worker message within this window terminates the run. */
  timeoutMs?: number;
  /** Absolute wall-clock cap for one run regardless of activity. */
  maxLifetimeMs?: number;
  maxOutputBytes?: number;
  maxMessageBytes?: number;
  timers?: SandboxTimerApi;
  now?: () => number;
  onError?: (error: SandboxLimitError) => void;
}

export interface SketchSandboxStats {
  sent: number;
  received: number;
  outputBytes: number;
  timedOut: boolean;
  startedAtMs: number | null;
}

const defaultSandboxTimers: SandboxTimerApi = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
};

function randomSandboxNonce(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto?.getRandomValues === 'function') globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Host-side supervisor for a sketch worker speaking the sandbox protocol.
 * Enforces a watchdog on unresponsive (infinite-loop) code, a lifetime cap, and
 * output/message budgets. `workerFactory` supplies the actual Worker in the
 * browser and a fake in tests; this module never needs a DOM.
 */
export class SketchSandboxRunner {
  readonly nonce: string;
  private readonly options: SketchSandboxOptions;
  private readonly timers: SandboxTimerApi;
  private readonly now: () => number;
  private worker: SketchWorkerLike | null = null;
  private seq = 0;
  private received = 0;
  private outputBytes = 0;
  private startedAtMs: number | null = null;
  private timeoutHandle: unknown = null;
  private lifetimeHandle: unknown = null;
  private disposed = false;
  private timedOut = false;
  private readonly listeners = new Set<(message: SketchSandboxMessage) => void>();

  constructor(options: SketchSandboxOptions) {
    if (!options || typeof options.workerFactory !== 'function') throw new Error('SketchSandboxRunner requires a workerFactory.');
    this.options = options;
    this.nonce = options.nonce && options.nonce.length >= 16 ? options.nonce : randomSandboxNonce();
    this.timers = options.timers ?? defaultSandboxTimers;
    this.now = options.now ?? (() => Date.now());
  }

  subscribe(listener: (message: SketchSandboxMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Spawn the worker and hand it the source as data (never as executable code). */
  start(source: string, payload: Record<string, unknown> = {}): void {
    if (this.disposed) throw new SandboxLimitError('disposed', 'Sketch sandbox has been disposed.');
    if (this.worker) throw new Error('Sketch sandbox is already running.');
    if (typeof source !== 'string' || source.length === 0 || new TextEncoder().encode(source).byteLength > SKETCH_SANDBOX_MAX_SOURCE_CHARS) {
      throw new SandboxLimitError('message', `Sketch source must be 1-${SKETCH_SANDBOX_MAX_SOURCE_CHARS} UTF-8 bytes.`);
    }
    const worker = this.options.workerFactory();
    this.worker = worker;
    this.startedAtMs = this.now();
    worker.addEventListener('message', this.onMessage);
    worker.addEventListener('error', this.onWorkerError);
    worker.addEventListener('messageerror', this.onWorkerError);
    this.armLifetime();
    this.post('init', { ...payload, source, sourceChars: source.length });
    this.armTimeout();
  }

  sendInput(payload: Record<string, unknown>): void {
    this.post('input', payload);
  }

  resize(width: number, height: number): void {
    this.post('resize', { width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) });
  }

  pause(): void {
    this.post('pause', {});
  }

  resume(): void {
    this.post('resume', {});
  }

  get stats(): SketchSandboxStats {
    return { sent: this.seq, received: this.received, outputBytes: this.outputBytes, timedOut: this.timedOut, startedAtMs: this.startedAtMs };
  }

  /** Tear down the worker and every timer. Safe to call repeatedly. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimers();
    const worker = this.worker;
    this.worker = null;
    if (worker) {
      try {
        worker.postMessage(this.buildMessage('dispose', {}));
      } catch (caught) { reportCaughtError('studio-compiler-runtime', caught); /* worker already gone */ }
      worker.removeEventListener('message', this.onMessage);
      worker.removeEventListener('error', this.onWorkerError);
      worker.removeEventListener('messageerror', this.onWorkerError);
      try {
        worker.terminate();
      } catch (caught) { reportCaughtError('studio-compiler-runtime', caught); /* already terminated */ }
    }
  }

  private buildMessage(kind: SketchSandboxKind, payload: Record<string, unknown>): SketchSandboxMessage {
    return validateSandboxMessage(
      { channel: SKETCH_SANDBOX_CHANNEL, version: SKETCH_SANDBOX_PROTOCOL_VERSION, nonce: this.nonce, kind, seq: this.seq, payload },
      { nonce: this.nonce, maxBytes: this.options.maxMessageBytes ?? SKETCH_SANDBOX_MAX_MESSAGE_BYTES }
    );
  }

  private post(kind: SketchSandboxHostKind, payload: Record<string, unknown>): void {
    if (this.disposed) throw new SandboxLimitError('disposed', 'Sketch sandbox has been disposed.');
    const worker = this.worker;
    if (!worker) throw new Error('Sketch sandbox is not running.');
    this.seq++;
    worker.postMessage(this.buildMessage(kind, payload));
  }

  private onMessage = (event: unknown): void => {
    if (!this.worker || this.disposed) return;
    const data = isPlainRecord(event) && 'data' in event ? (event as { data: unknown }).data : undefined;
    let message: SketchSandboxMessage;
    try {
      message = validateSandboxMessage(data, {
        nonce: this.nonce,
        allowedKinds: SKETCH_SANDBOX_WORKER_KINDS,
        maxBytes: this.options.maxMessageBytes ?? SKETCH_SANDBOX_MAX_MESSAGE_BYTES
      });
    } catch (error) {
      this.fail(error instanceof SandboxLimitError ? error : new SandboxLimitError('message', String(error)));
      return;
    }
    const bytes = sandboxByteLength(message);
    const maxOutput = this.options.maxOutputBytes ?? SKETCH_SANDBOX_DEFAULT_MAX_OUTPUT_BYTES;
    if (this.outputBytes + bytes > maxOutput) {
      this.fail(new SandboxLimitError('memory', `Sketch sandbox output exceeds the ${maxOutput}-byte budget.`));
      return;
    }
    this.outputBytes += bytes;
    this.received++;
    this.armTimeout();
    if (message.kind === 'done') {
      this.clearTimers();
      for (const listener of this.listeners) listener(message);
      return;
    }
    for (const listener of this.listeners) listener(message);
  };

  private onWorkerError = (event: unknown): void => {
    const message = isPlainRecord(event) && typeof event.message === 'string' ? event.message : 'unknown worker error';
    this.fail(new SandboxLimitError('message', `Sketch worker error: ${message.slice(0, 200)}`));
  };

  private armTimeout(): void {
    if (this.timeoutHandle !== null) this.timers.clear(this.timeoutHandle);
    const timeoutMs = this.options.timeoutMs ?? SKETCH_SANDBOX_DEFAULT_TIMEOUT_MS;
    this.timeoutHandle = this.timers.set(() => {
      this.fail(new SandboxLimitError('timeout', `Sketch exceeded the ${timeoutMs} ms execution window and was stopped.`));
    }, Math.max(1, timeoutMs));
  }

  private armLifetime(): void {
    if (this.lifetimeHandle !== null) this.timers.clear(this.lifetimeHandle);
    const lifetimeMs = this.options.maxLifetimeMs ?? SKETCH_SANDBOX_DEFAULT_MAX_LIFETIME_MS;
    this.lifetimeHandle = this.timers.set(() => {
      this.fail(new SandboxLimitError('lifetime', `Sketch exceeded the ${lifetimeMs} ms lifetime cap and was stopped.`));
    }, Math.max(1, lifetimeMs));
  }

  private clearTimers(): void {
    if (this.timeoutHandle !== null) {
      this.timers.clear(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    if (this.lifetimeHandle !== null) {
      this.timers.clear(this.lifetimeHandle);
      this.lifetimeHandle = null;
    }
  }

  private fail(error: SandboxLimitError): void {
    if (this.disposed) return;
    if (error.code === 'timeout' || error.code === 'lifetime') this.timedOut = true;
    this.clearTimers();
    const worker = this.worker;
    this.worker = null;
    if (worker) {
      worker.removeEventListener('message', this.onMessage);
      worker.removeEventListener('error', this.onWorkerError);
      worker.removeEventListener('messageerror', this.onWorkerError);
      try {
        worker.terminate();
      } catch (caught) { reportCaughtError('studio-compiler-runtime', caught); /* already gone */ }
    }
    this.options.onError?.(error);
  }
}

export interface SketchSandboxBootstrapOptions {
  /** Soft heap ceiling checked through performance.memory where the browser exposes it. */
  maxHeapBytes?: number;
  maxMessagesPerSecond?: number;
  maxInputBytes?: number;
}

/**
 * Build the self-contained guard prelude for a sketch Web Worker. It blocks
 * network/storage globals, validates the run nonce and message shape, rate
 * limits input, checks the heap ceiling, and exposes a registration hook for
 * the trusted interpreter. User source is only ever forwarded as data.
 */
export function buildSketchSandboxBootstrapSource(options: SketchSandboxBootstrapOptions = {}): string {
  const maxHeap = Number.isFinite(options.maxHeapBytes) && (options.maxHeapBytes as number) > 0 ? Math.floor(options.maxHeapBytes as number) : 64 * 1024 * 1024;
  const maxRate = Number.isFinite(options.maxMessagesPerSecond) && (options.maxMessagesPerSecond as number) > 0 ? Math.floor(options.maxMessagesPerSecond as number) : 240;
  const maxInput = Number.isFinite(options.maxInputBytes) && (options.maxInputBytes as number) > 0 ? Math.floor(options.maxInputBytes as number) : SKETCH_SANDBOX_MAX_MESSAGE_BYTES;
  return `/* Schemarick sketch sandbox prelude (generated). Runs in an isolated Web Worker. */
(function () {
  'use strict';
  var CHANNEL = ${JSON.stringify(SKETCH_SANDBOX_CHANNEL)};
  var VERSION = ${SKETCH_SANDBOX_PROTOCOL_VERSION};
  var MAX_HEAP = ${maxHeap};
  var MAX_RATE = ${maxRate};
  var MAX_INPUT = ${maxInput};
  var WINDOW_MS = 1000;
  var BLOCKED = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'localStorage', 'sessionStorage', 'cookieStore', 'openDatabase'];
  for (var i = 0; i < BLOCKED.length; i++) {
    (function (name) {
      try {
        Object.defineProperty(self, name, {
          configurable: false,
          enumerable: false,
          get: function () { throw new Error('blocked in sketch sandbox: ' + name); }
        });
      } catch (err) {
        try { self[name] = undefined; } catch (err2) { reportCaughtError('studio-compiler-runtime', err2); /* non-configurable host global */ }
      }
    })(BLOCKED[i]);
  }
  var nonce = null;
  var hits = [];
  function nowMs() { return Date.now(); }
  function post(kind, seq, payload) {
    self.postMessage({ channel: CHANNEL, version: VERSION, nonce: nonce, kind: kind, seq: seq, payload: payload || null });
  }
  function rateOk() {
    var t = nowMs();
    hits = hits.filter(function (h) { return h > t - WINDOW_MS; });
    if (hits.length >= MAX_RATE) return false;
    hits.push(t);
    return true;
  }
  function checkHeap() {
    try {
      if (typeof performance !== 'undefined' && performance.memory && performance.memory.usedJSHeapSize > MAX_HEAP) {
        post('error', 0, { code: 'memory', message: 'Sketch sandbox heap budget exceeded.' });
        self.close();
        return false;
      }
    } catch (err) { reportCaughtError('studio-compiler-runtime', err); /* performance.memory is Chromium-only */ }
    return true;
  }
  self.addEventListener('message', function (event) {
    var msg = event && event.data;
    if (!msg || typeof msg !== 'object' || msg.channel !== CHANNEL || msg.version !== VERSION) return;
    if (msg.kind === 'init') {
      if (typeof msg.nonce !== 'string' || msg.nonce.length < 16 || msg.nonce.length > 128) return;
      nonce = msg.nonce;
      post('ready', 0, { sandboxed: true });
      return;
    }
    if (!nonce || msg.nonce !== nonce) return;
    if (!rateOk()) { post('error', 0, { code: 'rate', message: 'Sketch sandbox input rate limit exceeded.' }); return; }
    if (!checkHeap()) return;
    var size = 0;
    try { size = JSON.stringify(msg).length; } catch (err) { return; }
    if (size > MAX_INPUT) { post('error', 0, { code: 'message', message: 'Sketch sandbox input exceeds the size cap.' }); return; }
    if (msg.kind === 'dispose') { self.close(); return; }
    var runner = self.__schemarickSandboxRunner;
    if (runner && typeof runner.handle === 'function') {
      try {
        runner.handle(msg.kind, msg.payload || {}, msg.seq);
      } catch (err) {
        post('error', msg.seq, { code: 'sketch', message: String((err && err.message) || err).slice(0, 500) });
      }
    }
  });
  self.__schemarickSandbox = Object.freeze({
    post: post,
    registerRunner: function (runner) { self.__schemarickSandboxRunner = runner; },
    checkHeap: checkHeap
  });
})();`;
}

/* ---------------------------------------------------------------------------
 * Compiler diagnostics: exact source positions, severity separation and
 * clickable jump-to-source markers (0601/0603).
 * ------------------------------------------------------------------------- */

export interface SourcePosition {
  /** 1-based line number. */
  line: number;
  /** 1-based UTF-16 column number within the line. */
  column: number;
  /** 1-based display column with tabs expanded. */
  visualColumn: number;
  /** Clamped 0-based character offset into the source. */
  offset: number;
}

/** Convert a character offset into 1-based line/column (CRLF-safe, tab-aware). */
export function offsetToLineColumn(source: string, offset: number, tabSize = 2): SourcePosition {
  const text = typeof source === 'string' ? source : '';
  const raw = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  const off = Math.max(0, Math.min(text.length, raw));
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < off; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  const before = text.slice(lineStart, off);
  const column = before.length + 1;
  const tab = Number.isFinite(tabSize) && tabSize > 0 ? Math.floor(tabSize) : 2;
  let visualColumn = 1;
  for (const ch of before) visualColumn += ch === '\t' ? tab - ((visualColumn - 1) % tab) : 1;
  return { line, column, visualColumn, offset: off };
}

/** Convert 1-based line/column back to a clamped character offset. */
export function lineColumnToOffset(source: string, line: number, column: number): number {
  const text = typeof source === 'string' ? source : '';
  const targetLine = Math.max(1, Math.trunc(Number.isFinite(line) ? line : 1));
  const targetCol = Math.max(1, Math.trunc(Number.isFinite(column) ? column : 1));
  let offset = 0;
  let current = 1;
  while (current < targetLine && offset < text.length) {
    if (text.charCodeAt(offset) === 10) current++;
    offset++;
  }
  return Math.min(text.length, offset + targetCol - 1);
}

export type CompileSeverity = 'ERROR' | 'WARNING' | 'INFO';

export interface CompileDiagnostic {
  file: string | null;
  line: number;
  column: number;
  endColumn: number;
  severity: CompileSeverity;
  message: string;
  raw: string;
  /** Clickable jump-to-source marker (null for global diagnostics without a location). */
  jump: { file: string | null; line: number; column: number } | null;
}

const GCC_LINE_RE = /^(.+?):(\d+)(?::(\d+))?:\s*(fatal error|error|warning|note|info)\s*:\s*(.*)$/;
const ANSI_ESCAPE_RE = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b[@-_]/g;
const MAX_DIAGNOSTIC_MESSAGE = 2000;

function severityFromGccTag(tag: string): CompileSeverity {
  if (tag === 'warning') return 'WARNING';
  if (tag === 'note' || tag === 'info') return 'INFO';
  return 'ERROR';
}

/** Parse gcc/clang/arduino-cli output into structured diagnostics with exact line/column. */
export function parseCompilerDiagnostics(output: unknown, opts: { maxDiagnostics?: number } = {}): CompileDiagnostic[] {
  const text = String(output == null ? '' : output).replace(ANSI_ESCAPE_RE, '');
  const cap = Number.isFinite(opts.maxDiagnostics) && (opts.maxDiagnostics as number) > 0 ? Math.floor(opts.maxDiagnostics as number) : 200;
  const out: CompileDiagnostic[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    if (out.length >= cap) break;
    const line = rawLine.trimEnd();
    if (!line) continue;
    const m = GCC_LINE_RE.exec(line);
    if (m) {
      const file = (m[1] ?? '').trim();
      const lineNo = Math.max(1, parseInt(m[2] ?? '', 10) || 1);
      const colNo = m[3] != null ? Math.max(1, parseInt(m[3], 10) || 1) : 1;
      const severity = severityFromGccTag(m[4] ?? '');
      const message = (m[5] ?? '').trim().slice(0, MAX_DIAGNOSTIC_MESSAGE) || (m[4] ?? '');
      out.push({
        file,
        line: lineNo,
        column: colNo,
        endColumn: colNo + Math.max(1, Math.min(80, message.length)),
        severity,
        message,
        raw: line,
        jump: { file, line: lineNo, column: colNo }
      });
      continue;
    }
    const global = /^(fatal error|error|warning|note|info)\s*:\s*(.*)$/.exec(line);
    if (global) {
      out.push({
        file: null,
        line: 1,
        column: 1,
        endColumn: 1,
        severity: severityFromGccTag(global[1] ?? ''),
        message: (global[2] ?? '').trim().slice(0, MAX_DIAGNOSTIC_MESSAGE) || (global[1] ?? ''),
        raw: line,
        jump: null
      });
    }
  }
  return out;
}

/** Severity-separated diagnostics with clickable jump markers and a one-line summary. */
export class DiagnosticBag {
  private items: CompileDiagnostic[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  add(diag: CompileDiagnostic): boolean {
    if (this.items.length >= Math.max(1, this.maxEntries)) return false;
    this.items.push(diag);
    return true;
  }

  /** Parse raw compiler output and append every recognized diagnostic. */
  addRawOutput(output: unknown): CompileDiagnostic[] {
    const parsed = parseCompilerDiagnostics(output);
    const accepted: CompileDiagnostic[] = [];
    for (const d of parsed) if (this.add(d)) accepted.push(d);
    return accepted;
  }

  all(): CompileDiagnostic[] { return this.items.slice(); }
  bySeverity(severity: CompileSeverity): CompileDiagnostic[] { return this.items.filter((d) => d.severity === severity); }
  counts(): { errors: number; warnings: number; infos: number } {
    return {
      errors: this.bySeverity('ERROR').length,
      warnings: this.bySeverity('WARNING').length,
      infos: this.bySeverity('INFO').length
    };
  }

  /** Clickable markers in source order, e.g. `{file, line, column, label:"file:12:5"}`. */
  jumpMarkers(): Array<{ file: string | null; line: number; column: number; severity: CompileSeverity; label: string }> {
    return this.items
      .filter((d): d is CompileDiagnostic & { jump: NonNullable<CompileDiagnostic['jump']> } => d.jump !== null)
      .map((d) => ({
        file: d.jump.file,
        line: d.jump.line,
        column: d.jump.column,
        severity: d.severity,
        label: `${d.jump.file ?? '<sketch>'}:${d.jump.line}:${d.jump.column}`
      }))
      .sort((a, b) => a.line - b.line || a.column - b.column);
  }

  summary(): string {
    const c = this.counts();
    return `${c.errors} error${c.errors === 1 ? '' : 's'}, ${c.warnings} warning${c.warnings === 1 ? '' : 's'}, ${c.infos} note${c.infos === 1 ? '' : 's'}`;
  }

  clear(): void { this.items = []; }
}

/* ---------------------------------------------------------------------------
 * Compile / execution phase timeouts (0602).
 * ------------------------------------------------------------------------- */

export type SketchPhase = 'compile' | 'execute';

export const DEFAULT_PHASE_TIMEOUTS: Readonly<Record<SketchPhase, number>> = Object.freeze({ compile: 10_000, execute: 4_000 });

export class PhaseTimeoutError extends SchemarickError {
  readonly phase: SketchPhase;
  readonly limitMs: number;

  constructor(phase: SketchPhase, limitMs: number) {
    super('PHASE_TIMEOUT', `${phase} exceeded its ${limitMs} ms time limit.`, { recoverable: true, context: { phase, limitMs } });
    this.name = 'PhaseTimeoutError';
    this.phase = phase;
    this.limitMs = limitMs;
  }
}

/** Tracks one compile/execute phase at a time so a runaway phase cannot lock the editor. */
export class TimeoutBudget {
  private active: { phase: SketchPhase; startedAtMs: number; limitMs: number } | null = null;
  private readonly limits: Record<SketchPhase, number>;

  constructor(limits: Partial<Record<SketchPhase, number>> = {}) {
    const pick = (phase: SketchPhase) => {
      const v = limits[phase];
      return Number.isFinite(v) && (v as number) > 0 ? Math.floor(v as number) : DEFAULT_PHASE_TIMEOUTS[phase];
    };
    this.limits = { compile: pick('compile'), execute: pick('execute') };
  }

  begin(phase: SketchPhase, nowMs = 0): void {
    if (this.active) throw new Error(`Phase "${this.active.phase}" is still active; end it before starting "${phase}".`);
    this.active = { phase, startedAtMs: nowMs, limitMs: this.limits[phase] };
  }

  check(nowMs = 0): { phase: SketchPhase; elapsedMs: number; remainingMs: number; expired: boolean } | null {
    if (!this.active) return null;
    const elapsedMs = Math.max(0, nowMs - this.active.startedAtMs);
    const remainingMs = Math.max(0, this.active.limitMs - elapsedMs);
    return { phase: this.active.phase, elapsedMs, remainingMs, expired: remainingMs <= 0 };
  }

  /** End the active phase and return its elapsed time; throws if it overran its limit. */
  end(nowMs = 0): { phase: SketchPhase; elapsedMs: number } {
    if (!this.active) throw new Error('No active phase to end.');
    const { phase, startedAtMs, limitMs } = this.active;
    this.active = null;
    const elapsedMs = Math.max(0, nowMs - startedAtMs);
    if (elapsedMs > limitMs) throw new PhaseTimeoutError(phase, limitMs);
    return { phase, elapsedMs };
  }

  get activePhase(): SketchPhase | null { return this.active ? this.active.phase : null; }
  limitFor(phase: SketchPhase): number { return this.limits[phase]; }
}

/**
 * Run a task under a hard wall-clock timer. Async work is rejected as soon as the
 * timer fires; synchronous work cannot be preempted in the main thread, so it is
 * measured after completion (the worker sandbox is the hard backstop for that).
 */
export function runWithTimeout<T>(
  task: () => Promise<T> | T,
  limitMs: number,
  opts: { phase?: SketchPhase; timers?: SandboxTimerApi } = {}
): Promise<T> {
  const phase = opts.phase ?? 'execute';
  const limit = Number.isFinite(limitMs) && limitMs > 0 ? Math.floor(limitMs) : DEFAULT_PHASE_TIMEOUTS[phase];
  const timers = opts.timers ?? defaultSandboxTimers;
  const startedAt = Date.now();
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const handle = timers.set(() => {
      if (settled) return;
      settled = true;
      reject(new PhaseTimeoutError(phase, limit));
    }, limit);
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      timers.clear(handle);
      fn();
    };
    let result: Promise<T>;
    try {
      result = Promise.resolve(task());
    } catch (error) {
      finish(() => reject(error));
      return;
    }
    void result.then(
      (value) => finish(() => {
        const elapsed = Date.now() - startedAt;
        if (elapsed > limit) reject(new PhaseTimeoutError(phase, limit));
        else resolve(value);
      }),
      (error) => finish(() => reject(error))
    );
  });
}

/* ---------------------------------------------------------------------------
 * Worker isolation with cancel-on-recompile (0630).
 * ------------------------------------------------------------------------- */

export interface CompileJob {
  generation: number;
  startedAtMs: number;
  sourceChars: number;
}

export interface CompileJobOutcome {
  generation: number;
  ok: boolean;
  output: string;
}

/** Generation-tokened supervisor: starting a new compile cancels and discards the old one. */
export class CompileWorkerSupervisor {
  private nextGeneration = 1;
  private current: CompileJob | null = null;
  private cancelHandlers = new Set<(job: CompileJob) => void>();

  start(source: string, nowMs = 0): CompileJob {
    if (this.current) this.cancel();
    const job: CompileJob = { generation: this.nextGeneration++, startedAtMs: nowMs, sourceChars: String(source ?? '').length };
    this.current = job;
    return job;
  }

  /** Register a handler that terminates the backing worker for a cancelled job. */
  onCancel(handler: (job: CompileJob) => void): () => void {
    this.cancelHandlers.add(handler);
    return () => this.cancelHandlers.delete(handler);
  }

  cancel(): boolean {
    const job = this.current;
    if (!job) return false;
    this.current = null;
    for (const handler of this.cancelHandlers) {
      try { handler(job); } catch (caught) { reportCaughtError('studio-compiler-runtime', caught); /* cancellation handlers must not break recompiles */ }
    }
    return true;
  }

  /** Accept a result only when it belongs to the current generation (stale results are dropped). */
  complete(generation: number, outcome: Omit<CompileJobOutcome, 'generation'>): CompileJobOutcome | null {
    if (!this.current || this.current.generation !== generation) return null;
    this.current = null;
    return { generation, ...outcome };
  }

  get active(): CompileJob | null { return this.current; }
  get generation(): number { return this.nextGeneration - 1; }
}

/* ---------------------------------------------------------------------------
 * Deterministic build targets, flags & memory estimates (0628/0629).
 * ------------------------------------------------------------------------- */

export interface BoardBuildTarget {
  id: string;
  name: string;
  mcu: string;
  fCpuHz: number;
  flashBytes: number;
  sramBytes: number;
  adcBits: number;
  logicVolts: number;
  arch: 'avr' | 'esp32' | 'esp8266' | 'rp2040' | 'stm32';
}

export const BOARD_BUILD_TARGETS: Readonly<Record<string, BoardBuildTarget>> = Object.freeze({
  uno: { id: 'uno', name: 'Arduino Uno R3', mcu: 'ATmega328P', fCpuHz: 16_000_000, flashBytes: 32_256, sramBytes: 2_048, adcBits: 10, logicVolts: 5, arch: 'avr' },
  nano: { id: 'nano', name: 'Arduino Nano', mcu: 'ATmega328P', fCpuHz: 16_000_000, flashBytes: 30_720, sramBytes: 2_048, adcBits: 10, logicVolts: 5, arch: 'avr' },
  mega: { id: 'mega', name: 'Arduino Mega 2560', mcu: 'ATmega2560', fCpuHz: 16_000_000, flashBytes: 253_952, sramBytes: 8_192, adcBits: 10, logicVolts: 5, arch: 'avr' },
  esp32: { id: 'esp32', name: 'ESP32 DevKit', mcu: 'ESP32', fCpuHz: 240_000_000, flashBytes: 4_194_304, sramBytes: 327_680, adcBits: 12, logicVolts: 3.3, arch: 'esp32' },
  esp8266: { id: 'esp8266', name: 'ESP8266 NodeMCU', mcu: 'ESP8266', fCpuHz: 80_000_000, flashBytes: 4_194_304, sramBytes: 81_920, adcBits: 10, logicVolts: 3.3, arch: 'esp8266' },
  rp2040: { id: 'rp2040', name: 'Raspberry Pi Pico', mcu: 'RP2040', fCpuHz: 133_000_000, flashBytes: 2_097_152, sramBytes: 270_336, adcBits: 12, logicVolts: 3.3, arch: 'rp2040' },
  stm32: { id: 'stm32', name: 'STM32 Blue Pill', mcu: 'STM32F103C8', fCpuHz: 72_000_000, flashBytes: 65_536, sramBytes: 20_480, adcBits: 12, logicVolts: 3.3, arch: 'stm32' }
});

const ARCH_DEFINES: Record<BoardBuildTarget['arch'], string[]> = {
  avr: ['ARDUINO_ARCH_AVR'],
  esp32: ['ARDUINO_ARCH_ESP32', 'ESP32'],
  esp8266: ['ARDUINO_ARCH_ESP8266', 'ESP8266'],
  rp2040: ['ARDUINO_ARCH_RP2040', 'PICO_RP2040'],
  stm32: ['ARDUINO_ARCH_STM32', 'STM32F1']
};

/** Resolve a board id to its build target, defaulting to the Uno when unknown. */
function resolveBoardTarget(boardId: string): BoardBuildTarget {
  const target = BOARD_BUILD_TARGETS[String(boardId || '').trim()] ?? BOARD_BUILD_TARGETS.uno;
  if (target === undefined) throw new Error(`Unknown board build target: ${boardId}`);
  return target;
}

/** Deterministic, sorted compiler defines for a target board (clock, ADC, flash/RAM). */
export function buildFlagsForBoard(boardId: string): string[] {
  const target = resolveBoardTarget(boardId);
  const flags = [
    `-DF_CPU=${target.fCpuHz}L`,
    `-DARDUINO=${target.arch === 'avr' ? '10819' : '10813'}`,
    `-DARDUINO_${target.mcu.replace(/[^A-Za-z0-9]/g, '_')}`,
    `-DADC_BITS=${target.adcBits}`,
    `-DLOGIC_VOLTAGE_MV=${Math.round(target.logicVolts * 1000)}`,
    `-DFLASH_BYTES=${target.flashBytes}`,
    `-DSRAM_BYTES=${target.sramBytes}`,
    ...ARCH_DEFINES[target.arch].map((d) => `-D${d}`)
  ];
  return Array.from(new Set(flags)).sort();
}

/** Canonical one-line build flag string (sorted + de-duplicated, stable across runs). */
export function serializeBuildFlags(flags: string[]): string {
  return Array.from(new Set((flags || []).map((f) => String(f).trim()).filter(Boolean))).sort().join(' ');
}

export interface MemoryEstimate {
  boardId: string;
  flashBytes: number;
  flashLimit: number;
  flashPct: number;
  sramBytes: number;
  sramLimit: number;
  sramPct: number;
  warnings: Array<{ level: 'warning' | 'error'; resource: 'flash' | 'sram'; message: string }>;
}

/** Threshold warnings: >85% is a warning, >95% is an error. */
export function memoryUsageWarnings(pct: number, resource: 'flash' | 'sram' = 'flash'): Array<{ level: 'warning' | 'error'; resource: 'flash' | 'sram'; message: string }> {
  const p = Number.isFinite(pct) ? pct : 0;
  if (p > 95) return [{ level: 'error', resource, message: `${resource.toUpperCase()} usage at ${p.toFixed(1)}% exceeds 95% of the target - the sketch may not fit.` }];
  if (p > 85) return [{ level: 'warning', resource, message: `${resource.toUpperCase()} usage at ${p.toFixed(1)}% exceeds 85% of the target - close to the limit.` }];
  return [];
}

/** Board-aware SRAM/Flash estimate with 85% / 95% threshold warnings. */
export function estimateSketchMemoryForBoard(source: unknown, boardId = 'uno'): MemoryEstimate {
  const target = resolveBoardTarget(boardId);
  const text = String(source == null ? '' : source);
  const strings = text.match(/"(?:\\.|[^"\\])*"/g) || [];
  const strBytes = strings.reduce((sum, s) => sum + Math.max(0, s.length - 2) + 1, 0);
  const arraySizes = text.match(/\[\s*(\d+)\s*\]/g) || [];
  const arrBytes = arraySizes.reduce((sum, m) => sum + (parseInt(m.replace(/\D/g, ''), 10) || 0), 0);
  const codeLines = text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('//')).length;
  const flashBytes = Math.min(target.flashBytes, 512 + codeLines * 26 + strBytes);
  const sramBytes = Math.min(target.sramBytes, 128 + arrBytes + Math.round(strBytes * 0.6));
  const flashPct = Math.round((flashBytes / target.flashBytes) * 1000) / 10;
  const sramPct = Math.round((sramBytes / target.sramBytes) * 1000) / 10;
  return {
    boardId: target.id,
    flashBytes,
    flashLimit: target.flashBytes,
    flashPct,
    sramBytes,
    sramLimit: target.sramBytes,
    sramPct,
    warnings: [...memoryUsageWarnings(flashPct, 'flash'), ...memoryUsageWarnings(sramPct, 'sram')]
  };
}

/* ---------------------------------------------------------------------------
 * Fuzz-safe sketch analysis (0643): never throws on malformed C++/INO.
 * ------------------------------------------------------------------------- */

export interface SketchAnalysis {
  lineCount: number;
  balanced: boolean;
  maxDepth: number;
  unmatched: Array<{ char: string; offset: number; line: number; column: number }>;
  diagnostics: CompileDiagnostic[];
}

const MAX_ANALYZED_CHARS = 512 * 1024;

/** Structural C++/INO analysis that tolerates arbitrary malformed input. */
export function analyzeSketchSource(source: unknown): SketchAnalysis {
  const text = String(source == null ? '' : source).slice(0, MAX_ANALYZED_CHARS);
  const diagnostics: CompileDiagnostic[] = [];
  const unmatched: SketchAnalysis['unmatched'] = [];
  const stack: Array<{ char: string; offset: number }> = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let depth = 0;
  let maxDepth = 0;
  let state: 'code' | 'line-comment' | 'block-comment' | 'string' | 'char' = 'code';
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (state === 'line-comment') {
      if (ch === '\n') state = 'code';
      continue;
    }
    if (state === 'block-comment') {
      if (ch === '*' && next === '/') { state = 'code'; i++; }
      continue;
    }
    if (state === 'string' || state === 'char') {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if ((state === 'string' && ch === '"') || (state === 'char' && ch === "'")) state = 'code';
      continue;
    }
    if (ch === '/' && next === '/') { state = 'line-comment'; i++; continue; }
    if (ch === '/' && next === '*') { state = 'block-comment'; i++; continue; }
    if (ch === '"') { state = 'string'; continue; }
    if (ch === "'") { state = 'char'; continue; }
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push({ char: ch, offset: i });
      depth++;
      if (depth > maxDepth) maxDepth = depth;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      const expected = pairs[ch];
      const top = stack[stack.length - 1];
      if (!top || top.char !== expected) {
        const pos = offsetToLineColumn(text, i);
        unmatched.push({ char: ch, offset: i, line: pos.line, column: pos.column });
        diagnostics.push({ file: null, line: pos.line, column: pos.column, endColumn: pos.column + 1, severity: 'ERROR', message: `Unmatched '${ch}'.`, raw: ch, jump: { file: null, line: pos.line, column: pos.column } });
      } else {
        stack.pop();
        depth = Math.max(0, depth - 1);
      }
    }
  }
  for (const entry of stack) {
    const pos = offsetToLineColumn(text, entry.offset);
    unmatched.push({ char: entry.char, offset: entry.offset, line: pos.line, column: pos.column });
    diagnostics.push({ file: null, line: pos.line, column: pos.column, endColumn: pos.column + 1, severity: 'ERROR', message: `Unclosed '${entry.char}'.`, raw: entry.char, jump: { file: null, line: pos.line, column: pos.column } });
  }
  if (state === 'block-comment' || state === 'string' || state === 'char') {
    const pos = offsetToLineColumn(text, text.length);
    diagnostics.push({ file: null, line: pos.line, column: pos.column, endColumn: pos.column + 1, severity: 'WARNING', message: `Unterminated ${state.replace('-', ' ')}.`, raw: '', jump: { file: null, line: pos.line, column: pos.column } });
  }
  return {
    lineCount: text.split(/\r\n|\r|\n/).length,
    balanced: stack.length === 0 && unmatched.length === 0,
    maxDepth,
    unmatched,
    diagnostics
  };
}
