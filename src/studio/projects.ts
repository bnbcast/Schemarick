/* Local browser-saved circuit projects index (strict TypeScript, zero backend).
 * Hardened with schema validation, corrupt-entry filtering, collision-free IDs,
 * safe localStorage fallback, and atomic write-ahead saves with CRC32 verification.
 */
import { reportCaughtError } from './error-reporting.ts';
import { stableStringify } from './helpers.ts';
import { crc32 } from './zip.ts';

const PROJECTS_KEY = 'schemarick:projects:v1';
const PROJECTS_TMP_KEY = PROJECTS_KEY + ':tmp';
export const MAX_PROJECTS = 20;
export const PROJECT_SCHEMA_VERSION = 1;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface SavedProject {
  id: string;
  name: string;
  /** Legacy timestamp kept for backward compatibility; mirrors updatedAt. */
  ts: number;
  count: number;
  json: string;
  createdAt?: number;
  updatedAt?: number;
  lastOpenedAt?: number;
  schemaVersion?: number;
  byteSize?: number;
}

interface ProjectsEnvelope {
  __schemarickProjects: 1;
  checksum: number;
  payload: string;
}

let idSeq = 0;

function checksumText(text: string): number {
  return crc32(new TextEncoder().encode(text));
}

function isValidProject(x: unknown): x is SavedProject {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const p = x as Record<string, unknown>;
  const optionalNumber = (v: unknown): boolean => v === undefined || (typeof v === 'number' && Number.isFinite(v));
  const optionalSchema = p.schemaVersion === undefined || (typeof p.schemaVersion === 'number' && Number.isInteger(p.schemaVersion) && p.schemaVersion >= 1);
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    p.id.length <= 64 &&
    typeof p.name === 'string' &&
    typeof p.ts === 'number' &&
    Number.isFinite(p.ts) &&
    typeof p.count === 'number' &&
    Number.isFinite(p.count) &&
    p.count >= 0 &&
    typeof p.json === 'string' &&
    optionalNumber(p.createdAt) &&
    optionalNumber(p.updatedAt) &&
    optionalNumber(p.lastOpenedAt) &&
    optionalNumber(p.byteSize) &&
    optionalSchema
  );
}

/** UTF-8 byte size of the serialized project JSON (0531). */
export function projectByteSize(json: string): number {
  try {
    return new TextEncoder().encode(typeof json === 'string' ? json : '').length;
  } catch {
    return 0;
  }
}

function isProjectsEnvelope(v: unknown): v is ProjectsEnvelope {
  const env = v as ProjectsEnvelope;
  return !!env && typeof env === 'object' && env.__schemarickProjects === 1 && typeof env.checksum === 'number' && typeof env.payload === 'string';
}

/** Parse a stored record: legacy plain arrays and checksummed envelopes are both accepted.
 *  Returns null for missing, torn or corrupt records. */
function parseStored(raw: string | null): SavedProject[] | null {
  if (!raw) return null;
  const v = JSON.parse(raw, (k, val) => (FORBIDDEN_KEYS.has(k) ? undefined : val));
  if (Array.isArray(v)) return v.filter(isValidProject).slice(0, MAX_PROJECTS);
  if (isProjectsEnvelope(v)) {
    if (checksumText(v.payload) !== v.checksum) return null;
    const inner = JSON.parse(v.payload);
    return Array.isArray(inner) ? inner.filter(isValidProject).slice(0, MAX_PROJECTS) : null;
  }
  return null;
}

export function loadProjectsIndex(): SavedProject[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const main = parseStored(localStorage.getItem(PROJECTS_KEY));
    if (main) return main;
    // A crash between staging and swap: promote the verified staging record.
    const stagedRaw = localStorage.getItem(PROJECTS_TMP_KEY);
    const staged = parseStored(stagedRaw);
    if (staged && stagedRaw) {
      localStorage.setItem(PROJECTS_KEY, stagedRaw);
      localStorage.removeItem(PROJECTS_TMP_KEY);
      return staged;
    }
    return [];
  } catch {
    return [];
  }
}

export function saveProjectsIndex(list: SavedProject[], onError?: () => void): boolean {
  try {
    if (typeof localStorage === 'undefined') {
      if (onError) onError();
      return false;
    }
    const clean = list.filter(isValidProject).slice(0, MAX_PROJECTS);
    const payload = stableStringify(clean);
    const envelope = stableStringify({ __schemarickProjects: 1, checksum: checksumText(payload), payload } as ProjectsEnvelope);
    // 1) stage, 2) verify staged bytes, 3) swap, 4) verify final, 5) drop staging.
    localStorage.setItem(PROJECTS_TMP_KEY, envelope);
    if (localStorage.getItem(PROJECTS_TMP_KEY) !== envelope || parseStored(envelope) === null) {
      localStorage.removeItem(PROJECTS_TMP_KEY);
      if (onError) onError();
      return false;
    }
    localStorage.setItem(PROJECTS_KEY, envelope);
    if (localStorage.getItem(PROJECTS_KEY) !== envelope) {
      localStorage.removeItem(PROJECTS_TMP_KEY);
      if (onError) onError();
      return false;
    }
    localStorage.removeItem(PROJECTS_TMP_KEY);
    return true;
  } catch {
    if (onError) onError();
    return false;
  }
}

export function createProjectEntry(name: string, count: number, json: string): SavedProject {
  const clean = String(name || '').trim() || 'Untitled circuit';
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  idSeq = (idSeq + 1) % 0xfffff;
  const suffix = idSeq.toString(36).padStart(4, '0');
  const now = Date.now();
  const safeJson = typeof json === 'string' ? json : '{}';
  return {
    id: `p${now.toString(36)}-${suffix}`,
    name: clean.slice(0, 60),
    ts: now,
    count: safeCount,
    json: safeJson,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    byteSize: projectByteSize(safeJson)
  };
}

export function renameProjectEntry(list: SavedProject[], id: string, name: string): SavedProject[] {
  const clean = String(name || '').trim().slice(0, 60);
  if (!clean) return list;
  const now = Date.now();
  return list.map((x) => (x.id === id ? { ...x, name: clean, ts: now, updatedAt: now } : x));
}

/** Record that a project was opened (lastOpenedAt) without touching its content. */
export function touchProjectOpened(list: SavedProject[], id: string, now = Date.now()): SavedProject[] {
  return list.map((x) => (x.id === id ? { ...x, lastOpenedAt: now } : x));
}

/** Replace a project's JSON and refresh derived metadata (timestamps, byteSize, count). */
export function updateProjectJson(list: SavedProject[], id: string, json: string, count?: number, now = Date.now()): SavedProject[] {
  const safeJson = typeof json === 'string' ? json : '{}';
  return list.map((x) =>
    x.id === id
      ? {
          ...x,
          json: safeJson,
          count: Number.isFinite(count) && (count as number) >= 0 ? Math.floor(count as number) : x.count,
          ts: now,
          updatedAt: now,
          byteSize: projectByteSize(safeJson)
        }
      : x
  );
}

function freshProjectUuid(): string {
  try {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  } catch (caught) { reportCaughtError('studio-projects', caught); /* fall through */ }
  idSeq = (idSeq + 1) % 0xfffff;
  return `p${Date.now().toString(36)}-${idSeq.toString(36).padStart(4, '0')}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}

function copyName(name: string): string {
  const base = String(name || 'Untitled').replace(/ \(copy( \d+)?\)$/, '').slice(0, 52);
  return `${base} (copy)`.slice(0, 60);
}

/** Duplicate a project with a fresh UUID and timestamps (0533). */
export function duplicateProjectEntry(
  list: SavedProject[],
  id: string,
  opts: { now?: number; maxProjects?: number } = {}
): { list: SavedProject[]; entry: SavedProject | null } {
  const source = list.find((x) => x.id === id);
  if (!source) return { list, entry: null };
  const now = opts.now ?? Date.now();
  const entry: SavedProject = {
    ...source,
    id: freshProjectUuid(),
    name: copyName(source.name),
    ts: now,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    byteSize: projectByteSize(source.json)
  };
  return { list: [entry, ...list].slice(0, Math.max(1, opts.maxProjects ?? MAX_PROJECTS)), entry };
}

export interface ReferenceRemapResult<T> {
  references: Record<string, T>;
  updatedKeys: number;
  updatedValues: number;
}

/** Rewrite every reference to `oldId` (as a key, string value or array member) to `newId`. */
export function remapProjectIdReferences<T>(references: Record<string, T>, oldId: string, newId: string): ReferenceRemapResult<T> {
  const out: Record<string, T> = {};
  let updatedKeys = 0;
  let updatedValues = 0;
  const remapValue = (value: T): T => {
    if (typeof value === 'string' && value === oldId) {
      updatedValues++;
      return newId as unknown as T;
    }
    if (Array.isArray(value)) {
      let changed = false;
      const mapped = value.map((item) => {
        if (item === oldId) { changed = true; return newId; }
        return item;
      });
      if (changed) { updatedValues++; return mapped as unknown as T; }
    }
    return value;
  };
  for (const [key, value] of Object.entries(references || {})) {
    const nextKey = key === oldId ? (updatedKeys++, newId) : key;
    out[nextKey] = remapValue(value);
  }
  return { references: out, updatedKeys, updatedValues };
}

/** Keep only well-formed project entries (e.g. after restoring a backup). */
export function filterValidProjects(list: unknown): SavedProject[] {
  if (!Array.isArray(list)) return [];
  return list.filter(isValidProject).slice(0, MAX_PROJECTS);
}

export function removeProjectEntry(list: SavedProject[], id: string): SavedProject[] {
  return list.filter((x) => x.id !== id);
}
