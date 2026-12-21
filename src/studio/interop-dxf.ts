/* DXF mechanical interop: entity parsing (LINE/ARC/CIRCLE/LWPOLYLINE/POLYLINE/
 * SPLINE) with unsupported-entity flagging, feature classification (outline,
 * cutout, mounting hole, silkscreen logo) and CAD-compatible export preserving
 * exact $INSUNITS and closed loops. Strict TS, zero deps.
 */

export interface DxfPoint { x: number; y: number }

export interface DxfEntity {
  type: string;
  layer: string;
  handle: string | null;
  flags: number;
  closed: boolean;
  points: DxfPoint[];
  bulges: number[];
  center: DxfPoint | null;
  radius: number | null;
  startAngleDeg: number | null;
  endAngleDeg: number | null;
  text: string | null;
  unsupported: boolean;
}

export interface DxfDocument {
  version: string | null;
  insunits: number | null;
  unitName: string;
  unitScaleMm: number;
  layers: string[];
  entities: DxfEntity[];
  unsupported: Record<string, number>;
  errors: string[];
  warnings: string[];
  stats: { entities: number; supported: number; unsupported: number };
}

export const DXF_SUPPORTED_ENTITIES: readonly string[] = Object.freeze(['LINE', 'ARC', 'CIRCLE', 'LWPOLYLINE', 'POLYLINE', 'SPLINE', 'VERTEX', 'SEQEND']);

const DXF_INSUNITS: Readonly<Record<number, { name: string; scaleMm: number }>> = {
  0: { name: 'unitless', scaleMm: 1 },
  1: { name: 'inch', scaleMm: 25.4 },
  2: { name: 'feet', scaleMm: 304.8 },
  3: { name: 'miles', scaleMm: 1609344 },
  4: { name: 'mm', scaleMm: 1 },
  5: { name: 'cm', scaleMm: 10 },
  6: { name: 'm', scaleMm: 1000 },
  7: { name: 'km', scaleMm: 1_000_000 },
  8: { name: 'microinch', scaleMm: 0.0000254 },
  9: { name: 'mil', scaleMm: 0.0254 },
  10: { name: 'yard', scaleMm: 914.4 },
  11: { name: 'angstrom', scaleMm: 1e-7 },
  12: { name: 'nanometer', scaleMm: 1e-6 },
  13: { name: 'micron', scaleMm: 0.001 },
  14: { name: 'dm', scaleMm: 100 }
};

interface RawPair { code: number; value: string }

function readPairs(text: string): { pairs: RawPair[]; errors: string[] } {
  const errors: string[] = [];
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const pairs: RawPair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const codeText = (lines[i] ?? '').trim();
    if (codeText === '') { i--; continue; }
    const code = Number.parseInt(codeText, 10);
    if (!Number.isFinite(code)) { errors.push(`Invalid DXF group code "${codeText}" at line ${i + 1}.`); continue; }
    pairs.push({ code, value: (lines[i + 1] ?? '').trim() });
  }
  if (lines.length % 2 === 0 && (lines[lines.length - 1] ?? '').trim() !== '') {
    errors.push('DXF ends with an odd group-code/value line.');
  }
  return { pairs, errors };
}

function firstValue(pairs: readonly RawPair[], code: number): string | null {
  const found = pairs.find((p) => p.code === code);
  return found ? found.value : null;
}

function numberValue(pairs: readonly RawPair[], code: number, fallback = 0): number {
  const raw = firstValue(pairs, code);
  if (raw === null) return fallback;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parse an ASCII DXF document into typed entities. Unsupported entity types
 * are preserved in the `unsupported` tally instead of being silently dropped.
 */
export function parseDxfDocument(text: string): DxfDocument {
  const warnings: string[] = [];
  if (typeof text !== 'string' || text.trim() === '') {
    return {
      version: null, insunits: null, unitName: 'unitless', unitScaleMm: 1, layers: [], entities: [], unsupported: {},
      errors: ['DXF input is empty.'], warnings, stats: { entities: 0, supported: 0, unsupported: 0 }
    };
  }
  const { pairs, errors } = readPairs(text);
  if (/^AutoCAD Binary DXF/m.test(text)) errors.push('Binary DXF is not supported; export ASCII DXF.');
  const version = (() => {
    const idx = pairs.findIndex((p) => p.code === 9 && p.value === '$ACADVER');
    return idx >= 0 ? pairs.slice(idx + 1).find((p) => p.code === 1)?.value ?? null : null;
  })();
  const insunits = (() => {
    const idx = pairs.findIndex((p) => p.code === 9 && p.value === '$INSUNITS');
    if (idx < 0) return null;
    const raw = pairs.slice(idx + 1).find((p) => p.code === 70);
    const n = raw ? Number.parseInt(raw.value, 10) : Number.NaN;
    return Number.isFinite(n) ? n : null;
  })();
  const unit = insunits !== null ? DXF_INSUNITS[insunits] : undefined;
  if (insunits !== null && !unit) warnings.push(`Unknown $INSUNITS ${insunits}; assuming millimeter.`);
  const unitName = unit?.name ?? 'unitless';
  const unitScaleMm = unit?.scaleMm ?? 1;
  if (insunits === null || insunits === 0) warnings.push('DXF has no explicit $INSUNITS; assuming drawing units are millimeters.');

  // Collect layer table names and entities.
  const layers = new Set<string>();
  const entities: DxfEntity[] = [];
  const unsupported: Record<string, number> = {};
  let inEntities = false;
  let current: { type: string; pairs: RawPair[] } | null = null;
  let openPolyline: DxfEntity | null = null;

  const pushEntity = (type: string, entPairs: RawPair[]): void => {
    const layer = firstValue(entPairs, 8) ?? '0';
    layers.add(layer);
    if (type === 'VERTEX' || type === 'SEQEND') {
      if (type === 'VERTEX' && openPolyline) {
        openPolyline.points.push({ x: numberValue(entPairs, 10), y: numberValue(entPairs, 20) });
        openPolyline.bulges.push(numberValue(entPairs, 42));
      }
      if (type === 'SEQEND') openPolyline = null;
      return;
    }
    const flags = Number.parseInt(firstValue(entPairs, 70) ?? '0', 10) || 0;
    const base: DxfEntity = {
      type, layer, handle: firstValue(entPairs, 5), flags, closed: (flags & 1) === 1,
      points: [], bulges: [], center: null, radius: null, startAngleDeg: null, endAngleDeg: null, text: null, unsupported: false
    };
    if (type === 'LINE' || type === 'ARC' || type === 'CIRCLE' || type === 'LWPOLYLINE' || type === 'POLYLINE' || type === 'SPLINE') {
      if (type === 'LINE') {
        base.points = [
          { x: numberValue(entPairs, 10), y: numberValue(entPairs, 20) },
          { x: numberValue(entPairs, 11), y: numberValue(entPairs, 21) }
        ];
      } else if (type === 'ARC' || type === 'CIRCLE') {
        base.center = { x: numberValue(entPairs, 10), y: numberValue(entPairs, 20) };
        base.radius = numberValue(entPairs, 40);
        if (type === 'ARC') {
          base.startAngleDeg = numberValue(entPairs, 50);
          base.endAngleDeg = numberValue(entPairs, 51);
        }
        if (!base.radius || base.radius <= 0) warnings.push(`DXF ${type} on layer "${layer}" has a non-positive radius; skipped.`);
      } else if (type === 'LWPOLYLINE') {
        let pendingX: number | null = null;
        for (const p of entPairs) {
          if (p.code === 10) pendingX = Number.parseFloat(p.value);
          else if (p.code === 20 && pendingX !== null) {
            base.points.push({ x: pendingX, y: Number.parseFloat(p.value) || 0 });
            base.bulges.push(0);
            pendingX = null;
          } else if (p.code === 42 && base.bulges.length) {
            base.bulges[base.bulges.length - 1] = Number.parseFloat(p.value) || 0;
          }
        }
      } else if (type === 'POLYLINE') {
        openPolyline = base;
      } else if (type === 'SPLINE') {
        for (const p of entPairs) {
          if (p.code === 10) base.points.push({ x: Number.parseFloat(p.value) || 0, y: 0 });
          else if (p.code === 20 && base.points.length) {
            const last = base.points[base.points.length - 1];
            if (last) last.y = Number.parseFloat(p.value) || 0;
          }
        }
        if (base.points.length < 2) {
          // Fall back to fit points (11/21) when no control points are present.
          for (const p of entPairs) {
            if (p.code === 11) base.points.push({ x: Number.parseFloat(p.value) || 0, y: 0 });
            else if (p.code === 21 && base.points.length) {
              const last = base.points[base.points.length - 1];
              if (last) last.y = Number.parseFloat(p.value) || 0;
            }
          }
        }
      }
      entities.push(base);
      return;
    }
    if (type === 'TEXT' || type === 'MTEXT') {
      base.text = firstValue(entPairs, 1);
      base.points = [{ x: numberValue(entPairs, 10), y: numberValue(entPairs, 20) }];
      entities.push(base);
      return;
    }
    base.unsupported = true;
    unsupported[type] = (unsupported[type] ?? 0) + 1;
    entities.push(base);
  };

  for (const p of pairs) {
    if (p.code === 0) {
      const type = p.value.toUpperCase();
      if (current && inEntities) pushEntity(current.type, current.pairs);
      else if (current?.type === 'LAYER') {
        const layerName = firstValue(current.pairs, 2);
        if (layerName) layers.add(layerName);
      }
      if (type === 'SECTION') { current = null; continue; }
      if (type === 'ENDSEC') { current = null; inEntities = false; openPolyline = null; continue; }
      if (type === 'EOF') { current = null; break; }
      current = { type, pairs: [] };
      continue;
    }
    if (p.code === 2 && p.value.toUpperCase() === 'ENTITIES' && !current) { inEntities = true; continue; }
    if (inEntities && current) current.pairs.push(p);
    else if (!inEntities && current?.type === 'LAYER' && p.code === 2 && p.value) layers.add(p.value);
  }
  if (current && inEntities) pushEntity(current.type, current.pairs);
  if (!entities.length && !unsupportedCount(unsupported)) warnings.push('DXF contains no entities.');
  const supported = entities.filter((e) => !e.unsupported).length;
  return {
    version, insunits, unitName, unitScaleMm,
    layers: [...layers].filter(Boolean).sort(),
    entities, unsupported, errors, warnings,
    stats: { entities: entities.length, supported, unsupported: entities.length - supported }
  };
}

function unsupportedCount(record: Record<string, number>): number {
  return Object.values(record).reduce((a, b) => a + b, 0);
}

export type DxfFeatureKind = 'outline' | 'cutout' | 'mounting-hole' | 'silkscreen-logo' | 'mechanical' | 'unsupported';

export interface DxfFeature {
  kind: DxfFeatureKind;
  layer: string;
  entityType: string;
  closed: boolean;
  pointCount: number;
  radiusMm: number | null;
  reason: string;
}

export interface DxfFeatureSummary {
  features: DxfFeature[];
  counts: Record<DxfFeatureKind, number>;
  warnings: string[];
}

function layerFeatureKind(layer: string): DxfFeatureKind | null {
  const l = layer.toLowerCase();
  if (/(edge|outline|board|profile|contour|dimension)/.test(l)) return 'outline';
  if (/(cutout|cut-out|inner|route|mill)/.test(l)) return 'cutout';
  if (/(mount|hole|drill|via)/.test(l)) return 'mounting-hole';
  if (/(silk|logo|legend|art|marking|text)/.test(l)) return 'silkscreen-logo';
  if (/(dim|note|construct|reference|axis)/.test(l)) return 'mechanical';
  return null;
}

/**
 * Classify DXF entities into mechanical features: board outline, cutouts,
 * mounting holes, silkscreen logos and generic mechanical construction.
 */
export function classifyDxfFeatures(doc: DxfDocument): DxfFeatureSummary {
  const features: DxfFeature[] = [];
  const counts: Record<DxfFeatureKind, number> = { outline: 0, cutout: 0, 'mounting-hole': 0, 'silkscreen-logo': 0, mechanical: 0, unsupported: 0 };
  const warnings: string[] = [];
  for (const entity of doc.entities) {
    if (entity.unsupported) {
      counts.unsupported++;
      features.push({ kind: 'unsupported', layer: entity.layer, entityType: entity.type, closed: false, pointCount: 0, radiusMm: null, reason: 'Entity type is not supported for import.' });
      continue;
    }
    let kind: DxfFeatureKind = layerFeatureKind(entity.layer) ?? 'mechanical';
    let reason = `Layer "${entity.layer}" heuristic.`;
    if (kind === 'mechanical') {
      if (entity.closed && (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE')) { kind = 'outline'; reason = 'Closed loop on a neutral layer is treated as an outline candidate.'; }
      else if (entity.type === 'CIRCLE' && (entity.radius ?? 0) > 0 && (entity.radius ?? 0) <= 4) { kind = 'mounting-hole'; reason = 'Small circle is treated as a mounting hole.'; }
    }
    if (kind === 'cutout' && !entity.closed && entity.type !== 'CIRCLE') {
      kind = 'mechanical';
      reason = 'Open cutout path is treated as mechanical construction geometry.';
    }
    const radiusMm = entity.radius !== null ? entity.radius * doc.unitScaleMm : null;
    counts[kind]++;
    features.push({ kind, layer: entity.layer, entityType: entity.type, closed: entity.closed, pointCount: entity.points.length, radiusMm, reason });
  }
  if (counts.unsupported) warnings.push(`${counts.unsupported} DXF entity/entities use unsupported types; they are listed but not imported.`);
  if (!counts.outline) warnings.push('No board-outline candidate found in the DXF.');
  return { features, counts, warnings };
}

/* ------------------------------------------------------------------------- *
 * DXF export                                                                *
 * ------------------------------------------------------------------------- */

export type DxfExportShape =
  | { kind: 'line'; layer: string; start: DxfPoint; end: DxfPoint }
  | { kind: 'arc'; layer: string; center: DxfPoint; radius: number; startAngleDeg: number; endAngleDeg: number }
  | { kind: 'circle'; layer: string; center: DxfPoint; radius: number }
  | { kind: 'polyline'; layer: string; points: DxfPoint[]; closed: boolean; bulges?: number[] };

export interface DxfExportOptions {
  units: 'mm' | 'inch';
  version?: string;
}

function dxfPair(code: number, value: string | number): string {
  const safe = typeof value === 'number' ? (Number.isFinite(value) ? value : 0) : String(value).replace(/[\r\n]+/g, ' ');
  return `${code}\n${safe}`;
}

/**
 * Export mechanical DXF geometry with an exact `$INSUNITS` header (mm=4,
 * inch=1) and closed polylines flagged for CAD tools (Fusion, SolidWorks,
 * FreeCAD). Coordinates are written in the requested unit unchanged.
 */
export function exportDxfDocument(shapes: readonly DxfExportShape[], options: DxfExportOptions): string {
  const units = options.units === 'inch' ? 1 : 4;
  const version = options.version ?? 'AC1015';
  const layers = [...new Set(shapes.map((s) => s.layer || '0'))].sort();
  const out: string[] = [];
  const push = (...parts: string[]): void => { out.push(...parts); };

  push(dxfPair(0, 'SECTION'), dxfPair(2, 'HEADER'));
  push(dxfPair(9, '$ACADVER'), dxfPair(1, version));
  push(dxfPair(9, '$INSUNITS'), dxfPair(70, units));
  push(dxfPair(9, '$MEASUREMENT'), dxfPair(70, options.units === 'inch' ? 0 : 1));
  push(dxfPair(0, 'ENDSEC'));

  push(dxfPair(0, 'SECTION'), dxfPair(2, 'TABLES'));
  push(dxfPair(0, 'TABLE'), dxfPair(2, 'LAYER'), dxfPair(70, layers.length));
  for (const layer of layers) {
    push(dxfPair(0, 'LAYER'), dxfPair(2, layer), dxfPair(70, 0), dxfPair(62, 7), dxfPair(6, 'CONTINUOUS'));
  }
  push(dxfPair(0, 'ENDTAB'), dxfPair(0, 'ENDSEC'));

  push(dxfPair(0, 'SECTION'), dxfPair(2, 'ENTITIES'));
  for (const shape of shapes) {
    const layer = (shape.layer || '0').replace(/[\r\n]/g, '_');
    if (shape.kind === 'line') {
      push(dxfPair(0, 'LINE'), dxfPair(8, layer),
        dxfPair(10, shape.start.x), dxfPair(20, shape.start.y), dxfPair(30, 0),
        dxfPair(11, shape.end.x), dxfPair(21, shape.end.y), dxfPair(31, 0));
    } else if (shape.kind === 'circle') {
      push(dxfPair(0, 'CIRCLE'), dxfPair(8, layer),
        dxfPair(10, shape.center.x), dxfPair(20, shape.center.y), dxfPair(30, 0), dxfPair(40, shape.radius));
    } else if (shape.kind === 'arc') {
      push(dxfPair(0, 'ARC'), dxfPair(8, layer),
        dxfPair(10, shape.center.x), dxfPair(20, shape.center.y), dxfPair(30, 0), dxfPair(40, shape.radius),
        dxfPair(50, shape.startAngleDeg), dxfPair(51, shape.endAngleDeg));
    } else {
      if (shape.points.length < 2) continue;
      push(dxfPair(0, 'LWPOLYLINE'), dxfPair(8, layer), dxfPair(90, shape.points.length), dxfPair(70, shape.closed ? 1 : 0));
      shape.points.forEach((point, index) => {
        push(dxfPair(10, point.x), dxfPair(20, point.y));
        const bulge = shape.bulges?.[index] ?? 0;
        if (bulge) push(dxfPair(42, bulge));
      });
    }
  }
  push(dxfPair(0, 'ENDSEC'), dxfPair(0, 'EOF'));
  return out.join('\r\n') + '\r\n';
}
