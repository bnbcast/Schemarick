/* Pure lint diagnostic explanations & one-click source fixes for the Studio Code IDE. */
import type { LintIssue } from '../types/schemarick.d.ts';

interface IssueExplanation {
  text: string;
  fixLabel?: string;
}

export function explainIssue(iss: LintIssue): IssueExplanation {
  const m = iss.message || '';
  let mm: RegExpExecArray | null;
  if ((mm = /pinMode\(([^,)]+),/.exec(m))) {
    return {
      text: 'Pin ' + mm[1] + ' is written (digitalWrite/analogWrite) but never set as an output, so it stays an input and nothing appears on it. Add pinMode(' + mm[1] + ', OUTPUT); in setup() — the Fix button does exactly that.',
      fixLabel: 'Add pinMode(' + mm[1] + ', OUTPUT)'
    };
  }
  if (/Serial\.begin/.test(m)) {
    return {
      text: 'You use Serial.print/println, but the port was never started. Serial stays silent until Serial.begin(baud) runs in setup() — 9600 is the usual default.',
      fixLabel: 'Add Serial.begin(9600)'
    };
  }
  if (/never calls delay/.test(m)) {
    return {
      text: 'Without delay(), loop() reruns as fast as possible — the board effectively does nothing else and can hit the simulator step budget. A short delay(100) at the end of loop() is the usual fix.',
      fixLabel: 'Add delay(100) to loop()'
    };
  }
  if ((mm = /Duplicate function "([^"]+)"/.exec(m))) {
    return {
      text: '"' + mm[1] + '" is defined twice (often from pasting the sketch twice). Only the later definition runs, so edits to the first copy appear to do nothing. Remove one copy — Fix deletes the later definition.',
      fixLabel: 'Remove duplicate ' + mm[1] + '()'
    };
  }
  if ((mm = /Duplicate declaration of "([^"]+)"/.exec(m))) {
    return {
      text: '"' + mm[1] + '" is declared twice. The later value silently replaces the earlier one. Remove one declaration — Fix deletes the later line.',
      fixLabel: 'Remove duplicate declaration'
    };
  }
  if ((mm = /Variable "([^"]+)" is declared but never used/.exec(m))) {
    return {
      text: '"' + mm[1] + '" is created but never read anywhere. Harmless, but usually leftover code — removing it keeps things tidy.',
      fixLabel: 'Remove declaration'
    };
  }
  if ((mm = /Assignment to const variable "([^"]+)"/.exec(m))) {
    return {
      text: '"' + mm[1] + '" was declared const, so a real compiler rejects assigning to it. Drop the const if it must change, or remove the assignment.'
    };
  }
  if ((mm = /Unknown function "([^"]+)"/.exec(m))) {
    return {
      text: mm[1] + '() is not defined in this sketch, isn’t a built-in, and isn’t a known library — check the spelling, or add the missing #include for its library.'
    };
  }
  if (/no loop\(\)/.test(m)) {
    return {
      text: 'Arduino sketches need a loop() function — setup() runs once, loop() runs forever. Add an empty loop() to get started.'
    };
  }
  if (iss.kind === 'error') {
    return {
      text: 'Syntax error — the code can’t be parsed here, so it won’t run yet. Fix this line (see the caret in the terminal frame), then press Sketch again.'
    };
  }
  return { text: m };
}

interface FixResult {
  code: string;
  toast: string;
}

/** Pure sketch source fixer (returns `null` when no automatic fix applies). */
export function computeLintFix(code: string, iss: LintIssue): FixResult | null {
  const f = iss && iss.fix;
  if (!f || typeof code !== 'string') return null;
  const lines = code.split('\n');
  const findFuncLine = (name: string): number => {
    const re = new RegExp('^\\s*(?:void|int|float|double|bool|char|byte|long|String|uint8_t|uint16_t|uint32_t|size_t|auto)\\s+' + name + '\\s*\\(');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line !== undefined && re.test(line)) return i;
    }
    return -1;
  };
  const braceEndLine = (startIdx: number): number => {
    let depth = 0;
    let seen = false;
    for (let i = startIdx; i < lines.length; i++) {
      const raw = lines[i];
      if (raw === undefined) continue;
      const txt = raw.replace(/"([^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, '');
      for (const ch of txt) {
        if (ch === '{') { depth++; seen = true; }
        else if (ch === '}') { depth--; if (seen && depth === 0) return i; }
      }
      if (seen && depth === 0) return i;
    }
    return lines.length - 1;
  };

  if (f.type === 'pinMode' || f.type === 'serialBegin') {
    const pin = String(f.pin ?? '').trim();
    if (f.type === 'pinMode' && !/^(?:\d{1,3}|A\d{1,2})$/.test(pin)) return null;
    const stmt = f.type === 'pinMode' ? 'pinMode(' + pin + ', OUTPUT);' : 'Serial.begin(9600);';
    const si = findFuncLine('setup');
    if (si >= 0) {
      let oi = si;
      while (oi < lines.length && !(lines[oi] ?? '').includes('{')) oi++;
      const openLine = lines[oi];
      if (openLine === undefined) {
        lines.push('  ' + stmt);
      } else {
        const ob = openLine.indexOf('{');
        const cl2 = openLine.lastIndexOf('}');
        if (cl2 > ob) lines[oi] = openLine.slice(0, cl2) + ' ' + stmt + ' ' + openLine.slice(cl2);
        else lines.splice(oi + 1, 0, '  ' + stmt);
      }
    } else {
      lines.push('', 'void setup() {', '  ' + stmt, '}');
    }
    return { code: lines.join('\n'), toast: 'Fix applied: added ' + stmt + (si >= 0 ? ' to setup().' : ' in a new setup().') };
  }

  if (f.type === 'addDelay') {
    const li = findFuncLine('loop');
    if (li < 0) return { code, toast: 'loop() not found.' };
    const endIdx = braceEndLine(li);
    if (endIdx === li) {
      const loopLine = lines[li];
      if (loopLine === undefined) return { code, toast: 'loop() not found.' };
      const pos = loopLine.lastIndexOf('}');
      if (pos > 0) lines[li] = loopLine.slice(0, pos) + ' delay(100); ' + loopLine.slice(pos);
      else lines.splice(endIdx, 0, '  delay(100);');
    } else {
      lines.splice(endIdx, 0, '  delay(100);');
    }
    return { code: lines.join('\n'), toast: 'Fix applied: delay(100) added at end of loop().' };
  }

  if (f.type === 'removeLines' && f.startLine != null && f.endLine != null) {
    const start = Math.trunc(Number(f.startLine));
    const end = Math.trunc(Number(f.endLine));
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) return null;
    const startLn = Math.min(lines.length, start);
    const endLn = Math.min(lines.length, Math.max(start, end));
    lines.splice(startLn - 1, endLn - startLn + 1);
    return { code: lines.join('\n'), toast: 'Fix applied: removed lines ' + startLn + '–' + endLn + '.' };
  }

  return null;
}

/* ---------------------------------------------------------------------------
 * Incremental linting (0604) & fuzz-safe linting (0643).
 * ------------------------------------------------------------------------- */

function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface IncrementalLintStats {
  files: number;
  parsed: number;
  cached: number;
  evicted: number;
}

/**
 * Per-file lint cache: a keystroke in one tab re-lints only that file, not the
 * whole multi-file project. Content is hashed so identical edits stay cached.
 */
export class IncrementalLintCache {
  private entries = new Map<string, { hash: number; issues: LintIssue[] }>();
  private readonly maxEntries: number;
  private readonly lintFn: (source: string, file: string) => LintIssue[];

  constructor(lintFn: (source: string, file: string) => LintIssue[] = (source) => lintSketchSource(source), maxEntries = 64) {
    this.lintFn = lintFn;
    this.maxEntries = Number.isFinite(maxEntries) ? Math.max(1, Math.floor(maxEntries)) : 64;
  }

  lintFile(file: string, content: string): { issues: LintIssue[]; fromCache: boolean } {
    const name = String(file || '<sketch>');
    const text = typeof content === 'string' ? content : '';
    const hash = fnv1a(text);
    const hit = this.entries.get(name);
    if (hit && hit.hash === hash) {
      // Refresh LRU position.
      this.entries.delete(name);
      this.entries.set(name, hit);
      return { issues: hit.issues.slice(), fromCache: true };
    }
    const issues = this.lintFn(text, name).slice();
    this.entries.delete(name);
    this.entries.set(name, { hash, issues });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
    return { issues: issues.slice(), fromCache: false };
  }

  /** Lint a project map; only changed files are re-parsed. */
  lintProject(files: Record<string, string>): { issues: Record<string, LintIssue[]>; stats: IncrementalLintStats } {
    const issues: Record<string, LintIssue[]> = {};
    const stats: IncrementalLintStats = { files: 0, parsed: 0, cached: 0, evicted: 0 };
    const before = this.entries.size;
    let newEntries = 0;
    for (const [file, content] of Object.entries(files || {})) {
      stats.files++;
      const existed = this.entries.has(file);
      const result = this.lintFile(file, content);
      issues[file] = result.issues;
      if (result.fromCache) stats.cached++;
      else {
        stats.parsed++;
        if (!existed) newEntries++;
      }
    }
    stats.evicted = Math.max(0, before + newEntries - this.entries.size);
    return { issues, stats };
  }

  invalidate(file?: string): void {
    if (file === undefined) this.entries.clear();
    else this.entries.delete(file);
  }

  get size(): number { return this.entries.size; }
}

/** Heuristic sketch linter with accurate line/column positions; never throws. */
export function lintSketchSource(source: string): LintIssue[] {
  const text = typeof source === 'string' ? source : '';
  const issues: LintIssue[] = [];
  const lines = text.split(/\r\n|\r|\n/);
  try {
    // Brace/paren balance ignoring strings and comments.
    const stack: Array<{ char: string; line: number; col: number }> = [];
    const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
    let state: 'code' | 'line' | 'block' | 'string' | 'char' = 'code';
    let escaped = false;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (line === undefined) continue;
      for (let ci = 0; ci < line.length; ci++) {
        const ch = line[ci];
        const next = line[ci + 1];
        if (state === 'block') {
          if (ch === '*' && next === '/') { state = 'code'; ci++; }
          continue;
        }
        if (state === 'string' || state === 'char') {
          if (escaped) { escaped = false; continue; }
          if (ch === '\\') { escaped = true; continue; }
          if ((state === 'string' && ch === '"') || (state === 'char' && ch === "'")) state = 'code';
          continue;
        }
        if (ch === '/' && next === '/') { state = 'line'; break; }
        if (ch === '/' && next === '*') { state = 'block'; ci++; continue; }
        if (ch === '"') { state = 'string'; continue; }
        if (ch === "'") { state = 'char'; continue; }
        if (ch === '(' || ch === '[' || ch === '{') stack.push({ char: ch, line: li + 1, col: ci + 1 });
        else if (ch === ')' || ch === ']' || ch === '}') {
          const top = stack[stack.length - 1];
          if (!top || top.char !== pairs[ch]) {
            issues.push({ line: li + 1, col: ci + 1, kind: 'error', message: `Unmatched '${ch}'.` });
          } else stack.pop();
        }
      }
      if (state === 'line') state = 'code';
      if (state === 'string' || state === 'char') {
        issues.push({ line: li + 1, col: Math.max(1, line.length), kind: 'error', message: `Unterminated ${state === 'string' ? 'string' : 'character'} literal.` });
        state = 'code';
        escaped = false;
      }
    }
    for (const open of stack.slice(-10)) {
      issues.push({ line: open.line, col: open.col, kind: 'error', message: `Unclosed '${open.char}'.` });
    }

    // Duplicate top-level function definitions.
    const fnDefs = new Map<string, number>();
    lines.forEach((line, idx) => {
      const m = /^\s*(?:void|int|long|float|double|bool|char|byte|String|unsigned\s+\w+)\s+([A-Za-z_]\w*)\s*\([^;]*$/.exec(line);
      if (!m) return;
      const name = m[1];
      if (name === undefined) return;
      if (name === 'if' || name === 'for' || name === 'while' || name === 'switch') return;
      if (fnDefs.has(name)) {
        issues.push({ line: idx + 1, col: Math.max(1, line.indexOf(name) + 1), kind: 'warn', message: `Duplicate function "${name}".` });
      } else fnDefs.set(name, idx + 1);
    });

    // Serial output before Serial.begin.
    const bodyText = lines.join('\n');
    if (/Serial\s*\.\s*(?:print|println|write)\s*\(/.test(bodyText) && !/Serial\s*\.\s*begin\s*\(/.test(bodyText)) {
      const idx = lines.findIndex((l) => /Serial\s*\.\s*(?:print|println|write)\s*\(/.test(l));
      const col = idx >= 0 ? Math.max(1, (lines[idx] ?? '').indexOf('Serial') + 1) : 1;
      issues.push({ line: idx + 1, col, kind: 'warn', message: 'Serial output used but Serial.begin() is never called.' });
    }

    // Long lines that most MCU toolchains will wrap poorly.
    lines.forEach((line, idx) => {
      if (line.length > 240) issues.push({ line: idx + 1, col: 241, kind: 'warn', message: `Line is ${line.length} characters long.` });
    });
  } catch {
    return [];
  }
  return issues.slice(0, 200);
}

/** Apply a lint fix only when the guarded fixer produces a sane result. */
export function applyLintFixGuarded(code: string, iss: LintIssue): FixResult | null {
  const result = computeLintFix(code, iss);
  if (!result) return null;
  if (typeof result.code !== 'string' || result.code.length > code.length * 2 + 1024) return null;
  return result;
}
