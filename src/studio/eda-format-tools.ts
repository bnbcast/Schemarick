/* Schematic net labels, buses, No-Connect/PWR flags, diff pairs, grid snap & KiCad export (strict TS, zero deps). */

/** Registry mapping short net labels to connected pin keys (`instanceId.pin`). */
export class NetLabelRegistry {
  private labels = new Map<string, Set<string>>();

  attach(label: string, pinKey: string): void {
    const k = label.trim();
    if (!k) return;
    let s = this.labels.get(k);
    if (!s) {
      s = new Set<string>();
      this.labels.set(k, s);
    }
    s.add(pinKey);
  }

  pinsFor(label: string): string[] {
    return Array.from(this.labels.get(label.trim()) ?? []);
  }

  allNets(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [k, s] of this.labels) out[k] = Array.from(s);
    return out;
  }
}

export interface HierarchicalPort {
  name: string;
  direction: 'input' | 'output' | 'bidirectional';
  sheet: string;
}

/** Create a hierarchical schematic net port descriptor. */
export function createHierarchicalPort(
  name: string,
  direction: HierarchicalPort['direction'],
  sheet = 'main'
): HierarchicalPort {
  return { name: name.trim(), direction, sheet };
}

/** Expand parallel bus notation like `D[0..7]` into `['D0', 'D1', ..., 'D7']`. */
export function expandBusNotation(expr: string): string[] {
  const m = /^([A-Za-z_][\w]*)\[(\d+)\.\.(\d+)\]$/.exec(expr.trim());
  if (!m) return [expr.trim()];
  const prefix = m[1];
  const a = parseInt(m[2], 10);
  const b = parseInt(m[3], 10);
  const step = a <= b ? 1 : -1;
  const out: string[] = [];
  for (let i = a; step > 0 ? i <= b : i >= b; i += step) out.push(`${prefix}${i}`);
  return out;
}

/** Track pins explicitly flagged as No-Connect (`X`) to silence ERC warnings. */
export class NoConnectRegistry {
  private flagged = new Set<string>();

  mark(instanceId: string, pin: string): void {
    this.flagged.add(`${instanceId}.${pin}`);
  }

  unmark(instanceId: string, pin: string): void {
    this.flagged.delete(`${instanceId}.${pin}`);
  }

  isFlagged(instanceId: string, pin: string): boolean {
    return this.flagged.has(`${instanceId}.${pin}`);
  }
}

/** Track nets carrying a `PWR_FLAG` marker confirming they are externally powered. */
export class PowerFlagRegistry {
  private nets = new Set<string>();

  add(net: string): void {
    this.nets.add(net.trim());
  }

  has(net: string): boolean {
    return this.nets.has(net.trim());
  }

  list(): string[] {
    return Array.from(this.nets);
  }
}

/** Group `_P` / `_N` differential pair net names into paired tuples. */
export function pairDifferentialNets(netNames: string[]): Array<{ base: string; pos: string; neg: string }> {
  const set = new Set(netNames);
  const pairs: Array<{ base: string; pos: string; neg: string }> = [];
  for (const name of netNames) {
    if (name.endsWith('_P')) {
      const base = name.slice(0, -2);
      const neg = `${base}_N`;
      if (set.has(neg)) pairs.push({ base, pos: name, neg });
    }
  }
  return pairs;
}

export interface NetTieSpec {
  id: string;
  netA: string;
  netB: string;
  widthMm: number;
  kind: 'solder-jumper' | 'net-tie';
}

/** Define a solder jumper or net-tie bridging two logically distinct nets (e.g. AGND / DGND). */
export function createNetTie(id: string, netA: string, netB: string, kind: NetTieSpec['kind'] = 'net-tie', widthMm = 0.25): NetTieSpec {
  return { id, netA, netB, widthMm, kind };
}

/** Snap schematic coordinates to standard imperial mil grids (`25`, `50`, or `100` mil). */
export function snapSchematicGrid(x: number, y: number, gridMil: 25 | 50 | 100 = 100): { x: number; y: number } {
  const step = gridMil;
  return {
    x: Math.round(x / step) * step,
    y: Math.round(y / step) * step
  };
}

/** Export a compact KiCad S-expression netlist string from components and nets. */
export function exportKicadNetlistSExpr(
  title: string,
  components: Array<{ ref: string; value: string; footprint?: string }>,
  nets: Record<string, Array<{ ref: string; pin: string }>>
): string {
  const comps = components
    .map((c) => `    (comp (ref "${c.ref}") (value "${c.value}")${c.footprint ? ` (footprint "${c.footprint}")` : ''})`)
    .join('\n');
  const netLines = Object.entries(nets)
    .map(([name, nodes], idx) => {
      const ns = nodes.map((n) => `(node (ref "${n.ref}") (pin "${n.pin}"))`).join(' ');
      return `    (net (code "${idx + 1}") (name "${name}") ${ns})`;
    })
    .join('\n');
  return `(export (version "D")\n  (design (source "${title}"))\n  (components\n${comps}\n  )\n  (nets\n${netLines}\n  )\n)`;
}

/** Build a deterministic silkscreen fiducial/QR-style grid SVG encoded from text hash (for compact marker rendering). */
export function buildSilkscreenTagSvg(text: string, sizeMm = 8, cells = 9): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const cell = sizeMm / cells;
  const rects: string[] = [];
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const border = r === 0 || c === 0 || r === cells - 1 || c === cells - 1;
      h = Math.imul(h ^ (r * 31 + c), 16777619) >>> 0;
      if (border || (h & 1) === 1) {
        rects.push(`<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="#f8fafc"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizeMm}mm" height="${sizeMm}mm" viewBox="0 0 ${sizeMm} ${sizeMm}">${rects.join('')}</svg>`;
}
