/* 0284: one canonical PCB scene, rendered as 2D canvas SVG, Gerber/Excellon and a
 * 3D board model, plus an automated parity check proving all three agree.
 *
 * The gamepad editor's 2D canvas (PcbGamepadCanvas.tsx) and 3D view
 * (PcbPhotoAnd3DView.tsx) both draw from pcb-gamepad-data.ts; this module makes
 * that shared source explicit and verifies the fab outputs derived from it.
 */

import {
  GAMEPAD_BOARD_HEIGHT_MM,
  GAMEPAD_BOARD_WIDTH_MM,
  GAMEPAD_COMPONENTS,
  GAMEPAD_TRACES,
  GAMEPAD_VIAS
} from './pcb-gamepad-data.ts';
import { nearlyEqual } from './numeric.ts';
import { GerberLayerBuilder, parseGerberPreview } from './export-gerber.ts';
import type { GerberPreview } from './export-gerber.ts';
import { buildExcellonFile, parseExcellonFile } from './export-excellon.ts';
import { buildBoard3DModel, board3dBoundingBox, componentFootprint3d, estimateComponentHeightMm } from './export-3d.ts';
import type { Board3DModel, FootprintAabb2 } from './export-3d.ts';
import { rotatedBBox } from './pcb-geometry-polygon.ts';

export interface ParityPoint {
  xMm: number;
  yMm: number;
}

export interface SceneTrace {
  id: string;
  layer: 'top' | 'bottom';
  net: string;
  widthMm: number;
  points: ParityPoint[];
}

export interface SceneVia {
  id: string;
  xMm: number;
  yMm: number;
  outerMm: number;
  drillMm: number;
  net: string;
}

export interface SceneComponent {
  id: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  side: 'top' | 'bottom';
}

/** The single geometry description every PCB representation is rendered from. */
export interface PcbVisualScene {
  widthMm: number;
  heightMm: number;
  traces: SceneTrace[];
  vias: SceneVia[];
  components: SceneComponent[];
}

/** Canonical scene extracted from the gamepad PCB data used by the 2D and 3D views. */
export function gamepadVisualScene(): PcbVisualScene {
  return {
    widthMm: GAMEPAD_BOARD_WIDTH_MM,
    heightMm: GAMEPAD_BOARD_HEIGHT_MM,
    traces: GAMEPAD_TRACES.map((t) => ({
      id: t.id,
      layer: t.layer === 'BottomLayer' ? 'bottom' : 'top',
      net: t.net,
      widthMm: t.widthMm,
      points: t.points.map(([x, y]) => ({ xMm: x, yMm: y }))
    })),
    vias: GAMEPAD_VIAS.map((v) => ({ id: v.id, xMm: v.xMm, yMm: v.yMm, outerMm: v.outerMm, drillMm: v.drillMm, net: v.net })),
    components: GAMEPAD_COMPONENTS.map((c) => ({
      id: c.id,
      xMm: c.xMm,
      yMm: c.yMm,
      widthMm: c.widthMm,
      heightMm: c.heightMm,
      rotationDeg: c.rotationDeg,
      side: c.layer === 'BottomLayer' ? 'bottom' : 'top'
    }))
  };
}

export interface SceneSegment {
  id: string;
  layer: 'top' | 'bottom';
  net: string;
  widthMm: number;
  from: ParityPoint;
  to: ParityPoint;
}

/** Flatten trace polylines into the stroked segments a renderer actually draws. */
export function sceneSegments(scene: PcbVisualScene): SceneSegment[] {
  const out: SceneSegment[] = [];
  for (const trace of scene.traces) {
    for (let i = 1; i < trace.points.length; i++) {
      const from = trace.points[i - 1];
      const to = trace.points[i];
      if (!from || !to) continue;
      if (nearlyEqual(from.xMm, to.xMm) && nearlyEqual(from.yMm, to.yMm)) continue;
      out.push({ id: trace.id, layer: trace.layer, net: trace.net, widthMm: trace.widthMm, from, to });
    }
  }
  return out;
}

/** Axis-aligned footprint of a 2D canvas component (rotation about its centre). */
export function componentFootprint2d(c: SceneComponent): FootprintAabb2 {
  const corners = [
    { x: c.xMm - c.widthMm / 2, y: c.yMm - c.heightMm / 2 },
    { x: c.xMm + c.widthMm / 2, y: c.yMm - c.heightMm / 2 },
    { x: c.xMm + c.widthMm / 2, y: c.yMm + c.heightMm / 2 },
    { x: c.xMm - c.widthMm / 2, y: c.yMm + c.heightMm / 2 }
  ];
  const box = rotatedBBox(corners, c.rotationDeg, { x: c.xMm, y: c.yMm });
  return box ?? { minX: c.xMm, minY: c.yMm, maxX: c.xMm, maxY: c.yMm };
}

/* ------------------------------------------------------------------ */
/* 2D canvas adapter                                                   */
/* ------------------------------------------------------------------ */

function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** SVG markup with the same trace paths, via circles and footprint transforms the 2D canvas uses. */
export function renderScene2dSvg(scene: PcbVisualScene): string {
  const traces = scene.traces.map((t) => {
    const d = t.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.xMm} ${p.yMm}`).join(' ');
    return `<path data-pcb-trace="${xmlEscape(t.id)}" data-net="${xmlEscape(t.net)}" data-layer="${t.layer}" d="${d}" fill="none" stroke-width="${t.widthMm}"/>`;
  });
  const vias = scene.vias.map((v) => `<circle data-pcb-via="${xmlEscape(v.id)}" data-net="${xmlEscape(v.net)}" cx="${v.xMm}" cy="${v.yMm}" r="${v.outerMm / 2}"/>`);
  const components = scene.components.map((c) =>
    `<g data-pcb-part="${xmlEscape(c.id)}" transform="translate(${c.xMm}, ${c.yMm}) rotate(${c.rotationDeg})">` +
    `<rect x="${-c.widthMm / 2}" y="${-c.heightMm / 2}" width="${c.widthMm}" height="${c.heightMm}"/></g>`
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.widthMm} ${scene.heightMm}">${traces.join('')}${vias.join('')}${components.join('')}</svg>`;
}

/* ------------------------------------------------------------------ */
/* Gerber / Excellon adapter                                          */
/* ------------------------------------------------------------------ */

export interface SceneGerberOutput {
  topCopper: string;
  bottomCopper: string;
  outline: string;
  drill: string;
}

/** Emit fab layers from the same scene the canvas draws. */
export function buildSceneGerber(scene: PcbVisualScene): SceneGerberOutput {
  const top = new GerberLayerBuilder({ title: 'Top Copper', fileFunction: 'Copper,L1,Top' });
  const bottom = new GerberLayerBuilder({ title: 'Bottom Copper', fileFunction: 'Copper,L2,Bot' });
  for (const seg of sceneSegments(scene)) {
    const builder = seg.layer === 'top' ? top : bottom;
    builder.drawLine(
      { xMm: seg.from.xMm, yMm: seg.from.yMm },
      { xMm: seg.to.xMm, yMm: seg.to.yMm },
      { kind: 'circle', diameterMm: seg.widthMm },
      { object: [`C,${seg.id}`, `N,${seg.net}`] }
    );
  }
  for (const via of scene.vias) {
    top.flash({ xMm: via.xMm, yMm: via.yMm }, { kind: 'circle', diameterMm: via.outerMm }, { object: [`C,${via.id}`, `N,${via.net}`, 'P,VIA'] });
  }
  const outline = new GerberLayerBuilder({ title: 'Board Outline', fileFunction: 'Profile,NP' });
  outline.region([
    { xMm: 0, yMm: 0 },
    { xMm: scene.widthMm, yMm: 0 },
    { xMm: scene.widthMm, yMm: scene.heightMm },
    { xMm: 0, yMm: scene.heightMm }
  ]);
  const drill = buildExcellonFile({
    plated: true,
    holes: scene.vias.map((v) => ({ xMm: v.xMm, yMm: v.yMm, diameterMm: v.drillMm })),
    comments: ['via drills from canonical PCB scene']
  }).content;
  return { topCopper: top.finish(), bottomCopper: bottom.finish(), outline: outline.finish(), drill };
}

export interface ParsedSceneGerber {
  segments: SceneSegment[];
  vias: Array<{ id: string; xMm: number; yMm: number; outerMm: number; net: string }>;
  drills: Array<{ xMm: number; yMm: number; diameterMm: number }>;
  outlineBBox: FootprintAabb2 | null;
  errors: string[];
}

function objectAttributes(attrs: readonly string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const attr of attrs) {
    const m = /^%TO\.([^,]+),(.*)\*%$/.exec(attr);
    if (m && m[1] !== undefined && m[2] !== undefined) map.set(m[1], m[2]);
  }
  return map;
}

function apertureDiameter(preview: GerberPreview, code: number | undefined): number | null {
  if (code === undefined) return null;
  const shape = preview.apertures.get(code);
  return shape?.kind === 'circle' ? shape.diameterMm : null;
}

function parseCopperPreview(preview: GerberPreview, layer: 'top' | 'bottom'): { segments: SceneSegment[]; vias: ParsedSceneGerber['vias']; errors: string[] } {
  const segments: SceneSegment[] = [];
  const vias: ParsedSceneGerber['vias'] = [];
  const errors: string[] = preview.errors.map((e) => `${layer}: ${e}`);
  for (const prim of preview.primitives) {
    const attrs = objectAttributes(prim.attributes);
    const id = attrs.get('C');
    const net = attrs.get('N') ?? '';
    if (prim.kind === 'line' && prim.from && prim.to) {
      const widthMm = apertureDiameter(preview, prim.aperture);
      if (id === undefined || widthMm === null) {
        errors.push(`${layer}: line without id/aperture metadata.`);
        continue;
      }
      segments.push({ id, layer, net, widthMm, from: { xMm: prim.from.xMm, yMm: prim.from.yMm }, to: { xMm: prim.to.xMm, yMm: prim.to.yMm } });
    } else if (prim.kind === 'flash' && prim.from) {
      const outerMm = apertureDiameter(preview, prim.aperture);
      if (id === undefined || outerMm === null) {
        errors.push(`${layer}: flash without id/aperture metadata.`);
        continue;
      }
      vias.push({ id, xMm: prim.from.xMm, yMm: prim.from.yMm, outerMm, net });
    }
  }
  return { segments, vias, errors };
}

/** Parse fab output back into canonical geometry for comparison. */
export function parseSceneGerber(gerber: SceneGerberOutput): ParsedSceneGerber {
  const topPreview = parseGerberPreview(gerber.topCopper);
  const bottomPreview = parseGerberPreview(gerber.bottomCopper);
  const top = parseCopperPreview(topPreview, 'top');
  const bottom = parseCopperPreview(bottomPreview, 'bottom');
  const errors: string[] = [...top.errors, ...bottom.errors];
  const outlinePreview = parseGerberPreview(gerber.outline);
  errors.push(...outlinePreview.errors.map((e) => `outline: ${e}`));
  let outlineBBox: FootprintAabb2 | null = null;
  for (const prim of outlinePreview.primitives) {
    if (prim.kind !== 'region' || !prim.points?.length) continue;
    const box = { minX: Number.POSITIVE_INFINITY, minY: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY };
    for (const p of prim.points) {
      box.minX = Math.min(box.minX, p.xMm);
      box.minY = Math.min(box.minY, p.yMm);
      box.maxX = Math.max(box.maxX, p.xMm);
      box.maxY = Math.max(box.maxY, p.yMm);
    }
    outlineBBox = box;
  }
  const parsedDrill = parseExcellonFile(gerber.drill);
  errors.push(...parsedDrill.errors.map((e) => `drill: ${e}`));
  return {
    segments: [...top.segments, ...bottom.segments],
    vias: top.vias,
    drills: parsedDrill.holes.map((h) => ({ xMm: h.xMm, yMm: h.yMm, diameterMm: h.diameterMm })),
    outlineBBox,
    errors
  };
}

/* ------------------------------------------------------------------ */
/* Parity comparator                                                  */
/* ------------------------------------------------------------------ */

export interface ParityCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface ParityReport {
  ok: boolean;
  checks: ParityCheck[];
  mismatches: string[];
}

export interface SceneRepresentations {
  svg2d: string;
  gerber: SceneGerberOutput;
  model3d: Board3DModel;
}

/** Build all three representations from one scene. */
export function buildSceneRepresentations(scene: PcbVisualScene): SceneRepresentations {
  const model3d = buildBoard3DModel({
    widthMm: scene.widthMm,
    heightMm: scene.heightMm,
    thicknessMm: 1.6,
    components: scene.components.map((c) => ({
      ref: c.id,
      xMm: c.xMm,
      yMm: c.yMm,
      widthMm: c.widthMm,
      depthMm: c.heightMm,
      heightMm: estimateComponentHeightMm(c.id),
      rotationDeg: c.rotationDeg,
      side: c.side
    }))
  });
  return { svg2d: renderScene2dSvg(scene), gerber: buildSceneGerber(scene), model3d };
}

const q6 = (v: number): number => Math.round(v * 1e6) / 1e6;

function segmentKey(s: SceneSegment): string {
  return `${s.layer}|${s.id}|${s.net}|${q6(s.widthMm)}|${q6(s.from.xMm)},${q6(s.from.yMm)}->${q6(s.to.xMm)},${q6(s.to.yMm)}`;
}

function viaKey(v: { id: string; xMm: number; yMm: number; outerMm: number }): string {
  return `${v.id}|${q6(v.xMm)}|${q6(v.yMm)}|${q6(v.outerMm)}`;
}

function drillKey(d: { xMm: number; yMm: number; diameterMm: number }): string {
  return `${d.xMm.toFixed(3)}|${d.yMm.toFixed(3)}|${d.diameterMm.toFixed(3)}`;
}

function multisetDiff(expected: string[], actual: string[]): string {
  const remaining = new Map<string, number>();
  for (const e of expected) remaining.set(e, (remaining.get(e) ?? 0) + 1);
  const extra: string[] = [];
  for (const a of actual) {
    const n = remaining.get(a) ?? 0;
    if (n === 0) extra.push(a);
    else remaining.set(a, n - 1);
  }
  const missing = [...remaining.entries()].filter(([, n]) => n > 0).map(([k, n]) => `${k} ×${n}`);
  return `missing [${missing.join(', ')}] extra [${extra.join(', ')}]`;
}

function sameBox(a: FootprintAabb2, b: FootprintAabb2, tol = 1e-6): boolean {
  return Math.abs(a.minX - b.minX) <= tol && Math.abs(a.minY - b.minY) <= tol &&
    Math.abs(a.maxX - b.maxX) <= tol && Math.abs(a.maxY - b.maxY) <= tol;
}

/**
 * Verify exact visual parity: every trace segment, via and drill in the scene must
 * appear in the Gerber/Excellon output, the board extents must match the outline
 * region and the 3D slab, and every component's 3D footprint must equal its 2D
 * rotated footprint.
 */
export function verifySceneParity(
  scene: PcbVisualScene,
  representations: SceneRepresentations = buildSceneRepresentations(scene)
): ParityReport {
  const checks: ParityCheck[] = [];
  const mismatches: string[] = [];
  const add = (name: string, ok: boolean, detail = ''): void => {
    checks.push({ name, ok, detail });
    if (!ok) mismatches.push(`${name}: ${detail}`);
  };

  const parsed = parseSceneGerber(representations.gerber);
  add('gerber-parse', parsed.errors.length === 0, parsed.errors.join(' '));

  const expectedSegments = sceneSegments(scene).map(segmentKey).sort();
  const actualSegments = parsed.segments.map(segmentKey).sort();
  add(
    'gerber-copper-segments',
    expectedSegments.length === actualSegments.length && expectedSegments.every((k, i) => k === actualSegments[i]),
    `${expectedSegments.length} expected / ${actualSegments.length} parsed. ${multisetDiff(expectedSegments, actualSegments)}`
  );

  const expectedVias = scene.vias.map(viaKey).sort();
  const actualVias = parsed.vias.map(viaKey).sort();
  add(
    'gerber-via-flashes',
    expectedVias.length === actualVias.length && expectedVias.every((k, i) => k === actualVias[i]),
    `${expectedVias.length} expected / ${actualVias.length} parsed. ${multisetDiff(expectedVias, actualVias)}`
  );

  const expectedDrills = scene.vias.map((v) => drillKey({ xMm: v.xMm, yMm: v.yMm, diameterMm: v.drillMm })).sort();
  const actualDrills = parsed.drills.map(drillKey).sort();
  add(
    'excellon-via-drills',
    expectedDrills.length === actualDrills.length && expectedDrills.every((k, i) => k === actualDrills[i]),
    `${expectedDrills.length} expected / ${actualDrills.length} parsed. ${multisetDiff(expectedDrills, actualDrills)}`
  );

  const boardBox: FootprintAabb2 = { minX: 0, minY: 0, maxX: scene.widthMm, maxY: scene.heightMm };
  add('gerber-outline-extents', parsed.outlineBBox !== null && sameBox(parsed.outlineBBox, boardBox), parsed.outlineBBox ? JSON.stringify(parsed.outlineBBox) : 'no outline region');

  const slabBox = board3dBoundingBox(buildBoard3DModel({ widthMm: scene.widthMm, heightMm: scene.heightMm }));
  const slab2d: FootprintAabb2 = { minX: slabBox.min.x, minY: slabBox.min.y, maxX: slabBox.max.x, maxY: slabBox.max.y };
  add('3d-board-extents', sameBox(slab2d, boardBox), `${JSON.stringify(slab2d)} vs ${JSON.stringify(boardBox)}`);

  const modelByRef = new Map(representations.model3d.components.map((c) => [c.ref.toUpperCase(), c]));
  const componentDiffs: string[] = [];
  if (representations.model3d.components.length !== scene.components.length) {
    componentDiffs.push(`component count ${representations.model3d.components.length} != ${scene.components.length}`);
  }
  for (const c of scene.components) {
    const modelComp = modelByRef.get(c.id.toUpperCase());
    if (!modelComp) {
      componentDiffs.push(`${c.id} missing from 3D model`);
      continue;
    }
    const box2d = componentFootprint2d(c);
    const box3d = componentFootprint3d(modelComp, representations.model3d);
    if (!sameBox(box2d, box3d, 1e-9)) componentDiffs.push(`${c.id} 2D ${JSON.stringify(box2d)} != 3D ${JSON.stringify(box3d)}`);
  }
  add('3d-component-footprints', componentDiffs.length === 0, componentDiffs.join('; '));

  const svg = representations.svg2d;
  const traceCount = (svg.match(/data-pcb-trace=/g) ?? []).length;
  const viaCount = (svg.match(/data-pcb-via=/g) ?? []).length;
  const partCount = (svg.match(/data-pcb-part=/g) ?? []).length;
  add(
    '2d-canvas-primitives',
    traceCount === scene.traces.length && viaCount === scene.vias.length && partCount === scene.components.length,
    `traces ${traceCount}/${scene.traces.length}, vias ${viaCount}/${scene.vias.length}, parts ${partCount}/${scene.components.length}`
  );
  const missing2d: string[] = [];
  for (const trace of scene.traces) {
    const path = trace.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.xMm} ${p.yMm}`).join(' ');
    if (!svg.includes(`d="${path}"`)) missing2d.push(`trace ${trace.id}`);
  }
  for (const via of scene.vias) {
    if (!svg.includes(`data-pcb-via="${xmlEscape(via.id)}"`) || !svg.includes(`cx="${via.xMm}" cy="${via.yMm}"`)) missing2d.push(`via ${via.id}`);
  }
  for (const part of scene.components) {
    if (!svg.includes(`transform="translate(${part.xMm}, ${part.yMm}) rotate(${part.rotationDeg})"`)) missing2d.push(`part ${part.id}`);
  }
  add('2d-canvas-coordinates', missing2d.length === 0, missing2d.join(', '));

  return { ok: mismatches.length === 0, checks, mismatches };
}
