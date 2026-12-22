// SPDX-License-Identifier: MIT
/* Shared lazy loader for Schemarick's unified EDA expansion pack:
 * - 22,910 official EDA symbols (loaded from `kicad-pack/catalog/kicad-official-*.json.gz`
 *   with automatic fallback to `kicad-pack/schb/kicad-official-00.bin`)
 * - 1,248 real 1:1 .glb 3D CAD models (loaded from `kicad-pack/models-manifest.json`:
 *   EDA packages, SparkFun, Adafruit, Espressif, Seeed Studio)
 * - Cross-links 13,333+ symbols directly to their matching 1:1 3D CAD package model.
 *
 * Normalizes every `kicad-` slug prefix to `eda-` for clean, unified `/c/eda-*` URLs.
 */
import { fetchShardIndex, loadSchbShard } from './library-shard-loader.ts';
import type { IndexedComponent } from '../catalog.ts';
import type { PinDef } from '../types/schemarick.d.ts';

interface EdaPinRecord {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly desc?: string;
}

interface EdaDatasheetRecord {
  readonly label?: string;
  readonly url?: string;
  readonly status?: string;
}

export interface EdaCatalogRecord {
  readonly slug: string;
  readonly name: string;
  readonly cat: 'EDA';
  readonly subcat: string;
  readonly kind: 'symbol' | '3d-model';
  readonly pinCount: number;
  readonly pins: readonly EdaPinRecord[];
  readonly summary: string;
  readonly specs: ReadonlyArray<readonly [string, string]>;
  readonly datasheet?: EdaDatasheetRecord;
  readonly footprint?: string;
  readonly library?: string;
  readonly voltage?: string;
  readonly lifecycle?: string;
  readonly source?: string;
  readonly sourceUrl?: string;
  readonly license?: string;
  readonly modelFile?: string;
  readonly modelSourceUrl?: string;
  readonly dimsMm?: readonly [number, number, number];
}

interface RawManifestItem {
  package?: string;
  footprintRef?: string;
  symbolCount?: number;
  file?: string;
  widthMm?: number;
  depthMm?: number;
  heightMm?: number;
  source?: string;
  sourceUrl?: string;
  license?: string;
}

interface RawShardPart {
  slug?: string;
  name?: string;
  cat?: string;
  summary?: string;
  pins?: Array<{ id?: string; name?: string; type?: string; desc?: string }>;
  specs?: Array<[string, string]>;
  datasheet?: { label?: string; url?: string; status?: string };
  lifecycle?: string;
  source?: string;
}

const SUBCAT_LABELS: Record<string, string> = {
  mcu: 'Microcontrollers',
  regulator: 'Voltage Regulators',
  connector: 'Connectors',
  converter: 'Power Converters',
  transistor: 'Transistors',
  diode: 'Diodes',
  amplifier: 'Amplifiers & Op-Amps',
  sensor: 'Sensors',
  interface: 'Interfaces & Transceivers',
  power: 'Power Management',
  rf: 'RF & Wireless',
  analog: 'Analog ICs',
  device: 'Passives & Discrete',
  driver: 'Drivers & Bridges',
  '74xx': '74xx Logic ICs',
  '4xxx': '4000-Series CMOS',
  isolator: 'Isolators & Optocouplers',
  relay: 'Relays',
  reference: 'Voltage References',
  memory: 'Memory & Storage',
  fpga: 'FPGAs & CPLDs',
  audio: 'Audio ICs',
  battery: 'Battery Management',
  comparator: 'Comparators',
  cpld: 'FPGAs & CPLDs',
  cpu: 'Processors & CPUs',
  display: 'Displays & Drivers',
  dsp: 'DSPs',
  filter: 'Filters',
  graphic: 'Graphics & Video',
  led: 'LEDs & Optoelectronics',
  logic: 'Logic ICs',
  mechanical: 'Mechanical & Hardware',
  motor: 'Motor Control',
  oscillator: 'Oscillators & Crystals',
  potentiometer: 'Potentiometers',
  simulation: 'SPICE Primitives',
  switch: 'Switches',
  timer: 'Timers & Clocks',
  transformer: 'Transformers & Magnetics',
  triac: 'Triacs & Thyristors',
  valve: 'Vacuum Tubes',
  video: 'Graphics & Video'
};

function formatSubcat(rawCat?: string): string {
  const key = (rawCat ?? '').trim().toLowerCase();
  if (!key) return 'EDA Symbols';
  if (SUBCAT_LABELS[key]) return SUBCAT_LABELS[key]!;
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function classifyEdaPin(pin: { id?: string; name?: string; type?: string; desc?: string }): EdaPinRecord {
  const id = String(pin.id ?? '').trim() || '1';
  const name = String(pin.name ?? id).trim() || id;
  const upper = name.toUpperCase();
  const rawType = String(pin.type ?? 'signal').toLowerCase();

  let type = 'signal';
  let desc = pin.desc || '';

  if (/^(GND|VSS|AVSS|DVSS|DGND|AGND|PGND|VEE|COM|EP|PAD|THERMAL)/.test(upper)) {
    type = 'gnd';
    if (!desc) desc = 'Ground / reference return';
  } else if (/^(VCC|VDD|AVDD|DVDD|VBAT|VBUS|VIN|VOUT|3V3|5V|VREF|PVDD|IOVDD|VCORE|VREG|V\+|V-)/.test(upper) || rawType === 'power') {
    type = 'power';
    if (!desc) desc = 'Power supply rail';
  } else if (/(SDA|SCL|I2C)/.test(upper)) {
    type = 'i2c';
    if (!desc) desc = 'I2C serial bus';
  } else if (/(MOSI|MISO|SCK|SCLK|SDO|SDI|CS#|nCS|SS|SPI)/.test(upper)) {
    type = 'spi';
    if (!desc) desc = 'SPI serial bus';
  } else if (/(TXD|RXD|UART|USART|CTS|RTS|TX|RX)/.test(upper) && !/^VTX/.test(upper)) {
    type = 'uart';
    if (!desc) desc = 'UART serial interface';
  } else if (/(PWM|TIM|OC[1-4])/.test(upper)) {
    type = 'pwm';
    if (!desc) desc = 'PWM / timer output';
  } else if (/(ADC|AIN|IN[+-]|V_IN|AN\d|SENSE|FB|COMP)/.test(upper) || rawType === 'analog') {
    type = 'analog-in';
    if (!desc) desc = 'Analog input / sense';
  } else if (rawType === 'digital' || /^(PA|PB|PC|PD|PE|PF|PG|GPIO|IO|D\d|Q\d|Y\d|A\d|B\d|CLK|RST|NRST|EN|OE|WE|CE)/.test(upper)) {
    type = 'digital';
    if (!desc) desc = 'Digital I/O or control';
  } else {
    type = 'signal';
    if (!desc) desc = 'Signal terminal';
  }

  return { id, name, type, desc };
}

function extractVoltage(summary: string, name: string): string | undefined {
  const txt = `${summary} ${name}`;
  const range = txt.match(/(\d+(?:\.\d+)?)\s*(?:V|v)?\s*(?:to|-|–|~)\s*(\d+(?:\.\d+)?)\s*V\b/);
  if (range) return `${range[1]}–${range[2]} V`;
  const single = txt.match(/\b(\d+(?:\.\d+)?)\s*V(?:\b|DC)/);
  if (single) return `${single[1]} V`;
  return undefined;
}

function shortPackageName(footprint?: string): string | undefined {
  if (!footprint) return undefined;
  const afterColon = footprint.includes(':') ? footprint.split(':').slice(1).join(':') : footprint;
  return afterColon.replace(/_/g, ' ').trim() || undefined;
}

async function fetchGzipJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  // Some dev servers or CDNs transparently decompress .json.gz and set Content-Encoding.
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const contentEnc = (res.headers.get('content-encoding') || '').toLowerCase();
  if (contentEnc.includes('gzip') || contentType.includes('application/json')) {
    try {
      return (await res.clone().json()) as T;
    } catch {
      // Fall through to manual gzip decompression
    }
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) {
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  }
  if (typeof DecompressionStream !== 'function') return null;
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const text = await new Response(stream).text();
  return JSON.parse(text) as T;
}

export function normalizeEdaSlug(rawSlug: string): string {
  const clean = rawSlug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (clean.startsWith('kicad-')) return `eda-${clean.slice(6)}`;
  return clean.startsWith('eda-') ? clean : `eda-${clean}`;
}

let cachedPromise: Promise<EdaCatalogRecord[]> | null = null;
let cachedRecords: EdaCatalogRecord[] | null = null;
let cachedBySlug: Map<string, EdaCatalogRecord> | null = null;
let cachedBySubcat: Map<string, EdaCatalogRecord[]> | null = null;

function indexRecords(records: EdaCatalogRecord[]): void {
  const bySlugMap = new Map<string, EdaCatalogRecord>();
  const bySubMap = new Map<string, EdaCatalogRecord[]>();
  for (const r of records) {
    bySlugMap.set(r.slug, r);
    let arr = bySubMap.get(r.subcat);
    if (!arr) {
      arr = [];
      bySubMap.set(r.subcat, arr);
    }
    arr.push(r);
  }
  cachedRecords = records;
  cachedBySlug = bySlugMap;
  cachedBySubcat = bySubMap;
}

/** Load all EDA symbols + 3D CAD models once (lazy, memoized singleton). */
export function loadAllEdaEntries(baseUrl?: string): Promise<EdaCatalogRecord[]> {
  if (cachedPromise) return cachedPromise;
  const base = (baseUrl ?? `${import.meta.env.BASE_URL ?? '/'}kicad-pack`).replace(/\/+$/, '');
  cachedPromise = (async () => {
    const out: EdaCatalogRecord[] = [];
    const seen = new Set<string>();

    // 1. Load 1,248 real 1:1 3D CAD models first so we can cross-link symbols -> 3D models by footprintRef
    const modelByFootprint = new Map<string, RawManifestItem>();
    let manifestItems: RawManifestItem[] = [];
    try {
      const res = await fetch(`${base}/models-manifest.json`);
      if (res.ok) {
        const parsed = (await res.json()) as RawManifestItem[];
        if (Array.isArray(parsed)) {
          manifestItems = parsed;
          for (const m of parsed) {
            if (m.footprintRef) modelByFootprint.set(m.footprintRef, m);
          }
        }
      }
    } catch (err) {
      console.warn('EDA 3D models manifest unavailable:', err);
    }

    // 2. Load 22,910 official EDA symbols from rich .json.gz shards (real pins, summaries, footprints, datasheets)
    let loadedRichSymbols = false;
    try {
      const idx = await fetchShardIndex(base);
      if (idx.shards.length > 0) {
        const shardArrays = await Promise.all(
          idx.shards.map((s) => fetchGzipJson<RawShardPart[]>(`${base}/${s.file}`).catch(() => null))
        );
        const validShards = shardArrays.filter((a): a is RawShardPart[] => Array.isArray(a) && a.length > 0);
        if (validShards.length > 0) {
          loadedRichSymbols = true;
          for (const parts of validShards) {
            for (const raw of parts) {
              const rawSlug = raw.slug || raw.name || '';
              if (!rawSlug) continue;
              const slug = normalizeEdaSlug(rawSlug);
              if (seen.has(slug)) continue;
              seen.add(slug);

              const name = String(raw.name || rawSlug).trim();
              const subcat = formatSubcat(raw.cat);
              const rawSpecs: Array<[string, string]> = Array.isArray(raw.specs) ? raw.specs.map(([k, v]) => [String(k), String(v)]) : [];
              const footprint = rawSpecs.find(([k]) => k === 'Footprint')?.[1];
              const library = rawSpecs.find(([k]) => k === 'Library')?.[1];
              const pins = Array.isArray(raw.pins) ? raw.pins.map(classifyEdaPin) : [];
              const summary = (raw.summary && raw.summary.trim())
                ? raw.summary.trim()
                : `${subcat} component${footprint ? ` (${shortPackageName(footprint)})` : ''}.`;
              const voltage = extractVoltage(summary, name);

              const matchedModel = footprint ? modelByFootprint.get(footprint) : undefined;
              const w = Number(matchedModel?.widthMm ?? 0);
              const d = Number(matchedModel?.depthMm ?? 0);
              const h = Number(matchedModel?.heightMm ?? 0);
              const dimsMm = w > 0 && d > 0 && h > 0 ? ([w, d, h] as const) : undefined;

              const specs: Array<[string, string]> = [];
              if (library) specs.push(['Library', library]);
              specs.push(['Subcategory', subcat]);
              if (footprint) specs.push(['Footprint', footprint]);
              const pkg = shortPackageName(footprint);
              if (pkg && pkg !== footprint) specs.push(['Package', pkg]);
              if (voltage) specs.push(['Supply Voltage', voltage]);
              if (pins.length > 0) specs.push(['Pin Count', String(pins.length)]);
              if (dimsMm) specs.push(['3D Body Size', `${dimsMm[0].toFixed(2)} × ${dimsMm[1].toFixed(2)} × ${dimsMm[2].toFixed(2)} mm`]);
              if (matchedModel?.file) specs.push(['3D CAD Model', 'Verified 1:1 GLB']);
              if (raw.lifecycle) specs.push(['Lifecycle', raw.lifecycle]);
              specs.push(['License', 'CC-BY-SA-4.0']);

              const dsUrl = raw.datasheet?.url && raw.datasheet.url !== '~' ? raw.datasheet.url : undefined;
              const datasheet: EdaDatasheetRecord | undefined = dsUrl
                ? { label: raw.datasheet?.label || `${name} Datasheet`, url: dsUrl, status: raw.datasheet?.status || 'pdf' }
                : undefined;

              out.push({
                slug,
                name,
                cat: 'EDA',
                subcat,
                kind: 'symbol',
                pinCount: pins.length,
                pins,
                summary,
                specs,
                ...(datasheet ? { datasheet } : {}),
                ...(footprint ? { footprint } : {}),
                ...(library ? { library } : {}),
                ...(voltage ? { voltage } : {}),
                ...(raw.lifecycle ? { lifecycle: raw.lifecycle } : {}),
                ...(raw.source ? { source: raw.source } : {}),
                license: 'CC-BY-SA-4.0',
                ...(matchedModel?.file ? { modelFile: matchedModel.file } : {}),
                ...(matchedModel?.sourceUrl ? { modelSourceUrl: matchedModel.sourceUrl } : {}),
                ...(dimsMm ? { dimsMm } : {})
              });
            }
          }
        }
      }

      // Fallback to SCHB v1 binary index if .json.gz shards could not be loaded
      if (!loadedRichSymbols && idx.schb[0]) {
        const binParts = await loadSchbShard(base, idx.schb[0]);
        for (const bp of binParts) {
          const slug = normalizeEdaSlug(bp.slug);
          if (seen.has(slug)) continue;
          seen.add(slug);
          out.push({
            slug,
            name: bp.name,
            cat: 'EDA',
            subcat: 'EDA Symbols',
            kind: 'symbol',
            pinCount: bp.pinCount,
            pins: [],
            summary: `${bp.pinCount} pins — verified EDA symbol reference.`,
            specs: [['Pin Count', String(bp.pinCount)], ['License', 'CC-BY-SA-4.0']],
            license: 'CC-BY-SA-4.0'
          });
        }
      }
    } catch (err) {
      console.warn('EDA symbol shard pack unavailable:', err);
    }

    // 3. Append the 1,248 standalone 1:1 3D CAD package & maker board models
    for (const m of manifestItems) {
      const pkg = m.package || m.footprintRef || '';
      if (!pkg) continue;
      const slug = normalizeEdaSlug(`3d-${pkg}`);
      if (seen.has(slug)) continue;
      seen.add(slug);
      const w = Number(m.widthMm ?? 0);
      const d = Number(m.depthMm ?? 0);
      const h = Number(m.heightMm ?? 0);
      const dimsMm = w > 0 && d > 0 && h > 0 ? ([w, d, h] as const) : undefined;
      const dimsLabel = dimsMm ? `${w.toFixed(2)} × ${d.toFixed(2)} × ${h.toFixed(2)} mm` : '1:1 CAD';
      const srcLabel = m.source ? m.source.split(':')[0] : 'EDA';
      const fpRef = m.footprintRef || pkg;
      const specs: Array<[string, string]> = [
        ['Package', shortPackageName(fpRef) || pkg],
        ['Footprint', fpRef],
        ['Dimensions', dimsLabel],
        ['Source', srcLabel || 'EDA'],
        ...(m.symbolCount ? [['Linked Symbols', m.symbolCount.toLocaleString()] as [string, string]] : []),
        ['License', m.license || 'CC-BY-SA-4.0']
      ];
      out.push({
        slug,
        name: fpRef,
        cat: 'EDA',
        subcat: '3D CAD Models',
        kind: '3d-model',
        pinCount: 0,
        pins: [],
        summary: `Real 1:1 3D CAD model (${dimsLabel}) from ${srcLabel}.`,
        specs,
        footprint: fpRef,
        ...(m.source ? { source: m.source } : {}),
        ...(m.sourceUrl ? { sourceUrl: m.sourceUrl } : {}),
        ...(m.license ? { license: m.license } : {}),
        ...(m.file ? { modelFile: m.file } : {}),
        ...(m.sourceUrl ? { modelSourceUrl: m.sourceUrl } : {}),
        ...(dimsMm ? { dimsMm } : {})
      });
    }

    if (out.length === 0) {
      cachedPromise = null;
      return out;
    }
    indexRecords(out);
    return out;
  })();
  return cachedPromise;
}

/** Find an EDA symbol or 3D model entry by `eda-...` (or legacy `kicad-...`) slug in O(1). */
export async function findEdaEntryBySlug(slug: string): Promise<EdaCatalogRecord | null> {
  const target = normalizeEdaSlug(slug);
  if (!cachedBySlug) await loadAllEdaEntries();
  return cachedBySlug?.get(target) ?? null;
}

/** Return up to `limit` related EDA records in the same subcategory. */
export function getRelatedEdaEntries(record: EdaCatalogRecord, limit = 4): EdaCatalogRecord[] {
  const bucket = cachedBySubcat?.get(record.subcat) ?? cachedRecords ?? [];
  const out: EdaCatalogRecord[] = [];
  for (let i = 0; i < bucket.length && out.length < limit; i++) {
    const item = bucket[i];
    if (item && item.slug !== record.slug) out.push(item);
  }
  return out;
}

export interface Core3dModelInfo {
  readonly file?: string;
  readonly footprintRef?: string;
  readonly dimsMm?: readonly [number, number, number];
  readonly source?: string;
  readonly sourceUrl?: string;
  readonly license?: string;
}

let core3dMapPromise: Promise<Record<string, Core3dModelInfo>> | null = null;

/** Lazy-load the verified 1:1 3D CAD model map for core catalog components. */
export function loadCore3dMap(baseUrl?: string): Promise<Record<string, Core3dModelInfo>> {
  if (core3dMapPromise) return core3dMapPromise;
  const base = (baseUrl ?? `${import.meta.env.BASE_URL ?? '/'}kicad-pack`).replace(/\/+$/, '');
  core3dMapPromise = fetch(`${base}/core-3d-map.json`)
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, Core3dModelInfo>>) : {}))
    .catch(() => ({}));
  return core3dMapPromise;
}

/** Look up verified 1:1 3D CAD model metadata for a core component slug (or its familySlug). */
export async function findCore3dModel(slug: string, familySlug?: string): Promise<Core3dModelInfo | null> {
  const map = await loadCore3dMap();
  return map[slug] ?? (familySlug ? map[familySlug] : undefined) ?? null;
}

export interface VerifiedPhotoInfo {
  readonly file: string;
  readonly w: number;
  readonly h: number;
  readonly bytes: number;
  readonly clipScore: number;
  readonly source: string;
  readonly sourceUrl?: string;
}

let verifiedPhotosPromise: Promise<Record<string, VerifiedPhotoInfo>> | null = null;
let verifiedPhotosCache: Record<string, VerifiedPhotoInfo> | null = null;

/** Lazy-load the Colab GPU CLIP-verified 1:1 transparent hardware cutout manifest. */
export function loadVerifiedPhotos(baseUrl?: string): Promise<Record<string, VerifiedPhotoInfo>> {
  if (verifiedPhotosPromise) return verifiedPhotosPromise;
  const base = (baseUrl ?? `${import.meta.env.BASE_URL ?? '/'}kicad-pack`).replace(/\/+$/, '');
  verifiedPhotosPromise = fetch(`${base}/verified-photos.json`)
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, VerifiedPhotoInfo>>) : {}))
    .then((map) => {
      verifiedPhotosCache = map;
      return map;
    })
    .catch(() => {
      verifiedPhotosCache = {};
      return {};
    });
  return verifiedPhotosPromise;
}

/** Synchronous cache lookup (returns null before manifest finishes loading). */
export function getVerifiedPhotoSync(slug: string, familySlug?: string): VerifiedPhotoInfo | null {
  if (!verifiedPhotosCache) return null;
  return verifiedPhotosCache[slug] ?? (familySlug ? verifiedPhotosCache[familySlug] : undefined) ?? null;
}

/** Async lookup for a component's verified 1:1 transparent cutout photo. */
export async function findVerifiedPhoto(slug: string, familySlug?: string): Promise<VerifiedPhotoInfo | null> {
  const map = await loadVerifiedPhotos();
  return map[slug] ?? (familySlug ? map[familySlug] : undefined) ?? null;
}

const _NON_ASCII = /[^\x00-\x7f]/;
function normFast(s: string): string {
  if (!_NON_ASCII.test(s)) return s.toLowerCase();
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Convert an `EdaCatalogRecord` into a full Schemarick `IndexedComponent` for Explore, Quick Look, and Product Pages. */
export function edaRecordToComponent(r: EdaCatalogRecord): IndexedComponent {
  const pins: PinDef[] = r.pins.map((p) => ({
    id: p.id,
    name: p.name,
    type: p.type as PinDef['type'],
    desc: p.desc || ''
  }));
  const proto = pins.length > 0 ? Array.from(new Set(pins.map((p) => p.type))).join(' ') : '';
  const pkgShort = shortPackageName(r.footprint);
  const specLineParts: string[] = [];
  if (r.summary) specLineParts.push(r.summary.length > 56 ? `${r.summary.slice(0, 55)}…` : r.summary);
  if (pkgShort) specLineParts.push(pkgShort);
  else if (r.dimsMm) specLineParts.push(`${r.dimsMm[0].toFixed(1)}×${r.dimsMm[1].toFixed(1)} mm`);
  else if (r.pinCount > 0) specLineParts.push(`${r.pinCount} pins`);

  const hay = normFast(
    `${r.name} ${r.slug} ${r.subcat} ${r.summary} ${r.footprint ?? ''} ${r.library ?? ''} ${r.source ?? ''} ${r.kind} eda`
  );

  const comp: IndexedComponent & {
    lead?: string;
    how?: string;
    wiringNote?: string;
    edaRecord?: EdaCatalogRecord;
  } = {
    slug: r.slug,
    name: r.name,
    cat: 'EDA',
    summary: r.summary,
    lead: r.summary,
    how: r.kind === '3d-model'
      ? `Verified 1:1 3D CAD package model (${r.footprint || r.name}) sourced from ${r.source || 'official EDA libraries'} under ${r.license || 'CC-BY-SA-4.0'}.`
      : `${r.summary}${r.footprint ? ` Standard PCB footprint: ${r.footprint}.` : ''}${r.dimsMm ? ` Verified 1:1 3D body dimensions: ${r.dimsMm[0].toFixed(2)} × ${r.dimsMm[1].toFixed(2)} × ${r.dimsMm[2].toFixed(2)} mm.` : ''}`,
    wiringNote: r.kind === '3d-model'
      ? 'Verify pad pitch, pin-1 orientation, and courtyard clearance against the manufacturer mechanical drawing before fabrication.'
      : `Confirm pin-1 orientation and supply rails against the ${r.name} datasheet before powering the circuit.`,
    pins,
    specs: r.specs.map(([k, v]) => [k, v] as [string, string]),
    ...(r.voltage ? { voltage: r.voltage } : {}),
    ...(r.datasheet ? { datasheet: r.datasheet } : {}),
    sim: {
      behavior: r.kind === '3d-model' ? 'mechanical' : 'ic',
      w: 220,
      h: Math.max(150, Math.min(340, Math.ceil(Math.max(pins.length, 4) / 2) * 18 + 44)),
      controls: []
    },
    core: false,
    _sub: r.subcat,
    _facet: '',
    _nameNorm: normFast(r.name),
    _hay: hay,
    _proto: proto,
    _v: r.voltage || '',
    _specLine: specLineParts.join(' · '),
    edaRecord: r
  };
  return comp;
}
