import test from 'node:test';
import assert from 'node:assert/strict';
import type { CircuitInstance, ComponentDef, Netlist } from '../src/types/schemarick.d.ts';
import {
  dpiRasterScale,
  exportIpcD356,
  exportKicadNetlist,
  exportSpiceNetlist,
  keepSvgTextReadable,
  renderPcbSvg,
  renderSchematicSvg,
  transformSchematicPoint,
  type LogicFmtLike
} from '../src/studio/schematic.ts';
import {
  annotateInstances,
  canonicalNetlistFromNets,
  checkDuplicateRefdes,
  computeErcFocus,
  diffAnnotationSets,
  evaluateErcReleaseGate,
  gatePcbTransfer,
  netlistChecksum,
  compareNetlistChecksums,
  summarizeErcSeverities,
  swapGateUnits,
  swapPinAssignments,
  type AnnotationInstance,
  type PcbTransferPart
} from '../src/studio/schematic-tools.ts';
import {
  collectNetClassAssignments,
  detectSheetCycles,
  parseNetClassDirective,
  type SheetEdge
} from '../src/studio/eda-format-tools.ts';
import { HistoryManager } from '../src/studio/history.ts';
import SIM from '../src/studio-sim.ts';
import type { StudioSimApi, StudioSimInstance, StudioSimState } from '../src/studio-sim-types.ts';

const sim = SIM as unknown as StudioSimApi;
function requireInstance(inst: StudioSimInstance | null): StudioSimInstance {
  assert.ok(inst, 'expected simulation instance to be created');
  return inst;
}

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

/* ------------------- 0201: one canonical netlist for all consumers ------------------- */

function netlistOf(groups: Array<Array<{ inst: string; pin: string }>>): Netlist {
  const list = groups.map((pins) => ({ pins, volts: null as number | null }));
  const index = new Map<string, number>();
  list.forEach((net, i) => net.pins.forEach((pin) => index.set(`${pin.inst}:${pin.pin}`, i)));
  return { list, netOf: (instId, pinId) => index.get(`${instId}:${pinId}`) ?? -1 };
}

test('0201: one canonical netlist drives ERC, schematic, PCB and every exporter identically', () => {
  const instances: CircuitInstance[] = [
    { id: 'a', k: 'R1', slug: 'r-1k', x: 0, y: 0, params: { ohms: 1000 } },
    { id: 'b', k: 'R2', slug: 'r-1k', x: 100, y: 0, params: { ohms: 2200 } }
  ];
  const wires = [{ a: { inst: 'a', pin: '1' }, b: { inst: 'b', pin: '1' } }];
  const nets = netlistOf([
    [{ inst: 'a', pin: '1' }, { inst: 'b', pin: '1' }],
    [{ inst: 'a', pin: '2' }],
    [{ inst: 'b', pin: '2' }]
  ]);

  const canonical = canonicalNetlistFromNets(nets);
  assert.deepEqual(canonical.groups, [
    { id: 0, pins: ['a:1', 'b:1'] },
    { id: 1, pins: ['a:2'] },
    { id: 2, pins: ['b:2'] }
  ]);
  // Net ids and group order do not affect the canonical checksum used for PCB parity.
  const renumbered = netlistOf([
    [{ inst: 'b', pin: '2' }],
    [{ inst: 'a', pin: '1' }, { inst: 'b', pin: '1' }],
    [{ inst: 'a', pin: '2' }]
  ]);
  assert.equal(canonicalNetlistFromNets(renumbered).checksum, canonical.checksum);
  assert.equal(canonical.checksum, netlistChecksum({ groups: canonical.groups }));

  const spice = exportSpiceNetlist(instances, nets, bySlug);
  assert.match(spice, /R_R1 N0 N1 1000/);
  assert.match(spice, /R_R2 N0 N2 2200/);

  const kicad = exportKicadNetlist(instances, nets, bySlug, fmt);
  const n0Block = kicad.split('    (net ').find((block) => block.includes('(name "N0")')) ?? '';
  assert.match(n0Block, /\(ref "R1"\) \(pin "1"\)/);
  assert.match(n0Block, /\(ref "R2"\) \(pin "1"\)/);

  const ipc = exportIpcD356(instances, nets, bySlug, null);
  assert.equal((ipc.match(/317N0\s/g) ?? []).length, 2);

  const schSvg = renderSchematicSvg(instances, wires, nets, bySlug, fmt) as string;
  const pcbSvg = renderPcbSvg(instances, wires, nets, bySlug, fmt, null, false, 0, { showRatsnest: true }) as string;
  assert.ok((schSvg.match(/Net N0/g) ?? []).length >= 1, 'schematic wire agrees on net N0');
  assert.ok((pcbSvg.match(/Net N0/g) ?? []).length >= 2, 'both PCB pads agree on net N0');
  assert.equal(nets.netOf('a', '1'), nets.netOf('b', '1'));
});

/* --------------------- 0209: crossing wires are not junctions --------------------- */

test('0209: crossing wires without a junction dot never merge electrically', () => {
  const st: StudioSimState = sim.createState();
  const r1 = requireInstance(sim.newInstance(st, 'resistor', 0, 0, { ohms: 100 }, 'r1', 0));
  const r2 = requireInstance(sim.newInstance(st, 'resistor', 100, 0, { ohms: 200 }, 'r2', 0));
  const r3 = requireInstance(sim.newInstance(st, 'resistor', 200, 0, { ohms: 300 }, 'r3', 0));
  const r4 = requireInstance(sim.newInstance(st, 'resistor', 300, 0, { ohms: 400 }, 'r4', 0));
  const r5 = requireInstance(sim.newInstance(st, 'resistor', 400, 0, { ohms: 500 }, 'r5', 0));
  const r6 = requireInstance(sim.newInstance(st, 'resistor', 500, 0, { ohms: 600 }, 'r6', 0));
  const free = (x: number, y: number) => ({ inst: null, pin: null, x, y });

  // Two drawn paths cross at (50,50) via a shared waypoint: visual crossing, no junction.
  st.wires.push({ a: { inst: r1.id, pin: '1' }, b: free(0, 100), waypoints: [[50, 50]] });
  st.wires.push({ a: { inst: r2.id, pin: '1' }, b: free(100, 0), waypoints: [[50, 50]] });
  st.wires.push({ a: { inst: r3.id, pin: '1' }, b: free(200, 200) });
  sim.invalidateTopology(st);
  let nets = sim.buildNets(st);
  assert.notEqual(nets.netOf(r1.id, '1'), nets.netOf(r2.id, '1'), 'shared crossing point does not join');
  assert.notEqual(nets.netOf(r1.id, '1'), nets.netOf(r3.id, '1'));

  // An explicit junction (free end landing exactly on the waypoint) does join.
  st.wires.push({ a: { inst: r4.id, pin: '1' }, b: free(50, 50) });
  sim.invalidateTopology(st);
  nets = sim.buildNets(st);
  assert.equal(nets.netOf(r4.id, '1'), nets.netOf(r1.id, '1'));

  // Endpoint-to-endpoint coincidence is a real T junction; other coordinates stay separate.
  st.wires.push({ a: { inst: r5.id, pin: '1' }, b: free(300, 300) });
  st.wires.push({ a: { inst: r6.id, pin: '1' }, b: free(300, 300) });
  sim.invalidateTopology(st);
  nets = sim.buildNets(st);
  assert.equal(nets.netOf(r5.id, '1'), nets.netOf(r6.id, '1'));
  assert.notEqual(nets.netOf(r1.id, '1'), nets.netOf(r5.id, '1'));

  // The canonical extractor handles the simulator's real string pin keys too.
  const canonical = canonicalNetlistFromNets(nets as unknown as Netlist);
  assert.ok(canonical.groups.some((g) => g.pins.includes(`${r5.id}:1`) && g.pins.includes(`${r6.id}:1`)));
  assert.ok(!canonical.groups.some((g) => g.pins.includes(`${r1.id}:1`) && g.pins.includes(`${r2.id}:1`)));
});

/* ----------------------- 0225/0226: PCB transfer hard gate ----------------------- */

test('0225/0226: PCB transfer is blocked on missing footprints, pad mismatches and unverifiable parts', () => {
  const pads: Record<string, string[]> = {
    R_0805: ['1', '2'],
    'SOIC-8': ['1', '2', '3', '4', '5', '6', '7', '8'],
    'DIP-8': ['1', '2', '3', '4']
  };
  const parts: PcbTransferPart[] = [
    { id: 'a', k: 'R1', slug: 'r-1k', footprint: 'R_0805', symbolPins: ['1', '2'] },
    { id: 'b', k: 'U1', slug: 'opamp', footprint: 'SOIC-8', symbolPins: ['1', '2', '3', '4', '5', '6', '7', '8'] },
    { id: 'c', k: 'R2', slug: 'r-1k', symbolPins: ['1', '2'] },
    { id: 'd', k: 'U2', slug: 'opamp', footprint: 'DIP-8', symbolPins: ['1', '2', '3'] },
    { id: 'e', k: 'U3', slug: 'opamp', footprint: 'SOIC-8', symbolPins: ['1', '2'] },
    { id: 'f', k: 'J1', slug: 'conn', footprint: 'HDR_1x2', symbolPins: ['1', '2'] }
  ];
  const gate = gatePcbTransfer(parts, { resolvePads: (_part, footprint) => pads[footprint] });
  assert.equal(gate.blocked, true);
  assert.deepEqual(gate.footprintIssues.map((issue) => issue.location?.instanceId), ['c']);
  assert.deepEqual(gate.pinPadIssues.map((issue) => issue.instanceId).sort(), ['d', 'e']);
  assert.deepEqual(gate.pinPadIssues.find((issue) => issue.instanceId === 'd')?.extraPads, ['4']);
  assert.deepEqual(gate.pinPadIssues.find((issue) => issue.instanceId === 'e')?.extraPads, ['3', '4', '5', '6', '7', '8']);
  assert.deepEqual(gate.unverified.map((u) => u.instanceId), ['f']);
  assert.match(gate.summary, /blocked/);

  const clean = gatePcbTransfer(parts.slice(0, 2), { resolvePads: (_part, footprint) => pads[footprint] });
  assert.equal(clean.ok, true);
  assert.equal(clean.blocked, false);

  const noPadData = gatePcbTransfer([parts[0] as PcbTransferPart]);
  assert.equal(noPadData.blocked, true);
  assert.equal(noPadData.unverified[0]?.instanceId, 'a');
});

/* --------------------- 0228: net-class directives on schematic nets --------------------- */

test('0228: net-class directives resolve through the netlist and never merge silently', () => {
  assert.equal(parseNetClassDirective('CLK').isDirective, false);
  assert.equal(parseNetClassDirective('@class:Power').classId, 'power');
  assert.match(parseNetClassDirective('@class:').error ?? '', /missing a class id/);
  assert.match(parseNetClassDirective('@class:bad id').error ?? '', /Invalid net-class id/);

  const nets = netlistOf([
    [{ inst: 'u1', pin: 'CLK' }],
    [{ inst: 'u2', pin: 'D+' }]
  ]);
  const labels = {
    '@class:high-speed': ['u1.CLK'],
    '@class:diff-pair': ['u2.D+'],
    CLK: ['u1.CLK'],
    '@class:': ['u1.CLK'],
    '@class:bogus id': ['u1.CLK'],
    '@class:power': ['ghost.1']
  };
  const collected = collectNetClassAssignments(labels, nets.netOf);
  assert.deepEqual(collected.assignments, [
    { netIndex: 0, classId: 'high-speed', labels: ['@class:high-speed'] },
    { netIndex: 1, classId: 'diff-pair', labels: ['@class:diff-pair'] }
  ]);
  assert.ok(collected.errors.some((e) => /missing a class id/.test(e)));
  assert.ok(collected.errors.some((e) => /Invalid net-class id/.test(e)));
  assert.ok(collected.errors.some((e) => /unconnected pin/.test(e)));

  const conflict = collectNetClassAssignments(
    { '@class:high-speed': ['u1.CLK'], '@class:power': ['u1.CLK'] },
    nets.netOf
  );
  assert.ok(conflict.errors.some((e) => /conflicting net-class directives/.test(e)));
  assert.equal(conflict.assignments[0]?.classId, 'high-speed');
});

/* --------------------- 0238: undo/redo keeps invisible metadata --------------------- */

test('0238: schematic undo/redo preserves hidden power pins and invisible metadata', () => {
  interface Doc {
    instances: Array<Record<string, unknown>>;
    wires: Array<Record<string, unknown>>;
    sheets: Array<Record<string, unknown>>;
  }
  const base: Doc = {
    instances: [
      {
        k: 'U1A',
        slug: 'opamp',
        hiddenPins: ['VCC', 'GND'],
        meta: { invisible: true, powerUnit: 'P', locked: false, note: '' }
      }
    ],
    wires: [{ a: { k: 'U1A', pin: 'VCC' }, b: { k: 'U1A', pin: 'VDD' } }],
    sheets: [{ id: 's1', meta: { invisible: true, color: '#000000' } }]
  };
  const edited: Doc = structuredClone(base);
  (edited.instances[0] as { hiddenPins: string[] }).hiddenPins = ['VCC', 'GND', 'VSS'];
  (edited.instances[0] as { meta: Record<string, unknown> }).meta = {
    invisible: false,
    powerUnit: 'P',
    locked: true,
    note: 'edited'
  };

  const history = new HistoryManager<Doc>(10);
  history.push(base);
  assert.deepEqual(history.undo(edited), base);
  assert.deepEqual(history.redo(base), edited);

  const gesture = new HistoryManager<Doc>(10);
  gesture.beginGesture(base);
  assert.deepEqual(gesture.cancelGesture(), base);

  const changed = new HistoryManager<Doc>(10);
  changed.push(base);
  const metaOnly: Doc = structuredClone(base);
  (metaOnly.instances[0] as { meta: Record<string, unknown> }).meta.invisible = false;
  assert.equal(changed.pushIfChanged(metaOnly), true, 'a metadata-only edit is a real undo entry');
  assert.equal(changed.pushIfChanged(metaOnly), false);
});

