// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGamepadPresetPcbSeed,
  planCircuitToPcbCopperSync,
  projectCircuitToPcbScene
} from '../src/studio/pcb-board-bridge.ts';
import {
  formatEngineeringFarads,
  isBreadboardCarrierSlug,
  parseEngineeringValueString
} from '../src/studio/pcb-footprint-mapper.ts';
import { EMPTY_PCB_STATE } from '../src/studio/project-store.ts';
import {
  cmdAddFreePcbTrack,
  cmdAddPartFromAnyView,
  cmdAddPcbVia,
  cmdConnectPinsBidirectional,
  cmdDeletePartsEverywhere,
  cmdDeletePcbTrack,
  cmdDuplicatePartsEverywhere,
  cmdSetPcbOutlinePreset,
  cmdTransformPcbParts,
  cmdUpdatePartEverywhere,
  type SyncCircuitState
} from '../src/studio/studio-sync-commands.ts';
import type { ComponentDef } from '../src/types/schemarick.d.ts';

const MOCK_CATALOG = new Map<string, ComponentDef>([
  [
    'arduino-uno',
    {
      slug: 'arduino-uno',
      name: 'Arduino Uno R3',
      cat: 'Microcontrollers',
      pins: [
        { id: 'D9', name: 'D9', type: 'pwm' },
        { id: '5V', name: '5V', type: 'power' },
        { id: 'GND', name: 'GND', type: 'gnd' }
      ],
      sim: { behavior: 'controller' }
    }
  ],
  [
    'resistor',
    {
      slug: 'resistor',
      name: 'Resistor',
      cat: 'Passive Components',
      pins: [
        { id: '1', name: '1', type: 'passive' },
        { id: '2', name: '2', type: 'passive' }
      ],
      sim: { behavior: 'resistor', params: { ohms: 1000 } }
    }
  ],
  [
    'capacitor',
    {
      slug: 'capacitor',
      name: 'Capacitor',
      cat: 'Passive Components',
      pins: [
        { id: '+', name: '+', type: 'passive' },
        { id: '-', name: '-', type: 'passive' }
      ],
      sim: { behavior: 'capacitor', params: { cFarad: 1e-7 } }
    }
  ],
  [
    'led-5mm',
    {
      slug: 'led-5mm',
      name: '5mm LED (Red)',
      cat: 'Actuators & Displays',
      pins: [
        { id: 'A', name: 'A', type: 'passive' },
        { id: 'K', name: 'K', type: 'passive' }
      ],
      sim: { behavior: 'led', params: { vf: 2.0 } }
    }
  ],
  [
    'breadboard',
    {
      slug: 'breadboard',
      name: 'Solderless Breadboard',
      cat: 'Passive Components',
      pins: [{ id: 'A1', name: 'A1', type: 'passive' }],
      sim: { behavior: 'breadboard' }
    }
  ]
]);

function blankState(): SyncCircuitState {
  return {
    instances: [],
    wires: [],
    viewLayout: { schPos: {}, pcbPos: {} },
    pcb: EMPTY_PCB_STATE
  };
}

test('PCB -> Board reverse sync: placing parts in PCB creates simulatable Board instances with non-overlapping coords', () => {
  let state = blankState();

  const addUno = cmdAddPartFromAnyView(
    state,
    { slug: 'arduino-uno', pcbMm: { xMm: 30, yMm: 30, layer: 'TopLayer' } },
    MOCK_CATALOG
  );
  state = addUno.next;

  const addRes = cmdAddPartFromAnyView(
    state,
    { partNo: '0805W8F4700T5E', name: '470Ω Resistor', value: '470Ω', footprint: 'R_0805', pcbMm: { xMm: 72, yMm: 25 } },
    MOCK_CATALOG
  );
  state = addRes.next;

  const addLed = cmdAddPartFromAnyView(
    state,
    { name: 'Green LED', value: 'Green LED', footprint: 'LED_0805', pcbMm: { xMm: 86, yMm: 25 } },
    MOCK_CATALOG
  );
  state = addLed.next;

  assert.equal(state.instances.length, 3);
  assert.equal(addRes.added.slug, 'resistor');
  assert.equal(addRes.added.params.ohms, 470);
  assert.equal(addRes.added.params.footprint, 'R_0805');
  assert.equal(addLed.added.slug, 'led-5mm');
  assert.notDeepEqual([addUno.added.x, addUno.added.y], [addRes.added.x, addRes.added.y]);

  const scene = projectCircuitToPcbScene(state.instances, state.wires, null, MOCK_CATALOG, state.viewLayout, state.pcb);
  assert.equal(scene.components.length, 3);
  const pcbRes = scene.components.find((c) => c.id === addRes.added.k);
  assert.ok(pcbRes);
  assert.equal(pcbRes?.xMm, 72);
  assert.equal(pcbRes?.yMm, 25);
  assert.equal(pcbRes?.value, '470Ω');
});

test('Pad-to-pad copper routing in PCB synthesizes Board wires, clears ratsnest airwires, and supports reverse disconnect', () => {
  let state = blankState();
  const u1 = cmdAddPartFromAnyView(state, { slug: 'arduino-uno', pcbMm: { xMm: 25, yMm: 28 } }, MOCK_CATALOG);
  state = u1.next;
  const r1 = cmdAddPartFromAnyView(state, { slug: 'resistor', value: '220Ω', pcbMm: { xMm: 65, yMm: 28 } }, MOCK_CATALOG);
  state = r1.next;
  const d1 = cmdAddPartFromAnyView(state, { slug: 'led-5mm', pcbMm: { xMm: 84, yMm: 28 } }, MOCK_CATALOG);
  state = d1.next;

  // 1. Connect U1:D9 -> R1:1 on Board first (no PCB copper track yet -> produces 1 ratsnest airwire!)
  const boardWire = cmdConnectPinsBidirectional(
    state,
    { idOrRef: u1.added.id, pin: 'D9' },
    { idOrRef: r1.added.id, pin: '1' }
  );
  state = boardWire.next;
  assert.equal(boardWire.wireAdded, true);
  assert.equal(state.wires.length, 1);

  let scene = projectCircuitToPcbScene(state.instances, state.wires, null, MOCK_CATALOG, state.viewLayout, state.pcb);
  assert.equal(scene.ratsnest.length, 1, 'unrouted Board wire appears as PCB ratsnest airwire');

  // 2. Route copper track for U1:D9 -> R1:1 on PCB -> fulfills airwire without duplicating Board wire!
  const padU1D9 = scene.pads.find((p) => p.ref === u1.added.k && p.pin === 'D9')!;
  const padR1_1 = scene.pads.find((p) => p.ref === r1.added.k && p.pin === '1')!;
  const fulfillRoute = cmdConnectPinsBidirectional(
    state,
    { idOrRef: u1.added.k, pin: 'D9' },
    { idOrRef: r1.added.k, pin: '1' },
    { pcbTrack: { layer: 'TopLayer', widthMm: 0.3, points: [[padU1D9.xMm, padU1D9.yMm], [padR1_1.xMm, padR1_1.yMm]] } }
  );
  state = fulfillRoute.next;
  assert.equal(fulfillRoute.wireAdded, false, 'existing Board wire is not duplicated');
  assert.ok(fulfillRoute.trackAdded);

  scene = projectCircuitToPcbScene(state.instances, state.wires, null, MOCK_CATALOG, state.viewLayout, state.pcb);
  assert.equal(scene.ratsnest.length, 0, 'copper track clears the ratsnest airwire');

  // 3. Route brand-new pad-to-pad track in PCB (R1:2 -> LED:A) -> auto-creates Board wire!
  const padR1_2 = scene.pads.find((p) => p.ref === r1.added.k && p.pin === '2')!;
  const padLedA = scene.pads.find((p) => p.ref === d1.added.k && p.pin === 'A')!;
  const pcbNewRoute = cmdConnectPinsBidirectional(
    state,
    { idOrRef: r1.added.k, pin: '2' },
    { idOrRef: d1.added.k, pin: 'A' },
    { pcbTrack: { layer: 'TopLayer', widthMm: 0.3, points: [[padR1_2.xMm, padR1_2.yMm], [padLedA.xMm, padLedA.yMm]] } }
  );
  state = pcbNewRoute.next;
  assert.equal(pcbNewRoute.wireAdded, true, 'routing pads on PCB creates electrical wire on Board');
  assert.equal(state.wires.length, 2);

  // 4. Plan schematic->PCB copper sync if the Board wire is deleted (0222 protection)
  const syncPlan = planCircuitToPcbCopperSync(state.pcb, state.instances, [state.wires[0]!], null, false);
  assert.equal(syncPlan.requiresConfirmation, true, 'orphaned PCB copper requires user confirmation');

  // 5. Delete PCB track with disconnectWire=true -> removes both copper track and Board wire!
  const delBoth = cmdDeletePcbTrack(state, pcbNewRoute.trackAdded!.id, { disconnectWire: true });
  state = delBoth.next;
  assert.equal(delBoth.removedWireCount, 1);
  assert.equal(state.wires.length, 1);
});

test('Unified Inspector & transform edits sync values, designators, footprints, layers, and deletions across all views', () => {
  let state = blankState();
  const bb = cmdAddPartFromAnyView(state, { slug: 'breadboard' }, MOCK_CATALOG);
  state = bb.next;
  assert.equal(isBreadboardCarrierSlug('breadboard'), true);

  const cap = cmdAddPartFromAnyView(state, { slug: 'capacitor', pcbMm: { xMm: 20, yMm: 20 } }, MOCK_CATALOG);
  state = cap.next;
  assert.equal(formatEngineeringFarads(1e-5), '10µF');
  assert.ok(Math.abs((parseEngineeringValueString('10µF').cFarad ?? 0) - 1e-5) < 1e-12);

  // Rename + change capacitance + change footprint + flip layer
  const patched = cmdUpdatePartEverywhere(state, cap.added.id, {
    k: 'C_BULK',
    value: '10µF',
    footprint: 'CP_Radial-5mm',
    layer: 'BottomLayer'
  });
  assert.equal(patched.error, undefined);
  state = patched.next;

  state = cmdTransformPcbParts(state, ['C_BULK'], { kind: 'move', dxMm: 5, dyMm: 7 });
  state = cmdTransformPcbParts(state, ['C_BULK'], { kind: 'rotate', deltaDeg: 90 });
  state = cmdSetPcbOutlinePreset(state, 'rounded', { widthMm: 95, heightMm: 65 });
  state = cmdAddFreePcbTrack(state, { id: 'free1', layer: 'BottomLayer', net: 'GND', widthMm: 0.4, points: [[10, 10], [20, 20]] });
  state = cmdAddPcbVia(state, { id: 'via1', xMm: 20, yMm: 20, outerMm: 0.7, drillMm: 0.35, net: 'GND' });

  const scene = projectCircuitToPcbScene(state.instances, state.wires, null, MOCK_CATALOG, state.viewLayout, state.pcb);
  assert.equal(scene.components.length, 1, 'breadboard carrier is omitted from soldered PCB footprints');
  assert.equal(scene.components[0]?.id, 'C_BULK');
  assert.equal(scene.components[0]?.footprint, 'CP_Radial-5mm');
  assert.equal(scene.components[0]?.layer, 'BottomLayer');
  assert.equal(scene.components[0]?.xMm, 25);
  assert.equal(scene.components[0]?.yMm, 27);
  assert.equal(scene.components[0]?.rotationDeg, 90);
  assert.equal(scene.outline.id, 'rounded');

  // Duplicate and delete sync cleanly everywhere
  const dup = cmdDuplicatePartsEverywhere(state, ['C_BULK']);
  state = dup.next;
  assert.equal(dup.duplicated.length, 1);

  const del = cmdDeletePartsEverywhere(state, ['C_BULK']);
  state = del.next;
  assert.equal(del.removed.length, 1);
  assert.equal(state.instances.some((i) => i.k === 'C_BULK'), false);

  // Gamepad preset seed provides 150x85mm gamepad layout
  const seed = buildGamepadPresetPcbSeed();
  assert.equal(seed.pcb.outlinePreset, 'gamepad');
  assert.equal(seed.pcb.widthMm, 150);
  assert.equal(seed.pcb.heightMm, 85);
  assert.ok(seed.pcb.tracks.length > 10);
});

test('projectCircuitToPcbScene handles string-format studio-sim net.pins without throwing', () => {
  let state = blankState();
  const u1 = cmdAddPartFromAnyView(state, { slug: 'arduino-uno' }, MOCK_CATALOG);
  state = u1.next;
  const r1 = cmdAddPartFromAnyView(state, { slug: 'resistor' }, MOCK_CATALOG);
  state = r1.next;

  const simFormatNets = {
    list: [
      { id: 0, pins: [`${u1.added.id}:D9`, `${r1.added.id}:1`] },
      { id: 1, pins: [`${u1.added.id}:GND`, `${r1.added.id}:2`] }
    ],
    netOf(instId: string, pinId: string): number {
      const key = `${instId}:${pinId}`;
      if (key === `${u1.added.id}:D9` || key === `${r1.added.id}:1`) return 0;
      if (key === `${u1.added.id}:GND` || key === `${r1.added.id}:2`) return 1;
      return -1;
    }
  } as unknown as Parameters<typeof projectCircuitToPcbScene>[2];

  const scene = projectCircuitToPcbScene(state.instances, state.wires, simFormatNets, MOCK_CATALOG, state.viewLayout, state.pcb);
  assert.ok(scene.pads.some((p) => p.net === 'D9'), 'resolves D9 net name from string-format pins');
  assert.ok(scene.pads.some((p) => p.net === 'GND'), 'resolves GND net name from string-format pins');
});

