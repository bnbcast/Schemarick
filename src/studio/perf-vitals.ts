/* Core Web Vitals collection, rating and regression detection.
 * Pure state machine: no DOM/PerformanceObserver dependency, so it is testable
 * in Node and can be fed by a browser observer or production RUM agent. */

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
