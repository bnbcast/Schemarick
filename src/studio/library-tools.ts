import { reportCaughtError } from './error-reporting.ts';
/* Library index, unused-#include detector & PlatformIO / Arduino IDE / CMake exporters (strict TypeScript, zero deps). */

type BoardArch = 'avr' | 'esp32' | 'rp2040';
type BusProtocol = 'I2C' | 'SPI' | 'UART' | '1-Wire' | 'BLE' | 'GPIO';

interface LibraryEntry {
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

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Detect `#include <Header.h>` directives whose primary symbol never appears in the sketch body. */
export function findUnusedIncludes(source: string): string[] {
  const unused: string[] = [];
  const incRe = /#\s*include\s*<([^>]+)>/g;
  let m: RegExpExecArray | null;
  const body = source.replace(/#\s*include\s*<[^>]+>/g, '');
  while ((m = incRe.exec(source)) !== null) {
    const header = m[1];
    if (header === undefined) continue;
    const meta = BUILTIN_LIBRARY_INDEX.find((l) => l.header === header);
    const tokens = meta ? meta.hintTokens : [header.replace(/\.h$/i, '')];
    if (!tokens.some((tok) => tok.length > 0 && new RegExp(`\\b${escapeRegExp(tok)}\\b`).test(body))) unused.push(header);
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
  const cleanLine = (v: string, fallback: string) => String(v || '').replace(/[\r\n\[\]]/g, '').trim() || fallback;
  const ini = [
    `[env:${cleanLine(env.name, 'uno')}]`,
    `platform = ${cleanLine(env.platform, 'atmelavr')}`,
    `board = ${cleanLine(env.board, 'uno')}`,
    `framework = ${cleanLine(env.framework || 'arduino', 'arduino')}`,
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
    try { localStorage.setItem(FAV_LIB_KEY, JSON.stringify(next)); } catch (caught) { reportCaughtError('studio-library-tools', caught); /* ignore */ }
    return next;
  }
};

/* ---------------------------------------------------------------------------
 * Dependency resolution with version conflicts & circular includes (0627).
 * ------------------------------------------------------------------------- */

export interface Semver {
  major: number;
  minor: number;
  patch: number;
}

/** Parse `1.2.3` / `v1.2.3-beta` into numeric components (null when invalid). */
export function parseSemver(version: string): Semver | null {
  const m = /^\s*v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?\s*$/.exec(String(version ?? ''));
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return String(a).localeCompare(String(b));
  return pa.major - pb.major || pa.minor - pb.minor || pa.patch - pb.patch;
}

/** True when `version` satisfies a single range (`^`, `~`, `>=`, wildcards, exact). */
export function versionSatisfies(version: string, range: string): boolean {
  const v = parseSemver(version);
  const r = String(range ?? '').trim();
  if (!r || r === '*' || r.toLowerCase() === 'latest') return true;
  if (!v) return false;
  const cmp = (a: Semver, b: Semver) => a.major - b.major || a.minor - b.minor || a.patch - b.patch;
  if (r.startsWith('^')) {
    const base = parseSemver(r.slice(1));
    if (!base) return false;
    const upper: Semver = base.major > 0 ? { major: base.major + 1, minor: 0, patch: 0 } : { major: 0, minor: base.minor + 1, patch: 0 };
    return cmp(v, base) >= 0 && cmp(v, upper) < 0;
  }
  if (r.startsWith('~')) {
    const base = parseSemver(r.slice(1));
    if (!base) return false;
    return cmp(v, base) >= 0 && cmp(v, { major: base.major, minor: base.minor + 1, patch: 0 }) < 0;
  }
  const op = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(r);
  if (!op) return false;
  const targetText = op[2];
  if (targetText === undefined) return false;
  const target = parseSemver(targetText);
  if (!target) return false;
  const c = cmp(v, target);
  switch (op[1]) {
    case '>=': return c >= 0;
    case '<=': return c <= 0;
    case '>': return c > 0;
    case '<': return c < 0;
    default: return c === 0;
  }
}

export interface LibraryRequirement {
  library: string;
  version: string;
  source?: string;
}

export interface LibraryResolution {
  order: string[];
  cycles: string[][];
  conflicts: Array<{ library: string; requests: Array<{ source: string; version: string }>; resolved: string | null }>;
  missing: string[];
  satisfied: boolean;
}

/** Resolve transitive library deps, detecting version conflicts and circular includes. */
export function resolveLibraryGraph(
  rootLibs: string[],
  graph: Record<string, string[]>,
  requirements: LibraryRequirement[] = []
): LibraryResolution {
  const order: string[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seenCycles = new Set<string>();
  const allNodes = new Set<string>();
  const missing = new Set<string>();

  const visit = (name: string) => {
    const node = String(name ?? '').trim();
    if (!node) return;
    allNodes.add(node);
    if (visiting.has(node)) {
      const start = stack.indexOf(node);
      const cycle = [...stack.slice(start), node];
      const key = Array.from(new Set(cycle)).sort().join('>');
      if (!seenCycles.has(key)) { seenCycles.add(key); cycles.push(cycle); }
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    stack.push(node);
    const deps = Array.isArray(graph[node]) ? graph[node] : [];
    for (const dep of deps) {
      const d = String(dep ?? '').trim();
      if (!d) continue;
      if (!(d in graph) && !rootLibs.includes(d)) missing.add(d);
      visit(d);
    }
    stack.pop();
    visiting.delete(node);
    visited.add(node);
    order.push(node);
  };
  for (const root of rootLibs) visit(root);

  const byLibrary = new Map<string, Array<{ source: string; version: string }>>();
  for (const req of requirements) {
    const lib = String(req.library ?? '').trim();
    if (!allNodes.has(lib) && !rootLibs.includes(lib)) continue;
    const list = byLibrary.get(lib) ?? [];
    list.push({ source: String(req.source ?? 'project'), version: String(req.version ?? '*').trim() });
    byLibrary.set(lib, list);
  }
  const conflicts: LibraryResolution['conflicts'] = [];
  for (const [library, requests] of byLibrary) {
    const distinct = Array.from(new Set(requests.map((r) => r.version)));
    if (distinct.length <= 1) continue;
    const candidates = distinct
      .map((r) => ({ range: r, base: parseSemver(r.replace(/^[\^~=<>]+/, '')) }))
      .filter((c): c is { range: string; base: Semver } => c.base !== null)
      .sort((a, b) => b.base.major - a.base.major || b.base.minor - a.base.minor || b.base.patch - a.base.patch);
    let resolved: string | null = null;
    for (const candidate of candidates) {
      const version = `${candidate.base.major}.${candidate.base.minor}.${candidate.base.patch}`;
      if (distinct.every((range) => versionSatisfies(version, range))) { resolved = version; break; }
    }
    conflicts.push({ library, requests, resolved });
  }
  return { order, cycles, conflicts, missing: Array.from(missing).sort(), satisfied: cycles.length === 0 && conflicts.every((c) => c.resolved !== null) && missing.size === 0 };
}

/* ---------------------------------------------------------------------------
 * PlatformIO import/export (0647).
 * ------------------------------------------------------------------------- */

export interface PlatformIoEnv {
  name: string;
  platform: string | null;
  board: string | null;
  framework: string | null;
  libDeps: string[];
  buildFlags: string[];
  monitorSpeed: number | null;
  uploadSpeed: number | null;
  extra: Record<string, string[]>;
}

const PLATFORMIO_KNOWN_KEYS = new Set(['platform', 'board', 'framework', 'lib_deps', 'build_flags', 'monitor_speed', 'upload_speed', 'lib_ldf_mode', 'board_build.mcu', 'board_build.f_cpu', 'board_build.flash_mode', 'board_upload.flash_size']);

function sanitizeIniValue(value: string): string {
  return String(value ?? '').replace(/[\r\n\[\];]/g, ' ').trim();
}

/** Parse a `platformio.ini` into environments with multi-line `lib_deps`/`build_flags`. */
export function parsePlatformIoIni(text: string): { global: Record<string, string[]>; envs: PlatformIoEnv[]; warnings: string[] } {
  const global: Record<string, string[]> = {};
  const envs: PlatformIoEnv[] = [];
  const warnings: string[] = [];
  let current: { section: string; env: PlatformIoEnv | null; lastKey: string | null } = { section: 'global', env: null, lastKey: null };
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.replace(/\r$/, '');
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) continue;
    const section = /^\[(.+)\]$/.exec(trimmed);
    if (section) {
      const rawName = section[1];
      if (rawName === undefined) continue;
      const name = rawName.trim();
      current = { section: name, env: null, lastKey: null };
      if (name.startsWith('env:')) {
        const envName = name.slice(4).trim();
        if (envs.some((e) => e.name === envName)) warnings.push(`Duplicate environment "${envName}".`);
        current.env = { name: envName, platform: null, board: null, framework: null, libDeps: [], buildFlags: [], monitorSpeed: null, uploadSpeed: null, extra: {} };
        envs.push(current.env);
      }
      continue;
    }
    const isContinuation = /^\s+/.test(line) && current.lastKey !== null;
    if (isContinuation && current.lastKey) {
      const target = current.env ? current.env : null;
      if (current.lastKey === 'lib_deps' && target) target.libDeps.push(sanitizeIniValue(trimmed));
      else if (current.lastKey === 'build_flags' && target) target.buildFlags.push(...sanitizeIniValue(trimmed).split(/\s+/).filter(Boolean));
      else if (target) (target.extra[current.lastKey] ??= []).push(sanitizeIniValue(trimmed));
      else (global[current.lastKey] ??= []).push(sanitizeIniValue(trimmed));
      continue;
    }
    const kv = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(trimmed);
    if (!kv) {
      warnings.push(`Ignored malformed line: ${trimmed.slice(0, 80)}`);
      continue;
    }
    const key = kv[1];
    const rawValue = kv[2];
    if (key === undefined || rawValue === undefined) continue;
    const value = rawValue.trim();
    current.lastKey = key;
    if (!PLATFORMIO_KNOWN_KEYS.has(key)) warnings.push(`Unknown key "${key}" preserved as extra metadata.`);
    const env = current.env;
    const values = value.split(/\s+/).filter(Boolean);
    if (key === 'lib_deps') {
      const target = value ? [sanitizeIniValue(value)] : [];
      if (env) env.libDeps.push(...target); else (global.lib_deps ??= []).push(...target);
    } else if (key === 'build_flags') {
      if (env) env.buildFlags.push(...values); else (global.build_flags ??= []).push(...values);
    } else if (key === 'monitor_speed' || key === 'upload_speed') {
      const n = Number(value);
      if (env && Number.isFinite(n) && n > 0) { if (key === 'monitor_speed') env.monitorSpeed = n; else env.uploadSpeed = n; }
      else if (env) warnings.push(`${key} "${value}" is not a valid number.`);
    } else if (env && key === 'platform') {
      env.platform = sanitizeIniValue(value) || null;
    } else if (env && key === 'board') {
      env.board = sanitizeIniValue(value) || null;
    } else if (env && key === 'framework') {
      env.framework = sanitizeIniValue(value) || null;
    } else if (env) {
      (env.extra[key] ??= []).push(sanitizeIniValue(value));
    } else {
      (global[key] ??= []).push(sanitizeIniValue(value));
    }
  }
  return { global, envs, warnings };
}

/** Import `platformio.ini` metadata into the first environment + normalized config text. */
export function importPlatformIoIni(text: string): { env: PlatformIoEnv | null; configText: string; warnings: string[] } {
  const parsed = parsePlatformIoIni(text);
  const env = parsed.envs[0] ?? null;
  return { env, configText: env ? exportPlatformIoIni({ ...env, libDeps: env.libDeps.slice(), buildFlags: env.buildFlags.slice() }) : '', warnings: parsed.warnings };
}

/** Export a single PlatformIO environment as normalized `platformio.ini` text. */
export function exportPlatformIoIni(env: Partial<PlatformIoEnv> & { name?: string }): string {
  const name = sanitizeIniValue(env.name || 'uno') || 'uno';
  const lines = [`[env:${name}]`];
  const push = (key: string, value: string | null | undefined) => { const v = sanitizeIniValue(value ?? ''); if (v) lines.push(`${key} = ${v}`); };
  push('platform', env.platform);
  push('board', env.board);
  push('framework', env.framework ?? 'arduino');
  if (env.monitorSpeed) push('monitor_speed', String(env.monitorSpeed));
  if (env.uploadSpeed) push('upload_speed', String(env.uploadSpeed));
  if (env.buildFlags && env.buildFlags.length) {
    lines.push('build_flags =');
    for (const flag of env.buildFlags) lines.push(`  ${sanitizeIniValue(flag)}`);
  }
  if (env.libDeps && env.libDeps.length) {
    lines.push('lib_deps =');
    for (const dep of env.libDeps) lines.push(`  ${sanitizeIniValue(dep)}`);
  }
  for (const [key, values] of Object.entries(env.extra ?? {})) {
    if (PLATFORMIO_KNOWN_KEYS.has(key)) continue;
    for (const value of values) push(key, value);
  }
  return lines.join('\n') + '\n';
}

/** Extract a simple pin-to-library ownership map from common Arduino `.attach(pin)` / `pinMode` patterns. */
export function buildPinOwnershipMatrix(source: string): Record<string, string[]> {
  const matrix: Record<string, string[]> = {};
  const add = (pin: string, owner: string) => {
    if (!matrix[pin]) matrix[pin] = [];
    if (!matrix[pin].includes(owner)) matrix[pin].push(owner);
  };
  const servoRe = /\b([A-Za-z_]\w*)\s*\.\s*attach\s*\(\s*(\w+)\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = servoRe.exec(source)) !== null) {
    const owner = m[1];
    const pin = m[2];
    if (owner !== undefined && pin !== undefined) add(pin, `Servo:${owner}`);
  }
  const pmRe = /\bpinMode\s*\(\s*(\w+)\s*,/g;
  while ((m = pmRe.exec(source)) !== null) {
    const pin = m[1];
    if (pin !== undefined) add(pin, 'GPIO');
  }
  const awRe = /\banalogWrite\s*\(\s*(\w+)\s*,/g;
  while ((m = awRe.exec(source)) !== null) {
    const pin = m[1];
    if (pin !== undefined) add(pin, 'PWM');
  }
  return matrix;
}
