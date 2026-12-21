import { reportCaughtError } from './error-reporting.ts';
/* Datasheet verification building blocks used by `scripts/verify-datasheets.ts`:
 * catalog metadata audit, content checksums (pure SHA-256) and spec-drift snapshots
 * (hardening domain 17: 0803 / 0836 / 0850). */

/* ------------------------------------------------------------------ */
/* Pure SHA-256 (no node:crypto so it runs in the browser bundle too)  */
/* ------------------------------------------------------------------ */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/** SHA-256 hex digest of a string (UTF-8) or byte array. */
export function sha256Hex(input: string | Uint8Array): string {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const bitLen = data.length * 8;
  const padded = (data.length + 9 + 63) & ~63;
  const buf = new Uint8Array(padded);
  buf.set(data);
  buf[data.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(padded - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded - 4, bitLen >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let off = 0; off < padded; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15] ?? 0;
      const w2 = w[i - 2] ?? 0;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[i] = ((w[i - 16] ?? 0) + s0 + (w[i - 7] ?? 0) + s1) >>> 0;
    }
    let a = h[0] ?? 0, b = h[1] ?? 0, c = h[2] ?? 0, d = h[3] ?? 0, e = h[4] ?? 0, f = h[5] ?? 0, g = h[6] ?? 0, hh = h[7] ?? 0;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + (SHA256_K[i] ?? 0) + (w[i] ?? 0)) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = ((h[0] ?? 0) + a) >>> 0; h[1] = ((h[1] ?? 0) + b) >>> 0; h[2] = ((h[2] ?? 0) + c) >>> 0; h[3] = ((h[3] ?? 0) + d) >>> 0;
    h[4] = ((h[4] ?? 0) + e) >>> 0; h[5] = ((h[5] ?? 0) + f) >>> 0; h[6] = ((h[6] ?? 0) + g) >>> 0; h[7] = ((h[7] ?? 0) + hh) >>> 0;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, '0')).join('');
}

/* ------------------------------------------------------------------ */
/* 0803: catalog datasheet metadata audit                             */
/* ------------------------------------------------------------------ */

export interface DatasheetEntryLike {
  slug: string;
  datasheet?: { label?: string; url?: string; status?: string | null; verified?: string | null } | string;
}

export interface DatasheetAuditIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  url?: string;
  slugs: string[];
}

export interface DatasheetMetadataAudit {
  totalComponents: number;
  uniqueUrls: number;
  missingDatasheet: number;
  issues: DatasheetAuditIssue[];
  errors: number;
  warnings: number;
  byCode: Record<string, number>;
}

function datasheetOf(entry: DatasheetEntryLike): { url: string; status: string | null; verified: string | null; label: string } {
  const ds = entry.datasheet;
  if (typeof ds === 'string') return { url: ds.trim(), status: null, verified: null, label: '' };
  return { url: (ds?.url ?? '').trim(), status: ds?.status ?? null, verified: ds?.verified ?? null, label: ds?.label ?? '' };
}

/**
 * Offline datasheet checks: missing/dead/malformed URLs, conflicting metadata for
 * the same URL, unverified "pdf" claims and impossible verified dates.
 */
export function auditDatasheetMetadata(entries: readonly DatasheetEntryLike[], nowIso: string = new Date().toISOString()): DatasheetMetadataAudit {
  const issues: DatasheetAuditIssue[] = [];
  const byUrl = new Map<string, Array<{ slug: string; status: string | null; verified: string | null; label: string }>>();
  let missing = 0;
  const now = Date.parse(nowIso);
  for (const entry of entries) {
    const ds = datasheetOf(entry);
    if (!ds.url) {
      missing++;
      issues.push({ code: 'datasheet-missing', severity: 'error', message: `${entry.slug} has no datasheet URL`, slugs: [entry.slug] });
      continue;
    }
    let parsed: URL | null = null;
    try { parsed = new URL(ds.url); } catch (caught) { reportCaughtError('studio-library-datasheet-audit', caught); /* handled below */ }
    if (!parsed) {
      issues.push({ code: 'datasheet-url-invalid', severity: 'error', message: `${entry.slug} has an invalid datasheet URL "${ds.url}"`, url: ds.url, slugs: [entry.slug] });
      continue;
    }
    if (parsed.protocol !== 'https:') {
      issues.push({ code: 'datasheet-non-https', severity: 'error', message: `${entry.slug} datasheet is not https: ${ds.url}`, url: ds.url, slugs: [entry.slug] });
    }
    if (ds.status === 'pdf' && !ds.verified) {
      issues.push({ code: 'datasheet-pdf-unverified', severity: 'warning', message: `${entry.slug} claims a verified PDF without a verified date`, url: ds.url, slugs: [entry.slug] });
    }
    if (ds.verified) {
      const t = Date.parse(ds.verified);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ds.verified) || !Number.isFinite(t)) {
        issues.push({ code: 'datasheet-verified-invalid', severity: 'error', message: `${entry.slug} has invalid verified date "${ds.verified}"`, url: ds.url, slugs: [entry.slug] });
      } else if (t > now) {
        issues.push({ code: 'datasheet-verified-future', severity: 'error', message: `${entry.slug} verified date is in the future: ${ds.verified}`, url: ds.url, slugs: [entry.slug] });
      }
    }
    if (ds.status === 'dead') {
      issues.push({ code: 'datasheet-known-dead', severity: 'warning', message: `${entry.slug} datasheet is recorded as dead: ${ds.url}`, url: ds.url, slugs: [entry.slug] });
    }
    const list = byUrl.get(ds.url) ?? [];
    list.push({ slug: entry.slug, status: ds.status, verified: ds.verified, label: ds.label });
    byUrl.set(ds.url, list);
  }
  for (const [url, list] of byUrl) {
    const statuses = new Set(list.map((l) => String(l.status)));
    const verified = new Set(list.map((l) => String(l.verified)));
    const labels = new Set(list.map((l) => l.label).filter(Boolean));
    if (statuses.size > 1 || verified.size > 1) {
      issues.push({
        code: 'datasheet-metadata-conflict',
        severity: 'error',
        message: `Shared datasheet URL has conflicting status/verified metadata (${list.length} parts): ${url}`,
        url,
        slugs: list.map((l) => l.slug)
      });
    } else if (labels.size > 1) {
      issues.push({
        code: 'datasheet-label-variant',
        severity: 'warning',
        message: `Shared datasheet URL has ${labels.size} different labels (${list.length} parts): ${url}`,
        url,
        slugs: list.map((l) => l.slug)
      });
    }
  }
  const byCode: Record<string, number> = {};
  for (const issue of issues) byCode[issue.code] = (byCode[issue.code] ?? 0) + 1;
  return {
    totalComponents: entries.length,
    uniqueUrls: byUrl.size,
    missingDatasheet: missing,
    issues,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    byCode
  };
}

/**
 * Issues the strict CI gate must treat as hard failures: every error plus a
 * "pdf" spec claimed without a verified date (0836). Warnings such as shared
 * datasheet label variants stay informational.
 */
export function strictDatasheetFailures(audit: DatasheetMetadataAudit): DatasheetAuditIssue[] {
  return audit.issues.filter((issue) => issue.severity === 'error' || issue.code === 'datasheet-pdf-unverified');
}

/* ------------------------------------------------------------------ */
/* Content checksums                                                  */
/* ------------------------------------------------------------------ */
export interface ChecksumRecord {
  /** SHA-256 of the first `bytes` bytes of the fetched document. */
  sha256: string;
  bytes: number;
}

export interface ChecksumManifest {
  format: 'schemarick-datasheet-checksums';
  formatVersion: 1;
  entries: Record<string, ChecksumRecord>;
}

export function createChecksumManifest(entries: Record<string, ChecksumRecord> = {}): ChecksumManifest {
  return { format: 'schemarick-datasheet-checksums', formatVersion: 1, entries };
}

/** Parse and shape-check a checksum manifest; null when malformed. */
export function parseChecksumManifest(raw: unknown): ChecksumManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ChecksumManifest>;
  if (obj.format !== 'schemarick-datasheet-checksums' || obj.formatVersion !== 1 || !obj.entries || typeof obj.entries !== 'object') return null;
  const entries: Record<string, ChecksumRecord> = {};
  for (const [url, rec] of Object.entries(obj.entries)) {
    if (!rec || typeof rec.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(rec.sha256) || !Number.isInteger(rec.bytes) || rec.bytes < 0) return null;
    entries[url] = { sha256: rec.sha256.toLowerCase(), bytes: rec.bytes };
  }
  return { format: 'schemarick-datasheet-checksums', formatVersion: 1, entries };
}

export interface ChecksumVerification {
  ok: boolean;
  matched: string[];
  mismatched: Array<{ url: string; expected: string; actual: string }>;
  missingContent: string[];
  unrecorded: string[];
}

/** Compare fetched content prefixes against the manifest (detects silently changed PDFs). */
export function verifyChecksumManifest(manifest: ChecksumManifest, contentByUrl: ReadonlyMap<string, Uint8Array>): ChecksumVerification {
  const matched: string[] = [];
  const mismatched: ChecksumVerification['mismatched'] = [];
  const missingContent: string[] = [];
  for (const [url, record] of Object.entries(manifest.entries)) {
    const bytes = contentByUrl.get(url);
    if (!bytes) { missingContent.push(url); continue; }
    const slice = bytes.subarray(0, record.bytes || bytes.length);
    const actual = sha256Hex(slice);
    if (actual === record.sha256) matched.push(url);
    else mismatched.push({ url, expected: record.sha256, actual });
  }
  const unrecorded = [...contentByUrl.keys()].filter((url) => !(url in manifest.entries));
  return { ok: mismatched.length === 0 && missingContent.length === 0, matched, mismatched, missingContent, unrecorded };
}

/* ------------------------------------------------------------------ */
/* Spec drift                                                         */
/* ------------------------------------------------------------------ */

export interface SnapshotPart {
  slug: string;
  datasheetUrl: string;
  pinIds: string[];
  specs: Array<[string, string]>;
}

export interface CatalogSnapshot {
  format: 'schemarick-catalog-snapshot';
  formatVersion: 1;
  generatedAt: string;
  parts: Record<string, SnapshotPart>;
}

export interface SnapshotEntryLike {
  slug: string;
  pins?: Array<{ id: string }>;
  specs?: Array<[string, string]>;
  datasheet?: { url?: string } | string;
}

/** Deterministic snapshot of catalog fields that datasheet verification depends on. */
export function buildCatalogSnapshot(entries: readonly SnapshotEntryLike[], generatedAt: string): CatalogSnapshot {
  const parts: Record<string, SnapshotPart> = {};
  for (const entry of [...entries].sort((a, b) => a.slug.localeCompare(b.slug))) {
    parts[entry.slug] = {
      slug: entry.slug,
      datasheetUrl: typeof entry.datasheet === 'string' ? entry.datasheet : entry.datasheet?.url ?? '',
      pinIds: (entry.pins ?? []).map((p) => p.id),
      specs: (entry.specs ?? []).map((s) => [String(s[0]), String(s[1])] as [string, string])
    };
  }
  return { format: 'schemarick-catalog-snapshot', formatVersion: 1, generatedAt, parts };
}

export interface SpecDrift {
  added: string[];
  removed: string[];
  changed: Array<{ slug: string; fields: string[] }>;
  ok: boolean;
}

/** Compare a previous snapshot with the current catalog to detect silent spec drift. */
export function diffCatalogSnapshot(previous: CatalogSnapshot, entries: readonly SnapshotEntryLike[]): SpecDrift {
  const current = buildCatalogSnapshot(entries, previous.generatedAt).parts;
  const added: string[] = [];
  const removed: string[] = [];
  const changed: Array<{ slug: string; fields: string[] }> = [];
  for (const slug of Object.keys(current)) if (!previous.parts[slug]) added.push(slug);
  for (const slug of Object.keys(previous.parts)) if (!current[slug]) removed.push(slug);
  for (const slug of Object.keys(current)) {
    const prev = previous.parts[slug];
    if (!prev) continue;
    const cur = current[slug];
    if (!cur) continue;
    const fields: string[] = [];
    if (JSON.stringify(prev.datasheetUrl) !== JSON.stringify(cur.datasheetUrl)) fields.push('datasheetUrl');
    if (JSON.stringify(prev.pinIds) !== JSON.stringify(cur.pinIds)) fields.push('pinIds');
    if (JSON.stringify(prev.specs) !== JSON.stringify(cur.specs)) fields.push('specs');
    if (fields.length) changed.push({ slug, fields });
  }
  added.sort(); removed.sort(); changed.sort((a, b) => a.slug.localeCompare(b.slug));
  return { added, removed, changed, ok: added.length === 0 && removed.length === 0 && changed.length === 0 };
}
