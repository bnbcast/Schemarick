/* Telemetry opt-in/opt-out settings model with a transparent field catalog
 * (hardening 0956) and the consent-gated transport integration (0954).
 *
 * The user-facing controls live in TelemetrySettingsPanel.tsx; this module is
 * the pure model plus the runtime wiring:
 *   - preferences are opt-in (default off) and persisted by the caller;
 *   - consent is applied to diagnostics.ts before anything can be forwarded;
 *   - an HTTP JSON transport can be registered without shipping a vendor SDK;
 *   - offline, opt-out, and kill-switch states all stop forwarding cleanly.
 */
import { reportCaughtError } from './error-reporting.ts';
import {
  buildTelemetryPayload,
  forwardTelemetry,
  setErrorTrackingSink,
  setTelemetryCategoryGate,
  setTelemetryConsent,
  type ErrorTrackingSink,
  type LogLevel,
  type TelemetryConsent
} from './diagnostics.ts';
import { isFeatureKilled } from './observability-kill-switch.ts';

export type TelemetryCategory = 'crash_reports' | 'performance_metrics' | 'usage_events';

export interface TelemetryPreferences {
  schemaVersion: number;
  /** Master opt-in. False means nothing is ever forwarded. */
  enabled: boolean;
  crashReports: boolean;
  performanceMetrics: boolean;
  usageEvents: boolean;
}

export interface TelemetryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const TELEMETRY_SETTINGS_KEY = 'schemarick:telemetry-settings:v1';
export const TELEMETRY_SETTINGS_SCHEMA = 'schemarick-telemetry-settings';
export const TELEMETRY_SETTINGS_SCHEMA_VERSION = 1;

export const DEFAULT_TELEMETRY_PREFERENCES: Readonly<TelemetryPreferences> = Object.freeze({
  schemaVersion: TELEMETRY_SETTINGS_SCHEMA_VERSION,
  enabled: false,
  crashReports: true,
  performanceMetrics: true,
  usageEvents: false
});

export interface TelemetryCategoryInfo {
  label: string;
  description: string;
  fields: readonly string[];
}

export const TELEMETRY_CATEGORY_INFO: Readonly<Record<TelemetryCategory, TelemetryCategoryInfo>> = Object.freeze({
  crash_reports: {
    label: 'Crash & error reports',
    description: 'Environment metadata plus the error level, module tag, and redacted error text when the app hits an unhandled error or a failed operation.',
    fields: ['event', 'timestamp', 'sessionId', 'appVersion', 'gitCommit', 'browser', 'os', 'wasmMode', 'level', 'module', 'message']
  },
  performance_metrics: {
    label: 'Performance metrics',
    description: 'Numeric timings and counts (load, save, DRC, autoroute, simulation, export). No design content and no file names.',
    fields: ['event', 'timestamp', 'sessionId', 'metrics']
  },
  usage_events: {
    label: 'Feature usage events',
    description: 'Coarse event names such as "export.gerber.completed". No project names, net names, parts, or file paths.',
    fields: ['event', 'timestamp', 'sessionId', 'module']
  }
});

export interface TelemetryFieldInfo {
  field: string;
  /** Category that sends the field, or 'always' for every payload. */
  category: TelemetryCategory | 'always';
  purpose: string;
  example: string;
}

/** Every field any telemetry payload can contain. Kept in sync with buildTelemetryPayload(). */
export const TELEMETRY_FIELD_CATALOG: readonly TelemetryFieldInfo[] = Object.freeze([
  { field: 'event', category: 'always', purpose: 'Event name used to group reports', example: 'app.started' },
  { field: 'timestamp', category: 'always', purpose: 'When the event happened', example: '2026-12-21T12:00:00.000Z' },
  { field: 'sessionId', category: 'always', purpose: 'Random per-session correlation id (not a user identity)', example: '3f2c8a9e-…' },
  { field: 'appVersion', category: 'always', purpose: 'Release version for triage', example: '3.5.2' },
  { field: 'gitCommit', category: 'always', purpose: 'Exact source revision', example: '63d8f9a' },
  { field: 'browser', category: 'always', purpose: 'Coarse browser family', example: 'Chromium' },
  { field: 'os', category: 'always', purpose: 'Coarse operating-system family', example: 'Windows' },
  { field: 'wasmMode', category: 'always', purpose: 'Solver mode (wasm / js-fallback / unknown)', example: 'wasm' },
  { field: 'level', category: 'crash_reports', purpose: 'Log severity', example: 'ERROR' },
  { field: 'module', category: 'crash_reports', purpose: 'Subsystem tag', example: 'drc' },
  { field: 'message', category: 'crash_reports', purpose: 'Error text, redacted for paths/e-mails/tokens and capped at 500 chars', example: 'Cannot read properties of undefined' },
  { field: 'metrics', category: 'performance_metrics', purpose: 'Finite numeric measurements', example: '{ "drc.ms": 42 }' }
]);

/** Fields that are never collected, shown verbatim in the settings UI. */
export const TELEMETRY_NEVER_COLLECTED: readonly string[] = Object.freeze([
  'Schematics, PCB layouts, footprints, or copper pours',
  'Net names, netlists, wire lists, or reference designators',
  'MPNs, manufacturer names, BOM rows, or supplier data',
  'Project files, autosaves, filenames, or source/sketch code',
  'Names, e-mail addresses, accounts, or location'
]);

/** Coerce persisted/imported preferences to the typed shape. Master opt-in must be exactly true. */
export function sanitizeTelemetryPreferences(raw: unknown): TelemetryPreferences {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    schemaVersion: TELEMETRY_SETTINGS_SCHEMA_VERSION,
    enabled: src.enabled === true,
    crashReports: src.crashReports !== false,
    performanceMetrics: src.performanceMetrics !== false,
    usageEvents: src.usageEvents === true
  };
}

export function loadTelemetryPreferences(storage: TelemetryStorage | null | undefined): TelemetryPreferences {
  if (!storage) return { ...DEFAULT_TELEMETRY_PREFERENCES };
  try {
    const raw = storage.getItem(TELEMETRY_SETTINGS_KEY);
    return raw ? sanitizeTelemetryPreferences(JSON.parse(raw)) : { ...DEFAULT_TELEMETRY_PREFERENCES };
  } catch {
    return { ...DEFAULT_TELEMETRY_PREFERENCES };
  }
}

export function saveTelemetryPreferences(storage: TelemetryStorage | null | undefined, preferences: TelemetryPreferences): boolean {
  if (!storage) return false;
  const clean = sanitizeTelemetryPreferences(preferences);
  try {
    storage.setItem(TELEMETRY_SETTINGS_KEY, JSON.stringify({ schema: TELEMETRY_SETTINGS_SCHEMA, ...clean }));
    return true;
  } catch {
    return false;
  }
}

export function preferencesToConsent(preferences: TelemetryPreferences): TelemetryConsent {
  return preferences.enabled ? 'granted' : 'denied';
}

let activePreferences: TelemetryPreferences = { ...DEFAULT_TELEMETRY_PREFERENCES };

/** Apply preferences to the diagnostics consent gate. Returns the sanitized copy. */
export function applyTelemetryPreferences(preferences: TelemetryPreferences): TelemetryPreferences {
  activePreferences = sanitizeTelemetryPreferences(preferences);
  setTelemetryConsent(preferencesToConsent(activePreferences));
  setTelemetryCategoryGate((category) => isTelemetryCategoryEnabled(category as TelemetryCategory, activePreferences));
  return { ...activePreferences };
}

export function getActiveTelemetryPreferences(): TelemetryPreferences {
  return { ...activePreferences };
}

/** Update one or more toggles, persist them, and apply consent immediately. */
export function updateTelemetryPreferences(
  patch: Partial<Omit<TelemetryPreferences, 'schemaVersion'>>,
  storage?: TelemetryStorage | null
): TelemetryPreferences {
  const base = storage ? loadTelemetryPreferences(storage) : activePreferences;
  const next = sanitizeTelemetryPreferences({ ...base, ...patch });
  applyTelemetryPreferences(next);
  if (storage) saveTelemetryPreferences(storage, next);
  return next;
}

const CATEGORY_FEATURE: Readonly<Record<TelemetryCategory, string>> = Object.freeze({
  crash_reports: 'telemetry.error-tracking',
  performance_metrics: 'telemetry.performance-metrics',
  usage_events: 'telemetry.usage-events'
});

/** True when the master opt-in, the category toggle, and the kill switch all allow it. */
export function isTelemetryCategoryEnabled(
  category: TelemetryCategory,
  preferences: TelemetryPreferences = activePreferences
): boolean {
  if (!preferences.enabled) return false;
  if (isFeatureKilled(CATEGORY_FEATURE[category])) return false;
  switch (category) {
    case 'crash_reports':
      return preferences.crashReports;
    case 'performance_metrics':
      return preferences.performanceMetrics;
    case 'usage_events':
      return preferences.usageEvents;
  }
}

/** Build a sanitized payload and forward it only when the category is allowed. */
export function sendTelemetry(
  category: TelemetryCategory,
  event: string,
  fields: { level?: LogLevel; module?: string; message?: string; metrics?: Record<string, number> } = {}
): boolean {
  if (!isTelemetryCategoryEnabled(category)) return false;
  return forwardTelemetry(buildTelemetryPayload(event, fields));
}

/* ------------------------------------------------------------------ *
 * Optional HTTP transport (no vendor SDK, no queue while disabled)
 * ------------------------------------------------------------------ */

export interface FetchResponseLike {
  ok: boolean;
  status?: number;
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; keepalive?: boolean }
) => Promise<FetchResponseLike>;

export interface TelemetrySendOutcome {
  ok: boolean;
  status?: number | undefined;
  error?: string;
}

/** Accept https endpoints (http only for localhost development). Returns null when invalid. */
export function validateTelemetryEndpoint(endpoint: string | null | undefined): string | null {
  const text = String(endpoint ?? '').trim();
  if (!text || text.length > 2048) return null;
  try {
    const url = new URL(text);
    if (url.protocol === 'https:') return url.toString();
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return url.toString();
    return null;
  } catch {
    return null;
  }
}

export interface HttpTelemetrySinkOptions {
  fetchImpl?: FetchLike | undefined;
  onResult?: ((outcome: TelemetrySendOutcome) => void) | undefined;
}

/**
 * Create a fire-and-forget JSON sink. Never throws into the caller, never
 * retries, and never queues: when the app is offline forwardTelemetry() is not
 * called at all, and a failed request is simply dropped.
 */
export function createHttpTelemetrySink(endpoint: string, options: HttpTelemetrySinkOptions = {}): ErrorTrackingSink | null {
  const url = validateTelemetryEndpoint(endpoint);
  if (!url) return null;
  const fetchImpl = options.fetchImpl ?? (typeof fetch === 'function' ? (fetch as unknown as FetchLike) : null);
  if (!fetchImpl) return null;
  return (payload) => {
    const report = (outcome: TelemetrySendOutcome): void => {
      try {
        options.onResult?.(outcome);
      } catch (caught) { reportCaughtError('studio-observability-telemetry', caught); /* observer faults must not break the caller */ }
    };
    try {
      void fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      })
        .then((response) => report({ ok: response.ok === true, status: response.status }))
        .catch((error: unknown) => report({ ok: false, error: error instanceof Error ? error.message : String(error) }));
    } catch (error) {
      report({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  };
}

export interface TelemetryRuntimeOptions {
  storage?: TelemetryStorage | null;
  /** Deployment-configured collector endpoint (validated before use). */
  endpoint?: string | null;
  fetchImpl?: FetchLike;
  onResult?: (outcome: TelemetrySendOutcome) => void;
}

/**
 * Startup wiring: load preferences, apply consent, and register the transport
 * (if any). Safe to call offline - no request is made until an event is sent.
 */
export function initializeTelemetry(options: TelemetryRuntimeOptions = {}): TelemetryPreferences {
  const preferences = loadTelemetryPreferences(options.storage);
  applyTelemetryPreferences(preferences);
  const sink = options.endpoint ? createHttpTelemetrySink(options.endpoint, { fetchImpl: options.fetchImpl, onResult: options.onResult }) : null;
  setErrorTrackingSink(sink);
  return preferences;
}

/** Markdown description of every field, for the Settings panel. */
export function describeTelemetryFields(): string {
  const rows = TELEMETRY_FIELD_CATALOG.map(
    (field) => `| \`${field.field}\` | ${field.category === 'always' ? 'All events' : TELEMETRY_CATEGORY_INFO[field.category].label} | ${field.purpose} | \`${field.example}\` |`
  );
  return [
    '| Field | Sent with | Purpose | Example |',
    '|---|---|---|---|',
    ...rows,
    '',
    'Never collected:',
    ...TELEMETRY_NEVER_COLLECTED.map((line) => `- ${line}`)
  ].join('\n');
}
