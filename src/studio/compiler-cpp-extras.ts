/* C++ template/default/lambda helpers, safe pointers, interrupts, sleep & Processing compat (strict TS, zero deps). */
import { lineColumnToOffset, offsetToLineColumn } from './compiler-runtime.ts';

/** Extract C++ `template<...>` declaration names from sketch source. */
export function extractTemplateNames(code: string): string[] {
  const out: string[] = [];
  const re = /\btemplate\s*<[^>]+>\s*(?:class|struct|[A-Za-z_]\w*)\s+([A-Za-z_]\w*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const name = m[1];
    if (name !== undefined) out.push(name);
  }
  return out;
}

/** Extract parameter names and default values from a C++ parameter list string. */
export function parseDefaultParams(paramList: string): Array<{ name: string; defaultVal: string | null }> {
  if (!paramList.trim()) return [];
  return paramList.split(',').map((raw) => {
    const [lhs = '', rhs] = raw.split('=');
    const tokens = lhs.trim().split(/\s+/);
    return { name: tokens[tokens.length - 1] ?? '', defaultVal: rhs !== undefined ? rhs.trim() : null };
  });
}

/** Count C++ lambda expressions (`[...](...) {`) present in source code. */
export function countLambdaExpressions(code: string): number {
  return (code.match(/\[[^\]]*\]\s*\([^)]*\)\s*(?:mutable\s*)?(?:->\s*[A-Za-z0-9_:*&<>]+\s*)?\{/g) ?? []).length;
}

/** Bounds-checked virtual pointer wrapper over a typed buffer. */
export class SafePointerBox<T> {
  private readonly buffer: T[];
  public readonly offset: number;

  constructor(buffer: T[], offset = 0) {
    this.buffer = buffer;
    this.offset = offset;
  }

  deref(): T {
    if (this.offset < 0 || this.offset >= this.buffer.length) {
      throw new Error(`Pointer out of bounds at offset ${this.offset} (size ${this.buffer.length}).`);
    }
    const value = this.buffer[this.offset];
    if (value === undefined) {
      throw new Error(`Pointer at offset ${this.offset} holds no value.`);
    }
    return value;
  }

  add(delta: number): SafePointerBox<T> {
    return new SafePointerBox(this.buffer, this.offset + delta);
  }
}

/** Split multi-file project names into header (`.h`/`.hpp`) and source (`.cpp`/`.c`/`.ino`) compilation units. */
export function splitCompilationUnits(filenames: string[]): { headers: string[]; sources: string[] } {
  const headers = filenames.filter((f) => /\.(h|hpp)$/i.test(f));
  const sources = filenames.filter((f) => /\.(c|cpp|cc|ino)$/i.test(f));
  return { headers, sources };
}

/** Simulated microcontroller interrupt controller supporting attach, detach, and priority dispatch. */
export class InterruptControllerSim {
  private handlers = new Map<number, { priority: number; cb: () => void }>();

  attach(pin: number, cb: () => void, priority = 0): void {
    this.handlers.set(pin, { priority, cb });
  }

  detach(pin: number): void {
    this.handlers.delete(pin);
  }

  triggerMany(pins: number[]): number {
    const active = pins
      .map((p) => this.handlers.get(p))
      .filter((h): h is { priority: number; cb: () => void } => Boolean(h))
      .sort((a, b) => b.priority - a.priority);
    for (const h of active) h.cb();
    return active.length;
  }
}

/** Track MCU sleep mode (`ACTIVE`, `IDLE`, `PWR_DOWN`) and wake-on-interrupt transitions. */
export class SleepModeTracker {
  public mode: 'ACTIVE' | 'IDLE' | 'PWR_DOWN' = 'ACTIVE';

  enterSleep(kind: 'IDLE' | 'PWR_DOWN'): void {
    this.mode = kind;
  }

  wakeInterrupt(): boolean {
    if (this.mode === 'ACTIVE') return false;
    this.mode = 'ACTIVE';
    return true;
  }
}

/** Processing Java-style packed ARGB color helper (`color`, `red`, `green`, `blue`). */
export const ProcessingColorCompat = {
  color: (r: number, g: number, b: number, a = 255) => (((a & 0xff) << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0,
  red: (c: number) => (c >>> 16) & 0xff,
  green: (c: number) => (c >>> 8) & 0xff,
  blue: (c: number) => c & 0xff
};

/** Validate that every state-machine edge references declared state node IDs. */
export function validateStateMachineGraph(nodes: string[], edges: Array<{ from: string; to: string }>): boolean {
  const valid = new Set(nodes);
  return edges.every((e) => valid.has(e.from) && valid.has(e.to));
}

export interface CppErrorExcerpt {
  file: string | null;
  line: number;
  column: number;
  endColumn: number;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  message: string;
  /** The exact source line text (without the line terminator). */
  excerpt: string;
  /** Caret marker aligned under the reported column. */
  caret: string;
}

const CPP_ERROR_RE = /^(.+?):(\d+)(?::(\d+))?:\s*(fatal error|error|warning|note|info)\s*:\s*(.*)$/;

/**
 * Map a raw gcc/clang error onto the exact source line/column, returning the
 * excerpt and a caret marker. Columns are clamped to the real line length so
 * stale compiler positions can never point past the edited source (0601).
 */
export function locateCppDiagnostic(rawError: string, source: string): CppErrorExcerpt | null {
  const line = String(rawError || '').replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '').split(/\r?\n/).find((l) => CPP_ERROR_RE.test(l.trim()));
  if (!line) return null;
  const m = CPP_ERROR_RE.exec(line.trim());
  if (!m) return null;
  const [, fileRaw = '', lineRaw = '', colRaw, severityRaw, messageRaw = ''] = m;
  const file = fileRaw.trim();
  const lineNo = Math.max(1, parseInt(lineRaw, 10) || 1);
  const requestedCol = colRaw != null ? Math.max(1, parseInt(colRaw, 10) || 1) : 1;
  const severity = severityRaw === 'warning' ? 'WARNING' : severityRaw === 'note' || severityRaw === 'info' ? 'INFO' : 'ERROR';
  const message = messageRaw.trim();
  const sourceLines = String(source ?? '').split(/\r?\n/);
  const lineText = sourceLines[Math.min(sourceLines.length - 1, lineNo - 1)] ?? '';
  const column = Math.min(Math.max(1, requestedCol), Math.max(1, lineText.length + 1));
  const offset = lineColumnToOffset(source, lineNo, column);
  const resolved = offsetToLineColumn(source, offset);
  const tokenLen = Math.max(1, Math.min(message.split(/\s+/)[0]?.length || 1, Math.max(1, lineText.length - column + 1)));
  const endColumn = column + tokenLen;
  const caret = ' '.repeat(Math.max(0, resolved.visualColumn - 1)) + '^'.repeat(Math.max(1, Math.min(tokenLen, 40)));
  return { file, line: lineNo, column, endColumn, severity, message, excerpt: lineText, caret };
}

/** PWA File Handling API manifest descriptor for `.schemarick` project files. */
export const PWA_FILE_HANDLERS = [
  {
    action: './studio',
    accept: { 'application/json': ['.schemarick', '.schemarick.json'] }
  }
] as const;
