/* Domain 18 (testing/fuzzing/property/regression) shared helpers.
 * Kept dependency-free so every suite runs in plain Node with --experimental-strip-types. */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const GOLDEN_DIR = join(REPO_ROOT, 'tests', 'golden');

/** Deterministic mulberry32 PRNG: same seed -> same stream on every platform. */
export function rng(seed = 0x5eed): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(r: () => number, min: number, max: number): number {
  return min + Math.floor(r() * (max - min + 1));
}

const DEFAULT_ALPHABET = 'abcXYZ019 _-+/\\.,:;"\'<>&Ω电µ';
export function randomString(r: () => number, maxLen = 24, alphabet = DEFAULT_ALPHABET): string {
  const len = randomInt(r, 0, maxLen);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[randomInt(r, 0, alphabet.length - 1)];
  return out;
}

export function randomBytes(r: () => number, maxLen = 64): Uint8Array {
  const len = randomInt(r, 0, maxLen);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = randomInt(r, 0, 255);
  return out;
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * Golden-file snapshot (0863). Missing goldens fail unless UPDATE_GOLDEN=1 is set,
 * so a new snapshot can never sneak in unnoticed in CI.
 */
export function expectGolden(name: string, actual: string | Uint8Array): void {
  const file = join(GOLDEN_DIR, name);
  const isText = typeof actual === 'string';
  const normalizeText = (buf: Buffer): Buffer => Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  const rawBytes = isText ? Buffer.from(actual, 'utf8') : Buffer.from(actual);
  if (process.env.UPDATE_GOLDEN === '1') {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, rawBytes);
    return;
  }
  if (!existsSync(file)) {
    throw new Error(`Missing golden ${name}; regenerate with UPDATE_GOLDEN=1`);
  }
  const rawExpected = readFileSync(file);
  const expected = isText ? normalizeText(rawExpected) : rawExpected;
  const bytes = isText ? normalizeText(rawBytes) : rawBytes;
  if (!expected.equals(bytes)) {
    let firstDiff = -1;
    for (let i = 0; i < Math.min(expected.length, bytes.length); i++) {
      if (expected[i] !== bytes[i]) { firstDiff = i; break; }
    }
    const around = (buf: Buffer) => buf.subarray(Math.max(0, firstDiff - 40), firstDiff + 80).toString('utf8');
    throw new Error(
      `Golden ${name} differs (length ${expected.length} vs ${bytes.length}, first diff at ${firstDiff})\n` +
      `--- expected ---\n${around(expected)}\n--- actual ---\n${around(bytes)}`
    );
  }
}

export function makeTempDir(tag = 'd18'): string {
  return mkdtempSync(join(tmpdir(), `schemarick-${tag}-`));
}

export function cleanupTempDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}

export function writeTree(root: string, files: Record<string, string | Uint8Array>): void {
  for (const [rel, content] of Object.entries(files)) {
    const file = join(root, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  combined: string;
}

/** Run a repo TypeScript script in a child Node process (optionally from another cwd). */
export function runNode(
  script: string,
  args: string[] = [],
  opts: { cwd?: string; env?: Record<string, string>; timeoutMs?: number } = {}
): RunResult {
  const res = spawnSync(process.execPath, ['--experimental-strip-types', script, ...args], {
    cwd: opts.cwd ?? REPO_ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...opts.env },
    timeout: opts.timeoutMs ?? 180_000
  });
  const stdout = res.stdout ?? '';
  const stderr = res.stderr ?? '';
  return { status: res.status, stdout, stderr, combined: stdout + stderr };
}

/** Async variant: use when the parent process must keep serving (e.g. a local HTTP server). */
export function runNodeAsync(
  script: string,
  args: string[] = [],
  opts: { cwd?: string; env?: Record<string, string>; timeoutMs?: number } = {}
): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--experimental-strip-types', script, ...args], {
      cwd: opts.cwd ?? REPO_ROOT,
      env: { ...process.env, ...opts.env },
      timeout: opts.timeoutMs ?? 180_000
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.on('close', (status) => resolve({ status, stdout, stderr, combined: stdout + stderr }));
  });
}

/** Parse a minimal RFC-4180 CSV (quoted fields, escaped quotes, CRLF/LF). */
export function parseCsv(text: string): string[][] {  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/* ------------------------------------------------------------------------- *
 * Flake-avoidance helpers (0875): deterministic condition waits and a       *
 * scanner that bans arbitrary setTimeout sleeps in test code.               *
 * ------------------------------------------------------------------------- */

/** Poll a condition on event-loop turns (never an arbitrary sleep) until it holds or the deadline passes. */
export async function waitFor(
  condition: () => boolean | Promise<boolean>,
  opts: { timeoutMs?: number; label?: string } = {}
): Promise<void> {
  const deadline = Date.now() + (opts.timeoutMs ?? 2000);
  for (;;) {
    if (await condition()) return;
    if (Date.now() > deadline) throw new Error(`waitFor timed out: ${opts.label ?? 'condition'}`);
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

const SLEEP_PATTERNS: ReadonlyArray<RegExp> = Object.freeze([
  /new Promise(?:<[^>]*>)?\(\s*\((?:resolve|r|done)[^)]*\)\s*=>\s*setTimeout/,
  /\b(?:sleep|delay)\s*\(\s*\d+/,
  /setTimeout\(\s*(?:resolve|r|done)\s*,/
]);

/** Return offending lines that look like arbitrary sleeps (allowed: fake-timer harnesses).
 *  Quoted string/template contents are stripped first so sample Arduino code such as
 *  `delay(500)` inside a literal is not mistaken for a Node sleep. */
export function scanForSleeps(source: string): string[] {
  const hits: string[] = [];
  const stripLiterals = (line: string): string => line
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
  source.split(/\r?\n/).forEach((line, i) => {
    if (line.trim().startsWith('//')) return;
    const code = stripLiterals(line);
    if (SLEEP_PATTERNS.some((re) => re.test(code))) hits.push(`${i + 1}: ${line.trim()}`);
  });
  return hits;
}

/** Capture console.error/console.warn while running a function (console-noise guard). */
export function captureConsole<T>(fn: () => T): { value: T; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = (...args: unknown[]) => { errors.push(args.map(String).join(' ')); };
  console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')); };
  try {
    return { value: fn(), errors, warnings };
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
}
