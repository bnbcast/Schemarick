/* Library dependency resolver, manifest parser, SPDX check & lightweight runtime shims (strict TS, zero deps). */

/** Track installed libraries pinned to explicit semantic version strings. */
export class PinnedLibraryStore {
  private installed = new Map<string, string>();

  install(name: string, version: string): void {
    this.installed.set(name.trim(), version.trim());
  }

  uninstall(name: string): boolean {
    return this.installed.delete(name.trim());
  }

  versionOf(name: string): string | null {
    return this.installed.get(name.trim()) ?? null;
  }

  list(): Array<{ name: string; version: string }> {
    return Array.from(this.installed.entries()).map(([name, version]) => ({ name, version }));
  }

  reset(defaults: Record<string, string> = {}): void {
    this.installed.clear();
    for (const [k, v] of Object.entries(defaults)) this.installed.set(k, v);
  }
}

/** Resolve transitive library dependencies in install order (cycle-safe DFS). */
export function resolveLibraryDependencies(
  rootLibs: string[],
  graph: Record<string, string[]>
): string[] {
  const ordered: string[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const visit = (name: string) => {
    if (visited.has(name) || visiting.has(name)) return;
    visiting.add(name);
    for (const dep of graph[name] ?? []) visit(dep);
    visiting.delete(name);
    visited.add(name);
    ordered.push(name);
  };
  for (const r of rootLibs) visit(r);
  return ordered;
}

/** Parse `lib_deps` or `[dependencies]` entries from a `schemarick.toml` / `platformio.ini` snippet. */
export function parseLibraryManifest(text: string): Array<{ name: string; version: string }> {
  const deps: Array<{ name: string; version: string }> = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';') || line.startsWith('[')) continue;
    const eq = /^([A-Za-z0-9_/-]+)\s*=\s*"?([^"]+)"?$/.exec(line);
    if (eq && eq[1] !== 'platform' && eq[1] !== 'board' && eq[1] !== 'framework') {
      deps.push({ name: eq[1], version: eq[2].trim() });
      continue;
    }
    const at = /^([A-Za-z0-9_/-]+)@([0-9.^~>=<]+)$/.exec(line);
    if (at) deps.push({ name: at[1], version: at[2] });
  }
  return deps;
}

/** Lightweight `RunningAverage` sliding-window filter shim. */
export class RunningAverage {
  private buf: number[] = [];

  constructor(private readonly windowSize = 8) {}

  add(val: number): number {
    this.buf.push(val);
    if (this.buf.length > Math.max(1, this.windowSize)) this.buf.shift();
    return this.average();
  }

  average(): number {
    if (this.buf.length === 0) return 0;
    return this.buf.reduce((a, b) => a + b, 0) / this.buf.length;
  }

  clear(): void {
    this.buf = [];
  }
}

/** Lightweight `Bounce2` / `OneButton`-style debounced button edge tracker. */
export class DebounceButtonShim {
  private stable = false;
  private fellFlag = false;
  private roseFlag = false;
  private lastChangeMs = 0;

  constructor(private readonly intervalMs = 20) {}

  update(rawPressed: boolean, nowMs: number): void {
    this.fellFlag = false;
    this.roseFlag = false;
    if (rawPressed !== this.stable && nowMs - this.lastChangeMs >= this.intervalMs) {
      this.stable = rawPressed;
      this.lastChangeMs = nowMs;
      if (rawPressed) this.roseFlag = true;
      else this.fellFlag = true;
    }
  }

  read(): boolean { return this.stable; }
  rose(): boolean { return this.roseFlag; }
  fell(): boolean { return this.fellFlag; }
}

const PERMISSIVE_LICENSES = new Set(['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', 'LGPL-2.1', 'Zlib']);

/** Check bundled library SPDX licenses for permissive compatibility. */
export function checkLicenseCompliance(libs: Array<{ name: string; license: string }>): {
  ok: boolean;
  flagged: Array<{ name: string; license: string }>;
} {
  const flagged = libs.filter((l) => !PERMISSIVE_LICENSES.has(l.license));
  return { ok: flagged.length === 0, flagged };
}

/** Scan sketch code for deprecated Arduino/C++ API calls and suggest modern replacements. */
export function flagDeprecatedApis(code: string): Array<{ token: string; replacement: string }> {
  const rules: Array<[RegExp, string, string]> = [
    [/\banalogWriteResolution\s*\(/, 'analogWriteResolution', 'Check board core support (SAMD/RP2040/ESP32)'],
    [/\bSerial\.flush\s*\(\s*\)/, 'Serial.flush()', 'Blocks until TX finishes; avoid inside timing loops'],
    [/\bstrcpy\s*\(/, 'strcpy', 'Prefer strncpy or strlcpy to avoid buffer overflows'],
    [/\bsprintf\s*\(/, 'sprintf', 'Prefer snprintf(buf, sizeof(buf), ...) for safety']
  ];
  return rules.filter(([re]) => re.test(code)).map(([, token, replacement]) => ({ token, replacement }));
}

/** Compare estimated flash and SRAM byte footprint between two libraries. */
export function compareLibraryFootprint(
  a: { name: string; flashBytes: number; sramBytes: number },
  b: { name: string; flashBytes: number; sramBytes: number }
): { flashDelta: number; sramDelta: number; lighter: string } {
  const flashDelta = a.flashBytes - b.flashBytes;
  const sramDelta = a.sramBytes - b.sramBytes;
  const lighter = a.flashBytes + a.sramBytes <= b.flashBytes + b.sramBytes ? a.name : b.name;
  return { flashDelta, sramDelta, lighter };
}

/** Return a minimal Blink starter sketch for Arduino C++, MicroPython, or JavaScript. */
export function getStarterForLanguage(lang: 'cpp' | 'micropython' | 'js'): string {
  if (lang === 'micropython') {
    return `from machine import Pin\nimport time\nled = Pin(2, Pin.OUT)\nwhile True:\n    led.value(1)\n    time.sleep(0.5)\n    led.value(0)\n    time.sleep(0.5)\n`;
  }
  if (lang === 'js') {
    return `let on = false;\nsetInterval(() => {\n  on = !on;\n  digitalWrite(13, on ? 1 : 0);\n}, 500);\n`;
  }
  return `void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(500);\n  digitalWrite(13, LOW);\n  delay(500);\n}\n`;
}
