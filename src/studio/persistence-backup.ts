/* Workspace backup export/restore (0522) built on the in-memory ZIP writer.
 * Every entry is CRC32-checked on restore, the manifest records counts and
 * byte sizes, and Unicode names round-trip exactly (0544). Pure functions so
 * the whole path is testable in Node.
 */
import { buildZip, crc32, sanitizeZipEntryName } from './zip.ts';
import { inspectZip } from './interop-xml.ts';

export const WORKSPACE_BACKUP_SCHEMA = 'schemarick-workspace-backup';
export const WORKSPACE_BACKUP_SCHEMA_VERSION = 1;
const MANIFEST_PATH = 'manifest.json';
const PROJECTS_PATH = 'workspace/projects.json';
const SETTINGS_PATH = 'workspace/settings.json';
const ASSET_PREFIX = 'workspace/assets/';

export interface WorkspaceBackupEntry {
  path: string;
  kind: 'projects' | 'settings' | 'asset';
  /** Logical name (original asset filename) when it differs from the ZIP path. */
  name?: string;
  bytes: number;
  crc32: number;
}

export interface WorkspaceBackupManifest {
  schema: typeof WORKSPACE_BACKUP_SCHEMA;
  schemaVersion: number;
  createdAt: string;
  appVersion: string;
  entries: WorkspaceBackupEntry[];
  counts: { projects: number; assets: number };
}

export interface WorkspaceBackupInput {
  projects: unknown[];
  settings?: unknown;
  assets?: Array<{ name: string; content: string | Uint8Array }>;
  createdAt?: string;
  appVersion?: string;
}

export interface WorkspaceBackupResult {
  zip: Uint8Array | null;
  manifest: WorkspaceBackupManifest | null;
  entryNames: string[];
  errors: string[];
}

/** Export all projects, settings and assets as a single deterministic `.zip` backup. */
export function buildWorkspaceBackup(input: WorkspaceBackupInput): WorkspaceBackupResult {
  const errors: string[] = [];
  const entries: Array<{ name: string; content: string | Uint8Array }> = [];
  const manifestEntries: WorkspaceBackupEntry[] = [];
  const enc = new TextEncoder();
  const add = (path: string, kind: WorkspaceBackupEntry['kind'], content: string | Uint8Array, logicalName?: string): void => {
    const bytes = typeof content === 'string' ? enc.encode(content) : content;
    entries.push({ name: path, content });
    manifestEntries.push({
      path,
      kind,
      ...(logicalName ? { name: logicalName } : {}),
      bytes: bytes.byteLength,
      crc32: crc32(bytes)
    });
  };
  const projects = Array.isArray(input.projects) ? input.projects : [];
  if (!Array.isArray(input.projects)) errors.push('projects must be an array; exporting an empty workspace.');
  const assets = input.assets ?? [];
  try {
    add(PROJECTS_PATH, 'projects', JSON.stringify(projects));
    if (input.settings !== undefined) add(SETTINGS_PATH, 'settings', JSON.stringify(input.settings));
    const used = new Set<string>([MANIFEST_PATH, PROJECTS_PATH, SETTINGS_PATH]);
    for (const asset of assets) {
      const safe = String(asset.name || 'unnamed.bin').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.\.\//g, '_');
      let path = ASSET_PREFIX + (safe || 'unnamed.bin');
      let n = 2;
      while (used.has(path)) path = ASSET_PREFIX + `${n++}-` + (safe || 'unnamed.bin');
      used.add(path);
      add(path, 'asset', asset.content, asset.name);
    }
    const manifest: WorkspaceBackupManifest = {
      schema: WORKSPACE_BACKUP_SCHEMA,
      schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
      createdAt: input.createdAt ?? new Date(0).toISOString(),
      appVersion: input.appVersion ?? '0.0.0',
      entries: manifestEntries,
      counts: { projects: projects.length, assets: assets.length }
    };
    add(MANIFEST_PATH, 'projects', JSON.stringify(manifest));
    const zip = buildZip(entries);
    const check = inspectZip(zip);
    if (!check.ok) errors.push(...check.errors);
    return { zip: errors.length ? null : zip, manifest, entryNames: entries.map((e) => e.name).sort(), errors };
  } catch (error) {
    errors.push(`Workspace backup failed: ${error instanceof Error ? error.message : String(error)}`);
    return { zip: null, manifest: null, entryNames: [], errors };
  }
}

export interface RestoredWorkspace {
  manifest: WorkspaceBackupManifest | null;
  projects: unknown[];
  settings: unknown | null;
  assets: Record<string, Uint8Array>;
  entries: string[];
  errors: string[];
  warnings: string[];
}

function readStoredEntry(bytes: Uint8Array, localOffset: number, uncompressedSize: number): Uint8Array | null {
  if (localOffset + 30 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(localOffset, true) !== 0x04034b50) return null;
  const nameLen = view.getUint16(localOffset + 26, true);
  const extraLen = view.getUint16(localOffset + 28, true);
  const start = localOffset + 30 + nameLen + extraLen;
  if (start + uncompressedSize > bytes.length) return null;
  return bytes.subarray(start, start + uncompressedSize);
}

function isManifest(v: unknown): v is WorkspaceBackupManifest {
  if (!v || typeof v !== 'object') return false;
  const m = v as Partial<WorkspaceBackupManifest>;
  return m.schema === WORKSPACE_BACKUP_SCHEMA && typeof m.schemaVersion === 'number' && Array.isArray(m.entries);
}

/** Read a workspace backup, verifying the manifest and every entry checksum. */
export function restoreWorkspaceBackup(bytes: Uint8Array): RestoredWorkspace {
  const out: RestoredWorkspace = { manifest: null, projects: [], settings: null, assets: {}, entries: [], errors: [], warnings: [] };
  const zip = inspectZip(bytes);
  out.entries = zip.entries.map((e) => e.safeName);
  out.errors.push(...zip.errors);
  out.warnings.push(...zip.warnings);
  if (zip.errors.length) return out;
  const decoder = new TextDecoder();
  const payloads = new Map<string, Uint8Array>();
  for (const entry of zip.entries) {
    if (entry.isDirectory) continue;
    if (entry.method !== 0) { out.errors.push(`Entry "${entry.name}" is compressed; only STORE backups are supported.`); continue; }
    const data = readStoredEntry(bytes, entry.localOffset, entry.uncompressedSize);
    if (!data) { out.errors.push(`Entry "${entry.name}" could not be read.`); continue; }
    if (crc32(data) !== entry.crc32) { out.errors.push(`Entry "${entry.name}" failed CRC32 verification.`); continue; }
    payloads.set(entry.safeName, data);
  }
  const manifestRaw = payloads.get(MANIFEST_PATH);
  if (!manifestRaw) { out.errors.push('Backup is missing manifest.json.'); return out; }
  try {
    const manifest = JSON.parse(decoder.decode(manifestRaw));
    if (!isManifest(manifest)) { out.errors.push('Backup manifest is not a Schemarick workspace manifest.'); return out; }
    out.manifest = manifest;
    if (manifest.schemaVersion > WORKSPACE_BACKUP_SCHEMA_VERSION) out.warnings.push(`Backup schema v${manifest.schemaVersion} is newer than supported v${WORKSPACE_BACKUP_SCHEMA_VERSION}; restoring best-effort.`);
  } catch {
    out.errors.push('Backup manifest is not valid JSON.');
    return out;
  }
  const manifest = out.manifest;
  for (const entry of manifest.entries) {
    const data = payloads.get(entry.path);
    if (!data) { out.errors.push(`Backup entry "${entry.path}" listed in the manifest is missing.`); continue; }
    if (entry.crc32 !== crc32(data)) { out.errors.push(`Backup entry "${entry.path}" checksum mismatch.`); continue; }
    if (entry.kind === 'projects' && entry.path === PROJECTS_PATH) {
      try {
        const parsed = JSON.parse(decoder.decode(data));
        if (Array.isArray(parsed)) out.projects = parsed;
        else out.errors.push('projects.json is not an array.');
      } catch {
        out.errors.push('projects.json is not valid JSON.');
      }
    } else if (entry.kind === 'settings' && entry.path === SETTINGS_PATH) {
      try { out.settings = JSON.parse(decoder.decode(data)); } catch { out.errors.push('settings.json is not valid JSON.'); }
    } else if (entry.kind === 'asset') {
      // The manifest name is untrusted input: sanitize before handing it to callers.
      const logical = sanitizeZipEntryName(entry.name ?? entry.path.slice(ASSET_PREFIX.length));
      out.assets[logical] = data;
    }
  }
  if (manifest.counts.projects !== out.projects.length) {
    out.warnings.push(`Manifest lists ${manifest.counts.projects} projects but ${out.projects.length} were restored.`);
  }
  return out;
}
