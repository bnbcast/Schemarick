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

export interface DiffGutterMark {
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

export interface EditorTypographySettings {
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
  next.splice(Math.max(0, Math.min(next.length, toIndex)), 0, moved);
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

export interface PinSnapshotRow {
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
