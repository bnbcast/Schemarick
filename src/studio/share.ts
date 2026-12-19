/* Compressed circuit share-code codec (S1 gzip / S0 raw / legacy plain base64url) & sanitizers. */

export function sanitizeParams(params: unknown): Record<string, string | number | boolean> {
  if (!params || typeof params !== 'object') return {};
  const src = params as Record<string, unknown>;
  const out: Record<string, string | number | boolean> = {};
  Object.keys(src).forEach((key) => {
    const v = src[key];
    if (key === 'colorHex') {
      if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) out[key] = v;
      return;
    }
    if (key === 'hue') {
      const n = Number(v);
      if (isFinite(n)) out[key] = Math.max(0, Math.min(360, n));
      return;
    }
    if (typeof v === 'number') {
      if (isFinite(v)) out[key] = v;
      return;
    }
    if (typeof v === 'string' && v.length <= 500) out[key] = v;
    else if (typeof v === 'boolean') out[key] = v;
  });
  return out;
}

export function sanitizeFiles(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  Object.keys(obj).slice(0, 12).forEach((name) => {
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
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encodeShareCode(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  try {
    if (typeof CompressionStream !== 'undefined') {
      const buf = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      return 'S1.' + b64urlEncodeBytes(new Uint8Array(buf));
    }
  } catch {
    /* fall back to uncompressed S0 */
  }
  return 'S0.' + b64urlEncodeBytes(bytes);
}

export async function decodeShareCode(code: string): Promise<unknown> {
  const c = String(code || '').trim().replace(/\s+/g, '');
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
    const buf = await new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return JSON.parse(new TextDecoder().decode(buf));
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
