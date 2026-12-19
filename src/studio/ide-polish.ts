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

export interface DiagnosticSquiggle {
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

/** Skippable onboarding tour state for first-time visitors. */
export class OnboardingTourState {
  public stepIndex = 0;
  public dismissed = false;

  constructor(public readonly totalSteps = 4) {}

  next(): void {
    if (this.stepIndex < this.totalSteps - 1) this.stepIndex++;
    else this.dismissed = true;
  }

  skip(): void {
    this.dismissed = true;
  }
}
