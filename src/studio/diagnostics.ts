/* Structured client logger, PII/path redactor, global error deduplicator, and
 * one-click diagnostic bundle builder (strict TypeScript, zero deps).
 */
import { LEVEL_BY_CATEGORY, reportCaughtError, setCaughtErrorSink } from './error-reporting.ts';
import type { CircuitInstance, CircuitWire } from '../types/schemarick.d.ts';
import { isFeatureKilled } from './observability-kill-switch.ts';
import { setSimCoreLogSink } from '../wasm/sim-core-loader.ts';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';

export interface LogEntry {
  ts: string;
  level: LogLevel;
  module: string;
  message: string;
  count?: number;
}

export interface DiagnosticBundle {
  timestamp: string;
  userAgent: string;
  online: boolean;
  viewport: { width: number; height: number; dpr: number };
  serviceWorker: string;
  wasmSupported: boolean;
  context: DiagnosticContext;
  circuit: { parts: number; wires: number; slugs: string[] };
  recentErrors: string[];
  recentLogs: LogEntry[];
  latency: Record<string, LatencySummary>;
}

const MAX_LOG_RING = 200;
const logRing: LogEntry[] = [];
let maxLogRing = MAX_LOG_RING;
let globalHandlersInstalled = false;

/** Redact local filesystem paths, bearer tokens, and email-like strings before exporting logs. */
export function redactSensitiveText(input: string): string {
  return String(input || '')
    .replace(/[A-Za-z]:\\(?:Users|home)\\[^\\/\s]+/g, '<USER_DIR>')
    .replace(/\/(?:Users|home)\/[^/\s]+/g, '<USER_DIR>')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer <REDACTED>')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<EMAIL>');
}

export function logEvent(level: LogLevel, module: string, message: string, atMs: number = Date.now()): void {
  const cleanMsg = redactSensitiveText(message).slice(0, 1000);
  const ts = new Date(atMs).toISOString();
  const last = logRing[logRing.length - 1];
  if (last && last.level === level && last.module === module && last.message === cleanMsg) {
    last.count = (last.count ?? 1) + 1;
    last.ts = ts;
    return;
  }
  logRing.push({
    ts,
    level,
    module,
    message: cleanMsg
  });
  if (logRing.length > maxLogRing) {
    logRing.splice(0, logRing.length - maxLogRing);
  }
}

// Route WASM loader messages into the same ring without src/wasm importing src/studio.
setSimCoreLogSink((level, module, message) => logEvent(level, module, message));

export function getRecentLogs(limit = 50): LogEntry[] {
  return logRing.slice(-Math.max(1, limit)).map((e) => ({ ...e }));
}

export function clearLogs(): void {
  logRing.length = 0;
}

/** Configure how many log entries stay in the in-memory ring (logs only, not autosaves/captures). */
export function setLogRetention(maxEntries: number): void {
  maxLogRing = Number.isFinite(maxEntries) ? Math.min(1000, Math.max(10, Math.floor(maxEntries))) : MAX_LOG_RING;
  if (logRing.length > maxLogRing) logRing.splice(0, logRing.length - maxLogRing);
}

export function getLogRetention(): number {
  return maxLogRing;
}

/** Current ring occupancy (entries kept vs configured capacity). */
export function getLogRingStats(): { entries: number; capacity: number } {
  return { entries: logRing.length, capacity: maxLogRing };
}

/** Drop log entries older than maxAgeDays (null keeps all). Returns the removed count. */
export function pruneLogs(maxAgeDays: number | null, nowMs: number = Date.now()): number {
  if (maxAgeDays === null) return 0;
  const cutoff = nowMs - maxAgeDays * 24 * 60 * 60 * 1000;
  let removed = 0;
  while (logRing.length > 0) {
    const oldest = logRing[0];
    if (!oldest) break;
    const ts = Date.parse(oldest.ts);
    if (!Number.isFinite(ts) || ts >= cutoff) break;
    logRing.shift();
    removed++;
  }
  return removed;
}

/** Install global window.onerror and unhandledrejection listeners once (idempotent). */
export function installGlobalErrorHandlers(): void {
  if (globalHandlersInstalled || typeof window === 'undefined') return;
  globalHandlersInstalled = true;
  window.addEventListener('error', (event) => {
    reportError('ERROR', 'window.error', event.message || 'Unhandled runtime error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason || 'Unhandled promise rejection');
    reportError('ERROR', 'promise.rejection', reason);
  });
}

export function buildDiagnosticBundle(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  recentErrors: string[] = []
): DiagnosticBundle {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const win = typeof window !== 'undefined' ? window : null;
  const swState = nav && 'serviceWorker' in nav
    ? (nav.serviceWorker.controller ? 'active' : 'uncontrolled')
    : 'unsupported';

  return {
    timestamp: new Date().toISOString(),
    userAgent: nav?.userAgent || 'node',
    online: nav ? nav.onLine : true,
    viewport: {
      width: win?.innerWidth || 0,
      height: win?.innerHeight || 0,
      dpr: win?.devicePixelRatio || 1
    },
    serviceWorker: swState,
    wasmSupported: typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function',
    context: getDiagnosticContext(),
    circuit: {
      parts: instances.length,
      wires: wires.length,
      slugs: Array.from(new Set(instances.map((i) => i.slug))).sort()
    },
    recentErrors: recentErrors.slice(-20).map(redactSensitiveText),
    recentLogs: getRecentLogs(50),
    latency: getLatencySnapshot()
  };
}

/* ------------------------------------------------------------------ *
 * Session & build context (hardening 0957)
 * ------------------------------------------------------------------ */

export type WasmMode = 'wasm' | 'js-fallback' | 'unknown';

export interface DiagnosticConfig {
  appVersion?: string;
  gitCommit?: string;
  wasmMode?: WasmMode;
}

export interface DiagnosticContext {
  sessionId: string;
  appVersion: string;
  gitCommit: string;
  browser: string;
  os: string;
  wasmMode: WasmMode;
  timestamp: string;
}

function readBuildEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    const value = env ? env[key] : undefined;
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}

const buildConfig: Required<DiagnosticConfig> = {
  appVersion: readBuildEnv('VITE_APP_VERSION') || 'dev',
  gitCommit: readBuildEnv('VITE_GIT_COMMIT') || 'unknown',
  wasmMode: 'unknown'
};

function newSessionId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c && typeof c.randomUUID === 'function') {
    try {
      return c.randomUUID();
    } catch (caught) { reportCaughtError('studio-diagnostics', caught); /* non-secure contexts can throw; fall back to a random suffix */ }
  }
  return `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

let sessionId = newSessionId();

/** Inject release metadata (version, commit, WASM mode) without a build-system dependency. */
export function configureDiagnostics(config: DiagnosticConfig): void {
  if (typeof config.appVersion === 'string' && config.appVersion.trim()) {
    buildConfig.appVersion = config.appVersion.trim().slice(0, 64);
  }
  if (typeof config.gitCommit === 'string' && config.gitCommit.trim()) {
    buildConfig.gitCommit = config.gitCommit.trim().slice(0, 64);
  }
  if (config.wasmMode === 'wasm' || config.wasmMode === 'js-fallback' || config.wasmMode === 'unknown') {
    buildConfig.wasmMode = config.wasmMode;
  }
}

export function getDiagnosticConfig(): Required<DiagnosticConfig> {
  return { ...buildConfig };
}

export function getSessionId(): string {
  return sessionId;
}

/** Start a fresh correlation ID, e.g. when a new project is opened. */
export function rotateSessionId(): string {
  sessionId = newSessionId();
  return sessionId;
}

export function detectBrowser(userAgent: string): string {
  const ua = String(userAgent || '');
  if (!ua) return 'Unknown';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\//.test(ua)) return 'Opera';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Chrome\//.test(ua) || /CriOS\//.test(ua)) return 'Chromium';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Other';
}

export function detectOs(userAgent: string): string {
  const ua = String(userAgent || '');
  if (!ua) return 'Unknown';
  if (/Windows NT/.test(ua)) return 'Windows';
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS/iPadOS';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}

/** Correlation ID, app version, commit, browser/OS and WASM mode for every crash report. */
export function getDiagnosticContext(): DiagnosticContext {
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return {
    sessionId,
    appVersion: buildConfig.appVersion,
    gitCommit: buildConfig.gitCommit,
    browser: detectBrowser(userAgent),
    os: detectOs(userAgent),
    wasmMode: buildConfig.wasmMode,
    timestamp: new Date().toISOString()
  };
}

/* ------------------------------------------------------------------ *
 * Consent-gated error tracking (hardening 0954) & payload allowlist (0955)
 * ------------------------------------------------------------------ */

export type TelemetryConsent = 'granted' | 'denied';

export interface TelemetryPayload {
  event: string;
  timestamp: string;
  sessionId: string;
  appVersion: string;
  gitCommit: string;
  browser: string;
  os: string;
  wasmMode: WasmMode;
  level?: LogLevel;
  module?: string;
  message?: string;
  metrics?: Record<string, number>;
}

export type ErrorTrackingSink = (payload: TelemetryPayload) => void;

let telemetryConsent: TelemetryConsent = 'denied';
let errorTrackingSink: ErrorTrackingSink | null = null;

/** Telemetry is opt-in: the default is always denied until the user explicitly grants it. */
export function setTelemetryConsent(consent: TelemetryConsent): void {
  telemetryConsent = consent === 'granted' ? 'granted' : 'denied';
}

export function getTelemetryConsent(): TelemetryConsent {
  return telemetryConsent;
}

/** Register a transport (Sentry/OTel adapter, or any privacy-reviewed sink); null disables it. */
export function setErrorTrackingSink(sink: ErrorTrackingSink | null): void {
  errorTrackingSink = typeof sink === 'function' ? sink : null;
}

let connectivityProbe: (() => boolean) | null = null;

/**
 * Install a host-provided connectivity probe (optional). Passing null restores
 * the default `navigator.onLine` check. A throwing probe counts as offline.
 */
export function setConnectivityProbe(probe: (() => boolean) | null): void {
  connectivityProbe = typeof probe === 'function' ? probe : null;
}

let telemetryCategoryGate: ((category: string) => boolean) | null = null;

/**
 * Install the telemetry settings gate (optional). It decides whether a category
 * (e.g. `crash_reports`) is enabled by the user's preferences. A throwing gate
 * denies, and no gate means "category not restricted".
 */
export function setTelemetryCategoryGate(gate: ((category: string) => boolean) | null): void {
  telemetryCategoryGate = typeof gate === 'function' ? gate : null;
}

function isTelemetryCategoryAllowed(category: string): boolean {
  if (!telemetryCategoryGate) return true;
  try {
    return telemetryCategoryGate(category) === true;
  } catch {
    return false;
  }
}

export function isOnline(): boolean {
  if (connectivityProbe) {
    try {
      return connectivityProbe();
    } catch {
      return false;
    }
  }
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/**
 * Error tracking only runs with explicit consent, a registered sink, a live
 * connection, and the kill switch not disabling it.
 */
export function isErrorTrackingActive(): boolean {
  return telemetryConsent === 'granted' && errorTrackingSink !== null && isOnline() && !isFeatureKilled('telemetry.error-tracking');
}

const FORBIDDEN_TELEMETRY_KEYS = new Set([
  'schematic', 'pcb', 'layout', 'net', 'nets', 'netname', 'netnames', 'netlist',
  'mpn', 'mpns', 'partnumber', 'manufacturerpartnumber', 'bom', 'source', 'sourcecode',
  'code', 'files', 'file', 'slug', 'slugs', 'project', 'projectjson', 'wires',
  'instances', 'footprint', 'gerber', 'excellon'
]);

function normalizeTelemetryKey(key: string): string {
  return String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Recursively drop proprietary design fields and redact secrets from a telemetry object. */
export function scrubTelemetryPayload<T>(payload: T): T {
  if (Array.isArray(payload)) {
    return payload.slice(0, 50).map((entry) => scrubTelemetryPayload(entry)) as unknown as T;
  }
  if (payload && typeof payload === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      if (FORBIDDEN_TELEMETRY_KEYS.has(normalizeTelemetryKey(key))) continue;
      clean[key] = scrubTelemetryPayload(value);
    }
    return clean as T;
  }
  if (typeof payload === 'string') return redactSensitiveText(payload).slice(0, 1000) as unknown as T;
  if (typeof payload === 'number') return (Number.isFinite(payload) ? payload : 0) as unknown as T;
  return payload;
}

/** The only sanctioned telemetry constructor: environment metadata, never design content. */
export function buildTelemetryPayload(
  event: string,
  fields: { level?: LogLevel; module?: string; message?: string; metrics?: Record<string, number> } = {}
): TelemetryPayload {
  const context = getDiagnosticContext();
  const metrics: Record<string, number> = {};
  for (const [key, value] of Object.entries(fields.metrics || {})) {
    if (Number.isFinite(value)) metrics[normalizeTelemetryKey(key).slice(0, 48)] = value;
  }
  const payload: TelemetryPayload = {
    event: String(event || 'event').replace(/[^\w.:-]/g, '_').slice(0, 64),
    timestamp: context.timestamp,
    sessionId: context.sessionId,
    appVersion: context.appVersion,
    gitCommit: context.gitCommit,
    browser: context.browser,
    os: context.os,
    wasmMode: context.wasmMode
  };
  if (fields.level) payload.level = fields.level;
  if (fields.module) payload.module = redactSensitiveText(fields.module).slice(0, 64);
  if (fields.message) payload.message = redactSensitiveText(fields.message).slice(0, 500);
  if (Object.keys(metrics).length) payload.metrics = metrics;
  return payload;
}

/** Forward a sanitized payload to the registered sink; returns false when disabled. */
export function forwardTelemetry(payload: TelemetryPayload): boolean {
  if (!isErrorTrackingActive() || !errorTrackingSink) return false;
  try {
    errorTrackingSink(scrubTelemetryPayload(payload));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Anomaly detection (hardening 0960)
 * ------------------------------------------------------------------ */

export type AnomalyCategory = 'quota_exceeded' | 'wasm_trap' | 'webgl_context_lost';

export interface AnomalyConfig {
  threshold: number;
  windowMs: number;
}

export interface AnomalyAlert {
  category: AnomalyCategory;
  count: number;
  threshold: number;
  windowMs: number;
  firstTs: string;
  lastTs: string;
}

const DEFAULT_ANOMALY_CONFIG: Record<AnomalyCategory, AnomalyConfig> = {
  quota_exceeded: { threshold: 5, windowMs: 60000 },
  wasm_trap: { threshold: 3, windowMs: 60000 },
  webgl_context_lost: { threshold: 3, windowMs: 60000 }
};

export function classifyAnomaly(message: string): AnomalyCategory | null {
  const text = String(message || '');
  if (/QuotaExceededError|storage quota|quota exceeded/i.test(text)) return 'quota_exceeded';
  if (/CONTEXT_LOST_WEBGL|WebGL context lost|context lost/i.test(text)) return 'webgl_context_lost';
  if (/RuntimeError|unreachable|memory access out of bounds|WASM trap|wasm trap/i.test(text)) return 'wasm_trap';
  return null;
}

export class AnomalyDetector {
  private events = new Map<AnomalyCategory, number[]>();
  private alerted = new Set<AnomalyCategory>();
  private listeners = new Set<(alert: AnomalyAlert) => void>();
  private config: Record<AnomalyCategory, AnomalyConfig>;

  constructor(config: Partial<Record<AnomalyCategory, AnomalyConfig>> = {}) {
    const base = DEFAULT_ANOMALY_CONFIG;
    this.config = {
      quota_exceeded: { ...base.quota_exceeded, ...(config.quota_exceeded || {}) },
      wasm_trap: { ...base.wasm_trap, ...(config.wasm_trap || {}) },
      webgl_context_lost: { ...base.webgl_context_lost, ...(config.webgl_context_lost || {}) }
    };
  }

  onAlert(listener: (alert: AnomalyAlert) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  record(category: AnomalyCategory, nowMs: number = Date.now()): AnomalyAlert | null {
    const cfg = this.config[category];
    const list = this.events.get(category) || [];
    list.push(nowMs);
    const cutoff = nowMs - cfg.windowMs;
    while (list.length > 0 && (list[0] ?? Number.POSITIVE_INFINITY) < cutoff) list.shift();
    const capped = list.slice(-1000);
    this.events.set(category, capped);
    if (capped.length < cfg.threshold) {
      this.alerted.delete(category);
      return null;
    }
    if (this.alerted.has(category)) return null;
    this.alerted.add(category);
    const alert: AnomalyAlert = {
      category,
      count: capped.length,
      threshold: cfg.threshold,
      windowMs: cfg.windowMs,
      firstTs: new Date(capped[0] ?? nowMs).toISOString(),
      lastTs: new Date(nowMs).toISOString()
    };
    for (const listener of this.listeners) {
      try {
        listener(alert);
      } catch (caught) { reportCaughtError('studio-diagnostics', caught); /* subscriber faults must not break diagnostics */ }
    }
    return alert;
  }

  snapshot(): Record<AnomalyCategory, number> {
    return {
      quota_exceeded: (this.events.get('quota_exceeded') || []).length,
      wasm_trap: (this.events.get('wasm_trap') || []).length,
      webgl_context_lost: (this.events.get('webgl_context_lost') || []).length
    };
  }

  reset(): void {
    this.events.clear();
    this.alerted.clear();
  }
}

export const anomalyDetector = new AnomalyDetector();

export function recordAnomaly(category: AnomalyCategory): AnomalyAlert | null {
  return anomalyDetector.record(category);
}

/** Log locally, feed anomaly detection, and forward only when consented + online + category allowed. */
export function reportError(level: LogLevel, module: string, error: unknown, metrics: Record<string, number> = {}): void {
  const message = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  logEvent(level, module, message);
  const category = classifyAnomaly(message);
  if (category) anomalyDetector.record(category);
  if ((level === 'ERROR' || level === 'FATAL') && isTelemetryCategoryAllowed('crash_reports')) {
    forwardTelemetry(buildTelemetryPayload('error', { level, module, message, metrics }));
  }
}

/* ------------------------------------------------------------------ *
 * Latency percentiles (hardening 0959)
 * ------------------------------------------------------------------ */

export interface LatencySummary {
  count: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

export const LATENCY_OPERATIONS = [
  'project.load',
  'project.save',
  'drc',
  'erc',
  'autoroute',
  'simulation.step',
  'gerber.export'
] as const;

export type LatencyOperation = typeof LATENCY_OPERATIONS[number];

/** Nearest-rank percentile over an already-sorted sample array. */
export function percentile(sortedSamples: number[], p: number): number {
  if (!sortedSamples.length) return 0;
  const rank = Math.ceil((Math.min(100, Math.max(0, p)) / 100) * sortedSamples.length);
  return sortedSamples[Math.min(sortedSamples.length - 1, Math.max(0, rank - 1))] ?? 0;
}

export class LatencyTracker {
  private samples = new Map<string, number[]>();
  private maxPerOperation: number;

  constructor(maxPerOperation = 512) {
    this.maxPerOperation = Number.isFinite(maxPerOperation) ? Math.max(16, Math.floor(maxPerOperation)) : 512;
  }

  record(operation: string, ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    const key = String(operation || 'unknown').slice(0, 64);
    const list = this.samples.get(key) || [];
    list.push(Math.round(ms * 1000) / 1000);
    if (list.length > this.maxPerOperation) list.splice(0, list.length - this.maxPerOperation);
    this.samples.set(key, list);
  }

  summary(operation: string): LatencySummary {
    const sorted = [...(this.samples.get(operation) || [])].sort((a, b) => a - b);
    return {
      count: sorted.length,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
      max: sorted.length ? (sorted[sorted.length - 1] ?? 0) : 0
    };
  }

  snapshot(): Record<string, LatencySummary> {
    const out: Record<string, LatencySummary> = {};
    for (const key of this.samples.keys()) out[key] = this.summary(key);
    return out;
  }

  reset(): void {
    this.samples.clear();
  }
}

export const latencyTracker = new LatencyTracker();

export function recordLatency(operation: string, ms: number): void {
  latencyTracker.record(operation, ms);
}

export function getLatencySnapshot(): Record<string, LatencySummary> {
  return latencyTracker.snapshot();
}

/* ------------------------------------------------------------------ *
 * Engineering SLO tracking (hardening 0958)
 * ------------------------------------------------------------------ */

export const SLO_TARGETS = {
  cold_load_success: 0.999,
  crash_free_sessions: 0.995,
  save_success: 0.9999,
  export_success: 0.999
} as const;

export type SloName = keyof typeof SLO_TARGETS;

export interface SloAttainment {
  name: SloName;
  target: number;
  good: number;
  total: number;
  ratio: number | null;
  met: boolean | null;
  errorBudgetRemaining: number | null;
}

export class SloTracker {
  private counters = new Map<SloName, { good: number; total: number }>();

  record(name: SloName, good: boolean): void {
    if (!(name in SLO_TARGETS)) return;
    const counter = this.counters.get(name) || { good: 0, total: 0 };
    counter.total += 1;
    if (good) counter.good += 1;
    this.counters.set(name, counter);
  }

  attainment(name: SloName): SloAttainment {
    const target = SLO_TARGETS[name];
    const counter = this.counters.get(name) || { good: 0, total: 0 };
    const ratio = counter.total > 0 ? counter.good / counter.total : null;
    const budget = 1 - target;
    const remaining = ratio === null || budget <= 0
      ? null
      : Math.max(0, Math.min(1, (1 - ratio) <= budget ? (budget - (1 - ratio)) / budget : 0));
    return {
      name,
      target,
      good: counter.good,
      total: counter.total,
      ratio,
      met: ratio === null ? null : ratio >= target,
      errorBudgetRemaining: remaining === null ? null : Math.round(remaining * 1e6) / 1e6
    };
  }

  snapshot(): SloAttainment[] {
    return (Object.keys(SLO_TARGETS) as SloName[]).map((name) => this.attainment(name));
  }

  reset(): void {
    this.counters.clear();
  }
}

export const sloTracker = new SloTracker();

export function recordSloEvent(name: SloName, good: boolean): void {
  sloTracker.record(name, good);
}

/* ------------------------------------------------------------------ *
 * System health snapshot (hardening 0961) & bug-report text (0962)
 * ------------------------------------------------------------------ */

export type CapabilityState = 'available' | 'unavailable';

export interface SystemHealthSnapshot {
  timestamp: string;
  build: { appVersion: string; gitCommit: string; wasmMode: WasmMode };
  browser: { userAgent: string; browser: string; os: string; online: boolean; language: string };
  capabilities: {
    wasm: CapabilityState;
    webgl2: CapabilityState;
    webgpu: CapabilityState;
    webSerial: CapabilityState;
    sharedArrayBuffer: CapabilityState;
    offscreenCanvas: CapabilityState;
    serviceWorker: CapabilityState;
    indexedDb: CapabilityState;
    webWorker: CapabilityState;
  };
  storage: { usageMb: number | null; quotaMb: number | null; persisted: boolean | null };
  workers: WorkerHealthReport[];
  logs: { entries: number; capacity: number };
  telemetry: { consent: TelemetryConsent; errorTrackingActive: boolean };
  latency: Record<string, LatencySummary>;
  anomalies: Record<AnomalyCategory, number>;
}

export type WorkerHealthState = 'ok' | 'degraded' | 'failed' | 'unknown';

export interface WorkerHealthReport {
  name: string;
  state: WorkerHealthState;
  detail: string;
  ts: string;
}

const workerHealthReports = new Map<string, WorkerHealthReport>();

/** Record the latest health of a worker (solver, interop, export, ...); last report wins per name. */
export function reportWorkerHealth(name: string, state: WorkerHealthState, detail = ''): WorkerHealthReport {
  const cleanName = String(name || 'worker').trim().slice(0, 64) || 'worker';
  const report: WorkerHealthReport = {
    name: cleanName,
    state,
    detail: redactSensitiveText(String(detail || '')).slice(0, 200),
    ts: new Date().toISOString()
  };
  workerHealthReports.set(cleanName, report);
  return { ...report };
}

export function getWorkerHealth(): WorkerHealthReport[] {
  return [...workerHealthReports.values()].sort((a, b) => a.name.localeCompare(b.name)).map((report) => ({ ...report }));
}

export function clearWorkerHealth(): void {
  workerHealthReports.clear();
}

function hasWebGL2(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return typeof canvas.getContext === 'function' && canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

/** Collect non-sensitive environment health for the Diagnostics panel and bug reports. */
export async function buildSystemHealthSnapshot(): Promise<SystemHealthSnapshot> {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const context = getDiagnosticContext();
  const storageApi = nav?.storage || null;
  let usageMb: number | null = null;
  let quotaMb: number | null = null;
  let persisted: boolean | null = null;
  try {
    if (storageApi && typeof storageApi.estimate === 'function') {
      const estimate = await storageApi.estimate();
      if (typeof estimate.usage === 'number') usageMb = Math.round((estimate.usage / (1024 * 1024)) * 100) / 100;
      if (typeof estimate.quota === 'number') quotaMb = Math.round((estimate.quota / (1024 * 1024)) * 100) / 100;
    }
    if (storageApi && typeof storageApi.persisted === 'function') persisted = await storageApi.persisted();
  } catch (caught) { reportCaughtError('studio-diagnostics', caught); /* storage estimate is best-effort */ }
  const state = (ok: boolean): CapabilityState => (ok ? 'available' : 'unavailable');
  return {
    timestamp: context.timestamp,
    build: { appVersion: context.appVersion, gitCommit: context.gitCommit, wasmMode: context.wasmMode },
    browser: {
      userAgent: nav?.userAgent || 'node',
      browser: context.browser,
      os: context.os,
      online: isOnline(),
      language: nav?.language || 'unknown'
    },
    capabilities: {
      wasm: state(typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function'),
      webgl2: state(hasWebGL2()),
      webgpu: state(nav !== null && 'gpu' in nav),
      webSerial: state(nav !== null && 'serial' in nav),
      sharedArrayBuffer: state(typeof SharedArrayBuffer !== 'undefined'),
      offscreenCanvas: state(typeof OffscreenCanvas !== 'undefined'),
      serviceWorker: state(nav !== null && 'serviceWorker' in nav),
      indexedDb: state(typeof indexedDB !== 'undefined'),
      webWorker: state(typeof Worker !== 'undefined')
    },
    storage: { usageMb, quotaMb, persisted },
    workers: getWorkerHealth(),
    logs: getLogRingStats(),
    telemetry: { consent: getTelemetryConsent(), errorTrackingActive: isErrorTrackingActive() },
    latency: getLatencySnapshot(),
    anomalies: anomalyDetector.snapshot()
  };
}

/** Format non-sensitive environment details for a GitHub issue ("Copy Bug Report Info"). */
export function formatBugReportInfo(): string {
  const context = getDiagnosticContext();
  const viewport = typeof window !== 'undefined'
    ? `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio || 1}x`
    : 'n/a';
  return [
    '### Environment',
    `- App version: ${context.appVersion}`,
    `- Git commit: ${context.gitCommit}`,
    `- Browser / OS: ${context.browser} / ${context.os}`,
    `- WASM mode: ${context.wasmMode}`,
    `- Session ID: ${context.sessionId}`,
    `- Online: ${isOnline() ? 'yes' : 'no'}`,
    `- Viewport: ${viewport}`,
    '',
    '### What happened',
    '<!-- Expected vs actual behaviour. Do not paste proprietary schematics, netlists, MPNs, or source code. -->',
    '',
    '### Steps to reproduce',
    '1. ',
    '',
    '### Additional context',
    '<!-- Attach the Support Bundle JSON from File > Export Diagnostics if useful. -->'
  ].join('\n');
}

// Route caught-error reports (0039) through the structured logger instead of the console sink.
setCaughtErrorSink((scope, entry) => {
  logEvent(LEVEL_BY_CATEGORY[entry.category] ?? 'WARN', scope, `${entry.category}/${entry.code}: ${entry.message}`);
});
