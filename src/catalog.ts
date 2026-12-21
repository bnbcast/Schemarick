/* Shared, single-pass catalog index & ultra-fast ASCII search for Schemarick.
   Eliminates triple D.generateCatalog() + repeated normalize/localeCompare overhead across App, Studio, and StudioSim. */
import { reportCaughtError } from './studio/error-reporting.ts';
import './core/logic.ts';
import './core/data.ts';
import type { ComponentDef } from './types/schemarick.d.ts';

export interface IndexedComponent extends ComponentDef {
  _sub: string;
  _facet: string;
  _nameNorm: string;
  _hay: string;
  _proto: string;
  _v: string;
  _specLine: string;
  datasheet?: { label?: string; url?: string; verified?: string; kind?: string; status?: string };
  datasheets?: Array<{ label?: string; url?: string; verified?: string; kind?: string; status?: string }>;
}

interface DatasheetLink {
  label: string;
  url: string;
  host: string;
  status: string;
  isPdf: boolean;
  verified: string | null;
  kind: string;
}

const L = window.SchemarickLogic as {
  datasheetStatus: (d: unknown) => string;
  [key: string]: unknown;
};
const D = (window as unknown as { SCHEMARICK_DATA: { generateCatalog: () => IndexedComponent[] } }).SCHEMARICK_DATA;

const _NON_ASCII = /[^\x00-\x7f]/;

/** Ultra-fast lowercase + diacritic folding (zero NFD allocation on pure ASCII strings). */
export function norm(s: unknown): string {
  const str = String(s == null ? '' : s);
  if (!_NON_ASCII.test(str)) return str.toLowerCase();
  return str.toLowerCase().replace(/₂/g, '2').replace(/₃/g, '3').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Fast catalog array (13,367+ items, generated once inside data.js). */
export const CATALOG: IndexedComponent[] = D.generateCatalog();
export const bySlug = new Map<string, IndexedComponent>();
export const COUNTS: Record<string, number> = { all: CATALOG.length };
export const SUBCATS_BY_CAT: Record<string, Array<[string, number]>> = { '': [] };
export const FACETS_BY_KEY: Record<string, Array<[string, number]>> = {};
export const TOP_SUBCATS_BY_CAT: Record<string, Array<[string, number]>> = {};

export function fullSpecs(c: IndexedComponent | null | undefined): Array<[string, string]> {
  const fam = c && c.generated && c.familySlug ? bySlug.get(c.familySlug) : null;
  return fam ? (fam.specs || []).concat(c?.specs || []) : ((c && c.specs) || []);
}

export function subcatOf(c: IndexedComponent | null | undefined): string {
  if (!c) return 'Other';
  const s = norm(c.slug + ' ' + c.name);
  const b = (c.sim && c.sim.behavior) || '';
  if (c.cat === 'Microcontrollers') {
    if (/esp32|esp8266|nodemcu|wemos|d1 mini/.test(s)) return 'Wi-Fi boards (ESP32/ESP8266)';
    if (/pico|rp2040|rp2350/.test(s)) return 'Raspberry Pi RP2040/RP2350';
    if (/stm32/.test(s)) return 'STM32 ARM boards';
    if (/arduino|atmega|uno|mega|nano|leonardo|redboard/.test(s)) return 'Arduino AVR boards';
    return 'Other microcontroller boards';
  }
  if (c.cat === 'Sensors') {
    if (/gps|neo-m9n|neo-6m/.test(s)) return 'Positioning (GPS)';
    if (/rfid|rc522|nfc/.test(s)) return 'RFID & NFC';
    if (/hall|a3144|magnetic/.test(s)) return 'Magnetic sensing';
    if (/heart|pulse|max30102|ky-039/.test(s)) return 'Biometric';
    if (/bme680|mh-z19|co2|mq-|gas|ccs811|air quality|dust|pms|smoke/.test(s)) return 'Gas & air quality';
    if (/tcs34725|flame|ldr|light|color|rain|uv index|guva/.test(s)) return 'Light, color & weather';
    if (/ds18b20|sht31|am2320|bme280|bmp280|dht|thermistor|temperature|humidity|max31855/.test(s)) return 'Temperature & humidity';
    if (/vl53|tof|lidar|tfmini|ultrasonic|sr04|distance/.test(s)) return 'Distance & ranging';
    if (/flex|piezo|pir|motion|mpu|adxl|accelerometer|gyroscope|encoder|vibration|tilt|sw-420/.test(s)) return 'Motion & orientation';
    if (/soil|moisture/.test(s)) return 'Soil & moisture';
    if (b === 'sensor-distance') return 'Distance & ranging';
    if (b === 'sensor-env' || b === 'thermistor') return 'Temperature & humidity';
    if (b === 'sensor-motion' || b === 'sensor-imu' || b === 'encoder') return 'Motion & orientation';
    if (b === 'sensor-pulse-wave') return 'Biometric';
    return 'Analog & digital modules';
  }
  if (c.cat === 'Actuators & Displays') {
    if (/oled|lcd|display|tft|matrix|7-segment|ws2812|ws2811|led strip/.test(s)) return 'Displays & addressable light';
    if (/led/.test(s)) return 'LEDs & indicators';
    if (/servo|stepper|motor|fan|solenoid|vibration|28byj|uln2003|l293d|tb6612/.test(s)) return 'Motors & motion';
    if (/buzzer|sound/.test(s)) return 'Sound';
    if (/relay|switch/.test(s)) return 'Switching & relays';
    return 'Actuator modules';
  }
  if (c.cat === 'Passive Components') {
    if (/resistor|potentiometer|fuse|varistor|mov|tvs/.test(s)) return 'Resistors & fuses';
    if (/capacitor|tantalum|film-cap|ceramic-cap|electrolytic/.test(s)) return 'Capacitors';
    if (/transformer|ferrite|bead|inductor/.test(s)) return 'Inductors, transformers & magnetics';
    if (/diode|zener|transistor|mosfet/.test(s)) return 'Diodes & transistors';
    if (/555|595|logic-ic|op-amp|opamp|comparator|74hc|74ls|cd40|shift|timer|eeprom|24c02|mcp23017|expander|l293d/.test(s)) return 'ICs, timers & logic';
    if (/button|switch|pushbutton/.test(s)) return 'Switches & buttons';
    if (/crystal/.test(s)) return 'Crystals & oscillators';
    if (/connector/.test(s)) return 'Connectors & headers';
    return 'Discrete components';
  }
  if (c.cat === 'Phones & Computers') {
    if (/atx|motherboard|psu|power supply|eps12/.test(s)) return 'PC power & motherboards';
    if (/ddr|dimm|sodimm|\bram\b|memory/.test(s)) return 'Memory (RAM)';
    if (/ssd|nvme|hdd|storage/.test(s)) return 'Storage';
    if (/gpu|graphics|rtx|radeon|geforce/.test(s)) return 'Graphics cards';
    if (/core i[3579]|ryzen|athlon|pentium|\bcpu\b|processor/.test(s)) return 'CPUs & processors';
    if (/laptop|thinkpad|macbook|framework|xps|notebook/.test(s)) return 'Laptops & laptop boards';
    if (/phone|iphone|galaxy|nokia|pixel|razr|motorola|logic board/.test(s)) return 'Phones & logic boards';
    if (/usb-c|hdmi|displayport|lightning|connector|socket|jack|\bport\b/.test(s)) return 'Ports & connectors';
    if (/fan|cooler|heatsink/.test(s)) return 'Cooling';
    return 'Phones & computers';
  }
  if (/battery|18650|tp4056|charger|pack/.test(s)) return 'Batteries & charging';
  if (/7805|regulator|tl431|buck|boost|lm2596/.test(s)) return 'Voltage regulation';
  if (/gps|neo-6m|neo-m9n/.test(s)) return 'Positioning (GPS)';
  if (/rfid|rc522|nfc/.test(s)) return 'RFID & NFC';
  if (/relay/.test(s)) return 'Switching & relays';
  if (/bluetooth|hc-05|ble|wifi|lora|gsm|sim800|sx1278|ethernet|w5500|ft232|usb-uart/.test(s)) return 'Wireless & comms';
  if (/breadboard|protoboard/.test(s)) return 'Prototyping';
  return 'Power modules';
}

function facetOf(c: IndexedComponent): string {
  if (c._sub === 'Capacitors') {
    if (c.slug.startsWith('ceramic-cap-')) return 'ceramic';
    if (c.slug.startsWith('electrolytic-cap-')) return 'electrolytic';
    if (c.slug.startsWith('tantalum-cap-')) return 'tantalum';
    if (c.slug.startsWith('film-cap-')) return 'film';
    return '';
  }
  if (c._sub === 'Resistors & fuses') {
    if (c.slug.startsWith('resistor-e96-')) return 'e96';
    if (c.slug.startsWith('power-resistor-')) return 'power';
    if (c.slug === 'potentiometer' || c.slug.startsWith('potentiometer-')) return 'potentiometer';
    if (c.slug.startsWith('fuse-')) return 'fuse';
    if (c.slug === 'resistor' || c.slug.startsWith('resistor-')) return 'standard';
    return '';
  }
  return '';
}

for (let i = 0; i < CATALOG.length; i++) {
  const c = CATALOG[i];
  if (c === undefined) continue;
  bySlug.set(c.slug, c);
}

const _subCountAll: Record<string, number> = {};
const _subCountByCat: Record<string, Record<string, number>> = {};
const _facetCountByKey: Record<string, Record<string, number>> = {};

for (let i = 0; i < CATALOG.length; i++) {
  const c = CATALOG[i];
  if (c === undefined) continue;
  COUNTS[c.cat] = (COUNTS[c.cat] || 0) + 1;

  const sc = subcatOf(c);
  c._sub = sc;
  const fc = facetOf(c);
  c._facet = fc;

  const fs = fullSpecs(c);
  c._nameNorm = norm(c.name);
  c._hay = norm(
    c.name + ' ' + c.slug + ' ' + c.cat + ' ' + sc +
    (c.aliases && c.aliases.length ? ' ' + c.aliases.join(' ') : '') +
    (fs.length ? ' ' + fs.slice(0, 3).map((s) => s[1]).join(' ') : '')
  );
  c._proto = (c.pins || []).map((p) => p.type).join(' ');
  c._v = c.voltage || '';
  c._specLine = fs.length ? (fs[0]?.[1] ?? '') + (fs[1] ? ' · ' + fs[1][1] : '') : c.cat;

  _subCountAll[sc] = (_subCountAll[sc] || 0) + 1;
  let byC = _subCountByCat[c.cat];
  if (!byC) byC = _subCountByCat[c.cat] = {};
  byC[sc] = (byC[sc] || 0) + 1;

  if (fc) {
    const kAll = '|' + sc;
    const kCat = c.cat + '|' + sc;
    if (!_facetCountByKey[kAll]) _facetCountByKey[kAll] = {};
    if (!_facetCountByKey[kCat]) _facetCountByKey[kCat] = {};
    _facetCountByKey[kAll][fc] = (_facetCountByKey[kAll][fc] || 0) + 1;
    _facetCountByKey[kCat][fc] = (_facetCountByKey[kCat][fc] || 0) + 1;
  }
}

(window as unknown as { __SCHEMARICK_BY_SLUG: Map<string, IndexedComponent> }).__SCHEMARICK_BY_SLUG = bySlug;

SUBCATS_BY_CAT[''] = Object.entries(_subCountAll).sort((a, b) => b[1] - a[1]);
Object.keys(_subCountByCat).forEach((cat) => {
  const sorted = Object.entries(_subCountByCat[cat] ?? {}).sort((a, b) => b[1] - a[1]);
  SUBCATS_BY_CAT[cat] = sorted;
  TOP_SUBCATS_BY_CAT[cat] = sorted.slice(0, 3);
});
Object.keys(_facetCountByKey).forEach((k) => {
  FACETS_BY_KEY[k] = Object.entries(_facetCountByKey[k] ?? {}).sort((a, b) => b[1] - a[1]);
});

export function cmpNameAsc(a: IndexedComponent, b: IndexedComponent): number {
  return a._nameNorm < b._nameNorm ? -1 : a._nameNorm > b._nameNorm ? 1 : 0;
}

export function cmpCoreFirst(a: IndexedComponent, b: IndexedComponent): number {
  const dc = (b.core ? 1 : 0) - (a.core ? 1 : 0);
  if (dc) return dc;
  return cmpNameAsc(a, b);
}

export const CATALOG_CORE_SORTED: IndexedComponent[] = CATALOG.slice().sort(cmpCoreFirst);
let _catalogAz: IndexedComponent[] | null = null;
export function getCatalogAz(): IndexedComponent[] {
  if (!_catalogAz) _catalogAz = CATALOG.slice().sort(cmpNameAsc);
  return _catalogAz;
}

/** Early-exit ranked search across all 13,367+ parts (<1ms per keystroke). */
export function searchCatalog(query: string, limit = 48, catFilter = ''): { items: IndexedComponent[]; total: number } {
  const q = norm(query).trim();
  if (!q) return { items: [], total: 0 };
  const toks = q.split(/\s+/);
  const tLen = toks.length;
  const exact: IndexedComponent[] = [];
  const coreHits: IndexedComponent[] = [];
  const varHits: IndexedComponent[] = [];
  let total = 0;

  for (let i = 0; i < CATALOG.length; i++) {
    const c = CATALOG[i];
    if (c === undefined) continue;
    if (catFilter && c.cat !== catFilter) continue;
    const hay = c._hay;
    let ok = true;
    for (let j = 0; j < tLen; j++) {
      if (hay.indexOf(toks[j] ?? '') < 0) { ok = false; break; }
    }
    if (!ok) continue;
    total++;
    if (c._nameNorm.indexOf(q) === 0 || c.slug === q) {
      if (exact.length < limit) exact.push(c);
    } else if (c.core) {
      if (coreHits.length < limit) coreHits.push(c);
    } else if (varHits.length < limit) {
      varHits.push(c);
    }
  }
  const merged = exact.concat(coreHits, varHits);
  return { items: merged.length > limit ? merged.slice(0, limit) : merged, total };
}

/** Build up to 4 verified datasheet & documentation links for any component. */
export function buildDatasheetLinks(c: IndexedComponent | null | undefined, fam?: IndexedComponent | null): DatasheetLink[] {
  const links: DatasheetLink[] = [];
  const seen = new Set<string>();
  const add = (entry?: { label?: string; url?: string; verified?: string; kind?: string; status?: string }) => {
    if (!entry || !entry.url || entry.url === '#') return;
    if (seen.has(entry.url) || links.length >= 4) return;
    seen.add(entry.url);
    let host = '';
    try { host = new URL(entry.url).hostname.replace(/^www\./, ''); } catch (caught) { reportCaughtError('catalog', caught); /* ignore invalid URL */ }
    const status = L.datasheetStatus(entry);
    links.push({
      label: entry.label || 'Datasheet',
      url: entry.url,
      host,
      status,
      isPdf: status === 'pdf',
      verified: entry.verified || null,
      kind: entry.kind || (status === 'pdf' ? 'Official PDF' : 'Reference')
    });
  };

  if (c && c.datasheet) add({ ...c.datasheet, kind: L.datasheetStatus(c.datasheet) === 'pdf' ? 'Primary PDF' : 'Primary Lookup' });
  const extras = (c && c.datasheets) || (fam && fam.datasheets) || [];
  for (let i = 0; i < extras.length; i++) add({ ...extras[i], kind: L.datasheetStatus(extras[i]) === 'pdf' ? 'Supplement PDF' : 'Manufacturer Docs' });

  const qRaw = String((c && c.name) || (c && c.slug) || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(family|variant|module|board)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const qEnc = encodeURIComponent(qRaw || (c && c.slug) || 'electronics component');

  const mirrors = [
    { label: `LCSC Electronics — ${qRaw} datasheet & footprint`, url: `https://www.lcsc.com/search?q=${qEnc}`, kind: 'LCSC Catalog', status: 'blocked' },
    { label: `DatasheetArchive — ${qRaw} PDF mirror`, url: `https://www.datasheetarchive.com/?q=${qEnc}`, kind: 'PDF Archive', status: 'blocked' },
    { label: `Direct PDF Search — ${qRaw} filetype:pdf`, url: `https://www.google.com/search?q=${encodeURIComponent(qRaw + ' datasheet filetype:pdf')}`, kind: 'PDF Search', status: 'blocked' },
    { label: `Octopart — ${qRaw} distributor specs`, url: `https://octopart.com/search?q=${qEnc}`, kind: 'Octopart Index', status: 'blocked' }
  ];
  for (let i = 0; i < mirrors.length && links.length < 4; i++) add(mirrors[i]);
  return links;
}
