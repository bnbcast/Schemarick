/* Physical & commercial metadata for library parts: height, weight, ESD/MSL,
 * thermal parameters, license manifests and the coverage report
 * (hardening domain 17: 0823 / 0824 / 0842 / 0843 / 0844 / 0850). */
import { reportCaughtError } from './error-reporting.ts';

export interface CatalogMetaEntry {
  slug: string;
  name: string;
  cat?: string;
  specs?: Array<[string, string]>;
  params?: Record<string, unknown>;
  sim?: { behavior?: string };
  datasheet?: { url?: string; verified?: string | null; status?: string | null };
  lifecycle?: string;
  /** Long-form catalog documentation fields; thermal ratings are often stated there. */
  how?: string;
  lead?: string;
  wiringNote?: string;
  summary?: string;
  description?: string;
}

function specValue(entry: CatalogMetaEntry, re: RegExp): string | null {
  for (const row of entry.specs ?? []) if (Array.isArray(row) && re.test(String(row[0]))) return String(row[1]);
  return null;
}

function firstNumber(text: string | null | undefined): number | null {
  const m = /(-?\d+(?:\.\d+)?)/.exec(String(text ?? ''));
  return m ? Number(m[1]) : null;
}

/* ------------------------------------------------------------------ */
/* 0842: realistic height metadata                                    */
/* ------------------------------------------------------------------ */

/** Body height (mm) per package/body code, tallest dimension of the package. */
export const PACKAGE_HEIGHT_MM: ReadonlyArray<{ rx: RegExp; heightMm: number }> = [
  { rx: /^0201\b/i, heightMm: 0.3 },
  { rx: /^0402\b/i, heightMm: 0.5 },
  { rx: /^0603\b/i, heightMm: 0.8 },
  { rx: /^0805\b/i, heightMm: 1.0 },
  { rx: /^1206\b/i, heightMm: 1.1 },
  { rx: /^1210\b/i, heightMm: 1.4 },
  { rx: /^Disc\b/i, heightMm: 3.5 },
  { rx: /^Radial\b/i, heightMm: 7.0 },
  { rx: /^SMD V-chip\b/i, heightMm: 6.0 },
  { rx: /^Box\b/i, heightMm: 5.0 },
  { rx: /^Axial\b/i, heightMm: 2.5 },
  { rx: /^Metal oxide axial\b/i, heightMm: 2.5 },
  { rx: /^Ceramic power\b/i, heightMm: 4.0 },
  { rx: /^Case A\b/i, heightMm: 1.6 },
  { rx: /^Case B\b/i, heightMm: 1.9 },
  { rx: /^Case C\b/i, heightMm: 2.5 },
  { rx: /^Case D\b/i, heightMm: 2.8 },
  { rx: /^(DIP|PDIP|SOIC|TSSOP|SSOP|MSOP|QFN|QFP|LQFP|BGA|SOT|TO-)/i, heightMm: 1.6 }
];

const CATEGORY_DEFAULT_HEIGHT_MM: Record<string, number> = {
  'Passive Components': 1.0,
  'Microcontrollers': 5.0,
  'Sensors': 3.0,
  'Actuators & Displays': 6.0,
  'Power & Modules': 8.0,
  'Phones & Computers': 10.0
};

/** Keyword hints for named modules before falling back to a category default. */
const PART_HEIGHT_HINTS: ReadonlyArray<{ rx: RegExp; heightMm: number }> = [
  { rx: /\b(arduino|nodemcu|esp32-devkit|pico|bluepill|board)\b/i, heightMm: 12 },
  { rx: /\b(servo|stepper|dc motor|motor)\b/i, heightMm: 25 },
  { rx: /\brelay\b/i, heightMm: 16 },
  { rx: /\blcd\b/i, heightMm: 10 },
  { rx: /\b(oled|display)\b/i, heightMm: 5 },
  { rx: /\b(dht|bme|mpu|pir|hc-sr|mq-|sonar|ultrasonic|sensor)\b/i, heightMm: 8 },
  { rx: /\bled\b/i, heightMm: 8.6 },
  { rx: /\bbuzzer\b/i, heightMm: 10 },
  { rx: /\b(potentiometer|pushbutton|button)\b/i, heightMm: 8 },
  { rx: /\b(ne555|sn74|74hc|shift register)\b/i, heightMm: 4 },
  { rx: /\b(cpu|processor)\b/i, heightMm: 45 },
  { rx: /\b(gpu|graphics card)\b/i, heightMm: 40 },
  { rx: /\b(dimm|sodimm|memory|ram)\b/i, heightMm: 32 },
  { rx: /\b(ssd|nvme|m\.2)\b/i, heightMm: 5 },
  { rx: /\b(hdd|hard drive)\b/i, heightMm: 26 },
  { rx: /\b(laptop|notebook|macbook)\b/i, heightMm: 22 },
  { rx: /\b(phone|iphone|galaxy|smartphone)\b/i, heightMm: 9 },
  { rx: /\b(motherboard|mainboard)\b/i, heightMm: 35 },
  { rx: /\b(psu|power supply|atx)\b/i, heightMm: 86 },
  { rx: /\b(case|chassis|tower)\b/i, heightMm: 450 },
  { rx: /\b(monitor)\b/i, heightMm: 50 },
  { rx: /\b(keyboard)\b/i, heightMm: 30 },
  { rx: /\b(mouse)\b/i, heightMm: 40 },
  { rx: /\b(battery|cell)\b/i, heightMm: 30 },
  { rx: /\b(solar)\b/i, heightMm: 5 }
];

export interface HeightResolution {
  heightMm: number;
  source: 'explicit' | 'package' | 'category';
}

/** Resolve a part height from an explicit spec, then package code, then category default. */
export function resolvePartHeightMm(entry: CatalogMetaEntry): HeightResolution | null {
  const explicit = firstNumber(specValue(entry, /^(height|body height|thickness)$/i))
    ?? firstNumber(typeof entry.params?.heightMm === 'number' ? String(entry.params.heightMm) : specValue(entry, /height/i));
  if (explicit !== null && explicit > 0) return { heightMm: round(explicit), source: 'explicit' };
  const pkg = typeof entry.params?.pkg === 'string' ? entry.params.pkg : specValue(entry, /^(package|case)$/i);
  if (pkg) {
    for (const rule of PACKAGE_HEIGHT_MM) if (rule.rx.test(pkg)) return { heightMm: rule.heightMm, source: 'package' };
  }
  const hintText = `${entry.slug} ${entry.name}`;
  for (const hint of PART_HEIGHT_HINTS) if (hint.rx.test(hintText)) return { heightMm: hint.heightMm, source: 'category' };
  const fallback = CATEGORY_DEFAULT_HEIGHT_MM[entry.cat ?? ''];
  return fallback !== undefined ? { heightMm: fallback, source: 'category' } : null;
}

export interface HeightCoverage {
  total: number;
  resolved: number;
  unresolved: string[];
  bySource: Record<HeightResolution['source'], number>;
}

/** Audit height metadata coverage for a catalog. */
export function auditHeightMetadata(entries: readonly CatalogMetaEntry[]): HeightCoverage {
  const bySource: HeightCoverage['bySource'] = { explicit: 0, package: 0, category: 0 };
  const unresolved: string[] = [];
  for (const entry of entries) {
    const res = resolvePartHeightMm(entry);
    if (res) bySource[res.source]++;
    else unresolved.push(entry.slug);
  }
  return { total: entries.length, resolved: entries.length - unresolved.length, unresolved, bySource };
}

/* ------------------------------------------------------------------ */
/* 0843: weight estimates & board mass rollup                         */
/* ------------------------------------------------------------------ */

/** Approximate package body footprint (mm) and density (g/cm³) for mass estimates. */
const PACKAGE_MASS_HINTS: ReadonlyArray<{ rx: RegExp; l: number; w: number; density: number }> = [
  { rx: /^0201\b/i, l: 0.6, w: 0.3, density: 3.0 },
  { rx: /^0402\b/i, l: 1.0, w: 0.5, density: 3.0 },
  { rx: /^0603\b/i, l: 1.6, w: 0.8, density: 3.0 },
  { rx: /^0805\b/i, l: 2.0, w: 1.25, density: 3.0 },
  { rx: /^1206\b/i, l: 3.2, w: 1.6, density: 3.0 },
  { rx: /^1210\b/i, l: 3.2, w: 2.5, density: 3.0 },
  { rx: /^Disc\b/i, l: 5.0, w: 5.0, density: 3.0 },
  { rx: /^Radial\b/i, l: 6.3, w: 6.3, density: 1.2 },
  { rx: /^SMD V-chip\b/i, l: 6.3, w: 6.3, density: 1.2 },
  { rx: /^Box\b/i, l: 10.0, w: 5.0, density: 1.2 },
  { rx: /^Axial\b/i, l: 6.0, w: 2.5, density: 2.5 },
  { rx: /^Case [ABCD]\b/i, l: 3.5, w: 2.8, density: 8.0 }
];

const CATEGORY_DEFAULT_WEIGHT_G: Record<string, number> = {
  'Passive Components': 0.05,
  'Microcontrollers': 5,
  'Sensors': 1,
  'Actuators & Displays': 5,
  'Power & Modules': 20,
  'Phones & Computers': 100
};

/** Estimate part mass in grams from package body volume × material density. */
export function estimatePartWeightG(entry: CatalogMetaEntry): { grams: number; source: 'package' | 'category' } | null {
  const height = resolvePartHeightMm(entry);
  const pkg = typeof entry.params?.pkg === 'string' ? entry.params.pkg : specValue(entry, /^(package|case)$/i);
  if (pkg && height) {
    const hint = PACKAGE_MASS_HINTS.find((h) => h.rx.test(pkg));
    if (hint) {
      const volumeCm3 = (hint.l * hint.w * height.heightMm) / 1000;
      return { grams: round(volumeCm3 * hint.density, 4), source: 'package' };
    }
  }
  const fallback = CATEGORY_DEFAULT_WEIGHT_G[entry.cat ?? ''];
  return fallback !== undefined ? { grams: fallback, source: 'category' } : null;
}

export interface BoardMassRollup {
  totalGrams: number;
  perPart: Array<{ slug: string; qty: number; grams: number | null; extended: number | null }>;
  unknown: string[];
}

/** Total board mass rollup (aerospace/robotics projects); unknown parts are listed, never zeroed. */
export function rollupBoardMassG(items: ReadonlyArray<{ entry: CatalogMetaEntry; qty: number }>): BoardMassRollup {
  const perPart: BoardMassRollup['perPart'] = [];
  const unknown: string[] = [];
  let total = 0;
  for (const { entry, qty } of items) {
    const est = estimatePartWeightG(entry);
    const n = Math.max(0, Math.floor(qty));
    if (!est) { unknown.push(entry.slug); perPart.push({ slug: entry.slug, qty: n, grams: null, extended: null }); continue; }
    const extended = est.grams * n;
    total += extended;
    perPart.push({ slug: entry.slug, qty: n, grams: est.grams, extended: round(extended, 4) });
  }
  return { totalGrams: round(total, 4), perPart, unknown };
}

/* ------------------------------------------------------------------ */
/* 0844: ESD / MSL tags → assembly notes                              */
/* ------------------------------------------------------------------ */

export type MslLevel = '1' | '2' | '2a' | '3' | '4' | '5' | '5a' | '6';
export type EsdClass = '0' | '1A' | '1B' | '2' | '3A' | '3B' | '4';

export interface EsdMslTag {
  esdClass?: EsdClass;
  msl?: MslLevel;
  source: 'explicit' | 'category';
}

const MSL_VALUES: readonly MslLevel[] = ['1', '2', '2a', '3', '4', '5', '5a', '6'];
const ESD_VALUES: readonly EsdClass[] = ['0', '1A', '1B', '2', '3A', '3B', '4'];

/** Read explicit ESD/MSL tags, falling back to conservative category defaults for ICs. */
export function esdMslForPart(entry: CatalogMetaEntry): EsdMslTag | null {
  const mslRaw = (typeof entry.params?.msl === 'string' ? entry.params.msl : specValue(entry, /^(MSL|moisture)/i))?.trim().toLowerCase();
  const esdRaw = (typeof entry.params?.esdClass === 'string' ? entry.params.esdClass : specValue(entry, /^(ESD|HBM)/i))?.trim().toUpperCase();
  const msl = MSL_VALUES.find((v) => v === mslRaw);
  const esdClass = ESD_VALUES.find((v) => v === esdRaw);
  if (msl || esdClass) return { ...(msl ? { msl } : {}), ...(esdClass ? { esdClass } : {}), source: 'explicit' };
  if (entry.cat === 'Microcontrollers' || /^(opamp|regulator|buck|ne555|shift|transistor)$/.test(entry.sim?.behavior ?? '')) {
    return { msl: '3', esdClass: '1B', source: 'category' };
  }
  if (entry.cat === 'Passive Components') return { msl: '1', source: 'category' };
  return null;
}

/** Human-readable assembly notes for sensitive ICs (empty for non-sensitive parts). */
export function assemblyNotesForPart(entry: CatalogMetaEntry): string[] {
  const tag = esdMslForPart(entry);
  if (!tag) return [];
  const notes: string[] = [];
  if (tag.msl && tag.msl !== '1') notes.push(`${entry.slug}: MSL ${tag.msl} - keep sealed until reflow; bake if the humidity indicator shows exposure.`);
  if (tag.esdClass) notes.push(`${entry.slug}: ESD class ${tag.esdClass} - grounded wrist strap and ionized bench required.`);
  return notes;
}

/* ------------------------------------------------------------------ */
/* 0824: thermal parameter presence                                   */
/* ------------------------------------------------------------------ */

export interface ThermalParams {
  thetaJaCPerW: number | null;
  thetaJcCPerW: number | null;
}

/** Extract θJA / θJC from spec rows, params, or the long-form catalog text. */
export function thermalParamsFor(entry: CatalogMetaEntry): ThermalParams {
  const text = [entry.how, entry.lead, entry.wiringNote, entry.summary, entry.description]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join('\n');
  const fromText = (kind: 'JA' | 'JC'): number | null => {
    const match = new RegExp(`θ\\s*${kind}[^.\\n]{0,48}?(\\d+(?:\\.\\d+)?)\\s*(?:°\\s*C|C|K)\\s*\\/\\s*W`, 'i').exec(text);
    return match?.[1] !== undefined ? Number(match[1]) : null;
  };
  const ja = firstNumber(typeof entry.params?.thetaJa === 'number' ? String(entry.params.thetaJa) : specValue(entry, /(θJA|theta\s*JA|thermal resistance.*junction.*ambient)/i)) ?? fromText('JA');
  const jc = firstNumber(typeof entry.params?.thetaJc === 'number' ? String(entry.params.thetaJc) : specValue(entry, /(θJC|theta\s*JC|thermal resistance.*junction.*case)/i)) ?? fromText('JC');
  return { thetaJaCPerW: ja, thetaJcCPerW: jc };
}

const THERMAL_REQUIRED_BEHAVIORS = new Set(['regulator', 'buck', 'transistor', 'diode']);

/** Parts that must publish thermal resistance: regulators, MOSFETs and LEDs. */
export function requiresThermalParams(entry: CatalogMetaEntry): boolean {
  const behavior = entry.sim?.behavior ?? '';
  if (THERMAL_REQUIRED_BEHAVIORS.has(behavior)) return true;
  return /\b(regulator|mosfet|led|ldo|dc-dc|buck|boost)\b/i.test(`${entry.slug} ${entry.name}`);
}

export interface ThermalAudit {
  required: string[];
  missing: string[];
  ok: boolean;
}

/** Verify θJA/θJC are populated for every power regulator, MOSFET and LED. */
export function auditThermalMetadata(entries: readonly CatalogMetaEntry[]): ThermalAudit {
  const required = entries.filter(requiresThermalParams).map((e) => e.slug);
  const missing = entries.filter((e) => requiresThermalParams(e) && (!thermalParamsFor(e).thetaJaCPerW || !thermalParamsFor(e).thetaJcCPerW)).map((e) => e.slug);
  return { required, missing, ok: missing.length === 0 };
}

/* ------------------------------------------------------------------ */
/* 0823: license / attribution metadata                               */
/* ------------------------------------------------------------------ */

export type LibraryAssetKind = 'datasheet' | 'symbol' | 'footprint' | 'model3d';

export interface LibraryAssetLicense {
  assetId: string;
  kind: LibraryAssetKind;
  /** SPDX id, `vendor-hosted` for linked datasheets, or `proprietary`. */
  license: string;
  attribution?: string;
  sourceUrl?: string;
  redistributed: boolean;
}

export interface LicenseAudit {
  ok: boolean;
  errors: string[];
  byKind: Record<LibraryAssetKind, number>;
}

/**
 * Build the license/attribution manifest for every catalog asset: per-part symbol
 * and footprint (MIT, project-owned), unique datasheet links (vendor-hosted, never
 * redistributed) and any bundled 3D model reference.
 */
export function buildCatalogAssetLicenseManifest(entries: readonly CatalogMetaEntry[]): LibraryAssetLicense[] {
  const assets: LibraryAssetLicense[] = [];
  const datasheets = new Set<string>();
  for (const entry of entries) {
    assets.push({ assetId: `${entry.slug}:symbol`, kind: 'symbol', license: 'MIT', attribution: 'Schemarick Studio', redistributed: true });
    assets.push({ assetId: `${entry.slug}:footprint`, kind: 'footprint', license: 'MIT', attribution: 'Schemarick Studio', redistributed: true });
    const url = entry.datasheet?.url;
    if (url && !datasheets.has(url)) {
      datasheets.add(url);
      let host = 'unknown';
      try { host = new URL(url).hostname; } catch (caught) { reportCaughtError('studio-library-metadata', caught); /* keep unknown */ }
      assets.push({ assetId: url, kind: 'datasheet', license: 'vendor-hosted', attribution: `Vendor document hosted by ${host}; linked, not redistributed`, sourceUrl: url, redistributed: false });
    }
    if (typeof entry.params?.model3d === 'string' && entry.params.model3d) {
      assets.push({ assetId: `${entry.slug}:model3d`, kind: 'model3d', license: 'proprietary', attribution: `3D model supplied by ${entry.params.model3d}`, sourceUrl: entry.params.model3d, redistributed: false });
    }
  }
  return assets;
}

/**
 * Validate license metadata: every asset needs a license, redistributed assets need
 * attribution, and linked datasheets must point at an https vendor URL.
 */
export function auditLicenseManifest(assets: readonly LibraryAssetLicense[]): LicenseAudit {
  const errors: string[] = [];
  const byKind: Record<LibraryAssetKind, number> = { datasheet: 0, symbol: 0, footprint: 0, model3d: 0 };
  const seen = new Set<string>();
  for (const asset of assets) {
    byKind[asset.kind]++;
    const id = `${asset.kind}:${asset.assetId}`;
    if (seen.has(id)) errors.push(`Duplicate asset ${id}`);
    seen.add(id);
    if (!asset.license || !/^(MIT|Apache-2\.0|BSD-\d-Clause|CC0-1\.0|CC-BY-[0-9.]+|proprietary|vendor-hosted)$/i.test(asset.license)) {
      errors.push(`${id}: missing or unrecognized license "${asset.license}"`);
    }
    if (asset.redistributed && !asset.attribution) errors.push(`${id}: redistributed asset requires attribution`);
    if (asset.kind === 'datasheet') {
      if (!asset.sourceUrl || !/^https:\/\//i.test(asset.sourceUrl)) errors.push(`${id}: datasheet source must be an https URL`);
      if (asset.redistributed && !/^(CC-|MIT|Apache|BSD)/i.test(asset.license)) errors.push(`${id}: vendor datasheet may not be redistributed under "${asset.license}"`);
    }
  }
  return { ok: errors.length === 0, errors, byKind };
}

/* ------------------------------------------------------------------ */
/* 0850: verified library coverage report                              */
/* ------------------------------------------------------------------ */

export interface LibraryCoverageReport {
  totalParts: number;
  datasheetVerified: { count: number; pct: number; definition: string };
  ipc7351: { count: number; pct: number; definition: string };
  model3d: { count: number; pct: number; definition: string };
  spice: { count: number; pct: number; definition: string };
  heightMetadata: { count: number; pct: number };
  lifecycle: Record<string, number>;
}

const IPC_PACKAGE_RE = /^(0201|0402|0603|0805|1206|1210)\b/i;
const SPICE_BEHAVIORS = new Set(['resistor', 'capacitor', 'inductor', 'diode', 'transistor', 'opamp', 'comparator', 'regulator', 'buck', 'battery', 'ne555']);

/**
 * Build the verified coverage report. Each percentage has an explicit definition
 * so a low datasheet-verified number is never mistaken for link health.
 */
export function buildLibraryCoverageReport(entries: readonly CatalogMetaEntry[]): LibraryCoverageReport {
  const total = entries.length;
  const pct = (n: number): number => (total === 0 ? 0 : Math.round((n / total) * 10000) / 100);
  const datasheetVerified = entries.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.datasheet?.verified ?? '')).length;
  const ipc7351 = entries.filter((e) => IPC_PACKAGE_RE.test(typeof e.params?.pkg === 'string' ? e.params.pkg : specValue(e, /^(package|case)$/i) ?? '')).length;
  const model3d = entries.filter((e) => Boolean(e.params?.model3d ?? specValue(e, /^3D model$/i))).length;
  const spice = entries.filter((e) => SPICE_BEHAVIORS.has(e.sim?.behavior ?? '') && !/^none$/.test(e.sim?.behavior ?? '')).length;
  const height = auditHeightMetadata(entries).resolved;
  const lifecycle: Record<string, number> = {};
  for (const e of entries) lifecycle[e.lifecycle ?? 'Custom'] = (lifecycle[e.lifecycle ?? 'Custom'] ?? 0) + 1;
  return {
    totalParts: total,
    datasheetVerified: { count: datasheetVerified, pct: pct(datasheetVerified), definition: 'entries whose datasheet carries a verified date (vendor PDF checked)' },
    ipc7351: { count: ipc7351, pct: pct(ipc7351), definition: 'entries on a package code with an IPC-7351 land-pattern model (0201-1210 chip)' },
    model3d: { count: model3d, pct: pct(model3d), definition: 'entries with a bundled 3D model reference' },
    spice: { count: spice, pct: pct(spice), definition: 'entries bound to a SPICE-simulatable primitive behavior' },
    heightMetadata: { count: height, pct: pct(height) },
    lifecycle
  };
}

function round(v: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}
