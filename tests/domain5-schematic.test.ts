import test from 'node:test';
import assert from 'node:assert/strict';
import type { CircuitInstance, ComponentDef } from '../src/types/schemarick.d.ts';
import {
  dpiRasterScale,
  keepSvgTextReadable,
  renderSchematicSvg,
  transformSchematicPoint,
  type LogicFmtLike
} from '../src/studio/schematic.ts';
import {
  annotateInstances,
  checkDuplicateRefdes,
  computeErcFocus,
  diffAnnotationSets,
  evaluateErcReleaseGate,
  netlistChecksum,
  compareNetlistChecksums,
  summarizeErcSeverities,
  swapGateUnits,
  swapPinAssignments,
  type AnnotationInstance
} from '../src/studio/schematic-tools.ts';
import { detectSheetCycles, type SheetEdge } from '../src/studio/eda-format-tools.ts';

const fmt: LogicFmtLike = {
  fmtOhms: (o) => `${o}Ω`,
  fmtFarad: (f) => `${f}F`,
  fmtHenry: (h) => `${h}H`
};

const resistorDef: ComponentDef = {
  slug: 'r-1k',
  name: 'Resistor',
  cat: 'Passive Components',
  pins: [
    { id: '1', name: '1', type: 'passive' },
    { id: '2', name: '2', type: 'passive' }
  ],
  sim: { behavior: 'resistor' }
};
const bySlug = new Map<string, ComponentDef>([['r-1k', resistorDef]]);

test('0227: rotated/mirrored symbol labels are counter-transformed and pins move with the symbol', () => {
  const wrapped = keepSvgTextReadable('<text x="10" y="20" font-size="9">Hi</text>', 180, false);
  assert.match(wrapped, /<g transform="translate\(10 20\) rotate\(-180\) translate\(-10 -20\)">/);
  assert.match(wrapped, />Hi<\/text>/);

  const flipped = keepSvgTextReadable('<text x="10" y="20">Hi</text>', 0, true);
  assert.match(flipped, /translate\(10 20\) scale\(-1 1\) translate\(-10 -20\)/);

  const unchanged = '<text x="1" y="2">A</text>';
  assert.equal(keepSvgTextReadable(unchanged, 0, false), unchanged);
  assert.deepEqual(transformSchematicPoint({ x: 1, y: 0 }, { x: 5, y: 5 }, 90), { x: 5, y: 6 });
  assert.deepEqual(transformSchematicPoint({ x: 2, y: 3 }, { x: 0, y: 0 }, 0, true), { x: -2, y: 3 });

  const instances: CircuitInstance[] = [
    { id: 'a', k: 'R1', slug: 'r-1k', x: 0, y: 0, params: {} },
    { id: 'b', k: 'R2', slug: 'r-1k', x: 0, y: 0, params: {} }
  ];
  const svg = renderSchematicSvg(
    instances,
    [{ a: { inst: 'a', pin: '1' }, b: { inst: 'b', pin: '1' } }],
    null,
    bySlug,
    fmt,
    { a: { x: 0, y: 0, rot: 90 }, b: { x: 200, y: 0 } }
  ) as string;
  assert.match(svg, /<g transform="translate\(0 0\) rotate\(90\)"/);
  // pin 1 of the rotated resistor is local (0,18) -> absolute (-18,0)
  assert.match(svg, /M-18 0 /);
});

test('0248: DPI raster scale maps 300/600 print DPI deterministically', () => {
  assert.equal(dpiRasterScale(300), 3.125);
  assert.equal(dpiRasterScale(600), 6.25);
  assert.equal(dpiRasterScale(96), 1);
  assert.equal(dpiRasterScale(Number.NaN), 1);
  assert.equal(dpiRasterScale(-5), 1);
  assert.equal(dpiRasterScale(300, 72), 4.167);
});

test('0234: ERC severity summary handles ErcIssue and ErcFinding shapes', () => {
  assert.deepEqual(summarizeErcSeverities([]), { error: 0, warning: 0, info: 0, total: 0, label: 'OK' });
  const summary = summarizeErcSeverities([
    { severity: 'error' },
    { severity: 'warning' },
    { severity: 'info' },
    { kind: 'warn' }
  ]);
  assert.equal(summary.error, 1);
  assert.equal(summary.warning, 2);
  assert.equal(summary.info, 1);
  assert.equal(summary.label, '4 (1E/2W/1I)');
});

test('0234: ERC release gate blocks errors and optionally warnings', () => {
  const gate = evaluateErcReleaseGate([
    { rule: 'X', severity: 'error', message: 'bad' },
    { rule: 'Y', severity: 'warning', message: 'meh' }
  ]);
  assert.equal(gate.pass, false);
  assert.equal(gate.blockers.length, 1);
  assert.equal(gate.warnings.length, 1);
  assert.equal(evaluateErcReleaseGate([{ rule: 'Y', severity: 'warning', message: 'meh' }]).pass, true);
  assert.equal(
    evaluateErcReleaseGate([{ rule: 'Y', severity: 'warning', message: 'meh' }], { allowWarnings: false }).pass,
    false
  );
  assert.equal(
    evaluateErcReleaseGate([{ rule: 'VALUE_AMBIGUOUS', severity: 'warning', message: 'x' }], {
      profile: 'strict-industrial'
    }).pass,
    false
  );
});

test('0235: ERC focus computes zoom/pan around the finding box', () => {
  const target = computeErcFocus({ net: 3, x: 100, y: 100, w: 50, h: 20 }, { width: 1000, height: 600 }, 1, 2);
  assert.equal(target.net, 3);
  assert.equal(target.centerX, 125);
  assert.equal(target.centerY, 110);
  assert.equal(target.zoom, 2);
  assert.equal(target.panX, 750);
  assert.equal(target.panY, 380);

  const noBox = computeErcFocus({ net: 1 }, { width: 1000, height: 600 }, 1.5, 2);
  assert.equal(noBox.zoom, 1.5);
  assert.equal(noBox.panX, null);
  assert.equal(noBox.panY, null);
  assert.equal(computeErcFocus({ net: -4 }, { width: 0, height: 0 }).net, null);
  assert.equal(computeErcFocus({ x: 0, y: 0 }, { width: 0, height: 0 }, 1, 99).zoom, 4);
});

test('0221: annotation diff reports additions, removals, field changes, and duplicate refs', () => {
  const forward = diffAnnotationSets(
    [
      { ref: 'R1', slug: 'resistor', footprint: '0805' },
      { ref: 'R2', slug: 'resistor', footprint: '0805' }
    ],
    [
      { ref: 'R1', slug: 'resistor', footprint: '0603' },
      { ref: 'R3', slug: 'capacitor', footprint: '0603' }
    ]
  );
  assert.deepEqual(forward.added.map((e) => e.ref), ['R3']);
  assert.deepEqual(forward.removed.map((e) => e.ref), ['R2']);
  assert.deepEqual(forward.changed.map((e) => e.ref), ['R1']);
  assert.deepEqual(forward.changed[0]?.fields, ['footprint']);
  assert.match(forward.summary, /1 added, 1 removed, 1 changed/);

  const withDuplicates = diffAnnotationSets([{ ref: 'R1' }, { ref: 'R1' }], []);
  assert.deepEqual(withDuplicates.duplicateRefs, ['R1']);

  const backward = diffAnnotationSets([{ ref: 'R3' }], [{ ref: 'R1' }, { ref: 'R3' }]);
  assert.deepEqual(backward.added.map((e) => e.ref), ['R1']);
  assert.deepEqual(backward.removed, []);
  assert.equal(backward.unchanged, 1);
});

test('0237: gate swap preserves the base ref, swaps units, and emits back-annotation', () => {
  const result = swapGateUnits(
    [
      { instanceId: 'a', k: 'U1A', unit: 'A', partGroup: 'g', pinNets: { '1': 'CLK', '2': 'D0' } },
      { instanceId: 'b', k: 'U1B', unit: 'B', partGroup: 'g', pinNets: { '1': 'D1', '2': 'D2' } }
    ],
    'a',
    'b'
  );
  assert.equal(result.ok, true);
  assert.equal(result.instances.find((i) => i.instanceId === 'a')?.k, 'U1B');
  assert.equal(result.instances.find((i) => i.instanceId === 'b')?.k, 'U1A');
  assert.deepEqual(result.backAnnotation, [
    { instanceId: 'a', from: 'A', to: 'B' },
    { instanceId: 'b', from: 'B', to: 'A' }
  ]);

  const mismatch = swapGateUnits(
    [
      { instanceId: 'a', k: 'U1A', unit: 'A', partGroup: 'g', pinNets: { '1': 'CLK' } },
      { instanceId: 'b', k: 'U1B', unit: 'B', partGroup: 'g', pinNets: { '9': 'X' } }
    ],
    'a',
    'b'
  );
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.errors.join(' '), /different pin sets/);

  const missing = swapGateUnits([{ instanceId: 'a', k: 'U1A', unit: 'A' }], 'a', 'zzz');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join(' '), /must exist/);

  const pinSwap = swapPinAssignments(
    [
      { instanceId: 'u1', pin: '1', net: 'CLK' },
      { instanceId: 'u1', pin: '2', net: 'D0' }
    ],
    'u1',
    '1',
    '2'
  );
  assert.equal(pinSwap.ok, true);
  assert.deepEqual(pinSwap.assignments, [
    { instanceId: 'u1', pin: '1', net: 'D0' },
    { instanceId: 'u1', pin: '2', net: 'CLK' }
  ]);
  assert.deepEqual(pinSwap.backAnnotation, [
    { instanceId: 'u1', pin: '1', from: 'CLK', to: 'D0' },
    { instanceId: 'u1', pin: '2', from: 'D0', to: 'CLK' }
  ]);
  assert.equal(swapPinAssignments([{ instanceId: 'u1', pin: '1', net: 'CLK' }], 'u1', '1', '9').ok, false);
  assert.equal(
    swapPinAssignments(
      [
        { instanceId: 'u1', pin: '1', net: 'CLK' },
        { instanceId: 'u1', pin: '2', net: 'CLK' }
      ],
      'u1',
      '1',
      '2'
    ).ok,
    false
  );
});

test('0241: netlist checksum parity is order/net-id independent and reports pin moves', () => {
  const a = {
    groups: [
      { id: 0, pins: ['R1.1', 'C1.1', 'R1.1'] },
      { id: 1, pins: ['R1.2'] }
    ]
  };
  const b = {
    groups: [
      { id: 9, pins: ['R1.2'] },
      { id: 7, pins: ['C1.1', 'R1.1'] }
    ]
  };
  assert.equal(netlistChecksum(a), netlistChecksum(b));
  const same = compareNetlistChecksums(a, b);
  assert.equal(same.equal, true);
  assert.deepEqual(same.onlyInA, []);
  assert.deepEqual(same.onlyInB, []);
  assert.deepEqual(same.moved, []);

  const c = {
    groups: [
      { id: 0, pins: ['R1.1'] },
      { id: 1, pins: ['C1.1', 'R1.2'] }
    ]
  };
  const diff = compareNetlistChecksums(a, c);
  assert.equal(diff.equal, false);
  assert.deepEqual(diff.onlyInA, []);
  assert.deepEqual(diff.onlyInB, []);
  assert.deepEqual(diff.moved.map((m) => m.pin), ['C1.1', 'R1.1', 'R1.2']);

  const different = compareNetlistChecksums({ groups: [{ pins: ['R1.1'] }] }, { groups: [{ pins: ['R2.1'] }] });
  assert.deepEqual(different.onlyInA, ['R1.1']);
  assert.deepEqual(different.onlyInB, ['R2.1']);

  assert.equal(netlistChecksum({ groups: [] }), netlistChecksum({ groups: [{ pins: [] }, { pins: ['  '] }] }));
});

test('0239: 60-sheet hierarchy and 5,000 components run without stack overflow inside the time budget', () => {
  const edges: SheetEdge[] = [];
  for (let i = 0; i < 60; i++) {
    edges.push({ sheet: `sheet${i}`, children: i < 59 ? [`sheet${i + 1}`, `shared${i % 7}`] : [`shared${i % 7}`] });
  }
  const instances: CircuitInstance[] = Array.from({ length: 5000 }, (_, i) => ({
    id: `i${i}`,
    k: `R${i % 500}`,
    slug: 'r-1k',
    x: (i % 100) * 20,
    y: Math.floor(i / 100) * 20,
    params: {}
  }));

  const started = performance.now();
  const cycles = detectSheetCycles(edges);
  assert.deepEqual(cycles.cycles, []);

  const duplicates = checkDuplicateRefdes(instances.map((inst) => ({ id: inst.id, k: inst.k })));
  assert.equal(duplicates.length, 500);

  const annotated = annotateInstances(instances as AnnotationInstance[]);
  assert.equal(annotated.length, 5000);
  assert.equal(new Set(annotated.map((i) => i.k)).size, 5000);

  const svg = renderSchematicSvg(instances, [], null, bySlug, fmt);
  assert.equal(typeof svg, 'string');
  assert.ok((svg as string).length > 1000);

  const elapsed = performance.now() - started;
  assert.ok(elapsed < 15_000, `large schematic pipeline took ${elapsed.toFixed(0)} ms`);
});
