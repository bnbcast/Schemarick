/* Via and layer-stackup validation: drill/finished-hole/pad ordering with annular ring,
 * blind/buried/microvia span rules, copper-weight/dielectric/symmetry checks, and
 * Gerber/Excellon metadata for tenting and back-drilling (strict TS, zero deps).
 */
import { mmToNm } from './pcb-geometry-nm.ts';
import { roundTo } from './numeric.ts';

export interface ViaSpec {
  id?: string;
  /** Drill (tool) diameter in mm. */
  drillMm: number;
  /** Finished hole diameter after plating in mm. */
  finishedHoleMm: number;
  /** Copper pad diameter in mm. */
  padDiameterMm: number;
  /** Minimum allowed annular ring in mm (default 0.05 = IPC class 2 via). */
  minAnnularRingMm?: number;
}

export interface ViaValidation {
  ok: boolean;
  errors: string[];
  annularRingMm: number;
}

/* ------------------------------------------------------------------ */
/* 0265: drill ≤ finished hole ≤ pad diameter + annular ring           */
/* ------------------------------------------------------------------ */

export function validateVia(via: ViaSpec): ViaValidation {
  const errors: string[] = [];
  const { drillMm, finishedHoleMm, padDiameterMm } = via;
  const minRing = via.minAnnularRingMm ?? 0.05;
  if (![drillMm, finishedHoleMm, padDiameterMm].every((v) => Number.isFinite(v) && v > 0)) {
    errors.push('Via drill, finished hole and pad diameter must be positive finite numbers.');
  }
  if (drillMm > finishedHoleMm + 1e-9) errors.push(`Drill ${drillMm} mm exceeds finished hole ${finishedHoleMm} mm.`);
  if (finishedHoleMm > padDiameterMm + 1e-9) errors.push(`Finished hole ${finishedHoleMm} mm exceeds pad diameter ${padDiameterMm} mm.`);
  const annularRingMm = Math.max(0, (padDiameterMm - finishedHoleMm) / 2);
  if (annularRingMm + 1e-9 < minRing) {
    errors.push(`Annular ring ${annularRingMm.toFixed(3)} mm is below the ${minRing} mm minimum.`);
  }
  return { ok: errors.length === 0, errors, annularRingMm: Math.round(annularRingMm * 1000) / 1000 };
}

/* ------------------------------------------------------------------ */
/* 0266: blind/buried/microvia spans validated against the stackup     */
/* ------------------------------------------------------------------ */

export interface LayerStackup {
  /** Copper layer names ordered top → bottom, e.g. ['F.Cu','In1.Cu','B.Cu']. */
  copperLayers: string[];
}

export type ViaKind = 'through' | 'blind' | 'buried' | 'micro';

export interface ViaSpan {
  kind: ViaKind;
  fromLayer: string;
  toLayer: string;
}

export interface SpanValidation {
  ok: boolean;
  errors: string[];
  fromIndex: number;
  toIndex: number;
  spanLayers: string[];
  expectedKind: ViaKind | null;
}

/** Strictly validate a via span against the board layer stackup. */
export function validateViaSpan(
  span: ViaSpan,
  stackup: LayerStackup,
  opts?: { microviaMaxCopperLayers?: number }
): SpanValidation {
  const errors: string[] = [];
  const layers = stackup.copperLayers;
  const rawFrom = layers.indexOf(span.fromLayer);
  const rawTo = layers.indexOf(span.toLayer);
  if (rawFrom < 0) errors.push(`Unknown from-layer "${span.fromLayer}".`);
  if (rawTo < 0) errors.push(`Unknown to-layer "${span.toLayer}".`);
  if (rawFrom < 0 || rawTo < 0) {
    return { ok: false, errors, fromIndex: rawFrom, toIndex: rawTo, spanLayers: [], expectedKind: null };
  }
  if (rawFrom === rawTo) errors.push('Via span must connect two different layers.');
  const fromIndex = Math.min(rawFrom, rawTo);
  const toIndex = Math.max(rawFrom, rawTo);
  const spanLayers = layers.slice(fromIndex, toIndex + 1);
  const last = layers.length - 1;
  const microMax = Math.max(2, Math.floor(opts?.microviaMaxCopperLayers ?? 2));
  let expectedKind: ViaKind | null = null;
  const touchesOuter = fromIndex === 0 || toIndex === last;
  if (fromIndex === 0 && toIndex === last) expectedKind = 'through';
  else if (touchesOuter && spanLayers.length <= microMax) expectedKind = 'micro';
  else if (touchesOuter) expectedKind = 'blind';
  else expectedKind = 'buried';
  if (span.kind !== expectedKind) {
    errors.push(`Span ${span.fromLayer}→${span.toLayer} is a ${expectedKind} via, not ${span.kind}.`);
  }
  if (span.kind === 'micro' && spanLayers.length > microMax) {
    errors.push(`Microvia may span at most ${microMax} copper layers.`);
  }
  if (span.kind === 'through' && (fromIndex !== 0 || toIndex !== last)) {
    errors.push('Through via must span the full stackup.');
  }
  if (span.kind === 'blind' && fromIndex !== 0 && toIndex !== last) {
    errors.push('Blind via must start or end on an outer layer.');
  }
  if (span.kind === 'buried' && (fromIndex === 0 || toIndex === last)) {
    errors.push('Buried via must not touch an outer layer.');
  }
  return { ok: errors.length === 0, errors, fromIndex, toIndex, spanLayers, expectedKind };
}

/* ------------------------------------------------------------------ */
/* 0267: stackup copper weights, dielectric thickness, symmetry         */
/* ------------------------------------------------------------------ */

export interface StackupLayerSpec {
  name: string;
  kind: 'copper' | 'dielectric';
  thicknessMm: number;
  copperWeightOz?: number;
  dielectricEr?: number;
}

export interface StackupValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  totalThicknessMm: number;
  copperCount: number;
  symmetric: boolean;
}

export function validateLayerStackup(layers: StackupLayerSpec[]): StackupValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (layers.length < 3) errors.push('Stackup requires at least copper/dielectric/copper.');
  if (layers.length > 0) {
    const first = layers[0];
    const last = layers[layers.length - 1];
    if (first && first.kind !== 'copper') errors.push('Stackup must start with a copper layer.');
    if (last && last.kind !== 'copper') errors.push('Stackup must end with a copper layer.');
  }
  layers.forEach((l, i) => {
    if (!Number.isFinite(l.thicknessMm) || l.thicknessMm <= 0) errors.push(`Layer ${i} (${l.name}) thickness must be positive.`);
    if (i > 0 && layers[i - 1]?.kind === l.kind) errors.push(`Layer ${i} (${l.name}) must alternate copper/dielectric.`);
    if (l.kind === 'copper') {
      if (l.copperWeightOz !== undefined && (!(l.copperWeightOz >= 0.25) || l.copperWeightOz > 6)) {
        errors.push(`Copper weight ${l.copperWeightOz} oz on ${l.name} is outside 0.25–6 oz.`);
      }
    } else if (l.thicknessMm < 0.02) {
      errors.push(`Dielectric ${l.name} is thinner than 0.02 mm.`);
    }
    if (l.dielectricEr !== undefined && (!(l.dielectricEr >= 1) || l.dielectricEr > 20)) {
      errors.push(`Dielectric constant ${l.dielectricEr} on ${l.name} is outside 1–20.`);
    }
  });
  let symmetric = true;
  for (let i = 0; i < Math.floor(layers.length / 2); i++) {
    const a = layers[i];
    const b = layers[layers.length - 1 - i];
    if (!a || !b) continue;
    if (Math.abs(a.thicknessMm - b.thicknessMm) > 0.01) {
      symmetric = false;
      warnings.push(`Stackup is asymmetric: ${a.name} ${a.thicknessMm} mm vs ${b.name} ${b.thicknessMm} mm.`);
    }
  }
  if (layers.length % 2 === 0) warnings.push('Even layer count: verify the physical stackup is balanced.');
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    totalThicknessMm: Math.round(layers.reduce((s, l) => s + (Number.isFinite(l.thicknessMm) ? Math.max(0, l.thicknessMm) : 0), 0) * 1000) / 1000,
    copperCount: layers.filter((l) => l.kind === 'copper').length,
    symmetric
  };
}

/* ------------------------------------------------------------------ */
/* 0296: tenting / back-drill Gerber + Excellon metadata               */
/* ------------------------------------------------------------------ */

export interface ViaExportSpec {
  id: string;
  xMm: number;
  yMm: number;
  drillMm: number;
  padDiameterMm: number;
  spanKind: ViaKind;
  fromLayer: string;
  toLayer: string;
  /** Solder-mask tenting over the via (both sides). */
  tented?: boolean;
  /** Back-drill depth in mm measured from the indicated outer layer. */
  backDrillMm?: number;
  backDrillFromLayer?: string;
}

export interface ViaExportMetadata {
  errors: string[];
  gerberAttributeLines: string[];
  excellonLines: string[];
}

function fmt(v: number): string {
  return (Math.round(v * 1000) / 1000).toString();
}

/**
 * Produce Gerber X2 object attributes and Excellon drill-file lines carrying the
 * tenting and back-drilling flags. Coordinates use 4.6 metric notation (nm units).
 */
export function buildViaExportMetadata(vias: ViaExportSpec[]): ViaExportMetadata {
  const errors: string[] = [];
  const gerberAttributeLines: string[] = [];
  const tools = new Map<number, number>();
  const drillBlocks: string[] = [];
  vias.forEach((v) => {
    if (![v.xMm, v.yMm, v.drillMm, v.padDiameterMm].every(Number.isFinite)) errors.push(`Via ${v.id} has non-finite geometry.`);
    if (!(v.drillMm > 0) || !(v.padDiameterMm >= v.drillMm)) errors.push(`Via ${v.id} has invalid drill/pad diameters.`);
    if (v.backDrillMm !== undefined && !(v.backDrillMm > 0)) errors.push(`Via ${v.id} back-drill depth must be positive.`);
    const toolKey = roundTo(v.drillMm, 6);
    if (!tools.has(toolKey)) tools.set(toolKey, tools.size + 1);
    const tool = tools.get(toolKey) ?? 1;
    gerberAttributeLines.push(`%TO.C,${v.id}*%`);
    gerberAttributeLines.push('%TA.AperFunction,ViaPad*%');
    if (v.tented) gerberAttributeLines.push('%TA.Mask,Tented*%');
    else gerberAttributeLines.push('%TA.Mask,Open*%');
    if (v.backDrillMm !== undefined) {
      gerberAttributeLines.push('%TA.AperFunction,BackDrill*%');
      gerberAttributeLines.push(`%TO.BackdrillDepth,${fmt(v.backDrillMm)}*%`);
      if (v.backDrillFromLayer) gerberAttributeLines.push(`%TO.BackdrillFrom,${v.backDrillFromLayer}*%`);
    }
    const x = mmToNm(v.xMm);
    const y = mmToNm(v.yMm);
    const lines = [`T${tool}`];
    lines.push(v.backDrillMm !== undefined ? '; #@! TA.AperFunction,BackDrill' : '; #@! TA.AperFunction,ViaDrill');
    if (v.tented) lines.push('; #@! TA.Mask,Tented');
    lines.push(`X${x}Y${y}`);
    if (v.backDrillMm !== undefined) lines.push(`; Backdrill depth ${fmt(v.backDrillMm)} mm from ${v.backDrillFromLayer ?? 'outer layer'}`);
    drillBlocks.push(lines.join('\n'));
  });
  const toolDefs = [...tools.entries()].sort((a, b) => a[1] - b[1]).map(([dia, num]) => `T${num}C${fmt(dia)}`);
  const excellonLines = ['M48', ';TYPE=PLATED', 'METRIC', ...toolDefs, '%', 'G90', 'G05', ...drillBlocks, 'M30'];
  return { errors, gerberAttributeLines, excellonLines };
}
