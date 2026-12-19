/* Library index, unused-#include detector & PlatformIO / Arduino IDE / CMake exporters (strict TypeScript, zero deps). */

export type BoardArch = 'avr' | 'esp32' | 'rp2040';
export type BusProtocol = 'I2C' | 'SPI' | 'UART' | '1-Wire' | 'BLE' | 'GPIO';

export interface LibraryEntry {
  name: string;
  header: string;
  boards: BoardArch[];
  protocols: BusProtocol[];
  hintTokens: string[];
}

export const BUILTIN_LIBRARY_INDEX: LibraryEntry[] = [
  { name: 'Wire', header: 'Wire.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['I2C'], hintTokens: ['Wire'] },
  { name: 'SPI', header: 'SPI.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['SPI'], hintTokens: ['SPI'] },
  { name: 'Servo', header: 'Servo.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['GPIO'], hintTokens: ['Servo'] },
  { name: 'EEPROM', header: 'EEPROM.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['GPIO'], hintTokens: ['EEPROM'] },
  { name: 'SoftwareSerial', header: 'SoftwareSerial.h', boards: ['avr'], protocols: ['UART'], hintTokens: ['SoftwareSerial'] },
  { name: 'LiquidCrystal_I2C', header: 'LiquidCrystal_I2C.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['I2C'], hintTokens: ['LiquidCrystal_I2C'] },
  { name: 'Adafruit_SSD1306', header: 'Adafruit_SSD1306.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['I2C', 'SPI'], hintTokens: ['Adafruit_SSD1306'] },
  { name: 'Stepper', header: 'Stepper.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['GPIO'], hintTokens: ['Stepper'] },
  { name: 'ArduinoJson', header: 'ArduinoJson.h', boards: ['avr', 'esp32', 'rp2040'], protocols: ['UART'], hintTokens: ['JsonDocument', 'StaticJsonDocument'] }
];

/** Filter built-in libraries by board architecture and/or bus protocol. */
export function filterLibraries(opts: { board?: BoardArch; protocol?: BusProtocol } = {}): LibraryEntry[] {
  return BUILTIN_LIBRARY_INDEX.filter((lib) => {
    if (opts.board && !lib.boards.includes(opts.board)) return false;
    if (opts.protocol && !lib.protocols.includes(opts.protocol)) return false;
    return true;
  });
}

/** Detect `#include <Header.h>` directives whose primary symbol never appears in the sketch body. */
export function findUnusedIncludes(source: string): string[] {
  const unused: string[] = [];
  const incRe = /#\s*include\s*<([^>]+)>/g;
  let m: RegExpExecArray | null;
  const body = source.replace(/#\s*include\s*<[^>]+>/g, '');
  while ((m = incRe.exec(source)) !== null) {
    const header = m[1];
    const meta = BUILTIN_LIBRARY_INDEX.find((l) => l.header === header);
    const tokens = meta ? meta.hintTokens : [header.replace(/\.h$/i, '')];
    if (!tokens.some((tok) => new RegExp(`\\b${tok}\\b`).test(body))) unused.push(header);
  }
  return unused;
}

/** Build a ready-to-zip PlatformIO project file map (`platformio.ini` + `src/main.cpp`). */
export function exportPlatformIoFiles(
  sketchCode: string,
  env: { name: string; platform: string; board: string; framework?: string } = {
    name: 'uno',
    platform: 'atmelavr',
    board: 'uno',
    framework: 'arduino'
  }
): Array<{ name: string; content: string }> {
  const ini = [
    `[env:${env.name}]`,
    `platform = ${env.platform}`,
    `board = ${env.board}`,
    `framework = ${env.framework || 'arduino'}`,
    ''
  ].join('\n');
  const cpp = /#include\s*<Arduino\.h>/.test(sketchCode) ? sketchCode : `#include <Arduino.h>\n\n${sketchCode}`;
  return [
    { name: 'platformio.ini', content: ini },
    { name: 'src/main.cpp', content: cpp }
  ];
}

/** Build a ready-to-open Arduino IDE sketch folder layout (`projectName/projectName.ino`). */
export function exportArduinoIdeFiles(projectName: string, sketchCode: string): Array<{ name: string; content: string }> {
  const safe = projectName.replace(/[^A-Za-z0-9_-]/g, '_') || 'schemarick_sketch';
  return [{ name: `${safe}/${safe}.ino`, content: sketchCode }];
}

/** Generate a minimal `CMakeLists.txt` for native/advanced builds. */
export function exportCMakeLists(projectName: string, sources: string[] = ['src/main.cpp']): string {
  const safe = projectName.replace(/[^A-Za-z0-9_]/g, '_') || 'schemarick_app';
  return [
    'cmake_minimum_required(VERSION 3.16)',
    `project(${safe} LANGUAGES CXX)`,
    'set(CMAKE_CXX_STANDARD 17)',
    `add_executable(${safe} ${sources.join(' ')})`,
    ''
  ].join('\n');
}

/** Search built-in library index by name, header, or protocol substring. */
export function searchLibraries(query: string): LibraryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return BUILTIN_LIBRARY_INDEX.slice();
  return BUILTIN_LIBRARY_INDEX.filter((l) =>
    l.name.toLowerCase().includes(q) ||
    l.header.toLowerCase().includes(q) ||
    l.protocols.some((p) => p.toLowerCase().includes(q))
  );
}

/** Suggest a `#include <Header.h>` directive for a known class/global token. */
export function suggestIncludeForToken(token: string): string | null {
  const found = BUILTIN_LIBRARY_INDEX.find((l) => l.hintTokens.includes(token));
  return found ? `#include <${found.header}>` : null;
}

const FAV_LIB_KEY = 'schemarick:favorite-libraries';

/** Persist favorite library names in `localStorage`. */
export const favoriteLibraries = {
  list: (): string[] => {
    try {
      const raw = localStorage.getItem(FAV_LIB_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch { return []; }
  },
  toggle: (name: string): string[] => {
    const cur = favoriteLibraries.list();
    const next = cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name];
    try { localStorage.setItem(FAV_LIB_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  }
};

/** Extract a simple pin-to-library ownership map from common Arduino `.attach(pin)` / `pinMode` patterns. */
export function buildPinOwnershipMatrix(source: string): Record<string, string[]> {
  const matrix: Record<string, string[]> = {};
  const add = (pin: string, owner: string) => {
    if (!matrix[pin]) matrix[pin] = [];
    if (!matrix[pin].includes(owner)) matrix[pin].push(owner);
  };
  const servoRe = /\b([A-Za-z_]\w*)\s*\.\s*attach\s*\(\s*(\w+)\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = servoRe.exec(source)) !== null) add(m[2], `Servo:${m[1]}`);
  const pmRe = /\bpinMode\s*\(\s*(\w+)\s*,/g;
  while ((m = pmRe.exec(source)) !== null) add(m[1], 'GPIO');
  const awRe = /\banalogWrite\s*\(\s*(\w+)\s*,/g;
  while ((m = awRe.exec(source)) !== null) add(m[1], 'PWM');
  return matrix;
}
