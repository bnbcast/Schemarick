// SPDX-License-Identifier: MIT
/* One-command automated catalog expansion pipeline for Schemarick.
 * Fetches EasyEDA/LCSC component JSON politely with local caching, normalizes
 * pins/specs into Schemarick's strict catalog schema, generates deduplicated
 * symbol SVGs, exports gzipped category shards + deterministic SCHB v1 binary
 * index shards, and validates every entry in one shot.
 *
 * Usage:
 *   node --experimental-strip-types scripts/run-mega-pipeline.ts [options]
 *
 * Options:
 *   --out <dir>        Output shards directory (default: .mega-shards)
 *   --cache <dir>      Upstream JSON cache directory (default: .mega-cache)
 *   --csv <file>       Optional JLCPCB/LCSC CSV file with an "LCSC Part" column
 *   --limit <n>        Max parts to process in this run (default: 50)
 *   --delay-ms <ms>    Polite delay between remote HTTP requests (default: 350)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  catalogBinCrc32,
  encodeCatalogBin,
  MAX_CATALOG_PARTS,
  type BinPart
} from '../src/studio/library-catalog-bin.ts';
import { validateCatalogEntry, type CatalogEntryLike, type CatalogPinLike } from '../src/studio/library-schema.ts';

interface SeedPart {
  lcscId: string;
  category: string;
}

const DEFAULT_SEEDS: readonly SeedPart[] = [
  // Microcontrollers
  { lcscId: 'C8734', category: 'microcontrollers' },    // STM32F103C8T6
  { lcscId: 'C2040', category: 'microcontrollers' },    // RP2040
  { lcscId: 'C701342', category: 'microcontrollers' },  // ESP32-WROOM-32E
  { lcscId: 'C14877', category: 'microcontrollers' },   // ATmega328P-AU
  { lcscId: 'C11622', category: 'microcontrollers' },   // ATtiny85-20SU
  { lcscId: 'C19079', category: 'microcontrollers' },   // nRF52832-QFAA
  { lcscId: 'C2913202', category: 'microcontrollers' }, // ESP32-S3-WROOM-1
  { lcscId: 'C5290866', category: 'microcontrollers' }, // CH32V003F4P6
  // Sensors
  { lcscId: 'C24698', category: 'sensors' },            // INA219AIDCNR
  { lcscId: 'C92489', category: 'sensors' },            // BME280
  { lcscId: 'C24112', category: 'sensors' },            // MPU-6050
  { lcscId: 'C2687735', category: 'sensors' },          // AHT20
  { lcscId: 'C78960', category: 'sensors' },            // BH1750FVI
  { lcscId: 'C2856262', category: 'sensors' },          // BMP280
  { lcscId: 'C376006', category: 'sensors' },           // DS18B20
  // Actuators / Drivers
  { lcscId: 'C10480', category: 'actuators' },          // DRV8833
  { lcscId: 'C2955261', category: 'actuators' },        // TMC2209
  { lcscId: 'C12321', category: 'actuators' },          // ULN2003ADR
  { lcscId: 'C151329', category: 'actuators' },         // TB6612FNG
  // Displays / LED Drivers
  { lcscId: 'C10234', category: 'displays' },           // MAX7219CWG
  { lcscId: 'C2761795', category: 'displays' },         // WS2812B-B
  { lcscId: 'C19707', category: 'displays' },           // TM1637
  // Power
  { lcscId: 'C6186', category: 'power' },               // AMS1117-3.3
  { lcscId: 'C16581', category: 'power' },              // TP4056
  { lcscId: 'C17325', category: 'power' },              // LM2596S-5.0
  { lcscId: 'C52923', category: 'power' },              // AP2112K-3.3
  // Connectors
  { lcscId: 'C2765186', category: 'connectors' },       // USB-C 16P
  { lcscId: 'C160404', category: 'connectors' }         // JST-PH 2P
];

const SHARD_SIZE = 10_000;
const USER_AGENT = 'Schemarick-Catalog-Importer/1.0 (+https://github.com/bnbcast/Schemarick)';

function parseArgs(argv: readonly string[]) {
  const opts = {
    outDir: '.mega-shards',
    cacheDir: '.mega-cache',
    csvPath: '' as string,
    limit: 50,
    delayMs: 350
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === '--out' && next) { opts.outDir = next; i++; }
    else if (a === '--cache' && next) { opts.cacheDir = next; i++; }
    else if (a === '--csv' && next) { opts.csvPath = next; i++; }
    else if (a === '--limit' && next) { opts.limit = Math.max(1, Number(next) || 50); i++; }
    else if (a === '--delay-ms' && next) { opts.delayMs = Math.max(0, Number(next) || 350); i++; }
  }
  return opts;
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'part';
}

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderSymbolSvg(name: string, pins: readonly CatalogPinLike[]): string {
  const half = Math.ceil(pins.length / 2);
  const left = pins.slice(0, half);
  const right = pins.slice(half);
  const rows = Math.max(left.length, right.length, 1);
  const h = rows * 18 + 28;
  const w = 156;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<rect x="24" y="10" width="${w - 48}" height="${h - 20}" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/>`,
    `<text x="${w / 2}" y="22" font-family="sans-serif" font-size="10" font-weight="700" text-anchor="middle" fill="#38bdf8">${escXml(name.slice(0, 16))}</text>`
  ];
  left.forEach((p, i) => {
    const y = 26 + i * 18;
    parts.push(`<line x1="0" y1="${y}" x2="24" y2="${y}" stroke="#e2e8f0" stroke-width="1.5"/>`);
    parts.push(`<text x="29" y="${y + 3}" font-family="monospace" font-size="9" text-anchor="start" fill="#cbd5e1">${escXml(`${p.id} ${p.name}`)}</text>`);
  });
  right.forEach((p, i) => {
    const y = 26 + i * 18;
    parts.push(`<line x1="${w}" y1="${y}" x2="${w - 24}" y2="${y}" stroke="#e2e8f0" stroke-width="1.5"/>`);
    parts.push(`<text x="${w - 29}" y="${y + 3}" font-family="monospace" font-size="9" text-anchor="end" fill="#cbd5e1">${escXml(`${p.name} ${p.id}`)}</text>`);
  });
  parts.push('</svg>');
  return parts.join('');
}

function loadSeedsFromCsv(csvPath: string): SeedPart[] {
  if (!fs.existsSync(csvPath)) throw new Error(`CSV file not found: ${csvPath}`);
  const lines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const header = (lines[0] ?? '').split(',').map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
  const idIdx = header.findIndex((h) => h === 'lcsc part' || h === 'lcsc' || h === 'lcsc_id');
  const catIdx = header.findIndex((h) => h === 'first category' || h === 'category');
  if (idIdx < 0) throw new Error('CSV must include an "LCSC Part" (or "lcsc" / "lcsc_id") column.');
  const out: SeedPart[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = (lines[i] ?? '').split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const id = (cols[idIdx] ?? '').toUpperCase();
    if (/^C\d+$/.test(id)) {
      const cat = catIdx >= 0 && cols[catIdx] ? slugify(cols[catIdx]) : 'uncategorized';
      out.push({ lcscId: id, category: cat });
    }
  }
  return out;
}

async function fetchEasyEdaJson(lcscId: string, cacheDir: string, delayMs: number): Promise<unknown> {
  const cacheFile = path.join(cacheDir, 'easyeda', `${lcscId}.json`);
  if (fs.existsSync(cacheFile)) {
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as unknown;
  }
  if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  const url = `https://easyeda.com/api/products/${lcscId}/components?version=6.4.19.5`;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${lcscId}`);
  const data = await res.json();
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify(data));
  return data;
}

function normalizePart(lcscId: string, category: string, payload: unknown): {
  entry: CatalogEntryLike;
  packageKey: string;
} {
  const root = (payload && typeof payload === 'object' ? payload : {}) as {
    result?: {
      title?: string;
      dataStr?: {
        head?: { c_para?: Record<string, string | undefined> };
        shape?: unknown[];
      };
    };
  };
  const result = root.result ?? {};
  const title = (result.title ?? lcscId).trim();
  const cPara = result.dataStr?.head?.c_para ?? {};
  const pkg = (cPara.package ?? 'UNKNOWN').trim();
  const datasheetUrl = (cPara.link ?? '').trim();

  const pins: CatalogPinLike[] = [];
  const shapes = Array.isArray(result.dataStr?.shape) ? result.dataStr.shape : [];
  for (const s of shapes) {
    if (typeof s !== 'string' || !s.startsWith('P~')) continue;
    const segs = s.split('^^');
    let pinId = String(pins.length + 1);
    let pinName = `P${pinId}`;
    const nameParts = (segs[3] ?? '').split('~');
    const numParts = (segs[4] ?? '').split('~');
    if (nameParts[4] && nameParts[4].trim()) pinName = nameParts[4].trim().slice(0, 32);
    if (numParts[4] && numParts[4].trim()) pinId = numParts[4].trim().slice(0, 16);
    pins.push({ id: pinId, name: pinName, type: 'signal' });
  }

  const entry: CatalogEntryLike = {
    slug: slugify(`${lcscId}-${title}`),
    name: title.slice(0, 160),
    cat: category,
    summary: `Imported from EasyEDA/LCSC (${lcscId}), package ${pkg}.`,
    pins,
    specs: [
      ['LCSC', lcscId],
      ['Package', pkg]
    ],
    datasheet: datasheetUrl
      ? { label: `LCSC ${lcscId}`, url: datasheetUrl, status: 'pdf' }
      : { label: `LCSC ${lcscId}`, status: 'none' },
    lifecycle: 'Active'
  };
  return { entry, packageKey: pkg };
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(opts.outDir);
  const cacheDir = path.resolve(opts.cacheDir);
  fs.mkdirSync(path.join(outDir, 'catalog'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'schb'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'symbols'), { recursive: true });

  const seeds = (opts.csvPath ? loadSeedsFromCsv(path.resolve(opts.csvPath)) : [...DEFAULT_SEEDS]).slice(0, opts.limit);
  console.log(`Running automated Schemarick mega pipeline on ${seeds.length} part(s)...`);

  const byCat = new Map<string, CatalogEntryLike[]>();
  const uniquePackages = new Set<string>();
  let okCount = 0;
  let failCount = 0;
  let validationErrors = 0;

  for (const seed of seeds) {
    try {
      const raw = await fetchEasyEdaJson(seed.lcscId, cacheDir, opts.delayMs);
      const { entry, packageKey } = normalizePart(seed.lcscId, seed.category, raw);
      const issues = validateCatalogEntry(entry);
      const errs = issues.filter((i) => i.severity === 'error');
      if (errs.length > 0) {
        validationErrors += errs.length;
        console.warn(`  [warn] ${seed.lcscId}: ${errs.map((e) => `${e.code}:${e.path}`).join(', ')}`);
      }
      const list = byCat.get(seed.category) ?? [];
      list.push(entry);
      byCat.set(seed.category, list);
      uniquePackages.add(packageKey.toUpperCase());

      if ((entry.pins?.length ?? 0) > 0) {
        fs.writeFileSync(
          path.join(outDir, 'symbols', `${entry.slug}.svg`),
          renderSymbolSvg(entry.name, entry.pins ?? []),
          'utf8'
        );
      }
      okCount++;
    } catch (err) {
      failCount++;
      console.warn(`  [fail] ${seed.lcscId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const indexShards: Array<{ category: string; file: string; count: number; bytes: number; sha256: string }> = [];
  const indexSchb: Array<{ category: string; file: string; count: number; bytes: number; crc32: string }> = [];
  let totalParts = 0;

  for (const [cat, entries] of [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    entries.sort((a, b) => a.slug.localeCompare(b.slug));
    totalParts += entries.length;
    const safeCat = slugify(cat);

    for (let start = 0; start < entries.length; start += SHARD_SIZE) {
      const chunk = entries.slice(start, start + SHARD_SIZE);
      const idx = Math.floor(start / SHARD_SIZE);
      const rel = `catalog/${safeCat}-${String(idx).padStart(3, '0')}.json.gz`;
      const gz = zlib.gzipSync(Buffer.from(JSON.stringify(chunk), 'utf8'), { level: 9 });
      fs.writeFileSync(path.join(outDir, rel), gz);
      indexShards.push({
        category: safeCat,
        file: rel,
        count: chunk.length,
        bytes: gz.byteLength,
        sha256: crypto.createHash('sha256').update(gz).digest('hex')
      });
    }

    for (let start = 0; start < entries.length; start += MAX_CATALOG_PARTS) {
      const chunk: BinPart[] = entries.slice(start, start + MAX_CATALOG_PARTS).map((e) => ({
        slug: e.slug,
        name: e.name,
        pinCount: Array.isArray(e.pins) ? e.pins.length : 0
      }));
      const idx = Math.floor(start / MAX_CATALOG_PARTS);
      const rel = `schb/${safeCat}-${String(idx).padStart(2, '0')}.bin`;
      const bin = encodeCatalogBin(chunk);
      const crc = catalogBinCrc32(chunk);
      fs.writeFileSync(path.join(outDir, rel), bin);
      indexSchb.push({
        category: safeCat,
        file: rel,
        count: chunk.length,
        bytes: bin.byteLength,
        crc32: `0x${crc.toString(16).padStart(8, '0')}`
      });
    }
  }

  fs.writeFileSync(
    path.join(outDir, 'index.json'),
    JSON.stringify({ version: 1, shardSize: SHARD_SIZE, totalParts, shards: indexShards, schb: indexSchb }, null, 2),
    'utf8'
  );

  console.log(`\nPipeline complete -> ${outDir}`);
  console.log(`  - fetched: ${okCount} ok, ${failCount} failed`);
  console.log(`  - unique packages: ${uniquePackages.size}`);
  console.log(`  - catalog shards: ${indexShards.length} | SCHB index shards: ${indexSchb.length}`);
  console.log(`  - schema errors: ${validationErrors}`);
}

void main();
