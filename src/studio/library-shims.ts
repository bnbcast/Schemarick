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
    const eqName = eq?.[1];
    const eqVersion = eq?.[2];
    if (eqName !== undefined && eqVersion !== undefined && eqName !== 'platform' && eqName !== 'board' && eqName !== 'framework') {
      deps.push({ name: eqName, version: eqVersion.trim() });
      continue;
    }
    const at = /^([A-Za-z0-9_/-]+)@([0-9.^~>=<]+)$/.exec(line);
    const atName = at?.[1];
    const atVersion = at?.[2];
    if (atName !== undefined && atVersion !== undefined) deps.push({ name: atName, version: atVersion });
  }
  return deps;
}

/** Lightweight `RunningAverage` sliding-window filter shim. */
export class RunningAverage {
  private buf: number[] = [];
  private readonly windowSize: number;

  constructor(windowSize = 8) {
    this.windowSize = windowSize;
  }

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
  private readonly intervalMs: number;

  constructor(intervalMs = 20) {
    this.intervalMs = intervalMs;
  }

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

/* ---------------------------------------------------------------------------
 * Shim support matrix + compile warnings for unsupported peripherals (0626).
 * ------------------------------------------------------------------------- */

export type ShimSupportLevel = 'full' | 'partial' | 'simulated-only' | 'unsupported';

export interface ShimSupportEntry {
  library: string;
  header: string;
  level: ShimSupportLevel;
  /** Hardware peripherals touched by the shim (or absent from it). */
  peripherals: string[];
  notes: string;
}

export const SHIM_SUPPORT_MATRIX: ReadonlyArray<ShimSupportEntry> = Object.freeze([
  { library: 'Wire', header: 'Wire.h', level: 'simulated-only', peripherals: ['I2C'], notes: 'I2C is simulated; no real bus timing, clock stretching is modeled by the decoder only.' },
  { library: 'SPI', header: 'SPI.h', level: 'simulated-only', peripherals: ['SPI'], notes: 'SPI transactions are simulated; DMA and interrupts are not modeled.' },
  { library: 'Servo', header: 'Servo.h', level: 'simulated-only', peripherals: ['Timer1 PWM'], notes: 'On Uno/Nano the Servo library disables analogWrite() on pins 9 and 10.' },
  { library: 'EEPROM', header: 'EEPROM.h', level: 'simulated-only', peripherals: ['EEPROM'], notes: 'Backed by VirtualEeprom; wear levelling and write endurance are not modeled.' },
  { library: 'SoftwareSerial', header: 'SoftwareSerial.h', level: 'partial', peripherals: ['GPIO UART'], notes: 'AVR-focused shim; only RX/TX at low baud is realistic.' },
  { library: 'LiquidCrystal_I2C', header: 'LiquidCrystal_I2C.h', level: 'simulated-only', peripherals: ['I2C', 'HD44780'], notes: 'Text output only; timing-sensitive init sequences are simplified.' },
  { library: 'Adafruit_SSD1306', header: 'Adafruit_SSD1306.h', level: 'simulated-only', peripherals: ['I2C', 'SPI'], notes: 'Framebuffer drawing is recorded; hardware DMA and page timing are not modeled.' },
  { library: 'Stepper', header: 'Stepper.h', level: 'simulated-only', peripherals: ['GPIO'], notes: 'Step timing is modeled without real coil current.' },
  { library: 'ArduinoJson', header: 'ArduinoJson.h', level: 'partial', peripherals: [], notes: 'Subset of the v6/v7 API; custom allocators are not supported.' },
  { library: 'DallasTemperature', header: 'OneWire.h', level: 'partial', peripherals: ['1-Wire'], notes: 'Fixed temperature shim; no device discovery or CRC on the wire.' },
  { library: 'PubSubClient', header: 'PubSubClient.h', level: 'partial', peripherals: ['TCP'], notes: 'publish() records messages; real TCP/TLS sockets are absent by design.' },
  { library: 'Adafruit_GFX', header: 'Adafruit_GFX.h', level: 'partial', peripherals: ['Display'], notes: 'Only pixel/line/rect primitives are recorded.' },
  { library: 'TaskScheduler', header: 'TaskScheduler.h', level: 'partial', peripherals: [], notes: 'Interval-based cooperative runner only.' },
  { library: 'NewPing', header: 'NewPing.h', level: 'partial', peripherals: ['Ultrasonic'], notes: 'Distance-to-echo conversion only; no interrupt timing.' },
  { library: 'Adafruit_DotStar', header: 'Adafruit_DotStar.h', level: 'simulated-only', peripherals: ['SPI'], notes: 'Pixel buffer only; no real LED protocol timing.' },
  { library: 'TinyGPS++', header: 'TinyGPS++.h', level: 'partial', peripherals: ['UART'], notes: 'Distance math only; NMEA parsing is not modeled.' },
  { library: 'IRremote', header: 'IRremote.h', level: 'partial', peripherals: ['IR'], notes: 'NEC send/decode queue only.' },
  { library: 'Preferences', header: 'Preferences.h', level: 'simulated-only', peripherals: ['NVS'], notes: 'In-memory key/value store; no flash wear or power-loss persistence.' },
  { library: 'Adafruit_ADS1X15', header: 'Adafruit_ADS1X15.h', level: 'partial', peripherals: ['I2C', 'ADC'], notes: 'Voltage-to-raw conversion only.' },
  { library: 'Bounce2', header: 'Bounce2.h', level: 'partial', peripherals: ['GPIO'], notes: 'Debounce state machine only; no pin reads.' }
]);

/** Look up the support entry for an `#include` header. */
export function shimSupportForHeader(header: string): ShimSupportEntry | null {
  const h = String(header ?? '').trim().toLowerCase();
  return SHIM_SUPPORT_MATRIX.find((e) => e.header.toLowerCase() === h) ?? null;
}

/** Compile-time style warnings for every shimmed/unsupported `#include`. */
export function shimCompileWarnings(headers: string[]): Array<{ severity: 'warning' | 'info'; header: string; message: string }> {
  const out: Array<{ severity: 'warning' | 'info'; header: string; message: string }> = [];
  for (const raw of headers ?? []) {
    const header = String(raw ?? '').trim();
    if (!header) continue;
    const entry = shimSupportForHeader(header);
    if (!entry) {
      out.push({ severity: 'info', header, message: `No Schemarick shim for <${header}>; the real library (if installed) is used.` });
      continue;
    }
    if (entry.level !== 'full') {
      out.push({ severity: 'warning', header, message: `${entry.library} is ${entry.level}: ${entry.notes}` });
    }
  }
  return out;
}

/** Extract include headers from sketch source for shim warnings. */
export function includesToShimWarnings(source: string): Array<{ severity: 'warning' | 'info'; header: string; message: string }> {
  const headers: string[] = [];
  const re = /#\s*include\s*[<"]([^>"]+)[>"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(String(source ?? ''))) !== null) {
    const header = m[1];
    if (header !== undefined) headers.push(header);
  }
  return shimCompileWarnings(headers);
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
