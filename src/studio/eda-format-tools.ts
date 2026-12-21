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

interface HierarchicalPort {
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

const MAX_BUS_WIDTH = 256;

export interface BusParse {
  ok: boolean;
  prefix: string | null;
  msb: number | null;
  lsb: number | null;
  width: number;
  members: string[];
  errors: string[];
}

/** Strictly parse a parallel bus expression (`D[0..7]`, `ADDR[15:0]`, or reversed ranges). */
export function parseBusExpression(expr: string): BusParse {
  const raw = String(expr ?? '').trim();
  const fail = (message: string): BusParse => ({
    ok: false,
    prefix: null,
    msb: null,
    lsb: null,
    width: 0,
    members: [],
    errors: [message]
  });
  if (!raw) return fail('Empty bus expression.');
  if (raw.length > 128) return fail('Bus expression is too long.');
  const m = /^([A-Za-z_]\w*)\[(\d+)(?:\.\.|:)(\d+)\]$/.exec(raw);
  if (!m) {
    if (/^[A-Za-z_]\w*$/.test(raw)) return fail(`"${raw}" is a scalar net, not a bus expression.`);
    return fail(`Invalid bus syntax "${raw}" (expected NAME[msb..lsb] or NAME[msb:lsb]).`);
  }
  const prefix = m[1] ?? '';
  const msb = Number.parseInt(m[2] ?? '', 10);
  const lsb = Number.parseInt(m[3] ?? '', 10);
  if (!Number.isSafeInteger(msb) || !Number.isSafeInteger(lsb)) return fail('Bus indices must be safe integers.');
  const width = Math.abs(msb - lsb) + 1;
  if (width > MAX_BUS_WIDTH) return fail(`Bus width ${width} exceeds the ${MAX_BUS_WIDTH}-member limit.`);
  const step = msb <= lsb ? 1 : -1;
  const members: string[] = [];
  for (let i = msb; step > 0 ? i <= lsb : i >= lsb; i += step) members.push(`${prefix}${i}`);
  return { ok: true, prefix, msb, lsb, width, members, errors: [] };
}

/** Validate bus syntax and report width/errors without throwing. */
export function validateBusSyntax(expr: string): { ok: boolean; width: number; errors: string[] } {
  const parsed = parseBusExpression(expr);
  return { ok: parsed.ok, width: parsed.width, errors: parsed.errors };
}

/** Expand parallel bus notation like `D[0..7]` into `['D0', 'D1', ..., 'D7']` (capped at 256 members). */
export function expandBusNotation(expr: string): string[] {
  const parsed = parseBusExpression(expr);
  if (!parsed.ok) return [String(expr ?? '').trim()];
  return parsed.members;
}

/**
 * Verify a bus entry (a scalar member or a narrower bus) belongs to its parent bus.
 * `D[0..7]` accepts `D3` and `D[0..3]`, rejects `D9`, `A1`, and `D[0..15]`.
 */
export function validateBusEntry(busExpr: string, entry: string): { ok: boolean; errors: string[]; member?: string } {
  const bus = parseBusExpression(busExpr);
  const raw = String(entry ?? '').trim();
  if (!bus.ok || bus.prefix === null || bus.msb === null || bus.lsb === null) {
    return { ok: false, errors: bus.errors.length ? bus.errors : ['Invalid parent bus.'] };
  }
  if (!raw) return { ok: false, errors: ['Empty bus entry.'] };
  if (raw.includes('[')) {
    const sub = parseBusExpression(raw);
    if (!sub.ok || sub.prefix === null || sub.msb === null || sub.lsb === null) {
      return { ok: false, errors: sub.errors.length ? sub.errors : ['Invalid bus entry.'] };
    }
    if (sub.prefix !== bus.prefix) {
      return { ok: false, errors: [`Bus entry "${raw}" uses prefix "${sub.prefix}" but parent bus is "${bus.prefix}".`] };
    }
    if (sub.width > bus.width) {
      return { ok: false, errors: [`Bus entry width ${sub.width} exceeds parent bus width ${bus.width}.`] };
    }
    const parentLo = Math.min(bus.msb, bus.lsb);
    const parentHi = Math.max(bus.msb, bus.lsb);
    const subLo = Math.min(sub.msb, sub.lsb);
    const subHi = Math.max(sub.msb, sub.lsb);
    if (subLo < parentLo || subHi > parentHi) {
      return {
        ok: false,
        errors: [`Bus entry range ${subLo}..${subHi} is outside parent bus range ${parentLo}..${parentHi}.`]
      };
    }
    return { ok: true, errors: [] };
  }
  if (bus.members.includes(raw)) return { ok: true, errors: [], member: raw };
  if (!raw.startsWith(bus.prefix)) {
    return { ok: false, errors: [`Bus entry "${raw}" does not start with parent bus prefix "${bus.prefix}".`] };
  }
  const idx = /(\d+)$/.exec(raw);
  if (!idx) return { ok: false, errors: [`Bus entry "${raw}" has no numeric index.`] };
  return {
    ok: false,
    errors: [`Bus entry index ${idx[1]} is outside parent bus range ${bus.lsb}..${bus.msb}.`]
  };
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

/** Identify a differential-pair half and its base name for `_P/_N` or `+/-` conventions. */
export function diffPairBase(name: string): { base: string; polarity: 'pos' | 'neg' } | null {
  const s = String(name ?? '').trim();
  if (!s) return null;
  let m = /^(.*)_P$/.exec(s);
  if (m && m[1]) return { base: m[1], polarity: 'pos' };
  m = /^(.*)_N$/.exec(s);
  if (m && m[1]) return { base: m[1], polarity: 'neg' };
  if (s.length > 2 && s.endsWith('+')) return { base: s.slice(0, -1), polarity: 'pos' };
  if (s.length > 2 && s.endsWith('-')) return { base: s.slice(0, -1), polarity: 'neg' };
  return null;
}

/** Group `_P`/`_N` (and `+`/`-`) differential pair net names into paired tuples. */
export function pairDifferentialNets(
  netNames: string[],
  opts: { exclude?: readonly string[] } = {}
): Array<{ base: string; pos: string; neg: string }> {
  const exclude = new Set(opts.exclude ?? []);
  const byBase = new Map<string, { pos?: string; neg?: string }>();
  for (const name of netNames) {
    if (exclude.has(name)) continue;
    const parsed = diffPairBase(name);
    if (!parsed) continue;
    const slot = byBase.get(parsed.base) ?? {};
    slot[parsed.polarity] = name;
    byBase.set(parsed.base, slot);
  }
  const pairs: Array<{ base: string; pos: string; neg: string }> = [];
  for (const [base, slot] of byBase) {
    if (slot.pos && slot.neg) pairs.push({ base, pos: slot.pos, neg: slot.neg });
  }
  return pairs;
}

interface NetTieSpec {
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

/* ------------------------------------------------------------------------- *
 * Domain 5 hardening: net-name policy, hierarchy validation, sheet cycles,  *
 * off-page connectors, paste remapping, and KiCad netlist round-tripping.   *
 * ------------------------------------------------------------------------- */

export type NetNamePolicy = 'case-sensitive' | 'case-insensitive';

/** Normalize a net label under an explicit policy (never merges silently). */
export function normalizeNetName(name: string, policy: NetNamePolicy = 'case-insensitive'): string {
  const collapsed = String(name ?? '').trim().replace(/\s+/g, ' ');
  return policy === 'case-insensitive' ? collapsed.toLowerCase() : collapsed;
}

/** Find labels that collide under a normalization policy, with all original spellings. */
export function findNetNameCollisions(
  names: readonly string[],
  policy: NetNamePolicy = 'case-insensitive'
): Array<{ normalized: string; originals: string[] }> {
  const groups = new Map<string, string[]>();
  for (const name of names) {
    const key = normalizeNetName(name, policy);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    if (!list.includes(name)) list.push(name);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .filter(([, originals]) => originals.length > 1)
    .map(([normalized, originals]) => ({ normalized, originals: originals.slice().sort() }))
    .sort((a, b) => a.normalized.localeCompare(b.normalized));
}

export const NET_CLASS_DIRECTIVE_PREFIX = '@class:';

export interface NetClassDirectiveParse {
  /** True when the label is a `@class:*` directive rather than a net name. */
  isDirective: boolean;
  classId: string | null;
  error?: string;
}

/**
 * 0228: parse a net-class directive attached directly to a schematic net,
 * written as a dedicated label (`@class:high-speed`) on the same pins as the
 * net label. Class ids are normalized to lowercase and restricted to EDA-safe
 * characters so a malformed directive can never silently change a net class.
 */
export function parseNetClassDirective(label: string): NetClassDirectiveParse {
  const raw = String(label ?? '').trim();
  if (!/^@class\b/i.test(raw)) return { isDirective: false, classId: null };
  if (!raw.toLowerCase().startsWith(NET_CLASS_DIRECTIVE_PREFIX)) {
    return { isDirective: true, classId: null, error: `Malformed net-class directive "${raw}" (expected @class:<id>).` };
  }
  const classId = raw.slice(NET_CLASS_DIRECTIVE_PREFIX.length).trim().toLowerCase();
  if (!classId) return { isDirective: true, classId: null, error: 'Net-class directive is missing a class id.' };
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(classId)) {
    return { isDirective: true, classId: null, error: `Invalid net-class id "${classId}".` };
  }
  return { isDirective: true, classId };
}

export interface NetClassAssignment {
  netIndex: number;
  classId: string;
  labels: string[];
}

export interface NetClassAssignmentResult {
  assignments: NetClassAssignment[];
  errors: string[];
}

/**
 * 0228: resolve every `@class:<id>` label through the canonical netlist to the
 * net index it belongs to. Conflicting directives on one net are reported and
 * never merged silently (first class wins, deterministic by label order).
 */
export function collectNetClassAssignments(
  labels: Record<string, readonly string[]>,
  netOf: (instId: string, pinId: string) => number
): NetClassAssignmentResult {
  const errors: string[] = [];
  const byNet = new Map<number, { classId: string; labels: Set<string> }>();
  for (const label of Object.keys(labels).sort()) {
    const parsed = parseNetClassDirective(label);
    if (!parsed.isDirective) continue;
    if (parsed.error || !parsed.classId) {
      errors.push(parsed.error ?? `Net-class directive "${label}" is invalid.`);
      continue;
    }
    for (const pinKey of labels[label] ?? []) {
      const dot = String(pinKey).indexOf('.');
      if (dot <= 0) {
        errors.push(`Directive "${label}" is attached to malformed pin key "${pinKey}".`);
        continue;
      }
      const netIndex = netOf(String(pinKey).slice(0, dot), String(pinKey).slice(dot + 1));
      if (netIndex < 0) {
        errors.push(`Directive "${label}" is attached to unconnected pin "${pinKey}".`);
        continue;
      }
      const slot = byNet.get(netIndex);
      if (!slot) {
        byNet.set(netIndex, { classId: parsed.classId, labels: new Set([label]) });
      } else if (slot.classId !== parsed.classId) {
        errors.push(`Net ${netIndex} has conflicting net-class directives "${slot.classId}" and "${parsed.classId}".`);
        slot.labels.add(label);
      } else {
        slot.labels.add(label);
      }
    }
  }
  const assignments = [...byNet.entries()]
    .map(([netIndex, slot]) => ({ netIndex, classId: slot.classId, labels: [...slot.labels].sort() }))
    .sort((a, b) => a.netIndex - b.netIndex);
  return { assignments, errors };
}

/** Deterministic hierarchical prefix for a sheet path (`root/power` -> `/root/power`). */export function sheetScopedPrefix(sheetPath: string | readonly string[]): string {
  const parts = (Array.isArray(sheetPath) ? sheetPath : String(sheetPath ?? '').split('/'))
    .map((part) => String(part ?? '').trim())
    .filter(Boolean);
  return parts.length ? `/${parts.join('/')}` : '';
}

/** Prefix a net label with its hierarchical sheet path (`/root/power/CLK`). */
export function scopeNetLabel(label: string, sheetPath: string | readonly string[]): string {
  const prefix = sheetScopedPrefix(sheetPath);
  const name = String(label ?? '').trim();
  if (!prefix || !name) return name;
  return `${prefix}/${name}`;
}

export interface ScopedNetLabel {
  label: string;
  sheetPath: string | readonly string[];
}

export interface ResolvedNetLabel {
  index: number;
  label: string;
  scoped: string;
  collision: boolean;
  sheets: string[];
}

/**
 * Resolve same-named labels across hierarchical sub-sheets with deterministic
 * sheet-scoped prefixes. Labels that only occur in one sheet stay untouched.
 */
export function resolveNetLabelCollisions(entries: readonly ScopedNetLabel[]): ResolvedNetLabel[] {
  const groups = new Map<string, number[]>();
  entries.forEach((entry, index) => {
    const key = normalizeNetName(entry.label, 'case-insensitive');
    if (!key) return;
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  return entries.map((entry, index) => {
    const key = normalizeNetName(entry.label, 'case-insensitive');
    const siblings = groups.get(key) ?? [index];
    const sheets = [...new Set(siblings.map((i) => sheetScopedPrefix(entries[i]?.sheetPath ?? '')))].sort();
    const collision = sheets.length > 1;
    return {
      index,
      label: entry.label,
      scoped: collision ? scopeNetLabel(entry.label, entry.sheetPath) : String(entry.label ?? '').trim(),
      collision,
      sheets
    };
  });
}

/** Transliterate and sanitize a display name into an ASCII-safe EDA net/ref identifier. */
export function sanitizeNetNameAscii(name: string, fallback = 'N'): string {
  const decomposed = String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let out = decomposed
    .replace(/[^A-Za-z0-9_.+\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!out) out = fallback;
  if (!/^[A-Za-z_]/.test(out)) out = `${fallback}_${out}`;
  return out.slice(0, 64);
}

export type HierarchicalDirection = 'input' | 'output' | 'bidirectional' | 'tri_state' | 'passive';

function normalizeHierDirection(dir: string): HierarchicalDirection | 'unknown' {
  const d = String(dir ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (d === 'in' || d === 'input') return 'input';
  if (d === 'out' || d === 'output') return 'output';
  if (d === 'bidi' || d === 'bidirectional' || d === 'bidir') return 'bidirectional';
  if (d === 'tri' || d === 'tri_state' || d === 'tristate' || d === 'tri-state') return 'tri_state';
  if (d === 'passive' || d === 'power' || d === 'pwr') return 'passive';
  return 'unknown';
}

export interface SheetPinLike { name: string; direction: string }
export interface SheetPortLike { name: string; direction: string }

export interface SheetPinValidation {
  ok: boolean;
  errors: string[];
  unmatchedParentPins: string[];
  unmatchedChildPorts: string[];
  directionMismatches: Array<{ name: string; parent: string; child: string }>;
  duplicateNames: string[];
}

/** Validate that sheet pins and child-sheet ports match 1:1 by name and direction. */
export function validateSheetPins(
  parentPins: readonly SheetPinLike[],
  childPorts: readonly SheetPortLike[]
): SheetPinValidation {
  const errors: string[] = [];
  const parentByName = new Map<string, SheetPinLike[]>();
  const childByName = new Map<string, SheetPortLike[]>();
  for (const p of parentPins) {
    const key = String(p.name ?? '').trim();
    if (!key) continue;
    parentByName.set(key, [...(parentByName.get(key) ?? []), p]);
  }
  for (const p of childPorts) {
    const key = String(p.name ?? '').trim();
    if (!key) continue;
    childByName.set(key, [...(childByName.get(key) ?? []), p]);
  }
  const allNames = [...new Set([...parentByName.keys(), ...childByName.keys()])].sort();
  const duplicateNames: string[] = [];
  const unmatchedParentPins: string[] = [];
  const unmatchedChildPorts: string[] = [];
  const directionMismatches: Array<{ name: string; parent: string; child: string }> = [];
  for (const name of allNames) {
    const parents = parentByName.get(name) ?? [];
    const children = childByName.get(name) ?? [];
    if (parents.length > 1 || children.length > 1) {
      duplicateNames.push(name);
      errors.push(`Sheet pin/port "${name}" appears ${Math.max(parents.length, children.length)} times; expected exactly one on each side.`);
    }
    if (!parents.length) {
      unmatchedChildPorts.push(name);
      errors.push(`Child port "${name}" has no matching sheet pin.`);
      continue;
    }
    if (!children.length) {
      unmatchedParentPins.push(name);
      errors.push(`Sheet pin "${name}" has no matching child port.`);
      continue;
    }
    const p0 = parents[0];
    const c0 = children[0];
    const parentDir = normalizeHierDirection(p0?.direction ?? '');
    const childDir = normalizeHierDirection(c0?.direction ?? '');
    if (parentDir !== childDir) {
      directionMismatches.push({ name, parent: parentDir, child: childDir });
      errors.push(`Sheet pin "${name}" is ${parentDir} but child port is ${childDir}.`);
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    unmatchedParentPins,
    unmatchedChildPorts,
    directionMismatches,
    duplicateNames
  };
}

export interface SheetEdge { sheet: string; children: readonly string[] }

function canonicalCycleKey(cycle: readonly string[]): string {
  const ring = cycle.slice(0, Math.max(0, cycle.length - 1));
  if (!ring.length) return '';
  let best = 0;
  const ringBest = (i: number): string => ring[i] ?? '';
  for (let i = 1; i < ring.length; i++) if (ringBest(i) < ringBest(best)) best = i;
  const rotated = [...ring.slice(best), ...ring.slice(0, best)];
  return rotated.join('\u0000');
}

/** Detect cyclic hierarchical sheet instantiations, returning each full cycle path. */
export function detectSheetCycles(
  edges: readonly SheetEdge[],
  maxNodes = 100_000
): { cycles: string[][]; errors: string[] } {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const sheet = String(edge.sheet ?? '').trim();
    if (!sheet) continue;
    const list = adjacency.get(sheet) ?? [];
    for (const child of edge.children) {
      const c = String(child ?? '').trim();
      if (c && !list.includes(c)) list.push(c);
      if (c && !adjacency.has(c)) adjacency.set(c, []);
    }
    list.sort();
    adjacency.set(sheet, list);
  }
  if (adjacency.size > maxNodes) {
    return { cycles: [], errors: [`Hierarchy has ${adjacency.size} sheets, exceeding the ${maxNodes}-sheet safety limit.`] };
  }
  const color = new Map<string, 0 | 1 | 2>();
  const cycles: string[][] = [];
  const seen = new Set<string>();
  for (const start of [...adjacency.keys()].sort()) {
    if ((color.get(start) ?? 0) !== 0) continue;
    color.set(start, 1);
    const stack: string[] = [start];
    const frames: Array<{ node: string; index: number }> = [{ node: start, index: 0 }];
    while (frames.length) {
      const frame = frames[frames.length - 1];
      if (frame === undefined) break;
      const neighbors = adjacency.get(frame.node) ?? [];
      if (frame.index >= neighbors.length) {
        color.set(frame.node, 2);
        stack.pop();
        frames.pop();
        continue;
      }
      const next = neighbors[frame.index++];
      if (next === undefined) continue;
      const state = color.get(next) ?? 0;
      if (state === 0) {
        color.set(next, 1);
        stack.push(next);
        frames.push({ node: next, index: 0 });
      } else if (state === 1) {
        const at = stack.indexOf(next);
        if (at >= 0) {
          const cycle = [...stack.slice(at), next];
          const key = canonicalCycleKey(cycle);
          if (key && !seen.has(key)) {
            seen.add(key);
            cycles.push(cycle);
          }
        }
      }
    }
  }
  return { cycles, errors: cycles.map((c) => `Cyclic sheet instantiation: ${c.join(' -> ')}`) };
}

export type OffPageDirection = 'input' | 'output' | 'bidirectional';

export interface OffPageConnector {
  name: string;
  page: number;
  direction: OffPageDirection;
  sheet: string;
}

/** Track off-page connectors, validate that each links to an existing twin, and renumber pages. */
export class OffPageConnectorRegistry {
  private connectors: OffPageConnector[] = [];

  add(name: string, page = 0, direction: OffPageDirection = 'bidirectional', sheet = 'main'): OffPageConnector {
    const connector: OffPageConnector = {
      name: String(name ?? '').trim(),
      page: Number.isFinite(page) ? Math.max(0, Math.floor(page)) : 0,
      direction,
      sheet: String(sheet ?? '').trim() || 'main'
    };
    if (!connector.name) throw new Error('Off-page connector name must not be empty.');
    this.connectors.push(connector);
    return { ...connector };
  }

  remove(name: string, sheet?: string): number {
    const before = this.connectors.length;
    this.connectors = this.connectors.filter((c) => !(c.name === name && (sheet === undefined || c.sheet === sheet)));
    return before - this.connectors.length;
  }

  list(): OffPageConnector[] {
    return this.connectors.map((c) => ({ ...c }));
  }

  validate(): { ok: boolean; errors: string[]; unpaired: string[]; duplicateNames: string[]; directionMismatches: string[] } {
    const byName = new Map<string, OffPageConnector[]>();
    for (const c of this.connectors) byName.set(c.name, [...(byName.get(c.name) ?? []), c]);
    const unpaired: string[] = [];
    const duplicateNames: string[] = [];
    const directionMismatches: string[] = [];
    const errors: string[] = [];
    for (const name of [...byName.keys()].sort()) {
      const list = byName.get(name) ?? [];
      if (list.length < 2) {
        unpaired.push(name);
        errors.push(`Off-page connector "${name}" has no matching connector.`);
        continue;
      }
      const sheetKeys = new Set<string>();
      for (const c of list) {
        const key = `${c.sheet}\u0000${c.page}`;
        if (sheetKeys.has(key)) {
          duplicateNames.push(name);
          errors.push(`Off-page connector "${name}" appears more than once on sheet "${c.sheet}" page ${c.page}.`);
        }
        sheetKeys.add(key);
      }
      const dirs = new Set(list.map((c) => c.direction));
      if (dirs.size > 1) {
        directionMismatches.push(name);
        errors.push(`Off-page connector "${name}" has mismatched directions (${[...dirs].sort().join(', ')}).`);
      }
    }
    return { ok: errors.length === 0, errors, unpaired, duplicateNames, directionMismatches };
  }

  /** Assign deterministic page numbers (sorted by connector name) and write them back. */
  autoAssignPages(start = 1): Record<string, number> {
    const names = [...new Set(this.connectors.map((c) => c.name))].sort();
    const pages: Record<string, number> = {};
    const base = Number.isFinite(start) ? Math.max(1, Math.floor(start)) : 1;
    names.forEach((name, i) => { pages[name] = base + i; });
    for (const c of this.connectors) c.page = pages[c.name] ?? c.page;
    return pages;
  }
}

export interface SheetRef { id: string; name: string; path: string; file?: string }

/** Remap duplicate sheet references when a hierarchical block is pasted, avoiding id collisions. */
export function dedupeSheetReferences(
  refs: readonly SheetRef[],
  existingIds: Iterable<string> = []
): { refs: SheetRef[]; remapped: Array<{ from: string; to: string }> } {
  const used = new Set(existingIds);
  const remapped: Array<{ from: string; to: string }> = [];
  const out: SheetRef[] = [];
  for (const ref of refs) {
    let id = ref.id;
    if (used.has(id)) {
      let n = 2;
      while (used.has(`${ref.id}__paste${n}`)) n++;
      id = `${ref.id}__paste${n}`;
      remapped.push({ from: ref.id, to: id });
    }
    used.add(id);
    const path = ref.path
      .split('/')
      .map((segment) => (segment === ref.id ? id : segment))
      .join('/');
    out.push({ ...ref, id, path });
  }
  return { refs: out, remapped };
}

type SexpNode = string | SexpNode[];

function tokenizeSexp(text: string): Array<{ value: string; quoted: boolean }> {
  const tokens: Array<{ value: string; quoted: boolean }> = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i] ?? '';
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')') { tokens.push({ value: ch, quoted: false }); i++; continue; }
    if (ch === '"') {
      i++;
      let out = '';
      while (i < text.length) {
        const c = text[i] ?? '';
        if (c === '\\' && i + 1 < text.length) {
          const n = text[i + 1] ?? '';
          out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
          i += 2;
          continue;
        }
        if (c === '"') { i++; break; }
        out += c;
        i++;
      }
      tokens.push({ value: out, quoted: true });
      continue;
    }
    let j = i;
    while (j < text.length && !/[\s()]/.test(text[j] ?? '')) j++;
    tokens.push({ value: text.slice(i, j), quoted: false });
    i = j;
  }
  return tokens;
}

function parseSexpNode(tokens: Array<{ value: string; quoted: boolean }>, state: { index: number }): SexpNode | null {
  if (state.index >= tokens.length) return null;
  const token = tokens[state.index++];
  if (token === undefined) return null;
  if (!token.quoted && token.value === '(') {
    const list: SexpNode[] = [];
    while (state.index < tokens.length) {
      const peek = tokens[state.index];
      if (peek === undefined) break;
      if (!peek.quoted && peek.value === ')') { state.index++; return list; }
      const node = parseSexpNode(tokens, state);
      if (node === null) break;
      list.push(node);
    }
    return list;
  }
  if (!token.quoted && token.value === ')') return null;
  return token.value;
}

/** Parse an S-expression document into nested string arrays. */
export function parseSexpDocument(text: string): SexpNode[] {
  const tokens = tokenizeSexp(String(text ?? ''));
  const state = { index: 0 };
  const out: SexpNode[] = [];
  while (state.index < tokens.length) {
    const node = parseSexpNode(tokens, state);
    if (node === null) break;
    out.push(node);
  }
  return out;
}

function sexpChildren(node: SexpNode, name: string): SexpNode[][] {
  if (!Array.isArray(node)) return [];
  return node.filter((child): child is SexpNode[] => Array.isArray(child) && child[0] === name);
}

function sexpPair(node: SexpNode[], name: string): string | null {
  for (const child of node) {
    if (Array.isArray(child) && child[0] === name) return String(child[1] ?? '');
  }
  return null;
}

export interface ParsedKicadNetlist {
  version: string | null;
  components: Array<{ ref: string; value: string; footprint?: string }>;
  nets: Record<string, Array<{ ref: string; pin: string }>>;
}

/** Parse a KiCad S-expression netlist back into a canonical component/net model. */
export function parseKicadNetlistSExpr(text: string): ParsedKicadNetlist {
  const out: ParsedKicadNetlist = { version: null, components: [], nets: {} };
  const root = parseSexpDocument(text).find((node) => Array.isArray(node) && node[0] === 'export');
  if (!Array.isArray(root)) return out;
  out.version = sexpPair(root, 'version');
  const components = sexpChildren(root, 'components')[0];
  if (components) {
    for (const comp of components.slice(1)) {
      if (!Array.isArray(comp) || comp[0] !== 'comp') continue;
      const ref = sexpPair(comp, 'ref');
      if (!ref) continue;
      const value = sexpPair(comp, 'value') ?? '';
      const footprint = sexpPair(comp, 'footprint');
      out.components.push(footprint ? { ref, value, footprint } : { ref, value });
    }
  }
  const nets = sexpChildren(root, 'nets')[0];
  if (nets) {
    for (const net of nets.slice(1)) {
      if (!Array.isArray(net) || net[0] !== 'net') continue;
      const name = sexpPair(net, 'name') ?? sexpPair(net, 'code');
      if (!name) continue;
      const list = out.nets[name] ?? [];
      for (const node of net.slice(1)) {
        if (!Array.isArray(node) || node[0] !== 'node') continue;
        const ref = sexpPair(node, 'ref');
        const pin = sexpPair(node, 'pin');
        if (ref && pin) list.push({ ref, pin });
      }
      out.nets[name] = list;
    }
  }
  return out;
}

/** Diff two parsed netlists; an empty difference list means electrical equivalence. */
export function diffKicadNetlists(
  a: ParsedKicadNetlist,
  b: ParsedKicadNetlist
): { equal: boolean; differences: string[] } {
  const differences: string[] = [];
  const compA = new Map(a.components.map((c) => [c.ref, c]));
  const compB = new Map(b.components.map((c) => [c.ref, c]));
  for (const ref of [...new Set([...compA.keys(), ...compB.keys()])].sort()) {
    const ca = compA.get(ref);
    const cb = compB.get(ref);
    if (!ca) { differences.push(`Component ${ref} only exists in B.`); continue; }
    if (!cb) { differences.push(`Component ${ref} only exists in A.`); continue; }
    if (ca.value !== cb.value) differences.push(`Component ${ref} value differs: "${ca.value}" vs "${cb.value}".`);
    if ((ca.footprint ?? '') !== (cb.footprint ?? '')) differences.push(`Component ${ref} footprint differs: "${ca.footprint ?? ''}" vs "${cb.footprint ?? ''}".`);
  }
  const pinNet = (netlist: ParsedKicadNetlist): Map<string, string> => {
    const map = new Map<string, string>();
    for (const net of Object.keys(netlist.nets).sort()) {
      for (const node of netlist.nets[net] ?? []) map.set(`${node.ref}.${node.pin}`, net);
    }
    return map;
  };
  const pinsA = pinNet(a);
  const pinsB = pinNet(b);
  for (const key of [...new Set([...pinsA.keys(), ...pinsB.keys()])].sort()) {
    const na = pinsA.get(key);
    const nb = pinsB.get(key);
    if (na !== nb) differences.push(`Pin ${key} moved: ${na ?? '(none)'} -> ${nb ?? '(none)'}.`);
  }
  return { equal: differences.length === 0, differences };
}
