/* LZ4 block codec mirroring `crates/sim-core/src/lz4.rs` (strict TS, zero deps).
 *
 * The byte format is the standard raw LZ4 block format: token nibbles for
 * literal/match lengths, little-endian 16-bit match offsets, and 255-extension
 * bytes. Used to compress CRDT snapshots for compact share links.
 */

function pushLen(out: number[], extra: number): void {
  let remaining = extra;
  while (remaining >= 255) {
    out.push(255);
    remaining -= 255;
  }
  out.push(remaining);
}

function readLen(src: Uint8Array, posRef: { pos: number }, initial: number): number {
  let len = initial;
  if (len === 15) {
    for (;;) {
      if (posRef.pos >= src.length) throw new Error('truncated length');
      const byte = src[posRef.pos];
      posRef.pos += 1;
      if (byte === undefined) throw new Error('truncated length');
      len += byte;
      if (!Number.isSafeInteger(len)) throw new Error('length overflow');
      if (byte !== 255) break;
    }
  }
  return len;
}

/** Compress bytes into a raw LZ4 block (same greedy algorithm as lz4.rs). */
export function compressLz4Block(input: Uint8Array): Uint8Array {
  const out: number[] = [];
  let anchor = 0;
  let i = 0;

  while (i + 4 <= input.length) {
    const start = Math.max(0, i - 4096);
    let bestOff = 0;
    let bestLen = 0;
    for (let j = start; j < i; j++) {
      if (
        input[j] === input[i] &&
        input[j + 1] === input[i + 1] &&
        input[j + 2] === input[i + 2] &&
        input[j + 3] === input[i + 3]
      ) {
        let m = 4;
        while (i + m < input.length && input[j + m] === input[i + m]) m++;
        if (m > bestLen) {
          bestLen = m;
          bestOff = i - j;
        }
      }
    }

    if (bestLen >= 4 && bestOff <= 0xffff) {
      const litLen = i - anchor;
      const litNib = Math.min(15, litLen);
      const matchExtra = bestLen - 4;
      const matchNib = Math.min(15, matchExtra);
      out.push((litNib << 4) | matchNib);
      if (litLen >= 15) pushLen(out, litLen - 15);
      for (let k = anchor; k < i; k++) out.push(input[k] ?? 0);
      out.push(bestOff & 0xff, (bestOff >> 8) & 0xff);
      if (matchExtra >= 15) pushLen(out, matchExtra - 15);
      i += bestLen;
      anchor = i;
    } else {
      i += 1;
    }
  }

  const litLen = input.length - anchor;
  if (litLen > 0 || input.length === 0) {
    const litNib = Math.min(15, litLen);
    out.push(litNib << 4);
    if (litLen >= 15) pushLen(out, litLen - 15);
    for (let k = anchor; k < input.length; k++) out.push(input[k] ?? 0);
  }
  return Uint8Array.from(out);
}

/** Decompress a raw LZ4 block with strict bounds checking and an output cap. */
export function decompressLz4Block(src: Uint8Array, maxOut = 16 * 1024 * 1024): Uint8Array {
  const out: number[] = [];
  const posRef = { pos: 0 };

  while (posRef.pos < src.length) {
    const token = src[posRef.pos];
    posRef.pos += 1;
    if (token === undefined) break;
    const litLen = readLen(src, posRef, token >> 4);
    const litEnd = posRef.pos + litLen;
    if (!Number.isSafeInteger(litEnd) || litEnd > src.length) throw new Error('truncated literals');
    if (out.length + litLen > maxOut) throw new Error('output limit exceeded');
    for (let k = posRef.pos; k < litEnd; k++) out.push(src[k] ?? 0);
    posRef.pos = litEnd;

    if (posRef.pos >= src.length) break;
    if (posRef.pos + 2 > src.length) throw new Error('truncated offset');
    const off = (src[posRef.pos] ?? 0) | ((src[posRef.pos + 1] ?? 0) << 8);
    posRef.pos += 2;
    if (off === 0 || off > out.length) throw new Error('invalid match offset');
    const matchLen = readLen(src, posRef, token & 0x0f) + 4;
    if (out.length + matchLen > maxOut) throw new Error('output limit exceeded');
    for (let k = 0; k < matchLen; k++) out.push(out[out.length - off] ?? 0);
  }
  return Uint8Array.from(out);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Compress a UTF-8 string into a base64url-safe LZ4 payload. */
export function compressTextToLz4Base64(text: string): string {
  const packed = compressLz4Block(encoder.encode(text));
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** Inverse of {@link compressTextToLz4Base64}; throws on corrupt payloads. */
export function decompressTextFromLz4Base64(payload: string, maxOut?: number): string {
  if (typeof payload !== 'string' || !/^[A-Za-z0-9_-]*$/.test(payload)) throw new Error('invalid lz4 payload encoding');
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (payload.length % 4)) % 4);
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return decoder.decode(decompressLz4Block(bytes, maxOut));
}
