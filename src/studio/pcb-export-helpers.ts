/* PCB board outline, via stitching, 45° miter, teardrop, serpentine & silkscreen helpers (strict TS, zero deps). */

interface Vec2 {
  x: number;
  y: number;
}

interface BoardOutline {
  kind: 'rect' | 'rounded' | 'circle' | 'polygon';
  widthMm: number;
  heightMm: number;
  cornerRadiusMm?: number;
  vertices: Vec2[];
  cutouts: Array<{ xMm: number; yMm: number; wMm: number; hMm: number }>;
}

/** Create a millimeter-accurate rectangular board outline. */
export function createRectBoardOutline(widthMm: number, heightMm: number): BoardOutline {
  const w = Math.max(1, widthMm);
  const h = Math.max(1, heightMm);
  return {
    kind: 'rect',
    widthMm: w,
    heightMm: h,
    vertices: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }],
    cutouts: []
  };
}

/** Create a rounded-rectangle board outline polygon (mm). */
export function buildRoundedRectOutline(widthMm: number, heightMm: number, radiusMm = 2, segs = 4): BoardOutline {
  const r = Math.max(0, Math.min(radiusMm, widthMm / 2, heightMm / 2));
  const corners: Array<{ cx: number; cy: number; a0: number }> = [
    { cx: widthMm - r, cy: r, a0: -Math.PI / 2 },
    { cx: widthMm - r, cy: heightMm - r, a0: 0 },
    { cx: r, cy: heightMm - r, a0: Math.PI / 2 },
    { cx: r, cy: r, a0: Math.PI }
  ];
  const vertices: Vec2[] = [];
  for (const c of corners) {
    for (let i = 0; i <= segs; i++) {
      const a = c.a0 + (Math.PI / 2) * (i / segs);
      vertices.push({
        x: Math.round((c.cx + Math.cos(a) * r) * 1000) / 1000,
        y: Math.round((c.cy + Math.sin(a) * r) * 1000) / 1000
      });
    }
  }
  return { kind: 'rounded', widthMm, heightMm, cornerRadiusMm: r, vertices, cutouts: [] };
}

/** Create a circular board outline polygon (mm). */
export function buildCircularOutline(diameterMm: number, segments = 32): BoardOutline {
  const r = Math.max(1, diameterMm) / 2;
  const n = Math.max(8, Math.floor(segments));
  const vertices: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    vertices.push({
      x: Math.round((r + Math.cos(a) * r) * 1000) / 1000,
      y: Math.round((r + Math.sin(a) * r) * 1000) / 1000
    });
  }
  return { kind: 'circle', widthMm: diameterMm, heightMm: diameterMm, vertices, cutouts: [] };
}

/** Add an internal rectangular cutout / milling slot to a board outline. */
export function addBoardCutout(outline: BoardOutline, xMm: number, yMm: number, wMm: number, hMm: number): BoardOutline {
  return { ...outline, cutouts: [...outline.cutouts, { xMm, yMm, wMm, hMm }] };
}

/** Generate perimeter ground-plane stitching via coordinates (mm). */
export function generateViaStitchingGrid(boardW: number, boardH: number, insetMm = 1.5, pitchMm = 4.0): Vec2[] {
  const pts: Vec2[] = [];
  const x0 = insetMm;
  const x1 = boardW - insetMm;
  const y0 = insetMm;
  const y1 = boardH - insetMm;
  const step = Math.max(0.5, pitchMm);
  for (let x = x0; x <= x1 + 1e-6; x += step) {
    pts.push({ x: Math.round(x * 100) / 100, y: Math.round(y0 * 100) / 100 });
    pts.push({ x: Math.round(x * 100) / 100, y: Math.round(y1 * 100) / 100 });
  }
  for (let y = y0 + step; y < y1 - 1e-6; y += step) {
    pts.push({ x: Math.round(x0 * 100) / 100, y: Math.round(y * 100) / 100 });
    pts.push({ x: Math.round(x1 * 100) / 100, y: Math.round(y * 100) / 100 });
  }
  return pts;
}

/** Route an orthogonal pair `(a -> b)` with a clean 45° mitered chamfer bend. */
export function miterBend45(a: Vec2, b: Vec2): Vec2[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const m = Math.min(Math.abs(dx), Math.abs(dy));
  const mid: Vec2 = {
    x: a.x + Math.sign(dx) * m,
    y: a.y + Math.sign(dy) * m
  };
  return [a, mid, b];
}

/** Compute a simple teardrop polygon flaring a trace smoothly into a circular pad. */
export function computeTeardropPolygon(padCenter: Vec2, padRadius: number, traceDirRad: number, traceWidth: number): Vec2[] {
  const len = padRadius * 1.6;
  const perp = traceDirRad + Math.PI / 2;
  const halfW = traceWidth / 2;
  const tip: Vec2 = { x: padCenter.x + Math.cos(traceDirRad) * len, y: padCenter.y + Math.sin(traceDirRad) * len };
  const s = padRadius * 0.85;
  return [
    { x: Math.round((padCenter.x + Math.cos(perp) * s) * 1000) / 1000, y: Math.round((padCenter.y + Math.sin(perp) * s) * 1000) / 1000 },
    { x: Math.round((tip.x + Math.cos(perp) * halfW) * 1000) / 1000, y: Math.round((tip.y + Math.sin(perp) * halfW) * 1000) / 1000 },
    { x: Math.round((tip.x - Math.cos(perp) * halfW) * 1000) / 1000, y: Math.round((tip.y - Math.sin(perp) * halfW) * 1000) / 1000 },
    { x: Math.round((padCenter.x - Math.cos(perp) * s) * 1000) / 1000, y: Math.round((padCenter.y - Math.sin(perp) * s) * 1000) / 1000 }
  ];
}

/** Generate a horizontal serpentine length-matching meander path (mm). */
export function generateSerpentineMeander(
  startX: number,
  y: number,
  lengthMm: number,
  amplitudeMm = 1.5,
  pitchMm = 1.2
): Vec2[] {
  const pts: Vec2[] = [];
  const halfPitch = Math.max(0.2, pitchMm / 2);
  let x = startX;
  let up = true;
  pts.push({ x, y });
  while (x + halfPitch <= startX + lengthMm + 1e-6) {
    const dy = up ? -amplitudeMm : amplitudeMm;
    pts.push({ x: Math.round(x * 100) / 100, y: Math.round((y + dy) * 100) / 100 });
    x += halfPitch;
    pts.push({ x: Math.round(x * 100) / 100, y: Math.round((y + dy) * 100) / 100 });
    up = !up;
  }
  pts.push({ x: Math.round((startX + lengthMm) * 100) / 100, y });
  return pts;
}

/** Generate 4 orthogonal thermal-relief spoke line segments connecting a pad to a copper pour. */
export function generateThermalReliefSpokes(
  center: Vec2,
  innerR: number,
  outerR: number,
  spokeWidthMm = 0.35
): Array<{ a: Vec2; b: Vec2; widthMm: number }> {
  const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  return angles.map((a) => ({
    a: { x: Math.round((center.x + Math.cos(a) * innerR) * 1000) / 1000, y: Math.round((center.y + Math.sin(a) * innerR) * 1000) / 1000 },
    b: { x: Math.round((center.x + Math.cos(a) * outerR) * 1000) / 1000, y: Math.round((center.y + Math.sin(a) * outerR) * 1000) / 1000 },
    widthMm: spokeWidthMm
  }));
}

/** Compute a clean silkscreen refdes position placed outside the footprint pad bounding box. */
export function autoPlaceRefdesLabel(box: { x: number; y: number; w: number; h: number }, marginMm = 1.2): Vec2 {
  return {
    x: Math.round((box.x + box.w / 2) * 100) / 100,
    y: Math.round((box.y - marginMm) * 100) / 100
  };
}

/** Count remaining unrouted ratsnest airwires grouped by net name. */
export function countRatsnestAirwires(airwires: Array<{ net: string }>): { total: number; byNet: Record<string, number> } {
  const byNet: Record<string, number> = {};
  for (const w of airwires) byNet[w.net] = (byNet[w.net] ?? 0) + 1;
  return { total: airwires.length, byNet };
}

/** Validate geometric invariants of a PCB board outline before Gerber/Excellon export. */
export function validateBoardOutline(outline: BoardOutline): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Number.isFinite(outline.widthMm) || outline.widthMm <= 0) errors.push('Board width must be a positive finite number.');
  if (!Number.isFinite(outline.heightMm) || outline.heightMm <= 0) errors.push('Board height must be a positive finite number.');
  if (!Array.isArray(outline.vertices) || outline.vertices.length < 3) {
    errors.push('Board outline requires at least 3 vertices.');
    return { valid: false, errors };
  }
  let area2 = 0;
  for (let i = 0; i < outline.vertices.length; i++) {
    const a = outline.vertices[i];
    const b = outline.vertices[(i + 1) % outline.vertices.length];
    if (!a || !b) continue;
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) {
      errors.push(`Vertex ${i} contains non-finite coordinates.`);
      continue;
    }
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) < 1e-4) {
    errors.push('Board outline has zero or degenerate enclosed area.');
  }
  for (let i = 0; i < outline.cutouts.length; i++) {
    const c = outline.cutouts[i];
    if (!c) continue;
    if (!Number.isFinite(c.xMm) || !Number.isFinite(c.yMm) || !Number.isFinite(c.wMm) || !Number.isFinite(c.hMm) || c.wMm <= 0 || c.hMm <= 0) {
      errors.push(`Cutout ${i} has invalid dimensions.`);
    }
  }
  return { valid: errors.length === 0, errors };
}
