import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPcbSync,
  carryNetClassesToPcb,
  planSchematicPcbSync
} from '../src/studio/pcb-sync.ts';
import {
  DEFAULT_ROUTE_CLASSES,
  type RouteBoard,
  type RoutedTrack,
  type RoutedVia
} from '../src/studio/pcb-route-engine.ts';
import { collectNetClassAssignments } from '../src/studio/eda-format-tools.ts';

const track = (id: string, netId: string, extra: Partial<RoutedTrack> = {}): RoutedTrack => ({
  id,
  netId,
  layer: 'F.Cu',
  x1: 0,
  y1: 0,
  x2: 10,
  y2: 0,
  widthMm: 0.25,
  owner: 'user',
  ...extra
});

const via = (id: string, netId: string): RoutedVia => ({
  id,
  netId,
  x: 0,
  y: 0,
  fromLayer: 'F.Cu',
  toLayer: 'B.Cu',
  drillMm: 0.3,
  padMm: 0.6,
  owner: 'user'
});

test('0222: schematic sync never deletes PCB routing without confirmation and a diff summary', () => {
  const current = {
    tracks: [track('t1', 'NET_A'), track('t2', 'NET_B'), track('t3', 'NET_B')],
    vias: [via('v1', 'NET_B'), via('v2', 'NET_A')]
  };
  const next = [{ id: 'NET_A', name: 'A' }];

  const plan = planSchematicPcbSync(current, next);
  assert.equal(plan.ok, false);
  assert.equal(plan.requiresConfirmation, true);
  assert.deepEqual(plan.orphanNetIds, ['NET_B']);
  assert.deepEqual(plan.deletedTracks, []);
  assert.deepEqual(plan.deletedVias, []);
  assert.equal(plan.keptTracks.length, 3);
  assert.match(plan.summary[0] ?? '', /2 track\(s\) and 1 via\(s\)/);
  assert.match(plan.summary.join('\n'), /confirmation is required/i);
  assert.throws(() => applyPcbSync(plan), /confirmation/);

  const confirmed = planSchematicPcbSync(current, next, { confirmed: true });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.requiresConfirmation, false);
  assert.deepEqual(confirmed.deletedTracks.map((t) => t.id), ['t2', 't3']);
  assert.deepEqual(confirmed.deletedVias.map((v) => v.id), ['v1']);
  assert.deepEqual(confirmed.keptTracks.map((t) => t.id), ['t1']);
  assert.deepEqual(applyPcbSync(confirmed), { tracks: [current.tracks[0]], vias: [current.vias[1]] });
  assert.match(confirmed.summary[0] ?? '', /Confirmed/);

  // Explicitly kept (mechanical/antenna) nets are not treated as orphans.
  const kept = planSchematicPcbSync(current, next, { keepNetIds: ['NET_B'] });
  assert.equal(kept.requiresConfirmation, false);
  assert.equal(kept.ok, true);

  // Nothing orphaned: sync is a no-op without prompting.
  const clean = planSchematicPcbSync({ tracks: [track('x', 'N1')], vias: [] }, [{ id: 'N1' }]);
  assert.equal(clean.ok, true);
  assert.equal(clean.requiresConfirmation, false);
  assert.match(clean.summary[0] ?? '', /No routing would be removed/);
});

test('0228: schematic net-class directives are carried onto PCB nets without mutating input', () => {
  const board: RouteBoard = {
    width: 100,
    height: 80,
    layers: ['F.Cu', 'B.Cu'],
    nets: [
      { id: 'n1', name: 'CLK', classId: 'default', pads: [{ x: 0, y: 0 }] },
      { id: 'n2', name: 'USB_P', classId: 'default', pads: [{ x: 1, y: 1 }] },
      { id: 'n3', name: 'GND', classId: 'power', pads: [{ x: 2, y: 2 }] }
    ],
    tracks: [],
    vias: [],
    netClassRules: [...DEFAULT_ROUTE_CLASSES]
  };
  const netNames = new Map([
    [0, 'CLK'],
    [1, 'USB_P'],
    [2, 'GHOST'],
    [3, 'GND']
  ]);
  const carried = carryNetClassesToPcb(
    board,
    [
      { netIndex: 0, classId: 'high-speed' },
      { netIndex: 1, classId: 'diff-pair' },
      { netIndex: 2, classId: 'analog' },
      { netIndex: 3, classId: 'not-a-class' }
    ],
    netNames
  );
  assert.deepEqual(carried.applied, [
    { netName: 'CLK', classId: 'high-speed' },
    { netName: 'USB_P', classId: 'diff-pair' }
  ]);
  assert.deepEqual(carried.unmatched, [{ netIndex: 2, netName: 'GHOST', classId: 'analog' }]);
  assert.deepEqual(carried.unknownClasses, ['not-a-class']);
  assert.equal(carried.board.nets.find((net) => net.name === 'CLK')?.classId, 'high-speed');
  assert.equal(board.nets.find((net) => net.name === 'CLK')?.classId, 'default', 'input board untouched');

  // End-to-end: directive labels -> canonical net indices -> PCB net classes.
  const nets = {
    list: [
      { pins: ['u1:CLK', 'u2:CLK'], volts: null },
      { pins: ['u1:D+'], volts: null }
    ],
    netOf: (instId: string, pinId: string) => {
      const key = `${instId}:${pinId}`;
      const index = nets.list.findIndex((net) => net.pins.includes(key));
      return index;
    }
  };
  const collected = collectNetClassAssignments(
    { '@class:high-speed': ['u1.CLK', 'u2.CLK'], '@class:diff-pair': ['u1.D+'] },
    nets.netOf
  );
  assert.deepEqual(collected.errors, []);
  const endToEnd = carryNetClassesToPcb(
    board,
    collected.assignments,
    new Map([
      [0, 'CLK'],
      [1, 'USB_P']
    ])
  );
  assert.deepEqual(endToEnd.applied, [
    { netName: 'CLK', classId: 'high-speed' },
    { netName: 'USB_P', classId: 'diff-pair' }
  ]);
});
