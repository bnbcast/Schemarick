/* Processing-inspired 2D creative coding primitives for Schemarick (strict TypeScript, zero deps).
   Provides familiar `map`, `constrain`, `lerp`, `dist`, `radians`, `degrees`, `noise1D`,
   `PVector`, and a lightweight `createSketch2D` canvas host. */
import { TextMetricsCache, canvasBackingStoreSize, capTextureSize, clampDevicePixelRatio } from './perf-utils.ts';
import { createGraphicsSurface } from './perf-renderer.ts';

export function mapRange(value: number, start1: number, stop1: number, start2: number, stop2: number): number {
  if (stop1 === start1) return start2;
  return start2 + (stop2 - start2) * ((value - start1) / (stop1 - start1));
}

export function constrain(n: number, low: number, high: number): number {
  return Math.max(Math.min(n, high), low);
}

export function lerp(start: number, stop: number, amt: number): number {
  return (stop - start) * amt + start;
}

export function norm(value: number, start: number, stop: number): number {
  if (stop === start) return 0;
  return (value - start) / (stop - start);
}

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function mag(x: number, y: number, z = 0): number {
  return Math.hypot(x, y, z);
}

export function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function degrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export const sin = Math.sin;
export const cos = Math.cos;
export const tan = Math.tan;
export const atan2 = Math.atan2;

export function colorHsl(h: number, s: number, l: number, a = 1): string {
  const hue = ((h % 360) + 360) % 360;
  return `hsla(${hue.toFixed(1)}, ${constrain(s, 0, 100).toFixed(1)}%, ${constrain(l, 0, 100).toFixed(1)}%, ${constrain(a, 0, 1).toFixed(3)})`;
}

let _noiseSeedOffset = 0;
let _noiseOctaves = 4;
let _noiseFalloff = 0.5;

/** Set deterministic seed for `noise1D` / `noise2D`. */
export function noiseSeed(seed: number): void {
  _noiseSeedOffset = (Number.isFinite(seed) ? seed : 0) * 17.31;
}

/** Configure octave count and amplitude falloff for fractal noise. */
export function noiseDetail(octaves: number, falloff = 0.5): void {
  _noiseOctaves = Math.max(1, Math.min(8, Math.round(octaves)));
  _noiseFalloff = constrain(falloff, 0.1, 0.9);
}

/** Fractal 1D noise respecting `noiseDetail()` and `noiseSeed()`. */
export function fbm1D(x: number): number {
  let total = 0;
  let amp = 1;
  let freq = 1;
  let normSum = 0;
  for (let i = 0; i < _noiseOctaves; i++) {
    total += noise1D(x * freq) * amp;
    normSum += amp;
    amp *= _noiseFalloff;
    freq *= 2;
  }
  return normSum > 0 ? total / normSum : 0;
}

function hash1(n: number): number {
  const x = Math.sin((n + _noiseSeedOffset) * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Smooth 1D value noise in `[0, 1]`. */
export function noise1D(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i), hash1(i + 1), u);
}

/** Smooth 2D value noise in `[0, 1]`. */
export function noise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash1(ix + iy * 57.0);
  const b = hash1(ix + 1 + iy * 57.0);
  const c = hash1(ix + (iy + 1) * 57.0);
  const d = hash1(ix + 1 + (iy + 1) * 57.0);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** Smooth 3D value noise in `[0, 1]`. */
export function noise3D(x: number, y: number, z: number): number {
  const iz = Math.floor(z);
  const fz = z - iz;
  const uz = fz * fz * (3 - 2 * fz);
  const n0 = noise2D(x + iz * 19.1, y + iz * 33.7);
  const n1 = noise2D(x + (iz + 1) * 19.1, y + (iz + 1) * 33.7);
  return lerp(n0, n1, uz);
}

type PaletteMode = 'analogous' | 'triadic' | 'complementary';

/** Generate harmonious HSL CSS color palettes around a base hue in degrees. */
export function generatePalette(baseHue: number, mode: PaletteMode = 'analogous', sat = 72, light = 58): string[] {
  const offsets =
    mode === 'triadic' ? [0, 120, 240] :
    mode === 'complementary' ? [0, 180] :
    [-30, 0, 30];
  return offsets.map((o) => colorHsl(baseHue + o, sat, light));
}

/** Beginner-friendly Logo/Processing-style Turtle graphics helper over a 2D canvas context. */
export class Turtle2D {
  x: number;
  y: number;
  headingDeg = 0;
  penIsDown = true;
  private ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D, x = 0, y = 0) {
    this.ctx = ctx;
    this.x = x;
    this.y = y;
  }

  penUp(): this { this.penIsDown = false; return this; }
  penDown(): this { this.penIsDown = true; return this; }
  right(deg: number): this { this.headingDeg += deg; return this; }
  left(deg: number): this { this.headingDeg -= deg; return this; }

  forward(distPx: number): this {
    const rad = radians(this.headingDeg);
    const nx = this.x + Math.cos(rad) * distPx;
    const ny = this.y + Math.sin(rad) * distPx;
    if (this.penIsDown) {
      this.ctx.beginPath();
      this.ctx.moveTo(this.x, this.y);
      this.ctx.lineTo(nx, ny);
      this.ctx.stroke();
    }
    this.x = nx;
    this.y = ny;
    return this;
  }
}

/** Draw a callback repeated with `slices`-way radial symmetry around `(cx, cy)`. */
export function drawRadialSymmetry(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  slices: number,
  drawFn: (sliceIndex: number) => void
): void {
  const n = Math.max(1, Math.round(slices));
  const step = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(i * step);
    drawFn(i);
    ctx.restore();
  }
}

/** Lightweight 2D particle with Euler integration for creative sketches. */
export class Particle2D {
  pos: PVector;
  vel: PVector;
  acc: PVector;
  life: number;

  constructor(x: number, y: number, vx = 0, vy = 0, life = 1) {
    this.pos = new PVector(x, y);
    this.vel = new PVector(vx, vy);
    this.acc = new PVector(0, 0);
    this.life = life;
  }

  applyForce(fx: number, fy: number): void {
    this.acc.x += fx;
    this.acc.y += fy;
  }

  step(damping = 0.99, decay = 0.01): void {
    this.vel.add(this.acc);
    this.vel.mult(damping);
    this.pos.add(this.vel);
    this.acc.mult(0);
    this.life = Math.max(0, this.life - decay);
  }
}

/** Hooke's-law damped spring linking two `PVector` positions. */
export function applySpringForce(a: Particle2D, b: Particle2D, restLen: number, k = 0.05): void {
  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const f = (d - restLen) * k;
  const fx = (dx / d) * f;
  const fy = (dy / d) * f;
  a.applyForce(fx, fy);
  b.applyForce(-fx, -fy);
}

/** Draw subtle print margin and bleed guide overlays onto a 2D canvas. */
export function drawPrintGuides(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  marginPx = 24,
  bleedPx = 8
): void {
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(244,63,94,0.55)';
  ctx.strokeRect(bleedPx, bleedPx, width - bleedPx * 2, height - bleedPx * 2);
  ctx.strokeStyle = 'rgba(56,189,248,0.55)';
  ctx.strokeRect(marginPx, marginPx, width - marginPx * 2, height - marginPx * 2);
  ctx.restore();
}

/** Composite previous animation frames at translucent alpha for onion-skinning. */
export function drawOnionSkin(
  ctx: CanvasRenderingContext2D,
  prevFrames: CanvasImageSource[],
  baseAlpha = 0.25
): void {
  prevFrames.forEach((frame, i) => {
    ctx.save();
    ctx.globalAlpha = baseAlpha * ((i + 1) / Math.max(1, prevFrames.length));
    ctx.drawImage(frame, 0, 0);
    ctx.restore();
  });
}

/** Briefly flash a camera shutter overlay on a canvas when capturing a snapshot. */
export function drawShutterFlash(ctx: CanvasRenderingContext2D, width: number, height: number, alpha = 0.85): void {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${constrain(alpha, 0, 1)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Lightweight connected-component bounding-box blob detector over luminance threshold. */
export function findThresholdBlobs(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 200
): Array<{ x: number; y: number; w: number; h: number; pixels: number }> {
  const visited = new Uint8Array(width * height);
  const blobs: Array<{ x: number; y: number; w: number; h: number; pixels: number }> = [];
  const isBright = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return 0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0) >= threshold;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (visited[idx] || !isBright(x, y)) continue;
      const stack: number[] = [idx];
      visited[idx] = 1;
      let minX = x, maxX = x, minY = y, maxY = y, pixels = 0;
      while (stack.length) {
        const cur = stack.pop();
        if (cur === undefined) break;
        const cx = cur % width;
        const cy = (cur / width) | 0;
        pixels++;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (dx === undefined || dy === undefined) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (!visited[nIdx] && isBright(nx, ny)) { visited[nIdx] = 1; stack.push(nIdx); }
        }
      }
      if (pixels >= 4) blobs.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, pixels });
    }
  }
  return blobs;
}

/** Convert 2D polylines (in mm) into plotter-friendly GRBL G-code (`G0` travel / `G1` draw). */
export function polylinesToGcode(
  paths: Array<Array<[number, number]>>,
  feedRate = 1200,
  penUpZ = 3,
  penDownZ = 0
): string {
  const lines = ['G21 ; mm', 'G90 ; absolute', `G0 Z${penUpZ}`];
  for (const pts of paths) {
    if (!pts.length) continue;
    const p0 = pts[0];
    if (p0 === undefined) continue;
    lines.push(`G0 X${(p0[0] ?? 0).toFixed(2)} Y${(p0[1] ?? 0).toFixed(2)}`);
    lines.push(`G1 Z${penDownZ} F${feedRate}`);
    for (let i = 1; i < pts.length; i++) {
      const pi = pts[i];
      if (pi === undefined) continue;
      lines.push(`G1 X${(pi[0] ?? 0).toFixed(2)} Y${(pi[1] ?? 0).toFixed(2)}`);
    }
    lines.push(`G0 Z${penUpZ}`);
  }
  lines.push('G0 X0 Y0', 'M2');
  return lines.join('\n') + '\n';
}

/** Smoothly interpolate between two `#rrggbb` hex colors (`amt` clamped to `[0, 1]`). */
export function lerpColorHex(hex1: string, hex2: string, amt: number): string {
  const t = constrain(amt, 0, 1);
  const parse = (h: string): [number, number, number] => {
    const clean = h.replace('#', '').trim();
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parse(hex1);
  const [r2, g2, b2] = parse(hex2);
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${hex(lerp(r1, r2, t))}${hex(lerp(g1, g2, t))}${hex(lerp(b1, b2, t))}`;
}

/** Evaluate a 1D cubic Bezier curve at parameter `t ∈ [0, 1]`. */
export function bezierPoint(a: number, b: number, c: number, d: number, t: number): number {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

/** Evaluate a 1D Catmull-Rom spline segment at parameter `t ∈ [0, 1]`. */
export function curvePoint(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * b) +
    (-a + c) * t +
    (2 * a - 5 * b + 4 * c - d) * t2 +
    (-a + 3 * b - 3 * c + d) * t3
  );
}

/** Stroke a cubic Bezier curve on a 2D canvas context. */
export function drawBezier(
  ctx: CanvasRenderingContext2D,
  x1: number, y1: number,
  cx1: number, cy1: number,
  cx2: number, cy2: number,
  x2: number, y2: number
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
  ctx.stroke();
}

/** Normal-distribution random sample via Box-Muller transform. */
export function randomGaussian(mean = 0, sd = 1): number {
  let u1 = 0;
  let u2 = 0;
  while (u1 === 0) u1 = Math.random();
  while (u2 === 0) u2 = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z * sd + mean;
}

export class PVector {
  x: number;
  y: number;
  z: number;

  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  copy(): PVector {
    return new PVector(this.x, this.y, this.z);
  }

  add(v: PVector): this {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }

  sub(v: PVector): this {
    this.x -= v.x;
    this.y -= v.y;
    this.z -= v.z;
    return this;
  }

  mult(n: number): this {
    this.x *= n;
    this.y *= n;
    this.z *= n;
    return this;
  }

  mag(): number {
    return Math.hypot(this.x, this.y, this.z);
  }

  normalize(): this {
    const m = this.mag();
    if (m > 0) this.mult(1 / m);
    return this;
  }

  limit(max: number): this {
    const m = this.mag();
    if (m > max && m > 0) this.mult(max / m);
    return this;
  }

  heading(): number {
    return Math.atan2(this.y, this.x);
  }

  dot(v: PVector): number {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }

  cross(v: PVector): PVector {
    return new PVector(
      this.y * v.z - this.z * v.y,
      this.z * v.x - this.x * v.z,
      this.x * v.y - this.y * v.x
    );
  }

  static fromAngle(rad: number, length = 1): PVector {
    return new PVector(Math.cos(rad) * length, Math.sin(rad) * length, 0);
  }
}

/** Reusable cached 2D vector geometry object (Processing `PShape` equivalent). */
export class PShape {
  vertices: Array<[number, number]> = [];
  closed = false;
  fill: string | null = null;
  stroke: string | null = '#e2e8f0';
  strokeWeight = 1;

  vertex(x: number, y: number): this {
    this.vertices.push([x, y]);
    return this;
  }

  close(flag = true): this {
    this.closed = flag;
    return this;
  }

  translate(dx: number, dy: number): this {
    for (const v of this.vertices) { v[0] += dx; v[1] += dy; }
    return this;
  }

  scale(sx: number, sy = sx): this {
    for (const v of this.vertices) { v[0] *= sx; v[1] *= sy; }
    return this;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (!this.vertices.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(this.vertices[0]?.[0] ?? 0, this.vertices[0]?.[1] ?? 0);
    for (let i = 1; i < this.vertices.length; i++) {
      const v = this.vertices[i];
      if (v === undefined) continue;
      ctx.lineTo(v[0] ?? 0, v[1] ?? 0);
    }
    if (this.closed) ctx.closePath();
    if (this.fill) { ctx.fillStyle = this.fill; ctx.fill(); }
    if (this.stroke) { ctx.strokeStyle = this.stroke; ctx.lineWidth = this.strokeWeight; ctx.stroke(); }
    ctx.restore();
  }
}

/** Parse basic SVG path commands (`M`, `L`, `H`, `V`, `Z`, relative/absolute) into a `PShape`. */
export function parseSvgPathToShape(d: string): PShape {
  const shape = new PShape();
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)/g) || [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  const num = () => parseFloat(tokens[i++] || '0');
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i] ?? '')) cmd = tokens[i++] ?? '';
    if (cmd === 'M') { x = num(); y = num(); shape.vertex(x, y); cmd = 'L'; }
    else if (cmd === 'm') { x += num(); y += num(); shape.vertex(x, y); cmd = 'l'; }
    else if (cmd === 'L') { x = num(); y = num(); shape.vertex(x, y); }
    else if (cmd === 'l') { x += num(); y += num(); shape.vertex(x, y); }
    else if (cmd === 'H') { x = num(); shape.vertex(x, y); }
    else if (cmd === 'h') { x += num(); shape.vertex(x, y); }
    else if (cmd === 'V') { y = num(); shape.vertex(x, y); }
    else if (cmd === 'v') { y += num(); shape.vertex(x, y); }
    else if (cmd === 'Z' || cmd === 'z') { shape.close(true); cmd = ''; }
    else { i++; }
  }
  return shape;
}

/** Lightweight off-screen raster image wrapper supporting resize, crop, tint, and mask. */
export class PImage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;

  constructor(width: number, height: number) {
    this.canvas = document.createElement('canvas');
    // Cap against the safe hardware texture limit so huge sketches cannot blow up VRAM.
    this.canvas.width = capTextureSize(Math.max(1, Math.round(width)), 8192);
    this.canvas.height = capTextureSize(Math.max(1, Math.round(height)), 8192);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('PImage 2D context unavailable');
    this.ctx = ctx;
  }

  get width(): number { return this.canvas.width; }
  get height(): number { return this.canvas.height; }

  resize(w: number, h: number): PImage {
    const out = new PImage(w, h);
    out.ctx.drawImage(this.canvas, 0, 0, out.width, out.height);
    return out;
  }

  crop(x: number, y: number, w: number, h: number): PImage {
    const out = new PImage(w, h);
    out.ctx.drawImage(this.canvas, x, y, w, h, 0, 0, w, h);
    return out;
  }

  tint(cssColor: string): this {
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'source-atop';
    this.ctx.fillStyle = cssColor;
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.restore();
    return this;
  }

  mask(maskImg: PImage): this {
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'destination-in';
    this.ctx.drawImage(maskImg.canvas, 0, 0, this.width, this.height);
    this.ctx.restore();
    return this;
  }
}

interface Sketch2DContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  frameCount: number;
  mouseX: number;
  mouseY: number;
  pmouseX: number;
  pmouseY: number;
  mousePressed: boolean;
  mouseButton: 'LEFT' | 'CENTER' | 'RIGHT' | null;
  key: string;
  keyCode: string;
  keyPressed: boolean;
  touches: Array<{ id: number; x: number; y: number }>;
  background: (cssColor: string) => void;
  point: (x: number, y: number, stroke?: string, weight?: number) => void;
  circle: (x: number, y: number, diameter: number, fill?: string, stroke?: string) => void;
  ellipse: (x: number, y: number, w: number, h: number, fill?: string, stroke?: string) => void;
  rect: (x: number, y: number, w: number, h: number, fill?: string, stroke?: string) => void;
  square: (x: number, y: number, side: number, fill?: string, stroke?: string) => void;
  line: (x1: number, y1: number, x2: number, y2: number, stroke?: string, weight?: number) => void;
  triangle: (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, fill?: string, stroke?: string) => void;
  quad: (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number, fill?: string, stroke?: string) => void;
  arc: (x: number, y: number, w: number, h: number, start: number, stop: number, mode?: 'OPEN' | 'CHORD' | 'PIE', fill?: string, stroke?: string) => void;
  noLoop: () => void;
  loop: () => void;
  push: () => void;
  pop: () => void;
  translate: (x: number, y: number) => void;
  rotate: (rad: number) => void;
  scale: (sx: number, sy?: number) => void;
  shearX: (rad: number) => void;
  shearY: (rad: number) => void;
  blendMode: (mode: GlobalCompositeOperation) => void;
  applyMatrix: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  resetMatrix: () => void;
  clip: (x: number, y: number, w: number, h: number) => void;
  noClip: () => void;
  size: (w: number, h: number) => void;
  pixelDensity: (dpr?: number) => number;
  createGraphics: (w: number, h: number) => HTMLCanvasElement | OffscreenCanvas;
  strokeCap: (cap: CanvasLineCap) => void;
  strokeJoin: (join: CanvasLineJoin) => void;
  beginShape: () => void;
  vertex: (x: number, y: number) => void;
  endShape: (close?: boolean, fill?: string, stroke?: string) => void;
  text: (str: string, x: number, y: number, fill?: string) => void;
  textSize: (px: number) => void;
  textWidth: (str: string) => number;
  getPixel: (x: number, y: number) => Uint8ClampedArray;
  setPixel: (x: number, y: number, cssColor: string) => void;
  pixels: Uint8ClampedArray;
  loadPixels: () => Uint8ClampedArray;
  updatePixels: () => void;
  filter: (kind: 'GRAY' | 'INVERT' | 'THRESHOLD', threshold?: number) => void;
  frameRate: (fps: number) => void;
  fullScreen: () => void;
  colorMode: (mode: 'RGB' | 'HSB') => void;
  color: (a: number, b: number, c: number, alpha?: number) => string;
  fill: (cssColor: string) => void;
  noFill: () => void;
  stroke: (cssColor: string) => void;
  noStroke: () => void;
  strokeWeight: (w: number) => void;
  beginContour: () => void;
  endContour: () => void;
  rectMode: (mode: 'CORNER' | 'CENTER') => void;
  ellipseMode: (mode: 'CENTER' | 'CORNER') => void;
  imageMode: (mode: 'CORNER' | 'CENTER') => void;
  image: (src: CanvasImageSource, x: number, y: number, w?: number, h?: number) => void;
  textAlign: (horiz: CanvasTextAlign, vert?: CanvasTextBaseline) => void;
  textFont: (family: string) => void;
  copy: (src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => void;
  blend: (src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, mode: GlobalCompositeOperation) => void;
  drawGridHud: (stepPx?: number) => void;
}

interface Sketch2DHandle {
  start: () => void;
  stop: () => void;
  redraw: () => void;
  togglePause: () => boolean;
  stepFrame: () => void;
  captureSnapshot: (maxKeep?: number) => string;
  getSnapshots: () => string[];
  dispose: () => void;
}

/** Bind a Processing-style `setup()` / `draw()` lifecycle to an HTML `<canvas>`. */
export function createSketch2D(
  canvas: HTMLCanvasElement,
  hooks: {
    setup?: (p: Sketch2DContext) => void;
    draw?: (p: Sketch2DContext) => void;
    windowResized?: (p: Sketch2DContext) => void;
    mouseMoved?: (p: Sketch2DContext) => void;
    mouseDragged?: (p: Sketch2DContext) => void;
    mouseClicked?: (p: Sketch2DContext) => void;
    doubleClicked?: (p: Sketch2DContext) => void;
    mouseWheel?: (p: Sketch2DContext, deltaY: number) => void;
    keyPressed?: (p: Sketch2DContext, e: KeyboardEvent) => void;
    keyReleased?: (p: Sketch2DContext, e: KeyboardEvent) => void;
    keyTyped?: (p: Sketch2DContext, ch: string) => void;
  }
): Sketch2DHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  let raf = 0;
  let running = true;
  let disposed = false;
  let shapeVerts: Array<[number, number]> = [];
  let contourVerts: Array<Array<[number, number]>> = [];
  let inContour = false;
  let activeFill: string | null = '#e2e8f0';
  let activeStroke: string | null = '#e2e8f0';
  let rMode: 'CORNER' | 'CENTER' = 'CORNER';
  let eMode: 'CENTER' | 'CORNER' = 'CENTER';
  let iMode: 'CORNER' | 'CENTER' = 'CORNER';
  let fontFamily = 'system-ui, sans-serif';
  let fontSizePx = 14;
  let currentFont = `${fontSizePx}px ${fontFamily}`;
  let pixelImg: ImageData | null = null;
  let targetFps = 60;
  let lastFrameMs = 0;
  let cMode: 'RGB' | 'HSB' = 'RGB';
  let density = 1;
  let logicalW = Math.max(1, canvas.width);
  let logicalH = Math.max(1, canvas.height);
  const metrics = new TextMetricsCache(1024);
  const snapshots: string[] = [];

  const p: Sketch2DContext = {
    ctx,
    width: canvas.width,
    height: canvas.height,
    frameCount: 0,
    mouseX: 0,
    mouseY: 0,
    pmouseX: 0,
    pmouseY: 0,
    mousePressed: false,
    mouseButton: null,
    key: '',
    keyCode: '',
    keyPressed: false,
    touches: [],
    background: (cssColor: string) => {
      ctx.save();
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, p.width, p.height);
      ctx.restore();
    },
    point: (x: number, y: number, stroke = '#e2e8f0', weight = 1) => {
      ctx.fillStyle = stroke;
      ctx.fillRect(x - weight / 2, y - weight / 2, weight, weight);
    },
    circle: (x: number, y: number, diameter: number, fill?: string, stroke?: string) => {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0, diameter / 2), 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    ellipse: (x: number, y: number, w: number, h: number, fill?: string, stroke?: string) => {
      const cx = eMode === 'CORNER' ? x + w / 2 : x;
      const cy = eMode === 'CORNER' ? y + h / 2 : y;
      const f = fill ?? activeFill;
      const s = stroke ?? activeStroke;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2);
      if (f) { ctx.fillStyle = f; ctx.fill(); }
      if (s) { ctx.strokeStyle = s; ctx.stroke(); }
    },
    rect: (x: number, y: number, w: number, h: number, fill?: string, stroke?: string) => {
      const rx = rMode === 'CENTER' ? x - w / 2 : x;
      const ry = rMode === 'CENTER' ? y - h / 2 : y;
      const f = fill ?? activeFill;
      const s = stroke ?? activeStroke;
      if (f) { ctx.fillStyle = f; ctx.fillRect(rx, ry, w, h); }
      if (s) { ctx.strokeStyle = s; ctx.strokeRect(rx, ry, w, h); }
    },
    square: (x: number, y: number, side: number, fill?: string, stroke?: string) => {
      const rx = rMode === 'CENTER' ? x - side / 2 : x;
      const ry = rMode === 'CENTER' ? y - side / 2 : y;
      const f = fill ?? activeFill;
      const s = stroke ?? activeStroke;
      if (f) { ctx.fillStyle = f; ctx.fillRect(rx, ry, side, side); }
      if (s) { ctx.strokeStyle = s; ctx.strokeRect(rx, ry, side, side); }
    },
    line: (x1: number, y1: number, x2: number, y2: number, stroke = '#e2e8f0', weight = 1) => {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    },
    triangle: (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, fill?: string, stroke?: string) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    quad: (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number, fill?: string, stroke?: string) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    arc: (x: number, y: number, w: number, h: number, start: number, stop: number, mode: 'OPEN' | 'CHORD' | 'PIE' = 'OPEN', fill?: string, stroke?: string) => {
      ctx.beginPath();
      if (mode === 'PIE') ctx.moveTo(x, y);
      ctx.ellipse(x, y, Math.max(0, w / 2), Math.max(0, h / 2), 0, start, stop);
      if (mode === 'PIE' || mode === 'CHORD') ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    noLoop: () => { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    loop: () => { if (!running && !disposed) { running = true; schedule(); } },
    push: () => { ctx.save(); },
    pop: () => { ctx.restore(); },
    translate: (x: number, y: number) => { ctx.translate(x, y); },
    rotate: (rad: number) => { ctx.rotate(rad); },
    scale: (sx: number, sy?: number) => { ctx.scale(sx, sy ?? sx); },
    shearX: (rad: number) => { ctx.transform(1, 0, Math.tan(rad), 1, 0, 0); },
    shearY: (rad: number) => { ctx.transform(1, Math.tan(rad), 0, 1, 0, 0); },
    blendMode: (mode: GlobalCompositeOperation) => { ctx.globalCompositeOperation = mode; },
    applyMatrix: (a: number, b: number, c: number, d: number, e: number, f: number) => { ctx.transform(a, b, c, d, e, f); },
    resetMatrix: () => { ctx.setTransform(1, 0, 0, 1, 0, 0); },
    clip: (x: number, y: number, w: number, h: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    },
    noClip: () => { ctx.restore(); },
    size: (w: number, h: number) => {
      const cssW = Math.max(1, Math.round(w));
      const cssH = Math.max(1, Math.round(h));
      const backing = canvasBackingStoreSize(cssW, cssH, density);
      canvas.width = backing.width;
      canvas.height = backing.height;
      if (canvas.style) {
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
      }
      ctx.setTransform(backing.dpr, 0, 0, backing.dpr, 0, 0);
      logicalW = cssW;
      logicalH = cssH;
      p.width = cssW;
      p.height = cssH;
    },
    pixelDensity: (dpr?: number) => {
      density = clampDevicePixelRatio(dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
      const backing = canvasBackingStoreSize(logicalW, logicalH, density);
      canvas.width = backing.width;
      canvas.height = backing.height;
      if (canvas.style) {
        canvas.style.width = `${logicalW}px`;
        canvas.style.height = `${logicalH}px`;
      }
      ctx.setTransform(backing.dpr, 0, 0, backing.dpr, 0, 0);
      return density;
    },
    createGraphics: (w: number, h: number) => {
      // Prefer OffscreenCanvas where supported (cheap to hand to a worker), else main-thread canvas.
      const g = createGraphicsSurface<HTMLCanvasElement | OffscreenCanvas>(w, h, {
        OffscreenCanvasCtor: typeof OffscreenCanvas !== 'undefined' ? OffscreenCanvas : null,
        fallback: (width, height) => {
          const off = document.createElement('canvas');
          off.width = width;
          off.height = height;
          return off;
        },
        maxDim: 8192
      });
      return g.surface;
    },
    strokeCap: (cap: CanvasLineCap) => { ctx.lineCap = cap; },
    strokeJoin: (join: CanvasLineJoin) => { ctx.lineJoin = join; },
    beginShape: () => { shapeVerts.length = 0; contourVerts.length = 0; inContour = false; },
    vertex: (x: number, y: number) => {
      const lastContour = contourVerts[contourVerts.length - 1];
      if (inContour && lastContour !== undefined) lastContour.push([x, y]);
      else shapeVerts.push([x, y]);
    },
    endShape: (close = false, fill?: string, stroke?: string) => {
      if (!shapeVerts.length) return;
      ctx.beginPath();
      const sv0 = shapeVerts[0];
      ctx.moveTo(sv0?.[0] ?? 0, sv0?.[1] ?? 0);
      for (let i = 1; i < shapeVerts.length; i++) {
        const sv = shapeVerts[i];
        if (sv === undefined) continue;
        ctx.lineTo(sv[0] ?? 0, sv[1] ?? 0);
      }
      if (close) ctx.closePath();
      for (const hole of contourVerts) {
        if (!hole.length) continue;
        const h0 = hole[0];
        ctx.moveTo(h0?.[0] ?? 0, h0?.[1] ?? 0);
        for (let i = 1; i < hole.length; i++) {
          const hp = hole[i];
          if (hp === undefined) continue;
          ctx.lineTo(hp[0] ?? 0, hp[1] ?? 0);
        }
        ctx.closePath();
      }
      const f = fill ?? activeFill;
      const s = stroke ?? activeStroke;
      if (f) { ctx.fillStyle = f; ctx.fill(contourVerts.length ? 'evenodd' : 'nonzero'); }
      if (s) { ctx.strokeStyle = s; ctx.stroke(); }
      shapeVerts.length = 0;
      contourVerts.length = 0;
      inContour = false;
    },
    text: (str: string, x: number, y: number, fill?: string) => {
      ctx.font = currentFont;
      const f = fill ?? activeFill ?? '#e2e8f0';
      ctx.fillStyle = f;
      ctx.fillText(str, x, y);
    },
    textSize: (px: number) => {
      fontSizePx = Math.max(1, px);
      currentFont = `${fontSizePx}px ${fontFamily}`;
      ctx.font = currentFont;
    },
    textWidth: (str: string) => metrics.measure(ctx, str, currentFont),
    getPixel: (x: number, y: number) => ctx.getImageData(Math.round(x * density), Math.round(y * density), 1, 1).data,
    setPixel: (x: number, y: number, cssColor: string) => {
      ctx.fillStyle = cssColor;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    },
    pixels: new Uint8ClampedArray(0),
    loadPixels: () => {
      pixelImg = ctx.getImageData(0, 0, Math.max(1, canvas.width), Math.max(1, canvas.height));
      p.pixels = pixelImg.data;
      return pixelImg.data;
    },
    updatePixels: () => {
      if (pixelImg) ctx.putImageData(pixelImg, 0, 0);
    },
    filter: (kind: 'GRAY' | 'INVERT' | 'THRESHOLD', threshold = 0.5) => {
      const data = p.loadPixels();
      const th = constrain(threshold, 0, 1) * 255;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (kind === 'INVERT') {
          data[i] = 255 - r;
          data[i + 1] = 255 - g;
          data[i + 2] = 255 - b;
        } else {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const v = kind === 'THRESHOLD' ? (lum >= th ? 255 : 0) : Math.round(lum);
          data[i] = v;
          data[i + 1] = v;
          data[i + 2] = v;
        }
      }
      p.updatePixels();
    },
    frameRate: (fps: number) => { targetFps = Math.max(1, Math.min(120, fps)); },
    fullScreen: () => {
      if (canvas.requestFullscreen) {
        void canvas.requestFullscreen().catch(() => { /* ignore user-gesture blocks */ });
      }
    },
    colorMode: (mode: 'RGB' | 'HSB') => { cMode = mode; },
    color: (a: number, b: number, c: number, alpha = 1) => {
      if (cMode === 'HSB') {
        const l = Math.max(0, Math.min(100, c * (1 - b / 200)));
        return colorHsl(a, b, l, alpha);
      }
      return `rgba(${Math.round(constrain(a, 0, 255))},${Math.round(constrain(b, 0, 255))},${Math.round(constrain(c, 0, 255))},${constrain(alpha, 0, 1)})`;
    },
    fill: (cssColor: string) => { activeFill = cssColor; ctx.fillStyle = cssColor; },
    noFill: () => { activeFill = null; },
    stroke: (cssColor: string) => { activeStroke = cssColor; ctx.strokeStyle = cssColor; },
    noStroke: () => { activeStroke = null; },
    strokeWeight: (w: number) => { ctx.lineWidth = Math.max(0, w); },
    beginContour: () => { inContour = true; contourVerts.push([]); },
    endContour: () => { inContour = false; },
    rectMode: (mode: 'CORNER' | 'CENTER') => { rMode = mode; },
    ellipseMode: (mode: 'CENTER' | 'CORNER') => { eMode = mode; },
    imageMode: (mode: 'CORNER' | 'CENTER') => { iMode = mode; },
    image: (src: CanvasImageSource, x: number, y: number, w?: number, h?: number) => {
      if (w != null && h != null) {
        const ix = iMode === 'CENTER' ? x - w / 2 : x;
        const iy = iMode === 'CENTER' ? y - h / 2 : y;
        ctx.drawImage(src, ix, iy, w, h);
      } else {
        ctx.drawImage(src, x, y);
      }
    },
    textAlign: (horiz: CanvasTextAlign, vert?: CanvasTextBaseline) => {
      ctx.textAlign = horiz;
      if (vert) ctx.textBaseline = vert;
    },
    textFont: (family: string) => {
      fontFamily = family || 'system-ui, sans-serif';
      currentFont = `${fontSizePx}px ${fontFamily}`;
      ctx.font = currentFont;
    },
    copy: (src, sx, sy, sw, sh, dx, dy, dw, dh) => {
      ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
    },
    blend: (src, sx, sy, sw, sh, dx, dy, dw, dh, mode) => {
      ctx.save();
      ctx.globalCompositeOperation = mode;
      ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
      ctx.restore();
    },
    drawGridHud: (stepPx = 40) => {
      const s = Math.max(8, stepPx);
      ctx.save();
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = s; gx < p.width; gx += s) { ctx.moveTo(gx, 0); ctx.lineTo(gx, p.height); }
      for (let gy = s; gy < p.height; gy += s) { ctx.moveTo(0, gy); ctx.lineTo(p.width, gy); }
      ctx.stroke();
      const label = `(${Math.round(p.mouseX)}, ${Math.round(p.mouseY)}) · f${p.frameCount}`;
      const tw = metrics.measure(ctx, label, '11px monospace') + 12;
      ctx.fillStyle = 'rgba(15,23,42,0.82)';
      ctx.fillRect(8, 8, tw, 20);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(label, 14, 22);
      ctx.restore();
    }
  };

  const toCanvas = (clientX: number, clientY: number): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [
      r.width > 0 ? ((clientX - r.left) / r.width) * p.width : 0,
      r.height > 0 ? ((clientY - r.top) / r.height) * p.height : 0
    ];
  };
  const onMove = (e: PointerEvent) => {
    p.pmouseX = p.mouseX;
    p.pmouseY = p.mouseY;
    [p.mouseX, p.mouseY] = toCanvas(e.clientX, e.clientY);
    if (p.mousePressed && hooks.mouseDragged) hooks.mouseDragged(p);
    else if (!p.mousePressed && hooks.mouseMoved) hooks.mouseMoved(p);
  };
  const onDown = (e: PointerEvent) => {
    p.mousePressed = true;
    p.mouseButton = e.button === 1 ? 'CENTER' : e.button === 2 ? 'RIGHT' : 'LEFT';
  };
  const onUp = () => { p.mousePressed = false; p.mouseButton = null; };
  const onClick = () => { if (!disposed && hooks.mouseClicked) hooks.mouseClicked(p); };
  const onDblClick = () => { if (!disposed && hooks.doubleClicked) hooks.doubleClicked(p); };
  const onWheel = (e: WheelEvent) => { if (!disposed && hooks.mouseWheel) hooks.mouseWheel(p, e.deltaY); };
  const onKeyDown = (e: KeyboardEvent) => {
    p.key = e.key; p.keyCode = e.code; p.keyPressed = true;
    if (!disposed && hooks.keyPressed) hooks.keyPressed(p, e);
    if (!disposed && e.key.length === 1 && hooks.keyTyped) hooks.keyTyped(p, e.key);
  };
  const onKeyUp = (e: KeyboardEvent) => {
    p.key = e.key; p.keyCode = e.code; p.keyPressed = false;
    if (!disposed && hooks.keyReleased) hooks.keyReleased(p, e);
  };
  const syncTouches = (e: TouchEvent) => {
    const touches = p.touches;
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      if (t === undefined) continue;
      const [tx = 0, ty = 0] = toCanvas(t.clientX, t.clientY);
      const slot = touches[i];
      if (slot) {
        slot.id = t.identifier;
        slot.x = tx;
        slot.y = ty;
      } else {
        touches.push({ id: t.identifier, x: tx, y: ty });
      }
    }
    touches.length = e.touches.length;
  };
  const onResize = () => { if (!disposed && hooks.windowResized) hooks.windowResized(p); };
  const onVisibility = () => {
    if (!disposed && !(typeof document !== 'undefined' && document.hidden) && running && !raf) schedule();
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('touchstart', syncTouches, { passive: true });
  canvas.addEventListener('touchmove', syncTouches, { passive: true });
  canvas.addEventListener('touchend', syncTouches, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);

  const tick = (now = 0) => {
    if (disposed) return;
    // Pause the draw loop entirely in hidden tabs; visibilitychange restarts it.
    if (typeof document !== 'undefined' && document.hidden) {
      raf = 0;
      return;
    }
    const minDelta = 1000 / targetFps;
    if (lastFrameMs === 0 || now - lastFrameMs >= minDelta - 1) {
      lastFrameMs = now;
      if (density === 1 && (canvas.width !== logicalW || canvas.height !== logicalH)) {
        // Adopt external canvas resizes (legacy behavior) when no HiDPI transform is active.
        logicalW = Math.max(1, canvas.width);
        logicalH = Math.max(1, canvas.height);
      }
      p.width = logicalW;
      p.height = logicalH;
      p.frameCount++;
      if (hooks.draw) hooks.draw(p);
    }
    if (running) raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    if (!raf && running && !disposed) raf = requestAnimationFrame(tick);
  };

  return {
    start: () => {
      if (disposed) return;
      if (hooks.setup) hooks.setup(p);
      running = true;
      schedule();
    },
    stop: () => { p.noLoop(); },
    redraw: () => { if (!disposed && hooks.draw) { p.frameCount++; hooks.draw(p); } },
    togglePause: () => {
      if (running) { p.noLoop(); return false; }
      p.loop();
      return true;
    },
    stepFrame: () => {
      p.noLoop();
      if (!disposed && hooks.draw) { p.frameCount++; hooks.draw(p); }
    },
    captureSnapshot: (maxKeep = 12) => {
      const url = canvas.toDataURL('image/png');
      snapshots.push(url);
      if (snapshots.length > maxKeep) snapshots.splice(0, snapshots.length - maxKeep);
      return url;
    },
    getSnapshots: () => snapshots.slice(),
    dispose: () => {
      disposed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', syncTouches);
      canvas.removeEventListener('touchmove', syncTouches);
      canvas.removeEventListener('touchend', syncTouches);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      snapshots.length = 0;
      pixelImg = null;
      metrics.clear();
    }
  };
}
