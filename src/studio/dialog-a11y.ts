/* Shared dialog accessibility: initial focus, Tab focus trap, Escape-to-close and focus restore.
   Used by the Studio modals so keyboard/screen-reader users can't tab out behind an open dialog. */
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { sharedBodyScrollLock } from './a11y-dialog.ts';

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'textarea:not([disabled])',
  'input:not([disabled])', 'select:not([disabled])', '[tabindex]:not([tabindex="-1"])'
].join(',');

export function useDialogA11y(ref: RefObject<HTMLElement | null>, onClose: () => void, active = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;
    const prev = document.activeElement as HTMLElement | null;
    const items = () => Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((el) => !el.hasAttribute('disabled') && (el.offsetParent !== null || el === document.activeElement));
    const first = items()[0];
    (first || node).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const list = items();
      if (!list.length) { e.preventDefault(); return; }
      const idx = list.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey) {
        if (idx <= 0) { e.preventDefault(); list[list.length - 1]?.focus(); }
      } else if (idx === -1 || idx === list.length - 1) {
        e.preventDefault(); list[0]?.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (prev && prev.focus) prev.focus();
    };
  }, [ref, active]);
}

/**
 * Hold the shared reference-counted body scroll lock while a modal is open (0792).
 * Nested dialogs release in any order without unlocking the page early.
 */
export function useModalScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const lock = sharedBodyScrollLock();
    if (!lock) return;
    return lock.lock();
  }, [active]);
}
