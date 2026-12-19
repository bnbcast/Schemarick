/* HUB75, touch display, e-paper, SSD1306 page buffer, GLSL error/uniform parsers & WebGL recovery (strict TS, zero deps). */

/** HUB75 RGB LED matrix framebuffer storing packed RGB bytes. */
export class Hub75FrameBuffer {
  private buf: Uint8Array;

  constructor(public readonly width = 64, public readonly height = 32) {
    this.buf = new Uint8Array(Math.max(1, width) * Math.max(1, height) * 3);
  }

  setPixel(x: number, y: number, r: number, g: number, b: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const o = (y * this.width + x) * 3;
    this.buf[o] = r & 0xff;
    this.buf[o + 1] = g & 0xff;
    this.buf[o + 2] = b & 0xff;
  }

  getPixel(x: number, y: number): [number, number, number] {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return [0, 0, 0];
    const o = (y * this.width + x) * 3;
    return [this.buf[o], this.buf[o + 1], this.buf[o + 2]];
  }
}

/** Map raw resistive touch ADC coordinates to rotated display pixel coordinates. */
export function mapTouchToDisplay(
  rawX: number,
  rawY: number,
  widthPx = 240,
  heightPx = 320,
  minRaw = 200,
  maxRaw = 3800
): { x: number; y: number } {
  const norm = (v: number) => Math.max(0, Math.min(1, (v - minRaw) / Math.max(1, maxRaw - minRaw)));
  return {
    x: Math.round(norm(rawX) * (widthPx - 1)),
    y: Math.round(norm(rawY) * (heightPx - 1))
  };
}

/** Schedule partial vs full e-paper refresh cycles to prevent ghosting. */
export function chooseEpaperRefreshMode(partialCount: number, maxPartialsBeforeFull = 10): 'partial' | 'full' {
  return partialCount >= maxPartialsBeforeFull ? 'full' : 'partial';
}

/** SSD1306 / SH1106 1-bit page-addressed monochrome OLED framebuffer. */
export class OledPageBuffer {
  public readonly pages: number;
  private data: Uint8Array;

  constructor(public readonly width = 128, public readonly height = 64) {
    this.pages = Math.ceil(height / 8);
    this.data = new Uint8Array(width * this.pages);
  }

  setPixel(x: number, y: number, on: boolean): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const idx = (y >> 3) * this.width + x;
    const bit = 1 << (y & 7);
    if (on) this.data[idx] |= bit;
    else this.data[idx] &= ~bit;
  }

  getPixel(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return (this.data[(y >> 3) * this.width + x] & (1 << (y & 7))) !== 0;
  }
}

/** Parse WebGL/GLSL shader compiler info log lines into structured `{ line, message }` errors. */
export function parseGlslCompileErrors(log: string): Array<{ line: number; message: string }> {
  const out: Array<{ line: number; message: string }> = [];
  for (const raw of log.split(/\r?\n/)) {
    const m = /^ERROR:\s*\d+:(\d+):\s*(.+)$/.exec(raw.trim());
    if (m) out.push({ line: parseInt(m[1], 10), message: m[2].trim() });
  }
  return out;
}

/** Extract GLSL `uniform` declarations to auto-generate hot-patch sliders. */
export function extractGlslUniforms(source: string): Array<{ type: string; name: string }> {
  const out: Array<{ type: string; name: string }> = [];
  const re = /^\s*uniform\s+(float|int|vec2|vec3|vec4|bool)\s+([A-Za-z_]\w*)\s*;/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) out.push({ type: m[1], name: m[2] });
  return out;
}

export const POST_FX_PRESETS = {
  bloom: { threshold: 0.78, intensity: 0.45, radius: 3 },
  vignette: { strength: 0.35, softness: 0.65 },
  chromaticAberration: { offsetPx: 1.5 }
} as const;

/** Downsample a 3D LiDAR/depth point cloud by keeping every `stride`-th point. */
export function downsamplePointCloud(
  points: Array<[number, number, number]>,
  stride = 2
): Array<[number, number, number]> {
  const step = Math.max(1, Math.floor(stride));
  return points.filter((_, i) => i % step === 0);
}

/** Lightweight GPU draw-call & frame-time counter accumulator. */
export class GpuFrameStats {
  public drawCalls = 0;
  public triangles = 0;
  public frameMs = 0;

  reset(): void {
    this.drawCalls = 0;
    this.triangles = 0;
    this.frameMs = 0;
  }

  recordDraw(triCount: number): void {
    this.drawCalls++;
    this.triangles += Math.max(0, triCount);
  }
}

/** Track WebGL context-lost / context-restored recovery state cleanly. */
export class WebGlRecoveryState {
  public contextLost = false;
  public lossCount = 0;

  onContextLost(): void {
    this.contextLost = true;
    this.lossCount++;
  }

  onContextRestored(): void {
    this.contextLost = false;
  }
}
