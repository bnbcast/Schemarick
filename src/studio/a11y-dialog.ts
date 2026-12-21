/* Dialog focus-cycle math and reference-counted body scroll locking (0751/0792).
 * The scroll lock is dependency-injected so it can be tested without a DOM. */

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

/**
 * Next index for Tab/Shift+Tab inside a focus trap.
 * Returns -1 when there is nothing focusable.
 */
export function tabTargetIndex(activeIndex: number, count: number, shiftKey: boolean): number {
  if (count <= 0) return -1;
  if (activeIndex < 0 || activeIndex >= count) return shiftKey ? count - 1 : 0;
  return shiftKey ? (activeIndex - 1 + count) % count : (activeIndex + 1) % count;
}

export interface FocusableLike {
  disabled?: boolean;
  hidden?: boolean;
  tabIndex?: number;
}

/** First focusable entry, honoring disabled/hidden/tabindex. */
export function firstFocusableIndex(items: ReadonlyArray<FocusableLike>): number {
  return items.findIndex((item) => !item.disabled && !item.hidden && item.tabIndex !== -1);
}

export interface ScrollLockTarget {
  style: { overflow: string; paddingRight: string };
}

export interface ScrollLockMetrics {
  /** window.innerWidth */
  viewportWidth: number;
  /** document.documentElement.clientWidth */
  documentWidth: number;
}

/**
 * Reference-counted body scroll lock. Nested dialogs each receive a release
 * function; the body is only restored after the last one releases. Compensates
 * for the scrollbar so opening a modal does not shift the layout.
 */
export class BodyScrollLock {
  private count = 0;
  private saved: { overflow: string; paddingRight: string } | null = null;
  private readonly body: ScrollLockTarget;
  private readonly metrics: ScrollLockMetrics | undefined;

  constructor(body: ScrollLockTarget, metrics?: ScrollLockMetrics) {
    this.body = body;
    this.metrics = metrics;
  }

  get locked(): boolean {
    return this.count > 0;
  }

  get depth(): number {
    return this.count;
  }

  lock(): () => void {
    if (this.count === 0) {
      this.saved = { overflow: this.body.style.overflow, paddingRight: this.body.style.paddingRight };
      const scrollbar = this.metrics ? Math.max(0, this.metrics.viewportWidth - this.metrics.documentWidth) : 0;
      this.body.style.overflow = 'hidden';
      if (scrollbar > 0) this.body.style.paddingRight = `${scrollbar}px`;
    }
    this.count += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.count = Math.max(0, this.count - 1);
      if (this.count === 0 && this.saved) {
        this.body.style.overflow = this.saved.overflow;
        this.body.style.paddingRight = this.saved.paddingRight;
        this.saved = null;
      }
    };
  }
}

let sharedLock: BodyScrollLock | null = null;

/**
 * App-wide body scroll lock shared by every modal (0792). Each dialog keeps its
 * own release function; the body is restored once the last nested dialog closes.
 * Returns null outside a DOM (SSR, unit tests).
 */
export function sharedBodyScrollLock(): BodyScrollLock | null {
  if (typeof document === 'undefined') return null;
  if (!sharedLock) {
    sharedLock = new BodyScrollLock(document.body, {
      viewportWidth: typeof window === 'undefined' ? 0 : window.innerWidth,
      documentWidth: document.documentElement.clientWidth
    });
  }
  return sharedLock;
}
