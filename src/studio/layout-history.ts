/* Layout edit transactions for the linked Schematic/PCB views (hardening 0008).
 *
 * A drag or nudge opens one tracker entry with the layout from before the
 * edit; finishing the edit commits it exactly once to Studio's undo history.
 * A no-op edit (same positions) commits nothing.
 */

export interface LayoutPoint { x: number; y: number }

export interface ViewLayoutSnapshot {
  schPos: Record<string, LayoutPoint>;
  pcbPos: Record<string, LayoutPoint>;
}

export interface LayoutCommit {
  before: ViewLayoutSnapshot;
  after: ViewLayoutSnapshot;
  label: string;
}

export function layoutsEqual(a: ViewLayoutSnapshot, b: ViewLayoutSnapshot): boolean {
  const sameMap = (left: Record<string, LayoutPoint>, right: Record<string, LayoutPoint>): boolean => {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key) => {
      const l = left[key];
      const r = right[key];
      return Boolean(l && r && l.x === r.x && l.y === r.y);
    });
  };
  return sameMap(a.schPos, b.schPos) && sameMap(a.pcbPos, b.pcbPos);
}

function cloneLayout(layout: ViewLayoutSnapshot): ViewLayoutSnapshot {
  const cloneMap = (map: Record<string, LayoutPoint>): Record<string, LayoutPoint> => {
    const out: Record<string, LayoutPoint> = {};
    for (const key of Object.keys(map)) {
      const point = map[key];
      if (point) out[key] = { x: point.x, y: point.y };
    }
    return out;
  };
  return { schPos: cloneMap(layout.schPos), pcbPos: cloneMap(layout.pcbPos) };
}

export class LayoutCommitTracker {
  private pending: { before: ViewLayoutSnapshot; label: string } | null = null;

  get active(): boolean { return this.pending !== null; }

  /** Open a transaction; nested begins fold into the outer one. */
  begin(before: ViewLayoutSnapshot, label: string): void {
    if (this.pending) return;
    this.pending = { before: cloneLayout(before), label };
  }

  /** Finish the edit. Returns null when nothing changed (no undo entry). */
  commit(after: ViewLayoutSnapshot): LayoutCommit | null {
    const pending = this.pending;
    this.pending = null;
    if (!pending || layoutsEqual(pending.before, after)) return null;
    return { before: pending.before, after: cloneLayout(after), label: pending.label };
  }

  /** Abort (Escape / pointercancel / blur): records nothing. */
  cancel(): void { this.pending = null; }
}
