/* Autorouting engine for Schemarick Studio: deterministic multi-layer grid A*,
 * net-class constraints, keepout/locked-item respect, seeded ordering, hard
 * iteration/time budgets with partial results, congestion rip-up & retry,
 * via-cost minimisation, post-route DRC, beautification, push-and-shove with
 * rollback, 45/90/free-angle miter validation, tight-corridor meander insertion,
 * worker-parallel routing model with cancel, and single-undo sessions.
 *
 * Strict TypeScript, zero dependencies. The module is deterministic given a
 * seed and iteration budget (wall-clock budgets are opt-in and injected).
 */
import { DEFAULT_NET_CLASSES } from './industrial-engine.ts';
import { clamp } from './numeric.ts';
import {
  canRipUpItem,
  checkPathObstacles,
  resolveNetClass,
  segmentIntersectsRect,
  validateTrackAgainstNetClass,
  type CopperLayer,
  type RouteKeepout,
  type RouteNetClassRule
} from './pcb-route-constraints.ts';
import { pointToSegmentDistance, segmentToSegmentDistance, type Segment } from './pcb-si-integrity.ts';
import { runCooperativeSteps, type CooperativeRunStats } from './perf-utils.ts';

export interface Pt {
  x: number;
  y: number;
}

export type RouteOwner = 'autorouter' | 'user';

export interface RoutePad {
  x: number;
  y: number;
  layers?: CopperLayer[];
}

export interface RouteNet {
  id: string;
  name: string;
  classId: string;
  pads: RoutePad[];
  /** Lower number routes first; defaults derive from the net class. */
  priority?: number;
}

export interface RoutedTrack {
  id: string;
  netId: string;
  layer: CopperLayer;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  widthMm: number;
  owner: RouteOwner;
  locked?: boolean;
}

export interface RoutedVia {
  id: string;
  netId: string;
  x: number;
  y: number;
  fromLayer: CopperLayer;
  toLayer: CopperLayer;
  drillMm: number;
  padMm: number;
  owner: RouteOwner;
  locked?: boolean;
}

export interface RouteBoard {
  width: number;
  height: number;
  layers: CopperLayer[];
  nets: RouteNet[];
  tracks: RoutedTrack[];
  vias: RoutedVia[];
  keepouts?: RouteKeepout[];
  netClassRules?: RouteNetClassRule[];
}

export const DEFAULT_ROUTE_CLASSES: readonly RouteNetClassRule[] = DEFAULT_NET_CLASSES.map((c) => ({
  id: c.id,
  traceWidthMm: c.traceWidthMm,
  clearanceMm: c.clearanceMm,
  viaDrillMm: c.viaDrillMm,
  viaPadMm: c.viaPadMm,
  maxCurrentA: c.maxCurrentA
}));

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Deterministic mulberry32 PRNG used for seeded tie-breaking. */
export function createSeededRng(seed: number): () => number {
  let a = (Number.isFinite(seed) ? Math.floor(seed) : 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CLASS_PRIORITY: Readonly<Record<string, number>> = {
  'high-speed': 0,
  'diff-pair': 1,
  power: 2,
  'high-voltage': 3,
  analog: 4,
  default: 5
};

/** Deterministic net order: explicit priority, class rank, name, id. */
export function orderNetsDeterministically(nets: readonly RouteNet[]): RouteNet[] {
  return nets
    .map((n) => ({ n }))
    .sort((a, b) => {
      const pa = a.n.priority ?? CLASS_PRIORITY[a.n.classId] ?? 9;
      const pb = b.n.priority ?? CLASS_PRIORITY[b.n.classId] ?? 9;
      return pa - pb || a.n.name.localeCompare(b.n.name) || a.n.id.localeCompare(b.n.id);
    })
    .map(({ n }) => n);
}

export function cloneBoard(board: RouteBoard): RouteBoard {
  return {
    width: board.width,
    height: board.height,
    layers: [...board.layers],
    nets: board.nets.map((n) => ({ ...n, pads: n.pads.map((p) => ({ ...p, ...(p.layers ? { layers: [...p.layers] } : {}) })) })),
    tracks: board.tracks.map((t) => ({ ...t })),
    vias: board.vias.map((v) => ({ ...v })),
    ...(board.keepouts ? { keepouts: board.keepouts.map((k) => ({ ...k, ...(k.layers ? { layers: [...k.layers] } : {}) })) } : {}),
    ...(board.netClassRules ? { netClassRules: board.netClassRules.map((r) => ({ ...r })) } : {})
  };
}

// ---------------------------------------------------------------------------
// 1. Grid A* with via cost
// ---------------------------------------------------------------------------

interface GridPos {
  x: number;
  y: number;
  layer: number;
}

function gridKey(p: GridPos): string {
  return `${p.x},${p.y},${p.layer}`;
}

interface HeapNode {
  key: string;
  pos: GridPos;
  f: number;
  h: number;
  order: number;
}

class BinaryHeap {
  private items: HeapNode[] = [];

  private static less(a: HeapNode, b: HeapNode): boolean {
    if (a.f !== b.f) return a.f < b.f;
    if (a.h !== b.h) return a.h < b.h;
    return a.order < b.order;
  }

  get size(): number {
    return this.items.length;
  }

  push(node: HeapNode): void {
    const items = this.items;
    items.push(node);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const node = items[i];
      const parentNode = items[parent];
      if (node === undefined || parentNode === undefined || !BinaryHeap.less(node, parentNode)) break;
      items[i] = parentNode;
      items[parent] = node;
      i = parent;
    }
  }

  pop(): HeapNode | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0];
    if (top === undefined) return undefined;
    const last = items.pop();
    if (items.length > 0 && last !== undefined) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        const left = items[l];
        const smallestNode = items[smallest];
        if (left !== undefined && smallestNode !== undefined && BinaryHeap.less(left, smallestNode)) smallest = l;
        const right = items[r];
        const smallestNode2 = items[smallest];
        if (right !== undefined && smallestNode2 !== undefined && BinaryHeap.less(right, smallestNode2)) smallest = r;
        if (smallest === i) break;
        const current = items[i];
        const target = items[smallest];
        if (current === undefined || target === undefined) break;
        items[i] = target;
        items[smallest] = current;
        i = smallest;
      }
    }
    return top;
  }
}

interface SearchContext {
  width: number;
  height: number;
  layerCount: number;
  blocked: ReadonlySet<string>;
  extraCost: (p: GridPos) => number;
  viaCost: number;
  diagonal: boolean;
  maxExpansions: number;
  /** Seeded tie-breaker for equal f/h nodes (deterministic per seed). */
  tieBreak?: () => number;
}

interface SearchResult {
  path: GridPos[] | null;
  expansions: number;
  explored: string[];
}

function octile(dx: number, dy: number): number {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  return ax > ay ? ax + (Math.SQRT2 - 1) * ay : ay + (Math.SQRT2 - 1) * ax;
}

function searchGrid(start: GridPos, goal: GridPos, ctx: SearchContext): SearchResult {
  const startKey = gridKey(start);
  const goalKey = gridKey(goal);
  const heap = new BinaryHeap();
  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, string>();
  const posByKey = new Map<string, GridPos>([[startKey, start]]);
  const closed = new Set<string>();
  const explored: string[] = [];
  let order = 0;
  const nextOrder = (): number => (ctx.tieBreak ? ctx.tieBreak() : order++);
  const h0 = ctx.diagonal ? octile(goal.x - start.x, goal.y - start.y) : Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y);
  heap.push({ key: startKey, pos: start, f: h0, h: h0, order: nextOrder() });

  const moves: Array<{ dx: number; dy: number; cost: number }> = [
    { dx: 1, dy: 0, cost: 1 },
    { dx: -1, dy: 0, cost: 1 },
    { dx: 0, dy: 1, cost: 1 },
    { dx: 0, dy: -1, cost: 1 }
  ];
  if (ctx.diagonal) {
    moves.push(
      { dx: 1, dy: 1, cost: Math.SQRT2 },
      { dx: 1, dy: -1, cost: Math.SQRT2 },
      { dx: -1, dy: 1, cost: Math.SQRT2 },
      { dx: -1, dy: -1, cost: Math.SQRT2 }
    );
  }

  let expansions = 0;
  while (heap.size > 0) {
    const cur = heap.pop() as HeapNode;
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);
    expansions++;
    if (explored.length < 4000) explored.push(cur.key);
    if (cur.key === goalKey) {
      const path: GridPos[] = [];
      let k: string | undefined = goalKey;
      while (k) {
        path.unshift(posByKey.get(k) as GridPos);
        k = cameFrom.get(k);
      }
      return { path, expansions, explored };
    }
    if (expansions > ctx.maxExpansions) break;
    const curG = gScore.get(cur.key) ?? Infinity;
    const neighbors: Array<{ pos: GridPos; cost: number }> = [];
    for (const m of moves) {
      const nx = cur.pos.x + m.dx;
      const ny = cur.pos.y + m.dy;
      if (nx < 0 || ny < 0 || nx >= ctx.width || ny >= ctx.height) continue;
      neighbors.push({ pos: { x: nx, y: ny, layer: cur.pos.layer }, cost: m.cost });
    }
    if (cur.pos.layer + 1 < ctx.layerCount) neighbors.push({ pos: { x: cur.pos.x, y: cur.pos.y, layer: cur.pos.layer + 1 }, cost: ctx.viaCost });
    if (cur.pos.layer - 1 >= 0) neighbors.push({ pos: { x: cur.pos.x, y: cur.pos.y, layer: cur.pos.layer - 1 }, cost: ctx.viaCost });

    for (const nb of neighbors) {
      const nk = gridKey(nb.pos);
      if (closed.has(nk)) continue;
      if (ctx.blocked.has(nk) && nk !== goalKey && nk !== startKey) continue;
      const tentative = curG + nb.cost + ctx.extraCost(nb.pos);
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, tentative);
        cameFrom.set(nk, cur.key);
        posByKey.set(nk, nb.pos);
        const h = ctx.diagonal ? octile(goal.x - nb.pos.x, goal.y - nb.pos.y) : Math.abs(goal.x - nb.pos.x) + Math.abs(goal.y - nb.pos.y);
        heap.push({ key: nk, pos: nb.pos, f: tentative + h, h, order: nextOrder() });
      }
    }
  }
  return { path: null, expansions, explored };
}

// ---------------------------------------------------------------------------
// 2. Board occupancy & connectivity
// ---------------------------------------------------------------------------

interface UnionFind {
  parent: Map<string, string>;
  find: (k: string) => string;
  union: (a: string, b: string) => void;
}

function makeUnionFind(): UnionFind {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let root = parent.get(k) ?? k;
    if (root === k) {
      parent.set(k, k);
      return k;
    }
    root = find(root);
    parent.set(k, root);
    return root;
  };
  return {
    parent,
    find,
    union(a: string, b: string) {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    }
  };
}

function nodeKey(netId: string, x: number, y: number, layer: string): string {
  return `${netId}|${round(x, 3)},${round(y, 3)}|${layer}`;
}

/** Per-net connectivity across pads, tracks and vias (union-find). */
export function computeNetCompletion(board: RouteBoard): {
  total: number;
  connected: number;
  completionPct: number;
  perNet: Array<{ netId: string; connected: boolean }>;
} {
  const perNet = board.nets.map((net) => {
    if (net.pads.length <= 1) return { netId: net.id, connected: true };
    const uf = makeUnionFind();
    const allLayers = board.layers;
    for (const pad of net.pads) {
      const layers = pad.layers && pad.layers.length > 0 ? pad.layers : allLayers;
      const firstLayer = layers[0];
      if (firstLayer === undefined) continue;
      const first = nodeKey(net.id, pad.x, pad.y, firstLayer);
      uf.find(first);
      for (const layer of layers.slice(1)) uf.union(first, nodeKey(net.id, pad.x, pad.y, layer));
    }
    for (const t of board.tracks) {
      if (t.netId !== net.id) continue;
      uf.union(nodeKey(net.id, t.x1, t.y1, t.layer), nodeKey(net.id, t.x2, t.y2, t.layer));
    }
    for (const v of board.vias) {
      if (v.netId !== net.id) continue;
      uf.union(nodeKey(net.id, v.x, v.y, v.fromLayer), nodeKey(net.id, v.x, v.y, v.toLayer));
    }
    // A pad may be connected through a track endpoint on another layer via a via.
    const allRoots = net.pads.flatMap((pad) => {
      const layers = pad.layers && pad.layers.length > 0 ? pad.layers : allLayers;
      return layers.map((layer) => uf.find(nodeKey(net.id, pad.x, pad.y, layer)));
    });
    const connected = allRoots.every((r) => r === allRoots[0]);
    return { netId: net.id, connected };
  });
  const total = board.nets.length;
  const connected = perNet.filter((p) => p.connected).length;
  return { total, connected, completionPct: total === 0 ? 100 : round((connected / total) * 100, 1), perNet };
}

/** Exact routed-net completion percentage for a board. */
export function computeCompletionPct(board: RouteBoard): number {
  return computeNetCompletion(board).completionPct;
}

// ---------------------------------------------------------------------------
// 3. Post-route DRC
// ---------------------------------------------------------------------------

export interface DrcViolation {
  kind: 'clearance' | 'width' | 'via-rule' | 'keepout' | 'board-edge';
  a?: string;
  b?: string;
  at: Pt;
  detail: string;
}

export interface DrcReport {
  ok: boolean;
  violations: DrcViolation[];
  checkedTracks: number;
  checkedVias: number;
  completionPct: number;
}

function trackSegment(t: RoutedTrack): Segment {
  return { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 };
}

function segmentDistance(a: Segment, b: Segment): number {
  return segmentToSegmentDistance(a, b);
}

function ruleFor(board: RouteBoard, classId: string, rules: readonly RouteNetClassRule[]): RouteNetClassRule {
  void board;
  try {
    return resolveNetClass(classId, rules);
  } catch {
    const fallback = rules.find((r) => r.id === classId) ?? rules[0];
    return fallback ?? { id: classId, traceWidthMm: 0.25, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6 };
  }
}

/**
 * Full post-route DRC: same-layer clearance between different nets, track↔via
 * and via↔via clearance, net-class width/via rules, keepouts and board-edge
 * clearance. Reports the exact routed-net completion percentage.
 */
export function runPostRouteDrc(
  board: RouteBoard,
  opts?: { netClassRules?: readonly RouteNetClassRule[]; edgeClearanceMm?: number }
): DrcReport {
  const rules = opts?.netClassRules ?? board.netClassRules ?? DEFAULT_ROUTE_CLASSES;
  const edge = Math.max(0, finiteOr(opts?.edgeClearanceMm ?? 0.2, 0.2));
  const violations: DrcViolation[] = [];
  const netById = new Map(board.nets.map((n) => [n.id, n]));
  const classOf = (netId: string) => netById.get(netId)?.classId ?? 'default';
  const clearanceBetween = (a: string, b: string) =>
    Math.max(ruleFor(board, classOf(a), rules).clearanceMm, ruleFor(board, classOf(b), rules).clearanceMm);

  for (let i = 0; i < board.tracks.length; i++) {
    const t = board.tracks[i];
    if (t === undefined) continue;
    const rule = ruleFor(board, classOf(t.netId), rules);
    for (const v of validateTrackAgainstNetClass({ widthMm: t.widthMm, layer: t.layer }, rule)) {
      violations.push({ kind: v.kind === 'width' ? 'width' : 'via-rule', a: t.id, at: { x: t.x1, y: t.y1 }, detail: v.detail });
    }
    for (const k of board.keepouts ?? []) {
      if (k.layers && !k.layers.includes(t.layer)) continue;
      if (segmentIntersectsRect(trackSegment(t), k)) {
        violations.push({ kind: 'keepout', a: t.id, b: k.id, at: { x: t.x1, y: t.y1 }, detail: `Track ${t.id} enters keepout ${k.id}.` });
      }
    }
    const edgeDist = Math.min(
      ...[
        { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }
      ].map((s) => {
        let m = Infinity;
        for (let q = 0; q <= 16; q++) {
          const f = q / 16;
          const x = s.x1 + (s.x2 - s.x1) * f;
          const y = s.y1 + (s.y2 - s.y1) * f;
          m = Math.min(m, x, board.width - x, y, board.height - y);
        }
        return m;
      })
    );
    if (edgeDist < edge) {
      violations.push({ kind: 'board-edge', a: t.id, at: { x: t.x1, y: t.y1 }, detail: `Track ${t.id} is ${round(edgeDist, 2)} mm from the board edge (min ${edge} mm).` });
    }
    for (let j = i + 1; j < board.tracks.length; j++) {
      const u = board.tracks[j];
      if (u === undefined) continue;
      if (u.layer !== t.layer || u.netId === t.netId) continue;
      const d = segmentDistance(trackSegment(t), trackSegment(u));
      const req = clearanceBetween(t.netId, u.netId) + (t.widthMm + u.widthMm) / 2;
      if (d < req - 1e-6) {
        violations.push({
          kind: 'clearance',
          a: t.id,
          b: u.id,
          at: { x: round((t.x1 + u.x1) / 2, 3), y: round((t.y1 + u.y1) / 2, 3) },
          detail: `Tracks ${t.id}/${u.id} are ${round(d, 2)} mm apart; ${round(req, 2)} mm required.`
        });
      }
    }
    for (const v of board.vias) {
      if (v.netId === t.netId) continue;
      if (v.fromLayer !== t.layer && v.toLayer !== t.layer) continue;
      const d = pointToSegmentDistance(v.x, v.y, trackSegment(t));
      const req = clearanceBetween(t.netId, v.netId) + t.widthMm / 2 + v.padMm / 2;
      if (d < req - 1e-6) {
        violations.push({
          kind: 'clearance',
          a: t.id,
          b: v.id,
          at: { x: v.x, y: v.y },
          detail: `Track ${t.id} and via ${v.id} are ${round(d, 2)} mm apart; ${round(req, 2)} mm required.`
        });
      }
    }
  }
  for (let i = 0; i < board.vias.length; i++) {
    const v = board.vias[i];
    if (v === undefined) continue;
    const rule = ruleFor(board, classOf(v.netId), rules);
    for (const err of validateTrackAgainstNetClass({ widthMm: rule.traceWidthMm, via: { drillMm: v.drillMm, padMm: v.padMm } }, rule)) {
      violations.push({ kind: 'via-rule', a: v.id, at: { x: v.x, y: v.y }, detail: err.detail });
    }
    for (let j = i + 1; j < board.vias.length; j++) {
      const u = board.vias[j];
      if (u === undefined) continue;
      if (u.netId === v.netId) continue;
      const d = Math.hypot(u.x - v.x, u.y - v.y);
      const req = clearanceBetween(v.netId, u.netId) + v.padMm / 2 + u.padMm / 2;
      if (d < req - 1e-6) {
        violations.push({
          kind: 'clearance',
          a: v.id,
          b: u.id,
          at: { x: v.x, y: v.y },
          detail: `Vias ${v.id}/${u.id} are ${round(d, 2)} mm apart; ${round(req, 2)} mm required.`
        });
      }
    }
  }
  return {
    ok: violations.length === 0,
    violations,
    checkedTracks: board.tracks.length,
    checkedVias: board.vias.length,
    completionPct: computeCompletionPct(board)
  };
}

// ---------------------------------------------------------------------------
// 4. Autorouting with budgets, rip-up, via cost, progress
// ---------------------------------------------------------------------------

export interface RouteProgress {
  pass: number;
  netId: string;
  routed: number;
  total: number;
  completionPct: number;
  expansions: number;
  rippedUp: number;
  elapsedMs: number;
}

export interface RouteOptions {
  seed?: number;
  gridMm?: number;
  maxIterations?: number;
  maxMs?: number;
  now?: () => number;
  viaCost?: number;
  diagonal?: boolean;
  maxPasses?: number;
  maxRipUps?: number;
  congestionWeight?: number;
  edgeClearanceMm?: number;
  drcAfterPass?: boolean;
  onProgress?: (p: RouteProgress) => void;
  netClassRules?: readonly RouteNetClassRule[];
}

export interface RouteResult {
  board: RouteBoard;
  completionPct: number;
  unroutedNetIds: string[];
  passes: number;
  expansions: number;
  rippedUp: number;
  elapsedMs: number;
  budgetExhausted: boolean;
  progress: RouteProgress[];
  drc: DrcReport;
  drcReports: DrcReport[];
  instant: boolean;
}

interface IdAllocator {
  next: () => number;
}

function buildBlockedSet(
  board: RouteBoard,
  routingNetId: string,
  rules: readonly RouteNetClassRule[],
  opts: { gridMm: number; edgeClearanceMm: number; ignoreNetIds?: ReadonlySet<string> }
): Set<string> {
  const blocked = new Set<string>();
  const grid = Math.max(0.05, opts.gridMm);
  const w = Math.round(board.width / grid);
  const h = Math.round(board.height / grid);
  /* Rasterizers close over the local blocked set (0077: no argument mutation). */
  const rasterizeSegment = (s: Segment, layer: number, radiusCells: number): void => {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const steps = Math.max(1, Math.ceil(len / 0.5));
    const r2 = radiusCells * radiusCells;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(s.x1 + (s.x2 - s.x1) * t);
      const cy = Math.round(s.y1 + (s.y2 - s.y1) * t);
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        for (let dy = -radiusCells; dy <= radiusCells; dy++) {
          if (dx * dx + dy * dy > r2) continue;
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          blocked.add(`${x},${y},${layer}`);
        }
      }
    }
  };
  const rasterizeCircle = (cx: number, cy: number, radiusCells: number, layer: number): void => {
    const r2 = radiusCells * radiusCells;
    for (let dx = -radiusCells; dx <= radiusCells; dx++) {
      for (let dy = -radiusCells; dy <= radiusCells; dy++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = Math.round(cx) + dx;
        const y = Math.round(cy) + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        blocked.add(`${x},${y},${layer}`);
      }
    }
  };
  const layerIndex = new Map(board.layers.map((l, i) => [l, i]));
  const ignore = opts.ignoreNetIds;
  const netById = new Map(board.nets.map((n) => [n.id, n]));
  const clearanceOf = (netId: string) => {
    const net = netById.get(netId);
    const rule = net ? ruleForCached(net.classId, rules) : { clearanceMm: 0.2 };
    return rule.clearanceMm;
  };

  for (const t of board.tracks) {
    if (t.netId === routingNetId || ignore?.has(t.netId)) continue;
    const li = layerIndex.get(t.layer);
    if (li === undefined) continue;
    const clearance = clearanceOf(t.netId);
    const radius = Math.ceil((t.widthMm / 2 + clearance) / grid);
    const seg = trackSegment(t);
    rasterizeSegment({ x1: seg.x1 / grid, y1: seg.y1 / grid, x2: seg.x2 / grid, y2: seg.y2 / grid }, li, radius);
  }
  for (const v of board.vias) {
    if (v.netId === routingNetId || ignore?.has(v.netId)) continue;
    const clearance = clearanceOf(v.netId);
    const radius = Math.ceil((v.padMm / 2 + clearance) / grid);
    const from = layerIndex.get(v.fromLayer);
    const to = layerIndex.get(v.toLayer);
    const lo = from === undefined ? 0 : Math.min(from, to ?? from);
    const hi = to === undefined ? (from ?? 0) : Math.max(from ?? 0, to);
    for (let li = lo; li <= hi; li++) rasterizeCircle(v.x / grid, v.y / grid, radius, li);
  }
  for (const net of board.nets) {
    if (net.id === routingNetId) continue;
    const clearance = clearanceOf(net.id);
    for (const pad of net.pads) {
      const layers = pad.layers && pad.layers.length > 0 ? pad.layers : board.layers;
      const radius = Math.ceil((0.3 + clearance) / grid);
      for (const layer of layers) {
        const li = layerIndex.get(layer);
        if (li !== undefined) rasterizeCircle(pad.x / grid, pad.y / grid, radius, li);
      }
    }
  }
  for (const k of board.keepouts ?? []) {
    const layers = k.layers && k.layers.length > 0 ? k.layers : board.layers;
    for (const layer of layers) {
      const li = layerIndex.get(layer);
      if (li === undefined) continue;
      const x0 = Math.max(0, Math.floor(k.x / grid));
      const y0 = Math.max(0, Math.floor(k.y / grid));
      const x1 = Math.min(w - 1, Math.ceil((k.x + k.w) / grid));
      const y1 = Math.min(h - 1, Math.ceil((k.y + k.h) / grid));
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) blocked.add(`${x},${y},${li}`);
    }
  }
  const edgeCells = Math.ceil(opts.edgeClearanceMm / grid);
  for (let li = 0; li < board.layers.length; li++) {
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (x < edgeCells || y < edgeCells || x >= w - edgeCells || y >= h - edgeCells) blocked.add(`${x},${y},${li}`);
      }
    }
  }
  return blocked;
}

function ruleForCached(classId: string, rules: readonly RouteNetClassRule[]): RouteNetClassRule {
  try {
    return resolveNetClass(classId, rules);
  } catch {
    return rules.find((r) => r.id === classId) ?? rules[0] ?? { id: classId, traceWidthMm: 0.25, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6 };
  }
}

function padLayerIndex(pad: RoutePad, layers: readonly CopperLayer[]): number {
  if (pad.layers && pad.layers.length > 0) {
    const padLayer = pad.layers[0];
    if (padLayer !== undefined) {
      const idx = layers.indexOf(padLayer);
      if (idx >= 0) return idx;
    }
  }
  return 0;
}

interface NetRouteOutcome {
  ok: boolean;
  tracks: RoutedTrack[];
  vias: RoutedVia[];
  expansions: number;
  explored: string[];
  bestEffortCells: string[];
}

function routeNetOnBoard(
  board: RouteBoard,
  net: RouteNet,
  rule: RouteNetClassRule,
  ids: IdAllocator,
  opts: { gridMm: number; viaCost: number; diagonal: boolean; edgeClearanceMm: number; maxExpansions: number; congestion: ReadonlyMap<string, number>; congestionWeight: number; rules: readonly RouteNetClassRule[]; tieBreak?: () => number }
): NetRouteOutcome {
  const tracks: RoutedTrack[] = [];
  const vias: RoutedVia[] = [];
  let expansions = 0;
  const exploredAll: string[] = [];
  const bestEffort: string[] = [];
  const grid = Math.max(0.05, opts.gridMm);
  const widthCells = Math.round(board.width / grid);
  const heightCells = Math.round(board.height / grid);
  const pads = [...net.pads].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pads.length <= 1) return { ok: true, tracks, vias, expansions: 0, explored: exploredAll, bestEffortCells: bestEffort };
  const working = cloneBoard(board);
  const layerAt = (idx: number): CopperLayer => {
    const layer = board.layers[idx];
    if (layer === undefined) throw new Error(`Layer index ${idx} is out of range (${board.layers.length} layers).`);
    return layer;
  };
  const mkTrack = (a: GridPos, b: GridPos, layer: number): RoutedTrack => ({
    id: `rt-${ids.next()}`,
    netId: net.id,
    layer: layerAt(layer),
    x1: a.x * grid,
    y1: a.y * grid,
    x2: b.x * grid,
    y2: b.y * grid,
    widthMm: rule.traceWidthMm,
    owner: 'autorouter'
  });
  const mkVia = (p: GridPos, from: number, to: number): RoutedVia => ({
    id: `rv-${ids.next()}`,
    netId: net.id,
    x: p.x * grid,
    y: p.y * grid,
    fromLayer: layerAt(from),
    toLayer: layerAt(to),
    drillMm: rule.viaDrillMm,
    padMm: rule.viaPadMm,
    owner: 'autorouter'
  });
  for (let i = 1; i < pads.length; i++) {
    const from = pads[i - 1];
    const to = pads[i];
    if (from === undefined || to === undefined) continue;
    const blocked = buildBlockedSet(working, net.id, opts.rules, { gridMm: grid, edgeClearanceMm: opts.edgeClearanceMm, ignoreNetIds: new Set([net.id]) });
    const start: GridPos = { x: Math.round(from.x / grid), y: Math.round(from.y / grid), layer: padLayerIndex(from, board.layers) };
    const goal: GridPos = { x: Math.round(to.x / grid), y: Math.round(to.y / grid), layer: padLayerIndex(to, board.layers) };
    const res = searchGrid(start, goal, {
      width: widthCells,
      height: heightCells,
      layerCount: board.layers.length,
      blocked,
      extraCost: (p) => opts.congestionWeight * (opts.congestion.get(`${p.x},${p.y},${p.layer}`) ?? 0),
      viaCost: opts.viaCost,
      diagonal: opts.diagonal,
      maxExpansions: Math.max(1, opts.maxExpansions - expansions),
      ...(opts.tieBreak ? { tieBreak: opts.tieBreak } : {})
    });
    expansions += res.expansions;
    exploredAll.push(...res.explored.slice(0, 1000));
    if (!res.path) {
      // Record the explored region as best-effort congestion target.
      bestEffort.push(...res.explored.slice(0, 500));
      return { ok: false, tracks: [], vias: [], expansions, explored: exploredAll, bestEffortCells: bestEffort };
    }
    // Convert grid path → tracks and vias, merging collinear runs.
    const newTracks: RoutedTrack[] = [];
    const newVias: RoutedVia[] = [];
    let runStart = res.path[0];
    if (runStart === undefined) return { ok: false, tracks: [], vias: [], expansions, explored: exploredAll, bestEffortCells: bestEffort };
    for (let k = 1; k < res.path.length; k++) {
      const prev = res.path[k - 1];
      const p = res.path[k];
      if (prev === undefined || p === undefined) continue;
      if (p.layer !== prev.layer) {
        if (runStart.x !== prev.x || runStart.y !== prev.y) newTracks.push(mkTrack(runStart, prev, prev.layer));
        newVias.push(mkVia(prev, prev.layer, p.layer));
        runStart = p;
        continue;
      }
      const moveX = p.x - prev.x;
      const moveY = p.y - prev.y;
      const runX = prev.x - runStart.x;
      const runY = prev.y - runStart.y;
      const sameDir =
        (runX === 0 && runY === 0) ||
        (Math.sign(runX) === Math.sign(moveX) && Math.sign(runY) === Math.sign(moveY) && runX * moveY === runY * moveX);
      if (!sameDir) {
        if (runStart.x !== prev.x || runStart.y !== prev.y) newTracks.push(mkTrack(runStart, prev, prev.layer));
        runStart = prev;
      }
    }
    const last = res.path[res.path.length - 1];
    if (last !== undefined && (runStart.x !== last.x || runStart.y !== last.y)) newTracks.push(mkTrack(runStart, last, last.layer));
    tracks.push(...newTracks);
    vias.push(...newVias);
    working.tracks.push(...newTracks);
    working.vias.push(...newVias);
  }
  return { ok: true, tracks, vias, expansions, explored: exploredAll, bestEffortCells: bestEffort };
}

function boardWirelengthMm(board: RouteBoard): number {
  return round(
    board.tracks.reduce((sum, t) => sum + Math.hypot(t.x2 - t.x1, t.y2 - t.y1), 0),
    3
  );
}

/**
 * Route a board with deterministic ordering, net-class constraints, budgets,
 * via-cost minimisation and congestion-driven rip-up/retry. Returns partial
 * results when a budget is exhausted.
 */
export function routeBoard(board: RouteBoard, options: RouteOptions = {}): RouteResult {
  const now = options.now ?? (() => Date.now());
  const t0 = now();
  const gridMm = Math.max(0.05, finiteOr(options.gridMm ?? 0.5, 0.5));
  const viaCost = Math.max(0, finiteOr(options.viaCost ?? 20, 20));
  const congestionWeight = Math.max(0, finiteOr(options.congestionWeight ?? 6, 6));
  const maxIterations = Math.max(1, finiteOr(options.maxIterations ?? 200000, 200000));
  const maxMs = options.maxMs !== undefined ? Math.max(1, finiteOr(options.maxMs, 1)) : Number.POSITIVE_INFINITY;
  const maxPasses = Math.max(1, Math.floor(finiteOr(options.maxPasses ?? 3, 3)));
  const maxRipUps = Math.max(0, Math.floor(finiteOr(options.maxRipUps ?? 8, 8)));
  const edgeClearance = Math.max(0, finiteOr(options.edgeClearanceMm ?? 0.2, 0.2));
  const rules = options.netClassRules ?? board.netClassRules ?? DEFAULT_ROUTE_CLASSES;
  const seed = finiteOr(options.seed ?? 0, 0);
  const rng = createSeededRng(seed);
  const ids: IdAllocator = (() => {
    let n = 0;
    return { next: () => ++n };
  })();

  let work = cloneBoard(board);
  const ordered = orderNetsDeterministically(board.nets);
  const queue: string[] = ordered.map((n) => n.id);
  const attempts = new Map<string, number>();
  const congestion = new Map<string, number>();
  const progress: RouteProgress[] = [];
  let expansions = 0;
  let rippedUp = 0;
  let budgetExhausted = false;
  let pass = 0;
  const failed = new Set<string>();
  const drcReports: DrcReport[] = [];

  const initialCompletion = computeNetCompletion(work);
  const nothingToRoute = initialCompletion.connected === initialCompletion.total;
  const elapsed = () => Math.max(0, now() - t0);
  const report = (netId: string) => {
    const c = computeNetCompletion(work);
    const p: RouteProgress = {
      pass,
      netId,
      routed: c.connected,
      total: c.total,
      completionPct: c.completionPct,
      expansions,
      rippedUp,
      elapsedMs: round(elapsed(), 1)
    };
    progress.push(p);
    options.onProgress?.(p);
  };

  if (!nothingToRoute) {
    while (queue.length > 0 && pass < maxPasses) {
      if (expansions >= maxIterations || elapsed() >= maxMs) {
        budgetExhausted = true;
        break;
      }
      const netId = queue.shift() as string;
      if (failed.has(netId)) continue;
      if (computeNetCompletion(work).perNet.find((p) => p.netId === netId)?.connected) continue;
      const net = board.nets.find((n) => n.id === netId);
      if (!net) continue;
      const rule = ruleForCached(net.classId, rules);
      const outcome = routeNetOnBoard(work, net, rule, ids, {
        gridMm,
        viaCost,
        diagonal: options.diagonal ?? false,
        edgeClearanceMm: edgeClearance,
        maxExpansions: Math.min(20000, maxIterations - expansions),
        congestion,
        congestionWeight,
        rules,
        tieBreak: () => rng()
      });
      expansions += outcome.expansions;
      attempts.set(netId, (attempts.get(netId) ?? 0) + 1);
      if (outcome.ok) {
        work.tracks.push(...outcome.tracks);
        work.vias.push(...outcome.vias);
        report(netId);
        continue;
      }
      // Congestion cost map: bump the best-effort explored region.
      for (const key of outcome.bestEffortCells) congestion.set(key, (congestion.get(key) ?? 0) + 1);
      const canRetry = rippedUp < maxRipUps && (attempts.get(netId) ?? 0) < 3;
      if (canRetry) {
        // Rip up the most recently added routable net that is not user-owned.
        const victimNetIds = new Set(work.tracks.filter((t) => t.owner === 'autorouter' && canRipUpItem({ id: t.id, owner: t.owner, locked: t.locked })).map((t) => t.netId));
        const victim = ordered
          .map((n) => n.id)
          .filter((id) => victimNetIds.has(id) && id !== netId && !failed.has(id))
          .sort((a, b) => {
            const ra = CLASS_PRIORITY[board.nets.find((n) => n.id === a)?.classId ?? 'default'] ?? 9;
            const rb = CLASS_PRIORITY[board.nets.find((n) => n.id === b)?.classId ?? 'default'] ?? 9;
            return rb - ra || b.localeCompare(a);
          })[0];
        if (victim) {
          work = {
            ...work,
            tracks: work.tracks.filter((t) => !(t.netId === victim && t.owner === 'autorouter' && canRipUpItem({ id: t.id, owner: t.owner, locked: t.locked }))),
            vias: work.vias.filter((v) => !(v.netId === victim && v.owner === 'autorouter' && canRipUpItem({ id: v.id, owner: v.owner, locked: v.locked })))
          };
          rippedUp++;
          queue.unshift(victim);
          queue.unshift(netId);
          report(netId);
          continue;
        }
      }
      failed.add(netId);
      report(netId);
    }
    pass++;
  }

  // Post-route DRC runs automatically after the routing pass (0306).
  if (!nothingToRoute && options.drcAfterPass !== false) {
    drcReports.push(runPostRouteDrc(work, { netClassRules: rules, edgeClearanceMm: edgeClearance }));
  }
  const lastReport = drcReports[drcReports.length - 1];
  const drc = lastReport ?? runPostRouteDrc(work, { netClassRules: rules, edgeClearanceMm: edgeClearance });
  const completion = computeNetCompletion(work);
  const unrouted = completion.perNet.filter((p) => !p.connected).map((p) => p.netId);
  void boardWirelengthMm;
  return {
    board: work,
    completionPct: completion.completionPct,
    unroutedNetIds: unrouted,
    passes: pass,
    expansions,
    rippedUp,
    elapsedMs: round(elapsed(), 1),
    budgetExhausted,
    progress,
    drc,
    drcReports,
    instant: nothingToRoute
  };
}

// ---------------------------------------------------------------------------
// 5. Beautification
// ---------------------------------------------------------------------------

export interface BeautifyChanges {
  merged: number;
  staircases: number;
  acuteAngles: number;
  redundantVias: number;
}

export interface BeautifyResult {
  board: RouteBoard;
  changes: BeautifyChanges;
}

type Polyline = Pt[];

function chainSegments(tracks: readonly RoutedTrack[]): Polyline[] {
  const remaining = tracks.map((t) => ({ x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }));
  const polys: Polyline[] = [];
  while (remaining.length > 0) {
    const first = remaining.shift();
    if (first === undefined) break;
    let poly: Polyline = [{ x: first.x1, y: first.y1 }, { x: first.x2, y: first.y2 }];
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < remaining.length; i++) {
        const s = remaining[i];
        const head = poly[0];
        const tail = poly[poly.length - 1];
        if (s === undefined || head === undefined || tail === undefined) continue;
        const eq = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
        if (eq(tail, { x: s.x1, y: s.y1 })) {
          poly.push({ x: s.x2, y: s.y2 });
        } else if (eq(tail, { x: s.x2, y: s.y2 })) {
          poly.push({ x: s.x1, y: s.y1 });
        } else if (eq(head, { x: s.x2, y: s.y2 })) {
          poly.unshift({ x: s.x1, y: s.y1 });
        } else if (eq(head, { x: s.x1, y: s.y1 })) {
          poly.unshift({ x: s.x2, y: s.y2 });
        } else {
          continue;
        }
        remaining.splice(i, 1);
        grew = true;
        break;
      }
    }
    polys.push(poly);
  }
  return polys;
}

function collinear(a: Pt, b: Pt, c: Pt): boolean {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return Math.abs(cross) < 1e-6;
}

function interiorAngleDeg(a: Pt, b: Pt, c: Pt): number {
  const ax = a.x - b.x;
  const ay = a.y - b.y;
  const cx = c.x - b.x;
  const cy = c.y - b.y;
  const la = Math.hypot(ax, ay);
  const lc = Math.hypot(cx, cy);
  if (la < 1e-9 || lc < 1e-9) return 180;
  return (Math.acos(clamp((ax * cx + ay * cy) / (la * lc), -1, 1)) * 180) / Math.PI;
}

/**
 * Post-route beautification: merge collinear segments, replace 90° staircases
 * with 45° chamfers, miter acute corners and drop redundant vias. User-owned
 * geometry is never modified unless `includeUserTracks` is set.
 */
export function beautifyRoute(board: RouteBoard, opts?: { includeUserTracks?: boolean; chamferMm?: number }): BeautifyResult {
  const chamfer = Math.max(0.1, finiteOr(opts?.chamferMm ?? 0.3, 0.3));
  const includeUser = Boolean(opts?.includeUserTracks);
  const changes: BeautifyChanges = { merged: 0, staircases: 0, acuteAngles: 0, redundantVias: 0 };
  const out = cloneBoard(board);
  const keep: RoutedTrack[] = [];
  const rebuild: RoutedTrack[] = [];
  for (const t of out.tracks) {
    if (t.owner === 'user' && !includeUser) keep.push(t);
    else rebuild.push(t);
  }

  const groups = new Map<string, RoutedTrack[]>();
  for (const t of rebuild) {
    const key = `${t.netId}|${t.layer}|${t.widthMm}`;
    const arr = groups.get(key) ?? [];
    arr.push(t);
    groups.set(key, arr);
  }
  const beautified: RoutedTrack[] = [];
  let serial = 0;
  for (const key of Array.from(groups.keys()).sort()) {
    const tracks = groups.get(key) as RoutedTrack[];
    const [netId, layer] = key.split('|') as [string, CopperLayer];
    for (const poly of chainSegments(tracks)) {
      // Merge collinear vertices.
      const merged: Pt[] = [];
      for (const p of poly) {
        const last = merged[merged.length - 1];
        const prev = merged[merged.length - 2];
        if (prev !== undefined && last !== undefined && collinear(prev, last, p)) {
          merged[merged.length - 1] = p;
          changes.merged++;
        } else if (last === undefined || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) {
          merged.push(p);
        }
      }
      // Chamfer sharp corners (staircase and acute).
      const firstMerged = merged[0];
      if (firstMerged === undefined) continue;
      const shaped: Pt[] = [firstMerged];
      for (let i = 1; i < merged.length - 1; i++) {
        const a = merged[i - 1];
        const b = merged[i];
        const c = merged[i + 1];
        if (a === undefined || b === undefined || c === undefined) continue;
        const angle = interiorAngleDeg(a, b, c);
        const la = Math.hypot(a.x - b.x, a.y - b.y);
        const lc = Math.hypot(c.x - b.x, c.y - b.y);
        if (angle < 90 - 1e-6) changes.acuteAngles++;
        if (angle <= 90 + 1e-6 && Math.min(la, lc) >= chamfer * 2) {
          if (Math.abs(angle - 90) < 1e-6) changes.staircases++;
          const p1 = { x: b.x + ((a.x - b.x) / la) * chamfer, y: b.y + ((a.y - b.y) / la) * chamfer };
          const p2 = { x: b.x + ((c.x - b.x) / lc) * chamfer, y: b.y + ((c.y - b.y) / lc) * chamfer };
          shaped.push(p1, p2);
        } else {
          shaped.push(b);
        }
      }
      const lastMerged = merged[merged.length - 1];
      if (lastMerged !== undefined) shaped.push(lastMerged);
      for (let i = 1; i < shaped.length; i++) {
        const a = shaped[i - 1];
        const b = shaped[i];
        if (a === undefined || b === undefined) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-6) continue;
        beautified.push({
          id: `bt-${serial++}`,
          netId,
          layer,
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          widthMm: tracks[0]?.widthMm ?? 0.25,
          owner: tracks[0]?.owner ?? 'autorouter'
        });
      }
    }
  }
  // Redundant vias: no track on one side, or same-layer via.
  const keptVias = out.vias.filter((v) => {
    if (v.owner === 'user' && !includeUser) return true;
    if (v.fromLayer === v.toLayer) {
      changes.redundantVias++;
      return false;
    }
    const hasFrom = beautified.some((t) => t.netId === v.netId && t.layer === v.fromLayer && (Math.hypot(t.x1 - v.x, t.y1 - v.y) < 0.75 || Math.hypot(t.x2 - v.x, t.y2 - v.y) < 0.75));
    const hasTo = beautified.some((t) => t.netId === v.netId && t.layer === v.toLayer && (Math.hypot(t.x1 - v.x, t.y1 - v.y) < 0.75 || Math.hypot(t.x2 - v.x, t.y2 - v.y) < 0.75));
    if (!hasFrom || !hasTo) {
      changes.redundantVias++;
      return false;
    }
    return true;
  });
  out.tracks = [...keep, ...beautified];
  out.vias = keptVias;
  return { board: out, changes };
}

// ---------------------------------------------------------------------------
// 6. Miter validation (45° / 90° with arc / free angle)
// ---------------------------------------------------------------------------

export type AngleMode = '45' | '90' | 'free';

export interface MiterArc {
  cx: number;
  cy: number;
  r: number;
  startDeg: number;
  endDeg: number;
}

export interface MiterResult {
  points: Pt[];
  arcs: MiterArc[];
  ok: boolean;
  errors: string[];
}

/** Validate a polyline for self-intersections and degenerate segments. */
export function validateMiteredPath(points: readonly Pt[]): { ok: boolean; errors: string[]; selfIntersections: Array<{ i: number; j: number; at: Pt }> } {
  const errors: string[] = [];
  const selfIntersections: Array<{ i: number; j: number; at: Pt }> = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    const len = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (len < 1e-6) errors.push(`Degenerate segment ${i - 1}→${i}.`);
  }
  const segs: Segment[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    segs.push({ x1: prev.x, y1: prev.y, x2: cur.x, y2: cur.y });
  }
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 2; j < segs.length; j++) {
      const a = segs[i];
      const b = segs[j];
      if (a === undefined || b === undefined) continue;
      const d1 = (a.x2 - a.x1) * (b.y1 - a.y1) - (a.y2 - a.y1) * (b.x1 - a.x1);
      const d2 = (a.x2 - a.x1) * (b.y2 - a.y1) - (a.y2 - a.y1) * (b.x2 - a.x1);
      const d3 = (b.x2 - b.x1) * (a.y1 - b.y1) - (b.y2 - b.y1) * (a.x1 - b.x1);
      const d4 = (b.x2 - b.x1) * (a.y2 - b.y1) - (b.y2 - b.y1) * (a.x2 - b.x1);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
        const t = d1 / (d1 - d2);
        selfIntersections.push({ i, j, at: { x: round(a.x1 + (a.x2 - a.x1) * t, 3), y: round(a.y1 + (a.y2 - a.y1) * t, 3) } });
      }
    }
  }
  if (selfIntersections.length > 0) errors.push(`${selfIntersections.length} self-intersection(s) in mitered path.`);
  return { ok: errors.length === 0, errors, selfIntersections };
}

function snapDirection(from: Pt, to: Pt): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return { x: from.x, y: from.y };
  const angle = Math.atan2(dy, dx);
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  return { x: round(from.x + Math.cos(snapped) * len, 6), y: round(from.y + Math.sin(snapped) * len, 6) };
}

/**
 * Miter a polyline for 45°, 90°-with-arc or free-angle routing. 45° mode snaps
 * every segment to a multiple of 45°; 90° mode keeps orthogonal segments and
 * emits arc geometry at corners; free mode preserves angles but validates the
 * result. Never returns a self-intersecting path as `ok`.
 */
export function miterPolyline(points: readonly Pt[], mode: AngleMode, opts?: { radiusMm?: number }): MiterResult {
  const errors: string[] = [];
  const arcs: MiterArc[] = [];
  const r = Math.max(0.05, finiteOr(opts?.radiusMm ?? 0.3, 0.3));
  if (points.length < 2) return { points: [...points], arcs, ok: false, errors: ['Need at least two points.'] };
  let work: Pt[];
  if (mode === '45') {
    const snapped: Pt[] = [];
    const firstPoint = points[0];
    if (firstPoint !== undefined) snapped.push(firstPoint);
    for (let i = 1; i < points.length; i++) {
      const prev = snapped[snapped.length - 1];
      const cur = points[i];
      if (prev === undefined || cur === undefined) continue;
      snapped.push(snapDirection(prev, cur));
    }
    work = snapped;
  } else {
    work = points.map((p) => ({ x: p.x, y: p.y }));
  }
  if (mode === '90') {
    // Orthogonalise: keep dominant axis per segment.
    const ortho: Pt[] = [];
    const firstWork = work[0];
    if (firstWork !== undefined) ortho.push(firstWork);
    for (let i = 1; i < work.length; i++) {
      const prev = ortho[ortho.length - 1];
      const cur = work[i];
      if (prev === undefined || cur === undefined) continue;
      const dx = Math.abs(cur.x - prev.x);
      const dy = Math.abs(cur.y - prev.y);
      ortho.push(dx >= dy ? { x: cur.x, y: prev.y } : { x: prev.x, y: cur.y });
    }
    work = ortho;
  }
  const firstShaped = work[0];
  if (firstShaped === undefined) return { points: [], arcs, ok: false, errors: [...errors, 'No points.'] };
  const shaped: Pt[] = [firstShaped];
  for (let i = 1; i < work.length - 1; i++) {
    const a = work[i - 1];
    const b = work[i];
    const c = work[i + 1];
    if (a === undefined || b === undefined || c === undefined) continue;
    const la = Math.hypot(a.x - b.x, a.y - b.y);
    const lc = Math.hypot(c.x - b.x, c.y - b.y);
    if (la < 1e-6 || lc < 1e-6) {
      shaped.push(b);
      continue;
    }
    const ux = (a.x - b.x) / la;
    const uy = (a.y - b.y) / la;
    const vx = (c.x - b.x) / lc;
    const vy = (c.y - b.y) / lc;
    const turn = Math.abs(ux * vy - uy * vx);
    if (turn < 1e-6) {
      shaped.push(b);
      continue;
    }
    const rr = Math.min(r, la / 2, lc / 2);
    if (mode === '90') {
      const t1 = { x: b.x + ux * rr, y: b.y + uy * rr };
      const t2 = { x: b.x + vx * rr, y: b.y + vy * rr };
      const cx = b.x + (vx - ux) * rr;
      const cy = b.y + (vy - uy) * rr;
      const startDeg = round((Math.atan2(t1.y - cy, t1.x - cx) * 180) / Math.PI, 2);
      const endDeg = round((Math.atan2(t2.y - cy, t2.x - cx) * 180) / Math.PI, 2);
      shaped.push(t1, t2);
      arcs.push({ cx: round(cx, 6), cy: round(cy, 6), r: round(rr, 6), startDeg, endDeg });
    } else {
      const p1 = { x: b.x + ux * rr, y: b.y + uy * rr };
      const p2 = { x: b.x + vx * rr, y: b.y + vy * rr };
      shaped.push(p1, p2);
    }
  }
  const lastWork = work[work.length - 1];
  if (lastWork !== undefined) shaped.push(lastWork);
  const validation = validateMiteredPath(shaped);
  errors.push(...validation.errors);
  return { points: shaped, arcs, ok: validation.ok, errors };
}

// ---------------------------------------------------------------------------
// 7. Push-and-shove with rollback
// ---------------------------------------------------------------------------

export interface ShoveRequest {
  netId: string;
  layer: CopperLayer;
  points: Pt[];
  widthMm?: number;
}

export interface ShoveResult {
  ok: boolean;
  board: RouteBoard;
  shoved: string[];
  rolledBack: boolean;
  reason?: string;
  violationCount: number;
}

function trackDistanceToSegment(t: RoutedTrack, s: Segment): number {
  return segmentToSegmentDistance(trackSegment(t), s);
}

/**
 * Push-and-shove a requested route: blocking autorouter tracks are displaced
 * perpendicular to the shove direction; if any shove would create a short or
 * exceed the shove budget, the whole transaction is rolled back to the exact
 * pre-shove board. The returned board never contains illegal geometry.
 */
export function shoveRoute(
  board: RouteBoard,
  request: ShoveRequest,
  opts?: { maxShoveMm?: number; maxIterations?: number; netClassRules?: readonly RouteNetClassRule[] }
): ShoveResult {
  const snapshot = cloneBoard(board);
  const maxShove = Math.max(0.05, finiteOr(opts?.maxShoveMm ?? 2, 2));
  const maxIterations = Math.max(1, Math.floor(finiteOr(opts?.maxIterations ?? 8, 8)));
  const rules = opts?.netClassRules ?? board.netClassRules ?? DEFAULT_ROUTE_CLASSES;
  const rule = ruleForCached(board.nets.find((n) => n.id === request.netId)?.classId ?? 'default', rules);
  const width = Math.max(0.05, finiteOr(request.widthMm ?? rule.traceWidthMm, rule.traceWidthMm));
  const work = cloneBoard(board);
  const shoved: string[] = [];
  const newTracks: RoutedTrack[] = [];
  for (let i = 1; i < request.points.length; i++) {
    const prev = request.points[i - 1];
    const cur = request.points[i];
    if (prev === undefined || cur === undefined) continue;
    newTracks.push({
      id: `sh-${i}`,
      netId: request.netId,
      layer: request.layer,
      x1: prev.x,
      y1: prev.y,
      x2: cur.x,
      y2: cur.y,
      widthMm: width,
      owner: 'autorouter'
    });
  }
  work.tracks.push(...newTracks);
  let iterations = 0;
  for (;;) {
    if (iterations++ >= maxIterations) {
      return { ok: false, board: snapshot, shoved, rolledBack: true, reason: 'Shove iteration budget exhausted (deadlock).', violationCount: runPostRouteDrc(work, { netClassRules: rules }).violations.length };
    }
    const firstTrack = newTracks[0];
    const lastTrack = newTracks[newTracks.length - 1];
    if (firstTrack === undefined || lastTrack === undefined) {
      return { ok: false, board: snapshot, shoved, rolledBack: true, reason: 'Degenerate shove request.', violationCount: 0 };
    }
    const reqSeg = { x1: firstTrack.x1, y1: firstTrack.y1, x2: lastTrack.x2, y2: lastTrack.y2 };
    const colliding = work.tracks.filter((t) => t.netId !== request.netId && t.layer === request.layer && trackDistanceToSegment(t, reqSeg) < (t.widthMm + width) / 2 + rule.clearanceMm);
    if (colliding.length === 0) {
      const drc = runPostRouteDrc(work, { netClassRules: rules });
      const reqViolations = drc.violations.length;
      if (reqViolations > 0) {
        return { ok: false, board: snapshot, shoved, rolledBack: true, reason: 'Shove would create clearance violations.', violationCount: reqViolations };
      }
      return { ok: true, board: work, shoved, rolledBack: false, violationCount: 0 };
    }
    let moved = false;
    for (const blocker of colliding) {
      if (!canRipUpItem({ id: blocker.id, owner: blocker.owner, locked: blocker.locked })) {
        return { ok: false, board: snapshot, shoved, rolledBack: true, reason: `Locked ${blocker.owner} track ${blocker.id} blocks the shove.`, violationCount: colliding.length };
      }
      const dx = blocker.x2 - blocker.x1;
      const dy = blocker.y2 - blocker.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const needed = (blocker.widthMm + width) / 2 + rule.clearanceMm + 0.01;
      const deficit = needed - trackDistanceToSegment(blocker, reqSeg);
      if (deficit > maxShove) {
        return { ok: false, board: snapshot, shoved, rolledBack: true, reason: `Blocking track ${blocker.id} needs ${round(deficit, 2)} mm shove > ${maxShove} mm budget.`, violationCount: colliding.length };
      }
      const push = Math.max(0.05, deficit + 0.01);
      const candidates = [1, -1].map((sign) => ({
        ...blocker,
        x1: blocker.x1 + nx * push * sign,
        y1: blocker.y1 + ny * push * sign,
        x2: blocker.x2 + nx * push * sign,
        y2: blocker.y2 + ny * push * sign
      }));
      const candidate = candidates.find((cand) => {
        if (cand.x1 < 0 || cand.y1 < 0 || cand.x2 < 0 || cand.y2 < 0 || cand.x1 > work.width || cand.x2 > work.width || cand.y1 > work.height || cand.y2 > work.height) return false;
        if (trackDistanceToSegment(cand, reqSeg) < needed - 1e-6) return false;
        return !work.tracks.some(
          (o) =>
            o.id !== blocker.id &&
            o.layer === cand.layer &&
            o.netId !== cand.netId &&
            trackDistanceToSegment(o, { x1: cand.x1, y1: cand.y1, x2: cand.x2, y2: cand.y2 }) <
              (o.widthMm + cand.widthMm) / 2 + rule.clearanceMm
        );
      });
      if (!candidate) {
        return { ok: false, board: snapshot, shoved, rolledBack: true, reason: `No legal displacement for blocking track ${blocker.id}.`, violationCount: colliding.length };
      }
      const idx = work.tracks.findIndex((t) => t.id === blocker.id);
      work.tracks[idx] = candidate;
      shoved.push(blocker.id);
      moved = true;
    }
    if (!moved) {
      return { ok: false, board: snapshot, shoved, rolledBack: true, reason: 'Deadlock: no track could be shoved.', violationCount: colliding.length };
    }
  }
}

// ---------------------------------------------------------------------------
// 8. Tight-corridor meander insertion with graceful fallback
// ---------------------------------------------------------------------------

export interface MeanderInsertOptions {
  corridorWidthMm: number;
  amplitudeMm: number;
  spacingMm: number;
  clearanceMm: number;
  traceWidthMm: number;
}

export interface MeanderInsertResult {
  points: Pt[];
  insertedMm: number;
  amplitudeMm: number;
  legs: number;
  fits: boolean;
  reason?: string;
}

function minSelfDistance(points: readonly Pt[]): number {
  const segs: Segment[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    segs.push({ x1: prev.x, y1: prev.y, x2: cur.x, y2: cur.y });
  }
  let min = Infinity;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 2; j < segs.length; j++) {
      const a = segs[i];
      const b = segs[j];
      if (a === undefined || b === undefined) continue;
      const d = Math.min(
        pointToSegmentDistance(a.x1, a.y1, b),
        pointToSegmentDistance(a.x2, a.y2, b),
        pointToSegmentDistance(b.x1, b.y1, a),
        pointToSegmentDistance(b.x2, b.y2, a)
      );
      if (d < min) min = d;
    }
  }
  return min;
}

/**
 * Insert a serpentine meander into the longest segment of a path while staying
 * inside a tight corridor. Tries decreasing amplitudes; when no amplitude fits,
 * returns the original path unchanged with `fits: false` (graceful fallback).
 */
export function insertMeanderInCorridor(points: readonly Pt[], extraLengthMm: number, opts: MeanderInsertOptions): MeanderInsertResult {
  const target = Math.max(0, finiteOr(extraLengthMm, 0));
  if (points.length < 2 || target <= 0) return { points: [...points], insertedMm: 0, amplitudeMm: 0, legs: 0, fits: target <= 0, ...(target <= 0 ? {} : { reason: 'Path too short.' }) };
  const trace = Math.max(0.02, finiteOr(opts.traceWidthMm, 0.2));
  const clearance = Math.max(0.02, finiteOr(opts.clearanceMm, 0.2));
  const corridor = Math.max(trace, finiteOr(opts.corridorWidthMm, 1));
  const minSpacing = Math.max(finiteOr(opts.spacingMm, trace + clearance), trace + clearance);
  let bestIndex = 1;
  let bestLen = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    const len = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (len > bestLen) {
      bestLen = len;
      bestIndex = i;
    }
  }
  const a = points[bestIndex - 1];
  const b = points[bestIndex];
  if (a === undefined || b === undefined) return { points: [...points], insertedMm: 0, amplitudeMm: 0, legs: 0, fits: false, reason: 'No segment long enough for a meander.' };
  if (bestLen < minSpacing * 2) return { points: [...points], insertedMm: 0, amplitudeMm: 0, legs: 0, fits: false, reason: 'No segment long enough for a meander.' };
  const ux = (b.x - a.x) / bestLen;
  const uy = (b.y - a.y) / bestLen;
  const maxAmplitude = Math.min(finiteOr(opts.amplitudeMm, 1), corridor - trace);
  let amplitude = Math.floor(maxAmplitude * 10) / 10;
  for (; amplitude >= 0.2; amplitude = Math.round((amplitude - 0.1) * 10) / 10) {
    const legs = Math.max(2, Math.ceil(target / (2 * amplitude)));
    const footprint = (2 * legs - 1) * minSpacing;
    if (footprint > bestLen * 0.9) continue;
    const meander: Pt[] = [{ x: a.x, y: a.y }];
    let cx = a.x;
    let cy = a.y;
    for (let leg = 0; leg < legs; leg++) {
      meander.push({ x: round(cx + -uy * amplitude, 4), y: round(cy + ux * amplitude, 4) });
      meander.push({ x: round(cx + -uy * amplitude + ux * minSpacing, 4), y: round(cy + ux * amplitude + uy * minSpacing, 4) });
      meander.push({ x: round(cx + ux * minSpacing, 4), y: round(cy + uy * minSpacing, 4) });
      cx += ux * minSpacing;
      cy += uy * minSpacing;
      if (leg < legs - 1) {
        meander.push({ x: round(cx + ux * minSpacing, 4), y: round(cy + uy * minSpacing, 4) });
        cx += ux * minSpacing;
        cy += uy * minSpacing;
      }
    }
    meander.push({ x: b.x, y: b.y });
    const selfDist = minSelfDistance(meander);
    if (selfDist < trace + clearance - 1e-6) continue;
    const inserted = 2 * amplitude * legs;
    const out = [...points.slice(0, bestIndex), ...meander.slice(1), ...points.slice(bestIndex + 1)];
    return { points: out, insertedMm: round(inserted, 3), amplitudeMm: amplitude, legs, fits: true };
  }
  return { points: [...points], insertedMm: 0, amplitudeMm: 0, legs: 0, fits: false, reason: 'Corridor too tight for the requested meander length.' };
}

// ---------------------------------------------------------------------------
// 9. Single-undo autoroute session
// ---------------------------------------------------------------------------

/**
 * Autoroute session model: every committed routing result is one undo entry,
 * so a single Ctrl+Z restores the entire previous board.
 */
export class AutorouteSession {
  private board: RouteBoard;
  private history: RouteBoard[] = [];
  private redoStack: RouteBoard[] = [];

  constructor(initial: RouteBoard) {
    this.board = cloneBoard(initial);
  }

  get current(): RouteBoard {
    return this.board;
  }

  get undoDepth(): number {
    return this.history.length;
  }

  get redoDepth(): number {
    return this.redoStack.length;
  }

  /** Commit a routing result as one atomic undo step. */
  commit(next: RouteBoard): void {
    this.history.push(cloneBoard(this.board));
    this.redoStack = [];
    this.board = cloneBoard(next);
    if (this.history.length > 64) this.history.shift();
  }

  /** Undo the whole last session in one operation. */
  undo(): RouteBoard | null {
    const prev = this.history.pop();
    if (!prev) return null;
    this.redoStack.push(cloneBoard(this.board));
    this.board = prev;
    return this.board;
  }

  redo(): RouteBoard | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.history.push(cloneBoard(this.board));
    this.board = next;
    return this.board;
  }
}

// ---------------------------------------------------------------------------
// 10. Worker-parallel routing model with cancel
// ---------------------------------------------------------------------------

export interface ParallelProgress {
  routed: number;
  total: number;
  completionPct: number;
  ticks: number;
  workerCount: number;
}

export interface ParallelRunResult {
  canceled: boolean;
  board: RouteBoard;
  progress: ParallelProgress;
  ticks: number;
}

/**
 * Deterministic worker-parallel routing model: each tick, up to `workerCount`
 * nets are routed against the current board snapshot and merged in net order.
 * `cancel()` stops between ticks and keeps the partial result. `onPreview`
 * receives the canvas preview after every tick.
 */
export class ParallelRouteModel {
  private readonly base: RouteBoard;
  private readonly options: RouteOptions;
  private readonly workerCount: number;
  private readonly queue: string[];
  private board: RouteBoard;
  private canceled = false;
  private ticks = 0;
  private routed = 0;
  private readonly onPreview: ((tracks: RoutedTrack[], progress: ParallelProgress) => void) | undefined;

  constructor(board: RouteBoard, options: RouteOptions & { workerCount?: number; onPreview?: (tracks: RoutedTrack[], progress: ParallelProgress) => void } = {}) {
    this.base = cloneBoard(board);
    this.options = options;
    this.workerCount = Math.max(1, Math.floor(finiteOr(options.workerCount ?? 2, 2)));
    this.queue = orderNetsDeterministically(board.nets).map((n) => n.id);
    this.board = cloneBoard(board);
    this.onPreview = options.onPreview;
  }

  get progress(): ParallelProgress {
    const total = this.base.nets.length;
    return { routed: this.routed, total, completionPct: total === 0 ? 100 : round((this.routed / total) * 100, 1), ticks: this.ticks, workerCount: this.workerCount };
  }

  cancel(): void {
    this.canceled = true;
  }

  get isCanceled(): boolean {
    return this.canceled;
  }

  /** Process one scheduling tick (up to workerCount nets). */
  step(): { done: boolean; routedNetIds: string[]; progress: ParallelProgress } {
    if (this.canceled || this.queue.length === 0) {
      return { done: true, routedNetIds: [], progress: this.progress };
    }
    this.ticks++;
    const routedNetIds: string[] = [];
    const batch = this.queue.splice(0, this.workerCount);
    for (const netId of batch) {
      const net = this.base.nets.find((n) => n.id === netId);
      if (!net) continue;
      const already = computeNetCompletion(this.board).perNet.find((p) => p.netId === netId)?.connected;
      if (already) {
        routedNetIds.push(netId);
        continue;
      }
      const { maxMs: _unusedMaxMs, onProgress: _unusedOnProgress, ...parallelOptions } = this.options;
      const partial = routeBoard(
        { ...this.board, nets: [net] },
        { ...parallelOptions, maxPasses: 1, maxRipUps: 0 }
      );
      const netTracks = partial.board.tracks.filter((t) => t.netId === netId);
      const netVias = partial.board.vias.filter((v) => v.netId === netId);
      if (netTracks.length > 0 || netVias.length > 0) {
        this.board.tracks.push(...netTracks);
        this.board.vias.push(...netVias);
        routedNetIds.push(netId);
      }
    }
    this.routed = computeNetCompletion(this.board).connected;
    const progress = this.progress;
    this.onPreview?.(this.board.tracks, progress);
    return { done: this.queue.length === 0, routedNetIds, progress };
  }

  run(): ParallelRunResult {
    for (;;) {
      const res = this.step();
      if (res.done || this.canceled) break;
    }
    return { canceled: this.canceled, board: this.board, progress: this.progress, ticks: this.ticks };
  }
}

/**
 * 0714: drive the worker-parallel autorouter cooperatively. Each scheduling
 * tick is one step and control yields whenever the slice budget is spent, so
 * routing never monopolizes the main thread; cancel() still stops between ticks.
 */
export async function driveParallelRouteCooperatively(
  model: ParallelRouteModel,
  opts: { budgetMs?: number; now?: () => number; yieldFn?: () => Promise<void>; maxTicks?: number } = {}
): Promise<{ ticks: number; done: boolean; canceled: boolean; progress: ParallelProgress; stats: CooperativeRunStats }> {
  const maxTicks = Number.isFinite(opts.maxTicks) ? Math.max(1, Math.floor(opts.maxTicks as number)) : 100000;
  let ticks = 0;
  let done = false;
  const tickSteps = function* (): Generator<() => void> {
    while (!done && ticks < maxTicks) {
      yield () => {
        const result = model.step();
        ticks++;
        done = result.done;
      };
    }
  };
  const stats = await runCooperativeSteps(tickSteps(), {
    ...(opts.budgetMs !== undefined ? { budgetMs: opts.budgetMs } : {}),
    ...(opts.now ? { now: opts.now } : {}),
    ...(opts.yieldFn ? { yieldFn: opts.yieldFn } : {})
  });
  return { ticks, done, canceled: model.isCanceled, progress: model.progress, stats };
}
