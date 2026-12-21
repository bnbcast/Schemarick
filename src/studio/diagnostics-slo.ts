// SPDX-License-Identifier: MIT
/* Engineering SLO tracking helpers (hardening 0958). */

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
