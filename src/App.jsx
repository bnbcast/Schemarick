import '../logic.js';
import '../data.js';
import React, { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
const Studio = lazy(() => import('./Studio.jsx'));
const Learn = lazy(() => import('./Learn.jsx'));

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

const CAT_ICON = {
  'Microcontrollers': ['⬢', '#0A84FF'], 'Sensors': ['◎', '#30D158'],
  'Actuators & Displays': ['✦', '#BF5AF2'], 'Passive Components': ['∿', '#FF9F0A'], 'Power & Modules': ['⚡', '#FFD60A']
};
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
function catIcon(cat) { return CAT_ICON[cat] || ['▪', '#8A8F98']; }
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
  c._hay = norm(c.name + ' ' + c.slug + ' ' + c.cat + ' ' + (c.aliases || []).join(' ') + ' ' + fs.slice(0, 3).map((s) => s[1]).join(' '));
  c._proto = (c.pins || []).map((p) => p.type).join(' ');
  c._nameNorm = norm(c.name);
  c._specLine = fs.length ? fs[0][1] + (fs[1] ? ' · ' + fs[1][1] : '') : '';
});
function searchCatalog(q) {
  q = norm(q).trim(); if (!q) return CATALOG;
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
    const raw = localStorage.getItem('schemarick:photos:v1');
    const store = raw ? JSON.parse(raw) : {};
    const ent = store[key];
    if (ent && ent.exp > Date.now()) { commonsMem.set(key, ent.info); return ent.info; }
  } catch (e) {}
  return undefined;
}
function photoCacheSet(key, info, ttlMs) {
  commonsMem.set(key, info);
  try {
    const raw = localStorage.getItem('schemarick:photos:v1');
    const store = raw ? JSON.parse(raw) : {};
    store[key] = { info, exp: Date.now() + ttlMs };
    const keys = Object.keys(store);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete store[k]);
    localStorage.setItem('schemarick:photos:v1', JSON.stringify(store));
  } catch (e) {}
}
function stripMeta(v) { return String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
function commonsAccept(p) {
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
    encodeURIComponent(q + ' filetype:bitmap') + '&gsrlimit=6&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=800&origin=*';
  const r = await fetch(url);
  if (r.status === 429) { await new Promise((res) => setTimeout(res, 2000)); const r2 = await fetch(url); if (!r2.ok) return null; return r2.json(); }
  if (!r.ok) return null;
  return r.json();
}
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
    const core = queryName.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const bare = (core.match(/[A-Za-z0-9][A-Za-z0-9\-]*/g) || []).sort((a, b) => b.length - a.length)[0] || core;
    const ladder = [...new Set([core, bare].filter(Boolean))];
    schedulePhoto(async () => {
      for (const q of ladder) {
        try {
          const j = await commonsSearch(q);
          const pages = ((j && j.query && j.query.pages) || []).slice().sort((a, b) => (a.index || 99) - (b.index || 99));
          for (const p of pages) {
            const acc = commonsAccept(p);
            if (acc) { photoCacheSet(queryName, acc, 30 * 864e5); if (alive) setInfo(acc); return; }
          }
        } catch (e) { /* next rung / negative cache below */ }
      }
      photoCacheSet(queryName, null, 7 * 864e5);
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

function svgArt(c) {
  const col = catIcon(c.cat)[1], beh = (c.sim && c.sim.behavior) || '';
  const W = 280, H = 150;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="150" role="img" aria-label="${esc(c.name)} illustration">`;
  if (beh === 'led') {
    const lc = c.colorHex || '#ff453a';
    s += `<circle cx="140" cy="62" r="40" fill="${lc}" opacity="0.25"/><circle cx="140" cy="62" r="27" fill="${lc}" opacity="0.85"/><circle cx="131" cy="52" r="8" fill="#fff" opacity="0.55"/><rect x="118" y="88" width="7" height="42" fill="#C7CDD6"/><rect x="155" y="94" width="7" height="36" fill="#C7CDD6"/><text x="121" y="145" fill="var(--text-2)" font-size="11">+</text><text x="158" y="145" fill="var(--text-2)" font-size="11">−</text>`;
  } else if (beh === 'resistor' && ((c.params && c.params.ohms) || (c.sim && c.sim.params && c.sim.params.ohms))) {
    const ro = (c.params && c.params.ohms) || (c.sim && c.sim.params && c.sim.params.ohms);
    const bands = L.resistorColorBands(ro, (c.params && c.params.tolPct) || 5);
    s += `<rect x="8" y="72" width="52" height="5" fill="#C7CDD6"/><rect x="220" y="72" width="52" height="5" fill="#C7CDD6"/><rect x="60" y="58" width="160" height="32" rx="15" fill="#C9A227"/>`;
    if (bands) bands.slice(0, 5).forEach((b, i) => { s += `<rect x="${82 + i * 26}" y="58" width="13" height="32" fill="${b.hex}"/>`; });
    s += `<text x="140" y="118" text-anchor="middle" fill="var(--text-2)" font-size="12">${esc(L.fmtOhms(ro))}</text>`;
  } else if (beh === 'servo') {
    s += `<rect x="95" y="48" width="90" height="62" rx="8" fill="#2E6FD8"/><rect x="72" y="66" width="136" height="14" rx="4" fill="#2456AD"/><circle cx="140" cy="79" r="17" fill="#D8DEE8"/><g transform="rotate(-38 140 79)"><rect x="134" y="34" width="12" height="48" rx="5" fill="#F2F4F8"/><circle cx="140" cy="38" r="5" fill="#9AA3B2"/></g><path d="M185 62 C 215 58, 225 84, 252 86" stroke="#FF7A1A" stroke-width="5" fill="none"/><path d="M185 79 C 215 79, 228 96, 252 98" stroke="#E0342B" stroke-width="5" fill="none"/><path d="M185 96 C 215 100, 228 108, 252 110" stroke="#5A4632" stroke-width="5" fill="none"/>`;
  } else if (beh === 'oled' || c.slug === 'oled-ssd1306') {
    s += `<rect x="55" y="30" width="170" height="95" rx="8" fill="#1B2A4A"/><rect x="66" y="42" width="148" height="66" rx="4" fill="#05080F"/><text x="76" y="66" fill="#7DD3FF" font-family="monospace" font-size="13">SSD1306</text><text x="76" y="86" fill="#7DD3FF" font-family="monospace" font-size="11">128×64 · I2C 0x3C</text>` +
      [78, 103, 128, 153].map((x) => `<circle cx="${x}" cy="133" r="3" fill="#C7CDD6"/>`).join('');
  } else if (beh === 'ne555') {
    s += `<rect x="105" y="30" width="70" height="95" rx="7" fill="#26262B" stroke="#3A3A42"/><path d="M124 30 a16 10 0 0 0 32 0" fill="#26262B" stroke="#3A3A42"/><text x="140" y="82" text-anchor="middle" fill="#E8EAF0" font-size="13" font-weight="bold">555</text>` +
      [44, 66, 88, 110].map((y) => `<rect x="92" y="${y - 3}" width="14" height="6" fill="#C7CDD6"/><rect x="174" y="${y - 3}" width="14" height="6" fill="#C7CDD6"/>`).join('');
  } else if (beh === 'battery') {
    s += `<rect x="45" y="52" width="190" height="46" rx="23" fill="#3E7CB1"/><rect x="45" y="52" width="60" height="46" rx="23" fill="#2B5C85"/><rect x="233" y="66" width="12" height="18" rx="3" fill="#C7CDD6"/><text x="140" y="82" text-anchor="middle" fill="#fff" font-size="13" font-weight="bold">18650 · 3.7V</text><text x="52" y="72" fill="#fff" font-size="16">−</text><text x="222" y="72" fill="#fff" font-size="16">+</text>`;
  } else if (c.slug === 'hc-sr04') {
    s += `<rect x="32" y="16" width="216" height="112" rx="8" fill="#1D5FBF"/><circle cx="92" cy="58" r="40" fill="#C7CDD6" stroke="#7D8590"/><circle cx="92" cy="58" r="24" fill="#9AA3B2"/><circle cx="188" cy="58" r="40" fill="#C7CDD6" stroke="#7D8590"/><circle cx="188" cy="58" r="24" fill="#9AA3B2"/><rect x="52" y="120" width="176" height="6" fill="#D9A441"/>`;
  } else if (c.slug === 'dht22' || c.slug === 'dht11') {
    const fill = c.slug === 'dht22' ? '#F0EBDD' : '#2E6FD8';
    const slot = c.slug === 'dht22' ? '#4A463C' : '#163B78';
    s += `<rect x="85" y="16" width="110" height="118" rx="12" fill="${fill}" stroke="#A9A28E"/>` +
      Array.from({ length: 5 }, (_, i) => `<rect x="${108 + i * 16}" y="34" width="8" height="52" rx="4" fill="${slot}" opacity=".75"/>`).join('') +
      `<text x="140" y="112" text-anchor="middle" fill="${c.slug === 'dht22' ? '#6B6656' : '#EAF2FA'}" font-size="14" font-weight="bold">${c.slug.toUpperCase()}</text>`;
  } else if (c.slug === 'pir-hc-sr501') {
    s += `<rect x="55" y="24" width="170" height="102" rx="8" fill="#B3272D"/><circle cx="140" cy="62" r="38" fill="#EDE6D4" stroke="#C9BFA5"/><circle cx="140" cy="62" r="26" fill="none" stroke="#C9BFA5"/><circle cx="140" cy="62" r="14" fill="none" stroke="#C9BFA5"/><text x="140" y="122" text-anchor="middle" fill="#fff" font-size="10" font-weight="bold">HC-SR501</text>`;
  } else if (c.slug === 'relay-1ch') {
    s += `<rect x="30" y="24" width="220" height="102" rx="8" fill="#1E5AA8"/><rect x="44" y="40" width="84" height="64" rx="5" fill="#2B6CB0"/><text x="86" y="76" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">SRD-05V</text>` +
      [40, 66, 92].map((y) => `<rect x="185" y="${y}" width="52" height="20" rx="3" fill="#2FA84F"/>`).join('');
  } else if (c.slug === 'gps-neo6m') {
    s += `<rect x="45" y="22" width="190" height="106" rx="8" fill="#23262B"/><rect x="60" y="32" width="84" height="84" rx="5" fill="#EDE8DA" stroke="#A8A294"/><path d="M60 74 H144 M102 32 V116" stroke="#B9B4A8"/><rect x="160" y="36" width="52" height="34" rx="3" fill="#101215"/><text x="186" y="57" text-anchor="middle" fill="#CFD3DA" font-size="11" font-weight="bold">NEO-6M</text>`;
  } else if (beh === 'capacitor') {
    const pkgA = String((c.params && c.params.pkg) || '');
    const fA = (c.params && c.params.farad) || (c.sim && c.sim.params && c.sim.params.farad) || 0;
    if (c.slug.startsWith('tantalum')) {
      s += `<rect x="70" y="55" width="140" height="52" rx="20" fill="#D97B29"/><rect x="70" y="55" width="26" height="52" fill="#F2C078"/><text x="83" y="88" text-anchor="middle" fill="#3A2410" font-size="18" font-weight="bold">+</text><text x="150" y="88" text-anchor="middle" fill="#fff" font-size="15" font-weight="bold">${esc(fA ? L.fmtFarad(fA) : 'TANTALUM')}</text>`;
    } else if (pkgA.includes('0805') || pkgA.includes('1206')) {
      s += `<rect x="60" y="58" width="160" height="44" rx="10" fill="#C99A5B"/><rect x="60" y="58" width="36" height="44" fill="#C7CDD6"/><rect x="184" y="58" width="36" height="44" fill="#C7CDD6"/><text x="140" y="87" text-anchor="middle" fill="#4A3418" font-size="14" font-weight="bold">${esc(fA ? L.fmtFarad(fA) : 'MLCC')}</text>`;
    } else if (c.slug.startsWith('electrolytic')) {
      s += `<rect x="105" y="22" width="70" height="92" rx="8" fill="#1F2440"/><ellipse cx="140" cy="22" rx="35" ry="10" fill="#C7CDD6"/><rect x="162" y="28" width="12" height="80" fill="#D8DEE8"/><text x="140" y="76" text-anchor="middle" fill="#fff" font-size="13" font-weight="bold">${esc(fA ? L.fmtFarad(fA) : '')}</text><path d="M125 114 L118 136 M155 114 L162 136" stroke="#C7CDD6" stroke-width="5"/>`;
    } else if (c.slug.startsWith('film')) {
      s += `<rect x="70" y="38" width="140" height="74" rx="5" fill="#C23B22"/><text x="140" y="72" text-anchor="middle" fill="#fff" font-size="15" font-weight="bold">FILM</text><text x="140" y="94" text-anchor="middle" fill="#fff" font-size="13">${esc(fA ? L.fmtFarad(fA) : '')}</text>`;
    } else {
      s += `<circle cx="140" cy="68" r="42" fill="#D9B380" stroke="#A87F4F"/><circle cx="140" cy="68" r="31" fill="none" stroke="#A87F4F" opacity=".5"/><path d="M122 106 V132 M158 106 V132" stroke="#C7CDD6" stroke-width="6"/><text x="140" y="77" text-anchor="middle" fill="#6E4F26" font-size="16" font-weight="bold">${esc(fA ? L.ceramicCode(fA).split(' ')[0] : 'CERAMIC')}</text>`;
    }
  } else if (c.cat === 'Microcontrollers') {
    if (c.slug === 'arduino-uno') {
      s += `<rect x="30" y="24" width="220" height="102" rx="8" fill="#00979D"/><rect x="40" y="34" width="38" height="26" rx="3" fill="#C7CDD6"/><circle cx="216" cy="46" r="15" fill="#22262B"/><circle cx="216" cy="46" r="6" fill="#3A3F46"/><rect x="100" y="55" width="70" height="34" rx="4" fill="#191B1E"/><circle cx="108" cy="63" r="2.5" fill="#666"/><text x="138" y="76" text-anchor="middle" fill="#CFD3DA" font-size="9">ATmega328P</text><text x="140" y="116" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">ARDUINO UNO</text>`;
    } else if (c.slug === 'esp32-devkit') {
      s += `<rect x="75" y="20" width="130" height="110" rx="8" fill="#17181C"/><rect x="75" y="20" width="130" height="18" fill="none" stroke="#555" stroke-dasharray="4 3"/><rect x="105" y="28" width="70" height="44" rx="4" fill="#C7CDD6"/><text x="140" y="48" text-anchor="middle" fill="#22262B" font-size="10" font-weight="bold">ESP32</text><text x="140" y="62" text-anchor="middle" fill="#22262B" font-size="8">WROOM-32</text><text x="140" y="105" text-anchor="middle" fill="#9AA3B2" font-size="9">DEVKIT</text>`;
    } else if (c.slug === 'pi-pico') {
      const dashes = Array.from({ length: 9 }, (_, i) => `<rect x="103" y="${24 + i * 12}" width="6" height="7" fill="#D9A441"/><rect x="171" y="${24 + i * 12}" width="6" height="7" fill="#D9A441"/>`).join('');
      s += `<rect x="105" y="14" width="70" height="122" rx="8" fill="#009444"/>${dashes}<rect x="118" y="18" width="44" height="18" rx="3" fill="#C7CDD6"/><rect x="122" y="58" width="36" height="36" rx="3" fill="#17191C"/><text x="140" y="80" text-anchor="middle" fill="#CFD3DA" font-size="9">PICO</text>`;
    } else if (c.slug === 'arduino-nano') {
      s += `<rect x="100" y="16" width="80" height="118" rx="8" fill="#00979D"/><rect x="118" y="52" width="44" height="44" rx="3" fill="#17191C"/><circle cx="126" cy="60" r="2.5" fill="#666"/><text x="140" y="78" text-anchor="middle" fill="#CFD3DA" font-size="9">328P</text><rect x="118" y="112" width="44" height="16" rx="3" fill="#C7CDD6"/>`;
    } else if (c.slug === 'nodemcu-esp8266') {
      s += `<rect x="70" y="18" width="140" height="114" rx="8" fill="#20242E"/><rect x="108" y="26" width="64" height="40" rx="4" fill="#C7CDD6"/><text x="140" y="50" text-anchor="middle" fill="#22262B" font-size="10" font-weight="bold">ESP-12E</text><rect x="118" y="82" width="44" height="28" rx="3" fill="#101215"/><text x="140" y="100" text-anchor="middle" fill="#9AA3B2" font-size="8">CH340G</text>`;
    } else if (c.slug === 'stm32-bluepill') {
      s += `<rect x="75" y="18" width="130" height="114" rx="8" fill="#1663B8"/><rect x="122" y="52" width="36" height="36" rx="3" fill="#17191C"/><circle cx="130" cy="60" r="2.5" fill="#666"/><text x="140" y="74" text-anchor="middle" fill="#CFD3DA" font-size="8">STM32</text><ellipse cx="172" cy="70" rx="13" ry="8" fill="#C7CDD6"/><circle cx="92" cy="36" r="4" fill="#FF453A"/>`;
    } else {
    s += `<rect x="40" y="28" width="200" height="96" rx="10" fill="#0E7A5F"/><rect x="52" y="44" width="58" height="34" rx="4" fill="#D8DEE8"/><rect x="120" y="48" width="86" height="26" rx="4" fill="#20242B"/><text x="163" y="65" text-anchor="middle" fill="#E8EAF0" font-size="11">MCU</text><rect x="150" y="92" width="44" height="16" rx="3" fill="#9AA3B2"/>` +
      Array.from({ length: 7 }, (_, i) => `<rect x="${52 + i * 24}" y="20" width="10" height="9" fill="#C7CDD6"/><rect x="${52 + i * 24}" y="124" width="10" height="9" fill="#C7CDD6"/>`).join('');
    }
  } else if (c.slug === 'bme280') {
    s += `<rect x="95" y="14" width="90" height="122" rx="6" fill="#1B4F9C"/><rect x="118" y="30" width="44" height="44" rx="4" fill="#C7CDD6" stroke="#7D8590"/><rect x="132" y="44" width="16" height="10" rx="2" fill="#3A3F46"/><rect x="108" y="86" width="64" height="8" rx="2" fill="#0F2E5C"/><text x="140" y="116" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">BME280</text>` + [0, 1, 2, 3].map((i) => `<rect x="${104 + i * 19}" y="136" width="10" height="8" fill="#D9A441"/>`).join('');
  } else if (c.slug === 'ldr') {
    s += `<path d="M20 75 H84 M196 75 H260" stroke="#C7CDD6" stroke-width="5"/><circle cx="140" cy="75" r="42" fill="#E8E3A8" stroke="#B9B46A"/><path d="M112 60 L128 90 L144 60 L160 90 L168 72" stroke="#8A8438" stroke-width="4" fill="none"/><text x="140" y="132" text-anchor="middle" fill="var(--text-2)" font-size="11">GL5528 CdS</text>`;
  } else if (c.slug === 'potentiometer') {
    s += `<circle cx="140" cy="62" r="44" fill="#26262B" stroke="#45454F"/><circle cx="140" cy="62" r="14" fill="#C7CDD6"/><path d="M140 62 L140 26" stroke="#FF9F0A" stroke-width="5" stroke-linecap="round"/>` + [86, 128, 170].map((x) => `<rect x="${x}" y="106" width="14" height="26" fill="#C7CDD6"/>`).join('') + `<text x="140" y="142" text-anchor="middle" fill="var(--text-2)" font-size="11">10K</text>`;
  } else if (c.slug === 'buzzer-active' || c.slug === 'buzzer-passive') {
    s += `<rect x="60" y="34" width="52" height="82" rx="5" fill="#1E5AA8"/><circle cx="176" cy="75" r="40" fill="#17181C" stroke="#33333B"/><circle cx="176" cy="75" r="9" fill="#3A3A42"/><text x="176" y="128" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">BUZZER +</text>`;
  } else if (c.slug === 'lcd-16x2') {
    s += `<rect x="30" y="34" width="220" height="82" rx="6" fill="#C7CDD6" stroke="#7D8590"/><rect x="42" y="46" width="196" height="58" rx="3" fill="#9BC53D"/><text x="140" y="72" text-anchor="middle" fill="#1A2A05" font-size="13" font-weight="bold">Schemarick</text><text x="140" y="92" text-anchor="middle" fill="#1A2A05" font-size="10">16x2 LCD</text><rect x="96" y="116" width="88" height="14" rx="2" fill="#101215"/><circle cx="34" cy="38" r="4" fill="#8A8F98"/><circle cx="246" cy="38" r="4" fill="#8A8F98"/><circle cx="34" cy="112" r="4" fill="#8A8F98"/><circle cx="246" cy="112" r="4" fill="#8A8F98"/>`;
  } else if (c.slug === 'mpu6050') {
    s += `<rect x="55" y="30" width="170" height="90" rx="7" fill="#B3272D"/><rect x="128" y="48" width="52" height="52" rx="4" fill="#17181C"/><circle cx="138" cy="58" r="3" fill="#C7CDD6"/><rect x="84" y="62" width="26" height="16" rx="2" fill="#C7CDD6"/><text x="140" y="112" text-anchor="middle" fill="#fff" font-size="10" font-weight="bold">GY-521 MPU-6050</text>`;
  } else if (c.slug === 'ds3231') {
    s += `<rect x="35" y="30" width="210" height="90" rx="7" fill="#171A21"/><circle cx="196" cy="75" r="34" fill="#C7CDD6" stroke="#7D8590"/><circle cx="196" cy="75" r="24" fill="#EEF1F5"/><rect x="58" y="52" width="56" height="26" rx="3" fill="#26262B"/><ellipse cx="86" cy="98" rx="13" ry="7" fill="#C7CDD6"/><text x="140" y="116" text-anchor="middle" fill="#fff" font-size="10">DS3231 RTC</text>`;
  } else if (c.slug === 'l298n-module') {
    s += `<rect x="25" y="26" width="230" height="98" rx="7" fill="#B3272D"/><rect x="105" y="38" width="70" height="62" rx="4" fill="#C7CDD6" stroke="#7D8590"/>` + [0, 1, 2, 3, 4].map((i) => `<line x1="${112 + i * 14}" y1="42" x2="${112 + i * 14}" y2="96" stroke="#8F98A5" stroke-width="3"/>`).join('') + `<rect x="32" y="44" width="34" height="44" rx="4" fill="#1E7A38"/><rect x="214" y="44" width="34" height="44" rx="4" fill="#1E7A38"/><text x="140" y="118" text-anchor="middle" fill="#fff" font-size="10" font-weight="bold">L298N</text>`;
  } else if (c.slug === 'lm7805') {
    s += `<rect x="118" y="14" width="44" height="34" rx="8" fill="#C7CDD6" stroke="#7D8590"/><circle cx="140" cy="28" r="6" fill="#26262B"/><rect x="104" y="48" width="72" height="58" rx="6" fill="#26262B"/><text x="140" y="84" text-anchor="middle" fill="#E8EAF0" font-size="13" font-weight="bold">7805</text>` + [114, 134, 154].map((x) => `<rect x="${x}" y="106" width="8" height="30" fill="#C7CDD6"/>`).join('');
  } else if (c.slug === 'tp4056') {
    s += `<rect x="55" y="28" width="170" height="94" rx="7" fill="#1B4F9C"/><rect x="122" y="10" width="36" height="20" rx="3" fill="#C7CDD6" stroke="#7D8590"/><rect x="118" y="52" width="44" height="30" rx="3" fill="#17181C"/><circle cx="104" cy="44" r="4" fill="#FF453A"/><circle cx="176" cy="44" r="4" fill="#30D158"/><text x="140" y="106" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">TP4056</text>`;
  } else if (c.slug === 'vl53l0x') {
    s += `<rect x="70" y="26" width="140" height="98" rx="7" fill="#171A21"/><rect x="116" y="44" width="48" height="48" rx="5" fill="#05070C" stroke="#3A3F46"/><circle cx="132" cy="62" r="6" fill="#3A3F46"/><circle cx="150" cy="74" r="4" fill="#565E68"/><text x="140" y="112" text-anchor="middle" fill="#9AA3B2" font-size="10">VL53L0X ToF</text>`;
  } else if (c.slug === 'tfmini-s') {
    s += `<rect x="78" y="28" width="124" height="94" rx="18" fill="#26262B"/><circle cx="140" cy="70" r="27" fill="#05070C" stroke="#45454F"/><circle cx="140" cy="70" r="13" fill="#171A21"/><circle cx="164" cy="52" r="3" fill="#565E68"/><text x="140" y="116" text-anchor="middle" fill="#9AA3B2" font-size="10">TFmini-S LiDAR</text>`;
  } else if (c.slug === 'ds18b20' || c.slug === 'transistor-2n2222') {
    const lab = c.slug === 'ds18b20' ? 'DS18B20' : '2222';
    s += `<path d="M104 108 L104 74 a36 30 0 0 1 72 0 L176 108 Z" fill="#17181C" stroke="#33333B"/><text x="140" y="88" text-anchor="middle" fill="#C7CDD6" font-size="11" font-weight="bold">${lab}</text>` + [116, 136, 156].map((x) => `<rect x="${x}" y="108" width="7" height="26" fill="#C7CDD6"/>`).join('');
  } else if (c.slug === 'ws2812b') {
    s += `<rect x="98" y="34" width="84" height="82" rx="6" fill="#F2F4F8" stroke="#C7CDD6"/><circle cx="140" cy="68" r="24" fill="#FF6482" opacity="0.85"/><circle cx="140" cy="68" r="12" fill="#FFD60A"/><rect x="82" y="48" width="16" height="10" fill="#D9A441"/><rect x="82" y="92" width="16" height="10" fill="#D9A441"/><rect x="182" y="48" width="16" height="10" fill="#D9A441"/><rect x="182" y="92" width="16" height="10" fill="#D9A441"/><text x="140" y="134" text-anchor="middle" fill="var(--text-2)" font-size="11">WS2812B</text>`;
  } else if (c.slug === 'pushbutton') {
    s += `<rect x="102" y="38" width="76" height="74" rx="8" fill="#26262B"/><circle cx="140" cy="75" r="20" fill="#17181C" stroke="#45454F"/><circle cx="140" cy="75" r="11" fill="#3A3A42"/><path d="M102 52 L84 52 M102 98 L84 98 M178 52 L196 52 M178 98 L196 98" stroke="#C7CDD6" stroke-width="5"/><text x="140" y="132" text-anchor="middle" fill="var(--text-2)" font-size="11">Tactile 6x6</text>`;
  } else if (c.slug === 'diode-1n4148') {
    s += `<path d="M30 75 H92 M188 75 H250" stroke="#C7CDD6" stroke-width="5"/><rect x="92" y="58" width="96" height="34" rx="17" fill="#E8935A" opacity="0.85"/><rect x="168" y="58" width="12" height="34" fill="#17181C"/><text x="140" y="118" text-anchor="middle" fill="var(--text-2)" font-size="11">1N4148</text>`;
  } else if (c.slug === 'inductor') {
    s += `<path d="M24 75 H96 M184 75 H256" stroke="#8A5A2B" stroke-width="6"/><rect x="96" y="48" width="88" height="54" rx="10" fill="#8A5A2B"/><path d="M110 52 V98 M128 52 V98 M146 52 V98 M164 52 V98" stroke="#5E3D1C" stroke-width="5"/><text x="140" y="126" text-anchor="middle" fill="var(--text-2)" font-size="11">Inductor</text>`;
  } else if (c.slug === 'power-transformer') {
    s += `<rect x="88" y="34" width="104" height="82" rx="6" fill="#3A3F46"/><rect x="112" y="52" width="56" height="46" rx="4" fill="#8A5A2B"/><path d="M88 52 H192 M88 98 H192" stroke="#565E68" stroke-width="4"/><path d="M112 34 V20 M168 34 V20 M112 116 V130 M168 116 V130" stroke="#C23B22" stroke-width="4"/><text x="140" y="142" text-anchor="middle" fill="var(--text-2)" font-size="11">Transformer</text>`;
  } else if (c.slug === 'ferrite-bead') {
    s += `<path d="M24 75 H256" stroke="#C7CDD6" stroke-width="6"/><ellipse cx="140" cy="75" rx="52" ry="34" fill="#26262B" stroke="#45454F"/><ellipse cx="140" cy="75" rx="14" ry="9" fill="#0E1013"/><text x="140" y="128" text-anchor="middle" fill="var(--text-2)" font-size="11">Ferrite bead</text>`;
  } else if (c.slug === 'varistor-mov') {
    s += `<rect x="104" y="40" width="72" height="70" rx="10" fill="#2E6FD8"/><text x="140" y="72" text-anchor="middle" fill="#fff" font-size="13" font-weight="bold">275V</text><text x="140" y="92" text-anchor="middle" fill="#DCE9FA" font-size="9">MOV</text><path d="M122 110 L116 132 M158 110 L164 132" stroke="#C7CDD6" stroke-width="5"/>`;
  } else if (c.slug === 'flex-2p2') {
    s += `<rect x="36" y="58" width="208" height="34" rx="8" fill="#3A3F46"/><path d="M52 75 H228" stroke="#565E68" stroke-width="3"/><rect x="36" y="58" width="18" height="34" fill="#C7CDD6"/><rect x="226" y="58" width="18" height="34" fill="#C7CDD6"/><text x="140" y="116" text-anchor="middle" fill="var(--text-2)" font-size="11">Flex sensor</text>`;
  } else if (c.slug === 'piezo-disc') {
    s += `<circle cx="140" cy="75" r="44" fill="#C9A227" stroke="#8F6E14"/><circle cx="140" cy="75" r="22" fill="#F2F4F8" stroke="#C7CDD6"/><path d="M140 97 L140 130" stroke="#C23B22" stroke-width="4"/><path d="M152 90 L176 122" stroke="#17181C" stroke-width="4"/><text x="140" y="142" text-anchor="middle" fill="var(--text-2)" font-size="11">Piezo disc</text>`;
  } else if (c.slug === 'thermistor-ntc') {
    s += `<path d="M36 75 H104 M176 75 H244" stroke="#C7CDD6" stroke-width="4"/><ellipse cx="140" cy="75" rx="36" ry="27" fill="#2E4A6B"/><text x="140" y="122" text-anchor="middle" fill="var(--text-2)" font-size="11">NTC 10k</text>`;
  } else if (c.slug === 'breadboard-830') {
    s += `<rect x="18" y="26" width="244" height="98" rx="10" fill="#E9EBEF" stroke="#C7CAD1"/>` + Array.from({ length: 10 }, (_, i) => `<text x="34" y="${42 + (i % 5) * 15 + Math.floor(i / 5) * 34}" fill="#6E6E73" font-size="9" font-weight="bold">${'abcde' [i % 5]}${i < 5 ? '' : ''}</text>`).join('') + `<rect x="120" y="34" width="110" height="82" rx="6" fill="none" stroke="#C9CDD4" stroke-dasharray="3 4"/><text x="140" y="134" text-anchor="middle" fill="#6E6E73" font-size="9">MB-102 · 830 tie points</text>`;
  } else {
    const onCol = ['#FFD60A', '#FF9F0A', '#30D158'].includes(col) ? '#14161A' : '#fff';
    s += `<rect x="78" y="30" width="124" height="92" rx="10" fill="${col}" opacity="0.9"/><circle cx="140" cy="68" r="17" fill="rgba(255,255,255,.85)"/><text x="140" y="112" text-anchor="middle" fill="${onCol}" font-size="12" font-weight="bold">${esc(c.name.split(' ')[0].slice(0, 14))}</text>` +
      Array.from({ length: Math.min(6, (c.pins || []).length) }, (_, j) => `<rect x="${92 + j * 18}" y="122" width="8" height="12" fill="#C7CDD6"/>`).join('');
  }
  return s + '</svg>';
}

function Tile({ c }) {
  const [ic, col] = [catIcon(c.cat)[0], catIcon(c.cat)[1]];
  return (
    <a className="glass tile" style={{ textDecoration: 'none' }} href={BASE_NOSLASH + '/c/' + c.slug}>
      <span className="tile-ic" style={{ background: col }}>{ic}</span>
      <span><h4>{c.name}</h4><p>{c.summary}</p></span>
    </a>
  );
}

function Home() {
  const featured = ['arduino-uno', 'esp32-devkit', 'dht22', 'bme280', 'ne555', 'sg90-servo', 'oled-ssd1306', 'hc-sr04'].map((s) => bySlug.get(s)).filter(Boolean);
  return (
    <div className="view">
      <section className="hero">
        <span className="hero-badge">● Wikipedia × Wokwi/Tinkercad · live simulations</span>
        <h2>Every component.<br /><span className="grad">Every pin. Every circuit.</span></h2>
        <p>Schemarick is an electronics encyclopedia you can <b style={{ color: 'var(--text-1)' }}>wire up</b>. Read the article, study the pinout, grab the official datasheet PDF — then run it in the simulator.</p>
        <div className="hero-cta">
          <a className="btn btn-primary" href={BASE_NOSLASH + '/studio'} style={{ textDecoration: 'none' }}>▶ Open Circuit Studio</a>
          <a className="btn" href={BASE_NOSLASH + '/explore'} style={{ textDecoration: 'none' }}>Browse {CATALOG.length.toLocaleString()} components</a>
        </div>
        <div className="stat-row">
          <div className="stat"><b>{CATALOG.length.toLocaleString()}</b><span>catalog entries</span></div>
          <div className="stat"><b>{D.CORE.length}</b><span>deep articles</span></div>
          <div className="stat"><b>{D.PRESETS.length}</b><span>runnable circuits</span></div>
          <div className="stat"><b>12</b><span>projects</span></div>
        </div>
      </section>
      <div className="sec-head"><h2>Browse by family</h2><span className="sub">counts include every generated variant</span></div>
      <div className="card-grid">
        {D.CATEGORIES.map((cat) => { const ic = catIcon(cat); return (
          <button key={cat} className="glass cat-card" onClick={() => go('#/explore?cat=' + encodeURIComponent(cat))}>
            <div className="big-ic" style={{ color: ic[1] }}>{ic[0]}</div><h3>{cat}</h3>
            <p>{(COUNTS[cat] || 0).toLocaleString()} entries · pinouts, specs &amp; sims</p>
            <p style={{ marginTop: 8, display: 'flex', gap: 5, flexWrap: 'wrap' }}>{topSubcats(cat, 3).map(([s, n]) => <span key={s} className="chip">{s} · {n.toLocaleString()}</span>)}</p>
          </button>); })}
      </div>
      <div className="sec-head"><h2>Featured articles</h2><a href={BASE_NOSLASH + '/explore'}>All components →</a></div>
      <div className="card-grid">{featured.map((c) => <Tile key={c.slug} c={c} />)}</div>
      <div className="sec-head"><h2>Start building</h2><span className="sub">pre-wired starter circuits — hit Run</span><a href={BASE_NOSLASH + '/projects'}>All 12 projects →</a></div>
      <div className="card-grid">
        {D.PRESETS.slice(0, 4).map((p) => (
          <a key={p.id} className="glass tile" style={{ textDecoration: 'none' }} href={BASE_NOSLASH + '/studio?preset=' + p.id}>
            <span className="tile-ic" style={{ background: 'linear-gradient(135deg,#0A84FF,#BF5AF2)' }}>∿</span>
            <span><h4>{(p.title.split('·')[1] || p.title).trim()}</h4><p>{p.desc.slice(0, 120)}…</p></span>
          </a>))}
      </div>
      <div className="sec-head"><h2>How Schemarick works</h2></div>
      <div className="grid2">
        <div className="glass" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>📖 Read like Wikipedia</h3><p className="muted small">Lead definition, infobox, table of contents, pinout diagrams, specification tables, citations and official datasheet PDFs — for every part.</p></div>
        <div className="glass" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>∿ Simulate like Wokwi</h3><p className="muted small">Drag parts on the schematic, click pins to wire, press Run. Sensor sliders feed real nodal-analysis voltages into LEDs, servos, OLEDs and the serial monitor.</p></div>
      </div>
    </div>
  );
}

const ROW_H = 56, OVERSCAN = 6;
function Explore({ initialCat }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(initialCat || '');
  const [sub, setSub] = useState('');
  const [facet, setFacet] = useState('');
  const [proto, setProto] = useState('');
  const [sort, setSort] = useState('relevance');
  const [coreOnly, setCoreOnly] = useState(false);
  const [st, setSt] = useState(0);
  const vpRef = useRef(null);
  const subCounts = useMemo(() => {
    const m = {};
    CATALOG.forEach((c) => { if (!cat || c.cat === cat) m[c._sub] = (m[c._sub] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [cat]);
  const facetCounts = useMemo(() => {
    if (sub !== 'Capacitors' && sub !== 'Resistors & fuses') return [];
    const m = {};
    CATALOG.forEach((c) => { if ((!cat || c.cat === cat) && c._sub === sub && c._facet) m[c._facet] = (m[c._facet] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [cat, sub]);
  const dq = useDeferredValue(q);
  const list = useMemo(() => {
    let out = CATALOG;
    const nq = norm(dq).trim();
    const toks = nq ? nq.split(/\s+/) : null;
    if (toks) out = out.filter((c) => toks.every((t) => c._hay.indexOf(t) !== -1));
    if (cat) out = out.filter((c) => c.cat === cat);
    if (sub) out = out.filter((c) => c._sub === sub);
    if (facet) out = out.filter((c) => c._facet === facet);
    if (proto) out = out.filter((c) => c._proto.indexOf(proto) !== -1);
    if (coreOnly) out = out.filter((c) => c.core);
    if (sort === 'az') out = out.slice().sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'core') out = out.slice().sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0) || a.name.localeCompare(b.name));
    return out;
  }, [q, cat, sub, facet, proto, coreOnly, sort]);
  useEffect(() => { if (vpRef.current) vpRef.current.scrollTop = 0; setSt(0); }, [q, cat, sub, facet, proto, coreOnly, sort]);
  const clearAll = () => { setQ(''); setCat(''); setSub(''); setFacet(''); setProto(''); setCoreOnly(false); };
  const start = Math.max(0, Math.floor(st / ROW_H) - OVERSCAN);
  const count = Math.ceil(560 / ROW_H) + OVERSCAN * 2;
  const end = Math.min(list.length, start + count);
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}><h2>Explore the catalog</h2><span className="sub">{list.length.toLocaleString()} components</span></div>
      <div className="explore-tools">
        <label className="search-field"><span aria-hidden="true">⌕</span>
          <input type="search" placeholder="Search by name, value, alias… e.g. 4.7 kohm, dht, servo" value={q} aria-label="Search components" onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="Category" value={cat} onChange={(e) => { setCat(e.target.value); setSub(''); setFacet(''); }}>
          <option value="">All categories</option>
          {D.CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Protocol" value={proto} onChange={(e) => setProto(e.target.value)}>
          <option value="">Any interface</option>
          {[['i2c', 'I2C'], ['spi', 'SPI'], ['uart', 'UART'], ['analog-in', 'Analog in'], ['pwm', 'PWM'], ['power', 'Power']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Subcategory" value={sub} onChange={(e) => { setSub(e.target.value); setFacet(''); }}>
          <option value="">All subcategories</option>
          {subCounts.map(([s, n]) => <option key={s} value={s}>{s} ({n.toLocaleString()})</option>)}
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="relevance">Sort: relevance</option><option value="core">Deep articles first</option><option value="az">Name A–Z</option>
        </select>
        <label className="small muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={coreOnly} onChange={(e) => setCoreOnly(e.target.checked)} /> Deep articles only</label>
      </div>
      <div className="fam-counts" role="group" aria-label="Subcategories">
        {subCounts.slice(0, 10).map(([s, n]) => (
          <button key={s} className={'chip' + (sub === s ? ' blue' : '')} style={{ cursor: 'pointer' }} aria-pressed={sub === s} onClick={() => { setSub(sub === s ? '' : s); setFacet(''); }}>{s} · {n.toLocaleString()}</button>))}
        {(q || cat || sub || facet || proto || coreOnly) && <button className="chip" style={{ cursor: 'pointer' }} onClick={clearAll}>✕ Clear filters</button>}
      </div>
      {facetCounts.length > 0 && (
        <div className="fam-counts" role="group" aria-label={sub + ' type'}>
          <span className="small muted" style={{ alignSelf: 'center' }}>Type:</span>
          {facetCounts.map(([key, n]) => (
            <button key={key} className={'chip' + (facet === key ? ' blue' : '')} style={{ cursor: 'pointer' }} aria-pressed={facet === key} onClick={() => setFacet(facet === key ? '' : key)}>
              {FACET_LABELS[key] || key} · {n.toLocaleString()}</button>))}
        </div>)}
      <div className="vp-wrap">
        <div className="vp-head"><span>{list.length ? `Rows ${start + 1}–${end} of ${list.length.toLocaleString()}` : '0 results'}</span><span>Virtualized list · scroll keeps 60fps at 10k+</span></div>
        <div className="vp" ref={vpRef} tabIndex={0} role="listbox" aria-label="Components — showing windowed results" aria-rowcount={list.length}
          onScroll={(e) => setSt(e.currentTarget.scrollTop)}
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
                const ic = catIcon(c.cat);
                const specLine = c._specLine || '';
                return (
                  <button key={c.slug} className="vrow" role="option" aria-rowindex={start + i + 1} aria-selected="false" onClick={() => go('#/c/' + c.slug)}>
                    <span className="dot" style={{ background: ic[1] }} /><span className="nm">{hlNodes(c.name, dq)}</span><span className="spec">{specLine}</span>
                    <span className="meta">{c._sub}{c.core ? ' · ★' : ''}</span>
                  </button>);
              })}
              {!list.length && (
                <div style={{ padding: 26, textAlign: 'center' }}>
                  <div style={{ fontSize: 28 }} aria-hidden="true">⌕</div>
                  <p className="muted" style={{ margin: '6px 0 12px' }}>No components match those filters.</p>
                  <button className="btn btn-sm btn-primary" onClick={clearAll}>Clear search &amp; filters</button>
                  <div style={{ marginTop: 12, display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {['dht', 'servo', 'esp32', 'resistor 4.7k'].map((sug) => <button key={sug} className="chip" style={{ cursor: 'pointer' }} onClick={() => { clearAll(); setQ(sug); }}>{sug}</button>)}
                  </div>
                </div>)}
            </div>
          </div>
        </div>
      </div>
      <div className="fam-counts">{D.CATEGORIES.map((c) => <span key={c} className="chip">{c}: {(COUNTS[c] || 0).toLocaleString()}</span>)}</div>
    </div>
  );
}

const HATNOTES = {
  'arduino-uno': 'Not to be confused with the Uno R4 WiFi (Renesas RA4M1) or the larger Mega 2560.',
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

function MiniSim({ c }) {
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
  let readout = '', bandHtml = null;
  if (beh === 'led') {
    const vf = vals.vf != null ? vals.vf : (c.vf || 2.0);
    const iMa = Math.max(0, (vs - vf) / 220 * 1000);
    const b = L.clamp(iMa / 20, 0, 1);
    readout = `Vs ${vs.toFixed(1)}V · Vf ${vf.toFixed(1)}V · via 220 Ω → ${iMa.toFixed(1)} mA → ${Math.round(b * 100)}% brightness` + (iMa > 30 ? '  ⚠ overcurrent!' : '');
    var ledStyle = { width: 84, height: 84, borderRadius: '50%', background: `radial-gradient(circle at 35% 35%, rgba(255,255,255,.25), transparent 40%), ${c.colorHex || '#ff453a'}`, opacity: 0.18 + 0.82 * b, boxShadow: `0 0 ${10 + 44 * b}px ${c.colorHex || '#ff453a'}`, transition: 'opacity .15s' };
  } else if (beh === 'servo') {
    const deg = vals.targetDeg != null ? vals.targetDeg : 90;
    readout = `pulse ${(1 + deg / 180).toFixed(2)} ms every 20 ms → ${Math.round(deg)}°`;
  } else if (beh === 'sensor-env') {
    readout = `Temperature ${(+vals.tempC).toFixed(1)} °C` + (vals.humidity != null ? ` · Humidity ${Math.round(vals.humidity)} %RH` : '') + (vals.pressureHPa != null ? ` · Pressure ${(+vals.pressureHPa).toFixed(1)} hPa · altitude ≈ ${Math.round(44330 * (1 - Math.pow(vals.pressureHPa / 1013.25, 0.1903)))} m` : '') + '  (update ≥ every 2 s)';
  } else if (beh === 'sensor-distance') {
    const cm = vals.distanceCm || 85;
    readout = `echo ${Math.round(L.ultrasonicUs(cm)).toLocaleString()} µs → ${cm.toFixed(0)} cm` + (cm < 50 ? ' · 🔴 RED zone' : cm < 100 ? ' · 🟡 YELLOW zone' : ' · 🟢 CLEAR zone');
  } else if (beh === 'resistor') {
    const ohms = vals.ohms || 220;
    const bands = L.resistorColorBands(ohms, (c.params && c.params.tolPct) || 5);
    bandHtml = bands ? (<span className="band-row">{bands.map((b, i) => <span key={i}><span className="band" style={{ display: 'block', background: b.hex }} /><span className="band-lab">{b.name.split(' ')[0]}</span></span>)}<b style={{ marginLeft: 8 }}>{L.fmtOhms(ohms)}</b></span>) : null;
    readout = `${L.fmtOhms(ohms)} · at 5 V → ${(5 / ohms * 1000).toFixed(1)} mA · P = ${(25 / ohms).toFixed(3)} W`;
  } else if (beh === 'potentiometer') {
    const w = (vals.wiper != null ? vals.wiper : 50) / 100;
    readout = `wiper ${Math.round(w * 100)}% → ${(5 * w).toFixed(2)} V (of 5 V) · ADC ≈ ${Math.round(1023 * w)}`;
  } else if (beh === 'ne555') {
    const r = L.ic555Astable(vals.raOhms || 1000, vals.rbOhms || 47000, vals.cFarad || 1e-5);
    readout = `f = ${r.fHz.toFixed(2)} Hz · duty ${Math.round(r.duty * 100)}% · T = ${(r.periodS * 1000).toFixed(1)} ms`;
  } else if (beh === 'ldr') {
    const ohms2 = L.ldrOhms(vals.lux || 300), vout = L.voltageDivider(5, ohms2, 10000);
    readout = `${vals.lux} lux → R ≈ ${L.fmtOhms(Math.round(ohms2))} → divider (10 kΩ) = ${vout.toFixed(2)} V · ADC ≈ ${L.voltageToAdc(vout, 10, 5)}`;
  } else if (beh === 'sensor-motion') {
    readout = vals.motion > 0.5 ? 'MOTION — OUT = HIGH (3.3 V)' : 'no motion — OUT = LOW';
  } else if (beh === 'capacitor') {
    const cv = vals.chargeV || 3;
    readout = `example 470 µF at ${cv.toFixed(1)} V → E = ½CV² = ${(L.capEnergy(470e-6, cv) * 1000).toFixed(2)} mJ`;
  } else if (beh === 'ws2812') {
    const hue = vals.hue || 200, br = (vals.brightness || 80) / 100;
    readout = `GRB frame @800 kbps · hue ${hue}° · ${Math.round(br * 100)}% · ≈ ${(1 + br * 59).toFixed(0)} mA at full white`;
  } else if (beh === 'regulator') {
    const vin = vals.vin || 12, il = vals.loadA || 0.5, vout = vin >= 7 ? 5 : Math.max(0, vin - 2);
    readout = `Vin ${vin.toFixed(1)}V → Vout ${vout.toFixed(1)}V${vin < 7 ? ' (dropout!)' : ''} · dissipation ${Math.max(0, (vin - vout) * il).toFixed(2)} W`;
  } else {
    readout = Object.keys(vals).map((k) => `${k}=${(+vals[k]).toFixed(1)}`).join(' · ') || 'Add this part in the Studio to simulate it wired into a circuit.';
  }
  const stage = beh === 'led' ? <div className="sim-stage"><div style={ledStyle} /></div>
    : beh === 'servo' ? (<div className="sim-stage"><svg viewBox="0 0 200 150" width="210"><rect x="58" y="55" width="84" height="58" rx="8" fill="#2E6FD8" /><circle cx="100" cy="84" r="15" fill="#D8DEE8" /><g transform={`rotate(${(vals.targetDeg || 90) - 90} 100 84)`}><rect x="94" y="34" width="12" height="54" rx="5" fill="#F2F4F8" /><circle cx="100" cy="40" r="5" fill="#9AA3B2" /></g></svg></div>)
    : (beh === 'oled' || beh === 'lcd') ? <div className="sim-stage"><div style={{ width: 240, height: 104, borderRadius: 8, background: '#05080F', border: '3px solid #1B2A4A', padding: '12px 14px', fontFamily: 'var(--mono)', fontSize: 13, color: '#7DD3FF', boxSizing: 'border-box' }}>Schemarick<br /><span style={{ opacity: 0.75 }}>128 × 64 · I2C 0x3C</span></div></div>
    : beh === 'resistor' ? (<div className="sim-stage"><div style={{ width: 240, height: 54, borderRadius: 27, background: '#C9A227', position: 'relative', boxShadow: 'inset 0 -8px 14px rgba(0,0,0,.25)', overflow: 'hidden' }}>{(L.resistorColorBands(vals.ohms || 220, (c.params && c.params.tolPct) || 5) || []).slice(0, 5).map((b, i) => <span key={i} style={{ position: 'absolute', left: 52 + i * 34, top: 0, width: 16, height: '100%', background: b.hex }} />)}</div></div>)
    : beh === 'ws2812' ? (<div className="sim-stage"><div style={{ width: 84, height: 84, borderRadius: 18, background: `hsl(${vals.hue || 200},100%,${30 + (vals.brightness || 80) / 100 * 30}%)`, boxShadow: `0 0 ${20 + (vals.brightness || 80) / 100 * 36}px hsl(${vals.hue || 200},100%,55%)` }} /></div>)
    : beh === 'potentiometer' ? (<div className="sim-stage"><svg viewBox="0 0 200 120" width="200"><circle cx="100" cy="62" r="40" fill="none" stroke="var(--surface-3)" strokeWidth="10" /><g transform={`rotate(${-90 + (vals.wiper || 50) / 100 * 270} 100 62)`}><line x1="100" y1="62" x2="100" y2="30" stroke="#FF9F0A" strokeWidth="6" strokeLinecap="round" /></g><text x="100" y="118" textAnchor="middle" fill="var(--text-3)" fontSize="11">wiper</text></svg></div>)
    : null;
  return (
    <div className="glass mini-sim">
      <h3 style={{ margin: '0 0 6px' }}>▶ Live simulation</h3>
      {(controls.length || beh === 'led') ? (<>
        <p className="muted small" style={{ margin: '0 0 8px' }}>Drag the controls — this model runs the same equations as the Studio physics.</p>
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
            </div>);
        })}
        {beh === 'led' && (
          <div className="ctl-row"><label htmlFor="ms-vs">Supply voltage</label>
            <input type="range" id="ms-vs" min="0" max="12" step="0.1" value={vs} style={{ '--fill': (vs / 12 * 100) + '%' }} onChange={(e) => setVs(parseFloat(e.target.value))} />
            <output>{vs.toFixed(1)} V</output></div>)}
        {stage}{bandHtml}
        <div className="mini-readout" aria-live="polite">{readout}</div>
      </>) : <p className="muted small">This part is simulated in the full <a href={BASE_NOSLASH + '/studio'}>Circuit Studio</a> — add it from the palette, wire its pins, and press Run.</p>}
    </div>
  );
}

function DatasheetCard({ ds, status, name, specs }) {
  const [preview, setPreview] = useState(false);
  const url = (ds && ds.url) || '';
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
  const isSearch = /digikey\.com$/.test(host);
  const verifiedTxt = ds && ds.verified ? ' · ✓ Verified ' + ds.verified : '';
  const chipTxt = status === 'pdf' ? 'PDF' : status === 'blocked' ? (isSearch ? 'Search link' : 'External') : status === 'dead' ? 'Link dead' : 'No datasheet';
  return (
    <section className="glass ds-card" aria-label="Datasheet">
      <header className="ds-head">
        <div><h3>{(ds && ds.label) || 'Datasheet'}</h3><p className="ds-meta">{host}{status === 'pdf' ? ' · PDF' : ''}{verifiedTxt}</p></div>
        <span className={'chip ds-status' + (status === 'pdf' ? ' green' : status === 'blocked' ? ' blue' : '')}>{chipTxt}</span>
      </header>
      <ul className="ds-chips" aria-label="Key specifications">{specs.slice(0, 4).map(([k, v]) => <li key={k} className="chip ds-spec" title={k + ': ' + v}>{k}: {v}</li>)}</ul>
      {status === 'pdf' && (preview ? (
        <iframe className="ds-frame" src={url} title={name + ' datasheet PDF'} loading="lazy" sandbox="allow-same-origin allow-downloads" referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <div className="ds-placeholder"><button className="btn btn-sm" onClick={() => setPreview(true)}>Preview PDF</button><a className="btn btn-sm btn-primary" style={{ textDecoration: 'none' }} href={url} target="_blank" rel="noopener noreferrer">Open PDF ↗</a></div>
      ))}
      {status === 'blocked' && <p className="ds-unavailable">{isSearch ? <>No direct manufacturer PDF is linked for “{name}” yet — use the distributor search in references [2] below.</> : <>This publisher’s page can’t be embedded here. <a href={url} target="_blank" rel="noopener noreferrer">Open at publisher ↗</a></>}</p>}
      {status === 'dead' && <p className="ds-unavailable">The stored manufacturer link failed when last checked. <a href={'https://www.digikey.com/en/products/result?keywords=' + encodeURIComponent(name)} target="_blank" rel="noopener noreferrer">Find it on DigiKey ↗</a></p>}
      {status === 'none' && <p className="ds-unavailable">No datasheet linked yet. <a href={'https://www.digikey.com/en/products/result?keywords=' + encodeURIComponent(name)} target="_blank" rel="noopener noreferrer">Search DigiKey ↗</a></p>}
      {status === 'pdf' && <div className="ds-actions"><a className="btn btn-sm" href={url} target="_blank" rel="noopener noreferrer">Open PDF ↗</a></div>}
      <p className="ds-print-link">Datasheet: {url}{verifiedTxt}</p>
    </section>
  );
}

function Article({ slug }) {
  const c = bySlug.get(slug);
  const [tipId, setTipId] = useState(null);
  const [activeToc, setActiveToc] = useState('overview');
  if (!c) return <div className="view"><h2>Article not found</h2><p className="muted">No component with slug “{slug}”.</p><a className="btn" href={BASE_NOSLASH + '/explore'}>Browse catalog</a></div>;
  const fam = c.generated && c.familySlug ? bySlug.get(c.familySlug) : c;
  const lead = (fam && fam.lead) || c.summary;
  const how = (fam && fam.how) || c.summary;
  const wiring = (fam && fam.wiringNote) || '';
  const hat = HATNOTES[c.slug] || (fam && HATNOTES[fam.slug]) || '';
  const specs = (fam && c.generated) ? fam.specs.concat(c.specs || []) : (c.specs || []);
  const ds = c.datasheet || (fam && fam.datasheet) || {};
  const dsStatus = L.datasheetStatus(ds);
  const related = D.CORE.filter((x) => x.cat === c.cat && x.slug !== c.slug).slice(0, 6);
  const toc = [['overview', 'Overview'], ['pinout', 'Pinout'], ['specifications', 'Specifications'], ['wiring', 'Wiring'], ['simulation', 'Simulation'], ['datasheet', 'Datasheet & references']];
  const preset = PRESET_BY_SLUG[c.slug] || (fam && PRESET_BY_SLUG[fam.slug]);
  const photoInfo = useCommonsImage(c.name, c.img || null);
  const tip = (c.pins || []).find((p) => p.id === tipId);
  useEffect(() => {
    const main = document.getElementById('main'); if (!main) return;
    const onScroll = () => {
      let cur = 'overview';
      toc.forEach(([id]) => { const el = document.getElementById(id === 'overview' ? 'art-h1' : id); if (el && el.getBoundingClientRect().top - main.getBoundingClientRect().top <= 140) cur = id; });
      setActiveToc(cur);
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => main.removeEventListener('scroll', onScroll);
  }, []);
  const scrollTo = (id) => {
    const el = document.getElementById(id === 'overview' ? 'art-h1' : id);
    if (el) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };
  const pw = c.sim && c.sim.w ? Math.max(200, c.sim.w) : 240;
  const ph = c.sim && c.sim.h ? Math.max(120, c.sim.h) : 160;
  // Poster-style pinout (PA): realistic board body + color-coded function chips per pin + legend.
  const BOARD_FILL = { 'arduino-uno': '#00979D', 'arduino-nano': '#00979D', 'esp32-devkit': '#17181C', 'nodemcu-esp8266': '#20242E', 'pi-pico': '#009444', 'stm32-bluepill': '#1663B8', 'hc-sr04': '#1D5FBF', 'oled-ssd1306': '#10151B', 'gps-neo6m': '#23262B', 'relay-1ch': '#1E5AA8', 'pir-hc-sr501': '#B3272D', 'dht22': '#F0EBDD', 'dht11': '#2E6FD8', 'ne555': '#26262B', 'breadboard-830': '#E9EBEF' };
  const boardFill = BOARD_FILL[c.slug] || (fam && BOARD_FILL[fam.slug]) || 'var(--surface-2)';
  const boardTextOn = (fill) => {
    if (!fill || fill[0] !== '#') return 'var(--text-1)';
    let h = fill.slice(1); if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1A1D22' : '#E9EDF3';
  };
  const tagColor = (t) => L.PIN_TAG_COLORS[t] || '#888';
  const chipTextOn = (hex) => {
    if (!hex || hex[0] !== '#') return '#fff';
    let h = hex.slice(1); if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#1A1D22' : '#fff';
  };
  const chipW = (txt) => Math.ceil(String(txt).length * 6.6 + 14);
  const simW = (c.sim && c.sim.w) || pw;
  const simH = (c.sim && c.sim.h) || ph;
  const hasPos = (c.pins || []).length > 0 && (c.pins || []).every((p) => p.pos);
  const pinPos = (c.pins || []).map((p, i) => {
    let pos = p.pos;
    if (!pos) {
      // SAME sequential split as Studio pinPosOf (audit AZ-5), computed in sim space (PA4 R5)
      const leftCount = Math.ceil((c.pins || []).length / 2);
      if (i < leftCount) pos = [0, (i + 1) * simH / (leftCount + 1)];
      else pos = [simW, (i - leftCount + 1) * simH / ((c.pins || []).length - leftCount + 1)];
    }
    return { p, rx: pos[0], ry: pos[1], ix: i };
  });
  // PA4: pinout tier for generated variants (own / family / rotating-template / override)
  const isBB = c.slug === 'breadboard-830';
  let pinTier = 'own';
  if (c.generated) {
    if (/^(board|sensor-module|actuator-module|display-module|motor-module)-/.test(c.slug)) pinTier = 'rotating';
    else {
      const famPins = (fam && fam.pins) || [];
      const same = famPins.length === (c.pins || []).length && famPins.every((fp, i2) => fp.id === (c.pins || [])[i2].id && fp.name === (c.pins || [])[i2].name);
      pinTier = same ? 'family' : 'override';
    }
  }
  const subgroupLabel = /crystal/i.test(c.slug) ? 'Crystal (XTAL)' : /fuse/i.test(c.slug) ? 'Fuse' : /74hc|74ls|logic|cd40/i.test(c.slug) ? 'DIP Logic IC' : /connector|header|usb|jst/i.test(c.slug) ? 'Connector' : (fam ? fam.name : c.name);
  const centerLabel = pinTier === 'rotating' && fam ? fam.name : pinTier === 'override' ? subgroupLabel : c.name;
  return (
    <div className="view">
      <div className="crumb"><a href={BASE_NOSLASH + '/'}>Home</a> › <a href={BASE_NOSLASH + '/explore?cat=' + encodeURIComponent(c.cat)}>{c.cat}</a> › <span>{c.name}</span></div>
      <details className="toc-mobile"><summary>Contents</summary>
        {toc.map(([id, label], i) => <a key={id} href="javascript:void(0)" onClick={() => scrollTo(id)}>{i + 1} {label}</a>)}
      </details>
      <div className="article-grid">
        <nav className="toc" aria-label="Table of contents"><h4>Contents</h4>
          {toc.map(([id, label], i) => <a key={id} href="javascript:void(0)" className={activeToc === id ? 'on' : ''} onClick={() => scrollTo(id)}>{i + 1} {label}</a>)}
        </nav>
        <article className="article">
          <h1 tabIndex={-1} id="art-h1">{c.name}</h1>
          {hat && <p className="hatnote">{hat}</p>}
          <p className="lead">{mdNodes(lead.split('\n')[0])}</p>
          {c.generated && <div className="callout blue"><b>Catalog variant.</b> This entry is one of {CATALOG.length.toLocaleString()} generated permutations of the <a href={BASE_NOSLASH + '/c/' + fam.slug}>{fam.name}</a> family — pins, behaviour and datasheet are inherited; value, tolerance, rating and package are specific to this variant (see infobox).</div>}
          <p>{mdNodes(how)}</p>
          <h2 id="pinout">Pinout</h2>
          <p>Hover, tap, or tab to a pin to see its function. Voltage matters: a 5 V output wired into a 3.3 V-only input is the #1 beginner board-killer.</p>
          {c.generated && (c.specs || []).length > 0 && (
            <p className="small" style={{ margin: '0 0 8px' }} aria-label="Variant specifications">
              {c.specs.map(([k, v], i2) => <span key={i2} className="chip" style={{ marginRight: 4, marginBottom: 4 }}><b>{k}</b>&nbsp;{v}</span>)}
            </p>)}
          <div className="pinout-wrap"><div className="glass pinout-card">
            {(() => {
              const nameSegs = (p) => {
                const raw = String(p.name || '').replace(/\(([^)]*)\)/g, '/ $1');
                const segs = raw.split('/').map((s) => s.trim()).filter(Boolean);
                const out = [];
                segs.forEach((s) => { if (!out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s); });
                if (!out.some((o) => o.toLowerCase() === String(p.id).toLowerCase())) out.unshift(p.id);
                return out;
              };
              const mkRow = (r) => {
                const tags = L.pinTagOf(r.p);
                const segs = nameSegs(r.p).filter((s) => s.toLowerCase() !== String(r.p.id).toLowerCase()).slice(0, 2);
                const idW = chipW(r.p.id);
                const rowW = idW + (tags.includes('PWM') ? 12 : 0) + segs.reduce((a, s) => a + chipW(s) + 4, 0);
                return Object.assign({}, r, { tags, segs, idW, rowW });
              };
              const chipEl = (x0, cy, label, color) => (
                <g key={label + '@' + Math.round(x0)} pointerEvents="none">
                  <rect x={x0} y={cy - 9} width={chipW(label)} height="18" rx="4" fill={color || 'var(--surface-3)'} stroke="rgba(0,0,0,.35)" strokeWidth="0.7" />
                  <text x={x0 + chipW(label) / 2} y={cy + 4} textAnchor="middle" fill={color ? chipTextOn(color) : 'var(--text-1)'} fontSize="10.5" fontWeight="bold">{label}</text>
                </g>
              );
              const rowGroup = (r, dotX, dotY, chipStartX, side) => {
                const col0 = tagColor(r.tags[0]);
                const seq = side === 'left'
                  ? r.segs.map((s) => ({ label: s, color: null })).concat([{ label: r.p.id, color: col0, primary: true }])
                  : [{ label: r.p.id, color: col0, primary: true }].concat(r.segs.map((s) => ({ label: s, color: null })));
                let cx = chipStartX;
                const els = seq.map((ch) => { const el = chipEl(cx, dotY, ch.label, ch.color); cx += chipW(ch.label) + 4; return el; });
                const idX = side === 'left' ? chipStartX + r.rowW - r.idW - (r.tags.includes('PWM') ? 12 : 0) : chipStartX;
                return (
                  <g key={r.p.id} className={'pin-hit' + (tipId === r.p.id ? ' hl' : '')} tabIndex={0} role="button" aria-label={`Pin ${r.p.name} (${r.tags.join(', ')}): ${r.p.desc}`}
                    onMouseEnter={() => setTipId(r.p.id)} onFocus={() => setTipId(r.p.id)} onClick={() => setTipId(r.p.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { setTipId(r.p.id); e.preventDefault(); } }}>
                    <title>{`Pin ${r.p.id} — ${r.p.name} · ${r.tags.join(' + ')}: ${r.p.desc}`}</title>
                    <rect x={side === 'left' ? chipStartX - 8 : chipStartX - 8} y={dotY - 14} width={r.rowW + 20} height="28" fill="transparent" />
                    {els}
                    {r.tags.includes('PWM') && <text x={idX + r.idW + 1} y={dotY + 4} fill="var(--text-1)" fontSize="12" fontWeight="bold" pointerEvents="none">{'\u223C'}</text>}
                    <circle cx={dotX} cy={dotY} r="6" fill={col0} stroke="#0b0d10" strokeWidth="1.2" pointerEvents="none" />
                  </g>);
              };
              const boardFeatures = (bx, by, bw, bh) => {
                const beh2 = (c.sim && c.sim.behavior) || '';
                const cx = bx + bw / 2, cy = by + bh / 2;
                const chipLabel = { 'esp32-devkit': 'ESP32', 'arduino-uno': 'ATmega328P', 'arduino-nano': '328P', 'pi-pico': 'RP2040', 'nodemcu-esp8266': 'ESP-12E', 'stm32-bluepill': 'STM32' }[c.slug] || 'MCU';
                if (c.slug === 'esp32-devkit' || c.slug === 'nodemcu-esp8266')
                  return (<><rect x={cx - 27} y={by + 10} width="54" height="40" rx="4" fill="#C7CDD6" stroke="#7D8590" pointerEvents="none" /><text x={cx} y={by + 34} textAnchor="middle" fontSize="9" fill="#22262B" fontWeight="bold" pointerEvents="none">{chipLabel}</text><rect x={cx - 13} y={by + bh - 14} width="26" height="11" rx="2" fill="#C7CDD6" pointerEvents="none" /></>);
                if (beh2 === 'controller')
                  return (<><rect x={cx - 26} y={cy - 22} width="52" height="44" rx="4" fill="#15171A" stroke="#3A3A42" pointerEvents="none" /><text x={cx} y={cy + 3} textAnchor="middle" fontSize="8.5" fill="#E8EAF0" fontWeight="bold" pointerEvents="none">{chipLabel}</text><rect x={cx - 13} y={by + 2} width="26" height="11" rx="2" fill="#C7CDD6" pointerEvents="none" /></>);
                if (beh2 === 'sensor-distance')
                  return (<><circle cx={bx + bw * 0.28} cy={by + bh * 0.42} r={Math.min(bw, bh) * 0.2} fill="#C7CDD6" stroke="#7D8590" pointerEvents="none" /><circle cx={bx + bw * 0.72} cy={by + bh * 0.42} r={Math.min(bw, bh) * 0.2} fill="#C7CDD6" stroke="#7D8590" pointerEvents="none" /></>);
                if (c.slug === 'dht22' || c.slug === 'dht11')
                  return (<>{[0, 1, 2, 3, 4].map((i2) => <rect key={i2} x={cx - 28 + i2 * 13} y={by + bh * 0.18} width="7" height={bh * 0.34} rx="3" fill={c.slug === 'dht22' ? '#4A463C' : '#163B78'} opacity="0.8" pointerEvents="none" />)}</>);
                if (beh2 === 'ne555')
                  return (<><path d={`M ${cx - 14} ${by} a14 10 0 0 0 28 0`} fill="var(--surface-1)" stroke="#45454F" pointerEvents="none" /><circle cx={cx - bw * 0.3} cy={by + 16} r="3" fill="#8A8F98" pointerEvents="none" /></>);
                if (beh2 === 'oled')
                  return (<rect x={bx + bw * 0.12} y={by + bh * 0.16} width={bw * 0.76} height={bh * 0.62} rx="5" fill="#05080F" stroke="#2A3550" pointerEvents="none" />);
                if (beh2 === 'relay')
                  return (<rect x={cx - 30} y={by + bh * 0.18} width="60" height={bh * 0.55} rx="5" fill="#2B6CB0" stroke="#17457E" pointerEvents="none" />);
                if (beh2 === 'gps')
                  return (<rect x={bx + bw * 0.14} y={by + bh * 0.14} width={bw * 0.44} height={bh * 0.55} rx="4" fill="#EDE8DA" stroke="#A8A294" pointerEvents="none" />);
                if (beh2 === 'sensor-motion' && c.slug === 'pir-hc-sr501')
                  return (<circle cx={cx} cy={by + bh * 0.4} r={Math.min(bw, bh) * 0.22} fill="#EDE6D4" stroke="#C9BFA5" pointerEvents="none" />);
                if (beh2 === 'servo')
                  return (<><circle cx={cx} cy={cy} r="11" fill="#D8DEE8" pointerEvents="none" /><rect x={cx - 5} y={cy - 30} width="10" height="32" rx="4" fill="#F2F4F8" pointerEvents="none" /></>);
                return (<rect x={bx + 7} y={by + 7} width={bw - 14} height={bh - 14} rx="7" fill="none" stroke={boardTextOn(boardFill)} strokeOpacity="0.35" pointerEvents="none" />);
              };
              const legendTags = [];
              ['Power', 'GND', 'EN', 'ADC', 'DAC', 'Touch', 'UART', 'SPI', 'I2C', 'GPIO', 'PWM', 'CTRL', 'ANALOG', 'Signal'].forEach((t) => {
                if (pinPos.some((r) => L.pinTagOf(r.p).includes(t))) legendTags.push(t);
              });
              const legend = (
                <div className="pin-legend" aria-label="Pin colour legend" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', justifyContent: 'center', padding: '2px 8px 4px' }}>
                  {legendTags.map((t) => (
                    <span key={t} className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: tagColor(t), display: 'inline-block', border: '1px solid rgba(0,0,0,.35)' }} />{t}{t === 'PWM' ? ' ∿' : ''}
                    </span>))}
                </div>
              );
              const disclaimer = (
                <>
                  {pinTier === 'family' && <p className="small muted" style={{ textAlign: 'center', margin: '2px 0 0' }}>Family pinout — {fam.name}. Same terminals for this variant; value/package/rating differ.</p>}
                  {pinTier === 'rotating' && <p className="small" style={{ textAlign: 'center', margin: '2px 0 0', color: 'var(--orange)' }}>Template pinout — pins shown are {fam.name}&rsquo;s, used as a rendering template and <b>not verified for this part</b>. Check the datasheet before wiring.</p>}
                  {pinTier === 'override' && <p className="small muted" style={{ textAlign: 'center', margin: '2px 0 0' }}>Subgroup template pinout — geometry is specific to this subgroup, not {fam.name}&rsquo;s pins.</p>}
                  {!hasPos && <p className="small muted" style={{ textAlign: 'center', margin: '2px 0 0' }}>Auto-layout positions (shared with Studio): pin order/type are curated; left/right placement is schematic.</p>}
                </>
              );
              if (isBB) return (<div className="callout blue" style={{ margin: 0 }}>This is a solderless breadboard — 830 tie points instead of pins. <a href={BASE_NOSLASH + '/studio?preset=blink'}>Open it in the Studio</a> and use <b>⚡ Hole wiring</b>: rows a–e and f–j are separate strips, and the power rails split in the middle.</div>);
              const n = pinPos.length;
              if (!n) return <p className="muted small">No pin data for this part.</p>;
              const withPos = pinPos.filter((r) => r.p.pos);
              let horiz = false, axial = false;
              if (withPos.length) {
                const xs = withPos.map((r) => r.rx), ys = withPos.map((r) => r.ry);
                const rangeX = Math.max(...xs) - Math.min(...xs), rangeY = Math.max(...ys) - Math.min(...ys);
                const centreCount = withPos.filter((r) => r.rx > 0.25 * simW && r.rx < 0.75 * simW).length;
                horiz = centreCount >= Math.ceil(withPos.length / 2) || (rangeY <= Math.max(24, 0.25 * simH) && rangeX >= 0.3 * simW);
                axial = horiz && n === 2 && Math.min(...xs) < 0.15 * simW && Math.max(...xs) > 0.85 * simW;
              } else horiz = n <= 4;
              if (horiz) {
                const BH = 150, BY = 14;
                const BW = axial ? Math.max(360, Math.min(...pinPos.map((r) => r.rowW)) + 300) : Math.max(320, (n - 1) * 118 + 72);
                const VW = BW, VH = BH + 34 + 28;
                const sorted = pinPos.slice().sort((a, b) => a.rx - b.rx || a.ix - b.ix).map(mkRow);
                const dotXOf = (r, i2) => axial ? (i2 === 0 ? 14 : BW - 14) : 36 + i2 * (BW - 72) / Math.max(1, n - 1);
                return (<>
                  <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: 780 }} role="img" aria-label={'Pinout diagram for ' + c.name}>
                    <rect x="0" y={BY} width={BW} height={BH} rx="10" fill={boardFill} stroke="var(--stroke-strong)" strokeWidth="1.5" />
                    {boardFeatures(0, BY, BW, BH)}
                    <text x={BW / 2} y={BY + BH / 2 - 4} textAnchor="middle" fill={boardTextOn(boardFill)} fontSize="13" fontWeight="bold" pointerEvents="none">{centerLabel.slice(0, 26)}</text>
                    <text x={BW / 2} y={BY + BH / 2 + 14} textAnchor="middle" fill={boardTextOn(boardFill)} opacity="0.75" fontSize="10" pointerEvents="none">{n} pins</text>
                    {sorted.map((r, i2) => {
                      const dx = dotXOf(r, i2);
                      const dy = axial ? BY + BH / 2 : BY + BH;
                      const startX = axial ? (i2 === 0 ? 4 : Math.max(4, VW - r.rowW - 4)) : Math.max(4, Math.min(VW - r.rowW - 4, dx - r.rowW / 2));
                      return rowGroup(r, dx, dy, startX, 'down');
                    })}
                  </svg>
                  {legend}{disclaimer}
                </>);
              }
              const leftRows = pinPos.filter((r) => r.rx <= simW / 2).sort((a, b) => a.ry - b.ry || a.rx - b.rx || a.ix - b.ix).map(mkRow);
              const rightRows = pinPos.filter((r) => r.rx > simW / 2).sort((a, b) => a.ry - b.ry || a.rx - b.rx || a.ix - b.ix).map(mkRow);
              const rowsMax = Math.max(leftRows.length, rightRows.length, 1);
              const pitch = rowsMax <= 8 ? 30 : rowsMax <= 12 ? 28 : rowsMax <= 15 ? 27 : rowsMax <= 19 ? 24 : Math.max(20, Math.min(24, Math.floor(480 / Math.max(1, rowsMax - 1))));
              const BH = Math.max(150, 40 + (rowsMax - 1) * pitch);
              const EDGE = (BH - (rowsMax - 1) * pitch) / 2;
              const BW = Math.max(132, Math.min(224, Math.round(0.46 * BH)));
              const LC = leftRows.length ? Math.max(...leftRows.map((r) => r.rowW)) + 22 : 16;
              const RC = rightRows.length ? Math.max(...rightRows.map((r) => r.rowW)) + 22 : 16;
              const BX = LC, BY = 14;
              const VW = LC + BW + RC, VH = BH + 28;
              const rowY = (i2) => BY + EDGE + i2 * pitch;
              return (<>
                <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: Math.min(780, Math.round(VW * 1.55)), margin: '0 auto', display: 'block' }} role="img" aria-label={'Pinout diagram for ' + c.name}>
                  <rect x={BX} y={BY} width={BW} height={BH} rx="10" fill={boardFill} stroke="var(--stroke-strong)" strokeWidth="1.5" />
                  {boardFeatures(BX, BY, BW, BH)}
                  <text x={BX + BW / 2} y={BY + BH / 2 - 4} textAnchor="middle" fill={boardTextOn(boardFill)} fontSize="12" fontWeight="bold" pointerEvents="none">{centerLabel.slice(0, 26)}</text>
                  <text x={BX + BW / 2} y={BY + BH / 2 + 13} textAnchor="middle" fill={boardTextOn(boardFill)} opacity="0.75" fontSize="10" pointerEvents="none">{n} pins</text>
                  {leftRows.map((r, i2) => <rect key={'padL' + r.p.id} x={BX - 7} y={rowY(i2) - 3.5} width="14" height="7" fill="#C7CDD6" pointerEvents="none" />)}
                  {rightRows.map((r, i2) => <rect key={'padR' + r.p.id} x={BX + BW - 7} y={rowY(i2) - 3.5} width="14" height="7" fill="#C7CDD6" pointerEvents="none" />)}
                  {leftRows.map((r, i2) => rowGroup(r, BX, rowY(i2), BX - 22 - r.rowW, 'left'))}
                  {rightRows.map((r, i2) => rowGroup(r, BX + BW, rowY(i2), BX + BW + 22, 'right'))}
                </svg>
                {legend}{disclaimer}
              </>);
            })()}
            <div className="pin-tip">{tip ? <><b>Pin {tip.id} — {tip.name}</b> · {tip.type} · {L.pinTagOf(tip).join(' ')}{tip.tags ? '' : ''}<br />{tip.desc}</> : 'Pinout diagram — hover / tap / tab to a pin.'}</div>
          </div></div>
          {!isBB && <div className="pin-scroll"><table className="pin-table" aria-label="Pin list">
            <thead><tr><th>Pin</th><th>Name</th><th>Type</th><th>Function</th></tr></thead>
            <tbody>{(c.pins || []).map((p) => <tr key={p.id} style={tipId === p.id ? { background: 'rgba(10,132,255,.13)' } : undefined}><td>{p.id}</td><td>{p.name}</td><td><span className="chip" style={{ color: L.PIN_TAG_COLORS[L.pinTagOf(p)[0]] || PIN_COLORS[p.type] || '#888' }}>{p.type}</span></td><td>{p.desc} <span className="muted">· {L.pinTagOf(p).join(' + ')}</span></td></tr>)}</tbody>
          </table></div>}
          <h2 id="specifications">Specifications</h2>
          <table className="spec-table">{specs.map(([k, v], i) => <tr key={i}><td>{k}</td><td>{v}</td></tr>)}</table>
          <h2 id="wiring">Wiring</h2>
          {wiring && <p>{mdNodes(wiring)}</p>}
          <ol>{wiringStepsFor(c).map((s, i) => <li key={i}>{mdNodes(s)}</li>)}</ol>
          <div className="callout">⚡ In the Studio, wire colors follow net voltage — orange ≈ 5 V, blue ≈ 3.3 V, green = mid signal, <b>dashed red = floating / short</b>. Press <b>Run</b> and watch.{' '}
            {preset ? <a href={BASE_NOSLASH + '/studio?preset=' + preset}>Open the pre-wired circuit →</a> : <a href={BASE_NOSLASH + '/studio?add=' + c.slug}>Open in Studio →</a>}</div>
          <h2 id="simulation">Simulation</h2>
          <MiniSim c={c} />
          <h2 id="datasheet">Datasheet &amp; references</h2>
          <DatasheetCard ds={ds} status={dsStatus} name={c.name} specs={specs} />
          <div className="refs"><ol>
            <li>Manufacturer datasheet: <a href={(c.datasheet || {}).url || '#'} target="_blank" rel="noopener">{(c.datasheet || {}).label || 'Datasheet search'} ↗</a> <sup className="cite"><a href="javascript:void(0)" onClick={() => scrollTo('datasheet')}>[1]</a></sup></li>
            <li>Distributor datasheet library search for “{c.name}”: <a href={'https://www.digikey.com/en/products/result?keywords=' + encodeURIComponent(c.name)} target="_blank" rel="noopener">DigiKey ↗</a> <sup className="cite"><a href="javascript:void(0)" onClick={() => scrollTo('datasheet')}>[2]</a></sup></li>
            <li>Wokwi component model &amp; Tinkercad circuit references (studied for the Schemarick simulator patterns). <sup className="cite"><a href="javascript:void(0)" onClick={() => scrollTo('datasheet')}>[3]</a></sup></li>
          </ol><p className="small muted">Always verify pinouts against the exact vendor revision before PCB layout — packages and clones differ.</p></div>
          <div className="cat-foot"><span className="chip blue">{c.cat}</span>{c.core ? <span className="chip green">Deep article ★</span> : <span className="chip">Generated variant</span>}<span className="chip">{(c.pins || []).length} pins</span></div>
          <div className="sec-head"><h2 style={{ fontSize: 17 }}>Related components</h2></div>
          <div className="card-grid">{related.map((r) => <Tile key={r.slug} c={r} />)}</div>
        </article>
        <aside className="glass infobox" aria-label="Infobox">
          {photoInfo && photoInfo.src ? (
            <>
              <div className="ib-art"><img src={photoInfo.src} alt={c.name + ' — real photograph'} loading="lazy" style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block' }} onError={(e) => { e.currentTarget.style.display = 'none'; }} /></div>
              {photoInfo.page && <div className="small muted" style={{ padding: '6px 16px 0' }}>Photo: <a href={photoInfo.page} target="_blank" rel="noopener">{photoInfo.title.replace(/^File:/, '')}</a>{photoInfo.artist ? ` · ${photoInfo.artist}` : ''}{photoInfo.license ? ` · ${photoInfo.license}` : ''} (Wikimedia Commons)</div>}
              {!photoInfo.page && c.imgCredit && <div className="small muted" style={{ padding: '6px 16px 0' }}>{c.imgCredit}</div>}
            </>
          ) : (
            <div className="ib-art" dangerouslySetInnerHTML={{ __html: svgArt(c) }} />
          )}
          <div className="ib-head"><h3>{c.name}</h3><div className="rating" aria-label="Community rating">{c.core ? '★★★★★' : '★★★★☆'} <span style={{ color: 'var(--text-3)', fontSize: 12 }}>4.8</span></div></div>
          <table>
            {specs.slice(0, 7).map(([k, v], i) => <tr key={i}><td>{k}</td><td>{v}</td></tr>)}
            <tr><td>Supply / logic</td><td>{c.voltage || (fam && fam.voltage) || '—'}</td></tr>
            <tr><td>Category</td><td>{c.cat}</td></tr>
            {c.generated && <tr><td>Family</td><td><a href={BASE_NOSLASH + '/c/' + fam.slug}>{fam.name}</a></td></tr>}
          </table>
          <div className="ib-actions">
            {(dsStatus === 'pdf' || dsStatus === 'blocked')
              ? <a className="btn btn-primary" style={{ textDecoration: 'none', textAlign: 'center' }} href={ds.url || '#'} target="_blank" rel="noopener noreferrer">{dsStatus === 'pdf' ? '⬇ Datasheet PDF' : 'Open datasheet ↗'}</a>
              : <a className="btn btn-primary" style={{ textDecoration: 'none', textAlign: 'center' }} href={'https://www.digikey.com/en/products/result?keywords=' + encodeURIComponent(c.name)} target="_blank" rel="noopener noreferrer">Find datasheet ↗</a>}
            {preset ? <a className="btn btn-green" style={{ textDecoration: 'none', textAlign: 'center' }} href={BASE_NOSLASH + '/studio?preset=' + preset}>▶ Run in Studio</a> : <a className="btn" style={{ textDecoration: 'none', textAlign: 'center' }} href={BASE_NOSLASH + '/studio?add=' + c.slug}>Open in Studio</a>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Tools() {
  const [f, setF] = useState({ v: '9', i: '0.09', r: '100', vin: '12', r1: '10000', r2: '10000', vs: '5', vf: '2.0', ifm: '20', ra: '1000', rb: '47000', cc: '10', rr: '10000', cf: '10', tt: '100', vin2: '2.5', bits: '10', vref: '5', ohms: '4700', cap: '2.6', pl: '2.5', eff: '85' });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const n = (k, d) => { const v = parseFloat(f[k]); return isNaN(v) ? d : v; };
  let ohmTxt = 'Enter any two of V, I, R (clear one to switch pairs).';
  {
    const V = f.v === '' ? null : parseFloat(f.v), I = f.i === '' ? null : parseFloat(f.i), R = f.r === '' ? null : parseFloat(f.r);
    let o = null;
    if (V != null && I != null) o = L.ohmLaw({ v: V, i: I });
    else if (V != null && R != null) o = L.ohmLaw({ v: V, r: R });
    else if (I != null && R != null) o = L.ohmLaw({ i: I, r: R });
    if (o) ohmTxt = `I = ${(o.i * 1000).toFixed(1)} mA · V = ${o.v.toFixed(2)} V · P = ${o.power.toFixed(3)} W` + (o.power > 0.125 ? ' ⚠ use a bigger resistor' : '');
  }
  const vin = n('vin', 12), r1v = n('r1', 10000), r2v = n('r2', 10000);
  const vd = L.voltageDivider(vin, r1v, r2v);
  const vsN = n('vs', 5), vfN = n('vf', 2), ifN = n('ifm', 20);
  const lr = vsN > vfN && ifN > 0 ? L.ledResistor(vsN, vfN, ifN) : null;
  const t555 = (n('ra', 1000) + 2 * n('rb', 47000)) > 0 && n('cc', 10) > 0 ? L.ic555Astable(n('ra', 1000), n('rb', 47000), n('cc', 10) * 1e-6) : null;
  const tau = n('rr', 10000) * n('cf', 10) * 1e-6;
  const bitsN = Math.max(2, Math.min(16, Math.round(n('bits', 10))));
  const code = L.voltageToAdc(n('vin2', 2.5), bitsN, n('vref', 5));
  const bands = L.resistorColorBands(n('ohms', 4700), 5);
  const hours = n('pl', 2.5) > 0 ? (n('cap', 2.6) * 3.7 * 0.9 * L.clamp(n('eff', 85) / 100, 0.05, 1)) / n('pl', 2.5) : 0;
  const Card = ({ title, formula, fields, children }) => (
    <section className="glass calc"><h3>{title}</h3><div className="formula">{formula}</div>
      {fields.map(([k, label]) => <div className="ctl-row" key={k}><label htmlFor={'t-' + k}>{label}</label><input id={'t-' + k} className="txt-in" type="number" inputMode="decimal" step="any" value={f[k]} onChange={set(k)} /></div>)}
      {children}</section>);
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}><h2>Calculators</h2><span className="sub">Same equations as the simulator — golden-value tested</span></div>
      <div className="calc-grid">
        <Card title="Ohm’s law" formula="V = I·R · P = V·I" fields={[['v', 'Voltage V'], ['i', 'Current A'], ['r', 'Resistance Ω']]}>
          <div className="result">{ohmTxt}</div><p className="note">Provide any two; the third is solved. Power warns above 50% of a ¼ W rating.</p></Card>
        <Card title="Voltage divider" formula="Vout = Vin · R2/(R1+R2)" fields={[['vin', 'Vin (V)'], ['r1', 'R1 top (Ω)'], ['r2', 'R2 bottom (Ω)']]}>
          <div className="result">{vd == null ? 'Short — R1+R2 = 0' : `Vout = ${vd.toFixed(2)} V · Idiv = ${(vin / (r1v + r2v) * 1000).toFixed(2)} mA`}</div>
          <p className="note">Loading matters: a load RL across R2 pulls Vout down — R_eq = R2‖RL.</p></Card>
        <Card title="LED series resistor" formula="R = (Vs − Vf) / If" fields={[['vs', 'Supply Vs (V)'], ['vf', 'Vf (V)'], ['ifm', 'Target current (mA)']]}>
          <div className="result">{lr ? `R = ${Math.round(lr.ohms)} Ω (E24: ${L.fmtOhms(lr.nearestE24)} · ${(lr.nearestE24 || 0) >= lr.ohms ? 'safe' : 'undershoots — LED overdriven'}) · P = ${(lr.powerW * 1000).toFixed(0)} mW → pick ≥ ${lr.powerW * 2 >= 0.25 ? '0.5' : '0.25'} W` : '⚠ No headroom: Vs must exceed Vf.'}</div>
          <p className="note">Red Vf≈2.0 · amber/yellow≈2.1 · green 2.2 · blue/white 3.2. Pick ≥2× the power.</p></Card>
        <Card title="555 astable timer" formula="f = 1.44 / ((RA+2RB)·C)" fields={[['ra', 'RA (Ω)'], ['rb', 'RB (Ω)'], ['cc', 'C (µF)']]}>
          <div className="result">{t555 ? `f = ${t555.fHz.toFixed(2)} Hz · duty ${Math.round(t555.duty * 100)}% · T = ${(t555.periodS * 1000).toFixed(1)} ms` : 'Check RA/RB/C.'}</div>
          <p className="note">Duty is always &gt;50% in the standard topology (unless a diode bypasses RB).</p></Card>
        <Card title="RC time constant" formula="τ = R·C · Vc = Vs(1−e^(−t/τ))" fields={[['rr', 'R (Ω)'], ['cf', 'C (µF)'], ['tt', 't (ms)']]}>
          <div className="result">{tau > 0 ? `τ = ${(tau * 1000).toFixed(1)} ms · Vc(${n('tt', 100)} ms) = ${L.rcChargeAt(n('rr', 10000), n('cf', 10) * 1e-6, n('tt', 100) / 1000, 5).toFixed(2)} V (of 5 V)` : 'Check R/C.'}</div>
          <p className="note">63.2% at 1τ, 95% at 3τ, 99% at ~4.6τ. Vs assumed 5 V.</p></Card>
        <Card title="ADC converter" formula="code = round(Vin/Vref · 2^bits), clamped" fields={[['vin2', 'Vin (V)'], ['bits', 'Bits (10 or 12)'], ['vref', 'Vref (V)']]}>
          <div className="result">{n('vref', 5) > 0 ? `code = ${code} · recon = ${L.adcVoltage(code, bitsN, n('vref', 5)).toFixed(3)} V · LSB = ${(n('vref', 5) / Math.pow(2, bitsN) * 1000).toFixed(2)} mV` + (n('vin2', 2.5) > n('vref', 5) ? ' ⚠ overrange — clamps at max' : '') : 'Vref must be > 0.'}</div>
          <p className="note">Convention: LSB = Vref/2^bits (matches logic.js). ±½ LSB quantization.</p></Card>
        <Card title="Resistor color-band encoder" formula="digit · digit · digit · multiplier · tolerance" fields={[['ohms', 'Resistance (Ω)']]}>
          {bands && <div className="band-row">{bands.map((b, i) => <span key={i}><span className="band" style={{ display: 'block', background: b.hex }} /><span className="band-lab">{b.name}</span></span>)}</div>}
          <div className="result">{bands ? `${L.fmtOhms(n('ohms', 4700))} ±5%` : 'Out of band range (0.1 Ω – 1 GΩ with ×0.01–×10⁹ multiplier).'}</div>
          <p className="note">Yellow-violet-brown-gold = 470 Ω ±5% is the classic example.</p></Card>
        <Card title="Battery runtime estimator" formula="t = Ah · DoD · η · Vbat / Pload" fields={[['cap', 'Capacity (Ah)'], ['pl', 'Load (W)'], ['eff', 'Efficiency %']]}>
          <div className="result">{n('pl', 2.5) > 0 ? `Runtime ≈ ${hours.toFixed(2)} h (${(hours * 60).toFixed(0)} min) · battery draw ≈ ${(n('pl', 2.5) / L.clamp(n('eff', 85) / 100, 0.05, 1) / 3.7).toFixed(2)} A @ 3.7 V` : 'Enter a load.'}</div>
          <p className="note">1S Li-ion (3.7 V avg, 90% depth of discharge). Size supplies for peaks, not averages — SIM800L bursts hit 2 A.</p></Card>
      </div>
    </div>
  );
}

function Projects() {
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}><h2>Projects curriculum</h2><span className="sub">12 builds · ★ difficulty · mapped straight into the Studio</span></div>
      <div className="card-grid">
        {D.PROJECTS.map((p, i) => (
          <article key={p.t} className="glass proj">
            <div className="small muted">{i + 1} · {p.d} · {p.time}</div><h3>{p.t}</h3><p>{p.blurb}</p>
            <div className="parts">{p.parts.map((s) => { const c = bySlug.get(s); return c ? <a key={s} className="chip" href={BASE_NOSLASH + '/c/' + s} style={{ textDecoration: 'none' }}>{c.name}</a> : null; })}</div>
            {p.preset ? <a className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }} href={BASE_NOSLASH + '/studio?preset=' + p.preset}>▶ Open in Studio</a> : <a className="btn btn-sm" style={{ textDecoration: 'none' }} href={BASE_NOSLASH + '/studio'}>Open Studio</a>}
          </article>))}
      </div>
      <div className="callout blue" style={{ marginTop: 22 }}><b>Pedagogy notes.</b> 555 timers teach MCU-free timing; the DHT22 teaches sample-period discipline; servo and pump projects warn never to draw actuator current from an MCU 5 V pin on real hardware.</div>
    </div>
  );
}

function About() {
  const fc = {};
  CATALOG.forEach((c) => { const k = c.generated ? (c.familySlug || 'generated') : 'core-deep-article'; fc[k] = (fc[k] || 0) + 1; });
  const rows = Object.keys(fc).sort((a, b) => fc[b] - fc[a]);
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}><h2>About Schemarick</h2></div>
      <p style={{ maxWidth: 760 }} className="muted">Schemarick is a <b style={{ color: 'var(--text-1)' }}>React + Vite</b> single-page app that fuses three proven patterns: <b style={{ color: 'var(--text-1)' }}>Wikipedia</b> articles (lead, infobox, table of contents, citations, categories), <b style={{ color: 'var(--text-1)' }}>Wokwi/Tinkercad</b> circuit simulation (palette, click-to-wire, live sensor sliders, serial monitor &amp; plotter), and <b style={{ color: 'var(--text-1)' }}>Apple macOS</b> interface principles (vibrancy sidebar, traffic lights, grouped inset lists, segmented controls, spring motion, ⌘K palette).</p>
      <div className="grid2">
        <div className="glass" style={{ padding: 18 }}>
          <h3 style={{ marginTop: 0 }}>Scaling to 10,000+ — permutations, not prose</h3>
          <p className="small muted">42 hand-written core articles define family templates (pins, specs, behaviour, datasheet). A deterministic generator expands them by E-series values × tolerance × power × package (resistors), capacitance × voltage × dielectric × package (capacitors), colors × packages (LEDs), board/sensor variants, and more — <b style={{ color: 'var(--text-1)' }}>{CATALOG.length.toLocaleString()} entries, all addressable, all unique slugs</b>. The Explore list is virtualized (only ~30 DOM rows exist at any scroll position), so searching 10k parts feels instant.</p>
          <table className="kv"><thead><tr><th>Family</th><th>Entries</th></tr></thead><tbody>
            {rows.map((k) => { const c = bySlug.get(k); return <tr key={k}><td>{c ? <a href={BASE_NOSLASH + '/c/' + k}>{c.name}</a> : k}</td><td>{fc[k].toLocaleString()}</td></tr>; })}
          </tbody></table>
        </div>
        <div>
          <div className="glass" style={{ padding: 18, marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>The 100-agent plan</h3>
            <p className="small muted">The site was planned by a 100-role specialist swarm executed as parallel agent clusters (see <span className="mono">PLAN.md</span> / <span className="mono">agents.json</span> in the repo): microcontrollers, sensors, actuators, passives, power/comms, simulation engine, Wikipedia IA, macOS HIG design, datasheet verification, data architecture, virtualization, physics, accessibility, QA goldens, curriculum, motion design and more. Waves keep refining — audit clusters re-test the shipped site and file P0/P1 fixes.</p>
          </div>
          <div className="glass" style={{ padding: 18 }}>
            <h3 style={{ marginTop: 0 }}>Shortcuts</h3>
            <table className="kv"><tbody>
              <tr><td><kbd>⌘K</kbd> / <kbd>Ctrl K</kbd></td><td>Command palette — search all components</td></tr>
              <tr><td><kbd>↵</kbd> / <kbd>⌘↵</kbd></td><td>Open article / open in Studio (in palette)</td></tr>
              <tr><td><kbd>Esc</kbd></td><td>Cancel wiring · close palette</td></tr>
              <tr><td><kbd>Del</kbd></td><td>Delete selected wire/part (Studio)</td></tr>
              <tr><td><kbd>↑↓</kbd> <kbd>PgUp</kbd> <kbd>PgDn</kbd></td><td>Scroll the virtual catalog (Studio has select-based wiring for keyboards)</td></tr>
            </tbody></table>
          </div>
        </div>
      </div>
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
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('schemarick:theme') || ((matchMedia && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark'); } catch (e) { return 'dark'; } });
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 760);
  const [toastMsg, setToastMsg] = useState('');
  const [palOpen, setPalOpen] = useState(false);
  const [palQ, setPalQ] = useState('');
  const [palIdx, setPalIdx] = useState(0);
  const mainRef = useRef(null);
  const palInputRef = useRef(null);
  const palReturnFocus = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); try { localStorage.setItem('schemarick:theme', theme); } catch (e) {} }, [theme]);
  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop); // legacy hash bridge paste-while-open
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onPop); };
  }, []);
  useEffect(() => {
    const { parts } = route;
    const titles = { '': 'Schemarick — Electronics encyclopedia & circuit simulator', explore: `Explore ${CATALOG.length.toLocaleString()} components | Schemarick`, studio: 'Circuit Studio | Schemarick', learn: 'Learn electronics | Schemarick', concepts: 'Concepts | Schemarick', quiz: 'Quiz | Schemarick', tools: 'Calculators | Schemarick', projects: 'Projects | Schemarick', about: 'About | Schemarick' };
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
    setPalOpen(true); setPalQ(''); setPalIdx(0);
    setTimeout(() => { if (palInputRef.current) palInputRef.current.focus(); }, 30);
  }
  function closePalette() {
    setPalOpen(false);
    if (palReturnFocus.current && palReturnFocus.current.focus) palReturnFocus.current.focus();
  }
  const palResults = useMemo(() => {
    if (!palQ.trim()) return ['arduino-uno', 'esp32-devkit', 'dht22', 'ne555', 'sg90-servo'].map((s) => bySlug.get(s)).filter(Boolean);
    return searchCatalog(palQ).slice(0, 40);
  }, [palQ]);
  const openPalResult = (i, toStudio) => {
    const c = palResults[i]; if (!c) return;
    closePalette();
    go(toStudio ? '#/studio?add=' + c.slug : '#/c/' + c.slug);
  };
  const routeKey = '/' + route.parts.join('/');
  const navMain = [['#/', '⌂', 'Home', ''], ['#/explore', '⌕', 'Explore catalog', CATALOG.length.toLocaleString()], ['#/studio', '∿', 'Circuit Studio', ''], ['#/learn', '🎓', 'Learn', '12'], ['#/projects', '✦', 'Projects', '12'], ['#/tools', '⚙', 'Calculators', ''], ['#/about', 'ⓘ', 'About & agents', '']];
  const featured = ['arduino-uno', 'esp32-devkit', 'dht22', 'ne555', 'oled-ssd1306', 'sg90-servo', 'nodemcu-esp8266'].map((s) => bySlug.get(s)).filter(Boolean);
  let view;
  if (route.parts.length === 0) view = <Home />;
  else if (route.parts[0] === 'explore') view = <Explore key={'exp' + (route.params.cat || '')} initialCat={route.params.cat || ''} />;
  else if (route.parts[0] === 'c' && route.parts[1]) view = <Article key={route.parts[1]} slug={route.parts[1]} />;
  else if (route.parts[0] === 'studio') view = <Suspense fallback={<div className="view"><h2>Loading Circuit Studio…</h2></div>}><Studio key={'studio:' + (route.params.preset || route.params.add || route.params.s || 'def').slice(0, 40) + ':' + (route.params.tutor || '')} presetId={route.params.preset || ''} addSlug={route.params.add || ''} shareState={route.params.s || ''} tutor={route.params.tutor === '1'} concept={route.params.concept || ''} onToast={toast} /></Suspense>;
  else if (route.parts[0] === 'learn' || route.parts[0] === 'concepts' || route.parts[0] === 'quiz') view = <Suspense fallback={<div className="view"><h2>Loading lessons…</h2></div>}><Learn key={routeKey + ':' + (route.params.seed || '') + ':' + (route.params.concept || '')} parts={route.parts} params={route.params} /></Suspense>;
  else if (route.parts[0] === 'tools') view = <Tools />;
  else if (route.parts[0] === 'projects') view = <Projects />;
  else if (route.parts[0] === 'about') view = <About />;
  else view = <div className="view"><h2>Page not found</h2><p className="muted">“{routeKey}” doesn’t exist in the encyclopedia.</p><a className="btn" href={BASE_NOSLASH + '/explore'}>Browse the catalog</a></div>;

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); if (mainRef.current) mainRef.current.focus(); }}>Skip to content</a>
      <div id="app">
        <header className="titlebar" role="banner">
          <div className="traffic" aria-label="Window controls">
            <button className="tl tl-r" aria-label="Close (Schemarick demo)" onClick={() => toast('This is a web app — your real tabs are safe. ⌘W closes for real.')}><span>×</span></button>
            <button className="tl tl-y" aria-label="Toggle sidebar" onClick={() => setSidebarOpen((o) => !o)}><span>−</span></button>
            <button className="tl tl-g" aria-label="Zoom fullscreen" onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }}><span>+</span></button>
          </div>
          <button className="icon-btn" aria-label="Toggle sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((o) => !o)}>☰</button>
          <div className="window-title"><b>Schemarick</b> · Electronics, explained &amp; simulated</div>
          <button className="tb-search" id="open-palette" aria-haspopup="dialog" aria-label="Search components" onClick={openPalette}>
            <span aria-hidden="true">⌕</span><span className="tb-search-text" style={{ flex: 1, textAlign: 'left' }}>Search {CATALOG.length.toLocaleString()} components…</span><kbd>{(navigator.platform && navigator.platform.indexOf('Mac') !== -1) ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <button className="icon-btn" aria-label="Toggle light or dark appearance" title="Appearance" onClick={() => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); toast('Appearance: ' + t); }}>◐</button>
          <a className="btn btn-primary btn-sm" href={BASE_NOSLASH + '/studio'} style={{ textDecoration: 'none' }}>▶ Open Studio</a>
        </header>
        <div className="shell">
          <aside className={'sidebar' + (sidebarOpen ? ' open' : ' closed')} id="sidebar" aria-label="Primary">
            <div className="sidebar-scroll">
              <div className="brand"><div className="brand-mark" aria-hidden="true">∿</div><div><div className="brand-title">Schemarick</div><small>Wikipedia × Wokwi</small></div></div>
              <nav aria-label="Main navigation">
                {navMain.map(([href, ic, label, cnt]) => {
                  const active = href.slice(1) === (routeKey || '/');
                  return <button key={href} className={'nav-item' + (active ? ' active' : '')} aria-current={active ? 'page' : undefined} onClick={() => { go(href); if (window.innerWidth <= 760) setSidebarOpen(false); }}><span className="ic">{ic}</span>{label}{cnt ? <span className="cnt">{cnt}</span> : null}</button>;
                })}
              </nav>
              <div className="nav-sec">Catalog</div>
              <nav aria-label="Component categories">
                {D.CATEGORIES.map((cat) => { const ic = catIcon(cat); const activeCat = route.parts[0] === 'explore' && route.params.cat === cat; return <button key={cat} className={'nav-item' + (activeCat ? ' active' : '')} aria-current={activeCat ? 'true' : undefined} onClick={() => { go('#/explore?cat=' + encodeURIComponent(cat)); if (window.innerWidth <= 760) setSidebarOpen(false); }}><span className="ic" style={{ color: ic[1] }}>{ic[0]}</span>{cat}<span className="cnt">{(COUNTS[cat] || 0).toLocaleString()}</span></button>; })}
              </nav>
              <div className="nav-sec">Featured articles</div>
              <nav aria-label="Featured components">
                {featured.map((c) => { const ic = catIcon(c.cat); return <button key={c.slug} className="nav-item" onClick={() => { go('#/c/' + c.slug); if (window.innerWidth <= 760) setSidebarOpen(false); }}><span className="ic" style={{ color: ic[1] }}>{ic[0]}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span></button>; })}
              </nav>
            </div>
            <div className="side-foot">{CATALOG.length.toLocaleString()} parts · {D.CORE.length} deep articles<br />Datasheets link to official PDFs</div>
          </aside>
          <main id="main" tabIndex={-1} ref={mainRef}><div id="view"><ErrorBoundary key={routeKey}>{view}</ErrorBoundary></div></main>
        </div>
      </div>
      {palOpen && (
        <div className="palette-back open" role="dialog" aria-modal="true" aria-label="Search components" onClick={(e) => { if (e.target === e.currentTarget) closePalette(); }}>
          <div className="palette">
            <input ref={palInputRef} type="text" placeholder="Search components, pins, boards…  (e.g. dht22, servo, 4k7)" autoComplete="off" aria-label="Search components"
              role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={palResults.length ? 'pal-opt-' + palIdx : undefined}
              value={palQ} onChange={(e) => { setPalQ(e.target.value); setPalIdx(0); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { setPalIdx((i) => Math.min(palResults.length - 1, i + 1)); e.preventDefault(); }
                else if (e.key === 'ArrowUp') { setPalIdx((i) => Math.max(0, i - 1)); e.preventDefault(); }
                else if (e.key === 'Enter') openPalResult(palIdx, e.metaKey || e.ctrlKey);
                else if (e.key === 'Escape') closePalette();
              }} />
            <div className="pal-results" id="pal-list" role="listbox" aria-label="Search results">
              {palResults.length ? palResults.map((c, i) => { const ic = catIcon(c.cat); return (
                <button key={c.slug} id={'pal-opt-' + i} className={'pal-row' + (i === palIdx ? ' active' : '')} role="option" aria-selected={i === palIdx}
                  onMouseEnter={() => setPalIdx(i)} onClick={() => openPalResult(i, false)}>
                  <span style={{ color: ic[1] }}>{ic[0]}</span><span>{hlNodes(c.name, palQ)}</span><span className="sub">{c.cat}{c.core ? ' · ★ article' : ''}</span>
                </button>); }) : <div style={{ padding: 18 }} className="muted">No results for “{palQ}”.</div>}
            </div>
            <div className="pal-foot"><span><kbd>↑↓</kbd> navigate</span><span><kbd>↵</kbd> article</span><span><kbd>⌘↵</kbd> open in Studio</span><span><kbd>esc</kbd> close</span></div>
          </div>
        </div>
      )}
      <div className={'toast' + (toastMsg ? ' show' : '')} role="status" aria-live="polite">{toastMsg}</div>
    </>
  );
}
