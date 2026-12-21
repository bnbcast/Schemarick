/* BGA fanout generation & teardrop safety for Schemarick Studio.
 *
 * Dogbone / via-in-pad fanout with pad-pitch, via-drill and escape-channel
 * validation, plus teardrop planning that is rejected when it would short a
 * neighbouring pad or track.
 *
 * Strict TypeScript, zero dependencies, deterministic.
 */

import { pointToSegmentDistance, type Segment } from './pcb-si-integrity.ts';

export interface Pt {
  x: number;
  y: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// ---------------------------------------------------------------------------
// 1. BGA fanout generator
// ---------------------------------------------------------------------------

export interface BgaFanoutParams {
  rows: number;
  cols: number;
  pitchMm: number;
  padDiameterMm: number;
  viaDrillMm: number;
  viaPadMm: number;
  escapeChannelMm: number;
  originX?: number;
  originY?: number;
  layers?: 2 | 4 | 6;
  traceWidthMm?: number;
  clearanceMm?: number;
  boardWidthMm?: number;
  boardHeightMm?: number;
}

export interface BgaPad {
  ref: string;
  row: number;
  col: number;
  x: number;
  y: number;
}

export interface BgaVia {
  ref: string;
  padRef: string;
  x: number;
  y: number;
  drillMm: number;
  padMm: number;
  fromLayer: string;
  toLayer: string;
}

export interface BgaTrack {
  padRef: string;
  viaRef: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer: string;
  widthMm: number;
}

export interface BgaFanoutResult {
  pads: BgaPad[];
  vias: BgaVia[];
  tracks: BgaTrack[];
  errors: string[];
  escapeMode: 'dogbone' | 'via-in-pad';
  channelUtilizationPct: number;
}

/**
 * Generate a deterministic BGA fanout. Every ball gets a dogbone via offset
 * diagonally away from the package centre (or via-in-pad when the dogbone
 * channel is too narrow), with tracks pad→via on the outer layer and vias
 * escaping to an inner layer. Pitch, drill, annular-ring and escape-channel
 * violations are reported instead of silently producing illegal geometry.
 */
export function generateBgaFanout(params: BgaFanoutParams): BgaFanoutResult {
  const rows = Math.max(1, Math.floor(finiteOr(params.rows, 4)));
  const cols = Math.max(1, Math.floor(finiteOr(params.cols, 4)));
  const pitch = Math.max(0.1, finiteOr(params.pitchMm, 0.8));
  const padD = Math.max(0.05, finiteOr(params.padDiameterMm, 0.4));
  const drill = Math.max(0.05, finiteOr(params.viaDrillMm, 0.2));
  const viaPad = Math.max(drill + 0.05, finiteOr(params.viaPadMm, 0.45));
  const channel = Math.max(0, finiteOr(params.escapeChannelMm, 0.2));
  const ox = finiteOr(params.originX ?? 0, 0);
  const oy = finiteOr(params.originY ?? 0, 0);
  const layers = params.layers ?? 4;
  const trace = Math.max(0.03, finiteOr(params.traceWidthMm ?? 0.1, 0.1));
  const clearance = Math.max(0.02, finiteOr(params.clearanceMm ?? 0.1, 0.1));
  const errors: string[] = [];

  if (pitch - padD < trace + 2 * clearance) {
    errors.push(`Pad pitch ${pitch} mm leaves ${round(pitch - padD, 3)} mm between pads; ${round(trace + 2 * clearance, 3)} mm needed for a ${trace} mm track.`);
  }
  if (viaPad - drill < 0.1) errors.push(`Via annular ring ${round(viaPad - drill, 3)} mm < 0.1 mm.`);
  if (drill >= viaPad) errors.push('Via drill must be smaller than via pad.');

  const dogboneOffset = pitch / Math.SQRT2;
  const requiredDogbone = padD / 2 + viaPad / 2 + clearance;
  const dogboneFits = dogboneOffset >= requiredDogbone - 1e-9 && channel >= trace + 2 * clearance - 1e-9;
  const escapeMode: BgaFanoutResult['escapeMode'] = dogboneFits ? 'dogbone' : 'via-in-pad';
  if (!dogboneFits) {
    errors.push(`Dogbone escape needs ${round(requiredDogbone, 3)} mm diagonal offset and ${round(trace + 2 * clearance, 3)} mm channel; pitch ${pitch} mm / channel ${channel} mm are tight → via-in-pad fallback.`);
  }

  const toLayer = layers === 2 ? 'B.Cu' : layers === 4 ? 'In1.Cu' : 'In2.Cu';
  const pads: BgaPad[] = [];
  const vias: BgaVia[] = [];
  const tracks: BgaTrack[] = [];
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const ref = `${String.fromCharCode(65 + row)}${col + 1}`;
      const x = ox + col * pitch;
      const y = oy + row * pitch;
      pads.push({ ref, row, col, x: round(x, 4), y: round(y, 4) });
      const sx = col === cx ? (col % 2 === 0 ? 1 : -1) : Math.sign(col - cx);
      const sy = row === cy ? (row % 2 === 0 ? 1 : -1) : Math.sign(row - cy);
      const vx = escapeMode === 'dogbone' ? x + sx * (pitch / 2) : x;
      const vy = escapeMode === 'dogbone' ? y + sy * (pitch / 2) : y;
      vias.push({
        ref: `V${ref}`,
        padRef: ref,
        x: round(vx, 4),
        y: round(vy, 4),
        drillMm: drill,
        padMm: viaPad,
        fromLayer: 'F.Cu',
        toLayer
      });
      tracks.push({
        padRef: ref,
        viaRef: `V${ref}`,
        x1: round(x, 4),
        y1: round(y, 4),
        x2: round(vx, 4),
        y2: round(vy, 4),
        layer: 'F.Cu',
        widthMm: trace
      });
    }
  }

  // Via-to-via and track-to-foreign-pad clearance audit.
  for (let i = 0; i < vias.length; i++) {
    const vi = vias[i];
    if (!vi) continue;
    for (let j = i + 1; j < vias.length; j++) {
      const vj = vias[j];
      if (!vj) continue;
      const d = Math.hypot(vi.x - vj.x, vi.y - vj.y);
      if (d < viaPad + clearance - 1e-6) {
        errors.push(`Vias ${vi.ref}/${vj.ref} are ${round(d, 3)} mm apart; ${round(viaPad + clearance, 3)} mm required.`);
        i = vias.length;
        break;
      }
    }
  }
  for (const t of tracks) {
    for (const p of pads) {
      if (p.ref === t.padRef) continue;
      const d = pointToSegmentDistance(p.x, p.y, { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }) - padD / 2;
      if (d < trace / 2 + clearance - 1e-6) {
        errors.push(`Track ${t.padRef}→${t.viaRef} comes within ${round(d, 3)} mm of pad ${p.ref}.`);
        break;
      }
    }
  }
  const pitchRows = Math.min(rows, cols);
  const capacity = pitchRows * Math.max(1e-6, pitch - padD);
  const utilization = capacity > 0 ? clamp(((trace + 2 * clearance) * pitchRows) / capacity, 0, 1) * 100 : 100;
  return {
    pads,
    vias,
    tracks,
    errors: Array.from(new Set(errors)),
    escapeMode,
    channelUtilizationPct: round(utilization, 1)
  };
}

// ---------------------------------------------------------------------------
// 2. Teardrop safety
// ---------------------------------------------------------------------------

export interface TeardropPad {
  x: number;
  y: number;
  r: number;
}

export interface TeardropRequest {
  track: Segment & { widthMm: number };
  pad: TeardropPad;
  nearbyPads?: TeardropPad[];
  nearbyTracks?: Segment[];
  copperClearanceMm?: number;
}

export interface TeardropResult {
  ok: boolean;
  polygon: Pt[] | null;
  minPadClearanceMm: number | null;
  reason?: string;
}

function polygonEdges(poly: readonly Pt[]): Segment[] {
  const segs: Segment[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return segs;
}

function polygonToCircleClearance(poly: readonly Pt[], pad: TeardropPad): number {
  let min = Number.POSITIVE_INFINITY;
  for (const e of polygonEdges(poly)) {
    min = Math.min(min, pointToSegmentDistance(pad.x, pad.y, e) - pad.r);
  }
  return min;
}

function polygonToSegmentClearance(poly: readonly Pt[], seg: Segment): number {
  let min = Number.POSITIVE_INFINITY;
  for (const e of polygonEdges(poly)) {
    min = Math.min(
      min,
      pointToSegmentDistance(e.x1, e.y1, seg),
      pointToSegmentDistance(e.x2, e.y2, seg),
      pointToSegmentDistance(seg.x1, seg.y1, e),
      pointToSegmentDistance(seg.x2, seg.y2, e)
    );
  }
  return min;
}

/**
 * Plan a teardrop between a track and a pad. The teardrop polygon is the
 * tangent triangle from the pad circle to a point along the track. It is
 * rejected when the track does not actually terminate at the pad, when the
 * taper would exceed the pad, or when the copper would violate clearance to a
 * neighbouring pad/track (short risk).
 */
export function planTeardrop(req: TeardropRequest): TeardropResult {
  const pad = { x: finiteOr(req.pad.x, 0), y: finiteOr(req.pad.y, 0), r: Math.max(0.02, finiteOr(req.pad.r, 0.2)) };
  const width = Math.max(0.02, finiteOr(req.track.widthMm, 0.2));
  const clearance = Math.max(0, finiteOr(req.copperClearanceMm ?? 0.15, 0.15));
  const ends = [
    { x: req.track.x1, y: req.track.y1 },
    { x: req.track.x2, y: req.track.y2 }
  ] as const;
  const nearest = ends
    .map((e) => ({ e, d: Math.hypot(e.x - pad.x, e.y - pad.y) }))
    .sort((a, b) => a.d - b.d)[0];
  if (!nearest) {
    return { ok: false, polygon: null, minPadClearanceMm: null, reason: 'Track has no endpoints.' };
  }
  const near = nearest;
  if (near.d > pad.r + width) {
    return { ok: false, polygon: null, minPadClearanceMm: null, reason: `Track does not terminate at pad (nearest end ${round(near.d, 3)} mm > ${round(pad.r + width, 3)} mm).` };
  }
  if (width > 2 * pad.r) {
    return { ok: false, polygon: null, minPadClearanceMm: null, reason: `Track width ${width} mm exceeds pad diameter ${round(2 * pad.r, 3)} mm.` };
  }
  const other = near.e === ends[0] ? ends[1] : ends[0];
  const dx = other.x - pad.x;
  const dy = other.y - pad.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return { ok: false, polygon: null, minPadClearanceMm: null, reason: 'Zero-length track.' };
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const taper = Math.max(0.2, width * 1.5);
  const anchorDist = pad.r + taper;
  const t1 = { x: round(pad.x + nx * pad.r, 4), y: round(pad.y + ny * pad.r, 4) };
  const t2 = { x: round(pad.x - nx * pad.r, 4), y: round(pad.y - ny * pad.r, 4) };
  const anchor = { x: round(pad.x + ux * anchorDist, 4), y: round(pad.y + uy * anchorDist, 4) };
  const polygon: Pt[] = [t1, anchor, t2];
  let minPad: number | null = null;
  for (const p of req.nearbyPads ?? []) {
    const c = polygonToCircleClearance(polygon, p);
    minPad = minPad === null ? c : Math.min(minPad, c);
    if (c < clearance - 1e-6) {
      return { ok: false, polygon, minPadClearanceMm: round(c, 4), reason: `Teardrop would come ${round(c, 3)} mm from pad (${p.x}, ${p.y}); ${clearance} mm clearance required (short risk).` };
    }
  }
  for (const s of req.nearbyTracks ?? []) {
    const c = polygonToSegmentClearance(polygon, s);
    if (c < clearance - 1e-6) {
      return { ok: false, polygon, minPadClearanceMm: minPad === null ? null : round(minPad, 4), reason: `Teardrop would come ${round(c, 3)} mm from a neighbouring track; ${clearance} mm required (short risk).` };
    }
  }
  return { ok: true, polygon, minPadClearanceMm: minPad === null ? null : round(minPad, 4) };
}
