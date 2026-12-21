import { reportCaughtError } from './error-reporting.ts';
/* Crash-sentinel bookkeeping for the Studio autosave: a small marker in
 * localStorage is written as "dirty" while a session runs and flipped to
 * "clean" on pagehide/beforeunload. If the next launch finds a dirty marker the
 * previous session ended unexpectedly, so the user is offered recovery instead
 * of silently losing unsaved work. Pure and storage-injectable for Node tests. */

export interface SessionMarker {
  id: string;
  startedAt: number;
  clean: boolean;
}

export const SESSION_MARKER_KEY = 'schemarick:session-marker';

export interface MarkerStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Parse a stored marker, rejecting malformed or impossible values. */
export function parseSessionMarker(raw: string | null): SessionMarker | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<SessionMarker>;
    if (!v || typeof v !== 'object') return null;
    if (typeof v.id !== 'string' || !v.id || v.id.length > 128) return null;
    if (typeof v.startedAt !== 'number' || !Number.isFinite(v.startedAt) || v.startedAt <= 0) return null;
    if (typeof v.clean !== 'boolean') return null;
    return { id: v.id, startedAt: v.startedAt, clean: v.clean };
  } catch {
    return null;
  }
}

/** True only when a previous session exists and did not shut down cleanly. */
export function shouldOfferCrashRecovery(prev: SessionMarker | null): boolean {
  return !!prev && prev.clean === false;
}

export function readSessionMarker(storage: MarkerStorage | null | undefined): SessionMarker | null {
  try {
    return storage ? parseSessionMarker(storage.getItem(SESSION_MARKER_KEY)) : null;
  } catch {
    return null;
  }
}

export function writeSessionMarker(storage: MarkerStorage | null | undefined, marker: SessionMarker): boolean {
  try {
    if (!storage) return false;
    storage.setItem(SESSION_MARKER_KEY, JSON.stringify(marker));
    return true;
  } catch {
    return false;
  }
}

export function clearSessionMarker(storage: MarkerStorage | null | undefined): void {
  try {
    storage?.removeItem(SESSION_MARKER_KEY);
  } catch (caught) { reportCaughtError('studio-session-guard', caught); /* storage unavailable */ }
}

/** Begin a session: reports whether the previous one crashed, then marks this one dirty. */
export function beginSession(storage: MarkerStorage | null | undefined, id: string, now = Date.now()): { crashed: boolean; previous: SessionMarker | null } {
  const previous = readSessionMarker(storage);
  const crashed = shouldOfferCrashRecovery(previous);
  writeSessionMarker(storage, { id: String(id || 'session').slice(0, 128), startedAt: now, clean: false });
  return { crashed, previous };
}

/** Mark the current session as cleanly finished (pagehide / beforeunload). */
export function endSession(storage: MarkerStorage | null | undefined, id: string, now = Date.now()): boolean {
  const current = readSessionMarker(storage);
  if (current && current.id !== id) return false; // another tab owns the marker: never clear it
  return writeSessionMarker(storage, { id, startedAt: current?.startedAt ?? now, clean: true });
}
