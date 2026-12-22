// SPDX-License-Identifier: MIT
/* Live Circuit -> PCB / Photo / 3D scene projection and copper reconciliation bridge.
 * Pure TypeScript, zero React/DOM dependencies so Node tests can run every path.
 */
import type { CircuitInstance, CircuitWire, ComponentDef, Netlist } from '../types/schemarick.d.ts';
import { buildPcbOutline, type PcbOutlineGeometry, type PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import {
  buildPinNetNameLookup,
  computeComponentPadsMm,
  isBreadboardCarrierSlug,
  mapInstanceToPcbComponent,
  type PcbPadWorldMm
} from './pcb-footprint-mapper.ts';
import {
  GAMEPAD_BOARD_HEIGHT_MM,
  GAMEPAD_BOARD_WIDTH_MM,
  GAMEPAD_OUTLINE_PATH_MM,
  GAMEPAD_TRACES,
  GAMEPAD_VIAS,
  type GamepadComponentSpec
} from './pcb-gamepad-data.ts';
import type { RoutedTrack, RoutedVia } from './pcb-route-engine.ts';
import { planSchematicPcbSync, type PcbSyncPlan } from './pcb-sync.ts';
import {
  EMPTY_PCB_STATE,
  type PcbDocumentState,
  type PcbTrackRecord,
  type PcbViaRecord,
  type ProjectPoint,
  type ProjectViewLayout
} from './project-store.ts';

export interface PcbRatsnestAirwire {
  readonly id: string;
  readonly net: string;
  readonly x1Mm: number;
  readonly y1Mm: number;
  readonly x2Mm: number;
  readonly y2Mm: number;
  readonly fromRef: string;
  readonly fromPin: string;
  readonly toRef: string;
  readonly toPin: string;
}

export interface PcbLiveScene {
  readonly outline: PcbOutlineGeometry;
  readonly components: GamepadComponentSpec[];
  readonly pads: PcbPadWorldMm[];
  readonly tracks: PcbTrackRecord[];
  readonly vias: PcbViaRecord[];
  readonly ratsnest: PcbRatsnestAirwire[];
  readonly netNames: string[];
  readonly refToInstId: ReadonlyMap<string, string>;
  readonly instIdToRef: ReadonlyMap<string, string>;
}

/** Synthesize a Netlist directly from wires when the simulator has not ticked yet. */
export function buildFallbackNetlistFromWires(
  instances: readonly CircuitInstance[],
  wires: readonly CircuitWire[]
): Netlist {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    let cur = key;
    while (parent.has(cur) && parent.get(cur) !== cur) {
      cur = parent.get(cur) ?? cur;
    }
    return cur;
  };
  const union = (a: string, b: string): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  const validIds = new Set(instances.map((i) => i.id));
  for (const w of wires) {
    if (!w.a.inst || !w.b.inst || !w.a.pin || !w.b.pin) continue;
    if (!validIds.has(w.a.inst) || !validIds.has(w.b.inst)) continue;
    const ka = `${w.a.inst}:${w.a.pin}`;
    const kb = `${w.b.inst}:${w.b.pin}`;
    if (!parent.has(ka)) parent.set(ka, ka);
    if (!parent.has(kb)) parent.set(kb, kb);
    union(ka, kb);
  }

  const groups = new Map<string, Array<{ inst: string; pin: string }>>();
  for (const key of parent.keys()) {
    const root = find(key);
    const sep = key.indexOf(':');
    if (sep <= 0) continue;
    const entry = { inst: key.slice(0, sep), pin: key.slice(sep + 1) };
    const bucket = groups.get(root);
    if (bucket) bucket.push(entry);
    else groups.set(root, [entry]);
  }

  const list = [...groups.values()]
    .filter((pins) => pins.length >= 2)
    .map((pins) => ({ pins, volts: null }));

  const indexByKey = new Map<string, number>();
  list.forEach((net, idx) => {
    for (const p of net.pins) indexByKey.set(`${p.inst}:${p.pin}`, idx);
  });

  return {
    list,
    netOf: (instId: string, pinId: string) => indexByKey.get(`${instId}:${pinId}`) ?? -1
  };
}

/** Resolve or deterministically auto-place every PCB component in millimeters. */
function resolvePcbPlacementsMm(
  instances: readonly CircuitInstance[],
  bySlug: ReadonlyMap<string, ComponentDef>,
  pcbPos: Readonly<Record<string, ProjectPoint>>,
  outlinePreset: PcbOutlinePresetId
): { placements: Map<string, ProjectPoint>; autoWidthMm: number; autoHeightMm: number } {
  const placements = new Map<string, ProjectPoint>();
  const active = instances.filter((inst) => !isBreadboardCarrierSlug(inst.slug));

  let cursorX = 18;
  let cursorY = 18;
  let rowHeight = 14;
  const maxRowWidth = outlinePreset === 'gamepad' ? 132 : outlinePreset === 'uno-shield' ? 60 : 108;

  for (const inst of active) {
    const saved = pcbPos[inst.k] ?? pcbPos[inst.id];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      placements.set(inst.id, saved);
      continue;
    }
    const def = bySlug.get(inst.slug);
    const probe = mapInstanceToPcbComponent(inst, def, { x: 0, y: 0 }, () => '');
    const w = probe.widthMm;
    const h = probe.heightMm;
    if (cursorX + w * 0.5 > maxRowWidth && cursorX > 20) {
      cursorX = 18;
      cursorY += rowHeight + 8;
      rowHeight = 12;
    }
    const placedX = Number((cursorX + w * 0.5).toFixed(2));
    const placedY = Number((cursorY + h * 0.5).toFixed(2));
    placements.set(inst.id, {
      x: placedX,
      y: placedY,
      ...(inst.rot !== undefined ? { rot: inst.rot } : {})
    });
    cursorX += w + 8;
    if (h > rowHeight) rowHeight = h;
  }

  let maxRight = 80;
  let maxBottom = 50;
  for (const inst of active) {
    const pos = placements.get(inst.id);
    if (!pos) continue;
    const def = bySlug.get(inst.slug);
    const probe = mapInstanceToPcbComponent(inst, def, pos, () => '');
    const spanX = pos.x + probe.widthMm * 0.5 + 10;
    const spanY = pos.y + probe.heightMm * 0.5 + 10;
    if (spanX > maxRight) maxRight = spanX;
    if (spanY > maxBottom) maxBottom = spanY;
  }

  return {
    placements,
    autoWidthMm: Math.max(80, Math.ceil(maxRight / 5) * 5),
    autoHeightMm: Math.max(50, Math.ceil(maxBottom / 5) * 5)
  };
}

function padsConnectedByCopper(
  padsOnNet: readonly PcbPadWorldMm[],
  tracksOnNet: readonly PcbTrackRecord[]
): Set<string> {
  const adj = new Map<number, Set<number>>();
  const link = (i: number, j: number): void => {
    if (i === j) return;
    let si = adj.get(i);
    if (!si) { si = new Set(); adj.set(i, si); }
    si.add(j);
    let sj = adj.get(j);
    if (!sj) { sj = new Set(); adj.set(j, sj); }
    sj.add(i);
  };

  for (const tr of tracksOnNet) {
    const touched: number[] = [];
    padsOnNet.forEach((pad, idx) => {
      if (
        (tr.from && tr.from.k === pad.ref && tr.from.pin === pad.pin) ||
        (tr.to && tr.to.k === pad.ref && tr.to.pin === pad.pin)
      ) {
        touched.push(idx);
        return;
      }
      for (const pt of tr.points) {
        if (Math.hypot(pt[0] - pad.xMm, pt[1] - pad.yMm) <= 1.75) {
          touched.push(idx);
          return;
        }
      }
    });
    for (let i = 0; i < touched.length; i++) {
      for (let j = i + 1; j < touched.length; j++) {
        const ti = touched[i];
        const tj = touched[j];
        if (ti !== undefined && tj !== undefined) link(ti, tj);
      }
    }
  }

  // Flood-fill connected components of pads so MST only draws airwires *between* disconnected islands!
  const compOfPad = new Map<number, number>();
  let compId = 0;
  for (let i = 0; i < padsOnNet.length; i++) {
    if (compOfPad.has(i)) continue;
    compId += 1;
    const queue = [i];
    compOfPad.set(i, compId);
    while (queue.length > 0) {
      const cur = queue.pop();
      if (cur === undefined) break;
      for (const nb of adj.get(cur) ?? []) {
        if (!compOfPad.has(nb)) {
          compOfPad.set(nb, compId);
          queue.push(nb);
        }
      }
    }
  }

  const connectedPairs = new Set<string>();
  for (let i = 0; i < padsOnNet.length; i++) {
    for (let j = i + 1; j < padsOnNet.length; j++) {
      if (compOfPad.get(i) === compOfPad.get(j)) {
        connectedPairs.add(`${i}:${j}`);
      }
    }
  }
  return connectedPairs;
}

/** Compute minimal unrouted ratsnest airwires across all active electrical nets. */
function computeUnroutedRatsnest(
  pads: readonly PcbPadWorldMm[],
  tracks: readonly PcbTrackRecord[]
): PcbRatsnestAirwire[] {
  const byNet = new Map<string, PcbPadWorldMm[]>();
  for (const pad of pads) {
    if (!pad.net || pad.net === 'NC') continue;
    const list = byNet.get(pad.net);
    if (list) list.push(pad);
    else byNet.set(pad.net, [pad]);
  }

  const airwires: PcbRatsnestAirwire[] = [];
  for (const [netName, netPads] of byNet.entries()) {
    if (netPads.length < 2) continue;
    const tracksOnNet = tracks.filter((t) => t.net === netName);
    const alreadyRouted = padsConnectedByCopper(netPads, tracksOnNet);

    // Prim's MST with 0-cost edges for already copper-routed pad pairs
    const inTree = new Set<number>([0]);
    while (inTree.size < netPads.length) {
      let bestFrom = -1;
      let bestTo = -1;
      let bestCost = Infinity;
      let bestIsRouted = false;

      for (const u of inTree) {
        const pu = netPads[u];
        if (!pu) continue;
        for (let v = 0; v < netPads.length; v++) {
          if (inTree.has(v)) continue;
          const pv = netPads[v];
          if (!pv) continue;
          const key = u < v ? `${u}:${v}` : `${v}:${u}`;
          const routed = alreadyRouted.has(key);
          const cost = routed ? 0 : Math.hypot(pv.xMm - pu.xMm, pv.yMm - pu.yMm);
          if (cost < bestCost) {
            bestCost = cost;
            bestFrom = u;
            bestTo = v;
            bestIsRouted = routed;
          }
        }
      }

      if (bestTo < 0 || bestFrom < 0) break;
      inTree.add(bestTo);
      if (!bestIsRouted) {
        const a = netPads[bestFrom];
        const b = netPads[bestTo];
        if (a && b) {
          airwires.push({
            id: `air_${netName}_${a.ref}_${a.pin}_${b.ref}_${b.pin}`,
            net: netName,
            x1Mm: a.xMm,
            y1Mm: a.yMm,
            x2Mm: b.xMm,
            y2Mm: b.yMm,
            fromRef: a.ref,
            fromPin: a.pin,
            toRef: b.ref,
            toPin: b.pin
          });
        }
      }
    }
  }
  return airwires;
}

/** Project the authoritative ProjectDocument into a live interactive PCB/Photo/3D scene. */
export function projectCircuitToPcbScene(
  instances: readonly CircuitInstance[],
  wires: readonly CircuitWire[],
  nets: Netlist | null | undefined,
  bySlug: ReadonlyMap<string, ComponentDef>,
  viewLayout: ProjectViewLayout,
  pcb: PcbDocumentState = EMPTY_PCB_STATE
): PcbLiveScene {
  const effectiveNets = nets && nets.list.length > 0 ? nets : buildFallbackNetlistFromWires(instances, wires);
  const { netNameOfPin } = buildPinNetNameLookup(instances, effectiveNets);
  const preset = pcb.outlinePreset || 'rect';
  const { placements, autoWidthMm, autoHeightMm } = resolvePcbPlacementsMm(
    instances,
    bySlug,
    viewLayout.pcbPos,
    preset
  );

  const customW = pcb.widthMm > 0 ? Math.max(pcb.widthMm, preset === 'rect' ? autoWidthMm : pcb.widthMm) : autoWidthMm;
  const customH = pcb.heightMm > 0 ? Math.max(pcb.heightMm, preset === 'rect' ? autoHeightMm : pcb.heightMm) : autoHeightMm;
  const outline = buildPcbOutline(preset, customW, customH);

  const components: GamepadComponentSpec[] = [];
  const pads: PcbPadWorldMm[] = [];
  const refToInstId = new Map<string, string>();
  const instIdToRef = new Map<string, string>();
  const netSet = new Set<string>();

  for (const inst of instances) {
    if (isBreadboardCarrierSlug(inst.slug)) continue;
    const pos = placements.get(inst.id) ?? { x: 24, y: 24 };
    const def = bySlug.get(inst.slug);
    const comp = mapInstanceToPcbComponent(inst, def, pos, netNameOfPin);
    components.push(comp);
    refToInstId.set(inst.k, inst.id);
    instIdToRef.set(inst.id, inst.k);
    const compPads = computeComponentPadsMm(comp, inst.id);
    for (const p of compPads) {
      pads.push(p);
      if (p.net && p.net !== 'NC') netSet.add(p.net);
    }
  }

  for (const t of pcb.tracks) {
    if (t.net) netSet.add(t.net);
  }
  const tracks = pcb.tracks.slice();
  const vias = pcb.vias.slice();
  const ratsnest = computeUnroutedRatsnest(pads, tracks);

  return {
    outline,
    components,
    pads,
    tracks,
    vias,
    ratsnest,
    netNames: [...netSet].sort(),
    refToInstId,
    instIdToRef
  };
}

/** Plan PCB copper reconciliation when Board/Schematic edits alter nets (integrates hardening 0222). */
export function planCircuitToPcbCopperSync(
  currentPcb: PcbDocumentState,
  nextInstances: readonly CircuitInstance[],
  nextWires: readonly CircuitWire[],
  nextNets: Netlist | null | undefined,
  confirmed = false
): PcbSyncPlan {
  const effectiveNets = nextNets && nextNets.list.length > 0
    ? nextNets
    : buildFallbackNetlistFromWires(nextInstances, nextWires);
  const { netNamesByIndex } = buildPinNetNameLookup(nextInstances, effectiveNets);
  const validNets = [...netNamesByIndex.values()].map((name) => ({ id: name, name }));

  const routedTracks: RoutedTrack[] = currentPcb.tracks.map((tr) => {
    const p0 = tr.points[0] ?? [0, 0];
    const pLast = tr.points[tr.points.length - 1] ?? p0;
    return {
      id: tr.id,
      netId: tr.net,
      layer: tr.layer === 'TopLayer' ? 'F.Cu' : 'B.Cu',
      x1: p0[0],
      y1: p0[1],
      x2: pLast[0],
      y2: pLast[1],
      widthMm: tr.widthMm,
      owner: 'user'
    };
  });
  const routedVias: RoutedVia[] = currentPcb.vias.map((v) => ({
    id: v.id,
    netId: v.net,
    x: v.xMm,
    y: v.yMm,
    fromLayer: 'F.Cu',
    toLayer: 'B.Cu',
    drillMm: v.drillMm,
    padMm: v.outerMm,
    owner: 'user'
  }));

  return planSchematicPcbSync({ tracks: routedTracks, vias: routedVias }, validNets, { confirmed });
}

/** Seed ergonomic 150x85mm Gamepad PCB coordinates, copper tracks, and vias when preset 'gamepad-24g' loads. */
export function buildGamepadPresetPcbSeed(): {
  pcb: PcbDocumentState;
  pcbPos: Record<string, ProjectPoint>;
} {
  const pcbPos: Record<string, ProjectPoint> = {
    U2: { x: 75.0, y: 29.0, rot: 0, layer: 'TopLayer' },
    M1: { x: 75.0, y: 11.0, rot: 0, layer: 'TopLayer' },
    OLED1: { x: 75.0, y: 58.0, rot: 0, layer: 'TopLayer' },
    JOY_L: { x: 36.8, y: 28.5, rot: 0, layer: 'TopLayer' },
    JOY_R: { x: 113.2, y: 28.5, rot: 0, layer: 'TopLayer' },
    SW_UP: { x: 26.5, y: 48.0, rot: 0, layer: 'TopLayer' },
    SW_A: { x: 119.5, y: 60.8, rot: 0, layer: 'TopLayer' },
    R1: { x: 79.0, y: 46.2, rot: 0, layer: 'TopLayer' },
    LED1: { x: 67.2, y: 46.2, rot: 0, layer: 'TopLayer' },
    C1: { x: 64.0, y: 24.0, rot: 90, layer: 'TopLayer' }
  };

  const tracks: PcbTrackRecord[] = GAMEPAD_TRACES.map((t) => ({
    id: t.id,
    layer: t.layer,
    net: t.net,
    widthMm: t.widthMm,
    points: t.points.map((pt) => [pt[0], pt[1]] as const)
  }));
  const vias: PcbViaRecord[] = GAMEPAD_VIAS.map((v) => ({
    id: v.id,
    xMm: v.xMm,
    yMm: v.yMm,
    outerMm: v.outerMm,
    drillMm: v.drillMm,
    net: v.net
  }));

  return {
    pcbPos,
    pcb: {
      outlinePreset: GAMEPAD_OUTLINE_PATH_MM.length > 0 ? 'gamepad' : 'rect',
      widthMm: GAMEPAD_BOARD_WIDTH_MM,
      heightMm: GAMEPAD_BOARD_HEIGHT_MM,
      tracks,
      vias
    }
  };
}
