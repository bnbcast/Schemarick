/* Namespaced library collections, `.schemarick-lib.zip` bundles, referenced-part
 * deletion guard and the third-party import validation gate
 * (hardening domain 17: 0822 / 0837 / 0838). */

import { buildZip, crc32, sanitizeZipEntryName } from './zip.ts';

/* ------------------------------------------------------------------ */
/* STORE-only ZIP reader (pairs with zip.ts, which writes STORE)        */
/* ------------------------------------------------------------------ */

const LOCAL_HEADER_SIG = 0x04034b50;
const EOCD_SIG = 0x06054b50;

/** Read a STORE-method ZIP archive produced by `buildZip` into name → bytes. */
export function readStoredZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  let pos = 0;
  while (pos + 30 <= bytes.length && view.getUint32(pos, true) === LOCAL_HEADER_SIG) {
    const method = view.getUint16(pos + 8, true);
    const crc = view.getUint32(pos + 14, true);
    const size = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (dataStart + size > bytes.length) throw new Error('Truncated ZIP entry');
    if (method !== 0) throw new Error(`Unsupported ZIP compression method ${method} (only STORE is supported)`);
    const name = dec.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const data = bytes.subarray(dataStart, dataStart + size);
    if (crc32(data) !== crc) throw new Error(`CRC mismatch for ZIP entry "${name}"`);
    out.set(sanitizeZipEntryName(name), data);
    pos = dataStart + size;
  }
  if (bytes.length >= 22 && view.getUint32(bytes.length - 22, true) !== EOCD_SIG) {
    // Trailing central directory is allowed, but a missing EOCD means the archive is truncated.
    let found = false;
    for (let i = bytes.length - 22; i >= 0; i--) {
      if (view.getUint32(i, true) === EOCD_SIG) { found = true; break; }
    }
    if (!found) throw new Error('ZIP end-of-central-directory record not found');
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 0837: namespaced collections + exportable bundles                    */
/* ------------------------------------------------------------------ */

export interface CollectionPart {
  slug: string;
  name: string;
  /** Serialized symbol/footprint payload. */
  data: string;
  license?: string;
  attribution?: string;
}

export interface LibraryBundleManifest {
  format: 'schemarick-lib';
  formatVersion: 1;
  namespace: string;
  createdAt: string;
  parts: Array<{ slug: string; name: string; file: string; license?: string; attribution?: string }>;
}

export const LIB_BUNDLE_MANIFEST = 'manifest.json';
export const LIB_BUNDLE_PART_DIR = 'parts';

/** Namespaced collection: parts are addressed as `namespace:slug`. */
export class NamespacedLibrary {
  readonly namespace: string;
  private parts = new Map<string, CollectionPart>();

  constructor(namespace: string) {
    const clean = String(namespace ?? '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(clean)) throw new Error(`Invalid library namespace "${namespace}"`);
    this.namespace = clean;
  }

  key(slug: string): string { return `${this.namespace}:${slug}`; }

  add(part: CollectionPart): string {
    if (!/^[a-z0-9][a-z0-9._-]{0,127}$/i.test(part.slug)) throw new Error(`Invalid part slug "${part.slug}"`);
    this.parts.set(part.slug, { ...part });
    return this.key(part.slug);
  }

  get(slug: string): CollectionPart | null {
    return this.parts.get(slug) ?? null;
  }

  remove(slug: string): boolean { return this.parts.delete(slug); }
  list(): CollectionPart[] { return [...this.parts.values()].sort((a, b) => a.slug.localeCompare(b.slug)); }
  keys(): string[] { return this.list().map((p) => this.key(p.slug)); }
}

export interface LibraryBundle {
  manifest: LibraryBundleManifest;
  parts: CollectionPart[];
}

/** Export a namespaced collection as a deterministic `.schemarick-lib.zip` byte bundle. */
export function buildLibraryBundle(collection: NamespacedLibrary, createdAt: string = '2026-01-01T00:00:00.000Z'): Uint8Array {
  const parts = collection.list();
  const manifest: LibraryBundleManifest = {
    format: 'schemarick-lib',
    formatVersion: 1,
    namespace: collection.namespace,
    createdAt,
    parts: parts.map((p) => ({
      slug: p.slug,
      name: p.name,
      file: `${LIB_BUNDLE_PART_DIR}/${p.slug}.json`,
      ...(p.license ? { license: p.license } : {}),
      ...(p.attribution ? { attribution: p.attribution } : {})
    }))
  };
  const entries = [
    { name: LIB_BUNDLE_MANIFEST, content: JSON.stringify(manifest, null, 2) + '\n' },
    ...parts.map((p) => ({ name: `${LIB_BUNDLE_PART_DIR}/${p.slug}.json`, content: p.data }))
  ];
  return buildZip(entries, { deterministic: true });
}

export interface ParsedLibraryBundle {
  ok: boolean;
  bundle: LibraryBundle | null;
  errors: string[];
}

/** Validate and read a `.schemarick-lib.zip` bundle (path traversal, manifest, part files). */
export function parseLibraryBundle(bytes: Uint8Array): ParsedLibraryBundle {
  const errors: string[] = [];
  let files: Map<string, Uint8Array>;
  try {
    files = readStoredZip(bytes);
  } catch (err) {
    return { ok: false, bundle: null, errors: [`Unreadable bundle: ${(err as Error).message}`] };
  }
  const manifestBytes = files.get(LIB_BUNDLE_MANIFEST);
  if (!manifestBytes) return { ok: false, bundle: null, errors: ['Bundle is missing manifest.json'] };
  let manifest: LibraryBundleManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as LibraryBundleManifest;
  } catch {
    return { ok: false, bundle: null, errors: ['manifest.json is not valid JSON'] };
  }
  if (manifest.format !== 'schemarick-lib') errors.push(`Unknown bundle format "${String(manifest.format)}"`);
  if (manifest.formatVersion !== 1) errors.push(`Unsupported bundle version ${String(manifest.formatVersion)}`);
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(String(manifest.namespace ?? ''))) errors.push(`Invalid namespace "${String(manifest.namespace)}"`);
  if (!Array.isArray(manifest.parts)) errors.push('manifest.parts must be an array');
  const parts: CollectionPart[] = [];
  const dec = new TextDecoder();
  for (const entry of Array.isArray(manifest.parts) ? manifest.parts : []) {
    const file = sanitizeZipEntryName(String(entry.file ?? ''));
    if (!file.startsWith(`${LIB_BUNDLE_PART_DIR}/`)) { errors.push(`Part "${entry.slug}" points outside ${LIB_BUNDLE_PART_DIR}/`); continue; }
    const data = files.get(file);
    if (!data) { errors.push(`Part "${entry.slug}" file "${file}" is missing from the archive`); continue; }
    parts.push({
      slug: String(entry.slug), name: String(entry.name), data: dec.decode(data),
      ...(entry.license ? { license: entry.license } : {}),
      ...(entry.attribution ? { attribution: entry.attribution } : {})
    });
  }
  if (errors.length) return { ok: false, bundle: null, errors };
  return { ok: true, bundle: { manifest, parts }, errors: [] };
}

/* ------------------------------------------------------------------ */
/* 0838: referenced-part deletion guard                                 */
/* ------------------------------------------------------------------ */

export interface ProjectPartReferences {
  projectId: string;
  slugs: string[];
}

export interface DeletionCheck {
  allowed: boolean;
  references: ProjectPartReferences[];
  reason: string;
  replacement?: string;
}

/**
 * Deleting a library part referenced by an open project is blocked unless a
 * safe replacement part is supplied.
 */
export function checkPartDeletion(
  slug: string,
  projects: readonly ProjectPartReferences[],
  opts: { replacement?: string; replacementExists?: boolean } = {}
): DeletionCheck {
  const references = projects
    .filter((p) => p.slugs.includes(slug))
    .map((p) => ({ projectId: p.projectId, slugs: p.slugs.filter((s) => s === slug) }));
  if (references.length === 0) return { allowed: true, references: [], reason: 'Part is not referenced by any open project.' };
  if (!opts.replacement) {
    return { allowed: false, references, reason: `Part "${slug}" is referenced by ${references.length} project(s); provide a replacement first.` };
  }
  if (opts.replacement === slug) {
    return { allowed: false, references, reason: 'Replacement must differ from the part being deleted.' };
  }
  if (opts.replacementExists === false) {
    return { allowed: false, references, reason: `Replacement "${opts.replacement}" does not exist in the library.` };
  }
  return { allowed: true, references, reason: `Referenced part can be replaced by "${opts.replacement}".`, replacement: opts.replacement };
}

/* ------------------------------------------------------------------ */
/* 0822: third-party import validation gate                             */
/* ------------------------------------------------------------------ */

export type ThirdPartyFormat = 'snapeda' | 'ultra-librarian' | 'kicad' | 'samacsys' | 'unknown';

export interface ImportFile {
  name: string;
  content: string;
}

export interface ThirdPartyImportResult {
  ok: boolean;
  format: ThirdPartyFormat;
  errors: string[];
  warnings: string[];
  pinCount: number | null;
  padCount: number | null;
  files: string[];
}

const MAX_IMPORT_FILE_BYTES = 8 * 1024 * 1024;
const BLOCKED_EXTENSIONS = /\.(exe|dll|bat|cmd|ps1|sh|js|mjs|py|scr|msi|jar|com)$/i;

/** Detect the vendor format of an imported part package from its file names. */
export function detectThirdPartyFormat(files: readonly ImportFile[]): ThirdPartyFormat {
  const names = files.map((f) => f.name.toLowerCase());
  if (names.some((n) => n.endsWith('.bxl')) || files.some((f) => /ultra\s*librarian/i.test(f.content.slice(0, 4096)))) return 'ultra-librarian';
  if (names.some((n) => n.endsWith('.kicad_sym') || n.endsWith('.kicad_mod') || n.endsWith('.lib') || n.endsWith('.pretty'))) return 'kicad';
  if (names.some((n) => n.endsWith('.snp') || n.includes('snapeda'))) return 'snapeda';
  if (names.some((n) => n.endsWith('.schlib') || n.endsWith('.pcblib') || n.includes('samacsys'))) return 'samacsys';
  return 'unknown';
}

function countMatches(text: string, re: RegExp): number {
  let count = 0;
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  while (global.exec(text) !== null) { count++; if (count > 100_000) break; }
  return count;
}

/**
 * Gate third-party parts (SnapEDA, Ultra Librarian, KiCad, SamacSys) before they
 * enter the library: paths, executable payloads, oversized files, pin/pad sanity.
 */
export function validateThirdPartyImport(files: readonly ImportFile[], opts: { expectedPinCount?: number } = {}): ThirdPartyImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (files.length === 0) return { ok: false, format: 'unknown', errors: ['No files supplied'], warnings, pinCount: null, padCount: null, files: [] };
  const format = detectThirdPartyFormat(files);
  if (format === 'unknown') errors.push('Unrecognized import format (expected SnapEDA, Ultra Librarian, KiCad or SamacSys)');
  const seen = new Set<string>();
  let pinCount: number | null = null;
  let padCount: number | null = null;
  for (const file of files) {
    const safe = sanitizeZipEntryName(file.name);
    if (safe !== file.name.replace(/\\/g, '/')) errors.push(`Unsafe import path "${file.name}"`);
    if (seen.has(safe.toLowerCase())) errors.push(`Duplicate import file "${safe}"`);
    seen.add(safe.toLowerCase());
    if (BLOCKED_EXTENSIONS.test(safe)) errors.push(`Executable/script payloads are not allowed: "${safe}"`);
    const bytes = new TextEncoder().encode(file.content).length;
    if (bytes > MAX_IMPORT_FILE_BYTES) errors.push(`File "${safe}" exceeds ${MAX_IMPORT_FILE_BYTES} bytes`);
    if (/<script\b|javascript:|data:text\/html/i.test(file.content)) errors.push(`Scriptable content found in "${safe}"`);
    if (/(?:[A-Za-z]:\\Users\\|\/home\/[^/\s]+\/|\/Users\/[^/\s]+\/)/.test(file.content)) warnings.push(`Absolute local path leaked by "${safe}"`);
    if (/\.(kicad_sym|lib|schlib)$/i.test(safe)) {
      const pins = countMatches(file.content, /\(pin\s|\bX\s+\S+\s+\d+\s+\d+\s+\d+\s+[A-Z]/);
      if (pins > 0) pinCount = Math.max(pinCount ?? 0, pins);
      if (!/symbol|DEF\s|EESchema/i.test(file.content)) errors.push(`"${safe}" does not contain a recognizable symbol definition`);
    }
    if (/\.(kicad_mod|pretty|pcblib)$/i.test(safe)) {
      const pads = countMatches(file.content, /\(pad\s+"?[A-Za-z0-9_]+"?/);
      if (pads > 0) padCount = Math.max(padCount ?? 0, pads);
      if (pads === 0) errors.push(`"${safe}" contains no pads`);
    }
  }
  if (pinCount !== null && padCount !== null && pinCount > 0 && padCount > 0 && pinCount !== padCount) {
    errors.push(`Symbol pin count (${pinCount}) does not match footprint pad count (${padCount})`);
  }
  if (opts.expectedPinCount !== undefined) {
    const actual = pinCount ?? padCount;
    if (actual !== null && actual !== opts.expectedPinCount) errors.push(`Expected ${opts.expectedPinCount} pins but import has ${actual}`);
  }
  if (opts.expectedPinCount !== undefined && pinCount === null && padCount === null) warnings.push('No pins or pads were found to validate against the expected count');
  return { ok: errors.length === 0, format, errors, warnings, pinCount, padCount, files: files.map((f) => sanitizeZipEntryName(f.name)) };
}
