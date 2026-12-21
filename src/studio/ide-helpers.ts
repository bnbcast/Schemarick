/* IDE, accessibility & export helper utilities (strict TypeScript, zero deps). */

type ColorBlindMode = 'deuteranopia' | 'protanopia' | 'tritanopia';

/** Approximate sRGB color-blindness simulation for `[r, g, b]` in `0..255`. */
export function simulateColorBlind(r: number, g: number, b: number, mode: ColorBlindMode): [number, number, number] {
  const m = mode === 'protanopia'
    ? [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758]
    : mode === 'tritanopia'
      ? [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525]
      : [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7];
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const at = (i: number): number => m[i] ?? 0;
  return [
    clamp(r * at(0) + g * at(1) + b * at(2)),
    clamp(r * at(3) + g * at(4) + b * at(5)),
    clamp(r * at(6) + g * at(7) + b * at(8))
  ];
}

interface Histogram256 {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
}

/** Compute 256-bin R/G/B/Luminance histogram from a canvas `ImageData`. */
export function computeImageHistogram(data: Uint8ClampedArray): Histogram256 {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);
  for (let i = 0; i + 3 < data.length; i += 4) {
    const rv = data[i] ?? 0, gv = data[i + 1] ?? 0, bv = data[i + 2] ?? 0;
    r[rv] = (r[rv] ?? 0) + 1;
    g[gv] = (g[gv] ?? 0) + 1;
    b[bv] = (b[bv] ?? 0) + 1;
    const lumaBin = Math.min(255, Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv));
    luma[lumaBin] = (luma[lumaBin] ?? 0) + 1;
  }
  return { r, g, b, luma };
}

/** Export a standalone offline single-file `.html` sketch bundle. */
export function exportStandaloneHtml(title: string, jsBody: string, css = ''): string {
  const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<title>${safeTitle}</title>`,
    `<style>html,body{margin:0;background:#0b0f14;color:#e2e8f0;font-family:system-ui,sans-serif}${css}</style>`,
    '</head><body><canvas id="c" width="800" height="500"></canvas>',
    `<script>${jsBody.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
  ].join('\n');
}

/**
 * Brace-aware auto-formatter for C++/Arduino/JS/GLSL code that preserves
 * comment text, string/char literals and preprocessor directives. Braces inside
 * comments or strings never affect indentation, and `#...` stays at column 0.
 */
export function formatBraceCode(source: string, indentSize = 2): string {
  const size = Number.isFinite(indentSize) ? Math.min(8, Math.max(1, Math.floor(indentSize))) : 2;
  const padUnit = ' '.repeat(size);
  const lines = String(source ?? '').split(/\r?\n/);
  const out: string[] = [];
  let depth = 0;
  let inBlockComment = false;
  let inMultilineString = false;
  let inPreprocessor = false;
  for (const raw of lines) {
    if (!raw.trim()) { out.push(''); continue; }
    if (inBlockComment) {
      out.push(raw);
      if (raw.includes('*/')) inBlockComment = false;
      continue;
    }
    if (inMultilineString) {
      out.push(raw);
      if (/(?<!\\)"/.test(raw)) inMultilineString = false;
      continue;
    }
    if (inPreprocessor) {
      out.push(raw);
      inPreprocessor = /\\\s*$/.test(raw);
      continue;
    }
    const trimmed = raw.trim();
    if (/^#/.test(trimmed)) {
      out.push(trimmed);
      inPreprocessor = /\\\s*$/.test(trimmed);
      continue;
    }
    const leadingClose = /^[}\]]/.test(trimmed) ? 1 : 0;
    out.push(padUnit.repeat(Math.max(0, depth - leadingClose)) + trimmed);
    const scan = scanBracesAndState(trimmed);
    depth = Math.max(0, depth + scan.opens - scan.closes);
    if (scan.endsInBlockComment) inBlockComment = true;
    if (scan.endsInString) inMultilineString = true;
  }
  return out.join('\n');
}

/** Count real braces in one line, ignoring comments, strings and char literals. */
function scanBracesAndState(line: string): { opens: number; closes: number; endsInBlockComment: boolean; endsInString: boolean } {
  let opens = 0;
  let closes = 0;
  let state: 'code' | 'block' | 'string' | 'char' = 'code';
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];
    if (state === 'block') {
      if (ch === '*' && next === '/') { state = 'code'; i++; }
      continue;
    }
    if (state === 'string' || state === 'char') {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if ((state === 'string' && ch === '"') || (state === 'char' && ch === "'")) state = 'code';
      continue;
    }
    if (ch === '/' && next === '/') break;
    if (ch === '/' && next === '*') { state = 'block'; i++; continue; }
    if (ch === '"') { state = 'string'; continue; }
    if (ch === "'") { state = 'char'; continue; }
    if (ch === '{') opens++;
    else if (ch === '}') closes++;
  }
  return { opens, closes, endsInBlockComment: state === 'block', endsInString: state === 'string' };
}

interface EditorTheme {
  id: 'dark-plus' | 'monokai' | 'dracula' | 'solarized' | 'light';
  bg: string;
  fg: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
}

export const EDITOR_THEMES: Record<EditorTheme['id'], EditorTheme> = {
  'dark-plus': { id: 'dark-plus', bg: '#0d1117', fg: '#e2e8f0', keyword: '#c084fc', string: '#34d399', number: '#fbbf24', comment: '#64748b' },
  monokai: { id: 'monokai', bg: '#272822', fg: '#f8f8f2', keyword: '#f92672', string: '#e6db74', number: '#ae81ff', comment: '#75715e' },
  dracula: { id: 'dracula', bg: '#282a36', fg: '#f8f8f2', keyword: '#ff79c6', string: '#f1fa8c', number: '#bd93f9', comment: '#6272a4' },
  solarized: { id: 'solarized', bg: '#002b36', fg: '#93a1a1', keyword: '#859900', string: '#2aa198', number: '#d33682', comment: '#586e75' },
  light: { id: 'light', bg: '#ffffff', fg: '#0f172a', keyword: '#7c3aed', string: '#047857', number: '#b45309', comment: '#64748b' }
};

/** Rough Flash (PROGMEM) & SRAM estimator for Arduino Uno sketches. */
export function estimateSketchMemory(source: string): {
  flashBytes: number;
  flashPct: number;
  sramBytes: number;
  sramPct: number;
} {
  const stringLiterals = source.match(/"(?:\\.|[^"\\])*"/g) || [];
  const strBytes = stringLiterals.reduce((sum, s) => sum + Math.max(0, s.length - 2) + 1, 0);
  const arrayMatches = source.match(/\[\s*(\d+)\s*\]/g) || [];
  const arrBytes = arrayMatches.reduce((sum, m) => sum + (parseInt(m.replace(/\D/g, ''), 10) || 0) * 2, 0);
  const codeLines = source.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('//')).length;
  const flashBytes = Math.min(32256, 444 + codeLines * 28 + strBytes);
  const sramBytes = Math.min(2048, 184 + arrBytes + Math.round(strBytes * 0.6));
  return {
    flashBytes,
    flashPct: Math.round((flashBytes / 32256) * 100),
    sramBytes,
    sramPct: Math.round((sramBytes / 2048) * 100)
  };
}

/** Built-in Arduino/C++ inline code snippets. */
export const CODE_SNIPPETS: Record<'for' | 'setup' | 'millis' | 'debounce', string> = {
  for: 'for (int i = 0; i < 10; i++) {\n  \n}',
  setup: 'void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  \n}',
  millis: 'unsigned long lastMs = 0;\nif (millis() - lastMs >= 500) {\n  lastMs = millis();\n}',
  debounce: 'if (millis() - lastDebounceMs > 50) {\n  lastDebounceMs = millis();\n  state = reading;\n}'
};

/** Translate common Arduino/C++ compiler errors into plain-English fix hints. */
export function explainCompilerError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("expected ';'") || m.includes('missing semicolon')) return 'A statement on this line (or the line right above it) is missing a trailing semicolon (;).';
  if (m.includes('was not declared in this scope')) return 'Check spelling/capitalization of the variable or function name, and ensure it is declared before use.';
  if (m.includes('redefinition of')) return 'Two variables or functions share the same name in this scope. Rename or remove the duplicate.';
  if (m.includes('expected primary-expression')) return 'Look for a stray operator, extra comma, or missing operand near the highlighted token.';
  if (m.includes('division by zero')) return 'A divisor evaluated to 0. Guard it with `if (denom != 0)` before dividing.';
  return 'Inspect the syntax and types on the flagged line and the line immediately preceding it.';
}

/** Flag non-void C++/Arduino functions that appear to lack a `return` statement. */
export function findMissingReturns(source: string): Array<{ name: string; line: number }> {
  const re = /\b(int|long|float|double|bool|char|String)\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*\{/g;
  const issues: Array<{ name: string; line: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    const body = source.slice(m.index + m[0].length, i - 1);
    if (!/\breturn\b/.test(body)) {
      const line = source.slice(0, m.index).split('\n').length;
      issues.push({ name: m[2] ?? '', line });
    }
  }
  return issues;
}

/** Detect obvious unreachable lines immediately after `return;`, `break;`, or `continue;`. */
export function findUnreachableCode(source: string): number[] {
  const lines = source.split(/\r?\n/);
  const flagged: number[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const cur = (lines[i] ?? '').trim();
    const next = (lines[i + 1] ?? '').trim();
    if (/^(return\b[^;]*;|break;|continue;)$/.test(cur) && next && !next.startsWith('}') && !next.startsWith('//') && !/^case\b|^default:/.test(next)) {
      flagged.push(i + 2);
    }
  }
  return flagged;
}

/** Warn when blocking `delay()` or `Serial.` calls appear inside an `ISR(...)` handler. */
export function findIsrWarnings(source: string): Array<{ line: number; message: string }> {
  const out: Array<{ line: number; message: string }> = [];
  const re = /\bISR\s*\([^)]*\)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    const body = source.slice(m.index + m[0].length, i - 1);
    const line = source.slice(0, m.index).split('\n').length;
    if (/\bdelay\s*\(/.test(body)) out.push({ line, message: 'Avoid blocking delay() inside an ISR handler.' });
    if (/\bSerial\s*\./.test(body)) out.push({ line, message: 'Avoid Serial I/O inside an ISR handler.' });
  }
  return out;
}

/** Find the index of the matching bracket (`()`, `[]`, `{}`) for `pos`, or `-1` if unmatched. */
export function findMatchingBracket(source: string, pos: number): number {
  const ch = source[pos];
  if (ch === undefined) return -1;
  const pairs: Record<string, [string, number]> = {
    '(': [')', 1], '{': ['}', 1], '[': [']', 1],
    ')': ['(', -1], '}': ['{', -1], ']': ['[', -1]
  };
  const info = pairs[ch];
  if (!info) return -1;
  const [target, dir] = info;
  let depth = 0;
  for (let i = pos; i >= 0 && i < source.length; i += dir) {
    if (source[i] === ch) depth++;
    else if (source[i] === target) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Move line at `lineIdx` up (`-1`) or down (`+1`), returning updated source and new line index. */
export function moveLine(source: string, lineIdx: number, dir: -1 | 1): { text: string; lineIdx: number } {
  const lines = source.split('\n');
  const next = lineIdx + dir;
  if (lineIdx < 0 || lineIdx >= lines.length || next < 0 || next >= lines.length) return { text: source, lineIdx };
  const a = lines[lineIdx], b = lines[next];
  if (a === undefined || b === undefined) return { text: source, lineIdx };
  lines[lineIdx] = b; lines[next] = a;
  return { text: lines.join('\n'), lineIdx: next };
}

/** Duplicate line at `lineIdx` right below itself. */
export function duplicateLine(source: string, lineIdx: number): string {
  const lines = source.split('\n');
  if (lineIdx < 0 || lineIdx >= lines.length) return source;
  lines.splice(lineIdx + 1, 0, lines[lineIdx] ?? '');
  return lines.join('\n');
}

/** Toggle a leading line comment prefix (`// `) across `[startLine, endLine]` (0-indexed). */
export function toggleLineComment(source: string, startLine: number, endLine = startLine, prefix = '//'): string {
  const lines = source.split('\n');
  const lo = Math.max(0, Math.min(startLine, endLine));
  const hi = Math.min(lines.length - 1, Math.max(startLine, endLine));
  const allCommented = lines.slice(lo, hi + 1).every((l) => !l.trim() || l.trimStart().startsWith(prefix));
  for (let i = lo; i <= hi; i++) {
    const cur = lines[i];
    if (cur === undefined || !cur.trim()) continue;
    lines[i] = allCommented
      ? cur.replace(new RegExp(`^(\\s*)${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s?`), '$1')
      : `${prefix} ${cur}`;
  }
  return lines.join('\n');
}

/** Extract a symbol outline (`function`, `struct`, `class`) with 1-indexed line numbers. */
export function extractSymbolOutline(source: string): Array<{ name: string; kind: 'function' | 'struct' | 'class'; line: number }> {
  const out: Array<{ name: string; kind: 'function' | 'struct' | 'class'; line: number }> = [];
  const lines = source.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const t = raw.trim();
    const sc = t.match(/^(struct|class)\s+([A-Za-z_]\w*)/);
    if (sc) { out.push({ name: sc[2] ?? '', kind: (sc[1] ?? 'struct') as 'struct' | 'class', line: idx + 1 }); return; }
    const fn = t.match(/^(?:void|int|long|float|double|bool|char|String|function|auto)\s+([A-Za-z_]\w*)\s*\(/);
    if (fn && !/^(if|for|while|switch)$/.test(fn[1] ?? '')) out.push({ name: fn[1] ?? '', kind: 'function', line: idx + 1 });
  });
  return out;
}

/** Flag obvious type mismatches such as assigning a string literal to `int`/`float`/`bool`. */
export function findTypeMismatches(source: string): Array<{ line: number; message: string }> {
  const out: Array<{ line: number; message: string }> = [];
  source.split(/\r?\n/).forEach((raw, idx) => {
    const m = raw.match(/\b(int|long|float|double|bool)\s+([A-Za-z_]\w*)\s*=\s*"[^"]*"/);
    if (m) out.push({ line: idx + 1, message: `Type mismatch: cannot assign string literal to \`${m[1]} ${m[2]}\`.` });
  });
  return out;
}

/** Detect multi-line brace-delimited foldable code ranges (1-indexed `[startLine, endLine]`). */
export function findFoldableRanges(source: string): Array<[number, number]> {
  const lines = source.split(/\r?\n/);
  const stack: number[] = [];
  const ranges: Array<[number, number]> = [];
  lines.forEach((line, idx) => {
    for (const ch of line) {
      if (ch === '{') stack.push(idx + 1);
      else if (ch === '}' && stack.length) {
        const start = stack.pop();
        if (start === undefined) continue;
        if (idx + 1 > start) ranges.push([start, idx + 1]);
      }
    }
  });
  return ranges;
}

/** Find all word-boundary references to `symbol` across project files. */
export function findAllReferences(
  files: Record<string, string>,
  symbol: string
): Array<{ file: string; line: number; col: number }> {
  const escSym = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escSym}\\b`, 'g');
  const out: Array<{ file: string; line: number; col: number }> = [];
  for (const [file, text] of Object.entries(files)) {
    text.split(/\r?\n/).forEach((raw, idx) => {
      let m: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((m = re.exec(raw)) !== null) out.push({ file, line: idx + 1, col: m.index + 1 });
    });
  }
  return out;
}

/** Safely rename a word-boundary symbol across all project files. */
export function renameSymbolInFiles(
  files: Record<string, string>,
  oldName: string,
  newName: string
): { files: Record<string, string>; count: number } {
  const escOld = oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escOld}\\b`, 'g');
  const updated: Record<string, string> = {};
  let count = 0;
  for (const [file, text] of Object.entries(files)) {
    updated[file] = text.replace(re, () => { count++; return newName; });
  }
  return { files: updated, count };
}

/** Project-wide search & replace supporting case sensitivity and regex mode. */
export function projectSearchReplace(
  files: Record<string, string>,
  query: string,
  replacement: string,
  opts: { regex?: boolean; caseSensitive?: boolean } = {}
): { files: Record<string, string>; count: number } {
  if (!query) return { files: { ...files }, count: 0 };
  const flags = opts.caseSensitive ? 'g' : 'gi';
  const pattern = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(pattern, flags);
  const updated: Record<string, string> = {};
  let count = 0;
  for (const [file, text] of Object.entries(files)) {
    updated[file] = text.replace(re, () => { count++; return replacement; });
  }
  return { files: updated, count };
}

/** Locate the definition `{ file, line }` of a function, struct, or class across project files. */
export function findDefinition(
  files: Record<string, string>,
  symbol: string
): { file: string; line: number } | null {
  for (const [file, text] of Object.entries(files)) {
    const found = extractSymbolOutline(text).find((s) => s.name === symbol);
    if (found) return { file, line: found.line };
  }
  return null;
}

/** Score and rank project filenames for a `Ctrl+P` quick-open switcher. */
export function quickOpenFiles(fileNames: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return fileNames.slice();
  return fileNames
    .filter((name) => name.toLowerCase().includes(q))
    .sort((a, b) => a.toLowerCase().indexOf(q) - b.toLowerCase().indexOf(q));
}

interface FileDiagnostic {
  file: string;
  line: number;
  severity: 'error' | 'warning';
  message: string;
}

/** Group flat diagnostics by file path for a Problems panel. */
export function groupDiagnosticsByFile(diags: FileDiagnostic[]): Record<string, FileDiagnostic[]> {
  const grouped: Record<string, FileDiagnostic[]> = {};
  for (const d of diags) {
    const bucket = grouped[d.file] ?? (grouped[d.file] = []);
    bucket.push(d);
  }
  return grouped;
}

/** Flag simple uninitialized local scalar declarations like `int x;` without `=`. */
export function findUninitializedLocals(source: string): Array<{ name: string; line: number }> {
  const out: Array<{ name: string; line: number }> = [];
  source.split(/\r?\n/).forEach((raw, idx) => {
    const m = raw.match(/^\s+(int|long|float|double|bool|char)\s+([A-Za-z_]\w*)\s*;/);
    if (m) out.push({ name: m[2] ?? '', line: idx + 1 });
  });
  return out;
}

/** Smart bracket/quote auto-closing and selection wrapping helper. */
export function autoClosePair(openChar: string, selected = ''): string | null {
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
  const closeChar = pairs[openChar];
  return closeChar ? `${openChar}${selected}${closeChar}` : null;
}

/** Compute rainbow nesting color index (`0..3`) for every bracket character in `source`. */
export function rainbowBracketDepths(source: string): Array<{ index: number; char: string; colorIdx: number }> {
  const out: Array<{ index: number; char: string; colorIdx: number }> = [];
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      out.push({ index: i, char: ch, colorIdx: depth % 4 });
      depth++;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1);
      out.push({ index: i, char: ch, colorIdx: depth % 4 });
    }
  }
  return out;
}

/** Hover documentation cards for common Arduino & Processing APIs. */
export const API_HOVER_DOCS: Record<string, { sig: string; doc: string }> = {
  pinMode: { sig: 'pinMode(pin, mode)', doc: 'Configures a digital pin as INPUT, INPUT_PULLUP, or OUTPUT.' },
  digitalWrite: { sig: 'digitalWrite(pin, value)', doc: 'Drives a digital pin HIGH (5V/3.3V) or LOW (0V).' },
  digitalRead: { sig: 'digitalRead(pin) -> int', doc: 'Reads HIGH (1) or LOW (0) from the specified digital pin.' },
  analogRead: { sig: 'analogRead(pin) -> int', doc: 'Samples analog voltage (0–1023 on 10-bit Uno ADC).' },
  analogWrite: { sig: 'analogWrite(pin, duty)', doc: 'Outputs PWM signal (0–255 duty cycle) on PWM-capable pins.' },
  delay: { sig: 'delay(ms)', doc: 'Pauses sketch execution for the given milliseconds.' },
  millis: { sig: 'millis() -> unsigned long', doc: 'Milliseconds elapsed since the board started running.' },
  map: { sig: 'map(val, inMin, inMax, outMin, outMax)', doc: 'Re-maps a number linearly from one range to another.' },
  constrain: { sig: 'constrain(x, low, high)', doc: 'Clamps a value between low and high inclusive.' },
  lerp: { sig: 'lerp(start, stop, amt)', doc: 'Linearly interpolates between start and stop.' }
};

/** Normalize leading indentation tabs into `spaces` (`2` or `4`). */
export function applyIndentWidth(source: string, spaces: 2 | 4 = 2): string {
  const pad = ' '.repeat(spaces);
  return source.split('\n').map((line) => line.replace(/^\t+/, (m) => pad.repeat(m.length))).join('\n');
}

/** Compute nesting depth per line for vertical indent & bracket scope guides. */
export function computeScopeDepths(source: string): number[] {
  let depth = 0;
  return source.split(/\r?\n/).map((line) => {
    const t = line.trim();
    const cur = t.startsWith('}') ? Math.max(0, depth - 1) : depth;
    const opens = (line.match(/[{]/g) || []).length;
    const closes = (line.match(/[}]/g) || []).length;
    depth = Math.max(0, depth + opens - closes);
    return cur;
  });
}

/** Return inline parameter signature hint for the function call immediately before `cursorPos`. */
export function getSignatureHint(source: string, cursorPos: number): string | null {
  const before = source.slice(0, cursorPos);
  const m = before.match(/([A-Za-z_]\w*)\s*\([^()]*$/);
  if (!m) return null;
  const info = API_HOVER_DOCS[m[1] ?? ''];
  return info ? info.sig : null;
}

/** Manage custom user code snippets (add/remove/list/get). */
export class SnippetLibrary {
  private map = new Map<string, string>();

  constructor(initial: Record<string, string> = CODE_SNIPPETS) {
    Object.entries(initial).forEach(([k, v]) => this.map.set(k, v));
  }

  set(trigger: string, body: string): void { this.map.set(trigger, body); }
  get(trigger: string): string | undefined { return this.map.get(trigger); }
  delete(trigger: string): boolean { return this.map.delete(trigger); }
  list(): Array<{ trigger: string; body: string }> {
    return Array.from(this.map.entries()).map(([trigger, body]) => ({ trigger, body }));
  }
}

/** Return breadcrumb navigation segments `[fileName, ...enclosingSymbols]` at a 1-indexed line. */
export function getBreadcrumbPath(fileName: string, source: string, line: number): string[] {
  const crumbs = [fileName];
  const symbols = extractSymbolOutline(source).filter((s) => s.line <= line);
  const last = symbols[symbols.length - 1];
  if (last) crumbs.push(last.name);
  return crumbs;
}
