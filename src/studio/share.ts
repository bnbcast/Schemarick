import { reportCaughtError } from './error-reporting.ts';
/* Compressed circuit share-code codec (S1 gzip / S0 raw / legacy plain base64url) & sanitizers. */

const MAX_SHARE_CODE_CHARS = 2_000_000;
const MAX_DECOMPRESSED_BYTES = 5 * 1024 * 1024; // 5 MiB decompression-bomb ceiling
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key: string): boolean {
  return key.length > 0 && key.length <= 128 && !FORBIDDEN_KEYS.has(key);
}

export function sanitizeParams(params: unknown): Record<string, string | number | boolean> {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return {};
  const src = params as Record<string, unknown>;
  const out: Record<string, string | number | boolean> = Object.create(null);
  Object.keys(src).forEach((key) => {
    if (!isSafeKey(key)) return;
    const v = src[key];
    if (key === 'colorHex') {
      if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) out[key] = v;
      return;
    }
    if (key === 'hue') {
      const n = Number(v);
      if (Number.isFinite(n)) out[key] = Math.max(0, Math.min(360, n));
      return;
    }
    if (typeof v === 'number') {
      if (Number.isFinite(v)) out[key] = v;
      return;
    }
    if (typeof v === 'string' && v.length <= 500) out[key] = v;
    else if (typeof v === 'boolean') out[key] = v;
  });
  return { ...out };
}

export function sanitizeFiles(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const obj = raw as Record<string, unknown>;
  Object.keys(obj).slice(0, 12).forEach((name) => {
    if (!isSafeKey(name)) return;
    if (name.includes('..') || name.includes('/') || name.includes('\\')) return;
    if (!/^[A-Za-z0-9_.-]+\.(ino|h|hpp|cpp|c|txt)$/.test(name)) return;
    const v = obj[name];
    if (typeof v === 'string' && v.length <= 100000) out[name] = v;
  });
  return out;
}

export function b64urlEncodeBytes(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecodeBytes(str: string): Uint8Array {
  if (str.length > MAX_SHARE_CODE_CHARS) {
    throw new Error('Share code exceeds maximum allowed length.');
  }
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function readStreamWithLimit(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel('Decompressed share payload exceeds safety limit.');
        throw new Error('Decompressed share payload exceeds maximum safe size (5 MiB).');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function safeJsonParse(text: string): unknown {
  return JSON.parse(text, (key, value) => (FORBIDDEN_KEYS.has(key) ? undefined : value));
}

export async function encodeShareCode(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Project payload exceeds maximum shareable size (5 MiB).');
  }
  try {
    if (typeof CompressionStream !== 'undefined') {
      const buf = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      return 'S1.' + b64urlEncodeBytes(new Uint8Array(buf));
    }
  } catch (caught) { reportCaughtError('studio-share', caught); /* fall back to uncompressed S0 */ }
  return 'S0.' + b64urlEncodeBytes(bytes);
}

export async function decodeShareCode(code: string): Promise<unknown> {
  const c = String(code || '').trim().replace(/\s+/g, '');
  if (!c) throw new Error('Share code is empty.');
  if (c.length > MAX_SHARE_CODE_CHARS) {
    throw new Error('Share code exceeds maximum allowed length.');
  }
  let gz = false;
  let body = c;
  if (c.startsWith('S1.')) {
    gz = true;
    body = c.slice(3);
  } else if (c.startsWith('S0.')) {
    body = c.slice(3);
  }
  const bytes = b64urlDecodeBytes(body);
  if (gz) {
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const decompressed = new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'));
    const out = await readStreamWithLimit(decompressed, MAX_DECOMPRESSED_BYTES);
    return safeJsonParse(new TextDecoder().decode(out));
  }
  if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Share payload exceeds maximum safe size (5 MiB).');
  }
  return safeJsonParse(new TextDecoder().decode(bytes));
}

/* ------------------------------------------------------------------------- *
 * URL-hash sharing bounds and schema validation                             *
 * ------------------------------------------------------------------------- */

export const MAX_SHARE_URL_CHARS = MAX_SHARE_CODE_CHARS + 64;
export const OVERSIZED_SHARE_URL_WARN_CHARS = 100_000;

export interface SharePayloadValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: { depth: number; nodes: number; strings: number; bytes: number };
}

/**
 * Validate a decoded share payload before it is applied to the project:
 * depth/node/string/size bounds plus prototype-pollution key rejection.
 */
export function validateSharePayload(
  payload: unknown,
  opts?: { maxDepth?: number; maxNodes?: number; maxStringLength?: number; maxBytes?: number }
): SharePayloadValidation {
  const maxDepth = opts?.maxDepth ?? 32;
  const maxNodes = opts?.maxNodes ?? 200_000;
  const maxStringLength = opts?.maxStringLength ?? 2_000_000;
  const maxBytes = opts?.maxBytes ?? MAX_DECOMPRESSED_BYTES;
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = { depth: 0, nodes: 0, strings: 0, bytes: 0 };
  try {
    stats.bytes = new TextEncoder().encode(JSON.stringify(payload) ?? '').byteLength;
  } catch {
    errors.push('Share payload is not JSON-serializable.');
  }
  if (stats.bytes > maxBytes) errors.push(`Share payload is ${stats.bytes} bytes, exceeding the ${maxBytes}-byte limit.`);
  const stack: Array<{ value: unknown; depth: number }> = [{ value: payload, depth: 0 }];
  while (stack.length) {
    const top = stack.pop();
    if (!top) break;
    const { value, depth } = top;
    stats.nodes++;
    stats.depth = Math.max(stats.depth, depth);
    if (stats.nodes > maxNodes) { errors.push(`Share payload exceeds the ${maxNodes}-node limit.`); break; }
    if (depth > maxDepth) { errors.push(`Share payload exceeds the ${maxDepth}-level nesting limit.`); break; }
    if (value === null || typeof value === 'number' || typeof value === 'boolean') continue;
    if (typeof value === 'string') {
      stats.strings++;
      if (value.length > maxStringLength) errors.push(`Share payload contains a ${value.length}-character string (limit ${maxStringLength}).`);
      continue;
    }
    if (Array.isArray(value)) {
      if (value.length > 100_000) { errors.push('Share payload contains an array with more than 100,000 entries.'); break; }
      for (const item of value) stack.push({ value: item, depth: depth + 1 });
      continue;
    }
    if (typeof value === 'object') {
      const keys = Object.keys(value as Record<string, unknown>);
      if (keys.length > 4096) { errors.push('Share payload object has more than 4,096 keys.'); break; }
      for (const key of keys) {
        if (FORBIDDEN_KEYS.has(key) || !isSafeKey(key)) { errors.push(`Share payload has an unsafe key "${key.slice(0, 64)}".`); continue; }
        stack.push({ value: (value as Record<string, unknown>)[key], depth: depth + 1 });
      }
      continue;
    }
    errors.push(`Share payload contains an unsupported ${typeof value} value.`);
  }
  if (payload === undefined) errors.push('Share payload is empty.');
  return { ok: errors.length === 0, errors, warnings, stats };
}

/** Extract a share code from a URL hash/query (`#share=`, `#s=`, `?code=`) or a raw code. */
export function extractShareCodeFromUrl(input: string): { code: string; source: 'hash' | 'query' | 'raw' } | null {
  const text = String(input ?? '').trim();
  if (!text) return null;
  const keys = ['share', 's', 'p', 'code', 'project'];
  const readParams = (params: URLSearchParams): string | null => {
    for (const key of keys) {
      const value = params.get(key);
      if (value) return value.trim();
    }
    return null;
  };
  const hashIndex = text.indexOf('#');
  if (hashIndex >= 0) {
    const code = readParams(new URLSearchParams(text.slice(hashIndex + 1)));
    if (code) return { code, source: 'hash' };
  }
  const queryIndex = text.indexOf('?');
  if (queryIndex >= 0) {
    const code = readParams(new URLSearchParams(text.slice(queryIndex + 1).split('#')[0]));
    if (code) return { code, source: 'query' };
  }
  if (/^S[01]\./.test(text) || /^[A-Za-z0-9_-]{8,}$/.test(text)) return { code: text, source: 'raw' };
  return null;
}

/** Encode a payload into a share URL after validating it against the schema bounds. */
export async function encodeShareUrl(payload: unknown, baseUrl = 'https://schemarick.app/'): Promise<{ url: string; warnings: string[]; errors: string[] }> {
  const validation = validateSharePayload(payload);
  if (!validation.ok) return { url: '', warnings: validation.warnings, errors: validation.errors };
  const code = await encodeShareCode(payload);
  const base = String(baseUrl).replace(/#.*$/, '');
  const url = `${base}#share=${code}`;
  const errors = url.length > MAX_SHARE_URL_CHARS ? [`Share URL is ${url.length} characters, exceeding the ${MAX_SHARE_URL_CHARS}-character limit.`] : [];
  return { url, warnings: validation.warnings, errors };
}

/**
 * Decode and validate a share URL/hash: decompression bounds are enforced by
 * decodeShareCode, then the payload schema is checked and oversized URLs warn.
 */
export async function decodeShareUrl(input: string): Promise<{ ok: boolean; payload?: unknown; code?: string; errors: string[]; warnings: string[]; validation?: SharePayloadValidation }> {
  const text = String(input ?? '').trim();
  const warnings: string[] = [];
  if (!text) return { ok: false, errors: ['Share URL is empty.'], warnings };
  if (text.length > MAX_SHARE_URL_CHARS) return { ok: false, errors: [`Share URL is ${text.length} characters, exceeding the ${MAX_SHARE_URL_CHARS}-character limit.`], warnings };
  if (text.length > OVERSIZED_SHARE_URL_WARN_CHARS) warnings.push(`Share URL is ${text.length} characters; long URLs may be truncated by browsers and chat apps.`);
  const extracted = extractShareCodeFromUrl(text);
  if (!extracted) return { ok: false, errors: ['No share code found in the URL hash or query.'], warnings };
  if (extracted.code.length > MAX_SHARE_CODE_CHARS) return { ok: false, errors: ['Share code exceeds maximum allowed length.'], warnings };
  let payload: unknown;
  try {
    payload = await decodeShareCode(extracted.code);
  } catch (error) {
    return { ok: false, code: extracted.code, errors: [`Share code could not be decoded: ${error instanceof Error ? error.message : String(error)}`], warnings };
  }
  const validation = validateSharePayload(payload);
  return {
    ok: validation.ok,
    payload,
    code: extracted.code,
    errors: validation.errors,
    warnings: [...warnings, ...validation.warnings],
    validation
  };
}
