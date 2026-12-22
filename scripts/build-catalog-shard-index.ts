// SPDX-License-Identifier: MIT
/* Compile a validated catalog-batch.json array into a deterministic SCHB v1
 * binary catalog shard compatible with `src/studio/library-catalog-bin.ts` and
 * `crates/sim-core/src/catalog_bin.rs` (max 100,000 parts per shard).
 *
 * Usage:
 *   node --experimental-strip-types scripts/build-catalog-shard-index.ts <catalog-batch.json> [out.bin]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  catalogBinCrc32,
  encodeCatalogBin,
  MAX_CATALOG_PARTS,
  type BinPart
} from '../src/studio/library-catalog-bin.ts';
import { validateCatalogEntry } from '../src/studio/library-schema.ts';

function main(): void {
  const inputArg = process.argv[2];
  if (!inputArg) {
    console.error('Usage: node --experimental-strip-types scripts/build-catalog-shard-index.ts <catalog-batch.json> [out.bin]');
    process.exit(1);
  }
  const inputPath = path.resolve(inputArg);
  const outPath = path.resolve(process.argv[3] ?? inputPath.replace(/\.json$/i, '.schb.bin'));

  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8')) as unknown;
  if (!Array.isArray(raw)) {
    console.error('Input must be a JSON array of catalog entries.');
    process.exit(1);
  }
  if (raw.length > MAX_CATALOG_PARTS) {
    console.error(`Batch has ${raw.length} parts (exceeds SCHB shard limit of ${MAX_CATALOG_PARTS}). Split into shards first.`);
    process.exit(1);
  }

  const parts: BinPart[] = [];
  let errors = 0;
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    const issues = validateCatalogEntry(entry);
    for (const issue of issues) {
      if (issue.severity === 'error') {
        console.error(`[entry #${i}] ${issue.code} (${issue.path}): ${issue.message}`);
        errors++;
      }
    }
    if (typeof entry === 'object' && entry !== null && 'slug' in entry && 'name' in entry) {
      const rec = entry as { slug: unknown; name: unknown; pins?: unknown[] };
      parts.push({
        slug: String(rec.slug),
        name: String(rec.name),
        pinCount: Array.isArray(rec.pins) ? rec.pins.length : 0
      });
    }
  }

  if (errors > 0) {
    console.error(`Aborted: ${errors} validation error(s).`);
    process.exit(1);
  }

  parts.sort((a, b) => a.slug.localeCompare(b.slug));
  const encoded = encodeCatalogBin(parts);
  const crc = catalogBinCrc32(parts);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, encoded);

  console.log(`Wrote ${outPath}`);
  console.log(`  - parts: ${parts.length}`);
  console.log(`  - bytes: ${encoded.byteLength}`);
  console.log(`  - crc32: 0x${crc.toString(16).padStart(8, '0')}`);
}

main();
