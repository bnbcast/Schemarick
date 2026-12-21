import { reportCaughtError } from './error-reporting.ts';
/* Renderer backend selection, OffscreenCanvas fallback and GPU memory accounting.
 * Pure helpers with injectable probes so they run in Node tests. */

export type RendererBackend = 'webgl2' | 'webgl1' | 'canvas2d';

export interface RendererProbe {
  /** `canvas.getContext('webgl2')` succeeded. */
  webgl2?: boolean;
  /** `canvas.getContext('webgl')` succeeded. */
  webgl1?: boolean;
  /** Context is software-rendered (SwiftShader/llvmpipe) and too slow for shaders. */
  software?: boolean;
}

/**
 * Pick the best available canvas backend. Software-rendered WebGL is treated as
 * unavailable so the 2D Canvas fallback stays smooth instead of dropping frames.
 */
export function selectRendererBackend(probe: RendererProbe): RendererBackend {
  if (probe.software) return 'canvas2d';
  if (probe.webgl2) return 'webgl2';
  if (probe.webgl1) return 'webgl1';
  return 'canvas2d';
}

/** Whether a headless/worker scope can hand an OffscreenCanvas to a render thread. */
export function canUseOffscreenCanvas(scope: { OffscreenCanvas?: unknown } = globalThis as { OffscreenCanvas?: unknown }): boolean {
  return typeof scope.OffscreenCanvas === 'function' || typeof scope.OffscreenCanvas === 'object';
}

export interface GraphicsSurfaceOptions<T> {
  /** OffscreenCanvas-compatible constructor, when the scope provides one. */
  OffscreenCanvasCtor?: (new (width: number, height: number) => T) | null;
  /** Main-thread fallback factory (DOM canvas in browsers, fake in tests). */
  fallback: (width: number, height: number) => T;
  /** Hard cap for either dimension (MAX_TEXTURE_SIZE / browser limit). */
  maxDim?: number;
}

export interface GraphicsSurface<T> {
  surface: T;
  offscreen: boolean;
  width: number;
  height: number;
}

/**
 * Create an offscreen drawing surface when supported, otherwise fall back to a
 * main-thread canvas. Dimensions are clamped to `maxDim` so a huge sketch can
 * never blow up VRAM.
 */
export function createGraphicsSurface<T>(width: number, height: number, opts: GraphicsSurfaceOptions<T>): GraphicsSurface<T> {
  const cap = Number.isFinite(opts.maxDim) && (opts.maxDim as number) > 0 ? Math.floor(opts.maxDim as number) : 8192;
  const w = Math.min(cap, Math.max(1, Number.isFinite(width) ? Math.round(width) : 1));
  const h = Math.min(cap, Math.max(1, Number.isFinite(height) ? Math.round(height) : 1));
  const Ctor = opts.OffscreenCanvasCtor;
  if (Ctor) {
    try {
      return { surface: new Ctor(w, h), offscreen: true, width: w, height: h };
    } catch (caught) { reportCaughtError('studio-perf-renderer', caught); /* constructor blocked (e.g. disabled in insecure context) -> fall through */ }
  }
  return { surface: opts.fallback(w, h), offscreen: false, width: w, height: h };
}

/** Estimate the GPU/heap footprint of an RGBA pixel buffer (bytes). */
export function estimateRgbaBytes(width: number, height: number, bytesPerPixel = 4): number {
  const w = Number.isFinite(width) ? Math.max(0, Math.floor(width)) : 0;
  const h = Number.isFinite(height) ? Math.max(0, Math.floor(height)) : 0;
  const bpp = Number.isFinite(bytesPerPixel) && bytesPerPixel > 0 ? Math.floor(bytesPerPixel) : 4;
  return w * h * bpp;
}

interface CanvasEffectOffender {
  selector: string;
  declaration: string;
  reason: 'blur-filter' | 'backdrop-filter' | 'box-shadow';
}

const CANVAS_SELECTOR = /(?:^|[\s,>+~])(?:canvas\b|\.canvas-wrap\b|\[data-testid[^\]]*canvas[^\]]*\]|svg\[data-wiring)/i;

/**
 * 0746: find expensive compositing effects (blur filters, backdrop filters,
 * box shadows) applied directly to animated canvas surfaces. Those force the
 * compositor to re-blur a full-screen layer every frame. Comments are stripped
 * and nested at-rules are handled by matching the innermost selector text.
 */
export function findExpensiveCanvasEffects(css: string): CanvasEffectOffender[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const offenders: CanvasEffectOffender[] = [];
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = rule.exec(text)) !== null) {
    const selector = (match[1] ?? '').trim().split('\n').pop()?.trim() ?? '';
    const body = match[2] ?? '';
    if (!selector || !CANVAS_SELECTOR.test(selector)) continue;
    for (const raw of body.split(';')) {
      const declaration = raw.trim();
      if (!declaration) continue;
      if (/^filter\s*:\s*[^;]*\bblur\(/i.test(declaration)) offenders.push({ selector, declaration, reason: 'blur-filter' });
      else if (/^backdrop-filter\s*:/i.test(declaration)) offenders.push({ selector, declaration, reason: 'backdrop-filter' });
      else if (/^box-shadow\s*:/i.test(declaration)) offenders.push({ selector, declaration, reason: 'box-shadow' });
    }
  }
  return offenders;
}
