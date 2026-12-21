/* React binding for the centralized dialog stack (hardening 0035).
 * Each open/close boolean (or nullable object) is registered as one stack
 * entry, so Escape always closes exactly the top-most dialog and focus can be
 * returned to where it came from. The stack itself stays a pure module. */
import { useEffect, type MutableRefObject } from 'react';
import type { DialogStack, DialogStackEntry } from './dialog-stack.ts';

export type DialogClosers = MutableRefObject<Record<string, () => void>>;

/** Keep one DialogStack entry in sync with a piece of open/close state. */
export function useDialogEntry(
  stackRef: MutableRefObject<DialogStack | null>,
  closersRef: DialogClosers,
  id: string,
  open: boolean,
  close: () => void,
  options: { modal?: boolean; restoreFocusTo?: string } = {}
): void {
  useEffect(() => {
    const stack = stackRef.current;
    const closers = closersRef.current;
    if (!stack || !closers) return;
    closers[id] = close;
    if (open) {
      const entry: DialogStackEntry = { id, modal: options.modal ?? true };
      if (options.restoreFocusTo) entry.restoreFocusTo = options.restoreFocusTo;
      stack.push(entry);
    } else {
      stack.remove(id);
    }
    return () => {
      delete closers[id];
      stack.remove(id);
    };
    // `close` is intentionally not a dependency: it is a stable setter wrapper and
    // re-registering on every render would push/pop the entry needlessly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id, options.modal, options.restoreFocusTo]);
}

/** Route an Escape key to exactly the top dialog. Returns true when one was closed. */
export function closeTopDialog(stackRef: MutableRefObject<DialogStack | null>, closersRef: DialogClosers): boolean {
  const stack = stackRef.current;
  if (!stack) return false;
  const top = stack.top();
  if (!top) return false;
  const close = closersRef.current[top.id];
  if (!close) {
    stack.remove(top.id);
    return true;
  }
  stack.escape();
  close();
  return true;
}
