import test from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeDrcReport, memoizedGroupBomLines, memoizedRatsnest, memoizedDrcSummary,
  memoizeSelector
} from '../src/studio/derived-selectors.ts';
import type { DrcViolation } from '../src/studio/drc-checks.ts';
import type { BomItem } from '../src/studio/export-bom.ts';

function violation(severity: DrcViolation['severity']): DrcViolation {
  return {
    id: `id-${severity}`,
    ruleId: 'DRC-TEST',
    severity,
    category: 'manufacturing',
    message: `${severity} finding`,
    x: 1,
    y: 2,
    nets: [],
    fingerprint: `fp-${severity}`
  };
}

const stats = {
  total: 3, blockers: 1, errors: 1, warnings: 1, infos: 0,
  waived: 1, staleWaivers: 0, checksRun: 24, itemsChecked: 900, elapsedMs: 3, cacheHit: false
};

test('summarizeDrcReport: counts severities and treats blockers/errors/stale waivers as unclean', () => {
  const summary = summarizeDrcReport({
    violations: [violation('BLOCKER'), violation('ERROR'), violation('WARNING')],
    staleWaivers: [],
    stats
  });
  assert.deepEqual(summary, {
    total: 3, blockers: 1, errors: 1, warnings: 1, infos: 0,
    waived: 1, staleWaivers: 0, checksRun: 24, itemsChecked: 900, clean: false
  });
  const clean = summarizeDrcReport({ violations: [violation('WARNING')], staleWaivers: [], stats });
  assert.equal(clean.clean, true);
  const stale = summarizeDrcReport({
    violations: [], staleWaivers: [{ id: 'w', ruleId: 'r', fingerprint: 'f', approver: 'a', reason: 'r', timestamp: '2026-01-01T00:00:00.000Z' }], stats
  });
  assert.equal(stale.clean, false);
});

test('memoized selectors: structural equality hits, real changes miss', () => {
  memoizedGroupBomLines.clear();
  memoizedGroupBomLines.resetStats();
  const items: BomItem[] = [
    { ref: 'R1', part: '10k', slug: 'resistor', attrs: { value: '10k' } },
    { ref: 'R2', part: '10k', slug: 'resistor', attrs: { value: '10k' } }
  ];
  const first = memoizedGroupBomLines(items);
  const second = memoizedGroupBomLines(items.map((item) => ({ ...item, attrs: { ...item.attrs } })));
  assert.deepEqual(first, second);
  assert.equal(first[0]?.qty, 2);
  assert.equal(memoizedGroupBomLines.stats().hits, 1);
  memoizedGroupBomLines([items[0]!]);
  assert.equal(memoizedGroupBomLines.stats().misses, 2);

  memoizedRatsnest.clear();
  memoizedRatsnest.resetStats();
  const pins = [{ id: 'p1', net: 'N1', x: 0, y: 0 }, { id: 'p2', net: 'N1', x: 3, y: 4 }];
  assert.equal(memoizedRatsnest(pins).totalLengthMm, 5);
  memoizedRatsnest(pins.map((pin) => ({ ...pin })));
  assert.equal(memoizedRatsnest.stats().hits, 1);

  memoizedDrcSummary.clear();
  memoizedDrcSummary.resetStats();
  const report = { violations: [violation('ERROR')], staleWaivers: [], stats };
  memoizedDrcSummary(report);
  memoizedDrcSummary({ violations: [violation('ERROR')], staleWaivers: [], stats: { ...stats } });
  assert.equal(memoizedDrcSummary.stats().hits, 1);
});

test('memoizeSelector: generic wrapper exposes stats/invalidate/clear', () => {
  let calls = 0;
  const selector = memoizeSelector((value: { n: number }) => {
    calls += 1;
    return value.n * 2;
  });
  assert.equal(selector({ n: 2 }), 4);
  assert.equal(selector({ n: 2 }), 4);
  assert.equal(calls, 1);
  assert.equal(selector.stats().hits, 1);
  assert.equal(selector.invalidate({ n: 2 }), true);
  assert.equal(selector({ n: 2 }), 4);
  assert.equal(calls, 2);
  selector.clear();
  assert.equal(selector.stats().size, 0);
});
