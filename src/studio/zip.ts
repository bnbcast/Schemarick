/* Zero-dependency in-memory ZIP archiver (STORE method + CRC-32) for single-click Gerber bundles.
 * Hardened with deterministic entry ordering, fixed DOS timestamp, path-traversal sanitization,
 * and shared CRC-32 utility.
 */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = (CRC_TABLE[(c ^ (data[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Sanitize a filename or ZIP entry path to prevent zip-slip (`../`), absolute paths, and illegal chars. */
export function sanitizeZipEntryName(rawName: string): string {
  const normalized = String(rawName || '')
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .replace(/^[A-Za-z]:/, '');
  const safeParts = normalized
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '.' && part !== '..')
    .map((part) => part.replace(/[:*?"<>|]/g, '_'));
  return safeParts.length > 0 ? safeParts.join('/') : 'file.bin';
}

export interface ZipEntry {
  name: string;
  content: string | Uint8Array;
}

export interface BuildZipOptions {
  /** Sort entries lexicographically by sanitized name for byte-for-byte deterministic hashes. Default: true. */
  deterministic?: boolean;
}

/** Maximum single-archive size supported by standard 32-bit ZIP headers (4 GiB - 1). */
const MAX_ZIP32_BYTES = 0xffffffff;
/** Maximum entry count in a non-Zip64 archive. */
const MAX_ZIP32_ENTRIES = 0xffff;

interface NormalizedZipEntry {
  name: string;
  nameBytes: Uint8Array;
  data: Uint8Array;
}

function normalizeZipEntries(entries: readonly ZipEntry[], deterministic: boolean): NormalizedZipEntry[] {
  const enc = new TextEncoder();
  const normalized = entries.map((e) => ({ name: sanitizeZipEntryName(e.name), content: e.content }));
  if (normalized.length > MAX_ZIP32_ENTRIES) {
    throw new Error(`ZIP archive has ${normalized.length} entries; the 32-bit format allows at most ${MAX_ZIP32_ENTRIES} (Zip64 required).`);
  }
  if (deterministic) {
    normalized.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
  const seenNames = new Set<string>();
  return normalized.map((entry) => {
    if (seenNames.has(entry.name)) throw new Error(`Duplicate ZIP entry name "${entry.name}".`);
    seenNames.add(entry.name);
    return {
      name: entry.name,
      nameBytes: enc.encode(entry.name),
      data: typeof entry.content === 'string' ? enc.encode(entry.content) : entry.content
    };
  });
}

function encodeLocalHeader(nameBytes: Uint8Array, crc: number, size: number): Uint8Array {
  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(6, 0x0800, true); // UTF-8
  lv.setUint16(8, 0, true); // STORE
  lv.setUint16(10, 0, true); // Fixed DOS time (00:00:00) for determinism
  lv.setUint16(12, 0x5421, true); // Fixed DOS date (2022-01-01) for determinism
  lv.setUint32(14, crc, true);
  lv.setUint32(18, size, true);
  lv.setUint32(22, size, true);
  lv.setUint16(26, nameBytes.length, true);
  lv.setUint16(28, 0, true);
  local.set(nameBytes, 30);
  return local;
}

function encodeCentralHeader(nameBytes: Uint8Array, crc: number, size: number, offset: number): Uint8Array {
  const central = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0x0800, true);
  cv.setUint16(10, 0, true);
  cv.setUint16(12, 0, true);
  cv.setUint16(14, 0x5421, true);
  cv.setUint32(16, crc, true);
  cv.setUint32(20, size, true);
  cv.setUint32(24, size, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint16(30, 0, true);
  cv.setUint16(32, 0, true);
  cv.setUint16(34, 0, true);
  cv.setUint16(36, 0, true);
  cv.setUint32(38, 0, true);
  cv.setUint32(42, offset, true);
  central.set(nameBytes, 46);
  return central;
}

function encodeEndOfCentralDirectory(count: number, centralSize: number, centralOffset: number): Uint8Array {
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, count, true);
  ev.setUint16(10, count, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralOffset, true);
  ev.setUint16(20, 0, true);
  return end;
}

/**
 * Lazily stream a ZIP archive (0441): local header + payload per entry, then the
 * central directory and EOCD. Concatenating every chunk is byte-identical to `buildZip`.
 */
export function* streamZip(entries: readonly ZipEntry[], options: BuildZipOptions = {}): Generator<Uint8Array> {
  const normalized = normalizeZipEntries(entries, options.deterministic !== false);
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  for (const entry of normalized) {
    const crc = crc32(entry.data);
    const size = entry.data.length;
    if (size > MAX_ZIP32_BYTES || offset + 30 + entry.nameBytes.length + size > MAX_ZIP32_BYTES) {
      throw new Error(`ZIP archive exceeds 32-bit ZIP size limit while adding "${entry.name}".`);
    }
    const local = encodeLocalHeader(entry.nameBytes, crc, size);
    yield local;
    yield entry.data;
    centralParts.push(encodeCentralHeader(entry.nameBytes, crc, size, offset));
    offset += local.length + size;
  }
  let centralSize = 0;
  for (const cp of centralParts) centralSize += cp.length;
  const total = offset + centralSize + 22;
  if (total > MAX_ZIP32_BYTES) {
    throw new Error(`ZIP archive would be ${total} bytes; the 32-bit format allows at most ${MAX_ZIP32_BYTES} (Zip64 required).`);
  }
  for (const cp of centralParts) yield cp;
  yield encodeEndOfCentralDirectory(normalized.length, centralSize, offset);
}

/** Pack multiple files into a valid `.zip` `Uint8Array` (STORE, UTF-8 filenames). */
export function buildZip(entries: ZipEntry[], options: BuildZipOptions = {}): Uint8Array {
  const chunks = [...streamZip(entries, options)];
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}


export function downloadBytes(name: string, bytes: Uint8Array, mime = 'application/zip'): void {
  const safeName = sanitizeZipEntryName(name).split('/').pop() || 'download.bin';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const doc = (globalThis as {
    document?: { createElement(tag: string): { href: string; download: string; click(): void } };
  }).document;
  if (!doc) throw new Error('downloadBytes requires a DOM document.');
  const a = doc.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = safeName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ------------------------------------------------------------------ */
/* Archive inspection / validation (0415, 0416)                        */
/* ------------------------------------------------------------------ */

export interface ZipInspectionEntry {
  name: string;
  method: number;
  utf8Flag: boolean;
  declaredCrc32: number;
  actualCrc32: number;
  declaredSize: number;
  compressedSize: number;
  dataOffset: number;
  ok: boolean;
}

export interface ZipInspection {
  ok: boolean;
  entries: ZipInspectionEntry[];
  errors: string[];
  warnings: string[];
  zip64: boolean;
  commentLength: number;
}

function readName(bytes: Uint8Array, start: number, length: number, utf8: boolean): string {
  const slice = bytes.subarray(start, start + length);
  if (utf8) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(slice);
    } catch {
      throw new Error('Entry name is flagged UTF-8 but is not valid UTF-8.');
    }
  }
  // CP437-ish fallback: ASCII subset is byte-identical, non-ASCII without the flag is suspicious.
  let out = '';
  for (const b of slice) out += b < 0x80 ? String.fromCharCode(b) : '?';
  return out;
}

/**
 * Parse and validate a ZIP archive produced by `buildZip`: CRC-32 of every entry,
 * UTF-8 filename flags, central-directory/local-header agreement, EOCD integrity
 * and Zip64 / overflow sentinels.
 */
export function inspectZip(bytes: Uint8Array): ZipInspection {
  const errors: string[] = [];
  const warnings: string[] = [];
  const entries: ZipInspectionEntry[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) {
    return { ok: false, entries, errors: ['End-of-central-directory record not found.'], warnings, zip64: false, commentLength: 0 };
  }
  const diskNumber = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const entriesThisDisk = view.getUint16(eocd + 8, true);
  const totalEntries = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  const commentLength = view.getUint16(eocd + 20, true);
  const zip64 = totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff;
  if (zip64) errors.push('Zip64 sentinel found; this reader/export path does not support Zip64 archives.');
  if (diskNumber !== 0 || centralDisk !== 0) errors.push('Multi-disk ZIP archives are not supported.');
  if (entriesThisDisk !== totalEntries) errors.push('EOCD entry counts disagree between disk and total.');
  if (eocd + 22 + commentLength !== bytes.length) errors.push('EOCD comment length does not match archive size.');
  if (centralOffset + centralSize !== eocd) errors.push('Central directory size/offset does not end at the EOCD record.');
  if (totalEntries > MAX_ZIP32_ENTRIES) errors.push(`Entry count ${totalEntries} exceeds the 32-bit ZIP limit.`);

  let pos = centralOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) {
      errors.push(`Central directory entry ${i} has an invalid signature at ${pos}.`);
      break;
    }
    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const declaredCrc32 = view.getUint32(pos + 16, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const declaredSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const entryCommentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const utf8Flag = (flags & 0x0800) !== 0;
    let name = '';
    try {
      name = readName(bytes, pos + 46, nameLen, utf8Flag);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
    if (/[^\x20-\x7e]/.test(name) && !utf8Flag) errors.push(`Entry "${name}" has non-ASCII characters without the UTF-8 flag.`);
    if (compressedSize === 0xffffffff || declaredSize === 0xffffffff || localOffset === 0xffffffff) {
      errors.push(`Entry "${name}" uses Zip64 32-bit sentinels.`);
    }
    if (pos + 46 + nameLen + extraLen + entryCommentLen > bytes.length) {
      errors.push(`Central directory entry "${name}" overruns the archive.`);
      break;
    }
    // Zip64 extended-information extra field.
    let extra = pos + 46 + nameLen;
    const extraEnd = extra + extraLen;
    while (extra + 4 <= extraEnd) {
      const id = view.getUint16(extra, true);
      const len = view.getUint16(extra + 2, true);
      if (id === 0x0001) errors.push(`Entry "${name}" carries a Zip64 extra field.`);
      extra += 4 + len;
    }

    let actualCrc32 = 0;
    let ok = true;
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
      errors.push(`Entry "${name}" has an invalid local header at ${localOffset}.`);
      ok = false;
    } else {
      const lFlags = view.getUint16(localOffset + 6, true);
      const lMethod = view.getUint16(localOffset + 8, true);
      const lCrc = view.getUint32(localOffset + 14, true);
      const lComp = view.getUint32(localOffset + 18, true);
      const lSize = view.getUint32(localOffset + 22, true);
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const localName = (() => {
        try { return readName(bytes, localOffset + 30, lNameLen, (lFlags & 0x0800) !== 0); }
        catch { return ''; }
      })();
      const dataOffset = localOffset + 30 + lNameLen + lExtraLen;
      if (localName !== name) errors.push(`Entry "${name}" local name "${localName}" disagrees with central directory.`);
      if (lMethod !== method) errors.push(`Entry "${name}" local/central compression methods disagree.`);
      if (lCrc !== declaredCrc32) errors.push(`Entry "${name}" local/central CRC disagree.`);
      if (lComp !== compressedSize || lSize !== declaredSize) errors.push(`Entry "${name}" local/central sizes disagree.`);
      if (dataOffset + compressedSize > (centralOffset || bytes.length)) {
        errors.push(`Entry "${name}" data overruns the archive (invalid compression size).`);
        ok = false;
      }
      if (method !== 0) {
        errors.push(`Entry "${name}" uses compression method ${method}; only STORE (0) can be verified.`);
        ok = false;
      } else {
        if (compressedSize !== declaredSize) errors.push(`Entry "${name}" STORE sizes differ (${compressedSize} vs ${declaredSize}).`);
        const data = bytes.subarray(dataOffset, dataOffset + compressedSize);
        actualCrc32 = crc32(data);
        if (actualCrc32 !== declaredCrc32) {
          errors.push(`Entry "${name}" CRC-32 mismatch (declared ${declaredCrc32.toString(16)}, actual ${actualCrc32.toString(16)}).`);
          ok = false;
        }
      }
      if ((lFlags & 0x0008) !== 0) warnings.push(`Entry "${name}" uses a data descriptor.`);
      entries.push({ name, method, utf8Flag, declaredCrc32, actualCrc32, declaredSize, compressedSize, dataOffset, ok });
    }
    pos += 46 + nameLen + extraLen + entryCommentLen;
  }
  if (entries.length !== totalEntries && errors.length === 0) errors.push(`Parsed ${entries.length} of ${totalEntries} entries.`);
  return { ok: errors.length === 0, entries, errors, warnings, zip64, commentLength };
}

/** Read every STORE entry from a ZIP archive after full validation. */
export function readZipEntries(bytes: Uint8Array): Map<string, Uint8Array> {
  const inspection = inspectZip(bytes);
  if (!inspection.ok) throw new Error(`Invalid ZIP archive: ${inspection.errors.join(' ')}`);
  const out = new Map<string, Uint8Array>();
  for (const entry of inspection.entries) {
    out.set(entry.name, bytes.slice(entry.dataOffset, entry.dataOffset + entry.compressedSize));
  }
  return out;
}

