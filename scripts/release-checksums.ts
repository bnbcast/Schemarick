#!/usr/bin/env node
/* Release artifact SHA-256 manifest (hardening 0926).
 *
 * Writes a deterministic `SHA256SUMS`-style manifest for a build directory
 * (default dist/) so every release artifact can be verified after download.
 * Signing (cosign) and SLSA provenance need release keys/OIDC wiring and a
 * reviewed action pin; this script only covers the checksum half.
 *
 * Usage:
 *   node --experimental-strip-types scripts/release-checksums.ts [--dir dist] [--out dist.sha256]
 *   node --experimental-strip-types scripts/release-checksums.ts --verify dist.sha256 [--dir dist]
 *
 * Exit codes: 0 ok, 1 verification mismatch, 2 usage/read error.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])
    .sort((a, b) => a.localeCompare(b));
}

function posix(path: string): string {
  return path.split(sep).join('/');
}

function sha256(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** Build a sorted `hash  relative/path` manifest for every file under dir. */
export function buildChecksumManifest(dir: string): string {
  const lines = walk(dir).map((file) => `${sha256(file)}  ${posix(relative(dir, file))}`);
  return lines.join('\n') + (lines.length ? '\n' : '');
}

/** Verify a manifest against dir. Returns human-readable problems (empty = ok). */
export function verifyChecksumManifest(manifestPath: string, dir: string): string[] {
  const problems: string[] = [];
  const expected = new Map<string, string>();
  for (const line of readFileSync(manifestPath, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (!match) { problems.push(`malformed manifest line: ${line.slice(0, 80)}`); continue; }
    expected.set(match[2] ?? '', match[1] ?? '');
  }
  const actual = new Set(walk(dir).map((file) => posix(relative(dir, file))));
  for (const [file, hash] of expected) {
    if (!actual.has(file)) { problems.push(`missing file: ${file}`); continue; }
    const got = sha256(join(dir, file));
    if (got !== hash) problems.push(`checksum mismatch: ${file} (expected ${hash.slice(0, 12)}…, got ${got.slice(0, 12)}…)`);
  }
  for (const file of actual) if (!expected.has(file)) problems.push(`unlisted file: ${file}`);
  return problems;
}

function main(): void {
  const args = process.argv.slice(2);
  const value = (flag: string): string | undefined => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const dir = value('--dir') ?? 'dist';
  if (!existsSync(dir)) { console.error(`[checksums] no such directory: ${dir}`); process.exit(2); }
  if (args.includes('--verify')) {
    const manifest = value('--verify') ?? (args[args.indexOf('--verify') + 1] ?? '');
    if (!manifest) { console.error('usage: release-checksums.ts --verify <manifest> [--dir dist]'); process.exit(2); }
    const problems = verifyChecksumManifest(manifest, dir);
    for (const p of problems) console.error(`  FAIL ${p}`);
    if (problems.length) { console.error(`[checksums] FAIL (${problems.length} problem(s))`); process.exit(1); }
    console.log(`[checksums] PASS ${manifest} matches ${dir}`);
    return;
  }
  const out = value('--out') ?? 'dist.sha256';
  writeFileSync(out, buildChecksumManifest(dir));
  console.log(`[checksums] wrote ${out} for ${dir}`);
}

const invokedDirectly = process.argv[1] ? /release-checksums\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();
