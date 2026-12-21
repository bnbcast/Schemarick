/* Workspace settings: credential refusal (0529) and cross-device JSON
 * import/export (0530). Profile preferences live in profile-store.ts and are
 * never touched by workspace-cache clearing (0528).
 */

import { SchemarickError } from './errors.ts';

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const WORKSPACE_SETTINGS_KEY = 'schemarick:workspace-settings:v1';
export const WORKSPACE_SETTINGS_SCHEMA = 'schemarick-workspace-settings';
export const WORKSPACE_SETTINGS_SCHEMA_VERSION = 1;

export type WorkspaceTheme = 'dark' | 'light' | 'system';

export interface WorkspaceSettings {
  schemaVersion: number;
  theme: WorkspaceTheme;
  editorFontSize: number;
  autosaveMs: number;
  snapGrid: 4 | 10 | 20;
  showGrid: boolean;
  language: string;
}

export const DEFAULT_WORKSPACE_SETTINGS: Readonly<WorkspaceSettings> = Object.freeze({
  schemaVersion: WORKSPACE_SETTINGS_SCHEMA_VERSION,
  theme: 'dark',
  editorFontSize: 14,
  autosaveMs: 2000,
  snapGrid: 10,
  showGrid: true,
  language: 'en'
});

/* ------------------------------------------------------------------------- *
 * 0529 - Refuse to persist credentials                                      *
 * ------------------------------------------------------------------------- */

const CREDENTIAL_PATTERN = /(api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|auth[_-]?token|bearer|secret|password|passwd|private[_-]?key|credential|session[_-]?cookie)/i;

/** Every path whose key looks like a credential. Walks objects and arrays. */
export function findCredentialFields(value: unknown, path = '$', found: string[] = []): string[] {
  if (value == null) return found;
  if (Array.isArray(value)) {
    value.forEach((v, i) => findCredentialFields(v, `${path}[${i}]`, found));
    return found;
  }
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const childPath = `${path}.${key}`;
      if (CREDENTIAL_PATTERN.test(key)) found.push(childPath);
      findCredentialFields(child, childPath, found);
    }
  }
  return found;
}

export class CredentialStorageRefusedError extends SchemarickError {
  readonly fields: string[];
  constructor(fields: string[]) {
    super('CREDENTIAL_STORAGE_REFUSED', `Refusing to persist credentials (${fields.join(', ')}). Keep secrets out of workspace storage.`, { recoverable: false, context: { fields } });
    this.name = 'CredentialStorageRefusedError';
    this.fields = fields;
  }
}

/** Throw when a settings/profile object contains credential-like fields. */
export function assertNoCredentials(value: unknown): void {
  const fields = findCredentialFields(value);
  if (fields.length) throw new CredentialStorageRefusedError(fields);
}

export interface GuardedSaveResult {
  ok: boolean;
  refused: boolean;
  fields: string[];
  error?: string;
}

/** Persist settings only when they contain no credentials; storage is untouched on refusal. */
export function saveSettingsWithCredentialGuard(storage: KeyValueStorageLike, settings: unknown): GuardedSaveResult {
  const fields = findCredentialFields(settings);
  if (fields.length) {
    return { ok: false, refused: true, fields, error: new CredentialStorageRefusedError(fields).message };
  }
  try {
    storage.setItem(WORKSPACE_SETTINGS_KEY, JSON.stringify(settings));
    return { ok: true, refused: false, fields: [] };
  } catch (error) {
    return { ok: false, refused: false, fields: [], error: error instanceof Error ? error.message : String(error) };
  }
}

/* ------------------------------------------------------------------------- *
 * 0530 - Settings import/export                                             *
 * ------------------------------------------------------------------------- */

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Coerce unknown settings to the typed shape, clamping ranges and dropping junk. */
export function sanitizeWorkspaceSettings(raw: unknown): WorkspaceSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const theme = src.theme === 'light' || src.theme === 'system' || src.theme === 'dark' ? src.theme : DEFAULT_WORKSPACE_SETTINGS.theme;
  const grid = src.snapGrid === 4 || src.snapGrid === 10 || src.snapGrid === 20 ? src.snapGrid : DEFAULT_WORKSPACE_SETTINGS.snapGrid;
  return {
    schemaVersion: WORKSPACE_SETTINGS_SCHEMA_VERSION,
    theme,
    editorFontSize: clampInt(src.editorFontSize, 8, 32, DEFAULT_WORKSPACE_SETTINGS.editorFontSize),
    autosaveMs: clampInt(src.autosaveMs, 500, 60000, DEFAULT_WORKSPACE_SETTINGS.autosaveMs),
    snapGrid: grid,
    showGrid: typeof src.showGrid === 'boolean' ? src.showGrid : DEFAULT_WORKSPACE_SETTINGS.showGrid,
    language: /^[a-z]{2}(-[A-Za-z]{2,8})?$/.test(String(src.language || '')) ? String(src.language) : DEFAULT_WORKSPACE_SETTINGS.language
  };
}

/** Serialize settings for transfer to another device. Credentials are never exported. */
export function exportWorkspaceSettings(settings: WorkspaceSettings, now = new Date(0)): string {
  assertNoCredentials(settings);
  const clean = sanitizeWorkspaceSettings(settings);
  return JSON.stringify({ schema: WORKSPACE_SETTINGS_SCHEMA, schemaVersion: WORKSPACE_SETTINGS_SCHEMA_VERSION, exportedAt: now.toISOString(), settings: clean }, null, 2);
}

export interface SettingsImportResult {
  ok: boolean;
  settings: WorkspaceSettings | null;
  errors: string[];
  warnings: string[];
}

/** Parse settings JSON from another device, refusing credentials and bad envelopes. */
export function importWorkspaceSettings(json: string): SettingsImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(json));
  } catch {
    return { ok: false, settings: null, errors: ['Settings file is not valid JSON.'], warnings };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, settings: null, errors: ['Settings file must contain an object.'], warnings };
  const envelope = parsed as Record<string, unknown>;
  const rawSettings = envelope.schema === WORKSPACE_SETTINGS_SCHEMA ? envelope.settings : parsed;
  const fields = findCredentialFields(rawSettings);
  if (fields.length) return { ok: false, settings: null, errors: [new CredentialStorageRefusedError(fields).message], warnings };
  if (envelope.schema !== undefined && envelope.schema !== WORKSPACE_SETTINGS_SCHEMA) {
    return { ok: false, settings: null, errors: [`Unknown settings schema "${String(envelope.schema)}".`], warnings };
  }
  if (typeof envelope.schemaVersion === 'number' && envelope.schemaVersion > WORKSPACE_SETTINGS_SCHEMA_VERSION) {
    warnings.push(`Settings schema v${envelope.schemaVersion} is newer than supported v${WORKSPACE_SETTINGS_SCHEMA_VERSION}; importing best-effort.`);
  }
  if (!rawSettings || typeof rawSettings !== 'object') errors.push('Settings payload is missing.');
  if (errors.length) return { ok: false, settings: null, errors, warnings };
  const settings = sanitizeWorkspaceSettings(rawSettings);
  return { ok: true, settings, errors, warnings };
}

export function loadWorkspaceSettings(storage: KeyValueStorageLike | null | undefined): WorkspaceSettings {
  try {
    const raw = storage ? storage.getItem(WORKSPACE_SETTINGS_KEY) : null;
    return raw ? sanitizeWorkspaceSettings(JSON.parse(raw)) : { ...DEFAULT_WORKSPACE_SETTINGS };
  } catch {
    return { ...DEFAULT_WORKSPACE_SETTINGS };
  }
}
