import '../logic.js';
import '../data.js';
import React, { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import PinoutPoster from './PinoutPoster.jsx';
import { renderHardwareSvg } from './hardware-art.js';
import { Icon, BrandLogo, catMeta } from './icons.jsx';

const loadStudio = () => import('./Studio.jsx');
const loadLearn = () => import('./Learn.jsx');
const loadTools = () => import('./Tools.jsx');
const Studio = lazy(loadStudio);
const Learn = lazy(loadLearn);
const Tools = lazy(loadTools);

const L = window.SchemarickLogic;
const D = window.SCHEMARICK_DATA;
const CATALOG = D.generateCatalog();
const bySlug = new Map(CATALOG.map((c) => [c.slug, c]));
const COUNTS = {};
CATALOG.forEach((c) => { COUNTS[c.cat] = (COUNTS[c.cat] || 0) + 1; });
function fullSpecs(c) {
  const f = c.generated && c.familySlug ? bySlug.get(c.familySlug) : null;
  return f ? f.specs.concat(c.specs || []) : (c.specs || []);
}

const PIN_COLORS = { power: '#FF9F0A', gnd: '#8A8F98', digital: '#30D158', 'analog-in': '#64D2FF', 'analog-out': '#7D7AFF', pwm: '#BF5AF2', i2c: '#409CFF', spi: '#FF6482', uart: '#FFD60A', signal: '#A7ADB8' };
const pinFillOf = (p) => (/^GND/i.test(p.id) ? PIN_COLORS.gnd : (PIN_COLORS[p.type] || '#888'));
const BASE_URL = import.meta.env.BASE_URL || '/';
const BASE_NOSLASH = BASE_URL.replace(/\/$/, '');
const go = (h) => {
  let p = String(h || '/');
  if (p.startsWith('#')) p = p.slice(1);
  if (!p.startsWith('/')) p = '/' + p;
  try { history.pushState(null, '', BASE_NOSLASH + p); } catch (e) { location.hash = p; return; }
  window.dispatchEvent(new PopStateEvent('popstate'));
};
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function norm(s) { return String(s).toLowerCase().replace(/₂/g, '2').replace(/₃/g, '3').normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function mdNodes(text) {
  return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}
function fmtCtlValue(ctl, v) {
  if (ctl.kind === 'logselect' || ctl.id === 'ohms') return L.fmtOhms(Math.round(v));
  if (ctl.id === 'cFarad') return L.fmtFarad(v);
  if (ctl.id === 'henry') return L.fmtHenry(v);
  return (+v).toFixed(Math.abs(ctl.step) < 1 ? 1 : 0) + (ctl.unit ? ' ' + ctl.unit : '');
}
CATALOG.forEach((c) => {
  const fs = fullSpecs(c);
  c._proto = (c.pins || []).map((p) => p.type).join(' ');
  c._nameNorm = norm(c.name);
  c._specLine = fs.length ? fs[0][1] + (fs[1] ? ' · ' + fs[1][1] : '') : '';
});
/* Search haystacks are the expensive part of catalog init (12,902 norm() calls):
   build them lazily — on idle after first paint, or synchronously on first search. */
let hayReady = false;
function ensureHay() {
  if (hayReady) return; hayReady = true;
  for (const c of CATALOG) { const fs = fullSpecs(c); c._hay = norm(c.name + ' ' + c.slug + ' ' + c.cat + ' ' + (c.aliases || []).join(' ') + ' ' + fs.slice(0, 3).map((s) => s[1]).join(' ')); }
}
if (typeof requestIdleCallback === 'function') requestIdleCallback(() => ensureHay(), { timeout: 6000 }); else setTimeout(ensureHay, 3000);
function searchCatalog(q) {
  q = norm(q).trim(); if (!q) return CATALOG;
  ensureHay();
  const toks = q.split(/\s+/); const exact = [], partial = [];
  for (const c of CATALOG) {
    if (toks.every((t) => c._hay.indexOf(t) !== -1)) (c.core || c._nameNorm.indexOf(q) === 0 ? exact : partial).push(c);
  }
  return exact.concat(partial);
}
function hlNodes(text, q) {
  const t = norm(q).trim().split(/\s+/)[0]; if (!t) return text;
  const i = norm(text).indexOf(t); if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + t.length)}</mark>{text.slice(i + t.length)}</>;
}
/* Human taxonomy: every entry (core or generated variant) gets a findable subcategory. */
function subcatOf(c) {
  const s = norm(c.slug + ' ' + c.name); const b = (c.sim && c.sim.behavior) || '';
  if (c.cat === 'Microcontrollers') {
    if (/esp32|esp8266|nodemcu|wemos|d1 mini/.test(s)) return 'Wi-Fi boards (ESP32/ESP8266)';
    if (/pico|rp2040|rp2350/.test(s)) return 'Raspberry Pi RP2040/RP2350';
    if (/stm32/.test(s)) return 'STM32 ARM boards';
    if (/arduino|atmega|uno|mega|nano|leonardo|redboard/.test(s)) return 'Arduino AVR boards';
    return 'Other microcontroller boards';
  }
  if (c.cat === 'Sensors') {
    // CB Fix 1: identity (name) rules first — generated variants rotate templates, so behavior must not win.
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
    if (/resistor|potentiometer|fuse/.test(s)) return 'Resistors & fuses';
    if (/capacitor|tantalum|film-cap|ceramic-cap|electrolytic/.test(s)) return 'Capacitors';
    if (/transformer|ferrite|bead/.test(s)) return 'Inductors, transformers & magnetics';
    if (/inductor/.test(s)) return 'Inductors, transformers & magnetics';
    if (/varistor|mov|tvs/.test(s)) return 'Resistors & fuses';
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
CATALOG.forEach((c) => { c._sub = subcatOf(c); });
/* CL: second-level facet for the two mega-buckets, by slug prefix (never name — generated names rotate templates). */
const FACET_LABELS = {
  ceramic: 'Ceramic capacitors', electrolytic: 'Electrolytic capacitors', tantalum: 'Tantalum capacitors', film: 'Film capacitors',
  standard: 'Standard resistors', e96: 'E96 precision resistors', power: 'Power resistors', potentiometer: 'Potentiometers', fuse: 'Fuses'
};
function facetOf(c) {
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
CATALOG.forEach((c) => { c._facet = facetOf(c); });
const CATALOG_CORE_SORTED = CATALOG.slice().sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0) || a.name.localeCompare(b.name));
let _catalogAzSorted = null;
function getCatalogAz() {
  if (!_catalogAzSorted) _catalogAzSorted = CATALOG.slice().sort((a, b) => a.name.localeCompare(b.name));
  return _catalogAzSorted;
}
function topSubcats(cat, n) {
  const m = {};
  CATALOG.forEach((c) => { if (!cat || c.cat === cat) m[c._sub] = (m[c._sub] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n || 3);
}
/* Real reference photos via Wikimedia Commons (CC-licensed product photos incl. vendor-uploaded).
   Direct curated URL wins; otherwise corrected Commons search client (BD spec):
   gsrnamespace=6 + origin=* + imageinfo thumburl, license allowlist, diagram rejection,
   serial spaced queue (Commons 429s aggressively), persistent localStorage cache. */
const commonsMem = new Map();
let photoQueue = Promise.resolve(), lastPhotoFetch = 0;
function schedulePhoto(task) {
  const run = async () => {
    const gap = 900 - (Date.now() - lastPhotoFetch);
    if (gap > 0) await new Promise((r) => setTimeout(r, gap));
    lastPhotoFetch = Date.now();
    return task();
  };
  photoQueue = photoQueue.then(run, run);
  return photoQueue;
}
function photoCacheGet(key) {
  if (commonsMem.has(key)) return commonsMem.get(key);
  try {
    const raw = localStorage.getItem('schemarick:photos:v2');
    const store = raw ? JSON.parse(raw) : {};
    const ent = store[key];
    if (ent && ent.exp > Date.now()) { commonsMem.set(key, ent.info); return ent.info; }
  } catch (e) {}
  return undefined;
}
function photoCacheSet(key, info, ttlMs) {
  commonsMem.set(key, info);
  try {
    const raw = localStorage.getItem('schemarick:photos:v2');
    const store = raw ? JSON.parse(raw) : {};
    store[key] = { info, exp: Date.now() + ttlMs };
    const keys = Object.keys(store);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete store[k]);
    localStorage.setItem('schemarick:photos:v2', JSON.stringify(store));
  } catch (e) {}
}
function stripMeta(v) { return String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
function commonsAccept(p, queryCore) {
  const ii = p.imageinfo && p.imageinfo[0];
  if (!ii || !ii.thumburl) return null;
  if (ii.mime && ii.mime !== 'image/jpeg' && ii.mime !== 'image/png') return null;
  if (ii.width && ii.width < 400) return null;
  if (ii.height && ii.height < 400) return null;
  const em = ii.extmetadata || {};
  const lic = stripMeta(em.LicenseShortName && em.LicenseShortName.value);
  if (lic && !/^(CC0|Public domain|CC BY(-SA)? \d\.\d)$/.test(lic)) return null;
  const title = p.title || '';
  if (/pinout|schematic|block diagram|datasheet|logo|poster|cutaway|diagram/i.test(title)) return null;
  /* CU28 relevance gate: the photo title must share a distinctive token with the queried name.
     Without this, generated variants matched peacocks (relay?? no — "serpent"?), micrographs and
     other same-word-different-subject Commons hits. Require 1 match, or 2 when the name has 3+
     distinctive tokens (e.g. "Arduino Uno R4 WiFi" must match wifi + one more, never the R3 photo). */
  if (/peacock|lymph|micrograph|histolog|butterfly|insect|spider|frog|snake/i.test(title)) return null;
  if (queryCore) {
    const titleNorm = title.toLowerCase().replace(/[^a-z0-9]/g, ' ');
    const toks = queryCore.toLowerCase().match(/[a-z0-9][a-z0-9\-]*/g) || [];
    const distinctive = [...new Set(toks)].filter((t) => t.length >= 4 || /\d/.test(t));
    if (distinctive.length) {
      const matches = distinctive.filter((t) => titleNorm.split(' ').includes(t) || titleNorm.includes(t));
      if (!matches.length) return null;
      if (distinctive.length >= 3 && matches.length < 2) return null;
    }
  }
  const artist = stripMeta(em.Artist && em.Artist.value) || stripMeta(em.Credit && em.Credit.value);
  const attrReq = em.AttributionRequired && em.AttributionRequired.value === 'true';
  if (attrReq && !artist) return null;
  return {
    src: ii.thumburl.split('?')[0], title, page: (ii.descriptionurl || '').split('?')[0],
    artist, license: lic, licenseUrl: (em.LicenseUrl && em.LicenseUrl.value) || ''
  };
}
async function commonsSearch(q) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrsearch=' +
    encodeURIComponent(q + ' filetype:bitmap') + '&gsrlimit=6&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=640&origin=*';
  const r = await fetch(url);
  if (r.status === 429) { await new Promise((res) => setTimeout(res, 2000)); const r2 = await fetch(url); if (!r2.ok) return null; return r2.json(); }
  if (!r.ok) return null;
  return r.json();
}
function prewarmImg(src) { if (!src || typeof Image === 'undefined') return; try { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.decoding = 'async'; im.src = src; } catch (e) {} }
function smallThumb(src) { return src ? src.replace(/\/\d+px-/, '/320px-') : src; }
function useCommonsImage(queryName, directUrl) {
  const [info, setInfo] = useState(() => {
    if (directUrl) return { src: directUrl, title: '', artist: '', license: '', page: '' };
    const hit = queryName ? photoCacheGet(queryName) : undefined;
    return hit === undefined ? null : hit;
  });
  useEffect(() => {
    if (directUrl) { setInfo({ src: directUrl, title: '', artist: '', license: '', page: '' }); return; }
    if (!queryName) return;
    const hit = photoCacheGet(queryName);
    if (hit !== undefined) { setInfo(hit); return; }
    let alive = true;
    // Strip " — Dev board (Headers soldered)"-style generator suffixes before searching (CU28)
    const core = queryName.replace(/\([^)]*\)/g, ' ').replace(/\s[—–-]\s.*$/, '').replace(/\s+/g, ' ').trim();
    const bare = (core.match(/[A-Za-z0-9][A-Za-z0-9\-]*/g) || []).sort((a, b) => b.length - a.length)[0] || core;
    const ladder = [...new Set([core, bare].filter(Boolean))];
    schedulePhoto(async () => {
      let sawResponse = false;
      for (const q of ladder) {
        try {
          const j = await commonsSearch(q);
          if (j && j.query) sawResponse = true;
          const pages = ((j && j.query && j.query.pages) || []).slice().sort((a, b) => (a.index || 99) - (b.index || 99));
          for (const p of pages) {
            const acc = commonsAccept(p, core);
            if (acc) { photoCacheSet(queryName, acc, 30 * 864e5); if (alive) setInfo(acc); return; }
          }
        } catch (e) { /* next rung / negative cache below */ }
      }
      // Never negative-cache transient/network failures for 7 days — only genuine empty results.
      photoCacheSet(queryName, null, sawResponse ? 7 * 864e5 : 12 * 36e5);
      if (alive) setInfo(null);
    }).catch(() => {});
    return () => { alive = false; };
  }, [queryName, directUrl]);
  return info;
}
function safeDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
function parseLocation() {
  // Legacy hash bridge (CI §5): #/c/x?y → /c/x?y via replaceState before parsing.
  try {
    if (location.hash && location.hash.startsWith('#/')) {
      history.replaceState(null, '', BASE_NOSLASH + location.hash.slice(1));
    }
  } catch (e) {}
  let p = location.pathname || '/';
  if (BASE_NOSLASH && (p === BASE_NOSLASH || p.startsWith(BASE_NOSLASH + '/'))) p = p.slice(BASE_NOSLASH.length) || '/';
  const params = {};
  (location.search || '').slice(1).split('&').forEach((kv) => {
    if (!kv) return;
    const eq = kv.indexOf('=');
    params[safeDecode(eq < 0 ? kv : kv.slice(0, eq))] = safeDecode(eq < 0 ? '' : kv.slice(eq + 1));
  });
  return { parts: p.split('/').filter(Boolean).map(safeDecode), params };
}
const parseHash = parseLocation;

const _svgArtCache = new Map();
function svgArt(c, opts) {
  const o = opts || {};
  const w = o.width || 280, h = o.height || 168, pad = o.pad != null ? o.pad : 10;
  if (!o.live) {
    const key = `${c.slug}|${w}|${h}|${pad}`;
    let hit = _svgArtCache.get(key);
    if (hit) return hit;
    hit = renderHardwareSvg(c, { width: w, height: h, pad });
    if (_svgArtCache.size > 320) _svgArtCache.delete(_svgArtCache.keys().next().value);
    _svgArtCache.set(key, hit);
    return hit;
  }
  return renderHardwareSvg(c, Object.assign({ width: 280, height: 168, pad: 10 }, o));
}

const HardwareTile = React.memo(function HardwareTile({ c }) {
  const artHtml = useMemo(() => svgArt(c, { width: 240, height: 124, pad: 8 }), [c]);
  const pinCnt = (c.pins || []).length;
  return (
    <a className="glass hw-card" href={BASE_NOSLASH + '/c/' + c.slug}>
      <div className="hw-card-stage" dangerouslySetInnerHTML={{ __html: artHtml }} />
      <div className="hw-card-body">
        <div className="hw-card-meta">
          <span>{c._sub || c.cat}</span>
          {pinCnt > 0 && <span>{pinCnt} pins</span>}
        </div>
        <h4>{c.name}</h4>
        <p>{c.summary}</p>
      </div>
    </a>
  );
});

const Tile = React.memo(function Tile({ c }) {
  const cm = catMeta(c.cat);
  return (
    <a className="glass tile" href={BASE_NOSLASH + '/c/' + c.slug}>
      <span className="tile-ic" style={{ background: cm.color }}><Icon name={cm.icon} size={17} /></span>
      <span><h4>{c.name}</h4><p>{c.summary}</p></span>
    </a>
  );
});

const FAMILY_THUMB = {
  'Microcontrollers': 'arduino-uno',
  'Sensors': 'hc-sr04',
  'Actuators & Displays': 'oled-ssd1306',
  'Passive Components': 'resistor',
  'Power & Modules': 'lm7805',
  'Phones & Computers': 'battery-phone-bl-5c'
};

function Home({ onOpenSearch }) {
  const heroParts = useMemo(
    () => ['arduino-uno', 'esp32-devkit', 'oled-ssd1306', 'bme280', 'sg90-servo', 'resistor'].map((s) => bySlug.get(s)).filter(Boolean),
    []
  );
  const featured = useMemo(
    () => ['arduino-uno', 'esp32-devkit', 'dht22', 'bme280', 'ne555', 'sg90-servo', 'oled-ssd1306', 'hc-sr04'].map((s) => bySlug.get(s)).filter(Boolean),
    []
  );
  const isMac = typeof navigator !== 'undefined' && navigator.platform && navigator.platform.indexOf('Mac') !== -1;

  return (
    <div className="view home-view">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="hero-kicker">Electronics encyclopedia · live circuit simulator</div>
          <h1>Every component.<br /><span className="grad">Every pin. Every circuit.</span></h1>
          <p className="home-lead">
            Inspect photorealistic hardware pinouts, verify official datasheets, and wire live circuits with real nodal physics — all in one fast workspace.
          </p>
          <div className="hero-cta">
            <a className="btn btn-primary hero-btn-lg" href={BASE_NOSLASH + '/studio'} onPointerEnter={loadStudio}><Icon name="play" size={13} /> Open Circuit Studio</a>
            <a className="btn hero-btn-lg" href={BASE_NOSLASH + '/explore'}>Explore {CATALOG.length.toLocaleString()} Parts</a>
          </div>
          <button type="button" className="hero-search-trigger" onClick={onOpenSearch}>
            <span className="hs-ic" aria-hidden="true"><Icon name="search" size={15} /></span>
            <span className="hs-txt">Jump to Arduino Uno, BME280, 220 Ω, Servo…</span>
            <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
        </div>

        <div className="home-bench glass" aria-label="Interactive hardware showcase">
          <div className="bench-bar">
            <span className="bench-title">Real Hardware Reference</span>
            <span className="bench-sub">Click any part for pinout &amp; live sim</span>
          </div>
          <div className="bench-grid">
            {heroParts.map((p) => (
              <a key={p.slug} className="bench-cell" href={BASE_NOSLASH + '/c/' + p.slug}>
                <div className="bench-svg" dangerouslySetInnerHTML={{ __html: svgArt(p, { width: 176, height: 96, pad: 6 }) }} />
                <span className="bench-lbl">{p.name.split('(')[0].trim()}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="home-stats mac-group" role="list" aria-label="Catalog highlights">
        <div className="home-stat" role="listitem"><b>{CATALOG.length.toLocaleString()}</b><span>Catalog Parts</span></div>
        <div className="home-stat" role="listitem"><b>{D.CORE.length}</b><span>Deep Reference Guides</span></div>
        <div className="home-stat" role="listitem"><b>{D.PRESETS.length}</b><span>Runnable Circuits</span></div>
        <div className="home-stat" role="listitem"><b>{D.PROJECTS.length}</b><span>Guided Builds</span></div>
      </div>

      <div className="sec-head">
        <h2>Browse by Hardware Family</h2>
        <span className="sub">Organized by real-world electronics taxonomy</span>
        <a href={BASE_NOSLASH + '/explore'}>Open full catalog <Icon name="arrowRight" size={13} /></a>
      </div>
      <div className="fam-grid">
        {D.CATEGORIES.map((cat) => {
          const cm = catMeta(cat);
          const rep = bySlug.get(FAMILY_THUMB[cat]);
          const subs = topSubcats(cat, 3);
          return (
            <button key={cat} type="button" className="glass fam-card" onClick={() => go('#/explore?cat=' + encodeURIComponent(cat))}>
              <div className="fam-card-top">
                <div className="fam-thumb" dangerouslySetInnerHTML={{ __html: rep ? svgArt(rep, { width: 140, height: 74, pad: 6 }) : '' }} />
                <div className="fam-head-meta">
                  <span className="fam-dot" style={{ color: cm.color }}><Icon name={cm.icon} size={17} /></span>
                  <span className="fam-cnt">{(COUNTS[cat] || 0).toLocaleString()}</span>
                </div>
              </div>
              <h3>{cat}</h3>
              <p className="fam-subs">{subs.map(([s]) => s).join(' · ')}</p>
            </button>
          );
        })}
      </div>

      <div className="sec-head">
        <h2>Flagship Components</h2>
        <span className="sub">Pin-accurate hardware diagrams &amp; live interactive models</span>
        <a href={BASE_NOSLASH + '/explore'}>All {CATALOG.length.toLocaleString()} parts <Icon name="arrowRight" size={13} /></a>
      </div>
      <div className="hw-grid">
        {featured.map((c) => <HardwareTile key={c.slug} c={c} />)}
      </div>

      <div className="sec-head">
        <h2>Runnable Starter Circuits</h2>
        <span className="sub">Pre-wired in Circuit Studio — press Run to inspect live voltages</span>
        <a href={BASE_NOSLASH + '/projects'}>All {D.PROJECTS.length} projects <Icon name="arrowRight" size={13} /></a>
      </div>
      <div className="circuit-grid">
        {D.PRESETS.slice(0, 4).map((p) => {
          const title = (p.title.split('·')[1] || p.title).trim();
          const tag = (p.title.split('·')[0] || 'Circuit').trim();
          return (
            <a key={p.id} className="glass circuit-card" href={BASE_NOSLASH + '/studio?preset=' + p.id} onPointerEnter={loadStudio}>
              <div className="circuit-card-top">
                <span className="circuit-tag">{tag}</span>
                <span className="circuit-parts">{p.build.length} parts</span>
              </div>
              <h4>{title}</h4>
              <p>{p.desc.slice(0, 115)}…</p>
              <span className="circuit-go"><Icon name="play" size={11} /> Launch in Studio</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

const EXPLORE_GUIDES = [
  { id: 'boards', label: 'Starter Boards', desc: 'Uno, ESP32, Pico, Nano', cat: 'Microcontrollers', sub: '', proto: '', core: true },
  { id: 'i2c', label: 'I2C Sensors', desc: 'BME280, MPU6050, OLED', cat: 'Sensors', sub: '', proto: 'i2c', core: false },
  { id: 'passives', label: 'Resistors & Caps', desc: 'E24, E96, Ceramic, Electrolytic', cat: 'Passive Components', sub: 'Resistors & fuses', proto: '', core: false },
  { id: 'motion', label: 'Motors & Servos', desc: 'SG90, Steppers, Drivers', cat: 'Actuators & Displays', sub: 'Motors & motion', proto: '', core: false },
  { id: 'power', label: 'Power & Regs', desc: 'LM7805, TP4056, 18650', cat: 'Power & Modules', sub: '', proto: '', core: true },
  { id: 'phones', label: 'Phones & Computers', desc: 'iPhone, Galaxy, PCs, Laptops', cat: 'Phones & Computers', sub: '', proto: '', core: true }
];

const ROW_H = 58, OVERSCAN = 6;
function Explore({ initialCat }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(initialCat || '');
  const [sub, setSub] = useState('');
  const [facet, setFacet] = useState('');
  const [proto, setProto] = useState('');
  const [sort, setSort] = useState('core');
  const [coreOnly, setCoreOnly] = useState(false);
  const [st, setSt] = useState(0);
  const [previewSlug, setPreviewSlug] = useState('');
  const vpRef = useRef(null);
  const scrollRaf = useRef(0);

  const subCounts = useMemo(() => {
    const m = {};
    for (let i = 0; i < CATALOG.length; i++) {
      const c = CATALOG[i];
      if (!cat || c.cat === cat) m[c._sub] = (m[c._sub] || 0) + 1;
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [cat]);

  const facetCounts = useMemo(() => {
    if (sub !== 'Capacitors' && sub !== 'Resistors & fuses') return [];
    const m = {};
    for (let i = 0; i < CATALOG.length; i++) {
      const c = CATALOG[i];
      if ((!cat || c.cat === cat) && c._sub === sub && c._facet) m[c._facet] = (m[c._facet] || 0) + 1;
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [cat, sub]);

  const dq = useDeferredValue(q);
  const list = useMemo(() => {
    const base = sort === 'core' ? CATALOG_CORE_SORTED : sort === 'az' ? getCatalogAz() : CATALOG;
    const nq = norm(dq).trim();
    const toks = nq ? nq.split(/\s+/) : null;
    if (!toks && !cat && !sub && !facet && !proto && !coreOnly) return base;
    let out = base;
    if (toks) { ensureHay(); out = out.filter((c) => toks.every((t) => c._hay.indexOf(t) !== -1)); }
    if (cat) out = out.filter((c) => c.cat === cat);
    if (sub) out = out.filter((c) => c._sub === sub);
    if (facet) out = out.filter((c) => c._facet === facet);
    if (proto) out = out.filter((c) => c._proto.indexOf(proto) !== -1);
    if (coreOnly) out = out.filter((c) => c.core);
    return out;
  }, [dq, cat, sub, facet, proto, coreOnly, sort]);

  useEffect(() => {
    if (vpRef.current) vpRef.current.scrollTop = 0;
    setSt(0);
  }, [dq, cat, sub, facet, proto, coreOnly, sort]);

  const activePreview = useMemo(() => {
    if (previewSlug) {
      const found = bySlug.get(previewSlug);
      if (found) return found;
    }
    return list[0] || CATALOG[0];
  }, [previewSlug, list]);

  const previewSvg = useMemo(
    () => (activePreview ? svgArt(activePreview, { width: 300, height: 170, pad: 10 }) : ''),
    [activePreview]
  );
  const previewSpecs = useMemo(() => (activePreview ? fullSpecs(activePreview).slice(0, 5) : []), [activePreview]);

  const clearAll = () => { setQ(''); setCat(''); setSub(''); setFacet(''); setProto(''); setCoreOnly(false); setSort('core'); };
  const hasFilters = Boolean(q || cat || sub || facet || proto || coreOnly);
  const applyGuide = (g) => {
    setQ('');
    setCat(g.cat);
    setSub(g.sub);
    setFacet('');
    setProto(g.proto);
    setCoreOnly(g.core);
    setSort('core');
  };

  const onVpScroll = (e) => {
    const top = e.currentTarget.scrollTop;
    if (scrollRaf.current) return;
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = 0;
      setSt(top);
    });
  };

  const start = Math.max(0, Math.floor(st / ROW_H) - OVERSCAN);
  const count = Math.ceil(580 / ROW_H) + OVERSCAN * 2;
  const end = Math.min(list.length, start + count);
  const previewPreset = activePreview && (PRESET_BY_SLUG[activePreview.slug] || (activePreview.familySlug && PRESET_BY_SLUG[activePreview.familySlug]));
  const previewStudioHref = activePreview
    ? (previewPreset ? BASE_NOSLASH + '/studio?preset=' + previewPreset : BASE_NOSLASH + '/studio?add=' + activePreview.slug)
    : BASE_NOSLASH + '/studio';

  return (
    <div className="view exp-view">
      <header className="exp-header">
        <div>
          <h1>Component Catalog</h1>
          <p className="exp-sub">Browse {CATALOG.length.toLocaleString()} real-world parts by family, bus interface, or electrical value.</p>
        </div>
        <div className="exp-count-badge">
          <b>{list.length.toLocaleString()}</b>
          <span>matching</span>
        </div>
      </header>

      {/* macOS Guided Category Strip */}
      <nav className="exp-cat-bar" aria-label="Hardware families">
        <button type="button" className={'exp-cat-btn' + (!cat ? ' on' : '')} onClick={() => { setCat(''); setSub(''); setFacet(''); }}>
          <span>All Parts</span>
          <span className="exp-cat-cnt">{CATALOG.length.toLocaleString()}</span>
        </button>
        {D.CATEGORIES.map((cName) => {
          const cm = catMeta(cName);
          return (
            <button key={cName} type="button" className={'exp-cat-btn' + (cat === cName ? ' on' : '')}
              onClick={() => { setCat(cat === cName ? '' : cName); setSub(''); setFacet(''); }}>
              <span style={{ color: cm.color, display: 'inline-flex' }} aria-hidden="true"><Icon name={cm.icon} size={15} /></span>
              <span>{cName.replace(' Components', '').replace(' & Displays', '')}</span>
              <span className="exp-cat-cnt">{(COUNTS[cName] || 0).toLocaleString()}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick-Start Guided Collections when browsing without active query */}
      {!q && !sub && (
        <div className="exp-guides" aria-label="Guided starting points">
          {EXPLORE_GUIDES.map((g) => {
            const isOn = cat === g.cat && sub === g.sub && proto === g.proto && coreOnly === g.core;
            return (
              <button key={g.id} type="button" className={'exp-guide-card' + (isOn ? ' on' : '')} onClick={() => isOn ? clearAll() : applyGuide(g)}>
                <strong>{g.label}</strong>
                <span>{g.desc}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Unified macOS Search + Protocol + Sort Toolbar */}
      <div className="exp-toolbar">
        <label className="search-field exp-search">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Filter by part name, value, or alias… (e.g. 4.7 kohm, BME280, servo)" value={q} aria-label="Search components" onChange={(e) => setQ(e.target.value)} />
          {q && <button type="button" className="exp-clear-x" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={12} /></button>}
        </label>

        <div className="exp-proto-seg" role="group" aria-label="Filter by interface">
          {[['', 'Any Bus'], ['i2c', 'I2C'], ['spi', 'SPI'], ['uart', 'UART'], ['pwm', 'PWM'], ['analog-in', 'Analog']].map(([v, lbl]) => (
            <button key={v} type="button" className={proto === v ? 'on' : ''} onClick={() => setProto(proto === v ? '' : v)}>{lbl}</button>
          ))}
        </div>

        <select aria-label="Sort order" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="core">Deep guides first</option>
          <option value="relevance">Relevance</option>
          <option value="az">Name A–Z</option>
        </select>

        <button type="button" className={'exp-toggle-btn' + (coreOnly ? ' on' : '')} aria-pressed={coreOnly} onClick={() => setCoreOnly((v) => !v)}>
          <Icon name="star" size={13} /> Deep guides ({D.CORE.length})
        </button>

        {hasFilters && (
          <button type="button" className="btn btn-sm" onClick={clearAll}>Reset</button>
        )}
      </div>

      {/* Subcategory & Facet Refined Strip */}
      <div className="exp-sub-strip" role="group" aria-label="Subcategories">
        {subCounts.slice(0, 12).map(([s, n]) => (
          <button key={s} type="button" className={'exp-sub-btn' + (sub === s ? ' on' : '')} aria-pressed={sub === s}
            onClick={() => { setSub(sub === s ? '' : s); setFacet(''); }}>
            {s} <span>{n.toLocaleString()}</span>
          </button>
        ))}
      </div>

      {facetCounts.length > 0 && (
        <div className="exp-sub-strip exp-facet-strip" role="group" aria-label={sub + ' type'}>
          <span className="exp-strip-lbl">Type:</span>
          {facetCounts.map(([key, n]) => (
            <button key={key} type="button" className={'exp-sub-btn' + (facet === key ? ' on' : '')} aria-pressed={facet === key}
              onClick={() => setFacet(facet === key ? '' : key)}>
              {FACET_LABELS[key] || key} <span>{n.toLocaleString()}</span>
            </button>
          ))}
        </div>
      )}

      {/* Finder-style Master-Detail Split View */}
      <div className="exp-split">
        <div className="vp-wrap exp-list-pane">
          <div className="vp-head">
            <span>{list.length ? `Showing ${start + 1}–${end} of ${list.length.toLocaleString()}` : '0 results'}</span>
            <span className="exp-hint-desktop">Hover or select to Quick Look · click to open</span>
          </div>
          <div className="vp" ref={vpRef} tabIndex={0} role="listbox" aria-label="Components — showing windowed results" aria-rowcount={list.length}
            onScroll={onVpScroll}
            onKeyDown={(e) => {
              const el = vpRef.current; if (!el) return;
              if (e.key === 'ArrowDown') { el.scrollTop += ROW_H * 3; e.preventDefault(); }
              if (e.key === 'ArrowUp') { el.scrollTop -= ROW_H * 3; e.preventDefault(); }
              if (e.key === 'PageDown') { el.scrollTop += el.clientHeight; e.preventDefault(); }
              if (e.key === 'PageUp') { el.scrollTop -= el.clientHeight; e.preventDefault(); }
            }}>
            <div className="vp-spacer" style={{ height: list.length * ROW_H }}>
              <div className="vp-window" style={{ transform: `translateY(${start * ROW_H}px)` }}>
                {list.slice(start, end).map((c, i) => {
                  const cm = catMeta(c.cat);
                  const isPrev = activePreview && activePreview.slug === c.slug;
                  return (
                    <button key={c.slug} type="button" className={'vrow' + (isPrev ? ' vrow-active' : '')} role="option"
                      aria-rowindex={start + i + 1} aria-selected={isPrev}
                      onMouseEnter={() => setPreviewSlug(c.slug)}
                      onFocus={() => setPreviewSlug(c.slug)}
                      onClick={() => go('#/c/' + c.slug)}>
                      <span className="vrow-ic" style={{ color: cm.color }}><Icon name={cm.icon} size={14} /></span>
                      <span className="vrow-main">
                        <span className="nm">{hlNodes(c.name, dq)}</span>
                        {c._specLine && <span className="vrow-sub">{c._specLine}</span>}
                      </span>
                      <span className="meta">{c._sub}{c.core && <Icon name="star" size={11} style={{ color: 'var(--accent-bright)', marginLeft: 4 }} />}</span>
                      <span className="vrow-chev" aria-hidden="true"><Icon name="chevronRight" size={13} /></span>
                    </button>
                  );
                })}
                {!list.length && (
                  <div className="exp-empty">
                    <div className="exp-empty-ic" aria-hidden="true"><Icon name="search" size={28} /></div>
                    <h3>No components match those filters</h3>
                    <p className="muted">Try broadening your search or clearing the active bus filter.</p>
                    <button type="button" className="btn btn-sm btn-primary" onClick={clearAll}>Reset all filters</button>
                    <div className="exp-empty-sugs">
                      {['dht22', 'sg90 servo', 'esp32', 'resistor 4.7k', 'oled'].map((sug) => (
                        <button key={sug} type="button" className="exp-sub-btn" onClick={() => { clearAll(); setQ(sug); }}>{sug}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky macOS Quick Look Preview Inspector */}
        {activePreview && (
          <aside className="glass exp-preview" aria-label="Component Quick Look">
            <div className="exp-prev-stage" dangerouslySetInnerHTML={{ __html: previewSvg }} />
            <div className="exp-prev-body">
              <div className="exp-prev-meta">
                <span>{activePreview.cat}</span>
                <span aria-hidden="true">·</span>
                <span>{(activePreview.pins || []).length} pins</span>
                {activePreview.core && <><span aria-hidden="true">·</span><span style={{ color: 'var(--accent-bright)', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon name="star" size={11} /> Deep Guide</span></>}
              </div>
              <h3>{activePreview.name}</h3>
              <p className="exp-prev-desc">{activePreview.summary}</p>
              {previewSpecs.length > 0 && (
                <dl className="ib-list exp-prev-specs">
                  {previewSpecs.map(([k, v], idx) => (
                    <div className="ib-row" key={idx}><dt>{k}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              )}
              <div className="exp-prev-actions">
                <a className="btn btn-primary" href={BASE_NOSLASH + '/c/' + activePreview.slug}>Open Pinout &amp; Specs</a>
                <a className="btn" href={previewStudioHref} onPointerEnter={loadStudio}><Icon name="play" size={12} /> {previewPreset ? 'Run in Studio' : 'Add to Studio'}</a>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

const HATNOTES = {
  'arduino-uno': 'Not to be confused with the Uno R4 WiFi or R4 Minima (Renesas RA4M1, USB-C) or the larger Mega 2560.',
  'arduino-uno-r4-wifi': 'This is the Uno R4 WiFi (RA4M1 + ESP32-S3, USB-C, 12×8 LED matrix) — not the ATmega328P Uno R3 (USB-B), nor the R4 Minima (same RA4M1/USB-C, no WiFi or matrix).',
  'arduino-uno-r4-minima': 'This is the Uno R4 Minima (RA4M1, USB-C, SWD header) — not the R4 WiFi (adds ESP32-S3, LED matrix, Qwiic) or the Uno R3 (ATmega328P, USB-B).',
  'arduino-mega-2560': 'This is the Mega 2560 (ATmega2560, 54 digital + 16 analog) — not the Uno R3/R4 (14 + 6). Its I2C pins are D20/D21, not A4/A5.',
  'pi-pico-w': 'This is the wireless Pico W (CYW43439) — same external pinout as the Pico, but the onboard LED is WL_GPIO0, not GP25.',
  'pi-pico-2': 'Not the original Pico (RP2040) — Pico 2 uses the RP2350 (Cortex-M33) with the same header layout.',
  'dht22': 'Not to be confused with the lower-range DHT11.',
  'bme280': 'Not to be confused with the BMP280, which has no humidity channel.',
  'esp32-devkit': 'Not to be confused with the single-core ESP8266.',
  'pi-pico': 'Not to be confused with Raspberry Pi single-board computers, or the wireless Pico W.',
  'hc-sr04': 'Not to be confused with infrared distance sensors, which emit light instead of sound.',
  'ne555': 'Not to be confused with the CMOS 7555 and related low-power equivalents.',
  'oled-ssd1306': 'Not to be confused with displays using the similar SH1106 controller.',
  'pir-hc-sr501': 'Not to be confused with active infrared sensors, which emit radiation.',
  'relay-1ch': 'For the semiconductor equivalent, see solid-state relays.',
  'l298n-module': 'Not to be confused with the smaller L293D driver.',
  'led-5mm': 'Not to be confused with an OLED display — an LED is one emitter, not a matrix.',
  'potentiometer': 'When used as a two-terminal variable resistor, see rheostat.',
  'sn74hc595': 'Not to be confused with the 74HC165, which performs the opposite input function.',
  'mpu6050': 'Not to be confused with the 9-axis MPU9250, which adds a magnetometer.',
  'ds3231': 'Not to be confused with the DS1307, which lacks a temperature-compensated crystal.',
  'breadboard-830': 'Not to be confused with perfboard or stripboard, which require soldering.'
};
function wiringStepsFor(c) {
  if (c.slug === 'dht22' || c.slug === 'dht11') return ['VCC → 5 V (or 3.3 V)', 'DATA → D2, with 10 kΩ pull-up to VCC (modules include it)', 'GND → GND', 'Sample at most every 2 s'];
  if (c.slug === 'sg90-servo') return ['Signal (orange) → D9', 'VCC (red) → 5 V regulated supply', 'GND (brown) → GND', 'Send 50 Hz PWM: 1.0 ms = 0°, 1.5 ms = 90°, 2.0 ms = 180°'];
  if (c.slug === 'hc-sr04') return ['VCC → 5 V', 'TRIG → D9 (pulse ≥10 µs)', 'ECHO → D10 (divide to 3.3 V for 3.3 V MCUs)', 'GND → GND — distance = echo_µs × 0.0343 / 2'];
  if (c.slug === 'bme280') return ['VIN → 3.3 V (breakouts accept 5 V)', 'SCL → A5 (SCL)', 'SDA → A4 (SDA) — I2C 0x76', 'GND → GND; I2C pull-ups 4.7 kΩ on long runs'];
  if (c.slug === 'oled-ssd1306') return ['GND → GND', 'VCC → 3.3 V or 5 V', 'SCL → A5', 'SDA → A4 (I2C 0x3C)'];
  if (c.slug === 'ne555') return ['Pin 8 → +5 V, pin 1 → GND, pin 4 → +5 V (RESET tied high)', 'Pin 5 → 10 nF capacitor → GND', 'RA: +5 V → pin 7 · RB: pin 7 → pins 2+6', 'Timing C: pins 2+6 → GND · OUT (pin 3) → 220 Ω → LED → GND'];
  if (c.cat === 'Microcontrollers') return ['Power via USB or regulated input rail', 'Share GND with every connected module', 'Match logic voltage (5 V boards are not 3.3 V tolerant)'];
  return ['Connect power pins to the same-voltage rail first', 'Signal pins last — check pinout above', 'Share GND between all modules and the controller'];
}
const PRESET_BY_SLUG = {};
D.PRESETS.forEach((p) => p.build.forEach((b) => { if (!PRESET_BY_SLUG[b.slug]) PRESET_BY_SLUG[b.slug] = p.id; }));

function MiniSim({ c, studioHref }) {
  const controls = (c.sim.controls || []).filter((x) => x.kind !== 'text');
  const initVals = {};
  controls.forEach((ctl) => { initVals[ctl.id] = ctl.kind === 'logselect' ? ctl.min * Math.pow(ctl.max / ctl.min, 0.5) : ctl.def; });
  const [vals, setVals] = useState(initVals);
  const [logIdx, setLogIdx] = useState({});
  const [vs, setVs] = useState(5);
  const beh = c.sim.behavior;
  const setCtl = (ctl, raw) => {
    let v = parseFloat(raw);
    if (ctl.kind === 'logselect') { setLogIdx((s) => ({ ...s, [ctl.id]: v })); v = ctl.min * Math.pow(ctl.max / ctl.min, v / 1000); }
    setVals((s) => ({ ...s, [ctl.id]: v }));
  };
  let readout = '', bandHtml = null, warnTxt = '';
  if (beh === 'led') {
    const vf = vals.vf != null ? vals.vf : (c.vf || 2.0);
    const iMa = Math.max(0, (vs - vf) / 220 * 1000);
    const b = L.clamp(iMa / 20, 0, 1);
    readout = `Vs ${vs.toFixed(1)} V · Vf ${vf.toFixed(1)} V · 220 Ω → ${iMa.toFixed(1)} mA · ${Math.round(b * 100)}% brightness`;
    if (iMa > 30) warnTxt = 'Overcurrent (>30 mA) — raise series resistance';
  } else if (beh === 'servo') {
    const deg = vals.targetDeg != null ? vals.targetDeg : 90;
    readout = `PWM ${(1 + deg / 180).toFixed(2)} ms / 20 ms · target ${Math.round(deg)}°`;
  } else if (beh === 'sensor-env') {
    readout = `Temp ${(+vals.tempC).toFixed(1)} °C` + (vals.humidity != null ? ` · RH ${Math.round(vals.humidity)}%` : '') + (vals.pressureHPa != null ? ` · ${(+vals.pressureHPa).toFixed(1)} hPa (~${Math.round(44330 * (1 - Math.pow(vals.pressureHPa / 1013.25, 0.1903)))} m)` : '');
  } else if (beh === 'sensor-distance') {
    const cm = vals.distanceCm || 85;
    readout = `Echo ${Math.round(L.ultrasonicUs(cm)).toLocaleString()} µs → ${cm.toFixed(0)} cm · ${cm < 50 ? 'CLOSE ZONE' : cm < 100 ? 'CAUTION ZONE' : 'CLEAR ZONE'}`;
  } else if (beh === 'resistor') {
    const ohms = vals.ohms || 220;
    const bands = L.resistorColorBands(ohms, (c.params && c.params.tolPct) || 5);
    bandHtml = bands ? (<div className="band-row">{bands.map((b, i) => <span key={i}><span className="band" style={{ display: 'block', background: b.hex }} /><span className="band-lab">{b.name.split(' ')[0]}</span></span>)}<b className="mono" style={{ marginLeft: 8 }}>{L.fmtOhms(ohms)}</b></div>) : null;
    readout = `${L.fmtOhms(ohms)} · @ 5 V → ${(5 / ohms * 1000).toFixed(1)} mA · P = ${(25 / ohms).toFixed(3)} W`;
  } else if (beh === 'potentiometer') {
    const w = (vals.wiper != null ? vals.wiper : 50) / 100;
    readout = `Wiper ${Math.round(w * 100)}% → ${(5 * w).toFixed(2)} V (of 5 V) · 10-bit ADC ≈ ${Math.round(1023 * w)}`;
  } else if (beh === 'ne555') {
    const r = L.ic555Astable(vals.raOhms || 1000, vals.rbOhms || 47000, vals.cFarad || 1e-5);
    readout = `f = ${r.fHz.toFixed(2)} Hz · duty ${Math.round(r.duty * 100)}% · T = ${(r.periodS * 1000).toFixed(1)} ms`;
  } else if (beh === 'ldr') {
    const ohms2 = L.ldrOhms(vals.lux || 300), vout = L.voltageDivider(5, ohms2, 10000);
    readout = `${vals.lux} lux → R ≈ ${L.fmtOhms(Math.round(ohms2))} → divider (10 kΩ) = ${vout.toFixed(2)} V · ADC ≈ ${L.voltageToAdc(vout, 10, 5)}`;
  } else if (beh === 'sensor-motion') {
    readout = vals.motion > 0.5 ? 'MOTION DETECTED — OUT = HIGH (3.3 V)' : 'Idle — OUT = LOW (0.0 V)';
  } else if (beh === 'capacitor') {
    const cv = vals.chargeV || 3;
    readout = `470 µF @ ${cv.toFixed(1)} V → E = ½CV² = ${(L.capEnergy(470e-6, cv) * 1000).toFixed(2)} mJ`;
  } else if (beh === 'ws2812') {
    const hue = vals.hue || 200, br = (vals.brightness || 80) / 100;
    readout = `GRB @ 800 kbps · hue ${hue}° · ${Math.round(br * 100)}% · ≈ ${(1 + br * 59).toFixed(0)} mA peak`;
  } else if (beh === 'regulator') {
    const vin = vals.vin || 12, il = vals.loadA || 0.5, vout = vin >= 7 ? 5 : Math.max(0, vin - 2);
    readout = `Vin ${vin.toFixed(1)} V → Vout ${vout.toFixed(1)} V · Pd = ${Math.max(0, (vin - vout) * il).toFixed(2)} W`;
    if (vin < 7) warnTxt = 'Below dropout voltage (7 V min for 5 V regulation)';
  } else {
    readout = Object.keys(vals).map((k) => `${k}=${(+vals[k]).toFixed(1)}`).join(' · ') || 'Wire this part in Circuit Studio to inspect live nodal behavior.';
  }
  let liveState = {};
  if (beh === 'led') {
    const vf = vals.vf != null ? vals.vf : (c.vf || 2.0);
    liveState = { brightness: L.clamp(Math.max(0, (vs - vf) / 220 * 1000) / 20, 0, 1) };
  } else if (beh === 'servo') {
    liveState = { angle: vals.targetDeg != null ? vals.targetDeg : 90 };
  } else if (beh === 'ne555') {
    liveState = { freq: L.ic555Astable(vals.raOhms || 1000, vals.rbOhms || 47000, vals.cFarad || 1e-5).fHz };
  }
  const hasStage = ['led', 'servo', 'oled', 'lcd', 'resistor', 'ws2812', 'potentiometer', 'sensor-env', 'sensor-distance', 'sensor-motion', 'capacitor', 'ne555'].includes(beh);
  const stage = hasStage ? (
    <div className="sim-stage" dangerouslySetInnerHTML={{ __html: renderHardwareSvg(c, { width: 290, height: 164, pad: 8, live: { params: vals, state: liveState, showReadout: true, running: true } }) }} />
  ) : null;
  const hasControls = controls.length > 0 || beh === 'led';
  return (
    <div className="glass mini-sim-v2">
      <div className="ms-head">
        <div>
          <h3><Icon name="activity" size={15} style={{ color: 'var(--green)' }} /> Interactive Bench</h3>
          <span className="muted small">Runs the same electrical equations as Circuit Studio</span>
        </div>
        <a className="btn btn-sm btn-primary" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Full Circuit in Studio</a>
      </div>
      {hasControls ? (
        <div className={'ms-grid' + (stage ? ' has-stage' : '')}>
          <div className="ms-controls">
            {controls.map((ctl) => {
              const isLog = ctl.kind === 'logselect';
              const sliderVal = isLog ? (logIdx[ctl.id] != null ? logIdx[ctl.id] : 500) : vals[ctl.id];
              const pct = isLog ? sliderVal / 10 : ((vals[ctl.id] - ctl.min) / (ctl.max - ctl.min) * 100);
              return (
                <div className="ctl-row" key={ctl.id}>
                  <label htmlFor={'ms-' + ctl.id}>{ctl.label}</label>
                  <input type="range" id={'ms-' + ctl.id} min={isLog ? 0 : ctl.min} max={isLog ? 1000 : ctl.max} step={isLog ? 1 : (ctl.step || (ctl.max - ctl.min) / 100)} value={sliderVal}
                    style={{ '--fill': pct + '%' }} onChange={(e) => setCtl(ctl, e.target.value)} />
                  <output>{fmtCtlValue(ctl, vals[ctl.id])}</output>
                </div>
              );
            })}
            {beh === 'led' && (
              <div className="ctl-row">
                <label htmlFor="ms-vs">Supply voltage</label>
                <input type="range" id="ms-vs" min="0" max="12" step="0.1" value={vs} style={{ '--fill': (vs / 12 * 100) + '%' }} onChange={(e) => setVs(parseFloat(e.target.value))} />
                <output>{vs.toFixed(1)} V</output>
              </div>
            )}
            {bandHtml}
            <div className="mini-readout mono" aria-live="polite">{readout}</div>
            {warnTxt && <div className="ms-warn"><Icon name="alert" size={13} /> {warnTxt}</div>}
          </div>
          {stage && <div className="ms-stage-col">{stage}</div>}
        </div>
      ) : (
        <div className="ms-empty">
          <p className="muted small">Wire <b>{c.name}</b> into a complete circuit in Circuit Studio to inspect live pin voltages, waveforms, and firmware execution.</p>
          <a className="btn btn-sm btn-primary" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Open in Studio</a>
        </div>
      )}
    </div>
  );
}

function cleanPartQuery(name) {
  return String(name || '').replace(/[—–].*$/, '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || String(name || '');
}
function allDatasheetUrl(name) {
  return 'https://www.alldatasheet.com/view.jsp?Searchword=' + encodeURIComponent(cleanPartQuery(name));
}
function octopartUrl(name) {
  return 'https://octopart.com/search?q=' + encodeURIComponent(cleanPartQuery(name));
}
function pdfSearchUrl(name) {
  return 'https://www.google.com/search?q=' + encodeURIComponent(cleanPartQuery(name) + ' datasheet filetype:pdf');
}

function DatasheetCard({ ds, status, name, specs, voltage, pinCount, buses }) {
  const [preview, setPreview] = useState(false);
  const url = (ds && ds.url) || '';
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
  const isSearch = /(alldatasheet|octopart|google|digikey)\.com$/.test(host);
  const verifiedTxt = ds && ds.verified ? 'Verified ' + ds.verified : '';
  const statusLabel = status === 'pdf' ? 'Direct PDF' : status === 'blocked' ? (isSearch ? 'Datasheet Directory' : 'Publisher Page') : status === 'dead' ? 'Link Unreachable' : 'Datasheet Lookup';
  const statusCol = status === 'pdf' ? 'var(--green)' : status === 'blocked' ? 'var(--accent-bright)' : 'var(--orange)';
  return (
    <section className="glass ds-card" aria-label="Datasheet">
      <header className="ds-head">
        <div>
          <h3><Icon name="file" size={15} style={{ color: statusCol }} /> {(ds && ds.label) || 'Official Datasheet'}</h3>
          <p className="ds-meta">
            <span>{host || 'AllDatasheet / Octopart'}</span>
            <span> · </span>
            <span style={{ color: statusCol, fontWeight: 600 }}>{statusLabel}</span>
            {verifiedTxt && <><span> · </span><Icon name="check" size={12} style={{ color: 'var(--green)' }} /> <span>{verifiedTxt}</span></>}
          </p>
        </div>
        {status === 'pdf' && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={() => setPreview((v) => !v)}>{preview ? 'Hide Preview' : 'Preview PDF'}</button>
            <a className="btn btn-sm btn-primary" href={url} target="_blank" rel="noopener noreferrer">Open PDF <Icon name="external" size={12} /></a>
          </div>
        )}
      </header>
      {/* Datasheet data presented directly on the page: document facts + every specification */}
      <div className="ds-data">
        <table className="spec-table" aria-label="Datasheet data">
          <tbody>
            <tr><td>Document</td><td>{(ds && ds.label) || 'Official Datasheet'} — {statusLabel}{verifiedTxt ? ' · ' + verifiedTxt : ''}</td></tr>
            <tr><td>Publisher</td><td>{host || (isSearch ? 'Datasheet directory (AllDatasheet / Octopart)' : '—')}</td></tr>
            {voltage && voltage !== '—' && <tr><td>Supply voltage</td><td>{voltage}</td></tr>}
            {buses && <tr><td>Interfaces</td><td>{buses}</td></tr>}
            {pinCount > 0 && <tr><td>Terminals</td><td>{pinCount} pins</td></tr>}
            {(specs || []).map(([k, v], i) => (
              <tr key={k + i}><td>{k}</td><td>{v}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {status === 'pdf' && preview && (
        <>
          <iframe className="ds-frame" src={url} title={name + ' datasheet PDF'} loading="lazy" sandbox="allow-same-origin allow-downloads" referrerPolicy="strict-origin-when-cross-origin" />
          <p className="ds-meta" style={{ marginTop: 6 }}>Embedded datasheet preview — if it stays blank, the publisher blocks embedding; use Open PDF above.</p>
        </>
      )}
      {status === 'blocked' && (
        <div className="ds-unavailable">
          <span>
            {isSearch
              ? 'Open instant datasheet lookup on AllDatasheet, Octopart, or direct PDF search.'
              : 'This publisher disables inline PDF embedding — open directly in a new tab.'}
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn btn-sm btn-primary" href={isSearch ? allDatasheetUrl(name) : url} target="_blank" rel="noopener noreferrer">
              {isSearch ? 'AllDatasheet' : 'Open at Publisher'} <Icon name="external" size={12} />
            </a>
            <a className="btn btn-sm" href={octopartUrl(name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={pdfSearchUrl(name)} target="_blank" rel="noopener noreferrer">PDF Search <Icon name="external" size={12} /></a>
          </div>
        </div>
      )}
      {(status === 'dead' || status === 'none') && (
        <div className="ds-unavailable">
          <span>{status === 'dead' ? 'The stored PDF link is unreachable — use instant datasheet lookup below.' : 'Search instant datasheet mirrors for this component.'}</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn btn-sm btn-primary" href={allDatasheetUrl(name)} target="_blank" rel="noopener noreferrer">AllDatasheet <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={octopartUrl(name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={pdfSearchUrl(name)} target="_blank" rel="noopener noreferrer">PDF Search <Icon name="external" size={12} /></a>
          </div>
        </div>
      )}
      {status === 'pdf' && url && (
        <div className="ds-unavailable">
          <span>More sources for this datasheet:</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn btn-sm" href={allDatasheetUrl(name)} target="_blank" rel="noopener noreferrer">AllDatasheet <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={octopartUrl(name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={pdfSearchUrl(name)} target="_blank" rel="noopener noreferrer">PDF Search <Icon name="external" size={12} /></a>
          </div>
        </div>
      )}
      <p className="ds-print-link2">Datasheet: <a href={url || allDatasheetUrl(name)} target="_blank" rel="noopener noreferrer">{url || allDatasheetUrl(name)}</a>{verifiedTxt ? ' · ' + verifiedTxt : ''} <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(url || allDatasheetUrl(name)); }}>Copy link</button></p>
    </section>
  );
}

function Article({ slug, onToast }) {
  const c = bySlug.get(slug);
  const [tipId, setTipId] = useState(null);
  const [activeToc, setActiveToc] = useState('pinout');
  const [ibMode, setIbMode] = useState('hardware');
  const [ibPhotoErr, setIbPhotoErr] = useState(false);
  const [ibPhotoLoaded, setIbPhotoLoaded] = useState(false);
  const [pinQ, setPinQ] = useState('');
  const [pinBus, setPinBus] = useState('All');

  useEffect(() => { setIbPhotoErr(false); setIbPhotoLoaded(false); setTipId(null); setIbMode('hardware'); setPinQ(''); setPinBus('All'); }, [slug]);


  if (!c) {
    return (
      <div className="view">
        <h2>Component not found</h2>
        <p className="muted">No component with slug “{slug}”.</p>
        <a className="btn btn-primary" href={BASE_NOSLASH + '/explore'}>Browse catalog</a>
      </div>
    );
  }

  const fam = c.generated && c.familySlug ? bySlug.get(c.familySlug) : c;
  const cm = catMeta(c.cat);
  const lead = (fam && fam.lead) || c.summary;
  const how = (fam && fam.how) || c.summary;
  const wiring = (fam && fam.wiringNote) || '';
  const boardHat = /^board-arduino-uno-r4-wifi/.test(c.slug) ? HATNOTES['arduino-uno-r4-wifi']
    : /^board-arduino-uno-r4-minima/.test(c.slug) ? HATNOTES['arduino-uno-r4-minima']
    : /^board-arduino-mega-2560/.test(c.slug) ? HATNOTES['arduino-mega-2560']
    : /^board-pico-w/.test(c.slug) ? HATNOTES['pi-pico-w']
    : /^board-pico-2(?!-w)/.test(c.slug) ? HATNOTES['pi-pico-2'] : '';
  const hat = HATNOTES[c.slug] || boardHat || (fam && !String(c.slug).startsWith('board-') && HATNOTES[fam.slug]) || '';
  const specs = (fam && fam !== c && c.generated) ? fam.specs.concat(c.specs || []) : (c.specs || []); // fam===c when familySlug null: concat would double own specs
  const ds = c.datasheet || (fam && fam.datasheet) || {};
  const dsStatus = L.datasheetStatus(ds);
  const related = useMemo(() => D.CORE.filter((x) => x.cat === c.cat && x.slug !== c.slug).slice(0, 4), [c.cat, c.slug]);
  const siblings = useMemo(() => {
    const famSlug = c.familySlug || (c.core ? c.slug : '');
    if (!famSlug) return [];
    const out = [];
    for (let i = 0; i < CATALOG.length && out.length < 9; i++) {
      const x = CATALOG[i];
      if ((x.familySlug === famSlug || x.slug === famSlug) && x.slug !== c.slug) out.push(x);
    }
    return out;
  }, [c.slug, c.familySlug, c.core]);

  const pins = c.pins || [];
  const pinBuses = useMemo(() => {
    const set = new Set();
    pins.forEach((p) => (L.pinTagOf ? L.pinTagOf(p) : [p.type]).forEach((t) => set.add(t)));
    return ['All', ...['Power', 'GND', 'I2C', 'SPI', 'UART', 'PWM', 'ADC', 'GPIO', 'Signal'].filter((b) => set.has(b))];
  }, [pins]);

  const filteredPins = useMemo(() => {
    const nq = norm(pinQ).trim();
    return pins.filter((p) => {
      const tags = L.pinTagOf ? L.pinTagOf(p) : [p.type];
      if (pinBus !== 'All' && !tags.includes(pinBus)) return false;
      if (nq && !norm(p.id + ' ' + p.name + ' ' + p.desc + ' ' + tags.join(' ')).includes(nq)) return false;
      return true;
    });
  }, [pins, pinQ, pinBus]);

  const toc = [
    ['pinout', 'Pinout', 'chip'],
    ['simulation', 'Live Bench', 'activity'],
    ['specifications', 'Specs', 'sliders'],
    ['wiring', 'Wiring', 'studio'],
    ['datasheet', 'Datasheet', 'file']
  ];
  const preset = PRESET_BY_SLUG[c.slug] || (fam && PRESET_BY_SLUG[fam.slug]);
  const photoInfo = useCommonsImage(c.name, c.img || null);
  /* Photo speed: warm the HTTP cache on idle so the Real Photo / Compare tabs open instantly.
     NOTE: must stay BELOW the photoInfo declaration (deps array reads it during render). */
  useEffect(() => {
    const src = photoInfo && photoInfo.src; if (!src) return;
    if (typeof requestIdleCallback === 'function') { const h = requestIdleCallback(() => prewarmImg(src), { timeout: 1200 }); return () => cancelIdleCallback(h); }
    const t = setTimeout(() => prewarmImg(src), 600); return () => clearTimeout(t);
  }, [photoInfo && photoInfo.src]);

  useEffect(() => {
    const main = document.getElementById('main'); if (!main) return;
    const onScroll = () => {
      let cur = 'pinout';
      toc.forEach(([id]) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top - main.getBoundingClientRect().top <= 180) cur = id;
      });
      setActiveToc(cur);
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => main.removeEventListener('scroll', onScroll);
  }, [slug]);

  const scrollTo = (id) => {
    setActiveToc(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  const isBB = String(c.slug).startsWith('breadboard-');
  const voltageTxt = c.voltage || (fam && fam.voltage) || (specs.find(([k]) => /volt|supply|vcc/i.test(k)) || [])[1] || '—';
  const busList = [...new Set(pins.flatMap((p) => (L.pinTagOf ? L.pinTagOf(p) : [])).filter((t) => ['I2C', 'SPI', 'UART', 'PWM', 'ADC', 'DAC'].includes(t)))];
  const busTxt = busList.length ? busList.slice(0, 3).join(' · ') : (c._sub || c.cat);
  const studioHref = preset ? (BASE_NOSLASH + '/studio?preset=' + preset) : (BASE_NOSLASH + '/studio?add=' + c.slug);
  const dsHref = (dsStatus === 'pdf' || dsStatus === 'blocked')
    ? (ds.url || allDatasheetUrl(c.name))
    : allDatasheetUrl(c.name);
  const dsLabel = dsStatus === 'pdf' ? 'Datasheet PDF' : dsStatus === 'blocked' ? 'Open Datasheet' : 'Find Datasheet';

  const copySummary = () => {
    const text = `${c.name} (${c.cat})\n${lead.split('\n')[0]}\n` + specs.slice(0, 6).map(([k, v]) => `- ${k}: ${v}`).join('\n');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => onToast && onToast('Copied part summary & specs'));
  };
  const copySpec = (k, v) => {
    if (navigator.clipboard) navigator.clipboard.writeText(`${k}: ${v}`).then(() => onToast && onToast(`Copied ${k}`));
  };

  return (
    <div className="view prod-view">
      {/* Crisp macOS Breadcrumb */}
      <nav className="crumb prod-crumb" aria-label="Breadcrumb">
        <a href={BASE_NOSLASH + '/'}>Home</a>
        <Icon name="chevronRight" size={12} />
        <a href={BASE_NOSLASH + '/explore?cat=' + encodeURIComponent(c.cat)}>{c.cat}</a>
        {c._sub && <><Icon name="chevronRight" size={12} /><span>{c._sub}</span></>}
        <Icon name="chevronRight" size={12} />
        <span className="crumb-cur">{c.name}</span>
      </nav>

      {/* Commanding Above-the-Fold Split Hardware Showcase Hero */}
      <header className="prod-hero-v2 glass" id="art-h1" tabIndex={-1}>
        <div className="prod-hero-left">
          <div className="prod-meta">
            <span className="prod-cat-ic" style={{ color: cm.color }}><Icon name={cm.icon} size={14} /></span>
            <span>{c.cat}</span>
            {c._sub && <><span aria-hidden="true">·</span><span>{c._sub}</span></>}
            {c.core && <><span aria-hidden="true">·</span><span style={{ color: 'var(--accent-bright)' }}>Deep Reference</span></>}
          </div>
          <h1>{c.name}</h1>
          {hat && <p className="hatnote">{hat}</p>}
          <p className="prod-lead">{mdNodes(lead.split('\n')[0])}</p>

          {/* 4-Cell Quick-Glance Telemetry Strip */}
          <div className="prod-kpi-strip" role="list" aria-label="Key hardware metrics">
            <div role="listitem"><span>Voltage</span><b className="mono">{voltageTxt}</b></div>
            <div role="listitem"><span>Terminals</span><b className="mono">{pins.length} {pins.length === 1 ? 'pin' : 'pins'}</b></div>
            <div role="listitem"><span>Interface</span><b>{busTxt}</b></div>
            <div role="listitem"><span>Datasheet</span><b style={{ color: dsStatus === 'pdf' ? 'var(--green)' : 'var(--text-1)' }}>{dsStatus === 'pdf' ? 'Verified PDF' : dsStatus === 'blocked' ? 'Publisher' : 'Search'}</b></div>
          </div>

          <div className="prod-hero-actions">
            <a className="btn btn-primary prod-cta" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={13} /> {preset ? 'Run Pre-Wired Circuit' : 'Open in Circuit Studio'}</a>
            <a className="btn prod-cta-sec" href={dsHref} target="_blank" rel="noopener noreferrer"><Icon name="file" size={14} /> {dsLabel} <Icon name="external" size={12} /></a>
            <button type="button" className="btn btn-sm prod-copy-btn" onClick={copySummary} title="Copy part summary & key specs"><Icon name="copy" size={13} /> Copy Specs</button>
          </div>
        </div>

        {/* High-Impact Interactive Hardware Stage */}
        <div className="prod-hero-stage">
          {photoInfo && photoInfo.src && !ibPhotoErr && (
            <div className="ib-toggle prod-stage-seg" role="tablist" aria-label="Visual mode">
              <button type="button" role="tab" aria-selected={ibMode === 'hardware'} className={ibMode === 'hardware' ? 'on' : ''} onClick={() => setIbMode('hardware')}>Hardware</button>
              <button type="button" role="tab" aria-selected={ibMode === 'photo'} className={ibMode === 'photo' ? 'on' : ''} onClick={() => setIbMode('photo')} onMouseEnter={() => prewarmImg(photoInfo.src)} onFocus={() => prewarmImg(photoInfo.src)}>Real Photo</button>
            </div>
          )}
          {photoInfo && photoInfo.src && !ibPhotoErr && ibMode === 'photo' ? (
            <div className="prod-stage-visual prod-stage-photo">
              <img src={photoInfo.src} srcSet={smallThumb(photoInfo.src) !== photoInfo.src ? `${smallThumb(photoInfo.src)} 320w, ${photoInfo.src} 640w` : undefined} sizes="(max-width:760px) 92vw, 520px" alt={c.name + ' — real photograph'} referrerPolicy="no-referrer" loading="lazy" decoding="async" className={ibPhotoLoaded ? 'loaded' : ''} onLoad={() => setIbPhotoLoaded(true)} onError={() => setIbPhotoErr(true)} />
              {(photoInfo.page || c.imgCredit) && (
                <div className="ib-credit">
                  {photoInfo.page ? <>Photo: <a href={photoInfo.page} target="_blank" rel="noopener noreferrer">{photoInfo.title.replace(/^File:/, '')}</a>{photoInfo.license ? ` · ${photoInfo.license}` : ''}</> : c.imgCredit}
                </div>
              )}
            </div>
          ) : (
            <div className="prod-stage-visual" onClick={() => scrollTo('pinout')} title="Jump to interactive pinout diagram" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') scrollTo('pinout'); }}>
              <div className="prod-stage-art" dangerouslySetInnerHTML={{ __html: svgArt(c, { width: 400, height: 244, pad: 12 }) }} />
              <span className="prod-stage-hint"><Icon name="zoomIn" size={12} /> Inspect Interactive Pinout</span>
            </div>
          )}
        </div>
      </header>

      {c.generated && (
        <div className="mac-notice">
          <b>Catalog variant</b> — Permutation of the <a href={BASE_NOSLASH + '/c/' + fam.slug}>{fam.name}</a> family. Electrical model and datasheet are inherited; value, rating, and package are specific to this entry.
        </div>
      )}

      {/* Sticky Frosted Section Jump Bar */}
      <nav className="prod-nav" aria-label="Section navigation">
        <div className="prod-seg" role="tablist">
          {toc.map(([id, label, ic]) => (
            <button key={id} type="button" role="tab" aria-selected={activeToc === id}
              className={activeToc === id ? 'on' : ''} onClick={() => scrollTo(id)}>
              <Icon name={ic} size={13} /> {label}
            </button>
          ))}
        </div>
        <a className="btn btn-sm btn-primary prod-nav-cta" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Studio</a>
      </nav>

      {/* Main Content Flow */}
      <div className="prod-body-v2">
        {how && how !== lead.split('\n')[0] && (
          <section className="prod-overview-copy">
            <p className="prod-prose">{mdNodes(how)}</p>
          </section>
        )}

        {/* 1. Interactive Pinout & Searchable Pin Matrix */}
        <section className="prod-section" id="pinout">
          <div className="prod-sec-head">
            <h2>Pinout &amp; Terminal Reference</h2>
            <span className="prod-sec-sub">Hover or click any pad or table row to highlight its bus and voltage role</span>
          </div>
          <PinoutPoster c={c} fam={fam} tipId={tipId} setTipId={setTipId} photoInfo={photoInfo} baseNoslash={BASE_NOSLASH} logic={L} />

          {!isBB && pins.length > 0 && (
            <div className="mac-group pin-matrix-card">
              <div className="pin-matrix-bar">
                <label className="search-field pin-search">
                  <Icon name="search" size={13} />
                  <input type="search" placeholder={`Filter ${pins.length} pins (e.g. SDA, PWM, GND, A0)…`} value={pinQ} onChange={(e) => setPinQ(e.target.value)} aria-label="Filter pins" />
                  {pinQ && <button type="button" className="exp-clear-x" onClick={() => setPinQ('')} aria-label="Clear pin filter"><Icon name="x" size={11} /></button>}
                </label>
                {pinBuses.length > 2 && (
                  <div className="pin-bus-bar" role="group" aria-label="Filter pins by bus">
                    {pinBuses.map((b) => (
                      <button key={b} type="button" className={pinBus === b ? 'on' : ''} onClick={() => setPinBus(b)}>{b}</button>
                    ))}
                  </div>
                )}
              </div>
              <div className="pin-scroll">
                <table className="pin-table" aria-label="Pin list">
                  <thead>
                    <tr><th>Pin</th><th>Name</th><th>Signal</th><th>Function &amp; Bus</th></tr>
                  </thead>
                  <tbody>
                    {filteredPins.map((p) => {
                      const col = (L.PIN_TAG_COLORS && L.PIN_TAG_COLORS[L.pinTagOf(p)[0]]) || PIN_COLORS[p.type] || '#888';
                      const active = tipId === p.id;
                      return (
                        <tr key={p.id} className={active ? 'pin-row-on' : ''} onMouseEnter={() => setTipId(p.id)} onClick={() => setTipId(active ? null : p.id)}>
                          <td>{p.id}</td>
                          <td>{p.name}</td>
                          <td><span className="pin-sig-txt" style={{ color: col }}>{p.type}</span></td>
                          <td>{p.desc} <span className="muted">· {L.pinTagOf(p).join(' / ')}</span></td>
                        </tr>
                      );
                    })}
                    {!filteredPins.length && (
                      <tr><td colSpan={4} className="muted small" style={{ textAlign: 'center', padding: 18 }}>No pins match “{pinQ}”.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* 2. Live Interactive Bench */}
        <section className="prod-section" id="simulation">
          <div className="prod-sec-head">
            <h2>Live Simulation Bench</h2>
            <span className="prod-sec-sub">Real-time electrical model</span>
          </div>
          <MiniSim c={c} studioHref={studioHref} />
        </section>

        {/* 3. Side-by-Side Technical Specifications & Wiring Guide */}
        <div className="prod-two-col">
          <section className="prod-section" id="specifications">
            <div className="prod-sec-head">
              <h2>Technical Specifications</h2>
              <span className="prod-sec-sub">{specs.length} params · click any row to copy</span>
            </div>
            <div className="mac-group">
              <table className="spec-table spec-table-copy">
                <tbody>
                  {specs.map(([k, v], i) => (
                    <tr key={i} onClick={() => copySpec(k, v)} title="Click to copy specification">
                      <td>{k}</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!isBB && pins.length > 0 && (() => {
              const roleMap = {};
              pins.forEach((p) => {
                const key = /^GND/i.test(p.id) ? 'GND' : (p.type || 'signal');
                roleMap[key] = (roleMap[key] || 0) + 1;
              });
              const entries = Object.entries(roleMap).sort((a, b) => b[1] - a[1]);
              return (
                <div className="mac-group prod-pin-summary">
                  <div className="prod-ps-head">
                    <span>Interface &amp; Pin Breakdown</span>
                    <span className="mono">{pins.length} terminals</span>
                  </div>
                  <div className="prod-ps-grid">
                    {entries.map(([role, count]) => {
                      const col = role === 'GND' ? PIN_COLORS.gnd : (PIN_COLORS[role] || '#8A8F98');
                      return (
                        <div key={role} className="prod-ps-item">
                          <span className="prod-ps-dot" style={{ background: col }} />
                          <span className="prod-ps-lbl">{role}</span>
                          <b className="mono">{count}</b>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </section>

          <section className="prod-section" id="wiring">
            <div className="prod-sec-head">
              <h2>Wiring &amp; Hookup Guide</h2>
              <span className="prod-sec-sub">Voltage-safe checklist</span>
            </div>
            {wiring && <p className="prod-prose" style={{ marginBottom: 10 }}>{mdNodes(wiring)}</p>}
            <div className="mac-group mac-steps">
              <ol>
                {wiringStepsFor(c).map((s, i) => (
                  <li key={i}><span className="step-num">{i + 1}</span><span>{mdNodes(s)}</span></li>
                ))}
              </ol>
            </div>
            <div className="mac-notice mac-notice-warm">
              <b>Studio wiring:</b> Choose any wire color freely for your own circuit organization, and hover any pin or wire to probe live voltage.{' '}
              <a href={studioHref} onPointerEnter={loadStudio}>{preset ? 'Open pre-wired circuit' : 'Wire in Studio'} <Icon name="arrowRight" size={12} /></a>
            </div>
          </section>
        </div>

        {siblings.length > 0 && (
          <section className="prod-section">
            <div className="prod-sec-head">
              <h2>Other Values &amp; Variants in {fam.name}</h2>
              <span className="prod-sec-sub">{siblings.length} related variants</span>
            </div>
            <div className="prod-siblings prod-siblings-wide">
              <div className="prod-sib-list">
                {siblings.map((s) => (
                  <a key={s.slug} href={BASE_NOSLASH + '/c/' + s.slug} className="prod-sib-link">
                    {s.name.replace(fam.name, '').trim() || s.name}
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 4. Datasheet & Verification */}
        <section className="prod-section" id="datasheet">
          <div className="prod-sec-head">
            <h2>Datasheet &amp; Documentation</h2>
          </div>
          <DatasheetCard ds={ds} status={dsStatus} name={c.name} specs={specs} voltage={voltageTxt} pinCount={pins.length} buses={busList.length ? busList.join(' · ') : ''} />
          <div className="mac-group prod-refs">
            <ol>
              <li>Manufacturer reference: <a href={(c.datasheet || {}).url || '#'} target="_blank" rel="noopener noreferrer">{(c.datasheet || {}).label || 'Datasheet search'} <Icon name="external" size={12} /></a></li>
              <li>Datasheet mirrors for “{c.name}”: <a href={allDatasheetUrl(c.name)} target="_blank" rel="noopener noreferrer">AllDatasheet <Icon name="external" size={12} /></a> · <a href={octopartUrl(c.name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a> · <a href={pdfSearchUrl(c.name)} target="_blank" rel="noopener noreferrer">Direct PDF Search <Icon name="external" size={12} /></a></li>
              <li>Schemarick hardware pinout &amp; nodal model — verify against your exact module revision before PCB fabrication.</li>
            </ol>
          </div>
        </section>

        {/* 5. Visual Related Hardware Grid */}
        {related.length > 0 && (
          <section className="prod-section">
            <div className="prod-sec-head">
              <h2>Related {c.cat}</h2>
              <a href={BASE_NOSLASH + '/explore?cat=' + encodeURIComponent(c.cat)}>Browse all {c.cat} <Icon name="arrowRight" size={13} /></a>
            </div>
            <div className="hw-grid">{related.map((r) => <HardwareTile key={r.slug} c={r} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}

const PROJ_META = {
  'Blink LED': { concept: 'voltage-current', tip: 'Size the series resistor from (Vsupply − Vf) / I — 220 Ω keeps a red 5 mm LED safely under 15 mA.' },
  'Traffic Light': { concept: 'led-current-limiting', tip: 'Give every LED its own current-limiting resistor so brightness never shifts when multiple outputs turn on.' },
  'Temperature Station': { concept: 'ldr-thermistor-sensing', tip: 'Respect the DHT22 2-second minimum polling interval and keep I2C pull-ups between 4.7 kΩ and 10 kΩ.' },
  'Ultrasonic Parking Sensor': { concept: 'ultrasonic-timing', tip: 'Divide echo round-trip time by 2 (cm ≈ µs × 0.0343 / 2) and filter out stray reflections.' },
  'Servo Radar': { concept: 'pwm-actuation', tip: 'Power servos from a dedicated 5 V rail with shared GND — never pull stall current from the MCU 5 V pin.' },
  '555 RC Timer': { concept: 'timer-555', tip: 'Astable frequency depends only on RA, RB, and C: f = 1.44 / ((RA + 2·RB) · C) — zero firmware needed.' },
  'Soil-Moisture Irrigation': { concept: 'analog-adc', tip: 'Add hysteresis (separate dry-on and wet-off thresholds) so the relay never chatters at the switching point.' },
  'Light Dimmer': { concept: 'voltage-divider', tip: 'Pair the LDR with a 10 kΩ fixed resistor so the midpoint spans the ADC sweet spot across room light levels.' },
  'Weather Station': { concept: 'analog-adc', tip: 'BME280 (0x76) and SSD1306 OLED (0x3C) share SDA/SCL cleanly on one I2C bus with zero pin conflict.' },
  'Bluetooth ESP32 Control': { concept: 'pwm-actuation', tip: 'Match baud rates on both ends and use 3.3 V logic-level shifting when wiring 5 V UART modules to ESP32.' },
  'Burglar Alarm PIR': { concept: 'voltage-current', tip: 'Allow 30–60 s for a real HC-SR501 PIR to stabilize on power-up and debounce the arm/disarm button.' },
  'Plant Monitor (capstone)': { concept: 'ldr-thermistor-sensing', tip: 'Sample slow sensors on a non-blocking millis() scheduler so UI updates and alerts stay responsive.' }
};

function Projects() {
  const [q, setQ] = useState('');
  const [diff, setDiff] = useState('all'); // 'all' | '1' | '2' | '3'
  const [onlyPreset, setOnlyPreset] = useState(false);
  const [built, setBuilt] = useState(() => {
    try { return JSON.parse(localStorage.getItem('schemarick:projects:done') || '{}') || {}; } catch (e) { return {}; }
  });

  const toggleBuilt = (title) => {
    setBuilt((prev) => {
      const next = Object.assign({}, prev, { [title]: !prev[title] });
      try { localStorage.setItem('schemarick:projects:done', JSON.stringify(next)); } catch (e) {}
      return next;
    });
  };

  const levelOf = (d) => (String(d).match(/★/g) || []).length || 1;
  const levelLabel = (lvl) => (lvl <= 1 ? 'Beginner' : lvl === 2 ? 'Intermediate' : lvl === 3 ? 'Upper-Int' : 'Advanced');
  const levelTone = (lvl) => (lvl <= 1 ? 'var(--green)' : lvl === 2 ? 'var(--accent-bright)' : lvl === 3 ? 'var(--orange)' : 'var(--purple)');

  const doneCount = D.PROJECTS.filter((p) => built[p.t]).length;
  const presetCount = D.PROJECTS.filter((p) => p.preset).length;
  const pct = Math.round((doneCount / Math.max(1, D.PROJECTS.length)) * 100);

  const filtered = useMemo(() => {
    const nq = norm(q).trim();
    return D.PROJECTS.map((p, idx) => ({ p, idx, lvl: levelOf(p.d) })).filter(({ p, lvl }) => {
      if (onlyPreset && !p.preset) return false;
      if (diff === '1' && lvl !== 1) return false;
      if (diff === '2' && lvl !== 2) return false;
      if (diff === '3' && lvl < 3) return false;
      if (!nq) return true;
      const partNames = p.parts.map((s) => (bySlug.get(s) || {}).name || s).join(' ');
      return norm(p.t + ' ' + p.blurb + ' ' + partNames + ' ' + p.time).includes(nq);
    });
  }, [q, diff, onlyPreset]);

  return (
    <div className="view proj-view">
      <section className="proj-hero glass">
        <div className="proj-hero-main">
          <div className="calc-kicker"><Icon name="projects" size={13} /> Hands-On Curriculum</div>
          <h1>Projects Workbench</h1>
          <p className="calc-sub">12 real electronics builds from first LED blink to multi-sensor capstone — every component links to its pinout &amp; datasheet, and {presetCount} projects open pre-wired inside Circuit Studio.</p>
          <div className="proj-hero-actions">
            <a className="btn btn-primary" href={BASE_NOSLASH + '/studio?preset=blink'} onPointerEnter={loadStudio}><Icon name="play" size={12} /> Start First Build</a>
            <a className="btn" href={BASE_NOSLASH + '/learn'} onPointerEnter={loadLearn}><Icon name="learn" size={14} /> Open Learn Tracks</a>
          </div>
        </div>
        <div className="proj-progress-box">
          <div className="proj-prog-top">
            <span>Build Progress</span>
            <b className="mono">{doneCount} / {D.PROJECTS.length}</b>
          </div>
          <div className="proj-prog-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Projects completed">
            <div className="proj-prog-fill" style={{ width: pct + '%' }} />
          </div>
          <div className="proj-kpi-row">
            <div><b className="mono">{presetCount}</b><span>Live Studio Presets</span></div>
            <div><b className="mono">4</b><span>Skill Tiers</span></div>
            <div><b className="mono">{pct}%</b><span>Completed</span></div>
          </div>
        </div>
      </section>

      <div className="proj-toolbar">
        <label className="search-field proj-search">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Search builds, sensors, Arduino, 555…" aria-label="Search projects" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button type="button" className="exp-clear-x" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={12} /></button>}
        </label>
        <div className="calc-filter-bar proj-seg" role="tablist" aria-label="Filter by difficulty">
          {[['all', 'All (12)'], ['1', 'Beginner'], ['2', 'Intermediate'], ['3', 'Advanced']].map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={diff === id} className={diff === id ? 'on' : ''} onClick={() => setDiff(id)}>{lbl}</button>
          ))}
        </div>
        <button type="button" className={'exp-toggle-btn' + (onlyPreset ? ' on' : '')} aria-pressed={onlyPreset} onClick={() => setOnlyPreset((v) => !v)}>
          <Icon name="studio" size={13} /> Live Preset Ready ({presetCount})
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="glass exp-empty">
          <h3>No matching builds</h3>
          <p className="muted small">Try clearing the search query or switching difficulty filters.</p>
          <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => { setQ(''); setDiff('all'); setOnlyPreset(false); }}>Reset Filters</button>
        </div>
      ) : (
        <div className="proj-grid">
          {filtered.map(({ p, idx, lvl }) => {
            const isDone = !!built[p.t];
            const meta = PROJ_META[p.t] || {};
            const partObjs = p.parts.map((s) => bySlug.get(s)).filter(Boolean);
            const primarySlug = p.parts[0] || '';
            const studioHref = p.preset
              ? BASE_NOSLASH + '/studio?preset=' + p.preset
              : BASE_NOSLASH + '/studio' + (primarySlug ? '?add=' + primarySlug : '');
            return (
              <article key={p.t} className={'glass proj-card' + (isDone ? ' done' : '')}>
                <div className="proj-stage">
                  <span className="proj-num mono">{String(idx + 1).padStart(2, '0')}</span>
                  <div className="proj-stage-parts">
                    {partObjs.slice(0, 3).map((c) => (
                      <div key={c.slug} className="proj-thumb" title={c.name}
                        dangerouslySetInnerHTML={{ __html: svgArt(c, { width: 88, height: 54, pad: 4 }) }} />
                    ))}
                  </div>
                  <button type="button" className={'proj-done-btn' + (isDone ? ' on' : '')} aria-pressed={isDone}
                    title={isDone ? 'Mark as not built' : 'Mark build completed'}
                    onClick={() => toggleBuilt(p.t)}>
                    <Icon name="check" size={12} /> {isDone ? 'Built' : 'Mark built'}
                  </button>
                </div>

                <div className="proj-body">
                  <div className="proj-meta-row">
                    <span className="proj-tier" style={{ color: levelTone(lvl) }}>
                      <span className="proj-stars" aria-label={lvl + ' of 4 difficulty'}>
                        {[1, 2, 3, 4].map((n) => <Icon key={n} name="star" size={11} className={n <= lvl ? 'on' : 'off'} />)}
                      </span>
                      {levelLabel(lvl)}
                    </span>
                    <span className="proj-time mono"><Icon name="clock" size={11} /> {p.time}</span>
                    {p.preset && <span className="proj-ready"><Icon name="studio" size={11} /> Pre-wired</span>}
                  </div>

                  <h3>{p.t}</h3>
                  <p className="proj-blurb">{p.blurb}</p>

                  {meta.tip && (
                    <div className="proj-tip">
                      <Icon name="spark" size={12} />
                      <span>{meta.tip}</span>
                    </div>
                  )}

                  <div className="proj-bom">
                    <span className="proj-bom-lbl">Bill of Materials ({partObjs.length})</span>
                    <div className="proj-bom-list">
                      {partObjs.map((c) => (
                        <a key={c.slug} className="proj-part-link" href={BASE_NOSLASH + '/c/' + c.slug}>
                          <span className="proj-part-dot" style={{ background: catMeta(c.cat).color }} />
                          <span>{c.name.split('(')[0].trim()}</span>
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="proj-actions">
                    <a className={'btn btn-sm ' + (p.preset ? 'btn-primary' : '')} href={studioHref} onPointerEnter={loadStudio}>
                      <Icon name="play" size={11} /> {p.preset ? 'Open Preset in Studio' : 'Build in Studio'}
                    </a>
                    {meta.concept && (
                      <a className="btn btn-sm" href={BASE_NOSLASH + '/concepts/' + meta.concept} onPointerEnter={loadLearn}>
                        <Icon name="learn" size={12} /> Concept
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="proj-bench-notes" aria-label="Bench engineering notes">
        <div className="glass proj-note-card">
          <div className="proj-note-head"><Icon name="clock" size={15} style={{ color: 'var(--orange)' }} /><h4>Timing Without MCUs</h4></div>
          <p>The 555 timer build proves you don’t need a microcontroller for crisp oscillators, debounce pulses, or PWM — just R, C, and two comparator thresholds.</p>
        </div>
        <div className="glass proj-note-card">
          <div className="proj-note-head"><Icon name="sensor" size={15} style={{ color: 'var(--accent-bright)' }} /><h4>Sensor Bus Discipline</h4></div>
          <p>DHT22 sensors need ≥ 2 s between reads, while shared I2C buses (BME280 + OLED) stay rock-solid with clean 4.7 kΩ pull-ups and distinct addresses.</p>
        </div>
        <div className="glass proj-note-card">
          <div className="proj-note-head"><Icon name="power" size={15} style={{ color: 'var(--red)' }} /><h4>Actuator Power Safety</h4></div>
          <p>Never pull servo, relay-coil, or pump current from an MCU 5 V regulator pin on real hardware — supply actuators separately and tie grounds together.</p>
        </div>
      </section>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.error('[schemarick]', err); } catch (e) {} }
  render() {
    if (this.state.err) return (
      <div className="view"><h2>Something went wrong</h2>
        <p className="muted">{String((this.state.err && this.state.err.message) || this.state.err)}</p>
        <button className="btn btn-primary" onClick={() => this.setState({ err: null })}>Try again</button>{' '}
        <a className="btn" href={BASE_NOSLASH + '/explore'}>Back to catalog</a>
      </div>);
    return this.props.children;
  }
}

export default function App() {
  const [route, setRoute] = useState(() => parseHash());
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('schemarick:theme') || 'dark'; } catch (e) { return 'dark'; } }); // default dark unless the user explicitly saved a choice
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const r = parseHash();
    if (r.parts[0] === 'studio') return false;
    return typeof window === 'undefined' || window.innerWidth > 760;
  });
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try { const v = parseInt(localStorage.getItem('schemarick:sidebar-w') || '', 10); if (isFinite(v) && v >= 190 && v <= 420) return v; } catch (e) {}
    return 262;
  });
  const wasStudioRef = useRef(route.parts[0] === 'studio');
  const sidebarBeforeStudioRef = useRef(typeof window === 'undefined' || window.innerWidth > 760);
  const sidebarResizeRef = useRef(null);
  const [toastMsg, setToastMsg] = useState('');
  const [palOpen, setPalOpen] = useState(false);
  const [palQ, setPalQ] = useState('');
  const [palScope, setPalScope] = useState('all'); // 'all' | 'core' | 'circuits' | 'nav'
  const [palIdx, setPalIdx] = useState(0);
  const [recentQ, setRecentQ] = useState(() => {
    try { return JSON.parse(localStorage.getItem('schemarick:recent-search') || '[]').slice(0, 5); } catch (e) { return []; }
  });
  const deferredPalQ = useDeferredValue(palQ);
  const mainRef = useRef(null);
  const palInputRef = useRef(null);
  const palReturnFocus = useRef(null);
  const toastTimer = useRef(null);

  function startSidebarResize(e) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    sidebarResizeRef.current = { startX: e.clientX, startW: sidebarWidth };
    const onMove = (ev) => {
      if (!sidebarResizeRef.current) return;
      const next = Math.round(L.clamp(sidebarResizeRef.current.startW + (ev.clientX - sidebarResizeRef.current.startX), 190, 420));
      setSidebarWidth(next);
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      document.body.style.cursor = '';
      if (sidebarResizeRef.current) {
        setSidebarWidth((w) => { try { localStorage.setItem('schemarick:sidebar-w', String(w)); } catch (err) {} return w; });
      }
      sidebarResizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  useEffect(() => {
    const root = document.documentElement;
    /* Suppress transition storms during the switch (thousands of tiles repaint at once):
       freeze transitions for two frames, swap the theme vars, then release. */
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem('schemarick:theme', theme); } catch (e) {}
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
  }, [theme]);

  /* Instant 0ms SPA routing: intercept ALL internal <a href> clicks so no link ever triggers a full page reload */
  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    const onDocClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(href)) return;
      let url;
      try { url = new URL(a.href, location.origin); } catch (err) { return; }
      if (url.origin !== location.origin) return;
      let path = url.pathname + url.search;
      if (BASE_NOSLASH && (path === BASE_NOSLASH || path.startsWith(BASE_NOSLASH + '/'))) path = path.slice(BASE_NOSLASH.length) || '/';
      e.preventDefault();
      go(path);
      if (window.innerWidth <= 760 && document.getElementById('sidebar') && document.getElementById('sidebar').contains(a)) setSidebarOpen(false);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    document.addEventListener('click', onDocClick);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  /* Idle-preload lazy Studio, Learn & Tools chunks immediately after first paint so opening them is 0ms instant */
  useEffect(() => {
    const prefetch = () => { loadStudio().catch(() => {}); loadLearn().catch(() => {}); loadTools().catch(() => {}); };
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(prefetch, { timeout: 6000 });
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(prefetch, 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const { parts } = route;
    const isStudio = parts[0] === 'studio';
    if (isStudio && !wasStudioRef.current) {
      sidebarBeforeStudioRef.current = sidebarOpen;
      setSidebarOpen(false);
    } else if (!isStudio && wasStudioRef.current) {
      if (window.innerWidth > 760) setSidebarOpen(sidebarBeforeStudioRef.current);
    }
    wasStudioRef.current = isStudio;
    const titles = { '': 'Schemarick — Electronics encyclopedia & circuit simulator', explore: `Explore ${CATALOG.length.toLocaleString()} components | Schemarick`, studio: 'Circuit Studio | Schemarick', learn: 'Learn electronics | Schemarick', concepts: 'Concepts | Schemarick', quiz: 'Quiz | Schemarick', tools: 'Calculators | Schemarick', projects: 'Projects | Schemarick' };
    if (parts[0] === 'c') { const c = bySlug.get(parts[1]); document.title = c ? c.name + ' | Schemarick' : 'Not found | Schemarick'; }
    else document.title = titles[parts[0] || ''] || 'Schemarick';
    if (parts[0] !== 'studio' && mainRef.current) mainRef.current.focus({ preventScroll: true });
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [route]);
  const toast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2800);
  };
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (palOpen) closePalette(); else openPalette();
      } else if (e.key === 'Escape' && palOpen) closePalette();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [palOpen]);

  function openPalette() {
    palReturnFocus.current = document.activeElement;
    setPalOpen(true); setPalQ(''); setPalScope('all'); setPalIdx(0);
    setTimeout(() => { if (palInputRef.current) palInputRef.current.focus(); }, 25);
  }
  function closePalette() {
    setPalOpen(false);
    if (palReturnFocus.current && palReturnFocus.current.focus) palReturnFocus.current.focus();
  }
  function saveRecent(term) {
    const t = String(term || '').trim();
    if (!t || t.length < 2) return;
    setRecentQ((prev) => {
      const next = [t].concat(prev.filter((x) => x.toLowerCase() !== t.toLowerCase())).slice(0, 5);
      try { localStorage.setItem('schemarick:recent-search', JSON.stringify(next)); } catch (e) {}
      return next;
    });
  }

  const QUICK_NAV = useMemo(() => [
    { kind: 'nav', id: 'nav-studio', title: 'Open Circuit Studio', sub: 'Interactive schematic & Arduino simulator', ic: 'studio', col: '#0A84FF', href: '#/studio' },
    { kind: 'nav', id: 'nav-explore', title: 'Explore Component Catalog', sub: `${CATALOG.length.toLocaleString()} parts with pinouts & datasheets`, ic: 'search', col: '#30D158', href: '#/explore' },
    { kind: 'nav', id: 'nav-learn', title: 'Learn Electronics', sub: '12 interactive lessons & quizzes', ic: 'learn', col: '#BF5AF2', href: '#/learn' },
    { kind: 'nav', id: 'nav-projects', title: 'Projects Curriculum', sub: '12 guided circuits mapped into Studio', ic: 'projects', col: '#FF9F0A', href: '#/projects' },
    { kind: 'nav', id: 'nav-tools', title: 'Electronics Calculators', sub: 'Ohm’s law, LED resistor, 555 timer, RC, ADC', ic: 'calc', col: '#64D2FF', href: '#/tools' }
  ], []);

  const palItems = useMemo(() => {
    const q = deferredPalQ.trim();
    const nq = norm(q);
    const out = [];
    if (palScope === 'nav') {
      return QUICK_NAV.filter((x) => !nq || norm(x.title + ' ' + x.sub).includes(nq));
    }
    if (palScope === 'circuits') {
      return D.PRESETS
        .filter((p) => !nq || norm(p.title + ' ' + p.desc).includes(nq))
        .map((p) => ({ kind: 'circuit', id: 'cir-' + p.id, title: (p.title.split('·')[1] || p.title).trim(), sub: (p.title.split('·')[0] || 'Circuit').trim() + ' · ' + p.build.length + ' parts', desc: p.desc, ic: 'play', col: '#0A84FF', href: '#/studio?preset=' + p.id, preset: p }));
    }
    if (!q) {
      ['arduino-uno', 'esp32-devkit', 'bme280', 'oled-ssd1306', 'sg90-servo', 'ne555', 'resistor'].forEach((s) => {
        const c = bySlug.get(s);
        if (c) out.push({ kind: 'comp', id: c.slug, title: c.name, sub: c._sub || c.cat, comp: c });
      });
      if (palScope === 'all') {
        QUICK_NAV.slice(0, 3).forEach((n) => out.push(n));
      }
      return out;
    }
    const matches = searchCatalog(q);
    const filtered = palScope === 'core' ? matches.filter((c) => c.core) : matches;
    filtered.slice(0, 32).forEach((c) => out.push({ kind: 'comp', id: c.slug, title: c.name, sub: c._sub || c.cat, comp: c }));
    if (palScope === 'all') {
      D.PRESETS.filter((p) => norm(p.title + ' ' + p.desc).includes(nq)).slice(0, 4).forEach((p) => {
        out.push({ kind: 'circuit', id: 'cir-' + p.id, title: (p.title.split('·')[1] || p.title).trim(), sub: 'Runnable circuit · ' + p.build.length + ' parts', desc: p.desc, ic: 'play', col: '#0A84FF', href: '#/studio?preset=' + p.id, preset: p });
      });
      QUICK_NAV.filter((x) => norm(x.title + ' ' + x.sub).includes(nq)).slice(0, 3).forEach((n) => out.push(n));
    }
    return out;
  }, [deferredPalQ, palScope, QUICK_NAV]);

  useEffect(() => {
    if (!palOpen) return;
    const el = document.getElementById('pal-opt-' + palIdx);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [palIdx, palOpen]);

  const activePalItem = palItems[Math.min(palIdx, Math.max(0, palItems.length - 1))] || null;
  const activePalSvg = useMemo(
    () => (activePalItem && activePalItem.comp ? svgArt(activePalItem.comp, { width: 250, height: 146, pad: 8 }) : ''),
    [activePalItem]
  );

  const openPalItem = (item, toStudio) => {
    if (!item) return;
    if (palQ.trim()) saveRecent(palQ.trim());
    closePalette();
    if (item.kind === 'comp') {
      go(toStudio ? '#/studio?add=' + item.comp.slug : '#/c/' + item.comp.slug);
    } else if (item.href) {
      go(item.href);
    }
  };

  const routeKey = '/' + route.parts.join('/');
  const navMain = [
    ['#/', 'home', 'Home', ''],
    ['#/explore', 'search', 'Explore catalog', CATALOG.length.toLocaleString()],
    ['#/studio', 'studio', 'Circuit Studio', ''],
    ['#/learn', 'learn', 'Learn', '12'],
    ['#/projects', 'projects', 'Projects', '12'],
    ['#/tools', 'calc', 'Calculators', '8']
  ];
  const featured = ['arduino-uno', 'esp32-devkit', 'dht22', 'ne555', 'oled-ssd1306', 'sg90-servo', 'nodemcu-esp8266'].map((s) => bySlug.get(s)).filter(Boolean);
  let view;
  if (route.parts.length === 0) view = <Home onOpenSearch={openPalette} />;
  else if (route.parts[0] === 'explore') view = <Explore key={'exp' + (route.params.cat || '')} initialCat={route.params.cat || ''} />;
  else if (route.parts[0] === 'c' && route.parts[1]) view = <Article key={route.parts[1]} slug={route.parts[1]} onToast={toast} />;
  else if (route.parts[0] === 'studio') view = <Suspense fallback={<div className="view" />}><Studio key={'studio:' + (route.params.preset || route.params.add || route.params.s || 'def').slice(0, 40) + ':' + (route.params.tutor || '')} presetId={route.params.preset || ''} addSlug={route.params.add || ''} shareState={route.params.s || ''} tutor={route.params.tutor === '1'} concept={route.params.concept || ''} onToast={toast} /></Suspense>;
  else if (route.parts[0] === 'learn' || route.parts[0] === 'concepts' || route.parts[0] === 'quiz') view = <Suspense fallback={<div className="view" />}><Learn key={routeKey + ':' + (route.params.seed || '') + ':' + (route.params.concept || '')} parts={route.parts} params={route.params} /></Suspense>;
  else if (route.parts[0] === 'tools') view = <Suspense fallback={<div className="view" />}><Tools onToast={toast} /></Suspense>;
  else if (route.parts[0] === 'projects') view = <Projects />;
  else view = <div className="view"><h2>Page not found</h2><p className="muted">“{routeKey}” doesn’t exist in the encyclopedia.</p><a className="btn" href={BASE_NOSLASH + '/explore'}>Browse the catalog</a></div>;

  const isMac = typeof navigator !== 'undefined' && navigator.platform && navigator.platform.indexOf('Mac') !== -1;

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); if (mainRef.current) mainRef.current.focus(); }}>Skip to content</a>
      <div id="app">
        <header className="titlebar" role="banner">
          <button type="button" className="brand-home-btn" aria-label="Schemarick home" title="Schemarick — go home" onClick={() => go('#/')}><BrandLogo size={22} /></button>
          <button className="icon-btn" aria-label="Toggle sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((o) => !o)}><Icon name="sidebar" size={16} /></button>
          <div className="window-title"><b>Schemarick</b> · Electronics, explained &amp; simulated</div>
          <button className="tb-search" id="open-palette" aria-haspopup="dialog" aria-label="Spotlight search components" onClick={openPalette}>
            <span className="tb-search-ic" aria-hidden="true"><Icon name="search" size={14} /></span>
            <span className="tb-search-text">Search {CATALOG.length.toLocaleString()} parts, pins, circuits…</span>
            <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <button className="icon-btn" aria-label="Toggle light or dark appearance" title="Appearance" onClick={() => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); toast('Appearance: ' + t); }}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
          </button>
          <a className="btn btn-primary btn-sm" href={BASE_NOSLASH + '/studio'} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Studio</a>
        </header>
        <div className="shell">
          <aside className={'sidebar' + (sidebarOpen ? ' open' : ' closed')} id="sidebar" style={sidebarOpen ? { width: sidebarWidth, flexBasis: sidebarWidth } : undefined} aria-label="Primary">
            <div className="sidebar-scroll">
              <div className="brand" role="button" tabIndex={0} onClick={() => go('#/')} onKeyDown={(e) => { if (e.key === 'Enter') go('#/'); }} style={{ cursor: 'pointer' }}>
                <div className="brand-mark" aria-hidden="true"><BrandLogo size={18} /></div>
                <div><div className="brand-title">Schemarick</div><small>Encyclopedia &amp; Studio</small></div>
              </div>
              <nav aria-label="Main navigation">
                {navMain.map(([href, icName, label, cnt]) => {
                  const active = href.slice(1) === (routeKey || '/');
                  const isCalc = href === '#/tools';
                  return (
                    <button key={href} className={'nav-item' + (isCalc ? ' nav-item-calc' : '') + (active ? ' active' : '')} aria-current={active ? 'page' : undefined}
                      onPointerEnter={() => { if (href === '#/studio') loadStudio(); if (href === '#/learn') loadLearn(); if (href === '#/tools') loadTools(); }}
                      onClick={() => { go(href); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" aria-hidden="true"><Icon name={icName} size={15} /></span>
                      <span className="nav-lbl">{label}</span>
                      {cnt ? <span className="cnt">{cnt}</span> : null}
                    </button>
                  );
                })}
              </nav>
              <div className="nav-sec">Catalog</div>
              <nav aria-label="Component categories">
                {D.CATEGORIES.map((cat) => {
                  const cm = catMeta(cat);
                  const activeCat = route.parts[0] === 'explore' && route.params.cat === cat;
                  return (
                    <button key={cat} className={'nav-item' + (activeCat ? ' active' : '')} aria-current={activeCat ? 'true' : undefined} onClick={() => { go('#/explore?cat=' + encodeURIComponent(cat)); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" style={{ color: activeCat ? '#fff' : cm.color }}><Icon name={cm.icon} size={15} /></span>
                      <span className="nav-lbl">{cat}</span>
                      <span className="cnt">{(COUNTS[cat] || 0).toLocaleString()}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="nav-sec">Featured articles</div>
              <nav aria-label="Featured components">
                {featured.map((c) => {
                  const cm = catMeta(c.cat);
                  const activeArt = route.parts[0] === 'c' && route.parts[1] === c.slug;
                  return (
                    <button key={c.slug} className={'nav-item' + (activeArt ? ' active' : '')} onClick={() => { go('#/c/' + c.slug); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" style={{ color: activeArt ? '#fff' : cm.color }}><Icon name={cm.icon} size={14} /></span>
                      <span className="nav-lbl">{c.name}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="side-foot">{CATALOG.length.toLocaleString()} parts · {D.CORE.length} deep articles<br />Datasheets link to official PDFs</div>
          </aside>
          {sidebarOpen && <div className="sidebar-resizer" role="separator" aria-orientation="vertical" aria-label="Resize navigation sidebar" onPointerDown={startSidebarResize} />}
          <main id="main" tabIndex={-1} ref={mainRef}><div id="view"><ErrorBoundary key={routeKey}>{view}</ErrorBoundary></div></main>
        </div>
      </div>

      {/* macOS Spotlight 2-Pane Search Palette */}
      {palOpen && (
        <div className="palette-back open" role="dialog" aria-modal="true" aria-label="Spotlight search" onClick={(e) => { if (e.target === e.currentTarget) closePalette(); }}>
          <div className="palette spotlight">
            <div className="spot-head">
              <span className="spot-ic" aria-hidden="true"><Icon name="search" size={17} /></span>
              <input ref={palInputRef} type="text" placeholder="Search 13,365 parts, pinouts, circuits, or tools… (e.g. BME280, 4k7, servo)" autoComplete="off" aria-label="Spotlight search"
                role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={palItems.length ? 'pal-opt-' + palIdx : undefined}
                value={palQ} onChange={(e) => { setPalQ(e.target.value); setPalIdx(0); }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { setPalIdx((i) => Math.min(Math.max(0, palItems.length - 1), i + 1)); e.preventDefault(); }
                  else if (e.key === 'ArrowUp') { setPalIdx((i) => Math.max(0, i - 1)); e.preventDefault(); }
                  else if (e.key === 'Tab') {
                    e.preventDefault();
                    const scopes = ['all', 'core', 'circuits', 'nav'];
                    setPalScope(scopes[(scopes.indexOf(palScope) + 1) % scopes.length]);
                    setPalIdx(0);
                  }
                  else if (e.key === 'Enter') openPalItem(activePalItem, e.metaKey || e.ctrlKey);
                  else if (e.key === 'Escape') closePalette();
                }} />
              {palQ && <button type="button" className="spot-clear" aria-label="Clear search" onClick={() => { setPalQ(''); setPalIdx(0); if (palInputRef.current) palInputRef.current.focus(); }}>Clear</button>}
              <span className="spot-cnt">{palItems.length}</span>
              <button type="button" className="spot-close" aria-label="Close search" title="Close (Esc)" onClick={closePalette}><Icon name="x" size={14} /></button>
            </div>

            <div className="spot-scopes" role="tablist" aria-label="Search scope">
              {[['all', 'All'], ['core', 'Deep Guides'], ['circuits', 'Circuits'], ['nav', 'Pages & Tools']].map(([k, lbl]) => (
                <button key={k} type="button" role="tab" aria-selected={palScope === k} className={palScope === k ? 'on' : ''}
                  onClick={() => { setPalScope(k); setPalIdx(0); if (palInputRef.current) palInputRef.current.focus(); }}>
                  {lbl}
                </button>
              ))}
              {!palQ && recentQ.length > 0 && (
                <div className="spot-recents">
                  <span>Recent:</span>
                  {recentQ.map((rq) => (
                    <button key={rq} type="button" className="spot-rec-btn" onClick={() => { setPalQ(rq); setPalIdx(0); }}>{rq}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="spot-body">
              <div className="pal-results" id="pal-list" role="listbox" aria-label="Search results">
                {!palQ && palScope === 'all' && <div className="spot-sec-lbl">Popular &amp; Quick Actions</div>}
                {palItems.length ? palItems.map((item, i) => {
                  const cm = item.comp ? catMeta(item.comp.cat) : { icon: item.ic, color: item.col };
                  const active = i === Math.min(palIdx, palItems.length - 1);
                  return (
                    <button key={item.id} type="button" id={'pal-opt-' + i} className={'pal-row' + (active ? ' active' : '')} role="option" aria-selected={active}
                      onMouseEnter={() => setPalIdx(i)} onClick={() => openPalItem(item, false)}>
                      <span className="spot-row-ic" style={{ color: active ? '#fff' : cm.color }}><Icon name={cm.icon} size={15} /></span>
                      <span className="spot-row-txt">
                        <span className="spot-row-title">{hlNodes(item.title, palQ)}</span>
                        <span className="spot-row-sub">{item.sub}{item.comp && item.comp.core ? ' · Deep Guide' : ''}</span>
                      </span>
                    </button>
                  );
                }) : (
                  <div className="spot-empty">
                    <div>No matches for “{palQ}”.</div>
                    <div className="spot-empty-sugs">
                      {['Arduino Uno', 'BME280', '220 ohm', 'SG90'].map((s) => (
                        <button key={s} type="button" className="spot-rec-btn" onClick={() => { setPalQ(s); setPalIdx(0); }}>{s}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="spot-preview" aria-label="Quick Look preview">
                {activePalItem && activePalItem.comp ? (
                  <>
                    <div className="spot-prev-stage" dangerouslySetInnerHTML={{ __html: activePalSvg }} />
                    <div className="spot-prev-meta">{activePalItem.comp.cat} · {(activePalItem.comp.pins || []).length} pins</div>
                    <h4>{activePalItem.comp.name}</h4>
                    <p>{activePalItem.comp.summary}</p>
                    <div className="spot-prev-specs">
                      {fullSpecs(activePalItem.comp).slice(0, 3).map(([k, v], idx) => (
                        <div key={idx}><span>{k}</span><b>{v}</b></div>
                      ))}
                    </div>
                    <div className="spot-prev-actions">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => openPalItem(activePalItem, false)}>Open Article <Icon name="arrowRight" size={12} /></button>
                      <button type="button" className="btn btn-sm" onClick={() => openPalItem(activePalItem, true)}><Icon name="play" size={11} /> In Studio</button>
                    </div>
                  </>
                ) : activePalItem ? (
                  <div className="spot-prev-generic">
                    <div className="spot-prev-big-ic" style={{ color: activePalItem.col }}><Icon name={activePalItem.ic} size={34} /></div>
                    <h4>{activePalItem.title}</h4>
                    <p>{activePalItem.desc || activePalItem.sub}</p>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openPalItem(activePalItem, false)}>Open <Icon name="arrowRight" size={12} /></button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="pal-foot">
              <span><kbd>↑↓</kbd> navigate</span>
              <span><kbd>Tab</kbd> scope</span>
              <span><kbd>↵</kbd> open</span>
              <span><kbd>{isMac ? '⌘↵' : 'Ctrl↵'}</kbd> open in Studio</span>
              <span><kbd>esc</kbd> close</span>
            </div>
          </div>
        </div>
      )}
      <div className={'toast' + (toastMsg ? ' show' : '')} role="status" aria-live="polite">{toastMsg}</div>
    </>
  );
}
