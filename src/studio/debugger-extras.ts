/* Null guards, heap fragmentation, line profiler, C++ struct/enum parsers, PROGMEM & EEPROM (strict TS, zero deps). */

/** Guard against null/undefined dereference with a friendly debugging message. */
export function guardNullDeref<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Null dereference on "${label}". Check initialization before use.`);
  }
  return value;
}

/** Estimate heap fragmentation ratio (`0..1`) from a list of free memory block sizes. */
export function estimateHeapFragmentation(freeBlockSizes: number[]): { totalFree: number; largestFree: number; fragmentationRatio: number } {
  const valid = freeBlockSizes.filter((b) => b > 0);
  const totalFree = valid.reduce((a, b) => a + b, 0);
  const largestFree = valid.length > 0 ? Math.max(...valid) : 0;
  const fragmentationRatio = totalFree > 0 ? Math.round((1 - largestFree / totalFree) * 1000) / 1000 : 0;
  return { totalFree, largestFree, fragmentationRatio };
}

/** Lightweight per-line execution time profiler identifying hotspot lines. */
export class LineProfiler {
  private totals = new Map<number, number>();

  record(line: number, elapsedMs: number): void {
    this.totals.set(line, (this.totals.get(line) ?? 0) + Math.max(0, elapsedMs));
  }

  hotspots(limit = 5): Array<{ line: number; totalMs: number }> {
    return Array.from(this.totals.entries())
      .map(([line, totalMs]) => ({ line, totalMs: Math.round(totalMs * 1000) / 1000 }))
      .sort((a, b) => b.totalMs - a.totalMs)
      .slice(0, limit);
  }

  reset(): void {
    this.totals.clear();
  }
}

interface CompilerWarningConfig {
  wall: boolean;
  wextra: boolean;
  werror: boolean;
}

export const STRICT_WARNING_PRESETS: Record<'default' | 'strict' | 'pedantic', CompilerWarningConfig> = {
  default: { wall: false, wextra: false, werror: false },
  strict: { wall: true, wextra: true, werror: false },
  pedantic: { wall: true, wextra: true, werror: true }
};

/** Extract declared C++ `struct` and `class` names from sketch source. */
export function extractCppStructs(code: string): string[] {
  const names: string[] = [];
  const re = /\b(?:struct|class)\s+([A-Za-z_]\w*)\s*(?:[:{])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const name = m[1];
    if (name !== undefined) names.push(name);
  }
  return names;
}

/** Extract declared C++ `enum` and `enum class` names from sketch source. */
export function extractCppEnums(code: string): string[] {
  const names: string[] = [];
  const re = /\benum(?:\s+class)?\s+([A-Za-z_]\w*)\s*[{:]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const name = m[1];
    if (name !== undefined) names.push(name);
  }
  return names;
}

/** Return standard byte size of common C++ primitives on 8-bit AVR vs 32-bit ARM/ESP32. */
export function sizeofPrimitiveBytes(typeName: string, arch: 'avr' | '32bit' = 'avr'): number | null {
  const t = typeName.trim();
  if (t === 'bool' || t === 'char' || t === 'uint8_t' || t === 'int8_t' || t === 'byte') return 1;
  if (t === 'int16_t' || t === 'uint16_t' || t === 'short') return 2;
  if (t === 'int' || t === 'unsigned int') return arch === 'avr' ? 2 : 4;
  if (t === 'long' || t === 'unsigned long' || t === 'int32_t' || t === 'uint32_t' || t === 'float') return 4;
  if (t === 'double') return arch === 'avr' ? 4 : 8;
  if (t === 'int64_t' || t === 'uint64_t' || t === 'long long') return 8;
  return null;
}

/** Estimate SRAM bytes saved by wrapping string literals in Arduino `F("...")` macro. */
export function estimateProgmemSavings(code: string): { fStringCount: number; sramSavedBytes: number } {
  const re = /\bF\s*\(\s*"([^"]*)"\s*\)/g;
  let count = 0;
  let bytes = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    count++;
    bytes += (m[1] ?? '').length + 1;
  }
  return { fStringCount: count, sramSavedBytes: bytes };
}

/** Virtual byte-addressable EEPROM simulator with hex dump export and JSON persistence. */
export class VirtualEeprom {
  private data: Uint8Array;

  constructor(sizeBytes = 1024) {
    this.data = new Uint8Array(Math.max(1, sizeBytes)).fill(0xff);
  }

  read(addr: number): number {
    return this.data[addr] ?? 0xff;
  }

  write(addr: number, val: number): void {
    if (addr >= 0 && addr < this.data.length) this.data[addr] = val & 0xff;
  }

  hexDump(start = 0, length = 32): string {
    const end = Math.min(this.data.length, start + length);
    const bytes: string[] = [];
    for (let i = start; i < end; i++) bytes.push((this.data[i] ?? 0).toString(16).toUpperCase().padStart(2, '0'));
    return bytes.join(' ');
  }

  toJson(): string {
    return JSON.stringify(Array.from(this.data));
  }
}

/** Detect conflicting requested semantic versions for the same library name. */
export function detectLibraryVersionConflicts(
  reqs: Array<{ source: string; library: string; version: string }>
): Array<{ library: string; versions: string[]; sources: string[] }> {
  const map = new Map<string, { versions: Set<string>; sources: Set<string> }>();
  for (const r of reqs) {
    let entry = map.get(r.library);
    if (!entry) {
      entry = { versions: new Set(), sources: new Set() };
      map.set(r.library, entry);
    }
    entry.versions.add(r.version);
    entry.sources.add(r.source);
  }
  return Array.from(map.entries())
    .filter(([, v]) => v.versions.size > 1)
    .map(([library, v]) => ({ library, versions: Array.from(v.versions), sources: Array.from(v.sources) }));
}
