/* Bounded undo/redo snapshot stack helper for Schemarick Studio (strict TypeScript). */

export const MAX_UNDO = 40;

export function cloneSnapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function pushHistory<T>(
  undoStack: T[],
  redoStack: T[],
  snap: T,
  max = MAX_UNDO
): void {
  undoStack.push(snap);
  if (undoStack.length > max) undoStack.shift();
  redoStack.length = 0;
}

export function popUndo<T>(undoStack: T[], redoStack: T[], current: T): T | null {
  const snap = undoStack.pop();
  if (snap == null) return null;
  redoStack.push(current);
  return snap;
}

export function popRedo<T>(undoStack: T[], redoStack: T[], current: T): T | null {
  const snap = redoStack.pop();
  if (snap == null) return null;
  undoStack.push(current);
  return snap;
}
