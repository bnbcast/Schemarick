/* Domain 10 (0476): KiCad <-> Schemarick <-> KiCad round-trip fidelity on a
 * corpus of 25 real-world open-source boards.
 *
 * Board files are not committed; run `npm run corpus:fetch` first (the
 * manifest pins URL, size and SHA-256). Set INTEROP_CORPUS_REQUIRED=1 in CI so
 * a missing corpus fails instead of skipping.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessKicadCorpus } from '../src/studio/interop-roundtrip.ts';

interface CorpusEntry { id: string; kind: string; path: string; url: string; bytes: number; sha256: string }
interface CorpusManifest { schema: string; schemaVersion: number; entries: CorpusEntry[] }

const here = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(here, 'fixtures', 'interop-corpus', 'manifest.json'), 'utf8')) as CorpusManifest;
const corpusDir = process.env.INTEROP_CORPUS_DIR ? resolve(process.env.INTEROP_CORPUS_DIR) : join(here, 'fixtures', 'interop-corpus', 'files');
const required = process.env.INTEROP_CORPUS_REQUIRED === '1';

const sha256 = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex');

test('0476: nightly CI fetches the corpus and requires the round-trip check', () => {
  const nightly = readFileSync(join(here, '..', '.github', 'workflows', 'nightly.yml'), 'utf8');
  assert.match(nightly, /npm run corpus:fetch/);
  assert.match(nightly, /tests\/interop-roundtrip-corpus\.test\.ts/);
  assert.match(nightly, /INTEROP_CORPUS_REQUIRED/);
});

test('0476: KiCad round-trip fidelity across the 25-board open-source corpus', (t) => {
  assert.equal(manifest.schema, 'interop-corpus');
  assert.equal(manifest.entries.length, 25, 'the corpus must contain exactly 25 boards');
  assert.equal(new Set(manifest.entries.map((e) => e.id)).size, 25, 'corpus ids are unique');
  assert.ok(manifest.entries.some((e) => e.kind === 'demo'));
  assert.ok(manifest.entries.some((e) => e.kind === 'regression'));

  const files: Array<{ name: string; text: string }> = [];
  const missing: string[] = [];
  for (const entry of manifest.entries) {
    const file = join(corpusDir, `${entry.id}.kicad_pcb`);
    if (!existsSync(file)) { missing.push(entry.id); continue; }
    const bytes = readFileSync(file);
    assert.equal(bytes.length, entry.bytes, `${entry.id} byte size matches the manifest`);
    assert.equal(sha256(bytes), entry.sha256, `${entry.id} SHA-256 matches the manifest`);
    files.push({ name: entry.id, text: bytes.toString('utf8') });
  }

  if (missing.length) {
    const message = `${missing.length} corpus file(s) missing from ${corpusDir}; run \`npm run corpus:fetch\`. Missing: ${missing.join(', ')}`;
    if (required) assert.fail(message);
    t.diagnostic(message);
    if (!files.length) { t.skip(message); return; }
  }

  const report = assessKicadCorpus(files);
  assert.equal(report.failed, 0, report.errors.join('\n'));
  assert.equal(report.total, files.length);
  assert.equal(report.passed, files.length);
  if (!missing.length) assert.equal(report.total, 25, 'every corpus board is assessed');

  // Metadata that must survive on every board, not just the tree structure.
  for (const board of report.reports) {
    assert.equal(board.ok, true, board.name);
    assert.equal(board.facets.treesEqual, true, `${board.name} tree`);
    assert.equal(board.facets.netCodesEqual, true, `${board.name} net codes`);
    assert.equal(board.facets.layersEqual, true, `${board.name} layers`);
    assert.equal(board.facets.uuidsEqual, true, `${board.name} uuids`);
    assert.equal(board.facets.propertiesEqual, true, `${board.name} properties`);
    assert.equal(board.facets.vendorExtEqual, true, `${board.name} vendorExt`);
  }
});
