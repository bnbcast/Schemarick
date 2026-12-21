/* Project archives, 3D model quarantine, format compatibility matrix, lossy
 * export warnings, IPC-2581/ODB++ industrial validation hooks and interop
 * timing diagnostics. Strict TS, zero deps.
 */

import { crc32, buildZip, sanitizeZipEntryName } from './zip.ts';
import { inspectZip, type ZipInspection } from './interop-xml.ts';
import { stripLocalPaths } from './interop-data.ts';
import { logEvent } from './diagnostics.ts';
import { reportCaughtError } from './error-reporting.ts';

/* ------------------------------------------------------------------------- *
 * Shareable project archives (.schemarick.zip)                              *
 * ------------------------------------------------------------------------- */

export interface ProjectArchiveInput {
  project: { name: string; data: unknown; version?: string };
  customParts?: Array<{ name: string; data: unknown }>;
  assets?: Array<{ name: string; content: string | Uint8Array }>;
  createdAt?: string;
  appVersion?: string;
}

export interface ProjectArchiveManifestEntry { path: string; kind: 'project' | 'part' | 'asset'; bytes: number; crc32: number }

export interface ProjectArchiveManifest {
  schema: 'schemarick-archive';
  schemaVersion: 1;
  appVersion: string;
  createdAt: string;
  project: string;
  projectVersion: string | null;
  entries: ProjectArchiveManifestEntry[];
  counts: { parts: number; assets: number };
}

export interface ProjectArchiveResult {
  zip: Uint8Array;
  manifest: ProjectArchiveManifest | null;
  entryNames: string[];
  warnings: string[];
  errors: string[];
}

/** Deterministic JSON (sorted keys) so archive bytes are reproducible. */
export function stableJsonStringify(value: unknown): string {
  const seen = new Set<object>();
  const render = (v: unknown): string => {
    if (v === null || typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v);
    if (typeof v === 'string') return JSON.stringify(v);
    if (v === undefined) return 'null';
    if (typeof v === 'bigint') return JSON.stringify(v.toString());
    if (typeof v === 'function' || typeof v === 'symbol') return 'null';
    if (typeof v === 'object') {
      if (seen.has(v)) throw new Error('Cannot serialize circular data.');
      seen.add(v);
      let out: string;
      if (Array.isArray(v)) out = `[${v.map(render).join(',')}]`;
      else {
        const obj = v as Record<string, unknown>;
        out = `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${render(obj[k])}`).join(',')}}`;
      }
      seen.delete(v);
      return out;
    }
    return 'null';
  };
  return render(value);
}

const MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;
const MAX_ARCHIVE_PARTS = 512;
const MAX_ARCHIVE_ASSETS = 1024;

function uniqueEntryName(used: Set<string>, name: string): string {
  if (!used.has(name)) { used.add(name); return name; }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let n = 2;
  while (used.has(`${stem}__${n}${ext}`)) n++;
  const candidate = `${stem}__${n}${ext}`;
  used.add(candidate);
  return candidate;
}

/**
 * Build a shareable `.schemarick.zip` containing project JSON, custom parts,
 * assets and a version manifest. Entry names are zip-slip sanitized but keep
 * Unicode and spaces; local filesystem paths are stripped from project data.
 */
export function buildProjectArchive(input: ProjectArchiveInput): ProjectArchiveResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const entries: Array<{ name: string; content: string | Uint8Array }> = [];
  const manifestEntries: ProjectArchiveManifestEntry[] = [];
  const used = new Set<string>();
  const addEntry = (rawName: string, kind: ProjectArchiveManifestEntry['kind'], content: string | Uint8Array): void => {
    const sanitized = sanitizeZipEntryName(rawName);
    if (sanitized !== rawName.replace(/\\/g, '/')) warnings.push(`Archive path "${rawName}" sanitized to "${sanitized}".`);
    const name = uniqueEntryName(used, sanitized);
    if (name !== sanitized) warnings.push(`Duplicate archive entry "${sanitized}" renamed to "${name}".`);
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content).length : content.byteLength;
    entries.push({ name, content });
    manifestEntries.push({ path: name, kind, bytes, crc32: crc32(typeof content === 'string' ? new TextEncoder().encode(content) : content) });
  };
  try {
    const projectJson = stableJsonStringify({
      name: input.project.name,
      version: input.project.version ?? null,
      data: input.project.data
    });
    const stripped = stripLocalPaths(projectJson);
    if (stripped.stripped.length) warnings.push(`Stripped ${stripped.stripped.length} local filesystem path(s) from project JSON.`);
    addEntry('project.json', 'project', stripped.text);
    const parts = input.customParts ?? [];
    const assets = input.assets ?? [];
    if (parts.length > MAX_ARCHIVE_PARTS) errors.push(`Too many custom parts (${parts.length} > ${MAX_ARCHIVE_PARTS}).`);
    if (assets.length > MAX_ARCHIVE_ASSETS) errors.push(`Too many assets (${assets.length} > ${MAX_ARCHIVE_ASSETS}).`);
    for (const part of parts.slice(0, MAX_ARCHIVE_PARTS)) {
      const safe = part.name.replace(/[\\/]/g, '_').replace(/\.json$/i, '');
      addEntry(`parts/${safe || 'unnamed'}.json`, 'part', stableJsonStringify(part.data));
    }
    for (const asset of assets.slice(0, MAX_ARCHIVE_ASSETS)) {
      addEntry(`assets/${asset.name || 'unnamed.bin'}`, 'asset', asset.content);
    }
    const totalBytes = manifestEntries.reduce((sum, e) => sum + e.bytes, 0);
    if (totalBytes > MAX_ARCHIVE_BYTES) errors.push(`Archive contents total ${totalBytes} bytes, exceeding the ${MAX_ARCHIVE_BYTES}-byte limit.`);
    const manifest: ProjectArchiveManifest = {
      schema: 'schemarick-archive',
      schemaVersion: 1,
      appVersion: input.appVersion ?? '0.0.0',
      createdAt: input.createdAt ?? new Date(0).toISOString(),
      project: input.project.name,
      projectVersion: input.project.version ?? null,
      entries: manifestEntries,
      counts: { parts: Math.min(parts.length, MAX_ARCHIVE_PARTS), assets: Math.min(assets.length, MAX_ARCHIVE_ASSETS) }
    };
    addEntry('manifest.json', 'project', stableJsonStringify(manifest));
    if (errors.length) return { zip: new Uint8Array(), manifest, entryNames: [], warnings, errors };
    const zip = buildZip(entries);
    const check = inspectZip(zip);
    if (!check.ok) errors.push(...check.errors);
    return { zip, manifest, entryNames: entries.map((e) => e.name).sort(), warnings, errors };
  } catch (error) {
    errors.push(`Archive build failed: ${error instanceof Error ? error.message : String(error)}`);
    return { zip: new Uint8Array(), manifest: null, entryNames: [], warnings, errors };
  }
}

export interface ProjectArchiveContent {
  manifest: ProjectArchiveManifest | null;
  project: unknown;
  parts: Record<string, unknown>;
  assets: Record<string, Uint8Array>;
  entries: string[];
  zip: ZipInspection | null;
  warnings: string[];
  errors: string[];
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

/** Read back a `.schemarick.zip` after validating the ZIP (zip-slip, bombs). */
export function readProjectArchive(bytes: Uint8Array): ProjectArchiveContent {
  const out: ProjectArchiveContent = { manifest: null, project: null, parts: {}, assets: {}, entries: [], zip: null, warnings: [], errors: [] };
  const zip = inspectZip(bytes);
  out.zip = zip;
  out.errors.push(...zip.errors);
  out.warnings.push(...zip.warnings);
  out.entries = zip.entries.map((e) => e.safeName);
  if (zip.errors.length) return out;
  const decoder = new TextDecoder();
  for (const entry of zip.entries) {
    if (entry.isDirectory) continue;
    if (entry.method !== 0) { out.errors.push(`Entry "${entry.name}" uses compression method ${entry.method}; only STORE is supported for in-memory reads.`); continue; }
    const data = readStoredEntry(bytes, entry.localOffset, entry.uncompressedSize);
    if (!data) { out.errors.push(`Entry "${entry.name}" could not be read from the archive.`); continue; }
    const text = decoder.decode(data);
    try {
      if (entry.safeName === 'manifest.json') out.manifest = JSON.parse(text) as ProjectArchiveManifest;
      else if (entry.safeName === 'project.json') out.project = JSON.parse(text);
      else if (entry.safeName.startsWith('parts/')) out.parts[entry.safeName.slice(6)] = JSON.parse(text);
      else if (entry.safeName.startsWith('assets/')) out.assets[entry.safeName.slice(7)] = data;
    } catch (error) {
      out.errors.push(`Entry "${entry.name}" is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!out.manifest) out.errors.push('Archive is missing manifest.json.');
  else if (out.manifest.schema !== 'schemarick-archive') out.errors.push(`Unknown archive schema "${String(out.manifest.schema)}".`);
  else if (out.manifest.schemaVersion > 1) out.warnings.push(`Archive schema version ${out.manifest.schemaVersion} is newer than supported (1); reading best-effort.`);
  if (out.project === null) out.errors.push('Archive is missing project.json.');
  return out;
}

/* ------------------------------------------------------------------------- *
 * 3D model quarantine                                                       *
 * ------------------------------------------------------------------------- */

export type Model3dFormat = 'step' | 'obj' | 'gltf' | 'glb';

export interface Model3dValidation {
  ok: boolean;
  quarantined: boolean;
  format: Model3dFormat | 'unknown';
  errors: string[];
  warnings: string[];
  byteLength: number;
  stats: { vertices?: number; faces?: number; meshes?: number; nodes?: number };
}

function detect3dFormat(name: string, bytes: Uint8Array): Model3dFormat | 'unknown' {
  const ext = (/\.([A-Za-z0-9]+)$/.exec(name)?.[1] ?? '').toLowerCase();
  if (ext === 'step' || ext === 'stp') return 'step';
  if (ext === 'obj') return 'obj';
  if (ext === 'gltf') return 'gltf';
  if (ext === 'glb') return 'glb';
  if (bytes.length >= 4 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) return 'glb';
  const head = new TextDecoder().decode(bytes.subarray(0, 64)).trimStart();
  if (head.startsWith('ISO-10303-21')) return 'step';
  if (head.startsWith('{')) return 'gltf';
  if (/^(#|v\s|o\s|mtllib)/.test(head)) return 'obj';
  return 'unknown';
}

function validateGltfJson(text: string): { errors: string[]; warnings: string[]; stats: Model3dValidation['stats'] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { errors: [`glTF JSON is malformed: ${error instanceof Error ? error.message : String(error)}`], warnings, stats: {} };
  }
  const asset = parsed && typeof parsed === 'object' ? (parsed as { asset?: { version?: unknown } }).asset : undefined;
  const version = asset && typeof asset.version === 'string' ? asset.version : null;
  if (!version) errors.push('glTF is missing asset.version.');
  else if (!/^2\./.test(version)) warnings.push(`glTF version ${version} is not 2.x; parsing best-effort.`);
  const doc = parsed as { meshes?: unknown[]; nodes?: unknown[]; buffers?: Array<{ uri?: string }>; scenes?: unknown[] };
  if (!Array.isArray(doc.meshes) || doc.meshes.length === 0) warnings.push('glTF has no meshes.');
  for (const buffer of doc.buffers ?? []) {
    if (typeof buffer?.uri === 'string' && /^https?:/i.test(buffer.uri)) warnings.push(`glTF references an external buffer "${buffer.uri}"; it will not be fetched.`);
  }
  return { errors, warnings, stats: { meshes: Array.isArray(doc.meshes) ? doc.meshes.length : 0, nodes: Array.isArray(doc.nodes) ? doc.nodes.length : 0 } };
}

/**
 * Validate an imported STEP/OBJ/glTF/GLB model and quarantine it on any
 * structural error. Never throws, so the 3D viewer cannot crash on bad data.
 */
export function validate3dModel(name: string, bytes: Uint8Array, opts?: { maxBytes?: number }): Model3dValidation {
  const maxBytes = opts?.maxBytes ?? 256 * 1024 * 1024;
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats: Model3dValidation['stats'] = {};
  const byteLength = bytes?.byteLength ?? 0;
  const format = detect3dFormat(name, bytes ?? new Uint8Array());
  const fail = (): Model3dValidation => ({ ok: false, quarantined: true, format, errors, warnings, byteLength, stats });
  if (byteLength === 0) { errors.push('3D model is empty.'); return fail(); }
  if (byteLength > maxBytes) { errors.push(`3D model is ${byteLength} bytes, exceeding the ${maxBytes}-byte limit.`); return fail(); }
  if (format === 'unknown') { errors.push('Unrecognized 3D model format (expected STEP, OBJ, glTF or GLB).'); return fail(); }
  const decoder = new TextDecoder();
  if (format === 'step') {
    const text = decoder.decode(bytes);
    if (!text.trimStart().startsWith('ISO-10303-21;')) errors.push('STEP file is missing the ISO-10303-21 header.');
    if (!text.includes('END-ISO-10303-21;')) errors.push('STEP file is missing the END-ISO-10303-21 trailer (truncated?).');
    if (!text.includes('DATA;')) errors.push('STEP file has no DATA section.');
    const entities = (text.match(/#\d+\s*=/g) ?? []).length;
    if (entities === 0) warnings.push('STEP file declares no entities.');
  } else if (format === 'obj') {
    const text = decoder.decode(bytes);
    const lines = text.split(/\r?\n/);
    if (lines.length > 2_000_000) errors.push('OBJ has more than 2 million lines.');
    let vertexCount = 0;
    let faceCount = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = (lines[i] ?? '').trim();
      if (line.startsWith('v ')) {
        const nums = line.slice(2).trim().split(/\s+/).map(Number);
        if (nums.length < 3 || nums.slice(0, 3).some((n) => !Number.isFinite(n))) { errors.push(`OBJ vertex on line ${i + 1} is invalid.`); break; }
        vertexCount++;
      } else if (line.startsWith('f ')) {
        faceCount++;
        const indices = line.slice(2).trim().split(/\s+/).map((token) => Number.parseInt(token.split('/')[0] ?? '', 10));
        for (const idx of indices) {
          const resolved = idx < 0 ? vertexCount + idx + 1 : idx;
          if (!Number.isFinite(idx) || idx === 0 || resolved > vertexCount) { errors.push(`OBJ face on line ${i + 1} references a missing vertex (${idx}).`); break; }
        }
      }
    }
    if (!vertexCount) errors.push('OBJ has no vertices.');
    stats.vertices = vertexCount;
    stats.faces = faceCount;
  } else if (format === 'gltf') {
    const result = validateGltfJson(decoder.decode(bytes));
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    Object.assign(stats, result.stats);
  } else {
    if (bytes.length < 20) errors.push('GLB is truncated.');
    else {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const magic = view.getUint32(0, true);
      const version = view.getUint32(4, true);
      const declared = view.getUint32(8, true);
      if (magic !== 0x46546c67) errors.push('GLB magic is invalid.');
      if (version !== 2) warnings.push(`GLB version ${version} is not 2.`);
      if (declared !== bytes.length) errors.push(`GLB declares ${declared} bytes but the file is ${bytes.length}.`);
      const jsonLen = view.getUint32(12, true);
      const jsonType = view.getUint32(16, true);
      if (jsonType !== 0x4e4f534a) errors.push('GLB first chunk is not JSON.');
      if (20 + jsonLen <= bytes.length) {
        const result = validateGltfJson(decoder.decode(bytes.subarray(20, 20 + jsonLen)));
        errors.push(...result.errors);
        warnings.push(...result.warnings);
        Object.assign(stats, result.stats);
      } else errors.push('GLB JSON chunk runs past the file end.');
    }
  }
  return { ok: errors.length === 0, quarantined: errors.length > 0, format, errors, warnings, byteLength, stats };
}

export interface Custom3dModelAsset { name: string; bytes: Uint8Array }

export interface Quarantined3dModelAsset {
  name: string;
  byteLength: number;
  format: Model3dFormat | 'unknown';
  errors: string[];
}

export interface Model3dQuarantineResult {
  accepted: Array<{ name: string; byteLength: number; format: Model3dFormat; validation: Model3dValidation }>;
  quarantined: Quarantined3dModelAsset[];
  warnings: string[];
}

/**
 * Validate a batch of custom 3D models before they reach the viewer. Anything
 * malformed is quarantined with its errors; a validator that somehow throws is
 * caught as well, so `PcbPhotoAnd3DView` can never crash on bad model data.
 */
export function quarantine3dModelAssets(
  assets: readonly Custom3dModelAsset[],
  opts?: { maxBytes?: number }
): Model3dQuarantineResult {
  const accepted: Model3dQuarantineResult['accepted'] = [];
  const quarantined: Quarantined3dModelAsset[] = [];
  const warnings: string[] = [];
  for (const asset of assets) {
    const name = String(asset?.name ?? 'unnamed');
    const bytes = asset?.bytes ?? new Uint8Array();
    try {
      const validation = validate3dModel(name, bytes, opts);
      warnings.push(...validation.warnings.map((w) => `${name}: ${w}`));
      if (validation.ok && !validation.quarantined && validation.format !== 'unknown') {
        accepted.push({ name, byteLength: bytes.byteLength, format: validation.format, validation });
      } else {
        quarantined.push({ name, byteLength: bytes.byteLength, format: validation.format, errors: validation.errors.length ? validation.errors : ['Model was quarantined.'] });
      }
    } catch (error) {
      const reported = reportCaughtError('interop.model3d', error, { file: name });
      quarantined.push({ name, byteLength: bytes.byteLength, format: 'unknown', errors: [reported.message] });
    }
  }
  return { accepted, quarantined, warnings };
}

/* ------------------------------------------------------------------------- *
 * Format compatibility matrix                                               *
 * ------------------------------------------------------------------------- */

export interface FormatCompatibilityEntry {
  id: string;
  format: string;
  extensions: readonly string[];
  import: 'full' | 'partial' | 'none';
  export: 'full' | 'partial' | 'none';
  supported: readonly string[];
  approximated: readonly string[];
  unsupported: readonly string[];
  notes: string;
}

/** Documented per-format support matrix (kept in code so docs stay in sync). */
export const FORMAT_COMPATIBILITY_MATRIX: readonly FormatCompatibilityEntry[] = Object.freeze([
  {
    id: 'kicad-sch', format: 'KiCad schematic', extensions: ['kicad_sch'], import: 'full', export: 'full',
    supported: ['symbols', 'wires', 'buses', 'labels', 'hierarchical sheets', 'text effects', 'UUIDs', 'custom properties'],
    approximated: ['images', 'text boxes'], unsupported: ['unknown future tokens (preserved in vendorExt)'],
    notes: 'KiCad 6/7/8 S-expressions; unknown nodes are preserved verbatim.'
  },
  {
    id: 'kicad-pcb', format: 'KiCad PCB', extensions: ['kicad_pcb'], import: 'full', export: 'full',
    supported: ['footprints', 'pads', 'tracks', 'vias', 'zones', 'net codes', 'layers', 'Edge.Cuts', 'UUIDs'],
    approximated: ['dimensions', 'targets', '3D model references'], unsupported: ['unknown future tokens (preserved in vendorExt)'],
    notes: 'Layer table and user layers are mapped but original names are retained.'
  },
  {
    id: 'kicad-sym', format: 'KiCad symbol library', extensions: ['kicad_sym'], import: 'full', export: 'full',
    supported: ['symbols', 'pins', 'properties', 'units', 'extends'], approximated: [], unsupported: [],
    notes: 'Symbol-level import with property preservation.'
  },
  {
    id: 'kicad-mod', format: 'KiCad footprint', extensions: ['kicad_mod'], import: 'full', export: 'full',
    supported: ['pads', 'graphics', 'courtyard', 'fab layer', '3D model refs', 'properties'], approximated: ['3D models'],
    unsupported: [], notes: 'Footprints are validated for pad/drill/courtyard sanity after import.'
  },
  {
    id: 'fritzing-fzp', format: 'Fritzing part', extensions: ['fzp'], import: 'full', export: 'none',
    supported: ['metadata', 'properties', 'tags', 'connectors', 'views', 'buses'], approximated: ['inline SVG (sanitized)'],
    unsupported: ['binary view data'], notes: 'XML is parsed without DTD/entity resolution and SVG is sanitized.'
  },
  {
    id: 'fritzing-fzz', format: 'Fritzing bundle', extensions: ['fzz'], import: 'full', export: 'none',
    supported: ['ZIP validation', 'zip-slip rejection', 'symlink rejection', 'ratio-bomb limits'], approximated: [],
    unsupported: ['encrypted entries'], notes: 'Bundle entries are inspected before any extraction.'
  },
  {
    id: 'eagle', format: 'Eagle schematic/board/library', extensions: ['sch', 'brd', 'lbr'], import: 'partial', export: 'partial',
    supported: ['parts', 'elements', 'signals', 'wires', 'polygons', 'layers', 'rotations'], approximated: ['curved polygon edges'],
    unsupported: ['ULP-specific attributes'], notes: 'Units are validated (mm vs mil) and polygon winding polarity is reported.'
  },
  {
    id: 'gerber', format: 'Gerber RS-274X', extensions: ['gtl', 'gbl', 'gts', 'gbs', 'gto', 'gbo', 'gko', 'gm1'], import: 'partial', export: 'partial',
    supported: ['layer classification', 'X2 FileFunction', 'units', 'coordinate format', 'alignment checks', 'outline export'],
    approximated: ['apertures'], unsupported: ['net names', 'design rules', 'blind-via stackup metadata'],
    notes: 'Import classifies layers and validates that a set uses one unit and coordinate format.'
  },
  {
    id: 'excellon', format: 'Excellon drill', extensions: ['drl', 'xln', 'exc', 'nc'], import: 'partial', export: 'partial',
    supported: ['tool table', 'metric/inch units', 'coordinate format', 'layer classification'],
    approximated: [], unsupported: ['slot metadata'], notes: 'Drill files are cross-checked against the Gerber set units.'
  },
  {
    id: 'dxf', format: 'DXF mechanical', extensions: ['dxf'], import: 'full', export: 'full',
    supported: ['LINE', 'ARC', 'CIRCLE', 'LWPOLYLINE', 'POLYLINE', 'SPLINE', '$INSUNITS', 'closed loops'],
    approximated: ['SPLINE sampling'], unsupported: ['INSERT', 'HATCH', '3DSOLID', 'DIMENSION (flagged)'],
    notes: 'Unsupported entities are counted and reported, never silently dropped. Export writes exact $INSUNITS.'
  },
  {
    id: 'csv-bom', format: 'CSV/TSV BOM', extensions: ['csv', 'tsv'], import: 'full', export: 'full',
    supported: ['fuzzy column mapping', 'reference ranges', 'quantity validation', 'encoding detection'],
    approximated: [], unsupported: ['proprietary PLM columns (kept as unmapped)'],
    notes: 'UTF-8/BOM, Latin-1 and Windows-1252 are preserved; a validation preview is returned before commit.'
  },
  {
    id: 'spice', format: 'SPICE netlist', extensions: ['cir', 'lib', 'sub', 'mod'], import: 'full', export: 'full',
    supported: ['.include/.inc/.lib inlining', 'section extraction', 'cycle detection', 'depth/file/line/byte limits'],
    approximated: [], unsupported: [], notes: 'Recursive include bombs terminate with structured errors.'
  },
  {
    id: 'arduino', format: 'Arduino/PlatformIO sketch', extensions: ['ino', 'h', 'cpp', 'c'], import: 'full', export: 'partial',
    supported: ['folder structure', 'main .ino detection', '#include dependencies', 'platformio.ini boards/platforms'],
    approximated: [], unsupported: ['precompiled libraries'],
    notes: 'Paths are zip-slip sanitized and binary files are skipped.'
  },
  {
    id: 'capture', format: 'Logic analyzer / scope capture', extensions: ['json', 'csv'], import: 'full', export: 'none',
    supported: ['JSON sample arrays/objects', 'CSV time+channels', 'time-unit detection', 'monotonic timestamp validation'],
    approximated: [], unsupported: ['proprietary binary captures'], notes: 'Timestamps must be finite, non-negative and monotonic.'
  },
  {
    id: 'vcd', format: 'Value Change Dump', extensions: ['vcd'], import: 'full', export: 'full',
    supported: ['$var', '$timescale', '$dumpvars', 'scalar and vector changes', 'GTKWave/PulseView syntax'],
    approximated: [], unsupported: ['$comment metadata'], notes: 'Export validates identifiers, widths and integer times.'
  },
  {
    id: 'svg', format: 'SVG artwork', extensions: ['svg'], import: 'partial', export: 'full',
    supported: ['shapes', 'groups', 'text', 'gradients', 'local use references'], approximated: ['CSS styles (dropped)'],
    unsupported: ['script', 'foreignObject', 'event handlers', 'external URLs'],
    notes: 'Untrusted SVG is sanitized before it reaches the canvas.'
  },
  {
    id: 'schemarick-archive', format: 'Schemarick archive', extensions: ['schemarick.zip'], import: 'full', export: 'full',
    supported: ['project JSON', 'custom parts', 'assets', 'version manifest', 'Unicode entry names', 'CRC-32'],
    approximated: [], unsupported: ['deflated entries (in-memory reader is STORE-only)'],
    notes: 'Archives are validated with the same zip-slip/bomb rules as Fritzing bundles.'
  },
  {
    id: 'model3d', format: '3D models', extensions: ['step', 'stp', 'obj', 'gltf', 'glb'], import: 'full', export: 'none',
    supported: ['STEP header/trailer', 'OBJ vertex/face bounds', 'glTF 2.x JSON', 'GLB chunk structure', 'size limits'],
    approximated: [], unsupported: ['malformed files (quarantined)'],
    notes: 'Validation never throws; bad models are quarantined instead of reaching the viewer.'
  },
  {
    id: 'ipc2581', format: 'IPC-2581', extensions: ['xml', 'cvg'], import: 'none', export: 'partial',
    supported: ['export validation hooks', 'tier-1 requirement checklist'], approximated: [], unsupported: ['full XML writer (roadmap)'],
    notes: 'Roadmap validation hooks for industrial EMS export.'
  },
  {
    id: 'odbpp', format: 'ODB++', extensions: ['tgz', 'zip'], import: 'none', export: 'partial',
    supported: ['export validation hooks', 'tier-1 requirement checklist'], approximated: [], unsupported: ['full job writer (roadmap)'],
    notes: 'Roadmap validation hooks for industrial EMS export.'
  }
]);

/** Look up matrix entries by extension or format name. */
export function compatibilityFor(extensionOrName: string): FormatCompatibilityEntry | null {
  const needle = String(extensionOrName ?? '').toLowerCase().replace(/^\./, '');
  return FORMAT_COMPATIBILITY_MATRIX.find((entry) =>
    entry.extensions.some((ext) => ext.toLowerCase() === needle) || entry.id === needle || entry.format.toLowerCase().includes(needle)
  ) ?? null;
}

/** Render the matrix as Markdown (for any docs surface that consumes it). */
export function renderCompatibilityMatrixMarkdown(): string {
  const lines = [
    '| Format | Extensions | Import | Export | Supported | Approximated | Unsupported |',
    '| --- | --- | --- | --- | --- | --- | --- |'
  ];
  for (const entry of FORMAT_COMPATIBILITY_MATRIX) {
    const extensions = entry.extensions.map((e) => '`.' + e + '`').join(', ');
    lines.push(`| ${entry.format} | ${extensions} | ${entry.import} | ${entry.export} | ${entry.supported.join(', ')} | ${entry.approximated.join(', ') || '-'} | ${entry.unsupported.join(', ') || '-'} |`);
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------------- *
 * Lossy export warnings                                                     *
 * ------------------------------------------------------------------------- */

export type ExportTarget = 'kicad' | 'eagle' | 'gerber' | 'excellon' | 'dxf' | 'svg' | 'csv-bom' | 'json' | 'vcd' | 'ipc2581' | 'odbpp' | 'schemarick-archive';

export interface ExportFeatureSet {
  blindVias?: boolean;
  buriedVias?: boolean;
  customProperties?: number;
  netClasses?: number;
  designRules?: number;
  threeDModels?: number;
  multiLineText?: number;
  vendorExt?: number;
  differentialPairs?: number;
  lengthTuning?: number;
  keepouts?: number;
  copperZones?: number;
  boardOutline?: boolean;
  drillFiles?: boolean;
  layers?: number;
}

export interface FidelityWarning { code: string; feature: string; message: string; severity: 'info' | 'warn' }

const TARGET_FEATURES: Readonly<Record<ExportTarget, ReadonlySet<string>>> = {
  kicad: new Set(['blind-vias', 'buried-vias', 'custom-properties', 'net-classes', 'design-rules', '3d-models', 'multiline-text', 'vendor-ext', 'diff-pairs', 'length-tuning', 'keepouts', 'copper-zones', 'board-outline', 'drill', 'layers']),
  eagle: new Set(['blind-vias', 'buried-vias', 'custom-properties', 'net-classes', 'design-rules', '3d-models', 'multiline-text', 'keepouts', 'copper-zones', 'board-outline', 'drill', 'layers']),
  gerber: new Set(['board-outline', 'drill', 'layers', 'copper-zones']),
  excellon: new Set(['drill']),
  dxf: new Set(['board-outline', 'keepouts', 'multiline-text', 'layers']),
  svg: new Set(['board-outline', 'multiline-text']),
  'csv-bom': new Set(['custom-properties']),
  json: new Set(['blind-vias', 'buried-vias', 'custom-properties', 'net-classes', 'design-rules', '3d-models', 'multiline-text', 'vendor-ext', 'diff-pairs', 'length-tuning', 'keepouts', 'copper-zones', 'board-outline', 'drill', 'layers']),
  vcd: new Set(),
  ipc2581: new Set(['blind-vias', 'buried-vias', 'custom-properties', 'net-classes', 'design-rules', 'multiline-text', 'diff-pairs', 'keepouts', 'copper-zones', 'board-outline', 'drill', 'layers']),
  odbpp: new Set(['blind-vias', 'buried-vias', 'net-classes', 'design-rules', 'multiline-text', 'keepouts', 'copper-zones', 'board-outline', 'drill', 'layers']),
  'schemarick-archive': new Set(['blind-vias', 'buried-vias', 'custom-properties', 'net-classes', 'design-rules', '3d-models', 'multiline-text', 'vendor-ext', 'diff-pairs', 'length-tuning', 'keepouts', 'copper-zones', 'board-outline', 'drill', 'layers'])
};

const FEATURE_LABELS: Readonly<Record<string, string>> = {
  'blind-vias': 'blind vias', 'buried-vias': 'buried vias', 'custom-properties': 'custom properties', 'net-classes': 'net classes',
  'design-rules': 'design rules', '3d-models': '3D models', 'multiline-text': 'multi-line text', 'vendor-ext': 'vendor metadata',
  'diff-pairs': 'differential pairs', 'length-tuning': 'length tuning', 'keepouts': 'keepouts', 'copper-zones': 'copper zones',
  'board-outline': 'board outline', drill: 'drill data', layers: 'layer stack'
};

/**
 * Warn before exporting to a format that cannot carry a project feature
 * (proprietary attributes, blind vias, design rules...).
 */
export function assessExportFidelity(target: ExportTarget, features: ExportFeatureSet): { warnings: FidelityWarning[]; lossy: boolean; summary: string } {
  const supported = TARGET_FEATURES[target] ?? new Set<string>();
  const present: Array<{ key: string; value: number }> = [
    { key: 'blind-vias', value: features.blindVias ? 1 : 0 },
    { key: 'buried-vias', value: features.buriedVias ? 1 : 0 },
    { key: 'custom-properties', value: features.customProperties ?? 0 },
    { key: 'net-classes', value: features.netClasses ?? 0 },
    { key: 'design-rules', value: features.designRules ?? 0 },
    { key: '3d-models', value: features.threeDModels ?? 0 },
    { key: 'multiline-text', value: features.multiLineText ?? 0 },
    { key: 'vendor-ext', value: features.vendorExt ?? 0 },
    { key: 'diff-pairs', value: features.differentialPairs ?? 0 },
    { key: 'length-tuning', value: features.lengthTuning ?? 0 },
    { key: 'keepouts', value: features.keepouts ?? 0 },
    { key: 'copper-zones', value: features.copperZones ?? 0 },
    { key: 'board-outline', value: features.boardOutline ? 1 : 0 },
    { key: 'drill', value: features.drillFiles ? 1 : 0 },
    { key: 'layers', value: features.layers ?? 0 }
  ];
  const warnings: FidelityWarning[] = [];
  for (const { key, value } of present) {
    if (value <= 0 || supported.has(key)) continue;
    const label = FEATURE_LABELS[key] ?? key;
    warnings.push({
      code: `lossy.${key}`,
      feature: key,
      message: `${target} export cannot represent ${label}; it will be dropped or flattened.`,
      severity: 'warn'
    });
  }
  if (!present.some((p) => p.value > 0)) {
    warnings.push({ code: 'lossy.empty', feature: 'none', message: `${target} export has no supported content to write.`, severity: 'info' });
  }
  return {
    warnings,
    lossy: warnings.some((w) => w.severity === 'warn'),
    summary: warnings.length ? `${warnings.length} fidelity warning(s) for ${target}.` : `${target} export preserves all supplied features.`
  };
}

/* ------------------------------------------------------------------------- *
 * IPC-2581 / ODB++ roadmap validation hooks                                 *
 * ------------------------------------------------------------------------- */

export type IndustrialFormat = 'ipc2581' | 'odbpp';

export interface IndustrialExportInput {
  boardName: string;
  revision: string;
  layers: number;
  stackup: boolean;
  netlistCount: number;
  drill: boolean;
  bom: boolean;
  testPoints: number;
  impedanceControlled: boolean;
  panelization: boolean;
}

export interface IndustrialValidation {
  format: IndustrialFormat;
  ok: boolean;
  tier1Ready: boolean;
  errors: string[];
  warnings: string[];
  roadmap: string[];
}

export const INDUSTRIAL_EXPORT_ROADMAP: Readonly<Record<IndustrialFormat, readonly string[]>> = Object.freeze({
  ipc2581: [
    'IPC-2581C XML writer with stackup, drill, netlist and BOM sections',
    'Tier-1 EMS profile (impedance, test points, panelization)',
    'Cross-validation against IPC-2581 viewer'
  ],
  odbpp: [
    'ODB++ job matrix writer (matrix/misc/misc-info)',
    'Layer feature files with net attributes',
    'Tier-1 EMS profile (impedance, test points, panelization)'
  ]
});

/** Validate the inputs a tier-1 EMS export (IPC-2581 / ODB++) requires. */
export function validateIndustrialExport(format: IndustrialFormat, input: IndustrialExportInput): IndustrialValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!String(input.boardName ?? '').trim()) errors.push('Board name is required.');
  if (!String(input.revision ?? '').trim()) errors.push('Revision is required for traceability.');
  if (!Number.isFinite(input.layers) || input.layers <= 0) errors.push('At least one copper layer is required.');
  if (!input.stackup) errors.push('Stackup information is required.');
  if (!Number.isFinite(input.netlistCount) || input.netlistCount <= 0) errors.push('Netlist is empty.');
  if (!input.drill) errors.push('Drill data is required.');
  if (!input.bom) errors.push('BOM is required.');
  if (!Number.isFinite(input.testPoints) || input.testPoints <= 0) warnings.push('No test points defined; EMS test coverage will be limited.');
  if (input.layers >= 4 && !input.impedanceControlled) warnings.push('Multilayer board without impedance control; specify stackup targets.');
  if (!input.panelization) warnings.push('No panelization data; EMS will panelize without your approval.');
  if (format === 'ipc2581' && !input.stackup) errors.push('IPC-2581 requires an explicit stackup section.');
  if (format === 'odbpp' && input.layers > 64) errors.push('ODB++ layer count above 64 is not supported by the roadmap writer.');
  const ok = errors.length === 0;
  return {
    format, ok, tier1Ready: ok,
    errors, warnings,
    roadmap: [...INDUSTRIAL_EXPORT_ROADMAP[format]]
  };
}

/* ------------------------------------------------------------------------- *
 * Interop timing diagnostics                                                *
 * ------------------------------------------------------------------------- */

export interface InteropTimingInput {
  operation: 'import' | 'export';
  format: string;
  file: string;
  durationMs: number;
  bytes: number;
  warnings?: readonly string[];
  errors?: readonly string[];
}

export interface InteropTimingRecord extends InteropTimingInput {
  level: 'INFO' | 'WARN' | 'ERROR';
  summary: string;
  logged: boolean;
}

/** Record an import/export timing plus parser warnings into diagnostics.ts. */
export function recordInteropTiming(input: InteropTimingInput): InteropTimingRecord {
  const warnings = input.warnings ?? [];
  const errors = input.errors ?? [];
  const durationMs = Number.isFinite(input.durationMs) ? Math.max(0, Math.round(input.durationMs * 100) / 100) : 0;
  const bytes = Number.isFinite(input.bytes) ? Math.max(0, Math.floor(input.bytes)) : 0;
  const level: InteropTimingRecord['level'] = errors.length ? 'ERROR' : warnings.length ? 'WARN' : 'INFO';
  const summary = `${input.operation} ${input.format} "${input.file}": ${durationMs} ms, ${bytes} bytes${warnings.length ? `, ${warnings.length} warning(s)` : ''}${errors.length ? `, ${errors.length} error(s)` : ''}`;
  try {
    logEvent(level, `interop.${String(input.format || 'unknown').replace(/[^\w.-]/g, '_')}`, summary);
    for (const warning of warnings.slice(0, 20)) logEvent('WARN', 'interop.parser', warning);
    for (const error of errors.slice(0, 20)) logEvent('ERROR', 'interop.parser', error);
    return { ...input, durationMs, bytes, warnings, errors, level, summary, logged: true };
  } catch {
    return { ...input, durationMs, bytes, warnings, errors, level, summary, logged: false };
  }
}

/** Time a synchronous interop operation and log the result. */
export function timeInterop<T>(operation: 'import' | 'export', format: string, file: string, fn: () => T): { value: T; record: InteropTimingRecord } {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const value = fn();
    const durationMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start;
    const bytes = typeof value === 'string' ? value.length : 0;
    return { value, record: recordInteropTiming({ operation, format, file, durationMs, bytes }) };
  } catch (error) {
    const durationMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start;
    recordInteropTiming({ operation, format, file, durationMs, bytes: 0, errors: [error instanceof Error ? error.message : String(error)] });
    throw error;
  }
}
