#!/usr/bin/env node
/* Source-map leakage check for production artifacts (hardening 0592).
 *
 * Fails when shipped JS/CSS still references a source map, when a map contains
 * credentials or developer-local paths, or (in --strict mode) when any .map
 * file is present in the deploy artifact. Hidden maps are warnings by default
 * because deploy.yml strips them from the Pages artifact after uploading them
 * as a private artifact.
 *
 * Usage: node --experimental-strip-types scripts/check-sourcemap-leak.ts
 *          [--dir dist] [--strict] [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export type SourceMapFindingKind = 'sourceMappingURL' | 'map-file' | 'secret' | 'local-path';

export interface SourceMapFinding {
  file: string;
  kind: SourceMapFindingKind;
  severity: 'error' | 'warn';
  detail: string;
}

export interface SourceMapScanOptions {
  /** Treat any .map file as an error (deploy artifacts must not contain them). */
  strictMaps?: boolean;
}

export interface SourceMapScanResult {
  ok: boolean;
  findings: SourceMapFinding[];
  scannedFiles: number;
  mapFiles: number;
}

const SECRET_PATTERNS: RegExp[] = [
  /ghp_[A-Za-z0-9]{30,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sk-[A-Za-z0-9]{24,}/,
  /AKIA[0-9A-Z]{16}/,
  /AIza[0-9A-Za-z_-]{35}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /(?:password|passwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*["'][^"']{8,}["']/i
];

const LOCAL_PATH_PATTERNS: RegExp[] = [
  /[A-Za-z]:\\\\Users\\\\[^\\/"]+/,
  /[A-Za-z]:\\Users\\[^\\/"]+/,
  /\/home\/[A-Za-z0-9._-]+\//,
  /\/Users\/[A-Za-z0-9._-]+\//
];

const SOURCE_MAPPING_URL_RE = /[#@]\s*sourceMappingURL\s*=\s*([^\s*]+)/g;

function checkText(file: string, text: string, isMap: boolean, options: Required<SourceMapScanOptions>): SourceMapFinding[] {
  const findings: SourceMapFinding[] = [];
  if (!isMap) {
    for (const m of text.matchAll(SOURCE_MAPPING_URL_RE)) {
      findings.push({ file, kind: 'sourceMappingURL', severity: 'error', detail: `shipped file references ${(m[1] ?? '').slice(0, 200)}` });
    }
  }
  for (const re of SECRET_PATTERNS) {
    const m = re.exec(text);
    if (m) findings.push({ file, kind: 'secret', severity: 'error', detail: `possible credential in ${isMap ? 'source map' : 'shipped file'}: ${m[0].slice(0, 24)}…` });
  }
  if (isMap) {
    for (const re of LOCAL_PATH_PATTERNS) {
      const m = re.exec(text);
      if (m) findings.push({ file, kind: 'local-path', severity: 'error', detail: `developer-local path in source map: ${m[0].slice(0, 120)}` });
    }
    if (options.strictMaps) findings.push({ file, kind: 'map-file', severity: 'error', detail: 'source map present in deploy artifact' });
    else findings.push({ file, kind: 'map-file', severity: 'warn', detail: 'hidden source map present; deploy.yml must strip it from the Pages artifact' });
  }
  return findings;
}

/** Scan an in-memory artifact tree for source-map leakage. */
export function scanForSourceMapLeaks(files: Record<string, string | Uint8Array>, options: SourceMapScanOptions = {}): SourceMapScanResult {
  const opts = { strictMaps: options.strictMaps === true };
  const findings: SourceMapFinding[] = [];
  let mapFiles = 0;
  const decoder = new TextDecoder();
  for (const [file, content] of Object.entries(files)) {
    const isMap = /\.map$/i.test(file);
    if (isMap) mapFiles++;
    const text = typeof content === 'string' ? content : decoder.decode(content);
    findings.push(...checkText(file, text, isMap, opts));
  }
  return { ok: findings.every((f) => f.severity !== 'error'), findings, scannedFiles: Object.keys(files).length, mapFiles };
}

/** Read a directory tree into memory (text files only, capped per file). */
export function readArtifactTree(dir: string, maxBytes = 32 * 1024 * 1024): Record<string, string | Uint8Array> {
  const out: Record<string, string | Uint8Array> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (st.size <= maxBytes) out[relative(dir, full).replace(/\\/g, '/')] = readFileSync(full);
    }
  };
  walk(dir);
  return out;
}

function main(): void {
  const args = process.argv.slice(2);
  const dirIdx = args.indexOf('--dir');
  const dir = dirIdx >= 0 ? args[dirIdx + 1] ?? 'dist' : 'dist';
  const strict = args.includes('--strict');
  if (!existsSync(dir)) {
    console.error(`[sourcemap-leak] directory not found: ${dir} (run a build first)`);
    process.exit(2);
  }
  const result = scanForSourceMapLeaks(readArtifactTree(dir), { strictMaps: strict });
  if (args.includes('--json')) {
    console.log(JSON.stringify({ dir, ...result }, null, 2));
  } else {
    console.log(`[sourcemap-leak] scanned ${result.scannedFiles} file(s), ${result.mapFiles} map(s) in ${dir}`);
    for (const f of result.findings) console.log(`  ${f.severity.toUpperCase()} ${f.kind}: ${f.file} — ${f.detail}`);
    console.log(result.ok ? '[sourcemap-leak] PASS' : '[sourcemap-leak] FAIL');
  }
  if (!result.ok) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /check-sourcemap-leak\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();
