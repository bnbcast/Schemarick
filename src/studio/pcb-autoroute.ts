/* PCB 4/6-layer stackup, vias, diff pairs, keepouts, hatched pour, A* autorouter & layer visibility (strict TS, zero deps). */

type CopperLayerId = 'F.Cu' | 'In1.Cu' | 'In2.Cu' | 'In3.Cu' | 'In4.Cu' | 'B.Cu';

export const STACKUP_LAYERS: Readonly<Record<2 | 4 | 6, CopperLayerId[]>> = Object.freeze({
  2: ['F.Cu', 'B.Cu'],
  4: ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'],
  6: ['F.Cu', 'In1.Cu', 'In2.Cu', 'In3.Cu', 'In4.Cu', 'B.Cu']
});

interface ViaSpec {
  x: number;
  y: number;
  type: 'through' | 'blind' | 'buried';
  drillMm: number;
  diameterMm: number;
  fromLayer: CopperLayerId;
  toLayer: CopperLayerId;
}

/** Construct a validated PCB via specification (through-hole, blind, or buried). */
export function createViaSpec(
  x: number,
  y: number,
  type: ViaSpec['type'],
  opts?: { drillMm?: number; diameterMm?: number; fromLayer?: CopperLayerId; toLayer?: CopperLayerId }
): ViaSpec {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const rawDrill = opts?.drillMm ?? 0.3;
  const drillMm = Number.isFinite(rawDrill) ? Math.max(0.1, rawDrill) : 0.3;
  const rawDiam = opts?.diameterMm ?? Math.max(drillMm + 0.3, 0.6);
  const diameterMm = Number.isFinite(rawDiam) ? Math.max(drillMm, rawDiam) : Math.max(drillMm + 0.3, 0.6);
  const fromLayer = opts?.fromLayer ?? (type === 'buried' ? 'In1.Cu' : 'F.Cu');
  const toLayer = opts?.toLayer ?? (type === 'blind' ? 'In1.Cu' : type === 'buried' ? 'In2.Cu' : 'B.Cu');
  return { x: safeX, y: safeY, type, drillMm, diameterMm, fromLayer, toLayer };
}

/** Offset a centerline polyline into paired `+P` and `-N` differential trace polylines. */
export function computeDiffPairOffsets(
  centerline: Array<{ x: number; y: number }>,
  gapMm = 0.2,
  traceWidthMm = 0.2
): { pos: Array<{ x: number; y: number }>; neg: Array<{ x: number; y: number }> } {
  const halfOffset = (gapMm + traceWidthMm) / 2;
  const pos: Array<{ x: number; y: number }> = [];
  const neg: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < centerline.length; i++) {
    const cur = centerline[i];
    if (!cur) continue;
    const prev = centerline[Math.max(0, i - 1)] ?? cur;
    const next = centerline[Math.min(centerline.length - 1, i + 1)] ?? cur;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    pos.push({ x: Math.round((cur.x + nx * halfOffset) * 1000) / 1000, y: Math.round((cur.y + ny * halfOffset) * 1000) / 1000 });
    neg.push({ x: Math.round((cur.x - nx * halfOffset) * 1000) / 1000, y: Math.round((cur.y - ny * halfOffset) * 1000) / 1000 });
  }
  return { pos, neg };
}

const MAX_HATCH_LINES = 5000;

/** Generate diagonal 45° hatched copper-pour line segments across a rectangular zone. */
export function generateHatchedPourLines(
  x: number,
  y: number,
  w: number,
  h: number,
  pitchMm = 1.0
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return [];
  }
  const step = Number.isFinite(pitchMm) ? Math.max(0.25, pitchMm) : 1.0;
  const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let offset = -h; offset <= w + h && lines.length < MAX_HATCH_LINES; offset += step) {
    const x1 = Math.max(x, x + offset);
    const y1 = Math.max(y, y - offset);
    const x2 = Math.min(x + w, x + offset + h);
    const y2 = Math.min(y + h, y + h - Math.max(0, offset - w));
    if (x2 > x1 && y2 > y1) lines.push({ x1, y1, x2, y2 });
  }
  return lines;
}

interface KeepoutZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  reason?: string;
}

/** Return the keep-out zone containing `(px, py)`, or `null` if clear. */
export function isPointInKeepout(px: number, py: number, zones: KeepoutZone[]): KeepoutZone | null {
  for (const z of zones) {
    if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) return z;
  }
  return null;
}

/** Detect dangling trace segment endpoints not connected to any other segment or pad. */
export function detectDanglingTraceStubs(
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>,
  anchors: Array<{ x: number; y: number }>,
  tolMm = 0.05
): Array<{ x: number; y: number }> {
  const key = (x: number, y: number) => `${Math.round(x / tolMm)},${Math.round(y / tolMm)}`;
  const counts = new Map<string, { x: number; y: number; n: number }>();
  const touch = (x: number, y: number, add = 1) => {
    const k = key(x, y);
    const cur = counts.get(k) ?? { x, y, n: 0 };
    cur.n += add;
    counts.set(k, cur);
  };
  for (const s of segments) {
    touch(s.x1, s.y1, 1);
    touch(s.x2, s.y2, 1);
  }
  for (const a of anchors) touch(a.x, a.y, 2);
  return Array.from(counts.values())
    .filter((v) => v.n === 1)
    .map(({ x, y }) => ({ x, y }));
}

interface GridPoint {
  x: number;
  y: number;
}

/** Obstacle-avoiding 4-connected A* grid maze autorouter returning a path or `null` if blocked. */
export function mazeRouteGridAStar(
  width: number,
  height: number,
  start: GridPoint,
  goal: GridPoint,
  blocked: Set<string>
): GridPoint[] | null {
  const key = (x: number, y: number) => `${x},${y}`;
  const open: Array<{ x: number; y: number; f: number }> = [{ x: start.x, y: start.y, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) }];
  const gScore = new Map<string, number>([[key(start.x, start.y), 0]]);
  const cameFrom = new Map<string, GridPoint>();
  const dirs: GridPoint[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift() as { x: number; y: number; f: number };
    if (cur.x === goal.x && cur.y === goal.y) {
      const path: GridPoint[] = [{ x: cur.x, y: cur.y }];
      let k = key(cur.x, cur.y);
      while (cameFrom.has(k)) {
        const p = cameFrom.get(k) as GridPoint;
        path.unshift(p);
        k = key(p.x, p.y);
      }
      return path;
    }
    const curG = gScore.get(key(cur.x, cur.y)) ?? Infinity;
    for (const d of dirs) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nk = key(nx, ny);
      if (blocked.has(nk) && !(nx === goal.x && ny === goal.y)) continue;
      const tentativeG = curG + 1;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, { x: cur.x, y: cur.y });
        gScore.set(nk, tentativeG);
        const h = Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
        open.push({ x: nx, y: ny, f: tentativeG + h });
      }
    }
  }
  return null;
}

type NetPriorityClass = 'clock' | 'diff' | 'power' | 'signal';

const PRIORITY_RANK: Record<NetPriorityClass, number> = {
  clock: 0,
  diff: 1,
  power: 2,
  signal: 3
};

/** Sort nets for autorouting priority: clock → diff → power → signal. */
export function sortNetsByPriority<T extends { netClass: NetPriorityClass }>(nets: T[]): T[] {
  return nets.slice().sort((a, b) => PRIORITY_RANK[a.netClass] - PRIORITY_RANK[b.netClass]);
}

/** Layer visibility and solo opacity controller for F.Cu, B.Cu, Mask, and Silk layers. */
export class LayerVisibilityState {
  public visibility: Record<string, boolean> = { 'F.Cu': true, 'B.Cu': true, 'F.Mask': true, 'B.Mask': true, 'F.Silk': true, 'B.Silk': true };
  public soloLayer: string | null = null;

  getOpacity(layer: string): number {
    if (this.soloLayer) return this.soloLayer === layer ? 1 : 0.15;
    return this.visibility[layer] === false ? 0 : 1;
  }

  toggle(layer: string): void {
    this.visibility[layer] = this.visibility[layer] === false;
  }

  solo(layer: string | null): void {
    this.soloLayer = this.soloLayer === layer ? null : layer;
  }
}

/** Filter ratsnest airwires by visible net-class flags. */
export function filterRatsnestByNetClass<T extends { netClass: string }>(
  airwires: T[],
  hiddenClasses: Set<string>
): T[] {
  return airwires.filter((w) => !hiddenClasses.has(w.netClass));
}
