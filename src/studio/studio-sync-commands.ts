// SPDX-License-Identifier: MIT
/* Pure transactional commands for live bidirectional synchronization across
 * Board (Build), Schematic, PCB, and the Unified Property Inspector.
 * Zero React/DOM imports so every forward & reverse edit is deterministic and unit-tested.
 */
import type { CircuitInstance, CircuitWire, ComponentDef } from '../types/schemarick.d.ts';
import { buildFallbackNetlistFromWires } from './pcb-board-bridge.ts';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import {
  buildPinNetNameLookup,
  parseEngineeringValueString,
  resolveCatalogPlacementFromPcbPart
} from './pcb-footprint-mapper.ts';
import type {
  PcbDocumentState,
  PcbTrackRecord,
  PcbViaRecord,
  ProjectPoint,
  ProjectViewLayout
} from './project-store.ts';

export interface SyncCircuitState {
  readonly instances: readonly CircuitInstance[];
  readonly wires: readonly CircuitWire[];
  readonly viewLayout: ProjectViewLayout;
  readonly pcb: PcbDocumentState;
}

export interface AddPartCommandInput {
  readonly slug?: string;
  readonly partNo?: string;
  readonly name?: string;
  readonly value?: string;
  readonly footprint?: string;
  readonly manufacturer?: string;
  readonly lcsc?: string;
  readonly designatorPrefix?: string;
  readonly params?: Readonly<Record<string, unknown>>;
  readonly boardXY?: readonly [number, number];
  readonly schXY?: readonly [number, number];
  readonly pcbMm?: { readonly xMm: number; readonly yMm: number; readonly layer?: 'TopLayer' | 'BottomLayer'; readonly rot?: number };
}

export interface ComponentPatchInput {
  readonly k?: string;
  readonly value?: string;
  readonly footprint?: string;
  readonly lcsc?: string;
  readonly manufacturer?: string;
  readonly params?: Readonly<Record<string, unknown>>;
  readonly xMm?: number;
  readonly yMm?: number;
  readonly rotationDeg?: number;
  readonly layer?: 'TopLayer' | 'BottomLayer';
  readonly locked?: boolean;
  readonly prefixVisible?: boolean;
  readonly nameVisible?: boolean;
  readonly boardX?: number;
  readonly boardY?: number;
  readonly boardRot?: number;
}

/** Generate a clean, collision-free reference designator ("r1" -> "r2", "U1" -> "U2"). */
function syncUniqueDesignator(existingKs: ReadonlySet<string>, base: string): string {
  const clean = base.trim().replace(/[^A-Za-z0-9_]/g, '') || 'part';
  if (!existingKs.has(clean)) return clean;
  const match = /^([A-Za-z_]+?)(\d+)?$/.exec(clean);
  const stem = match?.[1] || clean;
  let num = match?.[2] ? Number.parseInt(match[2], 10) + 1 : 1;
  while (existingKs.has(`${stem}${num}`) || existingKs.has(`${stem.toLowerCase()}${num}`) || existingKs.has(`${stem.toUpperCase()}${num}`)) {
    num += 1;
  }
  return `${stem}${num}`;
}

function nextUniqueInstanceId(instances: readonly CircuitInstance[]): string {
  let maxN = 0;
  const used = new Set<string>();
  for (const inst of instances) {
    used.add(inst.id);
    const m = /^i(\d+)$/.exec(inst.id);
    if (m?.[1]) {
      const v = Number.parseInt(m[1], 10);
      if (v > maxN) maxN = v;
    }
  }
  let candidate = maxN + 1;
  while (used.has(`i${candidate}`)) candidate += 1;
  return `i${candidate}`;
}

/** Find an open, grid-aligned coordinate on the Board canvas so PCB-placed parts never pile on top of each other. */
function findOpenBoardSpot(instances: readonly CircuitInstance[]): [number, number] {
  const cols = 4;
  const idx = instances.length;
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  const baseX = 120 + col * 190;
  const baseY = 90 + row * 130;
  return [baseX, baseY];
}

/** Find an open mm coordinate on the PCB canvas when a part is placed from Board or Schematic. */
function findOpenPcbSpotMm(existingPcbPos: Readonly<Record<string, ProjectPoint>>, indexHint: number): { x: number; y: number } {
  const cols = 5;
  const col = indexHint % cols;
  const row = Math.floor(indexHint / cols);
  return {
    x: Number((22 + col * 18).toFixed(2)),
    y: Number((20 + row * 14).toFixed(2))
  };
}

function resolveWireColorForPins(pinA: string, pinB: string): string {
  const a = pinA.toUpperCase();
  const b = pinB.toUpperCase();
  if (a === 'GND' || b === 'GND' || a === '-' || b === '-' || a === 'VSS' || b === 'VSS') return '#8A8F98';
  if (a === '5V' || b === '5V' || a === 'VCC' || b === 'VCC' || a === 'VIN' || b === 'VIN') return '#FF453A';
  if (a === '3V3' || b === '3V3' || a === '3.3V' || b === '3.3V') return '#FF9F0A';
  if (a === 'SDA' || b === 'SDA') return '#0A84FF';
  if (a === 'SCL' || b === 'SCL') return '#BF5AF2';
  return '#30D158';
}

function findInstanceByIdOrRef(instances: readonly CircuitInstance[], idOrRef: string): CircuitInstance | undefined {
  return instances.find((i) => i.id === idOrRef || i.k === idOrRef || i.k.toLowerCase() === idOrRef.toLowerCase());
}

/** Add a component from Board, Schematic, or PCB Library and synchronize all three views immediately. */
export function cmdAddPartFromAnyView(
  state: SyncCircuitState,
  input: AddPartCommandInput,
  bySlug: ReadonlyMap<string, ComponentDef>
): { next: SyncCircuitState; added: CircuitInstance } {
  const resolved = resolveCatalogPlacementFromPcbPart(
    {
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.partNo !== undefined ? { partNo: input.partNo } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.value !== undefined ? { value: input.value } : {}),
      ...(input.footprint !== undefined ? { footprint: input.footprint } : {}),
      ...(input.manufacturer !== undefined ? { manufacturer: input.manufacturer } : {}),
      ...(input.lcsc !== undefined ? { lcsc: input.lcsc } : {})
    },
    (slug) => bySlug.has(slug)
  );

  const def = bySlug.get(resolved.slug);
  const defaultParams: Record<string, unknown> = {};
  const simParams = (def?.sim && typeof def.sim === 'object' && 'params' in def.sim && def.sim.params && typeof def.sim.params === 'object')
    ? (def.sim.params as Record<string, unknown>)
    : {};
  for (const [key, val] of Object.entries(simParams)) defaultParams[key] = val;
  const controls = (def?.sim && Array.isArray((def.sim as unknown as { controls?: unknown }).controls))
    ? ((def.sim as unknown as { controls: Array<{ id?: string; def?: unknown }> }).controls)
    : [];
  for (const ctl of controls) {
    if (ctl.id && defaultParams[ctl.id] === undefined && ctl.def !== undefined) {
      defaultParams[ctl.id] = ctl.def;
    }
  }

  const mergedParams: Record<string, unknown> = {
    ...defaultParams,
    ...resolved.params,
    ...(input.params ?? {})
  };

  const usedKs = new Set(state.instances.map((i) => i.k));
  const prefix = input.designatorPrefix ?? resolved.prefix;
  const k = syncUniqueDesignator(usedKs, `${prefix}1`);
  const id = nextUniqueInstanceId(state.instances);
  const [bx, by] = input.boardXY ?? findOpenBoardSpot(state.instances);
  const rot = input.pcbMm?.rot !== undefined ? ((Math.round(input.pcbMm.rot / 90) * 90) % 360 + 360) % 360 : 0;

  const added: CircuitInstance = {
    id,
    k,
    slug: resolved.slug,
    x: Math.round(bx),
    y: Math.round(by),
    rot,
    params: mergedParams,
    state: {}
  };

  const pcbSpot = input.pcbMm
    ? {
        x: Number(input.pcbMm.xMm.toFixed(3)),
        y: Number(input.pcbMm.yMm.toFixed(3)),
        rot,
        ...(input.pcbMm.layer !== undefined ? { layer: input.pcbMm.layer } : {})
      }
    : findOpenPcbSpotMm(state.viewLayout.pcbPos, state.instances.length);

  const nextSchPos: Record<string, ProjectPoint> = { ...state.viewLayout.schPos };
  if (input.schXY) {
    nextSchPos[id] = { x: Math.round(input.schXY[0]), y: Math.round(input.schXY[1]) };
  }
  const nextPcbPos: Record<string, ProjectPoint> = {
    ...state.viewLayout.pcbPos,
    [k]: pcbSpot
  };

  return {
    added,
    next: {
      instances: [...state.instances, added],
      wires: state.wires.slice(),
      viewLayout: { schPos: nextSchPos, pcbPos: nextPcbPos },
      pcb: state.pcb
    }
  };
}

/** Delete components by either Board instance id or PCB/Schematic reference designator `k`. */
export function cmdDeletePartsEverywhere(
  state: SyncCircuitState,
  targetIdsOrRefs: ReadonlyArray<string>
): { next: SyncCircuitState; removed: CircuitInstance[]; removedTracks: PcbTrackRecord[] } {
  const targets = new Set(targetIdsOrRefs.map((t) => t.toLowerCase()));
  const removed: CircuitInstance[] = [];
  const kept: CircuitInstance[] = [];
  const removedIds = new Set<string>();
  const removedKs = new Set<string>();

  for (const inst of state.instances) {
    if (targets.has(inst.id.toLowerCase()) || targets.has(inst.k.toLowerCase())) {
      removed.push(inst);
      removedIds.add(inst.id);
      removedKs.add(inst.k);
    } else {
      kept.push(inst);
    }
  }

  if (removed.length === 0) {
    return { next: state, removed: [], removedTracks: [] };
  }

  const nextWires = state.wires.filter(
    (w) => !(w.a.inst && removedIds.has(w.a.inst)) && !(w.b.inst && removedIds.has(w.b.inst))
  );

  const nextSchPos: Record<string, ProjectPoint> = {};
  for (const [key, pt] of Object.entries(state.viewLayout.schPos)) {
    if (!removedIds.has(key) && !removedKs.has(key)) nextSchPos[key] = pt;
  }
  const nextPcbPos: Record<string, ProjectPoint> = {};
  for (const [key, pt] of Object.entries(state.viewLayout.pcbPos)) {
    if (!removedIds.has(key) && !removedKs.has(key)) nextPcbPos[key] = pt;
  }

  const removedTracks: PcbTrackRecord[] = [];
  const keptTracks: PcbTrackRecord[] = [];
  for (const tr of state.pcb.tracks) {
    const hitsRemoved = (tr.from && removedKs.has(tr.from.k)) || (tr.to && removedKs.has(tr.to.k));
    if (hitsRemoved) removedTracks.push(tr);
    else keptTracks.push(tr);
  }

  return {
    removed,
    removedTracks,
    next: {
      instances: kept,
      wires: nextWires,
      viewLayout: { schPos: nextSchPos, pcbPos: nextPcbPos },
      pcb: { ...state.pcb, tracks: keptTracks }
    }
  };
}

/** Duplicate selected components across Board, Schematic, and PCB simultaneously. */
export function cmdDuplicatePartsEverywhere(
  state: SyncCircuitState,
  targetIdsOrRefs: ReadonlyArray<string>,
  offsetBoard = 36,
  offsetMm = 5
): { next: SyncCircuitState; duplicated: CircuitInstance[] } {
  const targets = new Set(targetIdsOrRefs.map((t) => t.toLowerCase()));
  const sources = state.instances.filter(
    (i) => targets.has(i.id.toLowerCase()) || targets.has(i.k.toLowerCase())
  );
  if (!sources.length) return { next: state, duplicated: [] };

  let workingInstances = state.instances.slice();
  const usedKs = new Set(workingInstances.map((i) => i.k));
  const nextSchPos: Record<string, ProjectPoint> = { ...state.viewLayout.schPos };
  const nextPcbPos: Record<string, ProjectPoint> = { ...state.viewLayout.pcbPos };
  const duplicated: CircuitInstance[] = [];

  for (const src of sources) {
    const newId = nextUniqueInstanceId(workingInstances);
    const newK = syncUniqueDesignator(usedKs, src.k);
    usedKs.add(newK);
    const copy: CircuitInstance = {
      ...src,
      id: newId,
      k: newK,
      x: src.x + offsetBoard,
      y: src.y + offsetBoard,
      params: { ...src.params },
      state: {}
    };
    workingInstances = [...workingInstances, copy];
    duplicated.push(copy);

    const srcSch = state.viewLayout.schPos[src.id] ?? state.viewLayout.schPos[src.k];
    if (srcSch) {
      nextSchPos[newId] = { ...srcSch, x: srcSch.x + 28, y: srcSch.y + 28 };
    }
    const srcPcb = state.viewLayout.pcbPos[src.k] ?? state.viewLayout.pcbPos[src.id];
    if (srcPcb) {
      nextPcbPos[newK] = {
        ...srcPcb,
        x: Number((srcPcb.x + offsetMm).toFixed(3)),
        y: Number((srcPcb.y + offsetMm).toFixed(3))
      };
    } else {
      nextPcbPos[newK] = findOpenPcbSpotMm(nextPcbPos, workingInstances.length);
    }
  }

  return {
    duplicated,
    next: {
      instances: workingInstances,
      wires: state.wires.slice(),
      viewLayout: { schPos: nextSchPos, pcbPos: nextPcbPos },
      pcb: state.pcb
    }
  };
}

/** Update properties, designator, electrical value, footprint, or placement of a component across all views. */
export function cmdUpdatePartEverywhere(
  state: SyncCircuitState,
  idOrRef: string,
  patch: ComponentPatchInput
): { next: SyncCircuitState; updated: CircuitInstance | null; error?: string } {
  const target = findInstanceByIdOrRef(state.instances, idOrRef);
  if (!target) return { next: state, updated: null, error: `Part "${idOrRef}" not found.` };

  let nextK = target.k;
  if (patch.k !== undefined) {
    const cleanK = patch.k.trim().replace(/:/g, '_').slice(0, 32);
    if (!cleanK) return { next: state, updated: null, error: 'Designator cannot be empty.' };
    const collision = state.instances.some((i) => i.id !== target.id && i.k.toLowerCase() === cleanK.toLowerCase());
    if (collision) return { next: state, updated: null, error: `Designator "${cleanK}" is already in use.` };
    nextK = cleanK;
  }

  const nextParams: Record<string, unknown> = { ...target.params, ...(patch.params ?? {}) };
  if (patch.footprint !== undefined) nextParams.footprint = patch.footprint;
  if (patch.lcsc !== undefined) nextParams.lcsc = patch.lcsc;
  if (patch.manufacturer !== undefined) nextParams.manufacturer = patch.manufacturer;
  if (patch.value !== undefined) {
    nextParams.pcbValue = patch.value;
    const parsed = parseEngineeringValueString(patch.value);
    if (parsed.ohms !== undefined) {
      if ('totalOhms' in nextParams) nextParams.totalOhms = parsed.ohms;
      else nextParams.ohms = parsed.ohms;
    }
    if (parsed.cFarad !== undefined) {
      nextParams.cFarad = parsed.cFarad;
    }
  }

  const updatedInst: CircuitInstance = {
    ...target,
    k: nextK,
    x: patch.boardX !== undefined ? Math.round(patch.boardX) : target.x,
    y: patch.boardY !== undefined ? Math.round(patch.boardY) : target.y,
    ...(patch.boardRot !== undefined ? { rot: patch.boardRot } : target.rot !== undefined ? { rot: target.rot } : {}),
    params: nextParams
  };

  const nextInstances = state.instances.map((i) => (i.id === target.id ? updatedInst : i));
  const nextPcbPos: Record<string, ProjectPoint> = { ...state.viewLayout.pcbPos };
  const prevPcb = nextPcbPos[target.k] ?? nextPcbPos[target.id] ?? { x: 24, y: 24 };
  if (nextK !== target.k) {
    delete nextPcbPos[target.k];
  }
  const mergedPcbPoint: ProjectPoint = {
    ...prevPcb,
    x: patch.xMm !== undefined ? Number(patch.xMm.toFixed(3)) : prevPcb.x,
    y: patch.yMm !== undefined ? Number(patch.yMm.toFixed(3)) : prevPcb.y,
    ...(patch.rotationDeg !== undefined ? { rot: ((Math.round(patch.rotationDeg / 90) * 90) % 360 + 360) % 360 } : {}),
    ...(patch.layer !== undefined ? { layer: patch.layer, flip: patch.layer === 'BottomLayer' } : {}),
    ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
    ...(patch.prefixVisible !== undefined ? { prefixVisible: patch.prefixVisible } : {}),
    ...(patch.nameVisible !== undefined ? { nameVisible: patch.nameVisible } : {})
  };
  nextPcbPos[nextK] = mergedPcbPoint;

  const nextTracks = nextK === target.k
    ? state.pcb.tracks
    : state.pcb.tracks.map((tr) => ({
        ...tr,
        ...(tr.from ? { from: tr.from.k === target.k ? { k: nextK, pin: tr.from.pin } : tr.from } : {}),
        ...(tr.to ? { to: tr.to.k === target.k ? { k: nextK, pin: tr.to.pin } : tr.to } : {})
      }));

  return {
    updated: updatedInst,
    next: {
      instances: nextInstances,
      wires: state.wires.slice(),
      viewLayout: { schPos: { ...state.viewLayout.schPos }, pcbPos: nextPcbPos },
      pcb: { ...state.pcb, tracks: nextTracks }
    }
  };
}

/** Nudge, rotate, or flip one or more PCB components in millimeters (preserving locked guards). */
export function cmdTransformPcbParts(
  state: SyncCircuitState,
  targetIdsOrRefs: ReadonlyArray<string>,
  op:
    | { readonly kind: 'move'; readonly dxMm: number; readonly dyMm: number; readonly currentPositions?: ReadonlyMap<string, { x: number; y: number }> }
    | { readonly kind: 'rotate'; readonly deltaDeg: number; readonly currentPositions?: ReadonlyMap<string, { x: number; y: number; rot?: number }> }
    | { readonly kind: 'flip'; readonly currentPositions?: ReadonlyMap<string, { x: number; y: number; layer?: 'TopLayer' | 'BottomLayer' }> }
): SyncCircuitState {
  const targets = new Set(targetIdsOrRefs.map((t) => t.toLowerCase()));
  const nextPcbPos: Record<string, ProjectPoint> = { ...state.viewLayout.pcbPos };
  let changed = false;

  for (const inst of state.instances) {
    if (!targets.has(inst.id.toLowerCase()) && !targets.has(inst.k.toLowerCase())) continue;
    const fallback = op.currentPositions?.get(inst.k) ?? op.currentPositions?.get(inst.id);
    const cur = nextPcbPos[inst.k] ?? nextPcbPos[inst.id] ?? { x: fallback?.x ?? 24, y: fallback?.y ?? 24 };
    if (cur.locked) continue;
    changed = true;
    if (op.kind === 'move') {
      nextPcbPos[inst.k] = {
        ...cur,
        x: Number((cur.x + op.dxMm).toFixed(3)),
        y: Number((cur.y + op.dyMm).toFixed(3))
      };
    } else if (op.kind === 'rotate') {
      const baseRot = cur.rot ?? inst.rot ?? 0;
      const nextRot = ((Math.round((baseRot + op.deltaDeg) / 90) * 90) % 360 + 360) % 360;
      nextPcbPos[inst.k] = { ...cur, rot: nextRot };
    } else {
      const curLayer = cur.layer ?? (cur.flip ? 'BottomLayer' : 'TopLayer');
      const nextLayer = curLayer === 'BottomLayer' ? 'TopLayer' : 'BottomLayer';
      nextPcbPos[inst.k] = { ...cur, layer: nextLayer, flip: nextLayer === 'BottomLayer' };
    }
  }

  if (!changed) return state;
  return {
    ...state,
    viewLayout: {
      schPos: { ...state.viewLayout.schPos },
      pcbPos: nextPcbPos
    }
  };
}

/** Connect two pins from ANY view (Board wire, Schematic wire, or PCB copper track).
 * Automatically synthesizes the Board/Schematic CircuitWire when routing unconnected pads on PCB!
 */
export function cmdConnectPinsBidirectional(
  state: SyncCircuitState,
  endA: { readonly idOrRef: string; readonly pin: string },
  endB: { readonly idOrRef: string; readonly pin: string },
  options: {
    readonly wireColor?: string;
    readonly pcbTrack?: {
      readonly id?: string;
      readonly layer: 'TopLayer' | 'BottomLayer';
      readonly widthMm: number;
      readonly points: ReadonlyArray<readonly [number, number]>;
    };
  } = {}
): { next: SyncCircuitState; wireAdded: boolean; trackAdded: PcbTrackRecord | null } {
  const instA = findInstanceByIdOrRef(state.instances, endA.idOrRef);
  const instB = findInstanceByIdOrRef(state.instances, endB.idOrRef);
  if (!instA || !instB) return { next: state, wireAdded: false, trackAdded: null };
  if (instA.id === instB.id && endA.pin === endB.pin) return { next: state, wireAdded: false, trackAdded: null };

  const fallbackNets = buildFallbackNetlistFromWires(state.instances, state.wires);
  const netA = fallbackNets.netOf(instA.id, endA.pin);
  const netB = fallbackNets.netOf(instB.id, endB.pin);
  const alreadyConnected = netA >= 0 && netA === netB;

  let nextWires = state.wires.slice();
  let wireAdded = false;
  if (!alreadyConnected) {
    nextWires.push({
      a: { inst: instA.id, pin: endA.pin },
      b: { inst: instB.id, pin: endB.pin },
      color: options.wireColor ?? resolveWireColorForPins(endA.pin, endB.pin)
    });
    wireAdded = true;
  }

  let nextTracks = state.pcb.tracks.slice();
  let trackAdded: PcbTrackRecord | null = null;
  if (options.pcbTrack) {
    const updatedNets = buildFallbackNetlistFromWires(state.instances, nextWires);
    const { netNameOfPin } = buildPinNetNameLookup(state.instances, updatedNets);
    const resolvedNetName = netNameOfPin(instA.id, endA.pin) || `${instA.k}_${endA.pin}`;
    trackAdded = {
      id: options.pcbTrack.id ?? `trk_${Date.now().toString(36)}_${nextTracks.length + 1}`,
      layer: options.pcbTrack.layer,
      net: resolvedNetName,
      widthMm: options.pcbTrack.widthMm,
      points: options.pcbTrack.points.map((pt) => [Number(pt[0].toFixed(3)), Number(pt[1].toFixed(3))] as const),
      from: { k: instA.k, pin: endA.pin },
      to: { k: instB.k, pin: endB.pin }
    };
    nextTracks = [...nextTracks, trackAdded];
  }

  return {
    wireAdded,
    trackAdded,
    next: {
      instances: state.instances,
      wires: nextWires,
      viewLayout: state.viewLayout,
      pcb: { ...state.pcb, tracks: nextTracks }
    }
  };
}

/** Add a free copper segment or via on PCB, or change the PCB outline preset. */
export function cmdAddFreePcbTrack(state: SyncCircuitState, track: PcbTrackRecord): SyncCircuitState {
  return {
    ...state,
    pcb: { ...state.pcb, tracks: [...state.pcb.tracks, track] }
  };
}

export function cmdAddPcbVia(state: SyncCircuitState, via: PcbViaRecord): SyncCircuitState {
  return {
    ...state,
    pcb: { ...state.pcb, vias: [...state.pcb.vias, via] }
  };
}

export function cmdSetPcbOutlinePreset(
  state: SyncCircuitState,
  outlinePreset: PcbOutlinePresetId,
  dimensions?: { readonly widthMm?: number; readonly heightMm?: number }
): SyncCircuitState {
  return {
    ...state,
    pcb: {
      ...state.pcb,
      outlinePreset,
      ...(dimensions?.widthMm !== undefined ? { widthMm: dimensions.widthMm } : {}),
      ...(dimensions?.heightMm !== undefined ? { heightMm: dimensions.heightMm } : {})
    }
  };
}

/** Remove a PCB copper track, optionally disconnecting the corresponding electrical wire on Board & Schematic. */
export function cmdDeletePcbTrack(
  state: SyncCircuitState,
  trackId: string,
  options: { readonly disconnectWire?: boolean } = {}
): { next: SyncCircuitState; removedTrack: PcbTrackRecord | null; removedWireCount: number } {
  const target = state.pcb.tracks.find((t) => t.id === trackId) ?? null;
  if (!target) return { next: state, removedTrack: null, removedWireCount: 0 };

  const nextTracks = state.pcb.tracks.filter((t) => t.id !== trackId);
  let nextWires = state.wires.slice();
  let removedWireCount = 0;

  if (options.disconnectWire && target.from && target.to) {
    const instA = findInstanceByIdOrRef(state.instances, target.from.k);
    const instB = findInstanceByIdOrRef(state.instances, target.to.k);
    if (instA && instB) {
      const filtered = nextWires.filter((w) => {
        const matchFwd = w.a.inst === instA.id && w.a.pin === target.from?.pin && w.b.inst === instB.id && w.b.pin === target.to?.pin;
        const matchRev = w.a.inst === instB.id && w.a.pin === target.to?.pin && w.b.inst === instA.id && w.b.pin === target.from?.pin;
        return !(matchFwd || matchRev);
      });
      removedWireCount = nextWires.length - filtered.length;
      nextWires = filtered;
    }
  }

  return {
    removedTrack: target,
    removedWireCount,
    next: {
      ...state,
      wires: nextWires,
      pcb: { ...state.pcb, tracks: nextTracks }
    }
  };
}
