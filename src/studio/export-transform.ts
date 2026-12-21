/* Shared manufacturing-export coordinate transform (0405).
 * Every Gerber/Excellon/IPC-D-356 emitter in domain 9 routes coordinates through this
 * module so copper, mask, paste, silk, outline and drill files agree on origin,
 * mirroring and rotation. Order of operations: translate to origin → mirror → rotate.
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface ExportPoint {
  xMm: number;
  yMm: number;
}

export interface ExportTransform {
  /** Origin offset subtracted from every coordinate (mm). */
  originXMm?: number;
  originYMm?: number;
  /** Mirror across the Y axis (X → -X) after translation. */
  mirrorX?: boolean;
  /** Mirror across the X axis (Y → -Y) after translation. */
  mirrorY?: boolean;
  /** Counter-clockwise rotation about the origin in degrees. */
  rotationDeg?: number;
}

export interface ResolvedExportTransform {
  originXMm: number;
  originYMm: number;
  mirrorX: boolean;
  mirrorY: boolean;
  rotationDeg: number;
}

const EPS = 1e-9;

function finiteOrZero(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Fill defaults and normalize rotation into [0, 360). */
export function resolveExportTransform(t: ExportTransform = {}): ResolvedExportTransform {
  const rotationDeg = ((finiteOrZero(t.rotationDeg) % 360) + 360) % 360;
  return {
    originXMm: finiteOrZero(t.originXMm),
    originYMm: finiteOrZero(t.originYMm),
    mirrorX: t.mirrorX === true,
    mirrorY: t.mirrorY === true,
    rotationDeg
  };
}

/** Apply a transform to a single millimeter coordinate. */
export function applyExportTransform(p: ExportPoint, t: ExportTransform = {}): ExportPoint {
  const r = resolveExportTransform(t);
  let x = p.xMm - r.originXMm;
  let y = p.yMm - r.originYMm;
  if (r.mirrorX) x = -x;
  if (r.mirrorY) y = -y;
  if (r.rotationDeg !== 0) {
    const rad = (r.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    x = rx;
    y = ry;
  }
  return { xMm: x, yMm: y };
}

/** Apply a transform to a polyline, dropping consecutive duplicate points. */
export function transformPolyline(points: readonly ExportPoint[], t: ExportTransform = {}): ExportPoint[] {
  const out: ExportPoint[] = [];
  for (const p of points) {
    const q = applyExportTransform(p, t);
    const last = out[out.length - 1];
    if (!last || Math.abs(last.xMm - q.xMm) > EPS || Math.abs(last.yMm - q.yMm) > EPS) out.push(q);
  }
  return out;
}

/** Deterministic one-line description used in file headers and manifests. */
export function describeExportTransform(t: ExportTransform = {}): string {
  const r = resolveExportTransform(t);
  return `origin=(${r.originXMm.toFixed(3)},${r.originYMm.toFixed(3)})mm mirror=${r.mirrorX ? '-X' : ''}${r.mirrorY ? '-Y' : ''}${r.mirrorX || r.mirrorY ? '' : 'none'} rot=${r.rotationDeg.toFixed(1)}deg`;
}

/**
 * Compare the transforms used by two exported files (0405). Returns human-readable
 * errors when origin, mirroring or rotation disagree beyond a 1 µm tolerance.
 */
export function compareExportTransforms(a: ExportTransform = {}, b: ExportTransform = {}): string[] {
  const ra = resolveExportTransform(a);
  const rb = resolveExportTransform(b);
  const errors: string[] = [];
  if (Math.abs(ra.originXMm - rb.originXMm) > 1e-3 || Math.abs(ra.originYMm - rb.originYMm) > 1e-3) {
    errors.push(`Origin mismatch: (${ra.originXMm},${ra.originYMm}) vs (${rb.originXMm},${rb.originYMm}) mm.`);
  }
  if (ra.mirrorX !== rb.mirrorX || ra.mirrorY !== rb.mirrorY) {
    errors.push(`Mirroring mismatch: ${ra.mirrorX ? '-X' : ''}${ra.mirrorY ? '-Y' : ''} vs ${rb.mirrorX ? '-X' : ''}${rb.mirrorY ? '-Y' : ''}.`);
  }
  if (Math.abs(ra.rotationDeg - rb.rotationDeg) > 1e-6) {
    errors.push(`Rotation mismatch: ${ra.rotationDeg}° vs ${rb.rotationDeg}°.`);
  }
  return errors;
}

/**
 * Records the transform used by every file in one export package and verifies that
 * copper, mask, paste, silk, outline, drill and IPC files all agree (0405).
 */
export class ExportTransformRegistry {
  private readonly files = new Map<string, ExportTransform>();

  record(fileName: string, transform: ExportTransform = {}): void {
    const name = String(fileName ?? '').trim();
    if (!name) throw new Error('Transform registry needs a file name.');
    this.files.set(name, transform);
  }

  get(fileName: string): ExportTransform | undefined {
    return this.files.get(fileName);
  }

  list(): Array<{ file: string; transform: ExportTransform }> {
    return [...this.files.entries()].map(([file, transform]) => ({ file, transform })).sort((a, b) => a.file.localeCompare(b.file));
  }

  validate(): { ok: boolean; errors: string[] } {
    const entries = this.list();
    const errors: string[] = [];
    if (entries.length < 2) return { ok: true, errors };
    const reference = entries[0];
    if (!reference) return { ok: true, errors };
    for (const entry of entries.slice(1)) {
      for (const error of compareExportTransforms(reference.transform, entry.transform)) {
        errors.push(`${reference.file} vs ${entry.file}: ${error}`);
      }
    }
    return { ok: errors.length === 0, errors };
  }
}
