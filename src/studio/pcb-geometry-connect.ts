/* Connectivity robustness: trace endpoint preservation on move, exact MST ratsnest,
 * split-net detection, net-tie/star-ground short classification and duplicate track
 * cleanup (strict TS, zero deps).
 */

import { segmentsIntersect, type Pt } from './pcb-geometry-polygon.ts';

export interface TraceLike {
  id: string;
  a: Pt;
  b: Pt;
  widthMm: number;
  layer: string;
  net?: string;
}

export interface PadLike {
  id: string;
  center: Pt;
  radiusMm: number;
  net?: string;
}

const TOUCH_EPS = 1e-6;

/* ------------------------------------------------------------------ */
/* 0273: keep trace endpoints attached when pads move/rotate          */
/* ------------------------------------------------------------------ */

export interface PadMove {
  padId: string;
  from: Pt;
  to: Pt;
}

export interface EndpointPreservation {
  traces: TraceLike[];
  reattached: Array<{ traceId: string; end: 'a' | 'b'; padId: string }>;
}

/**
 * Re-attach trace endpoints that were sitting on a moved pad center so nudging,
 * moving or rotating a footprint never leaves dangling stubs or broken connectivity.
 */
export function preserveTraceEndpointsOnMove(traces: TraceLike[], moves: PadMove[]): EndpointPreservation {
  const reattached: EndpointPreservation['reattached'] = [];
  const out = traces.map((t) => {
    let a = t.a;
    let b = t.b;
    for (const m of moves) {
      if (Math.hypot(a.x - m.from.x, a.y - m.from.y) <= TOUCH_EPS) {
        a = m.to;
        reattached.push({ traceId: t.id, end: 'a', padId: m.padId });
      }
      if (Math.hypot(b.x - m.from.x, b.y - m.from.y) <= TOUCH_EPS) {
        b = m.to;
        reattached.push({ traceId: t.id, end: 'b', padId: m.padId });
      }
    }
    return { ...t, a, b };
  });
  return { traces: out, reattached };
}

/* ------------------------------------------------------------------ */
/* 0275: exact MST ratsnest over live copper connectivity              */
/* ------------------------------------------------------------------ */

export interface RatsnestPin {
  id: string;
  net: string;
  x: number;
  y: number;
}

export interface Airwire {
  net: string;
  a: string;
  b: string;
  lengthMm: number;
}

export interface RatsnestResult {
  airwires: Airwire[];
  totalLengthMm: number;
  perNetLengthMm: Record<string, number>;
}

/**
 * Exact Euclidean minimum spanning tree per net (Prim's algorithm, O(n²)).
 * MST minimizes total airwire length, unlike a nearest-neighbour chain.
 */
export function computeRatsnestMst(pins: RatsnestPin[]): RatsnestResult {
  const byNet = new Map<string, RatsnestPin[]>();
  for (const p of pins) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const list = byNet.get(p.net) ?? [];
    list.push(p);
    byNet.set(p.net, list);
  }
  const airwires: Airwire[] = [];
  const perNetLengthMm: Record<string, number> = {};
  for (const [net, list] of byNet) {
    if (list.length < 2) { perNetLengthMm[net] = 0; continue; }
    const inTree = new Array<boolean>(list.length).fill(false);
    const best = new Array<number>(list.length).fill(Number.POSITIVE_INFINITY);
    const parent = new Array<number>(list.length).fill(-1);
    best[0] = 0;
    let total = 0;
    for (let iter = 0; iter < list.length; iter++) {
      let u = -1;
      for (let i = 0; i < list.length; i++) {
        const bi = best[i] ?? Number.POSITIVE_INFINITY;
        const bu = best[u] ?? Number.POSITIVE_INFINITY;
        if (!(inTree[i] ?? false) && (u === -1 || bi < bu)) u = i;
      }
      if (u === -1) break;
      inTree[u] = true;
      const pu = parent[u];
      const lu = list[u];
      if (pu !== undefined && pu >= 0 && lu !== undefined) {
        const lp = list[pu];
        if (lp !== undefined) {
          const len = Math.hypot(lu.x - lp.x, lu.y - lp.y);
          airwires.push({ net, a: lp.id, b: lu.id, lengthMm: Math.round(len * 1e6) / 1e6 });
          total += len;
        }
      }
      for (let v = 0; v < list.length; v++) {
        if (inTree[v] ?? false) continue;
        const lu2 = list[u];
        const lv = list[v];
        if (lu2 === undefined || lv === undefined) continue;
        const d = Math.hypot(lu2.x - lv.x, lu2.y - lv.y);
        if (d < (best[v] ?? Number.POSITIVE_INFINITY)) { best[v] = d; parent[v] = u; }
      }
    }
    perNetLengthMm[net] = Math.round(total * 1e6) / 1e6;
  }
  const totalLengthMm = Object.values(perNetLengthMm).reduce((s, v) => s + v, 0);
  return { airwires, totalLengthMm: Math.round(totalLengthMm * 1e6) / 1e6, perNetLengthMm };
}

/* ------------------------------------------------------------------ */
/* 0276: split-net detection after trace delete / pour repour         */
/* ------------------------------------------------------------------ */

class UnionFind {
  private parent: number[];
  constructor(n: number) { this.parent = Array.from({ length: n }, (_, i) => i); }
  find(i: number): number {
    let idx = i;
    for (;;) {
      const p = this.parent[idx];
      if (p === undefined || p === idx) break;
      const gp = this.parent[p];
      if (gp !== undefined) this.parent[idx] = gp;
      idx = p;
    }
    return idx;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

export interface CopperSegment {
  id: string;
  a: Pt;
  b: Pt;
  net: string;
}

export interface SplitNetReport {
  net: string;
  split: boolean;
  copperComponents: number;
  padGroups: string[][];
}

/**
 * Union copper segments that touch/intersect and pads that land on copper, then report
 * nets whose pads ended up in more than one copper island (a split net).
 */
export function detectSplitNets(segments: CopperSegment[], pads: PadLike[]): SplitNetReport[] {
  const nodes = [...segments, ...pads.map((p) => ({ id: p.id, a: p.center, b: p.center, net: p.net ?? '' }))];
  const uf = new UnionFind(nodes.length);
  const touches = (i: number, j: number): boolean => {
    const s = nodes[i];
    const t = nodes[j];
    if (s === undefined || t === undefined) return false;
    if (segmentsIntersect(s.a, s.b, t.a, t.b, TOUCH_EPS)) return true;
    return Math.hypot(s.a.x - t.a.x, s.a.y - t.a.y) <= TOUCH_EPS ||
      Math.hypot(s.b.x - t.b.x, s.b.y - t.b.y) <= TOUCH_EPS;
  };
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if ((nodes[i]?.net ?? '') !== (nodes[j]?.net ?? '')) continue;
      if (touches(i, j)) uf.union(i, j);
    }
  }
  const nets = new Set(pads.map((p) => p.net).filter((n): n is string => !!n));
  for (const s of segments) if (s.net) nets.add(s.net);
  const reports: SplitNetReport[] = [];
  for (const net of nets) {
    const padIdx = pads.map((p, i) => ({ p, i: segments.length + i })).filter((x) => x.p.net === net);
    const segIdx = segments.map((s, i) => ({ s, i })).filter((x) => x.s.net === net);
    const components = new Set<number>();
    for (const { i } of segIdx) components.add(uf.find(i));
    for (const { i } of padIdx) components.add(uf.find(i));
    const groups = new Map<number, string[]>();
    for (const { p, i } of padIdx) {
      const root = uf.find(i);
      groups.set(root, [...(groups.get(root) ?? []), p.id]);
    }
    const padGroups = [...groups.values()].map((g) => [...g].sort());
    reports.push({
      net,
      split: padGroups.length > 1,
      copperComponents: components.size,
      padGroups
    });
  }
  return reports.sort((a, b) => a.net.localeCompare(b.net));
}

/* ------------------------------------------------------------------ */
/* 0277: net ties and star grounds are not false shorts               */
/* ------------------------------------------------------------------ */

export interface NetTie {
  id: string;
  netA: string;
  netB: string;
  center?: Pt;
}

export type ConnectionClass = 'same-net' | 'intentional-tie' | 'short';

export interface ConnectionClassReport {
  kind: ConnectionClass;
  tieId?: string;
  message: string;
}

/** Classify a copper connection between two nets, honoring net ties / star grounds. */
export function classifyNetConnection(netA: string, netB: string, ties: NetTie[]): ConnectionClassReport {
  if (netA === netB) return { kind: 'same-net', message: `Both features are on ${netA}.` };
  const tie = ties.find((t) => (t.netA === netA && t.netB === netB) || (t.netA === netB && t.netB === netA));
  if (tie) return { kind: 'intentional-tie', tieId: tie.id, message: `${netA} and ${netB} are joined by net tie ${tie.id}.` };
  return { kind: 'short', message: `Unexpected short between ${netA} and ${netB}.` };
}

export interface StarGroundReport {
  starNet: string;
  memberNets: string[];
  tieIds: string[];
  valid: boolean;
  errors: string[];
}

/** Verify a star-ground point collects member nets only through net ties. */
export function auditStarGround(starNet: string, memberNets: string[], ties: NetTie[]): StarGroundReport {
  const errors: string[] = [];
  const tieIds: string[] = [];
  for (const member of memberNets) {
    if (member === starNet) continue;
    const tie = ties.find((t) => (t.netA === starNet && t.netB === member) || (t.netA === member && t.netB === starNet));
    if (!tie) errors.push(`${member} is not tied to ${starNet}.`);
    else tieIds.push(tie.id);
  }
  return { starNet, memberNets: [...memberNets].sort(), tieIds: tieIds.sort(), valid: errors.length === 0, errors };
}

/* ------------------------------------------------------------------ */
/* 0286: zero-thickness / duplicate overlapping track cleanup          */
/* ------------------------------------------------------------------ */

export interface TrackCleanup {
  tracks: TraceLike[];
  removed: Array<{ id: string; reason: 'zero-length' | 'invalid-width' | 'duplicate' | 'invalid-coordinate' }>;
}

/** Remove zero-length, non-positive-width, non-finite and duplicate overlapping tracks. */
export function cleanupTracks(tracks: TraceLike[], opts?: { minLengthMm?: number; mergeDuplicates?: boolean }): TrackCleanup {
  const minLen = opts?.minLengthMm ?? 1e-6;
  const mergeDuplicates = opts?.mergeDuplicates ?? true;
  const removed: TrackCleanup['removed'] = [];
  const kept: TraceLike[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    if (![t.a.x, t.a.y, t.b.x, t.b.y].every(Number.isFinite)) {
      removed.push({ id: t.id, reason: 'invalid-coordinate' });
      continue;
    }
    if (!(t.widthMm > 0) || !Number.isFinite(t.widthMm)) {
      removed.push({ id: t.id, reason: 'invalid-width' });
      continue;
    }
    if (Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y) < minLen) {
      removed.push({ id: t.id, reason: 'zero-length' });
      continue;
    }
    if (mergeDuplicates) {
      const p = (v: number) => Math.round(v * 1e6) / 1e6;
      const ends = [`${p(t.a.x)},${p(t.a.y)}`, `${p(t.b.x)},${p(t.b.y)}`].sort().join('|');
      const key = `${t.layer}|${p(t.widthMm)}|${ends}`;
      if (seen.has(key)) {
        removed.push({ id: t.id, reason: 'duplicate' });
        continue;
      }
      seen.add(key);
    }
    kept.push(t);
  }
  return { tracks: kept, removed };
}
