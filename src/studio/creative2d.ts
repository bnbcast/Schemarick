/* Processing-inspired 2D creative coding primitives for Schemarick (strict TypeScript, zero deps).
   Provides familiar `map`, `constrain`, `lerp`, `dist`, `radians`, `degrees`, `noise1D`,
   `PVector`, and a lightweight `createSketch2D` canvas host. */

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

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Smooth 1D value noise in `[0, 1]`. */
export function noise1D(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i), hash1(i + 1), u);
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

export interface Sketch2DContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  frameCount: number;
  mouseX: number;
  mouseY: number;
  mousePressed: boolean;
  background: (cssColor: string) => void;
  circle: (x: number, y: number, diameter: number, fill?: string, stroke?: string) => void;
  rect: (x: number, y: number, w: number, h: number, fill?: string, stroke?: string) => void;
  line: (x1: number, y1: number, x2: number, y2: number, stroke?: string, weight?: number) => void;
  noLoop: () => void;
  loop: () => void;
}

export interface Sketch2DHandle {
  start: () => void;
  stop: () => void;
  redraw: () => void;
  dispose: () => void;
}

/** Bind a Processing-style `setup()` / `draw()` lifecycle to an HTML `<canvas>`. */
export function createSketch2D(
  canvas: HTMLCanvasElement,
  hooks: {
    setup?: (p: Sketch2DContext) => void;
    draw?: (p: Sketch2DContext) => void;
  }
): Sketch2DHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  let raf = 0;
  let running = true;
  let disposed = false;

  const p: Sketch2DContext = {
    ctx,
    width: canvas.width,
    height: canvas.height,
    frameCount: 0,
    mouseX: 0,
    mouseY: 0,
    mousePressed: false,
    background: (cssColor: string) => {
      ctx.save();
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, p.width, p.height);
      ctx.restore();
    },
    circle: (x: number, y: number, diameter: number, fill?: string, stroke?: string) => {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0, diameter / 2), 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    rect: (x: number, y: number, w: number, h: number, fill?: string, stroke?: string) => {
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.strokeRect(x, y, w, h); }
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
    noLoop: () => { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    loop: () => { if (!running && !disposed) { running = true; schedule(); } }
  };

  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    p.mouseX = r.width > 0 ? ((e.clientX - r.left) / r.width) * p.width : 0;
    p.mouseY = r.height > 0 ? ((e.clientY - r.top) / r.height) * p.height : 0;
  };
  const onDown = () => { p.mousePressed = true; };
  const onUp = () => { p.mousePressed = false; };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);

  const tick = () => {
    if (disposed) return;
    p.width = canvas.width;
    p.height = canvas.height;
    p.frameCount++;
    if (hooks.draw) hooks.draw(p);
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
    dispose: () => {
      disposed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    }
  };
}
