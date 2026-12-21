/* Canonical project document schema + sequential migrations (hardening 0020).
 * Every load path (project open, import, share, autosave recovery, git snapshot)
 * runs through `migrateProjectDocument` so old files are upgraded in order and
 * files from a newer app are rejected cleanly instead of being half-parsed.
 * Pure and dependency-free so Node tests can exercise every version step. */
import type { Result } from './result.ts';

export const PROJECT_SCHEMA_NAME = 'schemarick/circuit';
/** v1: legacy flat circuit (code string, no rot/scale/files). v2: current document. */
export const LATEST_PROJECT_SCHEMA = 2;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type ProjectDocument = Record<string, unknown>;

export type MigrationResult =
  | { ok: true; document: ProjectDocument; fromVersion: number; toVersion: number; applied: number[] }
  | { ok: false; error: string };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Strip prototype-polluting keys recursively while copying the document. */
function sanitizeKeys(value: unknown, depth = 0): unknown {
  if (depth > 32) return undefined;
  if (Array.isArray(value)) return value.map((v) => sanitizeKeys(v, depth + 1));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    const v = sanitizeKeys(value[key], depth + 1);
    if (v !== undefined) out[key] = v;
  }
  return out;
}

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** v1 -> v2: normalize instance placement fields, wire objects, and the file map. */
function migrateV1toV2(doc: ProjectDocument): ProjectDocument {
  const instances = Array.isArray(doc.instances)
    ? doc.instances.map((it) => (isPlainObject(it)
      ? { ...it, rot: finiteOr(it.rot, 0), scale: finiteOr(it.scale, 1), params: isPlainObject(it.params) ? it.params : {} }
      : it))
    : doc.instances;
  const wires = Array.isArray(doc.wires) ? doc.wires.map((w) => (isPlainObject(w) ? { ...w } : w)) : null;
  const code = typeof doc.code === 'string' ? doc.code : '';
  const files = isPlainObject(doc.files)
    ? doc.files
    : (code ? { 'main.ino': code } : { 'main.ino': '' });
  const migrated: ProjectDocument = { ...doc, schema: PROJECT_SCHEMA_NAME, version: 2, instances, files };
  if (wires) migrated.wires = wires;
  return migrated;
}

const MIGRATIONS: Readonly<Record<number, (doc: ProjectDocument) => ProjectDocument>> = Object.freeze({
  1: migrateV1toV2
});

/**
 * Validate and upgrade a project document to LATEST_PROJECT_SCHEMA.
 * - missing `version` is treated as legacy v1,
 * - each migration runs in order (1->2->...),
 * - a version newer than this app is rejected with an actionable error,
 * - unknown fields are preserved for forward compatibility.
 */
export function migrateProjectDocument(raw: unknown): MigrationResult {
  if (!isPlainObject(raw)) return { ok: false, error: 'not a project document' };
  const clean = sanitizeKeys(raw) as ProjectDocument;
  if (clean.schema !== undefined && clean.schema !== PROJECT_SCHEMA_NAME) {
    return { ok: false, error: `unknown document schema "${String(clean.schema).slice(0, 40)}"` };
  }
  if (!Array.isArray(clean.instances)) return { ok: false, error: 'missing instances array' };
  const declared = clean.version === undefined ? 1 : clean.version;
  if (typeof declared !== 'number' || !Number.isInteger(declared) || declared < 1) {
    return { ok: false, error: `invalid schema version ${String(declared).slice(0, 20)}` };
  }
  if (declared > LATEST_PROJECT_SCHEMA) {
    return { ok: false, error: `document schema v${declared} is newer than this app (supports v${LATEST_PROJECT_SCHEMA}) - update Schemarick` };
  }
  let doc = clean;
  let version = declared;
  const applied: number[] = [];
  while (version < LATEST_PROJECT_SCHEMA) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, error: `no migration path from v${version}` };
    doc = step(doc);
    applied.push(version);
    version++;
  }
  doc.version = LATEST_PROJECT_SCHEMA;
  return { ok: true, document: doc, fromVersion: declared, toVersion: LATEST_PROJECT_SCHEMA, applied };
}

/* ------------------------------------------------------------------ */
/* 0021: round-trip preserving unknown future fields                   */
/* ------------------------------------------------------------------ */

/** Fields the current app understands; everything else is preserved verbatim. */
export const KNOWN_PROJECT_FIELDS: readonly string[] = Object.freeze([
  'schema', 'version', 'revision', 'updatedAt', 'writerId',
  'instances', 'wires', 'nets', 'sheets', 'files', 'code', 'pcb', 'metadata'
]);

/**
 * Serialize a document with known fields first (stable order) and unknown
 * fields afterwards in sorted order. Unknown fields are never dropped, so a
 * file written by a newer app survives a load/save round-trip on an older one.
 */
export function serializeProjectDocument(doc: ProjectDocument): string {
  const ordered: ProjectDocument = {};
  for (const key of KNOWN_PROJECT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(doc, key)) ordered[key] = doc[key];
  }
  for (const key of Object.keys(doc).sort()) {
    if (!Object.prototype.hasOwnProperty.call(ordered, key)) ordered[key] = doc[key];
  }
  return JSON.stringify(ordered);
}

/** Parse + migrate serialized project JSON, keeping every unknown field. */
export function parseProjectDocument(text: string): MigrationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `invalid JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  return migrateProjectDocument(raw);
}

/**
 * Full save/load round-trip: migrate -> serialize -> parse -> migrate.
 * `preserved` lists the unknown top-level keys that survived both passes.
 */
export function roundTripProjectDocument(raw: unknown): MigrationResult & { preserved?: string[]; text?: string } {
  const first = migrateProjectDocument(raw);
  if (!first.ok) return first;
  const text = serializeProjectDocument(first.document);
  const second = parseProjectDocument(text);
  if (!second.ok) return second;
  const known = new Set(KNOWN_PROJECT_FIELDS);
  const preserved = Object.keys(second.document).filter((key) => !known.has(key)).sort();
  return { ...second, preserved, text };
}

/* ------------------------------------------------------------------ */
/* 0027: monotonic revision counters                                  */
/* ------------------------------------------------------------------ */

export interface ProjectRevisionMeta {
  /** ISO timestamp of the write, when known. */
  updatedAt?: string;
  /** Stable id of the writer (tab/session) to explain conflicts. */
  writerId?: string;
}

export type RevisionCheck =
  | { ok: true; expected: number; actual: number }
  | { ok: false; code: 'invalid-revision' | 'stale-write' | 'future-write'; expected: number; actual: number; message: string };

/** Current revision (missing/invalid counts as 0 for legacy documents). */
export function projectRevision(doc: ProjectDocument): number {
  const value = doc.revision;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

/** Force a document to an exact revision (used when accepting a remote write). */
export function withProjectRevision(doc: ProjectDocument, revision: number, meta: ProjectRevisionMeta = {}): ProjectDocument {
  if (!Number.isInteger(revision) || revision < 0) throw new Error(`Invalid project revision: ${String(revision)}`);
  return {
    ...doc,
    revision,
    ...(meta.updatedAt !== undefined ? { updatedAt: meta.updatedAt } : {}),
    ...(meta.writerId !== undefined ? { writerId: meta.writerId } : {})
  };
}

/** Increment the revision after a local mutation. */
export function bumpProjectRevision(doc: ProjectDocument, meta: ProjectRevisionMeta = {}): ProjectDocument {
  return withProjectRevision(doc, projectRevision(doc) + 1, meta);
}

/**
 * Compare the loaded document revision with the revision the caller based its
 * edit on. A mismatch means a concurrent/stale write: reload before saving.
 */
export function checkProjectRevision(doc: ProjectDocument, expected: number): RevisionCheck {
  if (!Number.isInteger(expected) || expected < 0) {
    return { ok: false, code: 'invalid-revision', expected, actual: projectRevision(doc), message: `Invalid expected revision: ${String(expected)}` };
  }
  const actual = projectRevision(doc);
  if (actual === expected) return { ok: true, expected, actual };
  if (actual > expected) {
    return { ok: false, code: 'stale-write', expected, actual, message: `Project changed elsewhere (revision ${actual} > ${expected}); reload before saving.` };
  }
  return { ok: false, code: 'future-write', expected, actual, message: `Document revision ${actual} is older than the expected ${expected}; refusing to overwrite newer state.` };
}

/** Throw a typed error on a revision conflict (saving code should catch it). */
export function assertProjectRevision(doc: ProjectDocument, expected: number): void {
  const check = checkProjectRevision(doc, expected);
  if (!check.ok) throw new Error(check.message);
}

export interface ProjectRevisionSessionOptions extends ProjectRevisionMeta {
  /** Clock used for updatedAt when a commit does not pass one explicitly. */
  now?: () => Date;
}

/**
 * In-memory document session that owns the monotonic revision counter:
 * every commit checks the expected revision, applies the mutation and bumps
 * once. A stale commit fails without touching the document.
 */
export class ProjectRevisionSession {
  private doc: ProjectDocument;
  private readonly options: ProjectRevisionSessionOptions;

  constructor(doc: ProjectDocument, options: ProjectRevisionSessionOptions = {}) {
    this.doc = { ...doc, revision: projectRevision(doc) };
    this.options = options;
  }

  get document(): ProjectDocument {
    return this.doc;
  }

  get revision(): number {
    return projectRevision(this.doc);
  }

  check(expected: number): RevisionCheck {
    return checkProjectRevision(this.doc, expected);
  }

  /**
   * Apply one mutation atomically. Throws on a revision conflict, leaving the
   * session unchanged. Returns the new document.
   */
  commit(mutate: (doc: ProjectDocument) => ProjectDocument, expected = this.revision): ProjectDocument {
    assertProjectRevision(this.doc, expected);
    const updatedAt = this.options.updatedAt ?? this.options.now?.().toISOString();
    const next = bumpProjectRevision(mutate(this.doc), {
      ...(updatedAt !== undefined ? { updatedAt } : {}),
      ...(this.options.writerId !== undefined ? { writerId: this.options.writerId } : {})
    });
    this.doc = next;
    return next;
  }

  /** Result-returning commit for callers that branch instead of catching. */
  tryCommit(
    mutate: (doc: ProjectDocument) => ProjectDocument,
    expected = this.revision
  ): Result<ProjectDocument, { code: string; message: string }> {
    const check = checkProjectRevision(this.doc, expected);
    if (!check.ok) return { ok: false, error: { code: check.code, message: check.message } };
    return { ok: true, value: this.commit(mutate, expected) };
  }

  /** Accept a remote write only when it is strictly newer than this session. */
  acceptRemote(remote: ProjectDocument): boolean {
    if (projectRevision(remote) <= this.revision) return false;
    this.doc = { ...remote, revision: projectRevision(remote) };
    return true;
  }
}
