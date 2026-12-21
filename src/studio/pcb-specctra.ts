/* Specctra DSN/SES export & import (round-trip) for Schemarick Studio.
 *
 * Emits and parses the industrial Specctra subset used by external autorouters
 * such as FreeRouting: board boundary, signal layers, component placement with
 * pads, nets, net classes and the routed session (wires + vias).
 *
 * SES coordinates are integers in resolution units (default 1000 per mm), as
 * the industrial format expects; DSN coordinates stay decimal millimetres.
 * Strict TypeScript, zero dependencies.
 */
import {
  parseSexp,
  serializeSexp,
  sexpAtom,
  sexpChildren,
  sexpFirst,
  sexpName,
  type SexpNode
} from './interop-sexpr.ts';

export interface SpecctraPad {
  id: string;
  x: number;
  y: number;
  shape: 'circle' | 'rect';
  layer: string;
  dx: number;
  dy: number;
}

export interface SpecctraComponent {
  ref: string;
  x: number;
  y: number;
  side: 'front' | 'back';
  rotation: number;
  pads: SpecctraPad[];
}

export interface SpecctraNet {
  name: string;
  pins: string[];
}

export interface SpecctraClass {
  name: string;
  clearanceMm: number;
  widthMm: number;
  nets: string[];
}

export interface SpecctraBoard {
  name: string;
  unit: 'mm';
  boundary: { x: number; y: number; w: number; h: number };
  layers: Array<{ name: string; type: 'signal' | 'power' | 'mixed' }>;
  components: SpecctraComponent[];
  nets: SpecctraNet[];
  classes: SpecctraClass[];
}

export interface SpecctraWire {
  layer: string;
  widthMm: number;
  points: Array<{ x: number; y: number }>;
}

export interface SpecctraVia {
  padstack: string;
  x: number;
  y: number;
  fromLayer?: string | undefined;
  toLayer?: string | undefined;
}

export interface SpecctraRoute {
  net: string;
  wires: SpecctraWire[];
  vias: SpecctraVia[];
}

export interface SpecctraSession {
  boardName: string;
  resolution: { unit: 'mm' | 'um'; value: number };
  routes: SpecctraRoute[];
}

export interface SpecctraImportResult<T> {
  value: T | null;
  errors: string[];
  warnings: string[];
}

function round(value: number, digits = 6): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function num(node: SexpNode[] | null, index: number, fallback = 0): number {
  const atom = node ? sexpAtom(node, index) : null;
  const v = atom === null ? NaN : Number(atom);
  return Number.isFinite(v) ? v : fallback;
}

function atom(node: SexpNode[] | null, index: number, fallback = ''): string {
  return (node ? sexpAtom(node, index) : null) ?? fallback;
}

function rootList(text: string): { root: SexpNode[] | null; errors: string[]; warnings: string[] } {
  const parsed = parseSexp(text);
  const errors = [...parsed.errors];
  const warnings = [...parsed.warnings];
  if (parsed.roots.length === 0) {
    errors.push('Empty S-expression document.');
    return { root: null, errors, warnings };
  }
  const first = parsed.roots[0];
  if (!Array.isArray(first)) {
    errors.push('Specctra root must be a list.');
    return { root: null, errors, warnings };
  }
  return { root: first, errors, warnings };
}

// ---------------------------------------------------------------------------
// 1. DSN export
// ---------------------------------------------------------------------------

/** Export a board to Specctra DSN text. */
export function exportDsn(board: SpecctraBoard): string {
  const structure: SexpNode[] = [
    'structure',
    ['boundary', ['rect', 'pcb', String(round(board.boundary.x)), String(round(board.boundary.y)), String(round(board.boundary.x + board.boundary.w)), String(round(board.boundary.y + board.boundary.h))]],
    ...board.layers.map((l): SexpNode => ['layer', l.name, ['type', l.type]])
  ];
  const placement: SexpNode[] = [
    'placement',
    ...board.components.map((c): SexpNode => [
      'component',
      c.ref,
      ['place', c.ref, String(round(c.x)), String(round(c.y)), c.side, String(round(c.rotation))],
      [
        'pads',
        ...c.pads.map((p): SexpNode => [
          'pad',
          p.id,
          'smd',
          String(round(p.x)),
          String(round(p.y)),
          p.shape,
          p.layer,
          String(round(p.dx)),
          String(round(p.dy))
        ])
      ]
    ])
  ];
  const network: SexpNode[] = [
    'network',
    ...board.nets.map((n): SexpNode => ['net', n.name, ['pins', ...n.pins]]),
    ...board.classes.map((c): SexpNode => [
      'class',
      c.name,
      ...c.nets,
      ['rule', ['width', String(round(c.widthMm))], ['clearance', String(round(c.clearanceMm))]]
    ])
  ];
  const root: SexpNode = ['pcb', board.name, ['unit', board.unit], structure, placement, network];
  return serializeSexp(root) + '\n';
}

// ---------------------------------------------------------------------------
// 2. DSN import
// ---------------------------------------------------------------------------

/** Parse Specctra DSN text into a board model. */
export function importDsn(text: string): SpecctraImportResult<SpecctraBoard> {
  const { root, errors, warnings } = rootList(text);
  if (!root || sexpName(root) !== 'pcb') {
    errors.push('Expected a (pcb …) root.');
    return { value: null, errors, warnings };
  }
  const name = atom(root, 1, 'board');
  const structure = sexpFirst(root, 'structure');
  let boundary = { x: 0, y: 0, w: 0, h: 0 };
  const boundaryNode = structure ? sexpFirst(structure, 'boundary') : null;
  const rectNode = boundaryNode ? sexpFirst(boundaryNode, 'rect') : null;
  if (rectNode) {
    const x1 = num(rectNode, 2);
    const y1 = num(rectNode, 3);
    const x2 = num(rectNode, 4);
    const y2 = num(rectNode, 5);
    boundary = { x: x1, y: y1, w: round(x2 - x1), h: round(y2 - y1) };
  } else {
    warnings.push('No rectangular boundary found; using zero-size board.');
  }
  const layers = (structure ? sexpChildren(structure, 'layer') : []).map((l) => {
    const typeNode = sexpFirst(l, 'type');
    const type = atom(typeNode, 1, 'signal') as 'signal' | 'power' | 'mixed';
    return { name: atom(l, 1, 'F.Cu'), type };
  });
  const placement = sexpFirst(root, 'placement');
  const components: SpecctraComponent[] = [];
  for (const comp of placement ? sexpChildren(placement, 'component') : []) {
    const ref = atom(comp, 1, 'U?');
    const place = sexpFirst(comp, 'place');
    const padsNode = sexpFirst(comp, 'pads');
    const pads = (padsNode ? sexpChildren(padsNode, 'pad') : []).map((p): SpecctraPad => ({
      id: atom(p, 1, '1'),
      x: num(p, 3),
      y: num(p, 4),
      shape: (atom(p, 5, 'circle') === 'rect' ? 'rect' : 'circle'),
      layer: atom(p, 6, 'F.Cu'),
      dx: num(p, 7, 0.5),
      dy: num(p, 8, 0.5)
    }));
    components.push({
      ref,
      x: num(place, 2),
      y: num(place, 3),
      side: atom(place, 4, 'front') === 'back' ? 'back' : 'front',
      rotation: num(place, 5),
      pads
    });
  }
  const network = sexpFirst(root, 'network');
  const nets: SpecctraNet[] = [];
  const classes: SpecctraClass[] = [];
  if (network) {
    for (const n of sexpChildren(network, 'net')) {
      const pinsNode = sexpFirst(n, 'pins');
      const pins = pinsNode ? pinsNode.slice(1).filter((x): x is string => typeof x === 'string') : [];
      nets.push({ name: atom(n, 1, 'N$1'), pins });
    }
    for (const c of sexpChildren(network, 'class')) {
      const rule = sexpFirst(c, 'rule');
      const width = rule ? sexpFirst(rule, 'width') : null;
      const clearance = rule ? sexpFirst(rule, 'clearance') : null;
      const classNets = c.slice(2).filter((x): x is string => typeof x === 'string');
      classes.push({
        name: atom(c, 1, 'default'),
        widthMm: num(width, 1, 0.25),
        clearanceMm: num(clearance, 1, 0.2),
        nets: classNets
      });
    }
  }
  return { value: { name, unit: 'mm', boundary, layers, components, nets, classes }, errors, warnings };
}

// ---------------------------------------------------------------------------
// 3. SES export / import
// ---------------------------------------------------------------------------

/** Export routed wires and vias to Specctra SES text. */
export function exportSes(session: SpecctraSession): string {
  const scale = session.resolution.unit === 'mm' ? Math.max(1, Math.round(session.resolution.value)) : 1000;
  const coord = (mm: number) => String(Math.round(mm * scale));
  const routes: SexpNode[] = [
    'routes',
    ['resolution', session.resolution.unit, String(scale)],
    ...session.routes.map((r): SexpNode => [
      'net',
      r.net,
      ...r.wires.map((w): SexpNode => ['wire', ['path', w.layer, coord(w.widthMm), ...w.points.flatMap((p) => [coord(p.x), coord(p.y)])]]),
      ...r.vias.map((v): SexpNode => {
        const base: SexpNode[] = ['via', v.padstack, coord(v.x), coord(v.y)];
        if (v.fromLayer) base.push(v.fromLayer);
        if (v.toLayer) base.push(v.toLayer);
        return base;
      })
    ])
  ];
  const root: SexpNode = ['session', session.boardName, ['base_design', `${session.boardName}.dsn`], routes];
  return serializeSexp(root) + '\n';
}

/** Parse Specctra SES text into routed wires and vias. */
export function importSes(text: string): SpecctraImportResult<SpecctraSession> {
  const { root, errors, warnings } = rootList(text);
  if (!root || sexpName(root) !== 'session') {
    errors.push('Expected a (session …) root.');
    return { value: null, errors, warnings };
  }
  const boardName = atom(root, 1, 'board');
  const routesNode = sexpFirst(root, 'routes');
  if (!routesNode) {
    errors.push('Session has no (routes …) section.');
    return { value: null, errors, warnings };
  }
  const resolutionNode = sexpFirst(routesNode, 'resolution');
  const unit = atom(resolutionNode, 1, 'mm');
  const resolution = {
    unit: (unit === 'um' ? 'um' : 'mm') as 'mm' | 'um',
    value: num(resolutionNode, 2, 1000)
  };
  const scale = resolution.unit === 'mm' ? Math.max(1, resolution.value) : 1000;
  const mm = (units: string | null): number => {
    const v = units === null ? NaN : Number(units);
    return Number.isFinite(v) ? round(v / scale, 6) : 0;
  };
  const routes: SpecctraRoute[] = [];
  for (const netNode of sexpChildren(routesNode, 'net')) {
    const net = atom(netNode, 1, 'N$1');
    const wires: SpecctraWire[] = [];
    const vias: SpecctraVia[] = [];
    for (const wireNode of sexpChildren(netNode, 'wire')) {
      const path = sexpFirst(wireNode, 'path');
      if (!path) continue;
      const layer = atom(path, 1, 'F.Cu');
      const widthMm = mm(sexpAtom(path, 2));
      const points: Array<{ x: number; y: number }> = [];
      for (let i = 3; i + 1 < path.length; i += 2) {
        points.push({ x: mm(sexpAtom(path, i)), y: mm(sexpAtom(path, i + 1)) });
      }
      wires.push({ layer, widthMm, points });
    }
    for (const viaNode of sexpChildren(netNode, 'via')) {
      const fromLayer = sexpAtom(viaNode, 4) ?? undefined;
      const toLayer = sexpAtom(viaNode, 5) ?? undefined;
      vias.push({ padstack: atom(viaNode, 1, 'Via_0.3'), x: mm(sexpAtom(viaNode, 2)), y: mm(sexpAtom(viaNode, 3)), fromLayer, toLayer });
    }
    routes.push({ net, wires, vias });
  }
  return { value: { boardName, resolution, routes }, errors, warnings };
}

// ---------------------------------------------------------------------------
// 4. Round-trip helpers
// ---------------------------------------------------------------------------

function canonicalJson(value: unknown): string {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v as Record<string, unknown>).sort()) out[key] = walk((v as Record<string, unknown>)[key]);
      return out;
    }
    return v;
  };
  return JSON.stringify(walk(value));
}

function dsnBoardsEqual(a: SpecctraBoard, b: SpecctraBoard): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/** Export → import a DSN board and report whether the model survived intact. */
export function roundTripDsn(board: SpecctraBoard): { ok: boolean; board: SpecctraBoard | null; errors: string[] } {
  const text = exportDsn(board);
  const back = importDsn(text);
  const ok = back.value !== null && dsnBoardsEqual(board, back.value);
  return { ok, board: back.value, errors: ok ? [] : [...back.errors, 'DSN round-trip changed the board model.'] };
}

/** Export → import a SES session and report whether the routes survived intact. */
export function roundTripSes(session: SpecctraSession): { ok: boolean; session: SpecctraSession | null; errors: string[] } {
  const text = exportSes(session);
  const back = importSes(text);
  const ok = back.value !== null && canonicalJson(session) === canonicalJson(back.value);
  return { ok, session: back.value, errors: ok ? [] : [...back.errors, 'SES round-trip changed the session model.'] };
}
