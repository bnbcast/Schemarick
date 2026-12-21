/* React binding for modal draft isolation (hardening 0034).
 *
 * Every editable field of a modal lives in a DialogDraftSession, so edits are
 * isolated from the document until the explicit Apply/Place/Update action.
 * Cancel/Escape/outside-click discard the draft; nothing leaks out.
 */
import { useCallback, useRef, useState } from 'react';
import { DialogDraftSession, type DialogDraftOptions } from './dialog-stack.ts';

export interface DialogDraftHandle<T> {
  value: T;
  dirty: boolean;
  update: (next: T | ((current: T) => T)) => T;
  commit: () => T;
  discard: () => T;
  reset: (next: T) => void;
}

export function useDialogDraft<T>(open: boolean, initial: T, options: DialogDraftOptions<T> = {}): DialogDraftHandle<T> {
  const sessionRef = useRef<DialogDraftSession<T> | null>(null);
  const optionsRef = useRef(options);
  if (!sessionRef.current) sessionRef.current = new DialogDraftSession(initial, optionsRef.current);
  const session = sessionRef.current;
  const wasOpenRef = useRef(false);
  const [, rerender] = useState(0);
  const bump = useCallback(() => rerender((n) => n + 1), []);

  // Opening the dialog starts a fresh draft from the current document value.
  if (open && !wasOpenRef.current) session.reset(initial);
  wasOpenRef.current = open;

  const update = useCallback((next: T | ((current: T) => T)) => {
    const value = session.update(next);
    bump();
    return value;
  }, [session, bump]);
  const commit = useCallback(() => {
    const value = session.commit();
    bump();
    return value;
  }, [session, bump]);
  const discard = useCallback(() => {
    const value = session.discard();
    bump();
    return value;
  }, [session, bump]);
  const reset = useCallback((next: T) => {
    session.reset(next);
    bump();
  }, [session, bump]);

  return { value: session.value, dirty: session.dirty, update, commit, discard, reset };
}
