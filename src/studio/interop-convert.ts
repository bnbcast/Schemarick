/* Batch conversion engine shared by the CLI and the studio: KiCad board
 * outline -> DXF / Gerber / JSON, DXF -> JSON, Gerber -> JSON. Reuses the
 * exact interop parsers (interop-sexpr, interop-dxf, interop-pcb).
 * Strict TS, zero deps.
 */

import { parseKicadDocument, sexpFirst, type KicadDocument, type SexpNode } from './interop-sexpr.ts';
import { classifyFabricationFile } from './interop-pcb.ts';
import { exportDxfDocument, parseDxfDocument, classifyDxfFeatures, type DxfExportShape, type DxfPoint } from './interop-dxf.ts';
import { arcFromThreePoints, arcPointAt, normalizeAngleDeg, type ArcGeometry } from './interop-pcb.ts';

export interface KicadBoardShape {
  kind: 'line' | 'arc' | 'circle';
  layer: string;
  start: DxfPoint;
  end: DxfPoint;
  mid?: DxfPoint;
  center?: DxfPoint;
  radiusMm?: number;
}

function pairPoint(node: SexpNode, name: string): DxfPoint | null {
  const child = sexpFirst(node, name);
  if (!child) return null;
  const x = Number.parseFloat(String(child[1] ?? ''));
  const y = Number.parseFloat(String(child[2] ?? ''));
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function walkLists(node: SexpNode, visit: (list: SexpNode[]) => void): void {
  if (!Array.isArray(node)) return;
  visit(node);
  for (const child of node) if (Array.isArray(child)) walkLists(child, visit);
}

/** Extract board-mechanical shapes (lines, arcs, circles) from a KiCad PCB/footprint. */
export function extractKicadBoardShapes(doc: KicadDocument, layers: readonly string[] = ['Edge.Cuts']): KicadBoardShape[] {
  const allowed = new Set(layers);
  const shapes: KicadBoardShape[] = [];
  for (const root of doc.roots) {
    walkLists(root, (list) => {
      const head = typeof list[0] === 'string' ? list[0] : '';
      if (!/^(gr|fp)_(line|arc|circle)$/.test(head)) return;
      const layerChild = sexpFirst(list, 'layer');
      const layer = layerChild && typeof layerChild[1] === 'string' ? layerChild[1] : '';
      if (!allowed.has(layer)) return;
      if (head.endsWith('line')) {
        const start = pairPoint(list, 'start');
        const end = pairPoint(list, 'end');
        if (start && end) shapes.push({ kind: 'line', layer, start, end });
      } else if (head.endsWith('arc')) {
        const start = pairPoint(list, 'start');
        const mid = pairPoint(list, 'mid');
        const end = pairPoint(list, 'end');
        if (start && mid && end) shapes.push({ kind: 'arc', layer, start, end, mid });
      } else {
        const center = pairPoint(list, 'center');
        const edge = pairPoint(list, 'end');
        if (center && edge) {
          const radiusMm = Math.hypot(edge.x - center.x, edge.y - center.y);
          if (radiusMm > 0) shapes.push({ kind: 'circle', layer, start: edge, end: edge, center, radiusMm });
        }
      }
    });
  }
  return shapes;
}

export interface ChainResult {
  loops: DxfPoint[][];
  open: Array<{ start: DxfPoint; end: DxfPoint }>;
  warnings: string[];
}

function samePoint(a: DxfPoint | undefined, b: DxfPoint | undefined, tolerance: number): boolean {
  if (a === undefined || b === undefined) return false;
  return Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
}

function sampleArcGeometry(geo: ArcGeometry): DxfPoint[] {
  const steps = Math.max(8, Math.min(128, Math.ceil(Math.abs(geo.sweepDeg) / 5) + 1));
  const points: DxfPoint[] = [];
  for (let i = 0; i <= steps; i++) points.push(arcPointAt(geo, i / steps));
  return points;
}

/**
 * Chain board-outline segments into closed loops (with tolerance), so DXF
 * exports contain proper closed contours for CAD tools.
 */
export function chainBoardShapes(shapes: readonly KicadBoardShape[], toleranceMm = 0.01): ChainResult {
  const warnings: string[] = [];
  const loops: DxfPoint[][] = [];
  const segments: DxfPoint[][] = [];
  for (const shape of shapes) {
    if (shape.kind === 'circle') {
      const r = shape.radiusMm ?? 0;
      const center = shape.center ?? shape.start;
      if (r <= 0) continue;
      const circle: DxfPoint[] = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        circle.push({ x: center.x + r * Math.cos(a), y: center.y + r * Math.sin(a) });
      }
      loops.push(circle);
      continue;
    }
    if (shape.kind === 'arc' && shape.mid) {
      const geo = arcFromThreePoints(shape.start, shape.mid, shape.end);
      if (geo) {
        segments.push(sampleArcGeometry(geo));
        continue;
      }
      warnings.push('An arc could not be reconstructed from start/mid/end; treated as a straight line.');
    }
    segments.push([shape.start, shape.end]);
  }
  if (segments.length > 5000) {
    return { loops, open: [], warnings: [...warnings, `Too many outline segments (${segments.length}) to chain safely.`] };
  }
  const remaining = segments.map((s) => s.slice());
  const open: Array<{ start: DxfPoint; end: DxfPoint }> = [];
  let guard = 0;
  while (remaining.length && guard++ < 100_000) {
    const path = remaining.shift();
    if (path === undefined) break;
    let extended = true;
    while (extended && !samePoint(path[0], path[path.length - 1], toleranceMm)) {
      extended = false;
      const tail = path[path.length - 1];
      if (tail === undefined) break;
      for (let i = 0; i < remaining.length; i++) {
        const candidate = remaining[i];
        if (candidate === undefined) continue;
        const cStart = candidate[0];
        const cEnd = candidate[candidate.length - 1];
        if (cStart === undefined || cEnd === undefined) continue;
        if (samePoint(tail, cStart, toleranceMm)) { path.push(...candidate.slice(1)); remaining.splice(i, 1); extended = true; break; }
        if (samePoint(tail, cEnd, toleranceMm)) { path.push(...candidate.slice(0, -1).reverse()); remaining.splice(i, 1); extended = true; break; }
      }
    }
    if (samePoint(path[0], path[path.length - 1], toleranceMm) && path.length >= 4) {
      path.pop();
      loops.push(path);
    } else {
      // Try to close the other end as well by reversing and extending.
      const reversed = path.slice().reverse();
      let extendedHead = true;
      while (extendedHead && !samePoint(reversed[0], reversed[reversed.length - 1], toleranceMm)) {
        extendedHead = false;
        const tail = reversed[reversed.length - 1];
        if (tail === undefined) break;
        for (let i = 0; i < remaining.length; i++) {
          const candidate = remaining[i];
          if (candidate === undefined) continue;
          const cStart = candidate[0];
          const cEnd = candidate[candidate.length - 1];
          if (cStart === undefined || cEnd === undefined) continue;
          if (samePoint(tail, cStart, toleranceMm)) { reversed.push(...candidate.slice(1)); remaining.splice(i, 1); extendedHead = true; break; }
          if (samePoint(tail, cEnd, toleranceMm)) { reversed.push(...candidate.slice(0, -1).reverse()); remaining.splice(i, 1); extendedHead = true; break; }
        }
      }
      if (samePoint(reversed[0], reversed[reversed.length - 1], toleranceMm) && reversed.length >= 4) {
        reversed.pop();
        loops.push(reversed);
      } else {
        warnings.push(`Open outline chain with ${path.length} points did not close.`);
        const pStart = path[0];
        const pEnd = path[path.length - 1];
        if (pStart !== undefined && pEnd !== undefined) open.push({ start: pStart, end: pEnd });
      }
    }
  }
  if (remaining.length) warnings.push(`${remaining.length} outline segment(s) could not be chained.`);
  return { loops, open, warnings };
}

export interface ConvertOutput {
  ok: boolean;
  output: string;
  warnings: string[];
  errors: string[];
  stats: Record<string, number>;
}

function shapesToDxf(shapes: readonly KicadBoardShape[], chained: ChainResult): DxfExportShape[] {
  const out: DxfExportShape[] = [];
  for (const loop of chained.loops) {
    if (loop.length >= 3) out.push({ kind: 'polyline', layer: 'OUTLINE', points: loop, closed: true });
  }
  for (const shape of shapes) {
    if (shape.kind === 'circle' && shape.center && shape.radiusMm) {
      out.push({ kind: 'circle', layer: 'OUTLINE', center: shape.center, radius: shape.radiusMm });
    } else if (shape.kind === 'arc' && shape.mid) {
      const geo = arcFromThreePoints(shape.start, shape.mid, shape.end);
      if (!geo) continue;
      const ccwStart = geo.ccw ? geo.startAngleDeg : geo.endAngleDeg;
      const ccwEnd = geo.ccw ? geo.endAngleDeg : geo.startAngleDeg;
      out.push({ kind: 'arc', layer: 'OUTLINE', center: geo.center, radius: geo.radius, startAngleDeg: normalizeAngleDeg(ccwStart), endAngleDeg: normalizeAngleDeg(ccwEnd) });
    }
  }
  if (!out.length) {
    for (const shape of shapes) {
      if (shape.kind === 'line') out.push({ kind: 'line', layer: 'OUTLINE', start: shape.start, end: shape.end });
    }
  }
  return out;
}

/** Convert a KiCad PCB/footprint board outline (Edge.Cuts) to a DXF document. */
export function convertKicadToDxf(text: string, opts?: { layers?: string[]; units?: 'mm' | 'inch' }): ConvertOutput {
  const doc = parseKicadDocument(text);
  const warnings = [...doc.warnings];
  const errors = [...doc.errors];
  const shapes = extractKicadBoardShapes(doc, opts?.layers ?? ['Edge.Cuts']);
  if (!shapes.length) errors.push('No board-outline shapes found on Edge.Cuts.');
  const chained = chainBoardShapes(shapes);
  warnings.push(...chained.warnings);
  const dxfShapes = shapesToDxf(shapes, chained);
  const output = exportDxfDocument(dxfShapes, { units: opts?.units ?? 'mm' });
  return { ok: errors.length === 0 && dxfShapes.length > 0, output, warnings, errors, stats: { shapes: shapes.length, loops: chained.loops.length, dxfEntities: dxfShapes.length } };
}

function gerberCoord(mm: number): string {
  return String(Math.round((Number.isFinite(mm) ? mm : 0) * 1e6));
}

/** Convert a KiCad board outline to a Gerber profile layer. */
export function convertKicadToGerber(text: string, opts?: { layers?: string[] }): ConvertOutput {
  const doc = parseKicadDocument(text);
  const warnings = [...doc.warnings];
  const errors = [...doc.errors];
  const shapes = extractKicadBoardShapes(doc, opts?.layers ?? ['Edge.Cuts']);
  if (!shapes.length) errors.push('No board-outline shapes found on Edge.Cuts.');
  const lines: string[] = [
    '%TF.GenerationSoftware,Schemarick,Studio,1*%',
    '%TF.FileFunction,Profile,NP*%',
    '%FSLAX46Y46*%',
    '%MOMM*%',
    'G04 Schemarick board outline*',
    '%ADD10C,0.1000*%',
    'D10*',
    'G01*'
  ];
  let commands = 0;
  const move = (p: DxfPoint): string => `X${gerberCoord(p.x)}Y${gerberCoord(p.y)}D02*`;
  const draw = (p: DxfPoint): string => `X${gerberCoord(p.x)}Y${gerberCoord(p.y)}D01*`;
  for (const shape of shapes) {
    if (shape.kind === 'line') {
      lines.push(move(shape.start), draw(shape.end));
      commands += 2;
    } else if (shape.kind === 'arc' && shape.mid) {
      const geo = arcFromThreePoints(shape.start, shape.mid, shape.end);
      if (!geo) { lines.push(move(shape.start), draw(shape.end)); commands += 2; warnings.push('Arc fell back to a straight line.'); continue; }
      lines.push(move(shape.start), 'G75*', geo.ccw ? 'G03*' : 'G02*');
      lines.push(`X${gerberCoord(shape.end.x)}Y${gerberCoord(shape.end.y)}I${gerberCoord(geo.center.x - shape.start.x)}J${gerberCoord(geo.center.y - shape.start.y)}D01*`);
      lines.push('G01*');
      commands += 3;
    } else if (shape.kind === 'circle' && shape.center && shape.radiusMm) {
      const c = shape.center;
      const r = shape.radiusMm;
      const right: DxfPoint = { x: c.x + r, y: c.y };
      const left: DxfPoint = { x: c.x - r, y: c.y };
      lines.push(move(right), 'G75*', 'G03*');
      lines.push(`X${gerberCoord(left.x)}Y${gerberCoord(left.y)}I${gerberCoord(-r)}J0D01*`);
      lines.push(`X${gerberCoord(right.x)}Y${gerberCoord(right.y)}I${gerberCoord(r)}J0D01*`);
      lines.push('G01*');
      commands += 5;
    }
  }
  lines.push('M02*');
  return { ok: errors.length === 0 && commands > 0, output: lines.join('\n') + '\n', warnings, errors, stats: { shapes: shapes.length, commands } };
}

/** Convert a KiCad document to a JSON import summary (lossless metadata view). */
export function convertKicadToJson(text: string): ConvertOutput {
  const doc = parseKicadDocument(text);
  const payload = {
    kind: doc.kind,
    version: doc.version,
    generator: doc.generator,
    generatorVersion: doc.generatorVersion,
    futureVersion: doc.futureVersion,
    uuids: doc.uuids.length,
    nets: doc.netCodes,
    layers: doc.layers.map((l) => ({ original: l.original, canonical: l.canonical, kind: l.kind, mapped: l.mapped })),
    properties: Object.keys(doc.properties).sort(),
    textBlocks: doc.textBlocks.length,
    summary: doc.summary,
    warnings: doc.warnings,
    errors: doc.errors
  };
  return {
    ok: doc.errors.length === 0,
    output: JSON.stringify(payload, null, 2),
    warnings: doc.warnings,
    errors: doc.errors,
    stats: { layers: doc.layers.length, nets: doc.netCodes.length, uuids: doc.uuids.length }
  };
}

/** Convert a DXF document to a JSON feature summary. */
export function convertDxfToJson(text: string): ConvertOutput {
  const doc = parseDxfDocument(text);
  const features = classifyDxfFeatures(doc);
  const payload = {
    version: doc.version,
    units: { code: doc.insunits, name: doc.unitName, scaleMm: doc.unitScaleMm },
    layers: doc.layers,
    stats: doc.stats,
    unsupported: doc.unsupported,
    features: features.counts,
    warnings: [...doc.warnings, ...features.warnings],
    errors: doc.errors
  };
  return {
    ok: doc.errors.length === 0,
    output: JSON.stringify(payload, null, 2),
    warnings: payload.warnings,
    errors: doc.errors,
    stats: { entities: doc.stats.entities, unsupported: doc.stats.unsupported }
  };
}

/** Convert a Gerber/Excellon file to a JSON classification summary. */
export function convertGerberToJson(name: string, text: string): ConvertOutput {
  const classified = classifyFabricationFile(name, text);
  const payload = {
    name: classified.name,
    format: classified.format,
    role: classified.role,
    units: classified.units,
    coordinateFormat: classified.coordinateFormat,
    confidence: classified.confidence,
    reasons: classified.reasons
  };
  const warnings = classified.format === 'unknown' ? ['Fabrication file format could not be recognized.'] : [];
  return { ok: classified.format !== 'unknown', output: JSON.stringify(payload, null, 2), warnings, errors: [], stats: { confidence: classified.confidence } };
}

export type ConvertFormat = 'kicad' | 'dxf' | 'gerber' | 'json';

export interface ConvertOptions { from: ConvertFormat; to: ConvertFormat; input: string; fileName?: string }

export const SUPPORTED_CONVERSIONS: ReadonlyArray<{ from: ConvertFormat; to: ConvertFormat }> = Object.freeze([
  { from: 'kicad', to: 'dxf' },
  { from: 'kicad', to: 'gerber' },
  { from: 'kicad', to: 'json' },
  { from: 'dxf', to: 'json' },
  { from: 'gerber', to: 'json' }
]);

/** Dispatch a conversion pair onto the shared core engines. */
export function convertInterop(options: ConvertOptions): ConvertOutput {
  const { from, to, input } = options;
  if (from === 'kicad' && to === 'dxf') return convertKicadToDxf(input);
  if (from === 'kicad' && to === 'gerber') return convertKicadToGerber(input);
  if (from === 'kicad' && to === 'json') return convertKicadToJson(input);
  if (from === 'dxf' && to === 'json') return convertDxfToJson(input);
  if (from === 'gerber' && to === 'json') return convertGerberToJson(options.fileName ?? 'input.gbr', input);
  const pairs = SUPPORTED_CONVERSIONS.map((p) => `${p.from}->${p.to}`).join(', ');
  return { ok: false, output: '', warnings: [], errors: [`Unsupported conversion ${from}->${to}. Supported: ${pairs}.`], stats: {} };
}

/* ------------------------------------------------------------------------- *
 * CLI core (the fs/process wrapper lives in scripts/interop-cli.ts)          *
 * ------------------------------------------------------------------------- */

export interface ConvertCliIo {
  readFile(path: string): string;
  writeFile(path: string, content: string): void;
  stdout(text: string): void;
  stderr(text: string): void;
}

export const CONVERT_CLI_USAGE = 'Usage: interop-cli convert --from <kicad|dxf|gerber> --to <dxf|gerber|json> --input <file> [--output <file>]';

/** Parse and execute CLI arguments; returns the process exit code. */
export function runConvertCli(argv: readonly string[], io: ConvertCliIo): number {
  const args = argv[0] === 'convert' ? argv.slice(1) : argv;
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    io.stdout(`${CONVERT_CLI_USAGE}\n`);
    return args.length === 0 ? 2 : 0;
  }
  const flags = new Map<string, string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === undefined) continue;
    if (!arg.startsWith('--')) { io.stderr(`Unexpected argument "${arg}".\n${CONVERT_CLI_USAGE}\n`); return 2; }
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) { io.stderr(`Flag ${arg} needs a value.\n`); return 2; }
    flags.set(arg.slice(2), value);
    i++;
  }
  const from = flags.get('from') as ConvertFormat | undefined;
  const to = flags.get('to') as ConvertFormat | undefined;
  const inputPath = flags.get('input');
  if (!from || !to || !inputPath) {
    io.stderr(`Missing --from, --to or --input.\n${CONVERT_CLI_USAGE}\n`);
    return 2;
  }
  let input: string;
  try {
    input = io.readFile(inputPath);
  } catch (error) {
    io.stderr(`Cannot read "${inputPath}": ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  const result = convertInterop({ from, to, input, fileName: inputPath });
  for (const warning of result.warnings) io.stderr(`warning: ${warning}\n`);
  if (!result.ok) {
    for (const error of result.errors) io.stderr(`error: ${error}\n`);
    if (!result.output) return 1;
  }
  const outputPath = flags.get('output');
  if (outputPath) {
    try {
      io.writeFile(outputPath, result.output);
    } catch (error) {
      io.stderr(`Cannot write "${outputPath}": ${error instanceof Error ? error.message : String(error)}\n`);
      return 1;
    }
  } else {
    io.stdout(result.output);
  }
  return result.ok ? 0 : 1;
}
