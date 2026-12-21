/* Memoized derived selectors for the expensive Studio summaries (hardening 0030).
 *
 * BOM grouping, ratsnest MST and the DRC summary are pure but recomputed from
 * freshly allocated arrays on every render. Wrapping them in structural-key
 * memoization makes repeated renders with equal data free while still
 * invalidating correctly when any field changes. The netlist itself is cached
 * by the simulation core keyed on its topology version (`buildNets`), so it
 * does not need a second memo layer here.
 */
import { groupBomLines, type BomItem, type BomLine } from './export-bom.ts';
import { computeRatsnestMst, type RatsnestPin, type RatsnestResult } from './pcb-geometry-connect.ts';
import type { DrcReport } from './drc-checks.ts';
import { memoizeByStructuralKey, type MemoizedSelector } from './memo-selectors.ts';

export interface DrcSummary {
  total: number;
  blockers: number;
  errors: number;
  warnings: number;
  infos: number;
  waived: number;
  staleWaivers: number;
  checksRun: number;
  itemsChecked: number;
  clean: boolean;
}

export type DrcSummaryInput = Pick<DrcReport, 'violations' | 'staleWaivers' | 'stats'>;

/** Compact DRC counters for the status bar / Design Manager. */
export function summarizeDrcReport(report: DrcSummaryInput): DrcSummary {
  const count = (severity: string): number => report.violations.filter((violation) => violation.severity === severity).length;
  const blockers = count('BLOCKER');
  const errors = count('ERROR');
  const warnings = count('WARNING');
  const infos = count('INFO');
  return {
    total: report.violations.length,
    blockers,
    errors,
    warnings,
    infos,
    waived: report.stats.waived,
    staleWaivers: report.staleWaivers.length,
    checksRun: report.stats.checksRun,
    itemsChecked: report.stats.itemsChecked,
    clean: blockers + errors === 0 && report.staleWaivers.length === 0
  };
}

/** Generic memoization hook for selectors that live in UI modules (e.g. netlist). */
export function memoizeSelector<Args extends readonly unknown[], R>(
  fn: (...args: Args) => R,
  maxEntries = 32
): MemoizedSelector<Args, R> {
  return memoizeByStructuralKey(fn, { maxEntries });
}

export const memoizedGroupBomLines: MemoizedSelector<readonly [readonly BomItem[]], BomLine[]> =
  memoizeByStructuralKey((items: readonly BomItem[]) => groupBomLines(items), { maxEntries: 16 });

export const memoizedRatsnest: MemoizedSelector<readonly [RatsnestPin[]], RatsnestResult> =
  memoizeByStructuralKey((pins: RatsnestPin[]) => computeRatsnestMst(pins), { maxEntries: 16 });

export const memoizedDrcSummary: MemoizedSelector<readonly [DrcSummaryInput], DrcSummary> =
  memoizeByStructuralKey((report: DrcSummaryInput) => summarizeDrcReport(report), { maxEntries: 16 });
