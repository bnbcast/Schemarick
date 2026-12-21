/* Viewport-aware positioning for tooltips, popovers and context menus (0787/0790),
 * plus roving-focus helpers for menu keyboard navigation. Pure geometry so it can
 * be unit tested without a browser. */

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface PopupOptions {
  /** Space between anchor and popup. */
  gap?: number;
  /** Keep at least this much space from every viewport edge. */
  padding?: number;
  preferred?: 'bottom' | 'top' | 'right' | 'left';
}

export interface PopupPlacement {
  left: number;
  top: number;
  placement: 'bottom' | 'top' | 'right' | 'left';
  maxWidth: number;
  maxHeight: number;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * Position a popup next to an anchor: prefer the requested side, flip when the
 * preferred side would overflow, then clamp inside the viewport.
 */
export function clampPopupPosition(anchor: Rect, popup: Size, viewport: Viewport, options: PopupOptions = {}): PopupPlacement {
  const gap = options.gap ?? 6;
  const padding = options.padding ?? 8;
  const preferred = options.preferred ?? 'bottom';
  const maxWidth = Math.max(0, viewport.width - padding * 2);
  const maxHeight = Math.max(0, viewport.height - padding * 2);
  const w = Math.min(popup.width, maxWidth);
  const h = Math.min(popup.height, maxHeight);

  const space = {
    bottom: viewport.height - (anchor.top + anchor.height) - gap - padding,
    top: anchor.top - gap - padding,
    right: viewport.width - (anchor.left + anchor.width) - gap - padding,
    left: anchor.left - gap - padding
  };
  const need = { bottom: h, top: h, right: w, left: w };

  let placement = preferred;
  if (space[placement] < need[placement]) {
    const opposite: Record<typeof placement, typeof placement> = { bottom: 'top', top: 'bottom', right: 'left', left: 'right' };
    if (space[opposite[placement]] >= need[opposite[placement]] || space[opposite[placement]] > space[placement]) {
      placement = opposite[placement];
    }
  }

  let left: number;
  let top: number;
  if (placement === 'bottom' || placement === 'top') {
    left = anchor.left + anchor.width / 2 - w / 2;
    top = placement === 'bottom' ? anchor.top + anchor.height + gap : anchor.top - h - gap;
  } else {
    left = placement === 'right' ? anchor.left + anchor.width + gap : anchor.left - w - gap;
    top = anchor.top + anchor.height / 2 - h / 2;
  }

  return {
    left: Math.round(clamp(left, padding, Math.max(padding, viewport.width - w - padding))),
    top: Math.round(clamp(top, padding, Math.max(padding, viewport.height - h - padding))),
    placement,
    maxWidth,
    maxHeight
  };
}

/** Clamp a context menu opened at (x, y) so no item becomes unreachable. */
export function clampContextMenu(x: number, y: number, menu: Size, viewport: Viewport, padding = 6): { left: number; top: number } {
  return {
    left: Math.round(clamp(x, padding, Math.max(padding, viewport.width - menu.width - padding))),
    top: Math.round(clamp(y, padding, Math.max(padding, viewport.height - menu.height - padding)))
  };
}

export interface MenuNavOptions {
  wrap?: boolean;
  pageSize?: number;
}

/**
 * Roving focus index for a menu. Returns null when the key is not a navigation key.
 * Handles ArrowUp/Down, Home/End, PageUp/PageDown, with optional wrapping.
 */
export function menuIndexForKey(current: number, count: number, key: string, options: MenuNavOptions = {}): number | null {
  if (count <= 0) return null;
  const wrap = options.wrap ?? true;
  const page = options.pageSize ?? 10;
  const i = current < 0 || current >= count ? -1 : current;
  const step = (delta: number): number => {
    if (i < 0) return delta > 0 ? 0 : count - 1;
    const next = i + delta;
    if (wrap) return ((next % count) + count) % count;
    return clamp(next, 0, count - 1);
  };
  switch (key) {
    case 'ArrowDown':
      return step(1);
    case 'ArrowUp':
      return step(-1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    case 'PageDown':
      return wrap ? step(page) : clamp((i < 0 ? 0 : i) + page, 0, count - 1);
    case 'PageUp':
      return wrap ? step(-page) : clamp((i < 0 ? 0 : i) - page, 0, count - 1);
    default:
      return null;
  }
}

/**
 * Roving tabindex for a tablist or menu: exactly one item is tabbable (0), the
 * rest are reached with arrow keys (-1). Falls back to the first item.
 */
export function rovingTabIndex(activeIndex: number, count: number): number[] {
  const out = new Array<number>(Math.max(0, count)).fill(-1);
  if (!out.length) return out;
  out[activeIndex >= 0 && activeIndex < out.length ? activeIndex : 0] = 0;
  return out;
}

/**
 * Next index for a tablist key press (0796 keyboard tab order).
 * Horizontal tablists use Left/Right, vertical ones Up/Down; Home/End always work.
 * Returns null when the key is not a tablist navigation key.
 */
export function tabIndexForKey(
  currentIndex: number,
  count: number,
  key: string,
  orientation: 'horizontal' | 'vertical' = 'horizontal'
): number | null {
  if (count <= 0) return null;
  const prev = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
  const next = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
  const i = currentIndex >= 0 && currentIndex < count ? currentIndex : -1;
  if (key === prev) return i <= 0 ? count - 1 : i - 1;
  if (key === next) return (i + 1) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/** First match when typing ahead in a menu (case-insensitive prefix match). */
export function typeaheadMatch(items: ReadonlyArray<string>, query: string, startIndex = 0): number {
  const q = String(query || '').toLowerCase();
  if (!q || !items.length) return -1;
  for (let offset = 0; offset < items.length; offset++) {
    const idx = (startIndex + offset) % items.length;
    if (String(items[idx]).toLowerCase().startsWith(q)) return idx;
  }
  return -1;
}
