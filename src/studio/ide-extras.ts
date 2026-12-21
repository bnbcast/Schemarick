import { reportCaughtError } from './error-reporting.ts';
/* Multi-cursor edits, occurrences, diff gutter, file/tab management & quick-fixes (strict TS, zero deps). */

/** Insert text at multiple sorted-safe character offsets in a single pass. */
export function applyMultiCursorInsert(source: string, offsets: number[], insertText: string): string {
  const uniqueSorted = Array.from(new Set(offsets))
    .filter((o) => o >= 0 && o <= source.length)
    .sort((a, b) => b - a);
  let out = source;
  for (const pos of uniqueSorted) {
    out = out.slice(0, pos) + insertText + out.slice(pos);
  }
  return out;
}

/** Find next occurrence index of `needle` after `fromIndex` (wrapping around to start). */
export function findNextOccurrence(source: string, needle: string, fromIndex = 0): number {
  if (!needle) return -1;
  const hit = source.indexOf(needle, fromIndex);
  return hit !== -1 ? hit : source.indexOf(needle, 0);
}

/** Find all starting indices of `needle` inside `source`. */
export function findAllOccurrences(source: string, needle: string): number[] {
  if (!needle) return [];
  const hits: number[] = [];
  let idx = 0;
  while ((idx = source.indexOf(needle, idx)) !== -1) {
    hits.push(idx);
    idx += needle.length;
  }
  return hits;
}

interface DiffGutterMark {
  line: number;
  kind: 'added' | 'modified' | 'deleted';
}

/** Compute simple line-by-line git-style diff gutter markers comparing saved vs current text. */
export function computeLineDiffGutter(savedText: string, currentText: string): DiffGutterMark[] {
  const a = savedText.split(/\r?\n/);
  const b = currentText.split(/\r?\n/);
  const marks: DiffGutterMark[] = [];
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    if (i >= a.length) marks.push({ line: i + 1, kind: 'added' });
    else if (i >= b.length) marks.push({ line: i + 1, kind: 'deleted' });
    else if (a[i] !== b[i]) marks.push({ line: i + 1, kind: 'modified' });
  }
  return marks;
}

interface EditorTypographySettings {
  fontFamily: string;
  fontSizePx: number;
  lineHeight: number;
  ligatures: boolean;
}

export const DEFAULT_EDITOR_TYPOGRAPHY: EditorTypographySettings = {
  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
  fontSizePx: 13,
  lineHeight: 1.55,
  ligatures: true
};

/** Replace spaces and tabs with subtle visible glyphs for whitespace inspection mode. */
export function renderVisibleWhitespace(text: string): string {
  return text.replace(/\t/g, '→ ').replace(/ /g, '·');
}

/** Reorder an array of project files cleanly from `fromIndex` to `toIndex`. */
export function reorderFiles<T>(files: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= files.length) return files.slice();
  const next = files.slice();
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) next.splice(Math.max(0, Math.min(next.length, toIndex)), 0, moved);
  return next;
}

/** Manage rename, duplicate, and delete operations on a project file map. */
export class ProjectFileManager {
  private files = new Map<string, string>();

  constructor(initial: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(initial)) this.files.set(k, v);
  }

  rename(oldName: string, newName: string): boolean {
    if (!this.files.has(oldName) || !newName.trim() || this.files.has(newName)) return false;
    const content = this.files.get(oldName) as string;
    this.files.delete(oldName);
    this.files.set(newName, content);
    return true;
  }

  duplicate(name: string, copyName: string): boolean {
    if (!this.files.has(name) || this.files.has(copyName)) return false;
    this.files.set(copyName, this.files.get(name) as string);
    return true;
  }

  remove(name: string): boolean {
    return this.files.delete(name);
  }

  list(): string[] {
    return Array.from(this.files.keys());
  }
}

/** Track pinned editor tab names so they remain anchored on the left. */
export class PinnedTabsManager {
  private pinned = new Set<string>();

  toggle(tabName: string): boolean {
    if (this.pinned.has(tabName)) {
      this.pinned.delete(tabName);
      return false;
    }
    this.pinned.add(tabName);
    return true;
  }

  sortTabs(tabs: string[]): string[] {
    return [...tabs.filter((t) => this.pinned.has(t)), ...tabs.filter((t) => !this.pinned.has(t))];
  }
}

/** Suggest one-click quick-fix actions for common Arduino compiler/lint messages. */
export function suggestQuickFixes(diagnostic: string): string[] {
  const msg = diagnostic.toLowerCase();
  const fixes: string[] = [];
  if (msg.includes('semicolon') || msg.includes("expected ';'")) fixes.push("Insert missing ';' at end of line");
  if (msg.includes('serial') && msg.includes('begin')) fixes.push('Add Serial.begin(9600); to setup()');
  if (msg.includes('pinmode')) fixes.push('Add pinMode(pin, OUTPUT); to setup()');
  if (msg.includes('undeclared') || msg.includes('not declared')) fixes.push('Declare variable or add missing #include header');
  return fixes;
}

interface PinSnapshotRow {
  pin: string;
  mode: string;
  voltageV: number | null;
  logic: 'HIGH' | 'LOW' | 'FLOAT';
}

/** Capture a sorted pin state snapshot table suitable for breakpoint inspection. */
export function snapshotPinStates(
  pinVoltages: Record<string, number | null>,
  pinModes: Record<string, string> = {}
): PinSnapshotRow[] {
  return Object.keys(pinVoltages)
    .sort()
    .map((pin) => {
      const v = pinVoltages[pin] ?? null;
      const logic: PinSnapshotRow['logic'] = v === null ? 'FLOAT' : v >= 2.0 ? 'HIGH' : 'LOW';
      return { pin, mode: pinModes[pin] ?? 'AUTO', voltageV: v, logic };
    });
}

/* ---------------------------------------------------------------------------
 * Multi-file sketch tabs, per-tab view state and buffer autosave (0631/0632/0648).
 * ------------------------------------------------------------------------- */

export const SKETCH_FILE_EXTENSIONS = ['ino', 'cpp', 'c', 'h', 'hpp'] as const;

export interface SketchTab {
  name: string;
  ext: string;
  dirty: boolean;
  pinned: boolean;
  active: boolean;
  isMain: boolean;
}

/** Multi-file sketch (.ino/.cpp/.h/.c) tab model with unsaved indicator dots. */
export class SketchTabSet {
  private order: string[] = [];
  private contents = new Map<string, string>();
  private saved = new Map<string, string>();
  private pinned = new Set<string>();
  private activeName: string | null = null;

  constructor(files: Record<string, string> = {}) {
    for (const [name, content] of Object.entries(files)) this.open(name, content);
  }

  private static extOf(name: string): string {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(name));
    const ext = m?.[1];
    return ext ? ext.toLowerCase() : '';
  }

  /** Open (or focus) a sketch file; rejects unsupported extensions. */
  open(name: string, content = ''): { ok: boolean; error?: string; isMain?: boolean } {
    const clean = String(name || '').trim();
    const ext = SketchTabSet.extOf(clean);
    if (!clean || !(SKETCH_FILE_EXTENSIONS as readonly string[]).includes(ext)) {
      return { ok: false, error: `Unsupported sketch file "${clean}" (use ${SKETCH_FILE_EXTENSIONS.join(', ')}).` };
    }
    if (!this.contents.has(clean)) {
      this.order.push(clean);
      this.contents.set(clean, String(content));
      this.saved.set(clean, String(content));
    }
    this.activeName = clean;
    return { ok: true, isMain: this.mainFile() === clean };
  }

  close(name: string): { closed: boolean; nextActive: string | null } {
    const idx = this.order.indexOf(name);
    if (idx < 0) return { closed: false, nextActive: this.activeName };
    this.order.splice(idx, 1);
    this.contents.delete(name);
    this.saved.delete(name);
    this.pinned.delete(name);
    if (this.activeName === name) this.activeName = this.order[Math.min(idx, this.order.length - 1)] ?? null;
    return { closed: true, nextActive: this.activeName };
  }

  /** Rename while keeping dirty state and tab order. */
  rename(oldName: string, newName: string): boolean {
    const idx = this.order.indexOf(oldName);
    const ext = SketchTabSet.extOf(newName);
    if (idx < 0 || this.order.includes(newName) || !(SKETCH_FILE_EXTENSIONS as readonly string[]).includes(ext)) return false;
    this.order[idx] = newName;
    this.contents.set(newName, this.contents.get(oldName) ?? '');
    this.saved.set(newName, this.saved.get(oldName) ?? '');
    this.contents.delete(oldName);
    this.saved.delete(oldName);
    if (this.pinned.delete(oldName)) this.pinned.add(newName);
    if (this.activeName === oldName) this.activeName = newName;
    return true;
  }

  update(name: string, content: string): void {
    if (!this.contents.has(name)) return;
    this.contents.set(name, String(content));
  }

  markSaved(name: string): void {
    if (!this.contents.has(name)) return;
    this.saved.set(name, this.contents.get(name) ?? '');
  }

  markAllSaved(): void { for (const name of this.order) this.markSaved(name); }
  togglePin(name: string): boolean { if (this.pinned.has(name)) { this.pinned.delete(name); return false; } this.pinned.add(name); return true; }
  isDirty(name: string): boolean { return this.contents.has(name) && this.contents.get(name) !== this.saved.get(name); }
  contentOf(name: string): string | null { return this.contents.get(name) ?? null; }
  get active(): string | null { return this.activeName; }
  activate(name: string): boolean { if (!this.contents.has(name)) return false; this.activeName = name; return true; }

  /** The main sketch file: the active/first `.ino`, defaulting to `sketch.ino`. */
  mainFile(): string {
    return this.order.find((n) => SketchTabSet.extOf(n) === 'ino') ?? 'sketch.ino';
  }

  /** Pinned tabs first, then tab order, with ` ●` appended to unsaved names. */
  list(): SketchTab[] {
    const main = this.mainFile();
    const names = [...this.order.filter((n) => this.pinned.has(n)), ...this.order.filter((n) => !this.pinned.has(n))];
    return names.map((name) => ({
      name,
      ext: SketchTabSet.extOf(name),
      dirty: this.isDirty(name),
      pinned: this.pinned.has(name),
      active: name === this.activeName,
      isMain: name === main
    }));
  }

  badge(name: string): string {
    return this.isDirty(name) ? `${name} ●` : name;
  }

  get unsavedCount(): number { return this.order.filter((n) => this.isDirty(n)).length; }
  get size(): number { return this.order.length; }
}

export interface EditorViewState {
  cursor: { line: number; column: number };
  scrollTop: number;
  folds: number[];
  /** Opaque undo stack reference; restoring keeps the identical object. */
  undoStack: unknown;
}

/** Preserves cursor, scroll, folds and the undo stack when switching tabs. */
export class EditorTabStateStore {
  private states = new Map<string, EditorViewState>();
  private readonly maxTabs: number;

  constructor(maxTabs = 32) {
    this.maxTabs = Number.isFinite(maxTabs) ? Math.max(1, Math.floor(maxTabs)) : 32;
  }

  capture(name: string, state: EditorViewState): void {
    const key = String(name || '');
    if (!key) return;
    this.states.delete(key);
    this.states.set(key, {
      cursor: { line: Math.max(1, state.cursor.line), column: Math.max(1, state.cursor.column) },
      scrollTop: Math.max(0, state.scrollTop),
      folds: state.folds.slice(),
      undoStack: state.undoStack
    });
    while (this.states.size > this.maxTabs) {
      const oldest = this.states.keys().next().value;
      if (oldest === undefined) break;
      this.states.delete(oldest);
    }
  }

  restore(name: string): EditorViewState | null {
    const state = this.states.get(String(name || ''));
    return state ? { ...state, cursor: { ...state.cursor }, folds: state.folds.slice() } : null;
  }

  drop(name: string): boolean { return this.states.delete(String(name || '')); }
  keys(): string[] { return Array.from(this.states.keys()); }
  get size(): number { return this.states.size; }
}

export interface AutosaveSnapshot {
  file: string;
  content: string;
  savedAtMs: number;
}

export interface AutosaveOptions {
  save: (snapshot: AutosaveSnapshot) => void;
  delayMs?: number;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
  now?: () => number;
}

/** Debounced local autosave for unsaved editor buffers (one timer for all files). */
export class EditorAutosave {
  private pending = new Map<string, string>();
  private handle: unknown = null;
  private disposed = false;
  private savedCount = 0;
  private readonly save: (snapshot: AutosaveSnapshot) => void;
  private readonly delayMs: number;
  private readonly schedule: (fn: () => void, ms: number) => unknown;
  private readonly cancel: (handle: unknown) => void;
  private readonly now: () => number;

  constructor(opts: AutosaveOptions) {
    this.save = typeof opts.save === 'function' ? opts.save : () => { /* noop */ };
    this.delayMs = Number.isFinite(opts.delayMs) && (opts.delayMs as number) >= 0 ? Math.floor(opts.delayMs as number) : 800;
    this.schedule = opts.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.cancel = opts.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    this.now = opts.now ?? (() => Date.now());
  }

  /** Record a buffer change and (re)arm the debounce timer. */
  update(file: string, content: string): void {
    if (this.disposed) return;
    const key = String(file || '');
    if (!key) return;
    this.pending.set(key, String(content));
    if (this.handle !== null) this.cancel(this.handle);
    this.handle = this.schedule(() => {
      this.handle = null;
      this.flush();
    }, this.delayMs);
  }

  /** Save every pending buffer immediately; returns the saved snapshots. */
  flush(): AutosaveSnapshot[] {
    if (this.handle !== null) { this.cancel(this.handle); this.handle = null; }
    const savedAtMs = this.now();
    const out: AutosaveSnapshot[] = [];
    for (const [file, content] of this.pending) {
      const snapshot: AutosaveSnapshot = { file, content, savedAtMs };
      try { this.save(snapshot); out.push(snapshot); this.savedCount++; } catch (caught) { reportCaughtError('studio-ide-extras', caught); /* storage full: keep pending for retry */ }
    }
    for (const snapshot of out) this.pending.delete(snapshot.file);
    return out;
  }

  pendingFiles(): string[] { return Array.from(this.pending.keys()); }
  get saved(): number { return this.savedCount; }
  dispose(): void {
    this.disposed = true;
    if (this.handle !== null) { this.cancel(this.handle); this.handle = null; }
    this.pending.clear();
  }
}

/* ---------------------------------------------------------------------------
 * Cross-file find/replace with regex safety guards and match previews (0633).
 * ------------------------------------------------------------------------- */

export interface FileSearchMatch {
  file: string;
  line: number;
  column: number;
  endColumn: number;
  match: string;
  preview: string;
}

export interface SearchOptions {
  regex?: boolean;
  caseSensitive?: boolean;
  maxMatches?: number;
  /** Skip files larger than this many characters. */
  maxFileBytes?: number;
}

export interface SearchResult {
  matches: FileSearchMatch[];
  truncated: boolean;
  error?: string | undefined;
  filesSkipped: number;
}

const MAX_SEARCH_QUERY = 500;
const MAX_SEARCH_FILE = 1_000_000;

/** Heuristic ReDoS guard for user-supplied regex (nested quantifiers / overlapping alternation). */
export function looksLikeCatastrophicRegex(pattern: string): boolean {
  const p = String(pattern ?? '');
  if (p.length > MAX_SEARCH_QUERY) return true;
  if (/\([^()]*[+*][^()]*\)[+*{]/.test(p)) return true;
  if (/\((?:[A-Za-z0-9_.|]+\|)+[A-Za-z0-9_.]+\)[+*]/.test(p)) return true;
  return /(?:\.\*){2,}/.test(p);
}

/** Validate and compile the find/replace query, returning a clear error instead of throwing. */
export function validateSearchQuery(query: string, opts: SearchOptions = {}): { ok: boolean; error?: string; regex?: RegExp } {
  const q = String(query ?? '');
  if (!q) return { ok: false, error: 'Search query is empty.' };
  if (q.length > MAX_SEARCH_QUERY) return { ok: false, error: `Search query is longer than ${MAX_SEARCH_QUERY} characters.` };
  if (opts.regex && looksLikeCatastrophicRegex(q)) return { ok: false, error: 'Regex looks vulnerable to catastrophic backtracking; simplify the nested quantifiers.' };
  const flags = opts.caseSensitive ? 'g' : 'gi';
  try {
    const pattern = opts.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(pattern, flags);
    if (regex.exec('') !== null && regex.lastIndex === 0) return { ok: false, error: 'Search pattern matches the empty string; add more context.' };
    return { ok: true, regex };
  } catch (error) {
    return { ok: false, error: `Invalid regex: ${error instanceof Error ? error.message : String(error)}` };
  }
}

function makePreview(line: string, column: number, endColumn: number): string {
  const before = line.slice(Math.max(0, column - 21), Math.max(0, column - 1));
  const hit = line.slice(column - 1, endColumn - 1);
  const after = line.slice(endColumn - 1, endColumn - 1 + 20);
  return `${column > 21 ? '…' : ''}${before}[${hit}]${after}${endColumn - 1 + 20 < line.length ? '…' : ''}`;
}

/** Find matches across every sketch file with previews, caps and regex guards. */
export function searchAcrossFiles(files: Record<string, string>, query: string, opts: SearchOptions = {}): SearchResult {
  const result: SearchResult = { matches: [], truncated: false, filesSkipped: 0 };
  const validation = validateSearchQuery(query, opts);
  if (!validation.ok || !validation.regex) { result.error = validation.error; return result; }
  const maxMatches = Number.isFinite(opts.maxMatches) && (opts.maxMatches as number) > 0 ? Math.floor(opts.maxMatches as number) : 2000;
  const maxFile = Number.isFinite(opts.maxFileBytes) && (opts.maxFileBytes as number) > 0 ? Math.floor(opts.maxFileBytes as number) : MAX_SEARCH_FILE;
  for (const [file, text] of Object.entries(files || {})) {
    if (String(text ?? '').length > maxFile) { result.filesSkipped++; continue; }
    const lines = String(text ?? '').split(/\r\n|\r|\n/);
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (!line || line.length > 100_000) continue;
      const re = validation.regex;
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(line)) !== null) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        if (result.matches.length >= maxMatches) { result.truncated = true; return result; }
        result.matches.push({
          file,
          line: li + 1,
          column: m.index + 1,
          endColumn: m.index + m[0].length + 1,
          match: m[0],
          preview: makePreview(line, m.index + 1, m.index + m[0].length + 1)
        });
      }
    }
  }
  return result;
}

/** Literal replacement across files using the validated (guarded) search pattern. */
export function replaceAcrossFiles(files: Record<string, string>, query: string, replacement: string, opts: SearchOptions = {}): { files: Record<string, string>; count: number; error?: string | undefined } {
  const validation = validateSearchQuery(query, opts);
  if (!validation.ok || !validation.regex) return { files: { ...(files || {}) }, count: 0, error: validation.error };
  const replaceText = String(replacement ?? '');
  const updated: Record<string, string> = {};
  let count = 0;
  for (const [file, text] of Object.entries(files || {})) {
    updated[file] = String(text ?? '').replace(validation.regex, () => { count++; return replaceText; });
  }
  return { files: updated, count };
}
