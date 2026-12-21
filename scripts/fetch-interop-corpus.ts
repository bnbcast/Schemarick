/* Fetch the pinned 0476 KiCad round-trip corpus.
 *
 * The 25 open-source boards are not committed to the repository (they are
 * tens of megabytes of third-party design data). Instead the manifest pins
 * each file's source URL, byte size and SHA-256; this script downloads them
 * into tests/fixtures/interop-corpus/files (gitignored) and verifies the
 * hashes. Run before tests/interop-roundtrip-corpus.test.ts, or set
 * INTEROP_CORPUS_DIR to reuse a cache.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface CorpusEntry { id: string; kind: string; path: string; url: string; bytes: number; sha256: string }

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(repoRoot, 'tests', 'fixtures', 'interop-corpus', 'manifest.json');
const outDir = process.env.INTEROP_CORPUS_DIR ? resolve(process.env.INTEROP_CORPUS_DIR) : join(repoRoot, 'tests', 'fixtures', 'interop-corpus', 'files');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { entries: CorpusEntry[] };
mkdirSync(outDir, { recursive: true });

const sha256 = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex');

let downloaded = 0;
let cached = 0;
const errors: string[] = [];
for (const entry of manifest.entries) {
  const target = join(outDir, `${entry.id}.kicad_pcb`);
  if (existsSync(target)) {
    const existing = readFileSync(target);
    if (existing.length === entry.bytes && sha256(existing) === entry.sha256) {
      cached++;
      continue;
    }
    errors.push(`${entry.id}: cached file does not match the manifest hash; delete it and retry.`);
    continue;
  }
  try {
    const response = await fetch(entry.url, { signal: AbortSignal.timeout(120_000), redirect: 'follow' });
    if (!response.ok) {
      errors.push(`${entry.id}: HTTP ${response.status} for ${entry.url}`);
      continue;
    }
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.length !== entry.bytes) {
      errors.push(`${entry.id}: expected ${entry.bytes} bytes, got ${data.length}.`);
      continue;
    }
    const digest = sha256(data);
    if (digest !== entry.sha256) {
      errors.push(`${entry.id}: SHA-256 mismatch (expected ${entry.sha256}, got ${digest}).`);
      continue;
    }
    writeFileSync(target, data);
    downloaded++;
    console.log(`fetched ${entry.id} (${data.length} bytes)`);
  } catch (error) {
    errors.push(`${entry.id}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`interop corpus: ${downloaded} downloaded, ${cached} cached, ${manifest.entries.length} total -> ${outDir}`);
if (errors.length) {
  for (const error of errors) console.error(`error: ${error}`);
  process.exitCode = 1;
}
