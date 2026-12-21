/* Stripboard/perfboard generators, ribbon/twisted-pair geometry, locking, grouping & LED palette (strict TS, zero deps). */

interface CopperStrip {
  row: number;
  xStartMm: number;
  xEndMm: number;
  yMm: number;
}

/** Generate Veroboard / stripboard horizontal copper strip coordinates (mm). */
export function generateStripboardTracks(rows: number, cols: number, pitchMm = 2.54): CopperStrip[] {
  const r = Math.max(1, Math.floor(rows));
  const c = Math.max(1, Math.floor(cols));
  return Array.from({ length: r }, (_, row) => ({
    row,
    xStartMm: 0,
    xEndMm: Math.round((c - 1) * pitchMm * 100) / 100,
    yMm: Math.round(row * pitchMm * 100) / 100
  }));
}

/** Generate isolated perfboard / protoboard solderable pad coordinates (mm). */
export function generatePerfboardPads(rows: number, cols: number, pitchMm = 2.54): Array<{ row: number; col: number; xMm: number; yMm: number }> {
  const pads: Array<{ row: number; col: number; xMm: number; yMm: number }> = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      pads.push({
        row,
        col,
        xMm: Math.round(col * pitchMm * 100) / 100,
        yMm: Math.round(row * pitchMm * 100) / 100
      });
    }
  }
  return pads;
}

/** Track intentional copper-strip cut locations `(row, col)` on a stripboard. */
export class StripboardTrackCuts {
  private cuts = new Set<string>();

  toggle(row: number, col: number): boolean {
    const k = `${row},${col}`;
    if (this.cuts.has(k)) {
      this.cuts.delete(k);
      return false;
    }
    this.cuts.add(k);
    return true;
  }

  isCut(row: number, col: number): boolean {
    return this.cuts.has(`${row},${col}`);
  }

  list(): Array<{ row: number; col: number }> {
    return Array.from(this.cuts).map((k) => {
      const [row = 0, col = 0] = k.split(',').map(Number);
      return { row, col };
    });
  }
}

/** Return draw order for parts vs wires based on z-order toggle. */
export function getWireLayerOrder(wiresOnTop: boolean): ['parts', 'wires'] | ['wires', 'parts'] {
  return wiresOnTop ? ['parts', 'wires'] : ['wires', 'parts'];
}

/** Compute parallel perpendicular offsets for a bundled ribbon cable of `lanes` conductors. */
export function buildRibbonCableOffsets(lanes: number, spacingPx = 3): number[] {
  const n = Math.max(1, Math.floor(lanes));
  const mid = (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => Math.round((i - mid) * spacingPx * 100) / 100);
}

/** Generate paired sinusoidal SVG path strings representing a twisted differential pair. */
export function twistedPairPaths(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amplitude = 3,
  twists = 6,
  samples = 32
): { wireA: string; wireB: string } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const aPts: string[] = [];
  const bPts: string[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const bx = x1 + dx * t;
    const by = y1 + dy * t;
    const off = Math.sin(t * twists * Math.PI * 2) * amplitude;
    const cmd = i === 0 ? 'M' : 'L';
    aPts.push(`${cmd} ${(bx + nx * off).toFixed(2)} ${(by + ny * off).toFixed(2)}`);
    bPts.push(`${cmd} ${(bx - nx * off).toFixed(2)} ${(by - ny * off).toFixed(2)}`);
  }
  return { wireA: aPts.join(' '), wireB: bPts.join(' ') };
}

/** Track locked component IDs to prevent accidental dragging. */
export class ComponentLockRegistry {
  private locked = new Set<string>();

  lock(id: string): void {
    this.locked.add(id);
  }

  unlock(id: string): void {
    this.locked.delete(id);
  }

  isLocked(id: string): boolean {
    return this.locked.has(id);
  }

  toggle(id: string): boolean {
    if (this.locked.has(id)) {
      this.locked.delete(id);
      return false;
    }
    this.locked.add(id);
    return true;
  }
}

/** Group and ungroup sub-circuit component IDs as reusable logical modules. */
export class ComponentGroupRegistry {
  private groups = new Map<string, Set<string>>();

  createGroup(groupId: string, memberIds: string[]): void {
    this.groups.set(groupId, new Set(memberIds));
  }

  ungroup(groupId: string): void {
    this.groups.delete(groupId);
  }

  membersOf(groupId: string): string[] {
    return Array.from(this.groups.get(groupId) ?? []);
  }

  groupOf(memberId: string): string | null {
    for (const [gid, members] of this.groups) {
      if (members.has(memberId)) return gid;
    }
    return null;
  }
}

/** Rotate a 2D point around an origin by an arbitrary angle in degrees (15°, 45°, free angle). */
export function rotatePointArbitrary(
  p: { x: number; y: number },
  origin: { x: number; y: number },
  angleDeg: number
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: Math.round((origin.x + dx * c - dy * s) * 1000) / 1000,
    y: Math.round((origin.y + dx * s + dy * c) * 1000) / 1000
  };
}

/** Standard LED emission color swatches including UV, IR, and RGB. */
export const LED_COLOR_HEX: Record<'red' | 'green' | 'blue' | 'amber' | 'white' | 'uv' | 'ir' | 'rgb', string> = {
  red: '#ef4444',
  green: '#22c55e',
  blue: '#3b82f6',
  amber: '#f59e0b',
  white: '#f8fafc',
  uv: '#8b5cf6',
  ir: '#7f1d1d',
  rgb: '#ec4899'
};

