// SPDX-License-Identifier: MIT
/**
 * Strict full-catalog art manifest builder.
 *
 * Covers all 38,684 inventory rows:
 *   13,250 catalog entries (865 CORE + 12,385 generated variants)
 * + 22,910 official KiCad symbols
 * +  2,524 official KiCad 3D package models
 *
 * Canonical art is keyed by artKey (core slug, or kicad package model) and every
 * row resolves to a strict output file, a mapped model render, or an explicit
 * fallback. No network calls; reads repo data only.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import D from '../../src/core/data.ts';

const root = path.resolve(import.meta.dirname, '..', '..');
const packDir = path.join(root, 'public', 'kicad-pack');
const outDir = path.join(root, 'scripts', 'hardware_asset_factory', 'full_catalog_specs');
const shardsDir = path.join(outDir, 'shards');
fs.mkdirSync(shardsDir, { recursive: true });

type Row = Record<string, unknown>;
const readJson = <T = unknown>(p: string, fallback: T): T => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8')) as T;
  } catch {
    return fallback;
  }
};

const specs = readJson<Array<Record<string, unknown>>>(path.join(root, 'scripts/hardware_asset_factory/stage1_specs.json'), []);
const specBySlug = new Map(specs.map((s) => [String(s.slug), s]));
const hardware = readJson<Record<string, Row>>(path.join(packDir, 'hardware-assets.json'), {});
const verified = readJson<Record<string, Row>>(path.join(packDir, 'verified-photos.json'), {});
const models = readJson<Array<Row>>(path.join(packDir, 'models-manifest.json'), []);
const packIndex = readJson<{ shards?: Array<{ file: string; count?: number }>; totalParts?: number }>(path.join(packDir, 'index.json'), {});

const coreEntries = (D.CORE as Array<Row>).map((c) => ({ ...c }));
const coreSlugs = new Set(coreEntries.map((c) => String(c.slug)));
const coreByCat = new Map<string, string[]>();
for (const c of coreEntries) {
  const cat = String(c.cat || '');
  const arr = coreByCat.get(cat) || [];
  arr.push(String(c.slug));
  coreByCat.set(cat, arr);
}

const all = D.generateCatalog() as Array<Row>;
const coreRows: Row[] = [];
const generatedRows: Row[] = [];
const coreFile = (slug: string) => `hardware-photos/${slug}.webp`;

const routeOf = (slug: string): string => String(hardware[slug]?.route || 'ROUTE_LEGACY');
const referenceTypeOf = (slug: string): string => {
  const r = routeOf(slug);
  if (r === 'ROUTE_C_STUDIO_RELIGHT_BIREFNET') return 'real-photo';
  if (r === 'ROUTE_A_CAD_CYCLES') return 'cad-3d';
  if (r === 'ROUTE_B_PARAMETRIC_CYCLES') return 'cycles-3d';
  return 'existing';
};

for (const c of coreEntries) {
  const slug = String(c.slug);
  const vp = verified[slug] || {};
  const sp = specBySlug.get(slug) || {};
  const route = routeOf(slug);
  coreRows.push({
    rowId: `catalog:${slug}`,
    rowType: 'catalog-core',
    slug,
    name: c.name,
    category: c.cat,
    artKey: slug,
    file: coreFile(slug),
    route,
    referenceType: referenceTypeOf(slug),
    referenceUrl: vp.sourceUrl || sp.referenceImgUrl || null,
    referenceStatus: vp.sourceUrl || sp.referenceImgUrl ? 'verified' : 'unverified',
    physicalSide: 'top',
    mirrored: false,
    status: 'existing-art',
    variantTransform: 'none',
    fallbackSvg: true,
  });
}

// ---- generated catalog variants: map to canonical core artKey ----
const noneCoreMap: Record<string, string> = {
  'zener-diode': 'diode-1n4148',
  'crystal': 'crystal-3225-xrcjh',
  'led-strip': 'ws2812b',
  'fuse': 'diode-1n4148',
};
const phoneCores = coreEntries
  .filter((c) => String(c.cat) === 'Phones & Computers')
  .map((c) => String(c.slug));
const firstPhoneCore = phoneCores[0] || coreEntries[0]?.slug || 'arduino-uno';

function resolveGeneratedArtKey(slug: string, familySlug: string | null, cat: string): string {
  if (familySlug && coreSlugs.has(familySlug)) return familySlug;
  const pref = slug.split('-').slice(0, 2).join('-');
  if (noneCoreMap[pref] && coreSlugs.has(noneCoreMap[pref])) return noneCoreMap[pref];
  if (slug.startsWith('zener-diode-')) return noneCoreMap['zener-diode'];
  if (slug.startsWith('crystal-')) return noneCoreMap['crystal'];
  if (slug.startsWith('led-strip-')) return noneCoreMap['led-strip'];
  if (slug.startsWith('fuse-')) return noneCoreMap['fuse'];
  if (slug.startsWith('phone-')) {
    // Prefer a matching core phone where one exists; otherwise first real phone core.
    const brand = slug.split('-')[1] || '';
    const match = phoneCores.find((s) => s.includes(brand)) || phoneCores.find((s) => s.startsWith('phone-')) || firstPhoneCore;
    return match;
  }
  // Longest-prefix match against CORE slugs (e.g. sensor-module-dht11 -> dht11).
  let best = '';
  for (const cs of coreSlugs) {
    if (slug === cs || slug.startsWith(cs + '-')) {
      if (cs.length > best.length) best = cs;
    }
  }
  if (best) return best;
  const catCores = coreByCat.get(cat) || [];
  return catCores[0] || 'arduino-uno';
}

function variantTransformFor(slug: string, artKey: string): string {
  if (artKey === 'resistor' || slug.startsWith('resistor-')) return 'resistor-bands';
  if (artKey === 'capacitor' || slug.startsWith('capacitor-')) return 'cap-marking';
  return 'none';
}

for (const c of all) {
  const slug = String(c.slug);
  if (coreSlugs.has(slug)) continue;
  const fam = c.familySlug ? String(c.familySlug) : null;
  const cat = String(c.cat || '');
  const artKey = resolveGeneratedArtKey(slug, fam, cat);
  const transform = variantTransformFor(slug, artKey);
  generatedRows.push({
    rowId: `catalog:${slug}`,
    rowType: 'catalog-generated',
    slug,
    name: c.name,
    category: cat,
    artKey,
    familySlug: fam,
    file: coreFile(artKey),
    route: routeOf(artKey),
    referenceType: referenceTypeOf(artKey),
    referenceUrl: verified[artKey]?.sourceUrl || null,
    referenceStatus: verified[artKey]?.sourceUrl ? 'verified' : 'inherited',
    physicalSide: 'top',
    mirrored: false,
    status: transform === 'none' ? 'mapped-to-core-art' : 'mapped-with-deterministic-marking',
    variantTransform: transform,
    fallbackSvg: true,
    specs: c.specs || [],
  });
}

// ---- KiCad 3D package models ----
const modelRows: Row[] = [];
const modelByFootprint = new Map<string, Row>();
const modelByPackage = new Map<string, Row>();
for (const m of models) {
  const rawPkg = String(m.package || m.footprintRef || '');
  const fp = String(m.footprintRef || rawPkg);
  // 175 SparkFun STEP models were stored under one generic package name; key each by product id.
  let pkg = rawPkg;
  if (rawPkg === 'sparkfun_step_model') {
    const mProd = String(m.source || m.sourceUrl || '').match(/products\/(\d+)/);
    pkg = mProd
      ? `sparkfun-${mProd[1]}`
      : `sparkfun-${crypto.createHash('sha1').update(JSON.stringify(m)).digest('hex').slice(0, 10)}`;
  }
  const artKey = `kicad-model:${pkg}`;
  const artFile = `kicad-art/${pkg}.webp`;
  const row = {
    rowId: `kicad-model:${pkg}`,
    rowType: 'kicad-3d-model',
    slug: `eda-3d-${pkg}`,
    name: fp,
    category: 'EDA / KiCad 3D Models',
    artKey,
    package: pkg,
    footprintRef: fp,
    file: artFile,
    route: 'ROUTE_S_CAD_CYCLES',
    referenceType: 'kicad-3d',
    referenceUrl: m.sourceUrl || null,
    referenceLicense: m.license || 'CC-BY-SA-4.0',
    referenceStatus: 'verified-cad-source',
    dimsMm: [m.widthMm, m.depthMm, m.heightMm],
    physicalSide: 'top',
    mirrored: false,
    status: 'pending-cycles-render',
    variantTransform: 'none',
    fallbackSvg: true,
    symbolCount: m.symbolCount || 0,
  };
  modelRows.push(row);
  if (fp) modelByFootprint.set(fp, row);
  if (pkg) modelByPackage.set(pkg, row);
}

// ---- KiCad symbols ----
const symbolRows: Row[] = [];
let kicadSymbols: Array<Row> = [];
for (const shard of packIndex.shards || []) {
  try {
    const p = path.join(packDir, shard.file);
    const buf = fs.readFileSync(p);
    const raw = shard.file.endsWith('.gz') ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) kicadSymbols = kicadSymbols.concat(arr as Row[]);
  } catch (e) {
    console.warn('warn: failed to load kicad shard', shard.file, String(e));
  }
}
let symbolsWithModel = 0;
for (const s of kicadSymbols) {
  const slug = String(s.slug || '');
  const rawSpecs = Array.isArray(s.specs) ? (s.specs as Array<[string, string]>) : [];
  const footprint = rawSpecs.find(([k]) => k === 'Footprint')?.[1] || '';
  const matched = footprint ? modelByFootprint.get(footprint) : undefined;
  const artKey = matched ? String(matched.artKey) : `kicad-symbol:${slug}`;
  const file = matched ? String(matched.file) : null;
  if (matched) symbolsWithModel++;
  symbolRows.push({
    rowId: `kicad-symbol:${slug}`,
    rowType: 'kicad-symbol',
    slug,
    name: s.name,
    category: `EDA / ${String(s.cat || 'symbol')}`,
    artKey,
    footprintRef: footprint || null,
    file,
    route: matched ? 'ROUTE_S_CAD_CYCLES' : 'ROUTE_S_FALLBACK',
    referenceType: matched ? 'kicad-3d' : 'kicad-symbol',
    referenceUrl: matched?.referenceUrl || null,
    referenceStatus: matched ? 'verified-cad-source' : 'unverified',
    physicalSide: 'top',
    mirrored: false,
    status: matched ? 'mapped-to-kicad-model' : 'fallback-svg',
    variantTransform: 'none',
    fallbackSvg: true,
    symbolSource: s.source || null,
  });
}

// ---- strict photo job list: CORE rows with real-photo references ----
const strictJobs = coreRows
  .filter((r) => r.referenceType === 'real-photo' && typeof r.referenceUrl === 'string' && /^https?:/.test(String(r.referenceUrl)))
  .map((r) => {
    const slug = String(r.slug);
    const spec = specBySlug.get(slug) || {};
    const vp = verified[slug] || {};
    const ha = hardware[slug] || {};
    return {
      slug,
      name: r.name,
      category: r.category,
      sourceUrl: r.referenceUrl,
      sourceHost: (() => { try { return new URL(String(r.referenceUrl)).hostname; } catch { return ''; } })(),
      oldFile: coreFile(slug),
      oldW: vp.w ?? ha.w ?? 512,
      oldH: vp.h ?? ha.h ?? 512,
      oldBbox: ha.bbox ?? null,
      existingRoute: r.route,
      referenceType: 'real-photo',
      physicalSide: 'top',
      spec,
    };
  });

function writeShard(name: string, rows: Row[]) {
  const p = path.join(shardsDir, name);
  fs.writeFileSync(p, JSON.stringify(rows));
  return {
    file: `shards/${name}`,
    count: rows.length,
    bytes: fs.statSync(p).size,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),
  };
}

const shardMeta = [
  writeShard('catalog-core.json', coreRows),
  writeShard('catalog-generated.json', generatedRows),
  writeShard('kicad-symbols.json', symbolRows),
  writeShard('kicad-3d-models.json', modelRows),
];
const totalRows = coreRows.length + generatedRows.length + symbolRows.length + modelRows.length;
const generatedByArt = new Map<string, number>();
for (const r of generatedRows) generatedByArt.set(String(r.artKey), (generatedByArt.get(String(r.artKey)) || 0) + 1);
const index = {
  schema: 'schemarick.full-catalog-art-index',
  version: 1,
  generatedAt: new Date().toISOString(),
  counts: {
    totalRows,
    catalogCore: coreRows.length,
    catalogGenerated: generatedRows.length,
    catalogTotal: coreRows.length + generatedRows.length,
    kicadSymbols: symbolRows.length,
    kicadSymbolsMappedTo3d: symbolsWithModel,
    kicadSymbolsFallback: symbolRows.length - symbolsWithModel,
    kicad3dModels: modelRows.length,
    strictPhotoJobs: strictJobs.length,
    uniqueCatalogArtKeys: new Set(coreRows.map((r) => r.artKey)).size + generatedByArt.size,
    uniqueKicadArtKeys: modelRows.length,
  },
  shards: shardMeta,
  strictJobsFile: 'strict_jobs.json',
  strictJobsCount: strictJobs.length,
  provenance: {
    core: 'existing Routes A/B/C (865)',
    generated: 'mapped to canonical CORE artKey; deterministic marking transform where needed',
    kicad: 'official KiCad symbols + 3D package models (CC-BY-SA-4.0)',
  },
};
fs.writeFileSync(path.join(outDir, 'art-index.json'), JSON.stringify(index, null, 2));
fs.writeFileSync(path.join(outDir, 'strict_jobs.json'), JSON.stringify(strictJobs, null, 2));
fs.writeFileSync(path.join(outDir, 'catalog-art-map.json'), JSON.stringify(Object.fromEntries(
  [...coreRows, ...generatedRows].map((r) => [r.slug, {
    artKey: r.artKey,
    file: r.file,
    transform: r.variantTransform,
    route: r.route,
  }])
)));
console.log('FULL CATALOG ART INDEX WRITTEN');
console.log(JSON.stringify(index.counts, null, 2));
console.log('shards', shardMeta.map((s) => `${s.file}:${s.count} (${s.bytes}B)`).join(', '));
