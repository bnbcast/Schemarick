/* TypeScript mirror of `crates/sim-core/src/catalog_bin.rs`: deterministic SCHB
 * binary catalog encoding/decoding with CRC-32 verification
 * (hardening domain 17: 0818). The Rust encoder remains the reference implementation. */

import { crc32 } from './zip.ts';

export const CATALOG_BIN_MAGIC = 'SCHB';
export const CATALOG_BIN_VERSION = 1;
export const MAX_CATALOG_PARTS = 100_000;

export interface BinPart {
  slug: string;
  name: string;
  pinCount: number;
}

function pushString(out: number[], s: string): void {
  const bytes = new TextEncoder().encode(s);
  const len = Math.min(bytes.length, 0xffff);
  out.push(len & 0xff, (len >> 8) & 0xff);
  for (let i = 0; i < len; i++) out.push(bytes[i] ?? 0);
}

/** Encode parts exactly like the Rust `encode_catalog` (little-endian lengths/counts). */
export function encodeCatalogBin(parts: readonly BinPart[]): Uint8Array {
  if (parts.length > MAX_CATALOG_PARTS) throw new Error(`Catalog has ${parts.length} parts (max ${MAX_CATALOG_PARTS})`);
  const out: number[] = [...CATALOG_BIN_MAGIC].map((c) => c.charCodeAt(0));
  out.push(CATALOG_BIN_VERSION);
  out.push(parts.length & 0xff, (parts.length >>> 8) & 0xff, (parts.length >>> 16) & 0xff, (parts.length >>> 24) & 0xff);
  for (const part of parts) {
    if (!Number.isInteger(part.pinCount) || part.pinCount < 0 || part.pinCount > 0xffff) {
      throw new Error(`Part "${part.slug}" has an invalid pin count ${part.pinCount}`);
    }
    pushString(out, part.slug);
    pushString(out, part.name);
    out.push(part.pinCount & 0xff, (part.pinCount >> 8) & 0xff);
  }
  return Uint8Array.from(out);
}

/** Strict decoder with bounds checking, mirroring the Rust `decode_catalog` errors. */
export function decodeCatalogBin(data: Uint8Array): { ok: true; parts: BinPart[] } | { ok: false; error: string } {
  if (data.length < 9) return { ok: false, error: 'invalid SCHB header' };
  if (String.fromCharCode(...data.subarray(0, 4)) !== CATALOG_BIN_MAGIC) return { ok: false, error: 'invalid SCHB header' };
  if (data[4] !== CATALOG_BIN_VERSION) return { ok: false, error: 'invalid SCHB header' };
  const count = (data[5] ?? 0) | ((data[6] ?? 0) << 8) | ((data[7] ?? 0) << 16) | ((data[8] ?? 0) << 24);
  if (count > MAX_CATALOG_PARTS) return { ok: false, error: 'catalog part count exceeds maximum safe limit' };
  const dec = new TextDecoder();
  let pos = 9;
  const parts: BinPart[] = [];
  const readString = (): string | null => {
    if (pos + 2 > data.length) return null;
    const len = (data[pos] ?? 0) | ((data[pos + 1] ?? 0) << 8);
    pos += 2;
    if (pos + len > data.length) return null;
    const s = dec.decode(data.subarray(pos, pos + len));
    pos += len;
    return s;
  };
  for (let i = 0; i < count; i++) {
    const slug = readString();
    if (slug === null) return { ok: false, error: 'truncated string bytes' };
    const name = readString();
    if (name === null) return { ok: false, error: 'truncated string bytes' };
    if (pos + 2 > data.length) return { ok: false, error: 'truncated pin count' };
    const pinCount = (data[pos] ?? 0) | ((data[pos + 1] ?? 0) << 8);
    pos += 2;
    parts.push({ slug, name, pinCount });
  }
  if (pos !== data.length) return { ok: false, error: `trailing bytes after catalog (${data.length - pos})` };
  return { ok: true, parts };
}

/** CRC-32 of the encoded catalog, used to pin the binary artifact in CI. */
export function catalogBinCrc32(parts: readonly BinPart[]): number {
  return crc32(encodeCatalogBin(parts));
}

/** Deterministic check: encoding the same parts twice must be byte-identical. */
export function isDeterministicEncoding(parts: readonly BinPart[]): boolean {
  const a = encodeCatalogBin(parts);
  const b = encodeCatalogBin(parts);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Map catalog entries (slug/name/pins) onto the binary record shape. */
export function binPartsFromCatalog(entries: ReadonlyArray<{ slug: string; name: string; pins?: unknown[] }>): BinPart[] {
  return entries.map((e) => ({ slug: e.slug, name: e.name, pinCount: e.pins?.length ?? 0 }));
}
