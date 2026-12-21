import { reportCaughtError } from './error-reporting.ts';
/* HUB75, touch display, e-paper, SSD1306 page buffer, GLSL error/uniform parsers & WebGL recovery (strict TS, zero deps). */

/** HUB75 RGB LED matrix framebuffer storing packed RGB bytes. */
export class Hub75FrameBuffer {
  readonly width: number;
  readonly height: number;
  private buf: Uint8Array;

  constructor(width = 64, height = 32) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.buf = new Uint8Array(this.width * this.height * 3);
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
    return [this.buf[o] ?? 0, this.buf[o + 1] ?? 0, this.buf[o + 2] ?? 0];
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
  readonly width: number;
  readonly height: number;
  readonly pages: number;
  private data: Uint8Array;

  constructor(width = 128, height = 64) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pages = Math.ceil(this.height / 8);
    this.data = new Uint8Array(this.width * this.pages);
  }

  setPixel(x: number, y: number, on: boolean): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const idx = (y >> 3) * this.width + x;
    const bit = 1 << (y & 7);
    if (on) this.data[idx] = (this.data[idx] ?? 0) | bit;
    else this.data[idx] = (this.data[idx] ?? 0) & ~bit;
  }

  getPixel(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return ((this.data[(y >> 3) * this.width + x] ?? 0) & (1 << (y & 7))) !== 0;
  }
}

/** Parse WebGL/GLSL shader compiler info log lines into structured `{ line, message }` errors. */
export function parseGlslCompileErrors(log: string): Array<{ line: number; message: string }> {
  const out: Array<{ line: number; message: string }> = [];
  for (const raw of log.split(/\r?\n/)) {
    const m = /^ERROR:\s*\d+:(\d+):\s*(.+)$/.exec(raw.trim());
    if (m) out.push({ line: parseInt(m[1] ?? '', 10), message: (m[2] ?? '').trim() });
  }
  return out;
}

/** Extract GLSL `uniform` declarations to auto-generate hot-patch sliders. */
export function extractGlslUniforms(source: string): Array<{ type: string; name: string }> {
  const out: Array<{ type: string; name: string }> = [];
  const re = /^\s*uniform\s+(float|int|vec2|vec3|vec4|bool)\s+([A-Za-z_]\w*)\s*;/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) out.push({ type: m[1] ?? '', name: m[2] ?? '' });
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

export type WebGlResourceKind = 'texture' | 'buffer' | 'vertexArray' | 'framebuffer' | 'renderbuffer' | 'program' | 'shader';

export interface WebGlDisposeApi {
  deleteTexture?: (resource: never) => void;
  deleteBuffer?: (resource: never) => void;
  deleteVertexArray?: (resource: never) => void;
  deleteFramebuffer?: (resource: never) => void;
  deleteRenderbuffer?: (resource: never) => void;
  deleteProgram?: (resource: never) => void;
  deleteShader?: (resource: never) => void;
}

const DISPOSE_METHOD: Record<WebGlResourceKind, keyof WebGlDisposeApi> = {
  texture: 'deleteTexture',
  buffer: 'deleteBuffer',
  vertexArray: 'deleteVertexArray',
  framebuffer: 'deleteFramebuffer',
  renderbuffer: 'deleteRenderbuffer',
  program: 'deleteProgram',
  shader: 'deleteShader'
};

/**
 * Tracks every GPU allocation (textures, VBOs, VAOs, FBOs, renderbuffers, programs,
 * shaders) so a viewport can dispose them explicitly on unmount/project switch and
 * so dev diagnostics can assert zero growth across repeated open/close cycles.
 */
export class WebGlResourceTracker {
  private readonly live = new Map<WebGlResourceKind, Set<object>>();
  private allocated = 0;
  private disposed = 0;

  constructor() {
    for (const kind of Object.keys(DISPOSE_METHOD) as WebGlResourceKind[]) this.live.set(kind, new Set());
  }

  track<K extends WebGlResourceKind, R extends object>(kind: K, resource: R | null | undefined): R | null {
    if (!resource) return null;
    this.live.get(kind)?.add(resource);
    this.allocated++;
    return resource;
  }

  trackTexture<R extends object>(r: R | null | undefined): R | null { return this.track('texture', r); }
  trackBuffer<R extends object>(r: R | null | undefined): R | null { return this.track('buffer', r); }
  trackVertexArray<R extends object>(r: R | null | undefined): R | null { return this.track('vertexArray', r); }
  trackFramebuffer<R extends object>(r: R | null | undefined): R | null { return this.track('framebuffer', r); }
  trackRenderbuffer<R extends object>(r: R | null | undefined): R | null { return this.track('renderbuffer', r); }
  trackProgram<R extends object>(r: R | null | undefined): R | null { return this.track('program', r); }
  trackShader<R extends object>(r: R | null | undefined): R | null { return this.track('shader', r); }

  /** Delete every tracked resource through the GL object and clear the registry. */
  disposeAll(gl: WebGlDisposeApi): number {
    let count = 0;
    for (const [kind, set] of this.live) {
      const method = DISPOSE_METHOD[kind];
      const del = gl[method] as ((resource: object) => void) | undefined;
      if (!del) continue;
      for (const resource of set) {
        try {
          del.call(gl, resource);
          count++;
        } catch (caught) { reportCaughtError('studio-display-shader-helpers', caught); /* context already lost: resource is gone with the context */ }
      }
      this.disposed += set.size;
      set.clear();
    }
    return count;
  }

  get liveCount(): number {
    let n = 0;
    for (const set of this.live.values()) n += set.size;
    return n;
  }

  liveCountOf(kind: WebGlResourceKind): number {
    return this.live.get(kind)?.size ?? 0;
  }

  get stats(): { live: number; allocated: number; disposed: number; byKind: Record<WebGlResourceKind, number> } {
    const byKind = {} as Record<WebGlResourceKind, number>;
    for (const [kind, set] of this.live) byKind[kind] = set.size;
    return { live: this.liveCount, allocated: this.allocated, disposed: this.disposed, byKind };
  }
}

export interface ShaderCompileApi {
  createShader(type: number): unknown;
  shaderSource(shader: unknown, source: string): void;
  compileShader(shader: unknown): void;
  getShaderParameter(shader: unknown, pname: number): boolean;
  getShaderInfoLog(shader: unknown): string | null;
  deleteShader(shader: unknown): void;
  createProgram(): unknown;
  attachShader(program: unknown, shader: unknown): void;
  linkProgram(program: unknown): void;
  getProgramParameter(program: unknown, pname: number): boolean;
  getProgramInfoLog(program: unknown): string | null;
  deleteProgram(program: unknown): void;
  VERTEX_SHADER: number;
  FRAGMENT_SHADER: number;
  COMPILE_STATUS: number;
  LINK_STATUS: number;
}

/**
 * Compiles shader programs once per (vertex, fragment) source pair and reuses them.
 * `invalidate()` is called on webglcontextlost so a restored context recompiles.
 */
export class ShaderProgramCache {
  private readonly cache = new Map<string, unknown>();
  private hits = 0;
  private misses = 0;
  private failures = 0;
  private lastErrors: string[] = [];
  private readonly gl: ShaderCompileApi;

  constructor(gl: ShaderCompileApi) {
    this.gl = gl;
  }

  getOrCompile(vertexSource: string, fragmentSource: string): unknown | null {
    const vertexCheck = validateShaderSource(vertexSource);
    const fragmentCheck = validateShaderSource(fragmentSource);
    if (!vertexCheck.ok || !fragmentCheck.ok) {
      this.failures++;
      this.lastErrors = [...vertexCheck.errors.map((e) => `vertex: ${e}`), ...fragmentCheck.errors.map((e) => `fragment: ${e}`)];
      return null;
    }
    const key = `${vertexSource.length}:${vertexSource}\u0000${fragmentSource}`;
    const cached = this.cache.get(key);
    if (cached) {
      this.hits++;
      return cached;
    }
    this.misses++;
    const program = this.compile(vertexSource, fragmentSource);
    if (!program) {
      this.failures++;
      if (this.lastErrors.length === 0) this.lastErrors = ['Shader compilation or linking failed.'];
      return null;
    }
    this.lastErrors = [];
    this.cache.set(key, program);
    return program;
  }

  private compile(vertexSource: string, fragmentSource: string): unknown | null {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    if (!vs || !fs) return null;
    gl.shaderSource(vs, vertexSource);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      this.lastErrors = parseGlslCompileErrors(gl.getShaderInfoLog(vs) ?? '').map((e) => `vertex ${e.line}: ${e.message}`);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.shaderSource(fs, fragmentSource);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      this.lastErrors = parseGlslCompileErrors(gl.getShaderInfoLog(fs) ?? '').map((e) => `fragment ${e.line}: ${e.message}`);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      this.lastErrors = [gl.getProgramInfoLog(program) ?? 'Program link failed.'];
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }

  /** Drop every cached program (call on context loss/restore or hot reload). */
  invalidate(gl?: { deleteProgram?: (program: never) => void }): number {
    const count = this.cache.size;
    if (gl?.deleteProgram) {
      for (const program of this.cache.values()) {
        try {
          (gl.deleteProgram as (p: unknown) => void)(program);
        } catch (caught) { reportCaughtError('studio-display-shader-helpers', caught); /* context gone */ }
      }
    }
    this.cache.clear();
    return count;
  }

  get lastError(): string | null {
    return this.lastErrors.length ? this.lastErrors.join(' ') : null;
  }

  get stats(): { size: number; hits: number; misses: number; failures: number } {
    return { size: this.cache.size, hits: this.hits, misses: this.misses, failures: this.failures };
  }
}

export interface PrecisionApi {
  FRAGMENT_SHADER: number;
  HIGH_FLOAT: number;
  getShaderPrecisionFormat(shaderType: number, precisionType: number): { precision: number; rangeMin: number; rangeMax: number } | null;
}

/** Pick `highp` only when the fragment shader actually supports it, else fall back to `mediump`. */
export function chooseFragmentPrecision(gl: PrecisionApi): 'highp' | 'mediump' {
  try {
    const fmt = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    return fmt && fmt.precision > 0 ? 'highp' : 'mediump';
  } catch {
    return 'mediump';
  }
}

export interface ContextEventTarget {
  addEventListener(type: string, listener: (event: { preventDefault?: () => void }) => void, options?: boolean | { passive?: boolean }): void;
  removeEventListener(type: string, listener: (event: { preventDefault?: () => void }) => void, options?: boolean | { passive?: boolean }): void;
}

/**
 * Attach `webglcontextlost` / `webglcontextrestored` handlers to a canvas.
 * Returns a detach function for unmount cleanup.
 */
export function attachWebGlContextRecovery(
  target: ContextEventTarget,
  recovery: WebGlRecoveryState,
  handlers: { onLost?: () => void; onRestored?: () => void } = {}
): () => void {
  const onLost = (ev: { preventDefault?: () => void }) => {
    ev.preventDefault?.();
    recovery.onContextLost();
    handlers.onLost?.();
  };
  const onRestored = () => {
    recovery.onContextRestored();
    handlers.onRestored?.();
  };
  target.addEventListener('webglcontextlost', onLost);
  target.addEventListener('webglcontextrestored', onRestored);
  return () => {
    target.removeEventListener('webglcontextlost', onLost);
    target.removeEventListener('webglcontextrestored', onRestored);
  };
}

export interface TextureLimitApi {
  MAX_TEXTURE_SIZE: number;
  getParameter(pname: number): unknown;
}

/** Read `gl.MAX_TEXTURE_SIZE` safely (falls back for software/unsupported contexts). */
export function readMaxTextureSize(gl: TextureLimitApi, fallback = 4096): number {
  try {
    const value = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
  } catch {
    return fallback;
  }
}

/* ---------------------------------------------------------------------------
 * Canvas backend selection: WebGL2 -> WebGL1 -> 2D Canvas fallback plus
 * context-loss/restore recovery for real canvases.
 * ------------------------------------------------------------------------- */

export type CanvasBackend = 'webgl2' | 'webgl1' | 'canvas2d';

export interface CanvasLike extends ContextEventTarget {
  getContext(type: string, attrs?: unknown): unknown;
}

/** Detect a software-rendered WebGL context (SwiftShader / llvmpipe / Basic Render). */
export function isSoftwareRenderer(gl: unknown): boolean {
  if (!gl || typeof gl !== 'object') return false;
  const g = gl as { getExtension?: (name: string) => unknown; getParameter?: (p: number) => unknown };
  try {
    if (typeof g.getExtension !== 'function' || typeof g.getParameter !== 'function') return false;
    const ext = g.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL?: number } | null | undefined;
    if (!ext || ext.UNMASKED_RENDERER_WEBGL === undefined) return false;
    const renderer = String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  } catch {
    return false;
  }
}

export interface RendererSupport {
  backend: CanvasBackend;
  webgl2: boolean;
  webgl1: boolean;
  software: boolean;
}

/**
 * Probe a scratch canvas for WebGL2 / WebGL1 support and pick the best backend.
 * Software-rendered GL is treated as unavailable so the 2D fallback stays smooth.
 * Uses a throwaway canvas because a canvas can only ever hand out one context type.
 */
export function probeRendererSupport(createScratchCanvas: () => { getContext(type: string): unknown } | null): RendererSupport {
  const tryContext = (canvas: { getContext(type: string): unknown } | null, type: string): unknown => {
    if (!canvas) return null;
    try {
      return canvas.getContext(type) ?? null;
    } catch {
      return null;
    }
  };
  const canvas = (() => {
    try {
      return createScratchCanvas();
    } catch {
      return null;
    }
  })();
  const gl2 = tryContext(canvas, 'webgl2');
  const gl1 = gl2 ? null : tryContext(canvas, 'webgl');
  const software = isSoftwareRenderer(gl2 ?? gl1);
  const backend: CanvasBackend = software ? 'canvas2d' : gl2 ? 'webgl2' : gl1 ? 'webgl1' : 'canvas2d';
  return { backend, webgl2: gl2 !== null, webgl1: gl1 !== null, software };
}

export interface CanvasSurfaceOptions {
  canvas: CanvasLike;
  /** Scratch canvas factory used to probe support without consuming the real canvas' context. */
  scratchCanvas?: () => { getContext(type: string): unknown } | null;
  /** Shader program cache to invalidate when the GPU context is lost. */
  shaderCache?: { invalidate(gl?: { deleteProgram?: (program: never) => void }): number };
  /** Tracked GPU resources to dispose on context loss. */
  resources?: { disposeAll(gl: unknown): number };
  onBackend?: (backend: CanvasBackend, context: unknown) => void;
  onLost?: () => void;
  onRestored?: (backend: CanvasBackend, context: unknown) => void;
}

/**
 * Acquires the best drawing backend for a real canvas (WebGL2 -> WebGL1 -> 2D)
 * and handles `webglcontextlost` / `webglcontextrestored`: shader programs are
 * invalidated, tracked GPU resources disposed, and the owner is asked to re-init
 * on restore. `dispose()` detaches every listener.
 */
export class CanvasSurfaceController {
  readonly recovery = new WebGlRecoveryState();
  private readonly canvas: CanvasLike;
  private readonly options: CanvasSurfaceOptions;
  private detach: (() => void) | null = null;
  private backend: CanvasBackend = 'canvas2d';
  private context: unknown = null;

  constructor(options: CanvasSurfaceOptions) {
    this.canvas = options.canvas;
    this.options = options;
    const support = probeRendererSupport(() => options.scratchCanvas?.() ?? null);
    this.acquire(support.backend);
    this.detach = attachWebGlContextRecovery(this.canvas, this.recovery, {
      onLost: () => {
        options.shaderCache?.invalidate();
        if (this.context) options.resources?.disposeAll(this.context);
        options.onLost?.();
      },
      onRestored: () => {
        options.onRestored?.(this.backend, this.context);
      }
    });
  }

  private acquire(preferred: CanvasBackend): unknown {
    const order: CanvasBackend[] = preferred === 'webgl2'
      ? ['webgl2', 'webgl1', 'canvas2d']
      : preferred === 'webgl1'
        ? ['webgl1', 'canvas2d']
        : ['canvas2d'];
    for (const backend of order) {
      try {
        const context = this.canvas.getContext(backend === 'canvas2d' ? '2d' : backend);
        if (context) {
          this.backend = backend;
          this.context = context;
          this.options.onBackend?.(backend, context);
          return context;
        }
      } catch (caught) {
        reportCaughtError('studio-display-shader-helpers', caught); /* try the next backend */
      }
    }
    this.backend = 'canvas2d';
    this.context = null;
    this.options.onBackend?.('canvas2d', null);
    return null;
  }

  get currentBackend(): CanvasBackend {
    return this.backend;
  }

  get currentContext(): unknown {
    return this.context;
  }

  dispose(): void {
    this.detach?.();
    this.detach = null;
  }
}

/* ---------------------------------------------------------------------------
 * Shader source hardening: length caps, #include path validation, and
 * compile-error capture so a hostile shader cannot hang the GPU compiler or
 * pull in arbitrary files.
 * ------------------------------------------------------------------------- */

export const SHADER_MAX_SOURCE_CHARS = 64 * 1024;
export const SHADER_MAX_INCLUDE_DIRECTIVES = 16;

export interface ShaderSourceOptions {
  maxChars?: number;
  maxIncludes?: number;
  /** Exact chunk names the host is able to resolve; anything else is rejected. */
  allowedIncludes?: readonly string[];
}

export interface ShaderSourceValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  includes: string[];
  chars: number;
}

const SHADER_INCLUDE_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;

/**
 * Validate GLSL source before it reaches `gl.shaderSource`: bounded length,
 * no NUL/control bytes, and `#include` directives restricted to named local
 * chunks (never URLs, absolute paths, or `..` traversal).
 */
export function validateShaderSource(source: string, options: ShaderSourceOptions = {}): ShaderSourceValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const includes: string[] = [];
  const src = typeof source === 'string' ? source : '';
  const maxChars = Math.max(1, options.maxChars ?? SHADER_MAX_SOURCE_CHARS);
  const maxIncludes = Math.max(0, options.maxIncludes ?? SHADER_MAX_INCLUDE_DIRECTIVES);
  if (!src.trim()) errors.push('Shader source is empty.');
  if (src.length > maxChars) errors.push(`Shader source is ${src.length} characters (limit ${maxChars}).`);
  const badControls = src.match(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g);
  if (badControls) errors.push(`Shader source contains ${badControls.length} control character(s).`);

  let inBlockComment = false;
  let sawDirective = false;
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i] ?? '';
    if (inBlockComment) {
      const end = line.indexOf('*/');
      if (end < 0) continue;
      line = line.slice(end + 2);
      inBlockComment = false;
    }
    const blockStart = line.indexOf('/*');
    if (blockStart >= 0) {
      const end = line.indexOf('*/', blockStart + 2);
      if (end < 0) { inBlockComment = true; line = line.slice(0, blockStart); }
      else line = line.slice(0, blockStart) + line.slice(end + 2);
    }
    const lineComment = line.indexOf('//');
    if (lineComment >= 0) line = line.slice(0, lineComment);
    const directive = /^\s*#\s*([A-Za-z_]+)\b(.*)$/.exec(line);
    if (!directive) continue;
    const name = directive[1] ?? '';
    const rest = (directive[2] ?? '').trim();
    if (name === 'version') {
      if (sawDirective) warnings.push(`#version must be the first directive (line ${i + 1}).`);
      sawDirective = true;
      continue;
    }
    sawDirective = true;
    if (name !== 'include') continue;
    const quoted = /^"([^"]*)"$/.exec(rest);
    const angled = /^<([^>]*)>$/.exec(rest);
    if (angled || !quoted) {
      errors.push(`Shader #include must use a quoted local chunk name (line ${i + 1}).`);
      continue;
    }
    const chunk = quoted[1] ?? '';
    if (!SHADER_INCLUDE_NAME_RE.test(chunk) || chunk.includes('..') || chunk.startsWith('.')) {
      errors.push(`Shader #include "${chunk.slice(0, 64)}" is not a safe chunk name (line ${i + 1}).`);
      continue;
    }
    if (options.allowedIncludes && !options.allowedIncludes.includes(chunk)) {
      errors.push(`Shader #include "${chunk}" is not in the allowed chunk list (line ${i + 1}).`);
      continue;
    }
    includes.push(chunk);
    if (includes.length > maxIncludes) {
      errors.push(`Shader exceeds the ${maxIncludes}-include limit.`);
      break;
    }
  }
  return { ok: errors.length === 0, errors, warnings, includes, chars: src.length };
}

/** Validate and return the shader source, throwing a descriptive error when unsafe. */
export function assertSafeShaderSource(source: string, options: ShaderSourceOptions = {}): string {
  const result = validateShaderSource(source, options);
  if (!result.ok) throw new Error('Unsafe shader source: ' + result.errors.join(' '));
  return source;
}

export interface GuardedShaderCompile {
  ok: boolean;
  shader: unknown | null;
  log: string;
  errors: Array<{ line: number; message: string }>;
  validation: ShaderSourceValidation;
}

/**
 * Validate, compile, and inspect one shader stage. On failure the shader object
 * is deleted immediately so a broken program cannot leak GPU resources.
 */
export function compileShaderGuarded(
  gl: ShaderCompileApi,
  type: number,
  source: string,
  options: ShaderSourceOptions = {}
): GuardedShaderCompile {
  const validation = validateShaderSource(source, options);
  if (!validation.ok) return { ok: false, shader: null, log: validation.errors.join('\n'), errors: [], validation };
  const shader = gl.createShader(type);
  if (!shader) return { ok: false, shader: null, log: 'createShader returned null', errors: [], validation };
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'Shader compilation failed.';
    gl.deleteShader(shader);
    return { ok: false, shader: null, log, errors: parseGlslCompileErrors(log), validation };
  }
  return { ok: true, shader, log: '', errors: [], validation };
}
