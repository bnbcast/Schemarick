import '../src/core/logic.ts';
import '../src/core/data.ts';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.argv[2] || process.env.KICAD_MCU_ROOT || 'scratch/kicad-mcu';
const OFF = path.join(ROOT, 'official');
const VENDOR = path.join(ROOT, 'vendor');
const OUT = path.join(ROOT, 'manifest');
fs.mkdirSync(OUT, { recursive: true });

const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------- Official catalog (from app shards) ----------
const all = [];
for (const f of ['000', '001', '002']) {
  all.push(...JSON.parse(zlib.gunzipSync(fs.readFileSync(`public/kicad-pack/catalog/kicad-official-${f}.json.gz`))));
}
const EXTRA_SYMBOL_LIBS = new Set(['RF_Module', 'CPU_NXP_IMX', 'Timer_RTC']);
const officialMcus = all.filter((p) => {
  if (p.cat === 'mcu') return true;
  const m = p.source.match(/^kicad-symbols:([^/]+)\//);
  return !!(m && EXTRA_SYMBOL_LIBS.has(m[1]));
});

// Parse model refs from every downloaded footprint
const fpModelRefs = new Map();
const fpRoot = path.join(OFF, 'kicad-footprints');
for (const libDir of fs.readdirSync(fpRoot).filter((x) => x.endsWith('.pretty'))) {
  const lib = libDir.replace(/\.pretty$/, '');
  const dir = path.join(fpRoot, libDir);
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.kicad_mod'))) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    const refs = [...t.matchAll(/\(\s*model\s+"([^"]+)"/g)].map((m) => m[1].replace(/^\$\{[^}]+\}\//, '').replace(/\\/g, '/'));
    fpModelRefs.set(`${lib}:${f.replace(/\.kicad_mod$/, '')}`, refs);
  }
}
const p3dRoot = path.join(OFF, 'kicad-packages3D');
const p3dExists = (rel) => fs.existsSync(path.join(p3dRoot, rel));

function symbolFilePath(lib, file) {
  return path.join(OFF, 'kicad-symbols', `${lib}.kicad_symdir`, file);
}
function footprintFilePath(ref) {
  const [lib, name] = String(ref).split(':');
  if (!lib || !name) return null;
  return path.join(OFF, 'kicad-footprints', `${lib}.pretty`, `${name}.kicad_mod`);
}

// ---------- Official MCU symbol assets ----------
const officialSymbols = officialMcus.map((p) => {
  const m = p.source.match(/^kicad-symbols:([^/]+)\/([^:]+):(.+)$/);
  const srcLib = m ? m[1] : '';
  const srcPath = m ? m[2] : '';
  const srcName = m ? m[3] : '';
  const symFile = symbolFilePath(srcLib, srcPath);
  const fpRef = (p.specs.find((s) => s[0] === 'Footprint') || [])[1] || null;
  const fpFile = fpRef ? footprintFilePath(fpRef) : null;
  const fpOk = !!(fpFile && fs.existsSync(fpFile));
  const models = fpOk
    ? (fpModelRefs.get(fpRef) || []).map((rel) => {
        const step = rel.replace(/\.wrl$/i, '.step');
        const candidates = [rel, step, rel.replace(/\.step$/i, '.wrl')];
        const found = candidates.find((c) => p3dExists(c)) || null;
        return { ref: rel, step: found && /\.step$/i.test(found) ? found : (p3dExists(step) ? step : null), wrl: p3dExists(rel.replace(/\.step$/i, '.wrl')) ? rel.replace(/\.step$/i, '.wrl') : null, exists: !!(found || p3dExists(step) || p3dExists(rel.replace(/\.step$/i, '.wrl'))) };
      })
    : [];
  return {
    slug: p.slug,
    symbol: srcName,
    library: srcLib,
    symbolFile: `official/kicad-symbols/${srcLib}.kicad_symdir/${srcPath}`,
    symbolExists: fs.existsSync(symFile),
    footprintRef: fpRef,
    footprintFile: fpRef && fpOk ? `official/kicad-footprints/${fpRef.split(':')[0]}.pretty/${fpRef.split(':')[1]}.kicad_mod` : null,
    models,
  };
});

// ---------- Vendor asset scan ----------
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const vendorFiles = walk(VENDOR);
const vendorAssets = { symbols: [], footprints: [], models: [], projects: [], legacy: [] };
for (const f of vendorFiles) {
  const rel = path.relative(VENDOR, f).replace(/\\/g, '/');
  const ext = path.extname(f).toLowerCase();
  const base = path.basename(f);
  if (ext === '.kicad_sym') {
    const txt = fs.readFileSync(f, 'utf8');
    const names = [...txt.matchAll(/^[\t ]{0,2}\(symbol\s+"([^"]+)"/gm)].map((m) => m[1]).filter((n) => !/_\d+_\d+$/.test(n));
    for (const n of new Set(names)) vendorAssets.symbols.push({ name: n, file: rel });
  } else if (ext === '.kicad_mod') {
    const lib = path.basename(path.dirname(f)).replace(/\.pretty$/, '');
    vendorAssets.footprints.push({ lib, name: base.replace(/\.kicad_mod$/, ''), file: rel });
  } else if (['.step', '.stp', '.wrl'].includes(ext)) {
    vendorAssets.models.push({ name: base.replace(/\.(step|stp|wrl)$/i, ''), file: rel });
  } else if (['.kicad_pcb', '.kicad_sch', '.kicad_pro'].includes(ext)) {
    vendorAssets.projects.push({ kind: ext.slice(1), file: rel });
  } else if (ext === '.lib') {
    vendorAssets.legacy.push({ name: base.replace(/\.lib$/i, ''), file: rel });
  }
}

// ---------- Map Schemarick MCU catalog entries ----------
const D = globalThis.SCHEMARICK_DATA;
const appMcus = D.generateCatalog().filter((c) => c.cat === 'Microcontrollers');

const byExact = new Map();
for (const s of officialSymbols) {
  const k = norm(s.symbol);
  if (!byExact.has(k)) byExact.set(k, []);
  byExact.get(k).push(s);
}
const allDeviceFields = (c) => {
  const out = [];
  for (const [k, v] of c.specs || []) {
    if (/^(microcontroller|mcu|soc|integrated soc|chip|processor|cpu|module|part|controller|silicon)$/i.test(k)) out.push(String(v));
  }
  return out;
};
const extractDeviceTokens = (c) => {
  const toks = new Set();
  const names = [c.name, ...(c.aliases || []), ...allDeviceFields(c)];
  for (const n of names) {
    for (const m of String(n).matchAll(/[A-Za-z][A-Za-z0-9-]*(?:-[A-Za-z0-9]+)*/g)) {
      const t = m[0];
      const specific = /^(?:ESP\d|ESP-|STM32|STM8|RP2\d|NRF\d|ATMEGA|ATTINY|AT90|AT89|PIC\d|SAM[A-Z]?\d|ATSAM|MK\d|TEENSY|MIMXRT|IMXRT|MAX\d|CP210\d|CH\d{3}|BL6\d|BK7\d|RTL8\d|CC2\d|CYW\d|ATWINC|RV3\d|MSP430|RA4M|R7FA|TMS\d|XMEGA|LPC\d|STC\d)/i.test(t);
      if (specific && /\d/.test(t)) toks.add(t);
    }
  }
  return [...toks];
};

const vendorSymByNorm = new Map();
for (const v of vendorAssets.symbols) {
  const k = norm(v.name);
  if (!vendorSymByNorm.has(k)) vendorSymByNorm.set(k, []);
  vendorSymByNorm.get(k).push(v);
}

const mappedApp = appMcus.map((c) => {
  const cands = new Set();
  for (const raw of [c.name, ...(c.aliases || [])]) {
    const k = norm(raw);
    if (byExact.has(k)) for (const s of byExact.get(k)) cands.add(s);
  }
  // device-field exact / prefix matches (e.g. ATmega328P -> ATmega328P-AU etc.)
  const chips = new Set();
  for (const raw of allDeviceFields(c)) {
    const k = norm(raw);
    if (k.length < 5) continue;
    if (byExact.has(k)) for (const s of byExact.get(k)) cands.add(s);
    for (const s of officialSymbols) {
      const sk = norm(s.symbol);
      if (sk === k) { cands.add(s); continue; }
      if (sk.startsWith(k) && sk.length <= k.length + 4) { chips.add(s); }
      if (k.startsWith(sk) && sk.length >= 5 && k.length <= sk.length + 4) { chips.add(s); }
    }
  }
  // Token matches for device tokens (handles package suffix differences, e.g. STM32F411CEU6 -> STM32F411CEUx)
  const tokens = extractDeviceTokens(c);
  for (const t of tokens) {
    const k = norm(t);
    if (k.length < 4) continue;
    if (byExact.has(k)) for (const s of byExact.get(k)) cands.add(s);
    if (k.length >= 6) {
      for (const s of officialSymbols) {
        const sk = norm(s.symbol);
        if (sk === k) { cands.add(s); continue; }
        if (sk.startsWith(k) && sk.length <= k.length + 6) { chips.add(s); continue; }
        if (k.startsWith(sk.slice(0, -1)) && sk.endsWith('X') && k.length <= sk.length + 1) { chips.add(s); continue; }
        if (k.startsWith(sk) && sk.length >= 6 && k.length <= sk.length + 4) chips.add(s);
      }
    }
  }
  const direct = [...new Set([...cands].map((s) => s.slug))];
  const chipsSlugs = [...new Set([...chips].map((s) => s.slug))].filter((x) => !direct.includes(x));
  const vendorSyms = [];
  for (const raw of [c.name, ...(c.aliases || []), ...tokens]) {
    const k = norm(raw);
    if (k.length < 4) continue;
    for (const v of vendorSymByNorm.get(k) || []) vendorSyms.push(v);
    for (const v of vendorAssets.symbols) {
      const vk = norm(v.name);
      if (vk === k || (k.length >= 6 && (vk.startsWith(k) || k.startsWith(vk)) && Math.abs(vk.length - k.length) <= 4)) vendorSyms.push(v);
    }
  }
  const uniqueVendorSyms = [...new Map(vendorSyms.map((v) => [v.file + '|' + v.name, v])).values()];
  // vendor footprints: match by name token
  const vFps = vendorAssets.footprints.filter((f) => {
    const fk = norm(f.name);
    return tokens.some((t) => { const k = norm(t); return k.length >= 5 && (fk.includes(k) || k.includes(fk)); });
  });
  return {
    slug: c.slug,
    name: c.name,
    directOfficialSymbols: direct,
    candidateChipSymbols: chipsSlugs.slice(0, 40),
    candidateChipCount: chipsSlugs.length,
    vendorSymbols: uniqueVendorSyms.slice(0, 40),
    vendorSymbolCount: uniqueVendorSyms.length,
    vendorFootprints: vFps.slice(0, 40),
    vendorFootprintCount: vFps.length,
  };
});

// ---------- Reports ----------
const symOk = officialSymbols.filter((s) => s.symbolExists).length;
const fpRefs = officialSymbols.filter((s) => s.footprintRef);
const fpOk = fpRefs.filter((s) => s.footprintFile).length;
const modelOk = officialSymbols.filter((s) => s.models.some((m) => m.exists)).length;
const modelAny = officialSymbols.filter((s) => s.models.length).length;

const summary = {
  generatedAt: new Date().toISOString(),
  scopeNote: 'Every microcontroller in the official KiCad symbol library (MCU_* families) plus vendor libraries and Schemarick MCU catalog cross-reference. No finite list of every MCU ever made exists.',
  official: {
    scope: 'All official KiCad MCU_* symbol families (5,428) plus RF_Module (85), CPU_NXP_IMX (18) and Timer_RTC (49) for cross-referenced ESP/Renesas/RTC parts',
    symbols: officialSymbols.length,
    symbolFilesPresent: symOk,
    withFootprintRef: fpRefs.length,
    footprintFilesPresent: fpOk,
    withModelRefs: modelAny,
    withModelFile: modelOk,
  },
  vendor: {
    symbols: vendorAssets.symbols.length,
    footprints: vendorAssets.footprints.length,
    models: vendorAssets.models.length,
    projectFiles: vendorAssets.projects.length,
    eagleLibs: vendorAssets.legacy.length,
    files: vendorFiles.length,
  },
  schemarick: {
    mcuEntries: appMcus.length,
    entriesWithDirectOfficialSymbol: mappedApp.filter((m) => m.directOfficialSymbols.length).length,
    entriesWithAnyOfficialSymbol: mappedApp.filter((m) => m.directOfficialSymbols.length || m.candidateChipCount).length,
    entriesWithVendorSymbol: mappedApp.filter((m) => m.vendorSymbolCount).length,
    entriesWithVendorFootprint: mappedApp.filter((m) => m.vendorFootprintCount).length,
  },
};

fs.writeFileSync(path.join(OUT, 'official-mcu-symbols.json'), JSON.stringify(officialSymbols, null, 1));
fs.writeFileSync(path.join(OUT, 'schemarick-mcu-mapping.json'), JSON.stringify(mappedApp, null, 1));
fs.writeFileSync(path.join(OUT, 'vendor-index.json'), JSON.stringify(vendorAssets, null, 1));
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
console.log('\nSample mapping:');
for (const s of ['arduino-uno', 'esp32-devkit', 'esp32-pico-d4', 'ic-esp32s3', 'pi-pico', 'ic-rp2350', 'stm32-bluepill', 'seeed-xiao-rp2040', 'esp32-c3-supermini', 'ic-esp32c6', 'teensy-40', 'ic-stm32f103c8']) {
  const m = mappedApp.find((x) => x.slug === s);
  console.log(s, '-> direct:', m.directOfficialSymbols.join(','), '| chips:', m.candidateChipCount, '| vendorSym:', m.vendorSymbolCount, '| vendorFp:', m.vendorFootprintCount);
}
