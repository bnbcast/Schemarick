/* Virtualized list windowing for long library, BOM, and console tables.
 * Pure math so it can be unit-tested in Node and reused by every modal. */

export interface VirtualWindowInput {
  itemCount: number;
  /** Fixed row height in CSS pixels. */
  rowHeight: number;
  /** Height of the scroll viewport in CSS pixels. */
  viewportHeight: number;
  scrollTop: number;
  /** Extra rows rendered above/below the viewport to avoid blank flashes. */
  overscan?: number;
}

export interface VirtualWindow {
  /** First rendered row (inclusive). */
  startIndex: number;
  /** Last rendered row (exclusive). */
  endIndex: number;
  /** Spacer height (px) rendered above the first row. */
  offsetTop: number;
  /** Total scrollable height (px) for every row. */
  totalHeight: number;
  /** Number of rows actually rendered. */
  renderedCount: number;
}

const EMPTY_WINDOW: VirtualWindow = { startIndex: 0, endIndex: 0, offsetTop: 0, totalHeight: 0, renderedCount: 0 };

/** Compute the visible row window for a fixed-row-height list; safe for NaN/negative inputs. */
export function computeVirtualWindow(input: VirtualWindowInput): VirtualWindow {
  const count = Number.isFinite(input.itemCount) ? Math.max(0, Math.floor(input.itemCount)) : 0;
  if (count === 0) return { ...EMPTY_WINDOW };
  const rowHeight = Number.isFinite(input.rowHeight) && input.rowHeight > 0 ? input.rowHeight : 1;
  const viewportHeight = Number.isFinite(input.viewportHeight) ? Math.max(0, input.viewportHeight) : 0;
  const overscan = Number.isFinite(input.overscan) ? Math.max(0, Math.floor(input.overscan as number)) : 4;
  const totalHeight = count * rowHeight;
  const maxScroll = Math.max(0, totalHeight - viewportHeight);
  const rawScroll = Number.isFinite(input.scrollTop) ? input.scrollTop : 0;
  const scrollTop = Math.max(0, Math.min(maxScroll, rawScroll));
  const firstVisible = Math.floor(scrollTop / rowHeight);
  // Rows needed to cover the viewport plus the partial row at the top edge.
  const visibleRows = viewportHeight > 0 ? Math.ceil((viewportHeight + (scrollTop % rowHeight)) / rowHeight) : 1;
  const startIndex = Math.max(0, Math.min(count - 1, firstVisible - overscan));
  const endIndex = Math.min(count, firstVisible + Math.max(1, visibleRows) + overscan);
  return {
    startIndex,
    endIndex,
    offsetTop: startIndex * rowHeight,
    totalHeight,
    renderedCount: Math.max(0, endIndex - startIndex)
  };
}

/** Slice the source list down to the rows in the computed window. */
export function sliceVirtualItems<T>(items: readonly T[], win: VirtualWindow): T[] {
  return items.slice(win.startIndex, win.endIndex);
}

/** Height (px) of the trailing spacer so the scrollbar keeps its full range. */
export function trailingSpacerHeight(win: VirtualWindow, rowHeight: number): number {
  const rowH = Number.isFinite(rowHeight) && rowHeight > 0 ? rowHeight : 1;
  return Math.max(0, win.totalHeight - win.offsetTop - win.renderedCount * rowH);
}

/** Clamp a scroll offset to the valid range for the list. */
export function clampListScrollTop(scrollTop: number, itemCount: number, rowHeight: number, viewportHeight: number): number {
  const count = Number.isFinite(itemCount) ? Math.max(0, Math.floor(itemCount)) : 0;
  const rowH = Number.isFinite(rowHeight) && rowHeight > 0 ? rowHeight : 1;
  const viewH = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0;
  const maxScroll = Math.max(0, count * rowH - viewH);
  const raw = Number.isFinite(scrollTop) ? scrollTop : 0;
  return Math.max(0, Math.min(maxScroll, raw));
}

/**
 * 0734: content-derived React keys for reorderable lists. Keys follow the item,
 * not its position, so reordering never remounts rows or loses local state.
 * Duplicate identities get a `#n` suffix; items without an identity fall back
 * to their index (the only case where an index key is unavoidable).
 */
export function stableListKeys<T>(
  items: readonly T[],
  keyOf: (item: T, index: number) => string | number | null | undefined
): string[] {
  const seen = new Map<string, number>();
  return items.map((item, index) => {
    const raw = keyOf(item, index);
    const base = raw === null || raw === undefined || raw === '' ? `__index-${index}` : String(raw);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}#${count}`;
  });
}
