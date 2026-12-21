/* Format-on-save, split diff, Vim mode, Zen mode, squiggles, CSP & onboarding (strict TS, zero deps). */

/** Format-on-save toggle helper deciding whether to run formatter during save. */
export class FormatOnSavePolicy {
  public enabled = true;

  shouldFormat(language: string): boolean {
    return this.enabled && ['cpp', 'ino', 'ts', 'js', 'glsl'].includes(language.toLowerCase());
  }
}

/** Pair lines side-by-side for a split editor comparison view. */
export function pairSplitEditorLines(leftText: string, rightText: string): Array<{
  line: number;
  left: string;
  right: string;
  changed: boolean;
}> {
  const a = leftText.split(/\r?\n/);
  const b = rightText.split(/\r?\n/);
  const n = Math.max(a.length, b.length);
  return Array.from({ length: n }, (_, i) => {
    const left = a[i] ?? '';
    const right = b[i] ?? '';
    return { line: i + 1, left, right, changed: left !== right };
  });
}

/** Minimal modal Vim keybinding state machine (`normal`, `insert`, `visual`). */
export class VimKeymapState {
  public mode: 'normal' | 'insert' | 'visual' = 'normal';

  handleKey(key: string): 'handled' | 'passthrough' {
    if (this.mode === 'normal') {
      if (key === 'i') { this.mode = 'insert'; return 'handled'; }
      if (key === 'v') { this.mode = 'visual'; return 'handled'; }
      return 'handled';
    }
    if (key === 'Escape') { this.mode = 'normal'; return 'handled'; }
    return this.mode === 'insert' ? 'passthrough' : 'handled';
  }
}

/** Zen / focus mode chrome visibility toggle. */
export class ZenModeState {
  public active = false;

  toggle(): boolean {
    this.active = !this.active;
    return this.active;
  }

  getVisiblePanels(): { sidebar: boolean; toolbar: boolean; terminal: boolean } {
    return this.active
      ? { sidebar: false, toolbar: false, terminal: false }
      : { sidebar: true, toolbar: true, terminal: true };
  }
}

interface DiagnosticSquiggle {
  line: number;
  startCol: number;
  endCol: number;
  severity: 'error' | 'warning';
  message: string;
}

/** Convert line-based diagnostics into normalized token-span squiggle markers. */
export function buildDiagnosticSquiggles(
  source: string,
  diags: Array<{ line: number; col?: number; severity?: 'error' | 'warning'; message: string }>
): DiagnosticSquiggle[] {
  const lines = source.split(/\r?\n/);
  return diags.map((d) => {
    const lineText = lines[Math.max(0, d.line - 1)] ?? '';
    const startCol = Math.max(1, d.col ?? 1);
    const endCol = Math.min(lineText.length + 1, startCol + 6);
    return { line: d.line, startCol, endCol, severity: d.severity ?? 'error', message: d.message };
  });
}

/** Serialize an offline-ready starter examples bundle as formatted JSON. */
export function exportExamplesBundleJson(examples: Array<{ id: string; title: string; code: string }>): string {
  return JSON.stringify({ format: 'schemarick-examples-v1', count: examples.length, examples }, null, 2);
}

/** Declarative privacy-first offline-by-default guarantee descriptor. */
export const PRIVACY_GUARANTEE_META = {
  tracking: false,
  analytics: false,
  offlineByDefault: true,
  storage: 'local-browser-only'
} as const;

/** Hardened static Content Security Policy header string suitable for GitHub Pages / static hosts. */
export const RECOMMENDED_CSP_HEADER =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'";

/** Resolve initial dark/light theme matching explicit preference or OS color scheme. */
export function resolveInitialTheme(stored: string | null, prefersDark: boolean): 'dark' | 'light' {
  if (stored === 'dark' || stored === 'light') return stored;
  return prefersDark ? 'dark' : 'light';
}

/* ---------------------------------------------------------------------------
 * Clipboard & IME composition helpers (0634).
 * ------------------------------------------------------------------------- */

/** True while a keyboard event belongs to an IME composition (CJK, accents, dead keys). */
export function isComposingKeyEvent(event: { isComposing?: boolean; key?: string; keyCode?: number } | null | undefined): boolean {
  if (!event) return false;
  return event.isComposing === true || event.key === 'Process' || event.keyCode === 229;
}

/** Tracks IME composition so shortcuts never fire mid-composition. */
export class ImeCompositionState {
  private _composing = false;
  private _data = '';

  get composing(): boolean { return this._composing; }
  get data(): string { return this._data; }

  start(data = ''): void { this._composing = true; this._data = String(data); }
  update(data: string): void { if (this._composing) this._data = String(data); }

  /** End composition and return the committed text ('' when cancelled). */
  end(committed?: string): string {
    const text = committed !== undefined ? String(committed) : this._data;
    this._composing = false;
    this._data = '';
    return text;
  }

  /** Whether the editor should act on this key: never during composition, except Escape (cancel). */
  shouldHandleKey(key: string): boolean {
    if (!this._composing) return true;
    return key === 'Escape';
  }
}

/** Normalize pasted text: strip ANSI, unify line endings, drop NULs, cap runaway size. */
export function normalizePasteText(text: unknown, maxLength = 1_000_000): { text: string; hadAnsi: boolean; lineEndings: 'none' | 'lf' | 'crlf' | 'cr' | 'mixed'; lineCount: number } {
  let s = String(text == null ? '' : text);
  const hadAnsi = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\]/.test(s);
  s = s.replace(/\u001b\][\s\S]*?(?:\u0007|\u001b\\)/g, '').replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '');
  s = s.replace(/\u0000/g, '');
  const crlf = (s.match(/\r\n/g) || []).length;
  const lf = (s.match(/(?<!\r)\n/g) || []).length;
  const cr = (s.match(/\r(?!\n)/g) || []).length;
  const kinds = [crlf, lf, cr].filter((n) => n > 0).length;
  const lineEndings = kinds === 0 ? 'none' : kinds > 1 ? 'mixed' : crlf > 0 ? 'crlf' : lf > 0 ? 'lf' : 'cr';
  s = s.replace(/\r\n|\r/g, '\n');
  const cap = Number.isFinite(maxLength) && maxLength > 0 ? Math.floor(maxLength) : 1_000_000;
  if (s.length > cap) s = s.slice(0, cap);
  return { text: s, hadAnsi, lineEndings, lineCount: s.split('\n').length };
}

/** Replace a selection range with inserted text and return the new cursor offset. */
export function insertTextAtSelection(source: string, start: number, end: number, insert: string): { text: string; cursor: number } {
  const s = String(source ?? '');
  const a = Math.max(0, Math.min(s.length, Math.trunc(Number.isFinite(start) ? start : 0)));
  const b = Math.max(a, Math.min(s.length, Math.trunc(Number.isFinite(end) ? end : a)));
  const text = s.slice(0, a) + String(insert ?? '') + s.slice(b);
  return { text, cursor: a + String(insert ?? '').length };
}

/** Skippable onboarding tour state for first-time visitors. */
export class OnboardingTourState {
  public stepIndex = 0;
  public dismissed = false;
  public readonly totalSteps: number;

  constructor(totalSteps = 4) {
    this.totalSteps = totalSteps;
  }

  next(): void {
    if (this.stepIndex < this.totalSteps - 1) this.stepIndex++;
    else this.dismissed = true;
  }

  skip(): void {
    this.dismissed = true;
  }
}
