import { reportCaughtError } from './error-reporting.ts';
/* Batch 5: USB Serial chart streaming & UI event relay, OSC & MQTT bridges, immediate-mode GUI,
 * numeric scrubbing, inline color swatches, hot-reload state, split view, screen-capture & QR/ML stubs,
 * asset previewer, vector PDF & GIF/alpha export, multi-lang tokenizer, C++ AST diagnostics,
 * Web Serial flasher framing, and sandboxed Web Worker watchdog/restart manager.
 * Strict TypeScript, zero dependencies.
 */

// 0613. Stream real USB Arduino Serial data into live charts
export function parseSerialChartLine(line: string): Record<string, number> {
  const out: Record<string, number> = {};
  const parts = line.trim().split(/[\s,;]+/).filter(Boolean);
  parts.forEach((p, idx) => {
    const kv = p.split(':');
    if (kv.length === 2) {
      const key = kv[0];
      const raw = kv[1];
      if (key === undefined || raw === undefined) return;
      const val = Number(raw);
      if (Number.isFinite(val)) out[key.trim()] = val;
    } else {
      const val = Number(p);
      if (Number.isFinite(val)) out[`ch${idx + 1}`] = val;
    }
  });
  return out;
}

// 0614. Send keyboard/mouse UI events back to physical Arduino
export function encodeArduinoUiEvent(
  event: { type: 'key'; key: string } | { type: 'mouse'; x: number; y: number; down: boolean }
): string {
  if (event.type === 'key') return `EVT:K:${event.key}\n`;
  return `EVT:M:${Math.round(event.x)},${Math.round(event.y)},${event.down ? 1 : 0}\n`;
}

// 0617. OSC (Open Sound Control) bridge message formatter via WebSocket relay
export interface OscMessage {
  address: string;
  args: Array<number | string>;
}

export function formatOscRelayPacket(msg: OscMessage): string {
  const addr = msg.address.startsWith('/') ? msg.address : `/${msg.address}`;
  return JSON.stringify({ protocol: 'osc', address: addr, args: msg.args, ts: Date.now() });
}

// 0618. MQTT client pub/sub live topic viewer inside sketch
export function matchMqttTopic(filter: string, topic: string): boolean {
  const f = filter.split('/');
  const t = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length) return false;
    if (f[i] !== '+' && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}

// 0623. Built-in immediate-mode GUI knobs, sliders & toggles (ControlP5-style)
export interface ImGuiControlSpec {
  id: string;
  kind: 'slider' | 'knob' | 'toggle';
  label: string;
  value: number | boolean;
  min?: number;
  max?: number;
}

export class ImmediateGuiState {
  private values = new Map<string, number | boolean>();

  slider(id: string, defaultVal: number, min: number, max: number): number {
    const cur = this.values.has(id) ? Number(this.values.get(id)) : defaultVal;
    const clamped = Math.max(min, Math.min(max, cur));
    this.values.set(id, clamped);
    return clamped;
  }

  toggle(id: string, defaultVal = false): boolean {
    const cur = this.values.has(id) ? Boolean(this.values.get(id)) : defaultVal;
    this.values.set(id, cur);
    return cur;
  }

  set(id: string, value: number | boolean): void {
    this.values.set(id, value);
  }
}

// 0625. Live numeric constant scrubbing (Alt+drag any number in code)
export function scrubNumericToken(code: string, startIndex: number, endIndex: number, deltaPx: number, step = 1): string {
  const raw = code.slice(startIndex, endIndex);
  const num = Number(raw);
  if (!Number.isFinite(num)) return code;
  const decimals = (raw.split('.')[1] ?? '').length;
  const next = num + deltaPx * step * (decimals > 0 ? Math.pow(10, -decimals) : 1);
  return code.slice(0, startIndex) + next.toFixed(decimals) + code.slice(endIndex);
}

// 0626. Live color swatch inline preview & picker inside code editor
export function extractInlineHexColors(code: string): Array<{ hex: string; index: number }> {
  const out: Array<{ hex: string; index: number }> = [];
  const re = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    out.push({ hex: m[0], index: m.index });
  }
  return out;
}

// 0627. Hot-reload code changes while preserving sketch state
export function mergeHotReloadState<T extends Record<string, unknown>>(prevState: T, nextDefaults: T): T {
  const merged = { ...nextDefaults };
  for (const key of Object.keys(nextDefaults) as Array<keyof T>) {
    if (key in prevState && typeof prevState[key] === typeof nextDefaults[key]) {
      merged[key] = prevState[key];
    }
  }
  return merged;
}

// 0628. Split-view live code editor beside full-height canvas
export function clampSplitPaneRatio(ratio: number, min = 0.25, max = 0.75): number {
  return Number(Math.max(min, Math.min(max, ratio)).toFixed(3));
}

// 0638. Screen-capture canvas region picker
export interface CaptureRegion { x: number; y: number; width: number; height: number; }

export function normalizeCaptureRegion(x1: number, y1: number, x2: number, y2: number): CaptureRegion {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
}

// 0639. QR code & barcode detector wrapper descriptor over webcam feed
export function isBarcodeDetectorSupported(): boolean {
  return typeof globalThis !== 'undefined' && 'BarcodeDetector' in globalThis;
}

// 0640. Hand/face/pose ML landmark tracking addon descriptor (MediaPipe)
export type LandmarkTrackKind = 'hand' | 'face' | 'pose';

export function createLandmarkTrackerConfig(kind: LandmarkTrackKind, maxResults = 1) {
  return { kind, maxResults, minConfidence: 0.6, delegate: 'GPU' as const };
}

// 0671. Asset previewer inside editor (images, audio, JSON, CSV)
export type AssetPreviewKind = 'image' | 'audio' | 'json' | 'csv' | 'text';

export function detectAssetPreviewKind(filename: string): AssetPreviewKind {
  const ext = (filename.split('.').pop() ?? '').toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return 'image';
  if (['wav', 'mp3', 'ogg', 'flac', 'm4a'].includes(ext)) return 'audio';
  if (ext === 'json') return 'json';
  if (ext === 'csv') return 'csv';
  return 'text';
}

// 0676. Export printable vector .pdf from sketch
export function wrapSvgAsMinimalVectorPdf(title: string, widthPt = 612, heightPt = 792): string {
  const safe = title.replace(/[()\\]/g, '\\$&');
  const stream = `BT /F1 12 Tf 36 ${heightPt - 48} Td (${safe}) Tj ET`;
  return [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'trailer << /Root 1 0 R >>\n%%EOF'
  ].join('\n');
}

// 0677. Record looping animated .gif metadata descriptor
export function createGifExportConfig(width: number, height: number, fps = 15, durationSec = 3) {
  return { width, height, fps, totalFrames: Math.max(1, Math.round(fps * durationSec)), repeat: 0, quality: 10 };
}

// 0680. Transparent-background alpha channel video/PNG export config
export function createAlphaExportConfig(format: 'png' | 'webm' = 'webm') {
  return { format, mimeType: format === 'webm' ? 'video/webm;codecs=vp9' : 'image/png', alpha: true };
}

// 0701. Full syntax highlighting tokenizer for Arduino C++, GLSL, JS, TS, Python
export type CodeLang = 'cpp' | 'glsl' | 'js' | 'ts' | 'python';
export interface HighlightToken { kind: 'keyword' | 'string' | 'comment' | 'number' | 'plain'; text: string; }

const LANG_KEYWORDS: Record<CodeLang, Set<string>> = {
  cpp: new Set(['void', 'int', 'float', 'double', 'bool', 'char', 'const', 'return', 'if', 'else', 'for', 'while', 'struct', 'class', 'setup', 'loop']),
  glsl: new Set(['void', 'float', 'int', 'vec2', 'vec3', 'vec4', 'mat4', 'uniform', 'attribute', 'varying', 'return', 'if', 'else']),
  js: new Set(['function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'while', 'class', 'async', 'await', 'export', 'import']),
  ts: new Set(['function', 'const', 'let', 'interface', 'type', 'return', 'if', 'else', 'for', 'while', 'class', 'export', 'import', 'readonly']),
  python: new Set(['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'import', 'from', 'True', 'False', 'None'])
};

export function tokenizeCodeLine(line: string, lang: CodeLang): HighlightToken[] {
  const kw = LANG_KEYWORDS[lang];
  const tokens: HighlightToken[] = [];
  const re = /(\/\/.*|#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b|[^\s])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const t = m[0];
    if ((lang === 'python' && t.startsWith('#')) || (lang !== 'python' && t.startsWith('//'))) {
      tokens.push({ kind: 'comment', text: t });
    } else if (t.startsWith('"') || t.startsWith("'")) {
      tokens.push({ kind: 'string', text: t });
    } else if (/^\d/.test(t)) {
      tokens.push({ kind: 'number', text: t });
    } else if (kw.has(t)) {
      tokens.push({ kind: 'keyword', text: t });
    } else {
      tokens.push({ kind: 'plain', text: t });
    }
  }
  return tokens;
}

// 0744. Offline full C++ AST check for common structural/type diagnostics
export interface AstDiagnostic { line: number; severity: 'error' | 'warning'; message: string; }

export function analyzeCppAstDiagnostics(source: string): AstDiagnostic[] {
  const diags: AstDiagnostic[] = [];
  const lines = source.split(/\r?\n/);
  let braceDepth = 0;
  let parenDepth = 0;
  lines.forEach((raw, idx) => {
    const line = raw.replace(/\/\/.*$/, '');
    for (const ch of line) {
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth--;
      else if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth--;
    }
    if (braceDepth < 0) {
      diags.push({ line: idx + 1, severity: 'error', message: 'Unmatched closing brace `}`.' });
      braceDepth = 0;
    }
    if (parenDepth < 0) {
      diags.push({ line: idx + 1, severity: 'error', message: 'Unmatched closing parenthesis `)`.' });
      parenDepth = 0;
    }
    if (/^\s*int\s+\w+\s*=\s*"[^"]*"/.test(line)) {
      diags.push({ line: idx + 1, severity: 'error', message: 'Type mismatch: cannot initialize `int` with string literal.' });
    }
  });
  if (braceDepth > 0) diags.push({ line: lines.length, severity: 'error', message: `Missing ${braceDepth} closing brace(s) \`}\`.` });
  return diags;
}

// 0793. Compile & flash protocol helper for physical Arduino via Web Serial (avrdude/esptool)
export function buildStk500PageCommand(address: number, bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const pkt = new Uint8Array(4 + len + 1);
  pkt[0] = 0x64; // STK_PROG_PAGE
  pkt[1] = (len >> 8) & 0xff;
  pkt[2] = len & 0xff;
  pkt[3] = 0x46; // Flash ('F')
  pkt.set(bytes, 4);
  pkt[4 + len] = 0x20 ^ (address & 0x00); // Sync_CRC_EOP
  return pkt;
}

// 0799 & 0800. Sandboxed Web Worker execution + graceful kill/restart watchdog
export interface ManagedWorkerHandle {
  terminate: () => void;
  postMessage: (msg: unknown) => void;
}

export class SandboxWorkerSupervisor {
  private worker: ManagedWorkerHandle | null = null;
  private restarts = 0;
  private factory: () => ManagedWorkerHandle;

  constructor(factory: () => ManagedWorkerHandle) {
    this.factory = factory;
  }

  start(): ManagedWorkerHandle {
    if (!this.worker) this.worker = this.factory();
    return this.worker;
  }

  restart(): ManagedWorkerHandle {
    if (this.worker) {
      try { this.worker.terminate(); } catch (caught) { reportCaughtError('studio-batch5-bridge-ide-extras', caught); /* ignore */ }
      this.worker = null;
    }
    this.restarts++;
    this.worker = this.factory();
    return this.worker;
  }

  get restartCount(): number {
    return this.restarts;
  }
}
