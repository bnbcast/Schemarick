/* Pure-Node PNG icon generator (zlib only): gradient rounded square + white waveform.
   Writes public/icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png. */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function mix3(a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)); }
const C_BLUE = [10, 132, 255], C_PURPLE = [191, 90, 242], C_ORANGE = [255, 159, 10];
function gradient(x, y, s) {
  const t = (x + y) / (2 * s);
  return t < 0.55 ? mix3(C_BLUE, C_PURPLE, t / 0.55) : mix3(C_PURPLE, C_ORANGE, (t - 0.55) / 0.45);
}
const WAVE = [[12, 40], [24, 24], [33, 42], [41, 18], [52, 34]]; // in 64-box, from favicon
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}
function makePNG(size, { rounded = true, waveScale = 1 } = {}) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const r = size * 0.22, thick = size * 0.045 * waveScale;
  const pts = WAVE.map(([x, y]) => [x / 64 * size, y / 64 * size]);
  // center the wave vertically with a slight scale tweak for maskable
  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 4 + 1);
    raw[rowOff] = 0;
    for (let x = 0; x < size; x++) {
      const o = rowOff + 1 + x * 4;
      let alpha = 255;
      if (rounded) {
        const cx = Math.min(Math.max(x, r), size - r), cy = Math.min(Math.max(y, r), size - r);
        if (Math.hypot(x - cx, y - cy) > r) alpha = 0;
      }
      if (!alpha) { raw[o + 3] = 0; continue; }
      const [R, G, B] = gradient(x, y, size);
      let white = false;
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSeg(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) <= thick) { white = true; break; }
      }
      raw[o] = white ? 255 : R; raw[o + 1] = white ? 255 : G; raw[o + 2] = white ? 255 : B; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', makePNG(192));
writeFileSync('public/icons/icon-512.png', makePNG(512));
writeFileSync('public/icons/icon-maskable-512.png', makePNG(512, { rounded: false, waveScale: 0.8 }));
writeFileSync('public/icons/apple-touch-icon.png', makePNG(180, { rounded: false }));
console.log('icons written');
