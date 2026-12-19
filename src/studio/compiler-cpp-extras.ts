/* C++ template/default/lambda helpers, safe pointers, interrupts, sleep & Processing compat (strict TS, zero deps). */

/** Extract C++ `template<...>` declaration names from sketch source. */
export function extractTemplateNames(code: string): string[] {
  const out: string[] = [];
  const re = /\btemplate\s*<[^>]+>\s*(?:class|struct|[A-Za-z_]\w*)\s+([A-Za-z_]\w*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) out.push(m[1]);
  return out;
}

/** Extract parameter names and default values from a C++ parameter list string. */
export function parseDefaultParams(paramList: string): Array<{ name: string; defaultVal: string | null }> {
  if (!paramList.trim()) return [];
  return paramList.split(',').map((raw) => {
    const [lhs, rhs] = raw.split('=');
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
  constructor(private readonly buffer: T[], public readonly offset = 0) {}

  deref(): T {
    if (this.offset < 0 || this.offset >= this.buffer.length) {
      throw new Error(`Pointer out of bounds at offset ${this.offset} (size ${this.buffer.length}).`);
    }
    return this.buffer[this.offset];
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

/** PWA File Handling API manifest descriptor for `.schemarick` project files. */
export const PWA_FILE_HANDLERS = [
  {
    action: './studio',
    accept: { 'application/json': ['.schemarick', '.schemarick.json'] }
  }
] as const;
