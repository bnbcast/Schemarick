/* Core Web Vitals collection, rating and regression detection.
 * Pure state machine: no DOM/PerformanceObserver dependency, so it is testable
 * in Node and can be fed by a browser observer or production RUM agent. */
import { reportCaughtError } from './error-reporting.ts';

export type WebVitalName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
export type WebVitalRating = 'good' | 'needs-improvement' | 'poor';

export interface WebVitalThreshold {
  /** Upper bound (inclusive) for a "good" rating. */
  good: number;
  /** Upper bound (inclusive) for "needs-improvement"; above is "poor". */
  poor: number;
}

/** Google's field thresholds (2024+): LCP/FCP/TTFB in ms, INP in ms, CLS unitless. */
export const WEB_VITAL_THRESHOLDS: Readonly<Record<WebVitalName, WebVitalThreshold>> = Object.freeze({
  LCP: { good: 2500, poor: 4000 },
  INP: { good: 200, poor: 500 },
  CLS: { good: 0.1, poor: 0.25 },
  FCP: { good: 1800, poor: 3000 },
  TTFB: { good: 800, poor: 1800 }
});

const VITAL_NAMES: readonly WebVitalName[] = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'];

export function isWebVitalName(value: unknown): value is WebVitalName {
  return typeof value === 'string' && (VITAL_NAMES as readonly string[]).includes(value);
}

export interface NavigationTimingLike {
  entryType?: string;
  startTime: number;
  responseStart?: number;
  domContentLoadedEventEnd?: number;
  loadEventEnd?: number;
}

export interface PaintTimingLike {
  name: string;
  startTime: number;
}

/**
 * Read TTFB/FCP synchronously from already-buffered navigation & paint entries.
 * LCP/INP/CLS need live PerformanceObservers and are intentionally not faked.
 */
export function readNavigationVitals(input: {
  navigation?: NavigationTimingLike | null;
  paint?: readonly PaintTimingLike[];
}): Partial<Record<WebVitalName, number>> {
  const out: Partial<Record<WebVitalName, number>> = {};
  const nav = input.navigation;
  if (nav && Number.isFinite(nav.responseStart) && (nav.responseStart as number) >= 0) {
    out.TTFB = Math.round(nav.responseStart as number);
  }
  let firstPaint: number | undefined;
  let fcp: number | undefined;
  for (const entry of input.paint ?? []) {
    if (!entry || !Number.isFinite(entry.startTime)) continue;
    if (entry.name === 'first-paint') firstPaint = entry.startTime;
    if (entry.name === 'first-contentful-paint') fcp = entry.startTime;
  }
  const visible = fcp ?? firstPaint;
  if (visible !== undefined) out.FCP = Math.round(visible);
  return out;
}

/** Rate one metric value against the field thresholds. */
export function rateWebVital(name: WebVitalName, value: number): WebVitalRating {
  const t = WEB_VITAL_THRESHOLDS[name];
  if (!Number.isFinite(value) || value < 0) return 'poor';
  if (value <= t.good) return 'good';
  if (value <= t.poor) return 'needs-improvement';
  return 'poor';
}

export interface WebVitalSample {
  name: WebVitalName;
  value: number;
  rating: WebVitalRating;
  samples: number;
  lastUpdatedAt: number;
}

export interface WebVitalRegression {
  name: WebVitalName;
  previous: number;
  current: number;
  delta: number;
  previousRating: WebVitalRating;
  currentRating: WebVitalRating;
  /** True when the rating got worse (good -> needs-improvement/poor, etc). */
  regressed: boolean;
}

export interface WebVitalsSnapshot {
  metrics: Record<WebVitalName, WebVitalSample | null>;
  /** Worst rating across recorded metrics. */
  worst: WebVitalRating;
  recorded: number;
}

const RATING_RANK: Record<WebVitalRating, number> = { good: 0, 'needs-improvement': 1, poor: 2 };

/** Accumulates metric samples (averaging repeated reports) and flags regressions. */
export class WebVitalsCollector {
  private readonly sums = new Map<WebVitalName, number>();
  private readonly counts = new Map<WebVitalName, number>();
  private readonly updated = new Map<WebVitalName, number>();
  private clock = 0;

  /** `now` is injectable for deterministic tests; defaults to an internal counter. */
  record(name: WebVitalName, value: number, now = this.clock + 1): boolean {
    if (!isWebVitalName(name) || !Number.isFinite(value) || value < 0) return false;
    this.sums.set(name, (this.sums.get(name) ?? 0) + value);
    this.counts.set(name, (this.counts.get(name) ?? 0) + 1);
    this.updated.set(name, now);
    this.clock = Math.max(this.clock, now);
    return true;
  }

  /** Mean of every sample seen so far for a metric. */
  value(name: WebVitalName): number | null {
    const count = this.counts.get(name) ?? 0;
    if (!count) return null;
    const mean = (this.sums.get(name) ?? 0) / count;
    return Math.round(mean * 1000) / 1000;
  }

  rating(name: WebVitalName): WebVitalRating | null {
    const v = this.value(name);
    return v === null ? null : rateWebVital(name, v);
  }

  sample(name: WebVitalName): WebVitalSample | null {
    const value = this.value(name);
    if (value === null) return null;
    return {
      name,
      value,
      rating: rateWebVital(name, value),
      samples: this.counts.get(name) ?? 0,
      lastUpdatedAt: this.updated.get(name) ?? 0
    };
  }

  snapshot(): WebVitalsSnapshot {
    const metrics = {} as Record<WebVitalName, WebVitalSample | null>;
    let worst: WebVitalRating = 'good';
    let recorded = 0;
    for (const name of VITAL_NAMES) {
      const s = this.sample(name);
      metrics[name] = s;
      if (s) {
        recorded++;
        if (RATING_RANK[s.rating] > RATING_RANK[worst]) worst = s.rating;
      }
    }
    return { metrics, worst, recorded };
  }

  /** Compare against a previous snapshot and return only the metrics that got worse. */
  regressionsFrom(previous: WebVitalsSnapshot): WebVitalRegression[] {
    const current = this.snapshot();
    const out: WebVitalRegression[] = [];
    for (const name of VITAL_NAMES) {
      const prev = previous.metrics[name];
      const cur = current.metrics[name];
      if (!prev || !cur) continue;
      const delta = Math.round((cur.value - prev.value) * 1000) / 1000;
      const regressed = RATING_RANK[cur.rating] > RATING_RANK[prev.rating];
      if (regressed || delta > 0) {
        out.push({ name, previous: prev.value, current: cur.value, delta, previousRating: prev.rating, currentRating: cur.rating, regressed });
      }
    }
    return out;
  }

  reset(): void {
    this.sums.clear();
    this.counts.clear();
    this.updated.clear();
  }
}

/* ------------------------------------------------------------------ */
/* 0750: production reporting and regression alerting                  */
/* ------------------------------------------------------------------ */

interface WebVitalAlert {
  name: WebVitalName;
  value: number;
  rating: WebVitalRating;
  kind: 'poor' | 'regression';
  message: string;
}

/** Consent-gated transport callback (wired to sendTelemetry in the app). */
type WebVitalSender = (event: string, metrics: Record<string, number>, level?: 'WARN' | 'ERROR') => boolean;

interface WebVitalsReport {
  snapshot: WebVitalsSnapshot;
  regressions: WebVitalRegression[];
  alerts: WebVitalAlert[];
  metricsSent: number;
  alertsSent: number;
}

/** Rebuild a snapshot from persisted values so a new session can diff against the last one. */
export function vitalsSnapshotFromValues(values: Partial<Record<WebVitalName, number>>): WebVitalsSnapshot {
  const metrics = {} as Record<WebVitalName, WebVitalSample | null>;
  let worst: WebVitalRating = 'good';
  let recorded = 0;
  for (const name of VITAL_NAMES) {
    const value = values[name];
    if (value === undefined || !Number.isFinite(value)) {
      metrics[name] = null;
      continue;
    }
    const rating = rateWebVital(name, value);
    metrics[name] = { name, value, rating, samples: 1, lastUpdatedAt: 0 };
    recorded++;
    if (RATING_RANK[rating] > RATING_RANK[worst]) worst = rating;
  }
  return { metrics, worst, recorded };
}

/**
 * Rate every collected metric, compare against a previous session, forward
 * the numbers through the consent gate and raise explicit alerts for poor
 * metrics or rating regressions. Pure: the transport is injected.
 */
export function reportWebVitals(
  collector: WebVitalsCollector,
  options: { baseline?: WebVitalsSnapshot | null; send?: WebVitalSender } = {}
): WebVitalsReport {
  const snapshot = collector.snapshot();
  const regressions = options.baseline ? collector.regressionsFrom(options.baseline) : [];
  const alerts: WebVitalAlert[] = [];
  const metrics: Record<string, number> = {};
  for (const name of VITAL_NAMES) {
    const sample = snapshot.metrics[name];
    if (!sample) continue;
    metrics[`web-vitals.${name}`] = sample.value;
    if (sample.rating === 'poor') {
      alerts.push({
        name,
        value: sample.value,
        rating: sample.rating,
        kind: 'poor',
        message: `${name} is poor (${sample.value}) - threshold ${WEB_VITAL_THRESHOLDS[name].poor}`
      });
    }
  }
  for (const regression of regressions) {
    if (!regression.regressed) continue;
    alerts.push({
      name: regression.name,
      value: regression.current,
      rating: regression.currentRating,
      kind: 'regression',
      message: `${regression.name} regressed ${regression.previousRating} -> ${regression.currentRating} (${regression.previous} -> ${regression.current})`
    });
  }
  let metricsSent = 0;
  let alertsSent = 0;
  if (options.send && Object.keys(metrics).length > 0) {
    if (options.send('web-vitals', metrics)) metricsSent = Object.keys(metrics).length;
  }
  for (const alert of alerts) {
    if (options.send?.(`web-vitals.${alert.kind}`, { [`web-vitals.${alert.name}`]: alert.value }, alert.kind === 'poor' ? 'ERROR' : 'WARN')) {
      alertsSent++;
    }
  }
  return { snapshot, regressions, alerts, metricsSent, alertsSent };
}

export interface PerfEntryLike {
  entryType?: string;
  name?: string;
  startTime?: number;
  duration?: number;
  value?: number;
  hadRecentInput?: boolean;
  renderTime?: number;
  loadTime?: number;
  responseStart?: number;
}

export interface PerformanceObserverLike {
  observe(options: { type: string; buffered?: boolean }): void;
  disconnect(): void;
}

type PerformanceObserverFactory = (callback: (list: { getEntries(): ReadonlyArray<PerfEntryLike> }) => void) => PerformanceObserverLike;

interface WebVitalsObserverConnection {
  supported: WebVitalName[];
  /** Latest final value per metric (INP is the worst interaction, CLS the session sum). */
  read(): Partial<Record<WebVitalName, number>>;
  disconnect(): void;
}

const OBSERVED_ENTRY_TYPES: ReadonlyArray<{ type: string; metric: WebVitalName }> = Object.freeze([
  { type: 'largest-contentful-paint', metric: 'LCP' },
  { type: 'layout-shift', metric: 'CLS' },
  { type: 'event', metric: 'INP' },
  { type: 'first-input', metric: 'INP' },
  { type: 'paint', metric: 'FCP' },
  { type: 'navigation', metric: 'TTFB' }
]);

/**
 * Subscribe to the browser performance entry types behind LCP/INP/CLS/FCP/TTFB.
 * The observer factory is injected so the aggregation logic is testable in Node.
 */
export function connectWebVitalsObservers(
  factory: PerformanceObserverFactory | null | undefined,
  opts: { types?: ReadonlyArray<string> } = {}
): WebVitalsObserverConnection {
  const latest: Partial<Record<WebVitalName, number>> = {};
  if (!factory) return { supported: [], read: () => ({ ...latest }), disconnect: () => {} };
  const wanted = opts.types ? new Set(opts.types) : null;
  const observers: PerformanceObserverLike[] = [];
  const supported: WebVitalName[] = [];
  let cls = 0;
  for (const { type, metric } of OBSERVED_ENTRY_TYPES) {
    if (wanted && !wanted.has(type)) continue;
    try {
      const observer = factory((list) => {
        for (const entry of list.getEntries()) {
          if (type === 'largest-contentful-paint') {
            const value = Math.max(entry.renderTime ?? 0, entry.loadTime ?? 0, entry.startTime ?? 0);
            if (Number.isFinite(value)) latest.LCP = Math.max(latest.LCP ?? 0, value);
          } else if (type === 'layout-shift') {
            if (!entry.hadRecentInput && Number.isFinite(entry.value)) {
              cls += entry.value as number;
              latest.CLS = Math.round(cls * 1000) / 1000;
            }
          } else if (type === 'event' || type === 'first-input') {
            const duration = entry.duration ?? 0;
            if (Number.isFinite(duration)) latest.INP = Math.max(latest.INP ?? 0, duration);
          } else if (type === 'paint') {
            const startTime = entry.startTime;
            if (entry.name === 'first-contentful-paint' && startTime !== undefined && Number.isFinite(startTime)) latest.FCP = startTime;
          } else if (type === 'navigation') {
            const responseStart = entry.responseStart;
            if (responseStart !== undefined && Number.isFinite(responseStart)) latest.TTFB = responseStart;
          }
        }
      });
      observer.observe({ type, buffered: true });
      observers.push(observer);
      if (!supported.includes(metric)) supported.push(metric);
    } catch (error) {
      reportCaughtError('web-vitals-observer', error, { type });
    }
  }
  return {
    supported,
    read: () => ({ ...latest }),
    disconnect: () => {
      for (const observer of observers) {
        try {
          observer.disconnect();
        } catch (error) {
          reportCaughtError('web-vitals-observer', error);
        }
      }
      observers.length = 0;
    }
  };
}

interface VitalsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface VitalsEventHost {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

const WEB_VITALS_BASELINE_KEY = 'schemarick:web-vitals-baseline:v1';

/** Persist the session snapshot so the next session can detect regressions. */
export function saveVitalsBaseline(storage: VitalsStorage | null | undefined, snapshot: WebVitalsSnapshot): void {
  if (!storage) return;
  const values: Partial<Record<WebVitalName, number>> = {};
  for (const name of VITAL_NAMES) {
    const sample = snapshot.metrics[name];
    if (sample) values[name] = sample.value;
  }
  try {
    storage.setItem(WEB_VITALS_BASELINE_KEY, JSON.stringify({ values, savedAt: Date.now() }));
  } catch (error) {
    reportCaughtError('web-vitals-baseline', error);
  }
}

export function loadVitalsBaseline(storage: VitalsStorage | null | undefined): WebVitalsSnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(WEB_VITALS_BASELINE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { values?: Partial<Record<WebVitalName, number>> };
    return parsed.values ? vitalsSnapshotFromValues(parsed.values) : null;
  } catch (error) {
    reportCaughtError('web-vitals-baseline', error);
    return null;
  }
}

interface WebVitalsMonitoringOptions {
  send: WebVitalSender;
  collector?: WebVitalsCollector;
  observerFactory?: PerformanceObserverFactory | null;
  storage?: VitalsStorage | null;
  eventHost?: VitalsEventHost | null;
  /** Defaults to reading document.visibilityState when a document exists. */
  isHidden?: () => boolean;
}

interface WebVitalsMonitoring {
  supported: WebVitalName[];
  /** Aggregate, report and persist the current session once. */
  flush(): WebVitalsReport | null;
  stop(): void;
}

/**
 * Production wiring: observe vitals, flush on pagehide/hidden, report through
 * the consent gate and persist the baseline for next-session regression
 * alerts. All browser APIs are injected so the lifecycle is unit-testable.
 */
export function startWebVitalsMonitoring(options: WebVitalsMonitoringOptions): WebVitalsMonitoring {
  const collector = options.collector ?? new WebVitalsCollector();
  const connection = connectWebVitalsObservers(options.observerFactory);
  const baseline = loadVitalsBaseline(options.storage);
  let flushed: WebVitalsReport | null = null;
  const flush = (): WebVitalsReport | null => {
    if (flushed) return flushed;
    const values = connection.read();
    for (const name of VITAL_NAMES) {
      const value = values[name];
      if (value !== undefined) collector.record(name, value);
    }
    flushed = reportWebVitals(collector, { baseline, send: options.send });
    saveVitalsBaseline(options.storage, flushed.snapshot);
    return flushed;
  };
  const onPageHide = (): void => {
    flush();
  };
  const isHidden = options.isHidden ?? (() => {
    const doc = (globalThis as { document?: { visibilityState?: string; hidden?: boolean } }).document;
    return doc?.visibilityState === 'hidden' || doc?.hidden === true;
  });
  const onVisibility = (): void => {
    if (isHidden()) flush();
  };
  const host = options.eventHost ?? null;
  host?.addEventListener('pagehide', onPageHide);
  host?.addEventListener('visibilitychange', onVisibility);
  return {
    supported: connection.supported,
    flush,
    stop: () => {
      host?.removeEventListener('pagehide', onPageHide);
      host?.removeEventListener('visibilitychange', onVisibility);
      connection.disconnect();
    }
  };
}
