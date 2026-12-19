/* Google Fonts loader, color conversion, anaglyph, Bezier patch, data folder, timeline & PWA manifest (strict TS, zero deps). */

/** Build a Google Fonts stylesheet URL for a given font family name. */
export function buildGoogleFontUrl(family: string, weights: number[] = [400, 700]): string {
  const encoded = encodeURIComponent(family.trim()).replace(/%20/g, '+');
  const w = weights.slice().sort((a, b) => a - b).join(';');
  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@${w}&display=swap`;
}

/** Convert RGB bytes (`0..255`) to `#rrggbb` hex string. */
export function rgbToHexString(r: number, g: number, b: number): string {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

/** Parse a `#rgb` or `#rrggbb` hex color string into `[r, g, b]`. */
export function hexToRgbTuple(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16)
  ];
}

/** Combine left-eye and right-eye RGB pixels into a red-cyan stereoscopic anaglyph pixel. */
export function computeAnaglyphRgb(
  left: [number, number, number],
  right: [number, number, number]
): [number, number, number] {
  return [left[0], right[1], right[2]];
}

/** Evaluate a quadratic 3x3 Bezier surface patch at parametric `(u, v)` in `[0, 1]`. */
export function evalQuadraticBezierPatch(
  grid: Array<Array<[number, number, number]>>,
  u: number,
  v: number
): [number, number, number] {
  const b = (t: number): [number, number, number] => [(1 - t) * (1 - t), 2 * (1 - t) * t, t * t];
  const bu = b(Math.max(0, Math.min(1, u)));
  const bv = b(Math.max(0, Math.min(1, v)));
  let x = 0; let y = 0; let z = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const w = bu[i] * bv[j];
      const pt = grid[i]?.[j] ?? [0, 0, 0];
      x += pt[0] * w; y += pt[1] * w; z += pt[2] * w;
    }
  }
  return [x, y, z];
}

export const SKETCH_CONTROL_OVERLAY_KEYS: ReadonlyArray<{ key: string; action: string }> = [
  { key: 'Space', action: 'Pause / Resume sketch' },
  { key: 'R', action: 'Restart sketch' },
  { key: 'S', action: 'Save frame snapshot' },
  { key: 'F', action: 'Toggle fullscreen' }
];

export const VIRTUAL_DPAD_LAYOUT: ReadonlyArray<{ id: 'up' | 'down' | 'left' | 'right' | 'a' | 'b'; label: string }> = [
  { id: 'up', label: '▲' },
  { id: 'down', label: '▼' },
  { id: 'left', label: '◄' },
  { id: 'right', label: '►' },
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' }
];

/** In-memory virtual project `data/` folder storing uploaded assets. */
export class VirtualDataFolder {
  private assets = new Map<string, string | Uint8Array>();

  put(filename: string, content: string | Uint8Array): void {
    this.assets.set(filename.trim(), content);
  }

  get(filename: string): string | Uint8Array | null {
    return this.assets.get(filename.trim()) ?? null;
  }

  remove(filename: string): boolean {
    return this.assets.delete(filename.trim());
  }

  list(): string[] {
    return Array.from(this.assets.keys());
  }
}

/** Deterministic animation timeline scrubber tracking frame index and loop playback. */
export class AnimationTimeline {
  public frame = 0;
  public playing = false;

  constructor(public readonly totalFrames = 120) {}

  seek(frameIndex: number): number {
    this.frame = Math.max(0, Math.min(this.totalFrames - 1, Math.floor(frameIndex)));
    return this.frame;
  }

  step(): number {
    this.frame = (this.frame + 1) % Math.max(1, this.totalFrames);
    return this.frame;
  }

  progress01(): number {
    return this.totalFrames <= 1 ? 0 : this.frame / (this.totalFrames - 1);
  }
}

/** Generate a compact barcode-style SVG encoding ASCII text bits as vertical bars. */
export function buildBarcodeSvg(text: string, height = 48, barWidth = 2): string {
  let x = 8;
  const rects: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    for (let b = 7; b >= 0; b--) {
      if ((code >> b) & 1) {
        rects.push(`<rect x="${x}" y="6" width="${barWidth}" height="${height - 12}" fill="#0f172a"/>`);
      }
      x += barWidth;
    }
    x += barWidth;
  }
  const width = x + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#ffffff"/>${rects.join('')}</svg>`;
}

/** Build a standalone installable PWA `manifest.webmanifest` JSON string for an exported sketch. */
export function buildSketchPwaManifest(name: string, themeColor = '#0f172a'): string {
  return JSON.stringify(
    {
      name,
      short_name: name.slice(0, 12),
      start_url: './index.html',
      display: 'standalone',
      background_color: themeColor,
      theme_color: themeColor
    },
    null,
    2
  );
}
