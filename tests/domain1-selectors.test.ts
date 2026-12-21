import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  summarizeDrcReport, memoizedGroupBomLines, memoizedRatsnest, memoizedDrcSummary,
  memoizeSelector
} from '../src/studio/derived-selectors.ts';
import {
  ProjectStore, projectDocumentsEqual, projectDocumentFacade, projectSelectors,
  readLegacyProjectDocument, freezeViewDocument
} from '../src/studio/project-store.ts';
import type { CircuitInstance, CircuitWire } from '../src/types/schemarick.d.ts';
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

/* ------------------------- 0002 project document store ------------------------- */

function legacyCircuit() {
  const instances: CircuitInstance[] = [{ id: 'i1', k: 'U1', slug: 'arduino-uno', x: 10, y: 20, params: {} }];
  const wires: CircuitWire[] = [{ a: { inst: 'i1', pin: 'D13' }, b: { inst: null, x: 5, y: 6 } }];
  return { instances, wires, nets: null, files: { 'main.ino': 'void setup(){}' }, mainFile: 'main.ino', cam: { x: 1, y: 2, k: 3 } };
}

test('0002: project store notifies only on document change and exposes selectors', () => {
  const legacy = legacyCircuit();
  const layout = { schPos: { U1: { x: 1, y: 2 } }, pcbPos: {} };
  const store = new ProjectStore(readLegacyProjectDocument(legacy, layout), { equals: projectDocumentsEqual });
  const revisions: number[] = [];
  const unsubscribe = store.subscribe((change) => revisions.push(change.revision));
  assert.equal(store.commit(readLegacyProjectDocument(legacy, layout), 'noop'), false);
  assert.deepEqual(revisions, []);
  const movedLayout = { ...layout, pcbPos: { U1: { x: 30, y: 40 } } };
  assert.equal(store.commit(readLegacyProjectDocument(legacy, movedLayout), 'move'), true);
  assert.deepEqual(revisions, [1]);
  assert.equal(projectSelectors.instances(store.current), legacy.instances);
  assert.equal(projectSelectors.wires(store.current), legacy.wires);
  assert.deepEqual(projectSelectors.pcbLayout(store.current), { U1: { x: 30, y: 40 } });
  assert.equal(projectSelectors.code(store.current), 'void setup(){}');
  unsubscribe();
  assert.equal(store.commit(readLegacyProjectDocument(legacy, layout), 'after-unsubscribe'), true);
  assert.deepEqual(revisions, [1]);
});

test('0002: views read document fields through the store, never from legacy state', () => {
  const legacy = legacyCircuit();
  const layout = { schPos: {}, pcbPos: {} };
  const store = new ProjectStore(readLegacyProjectDocument(legacy, layout), { equals: projectDocumentsEqual });
  const facade = projectDocumentFacade(legacy, store);
  // UI-only fields still come from the engine compatibility layer...
  assert.deepEqual(facade.cam, { x: 1, y: 2, k: 3 });
  // ...but document fields come from the store, even if legacy is mutated behind it.
  legacy.instances = [];
  assert.equal(facade.instances, store.current.instances);
  assert.equal(facade.instances.length, 1);
  assert.throws(() => { (facade as unknown as { wires: unknown }).wires = []; }, TypeError);
});

test('0002: view document snapshots are frozen so a view cannot mutate the project', () => {
  const legacy = legacyCircuit();
  const store = new ProjectStore(readLegacyProjectDocument(legacy, { schPos: { U1: { x: 1, y: 2 } }, pcbPos: {} }));
  const viewDoc = freezeViewDocument(store.current);
  assert.equal(Object.isFrozen(viewDoc), true);
  assert.equal(Object.isFrozen(viewDoc.instances), true);
  assert.throws(() => { (viewDoc.instances as CircuitInstance[]).push({ id: 'x', k: 'X', slug: 'resistor', x: 0, y: 0, params: {} }); }, TypeError);
  assert.throws(() => { (viewDoc.viewLayout.schPos as Record<string, { x: number; y: number }>).R1 = { x: 0, y: 0 }; }, TypeError);
});

test('0002: the four views are wired to the store and never write document arrays', () => {
  const studio = readFileSync(new URL('../src/Studio.tsx', import.meta.url), 'utf8');
  const view = readFileSync(new URL('../src/studio/SchemPcbView.tsx', import.meta.url), 'utf8');
  const threeD = readFileSync(new URL('../src/studio/PcbPhotoAnd3DView.tsx', import.meta.url), 'utf8');
  assert.match(studio, /instances=\{projectSelectors\.instances\(viewDoc\)/);
  assert.match(studio, /wires=\{projectSelectors\.wires\(viewDoc\)/);
  assert.match(studio, /layout=\{projectSelectors\.viewLayout\(viewDoc\)\}/);
  for (const fn of ['paintWires', 'paintDynamic', 'paintMinimap']) {
    const body = studio.slice(studio.indexOf(`function ${fn}(`), studio.indexOf(`function ${fn}(`) + 400);
    assert.match(body, /viewState\(\)/, `${fn} must read the project store`);
  }
  for (const source of [view, threeD]) {
    assert.doesNotMatch(source, /\binstances\s*\.\s*(?:push|pop|splice|sort|shift|unshift)\b/);
    assert.doesNotMatch(source, /\bwires\s*\.\s*(?:push|pop|splice|sort|shift|unshift)\b/);
    assert.doesNotMatch(source, /\binstances\s*\[[^\]]*\]\s*=(?!=)/);
  }
});
