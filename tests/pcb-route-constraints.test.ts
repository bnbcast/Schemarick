import test from 'node:test';
import assert from 'node:assert/strict';
import { routeBoard } from '../src/studio/pcb-route-engine.ts';
import {
  resolveNetClass,
  validateNetClassHierarchy,
  validateTrackAgainstNetClass,
  segmentIntersectsRect,
  checkPathObstacles,
  canRipUpItem,
  checkSensitiveAreaRouting,
  buildClearanceMatrix,
  requiredClearanceMm,
  validateClearanceRules,
  stackupLayersFor,
  assertRoutableLayer,
  computeRouteHud,
  auditNetClassAssignments,
  resolveNetClassWithOverrides,
  serializeNetClassRules,
  deserializeNetClassRules,
  deterministicPathKey,
  type RouteNetClassRule,
  type SensitiveArea
} from '../src/studio/pcb-route-constraints.ts';

const RULES: RouteNetClassRule[] = [
  { id: 'base', traceWidthMm: 0.2, clearanceMm: 0.3, viaDrillMm: 0.25, viaPadMm: 0.5, maxCurrentA: 2 },
  { id: 'fast', traceWidthMm: 0.15, clearanceMm: 0.2, viaDrillMm: 0.2, viaPadMm: 0.45, extends: 'base', allowedLayers: ['F.Cu', 'B.Cu'] }
];

/* 0301: net-class trace widths, clearances and via rules are strictly enforced. */
test('0301 net-class width/via/layer rules are enforced and inheritance resolves', () => {
  const fast = resolveNetClass('fast', RULES);
  assert.equal(fast.traceWidthMm, 0.15);
  assert.equal(fast.clearanceMm, 0.2);
  assert.equal(fast.maxCurrentA, 2, 'optional fields are inherited from the parent class');
  assert.deepEqual(fast.allowedLayers, ['F.Cu', 'B.Cu']);
  assert.deepEqual(validateTrackAgainstNetClass({ widthMm: 0.2 }, fast), []);
  const narrow = validateTrackAgainstNetClass({ widthMm: 0.1 }, fast);
  assert.equal(narrow[0]?.kind, 'width');
  const badVia = validateTrackAgainstNetClass({ widthMm: 0.2, via: { drillMm: 0.1, padMm: 0.15 } }, fast);
  const kinds = badVia.map((v) => v.kind);
  assert.ok(kinds.includes('via-drill'));
  assert.ok(kinds.includes('via-pad'));
  assert.ok(kinds.includes('via-annular'));
  assert.equal(validateTrackAgainstNetClass({ widthMm: 0.2, layer: 'In1.Cu' }, fast)[0]?.kind, 'layer');
  assert.equal(validateNetClassHierarchy(RULES).ok, true);

  // Integration: the autorouter emits net-class widths for every routed track.
  const routed = routeBoard(
    {
      width: 14,
      height: 8,
      layers: ['F.Cu', 'B.Cu'],
      nets: [
        { id: 'P', name: 'P', classId: 'power', pads: [{ x: 1, y: 2 }, { x: 12, y: 5 }] },
        { id: 'S', name: 'S', classId: 'default', pads: [{ x: 1, y: 5 }, { x: 12, y: 2 }] }
      ],
      tracks: [],
      vias: []
    },
    { maxIterations: 20000 }
  );
  assert.equal(routed.completionPct, 100);
  assert.equal(routed.drc.violations.filter((v) => v.kind === 'clearance').length, 0, 'no net-class clearance violations');
  for (const t of routed.board.tracks.filter((t) => t.netId === 'P')) assert.equal(t.widthMm, 0.6, 'power class width');
  for (const t of routed.board.tracks.filter((t) => t.netId === 'S')) assert.equal(t.widthMm, 0.25, 'default class width');
  for (const v of routed.board.vias) {
    if (v.netId === 'P') {
      assert.equal(v.drillMm, 0.4);
      assert.equal(v.padMm, 0.8);
    }
  }
});

/* 0302: keepouts, board-edge clearance and locked tracks/vias are respected. */
test('0302 keepouts, board-edge clearance and locked items are respected', () => {
  assert.equal(segmentIntersectsRect({ x1: 0, y1: 5, x2: 10, y2: 5 }, { x: 4, y: 4, w: 2, h: 2 }), true);
  assert.equal(segmentIntersectsRect({ x1: 0, y1: 0, x2: 2, y2: 0 }, { x: 4, y: 4, w: 2, h: 2 }), false);
  const path = [{ x: 1, y: 5, layer: 'F.Cu' as const }, { x: 9, y: 5, layer: 'F.Cu' as const }];
  const keepouts = [
    { id: 'K1', x: 4, y: 4, w: 2, h: 2, layers: ['F.Cu' as const], kind: 'keepout' as const },
    { id: 'K2', x: 4, y: 4, w: 2, h: 2, layers: ['In1.Cu' as const], kind: 'keepout' as const }
  ];
  const violations = checkPathObstacles(path, keepouts, {
    board: { width: 10, height: 10, edgeClearanceMm: 0.5 },
    locked: [{ id: 'LOCK1', owner: 'user', locked: true, layer: 'F.Cu', segment: { x1: 2, y1: 4, x2: 2, y2: 6 } }],
    clearanceMm: 0.2
  });
  assert.ok(violations.some((v) => v.kind === 'keepout' && v.id === 'K1'));
  assert.equal(violations.some((v) => v.id === 'K2'), false, 'keepout on another layer must not apply');
  assert.ok(violations.some((v) => v.kind === 'locked' && v.id === 'LOCK1'));
  const edge = checkPathObstacles([{ x: 0.1, y: 5 }, { x: 3, y: 5 }], [], { board: { width: 10, height: 10, edgeClearanceMm: 0.5 } });
  assert.ok(edge.some((v) => v.kind === 'board-edge'));
  assert.equal(canRipUpItem({ id: 'u', owner: 'user' }), false);
  assert.equal(canRipUpItem({ id: 'u', owner: 'user' }, { forceUnlockUserTracks: true }), true);
  assert.equal(canRipUpItem({ id: 'a', owner: 'autorouter' }), true);
  assert.equal(canRipUpItem({ id: 'a', owner: 'autorouter', locked: true }), false);

  // Integration: the autorouter routes around keepouts instead of through them.
  const keepoutBoard = {
    width: 12,
    height: 8,
    layers: ['F.Cu' as const, 'B.Cu' as const],
    nets: [{ id: 'K', name: 'K', classId: 'default', pads: [{ x: 1, y: 4 }, { x: 11, y: 4 }] }],
    tracks: [],
    vias: [],
    keepouts: [{ id: 'KO', x: 5, y: 3, w: 2, h: 3, kind: 'keepout' as const }]
  };
  const kr = routeBoard(keepoutBoard, { maxIterations: 20000, edgeClearanceMm: 0 });
  assert.equal(kr.completionPct, 100);
  for (const t of kr.board.tracks) {
    assert.equal(segmentIntersectsRect({ x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }, { x: 5, y: 3, w: 2, h: 3 }), false, `track ${t.id} crosses the keepout`);
  }
});

/* 0331: no signal routing through switching-regulator hot loops or under crystals. */
test('0331 switching hot-loop and crystal zones block signal routing (with allowed nets)', () => {
  const areas: SensitiveArea[] = [
    { id: 'HOT1', x: 2, y: 2, w: 3, h: 3, kind: 'hot-loop', allowNetIds: ['SW_NODE'] },
    { id: 'XTAL1', x: 6, y: 2, w: 2, h: 2, kind: 'crystal' }
  ];
  const throughHot = [{ x: 1, y: 3 }, { x: 6, y: 3 }];
  const blocked = checkSensitiveAreaRouting(throughHot, areas, 'SIGNAL');
  assert.ok(blocked.some((v) => v.id === 'HOT1'));
  assert.equal(checkSensitiveAreaRouting(throughHot, areas, 'SW_NODE').some((v) => v.id === 'HOT1'), false);
  const throughXtal = [{ x: 5, y: 3 }, { x: 9, y: 3 }];
  assert.ok(checkSensitiveAreaRouting(throughXtal, areas, 'SIGNAL').some((v) => v.id === 'XTAL1'));
  assert.match(checkSensitiveAreaRouting(throughXtal, areas, 'SIGNAL')[0]?.detail ?? '', /sensitive zone/);
  assert.deepEqual(checkSensitiveAreaRouting([{ x: 0, y: 9 }, { x: 2, y: 9 }], areas, 'SIGNAL'), []);
});

/* 0332: class-to-class clearance matrix incl. HV↔LV creepage. */
test('0332 class-to-class clearance matrix applies creepage and overrides symmetrically', () => {
  const classes = [
    { id: 'low-voltage', clearanceMm: 0.2, maxVoltageV: 5 },
    { id: 'high-voltage', clearanceMm: 0.8, maxVoltageV: 250 }
  ];
  const matrix = buildClearanceMatrix(classes);
  assert.ok(requiredClearanceMm(matrix, 'high-voltage', 'low-voltage') >= 1.25, `HV/LV ${requiredClearanceMm(matrix, 'high-voltage', 'low-voltage')}`);
  assert.equal(matrix.cells['high-voltage']?.['low-voltage']?.source, 'creepage');
  assert.equal(requiredClearanceMm(matrix, 'high-voltage', 'high-voltage'), 0.8);
  assert.equal(requiredClearanceMm(matrix, 'low-voltage', 'low-voltage'), 0.2);
  assert.equal(matrix.cells['high-voltage']?.['low-voltage']?.minMm, matrix.cells['low-voltage']?.['high-voltage']?.minMm);
  const overridden = buildClearanceMatrix(classes, [{ a: 'high-voltage', b: 'low-voltage', minMm: 2.5 }]);
  assert.equal(requiredClearanceMm(overridden, 'high-voltage', 'low-voltage'), 2.5);
  assert.equal(overridden.cells['high-voltage']?.['low-voltage']?.source, 'override');
  const unsafe = buildClearanceMatrix(classes, [{ a: 'high-voltage', b: 'low-voltage', minMm: 0.3 }]);
  assert.ok(unsafe.warnings.some((w) => /below required creepage/.test(w)));
  const coated = buildClearanceMatrix(classes, [], { coated: true });
  assert.ok(requiredClearanceMm(coated, 'high-voltage', 'low-voltage') < requiredClearanceMm(matrix, 'high-voltage', 'low-voltage'));
});

/* 0333: real-time clearance halo + length/impedance tooltip model. */
test('0333 interactive route HUD reports clearance halo, status and length/impedance tooltip', () => {
  const rule: RouteNetClassRule = { id: 'default', traceWidthMm: 0.25, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6 };
  const obstacles = [
    { id: 'O1', netId: 'N1', layer: 'F.Cu' as const, segment: { x1: 0, y1: 2, x2: 10, y2: 2 } },
    { id: 'O2', netId: 'N2', layer: 'In1.Cu' as const, segment: { x1: 0, y1: 0, x2: 10, y2: 0 } }
  ];
  const path = [{ x: 0, y: 0 }, { x: 3, y: 4 }];
  const violation = computeRouteHud({ x: 4, y: 2.1, layer: 'F.Cu' }, path, obstacles, rule, { impedanceOhm: 50 });
  assert.equal(violation.status, 'violation');
  assert.equal(violation.haloRadiusMm, 0.2);
  assert.ok(Math.abs(violation.lengthMm - (5 + Math.hypot(1, 1.9))) < 2e-3);
  assert.match(violation.tooltip, /Z0=50/);
  const warn = computeRouteHud({ x: 4, y: 2.25, layer: 'F.Cu' }, path, obstacles, rule);
  assert.equal(warn.status, 'warn');
  const clear = computeRouteHud({ x: 4, y: 8, layer: 'F.Cu' }, path, obstacles, rule);
  assert.equal(clear.status, 'clear');
  const otherLayer = computeRouteHud({ x: 4, y: 0.1, layer: 'F.Cu' }, path, obstacles, rule);
  assert.equal(otherLayer.nearestObstacleId, 'O1', 'In1.Cu obstacle ignored from F.Cu');
  const matrix = buildClearanceMatrix([{ id: 'default', clearanceMm: 0.2 }, { id: 'high-voltage', clearanceMm: 0.8 }]);
  const firstObstacle = obstacles[0];
  assert.ok(firstObstacle);
  const withMatrix = computeRouteHud(
    { x: 4, y: 3, layer: 'F.Cu' },
    path,
    [{ ...firstObstacle, classId: 'high-voltage' }],
    rule,
    { matrix }
  );
  assert.equal(withMatrix.requiredClearanceMm, 0.8);
  assert.equal(withMatrix.status, 'warn');
});

/* 0339: cyclic/impossible clearance rules are rejected before routing. */
test('0339 impossible or contradictory clearance rules are rejected', () => {
  const ok = validateClearanceRules([{ a: 'A', b: 'B', minMm: 0.2 }], { boardDiagonalMm: 100 });
  assert.equal(ok.ok, true);
  assert.equal(ok.normalized.length, 1);
  const negative = validateClearanceRules([{ a: 'A', b: 'B', minMm: -1 }]);
  assert.equal(negative.ok, false);
  assert.match(negative.errors[0] ?? '', /invalid/);
  const inverted = validateClearanceRules([{ a: 'A', b: 'B', minMm: 2, maxMm: 1 }]);
  assert.equal(inverted.ok, false);
  const tooBig = validateClearanceRules([{ a: 'A', b: 'B', minMm: 500 }], { boardDiagonalMm: 100 });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.errors[0] ?? '', /impossible/);
  const selfPair = validateClearanceRules([{ a: 'A', b: 'A', minMm: 0.2 }]);
  assert.equal(selfPair.ok, false);
  const duplicate = validateClearanceRules([
    { a: 'A', b: 'B', minMm: 0.2 },
    { a: 'B', b: 'A', minMm: 0.5 }
  ]);
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.normalized[0]?.minMm, 0.5);
  assert.ok(duplicate.warnings.some((w) => /strictest/.test(w)));
  const cyclic = validateNetClassHierarchy([
    { id: 'A', traceWidthMm: 0.2, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6, extends: 'B' },
    { id: 'B', traceWidthMm: 0.2, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6, extends: 'A' }
  ]);
  assert.equal(cyclic.ok, false);
  assert.ok(cyclic.errors.some((e) => /Cyclic/.test(e)));
  assert.throws(() => resolveNetClass('A', [
    { id: 'A', traceWidthMm: 0.2, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6, extends: 'B' },
    { id: 'B', traceWidthMm: 0.2, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6, extends: 'A' }
  ]), /Cyclic/);
});

/* 0343: net-class assignment audit flags ambiguous names. */
test('0343 net-class audit flags ambiguous names missed by classifyNetName', () => {
  const audit = auditNetClassAssignments(['USB_VCC', 'SPI_SCLK', '48V_RAIL', 'HV_BUS', 'NET-(U1-Pad3)', 'FOO_BAR']);
  const byName = new Map(audit.entries.map((e) => [e.netName, e]));
  assert.equal(byName.get('USB_VCC')?.ambiguous, true);
  assert.deepEqual(new Set(byName.get('USB_VCC')?.matches), new Set(['diff-pair', 'power']));
  assert.equal(byName.get('SPI_SCLK')?.ambiguous, false);
  assert.equal(byName.get('SPI_SCLK')?.confidence, 'high');
  assert.equal(byName.get('48V_RAIL')?.ambiguous, true);
  assert.match(byName.get('48V_RAIL')?.reason ?? '', /unlisted voltage/);
  assert.equal(byName.get('HV_BUS')?.assignedClassId, 'high-voltage');
  assert.equal(byName.get('NET-(U1-Pad3)')?.confidence, 'high');
  assert.equal(byName.get('FOO_BAR')?.confidence, 'medium');
  assert.ok(audit.ambiguousCount >= 2);
  assert.match(audit.summary, /6 net\(s\) audited/);
});

/* 0344: custom net-class rules override defaults and persist in project files. */
test('0344 custom net-class rules override defaults with priority and persist', () => {
  const rules = [
    { id: 'r1', pattern: '^VCC_', classId: 'analog', priority: 1 },
    { id: 'r2', pattern: '^VCC_', classId: 'high-voltage', priority: 5 },
    { id: 'r3', pattern: '^GND$', classId: 'analog', priority: 99, enabled: false },
    { id: 'r4', pattern: '[invalid', classId: 'power' }
  ];
  const res = resolveNetClassWithOverrides('VCC_CLEAN', rules);
  assert.equal(res.classId, 'high-voltage', 'higher priority rule wins');
  assert.equal(res.source, 'custom');
  assert.equal(res.ruleId, 'r2');
  assert.equal(resolveNetClassWithOverrides('GND', rules).classId, 'power', 'disabled rule ignored → default classifier');
  const invalid = resolveNetClassWithOverrides('VCC_X', [{ id: 'bad', pattern: '[', classId: 'power' }]);
  assert.equal(invalid.source, 'default');
  assert.ok(invalid.errors.some((e) => /invalid pattern/.test(e)));
  const unknown = resolveNetClassWithOverrides('X', [{ id: 'u', pattern: '^X$', classId: 'nope' }]);
  assert.ok(unknown.errors.some((e) => /unknown class/.test(e)));
  const json = serializeNetClassRules(rules.slice(0, 3));
  const back = deserializeNetClassRules(json);
  assert.deepEqual(back.errors, []);
  assert.equal(back.rules.length, 3);
  assert.equal(back.rules[1]?.priority, 5);
  assert.equal(back.rules[2]?.enabled, false);
  assert.deepEqual(deserializeNetClassRules('not json').errors.length, 1);
  assert.deepEqual(deserializeNetClassRules('{"a":1}').errors, ['Net-class rules must be a JSON array.']);
});

/* 0347: single-layer and 2-layer modes never allow inner-layer tracks. */
test('0347 single/2-layer routing guards reject unauthorized inner layers', () => {
  assert.deepEqual(stackupLayersFor(2), ['F.Cu', 'B.Cu']);
  assert.deepEqual(stackupLayersFor(4), ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu']);
  assert.deepEqual(stackupLayersFor(6), ['F.Cu', 'In1.Cu', 'In2.Cu', 'In3.Cu', 'In4.Cu', 'B.Cu']);
  assert.equal(stackupLayersFor(8).length, 8);
  assert.equal(assertRoutableLayer('F.Cu', 2).ok, true);
  assert.equal(assertRoutableLayer('B.Cu', 2).ok, true);
  const innerOnTwo = assertRoutableLayer('In1.Cu', 2);
  assert.equal(innerOnTwo.ok, false);
  assert.match(innerOnTwo.error ?? '', /not enabled/);
  assert.equal(assertRoutableLayer('In1.Cu', 4).ok, true);
  assert.equal(assertRoutableLayer('In3.Cu', 4).ok, false);
  assert.equal(assertRoutableLayer('In3.Cu', 6).ok, true);
  assert.equal(assertRoutableLayer('In5.Cu', 6).ok, false);
  assert.equal(assertRoutableLayer('In5.Cu', 8).ok, true);
});

test('deterministic path keys are locale-independent and order-stable', () => {
  assert.equal(deterministicPathKey([{ x: 1.23456, y: 2 }, { x: 3, y: 4.5 }]), '1.2346,2;3,4.5');
});
