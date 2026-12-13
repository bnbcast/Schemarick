/* Photorealistic procedural top-down SVG hardware renderer for all 81 CORE components
   and all 13,000+ generated catalog permutations. Shared across PinoutPoster, Infobox,
   MiniSim, and Circuit Studio. */

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getLogic() {
  return (typeof window !== 'undefined' && window.SchemarickLogic) || (typeof globalThis !== 'undefined' && globalThis.SchemarickLogic) || null;
}

export const HARDWARE_DEFS =
  '<linearGradient id="hw-pcb-teal" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0B9EA4"/><stop offset="48%" stop-color="#008187"/><stop offset="100%" stop-color="#005E64"/></linearGradient>' +
  '<linearGradient id="hw-pcb-green" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#199B4E"/><stop offset="52%" stop-color="#0C7B3B"/><stop offset="100%" stop-color="#08592A"/></linearGradient>' +
  '<linearGradient id="hw-pcb-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1F65C7"/><stop offset="52%" stop-color="#154BA0"/><stop offset="100%" stop-color="#0E3473"/></linearGradient>' +
  '<linearGradient id="hw-pcb-navy" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#223456"/><stop offset="52%" stop-color="#15233E"/><stop offset="100%" stop-color="#0D1628"/></linearGradient>' +
  '<linearGradient id="hw-pcb-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#C82A2E"/><stop offset="52%" stop-color="#A11C21"/><stop offset="100%" stop-color="#761216"/></linearGradient>' +
  '<linearGradient id="hw-pcb-purple" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6B3FA0"/><stop offset="52%" stop-color="#4D297A"/><stop offset="100%" stop-color="#351A57"/></linearGradient>' +
  '<linearGradient id="hw-pcb-black" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#292D36"/><stop offset="50%" stop-color="#1A1D23"/><stop offset="100%" stop-color="#101217"/></linearGradient>' +
  '<linearGradient id="hw-ic" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#333741"/><stop offset="35%" stop-color="#1E2026"/><stop offset="100%" stop-color="#111216"/></linearGradient>' +
  '<linearGradient id="hw-metal-h" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F7F9FC"/><stop offset="30%" stop-color="#D7DCE4"/><stop offset="68%" stop-color="#A6AEBC"/><stop offset="100%" stop-color="#757D8C"/></linearGradient>' +
  '<linearGradient id="hw-metal-v" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#9BA3B2"/><stop offset="28%" stop-color="#F1F4F8"/><stop offset="65%" stop-color="#C8CFD9"/><stop offset="100%" stop-color="#7B8392"/></linearGradient>' +
  '<linearGradient id="hw-rf-can" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E5E9F0"/><stop offset="35%" stop-color="#C6CDD8"/><stop offset="72%" stop-color="#9EA7B5"/><stop offset="100%" stop-color="#7A8291"/></linearGradient>' +
  '<linearGradient id="hw-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F9DF7B"/><stop offset="45%" stop-color="#DDA936"/><stop offset="100%" stop-color="#A87616"/></linearGradient>' +
  '<linearGradient id="hw-copper" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#E59A54"/><stop offset="50%" stop-color="#B86B29"/><stop offset="100%" stop-color="#7D4214"/></linearGradient>' +
  '<linearGradient id="hw-res-tan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F0D9A3"/><stop offset="38%" stop-color="#D7B572"/><stop offset="78%" stop-color="#B28C49"/><stop offset="100%" stop-color="#87662F"/></linearGradient>' +
  '<linearGradient id="hw-res-blue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8BC4ED"/><stop offset="40%" stop-color="#569BD0"/><stop offset="80%" stop-color="#3975A6"/><stop offset="100%" stop-color="#25547A"/></linearGradient>' +
  '<linearGradient id="hw-servo-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3C84E8"/><stop offset="52%" stop-color="#2462BE"/><stop offset="100%" stop-color="#174285"/></linearGradient>' +
  '<linearGradient id="hw-lcd" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#A9D446"/><stop offset="55%" stop-color="#8EBA31"/><stop offset="100%" stop-color="#729B21"/></linearGradient>' +
  '<linearGradient id="hw-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity=".18"/><stop offset="45%" stop-color="#ffffff" stop-opacity="0"/><stop offset="100%" stop-color="#000000" stop-opacity=".22"/></linearGradient>' +
  '<radialGradient id="hw-can-top"><stop offset="0%" stop-color="#F6F8FB"/><stop offset="68%" stop-color="#C8CFD9"/><stop offset="100%" stop-color="#7C8492"/></radialGradient>' +
  '<radialGradient id="hw-fresnel" cx="42%" cy="38%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="58%" stop-color="#EFEAD8"/><stop offset="100%" stop-color="#CFC6AE"/></radialGradient>' +
  '<radialGradient id="hw-ceramic" cx="38%" cy="32%"><stop offset="0%" stop-color="#F2C88B"/><stop offset="60%" stop-color="#D99C52"/><stop offset="100%" stop-color="#A66E2D"/></radialGradient>' +
  '<pattern id="hw-mesh" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.2" fill="#232831" opacity=".78"/></pattern>' +
  '<filter id="hw-shadow" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-opacity=".35"/></filter>';

/* ---------- Tiny reusable photorealistic board primitives ---------- */
const hole = (x, y, r = 5.5) =>
  `<circle cx="${x}" cy="${y}" r="${r + 2.6}" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.6"/>` +
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#14171D" stroke="#3E444F" stroke-width="0.6"/>`;

const smd = (x, y, w, h, body = '#1C1F26', vert = false) => vert
  ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.8" fill="url(#hw-metal-h)"/>` +
    `<rect x="${x}" y="${y + h * 0.22}" width="${w}" height="${h * 0.56}" fill="${body}"/>`
  : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.8" fill="url(#hw-metal-v)"/>` +
    `<rect x="${x + w * 0.22}" y="${y}" width="${w * 0.56}" height="${h}" fill="${body}"/>`;

const smdLed = (x, y, col, on = false, lbl = '') =>
  `<rect x="${x - 3.5}" y="${y - 2.2}" width="7" height="4.4" rx="0.8" fill="url(#hw-metal-v)"/>` +
  `<rect x="${x - 2}" y="${y - 1.8}" width="4" height="3.6" rx="0.6" fill="${on ? col : '#C8CED6'}" opacity="${on ? 1 : 0.85}"/>` +
  (on ? `<circle cx="${x}" cy="${y}" r="6.5" fill="${col}" opacity="0.38"/>` : '') +
  (lbl ? `<text x="${x + 6}" y="${y + 2}" fill="#E6ECF2" font-size="5.5" font-family="monospace" opacity=".85">${lbl}</text>` : '');

const tact = (x, y, w = 14, h = 14, cap = '#1B1E24', lbl = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#hw-metal-h)" stroke="#5F6775" stroke-width="0.7"/>` +
  `<circle cx="${x + 2.4}" cy="${y + 2.4}" r="1.1" fill="#323740"/><circle cx="${x + w - 2.4}" cy="${y + 2.4}" r="1.1" fill="#323740"/>` +
  `<circle cx="${x + 2.4}" cy="${y + h - 2.4}" r="1.1" fill="#323740"/><circle cx="${x + w - 2.4}" cy="${y + h - 2.4}" r="1.1" fill="#323740"/>` +
  `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.3}" fill="${cap}" stroke="rgba(0,0,0,.45)" stroke-width="0.7"/>` +
  (lbl ? `<text x="${x + w / 2}" y="${y - 2.5}" text-anchor="middle" fill="#E6ECF2" font-size="6" font-family="monospace" font-weight="700">${lbl}</text>` : '');

const usb = (x, y, w, h, kind = 'micro') => {
  if (kind === 'usb-b') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.9"/>` +
      `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="1.5" fill="#B6BDC8" stroke="#7A8291" stroke-width="0.6"/>` +
      `<line x1="${x + 6}" y1="${y + h * 0.32}" x2="${x + w - 6}" y2="${y + h * 0.32}" stroke="#68707E" stroke-width="1"/>` +
      `<line x1="${x + 6}" y1="${y + h * 0.68}" x2="${x + w - 6}" y2="${y + h * 0.68}" stroke="#68707E" stroke-width="1"/>`;
  }
  if (kind === 'usb-c') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) * 0.25}" fill="url(#hw-metal-v)" stroke="#5B6270" stroke-width="0.9"/>` +
      `<rect x="${x + 3}" y="${y + h * 0.3}" width="${w - 6}" height="${h * 0.4}" rx="2" fill="#8E96A4" opacity=".55"/>` +
      `<line x1="${x + 4}" y1="${y + h * 0.5}" x2="${x + w - 4}" y2="${y + h * 0.5}" stroke="#444A54" stroke-width="1.1"/>`;
  }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#hw-metal-v)" stroke="#5B6270" stroke-width="0.8"/>` +
    `<rect x="${x + w * 0.2}" y="${y + h * 0.25}" width="${w * 0.22}" height="${h * 0.35}" rx="0.8" fill="#5A616E"/>` +
    `<rect x="${x + w * 0.58}" y="${y + h * 0.25}" width="${w * 0.22}" height="${h * 0.35}" rx="0.8" fill="#5A616E"/>`;
};

const hdr = (x, y, count, pitch, vert = true, kind = 'female') => {
  let out = '';
  const thick = kind === 'cast' ? 8 : 9;
  const len = count * pitch;
  if (kind === 'female') {
    out += vert
      ? `<rect x="${x}" y="${y}" width="${thick}" height="${len}" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>`
      : `<rect x="${x}" y="${y}" width="${len}" height="${thick}" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>`;
  }
  for (let i = 0; i < count; i++) {
    const px = vert ? x + thick / 2 : x + (i + 0.5) * pitch;
    const py = vert ? y + (i + 0.5) * pitch : y + thick / 2;
    if (kind === 'female') {
      out += `<rect x="${px - 2.2}" y="${py - 2.2}" width="4.4" height="4.4" rx="0.5" fill="#06070A" stroke="#4D535E" stroke-width="0.4"/>`;
    } else if (kind === 'cast') {
      out += `<circle cx="${px}" cy="${py}" r="3.4" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.45"/>` +
        `<circle cx="${px}" cy="${py}" r="1.6" fill="#171A20"/>`;
    } else {
      out += `<rect x="${px - 3.3}" y="${py - 3.3}" width="6.6" height="6.6" rx="0.8" fill="#1A1D24" stroke="#323742" stroke-width="0.4"/>` +
        `<rect x="${px - 1.5}" y="${py - 1.5}" width="3" height="3" fill="url(#hw-gold)"/>`;
    }
  }
  return out;
};

const xtal = (x, y, w = 22, h = 9, lbl = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.7"/>` +
  `<rect x="${x + 2}" y="${y + 1.5}" width="${w - 4}" height="${h - 3}" rx="${(h - 3) / 2}" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="0.5"/>` +
  (lbl ? `<text x="${x + w / 2}" y="${y + h * 0.72}" text-anchor="middle" fill="#3B414C" font-size="${Math.min(5.5, h * 0.6)}" font-family="monospace" font-weight="700">${esc(lbl)}</text>` : '');

const screwBlock = (x, y, count, vert = true, col = '#1F8A4C') => {
  const step = 16;
  const w = vert ? 22 : count * step + 4;
  const h = vert ? count * step + 4 : 22;
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${col}" stroke="rgba(0,0,0,.4)" stroke-width="0.8"/>`;
  for (let i = 0; i < count; i++) {
    const cx = vert ? x + 11 : x + 2 + (i + 0.5) * step;
    const cy = vert ? y + 2 + (i + 0.5) * step : y + 11;
    out += `<circle cx="${cx}" cy="${cy}" r="5.2" fill="url(#hw-can-top)" stroke="#4C5460" stroke-width="0.7"/>` +
      `<line x1="${cx - 3.6}" y1="${cy - 1.8}" x2="${cx + 3.6}" y2="${cy + 1.8}" stroke="#39404A" stroke-width="1.3"/>`;
  }
  return out;
};

const icChip = (x, y, w, h, label, sub = '', sidePins = 4, style = 'dip') => {
  let pins = '';
  const leadW = style === 'qfn' ? 3 : style === 'soic' ? 7 : 9;
  const leadH = style === 'qfn' ? 2.4 : Math.max(2.6, Math.min(5, (h - 10) / Math.max(1, sidePins) * 0.45));
  if (sidePins > 0) {
    for (let i = 0; i < sidePins; i++) {
      const py = y + 6 + (i + 0.5) * (h - 12) / sidePins;
      pins += `<rect x="${x - leadW}" y="${py - leadH / 2}" width="${leadW}" height="${leadH}" rx="0.6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.4"/>` +
        `<rect x="${x + w}" y="${py - leadH / 2}" width="${leadW}" height="${leadH}" rx="0.6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.4"/>`;
    }
  }
  if (style === 'qfp' && sidePins > 0) {
    for (let i = 0; i < sidePins; i++) {
      const px = x + 6 + (i + 0.5) * (w - 12) / sidePins;
      pins += `<rect x="${px - leadH / 2}" y="${y - leadW}" width="${leadH}" height="${leadW}" rx="0.5" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.4"/>` +
        `<rect x="${px - leadH / 2}" y="${y + h}" width="${leadH}" height="${leadW}" rx="0.5" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.4"/>`;
    }
  }
  const notch = style === 'dip'
    ? `<path d="M${x + w / 2 - 7} ${y} a7 5.5 0 0 0 14 0" fill="#101216" stroke="#4D535E" stroke-width="0.7"/>`
    : '';
  const fs = Math.max(6, Math.min(11, w / Math.max(4, String(label).length) * 1.45));
  return pins +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${style === 'dip' ? 3 : 2}" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="0.9"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="1.5" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="0.6"/>` +
    notch +
    `<circle cx="${x + 7}" cy="${y + 8}" r="2.2" fill="#4E5563" stroke="#181A20" stroke-width="0.6"/>` +
    `<text x="${x + w / 2}" y="${y + h / 2 + (sub ? -1 : 3)}" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="${fs.toFixed(1)}" font-weight="700" letter-spacing="0.4">${esc(label)}</text>` +
    (sub ? `<text x="${x + w / 2}" y="${y + h / 2 + 10}" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="${Math.max(5.5, fs * 0.72).toFixed(1)}">${esc(sub)}</text>` : '');
};

const pcbBoard = (w, h, gradId, rx = 8, traces = '') =>
  `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="url(#${gradId})" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>` +
  `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${Math.max(2, rx - 1.5)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
  traces +
  `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="url(#hw-sheen)" pointer-events="none"/>`;

const eiaSmdCode = (ohms, is1Pct = false) => {
  if (!ohms || ohms <= 0) return '000';
  if (ohms < 10) return String(Number(ohms.toFixed(2))).replace('.', 'R');
  if (is1Pct) {
    const exp = Math.floor(Math.log10(ohms)) - 2;
    const mant = Math.round(ohms / Math.pow(10, exp));
    if (exp >= 0 && mant >= 100 && mant <= 999) return `${mant}${exp}`;
  }
  const exp = Math.floor(Math.log10(ohms)) - 1;
  const mant = Math.round(ohms / Math.pow(10, exp));
  if (exp < 0) return `${mant}R0`;
  return `${String(mant).padStart(2, '0')}${exp}`;
};

const specVal = (c, key) => {
  const row = (c && c.specs || []).find((s) => String(s[0]).toLowerCase().includes(key));
  return row ? String(row[1]) : '';
};

const CAP_COLOR_HEX = {
  black: '#23262D', red: '#D9342B', blue: '#1F6ED4', green: '#29A84C', yellow: '#E6B81A', white: '#E8ECF2'
};

export function pcbFillOf(c) {
  const s = (c && c.slug) || '';
  if (/arduino-uno|arduino-nano|mega-2560|leonardo/.test(s)) return '#008187';
  if (/pi-pico|pico-w|pico-2|teensy|rp2040-zero/.test(s)) return '#0C7B3B';
  if (/esp32|nodemcu|xiao|feather|metro|microbit|soil-capacitive|vl53l0x-dark|oled|ds3231|rain/.test(s)) return '#1A1D23';
  if (/l298n|pir-hc-sr501|sim800l|ft232r|tb6612fng|redboard|max30102|sparkfun/.test(s)) return '#A11C21';
  if (/vl53l0x|ina219|tcs34725|ccs811|guva|bme680|sht31|max3010/.test(s)) return '#4D297A';
  if (/stm32|hc-sr04|bme280|mpu6050|relay|tp4056|rfid|gps|w5500|sd-card|pca9685|tm1637|hc-05|dht11|sw-420|adxl345|wemos/.test(s)) return '#154BA0';
  if (/dht22|breadboard/.test(s)) return '#EDE8DA';
  return '#1F232B';
}

/* ---------- Master Hardware Renderer (draws inside native viewBox [0,0,W,H]) ---------- */
function buildHardwareCanvas(c, live = {}) {
  const L = getLogic();
  const slug = String((c && c.slug) || '');
  const fam = String((c && c.familySlug) || '');
  const name = String((c && c.name) || slug);
  const beh = (c && c.sim && c.sim.behavior) || '';
  const p = Object.assign({}, (c && c.sim && c.sim.params) || {}, (c && c.params) || {}, live.params || {});
  const st = live.state || {};
  const pkg = String(p.pkg || specVal(c, 'package') || specVal(c, 'body') || specVal(c, 'case') || specVal(c, 'form') || '');
  const running = Boolean(live.running);
  const inStudio = Boolean(live.studio);

  /* ================= 1. MICROCONTROLLERS & DEV BOARDS ================= */
  if (slug === 'arduino-uno' || /^board-(arduino-uno|sparkfun-redboard|adafruit-metro|arduino-leonardo|arduino-mega)/.test(slug)) {
    const isR4 = /r4/.test(slug), isRed = /redboard/.test(slug), isBlack = /metro/.test(slug), isMega = /mega/.test(slug), isLeo = /leonardo/.test(slug);
    const W = 200, H = isMega ? 290 : 250;
    const grad = isRed ? 'hw-pcb-red' : isBlack ? 'hw-pcb-black' : 'hw-pcb-teal';
    const traces = `<g stroke="#ffffff" stroke-opacity=".09" stroke-width="1.2" fill="none">` +
      `<path d="M52 54 V120 H88 M64 54 V105 H108 M142 62 V190 M152 72 V186 M30 140 H86 M30 158 H86"/>` +
      `<path d="M100 180 L132 180 L144 192 M100 198 L132 198 L144 210"/></g>`;
    const title = isR4 ? 'UNO R4' : isRed ? 'RedBoard' : isBlack ? 'METRO M4' : isMega ? 'MEGA 2560' : isLeo ? 'LEONARDO' : 'UNO R3';
    const sub = isR4 ? 'WiFi · RA4M1' : isMega ? 'ATmega2560' : isLeo ? 'ATmega32U4' : 'MADE IN ITALY';
    // Official Arduino Uno R3 iconic beveled bottom-right / side cutout silhouette
    const boardShape = isMega
      ? pcbBoard(W, H, grad, 7, traces)
      : `<path d="M6 0 H194 Q200 0 200 6 V218 L188 232 V244 Q188 250 182 250 H6 Q0 250 0 244 V6 Q0 0 6 0 Z" fill="url(#${grad})" stroke="rgba(255,255,255,.24)" stroke-width="1.2"/>` +
        `<path d="M8 2 H192 Q198 2 198 8 V217 L186 231 V242 Q186 248 180 248 H8 Q2 248 2 242 V8 Q2 2 8 2 Z" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
        traces +
        `<path d="M6 0 H194 Q200 0 200 6 V218 L188 232 V244 Q188 250 182 250 H6 Q0 250 0 244 V6 Q0 0 6 0 Z" fill="url(#hw-sheen)" pointer-events="none"/>`;
    let s = boardShape;
    // Top USB-B metal housing + DC barrel jack (exact Uno R3 left/top entry)
    s += usb(24, -4, 34, 42, isR4 || isBlack ? 'usb-c' : 'usb-b');
    s += `<rect x="132" y="-3" width="32" height="40" rx="2.5" fill="#17191E" stroke="#3B414D" stroke-width="0.9"/>` +
      `<rect x="138" y="4" width="20" height="24" rx="2" fill="#252932"/><circle cx="148" cy="14" r="5" fill="#0B0D11" stroke="#6B7380" stroke-width="0.8"/>`;
    // Gold 501K PTC polyfuse beside USB + D1 reverse-polarity diode + NCP1117 regulator + two 47uF aluminum electrolytic caps
    s += `<rect x="64" y="8" width="16" height="10" rx="1.5" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.6"/>` +
      `<text x="72" y="15.2" text-anchor="middle" fill="#3B2906" font-family="monospace" font-size="4.8" font-weight="800">501K</text>`;
    s += `<rect x="92" y="14" width="22" height="16" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      `<rect x="97" y="9" width="12" height="6" fill="url(#hw-metal-h)"/>` +
      smd(118, 22, 10, 5.5, '#1A1D24');
    s += `<circle cx="114" cy="48" r="10.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/><path d="M106 41 A10 10 0 0 1 122 41 Z" fill="#232730"/>` +
      `<circle cx="136" cy="54" r="10.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/><path d="M128 47 A10 10 0 0 1 144 47 Z" fill="#232730"/>`;
    // Tactile Reset button + ATmega16U2 + 16U2 2x3 ICSP header + 16MHz crystal
    s += tact(15, 48, 16, 16, '#E03E32', 'RST');
    s += icChip(46, 54, 18, 18, '16U2', '', 4, 'qfp');
    s += xtal(72, 46, 22, 9, '16.0');
    s += `<rect x="70" y="24" width="18" height="14" rx="1.2" fill="#17191E" stroke="#3E444F"/>`;
    for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++)
      s += `<circle cx="${74 + col * 5}" cy="${28 + r * 5.5}" r="1.5" fill="url(#hw-gold)"/>`;
    // Left & Right iconic black female header banks + white silkscreen dividers
    s += hdr(4, 72, 8, 11, true, 'female'); // POWER
    s += hdr(4, 168, 6, 11, true, 'female'); // ANALOG
    s += hdr(W - 13, 46, 10, 11, true, 'female'); // D8..AREF
    s += hdr(W - 13, 164, 8, 11, true, 'female'); // D0..D7 (asymmetric Uno R3 gap!)
    if (!inStudio) {
      s += `<text x="17" y="114" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".78" transform="rotate(-90 17 114)">POWER</text>` +
        `<text x="17" y="200" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".78" transform="rotate(-90 17 200)">ANALOG IN</text>` +
        `<text x="${W - 17}" y="138" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".78" transform="rotate(90 ${W - 17} 138)">DIGITAL (PWM~)</text>`;
    }
    if (isMega) s += hdr(24, H - 14, 14, 10.5, false, 'female');
    // Main MCU or R4 LED matrix
    if (isR4) {
      s += `<rect x="44" y="88" width="96" height="62" rx="4" fill="#17191E" stroke="#3F4552"/>`;
      for (let r = 0; r < 6; r++) for (let col = 0; col < 10; col++) {
        const lit = (r === 2 || r === 3) && (col >= 2 && col <= 7);
        s += `<circle cx="${52 + col * 8.8}" cy="${96 + r * 9}" r="2.2" fill="${lit ? '#FF453A' : '#352224'}"/>`;
      }
      s += `<rect x="64" y="162" width="56" height="44" rx="3" fill="url(#hw-rf-can)" stroke="#6E7785"/><text x="92" y="187" text-anchor="middle" fill="#242933" font-family="monospace" font-size="7.5" font-weight="700">ESP32-S3</text>`;
    } else if (isMega || isLeo || isBlack) {
      s += icChip(66, 102, 54, 54, isMega ? 'ATMEGA2560' : isBlack ? 'SAMD51' : '32U4', '16AU', 8, 'qfp');
    } else {
      // Classic DIP-28 socket + ATMEGA328P-PU + ceramic 16MHz resonator beside it
      s += `<rect x="74" y="90" width="44" height="122" rx="3" fill="#121419" stroke="#3E444F" stroke-width="0.9"/>`;
      s += icChip(78, 95, 36, 112, 'ATMEGA', '328P-PU', 14, 'dip');
      s += `<rect x="52" y="138" width="12" height="18" rx="2" fill="#D9A441" stroke="#7A5A10" stroke-width="0.6"/>`;
    }
    // Status LEDs (ON, L, TX, RX)
    s += smdLed(156, 86, '#30D158', true, 'ON');
    s += smdLed(156, 100, '#FF9F0A', running || st.led13, 'L');
    s += smdLed(156, 114, '#FFD60A', running, 'TX');
    s += smdLed(156, 128, '#FFD60A', false, 'RX');
    // Official Arduino infinity mark + white silkscreen branding
    s += `<path d="M132 162 c0-4 6-4 8 0 c2 4 8 4 8 0 c0-4-6-4-8 0 c-2 4-8 4-8 0" fill="none" stroke="#FFFFFF" stroke-width="1.7" opacity=".88"/>` +
      `<text x="140" y="176" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6.8" font-weight="800" letter-spacing="0.6" opacity=".92">ARDUINO</text>`;
    // 2x3 ATmega328P ICSP header at bottom
    s += `<rect x="86" y="${H - 28}" width="26" height="18" rx="1.5" fill="#17191E" stroke="#3E444F"/>`;
    for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++)
      s += `<circle cx="${91 + col * 8}" cy="${H - 23 + r * 8}" r="2.2" fill="url(#hw-gold)"/>`;
    // Gold mounting holes & crisp silkscreen
    s += hole(22, 232, 4.5) + hole(172, 232, 4.5) + hole(172, 26, 4.5);
    s += `<text x="52" y="229" fill="#FFFFFF" font-family="sans-serif" font-size="10.5" font-weight="800" letter-spacing="0.7" opacity=".94">${title}</text>` +
      `<text x="52" y="240" fill="#D4F2F4" font-family="monospace" font-size="5.6" letter-spacing="0.8" opacity=".84">${sub}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'esp32-devkit' || /^board-(esp32|seeed-xiao-esp|feather-esp32|esp8266-01)/.test(slug)) {
    const isS3 = /s3/.test(slug), isMini = /supermini|xiao/.test(slug), is01 = /esp8266-01/.test(slug);
    const W = 180, H = isMini ? 220 : 300;
    const traces = `<g stroke="#394150" stroke-width="1" fill="none" opacity=".6"><path d="M40 120 V220 M52 120 V236 M128 120 V236 M140 120 V220 M66 170 H114"/></g>`;
    let s = pcbBoard(W, H, is01 ? 'hw-pcb-navy' : 'hw-pcb-black', 7, traces);
    // Authentic gold PCB meander Wi-Fi antenna at top
    s += `<rect x="34" y="6" width="${W - 68}" height="32" rx="3" fill="#121419" stroke="#2D323D" stroke-width="0.7"/>` +
      `<path d="M44 33 V12 H55 V29 H66 V12 H77 V29 H88 V12 H99 V29 H110 V12 H121 V29 H132 V12 H138" fill="none" stroke="url(#hw-gold)" stroke-width="3.2" stroke-linecap="square" stroke-linejoin="miter"/>`;
    // Brushed steel ESP-WROOM-32 RF shield
    const shW = 104, shH = isMini ? 76 : 94;
    s += `<rect x="${(W - shW) / 2}" y="40" width="${shW}" height="${shH}" rx="4" fill="url(#hw-rf-can)" stroke="#68707E" stroke-width="1"/>` +
      `<rect x="${(W - shW) / 2 + 3}" y="43" width="${shW - 6}" height="${shH - 6}" rx="2.5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="0.6"/>` +
      `<text x="${W / 2}" y="68" text-anchor="middle" fill="#2A303B" font-family="sans-serif" font-size="8.5" font-weight="800" letter-spacing="1">ESPRESSIF</text>` +
      `<text x="${W / 2}" y="86" text-anchor="middle" fill="#181C24" font-family="monospace" font-size="9.5" font-weight="800">${isS3 ? 'ESP32-S3' : isMini ? 'ESP32-C3' : 'ESP-WROOM-32'}</text>` +
      `<text x="${W / 2}" y="100" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6">Wi-Fi + BLE · 240MHz</text>` +
      `<text x="${W / 2}" y="114" text-anchor="middle" fill="#525B6B" font-family="monospace" font-size="5.5">FCC ID: 2AC7Z</text>`;
    // Dual 15-pin gold header strips
    const pinN = isMini ? 9 : 15;
    const pitch = isMini ? 16 : 15.5;
    s += hdr(6, 46, pinN, pitch, true, 'male');
    s += hdr(W - 15, 46, pinN, pitch, true, 'male');
    // CP2102 USB-UART + AMS1117 3.3V regulator + SS14 Schottky diode + dual S8050 auto-reset transistors
    if (!isMini) {
      s += icChip(48, 160, 26, 26, 'CP2102', '', 6, 'qfn');
      s += `<rect x="106" y="160" width="26" height="18" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
        `<rect x="112" y="154" width="14" height="6" fill="url(#hw-metal-h)"/>` +
        `<text x="119" y="172" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="5.5">1117</text>`;
      // SS14 Schottky + S8050 auto-reset transistors + 10k pull-ups
      s += `<rect x="81" y="196" width="18" height="9" rx="1" fill="#181A20" stroke="#5A616E" stroke-width="0.6"/><text x="90" y="202.5" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="4.8">SS14</text>`;
      s += smd(82, 164, 12, 6, '#C88D48') + smd(82, 176, 12, 6, '#1E2128') + smd(56, 200, 12, 6, '#1B1E24') + smd(110, 200, 12, 6, '#1B1E24');
      s += `<rect x="58" y="218" width="64" height="14" rx="2" fill="none" stroke="#3F4654" stroke-width="0.6"/>` +
        `<text x="${W / 2}" y="227.5" text-anchor="middle" fill="#DCE2EC" font-family="monospace" font-size="6.8" font-weight="700">ESP32 DEVKIT V1</text>`;
    }
    // Red PWR + Blue GPIO2 LEDs
    s += smdLed(64, H - 52, '#FF453A', true, 'PWR');
    s += smdLed(114, H - 52, '#0A84FF', running, 'IO2');
    // EN & BOOT tactile switches flanking bottom USB port
    s += tact(34, H - 36, 16, 18, '#1B1E24', 'EN');
    s += tact(W - 50, H - 36, 16, 18, '#1B1E24', 'BOOT');
    s += usb(W / 2 - 18, H - 24, 36, 26, isS3 || isMini ? 'usb-c' : 'micro');
    s += hole(22, 18, 3.8) + hole(W - 22, 18, 3.8) + hole(22, H - 18, 3.8) + hole(W - 22, H - 18, 3.8);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pi-pico' || /^board-(pico-w|pico-2|rp2040-zero|seeed-xiao-rp2040)/.test(slug)) {
    const isW = /pico-w/.test(slug), isP2 = /pico-2/.test(slug);
    const W = 154, H = 266;
    const traces = `<g stroke="#5EE28B" stroke-opacity=".16" stroke-width="1" fill="none"><path d="M22 60 H54 L66 78 M132 60 H100 L88 78 M22 150 H52 L66 132 M132 150 H102 L88 132"/></g>`;
    let s = pcbBoard(W, H, 'hw-pcb-green', 6, traces);
    // 20 gold castellated edge pads per side
    s += hdr(0, 18, 20, 11.4, true, 'cast');
    s += hdr(W - 8, 18, 20, 11.4, true, 'cast');
    // Top Micro-USB
    s += usb(W / 2 - 19, -3, 38, 25, /zero|xiao/.test(slug) ? 'usb-c' : 'micro');
    // Green GP25 LED + White BOOTSEL button
    s += smdLed(38, 32, '#30D158', running, 'LED');
    s += tact(W / 2 - 11, 44, 22, 16, '#F2F5FA', 'BOOTSEL');
    // RT6150 SMPS + Shielded inductor + Winbond flash
    s += `<rect x="30" y="68" width="18" height="18" rx="2" fill="#2A2E38" stroke="#626A78" stroke-width="0.7"/><circle cx="39" cy="77" r="5" fill="#1C1F26"/>`;
    s += icChip(102, 70, 20, 16, 'W25Q', '', 4, 'soic');
    // Iconic 45°-rotated RP2040 / RP2350 QFN-56 in center!
    s += `<g transform="rotate(45 ${W / 2} 138)">` +
      icChip(W / 2 - 22, 116, 44, 44, isP2 ? 'RP2350' : 'RP2040', 'ARM M0+', 7, 'qfn') + `</g>`;
    s += xtal(W / 2 - 12, 178, 24, 9, '12M');
    // Pico W wireless RF shield + triangular PCB antenna OR bottom silkscreen + 3 SWD debug pads
    if (isW) {
      s += `<rect x="40" y="198" width="74" height="36" rx="3" fill="url(#hw-rf-can)" stroke="#6C7482"/><text x="${W / 2}" y="218" text-anchor="middle" fill="#242933" font-family="monospace" font-size="7" font-weight="700">CYW43439</text>` +
        `<polygon points="48,256 77,238 106,256" fill="none" stroke="url(#hw-gold)" stroke-width="2.4"/>`;
    } else {
      s += `<text x="${W / 2}" y="206" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9.5" font-weight="800" letter-spacing="0.4">${isP2 ? 'Raspberry Pi Pico 2' : 'Raspberry Pi Pico'}</text>` +
        `<text x="${W / 2}" y="218" text-anchor="middle" fill="#C9F5D8" font-family="monospace" font-size="6.5">264KB SRAM · PIO ×8</text>`;
      // 3 bottom SWD gold pads
      s += hdr(W / 2 - 18, H - 14, 3, 12, false, 'cast');
    }
    s += hole(24, 16, 3.6) + hole(W - 24, 16, 3.6) + hole(24, H - 16, 3.6) + hole(W - 24, H - 16, 3.6);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'arduino-nano') {
    const W = 136, H = 240;
    let s = pcbBoard(W, H, 'hw-pcb-teal', 6);
    s += usb(W / 2 - 18, -3, 36, 26, 'micro');
    s += hdr(5, 22, 15, 13.2, true, 'male') + hdr(W - 14, 22, 15, 13.2, true, 'male');
    s += smdLed(38, 36, '#FF9F0A', running, 'TX') + smdLed(38, 48, '#FF9F0A', false, 'RX');
    s += smdLed(92, 36, '#30D158', true, 'PWR') + smdLed(92, 48, '#FF453A', running, 'L');
    // 45°-rotated TQFP-32 ATmega328P
    s += `<g transform="rotate(45 ${W / 2} 108)">` + icChip(W / 2 - 20, 88, 40, 40, '328P', 'AU', 8, 'qfp') + `</g>`;
    s += tact(W / 2 - 10, 156, 20, 16, '#F2F5FA', 'RST');
    s += `<text x="${W / 2}" y="190" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9.5" font-weight="800">ARDUINO NANO</text>`;
    // 2x3 ICSP header at bottom
    s += `<rect x="${W / 2 - 15}" y="${H - 34}" width="30" height="20" rx="1.5" fill="#17191E" stroke="#3E444F"/>`;
    for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++)
      s += `<circle cx="${W / 2 - 8 + col * 8}" cy="${H - 28 + r * 8}" r="2.2" fill="url(#hw-gold)"/>`;
    s += hole(20, 12, 3.2) + hole(W - 20, 12, 3.2) + hole(20, H - 12, 3.2) + hole(W - 20, H - 12, 3.2);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'nodemcu-esp8266' || /^board-(nodemcu|wemos-d1)/.test(slug)) {
    const isD1 = /wemos-d1/.test(slug);
    const W = 172, H = isD1 ? 210 : 254;
    let s = pcbBoard(W, H, isD1 ? 'hw-pcb-blue' : 'hw-pcb-navy', 7);
    s += `<rect x="34" y="6" width="${W - 68}" height="28" rx="2.5" fill="#101522" stroke="#2B354B"/>` +
      `<path d="M44 29 V12 H58 V25 H72 V12 H86 V25 H100 V12 H114 V25 H128 V12" fill="none" stroke="url(#hw-gold)" stroke-width="3"/>`;
    s += `<rect x="38" y="36" width="96" height="72" rx="3.5" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<text x="${W / 2}" y="66" text-anchor="middle" fill="#1C212B" font-family="monospace" font-size="10" font-weight="800">ESP-12E</text>` +
      `<text x="${W / 2}" y="80" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6.5">ESP8266EX · Wi-Fi</text>`;
    s += hdr(6, 34, isD1 ? 8 : 15, isD1 ? 18 : 13.6, true, 'male') + hdr(W - 15, 34, isD1 ? 8 : 15, isD1 ? 18 : 13.6, true, 'male');
    s += icChip(48, 126, 40, 26, 'CH340G', '', 6, 'soic');
    s += `<rect x="104" y="128" width="24" height="18" rx="1.5" fill="url(#hw-ic)"/><text x="116" y="140" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="5.5">1117</text>`;
    s += `<text x="${W / 2}" y="176" text-anchor="middle" fill="#E8EEF7" font-family="sans-serif" font-size="9.5" font-weight="800">${isD1 ? 'WEMOS D1 MINI' : 'NodeMCU v3'}</text>`;
    s += tact(32, H - 38, 16, 16, '#1B1E24', 'RST') + tact(W - 48, H - 38, 16, 16, '#1B1E24', 'FLASH');
    s += usb(W / 2 - 18, H - 24, 36, 26, 'micro');
    s += hole(20, 16, 3.6) + hole(W - 20, 16, 3.6) + hole(20, H - 16, 3.6) + hole(W - 20, H - 16, 3.6);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'stm32-bluepill') {
    const W = 152, H = 250;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += usb(W / 2 - 18, -3, 36, 24, 'micro');
    s += hdr(5, 22, 20, 10.6, true, 'male') + hdr(W - 14, 22, 20, 10.6, true, 'male');
    s += smdLed(38, 34, '#FF453A', true, 'PWR') + smdLed(104, 34, '#30D158', running, 'PC13');
    // 45° rotated LQFP-48 STM32F103C8T6
    s += `<g transform="rotate(45 ${W / 2} 102)">` + icChip(W / 2 - 22, 80, 44, 44, 'STM32', 'F103C8', 10, 'qfp') + `</g>`;
    s += xtal(36, 144, 22, 9, '8M') + `<rect x="96" y="144" width="16" height="8" rx="4" fill="url(#hw-metal-h)"/>`;
    // Iconic dual yellow BOOT0 / BOOT1 jumper blocks!
    s += `<rect x="36" y="168" width="32" height="14" rx="2" fill="#E8B923" stroke="#8C6B08" stroke-width="0.8"/><text x="52" y="178" text-anchor="middle" fill="#2A2004" font-family="monospace" font-size="6.5" font-weight="800">BOOT0</text>`;
    s += `<rect x="84" y="168" width="32" height="14" rx="2" fill="#E8B923" stroke="#8C6B08" stroke-width="0.8"/><text x="100" y="178" text-anchor="middle" fill="#2A2004" font-family="monospace" font-size="6.5" font-weight="800">BOOT1</text>`;
    s += tact(W / 2 - 9, 194, 18, 14, '#F2F5FA', 'RST');
    s += hdr(W / 2 - 20, H - 14, 4, 10, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (/^board-bbc-microbit/.test(slug)) {
    const W = 210, H = 170;
    let s = pcbBoard(W, H, 'hw-pcb-black', 10);
    // 5x5 Red LED matrix
    for (let r = 0; r < 5; r++) for (let col = 0; col < 5; col++) {
      const lit = (r === 1 && (col === 1 || col === 3)) || (r === 3 && col >= 1 && col <= 3) || (r === 2 && (col === 0 || col === 4));
      s += `<rect x="${74 + col * 13}" y="${34 + r * 14}" width="6" height="8" rx="1.5" fill="${lit ? '#FF453A' : '#35262A'}"/>`;
    }
    s += tact(24, 62, 24, 24, '#1D2028', 'A') + tact(162, 62, 24, 24, '#1D2028', 'B');
    // Gold alligator edge connector fingers
    [0, 1, 2, '3V', 'GND'].forEach((lbl, i) => {
      const cx = 24 + i * 40.5;
      s += `<rect x="${cx - 12}" y="${H - 28}" width="24" height="28" rx="4" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.7"/>` +
        `<circle cx="${cx}" cy="${H - 12}" r="6" fill="#14171D"/>` +
        `<text x="${cx}" y="${H - 32}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="8" font-weight="800">${lbl}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (/^board-(teensy|wio-terminal)/.test(slug)) {
    const isWio = /wio/.test(slug);
    const W = isWio ? 200 : 140, H = isWio ? 150 : 220;
    if (isWio) {
      let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#ECEFF4" stroke="#9AA3B2" stroke-width="1.5"/>` +
        `<rect x="14" y="14" width="136" height="110" rx="5" fill="#0B111C" stroke="#2D3748" stroke-width="2"/>` +
        `<text x="82" y="64" text-anchor="middle" fill="#409CFF" font-family="monospace" font-size="12" font-weight="700">Wio Terminal</text>` +
        `<text x="82" y="84" text-anchor="middle" fill="#8CCBFF" font-family="monospace" font-size="9">2.4" LCD · ATSAMD51</text>` +
        `<circle cx="174" cy="108" r="14" fill="#1F6ED4" stroke="#114285" stroke-width="1.2"/><circle cx="174" cy="108" r="7" fill="#3B8BF5"/>`;
      return { w: W, h: H, svg: s };
    }
    let s = pcbBoard(W, H, 'hw-pcb-green', 5);
    s += usb(W / 2 - 18, -3, 36, 24, 'micro');
    s += hdr(4, 22, 14, 13.5, true, 'cast') + hdr(W - 12, 22, 14, 13.5, true, 'cast');
    s += icChip(W / 2 - 24, 62, 48, 48, 'IMXRT', '1062', 8, 'qfn');
    s += tact(W / 2 - 10, 152, 20, 16, '#F2F5FA', 'PGM');
    s += `<text x="${W / 2}" y="196" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9.5" font-weight="800">Teensy 4.0</text>`;
    return { w: W, h: H, svg: s };
  }

  /* ================= 2. SENSORS ================= */
  if (slug === 'dht22' || slug === 'dht11' || /sensor-module-(dht11|am2320)/.test(slug)) {
    const isBlue = slug === 'dht11' || /dht11/.test(slug);
    const W = 136, H = 170;
    const bodyGrad = isBlue ? 'hw-servo-blue' : '';
    const fill = isBlue ? `url(#${bodyGrad})` : '#F1EDE1';
    const slotCol = isBlue ? '#102F66' : '#4C483E';
    let s = `<path d="M52 16 Q68 0 84 16 L84 26 L52 26 Z" fill="${fill}" stroke="${isBlue ? '#15448F' : '#B5AE99'}" stroke-width="1.2"/>` +
      `<circle cx="68" cy="13" r="4.5" fill="#171A20"/>` +
      `<rect x="14" y="24" width="108" height="114" rx="8" fill="${fill}" stroke="${isBlue ? '#15448F' : '#B5AE99'}" stroke-width="1.4"/>` +
      `<rect x="14" y="24" width="108" height="114" rx="8" fill="url(#hw-sheen)"/>`;
    // Authentic perforated louver grid
    for (let r = 0; r < 4; r++) for (let col = 0; col < 5; col++) {
      s += `<rect x="${26 + col * 18}" y="${36 + r * 16}" width="12" height="10" rx="2" fill="${slotCol}" opacity=".85"/>`;
    }
    s += `<text x="68" y="124" text-anchor="middle" fill="${isBlue ? '#EAF3FF' : '#575247'}" font-family="monospace" font-size="12" font-weight="800">${isBlue ? 'DHT11' : /am2320/.test(slug) ? 'AM2320' : 'DHT22'}</text>`;
    // 4 tinned metal pins exiting bottom
    [32, 56, 80, 104].forEach((px) => {
      s += `<rect x="${px - 2.5}" y="138" width="5" height="28" rx="1" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.5"/>`;
    });
    if (live.showReadout && p.tempC != null) {
      s += `<rect x="20" y="106" width="96" height="22" rx="4" fill="#0F141B" opacity=".92"/><text x="68" y="121" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="11" font-weight="700">${(+p.tempC).toFixed(1)}°C ${Math.round(p.humidity || 0)}%</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bme280' || /sensor-module-(bmp280|bme680|sht31)/.test(slug)) {
    const W = 132, H = 160;
    const isPurp = /bme280|bme680|sht31/.test(slug);
    let s = pcbBoard(W, H, isPurp ? 'hw-pcb-purple' : 'hw-pcb-blue', 7);
    s += hole(22, 22, 5.5) + hole(W - 22, 22, 5.5);
    // Tiny Bosch metallic LGA-8 sensor can with off-center barometric pinhole!
    s += `<rect x="44" y="42" width="44" height="44" rx="4" fill="url(#hw-rf-can)" stroke="#646C7A" stroke-width="1"/>` +
      `<rect x="48" y="46" width="36" height="36" rx="2" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="0.7"/>` +
      `<circle cx="72" cy="58" r="3.4" fill="#171A20" stroke="#4D5462" stroke-width="0.7"/>`;
    // 3.3V LDO + 4 pull-up SMD resistors
    s += icChip(22, 98, 22, 16, '662K', '', 2, 'soic');
    s += smd(56, 98, 12, 5, '#1D2027') + smd(74, 98, 12, 5, '#1D2027') + smd(92, 98, 12, 5, '#C88D48') + smd(56, 108, 12, 5, '#1D2027');
    const lbl = /bme680/.test(slug) ? 'GY-BME680' : /bmp280/.test(slug) ? 'GY-BMP280' : /sht31/.test(slug) ? 'SHT31-D' : 'GY-BME280';
    s += `<text x="${W / 2}" y="128" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${lbl}</text>`;
    if (!inStudio) {
      ['VIN', 'GND', 'SCL', 'SDA'].forEach((pl, i) => {
        s += `<text x="${W / 2 - 27 + i * 18}" y="${H - 18}" text-anchor="middle" fill="#E9DCF9" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`;
      });
    }
    s += hdr(W / 2 - 36, H - 14, 4, 18, false, 'cast');
    if (live.showReadout && p.tempC != null) {
      s += `<rect x="14" y="114" width="104" height="22" rx="4" fill="#0F141B" opacity=".92"/><text x="66" y="129" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="10.5" font-weight="700">${(+p.tempC).toFixed(1)}°C ${Math.round(p.pressureHPa || 1013)}hPa</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hc-sr04' || /sensor-module-(jsn-sr04t|ultrasonic)/.test(slug)) {
    const W = 240, H = 120;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(14, 14, 4.2) + hole(W - 14, 14, 4.2) + hole(14, H - 14, 4.2) + hole(W - 14, H - 14, 4.2);
    // Dual brushed-aluminum ultrasonic transducer cans with honeycomb mesh
    [66, 174].forEach((cx, idx) => {
      s += `<circle cx="${cx}" cy="58" r="42" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="1.3"/>` +
        `<circle cx="${cx}" cy="58" r="35" fill="#2A303B" stroke="#9AA3B2" stroke-width="1.1"/>` +
        `<circle cx="${cx}" cy="58" r="33" fill="url(#hw-mesh)"/>` +
        `<circle cx="${cx}" cy="58" r="14" fill="#8C95A4" stroke="#4D5462" stroke-width="0.9"/>` +
        `<circle cx="${cx}" cy="58" r="6" fill="#3B414D"/>` +
        `<text x="${cx + (idx === 0 ? -46 : 46)}" y="96" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="10" font-weight="800">${idx === 0 ? 'T' : 'R'}</text>`;
    });
    // Silver oval 4.000 MHz crystal centered between cans + HC-SR04 silkscreen + pin legend
    s += xtal(106, 14, 28, 12, '4.000');
    s += `<text x="120" y="72" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="8.8" font-weight="800">HC-SR04</text>`;
    if (!inStudio) {
      ['VCC', 'TRIG', 'ECHO', 'GND'].forEach((pl, i) => {
        s += `<text x="${93 + i * 18}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`;
      });
    }
    // 4 gold header pins at bottom
    s += hdr(84, H - 14, 4, 18, false, 'male');
    if (live.showReadout) {
      const cm = st.cm != null ? st.cm : p.distanceCm;
      s += `<rect x="82" y="84" width="76" height="20" rx="4" fill="#0F141B" opacity=".92"/><text x="120" y="98" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="11" font-weight="700">${cm == null ? 'no echo' : Math.round(cm) + ' cm'}</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pir-hc-sr501' || /sensor-module-pir/.test(slug)) {
    const W = 164, H = 148;
    const mot = (p.motion || 0) > 0.5;
    let s = pcbBoard(W, H, 'hw-pcb-green', 7);
    s += hole(16, 16, 4.5) + hole(W - 16, 16, 4.5);
    // Iconic multi-faceted translucent white Fresnel dome lens
    s += `<circle cx="82" cy="64" r="46" fill="${mot ? '#FFE1A6' : 'url(#hw-fresnel)'}" stroke="#B8AF96" stroke-width="1.4"/>` +
      `<circle cx="82" cy="64" r="34" fill="none" stroke="#C5BC9F" stroke-width="0.9"/>` +
      `<circle cx="82" cy="64" r="21" fill="none" stroke="#C5BC9F" stroke-width="0.9"/>` +
      `<circle cx="82" cy="64" r="9" fill="none" stroke="#C5BC9F" stroke-width="0.9"/>`;
    for (let a = 0; a < 360; a += 30) {
      const rad = a * Math.PI / 180;
      s += `<line x1="${(82 + 9 * Math.cos(rad)).toFixed(1)}" y1="${(64 + 9 * Math.sin(rad)).toFixed(1)}" x2="${(82 + 45 * Math.cos(rad)).toFixed(1)}" y2="${(64 + 45 * Math.sin(rad)).toFixed(1)}" stroke="#C9C0A6" stroke-width="0.7" opacity=".7"/>`;
    }
    // Two iconic orange trimpots (Sensitivity & Time) + Yellow Retrigger jumper
    [28, 120].forEach((tx, idx) => {
      s += `<rect x="${tx}" y="116" width="18" height="18" rx="2.5" fill="#E67E22" stroke="#8C480D" stroke-width="0.8"/>` +
        `<circle cx="${tx + 9}" cy="125" r="5.5" fill="url(#hw-can-top)"/><path d="M${tx + 6} 125 H${tx + 12} M${tx + 9} 122 V128" stroke="#4D5462" stroke-width="1.2"/>` +
        `<text x="${tx + 9}" y="143" text-anchor="middle" fill="#D5F5DF" font-family="monospace" font-size="6.5">${idx === 0 ? 'Sx' : 'Tx'}</text>`;
    });
    s += hdr(64, H - 18, 3, 12, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mpu6050' || slug === 'adxl345') {
    const W = 180, H = 136;
    const isAdx = slug === 'adxl345';
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(18, 22, 5) + hole(W - 18, 22, 5);
    // Centered QFN-24 IMU chip
    s += icChip(W / 2 - 20, 44, 40, 40, isAdx ? 'ADXL' : 'MPU', isAdx ? '345' : '6050', 6, 'qfn');
    // Authentic X -> and Y ^ silkscreen coordinate axes arrows!
    s += `<path d="M138 78 H162 M157 74 L162 78 L157 82 M138 78 V54 M134 59 L138 54 L142 59" stroke="#FFFFFF" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<text x="166" y="81" fill="#FFFFFF" font-family="monospace" font-size="8" font-weight="800">X</text>` +
      `<text x="135" y="49" fill="#FFFFFF" font-family="monospace" font-size="8" font-weight="800">Y</text>`;
    s += icChip(28, 56, 20, 14, 'KB33', '', 2, 'soic');
    s += smd(30, 82, 12, 5, '#C88D48') + smd(48, 82, 12, 5, '#1D2027') + smdLed(38, 40, '#30D158', true, 'PWR');
    s += `<text x="${W / 2}" y="26" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${isAdx ? 'GY-291 ADXL345' : 'GY-521 MPU-6050'}</text>`;
    if (!inStudio) {
      const lbls = isAdx ? ['GND', 'VCC', 'CS', 'INT1', 'INT2', 'SDO', 'SDA', 'SCL'] : ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'];
      lbls.forEach((pl, i) => {
        s += `<text x="${27 + i * 18}" y="${H - 18}" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="5.2" font-weight="700">${pl}</text>`;
      });
    }
    s += hdr(18, H - 14, 8, 18, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'soil-capacitive') {
    if (inStudio) {
      const W = 220, H = 104;
      let s = `<path d="M6 12 Q0 12 0 18 V86 Q0 92 6 92 H168 L216 52 L168 12 Z" fill="url(#hw-pcb-black)" stroke="#484E5A" stroke-width="1.3"/>` +
        `<rect x="6" y="30" width="16" height="44" rx="2" fill="#ECEFF4" stroke="#9AA3B2"/>` +
        icChip(30, 34, 28, 36, '555', '', 4, 'soic') +
        `<line x1="76" y1="14" x2="76" y2="90" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="5 3"/>` +
        `<path d="M88 22 H164 L200 52 L164 82 H88 Z" fill="#2A2F3A" stroke="url(#hw-gold)" stroke-width="1.6"/>` +
        `<path d="M98 34 H158 L182 52 L158 70 H98 Z" fill="none" stroke="url(#hw-gold)" stroke-width="1.4"/>`;
      return { w: W, h: H, svg: s };
    }
    const W = 104, H = 250;
    let s = `<path d="M8 6 Q8 0 14 0 H90 Q96 0 96 6 V190 L52 246 L8 190 Z" fill="url(#hw-pcb-black)" stroke="#484E5A" stroke-width="1.2"/>`;
    // Top white 3-pin JST-PH connector
    s += `<rect x="30" y="6" width="44" height="18" rx="2" fill="#ECEFF4" stroke="#9AA3B2"/>` +
      `<rect x="38" y="12" width="4" height="7" fill="url(#hw-gold)"/><rect x="50" y="12" width="4" height="7" fill="url(#hw-gold)"/><rect x="62" y="12" width="4" height="7" fill="url(#hw-gold)"/>`;
    // TLC555 + LDO
    s += icChip(34, 34, 36, 24, 'TLC555', '', 4, 'soic');
    s += smd(18, 42, 10, 5, '#C88D48') + smd(76, 42, 10, 5, '#1D2027');
    // White silkscreen moisture limit warning line
    s += `<line x1="12" y1="84" x2="92" y2="84" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="6 3"/>` +
      `<text x="52" y="76" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6.5">Capacitive v1.2</text>`;
    // Exposed sensing plane down the prong
    s += `<path d="M22 96 H82 V186 L52 228 L22 186 Z" fill="#2A2F3A" stroke="url(#hw-gold)" stroke-width="1.5"/>` +
      `<path d="M36 106 H68 V182 L52 208 L36 182 Z" fill="none" stroke="url(#hw-gold)" stroke-width="1.4"/>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mq-2' || /sensor-module-mq-/.test(slug)) {
    const W = 160, H = 136;
    const lbl = /mq-135/.test(slug) ? 'MQ-135' : /mq-7/.test(slug) ? 'MQ-7' : 'MQ-2';
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(16, 16, 4) + hole(W - 16, 16, 4);
    // Stainless steel wire-mesh cylindrical gas sensor
    s += `<circle cx="56" cy="68" r="36" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="1.4"/>` +
      `<circle cx="56" cy="68" r="28" fill="#464E5D"/><circle cx="56" cy="68" r="27" fill="url(#hw-mesh)"/>` +
      `<circle cx="56" cy="68" r="14" fill="url(#hw-gold)" opacity=".45"/>` +
      `<text x="56" y="72" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9" font-weight="800">${lbl}</text>`;
    // Blue potentiometer + LM393 comparator + LEDs
    s += `<rect x="108" y="30" width="32" height="32" rx="3" fill="#1F6ED4" stroke="#0F3C7A"/>` +
      `<circle cx="124" cy="46" r="9" fill="url(#hw-can-top)"/><path d="M120 46 H128 M124 42 V50" stroke="#4D5462" stroke-width="1.3"/>`;
    s += icChip(112, 74, 24, 22, 'LM393', '', 4, 'soic');
    s += smdLed(114, 108, '#FF453A', true, 'PWR') + smdLed(138, 108, '#30D158', running, 'DO');
    s += hdr(44, H - 14, 4, 16, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ldr') {
    const W = 200, H = 110;
    let s = `<line x1="4" y1="55" x2="62" y2="55" stroke="url(#hw-metal-h)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<line x1="138" y1="55" x2="196" y2="55" stroke="url(#hw-metal-h)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<circle cx="100" cy="55" r="38" fill="#EFE4C4" stroke="#B59F6E" stroke-width="2"/>` +
      `<circle cx="100" cy="55" r="31" fill="#F8F0D8" stroke="#C9B382" stroke-width="1"/>` +
      // Authentic wavy red-brown CdS serpentine track
      `<path d="M74 40 H124 C130 40 130 47.5 124 47.5 H76 C70 47.5 70 55 76 55 H124 C130 55 130 62.5 124 62.5 H76 C70 62.5 70 70 76 70 H126" fill="none" stroke="#B63E26" stroke-width="4" stroke-linecap="round"/>` +
      `<circle cx="100" cy="55" r="38" fill="url(#hw-sheen)"/>` +
      (inStudio ? '' : `<text x="100" y="106" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">GL5528 CdS LDR</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'vl53l0x' || /sensor-module-vl53l0x/.test(slug)) {
    const W = 134, H = 152;
    let s = pcbBoard(W, H, 'hw-pcb-purple', 7);
    s += hole(20, 20, 5) + hole(W - 20, 20, 5);
    // Optical LGA-12 laser ToF module with VCSEL + SPAD optical windows
    s += `<rect x="44" y="44" width="46" height="32" rx="3" fill="#0B0D12" stroke="#4D5462" stroke-width="1.1"/>` +
      `<circle cx="58" cy="60" r="5.5" fill="#2B3240" stroke="#7A8496" stroke-width="0.9"/><circle cx="58" cy="60" r="2.2" fill="#9E2A3B"/>` +
      `<rect x="70" y="54" width="12" height="12" rx="2" fill="#212733" stroke="#7A8496" stroke-width="0.8"/>`;
    s += icChip(22, 88, 20, 14, '2V8', '', 2, 'soic');
    s += smd(56, 90, 12, 5, '#C88D48') + smd(76, 90, 12, 5, '#1D2027') + smd(96, 90, 12, 5, '#1D2027');
    s += `<text x="${W / 2}" y="120" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">VL53L0X ToF</text>`;
    s += hdr(22, H - 14, 6, 15, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tfmini-s' || /sensor-module-tfmini/.test(slug)) {
    const W = 180, H = 122;
    let s = `<rect x="8" y="10" width="164" height="96" rx="18" fill="url(#hw-ic)" stroke="#555C69" stroke-width="1.4"/>` +
      `<circle cx="62" cy="54" r="26" fill="#07090D" stroke="#646C7A" stroke-width="2"/><circle cx="62" cy="54" r="14" fill="#17243D"/><circle cx="56" cy="48" r="4" fill="#ffffff" opacity=".25"/>` +
      `<circle cx="124" cy="54" r="20" fill="#07090D" stroke="#646C7A" stroke-width="2"/><circle cx="124" cy="54" r="10" fill="#241524"/><circle cx="120" cy="50" r="3" fill="#ffffff" opacity=".25"/>` +
      `<text x="90" y="96" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="9" font-weight="700">TFmini-S LiDAR</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ky040-rotary-encoder') {
    const W = 136, H = 160;
    const rot = (p.step || 0) * 18;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += hole(18, 18, 4.5) + hole(W - 18, 18, 4.5);
    s += `<rect x="34" y="34" width="68" height="68" rx="6" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.2"/>` +
      `<circle cx="68" cy="68" r="25" fill="url(#hw-can-top)" stroke="#555D6B" stroke-width="1.2"/>` +
      `<g transform="rotate(${rot} 68 68)"><circle cx="68" cy="68" r="16" fill="#2A2F3A" stroke="#7A8291" stroke-width="1.2"/>` +
      `<line x1="68" y1="68" x2="68" y2="54" stroke="#FF9F0A" stroke-width="3" stroke-linecap="round"/></g>`;
    s += smd(28, 112, 14, 6, '#1D2027') + smd(60, 112, 14, 6, '#1D2027') + smd(92, 112, 14, 6, '#1D2027');
    s += `<text x="68" y="134" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="9" font-weight="700">KY-040</text>`;
    s += hdr(28, H - 14, 5, 16, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ina219') {
    const W = 160, H = 140;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(18, 18, 4.5) + hole(W - 18, 18, 4.5);
    s += screwBlock(54, 6, 2, false, '#1F8A4C');
    // Prominent large black SMD R100 (0.1 Ohm) current-sense shunt resistor!
    s += `<rect x="44" y="42" width="72" height="28" rx="3" fill="url(#hw-metal-v)" stroke="#5C6470"/>` +
      `<rect x="54" y="42" width="52" height="28" fill="#181A20"/>` +
      `<text x="80" y="60" text-anchor="middle" fill="#F2F5FA" font-family="monospace" font-size="13" font-weight="800">R100</text>`;
    s += icChip(64, 80, 32, 22, 'INA219', '', 4, 'soic');
    s += smd(22, 84, 14, 6, '#C88D48') + smd(122, 84, 14, 6, '#1D2027');
    s += hdr(28, H - 14, 6, 17, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max30102' || slug === 'tcs34725' || slug === 'ccs811' || slug === 'guva-s12sd-uv' || slug === 'ky-039-pulse' || /sensor-module-(max3010|tcs34725|ccs811|heart)/.test(slug)) {
    const W = 136, H = 148;
    const isMax = /max3010|ky-039|heart/.test(slug), isTcs = /tcs34725/.test(slug), isCcs = /ccs811/.test(slug);
    let s = pcbBoard(W, H, isMax ? 'hw-pcb-red' : 'hw-pcb-purple', 7);
    s += hole(20, 20, 4.5) + hole(W - 20, 20, 4.5);
    if (isMax) {
      s += `<rect x="44" y="40" width="48" height="34" rx="4" fill="#101319" stroke="#5A6372" stroke-width="1.2"/>` +
        `<rect x="50" y="46" width="14" height="22" rx="2" fill="#3B1419" stroke="#FF453A" stroke-width="0.9"/>` +
        `<rect x="70" y="46" width="16" height="22" rx="2" fill="#182233" stroke="#64D2FF" stroke-width="0.8"/>`;
    } else if (isTcs) {
      s += `<rect x="52" y="42" width="32" height="32" rx="3" fill="#171A21" stroke="#626A78"/><rect x="58" y="48" width="20" height="20" rx="2" fill="#2A4066" stroke="#8CCBFF"/>` +
        `<circle cx="32" cy="58" r="8" fill="#FFF7D6" stroke="#C9B77A"/><circle cx="32" cy="58" r="4" fill="#FFD60A"/>`;
    } else if (isCcs) {
      s += `<rect x="46" y="40" width="44" height="34" rx="3" fill="url(#hw-rf-can)" stroke="#626A78"/>` +
        `<rect x="56" y="48" width="24" height="18" rx="2" fill="#222730"/><circle cx="68" cy="57" r="4.5" fill="#7D8590"/>`;
    } else {
      s += `<rect x="52" y="42" width="32" height="32" rx="5" fill="#ECEFF4" stroke="#8C95A4"/><circle cx="68" cy="58" r="10" fill="#5D3FD3" opacity=".8"/><circle cx="65" cy="55" r="3" fill="#fff" opacity=".5"/>`;
    }
    const lbl = isMax ? 'MAX30102' : isTcs ? 'TCS34725' : isCcs ? 'CCS811' : 'GUVA-S12SD';
    s += smd(34, 88, 12, 5, '#C88D48') + smd(58, 88, 12, 5, '#1D2027') + smd(82, 88, 12, 5, '#1D2027');
    s += `<text x="68" y="116" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${lbl}</text>`;
    s += hdr(24, H - 14, 5, 17, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pms5003' || /sensor-module-pms5003/.test(slug)) {
    const W = 200, H = 148;
    let s = `<rect x="6" y="8" width="188" height="132" rx="6" fill="url(#hw-pcb-blue)" stroke="#7A96C2" stroke-width="1.5"/>` +
      `<rect x="14" y="16" width="172" height="116" rx="4" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1"/>` +
      `<circle cx="64" cy="74" r="36" fill="#171B22" stroke="#9AA3B2" stroke-width="1.4"/>` +
      `<circle cx="64" cy="74" r="24" fill="none" stroke="#4D5563" stroke-width="2" stroke-dasharray="6 4"/>` +
      `<circle cx="64" cy="74" r="9" fill="#323845"/>` +
      `<text x="142" y="64" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="12" font-weight="800">PMS5003</text>` +
      `<text x="142" y="80" text-anchor="middle" fill="#C7DCFA" font-family="monospace" font-size="7.5">LASER PM2.5</text>` +
      `<rect x="116" y="92" width="52" height="16" rx="2" fill="#FFD60A"/><text x="142" y="103" text-anchor="middle" fill="#1A1D22" font-family="monospace" font-size="7" font-weight="800">CLASS 1</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mh-z19b' || /sensor-module-mh-z19/.test(slug)) {
    const W = 190, H = 128;
    let s = `<rect x="10" y="12" width="170" height="104" rx="6" fill="url(#hw-gold)" stroke="#8A6112" stroke-width="1.4"/>` +
      `<circle cx="60" cy="64" r="26" fill="#F2F4F8" stroke="#A6822A" stroke-width="1.8"/><circle cx="60" cy="64" r="20" fill="#E6E9F0"/>` +
      `<text x="132" y="58" text-anchor="middle" fill="#3B2906" font-family="monospace" font-size="12" font-weight="800">MH-Z19B</text>` +
      `<text x="132" y="74" text-anchor="middle" fill="#593F0C" font-family="monospace" font-size="8">NDIR CO₂</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'fc-37-rain' || /sensor-module-rain/.test(slug)) {
    const W = 160, H = 190;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += hole(80, 16, 4.5);
    // Interlocking gold rain-detection PCB comb traces!
    for (let i = 0; i < 9; i++) {
      const x = 18 + i * 14;
      s += `<rect x="${x}" y="${i % 2 === 0 ? 32 : 44}" width="7" height="${i % 2 === 0 ? 124 : 112}" rx="2" fill="url(#hw-gold)"/>`;
    }
    s += `<rect x="18" y="32" width="120" height="6" rx="2" fill="url(#hw-gold)"/><rect x="18" y="154" width="120" height="6" rx="2" fill="url(#hw-gold)"/>`;
    s += hdr(64, H - 14, 2, 18, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sw-420-vibration' || /sensor-module-(vibration|flame|tilt|max31855)/.test(slug)) {
    const W = 164, H = 114;
    const isMaxT = /max31855/.test(slug);
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    if (isMaxT) {
      s += screwBlock(14, 28, 2, true, '#1F8A4C') + icChip(64, 34, 42, 32, '31855', 'K-TYPE', 4, 'soic') + hdr(128, 22, 5, 14, true, 'cast');
    } else {
      s += `<rect x="14" y="36" width="38" height="22" rx="9" fill="url(#hw-gold)" stroke="#825B10"/>` +
        `<rect x="64" y="26" width="30" height="30" rx="3" fill="#1F6ED4" stroke="#0E3B7A"/><circle cx="79" cy="41" r="8" fill="url(#hw-can-top)"/>` +
        icChip(104, 30, 26, 22, 'LM393', '', 4, 'soic') +
        smdLed(70, 76, '#FF453A', true, 'PWR') + smdLed(106, 76, '#30D158', running, 'DO') +
        hdr(54, H - 14, 3, 18, false, 'male');
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'thermistor-ntc') {
    const W = 180, H = 100;
    let s = `<line x1="4" y1="50" x2="64" y2="50" stroke="url(#hw-metal-h)" stroke-width="5" stroke-linecap="round"/>` +
      `<line x1="116" y1="50" x2="176" y2="50" stroke="url(#hw-metal-h)" stroke-width="5" stroke-linecap="round"/>` +
      `<ellipse cx="90" cy="50" rx="28" ry="22" fill="#1D3E63" stroke="#0F233B" stroke-width="1.4"/>` +
      `<ellipse cx="83" cy="43" rx="10" ry="6" fill="#ffffff" opacity=".24"/>` +
      (inStudio ? '' : `<text x="90" y="92" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">NTC 10kΩ · β=3950</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'flex-2p2' || /sensor-module-flex/.test(slug)) {
    const W = 240, H = 86;
    let s = `<rect x="14" y="24" width="212" height="30" rx="7" fill="#2A2F38" stroke="#4F5663" stroke-width="1.2"/>`;
    for (let i = 0; i < 11; i++) s += `<rect x="${26 + i * 17}" y="30" width="11" height="18" rx="1.5" fill="#474F5E" stroke="#687182" stroke-width="0.6"/>`;
    s += `<rect x="4" y="30" width="14" height="6" fill="url(#hw-metal-h)"/><rect x="4" y="42" width="14" height="6" fill="url(#hw-metal-h)"/>` +
      `<text x="120" y="74" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">Flex Sensor 2.2"</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'piezo-disc' || /sensor-module-piezo/.test(slug)) {
    const W = 160, H = 148;
    let s = `<circle cx="80" cy="64" r="50" fill="url(#hw-gold)" stroke="#8F6714" stroke-width="1.5"/>` +
      `<circle cx="80" cy="64" r="32" fill="#F2F4F8" stroke="#B8C0CC" stroke-width="1.2"/>` +
      `<circle cx="80" cy="64" r="24" fill="#E6E9F0"/>` +
      `<path d="M80 96 C80 116 66 122 60 138" stroke="#D9342B" stroke-width="4" fill="none" stroke-linecap="round"/>` +
      `<path d="M96 90 C104 112 110 120 114 138" stroke="#22262E" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    return { w: W, h: H, svg: s };
  }

  /* ================= 3. ACTUATORS & DISPLAYS ================= */
  if (slug.startsWith('led-strip-')) {
    const W = 240, H = 90;
    const lc = /^#[0-9a-fA-F]{6}$/.test(c.colorHex || '') ? c.colorHex : '#ff453a';
    const b = st.brightness != null ? st.brightness : 0.7;
    let s = `<rect x="8" y="20" width="224" height="44" rx="4" fill="#ECEFF4" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<line x1="120" y1="20" x2="120" y2="64" stroke="#5A6270" stroke-width="1" stroke-dasharray="3 2"/>`;
    [42, 92, 148, 198].forEach((x) => {
      s += `<rect x="${x - 10}" y="32" width="20" height="20" rx="2" fill="#FFFFFF" stroke="#B4BCC8"/>` +
        `<circle cx="${x}" cy="42" r="7" fill="${lc}" opacity="${(0.35 + 0.65 * b).toFixed(2)}"/>` +
        `<circle cx="${x}" cy="42" r="14" fill="${lc}" opacity="${(0.28 * b).toFixed(2)}"/>`;
    });
    [16, 120, 224].forEach((x) => {
      s += `<ellipse cx="${x}" cy="31" rx="4" ry="2.5" fill="url(#hw-gold)"/><ellipse cx="${x}" cy="53" rx="4" ry="2.5" fill="url(#hw-gold)"/>`;
    });
    s += `<text x="120" y="80" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(specVal(c, 'density') || 'LED Strip')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'led' || slug === 'led-5mm' || slug.startsWith('led-')) {
    const lcRaw = p.colorHex || (c && c.colorHex) || '#ff453a';
    const lc = /^#[0-9a-fA-F]{6}$/.test(lcRaw) ? lcRaw : '#ff453a';
    const b = st.brightness != null ? st.brightness : (live.brightness != null ? live.brightness : 0.65);
    const isSmd = /0805|1206|smd/i.test(pkg || slug);
    if (isSmd) {
      const W = 160, H = 96;
      let s = `<rect x="26" y="24" width="108" height="44" rx="5" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="44" y="24" width="72" height="44" fill="#F4F6F9" stroke="#C5CCD6"/>` +
        `<circle cx="80" cy="46" r="26" fill="${lc}" opacity="${(0.35 * b).toFixed(2)}"/>` +
        `<rect x="60" y="32" width="40" height="28" rx="4" fill="${lc}" opacity="${(0.32 + 0.68 * b).toFixed(2)}" stroke="rgba(0,0,0,.2)"/>` +
        `<path d="M104 38 L112 46 L104 54" fill="none" stroke="#29A84C" stroke-width="2.5"/>` +
        `<text x="80" y="86" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(pkg || '0805 SMD')} · ${esc(c.vf || 2.0)}V</text>`;
      return { w: W, h: H, svg: s };
    }
    const W = 150, H = 156;
    const isClear = /clear/i.test(slug);
    let s = `<circle cx="75" cy="54" r="${(38 + b * 20).toFixed(0)}" fill="${lc}" opacity="${(0.42 * b).toFixed(2)}"/>` +
      // Two unequal metallic leads aligned at 33.3% (Anode +) and 66.7% (Cathode -)
      `<rect x="47" y="94" width="6" height="52" rx="1.5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>` +
      `<rect x="97" y="94" width="6" height="44" rx="1.5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>` +
      // Epoxy collar flange with flat cathode side on right
      `<path d="M38 86 H106 V96 H38 Z" fill="${lc}" opacity="${isClear ? 0.45 : 0.85}" stroke="rgba(0,0,0,.3)" stroke-width="0.8"/>` +
      // Glass epoxy dome
      `<path d="M44 86 V48 A31 31 0 0 1 106 48 V86 Z" fill="${lc}" opacity="${(isClear ? 0.30 + 0.68 * b : 0.48 + 0.52 * b).toFixed(2)}" stroke="rgba(255,255,255,.35)" stroke-width="1"/>` +
      // Visible internal silver anode post + cathode cup anvil
      `<path d="M58 86 V56 L67 50 V86 Z" fill="#C7CDD6" opacity=".55"/>` +
      `<path d="M76 50 L92 58 V86 H83 V64 L76 58 Z" fill="#D5DBE4" opacity=".62"/>` +
      // Specular glass highlight arc
      `<path d="M54 41 A20 20 0 0 1 73 29" fill="none" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" opacity=".72"/>` +
      (inStudio ? '' : `<text x="50" y="154" text-anchor="middle" fill="#FF9F0A" font-family="monospace" font-size="11" font-weight="800">+</text><text x="100" y="148" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="12" font-weight="800">−</text>`);
    return { w: W, h: H, svg: s };
  }

  if (beh === 'servo' || slug === 'sg90-servo' || slug === 'mg996r' || /servo/.test(slug)) {
    const W = 200, H = 132;
    const isMg = /mg996r/i.test(slug);
    const ang = st.angle != null ? st.angle : (p.targetDeg != null ? p.targetDeg : 90);
    let s = // 3-wire ribbon cable aligned cleanly to right-edge SIG (25%), VCC (50%), GND (75%)
      `<path d="M138 56 C158 56 160 33 192 33" stroke="#FF7A1A" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<path d="M138 66 H192" stroke="#D9342B" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<path d="M138 76 C158 76 160 99 192 99" stroke="#6B4C32" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      // Mounting ears
      `<rect x="14" y="56" width="134" height="20" rx="4" fill="${isMg ? '#22262E' : '#1E54A8'}" stroke="rgba(255,255,255,.18)"/>` +
      `<circle cx="23" cy="66" r="4" fill="#14171D"/><circle cx="139" cy="66" r="4" fill="#14171D"/>` +
      // Main translucent blue (SG90) or black (MG996R) housing
      `<rect x="34" y="34" width="104" height="66" rx="7" fill="${isMg ? 'url(#hw-ic)' : 'url(#hw-servo-blue)'}" stroke="rgba(255,255,255,.28)" stroke-width="1.2"/>` +
      `<text x="108" y="88" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9.5" font-weight="800" opacity=".88">${isMg ? 'MG996R' : 'SG90'}</text>` +
      // Output gear boss + rotating white horn
      `<circle cx="68" cy="66" r="22" fill="${isMg ? '#323742' : '#2C72D8'}" stroke="rgba(255,255,255,.3)"/>` +
      `<g transform="rotate(${(ang - 90).toFixed(1)} 68 66)">` +
      `<path d="M62 66 L63 16 A5 5 0 0 1 73 16 L74 66 Z" fill="#F2F5FA" stroke="#9AA3B2" stroke-width="0.9"/>` +
      `<circle cx="68" cy="24" r="2" fill="#6E7685"/><circle cx="68" cy="34" r="2" fill="#6E7685"/><circle cx="68" cy="44" r="2" fill="#6E7685"/>` +
      `<circle cx="68" cy="66" r="7.5" fill="url(#hw-can-top)" stroke="#68707E"/>` +
      `<path d="M65 66 H71 M68 63 V69" stroke="#3B414D" stroke-width="1.2"/></g>` +
      (inStudio ? '' : `<text x="86" y="120" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${Math.round(ang)}° · 50Hz PWM</text>`);
    return { w: W, h: H, svg: s };
  }

  if (beh === 'oled' || slug === 'oled-ssd1306' || /display-module-.*(oled|tft)|actuator-module-.*(oled|tft|st7735|ili9341)/.test(slug)) {
    const W = 200, H = 156;
    const isTft = /tft|st7735|ili9341/i.test(slug);
    const lines = st.lines || ['Schemarick', isTft ? 'SPI Color TFT' : '128×64 · I2C 0x3C'];
    let s = pcbBoard(W, H, isTft ? 'hw-pcb-red' : 'hw-pcb-navy', 7);
    s += hole(14, 14, 4.2) + hole(W - 14, 14, 4.2) + hole(14, H - 14, 4.2) + hole(W - 14, H - 14, 4.2);
    // Glossy black glass display panel cleanly above the bottom 4-pin I2C header
    s += `<rect x="14" y="16" width="${W - 28}" height="100" rx="4" fill="#06080E" stroke="#363E4D" stroke-width="1.3"/>`;
    if (isTft) {
      s += `<rect x="20" y="22" width="${W - 40}" height="88" rx="2" fill="#0B1E38"/>` +
        `<rect x="26" y="28" width="148" height="20" rx="2" fill="#1A5FB4"/>` +
        `<text x="100" y="42" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="11" font-weight="700">${esc(lines[0])}</text>` +
        `<path d="M28 98 L54 76 L82 86 L112 62 L144 78 L170 66" fill="none" stroke="#30D158" stroke-width="2.5"/>`;
    } else {
      // Iconic yellow top 16px band + cyan main 48px OLED area
      s += `<rect x="22" y="24" width="${W - 44}" height="18" fill="#FFD60A" opacity=".09"/>` +
        `<text x="28" y="38" fill="#FFD60A" font-family="monospace" font-size="12" font-weight="700">${esc(lines[0])}</text>` +
        `<text x="28" y="66" fill="#5ED2FF" font-family="monospace" font-size="11">${esc(lines[1] || '')}</text>` +
        `<text x="28" y="92" fill="#5ED2FF" font-family="monospace" font-size="9" opacity=".75">I2C 0x3C · SSD1306</text>`;
    }
    // Iconic ribbed orange Kapton FPC flex ribbon + 4-pin bottom I2C header (matches bottom Studio & Pinout pins!)
    s += `<rect x="66" y="116" width="68" height="14" rx="1.5" fill="url(#hw-copper)" stroke="#753E10" stroke-width="0.7"/>`;
    for (let i = 0; i < 10; i++) s += `<line x1="${72 + i * 6.2}" y1="117" x2="${72 + i * 6.2}" y2="129" stroke="#592D08" stroke-width="0.6" opacity=".6"/>`;
    if (!inStudio) {
      ['GND', 'VCC', 'SCL', 'SDA'].forEach((pl, i) => {
        s += `<text x="${53 + i * 34}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${pl}</text>`;
      });
    }
    s += hdr(36, H - 15, 4, 34, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (beh === 'lcd' || slug === 'lcd-16x2' || /lcd/.test(slug)) {
    const W = 240, H = 136;
    const l1 = p.line1 || 'Schemarick 16x2';
    const l2 = /20x4/.test(slug) ? '20×4 HD44780 I2C' : 'READY · 0x27';
    let s = pcbBoard(W, H, 'hw-pcb-green', 6);
    s += hole(12, 12, 4) + hole(W - 12, 12, 4) + hole(12, H - 12, 4) + hole(W - 12, H - 12, 4);
    // 16-pin gold pad strip at top
    s += hdr(28, 4, 16, 11.4, false, 'cast');
    // Matte-black metal LCD bezel + green backlit dot-matrix glass
    s += `<rect x="14" y="22" width="${W - 28}" height="96" rx="4" fill="#181A20" stroke="#454C59" stroke-width="1.4"/>` +
      `<rect x="26" y="34" width="${W - 52}" height="72" rx="2.5" fill="url(#hw-lcd)" stroke="#537218" stroke-width="1"/>`;
    // Faint 16x2 character blocks
    for (let r = 0; r < 2; r++) for (let col = 0; col < 16; col++) {
      s += `<rect x="${32 + col * 11}" y="${44 + r * 26}" width="8.5" height="18" rx="1" fill="#1A2C06" opacity=".1"/>`;
    }
    s += `<text x="34" y="59" fill="#182605" font-family="monospace" font-size="13.5" font-weight="800" letter-spacing="1">${esc(l1.slice(0, 16))}</text>` +
      `<text x="34" y="85" fill="#182605" font-family="monospace" font-size="12" font-weight="700" letter-spacing="0.8">${esc(l2.slice(0, 16))}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max7219' || /max7219|dot-matrix/.test(slug)) {
    const W = 156, H = 156;
    let s = pcbBoard(W, H, 'hw-pcb-green', 6);
    s += `<rect x="16" y="16" width="124" height="124" rx="4" fill="#16181E" stroke="#3E4452" stroke-width="1.2"/>`;
    const heart = [0x00, 0x66, 0xFF, 0xFF, 0xFF, 0x7E, 0x3C, 0x18];
    for (let r = 0; r < 8; r++) for (let col = 0; col < 8; col++) {
      const lit = (heart[r] >> (7 - col)) & 1;
      s += `<circle cx="${26 + col * 14.8}" cy="${26 + r * 14.8}" r="5.2" fill="${lit ? '#FF453A' : '#3A2E30'}" stroke="#0B0D12" stroke-width="0.6"/>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tm1637' || /tm1637|7-segment/.test(slug)) {
    const W = 210, H = 112;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(12, 12, 3.8) + hole(W - 12, 12, 3.8) + hole(12, H - 12, 3.8) + hole(W - 12, H - 12, 3.8);
    s += `<rect x="24" y="18" width="162" height="76" rx="4" fill="#14161B" stroke="#454C59" stroke-width="1.2"/>` +
      `<text x="105" y="72" text-anchor="middle" fill="#FF453A" font-family="monospace" font-size="44" font-weight="800" letter-spacing="4">12:34</text>` +
      `<text x="105" y="106" text-anchor="middle" fill="#D5E4FA" font-family="monospace" font-size="8">TM1637 · 4-DIGIT</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'ws2812' || slug === 'ws2812b' || /ws2811/.test(slug)) {
    const W = 148, H = 148;
    const hue = p.hue != null ? p.hue : 200;
    const br = (p.brightness != null ? p.brightness : 80) / 100;
    const glowCol = `hsl(${hue},100%,${35 + br * 25}%)`;
    let s = // 4 gold SMD pads
      `<rect x="14" y="34" width="20" height="22" rx="2" fill="url(#hw-gold)"/><rect x="14" y="92" width="20" height="22" rx="2" fill="url(#hw-gold)"/>` +
      `<rect x="114" y="34" width="20" height="22" rx="2" fill="url(#hw-gold)"/><rect x="114" y="92" width="20" height="22" rx="2" fill="url(#hw-gold)"/>` +
      // White ceramic 5050 carrier with chamfered Pin-1 corner
      `<path d="M30 22 H118 V126 H44 L30 112 Z" fill="#F2F4F8" stroke="#AEB6C4" stroke-width="1.5"/>` +
      `<circle cx="74" cy="74" r="36" fill="${glowCol}" opacity="${(0.32 * br).toFixed(2)}"/>` +
      `<circle cx="74" cy="74" r="32" fill="#DCE1EA" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<circle cx="74" cy="74" r="27" fill="${glowCol}" opacity="${(0.35 + 0.65 * br).toFixed(2)}"/>` +
      // Tiny internal WS2811 IC die + 3 RGB emitter dots
      `<rect x="56" y="64" width="14" height="16" rx="1.5" fill="#2A2F3A" opacity=".85"/>` +
      `<circle cx="84" cy="64" r="3" fill="#FF453A"/><circle cx="88" cy="74" r="3" fill="#30D158"/><circle cx="84" cy="84" r="3" fill="#0A84FF"/>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'buzzer' || slug.startsWith('buzzer')) {
    const W = 136, H = 136;
    const on = Boolean(st.on);
    let s = `<circle cx="68" cy="68" r="54" fill="url(#hw-ic)" stroke="#4C5362" stroke-width="1.6"/>` +
      `<circle cx="68" cy="68" r="46" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1"/>` +
      `<circle cx="68" cy="68" r="14" fill="${on ? '#FFD60A' : '#090B0F'}" stroke="#5A6372" stroke-width="1.5"/>` +
      (on ? `<circle cx="68" cy="68" r="30" fill="none" stroke="#FFD60A" stroke-width="2" opacity=".6"/><circle cx="68" cy="68" r="42" fill="none" stroke="#FFD60A" stroke-width="1.5" opacity=".35"/>` : '') +
      `<text x="36" y="50" fill="#FFFFFF" font-family="monospace" font-size="14" font-weight="800">+</text>` +
      `<text x="68" y="102" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="7.5">ACTIVE 5V</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'relay' || slug === 'relay-1ch' || slug.startsWith('relay-module-')) {
    const W = 220, H = 134;
    const coilV = specVal(c, 'coil') || '5V';
    const on = Boolean(st.on);
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(14, 14, 4) + hole(W - 14, 14, 4) + hole(14, H - 14, 4) + hole(W - 14, H - 14, 4);
    // Iconic Songle sky-blue sugar-cube relay housing
    s += `<rect x="26" y="24" width="96" height="84" rx="5" fill="url(#hw-servo-blue)" stroke="#123A78" stroke-width="1.2"/>` +
      `<rect x="26" y="24" width="96" height="14" rx="4" fill="#FFFFFF" opacity=".14"/>` +
      `<text x="74" y="54" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="800" letter-spacing="0.8">SONGLE</text>` +
      `<text x="74" y="70" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="8.5">SRD-${esc(coilV)}DC-SL-C</text>` +
      `<text x="74" y="86" text-anchor="middle" fill="#B8D4FA" font-family="monospace" font-size="7.5">10A 250VAC</text>`;
    // Optocoupler PC817 + status LEDs + 3-way green screw terminal block (NO/COM/NC)
    s += icChip(134, 34, 22, 16, '817C', '', 2, 'dip');
    s += smdLed(142, 66, '#FF453A', true, 'PWR') + smdLed(142, 82, '#30D158', on, 'IN');
    s += screwBlock(178, 22, 3, true, '#1F8A4C');
    s += hdr(60, H - 14, 3, 18, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'l298n-module') {
    const W = 210, H = 180;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += hole(14, 14, 4.5) + hole(W - 14, 14, 4.5) + hole(14, H - 14, 4.5) + hole(W - 14, H - 14, 4.5);
    // Iconic ribbed black/silver aluminum heatsink!
    s += `<rect x="54" y="18" width="102" height="58" rx="3" fill="#232730" stroke="#626A78" stroke-width="1.2"/>`;
    for (let i = 0; i < 8; i++) s += `<rect x="${60 + i * 12}" y="20" width="6" height="54" rx="1" fill="#464E5D"/>`;
    s += `<text x="105" y="52" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="11" font-weight="800" opacity=".9">L298N</text>`;
    // Left/Right blue motor output terminals + bottom 3-pin power terminal
    s += screwBlock(8, 56, 2, true, '#1B68C4') + screwBlock(W - 30, 56, 2, true, '#1B68C4');
    s += screwBlock(26, H - 30, 3, false, '#1B68C4');
    // Two large black 220uF cylindrical electrolytic capacitors
    s += `<circle cx="74" cy="108" r="14" fill="#171A21" stroke="#68707E"/><circle cx="74" cy="108" r="10" fill="url(#hw-can-top)"/>` +
      `<circle cx="136" cy="108" r="14" fill="#171A21" stroke="#68707E"/><circle cx="136" cy="108" r="10" fill="url(#hw-can-top)"/>`;
    // 6-pin logic header (ENA IN1 IN2 IN3 IN4 ENB)
    s += hdr(96, H - 24, 6, 13, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tb6612fng' || /tb6612/.test(slug)) {
    const W = 136, H = 160;
    let s = pcbBoard(W, H, 'hw-pcb-red', 6);
    s += hdr(4, 16, 8, 16, true, 'cast') + hdr(W - 12, 16, 8, 16, true, 'cast');
    s += icChip(42, 42, 52, 68, 'TB6612', 'FNG', 12, 'soic');
    s += smd(56, 124, 24, 9, '#C88D48');
    s += `<text x="68" y="28" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="8.5" font-weight="800">DUAL H-BRIDGE</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pca9685') {
    const W = 220, H = 128;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(12, 12, 4) + hole(W - 12, 12, 4) + hole(12, H - 12, 4) + hole(W - 12, H - 12, 4);
    s += screwBlock(88, 6, 2, false, '#1F8A4C');
    s += `<circle cx="152" cy="24" r="13" fill="url(#hw-can-top)" stroke="#68707E"/>`;
    s += icChip(38, 22, 40, 26, 'PCA9685', '', 8, 'soic');
    // 16-channel color-coded 3-row servo header (Yellow PWM / Red V+ / Black GND)
    for (let i = 0; i < 16; i++) {
      const px = 22 + i * 11.2;
      s += `<rect x="${px}" y="68" width="8" height="10" rx="1" fill="#FFD60A"/>` +
        `<rect x="${px}" y="80" width="8" height="10" rx="1" fill="#D9342B"/>` +
        `<rect x="${px}" y="92" width="8" height="10" rx="1" fill="#1C1F26"/>` +
        `<circle cx="${px + 4}" cy="73" r="1.5" fill="#111"/><circle cx="${px + 4}" cy="85" r="1.5" fill="#111"/><circle cx="${px + 4}" cy="97" r="1.5" fill="#D9A441"/>`;
    }
    s += hdr(4, 32, 6, 11, true, 'cast') + hdr(W - 12, 32, 6, 11, true, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (beh === 'stepper' || slug === 'stepper-28byj48' || /nema17|28byj/.test(slug)) {
    const W = 164, H = 160;
    const rot = st.rot || 0;
    if (/nema17/i.test(slug)) {
      let s = `<rect x="20" y="16" width="124" height="124" rx="8" fill="#1D2028" stroke="#7A8291" stroke-width="2"/>` +
        `<circle cx="34" cy="30" r="5" fill="#8C95A4"/><circle cx="130" cy="30" r="5" fill="#8C95A4"/>` +
        `<circle cx="34" cy="130" r="5" fill="#8C95A4"/><circle cx="130" cy="130" r="5" fill="#8C95A4"/>` +
        `<circle cx="82" cy="78" r="36" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="1.4"/>` +
        `<g transform="rotate(${rot} 82 78)"><circle cx="82" cy="78" r="11" fill="#3B414D"/><line x1="82" y1="78" x2="82" y2="54" stroke="#FF9F0A" stroke-width="3.5" stroke-linecap="round"/></g>` +
        `<text x="82" y="154" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">NEMA17 · 1.8°/step</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<rect x="10" y="64" width="144" height="24" rx="12" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
      `<circle cx="22" cy="76" r="5" fill="#171A21"/><circle cx="142" cy="76" r="5" fill="#171A21"/>` +
      `<rect x="58" y="114" width="48" height="24" rx="4" fill="#1F6ED4" stroke="#114285"/>` +
      `<circle cx="82" cy="76" r="46" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="1.4"/>` +
      `<circle cx="82" cy="60" r="14" fill="url(#hw-gold)" stroke="#8A6112"/>` +
      `<g transform="rotate(${rot} 82 60)"><line x1="82" y1="60" x2="82" y2="48" stroke="#1A1D24" stroke-width="3" stroke-linecap="round"/></g>` +
      `<text x="82" y="106" text-anchor="middle" fill="#3A404B" font-family="monospace" font-size="8" font-weight="800">28BYJ-48</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'motor-load' || slug === 'dc-motor' || /motor|blower|solenoid/.test(slug)) {
    const W = 180, H = 128;
    const rot = st.rot || 0;
    if (/solenoid/.test(slug)) {
      let s = `<rect x="34" y="28" width="96" height="68" rx="5" fill="url(#hw-metal-h)" stroke="#68707E" stroke-width="1.3"/>` +
        `<rect x="46" y="36" width="72" height="52" rx="3" fill="url(#hw-servo-blue)"/>` +
        `<rect x="130" y="52" width="38" height="20" rx="4" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
        `<text x="82" y="66" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">5V SOLENOID</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<rect x="40" y="26" width="88" height="72" rx="14" fill="url(#hw-metal-h)" stroke="#68707E" stroke-width="1.4"/>` +
      `<rect x="26" y="34" width="16" height="56" rx="4" fill="#ECEFF4" stroke="#9AA3B2"/>` +
      `<rect x="128" y="56" width="24" height="12" rx="2" fill="url(#hw-metal-h)"/>` +
      `<g transform="rotate(${rot} 152 62)"><rect x="148" y="34" width="8" height="56" rx="4" fill="#FF9F0A" stroke="#8C5205" stroke-width="0.8"/><circle cx="152" cy="62" r="6" fill="#2A2F3A"/></g>` +
      `<rect x="12" y="46" width="14" height="6" fill="url(#hw-gold)"/><rect x="12" y="72" width="14" height="6" fill="url(#hw-gold)"/>` +
      `<text x="84" y="66" text-anchor="middle" fill="#323845" font-family="monospace" font-size="9.5" font-weight="800">DC MOTOR</text>`;
    return { w: W, h: H, svg: s };
  }

  /* ================= 4. PASSIVE COMPONENTS & DISCRETE ICs (11,900+ variants!) ================= */
  if (slug.startsWith('connector-')) {
    const W = 200, H = 104;
    if (/usb/i.test(slug)) {
      const kind = /usb-c/.test(slug) ? 'usb-c' : /usb-b/.test(slug) ? 'usb-b' : 'micro';
      let s = usb(54, 18, 92, 58, kind) +
        `<text x="100" y="94" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="10">${esc(specVal(c, 'type') || 'USB')}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/jst-xh/.test(slug)) {
      const m = slug.match(/(\d+)p/);
      const np = m ? Math.min(8, Math.max(2, +m[1])) : 4;
      const bw = 24 + np * 16;
      const x0 = (W - bw) / 2;
      let s = `<rect x="${x0}" y="22" width="${bw}" height="52" rx="4" fill="#F2F4F8" stroke="#9AA3B2" stroke-width="1.4"/>` +
        `<rect x="${x0 + 6}" y="28" width="${bw - 12}" height="38" rx="2" fill="#DCE1EA"/>`;
      for (let i = 0; i < np; i++) s += `<rect x="${x0 + 18 + i * 16 - 2}" y="42" width="4" height="10" fill="url(#hw-metal-v)"/>`;
      s += `<text x="100" y="94" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">JST-XH ${np}P · 2.50mm</text>`;
      return { w: W, h: H, svg: s };
    }
    // Pin headers 1xN / 2xN Male/Female
    const m = slug.match(/header-(\d)x(\d+)/);
    const rows = m ? +m[1] : 1, cols = m ? Math.min(12, +m[2]) : 6;
    const isFem = /female/.test(slug);
    const pitch = Math.min(15, 160 / cols);
    const bw = cols * pitch + 8, bh = rows * 16 + 10;
    const x0 = (W - bw) / 2, y0 = (80 - bh) / 2;
    let s = `<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="2.5" fill="#17191E" stroke="#454C59" stroke-width="1.2"/>`;
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const cx = x0 + 4 + (col + 0.5) * pitch, cy = y0 + 5 + (r + 0.5) * 16;
      s += isFem
        ? `<rect x="${cx - 3.5}" y="${cy - 3.5}" width="7" height="7" rx="0.8" fill="#06070A" stroke="#5A6372" stroke-width="0.6"/>`
        : `<rect x="${cx - 2.5}" y="${cy - 2.5}" width="5" height="5" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.5"/>`;
    }
    s += `<text x="100" y="94" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${rows}×${cols} ${isFem ? 'Female' : 'Male'} Header</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug.startsWith('fuse-')) {
    const W = 210, H = 104;
    const rating = specVal(c, 'rating') || '1A';
    const isBlade = /blade/i.test(slug), isSmd = /smd/i.test(slug);
    if (isBlade) {
      const bCol = /15a/i.test(rating) ? '#1F6ED4' : /10a/i.test(rating) ? '#D9342B' : /5a/i.test(rating) ? '#E68A1E' : '#9B59B6';
      let s = `<rect x="52" y="14" width="106" height="56" rx="8" fill="${bCol}" opacity=".88" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>` +
        `<rect x="64" y="70" width="18" height="24" rx="2" fill="url(#hw-metal-v)"/><rect x="128" y="70" width="18" height="24" rx="2" fill="url(#hw-metal-v)"/>` +
        `<text x="105" y="48" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="18" font-weight="800">${esc(rating)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (isSmd) {
      let s = `<rect x="44" y="28" width="122" height="40" rx="4" fill="url(#hw-gold)" stroke="#8A6112"/>` +
        `<rect x="66" y="28" width="78" height="40" fill="#F2F4F8"/><text x="105" y="53" text-anchor="middle" fill="#1A1D24" font-family="monospace" font-size="14" font-weight="800">${esc(rating)}</text>`;
      return { w: W, h: H, svg: s };
    }
    const isSlow = /slow/i.test(slug);
    let s = `<rect x="26" y="26" width="158" height="44" rx="6" fill="rgba(210,230,255,.16)" stroke="#9AA3B2" stroke-width="1.3"/>` +
      `<rect x="22" y="24" width="34" height="48" rx="4" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
      `<rect x="154" y="24" width="34" height="48" rx="4" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
      (isSlow ? `<path d="M56 48 Q68 38 80 48 T104 48 T128 48 T154 48" fill="none" stroke="#D5DBE4" stroke-width="2.2"/>`
              : `<line x1="56" y1="48" x2="154" y2="48" stroke="#D5DBE4" stroke-width="1.8"/>`) +
      `<text x="105" y="92" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">5×20mm · ${esc(rating)}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug.startsWith('crystal-')) {
    const W = 180, H = 114;
    const freq = specVal(c, 'frequency') || '16 MHz';
    const isSmd = /smd/i.test(slug);
    if (isSmd) {
      let s = `<rect x="34" y="20" width="112" height="66" rx="5" fill="url(#hw-gold)" stroke="#825B10" stroke-width="1.2"/>` +
        `<rect x="44" y="28" width="92" height="50" rx="3" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
        `<text x="90" y="57" text-anchor="middle" fill="#242933" font-family="monospace" font-size="11.5" font-weight="800">${esc(freq)}</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<rect x="58" y="72" width="5" height="32" fill="url(#hw-metal-v)"/><rect x="117" y="72" width="5" height="32" fill="url(#hw-metal-v)"/>` +
      `<rect x="32" y="24" width="116" height="48" rx="24" fill="url(#hw-metal-h)" stroke="#68707E" stroke-width="1.4"/>` +
      `<rect x="40" y="30" width="100" height="36" rx="18" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="0.9"/>` +
      `<text x="90" y="53" text-anchor="middle" fill="#2B313C" font-family="monospace" font-size="12" font-weight="800">${esc(freq)}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'resistor' || slug === 'resistor' || slug.startsWith('resistor-') || slug.startsWith('power-resistor-')) {
    const ohms = p.ohms || 220;
    const tol = p.tolPct || (/1pct|e96/.test(slug) ? 1 : 5);
    const isSmd = /0603|0805|1206|smd/i.test(pkg || slug);
    const isCeramic = /ceramic/i.test(pkg || slug);
    const fmt = L ? L.fmtOhms(ohms) : (ohms + 'Ω');
    if (isSmd) {
      const W = 220, H = 96;
      const code = eiaSmdCode(ohms, tol === 1);
      let s = `<rect x="18" y="21" width="184" height="54" rx="5" fill="url(#hw-metal-v)" stroke="#5E6674" stroke-width="1.2"/>` +
        `<rect x="52" y="21" width="116" height="54" fill="#14171D" stroke="#363C47"/>` +
        `<text x="110" y="56" text-anchor="middle" fill="#F2F5FA" font-family="monospace" font-size="22" font-weight="800" letter-spacing="2">${esc(code)}</text>` +
        (inStudio ? '' : `<text x="110" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${esc(fmt)} · ${esc(pkg || '0805 SMD')}</text>`);
      return { w: W, h: H, svg: s };
    }
    if (isCeramic) {
      const W = 240, H = 96;
      let s = `<line x1="16" y1="48" x2="46" y2="48" stroke="url(#hw-metal-h)" stroke-width="6" stroke-linecap="round"/>` +
        `<line x1="194" y1="48" x2="224" y2="48" stroke="url(#hw-metal-h)" stroke-width="6" stroke-linecap="round"/>` +
        `<rect x="44" y="20" width="152" height="56" rx="4" fill="#ECEAE2" stroke="#ABA698" stroke-width="1.4"/>` +
        `<text x="120" y="47" text-anchor="middle" fill="#2A2D33" font-family="monospace" font-size="13" font-weight="800">${esc(p.power || '5W')} ${esc(fmt)} J</text>` +
        `<text x="120" y="64" text-anchor="middle" fill="#5E636E" font-family="monospace" font-size="9">CERAMIC POWER</text>`;
      return { w: W, h: H, svg: s };
    }
    // Authentic axial dog-bone resistor with exact y=H/2 leads & real EIA 4/5 color bands!
    const W = 240, H = 96;
    const bands = L && L.resistorColorBands ? L.resistorColorBands(ohms, tol) : [];
    const bodyGrad = tol <= 1 ? 'hw-res-blue' : 'hw-res-tan';
    let s = `<line x1="16" y1="48" x2="56" y2="48" stroke="url(#hw-metal-h)" stroke-width="6.5" stroke-linecap="round"/>` +
      `<line x1="184" y1="48" x2="224" y2="48" stroke="url(#hw-metal-h)" stroke-width="6.5" stroke-linecap="round"/>` +
      `<path d="M52 33 C52 22 68 22 76 28 H164 C172 22 188 22 188 33 V63 C188 74 172 74 164 68 H76 C68 74 52 74 52 63 Z" fill="url(#${bodyGrad})" stroke="rgba(0,0,0,.38)" stroke-width="1.3"/>`;
    if (bands && bands.length) {
      const xs = bands.length >= 5 ? [72, 92, 112, 134, 158] : [76, 102, 128, 158];
      bands.slice(0, 5).forEach((b, i) => {
        s += `<rect x="${xs[i]}" y="28" width="11.5" height="40" fill="${b.hex}" stroke="rgba(0,0,0,.22)" stroke-width="0.5"/>`;
      });
    }
    s += `<path d="M62 34 H178" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity=".34"/>` +
      `<text x="120" y="${inStudio ? 16 : 91}" text-anchor="middle" fill="${inStudio ? '#DCE4F0' : '#9DA3AD'}" font-family="monospace" font-size="${inStudio ? 12 : 10.5}" font-weight="700">${esc(fmt)}${inStudio ? '' : ` ±${tol}%`}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'capacitor' || slug === 'capacitor' || /^(ceramic|electrolytic|film|tantalum)-cap-/.test(slug)) {
    const fVal = p.farad || 1e-4;
    const fmtF = L && fVal ? L.fmtFarad(fVal) : '100 µF';
    const wv = p.wv || specVal(c, 'working voltage') || '25V';
    if (slug.startsWith('tantalum-cap-')) {
      const W = 200, H = 104;
      let s = `<rect x="26" y="24" width="148" height="52" rx="6" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="42" y="20" width="116" height="60" rx="5" fill="#E39B27" stroke="#99610D" stroke-width="1.3"/>` +
        `<rect x="42" y="20" width="22" height="60" rx="3" fill="#B5651D"/>` +
        `<text x="53" y="56" text-anchor="middle" fill="#FFF2D6" font-family="monospace" font-size="16" font-weight="800">+</text>` +
        `<text x="110" y="48" text-anchor="middle" fill="#3D2204" font-family="monospace" font-size="13" font-weight="800">${esc(fmtF)}</text>` +
        `<text x="110" y="65" text-anchor="middle" fill="#59350A" font-family="monospace" font-size="9.5">${esc(wv)} · +STRIPE</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/0805|1206/i.test(pkg || slug)) {
      const W = 190, H = 96;
      let s = `<rect x="26" y="22" width="138" height="48" rx="5" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="54" y="22" width="82" height="48" fill="#B88346" stroke="#7A5323"/>` +
        `<rect x="54" y="24" width="82" height="8" fill="#FFFFFF" opacity=".2"/>` +
        `<text x="95" y="88" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">MLCC ${esc(fmtF)} · ${esc(pkg)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (slug.startsWith('film-cap-')) {
      const W = 170, H = 136;
      let s = `<rect x="54" y="96" width="5" height="32" fill="url(#hw-metal-v)"/><rect x="111" y="96" width="5" height="32" fill="url(#hw-metal-v)"/>` +
        `<rect x="26" y="18" width="118" height="80" rx="5" fill="url(#hw-pcb-red)" stroke="#751015" stroke-width="1.3"/>` +
        `<text x="85" y="54" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="14" font-weight="800">${esc(fmtF)}</text>` +
        `<text x="85" y="74" text-anchor="middle" fill="#FFD6D6" font-family="monospace" font-size="10">MKP · ${esc(wv)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (slug.startsWith('ceramic-cap-')) {
      const W = 156, H = 148;
      const code = L && fVal ? L.ceramicCode(fVal).split(' ')[0] : '104';
      let s = `<rect x="58" y="94" width="5" height="42" fill="url(#hw-metal-v)"/><rect x="93" y="94" width="5" height="42" fill="url(#hw-metal-v)"/>` +
        `<circle cx="78" cy="56" r="42" fill="url(#hw-ceramic)" stroke="#8F5C22" stroke-width="1.4"/>` +
        `<text x="78" y="64" text-anchor="middle" fill="#4A2D0B" font-family="monospace" font-size="18" font-weight="800">${esc(code)}</text>` +
        `<text x="78" y="146" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(fmtF)}</text>`;
      return { w: W, h: H, svg: s };
    }
    // Electrolytic (radial aluminum can OR SMD V-chip)
    const W = 148, H = 160;
    let s = `<rect x="54" y="114" width="5.5" height="38" fill="url(#hw-metal-v)"/><rect x="88" y="114" width="5.5" height="28" fill="url(#hw-metal-v)"/>` +
      `<rect x="34" y="24" width="80" height="92" rx="8" fill="#1A2238" stroke="#48526B" stroke-width="1.3"/>` +
      `<rect x="96" y="26" width="16" height="88" fill="#D5DBE4"/>` +
      `<text x="104" y="54" text-anchor="middle" fill="#1C2029" font-family="monospace" font-size="11" font-weight="800">−</text>` +
      `<text x="104" y="84" text-anchor="middle" fill="#1C2029" font-family="monospace" font-size="11" font-weight="800">−</text>` +
      `<ellipse cx="74" cy="24" rx="40" ry="12" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="1"/>` +
      `<path d="M54 19 L94 29 M54 29 L94 19" stroke="#6E7685" stroke-width="1.2"/>` +
      `<text x="64" y="68" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="12" font-weight="800">${esc(fmtF)}</text>` +
      `<text x="64" y="86" text-anchor="middle" fill="#AEB8CC" font-family="monospace" font-size="9.5">${esc(wv)}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'inductor' || slug.startsWith('inductor-')) {
    const W = 210, H = 108;
    const hVal = p.henry || 1e-4;
    const fmtH = L && hVal ? L.fmtHenry(hVal) : '100 µH';
    if (/0805|1210|smd/i.test(pkg || slug)) {
      let s = `<rect x="44" y="20" width="122" height="62" rx="8" fill="#2A2F38" stroke="#626A78" stroke-width="1.3"/>` +
        `<circle cx="105" cy="51" r="24" fill="#1E222A" stroke="#545B69"/>` +
        `<text x="105" y="56" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="13" font-weight="800">${esc(fmtH)}</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<line x1="14" y1="48" x2="58" y2="48" stroke="url(#hw-metal-h)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<line x1="152" y1="48" x2="196" y2="48" stroke="url(#hw-metal-h)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<rect x="52" y="24" width="14" height="48" rx="3" fill="#2A2E38"/><rect x="144" y="24" width="14" height="48" rx="3" fill="#2A2E38"/>` +
      `<rect x="64" y="28" width="82" height="40" rx="4" fill="url(#hw-copper)" stroke="#753E10"/>`;
    for (let i = 0; i < 8; i++) s += `<line x1="${71 + i * 10}" y1="28" x2="${71 + i * 10}" y2="68" stroke="#6B370E" stroke-width="1.8"/>`;
    if (!inStudio) s += `<text x="105" y="92" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="10">${esc(fmtH)}</text>`;
    return { w: 210, h: 96, svg: s };
  }

  if (beh === 'potentiometer' || slug === 'potentiometer' || slug.startsWith('potentiometer-')) {
    const W = 152, H = 162;
    const wiper = p.wiper != null ? p.wiper : 50;
    const rot = -135 + (wiper / 100) * 270;
    const val = L && p.ohms ? L.fmtOhms(p.ohms) : '10 kΩ';
    let s = // 3 vertical metallic pins
      `<rect x="44" y="112" width="7" height="38" rx="1.5" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
      `<rect x="72" y="112" width="7" height="38" rx="1.5" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
      `<rect x="100" y="112" width="7" height="38" rx="1.5" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
      // Blue/silver rotary RV09 body + knurled shaft
      `<circle cx="76" cy="64" r="46" fill="#1F5CB8" stroke="#113875" stroke-width="1.5"/>` +
      `<circle cx="76" cy="64" r="38" fill="url(#hw-metal-h)" stroke="#68707E" stroke-width="1.2"/>` +
      `<circle cx="76" cy="64" r="24" fill="url(#hw-gold)" stroke="#8A6112" stroke-width="1"/>` +
      `<g transform="rotate(${rot.toFixed(1)} 76 64)"><circle cx="76" cy="64" r="18" fill="url(#hw-can-top)" stroke="#4C5462" stroke-width="1.2"/>` +
      `<line x1="76" y1="64" x2="76" y2="48" stroke="#FF9F0A" stroke-width="4" stroke-linecap="round"/></g>` +
      `<text x="76" y="100" text-anchor="middle" fill="#1A1D24" font-family="monospace" font-size="8.5" font-weight="800">B${esc(val.replace(/\s+/g, ''))}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pushbutton' || slug.startsWith('switch-')) {
    const W = 156, H = 136;
    const capName = (specVal(c, 'cap color') || 'black').toLowerCase();
    const capCol = CAP_COLOR_HEX[capName] || '#23262D';
    if (/dip-4|dip-8/.test(slug)) {
      const nSw = /dip-8/.test(slug) ? 8 : 4;
      const bw = 24 + nSw * 14;
      const x0 = (W - bw) / 2;
      let s = `<rect x="${x0}" y="26" width="${bw}" height="74" rx="4" fill="url(#hw-pcb-red)" stroke="#751015" stroke-width="1.3"/>`;
      for (let i = 0; i < nSw; i++) {
        const sx = x0 + 12 + i * 14;
        s += `<rect x="${sx}" y="42" width="9" height="36" rx="1.5" fill="#171A21"/>` +
          `<rect x="${sx + 1}" y="${i % 2 === 0 ? 44 : 60}" width="7" height="15" rx="1" fill="#F2F5FA"/>` +
          `<text x="${sx + 4.5}" y="92" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="7">${i + 1}</text>`;
      }
      s += `<text x="${x0 + 14}" y="38" fill="#FFFFFF" font-family="monospace" font-size="7" font-weight="800">ON ↑</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/slide/.test(slug)) {
      let s = `<rect x="28" y="34" width="100" height="44" rx="4" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.3"/>` +
        `<rect x="44" y="46" width="68" height="20" rx="2" fill="#171A21"/>` +
        `<rect x="48" y="48" width="26" height="16" rx="2" fill="${capCol}" stroke="#7A8291"/>` +
        `<rect x="48" y="78" width="6" height="24" fill="url(#hw-metal-v)"/><rect x="75" y="78" width="6" height="24" fill="url(#hw-metal-v)"/><rect x="102" y="78" width="6" height="24" fill="url(#hw-metal-v)"/>`;
      return { w: W, h: H, svg: s };
    }
    let s = // 4 bent gull-wing tactile leads
      `<rect x="18" y="36" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/><rect x="18" y="86" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/>` +
      `<rect x="118" y="36" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/><rect x="118" y="86" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/>` +
      `<rect x="34" y="20" width="88" height="88" rx="8" fill="url(#hw-metal-h)" stroke="#5E6674" stroke-width="1.4"/>` +
      `<circle cx="46" cy="32" r="5" fill="#23262E"/><circle cx="110" cy="32" r="5" fill="#23262E"/>` +
      `<circle cx="46" cy="96" r="5" fill="#23262E"/><circle cx="110" cy="96" r="5" fill="#23262E"/>` +
      `<circle cx="78" cy="64" r="24" fill="${capCol}" stroke="rgba(0,0,0,.45)" stroke-width="1.5"/>` +
      `<circle cx="78" cy="64" r="18" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'diode-1n4148' || slug.startsWith('diode-') || slug.startsWith('zener-diode-')) {
    const W = 220, H = 96;
    const isGlass = /1n4148|do-35|bzx55/i.test(slug + pkg);
    const isSmd = /sma|sod-123/i.test(pkg || slug);
    const code = (specVal(c, 'type') || specVal(c, 'zener') || '1N4148').slice(0, 10);
    if (isSmd) {
      let s = `<rect x="34" y="24" width="152" height="46" rx="4" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="54" y="20" width="112" height="54" rx="4" fill="url(#hw-ic)" stroke="#484E5A"/>` +
        `<rect x="140" y="21" width="14" height="52" fill="#D5DBE4"/>` +
        `<text x="98" y="52" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="12" font-weight="700">${esc(code)}</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<line x1="14" y1="48" x2="64" y2="48" stroke="url(#hw-metal-h)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<line x1="156" y1="48" x2="206" y2="48" stroke="url(#hw-metal-h)" stroke-width="5.5" stroke-linecap="round"/>` +
      (isGlass
        ? `<rect x="62" y="28" width="96" height="40" rx="18" fill="#E87C38" opacity=".88" stroke="#9C4312" stroke-width="1.3"/>` +
          `<rect x="132" y="28" width="14" height="40" fill="#17191E"/>` +
          `<path d="M74 35 H144" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".38"/>`
        : `<rect x="62" y="26" width="96" height="44" rx="8" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="1.3"/>` +
          `<rect x="134" y="27" width="14" height="42" fill="#D5DBE4"/>` +
          `<text x="100" y="53" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="11" font-weight="700">${esc(code)}</text>`) +
      (inStudio ? '' : `<text x="110" y="88" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">A (+) ──▷|── K (−) · ${esc(code)}</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'lm7805' || slug === 'ds18b20' || slug === 'transistor-2n2222' || slug === 'tl431' || slug === 'a3144-hall' || slug.startsWith('transistor-')) {
    const isTo220 = slug === 'lm7805' || /to-220/i.test(pkg || slug);
    const isSot23 = /sot-23/i.test(pkg || slug);
    const lbl = slug === 'lm7805' ? 'L7805CV' : slug === 'ds18b20' ? 'DS18B20' : slug === 'tl431' ? 'TL431' : slug === 'a3144-hall' ? 'A3144' : (specVal(c, 'device') || '2N2222');
    if (isSot23) {
      const W = 156, H = 122;
      let s = `<rect x="68" y="14" width="20" height="22" fill="url(#hw-metal-h)"/>` +
        `<rect x="38" y="82" width="20" height="22" fill="url(#hw-metal-h)"/><rect x="98" y="82" width="20" height="22" fill="url(#hw-metal-h)"/>` +
        `<rect x="28" y="34" width="100" height="50" rx="5" fill="url(#hw-ic)" stroke="#4D5462" stroke-width="1.3"/>` +
        `<text x="78" y="64" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="13" font-weight="800">${esc(lbl)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (isTo220) {
      const W = 148, H = 186;
      let s = `<rect x="36" y="8" width="76" height="44" rx="5" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.3"/>` +
        `<circle cx="74" cy="28" r="11" fill="#171A21" stroke="#626A78" stroke-width="1.2"/>` +
        `<rect x="30" y="50" width="88" height="72" rx="4" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="1.3"/>` +
        `<text x="74" y="86" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="13.5" font-weight="800">${esc(lbl)}</text>` +
        `<text x="74" y="104" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="8.5">TO-220</text>` +
        `<rect x="44" y="122" width="7" height="54" fill="url(#hw-metal-v)"/><rect x="70" y="122" width="7" height="54" fill="url(#hw-metal-v)"/><rect x="96" y="122" width="7" height="54" fill="url(#hw-metal-v)"/>`;
      return { w: W, h: H, svg: s };
    }
    const W = 148, H = 160;
    let s = `<rect x="46" y="100" width="6" height="50" fill="url(#hw-metal-v)"/><rect x="71" y="100" width="6" height="50" fill="url(#hw-metal-v)"/><rect x="96" y="100" width="6" height="50" fill="url(#hw-metal-v)"/>` +
      `<path d="M36 102 V60 A38 36 0 0 1 112 60 V102 Z" fill="url(#hw-ic)" stroke="#4C5362" stroke-width="1.4"/>` +
      `<text x="74" y="76" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="11.5" font-weight="800">${esc(lbl)}</text>` +
      `<text x="74" y="92" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="8">TO-92</text>`;
    return { w: W, h: H, svg: s };
  }

  // All DIP / SOIC / TSSOP ICs (NE555, LM358, LM393, 24C02, 74HC595, 74HC165, L293D, MCP23017, Logic ICs, Op-Amps, Comparators, bare ATmega328P)
  if (/^(ne555|lm358|lm393|24c02|sn74hc595|74hc165|l293d|mcp23017|logic-ic-|opamp-|comparator-|board-atmega328p)/.test(slug)) {
    const nPins = Math.max(8, (c.pins || []).length || 8);
    const side = Math.ceil(nPins / 2);
    const isSoic = /soic|tssop/i.test(pkg || slug);
    const W = 136, H = Math.max(126, 32 + side * 16);
    const dev = specVal(c, 'device') || (slug === 'ne555' ? 'NE555P' : slug === 'sn74hc595' ? '74HC595' : slug === '74hc165' ? '74HC165' : slug === 'l293d' ? 'L293D' : slug === 'mcp23017' ? 'MCP23017' : slug === '24c02' ? 'AT24C02' : slug === 'lm358' ? 'LM358N' : slug === 'lm393' ? 'LM393N' : 'ATMEGA328P');
    let sub = isSoic ? (pkg || 'SOIC') : `DIP-${nPins}`;
    if (live.showReadout && st.freq) sub = st.freq.toFixed(2) + ' Hz';
    const icW = isSoic ? 72 : 88;
    const s = icChip((W - icW) / 2, 12, icW, H - 24, dev, sub, side, isSoic ? 'soic' : 'dip');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'power-transformer' || slug === 'ferrite-bead' || slug === 'varistor-mov') {
    const W = 180, H = 136;
    if (slug === 'ferrite-bead') {
      let s = `<line x1="12" y1="68" x2="168" y2="68" stroke="url(#hw-metal-h)" stroke-width="6"/>` +
        `<ellipse cx="90" cy="68" rx="48" ry="32" fill="url(#hw-ic)" stroke="#5A6372" stroke-width="1.5"/>` +
        `<ellipse cx="90" cy="68" rx="14" ry="9" fill="#0D0F14"/>`;
      return { w: W, h: H, svg: s };
    }
    if (slug === 'varistor-mov') {
      let s = `<rect x="64" y="96" width="5.5" height="32" fill="url(#hw-metal-v)"/><rect x="110" y="96" width="5.5" height="32" fill="url(#hw-metal-v)"/>` +
        `<circle cx="90" cy="56" r="44" fill="url(#hw-servo-blue)" stroke="#133D82" stroke-width="1.5"/>` +
        `<text x="90" y="54" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="12" font-weight="800">14D431K</text>` +
        `<text x="90" y="72" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="9">275V MOV</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<rect x="34" y="24" width="112" height="86" rx="5" fill="#464E5D" stroke="#6E7785" stroke-width="1.5"/>` +
      `<rect x="58" y="38" width="64" height="58" rx="3" fill="url(#hw-copper)" stroke="#6B370E"/>` +
      `<line x1="34" y1="42" x2="146" y2="42" stroke="#232730" stroke-width="2.5"/><line x1="34" y1="92" x2="146" y2="92" stroke="#232730" stroke-width="2.5"/>` +
      `<path d="M58 24 V8 M122 24 V8" stroke="#D9342B" stroke-width="4"/><path d="M58 110 V126 M122 110 V126" stroke="#1F6ED4" stroke-width="4"/>`;
    return { w: W, h: H, svg: s };
  }

  /* ================= 5. POWER & WIRELESS MODULES ================= */
  if (beh === 'battery' || slug === 'cell-18650' || slug.startsWith('battery-')) {
    if (/cr2032/i.test(slug)) {
      const W = 148, H = 148;
      let s = `<circle cx="74" cy="74" r="58" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="2"/>` +
        `<circle cx="74" cy="74" r="50" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="1"/>` +
        `<text x="74" y="56" text-anchor="middle" fill="#2A303B" font-family="sans-serif" font-size="16" font-weight="800">+</text>` +
        `<text x="74" y="78" text-anchor="middle" fill="#2A303B" font-family="monospace" font-size="14" font-weight="800">CR2032</text>` +
        `<text x="74" y="96" text-anchor="middle" fill="#525B6B" font-family="monospace" font-size="9">3V LITHIUM</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/9v/i.test(slug)) {
      const W = 136, H = 176;
      let s = `<rect x="26" y="24" width="84" height="140" rx="8" fill="#181B22" stroke="#5A6372" stroke-width="1.4"/>` +
        `<rect x="26" y="24" width="84" height="44" rx="6" fill="url(#hw-gold)"/>` +
        `<circle cx="48" cy="14" r="8" fill="url(#hw-metal-h)" stroke="#5A6372"/><polygon points="88,6 96,11 96,19 88,24 80,19 80,11" fill="url(#hw-metal-h)" stroke="#5A6372"/>` +
        `<text x="68" y="106" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="22" font-weight="800">9V</text>` +
        `<text x="68" y="126" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">ALKALINE</text>`;
      return { w: W, h: H, svg: s };
    }
    const W = 224, H = 104;
    const isPack = slug.startsWith('battery-pack-');
    const col = /lifepo4/i.test(slug) ? '#1B8A5A' : /nimh/i.test(slug) ? '#29A84C' : /alkaline/i.test(slug) ? '#C98A1B' : '#2563A8';
    const lbl = isPack ? (specVal(c, 'configuration') || '2S Li-ion') : (specVal(c, 'size') || '18650');
    const vLbl = specVal(c, 'nominal voltage') || '3.7 V';
    let s = `<rect x="20" y="22" width="176" height="58" rx="${isPack ? 8 : 26}" fill="${col}" stroke="rgba(255,255,255,.28)" stroke-width="1.4"/>` +
      `<rect x="20" y="22" width="176" height="58" rx="${isPack ? 8 : 26}" fill="url(#hw-sheen)"/>` +
      `<rect x="194" y="38" width="14" height="26" rx="3" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
      `<text x="108" y="48" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="13" font-weight="800">${esc(lbl)} · ${esc(vLbl)}</text>` +
      `<text x="108" y="66" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="9">${esc(specVal(c, 'capacity') || specVal(c, 'chemistry') || 'Li-ion 2600mAh')}</text>` +
      `<text x="34" y="56" fill="#FFFFFF" font-family="monospace" font-size="16" font-weight="800">−</text>` +
      `<text x="180" y="56" fill="#FFFFFF" font-family="monospace" font-size="16" font-weight="800">+</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tp4056') {
    const W = 180, H = 122;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += usb(-3, 40, 26, 42, 'usb-c');
    s += icChip(46, 42, 34, 30, 'TP4056', '', 4, 'soic');
    s += icChip(102, 34, 24, 20, '8205A', '', 3, 'soic') + icChip(102, 66, 22, 18, 'DW01', '', 3, 'soic');
    s += smdLed(36, 24, '#FF453A', true, 'CHRG') + smdLed(36, 96, '#0A84FF', false, 'STDBY');
    s += hdr(W - 14, 20, 4, 20, true, 'cast');
    s += `<text x="90" y="112" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="8.5" font-weight="700">1A Li-ion CHARGER</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hc-05') {
    const W = 148, H = 224;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    // Green HC-05 daughterboard soldered on blue carrier
    s += `<rect x="18" y="10" width="112" height="148" rx="4" fill="url(#hw-pcb-green)" stroke="#8AE8AE" stroke-width="1"/>` +
      `<path d="M36 44 V18 H54 V38 H72 V18 H90 V38 H108 V18" fill="none" stroke="url(#hw-gold)" stroke-width="3"/>` +
      icChip(32, 62, 38, 38, 'BC417', 'BT2.0', 6, 'qfn') +
      icChip(84, 66, 32, 26, 'FLASH', '', 4, 'soic') +
      xtal(56, 118, 32, 11, '26.0M');
    s += tact(24, 172, 16, 16, '#1B1E24', 'KEY') + smdLed(106, 178, '#FF453A', running, 'LED');
    s += hdr(24, H - 14, 6, 17, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'gps-neo6m' || /sensor-module-gps/.test(slug)) {
    const W = 210, H = 136;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(14, 14, 4) + hole(W - 14, 14, 4) + hole(14, H - 14, 4) + hole(W - 14, H - 14, 4);
    // Square ceramic GPS patch antenna with centered gold feed point
    s += `<rect x="20" y="20" width="84" height="84" rx="5" fill="#F0EBE0" stroke="#A69F8F" stroke-width="1.4"/>` +
      `<path d="M20 62 H104 M62 20 V104" stroke="#CCC4B2" stroke-width="1"/><circle cx="62" cy="62" r="5" fill="url(#hw-gold)"/>`;
    // Silver u-blox NEO-6M RF shield + coin backup cell
    s += `<rect x="118" y="24" width="66" height="50" rx="3" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<text x="151" y="47" text-anchor="middle" fill="#1C212B" font-family="sans-serif" font-size="8.5" font-weight="800">u-blox</text>` +
      `<text x="151" y="61" text-anchor="middle" fill="#323845" font-family="monospace" font-size="8.5" font-weight="700">NEO-6M</text>` +
      `<circle cx="151" cy="96" r="14" fill="url(#hw-can-top)" stroke="#68707E"/>`;
    s += hdr(44, H - 14, 4, 18, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'rfid-rc522' || /sensor-module-rfid/.test(slug)) {
    const W = 160, H = 220;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(16, 16, 4.5) + hole(W - 16, 16, 4.5) + hole(16, H - 16, 4.5) + hole(W - 16, H - 16, 4.5);
    // Iconic concentric PCB copper loop antenna traces!
    for (let i = 0; i < 4; i++) {
      s += `<rect x="${14 + i * 6}" y="${16 + i * 6}" width="${132 - i * 12}" height="${124 - i * 12}" rx="${10 - i}" fill="none" stroke="#64B5FF" stroke-opacity=".5" stroke-width="2.2"/>`;
    }
    // Contactless wave icon + MFRC522 QFN
    s += `<path d="M68 62 A18 18 0 0 1 92 62 M73 70 A11 11 0 0 1 87 70 M78 78 A4 4 0 0 1 82 78" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>`;
    s += icChip(64, 148, 32, 32, 'RC522', '', 6, 'qfn');
    s += xtal(24, 160, 26, 9, '27.12') + smdLed(124, 164, '#FF453A', true, 'PWR');
    s += hdr(24, H - 14, 8, 14, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ds3231') {
    const W = 200, H = 128;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(14, 14, 4) + hole(W - 14, 14, 4) + hole(14, H - 14, 4) + hole(W - 14, H - 14, 4);
    // Large brushed-steel CR2032 coin holder on right
    s += `<circle cx="144" cy="64" r="42" fill="#171A21" stroke="#68707E" stroke-width="1.5"/>` +
      `<circle cx="144" cy="64" r="34" fill="url(#hw-can-top)" stroke="#7A8291"/>` +
      `<text x="144" y="68" text-anchor="middle" fill="#2A303B" font-family="monospace" font-size="9.5" font-weight="800">CR2032</text>`;
    s += icChip(30, 28, 48, 32, 'DS3231', 'SN', 8, 'soic') + icChip(36, 74, 34, 24, '24C32', '', 4, 'soic');
    s += hdr(4, 24, 6, 13, true, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sx1278' || slug === 'sim800l' || slug === 'w5500' || slug === 'sd-card-module' || slug === 'ft232r') {
    const W = 160, H = 180;
    if (slug === 'w5500') {
      let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
      s += `<rect x="34" y="6" width="92" height="72" rx="4" fill="url(#hw-rf-can)" stroke="#626A78" stroke-width="1.4"/>` +
        `<text x="80" y="44" text-anchor="middle" fill="#2A303B" font-family="monospace" font-size="9.5" font-weight="800">RJ45 MagJack</text>` +
        `<rect x="44" y="14" width="12" height="8" rx="1" fill="#30D158"/><rect x="104" y="14" width="12" height="8" rx="1" fill="#FFD60A"/>` +
        icChip(54, 96, 52, 52, 'W5500', 'TCP/IP', 8, 'qfp') + xtal(16, 114, 26, 10, '25M');
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sd-card-module') {
      let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
      s += `<rect x="24" y="12" width="112" height="96" rx="4" fill="url(#hw-rf-can)" stroke="#626A78" stroke-width="1.4"/>` +
        `<rect x="36" y="24" width="88" height="72" rx="2" fill="none" stroke="#6E7785" stroke-dasharray="5 3"/>` +
        `<text x="80" y="64" text-anchor="middle" fill="#2A303B" font-family="monospace" font-size="11" font-weight="800">microSD</text>` +
        icChip(36, 122, 42, 24, 'LVC125', '', 6, 'soic') + `<rect x="96" y="124" width="26" height="18" rx="2" fill="url(#hw-ic)"/>` +
        hdr(32, H - 14, 6, 16, false, 'male');
      return { w: W, h: H, svg: s };
    }
    if (slug === 'ft232r') {
      let s = pcbBoard(W, H, 'hw-pcb-red', 6);
      s += usb(W / 2 - 20, -3, 40, 28, 'micro') +
        icChip(46, 52, 68, 56, 'FT232RL', 'USB-UART', 10, 'soic') +
        `<rect x="52" y="124" width="56" height="16" rx="2" fill="#E8B923" stroke="#8C6B08"/><text x="80" y="135" text-anchor="middle" fill="#2A2004" font-family="monospace" font-size="7.5" font-weight="800">3.3V / 5V</text>` +
        smdLed(28, 72, '#FF9F0A', running, 'TX') + smdLed(28, 88, '#30D158', false, 'RX') +
        hdr(32, H - 14, 6, 16, false, 'male');
      return { w: W, h: H, svg: s };
    }
    const isSim = slug === 'sim800l';
    let s = pcbBoard(W, H, isSim ? 'hw-pcb-red' : 'hw-pcb-green', 6);
    s += `<rect x="30" y="34" width="100" height="92" rx="4" fill="url(#hw-rf-can)" stroke="#626A78" stroke-width="1.3"/>` +
      `<text x="80" y="76" text-anchor="middle" fill="#1C212B" font-family="monospace" font-size="11" font-weight="800">${isSim ? 'SIM800L' : 'Ra-02'}</text>` +
      `<text x="80" y="94" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="8">${isSim ? 'GSM / GPRS' : 'SX1278 LoRa'}</text>` +
      `<circle cx="122" cy="18" r="9" fill="url(#hw-gold)" stroke="#75520D"/><circle cx="122" cy="18" r="3" fill="#171A21"/>` +
      hdr(4, 34, 6, 18, true, 'cast') + hdr(W - 12, 34, 6, 18, true, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'breadboard-830') {
    const W = 280, H = 130;
    let s = `<rect x="4" y="6" width="272" height="118" rx="8" fill="#EEF0F4" stroke="#B8C0CC" stroke-width="1.4"/>` +
      `<line x1="16" y1="16" x2="264" y2="16" stroke="#D9342B" stroke-width="2"/><line x1="16" y1="24" x2="264" y2="24" stroke="#1F6ED4" stroke-width="2"/>` +
      `<line x1="16" y1="106" x2="264" y2="106" stroke="#D9342B" stroke-width="2"/><line x1="16" y1="114" x2="264" y2="114" stroke="#1F6ED4" stroke-width="2"/>` +
      `<rect x="16" y="60" width="248" height="10" rx="3" fill="#D5DAE3"/>`;
    for (let c2 = 0; c2 < 24; c2++) for (let r2 = 0; r2 < 5; r2++) {
      const x = 22 + c2 * 10;
      s += `<rect x="${x}" y="${32 + r2 * 5.2}" width="3" height="3" fill="#2C303A"/><rect x="${x}" y="${74 + r2 * 5.2}" width="3" height="3" fill="#2C303A"/>`;
    }
    return { w: W, h: H, svg: s };
  }

  /* ================= 6. SMART HARDWARE FALLBACK (never a generic circle-box!) ================= */
  // For any remaining variant, render a realistic breakout PCB matching its pin count & family metadata
  const W = 176, H = 136;
  const nP = (c && c.pins && c.pins.length) || 4;
  const shortNm = name.split('—')[0].split('(')[0].trim().slice(0, 16);
  const grad = c && c.cat === 'Microcontrollers' ? 'hw-pcb-teal' : c && c.cat === 'Sensors' ? 'hw-pcb-purple' : c && c.cat === 'Power & Modules' ? 'hw-pcb-blue' : 'hw-pcb-black';
  let s = pcbBoard(W, H, grad, 7);
  s += hole(16, 16, 4.5) + hole(W - 16, 16, 4.5);
  s += icChip(W / 2 - 26, 30, 52, 42, shortNm.slice(0, 8).toUpperCase(), '', Math.min(6, Math.max(3, Math.ceil(nP / 2))), 'qfn');
  s += smd(24, 52, 12, 5, '#C88D48') + smd(140, 52, 12, 5, '#1D2027') + smdLed(32, 34, '#30D158', true);
  s += `<text x="${W / 2}" y="102" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${esc(shortNm)}</text>`;
  s += hdr(Math.max(18, (W - Math.min(8, nP) * 16) / 2), H - 14, Math.min(8, nP), 16, false, 'cast');
  return { w: W, h: H, svg: s };
}

const _svgCache = new Map();
const _SVG_CACHE_MAX = 240;

/**
 * Renders the hardware SVG scaled cleanly into any (x, y, w, h) bounding box, preserving aspect ratio
 * (or filling the exact box when fit='stretch', e.g., inside Circuit Studio where pins sit on def.w/def.h).
 * Also returns the exact drawn box { dx, dy, bw, bh } so Studio can draw seamless metallic lead bridges.
 */
export function renderHardwareLayout(c, opts = {}) {
  const { x = 0, y = 0, w = 200, h = 150, fit = 'contain', live = {} } = opts;
  const art = buildHardwareCanvas(c, live);
  if (fit === 'stretch') {
    const sx = w / art.w, sy = h / art.h;
    return {
      dx: x, dy: y, bw: w, bh: h,
      svg: `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${sx.toFixed(4)},${sy.toFixed(4)})" pointer-events="none">${art.svg}</g>`
    };
  }
  const sc = Math.min(w / art.w, h / art.h);
  const bw = art.w * sc, bh = art.h * sc;
  const dx = x + (w - bw) / 2;
  const dy = y + (h - bh) / 2;
  return {
    dx, dy, bw, bh,
    svg: `<g transform="translate(${dx.toFixed(1)},${dy.toFixed(1)}) scale(${sc.toFixed(4)})" pointer-events="none">${art.svg}</g>`
  };
}

export function renderHardwareInner(c, opts = {}) {
  return renderHardwareLayout(c, opts).svg;
}

/**
 * Standalone self-contained photorealistic SVG string for Infobox, MiniSim, and cards (LRU cached for static views).
 */
export function renderHardwareSvg(c, opts = {}) {
  const W = opts.width || 280;
  const H = opts.height || 168;
  const pad = opts.pad != null ? opts.pad : 12;
  const isStatic = !opts.live || Object.keys(opts.live).length === 0;
  const cacheKey = isStatic && c && c.slug ? `${c.slug}|${W}|${H}|${pad}` : '';
  if (cacheKey && _svgCache.has(cacheKey)) {
    const hit = _svgCache.get(cacheKey);
    _svgCache.delete(cacheKey);
    _svgCache.set(cacheKey, hit);
    return hit;
  }
  const inner = renderHardwareInner(c, { x: pad, y: pad, w: W - pad * 2, h: H - pad * 2, fit: 'contain', live: opts.live || {} });
  const out = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc((c && c.name) || 'Component')} hardware diagram" xmlns="http://www.w3.org/2000/svg">` +
    `<defs>${HARDWARE_DEFS}</defs>` +
    `<g filter="url(#hw-shadow)">${inner}</g></svg>`;
  if (cacheKey) {
    if (_svgCache.size >= _SVG_CACHE_MAX) _svgCache.delete(_svgCache.keys().next().value);
    _svgCache.set(cacheKey, out);
  }
  return out;
}

export function hardwareNativeSize(c, live = {}) {
  const art = buildHardwareCanvas(c, live);
  return { w: art.w, h: art.h };
}
