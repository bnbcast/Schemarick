/* Capture & sketch interop: Arduino/PlatformIO sketch import (folder
 * structure + library dependencies), logic-analyzer/oscilloscope capture
 * import (JSON/CSV, timestamp validation) and GTKWave/PulseView-compatible
 * VCD export/parse. Strict TS, zero deps.
 */

import { parseCsvTable } from './interop-data.ts';
import { sanitizeZipEntryName } from './zip.ts';

/* ------------------------------------------------------------------------- *
 * Arduino / PlatformIO sketch import                                        *
 * ------------------------------------------------------------------------- */

export interface SketchInputFile { path: string; content: string }

export interface SketchLibraryDep {
  name: string;
  includes: string[];
  local: boolean;
  source: 'include' | 'platformio' | 'arduino';
}

export interface ArduinoSketchImport {
  root: string;
  mainFile: string | null;
  files: SketchInputFile[];
  inoFiles: string[];
  sourceFiles: string[];
  headerFiles: string[];
  dataFiles: string[];
  libraries: SketchLibraryDep[];
  boards: string[];
  platforms: string[];
  framework: string | null;
  warnings: string[];
  errors: string[];
  totalBytes: number;
}

const CORE_INCLUDES = new Set(['arduino.h', 'avr/io.h', 'avr/pgmspace.h', 'avr/interrupt.h', 'esp32-hal.h', 'pico/stdlib.h', 'wiring.h', 'wprogram.h']);

function parsePlatformioIni(content: string): { boards: string[]; platforms: string[]; frameworks: string[]; libDeps: string[] } {
  const boards: string[] = [];
  const platforms: string[] = [];
  const frameworks: string[] = [];
  const libDeps: string[] = [];
  let inLibDeps = false;
  for (const raw of content.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (/^\[/.test(line)) { inLibDeps = false; continue; }
    const kv = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line);
    if (kv) {
      const key = (kv[1] ?? '').toLowerCase();
      const value = (kv[2] ?? '').trim();
      inLibDeps = key === 'lib_deps';
      if (key === 'board') boards.push(value);
      else if (key === 'platform') platforms.push(value);
      else if (key === 'framework') frameworks.push(value);
      else if (key === 'lib_deps' && value) libDeps.push(...value.split(/[,;]|\s+/).filter(Boolean));
      continue;
    }
    if (inLibDeps && !/^\[/.test(line)) {
      libDeps.push(...line.split(/[,;]/).map((s) => s.trim()).filter(Boolean));
      continue;
    }
  }
  return { boards, platforms, frameworks, libDeps };
}

/**
 * Import an Arduino/PlatformIO sketch folder: sanitizes and preserves the
 * folder structure, finds the main `.ino`, and collects library dependencies
 * from `#include` directives and `platformio.ini`.
 */
export function importArduinoSketch(files: readonly SketchInputFile[], opts?: { maxFiles?: number; maxTotalBytes?: number }): ArduinoSketchImport {
  const maxFiles = opts?.maxFiles ?? 1000;
  const maxTotalBytes = opts?.maxTotalBytes ?? 32 * 1024 * 1024;
  const warnings: string[] = [];
  const errors: string[] = [];
  const clean: SketchInputFile[] = [];
  const seen = new Set<string>();
  let totalBytes = 0;
  for (const file of files.slice(0, maxFiles)) {
    const rawPath = String(file.path ?? '');
    const path = sanitizeZipEntryName(rawPath);
    if (path !== rawPath.replace(/\\/g, '/').replace(/^\.\//, '')) warnings.push(`Path "${rawPath}" was sanitized to "${path}".`);
    if (seen.has(path)) { warnings.push(`Duplicate sketch path "${path}" ignored.`); continue; }
    const content = String(file.content ?? '');
    if (content.includes('\0')) { warnings.push(`Binary file "${path}" skipped.`); continue; }
    totalBytes += content.length;
    if (totalBytes > maxTotalBytes) { errors.push(`Sketch exceeds the ${maxTotalBytes}-byte limit.`); break; }
    seen.add(path);
    clean.push({ path, content });
  }
  if (files.length > maxFiles) errors.push(`Sketch has ${files.length} files, exceeding the ${maxFiles}-file limit.`);
  const folderSegments = new Set(clean.filter((f) => f.path.includes('/')).map((f) => f.path.split('/')[0]));
  const root = folderSegments.size === 1 ? ([...folderSegments][0] ?? '') : '';
  const inoFiles = clean.filter((f) => /\.ino$/i.test(f.path)).map((f) => f.path).sort();
  const sourceFiles = clean.filter((f) => /\.(cpp|c|cc|cxx)$/i.test(f.path)).map((f) => f.path).sort();
  const headerFiles = clean.filter((f) => /\.(h|hpp|hh)$/i.test(f.path)).map((f) => f.path).sort();
  const dataFiles = clean.filter((f) => !/\.(ino|cpp|c|cc|cxx|h|hpp|hh|ini|json|md|txt)$/i.test(f.path)).map((f) => f.path).sort();
  let mainFile: string | null = null;
  if (inoFiles.length) {
    const base = (root ?? '').split('/').pop() ?? '';
    mainFile = inoFiles.find((p) => p.split('/').pop() === `${base}.ino`) ?? inoFiles[0] ?? null;
    if (inoFiles.length > 1) warnings.push(`Sketch has ${inoFiles.length} .ino files; "${mainFile}" chosen as the main file.`);
  } else {
    errors.push('Sketch contains no .ino file.');
  }
  const sketchBasenames = new Map<string, string>();
  for (const f of clean) sketchBasenames.set(f.path.split('/').pop() ?? f.path, f.path);
  const libraries = new Map<string, SketchLibraryDep>();
  const addLibrary = (name: string, include: string, local: boolean, source: SketchLibraryDep['source']): void => {
    const key = name.toLowerCase();
    const existing = libraries.get(key);
    if (existing) {
      if (!existing.includes.includes(include)) existing.includes.push(include);
      existing.local = existing.local || local;
      return;
    }
    libraries.set(key, { name, includes: [include], local, source });
  };
  for (const file of clean) {
    const includeRe = /^\s*#\s*include\s*[<"]([^>"]+)[>"]/gm;
    let m: RegExpExecArray | null;
    while ((m = includeRe.exec(file.content)) !== null) {
      const include = (m[1] ?? '').trim();
      if (!include || CORE_INCLUDES.has(include.toLowerCase())) continue;
      const base = include.split('/').pop() ?? include;
      const local = sketchBasenames.has(base) || clean.some((f) => f.path.endsWith(`/${include}`) || f.path === include);
      const name = include.replace(/\.h(pp)?$/i, '').split('/')[0] ?? '';
      addLibrary(name, include, local, 'include');
    }
  }
  let framework: string | null = null;
  const boards = new Set<string>();
  const platforms = new Set<string>();
  for (const file of clean) {
    if (!/(^|\/)platformio\.ini$/i.test(file.path)) continue;
    const parsed = parsePlatformioIni(file.content);
    parsed.boards.forEach((b) => boards.add(b));
    parsed.platforms.forEach((p) => platforms.add(p));
    parsed.frameworks.forEach((f) => { framework = framework ?? f; });
    for (const dep of parsed.libDeps) addLibrary(dep.replace(/@.*$/, '').split('/').pop() ?? dep, dep, false, 'platformio');
  }
  if (!clean.some((f) => /(^|\/)platformio\.ini$/i.test(f.path))) warnings.push('No platformio.ini found; board/platform information is unavailable.');
  return {
    root,
    mainFile,
    files: clean,
    inoFiles,
    sourceFiles,
    headerFiles,
    dataFiles,
    libraries: [...libraries.values()].sort((a, b) => a.name.localeCompare(b.name)),
    boards: [...boards].sort(),
    platforms: [...platforms].sort(),
    framework,
    warnings,
    errors,
    totalBytes
  };
}

/* ------------------------------------------------------------------------- *
 * Logic analyzer / oscilloscope capture import                              *
 * ------------------------------------------------------------------------- */

export interface CaptureChannel { name: string; index: number; kind: 'digital' | 'analog' | 'unknown' }
export interface CaptureSample { timeSeconds: number; values: number[] }

export type CaptureTimeUnit = 's' | 'ms' | 'us' | 'ns';

export interface CaptureImport {
  ok: boolean;
  format: 'json' | 'csv';
  channels: CaptureChannel[];
  samples: CaptureSample[];
  timeUnit: CaptureTimeUnit;
  durationSeconds: number;
  sampleRateHz: number | null;
  errors: string[];
  warnings: string[];
}

const TIME_UNIT_SECONDS: Readonly<Record<CaptureTimeUnit, number>> = { s: 1, ms: 1e-3, us: 1e-6, ns: 1e-9 };

function timeUnitFromLabel(label: string): CaptureTimeUnit | null {
  const l = label.toLowerCase();
  if (/(^|[^a-z])ns($|[^a-z])|nanosecond/.test(l)) return 'ns';
  if (/(^|[^a-z])us($|[^a-z])|µs|microsecond/.test(l)) return 'us';
  if (/(^|[^a-z])ms($|[^a-z])|millisecond/.test(l)) return 'ms';
  if (/(^|[^a-z])s($|[^a-z])|sec|second/.test(l)) return 's';
  return null;
}

function numericValue(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === '' || s === 'x' || s === 'z' || s === 'nan') return null;
    if (s === 'h' || s === 'high' || s === 'true') return 1;
    if (s === 'l' || s === 'low' || s === 'false') return 0;
    const n = Number.parseFloat(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Import a logic-analyzer or oscilloscope capture from JSON or CSV.
 * Timestamps are validated for finiteness, monotonicity and sane duration.
 */
export function importLogicCapture(text: string, opts?: { maxSamples?: number; sourceName?: string }): CaptureImport {
  const maxSamples = opts?.maxSamples ?? 5_000_000;
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const errors: string[] = [];
  const warnings: string[] = [];
  const base: CaptureImport = { ok: false, format: 'csv', channels: [], samples: [], timeUnit: 's', durationSeconds: 0, sampleRateHz: null, errors, warnings };
  if (!source.trim()) return { ...base, errors: ['Capture input is empty.'] };
  let channelNames: string[] = [];
  let timeUnit: CaptureTimeUnit = 's';
  const rawSamples: Array<{ time: number; values: number[] }> = [];
  const trimmed = source.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    base.format = 'json';
    let parsed: unknown;
    try {
      parsed = JSON.parse(source);
    } catch (error) {
      return { ...base, errors: [`Invalid JSON capture: ${error instanceof Error ? error.message : String(error)}`] };
    }
    const rows: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { samples?: unknown[] }).samples)
        ? ((parsed as { samples: unknown[] }).samples)
        : [];
    const declaredChannels = parsed && typeof parsed === 'object' && Array.isArray((parsed as { channels?: unknown[] }).channels)
      ? ((parsed as { channels: unknown[] }).channels).map((c) => (typeof c === 'string' ? c : c && typeof c === 'object' ? String((c as { name?: unknown }).name ?? '') : ''))
      : [];
    if (!rows.length) return { ...base, errors: ['JSON capture has no samples array.'] };
    const first = rows[0];
    if (Array.isArray(first) && first.every((v) => typeof v === 'string')) {
      channelNames = first.slice(1).map((v) => String(v));
      const timeLabel = String(first[0] ?? 'time');
      timeUnit = timeUnitFromLabel(timeLabel) ?? 's';
      if (!timeUnitFromLabel(timeLabel)) warnings.push(`Time column "${timeLabel}" has no unit suffix; assuming seconds.`);
      for (const row of rows.slice(1)) {
        if (!Array.isArray(row)) continue;
        const time = numericValue(row[0]);
        const values = row.slice(1).map(numericValue);
        if (time === null) { warnings.push('Skipped JSON row with a non-numeric timestamp.'); continue; }
        rawSamples.push({ time, values: values.map((v) => (v === null ? Number.NaN : v)) });
      }
    } else if (first && typeof first === 'object' && !Array.isArray(first)) {
      const keys = Object.keys(first as Record<string, unknown>);
      const timeKey = keys.find((k) => /^(time|t|timestamp|time_(s|ms|us|ns))$/i.test(k)) ?? keys[0] ?? '';
      timeUnit = timeUnitFromLabel(timeKey) ?? 's';
      if (!timeUnitFromLabel(timeKey)) warnings.push(`Time key "${timeKey}" has no unit suffix; assuming seconds.`);
      channelNames = declaredChannels.length ? declaredChannels : keys.filter((k) => k !== timeKey);
      for (const row of rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
        const rec = row as Record<string, unknown>;
        const time = numericValue(rec[timeKey]);
        if (time === null) { warnings.push('Skipped JSON row with a non-numeric timestamp.'); continue; }
        rawSamples.push({ time, values: channelNames.map((name) => numericValue(rec[name]) ?? Number.NaN) });
      }
    } else {
      return { ...base, errors: ['Unsupported JSON capture shape (expected an array of objects or a header row + rows).'] };
    }
  } else {
    base.format = 'csv';
    const table = parseCsvTable(source, { maxRows: maxSamples + 2 });
    errors.push(...table.errors);
    warnings.push(...table.warnings);
    if (table.headers.length < 2) return { ...base, errors: [...errors, 'CSV capture needs a time column and at least one channel.'] };
    const timeIndex = table.headers.findIndex((h) => /time|timestamp|^t$/i.test(h));
    if (timeIndex < 0) return { ...base, errors: [...errors, 'CSV capture has no time/timestamp column.'] };
    const timeHeader = table.headers[timeIndex] ?? '';
    timeUnit = timeUnitFromLabel(timeHeader) ?? 's';
    if (!timeUnitFromLabel(timeHeader)) warnings.push(`Time column "${timeHeader}" has no unit suffix; assuming seconds.`);
    channelNames = table.headers.filter((_, i) => i !== timeIndex);
    const order = table.headers.map((_, i) => i).filter((i) => i !== timeIndex);
    for (const row of table.rows) {
      const time = numericValue(row[timeIndex]);
      if (time === null) { warnings.push('Skipped CSV row with a non-numeric timestamp.'); continue; }
      rawSamples.push({ time, values: order.map((i) => numericValue(row[i]) ?? Number.NaN) });
    }
  }
  const scale = TIME_UNIT_SECONDS[timeUnit];
  const samples: CaptureSample[] = rawSamples.map((row) => ({ timeSeconds: row.time * scale, values: row.values }));
  let lastTime = Number.NEGATIVE_INFINITY;
  let nonFiniteValues = 0;
  let decreasing = 0;
  let duplicates = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    if (sample === undefined) continue;
    if (!Number.isFinite(sample.timeSeconds)) { errors.push(`Sample ${i} has a non-finite timestamp.`); continue; }
    if (sample.timeSeconds < 0) errors.push(`Sample ${i} has a negative timestamp (${sample.timeSeconds}s).`);
    if (sample.timeSeconds < lastTime) decreasing++;
    else if (sample.timeSeconds === lastTime) duplicates++;
    lastTime = Math.max(lastTime, sample.timeSeconds);
    for (const v of sample.values) if (!Number.isFinite(v)) nonFiniteValues++;
  }
  if (decreasing) errors.push(`${decreasing} timestamp(s) go backwards; the capture is not monotonic.`);
  if (duplicates) warnings.push(`${duplicates} duplicate timestamp(s) found.`);
  if (nonFiniteValues) warnings.push(`${nonFiniteValues} non-numeric sample value(s) were kept as NaN.`);
  if (samples.length > maxSamples) { samples.length = maxSamples; warnings.push(`Capture truncated to ${maxSamples} samples.`); }
  const durationSeconds = samples.length ? Math.max(...samples.map((s) => s.timeSeconds)) : 0;
  if (durationSeconds > 24 * 3600) warnings.push(`Capture spans ${(durationSeconds / 3600).toFixed(1)} hours.`);
  if (durationSeconds > 365 * 24 * 3600) errors.push('Capture spans more than a year; timestamps are probably in the wrong unit.');
  const deltas: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const cur = samples[i];
    const prev = samples[i - 1];
    if (cur === undefined || prev === undefined) continue;
    const dt = cur.timeSeconds - prev.timeSeconds;
    if (dt > 0 && Number.isFinite(dt)) deltas.push(dt);
  }
  deltas.sort((a, b) => a - b);
  const medianDt = deltas.length ? (deltas[Math.floor(deltas.length / 2)] ?? 0) : 0;
  const sampleRateHz = medianDt > 0 ? Math.round((1 / medianDt) * 100) / 100 : null;
  const channels: CaptureChannel[] = channelNames.map((name, index) => {
    const values = samples.map((s) => s.values[index] ?? Number.NaN).filter((v) => Number.isFinite(v));
    const kind: CaptureChannel['kind'] = values.length === 0 ? 'unknown' : values.every((v) => v === 0 || v === 1) ? 'digital' : 'analog';
    return { name: name || `ch${index}`, index, kind };
  });
  return { ...base, ok: errors.length === 0 && samples.length > 0, channels, samples, timeUnit, durationSeconds, sampleRateHz, errors, warnings };
}

/* ------------------------------------------------------------------------- *
 * VCD export / parse                                                        *
 * ------------------------------------------------------------------------- */

export const VCD_TIMESCALES = ['1fs', '10fs', '100fs', '1ps', '10ps', '100ps', '1ns', '10ns', '100ns', '1us', '10us', '100us', '1ms', '10ms', '100ms', '1s', '10s', '100s'] as const;
export type VcdTimescale = (typeof VCD_TIMESCALES)[number];

export interface VcdVar { id: string; name: string; width: number; kind?: 'wire' | 'reg' | 'integer' }
export interface VcdChange { time: number; id: string; value: string }

export interface VcdInput {
  timescale?: VcdTimescale;
  vars: VcdVar[];
  changes: VcdChange[];
  date?: string;
  version?: string;
  scope?: string;
}

export interface VcdParseResult {
  timescale: string | null;
  vars: VcdVar[];
  changes: VcdChange[];
  errors: string[];
  warnings: string[];
}

function sanitizeVcdName(name: string): { name: string; changed: boolean } {
  const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, '_').trim();
  const safe = clean.replace(/\s+/g, '_');
  return { name: safe || 'unnamed', changed: safe !== name };
}

/**
 * Export a Value Change Dump readable by GTKWave and PulseView. `time` is an
 * integer tick count in the chosen timescale.
 */
export function exportVcd(input: VcdInput): { vcd: string; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const timescale = input.timescale ?? '1ns';
  if (!VCD_TIMESCALES.includes(timescale)) errors.push(`Invalid VCD timescale "${timescale}".`);
  const vars = new Map<string, VcdVar>();
  for (const v of input.vars) {
    const id = String(v.id ?? '');
    if (!id || /[^\u0021-\u007e]/.test(id)) { errors.push(`VCD identifier "${id}" must be printable ASCII (33-126).`); continue; }
    if (vars.has(id)) { errors.push(`Duplicate VCD identifier "${id}".`); continue; }
    if (!Number.isFinite(v.width) || v.width < 1 || v.width > 1024) { errors.push(`VCD variable "${v.name}" has an invalid width.`); continue; }
    const name = sanitizeVcdName(v.name);
    if (name.changed) warnings.push(`Variable name "${v.name}" normalized to "${name.name}".`);
    vars.set(id, { ...v, id, name: name.name });
  }
  const changes: VcdChange[] = [];
  for (const change of input.changes) {
    const v = vars.get(change.id);
    if (!v) { warnings.push(`Change for unknown VCD identifier "${change.id}" skipped.`); continue; }
    if (!Number.isFinite(change.time) || change.time < 0) { warnings.push(`Change at invalid time ${change.time} skipped.`); continue; }
    if (!Number.isInteger(change.time)) { warnings.push(`Fractional VCD time ${change.time} rounded.`); }
    const value = String(change.value ?? '').toLowerCase();
    if (!/^[01xz]+$/.test(value)) { warnings.push(`Change value "${change.value}" for ${v.name} is not binary; skipped.`); continue; }
    if (value.length > v.width) { warnings.push(`Change value "${value}" is wider than ${v.name} (${v.width} bits); truncated.`); }
    changes.push({ time: Math.round(change.time), id: change.id, value: value.slice(0, v.width) });
  }
  changes.sort((a, b) => a.time - b.time);
  const lines: string[] = [];
  lines.push('$date', `  ${input.date ?? new Date(0).toISOString()}`, '$end');
  lines.push('$version', `  ${input.version ?? 'Schemarick VCD exporter'}`, '$end');
  lines.push('$timescale', `  ${timescale}`, '$end');
  lines.push('$scope module', `  ${input.scope ?? 'logic'}`, '$end');
  for (const v of vars.values()) {
    lines.push(`$var ${v.kind ?? 'wire'} ${v.width} ${v.id} ${v.name} $end`);
  }
  lines.push('$upscope $end', '$enddefinitions $end');
  let currentTime: number | null = null;
  let dumped = false;
  for (const change of changes) {
    if (change.time !== currentTime) {
      if (dumped) lines.push('$end');
      lines.push(`#${change.time}`);
      currentTime = change.time;
      if (!dumped) { lines.push('$dumpvars'); dumped = true; }
    }
    const width = vars.get(change.id)?.width ?? 1;
    if (width <= 1 && change.value.length <= 1) lines.push(`${change.value || 'x'}${change.id}`);
    else lines.push(`b${change.value} ${change.id}`);
  }
  if (dumped) lines.push('$end');
  return { vcd: lines.join('\n') + '\n', errors, warnings };
}

/** Parse a VCD file back into variables and changes (used for round-trip checks). */
export function parseVcd(text: string): VcdParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const vars: VcdVar[] = [];
  const changes: VcdChange[] = [];
  const idToVar = new Map<string, VcdVar>();
  let timescale: string | null = null;
  let time = 0;
  let inDirective = false;
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    if (inDirective) {
      if (line === '$end') inDirective = false;
      continue;
    }
    if (/^\$(date|version|comment)\b/.test(line)) {
      if (!/\$end\s*$/.test(line)) inDirective = true;
      continue;
    }
    if (line.startsWith('$timescale')) {
      const inline = line.slice('$timescale'.length).replace(/\$end\s*$/, '').trim();
      if (inline) timescale = inline;
      else {
        for (i++; i < lines.length; i++) {
          const timescaleLine = lines[i];
          if (timescaleLine === '$end') break;
          if (timescaleLine) timescale = timescaleLine;
        }
      }
      continue;
    }
    if (line.startsWith('$var')) {
      const parts = line.split(/\s+/);
      const kind = parts[1];
      const width = Number.parseInt(parts[2] ?? '', 10);
      const id = parts[3];
      const name = parts.slice(4).filter((p) => p !== '$end').join(' ');
      if (!Number.isFinite(width) || !id) { errors.push(`Malformed $var line: ${line}`); continue; }
      const v: VcdVar = { id, name, width, kind: kind === 'reg' || kind === 'integer' ? kind : 'wire' };
      vars.push(v);
      idToVar.set(id, v);
      continue;
    }
    if (line.startsWith('$')) continue;
    if (line.startsWith('#')) {
      const n = Number.parseInt(line.slice(1), 10);
      if (!Number.isFinite(n)) errors.push(`Malformed timestamp "${line}".`);
      else time = n;
      continue;
    }
    if (line.startsWith('b') || line.startsWith('B')) {
      const m = /^[bB]([01xz]+)\s+(\S+)$/.exec(line);
      if (!m) { warnings.push(`Malformed vector change "${line}".`); continue; }
      const vid = m[2] ?? '';
      if (!idToVar.has(vid)) warnings.push(`Change references unknown identifier "${vid}".`);
      changes.push({ time, id: vid, value: (m[1] ?? '').toLowerCase() });
      continue;
    }
    const scalar = /^([01xz])(\S+)$/i.exec(line);
    if (scalar) {
      const sid = scalar[2] ?? '';
      if (!idToVar.has(sid)) warnings.push(`Change references unknown identifier "${sid}".`);
      changes.push({ time, id: sid, value: (scalar[1] ?? '').toLowerCase() });
      continue;
    }
  }
  if (!vars.length) errors.push('VCD contains no $var declarations.');
  if (!timescale) warnings.push('VCD has no $timescale declaration.');
  return { timescale, vars, changes, errors, warnings };
}
