/* Schematic -> PCB synchronization planning (hardening 0201/0222/0228).
 *
 * The PCB side never deletes routing on its own: a sync first produces a plan
 * with a human-readable diff, and the routing is only dropped when the caller
 * explicitly confirms. Net-class directives collected from the schematic are
 * carried onto the PCB net objects without mutating the input board.
 *
 * Strict TypeScript, zero DOM/React dependencies so Node tests can drive it.
 */
import {
  cloneBoard,
  DEFAULT_ROUTE_CLASSES,
  type RouteBoard,
  type RoutedTrack,
  type RoutedVia
} from './pcb-route-engine.ts';

export interface PcbRoutingSnapshot {
  tracks: readonly RoutedTrack[];
  vias: readonly RoutedVia[];
}

export interface SchematicPcbNet {
  id: string;
  name?: string;
}

export interface PcbSyncPlan {
  /** True when the caller may apply the plan without further prompting. */
  ok: boolean;
  /** True when routing would be lost and no confirmation was supplied. */
  requiresConfirmation: boolean;
  confirmed: boolean;
  /** Net ids present in the PCB routing but absent from the new schematic. */
  orphanNetIds: string[];
  deletedTracks: RoutedTrack[];
  deletedVias: RoutedVia[];
  keptTracks: RoutedTrack[];
  keptVias: RoutedVia[];
  summary: string[];
}

function groupRoutingByNet(snapshot: PcbRoutingSnapshot): Map<string, { tracks: RoutedTrack[]; vias: RoutedVia[] }> {
  const byNet = new Map<string, { tracks: RoutedTrack[]; vias: RoutedVia[] }>();
  const slot = (netId: string) => {
    let entry = byNet.get(netId);
    if (!entry) {
      entry = { tracks: [], vias: [] };
      byNet.set(netId, entry);
    }
    return entry;
  };
  for (const track of snapshot.tracks) slot(String(track.netId)).tracks.push(track);
  for (const via of snapshot.vias) slot(String(via.netId)).vias.push(via);
  return byNet;
}

/**
 * 0222: diff the current PCB routing against the nets of the next schematic.
 *
 * Without `confirmed: true` the plan only *describes* the routing that would be
 * lost and keeps every track/via (`requiresConfirmation`), so a schematic sync
 * can never delete copper silently. With confirmation the orphaned routing is
 * returned in the `deleted*` lists and excluded from the `kept*` lists.
 */
export function planSchematicPcbSync(
  current: PcbRoutingSnapshot,
  nextNets: readonly SchematicPcbNet[],
  opts: { confirmed?: boolean; keepNetIds?: readonly string[] } = {}
): PcbSyncPlan {
  const confirmed = opts.confirmed === true;
  const valid = new Set<string>([
    ...nextNets.map((net) => String(net.id ?? '').trim()).filter(Boolean),
    ...(opts.keepNetIds ?? []).map((id) => String(id ?? '').trim()).filter(Boolean)
  ]);
  const byNet = groupRoutingByNet(current);
  const orphanNetIds = [...byNet.keys()].filter((netId) => !valid.has(netId)).sort();
  const orphanTracks = orphanNetIds.flatMap((netId) => byNet.get(netId)?.tracks ?? []);
  const orphanVias = orphanNetIds.flatMap((netId) => byNet.get(netId)?.vias ?? []);

  if (!orphanNetIds.length) {
    return {
      ok: true,
      requiresConfirmation: false,
      confirmed,
      orphanNetIds: [],
      deletedTracks: [],
      deletedVias: [],
      keptTracks: current.tracks.slice(),
      keptVias: current.vias.slice(),
      summary: ['No routing would be removed by this schematic sync.']
    };
  }

  const perNet = orphanNetIds.map((netId) => {
    const entry = byNet.get(netId);
    return `Net ${netId}: ${entry?.tracks.length ?? 0} track(s), ${entry?.vias.length ?? 0} via(s) ${confirmed ? 'deleted' : 'would be deleted'}.`;
  });
  const header =
    `Schematic sync would remove ${orphanTracks.length} track(s) and ${orphanVias.length} via(s) ` +
    `on ${orphanNetIds.length} net(s) (${orphanNetIds.join(', ')}).`;

  if (!confirmed) {
    return {
      ok: false,
      requiresConfirmation: true,
      confirmed: false,
      orphanNetIds,
      deletedTracks: [],
      deletedVias: [],
      keptTracks: current.tracks.slice(),
      keptVias: current.vias.slice(),
      summary: [header, ...perNet, 'Explicit user confirmation is required before deleting PCB routing.']
    };
  }

  const orphanTrackSet = new Set(orphanTracks);
  const orphanViaSet = new Set(orphanVias);
  return {
    ok: true,
    requiresConfirmation: false,
    confirmed: true,
    orphanNetIds,
    deletedTracks: orphanTracks,
    deletedVias: orphanVias,
    keptTracks: current.tracks.filter((track) => !orphanTrackSet.has(track)),
    keptVias: current.vias.filter((via) => !orphanViaSet.has(via)),
    summary: [
      `Confirmed: removed ${orphanTracks.length} track(s) and ${orphanVias.length} via(s) on ${orphanNetIds.length} net(s) (${orphanNetIds.join(', ')}).`,
      ...perNet
    ]
  };
}

/** 0222: apply a sync plan, refusing to drop routing the user has not confirmed. */
export function applyPcbSync(plan: PcbSyncPlan): PcbRoutingSnapshot {
  if (plan.requiresConfirmation || !plan.ok) {
    throw new Error('PCB sync requires explicit user confirmation before routing can be deleted.');
  }
  return { tracks: plan.keptTracks.slice(), vias: plan.keptVias.slice() };
}

export interface NetClassCarryResult {
  /** Deep copy of the input board with matched net classes applied. */
  board: RouteBoard;
  applied: Array<{ netName: string; classId: string }>;
  /** Assignments whose schematic net has no PCB net of the same name. */
  unmatched: Array<{ netIndex: number; netName: string; classId: string }>;
  /** Class ids referenced by the schematic but absent from the PCB rule table. */
  unknownClasses: string[];
}

function netKey(name: string): string {
  return String(name ?? '').trim().toUpperCase();
}

/**
 * 0228: carry schematic net-class directives onto PCB nets. The class id must
 * exist in the board's net-class rule table (or the built-in defaults); unknown
 * classes are reported instead of being invented. The input board is untouched.
 */
export function carryNetClassesToPcb(
  board: RouteBoard,
  assignments: ReadonlyArray<{ netIndex: number; classId: string }>,
  netNames: ReadonlyMap<number, string>
): NetClassCarryResult {
  const next = cloneBoard(board);
  const rules = next.netClassRules ?? DEFAULT_ROUTE_CLASSES;
  const knownClasses = new Set(rules.map((rule) => rule.id));
  const byName = new Map<string, RouteBoard['nets'][number]>();
  for (const net of next.nets) {
    const key = netKey(net.name);
    if (!byName.has(key)) byName.set(key, net);
  }
  const applied: NetClassCarryResult['applied'] = [];
  const unmatched: NetClassCarryResult['unmatched'] = [];
  const unknown = new Set<string>();
  for (const assignment of [...assignments].sort((a, b) => a.netIndex - b.netIndex)) {
    const netName = String(netNames.get(assignment.netIndex) ?? '').trim();
    const classId = String(assignment.classId ?? '').trim().toLowerCase();
    if (!classId || !knownClasses.has(classId)) {
      if (classId) unknown.add(classId);
      continue;
    }
    const target = netName ? byName.get(netKey(netName)) : undefined;
    if (!target) {
      unmatched.push({ netIndex: assignment.netIndex, netName, classId });
      continue;
    }
    target.classId = classId;
    applied.push({ netName: target.name, classId });
  }
  return { board: next, applied, unmatched, unknownClasses: [...unknown].sort() };
}
