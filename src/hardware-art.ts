// @ts-nocheck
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
  '<linearGradient id="hw-dht11" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1AA3DC"/><stop offset="55%" stop-color="#119BD3"/><stop offset="100%" stop-color="#0B6FA8"/></linearGradient>' +
  '<linearGradient id="hw-pms-cyan" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#37B6E8"/><stop offset="55%" stop-color="#1593C4"/><stop offset="100%" stop-color="#0B6E96"/></linearGradient>' +
  '<linearGradient id="hw-lcd" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#A9D446"/><stop offset="55%" stop-color="#8EBA31"/><stop offset="100%" stop-color="#729B21"/></linearGradient>' +
  '<linearGradient id="hw-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity=".18"/><stop offset="45%" stop-color="#ffffff" stop-opacity="0"/><stop offset="100%" stop-color="#000000" stop-opacity=".22"/></linearGradient>' +
  '<radialGradient id="hw-can-top"><stop offset="0%" stop-color="#F6F8FB"/><stop offset="68%" stop-color="#C8CFD9"/><stop offset="100%" stop-color="#7C8492"/></radialGradient>' +
  '<radialGradient id="hw-fresnel" cx="42%" cy="38%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="58%" stop-color="#EFEAD8"/><stop offset="100%" stop-color="#CFC6AE"/></radialGradient>' +
  '<radialGradient id="hw-ground" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#000000" stop-opacity=".34"/><stop offset="70%" stop-color="#000000" stop-opacity=".14"/><stop offset="100%" stop-color="#000000" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="hw-ceramic" cx="38%" cy="32%"><stop offset="0%" stop-color="#F2C88B"/><stop offset="60%" stop-color="#D99C52"/><stop offset="100%" stop-color="#A66E2D"/></radialGradient>' +
  '<pattern id="hw-mesh" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.2" fill="#232831" opacity=".78"/></pattern>' +
  '<filter id="hw-shadow" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-opacity=".35"/></filter>';

/* ---------- Tiny reusable photorealistic board primitives ---------- */
const hole = (x, y, r = 5.5) =>
  `<circle cx="${x}" cy="${y}" r="${r + 1.6}" fill="#C8CFD9" stroke="#6E7785" stroke-width="0.55"/>` +
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#14171D" stroke="#4A515C" stroke-width="0.5"/>`;

const smd = (x, y, w, h, body = '#1C1F26', vert = false) => vert
  ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.8" fill="url(#hw-metal-h)"/>` +
    `<rect x="${x}" y="${y + h * 0.22}" width="${w}" height="${h * 0.56}" fill="${body}"/>`
  : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.8" fill="url(#hw-metal-v)"/>` +
    `<rect x="${x + w * 0.22}" y="${y}" width="${w * 0.56}" height="${h}" fill="${body}"/>`;

const smdLed = (x, y, col, on = false, lbl = '') =>
  `<rect x="${x - 3.5}" y="${y - 2.2}" width="7" height="4.4" rx="0.8" fill="url(#hw-metal-v)"/>` +
  `<rect x="${x - 2}" y="${y - 1.8}" width="4" height="3.6" rx="0.6" fill="${col}" opacity="${on ? 1 : 0.42}"/>` +
  (on ? `<circle cx="${x}" cy="${y}" r="6.5" fill="${col}" opacity="0.38"/>` : '') +
  (lbl ? `<text x="${x + 6}" y="${y + 2}" fill="#E6ECF2" font-size="5.5" font-family="monospace" opacity=".85">${lbl}</text>` : '');

const tact = (x, y, w = 14, h = 14, cap = '#1B1E24', lbl = '') =>
  // Real 6mm tact: BLACK plastic body frame, silver top plate inset ~0.85x, plunger Ø~0.55x body, SMT feet peeking on two sides
  `<rect x="${x + 2}" y="${y + 3}" width="${w}" height="${h}" rx="2" fill="#000000" opacity=".28"/>` +
  `<rect x="${x - 2}" y="${y + h * 0.3}" width="3" height="${h * 0.16}" fill="url(#hw-metal-v)"/><rect x="${x + w - 1}" y="${y + h * 0.3}" width="3" height="${h * 0.16}" fill="url(#hw-metal-v)"/>` +
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#17191E" stroke="#323740" stroke-width="0.7"/>` +
  `<rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" rx="1.5" fill="url(#hw-metal-h)" stroke="#5F6775" stroke-width="0.6"/>` +
  `<circle cx="${x + 4.6}" cy="${y + 4.6}" r="1.1" fill="#323740"/><circle cx="${x + w - 4.6}" cy="${y + 4.6}" r="1.1" fill="#323740"/>` +
  `<circle cx="${x + 4.6}" cy="${y + h - 4.6}" r="1.1" fill="#323740"/><circle cx="${x + w - 4.6}" cy="${y + h - 4.6}" r="1.1" fill="#323740"/>` +
  `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.27}" fill="${cap}" stroke="rgba(0,0,0,.45)" stroke-width="0.7"/>` +
  (lbl ? `<text x="${x + w / 2}" y="${y - 2.5}" text-anchor="middle" fill="#E6ECF2" font-size="6" font-family="monospace" font-weight="700">${lbl}</text>` : '');

const usb = (x, y, w, h, kind = 'micro') => {
  if (kind === 'micro-top') {
    // TOP face of Micro-B SMT shell (board photos): plain brushed steel, small side dimples at the front corners, tongue hint at tip
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.8"/>` +
      `<rect x="${x + w * 0.06}" y="${y + h * 0.16}" width="${w * 0.1}" height="${h * 0.2}" rx="1" fill="#7B8392"/>` +
      `<rect x="${x + w * 0.84}" y="${y + h * 0.16}" width="${w * 0.1}" height="${h * 0.2}" rx="1" fill="#7B8392"/>` +
      `<rect x="${x + w * 0.4}" y="${y + h - 4}" width="${w * 0.2}" height="3.5" fill="#2B2F37"/>`;
  }
  if (kind === 'mini-top') {
    // TOP face of Mini-B (photo-faithful): bevelled shell protruding past board edge, DARK mouth cavity at the
    // protruding end with the U-shaped spring tongue INSIDE it (small), side solder tabs at the base corners ON the board.
    return `<path d="M${x + w * 0.14} ${y} H${x + w * 0.86} L${x + w} ${y + h * 0.3} V${y + h} H${x} V${y + h * 0.3} Z" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.8"/>` +
      `<path d="M${x + w * 0.22} ${y + h * 0.12} H${x + w * 0.78} L${x + w * 0.84} ${y + h * 0.32} V${y + h * 0.62} H${x + w * 0.16} V${y + h * 0.32} Z" fill="#171A20"/>` +
      `<path d="M${x + w * 0.38} ${y + h * 0.58} V${y + h * 0.3} Q${x + w * 0.38} ${y + h * 0.22} ${x + w * 0.5} ${y + h * 0.22} Q${x + w * 0.62} ${y + h * 0.22} ${x + w * 0.62} ${y + h * 0.3} V${y + h * 0.58}" fill="none" stroke="#9AA3B2" stroke-width="1.8"/>` +
      `<rect x="${x - 3}" y="${y + h - 6}" width="${w * 0.26}" height="5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.5"/><rect x="${x + w * 0.77}" y="${y + h - 6}" width="${w * 0.26}" height="5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.5"/>`;
  }
  if (kind === 'usb-a') {
    // USB-A receptacle front: metal shell, WHITE (USB 2.0) tongue bar in the LOWER half, 4 gold contacts on its top surface at the front edge
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.9"/>` +
      `<rect x="${x + 5}" y="${y + 4}" width="${w - 10}" height="${h - 8}" rx="2" fill="#454C59"/>` +
      `<rect x="${x + w * 0.2}" y="${y + h * 0.52}" width="${w * 0.6}" height="${h * 0.36}" rx="2" fill="#E8ECF2" stroke="#9AA3B2" stroke-width="0.6"/>` +
      [0, 1, 2, 3].map((i) => `<rect x="${x + w * 0.27 + i * w * 0.13}" y="${y + h * 0.46}" width="${w * 0.07}" height="${h * 0.1}" fill="url(#hw-gold)"/>`).join('');
  }
  if (kind === 'usb-b') {
    // USB-B front: chamfers on the TOP TWO corners only, dark cavity, blocky stepped tongue filling the lower 2/3 with 4 gold contacts on top
    const c = Math.min(w, h) * 0.2;
    return `<path d="M${x + c} ${y} H${x + w - c} L${x + w} ${y + c} V${y + h} H${x} V${y + c} Z" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.9"/>` +
      `<path d="M${x + c + 4} ${y + 4} H${x + w - c - 4} L${x + w - 4} ${y + c + 4} V${y + h - 4} H${x + 4} V${y + c + 4} Z" fill="#2B2F37"/>` +
      `<rect x="${x + w * 0.3}" y="${y + h * 0.42}" width="${w * 0.4}" height="${h * 0.5}" fill="#454C59"/>` +
      [0, 1, 2, 3].map((i) => `<rect x="${x + w * 0.34 + i * w * 0.09}" y="${y + h * 0.42}" width="${w * 0.045}" height="${h * 0.1}" fill="url(#hw-gold)"/>`).join('');
  }
  if (kind === 'mini-front') {
    // Mini-B front view: bevelled trapezoid shell + small tongue
    return `<path d="M${x + w * 0.18} ${y} H${x + w * 0.82} L${x + w} ${y + h * 0.45} V${y + h} H${x} V${y + h * 0.45} Z" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.9"/>` +
      `<path d="M${x + w * 0.26} ${y + h * 0.3} H${x + w * 0.74} L${x + w * 0.8} ${y + h * 0.52} V${y + h - 4} H${x + w * 0.2} V${y + h * 0.52} Z" fill="#2B2F37"/>` +
      `<rect x="${x + w * 0.42}" y="${y + h * 0.55}" width="${w * 0.16}" height="${h * 0.3}" fill="#454C59"/>`;
  }
  if (kind === 'mini-b') {
    return `<g transform="translate(${x + w / 2} ${y + h / 2}) rotate(-90)"><rect x="${-h / 2}" y="${-w / 2}" width="${h}" height="${w}" rx="3" fill="url(#hw-metal-h)" stroke="#5B6270" stroke-width="0.9"/><rect x="${-h / 2 + 4}" y="${-w / 2 + 5}" width="${h - 8}" height="${w - 10}" rx="2" fill="#2B2F37"/><path d="M${-h / 2 + 4} ${-w / 2 + 8} L${-h / 2 + 4 + (h - 8) * 0.28} ${-w / 2 + 5} H${h / 2 - 4 - (h - 8) * 0.28} L${h / 2 - 4} ${-w / 2 + 8}" fill="none" stroke="#8E96A4" stroke-width="1.2"/></g>`;
  }
  if (kind === 'usb-c') {
    // Fully oval shell (r = h/2), centred tongue pill ~0.55W x 0.40H with gold contact dashes along its top AND bottom edges
    const pillW = w * 0.55, pillH = h * 0.4, px = x + (w - pillW) / 2, py = y + (h - pillH) / 2;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="url(#hw-metal-v)" stroke="#5B6270" stroke-width="0.9"/>` +
      `<rect x="${px}" y="${py}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="#171A20"/>` +
      [0, 1, 2, 3].map((i) => `<rect x="${px + pillW * (0.14 + i * 0.22)}" y="${py - 1.5}" width="${pillW * 0.1}" height="2" fill="url(#hw-gold)"/><rect x="${px + pillW * (0.14 + i * 0.22)}" y="${py + pillH - 0.5}" width="${pillW * 0.1}" height="2" fill="url(#hw-gold)"/>`).join('');
  }
  // Micro-B default: trapezoid shell (top corners bevelled) + centre tongue — not two dark windows
  return `<path d="M${x + w * 0.16} ${y} H${x + w * 0.84} L${x + w} ${y + h * 0.4} V${y + h} H${x} V${y + h * 0.4} Z" fill="url(#hw-metal-v)" stroke="#5B6270" stroke-width="0.8"/>` +
    `<path d="M${x + w * 0.24} ${y + h * 0.28} H${x + w * 0.76} L${x + w * 0.8} ${y + h * 0.48} V${y + h - 3} H${x + w * 0.2} V${y + h * 0.48} Z" fill="#2B2F37"/>` +
    `<rect x="${x + w * 0.43}" y="${y + h * 0.52}" width="${w * 0.14}" height="${h * 0.32}" fill="#454C59"/>`;
};

const hdr = (x, y, count, pitch, vert = true, kind = 'female') => {
  let out = '';
  const thick = kind === 'cast' ? 8 : 9;
  const len = count * pitch;
  if (kind === 'female' || kind === 'male') {
    // Continuous black spacer strip for BOTH genders (male pins sit ON a strip, not as isolated blocks — CU audio audit)
    out += vert
      ? `<rect x="${x}" y="${y}" width="${thick}" height="${len}" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>`
      : `<rect x="${x}" y="${y}" width="${len}" height="${thick}" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>`;
  }
  for (let i = 0; i < count; i++) {
    const px = vert ? x + thick / 2 : x + (i + 0.5) * pitch;
    const py = vert ? y + (i + 0.5) * pitch : y + thick / 2;
    if (kind === 'female') {
      out += `<rect x="${px - 3.4}" y="${py - 3.4}" width="6.8" height="6.8" rx="0.6" fill="#06070A" stroke="#4D535E" stroke-width="0.4"/><rect x="${px - 1.2}" y="${py + 1.4}" width="2.4" height="1.8" fill="url(#hw-gold)"/>`;
    } else if (kind === 'cast') {
      out += `<circle cx="${px}" cy="${py}" r="3.4" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.45"/>` +
        `<circle cx="${px}" cy="${py}" r="1.6" fill="#171A20"/>`;
    } else if (kind === 'dip') {
      out += `<circle cx="${px}" cy="${py}" r="3.6" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.5"/>` +
        `<rect x="${px - 1.4}" y="${py - 1.4}" width="2.8" height="2.8" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.3"/>`;
    } else if (kind === 'solder') {
      // Bare-board plated hole with silver solder dome: silver ring + dark centre hole (Nano genuine photo)
      out += `<circle cx="${px}" cy="${py}" r="3.8" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.5"/>` +
        `<circle cx="${px}" cy="${py}" r="1.7" fill="#2A2F3A"/>`;
    } else {
      out += `<rect x="${px - 3.3}" y="${py - 3.3}" width="6.6" height="6.6" rx="0.8" fill="#1A1D24" stroke="#323742" stroke-width="0.4"/>` +
        `<rect x="${px - 1.5}" y="${py - 1.5}" width="3" height="3" fill="url(#hw-gold)"/>`;
    }
  }
  return out;
};

const xtal = (x, y, w = 22, h = 9, lbl = '', vert = false) => vert
  ? `<rect x="${x}" y="${y}" width="${h}" height="${w}" rx="${h / 2}" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.7"/>` +
    `<rect x="${x + 1.5}" y="${y + 2}" width="${h - 3}" height="${w - 4}" rx="${(h - 3) / 2}" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="0.5"/>` +
    (lbl ? `<text x="${x + h / 2}" y="${y + w / 2}" text-anchor="middle" dominant-baseline="middle" fill="#3B414C" font-size="${Math.min(5.5, h * 0.6)}" font-family="monospace" font-weight="700" transform="rotate(-90 ${x + h / 2} ${y + w / 2})">${esc(lbl)}</text>` : '')
  : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.7"/>` +
  `<rect x="${x + 2}" y="${y + 1.5}" width="${w - 4}" height="${h - 3}" rx="${(h - 3) / 2}" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="0.5"/>` +
  (lbl ? `<text x="${x + w / 2}" y="${y + h * 0.72}" text-anchor="middle" fill="#3B414C" font-size="${Math.min(5.5, h * 0.6)}" font-family="monospace" font-weight="700">${esc(lbl)}</text>` : '');

const screwBlock = (x, y, count, vert = true, col = '#1F8A4C') => {
  // KF301-class terminal: depth ~1.75x pitch, screw head nearly fills its round well, straight full slot, wire-entry window south of each screw
  const step = 16, depth = 28;
  const w = vert ? depth : count * step + 4;
  const h = vert ? count * step + 4 : depth;
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${col}" stroke="rgba(0,0,0,.4)" stroke-width="0.8"/>`;
  for (let i = 0; i < count; i++) {
    const cx = vert ? x + depth / 2 : x + 2 + (i + 0.5) * step;
    const cy = vert ? y + 2 + (i + 0.5) * step : y + depth / 2;
    out += `<circle cx="${cx}" cy="${cy}" r="7.2" fill="rgba(0,0,0,.28)"/>` +
      `<rect x="${cx - 4}" y="${cy + 7}" width="8" height="4.5" rx="1" fill="#101216" opacity=".85"/>` +
      `<circle cx="${cx}" cy="${cy}" r="6.1" fill="url(#hw-can-top)" stroke="#4C5460" stroke-width="0.7"/>` +
      `<line x1="${cx - 5.2}" y1="${cy}" x2="${cx + 5.2}" y2="${cy}" stroke="#39404A" stroke-width="1.4"/>`;
  }
  return out;
};

const icChip = (x, y, w, h, label, sub = '', sidePins = 4, style = 'dip', notchDir = 'north') => {
  let pins = '';
  const leadW = (style === 'qfn' || style === 'qfn4') ? 3.4 : style === 'tssop' ? 5 : style === 'soic' ? 7 : Math.round(Math.max(6, Math.min(10, w * 0.18)));
  const leadH = style === 'qfn' ? 2.4 : Math.max(2.4, Math.min(4.2, (h - 12) / Math.max(1, sidePins) * 0.24));
  if (sidePins > 0) {
    for (let i = 0; i < sidePins; i++) {
      const py = y + 6 + (i + 0.5) * (h - 12) / sidePins;
      pins += `<rect x="${x - leadW}" y="${py - leadH / 2}" width="${leadW}" height="${leadH}" rx="0.6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.4"/>` +
        `<rect x="${x + w}" y="${py - leadH / 2}" width="${leadW}" height="${leadH}" rx="0.6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.4"/>`;
    }
  }
  if ((style === 'qfp' || style === 'qfn4') && sidePins > 0) {
    for (let i = 0; i < sidePins; i++) {
      const px = x + 6 + (i + 0.5) * (w - 12) / sidePins;
      pins += `<rect x="${px - leadH / 2}" y="${y - leadW}" width="${leadH}" height="${leadW}" rx="0.5" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.4"/>` +
        `<rect x="${px - leadH / 2}" y="${y + h}" width="${leadH}" height="${leadW}" rx="0.5" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.4"/>`;
    }
  }
  const notchW = style === 'dip' ? w * 0.48 : Math.min(14, w * 0.24);
  const notch = style === 'dip'
    ? (notchDir === 'south'
      ? `<path d="M${x + w / 2 - notchW / 2} ${y + h} a${notchW / 2} ${Math.max(3, notchW * 0.38)} 0 0 1 ${notchW} 0" fill="#101216" stroke="#4D535E" stroke-width="0.7"/>`
      : `<path d="M${x + w / 2 - notchW / 2} ${y} a${notchW / 2} ${Math.max(3, notchW * 0.38)} 0 0 0 ${notchW} 0" fill="#101216" stroke="#4D535E" stroke-width="0.7"/>`)
    : '';
  const fs = Math.max(6, Math.min(11, w / Math.max(4, String(label).length) * 1.45));
  const isSouthDip = style === 'dip' && notchDir === 'south';
  const dotCy = isSouthDip ? (y + h - 6 - 0.5 * (h - 12) / sidePins) : ((style === 'dip' || style === 'soic' || style === 'tssop') && sidePins > 0 ? (y + 6 + 0.5 * (h - 12) / sidePins) : (y + 8));
  const dotCx = isSouthDip ? (x + w * 0.28) : (x + Math.max(7, w * 0.28));
  return pins +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${style === 'dip' ? 3 : 2}" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="0.9"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="1.5" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="0.6"/>` +
    notch +
    `<circle cx="${dotCx.toFixed(1)}" cy="${dotCy.toFixed(1)}" r="2.2" fill="#24272F" stroke="#565E6C" stroke-width="0.6"/>` +
    `<text x="${x + w / 2}" y="${y + h / 2 + (sub ? -1 : 3)}" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="${fs.toFixed(1)}" font-weight="700" letter-spacing="0.4">${esc(label)}</text>` +
    (sub ? `<text x="${x + w / 2}" y="${y + h / 2 + 10}" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="${Math.max(5.5, fs * 0.72).toFixed(1)}">${esc(sub)}</text>` : '');
};

/* Seven-segment digit with real segment polygons: lit segments red (opacity by brightness), unlit pale. */
const SEG_MAP = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abcdg', '4': 'fgbc', '5': 'afgcd', '6': 'afedcg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
const sevenSeg = (x, y, w, h, ch, litOp = 0.95) => {
  const t = Math.max(2.5, w * 0.18), my = y + h / 2;
  const polys = {
    a: `${x + 1},${y} ${x + w - 1},${y} ${x + w - t - 1},${y + t} ${x + t + 1},${y + t}`,
    b: `${x + w},${y + 1} ${x + w - t},${y + t + 1} ${x + w - t},${my - 2} ${x + w - 1},${my - 1}`,
    c: `${x + w},${y + h - 1} ${x + w - t},${y + h - t - 1} ${x + w - t},${my + 2} ${x + w - 1},${my + 1}`,
    d: `${x + 1},${y + h} ${x + w - 1},${y + h} ${x + w - t - 1},${y + h - t} ${x + t + 1},${y + h - t}`,
    e: `${x},${y + h - 1} ${x + t},${y + h - t - 1} ${x + t},${my + 2} ${x + 1},${my + 1}`,
    f: `${x},${y + 1} ${x + t},${y + t + 1} ${x + t},${my - 2} ${x + 1},${my - 1}`,
    g: `${x + 1},${my} ${x + t + 1},${my - t * 0.6} ${x + w - t - 1},${my - t * 0.6} ${x + w - 1},${my} ${x + w - t - 1},${my + t * 0.6} ${x + t + 1},${my + t * 0.6}`
  };
  const lit = SEG_MAP[String(ch)] || '';
  return Object.keys(polys).map((k) => lit.includes(k)
    ? `<polygon points="${polys[k]}" fill="#FF453A" opacity="${litOp}"/>`
    : `<polygon points="${polys[k]}" fill="#C9CED6" opacity=".38"/>`).join('');
};

const autoCopperTraces = (w, h) => {
  if (w < 48 || h < 48) return '';
  const cx = Math.round(w * 0.5), cy = Math.round(h * 0.5);
  const xL = Math.round(w * 0.14), xR = Math.round(w * 0.86);
  const yT = Math.round(h * 0.16), yB = Math.round(h * 0.84);
  return `<g stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="1.1" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M${xL} ${yT} H${cx - 10} L${cx} ${yT + 10} V${cy - 8} M${xL} ${yT + 8} H${cx - 16} L${cx - 6} ${yT + 18} V${cy - 4}"/>` +
    `<path d="M${xR} ${yT} H${cx + 10} L${cx} ${yT + 10} M${xR} ${yB} H${cx + 12} L${cx + 2} ${yB - 10} V${cy + 8}"/>` +
    `<path d="M${xL} ${yB} H${cx - 12} L${cx - 2} ${yB - 10} M${xL + 8} ${cy} H${xR - 8}"/>` +
    `<circle cx="${xL + 6}" cy="${yT + 16}" r="1.8" stroke-opacity="0.24"/><circle cx="${xR - 6}" cy="${yT + 16}" r="1.8" stroke-opacity="0.24"/>` +
    `<circle cx="${xL + 6}" cy="${yB - 16}" r="1.8" stroke-opacity="0.24"/><circle cx="${xR - 6}" cy="${yB - 16}" r="1.8" stroke-opacity="0.24"/>` +
    `</g>`;
};
const pcbBoard = (w, h, gradId, rx = 8, traces = '') =>
  `<rect x="5" y="7" width="${w}" height="${h}" rx="${rx}" fill="#000000" opacity=".20"/>` +
  `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="url(#${gradId})" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>` +
  `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${Math.max(2, rx - 1.5)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
  (traces || autoCopperTraces(w, h)) +
  `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="url(#hw-sheen)" pointer-events="none"/>`;

const eiaSmdCode = (ohms, is1Pct = false) => {
  if (!ohms || ohms <= 0) return '000';
  if (ohms < 10) {
    const v = ohms.toFixed(2);
    return is1Pct ? v.replace('.', 'R').padEnd(4, '0').slice(0, 4) : String(Number(v)).replace('.', 'R');
  }
  if (is1Pct) {
    const exp = Math.floor(Math.log10(ohms)) - 2;
    const mant = Math.round(ohms / Math.pow(10, exp));
    if (exp >= 0 && mant >= 100 && mant <= 999) return `${mant}${exp}`;
    if (exp === -1 && mant >= 100 && mant <= 999) return `${String(mant).slice(0, 2)}R${String(mant).slice(2)}`; // 10-100Ω 1%: '10R2'/'11R5' (was 3-digit fallthrough printing a wrong value, e.g. 11.5Ω as '120'=12Ω)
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
  if (/esp32|nodemcu|xiao|feather|metro|microbit|soil-capacitive|vl53l0x|oled|rain/.test(s)) return '#1A1D23';
  if (/l298n|sim800l|ft232r|tb6612fng|redboard|max30102|sparkfun/.test(s)) return '#A11C21';
  if (/ina219|tcs34725|ccs811|guva|bme680|sht31|max3010/.test(s)) return '#4D297A';
  if (/stm32|hc-sr04|bme280|bmp280|mpu6050|relay|tp4056|rfid|gps|w5500|sd-card|pca9685|tm1637|hc-05|dht11|sw-420|adxl345|wemos|ina219|pir-hc-sr501/.test(s)) return /^(bme280|bmp280)/.test(s) ? '#4D297A' : '#154BA0';
  if (/dht22|breadboard/.test(s)) return '#EDE8DA';
  return '#1F232B';
}

/* ---------- Master Hardware Renderer (draws inside native viewBox [0,0,W,H]) ---------- */
function buildHardwareCanvas(c, live = {}) {
  const L = getLogic();
  const slug = String((c && c.slug) || '');
  const name = String((c && c.name) || slug);
  const beh = (c && c.sim && c.sim.behavior) || '';
  const p = Object.assign({}, (c && c.sim && c.sim.params) || {}, (c && c.params) || {}, live.params || {});
  const st = live.state || {};
  const pkg = String(p.pkg || specVal(c, 'package') || specVal(c, 'body') || specVal(c, 'case') || specVal(c, 'form') || '');
  const running = Boolean(live.running);
  const inStudio = Boolean(live.studio);

  /* ================= 1. MICROCONTROLLERS & DEV BOARDS ================= */
  if (slug === 'arduino-leonardo' || /^board-arduino-leonardo/.test(slug)) {
    // Museum-grade 1:1 Arduino Leonardo (68.6x53.3mm, horizontal orientation matching official board photo):
    // Notched right-edge PCB, dense routed copper traces & vias, ATmega32U4 TQFP-44, Micro-USB, DC barrel,
    // RESET tact, 501K polyfuse, LMV358, NCP1117, M7 diode, 4 status LEDs, full pin silkscreen & ICSP.
    const W = 290, H = 225;
    const outline = 'M8 6 H266 Q272 6 272 12 V54 L282 64 V196 L272 206 V213 Q272 219 266 219 H8 Q2 219 2 213 V12 Q2 6 8 6 Z';
    let s = `<path d="${outline}" fill="url(#hw-pcb-teal)" stroke="#04474B" stroke-width="1.4"/>` +
      `<path d="${outline}" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="0.9"/>`;
    // Dense routed copper traces & stitched vias beneath soldermask (matching real Leonardo routing)
    s += `<g stroke="#12B8B0" stroke-opacity="0.34" stroke-width="1.25" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
      // Radiating bus traces from ATmega32U4 (196,144) to digital & analog headers
      `<path d="M174 128 L156 110 V76 L112 76 V22"/>` +
      `<path d="M174 134 L150 110 V82 L122 82 V22"/>` +
      `<path d="M174 140 L144 110 V88 L132 88 V22"/>` +
      `<path d="M174 146 L138 110 V94 L142 94 V22"/>` +
      `<path d="M174 152 L132 110 V100 L152 100 V22"/>` +
      `<path d="M184 124 V92 L168 76 V22"/>` +
      `<path d="M190 124 V96 L180 86 V22"/>` +
      `<path d="M196 124 V96 L192 86 V22"/>` +
      `<path d="M202 124 V96 L204 86 V22"/>` +
      `<path d="M208 124 V96 L216 86 V22"/>` +
      `<path d="M216 132 H242 L252 122 V22"/>` +
      `<path d="M216 138 H246 L258 126 V22"/>` +
      `<path d="M216 144 H250 L264 130 V22"/>` +
      // Traces to bottom POWER & ANALOG IN headers
      `<path d="M184 164 V196 L176 204"/>` +
      `<path d="M192 164 V204"/>` +
      `<path d="M200 164 V204"/>` +
      `<path d="M208 164 V196 L216 204"/>` +
      `<path d="M214 164 V192 L228 204"/>` +
      `<path d="M218 158 H236 L242 164 V204"/>` +
      // USB & power traces on left half
      `<path d="M24 72 H52 L66 86 V122 H84"/>` +
      `<path d="M24 80 H48 L60 92 V136 H76"/>` +
      `<path d="M30 184 H62 L78 168 V152"/>` +
      `<path d="M86 152 H112 L126 166 V204"/>` +
      `</g>`;
    // Stitched via rings along bus fanout & regulator thermal pad
    const vias = [[116,104],[124,104],[132,104],[140,104],[148,104],[156,104],[44,132],[52,132],[60,132],[44,142],[52,142],[60,142],[44,152],[52,152],[60,152],[226,104],[234,104],[242,104],[164,178],[172,178]];
    s += vias.map(([vx, vy]) => `<circle cx="${vx}" cy="${vy}" r="2.2" fill="#074E52" stroke="#8BE5DF" stroke-width="0.75"/>`).join('');
    // 4 real plated mounting holes
    s += hole(72, 20, 4.6) + hole(271, 76, 4.6) + hole(66, 205, 4.6) + hole(266, 204, 4.6);
    // Top Digital female headers (10-pin + 8-pin split) with gold contacts
    s += `<rect x="84" y="10" width="94" height="14" rx="1.5" fill="#17191E" stroke="#3A404B" stroke-width="0.8"/>` +
      `<rect x="184" y="10" width="78" height="14" rx="1.5" fill="#17191E" stroke="#3A404B" stroke-width="0.8"/>` +
      Array.from({ length: 10 }, (_, i) => `<rect x="${87 + i * 9.2}" y="13" width="5.5" height="8" rx="0.8" fill="#0B0D11" stroke="#3E4552" stroke-width="0.5"/><rect x="${88.5 + i * 9.2}" y="15.5" width="2.5" height="3" fill="url(#hw-gold)"/>`).join('') +
      Array.from({ length: 8 }, (_, i) => `<rect x="${187 + i * 9.4}" y="13" width="5.5" height="8" rx="0.8" fill="#0B0D11" stroke="#3E4552" stroke-width="0.5"/><rect x="${188.5 + i * 9.4}" y="15.5" width="2.5" height="3" fill="url(#hw-gold)"/>`).join('');
    // Top silkscreen pin labels + DIGITAL - PWM~ white bar
    const topLbls = ['SCL','SDA','AREF','GND','~13','12','~11','~10','~9','8','7','~6','~5','4','~3','2','TX1','RX1'];
    s += topLbls.map((t, i) => {
      const lx = i < 10 ? 90 + i * 9.2 : 190 + (i - 10) * 9.4;
      return `<text x="${lx}" y="38" text-anchor="end" fill="#FFFFFF" font-family="monospace" font-size="5.2" font-weight="700" transform="rotate(-90 ${lx} 38)">${t}</text>`;
    }).join('') +
      `<rect x="122" y="42" width="138" height="9" rx="1" fill="#FFFFFF" opacity="0.94"/>` +
      `<text x="162" y="49" text-anchor="middle" fill="#006B70" font-family="sans-serif" font-size="6.4" font-weight="800" letter-spacing="0.6">DIGITAL - PWM~</text>`;
    // Bottom POWER (8-pin) + ANALOG IN (6-pin) female headers
    s += `<rect x="114" y="201" width="74" height="14" rx="1.5" fill="#17191E" stroke="#3A404B" stroke-width="0.8"/>` +
      `<rect x="196" y="201" width="58" height="14" rx="1.5" fill="#17191E" stroke="#3A404B" stroke-width="0.8"/>` +
      Array.from({ length: 8 }, (_, i) => `<rect x="${117 + i * 9}" y="204" width="5.5" height="8" rx="0.8" fill="#0B0D11" stroke="#3E4552" stroke-width="0.5"/><rect x="${118.5 + i * 9}" y="206.5" width="2.5" height="3" fill="url(#hw-gold)"/>`).join('') +
      Array.from({ length: 6 }, (_, i) => `<rect x="${199 + i * 9.2}" y="204" width="5.5" height="8" rx="0.8" fill="#0B0D11" stroke="#3E4552" stroke-width="0.5"/><rect x="${200.5 + i * 9.2}" y="206.5" width="2.5" height="3" fill="url(#hw-gold)"/>`).join('');
    const botLbls = ['NC','IOREF','RESET','3.3V','5V','GND','GND','Vin','A0','A1','A2','A3','A4','A5'];
    s += botLbls.map((t, i) => {
      const lx = i < 8 ? 120 + i * 9 : 202 + (i - 8) * 9.2;
      return `<text x="${lx}" y="196" text-anchor="start" fill="#FFFFFF" font-family="monospace" font-size="5.0" font-weight="700" transform="rotate(-90 ${lx} 196)">${t}</text>`;
    }).join('') +
      `<rect x="164" y="174" width="28" height="8" rx="1" fill="#FFFFFF" opacity="0.94"/>` +
      `<text x="178" y="180.5" text-anchor="middle" fill="#006B70" font-family="sans-serif" font-size="5.8" font-weight="800">POWER</text>` +
      `<rect x="198" y="174" width="54" height="8" rx="1" fill="#FFFFFF" opacity="0.94"/>` +
      `<text x="225" y="180.5" text-anchor="middle" fill="#006B70" font-family="sans-serif" font-size="5.8" font-weight="800">ANALOG IN</text>`;
    // Left edge hardware: RESET tact (top-left), 501K polyfuse, Micro-USB, 4 LEDs (RX/TX/L/ON), DC Barrel Jack (bottom-left)
    s += tact(16, 12, 22, 20, '#E8ECEF', '') +
      `<text x="27" y="40" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.6" font-weight="800">RESET</text>` +
      // Gold/white PTC polyfuse
      `<rect x="48" y="36" width="18" height="13" rx="2" fill="#E5C25C" stroke="#9A761E" stroke-width="0.9"/><text x="57" y="45.5" text-anchor="middle" fill="#3B2D0B" font-family="monospace" font-size="6.5" font-weight="800">501K</text>` +
      // Micro-USB on upper-left edge
      `<rect x="-4" y="54" width="24" height="30" rx="2.5" fill="url(#hw-metal-h)" stroke="#5E6675" stroke-width="0.9"/>` +
      `<rect x="0" y="60" width="16" height="18" rx="1.5" fill="#C4CBD6" stroke="#757D8C" stroke-width="0.6"/>` +
      // 4 stacked status LEDs (RX, TX, L, ON) matching real Leonardo left column
      smdLed(22, 102, '#FFB800', running, 'RX') +
      smdLed(22, 118, '#FFB800', running, 'TX') +
      smdLed(22, 134, '#FFB800', Boolean(st.led), 'L') +
      smdLed(22, 150, '#30D158', true, 'ON') +
      // DC Barrel Jack on bottom-left edge
      `<rect x="-6" y="168" width="44" height="34" rx="3" fill="#17191E" stroke="#3A404B" stroke-width="1.1"/>` +
      `<rect x="34" y="173" width="8" height="24" rx="1" fill="#232833" stroke="#4A515E" stroke-width="0.7"/>` +
      `<circle cx="14" cy="185" r="8" fill="#0B0D11" stroke="#3E4552" stroke-width="0.8"/><circle cx="14" cy="185" r="3" fill="url(#hw-metal-h)"/>`;
    // Power & analog support ICs: LMV358 SOIC-8, NCP1117 SOT-223, LP2985 SOT-23-5, M7 diode + brown MLCC caps
    s += icChip(84, 72, 16, 16, '', '', 4, 'soic') +
      `<rect x="64" y="138" width="20" height="24" rx="2" fill="#1B1E26" stroke="#4A515E" stroke-width="0.8"/>` +
      `<rect x="54" y="142" width="10" height="16" rx="1" fill="url(#hw-metal-v)" stroke="#6A7382" stroke-width="0.6"/>` +
      [0, 1, 2].map((i) => `<rect x="84" y="${141 + i * 7}" width="7" height="3.5" fill="url(#hw-metal-h)"/>`).join('') +
      icChip(102, 144, 10, 14, '', '', 3, 'soic') +
      `<rect x="86" y="182" width="14" height="22" rx="2" fill="#17191E" stroke="#4A515E" stroke-width="0.7"/><text x="93" y="196" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="6" font-weight="700">M7</text>` +
      smd(70, 186, 10, 16, '#C89B6E', true) + smd(104, 186, 10, 16, '#C89B6E', true) + smd(50, 96, 14, 10, '#C89B6E');
    // Official Arduino infinity logo + ARDUINO + white-boxed LEONARDO (ZERO overlap!)
    s += `<circle cx="134" cy="68" r="11.5" fill="none" stroke="#FFFFFF" stroke-width="3.8"/>` +
      `<circle cx="158" cy="68" r="11.5" fill="none" stroke="#FFFFFF" stroke-width="3.8"/>` +
      `<rect x="129" y="66.5" width="10" height="3" fill="#FFFFFF"/>` +
      `<path d="M158 63 V73 M153 68 H163" stroke="#FFFFFF" stroke-width="3"/>` +
      `<text x="146" y="92" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9.5" font-weight="800" letter-spacing="1.2">ARDUINO</text>` +
      `<rect x="176" y="59" width="76" height="18" rx="1.5" fill="#FFFFFF" opacity="0.96"/>` +
      `<text x="214" y="71.5" text-anchor="middle" fill="#006B70" font-family="sans-serif" font-size="10.5" font-weight="800" letter-spacing="1.4">LEONARDO</text>`;
    // Main MCU: ATmega32U4 TQFP-44 (11 leads per side) + 16MHz crystal & decoupling caps right above
    s += icChip(176, 126, 40, 40, '32U4', 'ATMEGA', 11, 'qfp') +
      `<rect x="196" y="98" width="13" height="15" rx="2" fill="#ECEAE2" stroke="#8E96A4" stroke-width="0.9"/>` +
      `<rect x="198.5" y="100.5" width="8" height="10" rx="1" fill="url(#hw-gold)" opacity="0.6"/>` +
      smd(214, 102, 6, 10, '#C89B6E', true) + smd(224, 102, 6, 10, '#C89B6E', true) + smd(234, 102, 6, 10, '#232833', true);
    // Right edge: 2x3 ICSP header + ICSP label + ARDUINO.CC silkscreen
    s += `<text x="264" y="92" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="800">ICSP</text>` +
      `<rect x="254" y="96" width="20" height="28" rx="1.5" fill="#17191E" stroke="#3E4552" stroke-width="0.8"/>` +
      Array.from({ length: 3 }, (_, r) => [0, 1].map((col) => `<circle cx="${260 + col * 8}" cy="${102 + r * 8}" r="2.1" fill="url(#hw-gold)"/>`).join('')).join('') +
      `<text x="272" y="166" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="6" font-weight="800" transform="rotate(-90 272 166)">ARDUINO.CC</text>`;
    s += `<path d="${outline}" fill="url(#hw-sheen)" pointer-events="none"/>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'arduino-uno' || slug === 'arduino-uno-r4-wifi' || slug === 'arduino-uno-r4-minima' || slug === 'arduino-mega-2560' || slug === 'adafruit-metro-m4' || slug === 'arduino-leonardo' || /^board-(arduino-uno|sparkfun-redboard|adafruit-metro|arduino-leonardo|arduino-mega)/.test(slug)) {
    const isR4Minima = /r4-minima|minima/.test(slug), isR4Wifi = /r4/.test(slug) && !isR4Minima, isR4 = isR4Wifi || isR4Minima;
    const isRed = /redboard/.test(slug), isBlack = /metro/.test(slug), isMega = /mega/.test(slug), isLeo = /leonardo/.test(slug);
    const isR3 = slug === 'arduino-uno';
    const W = 200, H = isMega ? 330 : 250;
    const grad = isRed ? 'hw-pcb-red' : isBlack ? 'hw-pcb-black' : 'hw-pcb-teal';
    const traces = `<g stroke="#ffffff" stroke-opacity=".14" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
      `<path d="M46 54 V120 H84 M54 54 V112 H92 M62 54 V104 H100 M136 58 V192 M144 66 V188 M152 74 V184 M28 136 H82 M28 148 H82 M28 160 H82"/>` +
      `<path d="M94 178 L128 178 L142 192 M94 190 L124 190 L138 204 M94 202 L120 202 L134 216"/>` +
      [[46,84],[54,84],[62,84],[136,112],[144,112],[152,112],[76,178],[84,178]].map(([vx, vy]) => `<circle cx="${vx}" cy="${vy}" r="2" fill="none" stroke="#ffffff" stroke-opacity=".25" stroke-width="0.8"/>`).join('') +
      `</g>`;
    const title = isR4Minima ? 'UNO R4' : isR4Wifi ? 'UNO R4 WiFi' : isRed ? 'RedBoard' : isBlack ? 'METRO M4' : isMega ? 'MEGA 2560' : isLeo ? 'LEONARDO' : 'UNO R3';
    const sub = isR4Minima ? 'MINIMA · RA4M1' : isR4Wifi ? 'WiFi · RA4M1' : isMega ? 'ATmega2560' : isLeo ? 'ATmega32U4' : isRed ? 'DEV-13975' : isBlack ? 'DESIGNED IN NYC' : 'MADE IN ITALY';
    // Uno R3 silhouette: single 45° SE chamfer + small SW chamfer (CU1, traced from A000066 pinout PDF)
    const boardShape = (isMega || isLeo)
      ? pcbBoard(W, H, grad, 7, traces)
      : `<path d="M6 0 H194 Q200 0 200 6 V212 L162 250 H12 Q0 250 0 238 V6 Q0 0 6 0 Z" fill="url(#${grad})" stroke="rgba(255,255,255,.24)" stroke-width="1.2"/>` +
        `<path d="M8 2 H192 Q198 2 198 8 V210 L161 248 H14 Q2 248 2 236 V8 Q2 2 8 2 Z" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
        traces +
        `<path d="M6 0 H194 Q200 0 200 6 V212 L162 250 H12 Q0 250 0 238 V6 Q0 0 6 0 Z" fill="url(#hw-sheen)" pointer-events="none"/>`;
    let s = boardShape;
    // USB (NE on R3) + barrel jack (NW on R3) — CU1: our previous drawing had them swapped.
    // R4/Metro use USB-C on the USB end; Mega/Leo keep USB-B at the same corner as R3.
    if (isR3 || isMega || isR4) {
      s += usb(122, 0, 44, 36, isR4 ? 'usb-c' : 'usb-b');
      s += `<rect x="10" y="0" width="38" height="44" rx="2.5" fill="#17191E" stroke="#3B414D" stroke-width="0.9"/>` +
        `<rect x="16" y="6" width="26" height="30" rx="2.5" fill="#252932"/><circle cx="29" cy="21" r="10" fill="#0B0D11" stroke="#6B7380" stroke-width="0.8"/><circle cx="29" cy="21" r="3.4" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.6"/>`;
    } else {
      // Leonardo/Metro: Micro-B; RedBoard: Mini-B (CU small-boards audit — none of them is USB-B or USB-C)
      if (isLeo || isBlack) s += usb(128, 2, 32, 28, 'micro-top');
      else if (isRed) s += usb(126, 0, 38, 34, 'mini-top');
      else s += usb(24, -4, 34, 42, 'usb-b');
      // Leonardo barrel jack is on the WEST short edge (portrait north-west) — NOT overlapping the Micro-B (audit)
      s += isLeo
        ? `<rect x="8" y="-3" width="32" height="40" rx="2.5" fill="#17191E" stroke="#3B414D" stroke-width="0.9"/>` +
          `<rect x="14" y="4" width="20" height="24" rx="2" fill="#252932"/><circle cx="24" cy="16" r="8" fill="#0B0D11" stroke="#6B7380" stroke-width="0.8"/><circle cx="24" cy="16" r="2.8" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.6"/>`
        : `<rect x="132" y="-3" width="32" height="40" rx="2.5" fill="#17191E" stroke="#3B414D" stroke-width="0.9"/>` +
          `<rect x="138" y="4" width="20" height="24" rx="2" fill="#252932"/><circle cx="148" cy="16" r="8" fill="#0B0D11" stroke="#6B7380" stroke-width="0.8"/><circle cx="148" cy="16" r="2.8" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.6"/>`;
    }
    // 501K polyfuse + regulator + 47µF caps + 16U2 block: genuine AVR-USB Uno parts only.
    // R4 (native USB-C, no 16U2/polyfuse/twin caps) and Metro must NOT show it (CU41).
    if (!isR4 && !isBlack) {
      if (isR3) {
        s += `<rect x="91" y="9" width="18" height="11" rx="3" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.6"/>` +
          `<text x="100" y="16.5" text-anchor="middle" fill="#3B2906" font-family="monospace" font-size="5" font-weight="800">501K</text>`;
        s += `<rect x="53" y="21" width="25" height="16" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
          `<rect x="59" y="15" width="13" height="6" fill="url(#hw-metal-h)"/>` +
          smd(96, 27, 10, 5.5, '#1A1D24');
        s += `<circle cx="34" cy="67" r="11.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/>` +
          `<circle cx="34" cy="93" r="11.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/>` +
          `<text x="34" y="70" text-anchor="middle" fill="#6E7685" font-family="monospace" font-size="5.5" font-weight="700">47</text>` +
          `<text x="34" y="96" text-anchor="middle" fill="#6E7685" font-family="monospace" font-size="5.5" font-weight="700">47</text>`;
        s += icChip(121, 63, 19, 19, '16U2', '', 4, 'qfp');
        s += xtal(90, 52, 42, 17, '16.000', true);
        s += `<rect x="163" y="53" width="18" height="27" rx="1.2" fill="#17191E" stroke="#3E444F"/>`;
        for (let r = 0; r < 3; r++) for (let col = 0; col < 2; col++)
          s += `<circle cx="${167 + col * 9}" cy="${58 + r * 9}" r="1.6" fill="#C8CFD9" stroke="#5F6775" stroke-width="0.4"/>`;
      } else if (isMega) {
        s += `<rect x="64" y="8" width="16" height="10" rx="1.5" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.6"/>` +
          `<text x="72" y="15.2" text-anchor="middle" fill="#3B2906" font-family="monospace" font-size="4.8" font-weight="800">501K</text>`;
        s += `<rect x="30" y="98" width="22" height="16" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
          `<rect x="35" y="92" width="12" height="6" fill="url(#hw-metal-h)"/>` +
          smd(118, 22, 10, 5.5, '#1A1D24');
        s += `<circle cx="40" cy="52" r="10.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/>` +
          `<circle cx="40" cy="78" r="10.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/>`;
        s += icChip(46, 54, 18, 18, '16U2', '', 4, 'qfp');
        s += xtal(72, 46, 22, 9, '16.0');
        s += `<rect x="70" y="24" width="18" height="14" rx="1.2" fill="#17191E" stroke="#3E444F"/>`;
        for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++)
          s += `<circle cx="${74 + col * 5}" cy="${28 + r * 5.5}" r="1.5" fill="#C8CFD9" stroke="#5F6775" stroke-width="0.4"/>`;
      } else if (isRed) {
        // RedBoard: FT230X SOIC near USB (not 16U2), single silver cap by the jack
        s += `<rect x="92" y="14" width="22" height="16" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
          `<rect x="97" y="9" width="12" height="6" fill="url(#hw-metal-h)"/>` +
          icChip(118, 48, 20, 16, 'FT230X', '', 4, 'soic') +
          `<circle cx="64" cy="52" r="10.5" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.8"/>`;
      } else if (isLeo) {
        // Leonardo: native USB (32U4) — SOT-223 regulator on the WEST edge by the barrel jack, gold polyfuse on
        // the top edge west of the Micro-B, small SMDs. No 16U2/caps block (photo audit).
        s += `<rect x="12" y="52" width="20" height="15" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
          `<rect x="16" y="46" width="12" height="6" fill="url(#hw-metal-h)"/>` +
          `<rect x="98" y="4" width="16" height="10" rx="3" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.6"/><text x="106" y="11.5" text-anchor="middle" fill="#3B2906" font-family="monospace" font-size="4.6" font-weight="800">501K</text>` +
          smd(118, 22, 10, 5.5, '#1A1D24') + smd(64, 40, 12, 6, '#C88D48');
      }
    }
    // Reset: R3 grey button at NE corner, no "RST" caption printed on the button (CU1)
    s += (isR3 || isR4) ? tact(176, 12, 22, 22, '#C2241F', '') : isLeo ? tact(170, 10, 20, 18, '#23262D', '') : tact(15, 48, 16, 16, '#E03E32', 'RST'); // genuine R3 reset plunger is RED (photo-verified); Leonardo reset sits at the NE corner by the USB
    // Header banks. R3 uses the real 2.54mm pitch + real start offsets (CU1 §2):
    // W: NC..VIN centres 101..167, gap, A0..A5 185..232. E: SCL..D8 67..154, gap, D7..D0 167..232.
    if (isR3 || isR4) {
      s += hdr(5, 96, 8, 9.4, true, 'female');
      s += hdr(5, 180, 6, 9.4, true, 'female');
      s += hdr(W - 14, 62, 10, 9.6, true, 'female');
      s += hdr(W - 14, 162, 8, 9.4, true, 'female');
    } else if (isMega) {
      // Mega: POWER 8 + ANALOG 16 continuous on west; DIGITAL banks east; 32-pin D22-D53 far-edge bank (CU41)
      s += hdr(4, 96, 8, 9.4, true, 'female');
      s += hdr(4, 180, 16, 9.0, true, 'female');
      s += hdr(W - 13, 62, 10, 9.6, true, 'female');
      s += hdr(W - 13, 162, 12, 9.4, true, 'female');
    } else {
      s += hdr(4, 72, 8, 11, true, 'female'); // POWER
      s += hdr(4, 168, 6, 11, true, 'female'); // ANALOG
      s += hdr(W - 13, 46, 10, 11, true, 'female'); // D8..AREF
      s += hdr(W - 13, 164, 8, 11, true, 'female'); // D0..D7 (asymmetric Uno R3 gap!)
    }
    if (!inStudio && (isR3 || isR4)) {
      const silkW1 = ['NC', 'IOREF', 'RESET', '3V3', '5V', 'GND', 'GND', 'VIN'];
      const silkW2 = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
      const silkE1 = ['SCL', 'SDA', 'AREF', 'GND', 'D13', 'D12', '~D11', '~D10', '~D9', 'D8'];
      const silkE2 = ['D7', '~D6', '~D5', 'D4', '~D3', 'D2', 'TX→', 'RX←'];
      silkW1.forEach((t, i) => { const cy = 96 + (i + 0.5) * 9.4; s += `<text x="19" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="4.4" opacity=".85" transform="rotate(90 19 ${cy})">${t}</text>`; });
      silkW2.forEach((t, i) => { const cy = 180 + (i + 0.5) * 9.4; s += `<text x="19" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="4.4" opacity=".85" transform="rotate(90 19 ${cy})">${t}</text>`; });
      silkE1.forEach((t, i) => { const cy = 62 + (i + 0.5) * 9.6; s += `<text x="${W - 19}" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="4.4" opacity=".85" transform="rotate(90 ${W - 19} ${cy})">${t}</text>`; });
      silkE2.forEach((t, i) => { const cy = 162 + (i + 0.5) * 9.4; s += `<text x="${W - 19}" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="4.4" opacity=".85" transform="rotate(90 ${W - 19} ${cy})">${t}</text>`; });
      // Banner rules + microtext as on genuine boards (photo audit)
      s += `<text x="12" y="132" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="800" opacity=".75" transform="rotate(90 12 132)">POWER</text>` +
        `<text x="12" y="206" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="800" opacity=".75" transform="rotate(90 12 206)">ANALOG IN</text>` +
        `<text x="${W - 12}" y="140" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="800" opacity=".75" transform="rotate(90 ${W - 12} 140)">DIGITAL (PWM~)</text>` +
        (isR3 ? `<text x="86" y="172" text-anchor="middle" fill="#D4F2F4" font-family="sans-serif" font-size="4.5" font-weight="700" opacity=".7" transform="rotate(90 86 172)">WWW.ARDUINO.CC - MADE IN ITALY</text>` : '');
    } else if (!inStudio) {
      s += `<text x="17" y="114" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".78" transform="rotate(-90 17 114)">POWER</text>` +
        `<text x="17" y="200" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".78" transform="rotate(-90 17 200)">ANALOG IN</text>` +
        `<text x="${W - 17}" y="138" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".78" transform="rotate(90 ${W - 17} 138)">DIGITAL (PWM~)</text>`;
    }
    if (isMega) s += hdr(14, H - 14, 32, 5.4, false, 'female');
    // Main MCU. R4: RA4M1 QFP (never drawn before, CU41); WiFi-only ESP32-S3 can at USB/power end
    // + correct 12x8 LED matrix (8 across x 12 down in portrait) rendered in the SE quadrant.
    // Minima: no ESP32/matrix/Qwiic — SWD header instead.
    if (isR4) {
      s += icChip(52, 96, 58, 58, 'RA4M1', 'R7FA4M1AB', 12, 'qfp');
      if (isR4Wifi) {
        s += `<rect x="12" y="62" width="46" height="30" rx="3" fill="url(#hw-rf-can)" stroke="#6E7785"/><text x="35" y="80" text-anchor="middle" fill="#242933" font-family="monospace" font-size="6.5" font-weight="700">ESP32-S3</text>`;
        s += `<rect x="122" y="118" width="58" height="88" rx="4" fill="#17191E" stroke="#3F4552"/>`;
        for (let r = 0; r < 12; r++) for (let col = 0; col < 8; col++) {
          const lit = (r >= 5 && r <= 6) && (col >= 2 && col <= 5);
          s += `<circle cx="${129 + col * 6.5}" cy="${125 + r * 6.5}" r="1.7" fill="${lit ? '#FF453A' : '#352224'}"/>`;
        }
        s += `<rect x="148" y="212" width="26" height="15" rx="2" fill="#E8ECF2" stroke="#8C95A4"/><text x="161" y="222.5" text-anchor="middle" fill="#242933" font-family="monospace" font-size="4.5" font-weight="800">QWIIC</text>`;
      } else {
        s += `<rect x="60" y="170" width="40" height="14" rx="1.5" fill="#17191E" stroke="#3E444F"/>`;
        for (let col = 0; col < 5; col++) for (let r = 0; r < 2; r++)
          s += `<circle cx="${66 + col * 7}" cy="${174 + r * 6}" r="1.5" fill="#C8CFD9" stroke="#5F6775" stroke-width="0.4"/>`;
        if (!inStudio) s += `<text x="80" y="196" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5" opacity=".8">SWD</text>`;
      }
    } else if (isMega || isLeo || isBlack || isRed) {
      const mcuLbl = isMega ? 'ATMEGA2560' : isBlack ? 'ATSAMD51' : isRed ? 'ATMEGA328P' : '32U4';
      const mcuChip = icChip(66, 102, 54, 54, mcuLbl, (isMega ? '16AU' : isBlack ? '' : 'AU'), isLeo ? 11 : 8, 'qfp'); // real markings: ATMEGA2560-16AU / ATMEGA32U4-AU / ATMEGA328P-AU; SAMD51 bare. ('16AU' on every chip was wrong for Leo/Metro/RedBoard)
      // Metro M4: SAMD51 QFN-64 rotated 45° (diamond) + NeoPixel dome LED + QSPI flash + 10-pin SWD header (CU audit)
      s += isBlack ? `<g transform="rotate(45 93 129)">${mcuChip}</g>` : mcuChip;
      if (isBlack) {
        s += `<circle cx="168" cy="42" r="6.5" fill="#E8ECF2" stroke="#9AA3B2"/><circle cx="168" cy="42" r="3" fill="${running ? '#FF9F0A' : '#C8CFD9'}"/>` +
          icChip(150, 150, 26, 18, 'QSPI', '', 4, 'soic') +
          `<rect x="178" y="110" width="16" height="34" rx="1.5" fill="#17191E" stroke="#3E444F"/>` +
          [0, 1, 2, 3, 4].map((i) => `<circle cx="183" cy="${116 + i * 6}" r="1.4" fill="#C8CFD9"/><circle cx="189" cy="${116 + i * 6}" r="1.4" fill="#C8CFD9"/>`).join('');
      }
    } else if (isR3) {
      // DIP-28 socket west-of-centre, notch on SOUTH edge (pin1 = SW corner), resonator EAST of DIP (CU1)
      s += `<rect x="45" y="100" width="34" height="137" rx="3" fill="#121419" stroke="#3E444F" stroke-width="0.9"/>`;
      s += icChip(50, 106, 24, 125, 'ATMEGA', '328P-PU', 14, 'dip', 'south');
      // No tan resonator on genuine R3 — the HC49 crystal (north, vertical oval) is the timing part (board-photo audit)
    } else {
      // Classic DIP-28 socket + ATMEGA328P-PU + ceramic 16MHz resonator beside it
      s += `<rect x="74" y="90" width="44" height="122" rx="3" fill="#121419" stroke="#3E444F" stroke-width="0.9"/>`;
      s += icChip(78, 95, 36, 112, 'ATMEGA', '328P-PU', 14, 'dip');
      s += `<rect x="52" y="138" width="12" height="18" rx="2" fill="#D9A441" stroke="#7A5A10" stroke-width="0.6"/>`;
    }
    // Status LEDs. R3: horizontal RX/TX/L row at y102 + green ON south of DIP (CU1).
    if (isR3) {
      s += smdLed(127, 102, '#FFD60A', false, 'RX');
      s += smdLed(141, 102, '#FFD60A', running, 'TX');
      s += smdLed(163, 102, '#FF9F0A', running || st.led13, 'L');
      s += smdLed(170, 56, '#30D158', true, 'ON'); // ON LED at the DIGITAL end, west of the NE mounting hole (photo)
    } else if (isLeo) {
      // Leonardo status LEDs run along the TOP edge between USB and barrel (RX TX L ON west→east), labels south
      s += smdLed(52, 14, '#FFD60A', false, 'RX') + smdLed(72, 14, '#FFD60A', running, 'TX') +
        smdLed(92, 14, '#FF9F0A', running || st.led13, 'L') + smdLed(118, 14, '#30D158', true, 'ON');
      s += xtal(40, 116, 20, 9, '16.000'); // 16 MHz SMD crystal west of the 32U4
    } else if (!isR4) {
      s += smdLed(156, 86, '#30D158', true, 'ON');
      s += smdLed(156, 100, '#FF9F0A', running || st.led13, 'L');
      s += smdLed(156, 114, '#FFD60A', running, 'TX');
      s += smdLed(156, 128, '#FFD60A', false, 'RX');
    }
    // Branding by variant: Arduino ∞ only on Arduino boards; Metro = diagonal 'Metro M4 express' + star; RedBoard = sparkfun
    if (isBlack) {
      s += `<text x="120" y="185" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="800" font-style="italic" opacity=".9" transform="rotate(-24 120 185)">Metro M4 express</text>`;
    } else if (isRed) {
      s += `<rect x="104" y="160" width="74" height="22" rx="2" fill="none" stroke="#FFFFFF" stroke-width="1.2"/>` +
        `<text x="141" y="169" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800" opacity=".92">sparkfun</text>` +
        `<text x="141" y="179" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="700" opacity=".8">LEARN · GRADE · HACK</text>`;
    } else {
      // Filled ∞ logo as on genuine boards: two white discs (− and +) + UNO pill + ARDUINO bold sans beneath
      s += `<circle cx="98" cy="160" r="9.5" fill="#FFFFFF"/><circle cx="120" cy="160" r="9.5" fill="#FFFFFF"/>` +
        `<rect x="93" y="158.5" width="10" height="3" fill="#008187"/>` +
        `<path d="M120 155 V165 M115 160 H125" stroke="#008187" stroke-width="2.8"/>` +
        `<rect x="134" y="151" width="36" height="18" rx="9" fill="none" stroke="#FFFFFF" stroke-width="1.6"/><text x="152" y="163.5" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8.5" font-weight="800">${isMega ? 'MEGA' : 'UNO'}</text>` +
        `<text x="126" y="182" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8.5" font-weight="800" letter-spacing="1.4" opacity=".95">ARDUINO</text>`;
    }
    // ICSP: Mega = small VERTICAL 2x3 just SE of the MCU; others = 2x3 at bottom centre
    if (isMega) {
      s += `<rect x="132" y="150" width="18" height="26" rx="1.5" fill="#17191E" stroke="#3E444F"/>`;
      for (let r = 0; r < 3; r++) for (let col = 0; col < 2; col++)
        s += `<circle cx="${137 + col * 8}" cy="${156 + r * 7}" r="2.2" fill="url(#hw-gold)"/>`;
    } else {
      s += `<rect x="86" y="${H - 28}" width="26" height="18" rx="1.5" fill="#17191E" stroke="#3E444F"/>`;
      for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++)
        s += `<circle cx="${91 + col * 8}" cy="${H - 23 + r * 8}" r="2.2" fill="url(#hw-gold)"/>`;
    }
    // Mounting holes & silkscreen. R3: 4 real holes (NW/NE/SW/SE, SE west of chamfer).
    if (isR3 && !isMega) {
      s += hole(10, 51, 4) + hole(190, 54, 4) + hole(29, 240, 4) + hole(133, 240, 4);
    } else if (isMega) {
      s += hole(22, 26, 4.5) + hole(172, 165, 4.5) + hole(172, H - 18, 4.5); // Mega: exactly 3 holes (NW, east-mid, SE)
    } else {
      s += hole(22, 232, 4.5) + hole(172, 232, 4.5) + hole(172, 26, 4.5);
    }
    const titleY = isMega ? H - 52 : 204;
    s += `<text x="100" y="${titleY}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9.5" font-weight="800" letter-spacing="0.7" opacity=".95">${title}</text>` +
      `<text x="100" y="${titleY + 10}" text-anchor="middle" fill="#D4F2F4" font-family="monospace" font-size="5.4" letter-spacing="0.8" opacity=".86">${sub}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^esp32-(wroom|wrover|mini|pico-mini|pico-v3-zero|solo|du1906)/.test(slug)) {
    // Authentic 1:1 Espressif RF Module: dark PCB with copper traces, brushed metallic RF shield can,
    // laser-etched Espressif logo + part number + FCC/CE, gold castellated pads, and exact antenna type
    // (PCB meander, U.FL/IPEX coaxial connector on -u/-ue/-ie/-1u, or dual orthogonal PCB antennas on -da).
    const isUfl = /-(u|ue|ie|ib|1u|02u)$/.test(slug);
    const isDa = /-da$/.test(slug);
    const isMini = /mini|zero/.test(slug);
    const W = isDa ? 196 : (isMini ? 148 : 164);
    const H = isUfl ? 174 : (isDa ? 216 : (isMini ? 184 : 214));
    const modLbl = String(c.name || slug).toUpperCase().slice(0, 18);
    let s = pcbBoard(W, H, 'hw-pcb-black', 4);
    if (isDa) {
      // Dual complementary orthogonal PCB antennas on top-left & top-right
      s += `<path d="M16 44 V14 H34 V38 H52 V14 H70 V38" fill="none" stroke="url(#hw-gold)" stroke-width="3.5" stroke-linecap="square"/>` +
        `<path d="M126 38 V14 H144 V38 H162 V14 H180 V44" fill="none" stroke="url(#hw-gold)" stroke-width="3.5" stroke-linecap="square"/>`;
    } else if (isUfl) {
      // External U.FL / IPEX coaxial antenna connector at top-right
      s += `<rect x="${W - 44}" y="12" width="24" height="24" rx="3" fill="url(#hw-gold)" stroke="#7D5B14" stroke-width="0.9"/>` +
        `<circle cx="${W - 32}" cy="24" r="8" fill="#E8ECEF" stroke="#6A7382" stroke-width="1.1"/><circle cx="${W - 32}" cy="24" r="2.8" fill="url(#hw-gold)"/>` +
        `<text x="24" y="27" fill="#AEB6C4" font-family="monospace" font-size="6.5" font-weight="700">IPEX / U.FL</text>`;
    } else {
      // Classic Espressif 2.4 GHz gold PCB meander antenna at top
      s += `<path d="M20 42 V14 H38 V36 H56 V14 H74 V36 H92 V14 H110 V36 H${W - 22} V14" fill="none" stroke="url(#hw-gold)" stroke-width="3.6" stroke-linecap="square"/>`;
    }
    // Brushed metallic RF shield can with embossed border & laser markings
    const canY = isUfl ? 42 : 52, canH = H - canY - 22;
    s += `<rect x="18" y="${canY}" width="${W - 36}" height="${canH}" rx="3" fill="url(#hw-rf-can)" stroke="#5E6675" stroke-width="1.2"/>` +
      `<rect x="23" y="${canY + 5}" width="${W - 46}" height="${canH - 10}" rx="2" fill="none" stroke="rgba(255,255,255,.38)" stroke-width="0.7"/>` +
      `<text x="${W / 2}" y="${canY + 26}" text-anchor="middle" fill="#232833" font-family="sans-serif" font-size="8" font-weight="800" letter-spacing="1.4">ESPRESSIF</text>` +
      `<text x="${W / 2}" y="${canY + 46}" text-anchor="middle" fill="#1B1F27" font-family="monospace" font-size="8.5" font-weight="800">${esc(modLbl)}</text>` +
      `<text x="${W / 2}" y="${canY + 64}" text-anchor="middle" fill="#4D5566" font-family="monospace" font-size="6.5">Wi-Fi · BLE · FCC · CE</text>` +
      `<circle cx="30" cy="${canY + canH - 12}" r="2.8" fill="#3A404D"/>`;
    // Castellated gold SMD pads along left, right & bottom edges
    const sideCnt = Math.min(14, Math.max(8, Math.floor((H - canY - 12) / 10)));
    for (let i = 0; i < sideCnt; i++) {
      const py = canY + 4 + i * 10;
      s += `<rect x="0" y="${py}" width="9" height="5.5" rx="1" fill="url(#hw-gold)" stroke="#7D5B14" stroke-width="0.4"/>` +
        `<rect x="${W - 9}" y="${py}" width="9" height="5.5" rx="1" fill="url(#hw-gold)" stroke="#7D5B14" stroke-width="0.4"/>`;
    }
    const botCnt = Math.floor((W - 32) / 11);
    for (let i = 0; i < botCnt; i++) {
      s += `<rect x="${18 + i * 11}" y="${H - 9}" width="5.5" height="9" rx="1" fill="url(#hw-gold)" stroke="#7D5B14" stroke-width="0.4"/>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (/^esp32-(d0wd|u4wdh|pico-v3|pico-d4|s0wd|s2|s31|c2|c5|c61|h4|h21|p4|e22)$/.test(slug)) {
    // Authentic 1:1 Espressif Bare SoC QFN/LGA package with laser-etched Espressif part number & pin-1 dot
    const isLarge = /p4|s2|s31|e22/.test(slug);
    const per = isLarge ? 14 : 12;
    const W = 186, H = 186;
    const lbl = String(c.name || slug).replace(/\s*\([^)]*\)/g, '').toUpperCase().slice(0, 15);
    let s = icChip(33, 33, 120, 120, lbl, 'ESPRESSIF', per, 'qfn');
    return { w: W, h: H, svg: s };
  }
  if (slug === 'esp-01' || /esp8266-01|esp-01/.test(slug)) {
    // Bare ESP-01 module (CU radios audit): NO shield can, NO USB/regulator/buttons — exposed ESP8266EX QFN,
    // SOIC-8 flash, silver crystal, gold monopole at far end, 2x4 DIP header at near end. (Was drawn as a full DevKit.)
    const W = 150, H = 190;
    let s = pcbBoard(W, H, 'hw-pcb-black', 6);
    s += `<path d="M38 ${H - 52} V14 H56 V34 H74 V14 H92 V34 H112" fill="none" stroke="url(#hw-gold)" stroke-width="4" stroke-linecap="square"/>` +
      (!inStudio ? `<text x="75" y="58" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6.5" opacity=".8">AI-Cloud inside</text>` : '') +
      `<rect x="45" y="68" width="60" height="44" rx="3" fill="url(#hw-rf-can)" stroke="#626A78"/>` +
      `<text x="75" y="94" text-anchor="middle" fill="#242933" font-family="monospace" font-size="8" font-weight="700">ESP8266EX</text>` +
      icChip(114, 122, 24, 52, '25Q80', '', 4, 'soic') +
      xtal(102, 84, 24, 9, '26M') +
      smdLed(28, 88, '#0A84FF', running, '') +
      hdr(39, H - 28, 4, 18, false, 'male') + hdr(39, H - 12, 4, 18, false, 'male');
    if (!inStudio) {
      const isS01 = /esp-01s/.test(slug); // ESP-01S (Ai-Thinker V1.1): GND IO2 IO0 RXD / TXD EN RST VCC — differs from ESP-01 silk
      (isS01 ? ['GND', 'IO2', 'IO0', 'RXD'] : ['GND', 'GPIO2', 'CH_PD', 'RXD']).forEach((t, i) => { s += `<text x="${48 + i * 18}" y="186" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${t}</text>`; });
      (isS01 ? ['TXD', 'EN', 'RST', 'VCC'] : ['GPIO0', 'RST', 'VCC', 'TXD']).forEach((t, i) => { s += `<text x="${48 + i * 18}" y="170" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${t}</text>`; });
    }
    return { w: W, h: H, svg: s };
  }

  if (/seeed-xiao/.test(slug)) {
    // XIAO family (21x17.8mm): rounded black board, USB-C protruding from short top edge (~40% width),
    // big white 'seeed studio' can, 7 castellated pads per long side, R/B tacts + centre RGB LED at far edge. No corner holes.
    const W = 170, H = 190;
    const isC3x = /esp32c3|esp-?s3/i.test(slug), isNrfx = /nrf|ble/i.test(slug);
    const model = isC3x ? 'XIAO-ESP32C3' : isNrfx ? 'XIAO-nRF52840' : 'XIAO-RP2040';
    let s = `<rect x="2" y="4" width="${W - 4}" height="${H - 8}" rx="18" fill="url(#hw-pcb-black)" stroke="#3A4048" stroke-width="1.2"/>` +
      usb(W / 2 - 21, -4, 42, 30, 'usb-c') +
      // White paper module label with large FC/CE (+FCC ID on C3) lines (photo audit)
      `<rect x="22" y="28" width="126" height="98" rx="4" fill="#E8EAED" stroke="#9AA3B2"/>` +
      `<text x="${W / 2}" y="62" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="11" font-weight="800">seeed studio</text>` +
      `<text x="${W / 2}" y="78" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="7.5">Model: ${model}</text>` +
      `<text x="${W / 2}" y="96" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="13" font-weight="800">FC  CE</text>` +
      (isC3x ? `<text x="${W / 2}" y="112" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6.5">FCC ID:Z4T-XIAOESP32C3</text>` : '') +
      hdr(0, 40, 7, 15, true, 'cast') + hdr(W - 8, 40, 7, 15, true, 'cast');
    if (isNrfx) {
      s += tact(18, 14, 12, 12, '#1B1E24', '') + // nRF52840: tiny reset tact west of USB, NO R/B buttons
        `<rect x="68" y="${H - 26}" width="34" height="14" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/>` +
        `<circle cx="${W / 2}" cy="${H - 19}" r="3" fill="${running ? '#FF453A' : '#3A1416'}"/>`;
    } else {
      s += tact(36, H - 32, 16, 14, '#1B1E24', '') + tact(W - 52, H - 32, 16, 14, '#1B1E24', '');
      // Centre-bottom: square 5050 LED (RP2040) or gold u.FL antenna socket (ESP32C3)
      s += isC3x
        ? `<rect x="${W / 2 - 7}" y="${H - 32}" width="14" height="14" rx="2" fill="url(#hw-can-top)" stroke="#69717F"/><circle cx="${W / 2}" cy="${H - 25}" r="4.5" fill="url(#hw-gold)" stroke="#75520D"/>`
        : `<rect x="${W / 2 - 6}" y="${H - 31}" width="12" height="12" rx="1.5" fill="${running ? '#FF453A' : '#7A2E2E'}" stroke="#3A1416"/>`;
      s += smdLed(146, 28, '#30D158', true, isC3x ? 'CHG' : 'PWR');
    }
    if (!inStudio && !isNrfx) s += `<text x="44" y="${H - 20}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6" font-weight="800">R</text><text x="${W - 44}" y="${H - 20}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6" font-weight="800">B</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/feather-esp32/.test(slug)) {
    // Adafruit Feather ESP32 HUZZAH32 (51x23mm): black, Micro-B at short end beside gold RST tact + beige JST-PH battery
    // connector, WROOM can at far half, plated holes 16 left / 12 right (no headers shipped).
    const W = 150, H = 330;
    const isS3F = /esp32-s3/.test(slug);
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<rect x="23" y="34" width="104" height="118" rx="4" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<text x="${W / 2}" y="86" text-anchor="middle" fill="#2A303B" font-family="sans-serif" font-size="8.5" font-weight="800" letter-spacing="1">ESPRESSIF</text>` +
      `<text x="${W / 2}" y="104" text-anchor="middle" fill="#181C24" font-family="monospace" font-size="9.5" font-weight="800">${isS3F ? 'ESP32-S3' : 'ESP-WROOM-32'}</text>` +
      `<rect x="38" y="8" width="74" height="24" rx="3" fill="#101216"/>` +
      `<path d="M46 22 H104 M52 22 V13 H64 V22 M70 22 V13 H82 V22 M88 22 V13 H100 V22" fill="none" stroke="#8A6D1F" stroke-width="1.6"/>` +
      hdr(4, 56, 12, 19, true, 'cast') + hdr(W - 12, 56, 16, 15, true, 'cast') +
      // USB centred on the bottom (west) short edge; gold-ring holes at the USB-end corners; JST-PH at bottom-west beside USB
      usb(W / 2 - 18, H - 26, 36, 24, isS3F ? 'usb-c' : 'micro-top') +
      tact(102, H - 28, 16, 16, '#C8CFD9', '') +
      (isS3F ? tact(132, H - 28, 14, 14, '#1B1E24', '') + `<rect x="28" y="190" width="34" height="20" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/><rect x="118" y="186" width="14" height="14" rx="2" fill="#E8ECF2" stroke="#9AA3B2"/>` : '') +
      `<circle cx="12" cy="${H - 12}" r="4.5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/><circle cx="${W - 12}" cy="${H - 12}" r="4.5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/>` +
      `<rect x="14" y="${H - 32}" width="40" height="22" rx="3" fill="#E8D9B8" stroke="#A68F5E"/><path d="M24 ${H - 26} V${H - 16} M34 ${H - 26} V${H - 16}" stroke="#8A7A52" stroke-width="2"/>`;
    if (!inStudio) s += `<text x="${W / 2}" y="272" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="10" font-weight="800" opacity=".85">adafruit feather</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/esp32-c3-supermini|supermini/.test(slug)) {
    // ESP32-C3 SuperMini: black board, bare ESP32-C3FN4 QFN-32 (no shield can), red/white ceramic antenna at far end, 8 castellated pads/side, USB-C bottom protruding.
    const W = 120, H = 176;
    let s = pcbBoard(W, H, 'hw-pcb-black', 10);
    s += `<rect x="48" y="5" width="24" height="13" rx="2" fill="#D8DEE6" stroke="#8A93A3"/><text x="60" y="15" text-anchor="middle" fill="#3A4048" font-family="monospace" font-size="6.5" font-weight="800">C3</text>` +
      `<rect x="38" y="34" width="44" height="44" rx="3" fill="#14171D" stroke="#2E333D"/><circle cx="42" cy="38" r="1.6" fill="#9AA3B2"/>` +
      `<text x="60" y="54" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="7" font-weight="800">ESP32-C3FN4</text>` +
      `<text x="60" y="66" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="5">40MHz</text>` +
      hdr(1, 30, 8, 17, true, 'cast') + hdr(W - 9, 30, 8, 17, true, 'cast') +
      tact(30, 124, 14, 14, '#1B1E24', 'RST') + tact(W - 44, 124, 14, 14, '#1B1E24', 'BOOT') +
      smdLed(96, 131, '#0A84FF', running, '') + smdLed(34, 158, '#FF453A', true, '') +
      usb(W / 2 - 17, H - 20, 34, 22, 'usb-c');
    if (!inStudio) {
      const c3L = ['GPIO0', 'GPIO1', 'GPIO2', 'GPIO3', 'GPIO4', '3V3', 'GND', '5V'], c3R = ['GPIO21', 'GPIO20', 'GPIO10', 'GPIO9', 'GPIO8', 'GPIO7', 'GPIO6', 'GPIO5'];
      c3L.forEach((t, i) => { const cy = 30 + (i + 0.5) * 17; s += `<text x="13" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700" transform="rotate(-90 13 ${cy})">${t}</text>`; });
      c3R.forEach((t, i) => { const cy = 30 + (i + 0.5) * 17; s += `<text x="${W - 13}" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700" transform="rotate(90 ${W - 13} ${cy})">${t}</text>`; });
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'esp32-cam') {
    // AI-Thinker ESP32-CAM module (batch 23/24): black stamp board, silver shield can left, OV2640 camera
    // module right with round lens, gold antenna meander strip top, 8 castellated pads on each short edge
    // (centres x5/171, y18+i*14 — matches data pin pos).
    const W = 176, H = 136;
    let s = pcbBoard(W, H, 'hw-pcb-black', 6);
    s += `<rect x="14" y="6" width="70" height="16" rx="2" fill="#0C0E13"/>` +
      `<path d="M22 18 V10 H38 V18 H54 V10 H70" fill="none" stroke="#6E5A1E" stroke-width="2"/>` +
      `<rect x="16" y="30" width="88" height="72" rx="4" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<rect x="20" y="34" width="80" height="64" rx="3" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="0.7"/>` +
      `<text x="60" y="62" text-anchor="middle" fill="#2A303B" font-family="sans-serif" font-size="10" font-weight="800">ESP32-CAM</text>` +
      `<text x="60" y="76" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6">AI-THINKER</text>` +
      `<rect x="112" y="36" width="48" height="60" rx="3" fill="#17191E" stroke="#3A4048"/>` +
      `<circle cx="136" cy="60" r="17" fill="#2B2F37" stroke="#565E6C"/><circle cx="136" cy="60" r="10" fill="#0B0D12"/><circle cx="132" cy="56" r="3" fill="#FFFFFF" opacity=".6"/>` +
      `<rect x="100" y="52" width="14" height="16" fill="#E8963C" stroke="#B87333"/>` +
      `<rect x="148" y="106" width="13" height="11" rx="2" fill="#F2E8C9" stroke="#B8A888"/>` +
      smdLed(122, 112, '#FF453A', true, '') +
      (inStudio ? '' : `<text x="136" y="88" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="5.5">OV2640</text>`) +
      hdr(1, 11, 8, 14, true, 'cast') + hdr(W - 9, 11, 8, 14, true, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'esp32-devkit' || slug === 'esp32-devkitc' || slug === 'esp32-s3-devkitc' || /^board-esp32/.test(slug)) {
    const isS3 = /s3/.test(slug), isMini = /supermini|xiao/.test(slug), is01 = /esp8266-01/.test(slug), isC = slug === 'esp32-devkitc'; // DevKitC (original ESP32): 2x19 J2/J3, no holes — distinct from DOIT DevKit V1 (2x15)
    const W = 180, H = isMini ? 220 : 300;
    const traces = `<g stroke="#394150" stroke-width="1" fill="none" opacity=".6"><path d="M40 120 V220 M52 120 V236 M128 120 V236 M140 120 V220 M66 170 H114"/></g>`;
    let s = pcbBoard(W, H, is01 ? 'hw-pcb-navy' : 'hw-pcb-black', 7, traces);
    // Antenna substrate flush with module (DOIT meander is dark under mask, not a bright gold comb — CU2)
    if (!isMini) {
      s += `<rect x="34" y="8" width="112" height="34" rx="2" fill="#0C0E13"/>` +
        `<path d="M90 42 V34 H64 V14 H78 V30 H92 V14 H106 V30 H120 V14 H116" fill="none" stroke="#6E5A1E" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" opacity=".8"/>`;
    }
    // Brushed steel RF shield with real etching (CU2): ESP32-WROOM-32 / FCC ID:2AC7Z-ESPWROOM32
    const shW = isMini ? 104 : 112, shH = isMini ? 76 : 106;
    s += `<rect x="${(W - shW) / 2}" y="${isMini ? 40 : 42}" width="${shW}" height="${shH}" rx="4" fill="url(#hw-rf-can)" stroke="#68707E" stroke-width="1"/>` +
      `<rect x="${(W - shW) / 2 + 3}" y="${isMini ? 43 : 45}" width="${shW - 6}" height="${shH - 6}" rx="2.5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="0.6"/>` +
      `<text x="${W / 2}" y="68" text-anchor="middle" fill="#2A303B" font-family="sans-serif" font-size="8.5" font-weight="800" letter-spacing="1">ESPRESSIF</text>` +
      `<text x="${W / 2}" y="86" text-anchor="middle" fill="#181C24" font-family="monospace" font-size="9.5" font-weight="800">${isS3 ? 'ESP32-S3-WROOM-1' : isMini ? 'ESP32-C3' : 'ESP32-WROOM-32'}</text>` +
      (isMini ? `<text x="${W / 2}" y="100" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6">Wi-Fi · BLE</text>` +
        `<text x="${W / 2}" y="114" text-anchor="middle" fill="#525B6B" font-family="monospace" font-size="5.5">FCC ID: 2AC7Z</text>`
        : isS3 ? `<text x="${W / 2}" y="100" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6">WiFi CE</text>` +
        `<text x="${W / 2}" y="114" text-anchor="middle" fill="#525B6B" font-family="monospace" font-size="5.3">FCC ID: 2AC7Z-ESP32S3</text>` +
        `<text x="${W / 2}" y="126" text-anchor="middle" fill="#6A7280" font-family="monospace" font-size="4.8">IC: 21098-ESP32S3</text>`
        : `<text x="${W / 2}" y="100" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6">WiFi CE</text>` +
        `<text x="${W / 2}" y="114" text-anchor="middle" fill="#525B6B" font-family="monospace" font-size="5.3">FCC ID:2AC7Z-ESPWROOM32</text>` +
        `<text x="${W / 2}" y="126" text-anchor="middle" fill="#6A7280" font-family="monospace" font-size="4.8">IC:21098-ESPWROOM32</text>`);
    if (!isMini) {
      // Photo-faithful can details (user reference): QR code block bottom-right of the shield + CE mark bottom-left
      const qrX = 116, qrY = 116, cell = 3;
      let qr = `<rect x="${qrX - 2}" y="${qrY - 2}" width="28" height="28" fill="none" stroke="#8A93A3" stroke-width="0.7"/>`;
      const finder = (fx, fy) => `<rect x="${qrX + fx * cell}" y="${qrY + fy * cell}" width="${7 * cell}" height="${7 * cell}" fill="none" stroke="#242933" stroke-width="1.6"/><rect x="${qrX + (fx + 2) * cell}" y="${qrY + (fy + 2) * cell}" width="${3 * cell}" height="${3 * cell}" fill="#242933"/>`;
      qr += finder(0, 0) + finder(1, 0) + finder(0, 1);
      for (let qi = 0; qi < 8; qi++) for (let qj = 0; qj < 8; qj++) {
        const inFinder = (qi < 3 && qj < 3) || (qi > 4 && qj < 3) || (qi < 3 && qj > 4);
        if (!inFinder && ((qi * 31 + qj * 17 + qi * qj * 3) % 5) < 2) qr += `<rect x="${qrX + qi * cell}" y="${qrY + qj * cell}" width="${cell}" height="${cell}" fill="#242933"/>`;
      }
      s += qr + `<text x="48" y="134" fill="#464E5D" font-family="sans-serif" font-size="8" font-weight="800">CE</text>` +
        (isS3 ? '' : `<text x="48" y="143" fill="#6A7280" font-family="monospace" font-size="4.2">CMIIT ID:2018DP2463</text>`);
    }
    // Dual 15-pin gold header strips
    const pinN = isS3 ? 22 : isC ? 19 : isMini ? 9 : 15; // DevKitC-1 (S3) is 2x22 (J1/J3), DevKitC (ESP32) is 2x19 (J2/J3), DevKit V1 is 2x15
    const pitch = isS3 ? 11 : isC ? 12.3 : isMini ? 16 : 15.5;
    s += hdr(6, 46, pinN, pitch, true, 'male');
    s += hdr(W - 15, 46, pinN, pitch, true, 'male');
    // CP2102 right/BOOT side, AMS1117 left/EN side (CU2: previously mirrored). Crystal + auto-reset pair between can and CP2102.
    if (!isMini) {
      s += icChip(104, 204, 26, 26, 'CP2102N', '', 0, 'qfn'); // DevKitC-1 bridge is CP2102N-A02 (feeds left UART Micro-USB)
      s += `<rect x="48" y="206" width="26" height="18" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/>` +
        `<rect x="54" y="200" width="14" height="6" fill="url(#hw-metal-h)"/>` +
        `<text x="61" y="218" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="4.8">${isS3 ? 'SGM2212' : 'AMS1117'}</text>`; // S3 LDO is SGM2212-3.3, not AMS1117
      s += `<rect x="82" y="188" width="18" height="9" rx="1" fill="#181A20" stroke="#5A616E" stroke-width="0.6"/><text x="91" y="194.5" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="4.8">SS14</text>`;
      s += smd(96, 168, 12, 6, '#C88D48') + smd(116, 168, 12, 6, '#1E2128') + smd(56, 176, 12, 6, '#1B1E24') + smd(112, 176, 12, 6, '#1B1E24');
      // (no discrete crystal on DOIT/DevKitC — the 40MHz crystal is inside the WROOM module)
      // Pin silkscreen along both edges: DOIT numeric labels on DevKit V1; real GPIO-number silk on
      // ESP32-S3-DevKitC-1 (batch 32 — was blank, inheriting V1 styling). Absent on mini/ESP-01 branches.
      if (!inStudio && !is01) {
        const silkL2 = isS3
          ? ['3V3', '3V3', 'RST', '4', '5', '6', '7', '15', '16', '17', '18', '8', '3', '46', '9', '10', '11', '12', '13', '14', '5V', 'GND'] // J1 top->bottom (official pin layout v1.1)
          : isC ? ['3V3', 'EN', 'VP', 'VN', 'IO34', 'IO35', 'IO32', 'IO33', 'IO25', 'IO26', 'IO27', 'IO14', 'IO12', 'GND', 'IO13', 'D2', 'D3', 'CMD', '5V'] // J2 pin1(antenna)->19(USB), DevKitC user guide
          : ['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', 'VIN'];
        const silkR2 = isS3
          ? ['GND', 'TX', 'RX', '1', '2', '42', '41', '40', '39', '38', '37', '36', '35', '0', '45', '48', '47', '21', '20', '19', 'GND', 'GND'] // J3 top->bottom
          : isC ? ['GND', 'IO23', 'IO22', 'TX', 'RX', 'IO21', 'GND', 'IO19', 'IO18', 'IO5', 'IO17', 'IO16', 'IO4', 'IO0', 'IO2', 'IO15', 'D1', 'D0', 'CLK'] // J3 pin1->19
          : ['D23', 'D22', 'TX0', 'RX0', 'D21', 'D19', 'D18', 'D5', 'TX2', 'RX2', 'D4', 'D2', 'D15', 'GND', '3V3'];
        silkL2.forEach((t, i) => { const cy = 46 + (i + 0.5) * pitch; s += `<text x="19" y="${cy}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6" font-weight="700" opacity=".92" transform="rotate(-90 19 ${cy})">${t}</text>`; });
        silkR2.forEach((t, i) => { const cy = 46 + (i + 0.5) * pitch; s += `<text x="${W - 19}" y="${cy}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6" font-weight="700" opacity=".92" transform="rotate(90 ${W - 19} ${cy})">${t}</text>`; });
      }
    }
    // Red PWR + user LED (DOIT: blue IO2 east; S3 DevKitC-1: red PWR east + addressable RGB LED west on GPIO38)
    s += isS3 ? smdLed(114, H - 52, '#FF453A', true, 'PWR') + smdLed(64, H - 52, '#FF9F0A', running, 'RGB') : smdLed(64, H - 52, '#FF453A', true, 'PWR') + smdLed(114, H - 52, '#0A84FF', running, 'IO2');
    // EN & BOOT tactile switches flanking bottom USB port; silk sits BESIDE buttons rotated (CU2)
    s += tact(34, H - 36, 16, 18, '#1B1E24', '');
    s += tact(W - 50, H - 36, 16, 18, '#1B1E24', '');
    if (!inStudio && !isMini) {
      s += `<text x="56" y="${H - 27}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6" font-weight="700" transform="rotate(-90 56 ${H - 27})">${isS3 ? 'BOOT' : 'EN'}</text>`; // S3: BOOT left, RESET right (was swapped)
      s += `<text x="${W - 56}" y="${H - 27}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6" font-weight="700" transform="rotate(90 ${W - 56} ${H - 27})">${isS3 ? 'RESET' : 'BOOT'}</text>`;
    }
    // ESP32-S3 DevKitC-1 signature: TWO Micro-USB ports side-by-side on the bottom edge (left=UART bridge, right=native USB)
    s += isS3 ? usb(18, H - 19, 42, 28, 'micro-top') + usb(W - 60, H - 19, 42, 28, 'micro-top') : usb(W / 2 - 21, H - 19, 42, 28, isMini ? 'usb-c' : 'micro-top');
    // DOIT DevKit V1: only the two antenna-end holes; official DevKitC/S3 boards have NONE
    s += (isS3 || isC) ? '' : hole(22, 18, 3.8) + hole(W - 22, 18, 3.8) + (isMini ? hole(22, H - 18, 3.8) + hole(W - 22, H - 18, 3.8) : '');
    return { w: W, h: H, svg: s };
  }

  if (/rp2040-zero/.test(slug)) {
    // Waveshare RP2040 Zero (photo audit): BLUE near-square board, USB-C top edge, castellated pads on THREE
    // edges (west 9 / east 14 / south 10), two white square BOOT/RESET tacts flanking a centre WS2812B LED,
    // RP2040 QFN south-centre, no mounting holes, no BOOTSEL pill (unlike Pico).
    const W = 110, H = 140;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 8);
    s += usb(36, -3, 38, 24, 'usb-c') +
      hdr(0, 16, 9, 12, true, 'cast') + hdr(W - 8, 16, 14, 8.2, true, 'cast') + hdr(8, H - 8, 10, 9.4, false, 'cast') +
      tact(14, 50, 18, 18, '#F2F5FA', '') + tact(78, 50, 18, 18, '#F2F5FA', '') +
      `<rect x="48" y="54" width="14" height="12" rx="2" fill="${running ? '#30D158' : '#274434'}" stroke="#101216"/>` +
      icChip(31, 86, 48, 42, 'RP2040', '', 6, 'qfn');
    if (!inStudio) s += `<text x="23" y="46" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800">BOOT</text>` +
      `<text x="87" y="46" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800">RESET</text>` +
      `<text x="55" y="82" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7.5" font-weight="800">RP2040-Zero</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pi-pico' || slug === 'pi-pico-w' || slug === 'pi-pico-2' || slug === 'pi-pico-2-w' || /^board-(pico|rp2040-zero)/.test(slug)) {
    // Photo-faithful Pico (CU board audit): TRUE 51x21 aspect (110x267), RP2040 AXIS-ALIGNED (not diamond),
    // rectangular crystal west of SoC, cream oval BOOTSEL pill, topside 'LED' silk, blank CYW can + FCC silk below it,
    // plain green antenna keep-out, raspberry logo + hand-lettered name on non-W.
    const isW = /pico(-2)?-w/.test(slug), isP2 = /pico-2/.test(slug), isZeroXiao = /zero/.test(slug);
    const W = 110, H = 267;
    const traces = `<g stroke="#5EE28B" stroke-opacity=".14" stroke-width="1" fill="none"><path d="M16 60 H38 L47 78 M94 60 H72 L63 78 M16 150 H37 L47 132 M94 150 H73 L63 132"/></g>`;
    let s = pcbBoard(W, H, 'hw-pcb-green', 6, traces);
    s += hdr(0, 14, 20, 12, true, 'cast');
    s += hdr(W - 8, 14, 20, 12, true, 'cast');
    s += usb(W / 2 - 19, -3, 38, 25, isZeroXiao ? 'usb-c' : 'micro-top');
    if (!inStudio) s += `<text x="24" y="35" text-anchor="end" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800">LED</text><text x="${W / 2}" y="12" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800">USB</text>`;
    s += smdLed(30, 32, '#EDE3C2', running, '');
    // BOOTSEL: silver rect tact with large CREAM OVAL pill (long axis across board), silk west vertical
    s += `<rect x="42" y="38" width="26" height="18" rx="3" fill="url(#hw-metal-h)" stroke="#5F6775"/>` +
      `<ellipse cx="55" cy="47" rx="10" ry="5.5" fill="#F2E8C9" stroke="#B8A888"/>` +
      (!inStudio ? `<text x="36" y="47" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800" transform="rotate(-90 36 47)">BOOTSEL</text>` : '');
    // SMPS inductor west of the Winbond flash (was drawn fully underneath it, invisible)
    s += `<rect x="18" y="64" width="14" height="14" rx="2" fill="#2A2E38" stroke="#626A78"/><circle cx="25" cy="71" r="4" fill="#1C1F26"/>`;
    s += icChip(74, 68, 20, 16, 'W25Q', '', 4, 'soic');
    // RP2040/RP2350 QFN-56 AXIS-ALIGNED: raspberry logo centre + rotated etch lines at west edge
    s += icChip(33, 104, 44, 44, '', '', 7, 'qfn') +
      `<circle cx="55" cy="126" r="7" fill="none" stroke="#C8CFD9" stroke-width="1.4"/>` +
      [[51, 122], [59, 122], [55, 128], [51, 130], [59, 130]].map(([dx, dy]) => `<circle cx="${dx}" cy="${dy}" r="1.3" fill="none" stroke="#C8CFD9" stroke-width="0.9"/>`).join('') +
      `<text x="39" y="126" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="4.5" transform="rotate(-90 39 126)">${isP2 ? 'RP2350' : 'RP2-B2 21/24'}</text>` +
      `<text x="45" y="126" text-anchor="middle" fill="#6E7685" font-family="monospace" font-size="4" transform="rotate(-90 45 126)">P65W87.00</text>`;
    // Rectangular SMD crystal west of SoC, gold end caps, long axis along board
    s += `<rect x="16" y="112" width="10" height="20" rx="2" fill="#C8CFD9" stroke="#7B8392"/>` +
      `<rect x="16" y="112" width="10" height="4" fill="#C9A86A"/><rect x="16" y="128" width="10" height="4" fill="#C9A86A"/>` +
      (!inStudio ? `<text x="21" y="122" text-anchor="middle" fill="#565E6C" font-family="monospace" font-size="4.2" transform="rotate(-90 21 122)">AEL12.0</text>` : '');
    if (isW) {
      // DEBUG on W: cream JST-style socket SE of SoC
      s += `<rect x="64" y="168" width="26" height="14" rx="2" fill="#E8ECF2" stroke="#9AA3B2"/>` +
        `<rect x="68" y="173" width="4" height="4" fill="#171A21"/><rect x="75" y="173" width="4" height="4" fill="#171A21"/><rect x="82" y="173" width="4" height="4" fill="#171A21"/>` +
        (!inStudio ? `<text x="94" y="178" fill="#C9F5D8" font-family="sans-serif" font-size="5" font-weight="800">DEBUG</text>` : '') +
        // BLANK wireless can (no text on real can), FCC/IC silkscreen BELOW it, plain dark-green antenna keep-out triangle at tip
        `<rect x="14" y="188" width="82" height="48" rx="4" fill="url(#hw-rf-can)" stroke="#6C7482"/>` +
        `<rect x="8" y="247" width="94" height="20" fill="#0A5C2E" opacity=".9"/><rect x="20" y="256" width="26" height="3" fill="url(#hw-gold)"/><rect x="64" y="256" width="26" height="3" fill="url(#hw-gold)"/>` +
        (!inStudio ? `<text x="55" y="244" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="700">FCC ID:2ABCB-${isP2 ? 'PICO2W' : 'PICOW'}</text>` +
          `<text x="55" y="253" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" font-weight="700">IC:20953-${isP2 ? 'PICO2W' : 'PICOW'}</text>` +
          `<text x="13" y="150" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7.5" font-weight="800" transform="rotate(-90 13 150)">${isP2 ? 'Raspberry Pi Pico 2 W © 2024' : 'Raspberry Pi Pico W © 2021'}</text>` : '');
    } else if (!isZeroXiao) {
      // DEBUG non-W: 3 castellated pads on the WEST end of the far SHORT edge + pointer triangle
      s += hdr(6, H - 8, 3, 12, false, 'cast') +
        `<path d="M12 ${H - 17} L20 ${H - 17} L16 ${H - 10} Z" fill="#FFFFFF"/>` +
        (!inStudio ? `<text x="26" y="${H - 3}" fill="#FFFFFF" font-family="sans-serif" font-size="5" font-weight="800">DEBUG</text>` : '');
      // White raspberry outline logo (berry + holes + leaves) in the blank far half
      s += `<circle cx="55" cy="224" r="13" fill="none" stroke="#FFFFFF" stroke-width="2"/>` +
        [[48, 218], [62, 218], [55, 224], [48, 230], [62, 230], [55, 214], [55, 234]].map(([dx, dy]) => `<circle cx="${dx}" cy="${dy}" r="2.2" fill="none" stroke="#FFFFFF" stroke-width="1.1"/>`).join('') +
        `<ellipse cx="47" cy="208" rx="4.5" ry="8" fill="none" stroke="#FFFFFF" stroke-width="1.6" transform="rotate(-28 47 208)"/>` +
        `<ellipse cx="63" cy="208" rx="4.5" ry="8" fill="none" stroke="#FFFFFF" stroke-width="1.6" transform="rotate(28 63 208)"/>` +
        (!inStudio ? `<text x="14" y="200" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7.5" font-weight="800" transform="rotate(-90 14 200)">${isP2 ? 'Raspberry Pi Pico 2 © 2024' : 'Raspberry Pi Pico © 2020'}</text>` : '');
    } else {
      s += `<text x="${W / 2}" y="222" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800">RP2040 Zero</text>`;
    }
    s += hole(18, 16, 3.4) + hole(W - 18, 16, 3.4) + hole(18, H - 16, 3.4) + hole(W - 18, H - 16, 3.4);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'arduino-nano') {
    // Genuine classic Nano traced from the David Mellis Commons photo, rotated 180° to match pin data
    // (USB north): royal-blue PCB, bare solder-dome pin holes (no fitted pins), Mini-B shell protruding north
    // with dark mouth + spring tongue, FT232RL between USB and MCU, 45° TQFP-32, diagonal crystal SE of MCU,
    // NANO silk, silver reset rect with cream pill, 102 resistors + LED row (L POW TX RX west→east), ICSP pads,
    // big gold-rimmed corner holes, RX0/TX1 silkscreen at the south-east column.
    const W = 96, H = 240;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += usb(W / 2 - 20, -2, 40, 38, 'mini-top');
    // FT232RL QFN north of MCU + its small load crystal west of it
    s += icChip(38, 44, 20, 20, 'FT232', 'RL', 7, 'qfn');
    s += `<rect x="22" y="50" width="10" height="8" rx="3.5" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.6"/>`;
    // Solder-dome holes both edges (bare board, as photographed) — centres x=7.5/88.5 align with data pin pos
    s += hdr(3, 18, 15, 13.6, true, 'solder') + hdr(W - 12, 18, 15, 13.6, true, 'solder');
    if (!inStudio) {
      const nanoW = ['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'];
      const nanoE = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX0', 'TX1'];
      nanoW.forEach((t, i) => { const cy = 18 + (i + 0.5) * 13.6; s += `<text x="16" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="4.8" font-weight="700" opacity=".92" transform="rotate(90 16 ${cy})">${t}</text>`; });
      nanoE.forEach((t, i) => { const cy = 18 + (i + 0.5) * 13.6; s += `<text x="${W - 16}" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="4.8" font-weight="700" opacity=".92" transform="rotate(90 ${W - 16} ${cy})">${t}</text>`; });
    }
    // 45°-rotated TQFP-32 ATmega328P-AU diamond, centre (48,100)
    s += `<g transform="rotate(45 48 100)">` + icChip(29.5, 81.5, 37, 37, 'ATMEGA328P', 'AU', 8, 'qfp') + `</g>`;
    // Diagonal silver crystal SE of the diamond (photo NW of MCU, rotated 180°)
    s += `<g transform="rotate(-45 70 124)"><rect x="57" y="119" width="26" height="10" rx="5" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.7"/><rect x="60" y="121.5" width="20" height="5" rx="2.5" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="0.6"/></g>`;
    if (!inStudio) s += `<text x="48" y="142" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="10" font-weight="800" letter-spacing="3">NANO</text>`;
    // Reset: wide silver rect with dark window + cream oval pill, centred (photo)
    s += `<rect x="30" y="150" width="36" height="21" rx="3" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="1"/>` +
      `<rect x="36" y="155" width="24" height="11" rx="2" fill="#3A4048"/>` +
      `<ellipse cx="48" cy="160.5" rx="9" ry="4" fill="#F2E8C9" stroke="#B8A888" stroke-width="0.7"/>`;
    // 102 series resistors (dark, north) + LED row with silk labels south — west→east L, POW, TX, RX (photo, rotated)
    const nanoLeds = [
      { lbl: 'L', col: '#FF9F0A', on: running },
      { lbl: 'POW', col: '#FF453A', on: true },
      { lbl: 'TX', col: '#7ED321', on: running },
      { lbl: 'RX', col: '#7ED321', on: false }
    ];
    nanoLeds.forEach((led, i) => {
      const lx = 27 + i * 14;
      s += `<rect x="${lx - 3.5}" y="176" width="7" height="10" rx="1.5" fill="#26292F" stroke="#48505C" stroke-width="0.5"/>` +
        `<text x="${lx}" y="184" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="3.6">102</text>` +
        `<rect x="${lx - 3.5}" y="190" width="7" height="12" rx="2" fill="${led.on ? led.col : '#D8E4D8'}" opacity="${led.on ? '.95' : '.55'}" stroke="#9AA3B2" stroke-width="0.5"/>` +
        (led.on ? `<circle cx="${lx}" cy="196" r="7" fill="${led.col}" opacity=".25"/>` : '') +
        (!inStudio ? `<text x="${lx}" y="211" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="4.6" font-weight="800">${led.lbl}</text>` : '');
    });
    // ICSP: 2x3 bare pads at far south end inside a white silk outline (photo: header unpopulated on genuine board)
    s += `<rect x="33" y="218" width="30" height="17" rx="1.5" fill="none" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="0.9"/>`;
    for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++)
      s += `<rect x="${38 + col * 8}" y="${222 + r * 8}" width="5" height="5" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.4"/><circle cx="${40.5 + col * 8}" cy="${224.5 + r * 8}" r="1.4" fill="#2A2F3A"/>`;
    // Large gold-rimmed corner mounting holes (all four corners, as photographed)
    [[9, 9], [W - 9, 9], [9, H - 9], [W - 9, H - 9]].forEach(([hx, hy]) => {
      s += `<circle cx="${hx}" cy="${hy}" r="5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.8"/><circle cx="${hx}" cy="${hy}" r="2.6" fill="#14171D"/>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'arduino-nano-every') {
    // Nano Every (batch 29): matte-black PCB (vs classic royal blue), Micro-B north, ATSAMD11 USB-serial
    // QFN, 45° TQFP-32 ATmega4809 diamond, NANO EVERY silk, cream reset pill — same 96x240 pin field as classic.
    const W = 96, H = 240;
    let s = pcbBoard(W, H, 'hw-pcb-black', 6);
    s += usb(W / 2 - 17, -2, 34, 36, 'micro-top');
    s += icChip(38, 44, 20, 20, 'SAMD11', '', 7, 'qfn');
    s += `<rect x="22" y="50" width="10" height="8" rx="3.5" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.6"/>`;
    s += hdr(3, 18, 15, 13.6, true, 'solder') + hdr(W - 12, 18, 15, 13.6, true, 'solder');
    if (!inStudio) {
      const nanoW = ['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'];
      const nanoE = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX0', 'TX1'];
      nanoW.forEach((t, i) => { const cy = 18 + (i + 0.5) * 13.6; s += `<text x="16" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="4.8" font-weight="700" opacity=".92" transform="rotate(90 16 ${cy})">${t}</text>`; });
      nanoE.forEach((t, i) => { const cy = 18 + (i + 0.5) * 13.6; s += `<text x="${W - 16}" y="${cy}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="4.8" font-weight="700" opacity=".92" transform="rotate(90 ${W - 16} ${cy})">${t}</text>`; });
    }
    s += `<g transform="rotate(45 48 100)">` + icChip(29.5, 81.5, 37, 37, 'ATMEGA4809', '', 8, 'qfp') + `</g>`;
    s += `<g transform="rotate(-45 70 124)"><rect x="57" y="119" width="26" height="10" rx="5" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.7"/><rect x="60" y="121.5" width="20" height="5" rx="2.5" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="0.6"/></g>`;
    if (!inStudio) s += `<text x="48" y="142" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800" letter-spacing="2">NANO EVERY</text>`;
    s += `<rect x="30" y="150" width="36" height="21" rx="3" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="1"/>` +
      `<rect x="36" y="155" width="24" height="11" rx="2" fill="#3A4048"/>` +
      `<ellipse cx="48" cy="160.5" rx="9" ry="4" fill="#F2E8C9" stroke="#B8A888" stroke-width="0.7"/>`;
    const evLeds = [
      { lbl: 'L', col: '#FF9F0A', on: running },
      { lbl: 'POW', col: '#FF453A', on: true }
    ];
    evLeds.forEach((led, i) => {
      const lx = 38 + i * 20;
      s += `<rect x="${lx - 3.5}" y="182" width="7" height="10" rx="1.5" fill="#26292F" stroke="#48505C" stroke-width="0.5"/>` +
        `<rect x="${lx - 3.5}" y="196" width="7" height="12" rx="2" fill="${led.on ? led.col : '#D8E4D8'}" opacity="${led.on ? '.95' : '.55'}" stroke="#9AA3B2" stroke-width="0.5"/>` +
        (led.on ? `<circle cx="${lx}" cy="202" r="7" fill="${led.col}" opacity=".25"/>` : '') +
        (!inStudio ? `<text x="${lx}" y="216" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="4.6" font-weight="800">${led.lbl}</text>` : '');
    });
    [[9, 9], [W - 9, 9], [9, H - 9], [W - 9, H - 9]].forEach(([hx, hy]) => {
      s += `<circle cx="${hx}" cy="${hy}" r="5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.8"/><circle cx="${hx}" cy="${hy}" r="2.6" fill="#14171D"/>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'nodemcu-esp8266' || slug === 'wemos-d1-mini' || /^board-(nodemcu|wemos-d1)/.test(slug)) {
    const isD1 = /wemos-d1/.test(slug);
    const W = 172, H = isD1 ? 210 : 254;
    let s = pcbBoard(W, H, isD1 ? 'hw-pcb-blue' : 'hw-pcb-black', 7);
    // Antenna: E-shaped folded meander — spine on east edge with 3 horizontal prongs pointing west, feed from can (photo audit)
    s += `<rect x="32" y="8" width="108" height="36" rx="2" fill="#0C0E13"/>` +
      `<path d="M86 44 V38 H124 V14 M124 23 H98 M124 32 H98" fill="none" stroke="url(#hw-gold)" stroke-width="3.4" stroke-linecap="square" opacity=".95"/>` +
      `<rect x="120" y="12" width="20" height="32" fill="none" stroke="url(#hw-gold)" stroke-width="1" opacity=".35"/>`;
    // Ai-Thinker can etch, TWO-COLUMN layout as etched: Ai roundel + WiFi pill logos, label column left, values right
    s += `<rect x="32" y="44" width="108" height="88" rx="3.5" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<circle cx="48" cy="62" r="8" fill="none" stroke="#242933" stroke-width="1.4"/><text x="48" y="65.5" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="7" font-weight="800">Ai</text>` +
      `<rect x="104" y="54" width="26" height="13" rx="6" fill="none" stroke="#242933" stroke-width="1.3"/><text x="117" y="63.5" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="6.5" font-weight="800">WiFi</text>` +
      `<text x="42" y="86" fill="#242933" font-family="sans-serif" font-size="6.5" font-weight="700">MODEL</text><text x="122" y="86" text-anchor="end" fill="#1C212B" font-family="sans-serif" font-size="7" font-weight="800">ESP8266MOD</text>` +
      `<text x="42" y="100" fill="#242933" font-family="sans-serif" font-size="6.5" font-weight="700">VENDOR</text><text x="122" y="100" text-anchor="end" fill="#1C212B" font-family="sans-serif" font-size="7" font-weight="800">AI-THINKER</text>` +
      `<text x="42" y="114" fill="#242933" font-family="sans-serif" font-size="9" font-weight="800">FC</text><text x="122" y="114" text-anchor="end" fill="#464E5D" font-family="sans-serif" font-size="6.5" font-weight="700">ISM 2.4GHZ</text>` +
      `<text x="122" y="126" text-anchor="end" fill="#6A7280" font-family="sans-serif" font-size="5.5">PA +25dBm 802.11b/g/n</text>`;
    s += hdr(6, 34, isD1 ? 8 : 15, isD1 ? 18 : 13.6, true, 'male') + hdr(W - 15, 34, isD1 ? 8 : 15, isD1 ? 18 : 13.6, true, 'male');
    if (!inStudio && !isD1) {
      const nmL = ['A0', 'G', 'VU', 'S3', 'S2', 'S1', 'SC', 'S0', 'SK', 'G', '3V', 'EN', 'RST', 'G', 'VIN'];
      const nmR = ['D0', 'D1', 'D2', 'D3', 'D4', '3V', 'G', 'D5', 'D6', 'D7', 'D8', 'RX', 'TX', 'G', '3V'];
      nmL.forEach((t, i) => { const cy = 34 + (i + 0.5) * 13.6; s += `<text x="19" y="${cy}" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="5" font-weight="700" opacity=".9" transform="rotate(-90 19 ${cy})">${t}</text>`; });
      nmR.forEach((t, i) => { const cy = 34 + (i + 0.5) * 13.6; s += `<text x="${W - 19}" y="${cy}" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="5" font-weight="700" opacity=".9" transform="rotate(90 ${W - 19} ${cy})">${t}</text>`; });
    }
    // CH340G portrait SOIC-16 in USB half; AMS1117 centre with silver tab; crystal + tantalum between (CU2)
    s += icChip(30, 162, 26, 42, 'CH340G', '', 8, 'soic');
    s += `<rect x="92" y="158" width="26" height="18" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/><rect x="98" y="152" width="14" height="6" fill="url(#hw-metal-h)"/><text x="105" y="170" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="4.6">AMS1117 3.3</text>`;
    s += xtal(62, 166, 20, 8, '') + smd(64, 182, 12, 6, '#8A6D1F');
    // White silkscreen component outlines (defining LoLin V3 feature)
    s += `<rect x="30" y="42" width="112" height="92" rx="3" fill="none" stroke="#FFFFFF" stroke-opacity=".4"/>` +
      `<rect x="28" y="160" width="30" height="46" rx="2" fill="none" stroke="#FFFFFF" stroke-opacity=".35"/>` +
      `<rect x="90" y="156" width="30" height="22" rx="2" fill="none" stroke="#FFFFFF" stroke-opacity=".35"/>`;
    if (isD1) s += `<text x="${W / 2}" y="176" text-anchor="middle" fill="#E8EEF7" font-family="sans-serif" font-size="9.5" font-weight="800">WEMOS D1 MINI</text>`;
    else s += `<text x="24" y="196" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="7" font-weight="800" opacity=".85" transform="rotate(-90 24 196)">LoLin</text>` +
      `<text x="160" y="24" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="5.5" font-weight="700" opacity=".75" transform="rotate(90 160 24)">Ver 0.1</text>`;
    s += tact(32, H - 38, 16, 16, '#1B1E24', 'RST') + tact(W - 48, H - 38, 16, 16, '#1B1E24', 'FLASH');
    s += usb(W / 2 - 21, H - 24, 42, 28, 'micro-top');
    s += hole(20, 16, 3.6) + hole(W - 20, 16, 3.6) + hole(20, H - 16, 3.6) + hole(W - 20, H - 16, 3.6);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'stm32-bluepill') {
    // Real order USB->BOOT jumpers+RESET->MCU->crystals->LEDs->SWD (CU46). USB is Micro-B (verified stm32-base/Commons).
    const W = 152, H = 250;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += usb(W / 2 - 18, -3, 36, 24, 'micro-top');
    s += hdr(5, 22, 20, 10.6, true, 'solder') + hdr(W - 14, 22, 20, 10.6, true, 'solder'); // bare assembled clone: plated holes, not fitted pins
    if (!inStudio) {
      const bpL = ['B12', 'B13', 'B14', 'B15', 'A8', 'A9', 'A10', 'A11', 'A12', 'A15', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', '5V', 'G', '3.3'];
      const bpR = ['G', 'G', '3.3', 'R', 'B11', 'B10', 'B1', 'B0', 'A7', 'A6', 'A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'C15', 'C14', 'C13', 'VB'];
      bpL.forEach((t, i) => { const cy = 22 + (i + 0.5) * 10.6; s += `<text x="18" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="4.6" font-weight="700" opacity=".9" transform="rotate(90 18 ${cy})">${t}</text>`; });
      bpR.forEach((t, i) => { const cy = 22 + (i + 0.5) * 10.6; s += `<text x="${W - 18}" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="4.6" font-weight="700" opacity=".9" transform="rotate(90 ${W - 18} ${cy})">${t}</text>`; });
    }
    // BOOT0/BOOT1: 1x2 headers side-by-side horizontal pairs with YELLOW shunts bridging pin 0-1, '1' marks east (photo audit)
    [[32, 'BOOT0'], [52, 'BOOT1']].forEach(([jy, lbl]) => {
      s += `<rect x="28" y="${jy}" width="7" height="7" fill="url(#hw-gold)"/><rect x="38" y="${jy}" width="7" height="7" fill="url(#hw-gold)"/>` +
        `<rect x="26" y="${jy - 2}" width="20" height="11" rx="2" fill="#CE8A5E" stroke="#8C5A34"/>` +
        (!inStudio ? `<text x="52" y="${jy + 9}" fill="#DDEBFF" font-family="sans-serif" font-size="5" font-weight="700">${lbl}</text><text x="49" y="${jy + 2}" fill="#DDEBFF" font-family="sans-serif" font-size="4.5">1</text>` : '');
    });
    // RESET: silver tact with WHITE plunger on the west edge north end (was drawn over the BOOT0 shunt); horizontal RESET silk east of it (photo audit)
    s += tact(26, 6, 22, 15, '#F2F5FA', '');
    if (!inStudio) s += `<text x="54" y="17" fill="#DDEBFF" font-family="sans-serif" font-size="5.5" font-weight="700">RESET</text>` +
      `<text x="112" y="64" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="700" opacity=".85">STM32</text>`;
    // LQFP-48 (12/side) rotated 225° so pin-1 dot sits at the SWD-side corner as in photos (CU46)
    s += `<g transform="rotate(225 ${W / 2} 118)">` + icChip(W / 2 - 22, 96, 44, 44, 'STM32F103', 'C8T6', 12, 'qfp') + `</g>`;
    // Crystals south of MCU, vertical: silver HC49SMD 8.000 (Y2) + black RECTANGULAR RTC can with 32.768K etched ON its face (Y1)
    s += xtal(34, 156, 26, 12, '8.000', true) +
      `<rect x="88" y="158" width="11" height="24" rx="2" fill="#17191E" stroke="#3A4048"/>` +
      (!inStudio ? `<text x="93.5" y="170" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="4.2" transform="rotate(-90 93.5 170)">32.768K</text>` +
        `<text x="26" y="166" fill="#DDEBFF" font-family="sans-serif" font-size="5" font-weight="700">Y2</text>` +
        `<text x="102" y="164" fill="#DDEBFF" font-family="sans-serif" font-size="5" font-weight="700">Y1</text>` : '');
    // LEDs at far end: PWR east (cream), PC13 west (clear/green) — sides swapped from earlier art (photo audit)
    s += smdLed(104, 208, '#EDE3C2', true, '') + smdLed(38, 208, '#BFE8C8', running, '');
    if (!inStudio) s += `<text x="112" y="212" fill="#DDEBFF" font-family="sans-serif" font-size="5.5" font-weight="700">PWR</text>` +
      `<text x="30" y="212" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="5.5" font-weight="700">PC13</text>`;
    // SWD: 1x4 header protruding from the FAR short edge (portrait bottom), labels above the pins
    s += hdr(52, H - 8, 4, 19, false, 'male');
    if (!inStudio) {
      ['3V3', 'DIO', 'CLK', 'GND'].forEach((t, i) => {
        s += `<text x="${61.5 + i * 19}" y="${H - 13}" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="4.6" font-weight="700">${t}</text>`;
      });
      s += `<text x="48" y="${H - 13}" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="5" font-weight="700" opacity=".8">SWD</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (/^board-bbc-micro-?bit/.test(slug) || slug === 'bbc-microbit') {
    // micro:bit V2 FRONT (photo audit): NO front LED matrix (LEDs are on the reverse) — diamond processor centre,
    // Micro-USB + black RESET + cream JST-PH battery connector along the top edge, gold meander antenna NW,
    // QR sticker, gold crystal NE of processor, BBC silk SE, gold edge fingers along the bottom.
    const W = 210, H = 170;
    let s = pcbBoard(W, H, 'hw-pcb-black', 10);
    s += `<g transform="rotate(45 105 88)">` + icChip(76, 59, 58, 58, 'nRF52833', '', 8, 'qfn') + `</g>` +
      usb(58, -3, 48, 28, 'micro-top') +
      tact(140, 8, 20, 20, '#17191E', '') +
      `<rect x="166" y="4" width="34" height="26" rx="3" fill="#E8D9B8" stroke="#A68F5E"/><path d="M176 12 V22 M186 12 V22" stroke="#8A7A52" stroke-width="2.4"/>` +
      `<path d="M12 40 V16 H34 V32 H52 V16 H64" fill="none" stroke="url(#hw-gold)" stroke-width="3" opacity=".9"/>` +
      xtal(152, 54, 22, 9, '32.768') +
      `<rect x="150" y="92" width="26" height="26" rx="2" fill="#E8ECF2"/><path d="M154 96 h5 v5 h-5 Z M162 96 h5 v5 h-5 Z M154 104 h5 v5 h-5 Z M162 104 h5 v5 h-5 Z" fill="#17191E"/>` +
      smd(30, 110, 14, 10, '#1D2027') + smd(38, 122, 12, 6, '#C88D48');
    if (!inStudio) s += `<text x="168" y="140" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="8" font-weight="800">BBC micro:bit</text><text x="168" y="152" text-anchor="middle" fill="#9AA3B2" font-family="sans-serif" font-size="6.5" font-weight="700">V2</text>`;
    // Gold edge-connector fingers: all 21 contacts (P0–P16, P19, P20, 3V, 0V), centres 16.4+i*8.86, holes y=H-12
    for (let i = 0; i < 21; i++) {
      const cx = 16.4 + i * 8.86;
      s += `<rect x="${(cx - 3.5).toFixed(1)}" y="${H - 28}" width="7" height="28" rx="2" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.7"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${H - 12}" r="2.2" fill="#14171D"/>`;
      const lbl = i === 0 ? '0' : i === 1 ? '1' : i === 2 ? '2' : i === 19 ? '3V' : i === 20 ? '0V' : '';
      if (lbl && !inStudio) s += `<text x="${cx.toFixed(1)}" y="${H - 32}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="6.5" font-weight="800">${lbl}</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'teensy-40' || /^board-(teensy|wio-terminal)/.test(slug) || slug === 'seeed-wio-terminal') {
    const isWio = /wio/.test(slug);
    const W = isWio ? 200 : 140, H = isWio ? 150 : 220;
    if (isWio) {
      let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#ECEFF4" stroke="#9AA3B2" stroke-width="1.5"/>` +
        `<rect x="14" y="14" width="136" height="110" rx="5" fill="#0B111C" stroke="#2D3748" stroke-width="2"/>` +
        `<text x="82" y="64" text-anchor="middle" fill="#409CFF" font-family="monospace" font-size="12" font-weight="700">Wio Terminal</text>` +
        `<text x="82" y="84" text-anchor="middle" fill="#8CCBFF" font-family="monospace" font-size="9">2.4" LCD · ATSAMD51</text>` +
        `<circle cx="174" cy="108" r="14" fill="#1F6ED4" stroke="#114285" stroke-width="1.2"/><circle cx="174" cy="108" r="7" fill="#3B8BF5"/>` +
        hdr(11, 136, 13, 13.5, false, 'cast');
      if (!inStudio) ['D1', 'D2', 'D3', 'A0', 'A1', 'A2', 'A3', 'SDA', 'SCL', 'TX', 'RX', '5V', 'GND'].forEach((t, i) => { s += `<text x="${18 + i * 13.5}" y="132" text-anchor="middle" fill="#3A4048" font-family="monospace" font-size="4.6" font-weight="700">${t}</text>`; });
      return { w: W, h: H, svg: s };
    }
    // Teensy 4.0 (CU small-boards audit): Micro-B top, IMXRT1062 QFN, 24MHz crystal, MKL02 bootloader chip,
    // orange pin-13 LED, red PGM LED + far-end program button, gold plated holes with pin NUMBERS silkscreened.
    let s = pcbBoard(W, H, 'hw-pcb-green', 5);
    s += usb(W / 2 - 18, -3, 36, 24, 'micro-top');
    s += hdr(4, 22, 14, 13.5, true, 'cast') + hdr(W - 12, 22, 14, 13.5, true, 'cast');
    if (!inStudio) {
      const tL = ['G', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '23', 'VIN']; // west-edge list (was swapped)
      const tR = ['5V', '3V', '22', '21', '20', '19', '18', '17', '16', '15', '14', '13', '12', '11'];
      tL.forEach((t, i) => { const cy = 22 + (i + 0.5) * 13.5; s += `<text x="17" y="${cy}" text-anchor="middle" fill="#FFE9B8" font-family="monospace" font-size="5" font-weight="700" transform="rotate(90 17 ${cy})">${t}</text>`; });
      tR.forEach((t, i) => { const cy = 22 + (i + 0.5) * 13.5; s += `<text x="${W - 17}" y="${cy}" text-anchor="middle" fill="#FFE9B8" font-family="monospace" font-size="5" font-weight="700" transform="rotate(90 ${W - 17} ${cy})">${t}</text>`; });
    }
    s += icChip(W / 2 - 24, 62, 48, 48, 'IMXRT1062', '', 8, 'qfn');
    s += xtal(26, 126, 24, 9, '24M') +
      icChip(98, 36, 24, 16, 'MKL02', '', 4, 'qfn') +
      smdLed(112, 150, '#FF9F0A', running, '13') + smdLed(28, 150, '#FF453A', true, '');
    s += tact(12, H - 30, 18, 14, '#F2F5FA', '') + // tiny program button at the bottom-west corner
      (!inStudio ? `<text x="36" y="${H - 19}" fill="#FFE9B8" font-family="monospace" font-size="5.5" font-weight="700">PGM</text>` : '');
    return { w: W, h: H, svg: s };
  }

  /* ================= 2. SENSORS ================= */
  if (slug === 'dht22' || slug === 'dht11' || /sensor-module-(dht11|am2320)/.test(slug)) {
    const isAm = /am2320/.test(slug);
    const isBlue = !isAm && (slug === 'dht11' || /dht11/.test(slug));
    const W = 136, H = 200;
    // Real colours (CU4): DHT22 bright white-cream; DHT11 vivid cyan-blue (NOT servo royal blue); AM2320 white.
    const fill = isBlue ? `url(#hw-dht11)` : isAm ? '#F2F4F8' : '#F7F5EE';
    const barCol = isBlue ? '#129BD3' : isAm ? '#F2F4F8' : '#F7F5EE';
    const edgeCol = isBlue ? '#0B6FA8' : '#B5AE99';
    const bodyY = isBlue || isAm ? 14 : 32, bodyH = 134;
    let s = '';
    if (!isBlue && !isAm) {
      // DHT22: full-width hanging tab with sloping shoulders + large hole (was a tiny central nub)
      s += `<path d="M14 ${bodyY + 6} L30 8 H106 L122 ${bodyY + 6} Z" fill="${fill}" stroke="${edgeCol}" stroke-width="1.2"/>` +
        `<circle cx="68" cy="19" r="7" fill="#171A20" stroke="${edgeCol}" stroke-width="0.8"/>`;
    }
    s += `<polygon points="122,${bodyY + 8} 129,${bodyY + 15} 129,${bodyY + bodyH + 15} 122,${bodyY + bodyH + 8}" fill="${isBlue ? '#0B6FA8' : '#9A9482'}"/>` +
      `<polygon points="14,${bodyY + bodyH - 4} 122,${bodyY + bodyH - 4} 129,${bodyY + bodyH + 3} 21,${bodyY + bodyH + 3}" fill="${isBlue ? '#0B6FA8' : '#9A9482'}" opacity=".7"/>` +
      `<rect x="14" y="${bodyY}" width="108" height="${bodyH}" rx="8" fill="${fill}" stroke="${edgeCol}" stroke-width="1.4"/>` +
      `<rect x="14" y="${bodyY}" width="108" height="${bodyH}" rx="8" fill="url(#hw-sheen)"/>`;
    if (isAm) {
      // AM2320: field of small round air holes, no tab/lattice
      for (let r = 0; r < 5; r++) for (let col = 0; col < 6; col++)
        s += `<circle cx="${30 + col * 15}" cy="${34 + r * 14}" r="2.4" fill="#3A404B"/>`;
    } else if (isBlue) {
      // DHT11 grille: 3 cols x 5 rows square windows + side edge slots + 3 top-edge notches, as open lattice
      s += `<rect x="30" y="${bodyY + 18}" width="76" height="76" fill="#0A3D5C"/>`;
      for (let i = 0; i < 4; i++) s += `<rect x="${30 + i * 25.3}" y="${bodyY + 18}" width="6" height="76" fill="${barCol}"/>`;
      for (let i = 0; i < 6; i++) s += `<rect x="30" y="${bodyY + 18 + i * 15.2}" width="76" height="5" fill="${barCol}"/>`;
      for (let r = 0; r < 5; r++) { s += `<rect x="14" y="${bodyY + 24 + r * 15}" width="9" height="7" fill="#0A3D5C"/><rect x="113" y="${bodyY + 24 + r * 15}" width="9" height="7" fill="#0A3D5C"/>`; }
      [44, 62, 80].forEach((nx) => { s += `<rect x="${nx}" y="${bodyY}" width="10" height="5" fill="#0A3D5C"/>`; });
    } else {
      // DHT22 grille: white lattice bars over dark interior (windows are see-through, bars are body colour)
      s += `<rect x="24" y="${bodyY + 14}" width="88" height="66" fill="#4C483E"/>`;
      for (let i = 0; i < 6; i++) s += `<rect x="${24 + i * 17.6}" y="${bodyY + 14}" width="6" height="66" fill="${barCol}"/>`;
      for (let i = 0; i < 5; i++) s += `<rect x="24" y="${bodyY + 14 + i * 16.5}" width="88" height="5.5" fill="${barCol}"/>`;
    }
    // Solid lower band carries the marking
    s += isAm
      ? `<text x="68" y="${bodyY + 122}" text-anchor="middle" fill="#575247" font-family="monospace" font-size="11" font-weight="800">AM2320</text>`
      : isBlue
        ? '' // DHT11 front lower band is BLANK in photos (id etched on back only)
        : `<text x="68" y="${bodyY + 118}" text-anchor="middle" fill="#8A8578" font-family="monospace" font-size="8.5" font-weight="600">AOSONG DHT22</text>` +
          `<text x="68" y="${bodyY + 130}" text-anchor="middle" fill="#8A8578" font-family="monospace" font-size="6.5" opacity=".8">SN:13080086F</text>`;
    // 4 flat blade pins, narrow centred span, ~35% of body height (photo audit)
    [44, 60, 76, 92].forEach((px) => {
      s += `<rect x="${px - 2}" y="${bodyY + bodyH}" width="4" height="34" rx="0.8" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.5"/>`;
    });
    if (live.showReadout && p.tempC != null) {
      s += `<rect x="20" y="${bodyY + 96}" width="96" height="22" rx="4" fill="#0F141B" opacity=".92"/><text x="68" y="${bodyY + 111}" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="11" font-weight="700">${(+p.tempC).toFixed(1)}°C ${Math.round(p.humidity || 0)}%</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bme280' || slug === 'bmp280' || slug === 'bme680' || slug === 'sht31' || /sensor-module-(bmp280|bme680|sht31)/.test(slug)) {
    const W = 132, H = 160;
    const isPurp = /bme280|bme680|sht31/.test(slug);
    let s = pcbBoard(W, H, isPurp ? 'hw-pcb-purple' : 'hw-pcb-blue', 7); // GY-BMP280 boards are BLUE (audit)
    s += hole(16, 16, 5); // GY boards carry ONE corner mounting hole
    // Bosch LGA-8 can: darker lid, pressure port clearly OFF-CENTRE (~20% from left edge, mid-height), pin-1 dot + etch (CU4)
    const isSht = /sht31/.test(slug);
    if (isSht) {
      // SHT31-D: WHITE DFN sensor package with a small central membrane opening (not a Bosch metal can)
      s += `<rect x="40" y="38" width="52" height="52" rx="4" fill="#F2F4F8" stroke="#B4BCC9"/>` +
        `<rect x="44" y="42" width="44" height="44" rx="3" fill="none" stroke="#C8CFD9" stroke-width="0.8"/>` +
        `<circle cx="66" cy="64" r="5" fill="#171A20"/><circle cx="66" cy="64" r="2.2" fill="#454C59"/>`;
    } else {
    s += `<rect x="44" y="42" width="44" height="44" rx="4" fill="url(#hw-rf-can)" stroke="#646C7A" stroke-width="1"/>` +
      `<rect x="44" y="42" width="44" height="44" rx="4" fill="#7A8291" opacity=".38"/>` +
      `<rect x="48" y="46" width="36" height="36" rx="2" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="0.7"/>` +
      `<circle cx="54" cy="64" r="4.5" fill="#171A20" stroke="#4D5462" stroke-width="0.7"/>` +
      `<circle cx="76" cy="76" r="2.5" fill="#3B414D"/>` +
      `<text x="74" y="54" text-anchor="middle" fill="#565E6C" font-family="monospace" font-size="4.5" font-weight="700" opacity=".75">057 UP</text>`;
    }
    // 3.3V LDO + 4 pull-up SMD resistors
    s += icChip(22, 98, 22, 16, '662K', '', 2, 'soic');
    s += smd(56, 98, 12, 5, '#1D2027') + smd(74, 98, 12, 5, '#1D2027') + smd(92, 98, 12, 5, '#C88D48') + smd(56, 108, 12, 5, '#1D2027');
    const lbl = /bme680/.test(slug) ? 'GY-BME680' : /bmp280/.test(slug) ? 'GY-BMP280' : /sht31/.test(slug) ? 'SHT31-D' : 'GY-BME280';
    s += `<text x="${W / 2}" y="128" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${lbl}</text>`;
    if (!inStudio) {
      // GY boards carry 6 bottom pads: VIN GND SCL SDA CS SDO (CS/SDO labelled on BME680 which defines them)
      (/bme680/.test(slug) ? ['VIN', 'GND', 'SCL', 'SDA', 'CS', 'SDO'] : ['VIN', 'GND', 'SCL', 'SDA']).forEach((pl, i) => {
        s += `<text x="${28.5 + i * 15}" y="${H - 18}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`;
      });
    }
    s += hdr(21, H - 14, 6, 15, false, 'cast');
    if (live.showReadout && p.tempC != null) {
      s += `<rect x="14" y="114" width="104" height="22" rx="4" fill="#0F141B" opacity=".92"/><text x="66" y="129" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="10.5" font-weight="700">${(+p.tempC).toFixed(1)}°C ${Math.round(p.pressureHPa || 1013)}hPa</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (/jsn-sr04t|hc-sr05/.test(slug)) {
    // JSN-SR04T / HC-SR05 (CU5): SINGLE integrated probe on a cable + small control board with TWO JST sockets
    // (probe + expansion) and UART-mode jumpers — never the HC-SR04 dual-can board.
    const W = 260, H = 140;
    const isDig = /digital/.test(slug) || /digital/i.test(specVal(c, 'interface')); // Digital SKU = pulse mode (TRIG/ECHO) on the same 4 pins via jumpers
    let s = `<path d="M84 66 C112 62 118 78 142 72" stroke="#17191E" stroke-width="5" fill="none"/>` +
      `<circle cx="48" cy="70" r="34" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="1.4"/>` +
      `<circle cx="48" cy="70" r="27" fill="#2A303B" stroke="#9AA3B2" stroke-width="1.1"/>` +
      `<circle cx="48" cy="70" r="25" fill="url(#hw-mesh)"/>` +
      `<circle cx="48" cy="70" r="10" fill="#8C95A4" stroke="#4D5462" stroke-width="0.9"/>` +
      `<rect x="142" y="30" width="110" height="82" rx="6" fill="url(#hw-pcb-blue)" stroke="rgba(255,255,255,.22)" stroke-width="1.1"/>` +
      `<rect x="152" y="20" width="32" height="13" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/><rect x="192" y="20" width="32" height="13" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/>` +
      `<circle cx="160" cy="26.5" r="1.8" fill="#8A6112"/><circle cx="168" cy="26.5" r="1.8" fill="#8A6112"/><circle cx="200" cy="26.5" r="1.8" fill="#8A6112"/><circle cx="208" cy="26.5" r="1.8" fill="#8A6112"/>` +
      smdLed(158, 52, '#FF453A', true, '') +
      `<rect x="196" y="46" width="18" height="10" rx="1.5" fill="#17191E"/>` +
      (!inStudio ? `<text x="205" y="66" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${isDig ? 'PULSE' : 'UART'}</text><text x="168" y="24" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">PROBE</text><text x="208" y="24" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">EXP</text>` : '') +
      hdr(164, H - 14, 4, 18, false, 'male');
    if (!inStudio) (isDig ? ['VCC', 'TRIG', 'ECHO', 'GND'] : ['VCC', 'TX', 'RX', 'GND']).forEach((t, i) => { // mode jumpers select UART or pulse (TRIG/ECHO) on the same 4 pins
      s += `<text x="${173 + i * 18}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hc-sr04' || /sensor-module-ultrasonic/.test(slug)) {
    // 3/4 PRODUCT VIEW (sensor photo audit): cans stand ~12mm proud — side walls with vertical brush streaks,
    // top rim ellipse, uniform fine mesh face (no centre hub), white base ring at each foot. Board edge strip at bottom.
    const W = 240, H = 120;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(14, 14, 4.2) + hole(W - 14, 14, 4.2) + hole(14, H - 14, 4.2) + hole(W - 14, H - 14, 4.2);
    s += `<rect x="4" y="${H - 10}" width="${W - 8}" height="7" fill="#0E3473"/>`;
    [66, 174].forEach((cx) => {
      s += `<rect x="${cx - 38}" y="56" width="76" height="26" fill="#AEB6C2"/>` +
        `<path d="M${cx - 38} 82 Q${cx} 94 ${cx + 38} 82 L${cx + 38} 56 L${cx - 38} 56 Z" fill="#9AA3B2" opacity=".55"/>` +
        [0, 1, 2, 3, 4, 5].map((i) => `<line x1="${cx - 28 + i * 11}" y1="60" x2="${cx - 28 + i * 11}" y2="80" stroke="#C8CFD9" stroke-width="1.4" opacity=".6"/>`).join('') +
        `<ellipse cx="${cx}" cy="84" rx="38" ry="9" fill="#E8ECF2"/>` +
        `<ellipse cx="${cx}" cy="56" rx="38" ry="17" fill="url(#hw-can-top)" stroke="#68707E" stroke-width="1.2"/>` +
        `<ellipse cx="${cx}" cy="56" rx="31" ry="13" fill="#2A303B"/>` +
        `<ellipse cx="${cx}" cy="56" rx="30" ry="12.5" fill="url(#hw-mesh)"/>` +
        `<path d="M${cx - 24} 48 A31 31 0 0 1 ${cx - 6} 44" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>`;
    });
    // Blank silver oval crystal between cans (unmarked in photos) + HC-SR04 silk below it; T/R at extreme corners
    s += xtal(106, 16, 28, 12, '');
    s += `<text x="120" y="72" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800">HC-SR04</text>` +
      (!inStudio ? `<text x="20" y="106" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="800">T</text><text x="220" y="106" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="800">R</text>` : '');
    if (!inStudio) {
      ['VCC', 'TRIG', 'ECHO', 'GND'].forEach((pl, i) => {
        const lx = Math.round(101 + i * 14.2);
        s += `<text x="${lx}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="5.5" font-weight="700" transform="rotate(90 ${lx} ${H - 20})">${pl}</text>`;
      });
    }
    // 4 gold header pins protruding from the bottom edge with solder blobs (centred cluster, matches data pos
    // fractions). Real HC-SR04: 2.54mm pitch on a 43mm board = .0591 of width (was pitch 19/240=.079: 34% wide).
    s += hdr(94, H - 8, 4, 14.2, false, 'male') +
      [101, 115, 129, 143].map((bx) => `<circle cx="${bx}" cy="${H - 12}" r="2.4" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.5"/>`).join('');
    if (live.showReadout) {
      const cm = st.cm != null ? st.cm : p.distanceCm;
      s += `<rect x="82" y="84" width="76" height="20" rx="4" fill="#0F141B" opacity=".92"/><text x="120" y="98" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="11" font-weight="700">${cm == null ? 'no echo' : Math.round(cm) + ' cm'}</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (/am312/.test(slug)) {
    // AM312 mini PIR: small lens board — single small dome lens, NO trimpots/jumper/screw holes of the HC-SR501
    const W = 110, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += `<circle cx="55" cy="38" r="22" fill="url(#hw-fresnel)" stroke="#B8AF96" stroke-width="1.3"/>` +
      `<circle cx="55" cy="38" r="13" fill="none" stroke="#C5BC9F" stroke-width="0.9"/><circle cx="55" cy="38" r="6" fill="none" stroke="#C5BC9F" stroke-width="0.8"/>` +
      icChip(38, 66, 30, 16, 'AM312', '', 4, 'soic') +
      hdr(28, H - 12, 3, 16, false, 'male');
    if (!inStudio) ['VCC', 'OUT', 'GND'].forEach((t, i) => {
      s += `<text x="${36 + i * 16}" y="${H - 16}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pir-hc-sr501' || /sensor-module-pir/.test(slug)) {
    // CU4/CU25: blue board (cited-photo sampled), landscape ~4:3, faceted Fresnel dome (no spokes/target rings),
    // edge-on orange pots peeking below dome rim, yellow L/H jumper, centred 3-pin header. Lens never changes colour — an LED indicates.
    const W = 170, H = 134;
    const cx = 85, cy = 58, R = 56;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    // Mounting holes at midpoints of the two SHORT edges (28mm apart); thick WHITE square base plate under the dome (photo audit)
    s += hole(10, 67, 4) + hole(W - 10, 67, 4);
    s += `<rect x="17" y="10" width="136" height="108" rx="6" fill="#F2F4F8" stroke="#C9C0CC" stroke-width="1.2"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#hw-fresnel)" stroke="#B8AF96" stroke-width="1.4"/>` +
      `<path d="M${cx - R + 4} ${cy + 18} A${R} ${R} 0 0 0 ${cx + R - 4} ${cy + 18}" fill="none" stroke="#B8AF96" stroke-width="7" opacity=".4"/>` +
      `<path d="M${cx - R + 14} ${cy - R + 14} A${R} ${R} 0 0 1 ${cx + 6} ${cy - R + 3}" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".65"/>`;
    // Facet rings: centre octagon + offset arc-segment rings (stroke sectors only)
    const oct = Array.from({ length: 8 }, (_, i) => { const a = (i * 45 + 22) * Math.PI / 180; return `${(cx + 13 * Math.cos(a)).toFixed(1)},${(cy + 13 * Math.sin(a)).toFixed(1)}`; }).join(' ');
    s += `<polygon points="${oct}" fill="none" stroke="#C5BC9F" stroke-width="0.9"/>`;
    [[15, 29, 8, 8], [31, 47, 12, 22]].forEach(([r1, r2, nseg, off]) => {
      for (let i = 0; i < nseg; i++) {
        const a1 = ((360 / nseg) * i + off) * Math.PI / 180, a2 = ((360 / nseg) * (i + 1) + off - 4) * Math.PI / 180;
        s += `<path d="M${(cx + r1 * Math.cos(a1)).toFixed(1)} ${(cy + r1 * Math.sin(a1)).toFixed(1)} A${r1} ${r1} 0 0 1 ${(cx + r1 * Math.cos(a2)).toFixed(1)} ${(cy + r1 * Math.sin(a2)).toFixed(1)} L${(cx + r2 * Math.cos(a2)).toFixed(1)} ${(cy + r2 * Math.sin(a2)).toFixed(1)} A${r2} ${r2} 0 0 0 ${(cx + r2 * Math.cos(a1)).toFixed(1)} ${(cy + r2 * Math.sin(a1)).toFixed(1)} Z" fill="none" stroke="#C5BC9F" stroke-width="0.8"/>`;
      }
    });
    // Orange trimpot WHEELS peek edge-on below the base plate (bottom-left/centre on the back); yellow L/H jumper at bottom-left corner.
    // (Front view proper: pots/jumper/LED/header are all on the back — wheels/jumper shown peeking at the edges, as in 3/4 photos.)
    [40, 78].forEach((tx) => {
      s += `<rect x="${tx}" y="112" width="24" height="11" rx="2" fill="#E67E22" stroke="#8C480D" stroke-width="0.8"/>` +
        `<line x1="${tx + 5}" y1="117.5" x2="${tx + 19}" y2="117.5" stroke="#5E3308" stroke-width="2"/>`;
    });
    s += `<rect x="14" y="112" width="16" height="10" rx="1.5" fill="#FFD60A" stroke="#8C6B08"/>` +
      (!inStudio ? `<text x="22" y="131" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="5.5" font-weight="700">L/H</text>` : '');
    if (!inStudio) ['VCC', 'OUT', 'GND'].forEach((pl, i) => {
      s += `<text x="${72 + (i + 0.5) * 13}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`;
    });
    s += hdr(72, H - 13, 3, 13, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mpu6050' || slug === 'mpu9250' || slug === 'adxl345') {
    const W = 180, H = 136;
    const isAdx = slug === 'adxl345';
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    // ADXL345 (GY-291): two large holes at MID-SHORT-ENDS; MPU-6050 (GY-521): top-corner pair
    s += isAdx ? hole(14, H / 2, 5) + hole(W - 14, H / 2, 5) : hole(18, 22, 5) + hole(W - 18, 22, 5);
    if (isAdx) {
      // Rectangular black LGA-14 (pads on long sides) — NOT the MPU's square QFN (CU14)
      s += `<rect x="63" y="52" width="54" height="28" rx="3" fill="#17191E" stroke="#3A4048"/>` +
        [0, 1, 2, 3, 4].map((i) => `<rect x="58" y="${57 + i * 5}" width="5" height="2.6" fill="url(#hw-metal-h)"/><rect x="117" y="${57 + i * 5}" width="5" height="2.6" fill="url(#hw-metal-h)"/>`).join('') +
        `<text x="90" y="70" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="8" font-weight="700">ADXL345</text>`;
    } else {
      s += icChip(W / 2 - 20, 44, 40, 40, slug === 'mpu9250' ? 'MPU9250' : 'MPU', slug === 'mpu9250' ? '' : '6050', 6, 'qfn');
    }
    // Small X/Y axes silk near the bottom-right corner (GY-521 silk position)
    s += `<path d="M146 108 H164 M160 105 L164 108 L160 111 M146 108 V90 M143 94 L146 90 L149 94" stroke="#FFFFFF" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>` +
      `<text x="166" y="111" fill="#FFFFFF" font-family="monospace" font-size="6.5" font-weight="800">X</text>` +
      `<text x="143" y="86" fill="#FFFFFF" font-family="monospace" font-size="6.5" font-weight="800">Y</text>`;
    if (isAdx) {
      // GY-291: small SOT regulator at VCC end + yellow tantalum; NO SOIC KB33, NO power LED (those are GY-521 parts)
      s += `<rect x="28" y="98" width="16" height="12" rx="1.5" fill="#1D2027"/><rect x="30" y="84" width="14" height="8" rx="1.5" fill="#D9A441"/>` +
        smd(48, 100, 12, 5, '#1D2027') + smd(140, 100, 12, 5, '#C88D48');
    } else {
      // GY-521 regulator is an 1117-type SOT-223 at the left edge (not a SOIC)
      s += `<rect x="24" y="58" width="18" height="14" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A"/><rect x="28" y="52" width="10" height="6" fill="url(#hw-metal-h)"/><text x="33" y="68" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="5">1117</text>`;
      s += smd(30, 82, 12, 5, '#C88D48') + smd(48, 82, 12, 5, '#1D2027') + smdLed(38, 40, '#30D158', true, 'PWR');
    }
    s += `<text x="${W / 2}" y="26" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${isAdx ? 'ADXL345' : slug === 'mpu9250' ? 'GY-9250 MPU-9250' : 'GY-521 MPU-6050'}</text>`;
    if (!inStudio) {
      const lbls = isAdx ? ['GND', 'VCC', 'CS', 'INT1', 'INT2', 'SDO', 'SDA', 'SCL'] : ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'];
      lbls.forEach((pl, i) => {
        s += `<text x="${27 + i * 18}" y="${H - 18}" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="5.2" font-weight="700">${pl}</text>`;
      });
    }
    s += hdr(18, H - 14, 8, 18, false, isAdx ? 'cast' : 'male'); // GY-291 = bare cast pads; GY-521 = soldered male header
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-mq2') {
    // MQ-2 BARE element: mesh tin can on black bakelite base, 6 pins below (pins 2+5 heater, 1·3/4·6 sensing pairs ⚠ arrangement per datasheet figure, sequential presentation).
    const W = 140, H = 120;
    let s = `<rect x="34" y="16" width="72" height="52" rx="6" fill="url(#hw-metal-h)" stroke="#6E7683"/>` +
      `<ellipse cx="70" cy="16" rx="36" ry="9" fill="url(#hw-can-top)" stroke="#6E7683"/>` +
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<line x1="${42 + i * 8}" y1="20" x2="${42 + i * 8}" y2="66" stroke="#59606C" stroke-width="1.1" opacity=".65"/>`).join('') +
      `<rect x="28" y="68" width="84" height="14" rx="3" fill="#14161B" stroke="#2E333D"/>` +
      [34, 50, 66, 82, 98, 114].map((px) => `<rect x="${px - 3}" y="82" width="6" height="20" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
      (inStudio ? '' : `<text x="70" y="46" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="8" font-weight="700">MQ-2</text>`);
    return { w: W, h: H, svg: s };
  }

  if (/^mq-\d/.test(slug) || /^sensor-module-mq-/.test(slug)) {
    // MQ gas module: stainless-mesh tin can on black bakelite base over an LM393 breakout board
    // (photo form; board size + pin silk spelling/order are seller-varying ⚠ — see mq-2 entry).
    const W = 176, H = 122;
    const pinList = (c.pins || []).filter((p) => p.pos);
    const xs = pinList.length >= 2 ? pinList.map((p) => p.pos[0]) : [37, 55, 73, 91];
    const canX = 88;
    let s = `<rect x="10" y="56" width="156" height="56" rx="5" fill="url(#hw-pcb-blue)" stroke="rgba(255,255,255,.22)" stroke-width="1.1"/>` +
      `<rect x="${canX - 34}" y="30" width="68" height="26" fill="url(#hw-metal-h)" stroke="#6E7683"/>` +
      `<ellipse cx="${canX}" cy="30" rx="34" ry="9" fill="url(#hw-can-top)" stroke="#6E7683"/>` +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<line x1="${canX - 30 + i * 7.5}" y1="33" x2="${canX - 30 + i * 7.5}" y2="55" stroke="#59606C" stroke-width="1.1" opacity=".7"/>`).join('') +
      `<rect x="${canX - 38}" y="54" width="76" height="9" rx="2" fill="#14161B" stroke="#2E333D"/>` +
      icChip(22, 66, 30, 18, 'LM393', '', 4, 'soic') +
      `<rect x="126" y="66" width="18" height="18" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><line x1="130" y1="75" x2="140" y2="75" stroke="#0B2B5C" stroke-width="2.4"/>` +
      smdLed(152, 70, '#FF453A', true, '') + smdLed(152, 90, '#30D158', running, '') +
      xs.map((px) => `<rect x="${px - 5}" y="110" width="10" height="8" rx="1" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.5"/>`).join('');
    if (!inStudio) pinList.slice(0, 8).forEach((p) => {
      s += `<text x="${p.pos[0]}" y="106" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${esc(p.id)}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'soil-resistive-module') {
    // HL-69 resistive probe: two-tine fork (open slot ~62% of length, interdigitated comb traces) wired to a blue
    // LM393 control board (pot + PWR/DO LEDs), 4-pin header soldered flush on the board's bottom edge.
    const W = 240, H = 140;
    let s = `<path d="M70 52 C100 52 120 54 140 58" stroke="#D9342B" stroke-width="3" fill="none"/>` +
      `<path d="M70 90 C100 90 120 86 140 84" stroke="#23262D" stroke-width="3" fill="none"/>` +
      `<path d="M76 44 H14 L8 50 V60 H46 Q50 60 50 64 V76 Q50 80 46 80 H8 V90 L14 96 H76 Z" fill="#145A34" stroke="#0C3D23" stroke-width="1.2"/>` +
      `<rect x="14" y="47" width="34" height="3" fill="#D7DEE8"/>` + [16, 24, 32, 40].map((tx) => `<rect x="${tx}" y="50" width="3" height="8" fill="#D7DEE8"/>`).join('') +
      `<rect x="48" y="47" width="20" height="3" fill="#D7DEE8"/>` +
      `<rect x="14" y="90" width="34" height="3" fill="#D7DEE8"/>` + [20, 28, 36, 44].map((tx) => `<rect x="${tx}" y="82" width="3" height="8" fill="#D7DEE8"/>`).join('') +
      `<rect x="48" y="90" width="20" height="3" fill="#D7DEE8"/>` +
      `<rect x="66" y="48" width="8" height="8" fill="#D7DEE8"/><rect x="66" y="86" width="8" height="8" fill="#D7DEE8"/>` +
      `<rect x="140" y="30" width="88" height="86" rx="5" fill="url(#hw-pcb-blue)" stroke="rgba(255,255,255,.22)" stroke-width="1.1"/>` +
      icChip(150, 42, 30, 22, 'LM393', '', 4, 'soic') +
      `<rect x="196" y="40" width="20" height="20" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="206" cy="50" r="6" fill="url(#hw-can-top)"/>` +
      smdLed(158, 84, '#30D158', running, 'DO') + smdLed(196, 84, '#FF453A', true, 'PWR') +
      hdr(150, 102, 4, 16, false, 'male');
    if (!inStudio) ['AO', 'DO', 'GND', 'VCC'].forEach((t, i) => {
      s += `<text x="${158 + i * 16}" y="99" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'soil-capacitive') {
    // Single long thin sealed blade (~4.3:1) in poster AND Studio (was a squat 220x104 Studio variant with JST on the
    // long edge + fake electrode plane, where dots landed ~25px off the contacts). JST on top edge labelled GND VCC AOUT.
    const W = 70, H = 290;
    let s = `<path d="M6 24 H64 V248 L35 284 L6 248 Z" fill="url(#hw-pcb-black)" stroke="#484E5A" stroke-width="1.2"/>` +
      `<rect x="13" y="2" width="44" height="20" rx="2" fill="#ECEFF4" stroke="#9AA3B2"/>` +
      `<rect x="20" y="8" width="4" height="8" fill="url(#hw-gold)"/><rect x="33" y="8" width="4" height="8" fill="url(#hw-gold)"/><rect x="46" y="8" width="4" height="8" fill="url(#hw-gold)"/>` +
      (!inStudio ? `<text x="22" y="32" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="5.5" font-weight="800">GND</text><text x="35" y="32" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="5.5" font-weight="800">VCC</text><text x="48" y="32" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="5.5" font-weight="800">AOUT</text>` : '');
    s += icChip(24, 42, 22, 16, '555', '', 4, 'soic');
    s += smd(28, 66, 10, 5, '#C88D48') + smd(28, 76, 10, 5, '#1D2027');
    s += `<rect x="12" y="92" width="46" height="150" fill="#FFFFFF" opacity=".045"/>` +
      `<text x="35" y="170" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800" opacity=".9" transform="rotate(90 35 170)">Capacitive Soil Moisture Sensor v1.2</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/mq-(2|135|7)/.test(slug) || /sensor-module-mq-/.test(slug)) {
    // Canonical generic module (photo audit): bright blue board, can = cream phenolic base disc -> chrome collar ->
    // silver woven-mesh dome, NO marking on mesh/collar, NO black socket. 4-pin header along BOTTOM long edge.
    const W = 176, H = 122;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(12, 12, 4) + hole(W - 12, 12, 4) + hole(12, H - 12, 4) + hole(W - 12, H - 12, 4);
    s += `<path d="M46 58 V78 Q88 94 130 78 V58 Z" fill="#B9BEC4"/>` +
      `<circle cx="88" cy="58" r="42" fill="#EDE6D6" stroke="#B8AE99" stroke-width="1.4"/>` +
      `<circle cx="88" cy="58" r="36" fill="url(#hw-metal-h)" stroke="#7B8392" stroke-width="1.2"/>` +
      `<circle cx="88" cy="58" r="29" fill="#9AA3B2"/><circle cx="88" cy="58" r="28" fill="url(#hw-mesh)"/>` +
      `<path d="M64 40 A30 30 0 0 1 84 30" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity=".6"/>`;
    // Comparator section east of the can (missing in earlier art): LM393 SOIC, blue 3296 trimpot, PWR/DO LEDs
    s += icChip(118, 84, 30, 20, 'LM393', '', 4, 'soic') +
      `<rect x="142" y="16" width="24" height="24" rx="3" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="154" cy="28" r="7" fill="url(#hw-can-top)"/><path d="M149 28 H159 M154 23 V33" stroke="#5E430C" stroke-width="1.3"/>` +
      smdLed(128, 30, '#FF453A', true, 'PWR') + smdLed(150, 58, '#30D158', running, 'DO');
    s += hdr(28, H - 14, 4, 18, false, 'male');
    if (!inStudio) ['VCC', 'GND', 'DO', 'AO'].forEach((t, i) => {
      s += `<text x="${37 + i * 18}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="700">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ldr') {
    // GL5528 radial part (CU audio audit): silver-grey face, tan edge, DARK BROWN interdigitated comb ~10 teeth,
    // two silver rivet electrodes, BOTH leads exit the SAME edge (breadboard radial pair — not axial).
    const W = 200, H = 150;
    let s = `<rect x="76" y="88" width="5.5" height="52" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>` +
      `<rect x="118" y="88" width="5.5" height="46" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>` +
      `<circle cx="100" cy="58" r="40" fill="#C9B382" stroke="#A68F5E" stroke-width="1.2"/>` +
      `<circle cx="100" cy="58" r="35" fill="#B9BDC4" stroke="#9AA3B2" stroke-width="1"/>`;
    // Continuous serpentine CdS lane (connected zigzag bands in brown, clipped inside the face circle)
    s += `<clipPath id="hw-ldr-clip"><circle cx="100" cy="58" r="34"/></clipPath>` +
      `<g clip-path="url(#hw-ldr-clip)" fill="none" stroke="#6B4A2F" stroke-width="4">
      <path d="M70 38 H130 V46 H70 V54 H130 V62 H70 V70 H130 V78 H70"/>
      </g>`;
    s += `<circle cx="78.5" cy="90" r="5" fill="#C8CFD9" stroke="#7B8392"/><circle cx="120.5" cy="90" r="5" fill="#C8CFD9" stroke="#7B8392"/>` +
      `<circle cx="100" cy="58" r="40" fill="url(#hw-sheen)"/>` +
      (inStudio ? '' : `<text x="100" y="146" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">GL5528 CdS LDR</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'vl53l0x' || slug === 'vl53l1x' || slug === 'vl53l4cd' || /sensor-module-vl53l0x/.test(slug)) {
    // GY-530 FRONT (real-module audit): small square black board inset in the 170x122 canvas, glossy dark sensor
    // window upper-centre, 6 plated holes along the bottom edge with single-row silk. No STEMMA sockets/holes/LED.
    const W = 170, H = 122;
    let s = `<rect x="32" y="10" width="116" height="116" rx="6" fill="#000000" opacity=".20"/>` +
      `<rect x="27" y="3" width="116" height="116" rx="6" fill="url(#hw-pcb-black)" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>` +
      `<rect x="29" y="5" width="112" height="112" rx="5" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
      `<rect x="27" y="3" width="116" height="116" rx="6" fill="url(#hw-sheen)" pointer-events="none"/>` +
      `<rect x="54" y="32" width="62" height="48" rx="4" fill="#12141A" stroke="#2B303B" stroke-width="0.8"/>` +
      `<rect x="61" y="40" width="48" height="32" rx="5" fill="#1C1105" stroke="#4F3714" stroke-width="1"/>` +
      `<rect x="61" y="40" width="48" height="32" rx="5" fill="url(#hw-sheen)" pointer-events="none"/>` +
      `<ellipse cx="73" cy="48" rx="11" ry="3.5" fill="#FFFFFF" opacity=".40" transform="rotate(-24 73 48)"/>` +
      `<ellipse cx="67" cy="54" rx="6" ry="2" fill="#FFFFFF" opacity=".22" transform="rotate(-24 67 54)"/>`;
    if (!inStudio) {
      s += `<text x="85" y="18" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="7.5" font-weight="800">${/l4cd/.test(slug) ? 'VL53L4CD' : /l1x/.test(slug) ? 'VL53L1X' : 'VL53L0X'}</text>`;
      [['VIN', 40], ['GND', 58], ['SCL', 76], ['SDA', 94], ['GPIO1', 112], ['XSHUT', 130]].forEach(([pl, lx]) => {
        s += `<text x="${lx}" y="95" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`;
      });
    }
    s += hdr(31, 101.5, 6, 18, false, 'solder'); // hole centres (40..130, 106) = data pin pos
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tfmini-s' || /sensor-module-tfmini/.test(slug)) {
    // Benewake TFmini-S front (photo audit): matte-black ABS body, mid-grey faceplate inset, two RAISED barrel
    // cylinders right-of-centre with convex dome lenses recessed inside (850nm VCSEL invisible — NO red dot),
    // pointed triangular mounting ears, cream JST-GH 4P socket recessed in the bottom wall with gold contacts.
    const W = 210, H = 80;
    const barrel = (cx, cy, r, domeR, bright) => {
      const hi = bright ? '#7E93AD' : '#3E4C61';
      return `<circle cx="${cx + 3}" cy="${cy + 4}" r="${r}" fill="#565E6C" stroke="#2C313A" stroke-width="1.2"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#23262D" stroke="#454C59" stroke-width="1.4"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r - 4}" fill="#0B0D12"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${domeR}" fill="${bright ? '#16202F' : '#10151F'}" stroke="#2E3949" stroke-width="0.8"/>` +
        `<path d="M${cx - domeR * 0.62} ${cy - domeR * 0.34} A${domeR} ${domeR} 0 0 1 ${cx + domeR * 0.3} ${cy - domeR * 0.78}" fill="none" stroke="${hi}" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>` +
        `<ellipse cx="${cx - domeR * 0.34}" cy="${cy - domeR * 0.4}" rx="${domeR * 0.3}" ry="${domeR * 0.16}" fill="#FFFFFF" opacity="${bright ? '.75' : '.4'}"/>`;
    };
    let s = `<polygon points="18,36 4,24 4,48" fill="#23262D" stroke="#454C59"/>` +
      `<polygon points="192,36 206,24 206,48" fill="#23262D" stroke="#454C59"/>` +
      `<rect x="16" y="8" width="178" height="56" rx="6" fill="#23262D" stroke="#454C59" stroke-width="1.4"/>` +
      `<circle cx="9" cy="36" r="3" fill="#0B0D12"/><circle cx="201" cy="36" r="3" fill="#0B0D12"/>` +
      `<rect x="26" y="14" width="158" height="44" rx="4" fill="#3A3F44" stroke="#565E6C"/>` +
      barrel(82, 36, 22, 12, false) + barrel(130, 36, 25, 14, true) +
      `<circle cx="34" cy="22" r="2" fill="#0B0D12"/><circle cx="176" cy="22" r="2" fill="#0B0D12"/><circle cx="34" cy="50" r="2" fill="#0B0D12"/><circle cx="176" cy="50" r="2" fill="#0B0D12"/>` +
      // Cream/beige GH socket in a recessed cutout on the bottom wall; 4 gold contacts; wire stubs (plug fitted for sim legibility)
      `<rect x="76" y="58" width="58" height="12" rx="2" fill="#14171D"/>` +
      `<rect x="79" y="59" width="52" height="9" rx="1.5" fill="#E8D9B8" stroke="#B8A888"/>` +
      [86, 97, 108, 119].map((gx) => `<rect x="${gx - 2}" y="61" width="4" height="5" fill="url(#hw-gold)"/>`).join('') +
      `<path d="M86 68 V79" stroke="#171A20" stroke-width="3" stroke-linecap="round"/><path d="M97 68 V79" stroke="#D9342B" stroke-width="3" stroke-linecap="round"/><path d="M108 68 V79" stroke="#E8ECF2" stroke-width="3" stroke-linecap="round"/><path d="M119 68 V79" stroke="#29A84C" stroke-width="3" stroke-linecap="round"/>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ky040-rotary-encoder') {
    const W = 136, H = 160;
    const rot = (p.step || 0) * 18;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += hole(18, 18, 4.5); // real board: ONE mounting hole near header corner
    // Silver square encoder can with blue base strip at bottom edge; threaded bushing + HEX NUT + bare D-flat shaft (CU14: no knob, no orange pointer)
    const hexPts = Array.from({ length: 6 }, (_, i) => { const a = (i * 60 + 30) * Math.PI / 180; return `${(68 + 19 * Math.cos(a)).toFixed(1)},${(68 + 19 * Math.sin(a)).toFixed(1)}`; }).join(' ');
    s += `<rect x="41" y="41" width="68" height="68" rx="6" fill="#7B8392"/>` +
      `<rect x="34" y="34" width="68" height="68" rx="6" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.2"/>` +
      `<rect x="34" y="95" width="68" height="7" fill="#1F6ED4"/>` +
      `<circle cx="68" cy="68" r="24" fill="#C8CFD9" stroke="#7B8392"/>` +
      `<polygon points="${hexPts}" fill="url(#hw-metal-h)" stroke="#6E7785" stroke-width="1"/>` +
      `<circle cx="68" cy="68" r="11" fill="#787F8C" stroke="#565E6C" stroke-width="0.8"/>` +
      `<circle cx="68" cy="68" r="8" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.7"/>` +
      `<g transform="rotate(${rot} 68 68)"><path d="M61 67 A7 7 0 0 1 75 67 Z" fill="#E8ECF2" opacity=".85"/><path d="M61 68 H75" stroke="#5F6775" stroke-width="1"/></g>`;
    s += smd(20, 112, 12, 5, '#1D2027') + smd(38, 112, 12, 5, '#1D2027');
    if (!inStudio) ['CLK', 'DT', 'SW', '+', 'GND'].forEach((t, i) => {
      s += `<text x="${36 + i * 16}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    s += hdr(28, H - 14, 5, 16, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ina219' || slug === 'ina226-power-monitor') {
    const is226 = slug === 'ina226-power-monitor';
    const W = 160, H = 140;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(18, 18, 4.5) + hole(W - 18, 18, 4.5) + hole(18, H - 18, 4.5) + hole(W - 18, H - 18, 4.5); // Adafruit form: 4 mounting holes
    s += screwBlock(2, 44, 2, true, '#1F8A4C'); // screw-terminal variant: VIN± on left edge (CU16)
    // Prominent large black SMD R100 (0.1 Ohm) current-sense shunt resistor!
    s += `<rect x="44" y="42" width="72" height="28" rx="3" fill="url(#hw-metal-v)" stroke="#5C6470"/>` +
      `<rect x="54" y="42" width="52" height="28" fill="#181A20"/>` +
      `<text x="80" y="60" text-anchor="middle" fill="#F2F5FA" font-family="monospace" font-size="13" font-weight="800">${is226 ? 'R002' : 'R100'}</text>`;
    s += icChip(64, 80, 32, 22, is226 ? 'INA226' : 'INA219', '', 4, 'soic');
    s += smd(22, 84, 14, 6, '#C88D48') + smd(122, 84, 14, 6, '#1D2027');
    if (!inStudio) s += `<text x="20" y="40" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="700">VIN+</text><text x="20" y="78" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="700">VIN−</text>` +
      ['VCC', 'GND', 'SCL', 'SDA'].map((pl, i) => `<text x="${36 + (i + 0.5) * 17}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${pl}</text>`).join('');
    s += hdr(36, H - 14, 4, 17, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'guva-s12sd-uv') {
    // CJMCU-style narrow purple module (CU11): white 3528 SMD sensor top (CLEAR lens, silver end caps),
    // LM358 SOIC-8 TIA centre (the defining part), bottom pads SIG GND VCC. No model text on real boards.
    const W = 84, H = 168;
    let s = pcbBoard(W, H, 'hw-pcb-purple', 7);
    s += hole(16, 14, 3.5) + hole(W - 16, 14, 3.5);
    s += `<rect x="26" y="22" width="32" height="32" rx="5" fill="#ECEFF4" stroke="#9AA3B2"/>` +
      `<rect x="26" y="28" width="5" height="20" fill="#C8CFD9"/><rect x="53" y="28" width="5" height="20" fill="#C8CFD9"/>` +
      `<circle cx="42" cy="38" r="9" fill="#F5F2E8" stroke="#C9B77A"/><rect x="38" y="34" width="8" height="8" fill="#D8D2BE"/>` +
      `<path d="M34 32 A9 9 0 0 1 40 30" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`;
    s += icChip(22, 68, 40, 26, 'LM358', '', 4, 'soic');
    s += smd(18, 106, 12, 5, '#C88D48') + smd(54, 106, 12, 5, '#1D2027') + smd(18, 120, 12, 5, '#1D2027') + smd(54, 120, 12, 5, '#C88D48');
    if (!inStudio) ['SIG', 'GND', 'VCC'].forEach((t, i) => {
      s += `<text x="${20.5 + i * 21}" y="${H - 18}" text-anchor="middle" fill="#E9DCF9" font-family="monospace" font-size="6" font-weight="700">${t}</text>`;
    });
    s += hdr(10, H - 14, 3, 21, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max30102' || slug === 'tcs34725' || slug === 'ccs811' || slug === 'ky-039-pulse' || /sensor-module-(max3010|tcs34725|ccs811|heart)/.test(slug)) {
    const W = 136, H = 148;
    const isKy = /ky-039/.test(slug);
    const isMax = !isKy && /max3010|heart/.test(slug), isTcs = /tcs34725/.test(slug), isCcs = /ccs811/.test(slug);
    let s = pcbBoard(W, H, isKy ? 'hw-pcb-red' : isMax ? 'hw-pcb-black' : 'hw-pcb-purple', 7);
    s += hole(20, 20, 4.5) + hole(W - 20, 20, 4.5);
    if (isKy) {
      // KY-039: two raised domes (clear IR LED + dark phototransistor), finger rest area (CU12)
      s += `<circle cx="48" cy="58" r="17" fill="#EDEFF2" stroke="#9AA3B2" stroke-width="1.2"/><circle cx="48" cy="58" r="7" fill="#C8CFD9"/>` +
        `<circle cx="88" cy="58" r="17" fill="#171A21" stroke="#3A4048" stroke-width="1.2"/><path d="M78 50 A15 15 0 0 1 90 44" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".5" stroke-linecap="round"/>` +
        icChip(98, 82, 24, 16, 'LM393', '', 4, 'soic') +
        `<rect x="12" y="80" width="16" height="16" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="20" cy="88" r="5" fill="url(#hw-can-top)"/>` +
        smdLed(126, 88, '#FF453A', running, '');
    } else if (isMax) {
      // MAX30102 optical package: red LED | centre photodiode lens | IR window (CU12)
      s += `<rect x="38" y="40" width="60" height="34" rx="4" fill="#101319" stroke="#5A6372" stroke-width="1.2"/>` +
        `<rect x="44" y="48" width="14" height="18" rx="2" fill="#3B1419" stroke="#FF453A" stroke-width="0.9"/>` +
        `<circle cx="68" cy="57" r="8" fill="#182233" stroke="#64D2FF" stroke-width="0.9"/><circle cx="65" cy="54" r="2.5" fill="#fff" opacity=".55"/>` +
        `<rect x="78" y="48" width="14" height="18" rx="2" fill="#0B0E14" stroke="#565E68" stroke-width="0.8"/>`;
    } else if (isTcs) {
      // TCS34725: sensor head tab crossing top edge with RGBC lens array + white SMD LED by its base
      s += `<rect x="48" y="-2" width="40" height="34" rx="4" fill="#171A21" stroke="#626A78"/><circle cx="58" cy="14" r="5" fill="#B3272D"/><circle cx="68" cy="14" r="5" fill="#29A84C"/><circle cx="78" cy="14" r="5" fill="#2B5FD9"/><circle cx="88" cy="14" r="5" fill="#F2F4F8"/>` +
        `<ellipse cx="36" cy="52" rx="9" ry="5.5" fill="#FFF7D6" stroke="#C9B77A"/>`;
    } else if (isCcs) {
      // CCS811: black LGA ~30% board width with ONE square centre vent hole (photo audit) + tan NTC beside it
      s += `<rect x="47" y="38" width="42" height="32" rx="2" fill="#171A21" stroke="#3A4048"/>` +
        `<rect x="61" y="48" width="14" height="12" rx="1" fill="#05070A"/>` +
        `<rect x="97" y="44" width="13" height="11" rx="2" fill="url(#hw-ceramic)" stroke="#8A6112"/>`;
    } else {
      s += `<rect x="52" y="42" width="32" height="32" rx="5" fill="#ECEFF4" stroke="#8C95A4"/><circle cx="68" cy="58" r="10" fill="#5D3FD3" opacity=".8"/><circle cx="65" cy="55" r="3" fill="#fff" opacity=".5"/>`;
    }
    const lbl = isKy ? 'KY-039' : /max30100/.test(slug) ? 'MAX30100' : isMax ? 'MAX30102' : isTcs ? 'TCS34725' : isCcs ? 'CCS811' : 'GUVA-S12SD';
    s += smd(34, 88, 12, 5, '#C88D48') + smd(58, 88, 12, 5, '#1D2027') + smd(82, 88, 12, 5, '#1D2027');
    s += `<text x="68" y="116" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="800">${lbl}</text>`;
    const nHdr = Math.min(6, Math.max(3, (c.pins || []).length || 5));
    if (!inStudio) (c.pins || []).slice(0, nHdr).forEach((pp, i) => {
      s += `<text x="${24 + (i + 0.5) * (88 / nHdr)}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${esc(pp.id)}</text>`;
    });
    s += hdr(24, H - 14, nHdr, Math.floor(88 / nHdr), false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pms5003' || /sensor-module-pms5003/.test(slug)) {
    // Real unit (CU air audit): cyan BRUSHED-ALUMINIUM box, top face blank except embossed PLANTOWER/CE,
    // fan/inlet on SIDE band, white 8-pin JST-SH socket on short end. No PCB, no fan target on top, no sticker.
    const W = 200, H = 148;
    // Box 156x118 (1.32:1 real), emboss right-of-centre, side band at bottom edge with inlet holes + fan exhaust circle
    let s = `<rect x="22" y="14" width="156" height="118" rx="8" fill="url(#hw-pms-cyan)" stroke="#0A5A7E" stroke-width="1.4"/>` +
      `<rect x="22" y="112" width="156" height="20" rx="8" fill="#0B6E96" opacity=".5"/>` +
      `<text x="128" y="46" text-anchor="middle" fill="#0B5C7E" font-family="sans-serif" font-size="11" font-weight="800" opacity=".55">PLANTOWER</text>` +
      `<text x="128" y="62" text-anchor="middle" fill="#0B5C7E" font-family="sans-serif" font-size="8" font-weight="700" opacity=".5">CE</text>` +
      `<circle cx="158" cy="122" r="7" fill="none" stroke="#083F57" stroke-width="1.8"/><path d="M158 115 V129 M151 122 H165" stroke="#083F57" stroke-width="1.4"/>` +
      [0, 1, 2, 3, 4].map((i) => `<circle cx="${36 + i * 11}" cy="122" r="2.4" fill="#083F57"/>`).join('') +
      `<rect x="178" y="42" width="18" height="62" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/>` +
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="185" y="${47 + i * 7}" width="6" height="3.6" fill="#8C95A4"/>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mh-z19b' || /sensor-module-mh-z19/.test(slug)) {
    // Real long gold bar ≈2.6:1 (photo audit): white label sticker ON the gold top face, white diffusion port as
    // an END-CAP strip at the east short end, green PCB tabs with headers protruding BOTH short ends.
    const W = 214, H = 96;
    let s = `<rect x="36" y="20" width="150" height="56" rx="5" fill="url(#hw-gold)" stroke="#8A6112" stroke-width="1.4"/>` +
      `<rect x="36" y="20" width="150" height="16" rx="5" fill="#FFFFFF" opacity=".18"/>` +
      `<rect x="20" y="28" width="18" height="40" rx="2" fill="url(#hw-pcb-green)" stroke="#08592A"/>` +
      `<rect x="184" y="28" width="18" height="40" rx="2" fill="url(#hw-pcb-green)" stroke="#08592A"/>` +
      `<rect x="172" y="24" width="11" height="48" rx="2" fill="#F2F4F8" stroke="#C8CFD9"/>` +
      `<path d="M175 34 H180 M175 42 H180 M175 50 H180 M175 58 H180 M175 66 H180" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<rect x="72" y="34" width="66" height="26" rx="2" fill="#F2F4F8" stroke="#C8CFD9"/>` +
      `<text x="105" y="48" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="8.5" font-weight="800">MH-Z19B</text>` +
      `<text x="105" y="57" text-anchor="middle" fill="#5A616E" font-family="sans-serif" font-size="4.8" font-weight="700">CO2 SENSOR · NDIR</text>` +
      hdr(22, 32, 4, 10, true, 'male') + hdr(186, 30, 5, 9, true, 'male');
    if (!inStudio) ['VCC', 'TX', 'RX', 'GND'].forEach((t, i) => {
      const cy = 32 + (i + 0.5) * 10;
      s += `<text x="13" y="${cy}" text-anchor="middle" fill="#D5F5DF" font-family="sans-serif" font-size="4.2" font-weight="700" transform="rotate(90 13 ${cy})">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'fc-37-rain' || /sensor-module-rain/.test(slug)) {
    // TWO boards (CU11): dark collector plate with HORIZONTAL silver/nickel comb + blue LM393 control board, 2 link wires.
    const W = 240, H = 150;
    let s = `<rect x="6" y="25" width="130" height="100" rx="5" fill="#17191E" stroke="#4A515C" stroke-width="1.3"/>`;
    s += hole(14, 33, 3) + hole(128, 33, 3) + hole(14, 117, 3) + hole(128, 117, 3);
    for (let i = 0; i < 9; i++) {
      const y = 42 + i * 9, off = i % 2 === 0;
      s += `<rect x="${off ? 16 : 28}" y="${y}" width="${off ? 108 : 96}" height="4.5" rx="2" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.5"/>`;
    }
    s += `<text x="14" y="40" fill="#FFFFFF" font-family="monospace" font-size="7" font-weight="800" opacity=".85">FC-37</text>` +
      `<rect x="58" y="16" width="26" height="10" rx="2" fill="#E8ECF2" stroke="#9AA3B2"/><circle cx="66" cy="21" r="2" fill="#8A6112"/><circle cx="76" cy="21" r="2" fill="#8A6112"/>` +
      `<path d="M136 58 C150 54 156 54 168 54" stroke="#D9342B" stroke-width="2.5" fill="none"/>` +
      `<path d="M136 92 C150 96 156 96 168 96" stroke="#23262D" stroke-width="2.5" fill="none"/>` +
      `<rect x="168" y="40" width="66" height="70" rx="5" fill="url(#hw-pcb-blue)" stroke="rgba(255,255,255,.22)" stroke-width="1.1"/>` +
      icChip(176, 50, 26, 18, 'LM393', '', 4, 'soic') +
      `<rect x="208" y="48" width="17" height="17" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><path d="M211 56.5 H222 M216.5 51 V62" stroke="#DCE9FA" stroke-width="1.4"/>` +
      smdLed(180, 84, '#FF453A', true, 'PWR') + smdLed(180, 98, '#30D158', running, 'DO') +
      hdr(228, 44, 4, 16, true, 'male');
    if (!inStudio) ['VCC', 'GND', 'DO', 'AO'].forEach((t, i) => {
      const cy = 44 + (i + 0.5) * 16;
      s += `<text x="224" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.8" font-weight="700" transform="rotate(90 224 ${cy})">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (/sensor-module-flame/.test(slug) || slug === 'flame-sensor') {
    // KY-026 flame module (CU air audit): dark IR photodiode dome, blue trimpot, LM393, red+green LEDs, 4-pin header labelled.
    const W = 164, H = 114;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    // 5mm IR receiver dome at the left edge (~14% of board width), dark epoxy with inner die + highlight
    s += `<circle cx="26" cy="40" r="13" fill="#14171D" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="26" cy="40" r="5.5" fill="#2B2F3A"/><circle cx="23.5" cy="37.5" r="2" fill="#FFFFFF" opacity=".5"/>` +
      `<rect x="104" y="28" width="28" height="28" rx="3" fill="#1F6ED4" stroke="#0E3B7A"/><circle cx="118" cy="42" r="8" fill="url(#hw-can-top)"/>` +
      icChip(104, 62, 26, 20, 'LM393', '', 4, 'soic') +
      smdLed(56, 92, '#FF453A', true, 'PWR') + smdLed(90, 92, '#30D158', running, 'DO');
    if (!inStudio) ['VCC', 'GND', 'DO', 'AO'].forEach((t, i) => {
      s += `<text x="${44 + (i + 0.5) * 18}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    s += hdr(44, H - 14, 4, 18, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sw-420-vibration' || slug === 'max31855' || /sensor-module-(vibration|tilt|max31855)/.test(slug)) {
    const W = 190, H = 104;
    const isMaxT = /max31855/.test(slug);
    const isTilt = /tilt/.test(slug);
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    if (isTilt) {
      // KY-020 tilt ball-switch module: vertical gold ball can (not the horizontal SW-420 spring can), LM393, 4-pin header VCC/GND/AO/DO
      s += `<rect x="56" y="24" width="26" height="38" rx="12" fill="url(#hw-gold)" stroke="#825B10"/>` +
        `<line x1="64" y1="26" x2="64" y2="60" stroke="#8A6112" stroke-width="1.6"/><line x1="74" y1="26" x2="74" y2="60" stroke="#8A6112" stroke-width="1.6"/>` +
        `<rect x="100" y="26" width="28" height="28" rx="3" fill="#1F6ED4" stroke="#0E3B7A"/><circle cx="114" cy="40" r="8" fill="url(#hw-can-top)"/>` +
        icChip(140, 30, 26, 22, 'LM393', '', 4, 'soic') +
        smdLed(104, 74, '#FF453A', true, 'PWR') + smdLed(140, 74, '#30D158', running, 'DO') +
        hdr(2, 26, 4, 13, true, 'male');
      if (!inStudio) ['VCC', 'GND', 'AO', 'DO'].forEach((t, i) => {
        const cy = 26 + (i + 0.5) * 13;
        s += `<text x="13" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 13 ${cy})">${t}</text>`;
      });
    } else if (isMaxT) {
      // MAX31855 module (photo audit): chunky GREEN 2-pin terminal top-left, SOIC-8 centre, regulator+caps east,
      // 5 castellated pins along the BOTTOM long edge (data pin pos moved to the bottom row to match).
      s += screwBlock(8, 6, 2, false, '#1F8A4C') +
        (!inStudio ? `<text x="18" y="46" text-anchor="middle" fill="#DFF5E3" font-family="monospace" font-size="8" font-weight="800">+</text><text x="34" y="46" text-anchor="middle" fill="#DFF5E3" font-family="monospace" font-size="8" font-weight="800">−</text>` : '') +
        icChip(66, 34, 44, 32, 'MAX31855', '', 4, 'soic') +
        `<rect x="132" y="36" width="16" height="12" rx="1.5" fill="#1D2027"/><rect x="156" y="34" width="9" height="14" rx="2" fill="#17191E"/><rect x="156" y="54" width="9" height="14" rx="2" fill="#17191E"/>` +
        hdr(36, H - 14, 5, 24, false, 'cast');
      if (!inStudio) ['VCC', 'GND', 'SCK', 'CS', 'SO'].forEach((t, i) => {
        s += `<text x="${48 + i * 24}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
      });
    } else {
      // SW-420 KY-002: SILVER cylindrical switch can (not gold capsule) + blue trimpot + LM393 + red/green LEDs.
      // 3-pin header on the left short edge (VCC GND DO) — the module has NO analog output pin.
      s += `<rect x="52" y="36" width="46" height="24" rx="12" fill="url(#hw-metal-h)" stroke="#7B8392"/>` +
        `<line x1="62" y1="37" x2="62" y2="59" stroke="#7B8392" stroke-width="2"/><line x1="88" y1="37" x2="88" y2="59" stroke="#7B8392" stroke-width="2"/>` +
        `<rect x="112" y="26" width="28" height="28" rx="3" fill="#1F6ED4" stroke="#0E3B7A"/><circle cx="126" cy="40" r="8" fill="url(#hw-can-top)"/>` +
        icChip(148, 30, 26, 22, 'LM393', '', 4, 'soic') +
        smdLed(104, 74, '#FF453A', true, 'PWR') + smdLed(140, 74, '#30D158', running, 'DO') +
        hdr(2, 26, 3, 16, true, 'male');
      if (!inStudio) ['VCC', 'GND', 'DO'].forEach((t, i) => {
        const cy = 26 + (i + 0.5) * 16;
        s += `<text x="13" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 13 ${cy})">${t}</text>`;
      });
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'thermistor-ntc') {
    // MF52 bead: BLACK teardrop at the end of TWO PARALLEL leads exiting one end (CU audio audit — not axial egg).
    const W = 180, H = 100;
    let s = `<line x1="8" y1="42" x2="94" y2="45" stroke="url(#hw-metal-v)" stroke-width="4.5" stroke-linecap="round"/>` +
      `<line x1="8" y1="60" x2="94" y2="57" stroke="url(#hw-metal-v)" stroke-width="4.5" stroke-linecap="round"/>` +
      `<path d="M94 41 Q106 31 124 37 Q144 43 144 54 Q144 67 122 72 Q103 75 95 62 Q90 53 94 41 Z" fill="#14171D" stroke="#000000" stroke-width="1.3"/>` +
      `<ellipse cx="108" cy="44" rx="10" ry="4.5" fill="#ffffff" opacity=".28" transform="rotate(-12 108 44)"/>` +
      (inStudio ? '' : `<text x="90" y="94" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">NTC 10kΩ · β=3950</text>`);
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
    // Brass diaphragm + white ceramic; RED (+) lead is soldered at the CENTRE of the ceramic and runs radially
    // across its face; black lead solders at rim — both exit together same side (CU audio audit).
    const W = 160, H = 148;
    let s = `<circle cx="80" cy="64" r="50" fill="url(#hw-gold)" stroke="#8F6714" stroke-width="1.5"/>` +
      `<circle cx="80" cy="64" r="32" fill="#F2F4F8" stroke="#B8C0CC" stroke-width="1.2"/>` +
      `<circle cx="80" cy="64" r="24" fill="#E6E9F0"/>` +
      `<path d="M80 64 C80 92 70 112 62 138" stroke="#D9342B" stroke-width="4" fill="none" stroke-linecap="round"/>` +
      `<circle cx="80" cy="64" r="4.5" fill="#C8CFD9" stroke="#7B8392"/>` +
      `<path d="M102 96 C106 112 108 124 110 138" stroke="#22262E" stroke-width="4" fill="none" stroke-linecap="round"/>` +
      `<circle cx="102" cy="94" r="3.5" fill="#C8CFD9" stroke="#7B8392"/>`;
    return { w: W, h: H, svg: s };
  }

  /* ================= 3. ACTUATORS & DISPLAYS ================= */
  if (slug.startsWith('led-strip-') || /ws2811-strip/.test(slug)) {
    // Addressable strip (CU LED audit): white FPC, RGB 5050 pixels, REPEATED cut marks (per pixel; per-3 for 12V WS2811),
    // 3-pad solder sites labelled 5V/DIN/GND in and 5V/DO/GND out, JST-SM connector at input end. Density scales pixel spacing.
    const W = 240, H = 90;
    const b = st.bright != null ? st.bright : 0.7; // Studio: gated sim brightness (0 when unpowered/no DIN); poster keeps the lit illustration
    const hue = st.hue != null ? st.hue : (p.hue != null ? p.hue : 200);
    const dens = parseInt(specVal(c, 'density') || '60', 10) || 60;
    const grouped3 = /12v/i.test(slug) || /grouped-3/i.test(String(specVal(c, 'chip') || ''));
    const supply = specVal(c, 'supply') || (grouped3 ? '12V' : '5V');
    const nPx = Math.max(4, Math.min(10, Math.round(dens / 10)));
    const x0 = 58, x1 = 190, span = (x1 - x0) / nPx;
    const bodyW = Math.max(10, Math.min(18, span * 0.62));
    let s = `<rect x="34" y="21" width="198" height="48" rx="4" fill="#ECEFF4" stroke="#9AA3B2" stroke-width="1.2"/>`;
    for (let i = 0; i < nPx; i++) {
      const px = x0 + i * span + span / 2;
      s += `<rect x="${(px - bodyW / 2).toFixed(1)}" y="31" width="${bodyW.toFixed(1)}" height="22" rx="2" fill="#F5F0DC" stroke="#B4BCC8"/>` +
        `<circle cx="${px.toFixed(1)}" cy="42" r="${(bodyW * 0.32).toFixed(1)}" fill="#E8E2CC" stroke="#C9C2A8"/>` +
        `<rect x="${(px - 2).toFixed(1)}" y="40" width="4" height="4" fill="${b > 0.02 ? 'hsl(' + hue + ',100%,60%)' : '#FFE9A8'}" opacity="${(0.35 + 0.65 * b).toFixed(2)}"/>` +
        `<rect x="${(px - bodyW / 2 + 1).toFixed(1)}" y="28" width="5" height="3" fill="url(#hw-metal-v)"/><rect x="${(px + bodyW / 2 - 6).toFixed(1)}" y="28" width="5" height="3" fill="url(#hw-metal-v)"/>` +
        `<rect x="${(px - bodyW / 2 + 1).toFixed(1)}" y="53" width="5" height="3" fill="url(#hw-metal-v)"/><rect x="${(px + bodyW / 2 - 6).toFixed(1)}" y="53" width="5" height="3" fill="url(#hw-metal-v)"/>`;
      if (i > 0 && (!grouped3 || i % 3 === 0)) s += `<line x1="${(x0 + i * span).toFixed(1)}" y1="23" x2="${(x0 + i * span).toFixed(1)}" y2="67" stroke="#9AA3B2" stroke-width="1" stroke-dasharray="3 2"/>` +
        `<text x="${(x0 + i * span).toFixed(1)}" y="27" text-anchor="middle" fill="#6E7685" font-size="6">✂</text>`;
    }
    // JST-SM input connector west with 3 COLOURED wires (was clipped zero-length black stubs), large
    // semicircular end pads cut by the strip ends, rotated end labels, and → direction arrows (photo audit)
    s += `<rect x="8" y="28" width="20" height="34" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/>` +
      `<rect x="28" y="40" width="4" height="8" fill="#DCE1EA"/>` +
      `<path d="M8 36 C4 34 2 32 0 30" stroke="#17191E" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
      `<path d="M8 45 H0" stroke="#30B34A" stroke-width="3.5" stroke-linecap="round"/>` +
      `<path d="M8 54 C4 56 2 58 0 60" stroke="#D9342B" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
      [30, 45, 60].map((py) => `<ellipse cx="34" cy="${py}" rx="7" ry="6" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.6"/><ellipse cx="232" cy="${py}" rx="7" ry="6" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.6"/>`).join('') +
      `<text x="54" y="49" text-anchor="middle" fill="#3A4048" font-family="sans-serif" font-size="11" font-weight="800">→</text>` +
      `<text x="196" y="49" text-anchor="middle" fill="#3A4048" font-family="sans-serif" font-size="11" font-weight="800">→</text>`;
    if (!inStudio) {
      [['GND', 46, 30], ['DIN', 46, 45], [supply, 46, 60]].forEach(([t, lx, ly]) => { s += `<text x="${lx}" y="${ly}" text-anchor="middle" fill="#3A4048" font-family="monospace" font-size="7" font-weight="800" transform="rotate(-90 ${lx} ${ly})">${t}</text>`; });
      [['GND', 220, 30], ['DO', 220, 45], [supply, 220, 60]].forEach(([t, lx, ly]) => { s += `<text x="${lx}" y="${ly}" text-anchor="middle" fill="#3A4048" font-family="monospace" font-size="7" font-weight="800" transform="rotate(-90 ${lx} ${ly})">${t}</text>`; });
    }
    s += inStudio ? '' : `<text x="120" y="82" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(specVal(c, 'density') || '')} · ${esc(supply)} · cut every ${grouped3 ? '3 LEDs' : 'pixel'}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'led' || slug === 'led-5mm' || slug.startsWith('led-')) {
    const lcRaw = p.colorHex || (c && c.colorHex) || '#ff453a';
    const lc = /^#[0-9a-fA-F]{6}$/.test(lcRaw) ? lcRaw : '#ff453a';
    const b = st.brightness != null ? st.brightness : (live.brightness != null ? live.brightness : 0.65);
    const isSmd = /0805|1206|smd/i.test(pkg || slug);
    if (/rgb/i.test(slug)) {
      // Discrete 5mm RGB: clear dome, FOUR leads in a line, three dies in one reflector cup, flat = common (2nd lead)
      const W = 150, H = 196;
      let s = `<circle class="hw-led-glow" data-r0="36" data-r1="20" data-o="0.14" cx="75" cy="66" r="${(36 + b * 20).toFixed(0)}" fill="#FFFFFF" opacity="${(0.14 * b).toFixed(2)}"/>` +
        [42, 64, 86, 108].map((lx, i) => `<rect x="${lx - 2.5}" y="118" width="5" height="${i === 1 ? 66 : 58}" rx="1.5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>`).join('') +
        `<path d="M38 110 H112 V120 H102 V118 H38 Z" fill="#E8ECF2" opacity=".5" stroke="rgba(0,0,0,.3)" stroke-width="0.8"/>` +
        `<path class="hw-led-dome" data-ledbase="0.32" data-ledslope="0.5" d="M44 110 V48 A31 31 0 0 1 106 48 V110 Z" fill="#F4F6F9" opacity="${(0.32 + 0.5 * b).toFixed(2)}" stroke="rgba(255,255,255,.4)" stroke-width="1"/>` +
        `<path d="M62 118 V84 L68 74 V118 Z" fill="#C7CDD6" opacity=".8"/><path d="M90 118 V84 L96 74 H102 L106 84 V118 Z" fill="#D5DBE4" opacity=".8"/>` +
        `<rect class="hw-led-die" data-ledbase="0.3" data-ledslope="0.7" x="68" y="68" width="6" height="6" rx="1" fill="#FF453A" opacity="${(0.3 + 0.7 * b).toFixed(2)}"/><rect class="hw-led-die" data-ledbase="0.2" data-ledslope="0.5" x="76" y="68" width="6" height="6" rx="1" fill="#30D158" opacity="${(0.2 + 0.5 * b).toFixed(2)}"/><rect class="hw-led-die" data-ledbase="0.2" data-ledslope="0.5" x="72" y="76" width="6" height="6" rx="1" fill="#0A84FF" opacity="${(0.2 + 0.5 * b).toFixed(2)}"/>` +
        `<path d="M54 41 A20 20 0 0 1 73 29" fill="none" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" opacity=".7"/>` +
        (inStudio ? '' : `<text x="42" y="192" text-anchor="middle" fill="#FF6B60" font-family="monospace" font-size="9" font-weight="800">R</text><text x="64" y="192" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9" font-weight="800">C−</text><text x="86" y="192" text-anchor="middle" fill="#30D158" font-family="monospace" font-size="9" font-weight="800">G</text><text x="108" y="192" text-anchor="middle" fill="#0A84FF" font-family="monospace" font-size="9" font-weight="800">B</text>`);
      return { w: W, h: H, svg: s };
    }
    if (isSmd) {
      // SMD LED: white ceramic/plastic body, silver terminations wrapping the short ends, coloured emitter
      // window centred, tiny green cathode dot at the cathode end; aspect by package (0805 1.6:1, 1206 2:1)
      const W = 160, H = 96;
      const is1206L = /1206/.test(pkg || slug);
      const bw = is1206L ? 112 : 98, bh = is1206L ? 54 : 60, bx = (W - bw) / 2, by = (H - bh) / 2 - 4;
      const eW = Math.round(bw * 0.2);
      let s = `<rect x="${bx + 3}" y="${by + 4}" width="${bw}" height="${bh}" rx="5" fill="#000000" opacity=".18"/>` +
        `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="#F4F6F9" stroke="#B8C0CC" stroke-width="1.1"/>` +
        `<rect x="${bx}" y="${by}" width="${eW}" height="${bh}" rx="5" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx + bw - eW}" y="${by}" width="${eW}" height="${bh}" rx="5" fill="url(#hw-metal-h)"/>` +
        `<circle class="hw-led-glow" data-r0="${Math.round(bh * 0.42)}" data-r1="0" data-o="0.3" cx="${W / 2}" cy="${by + bh / 2}" r="${Math.round(bh * 0.42)}" fill="${lc}" opacity="${(0.3 * b).toFixed(2)}"/>` +
        `<rect class="hw-led-win" data-ledbase="0.32" data-ledslope="0.68" x="${W / 2 - 20}" y="${by + bh / 2 - 13}" width="40" height="26" rx="4" fill="${lc}" opacity="${(0.32 + 0.68 * b).toFixed(2)}" stroke="rgba(0,0,0,.2)"/>` +
        `<circle cx="${bx + eW / 2}" cy="${by + bh / 2}" r="2.6" fill="#29A84C"/>` +
        (inStudio ? '' : `<text x="80" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(pkg || '0805 SMD')} · ${esc(c.vf || 2.0)}V</text>`);
      return { w: W, h: H, svg: s };
    }
    const W = 150, H = 196;
    const ledScale = /3mm/.test(slug) ? 0.62 : /10mm/.test(slug) ? 1.9 : 1; // 3mm pitch stays 2.54mm; 10mm pitch 5.08mm = 2x (leads below Δ64px)
    const isClear = /clear/i.test(slug);
    const internOp = isClear ? 0.85 : 0.18; // diffused/frosted lenses hide the leadframe (CU10)
    let s = `<circle class="hw-led-glow" data-r0="38" data-r1="20" data-o="0.42" cx="75" cy="66" r="${(38 + b * 20).toFixed(0)}" fill="${lc}" opacity="${(0.42 * b).toFixed(2)}"/>` +
      // Real 2.54mm lead pitch centred under the dome (CU26: pitch ≈0.51×domeW, anode longer)
      `<rect x="${ledScale > 1 ? 40 : 56}" y="118" width="6" height="62" rx="1.5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>` +
      `<rect x="${ledScale > 1 ? 104 : 88}" y="118" width="6" height="54" rx="1.5" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.6"/>` +
      `<g transform="translate(75 110) scale(${ledScale}) translate(-75 -110)">` +
      // Epoxy collar flange, protruding both sides; flat chord on cathode (right) side
      `<path d="M38 110 H112 V120 H102 V118 H38 Z" fill="${lc}" opacity="${isClear ? 0.45 : 0.85}" stroke="rgba(0,0,0,.3)" stroke-width="0.8"/>` +
      // Tall glass epoxy dome: straight barrel + hemispherical top ≈1.63× dome width above the flange (photo)
      `<path class="hw-led-dome" data-ledbase="${isClear ? '0.3' : '0.48'}" data-ledslope="${isClear ? '0.68' : '0.52'}" d="M44 110 V40 A31 31 0 0 1 106 40 V110 Z" fill="${lc}" opacity="${(isClear ? 0.30 + 0.68 * b : 0.48 + 0.52 * b).toFixed(2)}" stroke="rgba(255,255,255,.35)" stroke-width="1"/>` +
      // Internal leadframe centred ON the external leads: narrow anode post w/ bent tip (left), wide STEPPED-FIN
      // cathode reflector cup + die + gold bond wire (right), as in the macro photo
      `<g opacity="${internOp}">` +
      `<path d="M56 118 V78 L60 70 H64 V118 Z" fill="#C7CDD6"/>` +
      `<path d="M84 118 V94 L88 90 V82 L92 78 H98 L102 84 V118 Z" fill="#D5DBE4"/>` +
      `<rect x="90" y="71" width="7" height="6" rx="1" fill="#8A1420"/>` +
      `<path d="M90 73 Q76 58 63 74" fill="none" stroke="#D9A441" stroke-width="1.3"/>` +
      `</g></g>` +
      // stamped barb/notch stamped mid-lead (outside the scaled dome group, on the drawn leads)
      `<rect x="${ledScale > 1 ? 39 : 55}" y="${ledScale > 1 ? 152 : 148}" width="8" height="2.4" fill="#69717F" opacity=".85"/><rect x="${ledScale > 1 ? 103 : 87}" y="${ledScale > 1 ? 152 : 148}" width="8" height="2.4" fill="#69717F" opacity=".85"/>` +
      // Specular glass highlight arc
      `<path d="M54 33 A20 20 0 0 1 73 21" fill="none" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" opacity=".72"/>` +
      (inStudio ? '' : `<text x="${ledScale > 1 ? 43 : 59}" y="190" text-anchor="middle" fill="#FF9F0A" font-family="monospace" font-size="11" font-weight="800">+</text><text x="${ledScale > 1 ? 107 : 91}" y="182" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="12" font-weight="800">−</text>`);
    return { w: W, h: H, svg: s };
  }

  if (beh === 'servo' || slug === 'sg90-servo' || slug === 'mg996r' || /servo/.test(slug)) {
    // PHOTO-STYLE 3/4 views at native proportions (real-object audit): MG996R landscape black/red, silver 25T spline;
    // SG90 portrait pale-translucent blue (internals hinted through the case), 21T spline, white kit horn.
    // Rotor group (batch 31): horn/index drawn pointing EAST; Studio rotates via attribute mutation
    // (translate·scale(1,.522)·rotate·scale(1,1/.522)) — exactly one .hw-servo-rotor; boss/teeth/hub stay static outside it.
    const W = 300, H = 210;
    const isMg = /mg996r/i.test(slug);
    const ang = st.angle != null ? st.angle : (inStudio ? 90 : (p.targetDeg != null ? p.targetDeg : 90)); // Studio parks horn when unpowered/SIG floating (no slider pose); catalog keeps slider pose
    const bossX = isMg ? 170 : 143, bossY = isMg ? 49 : 54;
    const jr = `<polygon points="248,158 278,146 286,164 256,178" fill="#17191E" stroke="#3A4048"/>` +
      `<polygon points="278,146 286,164 280,172 270,156" fill="#23262D" stroke="#3A4048"/>` +
      `<path d="M252 152 L272 144" stroke="#3A4048" stroke-width="2.4"/>` +
      [[274, 156], [278, 162], [274, 168]].map(([gx, gy]) => `<circle cx="${gx}" cy="${gy}" r="2.7" fill="#06070A" stroke="#454C59" stroke-width="0.7"/><circle cx="${gx}" cy="${gy}" r="1.1" fill="url(#hw-gold)"/>`).join('');
    const wires = isMg
      ? `<path d="M214 132 C236 134 252 142 260 156" stroke="#FF7A1A" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M214 140 C238 142 256 150 264 164" stroke="#D9342B" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M214 148 C234 152 250 158 258 172" stroke="#6B4C32" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
        `<rect x="240" y="139" width="9" height="22" rx="2" fill="#101216" transform="rotate(24 244 150)"/>`
      : `<path d="M194 138 C222 138 248 144 260 156" stroke="#FF7A1A" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M194 146 C224 148 252 152 264 164" stroke="#D9342B" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M194 154 C220 158 246 158 258 172" stroke="#6B4C32" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
        `<rect x="240" y="139" width="9" height="22" rx="2" fill="#101216" transform="rotate(24 244 150)"/>`;
    const tN = isMg ? 25 : 21, tRx1 = isMg ? 14.5 : 10.5, tRy1 = isMg ? 7.6 : 5.5, tRx2 = isMg ? 17.5 : 13.5, tRy2 = isMg ? 9.1 : 7.0;
    const teeth = Array.from({ length: tN }, (_, i) => {
      const a = (i * 360) / tN * Math.PI / 180;
      return `<line x1="${(bossX + tRx1 * Math.cos(a)).toFixed(1)}" y1="${(bossY + tRy1 * Math.sin(a)).toFixed(1)}" x2="${(bossX + tRx2 * Math.cos(a)).toFixed(1)}" y2="${(bossY + tRy2 * Math.sin(a)).toFixed(1)}" stroke="${isMg ? '#757D8C' : '#9AA3B2'}" stroke-width="${isMg ? 1.3 : 1.2}"/>`;
    }).join('');
    const F = isMg
      ? { front: '80,54 184,64 184,176 80,166', top: '80,54 184,64 214,40 110,30', side: '184,64 214,40 214,152 184,176', frontF: 'url(#hw-ic)', topF: '#2E333D', sideF: '#101216' }
      : { front: '92,58 176,64 176,172 92,166', top: '92,58 176,64 194,50 110,44', side: '176,64 194,50 194,158 176,172', frontF: '#3D85E0', topF: '#5E9BE8', sideF: '#2F6FC4' }; // saturated translucent blue (photo compare: previous pale fills washed out on the white sheet)
    const ears = isMg
      ? `<polygon points="80,80 48,72 44,90 78,98" fill="#101216" stroke="rgba(255,255,255,.14)"/><polygon points="184,84 226,76 232,92 190,102" fill="#101216" stroke="rgba(255,255,255,.14)"/><circle cx="59" cy="84" r="4.2" fill="#0B0D12" stroke="#454C59" stroke-width="0.7"/><circle cx="219" cy="88" r="4.2" fill="#0B0D12" stroke="#454C59" stroke-width="0.7"/>`
      : `<polygon points="92,84 66,78 63,95 92,101" fill="#3F74C4" stroke="rgba(255,255,255,.14)"/><polygon points="176,88 206,82 212,98 180,105" fill="#3F74C4" stroke="rgba(255,255,255,.14)"/><circle cx="74" cy="89" r="3.8" fill="#0B0D12" stroke="#454C59" stroke-width="0.7"/><circle cx="199" cy="93" r="3.8" fill="#0B0D12" stroke="#454C59" stroke-width="0.7"/>`;
    const riser = isMg
      ? `<polygon points="88,59 176,68 176,94 88,85" fill="#2A2F38"/><path d="M88 85 L176 94" stroke="rgba(255,255,255,.12)" stroke-width="1.2"/>`
      : `<polygon points="103,63 165,68 165,93 103,88" fill="#5E97DC" opacity=".85"/><path d="M103 88 L165 93" stroke="rgba(23,66,133,.35)" stroke-width="1.2"/>`;
    const screws = (isMg ? [[96, 68], [168, 77], [90, 157], [174, 167]] : [[110, 68], [158, 72], [102, 157], [166, 163]]).map(([sx, sy]) => `<circle cx="${sx}" cy="${sy}" r="${isMg ? 2.6 : 2.2}" fill="#343942" stroke="#565E6C" stroke-width="0.7"/>`).join('');
    const hint = isMg ? '' : `<circle cx="143" cy="76" r="11" fill="none" stroke="rgba(23,66,133,.35)"/><circle cx="143" cy="76" r="4.5" fill="none" stroke="rgba(23,66,133,.35)"/><rect x="116" y="148" width="52" height="18" rx="6" fill="none" stroke="rgba(23,66,133,.35)"/>`;
    const label = isMg
      ? `<g transform="translate(94 102) skewY(5.5)"><rect x="0" y="0" width="76" height="38" rx="2" fill="#101216" stroke="#454C59"/>` +
        `<text x="8" y="12" fill="#FFFFFF" font-family="sans-serif" font-size="6.5" font-weight="700">Tower Pro</text>` +
        `<text x="8" y="25" fill="#E5322D" font-family="sans-serif" font-size="11.5" font-weight="800">MG996R</text>` +
        `<rect x="2" y="31" width="72" height="6" fill="#C1272D"/>` +
        `<text x="8" y="36" fill="#FFFFFF" font-family="sans-serif" font-size="5.8" font-weight="700">DIGI HI-TORQUE</text></g>`
      : `<g transform="translate(108 106) skewY(4.1)"><rect x="0" y="0" width="56" height="36" rx="2" fill="#EEF1F5" stroke="#7B8392" stroke-width="1"/>` +
        `<text x="30" y="11" text-anchor="middle" fill="#151310" font-family="sans-serif" font-size="6.5" font-weight="800">Tower Pro™</text>` +
        `<text x="30" y="21" text-anchor="middle" fill="#151310" font-family="sans-serif" font-size="6" font-weight="700">Micro Servo 9g</text>` +
        `<text x="30" y="32" text-anchor="middle" fill="#151310" font-family="sans-serif" font-size="9.5" font-weight="800">SG90</text></g>`;
    const rotorInner = isMg
      ? `<circle cx="${bossX + 13}" cy="${bossY}" r="2" fill="#17191E"/>`
      : `<path d="M${bossX} ${bossY} L${bossX + 40} ${bossY}" stroke="#F2F5FA" stroke-width="6" stroke-linecap="round"/>` +
        [0.4, 0.65, 0.88].map((f) => `<circle cx="${bossX + 40 * f}" cy="${bossY}" r="1.6" fill="#9AA3B2"/>`).join('') +
        `<circle cx="${bossX + 9}" cy="${bossY}" r="1.8" fill="#3A4048"/>`;
    let s = `<ellipse cx="${isMg ? 150 : 148}" cy="188" rx="${isMg ? 115 : 104}" ry="${isMg ? 15 : 14}" fill="url(#hw-ground)"/>` +
      wires + jr + ears + hint +
      `<polygon points="${F.side}" fill="${F.sideF}"${isMg ? '' : ' fill-opacity=".85"'}/>` +
      `<polygon points="${F.top}" fill="${F.topF}"${isMg ? '' : ' fill-opacity=".80"'}/>` +
      `<polygon points="${F.front}" fill="${F.frontF}"${isMg ? '' : ' fill-opacity=".82"'} stroke="${isMg ? 'rgba(255,255,255,.16)' : '#2F6FC4'}" stroke-width="1"/>` +
      riser + screws +
      `<ellipse cx="${bossX}" cy="${bossY}" rx="${tRx2}" ry="${tRy2}" fill="${isMg ? 'url(#hw-metal-h)' : '#E8ECF2'}" stroke="${isMg ? '#69717F' : '#9AA3B2'}" stroke-width="1.1"/>` +
      teeth +
      `<ellipse cx="${bossX}" cy="${bossY}" rx="${isMg ? 8 : 6.5}" ry="${isMg ? 4.2 : 3.4}" fill="${isMg ? '#A6AEBC' : '#C8CFD9'}"/>` +
      `<circle cx="${bossX}" cy="${bossY}" r="${isMg ? 2 : 1.8}" fill="${isMg ? '#17191E' : '#3A4048'}"/>` +
      `<g class="hw-servo-rotor" data-cx="${bossX}" data-cy="${bossY}" data-sy="0.522" transform="translate(${bossX} ${bossY}) scale(1 0.522) rotate(${(ang - 90).toFixed(1)}) scale(1 ${(1 / 0.522).toFixed(4)}) translate(${-bossX} ${-bossY})">` +
      rotorInner +
      `</g>` +
      label;
    s += (inStudio ? '' : `<text x="150" y="204" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="10">${/360|continuous/.test(slug) ? 'continuous rotation · 50Hz PWM' : Math.round(ang) + '° · 50Hz PWM'}</text>`);
    return { w: W, h: H, svg: s };
  }

  /* TFT sketch-output renderer: ops recorded by the sketch GFX factories (shape ops in logical
     pixels) scaled into the glass rect. Colors accept RGB565 (≤0xFFFF) or 24-bit values. */
  const tftColor = (c) => {
    if (c == null) return '#FFFFFF';
    if (typeof c === 'string') return c;
    const n = +c || 0;
    if (n > 0xFFFF) return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
    const r = Math.round(((n >> 11) & 31) * 255 / 31), g = Math.round(((n >> 5) & 63) * 255 / 63), b = Math.round((n & 31) * 255 / 31);
    return `rgb(${r},${g},${b})`;
  };
  const tftOpsSvg = (data, gx, gy, gw, gh) => {
    if (!data || !data.ops || !data.ops.length) return '';
    const sx = gw / (data.w || 240), sy = gh / (data.h || 240);
    const X = (v) => (gx + v * sx).toFixed(1), Y = (v) => (gy + v * sy).toFixed(1);
    let s = `<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="${tftColor(data.bg)}"/>`;
    for (const o of data.ops) {
      const c = tftColor(o.c);
      if (o.k === 'fr') s += `<rect x="${X(o.x)}" y="${Y(o.y)}" width="${(o.w * sx).toFixed(1)}" height="${(o.h * sy).toFixed(1)}" fill="${c}"/>`;
      else if (o.k === 'dr') s += `<rect x="${X(o.x)}" y="${Y(o.y)}" width="${(o.w * sx).toFixed(1)}" height="${(o.h * sy).toFixed(1)}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
      else if (o.k === 'frr') s += `<rect x="${X(o.x)}" y="${Y(o.y)}" width="${(o.w * sx).toFixed(1)}" height="${(o.h * sy).toFixed(1)}" rx="${(o.r * sx).toFixed(1)}" fill="${c}"/>`;
      else if (o.k === 'drr') s += `<rect x="${X(o.x)}" y="${Y(o.y)}" width="${(o.w * sx).toFixed(1)}" height="${(o.h * sy).toFixed(1)}" rx="${(o.r * sx).toFixed(1)}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
      else if (o.k === 'ln') s += `<line x1="${X(o.x)}" y1="${Y(o.y)}" x2="${X(o.x2)}" y2="${Y(o.y2)}" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
      else if (o.k === 'px') s += `<circle cx="${X(o.x)}" cy="${Y(o.y)}" r="${Math.max(1.1, sx).toFixed(1)}" fill="${c}"/>`;
      else if (o.k === 'fc') s += `<ellipse cx="${X(o.x)}" cy="${Y(o.y)}" rx="${(o.r * sx).toFixed(1)}" ry="${(o.r * sy).toFixed(1)}" fill="${c}"/>`;
      else if (o.k === 'dc') s += `<ellipse cx="${X(o.x)}" cy="${Y(o.y)}" rx="${(o.r * sx).toFixed(1)}" ry="${(o.r * sy).toFixed(1)}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
      else if (o.k === 'ft' || o.k === 'dt') s += `<polygon points="${X(o.p[0])},${Y(o.p[1])} ${X(o.p[2])},${Y(o.p[3])} ${X(o.p[4])},${Y(o.p[5])}" fill="${o.k === 'ft' ? c : 'none'}" stroke="${c}" stroke-width="1.4"/>`;
      else if (o.k === 'text') { const fs = Math.max(4, 8 * (o.size || 1) * sy * 0.92); s += `<text x="${X(o.x)}" y="${(gy + o.y * sy + fs).toFixed(1)}" fill="${c}" font-family="monospace" font-size="${fs.toFixed(1)}" font-weight="700">${esc(o.s)}</text>`; }
    }
    return s;
  };

  if (slug === 'epaper-213') {
    // Waveshare 2.13" e-Paper HAT form: white panel (59.2×29.2) on black driver board (65×30.2),
    // 8-pin SPI header along the bottom edge. Sketch text (oled lines path) renders in black on white.
    const W = 260, H = 164;
    let s = `<rect x="12" y="8" width="236" height="132" rx="5" fill="#101216" stroke="#3A4048" stroke-width="1.2"/>` +
      `<rect x="18" y="14" width="224" height="112" rx="3" fill="#F4F5F6" stroke="#9AA3AD"/>` +
      `<rect x="32" y="24" width="200" height="92" rx="1.5" fill="#E9EBED" stroke="#B9C0C9"/>` +
      `<polygon points="32,24 120,24 32,84" fill="#FFFFFF" opacity=".5" pointer-events="none"/>`;
    const el = (st.lines && st.lines.length) ? st.lines : ['Schemarick', 'e-Paper 250×122'];
    el.slice(0, 5).forEach((lt, li) => { if (lt) s += `<text x="42" y="${48 + li * 15}" fill="#14161B" font-family="monospace" font-size="10" font-weight="${li === 0 ? '700' : '400'}">${esc(String(lt).slice(0, 24))}</text>`; });
    s += [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${26 + i * 22}" y="140" width="10" height="7" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.5"/>`).join('') +
      `<rect x="18" y="126" width="224" height="12" rx="2" fill="#1D2027"/>` +
      `<text x="232" y="48" text-anchor="end" fill="#8A93A3" font-family="monospace" font-size="6.5" font-weight="700">BUSY</text>`;
    if (!inStudio) ['VCC', 'GND', 'DIN', 'CLK', 'CS', 'DC', 'RST', 'BUSY'].forEach((t, i) => { s += `<text x="${31 + i * 22}" y="160" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${t}</text>`; });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'nokia-5110-lcd') {
    // Nokia 5110 module: blue breakout PCB (common form ⚠ colour unverified in text), grey-green
    // 84×48 glass with black bezel strip, 8 gold pins along the TOP edge (data pos match y14).
    const W = 210, H = 170;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${23 + i * 22}" y="4" width="10" height="16" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.5"/>`).join('') +
      `<rect x="22" y="26" width="166" height="128" rx="5" fill="#14161B" stroke="#3A4048" stroke-width="1.2"/>` +
      `<rect x="30" y="34" width="150" height="98" rx="3" fill="#9AA78C" stroke="#6E7A5E"/>` +
      `<polygon points="30,34 100,34 30,92" fill="#FFFFFF" opacity=".10" pointer-events="none"/>`;
    const nl = (st.lines && st.lines.length) ? st.lines : ['Schemarick', '84x48 PCD8544'];
    nl.slice(0, 4).forEach((lt, li) => { if (lt) s += `<text x="38" y="${58 + li * 17}" fill="#141A0C" font-family="monospace" font-size="10.5" font-weight="${li === 0 ? '700' : '400'}">${esc(String(lt).slice(0, 14))}</text>`; });
    s += `<text x="105" y="148" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6.5" font-weight="700">NOKIA 5110 · 84×48</text>`;
    if (!inStudio) ['VCC', 'LED', 'GND', 'RST', 'CS', 'DC', 'DIN', 'CLK'].forEach((t, i) => { s += `<text x="${28 + i * 22}" y="30" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.2" font-weight="700">${t}</text>`; });
    return { w: W, h: H, svg: s };
  }

  if ((beh === 'oled' && slug !== 'gc9a01-round-tft') || slug === 'oled-ssd1306' || /display-module-.*(oled|tft)|actuator-module-.*(oled|tft|st7735|ili9341)/.test(slug)) { // gc9a01: round bezel branch (6a) wins over the rectangular TFT branch
    const W = 190, H = 172;
    const isSt7735 = /st7735/.test(slug), isIli9341 = /ili9341/.test(slug), isTft = isSt7735 || isIli9341 || /tft/i.test(slug);
    const isSpiOled = !isTft && /spi/i.test(slug);
    const isSt7789 = /st7789/.test(slug); // 8-pin bottom header (generic TFT branch drew only 4 pads)
    const oledSize = /091/.test(slug) ? '128×32' : '128×64'; // 0.91" panels are 128×32; slug token is '091'
    const lines = st.lines || ['Schemarick', isTft ? 'SPI Color TFT' : isSpiOled ? oledSize + ' · SPI' : oledSize + ' · I2C 0x3C'];
    // --- TFT split (displays audit): ST7735 portrait red module 8-pin edge header; ILI9341 landscape BLACK 4:3 + touch FPC + long pin row ---
    if (isSt7735) {
      // 1.8" module (photo audit): portrait red board, pins on the NORTH short edge (was east long edge),
      // silver bezel, amber FPC below the glass, gold-annulus corner holes. Pin centres x22+i*14 (data pos set to match).
      const W2 = 150, H2 = 235;
      const gh7735 = (hx, hy) => `<circle cx="${hx}" cy="${hy}" r="5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/><circle cx="${hx}" cy="${hy}" r="2.4" fill="#14171D"/>`;
      let s = pcbBoard(W2, H2, 'hw-pcb-red', 8);
      s += `<rect x="18" y="10" width="112" height="10" rx="1.5" fill="#17191E" stroke="#363B45"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${19.5 + i * 14}" y="2" width="5" height="10" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="14" y="36" width="122" height="150" rx="3" fill="url(#hw-metal-h)" stroke="#7B8392"/>` +
        `<rect x="20" y="42" width="110" height="138" rx="2" fill="#06080E"/>` +
        `<rect x="24" y="46" width="102" height="130" rx="2" fill="#0B1E38"/>` +
        `<rect x="24" y="46" width="102" height="18" rx="2" fill="#1A5FB4"/>` +
        `<text x="75" y="59" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9" font-weight="700">${esc(lines[0])}</text>` +
        `<path d="M30 158 L52 122 L72 136 L94 104 L118 124" fill="none" stroke="#30D158" stroke-width="2.5"/>` +
        (st.tftOps ? tftOpsSvg(st.tftOps, 24, 46, 102, 130) : '') +
        `<polygon points="24,46 82,46 24,106" fill="#FFFFFF" opacity=".06" pointer-events="none"/>` +
        `<rect x="30" y="186" width="90" height="10" fill="#C88D48" stroke="#8A5F28"/>` +
        [0, 1, 2, 3, 4, 5].map((i) => `<line x1="${38 + i * 13}" y1="187" x2="${38 + i * 13}" y2="195" stroke="#8A5F28" stroke-width="1.2"/>`).join('') +
        gh7735(14, 204) + gh7735(136, 204) +
        (!inStudio ? `<text x="14" y="214" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="700">1.8 inch TFT</text>` +
          ['VCC', 'GND', 'CS', 'RST', 'DC', 'SDA', 'SCK', 'LED'].map((t, i) => { const cx = 22 + i * 14; return `<text x="${cx}" y="28" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="6" font-weight="700" transform="rotate(90 ${cx} 28)">${t}</text>`; }).join('') : ''); // real 1.8" red module order W→E (was reversed)
      return { w: W2, h: H2, svg: s };
    }
    if (isIli9341) {
      // Elecrow 2.8" form (photo audit): RED board (never black), 14 pins on the WEST short-edge rail,
      // amber FPC west of the glass, silver bezel, gold-annulus corner holes. Pin centres y20+i*10.3 (data pos set to match).
      const W2 = 210, H2 = 172;
      const gh9341 = (hx, hy) => `<circle cx="${hx}" cy="${hy}" r="5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/><circle cx="${hx}" cy="${hy}" r="2.4" fill="#14171D"/>`;
      let s = pcbBoard(W2, H2, 'hw-pcb-red', 7);
      s += `<rect x="20" y="14" width="10" height="144" rx="1.5" fill="#17191E" stroke="#363B45"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => `<rect x="6" y="${(18 + i * 10.3).toFixed(1)}" width="14" height="4" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="54" y="40" width="8" height="88" fill="#C88D48" stroke="#8A5F28"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<line x1="55" y1="${48 + i * 10}" x2="61" y2="${48 + i * 10}" stroke="#8A5F28" stroke-width="1.2"/>`).join('') +
        `<rect x="62" y="24" width="140" height="108" rx="3" fill="url(#hw-metal-h)" stroke="#7B8392"/>` +
        `<rect x="68" y="30" width="128" height="96" rx="2" fill="#06080E"/>` +
        `<rect x="72" y="34" width="120" height="90" rx="2" fill="#0B1E38"/>` +
        `<rect x="72" y="34" width="120" height="18" rx="2" fill="#1A5FB4"/>` +
        `<text x="132" y="47" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="10" font-weight="700">${esc(lines[0])}</text>` +
        `<path d="M82 112 L108 88 L132 98 L156 74 L180 94" fill="none" stroke="#30D158" stroke-width="2.5"/>` +
        (st.tftOps ? tftOpsSvg(st.tftOps, 72, 34, 120, 90) : '') +
        `<polygon points="72,34 132,34 72,94" fill="#FFFFFF" opacity=".06" pointer-events="none"/>` +
        gh9341(196, 10) + gh9341(196, 162) + gh9341(36, 164) +
        (!inStudio ? ['VCC', 'GND', 'CS', 'RST', 'DC', 'MOSI', 'SCK', 'LED', 'MISO', 'T_CLK', 'T_CS', 'T_DI', 'T_DO', 'T_IRQ'].map((t, i) => { const cy = 20 + i * 10.3; return `<text x="38" y="${cy.toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5.5" font-weight="700" transform="rotate(90 38 ${cy.toFixed(1)})">${t}</text>`; }).join('') : ''); // Elecrow DLS23028B pin-14 name T_IRQ (data id PEN kept for saved circuits)
      return { w: W2, h: H2, svg: s };
    }
    let s = pcbBoard(W, H, isTft ? 'hw-pcb-red' : 'hw-pcb-blue', 7);
    // Generic blue module: glass+COG covers ~80% of face, no dead strip; header protrudes at bottom edge.
    // SPI variants have their own 7-pin header (GND VCC CS DC RES SCK SDA) — never the I2C 4-pin row.
    if (isTft) {
      // ST7789 proper case (photo audit): silver bezel + amber FPC + gold corner holes (was plain black rects)
      // Panel is SQUARE 240×240 (Waveshare 1.54": 27.72×27.72mm display on 50×35mm module) ⚠ glass now 1:1.
      s += `<rect x="38" y="10" width="114" height="114" rx="3" fill="url(#hw-metal-h)" stroke="#7B8392"/>` +
        `<rect x="44" y="16" width="102" height="102" rx="2" fill="#06080E"/>` +
        `<rect x="48" y="20" width="94" height="94" rx="2" fill="#0B1E38"/>` +
        `<rect x="48" y="20" width="94" height="18" rx="2" fill="#1A5FB4"/>` +
        `<text x="95" y="33" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9" font-weight="700">${esc(lines[0])}</text>` +
        `<path d="M56 102 L78 78 L98 88 L120 66 L136 84" fill="none" stroke="#30D158" stroke-width="2.5"/>` +
        (st.tftOps ? tftOpsSvg(st.tftOps, 48, 20, 94, 94) : '') +
        `<polygon points="48,20 96,20 48,68" fill="#FFFFFF" opacity=".06" pointer-events="none"/>` +
        `<rect x="58" y="126" width="74" height="10" fill="#C88D48" stroke="#8A5F28"/>` +
        [0, 1, 2, 3, 4, 5].map((i) => `<line x1="${66 + i * 12}" y1="127" x2="${66 + i * 12}" y2="135" stroke="#8A5F28" stroke-width="1.2"/>`).join('') +
        [[14, 10], [176, 10], [14, 162], [176, 162]].map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="4.5" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/><circle cx="${hx}" cy="${hy}" r="2.1" fill="#14171D"/>`).join('');
    } else {
      // Square 0.96" module (photo audit): blue PCB, header pins protruding from the TOP edge (labels under the
      // row), smoked glass centre-lower with black COG bar inside its bottom edge, amber FPC tab exiting a notch
      // in the bottom edge, gold-annulus corner holes. Pin centres at data fractions .118/.353/.588/.824 × 190.
      const sz = /091/.test(slug) ? 'strip' : /sh1106|1309|242-inch/.test(slug) ? 'wide' : 'square'; // per-size module forms (real proportions)
      const OW = 190, OH = sz === 'strip' ? 99 : sz === 'wide' ? 154 : 190;
      const goldHole = (hx, hy) => `<circle cx="${hx}" cy="${hy}" r="4.2" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/><circle cx="${hx}" cy="${hy}" r="2.1" fill="#14171D"/>`;
      const pinCenters = isSpiOled ? [24, 48, 71, 95, 119, 143, 167] : [22, 67, 112, 157];
      const pinLabels = isSpiOled ? ['GND', 'VCC', 'SCK', 'SDA', 'RES', 'DC', 'CS'] : ['GND', 'VCC', 'SCL', 'SDA']; // generic SPI silk order (was CS/DC/RES first)
      const bh = sz === 'strip' ? 63 : sz === 'wide' ? 120 : 158; // board height (top y20)
      const glass = sz === 'strip' ? [30, 44, 130, 36] : sz === 'wide' ? [22, 52, 146, 80] : [14, 50, 162, 92]; // square form = real 27×27mm blue module: panel 26.7×19.26 nearly full board width
      const active = sz === 'strip' ? [43, 51, 104, 26] : sz === 'wide' ? [34, 62, 122, 58] : [25, 62, 140, 68]; // real active 21.74×11.2mm (ratio ~1.94)
      const cog = sz === 'strip' ? [61, 76, 68, 4] : sz === 'wide' ? [59, 124, 72, 8] : [59, 134, 72, 8];
      const fpc = sz === 'strip' ? [70, 78, 50, 12, 74, 80, 42, 6, 84, 90] : sz === 'wide' ? [70, 130, 50, 18, 74, 132, 42, 9, 140, 148] : [70, 142, 50, 36, 74, 144, 42, 18, 168, 179];
      const holeY2 = sz === 'strip' ? 73 : sz === 'wide' ? 130 : 168;
      let os = `<rect x="9" y="27" width="182" height="${bh}" rx="7" fill="#000000" opacity=".20"/>` +
        `<rect x="4" y="20" width="182" height="${bh}" rx="7" fill="url(#hw-pcb-blue)" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>` +
        `<rect x="6" y="22" width="178" height="${bh - 4}" rx="6" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
        goldHole(11, 29) + goldHole(179, 29) + goldHole(11, holeY2) + goldHole(179, holeY2) +
        pinCenters.map((cx) => `<rect x="${cx - 2.5}" y="7" width="5" height="17" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.5"/>`).join('') +
        `<rect x="14" y="22" width="162" height="9" rx="1.5" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>` +
        `<rect x="${glass[0]}" y="${glass[1]}" width="${glass[2]}" height="${glass[3]}" rx="3" fill="#05070C" stroke="#454C59" stroke-width="1.1"/>` +
        `<rect x="${glass[0] + 3}" y="${glass[1] + 3}" width="${glass[2] - 6}" height="${glass[3] - 6}" rx="2" fill="none" stroke="#FFFFFF" stroke-opacity=".28" stroke-width="0.8"/>` +
        `<rect x="${active[0]}" y="${active[1]}" width="${active[2]}" height="${active[3]}" fill="#0A0A18"/>` +
        `<polygon points="${glass[0]},${glass[1]} ${glass[0] + glass[2] * 0.52},${glass[1]} ${glass[0]},${glass[1] + glass[3] * 0.46}" fill="#FFFFFF" opacity=".055" pointer-events="none"/>` + // glass sheen
        `<rect x="${cog[0]}" y="${cog[1]}" width="${cog[2]}" height="${cog[3]}" fill="#0B0D12"/>` +
        `<rect x="${fpc[0]}" y="${fpc[1]}" width="${fpc[2]}" height="${fpc[3]}" fill="#C88D48" stroke="#8A5F28" stroke-width="0.8"/>` +
        `<rect x="${fpc[4]}" y="${fpc[5]}" width="${fpc[6]}" height="${fpc[7]}" fill="#17191E" opacity=".92"/>` +
        [76, 82, 88, 94, 100, 106, 112].map((fx) => `<line x1="${fx}" y1="${fpc[8]}" x2="${fx}" y2="${fpc[9]}" stroke="#E8C97A" stroke-width="2.2"/>`).join('');
      if (!inStudio) {
        pinLabels.forEach((pl, i) => { os += `<text x="${pinCenters[i]}" y="43" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="${isSpiOled ? 5.2 : 6.4}" font-weight="700">${pl}</text>`; });
      }
      /* Screen content ALWAYS renders (Studio included) — this is what the sketch actually outputs:
         state.lines from u8g2/SSD1306 calls or sensor-logic demos. The !inStudio gate here previously
         left every Studio OLED blank regardless of code. */
      {
        if (sz === 'strip') {
          os += `<text x="50" y="64" fill="#5ED2FF" font-family="monospace" font-size="9.5" font-weight="700">${esc(lines[0])}</text>` +
            `<text x="50" y="74" fill="#5ED2FF" font-family="monospace" font-size="7.5">${esc(lines[1] || (oledSize + (isSpiOled ? ' · SPI' : ' · I2C')))}</text>`;
        } else {
          const ty = sz === 'wide' ? [84, 102, 118, 132] : [86, 106, 120, 134];
          const foot = /1309|242-inch/.test(slug) ? 'SSD1309 · 128×64' : /sh1106/.test(slug) ? 'SH1106 · 128×64' : isSpiOled ? 'SPI · SSD1306' : 'I2C 0x3C · SSD1306';
          const body = [lines[0] || '', lines[1] || (oledSize + (isSpiOled ? ' · SPI' : ' · I2C')), lines[2] || '', lines[3] || ''];
          const fsArr = [10.5, 8.5, 7.5, 7.5];
          const tx0 = sz === 'wide' ? 40 : 32;
          body.forEach((lt, li) => { if (lt) os += `<text x="${tx0}" y="${ty[li]}" fill="#5ED2FF" font-family="monospace" font-size="${fsArr[li]}" font-weight="${li === 0 ? '700' : '400'}"${li >= 2 ? ' opacity=".85"' : ''}>${esc(lt)}</text>`; });
          if (!body[2] && !body[3]) os += `<text x="${tx0}" y="${ty[2] + 16}" fill="#5ED2FF" font-family="monospace" font-size="6.5" opacity=".6">${esc(foot)}</text>`; // footer only when sketch lines don't fill the glass
        }
      }
      return { w: OW, h: OH, svg: os };
    }
    s += `<rect x="58" y="132" width="74" height="5" rx="1" fill="url(#hw-copper)"/>`;
    if (!inStudio) {
      if (isSpiOled) ['GND', 'VCC', 'SCK', 'SDA', 'RES', 'DC', 'CS'].forEach((pl, i) => { // generic SPI silk order (dead path for OLED, kept consistent)
        s += `<text x="${28 + (i + 0.5) * 19}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`;
      });
      else if (isSt7789) ['VCC', 'GND', 'SDA', 'SCL', 'CS', 'DC', 'RES', 'BLK'].forEach((pl, i) => { // Waveshare 1.54" listed order ⚠ (matches data pins)
        s += `<text x="${28 + (i + 0.5) * 16.75}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`;
      });
      else if (!isTft) ['GND', 'VCC', 'SCL', 'SDA'].forEach((pl, i) => {
        s += `<text x="${53 + i * 34}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${pl}</text>`;
      });
    }
    s += isSpiOled ? hdr(28, H - 15, 7, 19, false, 'male') : isSt7789 ? hdr(28, H - 15, 8, 16.75, false, 'male') : hdr(36, H - 15, 4, 34, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (beh === 'lcd' || slug === 'lcd-16x2' || /lcd/.test(slug)) {
    const is2004 = /20[-x×]4/.test(slug) || /20[-x×]4/.test(c.name || ''); // generated slugs use 20-4, names use 20×4
    const W = 256, H = is2004 ? 150 : 112;
    const isParallel = /parallel/.test(slug);
    const isBlue = /blue/.test(slug) || /blue/i.test(c.name || '');
    const cols = is2004 ? 20 : 16;
    const rows = is2004 ? 4 : 2;
    const sketchLines = (st && st.lines) || [];
    const l1 = sketchLines[0] || p.line1 || 'Schemarick 16x2';
    const l2 = sketchLines[1] || p.line2 || (isParallel ? (is2004 ? '20×4 HD44780' : 'READY') : (is2004 ? '20×4 HD44780 I2C' : 'READY · 0x27')); // sketch output (both rows) wins over demo defaults; parallel SKUs have no I2C backpack/address
    // Canvas W=256 board + 16px east margin so the backpack's 4 pins can protrude past the short edge (photo audit).
    const CW = 272;
    let s = pcbBoard(W, H, 'hw-pcb-green', 6);
    const bezH = rows === 4 ? 106 : 68, glassH = rows === 4 ? 82 : 44;
    const goldHole = (hx, hy) => `<circle cx="${hx}" cy="${hy}" r="4.2" fill="#C9A86A" stroke="#6E4C0B" stroke-width="0.7"/><circle cx="${hx}" cy="${hy}" r="2.1" fill="#14171D"/>`;
    // Gold-plated PCB corner holes OUTSIDE the bezel (I2C SKU: green board)
    s += goldHole(10, 10) + goldHole(246, 10) + goldHole(10, H - 10) + goldHole(246, H - 10);
    if (isParallel) {
      s += hdr(28, 0, 16, 11.4, false, 'male');
    } else {
      // 16-pin solder row along the top long edge, visible in the strip between bezel and board edge
      for (let i = 0; i < 16; i++) s += `<rect x="${30 + i * 11.6}" y="4" width="4" height="9" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.4"/>`;
    }
    // Bezel: I2C SKU = raised MATTE-BLACK plastic frame (side wall + stepped inset) w/ blue-backlit glass;
    // bare parallel SKU = folded silver-tin bezel w/ yellow-green STN glass. Never mix the two forms.
    const bezFill = isParallel ? 'url(#hw-metal-h)' : '#14171D';
    const bezStroke = isParallel ? '#7B8392' : '#2E333D';
    s += `<rect x="16" y="18" width="232" height="${bezH}" rx="4" fill="${isParallel ? '#7B8392' : '#3A4048'}" opacity=".55"/>` +
      `<rect x="12" y="14" width="232" height="${bezH}" rx="4" fill="${bezFill}" stroke="${bezStroke}" stroke-width="1.3"/>` +
      `<rect x="20" y="21" width="216" height="${bezH - 14}" rx="3" fill="${isParallel ? '#AEB6C2' : '#0B0D12'}"/>` +
      `<rect x="28" y="26" width="200" height="${glassH}" rx="2.5" fill="${isParallel && !isBlue ? 'url(#hw-lcd)' : '#1D4ED8'}" stroke="${isParallel && !isBlue ? '#537218' : '#0F3580'}" stroke-width="1"/>` +
      `<polygon points="28,26 128,26 28,${26 + glassH * 0.55}" fill="#FFFFFF" opacity=".07" pointer-events="none"/>`;
    const blueGlass = isParallel ? isBlue : true; // assembled I2C SKU is always blue-backlit
    const cellW = 188 / cols, cellH = rows === 4 ? 17 : 16, rowStep = rows === 4 ? 20 : 20;
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      s += `<rect x="${(34 + col * cellW).toFixed(1)}" y="${(31 + r * rowStep).toFixed(1)}" width="${(cellW - 2.5).toFixed(1)}" height="${cellH}" rx="1" fill="${blueGlass ? '#0B2B5C' : '#1A2C06'}" opacity="${blueGlass ? '.28' : '.18'}"/>`;
    }
    const ink = blueGlass ? '#EAF6FF' : '#182605';
    const lcdLines = [String(l1), l2, String(sketchLines[2] || p.line3 || ''), String(sketchLines[3] || p.line4 || '')]; // all rows from sketch output when present
    lcdLines.slice(0, rows).forEach((lt, r) => {
      if (lt) s += `<text x="34" y="${44 + r * rowStep}" fill="${ink}" font-family="monospace" font-size="10.5" font-weight="700" letter-spacing="0.6">${esc(lt.slice(0, cols))}</text>`;
    });
    if (!isParallel) {
      // Backpack (rear, black PCB) is hidden from the front — its 4 male pins protrude past the EAST short edge.
      // Centres at data fractions y .33/.47/.60/.73 of H; pins tip past board edge x=256 into the canvas margin.
      const centers = [0.33, 0.47, 0.60, 0.73].map((f) => Math.round(f * H));
      s += `<rect x="248" y="${centers[0] - 12}" width="9" height="${centers[3] - centers[0] + 24}" rx="1.5" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>` +
        centers.map((cy) => `<rect x="254" y="${cy - 2}" width="14" height="4" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.4"/>`).join('');
      if (!inStudio) ['GND', 'VCC', 'SDA', 'SCL'].forEach((pl, i) => {
        s += `<text x="241" y="${centers[i]}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 241 ${centers[i]})">${pl}</text>`;
      });
    }
    return { w: CW, h: H, svg: s };
  }

  if (slug === 'max7219' || /max7219|dot-matrix/.test(slug)) {
    if (slug === 'max7219') {
      // Core part is the 8-DIGIT 7-seg module (photo audit): long blue board ~4:1, TWO separate white-bodied
      // 4-digit blocks with a centre gap (side-wall shadow + HSN-3641AS print), DP dot per digit bottom-right,
      // plain corner holes 2-per-end, headers fitted/protruding at BOTH ends (IN left, OUT right).
      // Matrix MAX7219 boards are separate generated variants and keep the matrix art below.
      const W = 284, H = 78;
      let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
      s += hole(12, 10, 3.2) + hole(12, H - 10, 3.2) + hole(W - 12, 10, 3.2) + hole(W - 12, H - 10, 3.2);
      const pwD = (!inStudio || st.powered !== false) && !(st.mx && st.mx.on === false); // Studio unpowered/shutdown → blank digits (catalog keeps lit illustration)
      const valStr = pwD ? String((st.mx && st.mx.digits ? st.mx.digits.join('') : String(Math.max(0, Math.floor(p.value != null ? p.value : 1234))).slice(-4).padStart(8, ' '))).padEnd(8, ' ').slice(0, 8) : '        '; // sketch LedControl digits win
      const litOp = pwD ? 0.4 + 0.55 * ((p.brightness != null ? p.brightness : 8) / 15) : 0.06;
      [26, 140].forEach((bx, bi) => {
        s += `<rect x="${bx + 4}" y="17" width="104" height="50" rx="4" fill="#C9CED6"/>` +
          `<rect x="${bx}" y="13" width="104" height="50" rx="4" fill="#F2F4F8" stroke="#9AA3B2" stroke-width="1.1"/>` +
          `<rect x="${bx + 5}" y="18" width="94" height="38" rx="3" fill="#14161B"/>`;
        for (let d = 0; d < 4; d++) {
          const dx = bx + 11 + d * 24, i = bi * 4 + d;
          s += sevenSeg(dx, 24, 17, 32, valStr[i], litOp);
          s += `<circle cx="${dx + 20}" cy="53" r="1.7" fill="#C9CED6" opacity="${pwD ? '.75' : '.12'}"/>`;
        }
        if (!inStudio) s += `<text x="${bx + 52}" y="61.5" text-anchor="middle" fill="#8A93A3" font-family="monospace" font-size="4" letter-spacing="1">HSN-3641AS</text>`;
      });
      // IN header left (pins protrude west) + silk column; OUT header right (pins protrude east) in a white box
      s += `<rect x="5" y="17" width="9" height="44" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>` +
        `<rect x="270" y="17" width="9" height="44" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>` +
        [0, 1, 2, 3, 4].map((i) => { const cy = 21.5 + i * 11; return `<rect x="0" y="${cy - 2}" width="7" height="4" fill="url(#hw-metal-h)"/>` + `<rect x="277" y="${cy - 2}" width="7" height="4" fill="url(#hw-metal-h)"/>`; }).join('') +
        `<rect x="260" y="13" width="20" height="52" rx="2" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="0.8"/>`;
      if (!inStudio) ['VCC', 'GND', 'DIN', 'CS', 'CLK'].forEach((t, i) => {
        const cy = 21.5 + i * 11;
        s += `<text x="17" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.4" font-weight="700" transform="rotate(90 17 ${cy})">${t}</text>`;
      });
      return { w: W, h: H, svg: s };
    }
    const W = 156, H = 156;
    let s = pcbBoard(W, H, 'hw-pcb-black', 6);
    // 4-in-1 1088BS matrix block fills ~90% of face with square cells; 5-pin header left edge + chain pads right (CU displays audit)
    s += `<rect x="20" y="10" width="116" height="136" rx="3" fill="#16181E" stroke="#3E4452" stroke-width="1.2"/>`;
    const pwM = (!inStudio || st.powered !== false) && !(st.mx && st.mx.on === false); // unpowered/shutdown in Studio → dark matrix
    const heart = [0x00, 0x66, 0xFF, 0xFF, 0xFF, 0x7E, 0x3C, 0x18];
    const mxLeds = st.mx && st.mx.leds ? st.mx.leds : null; // sketch LedControl.setLed/setRow output wins over the demo heart
    for (let r = 0; r < 8; r++) for (let col = 0; col < 8; col++) {
      const lit = mxLeds ? (mxLeds[r] && mxLeds[r][col] ? 1 : 0) : (heart[r] >> (7 - col)) & 1;
      s += `<rect x="${25 + col * 14}" y="${15 + r * 16.4}" width="11" height="13" rx="1.5" fill="${lit && pwM ? '#FF453A' : '#3A2E30'}" stroke="#0B0D12" stroke-width="0.6"/>`;
    }
    s += hdr(2, 32, 5, 18, true, 'male') + hdr(W - 10, 32, 5, 18, true, 'cast');
    if (!inStudio) ['VCC', 'GND', 'DIN', 'CS', 'CLK'].forEach((t, i) => {
      const cy = 32 + (i + 0.5) * 18;
      s += `<text x="13" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 13 ${cy})">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tm1637' || /tm1637|7-segment/.test(slug)) {
    // CU14-verified clone: blue PCB, 4 corner holes, raised WHITE-bodied display block, 4 real 7-seg digits
    // from p.value, colon dots between digits 2-3, 4-pin header at left short end labelled CLK DIO VCC GND.
    const W = 210, H = 112;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(12, 12, 3.8) + hole(W - 12, 12, 3.8) + hole(12, H - 12, 3.8) + hole(W - 12, H - 12, 3.8);
    // Raised epoxy block ~9mm tall: white side wall offset SE shows the wall + casts a shadow on the PCB
    s += `<rect x="43" y="24" width="158" height="76" rx="4" fill="#C9CED6"/>` +
      `<rect x="38" y="18" width="158" height="76" rx="4" fill="#EDEFF2" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<rect x="44" y="24" width="146" height="64" rx="3" fill="#14161B"/>`;
    const pwD = !inStudio || st.powered !== false; // Studio unpowered → blank digits
    const valStr = pwD ? String(st.tmDigits || String(Math.max(0, Math.floor(p.value != null ? p.value : 1200))).padStart(4, '0').slice(-4)).padEnd(4, ' ').slice(0, 4) : '    '; // sketch TM1637Display output wins
    const litOp = pwD ? 0.45 + 0.5 * ((p.brightness != null ? p.brightness : 5) / 7) : 0.06;
    for (let i = 0; i < 4; i++) {
      const dx = 56 + i * 34;
      s += sevenSeg(dx, 34, 24, 44, valStr[i], litOp);
      // Decimal point at each digit's bottom-right (pale grey, unlit in photos)
      s += `<circle cx="${dx + 28}" cy="76" r="2.2" fill="#C9CED6" opacity=".6"/>`;
    }
    const colonOp = !pwD ? 0.06 : (st.tmColon === false ? 0.06 : litOp);
    s += `<circle cx="121" cy="46" r="3" fill="#FF453A" opacity="${colonOp}"/><circle cx="121" cy="66" r="3" fill="#FF453A" opacity="${colonOp}"/>`;
    // 4-pin male header on the LEFT short edge, silver pins protruding west past the board edge
    s += `<rect x="6" y="22" width="9" height="68" rx="1.2" fill="#17191E" stroke="#363B45" stroke-width="0.6"/>` +
      [30.5, 47.5, 64.5, 81.5].map((cy) => `<rect x="0" y="${cy - 2}" width="8" height="4" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.4"/>`).join('');
    if (!inStudio) ['CLK', 'DIO', 'VCC', 'GND'].forEach((t, i) => {
      const cy = 22 + (i + 0.5) * 17;
      s += `<text x="24" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700" transform="rotate(90 24 ${cy})">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (beh === 'ws2812' || slug === 'ws2812b' || /ws2811/.test(slug)) {
    // Datasheet orientation (CU18): 5.0x5.0 square, chamfered corner SE; clockwise NW=VDD, NE=DIN, SE=GND, SW=DOUT.
    const W = 148, H = 148;
    const hue = st.hue != null ? st.hue : (p.hue != null ? p.hue : 200); // Studio: gated state wins; poster falls back to params illustration
    const br = st.bright != null ? st.bright : (p.brightness != null ? p.brightness : 80) / 100;
    const glowCol = `hsl(${hue},100%,${35 + br * 25}%)`;
    let s = `<path d="M30 30 H118 V104 L104 118 H30 Z" fill="#F2F4F8" stroke="#AEB6C4" stroke-width="1.5"/>` +
      // Small side-terminal pads under package edges (NW VDD, NE DIN, SE GND by chamfer, SW DOUT)
      `<rect x="21" y="40" width="9" height="18" rx="1.5" fill="url(#hw-gold)"/><rect x="118" y="40" width="9" height="18" rx="1.5" fill="url(#hw-gold)"/>` +
      `<rect x="118" y="90" width="9" height="18" rx="1.5" fill="url(#hw-gold)"/><rect x="21" y="90" width="9" height="18" rx="1.5" fill="url(#hw-gold)"/>` +
      (inStudio ? '' : `<text x="19" y="52" text-anchor="end" fill="#5A616E" font-family="monospace" font-size="6.5" font-weight="800">VDD</text>` +
        `<text x="129" y="52" fill="#5A616E" font-family="monospace" font-size="6.5" font-weight="800">DIN</text>` +
        `<text x="129" y="102" fill="#5A616E" font-family="monospace" font-size="6.5" font-weight="800">GND</text>` +
        `<text x="19" y="102" text-anchor="end" fill="#5A616E" font-family="monospace" font-size="6.5" font-weight="800">DOUT</text>`) +
      `<circle cx="38" cy="38" r="2.2" fill="#9AA3B2"/>` +
      `<circle cx="74" cy="74" r="34" fill="${glowCol}" opacity="${(0.3 * br).toFixed(2)}"/>` +
      `<circle cx="74" cy="74" r="29" fill="#DCE1EA" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<circle cx="74" cy="74" r="25" fill="${glowCol}" opacity="${(0.18 + 0.5 * br).toFixed(2)}"/>` +
      `<rect x="60" y="62" width="12" height="14" rx="1.5" fill="#2A2F3A" opacity=".8"/>` +
      `<rect x="78" y="66" width="5" height="5" fill="#FF453A"/><rect x="84" y="66" width="5" height="5" fill="#30D158"/><rect x="81" y="72" width="5" height="5" fill="#0A84FF"/>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'buzzer' || slug.startsWith('buzzer')) {
    // 3/4 product view (Adafruit angle shot): gloss side WALL with seam groove + top ellipse face. Sound hole
    // Ø≈3mm on Ø12 can (r13 in this scale), pin spacing 0.63×Ø (7.62mm) with long pins, circled ⊕ embossed at
    // the rim toward the + pin (active only). Passive = dark grey can w/ side notches + rim text.
    const W = 136, H = 140;
    const isPassive = /passive/.test(slug);
    const on = Boolean(st.on);
    const wallCol = isPassive ? '#3A3F45' : '#23262D';
    let s = `<ellipse cx="68" cy="128" rx="58" ry="9" fill="url(#hw-ground)"/>` +
      `<rect x="32" y="102" width="5" height="32" fill="url(#hw-metal-v)" stroke="#7B8392" stroke-width="0.5"/><rect x="99" y="102" width="5" height="28" fill="url(#hw-metal-v)" stroke="#7B8392" stroke-width="0.5"/>` +
      `<path d="M14 52 V102 Q68 120 122 102 V52 Z" fill="${wallCol}"/>` +
      `<path d="M14 58 H122" stroke="rgba(0,0,0,.5)" stroke-width="2"/>` +
      `<path d="M34 66 V104 M54 72 V110 M82 72 V110 M102 66 V104" stroke="rgba(255,255,255,.12)" stroke-width="3"/>` +
      (isPassive ? `<rect x="15" y="74" width="6" height="14" rx="2" fill="#17191E"/><rect x="115" y="74" width="6" height="14" rx="2" fill="#17191E"/>` : '') +
      `<ellipse cx="68" cy="52" rx="54" ry="17" fill="${isPassive ? '#4A5058' : '#2E333D'}" stroke="${isPassive ? '#23262D' : '#17191E'}" stroke-width="1.4"/>` +
      `<ellipse cx="68" cy="52" rx="13" ry="5" fill="#05070A"/>` +
      `<path d="M57 50 A13 5 0 0 1 80 50" fill="none" stroke="#FFFFFF" stroke-width="1" opacity=".4"/>` +
      (on ? `<ellipse cx="68" cy="52" rx="30" ry="10" fill="none" stroke="#FFD60A" stroke-width="1.8" opacity=".5"/><ellipse cx="68" cy="52" rx="46" ry="14" fill="none" stroke="#FFD60A" stroke-width="1.3" opacity=".28"/>` : '') +
      (isPassive
        ? `<text x="68" y="64" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="5.5" font-weight="700" opacity=".55">PS1240</text>`
        : `<circle cx="34" cy="66" r="5.5" fill="none" stroke="#9AA3B2" stroke-width="1.3"/><path d="M34 63.5 V68.5 M31.5 66 H36.5" stroke="#9AA3B2" stroke-width="1.3"/>`);
    return { w: W, h: H, svg: s };
  }

  if (/relay-[24]ch/.test(slug)) {
    // Multi-channel boards (batch 32 proportions, agent-verified): real 2ch ≈50×38mm (1.32) and
    // 4ch ≈76×53mm (1.43) boards, replacing the old stretched 260×150 / 380×150 (1.73 / 2.53).
    // Terminals TOP edge (NO-COM-NC per block, screw centres at blockX+10/26/42, y=22 — data pin pos
    // match exactly), Songle cubes below (2ch cubes rotated 19×15mm, 4ch 15×19mm), electronics strip
    // (SMD PC817 + SOT-23 + 152R + channel LED per channel), input header + JD-VCC jumper at SE corner
    // (uniform 2.54mm pitch, cap bridging VCC-JD-VCC). 2ch = black board, 4ch = blue.
    const nCh = /4ch/.test(slug) ? 4 : 2;
    const lay = nCh === 4
      ? { W: 336, H: 232, off: 12, pitch: 80, cubeW: 66, cubeH: 84, hdrX: 118, jdX: 286 }
      : { W: 232, H: 168, off: 16, pitch: 112, cubeW: 84, cubeH: 66, hdrX: 18, jdX: 182 };
    const { W, H, off, pitch, cubeW, cubeH, hdrX, jdX } = lay;
    const blkX = (i) => off + pitch * i;
    const isBlackBoard = nCh === 2;
    const cubeY = 46, stripY = cubeY + cubeH + 10, hdrY = H - 24;
    let s = pcbBoard(W, H, isBlackBoard ? 'hw-pcb-black' : 'hw-pcb-blue', 7);
    s += hole(14, 14, 4) + hole(W - 14, 14, 4) + hole(14, H - 14, 4) + hole(W - 14, H - 14, 4);
    for (let i = 0; i < nCh; i++) {
      const bx0 = blkX(i), cx0 = bx0 - 6;
      const onCh = st['on' + (i + 1)] != null ? st['on' + (i + 1)] : (p['energized' + (i + 1)] > 0.5 || (i === 0 && st.on));
      s += screwBlock(bx0, 8, 3, false, '#2470C8') +
        `<polygon points="${cx0},${cubeY} ${cx0 + 7},${cubeY - 7} ${cx0 + cubeW + 7},${cubeY - 7} ${cx0 + cubeW},${cubeY}" fill="#2B5FD9"/>` +
        `<polygon points="${cx0 + cubeW},${cubeY} ${cx0 + cubeW + 7},${cubeY - 7} ${cx0 + cubeW + 7},${cubeY + cubeH - 7} ${cx0 + cubeW},${cubeY + cubeH}" fill="#0E3473"/>` +
        `<rect x="${cx0}" y="${cubeY}" width="${cubeW}" height="${cubeH}" rx="5" fill="url(#hw-servo-blue)" stroke="#123A78" stroke-width="1.2"/>` +
        `<circle cx="${cx0 + cubeW - 12}" cy="${cubeY + 12}" r="3.5" fill="none" stroke="rgba(255,255,255,.4)"/><circle cx="${cx0 + cubeW - 12}" cy="${cubeY + 24}" r="3.5" fill="none" stroke="rgba(255,255,255,.4)"/>` +
        `<text x="${cx0 + cubeW / 2 - 8}" y="${cubeY + 18}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800">SONGLE®</text>` +
        `<text x="${cx0 + cubeW / 2 - 8}" y="${cubeY + 30}" text-anchor="middle" fill="#B8D4FA" font-family="monospace" font-size="${nCh === 4 ? 4.6 : 5.5}">10A 250VAC 10A 125VAC</text>` +
        `<text x="${cx0 + cubeW / 2 - 8}" y="${cubeY + 40}" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="${nCh === 4 ? 4.6 : 5.5}">10A 30VDC 10A 28VDC</text>` +
        `<text x="${cx0 + cubeW / 2 - 8}" y="${cubeY + 52}" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="6.5" font-weight="700">SRD-05VDC-SL-C</text>` +
        // Electronics strip (real boards): SMD PC817 (flat body + E/W gull leads), SOT-23 driver, 152R, channel LED
        `<rect x="${bx0 + 2}" y="${stripY + 1}" width="3" height="10" fill="url(#hw-metal-h)"/><rect x="${bx0 + 19}" y="${stripY + 1}" width="3" height="10" fill="url(#hw-metal-h)"/><rect x="${bx0 + 5}" y="${stripY}" width="16" height="12" rx="1.5" fill="#17191E"/>` +
        `<rect x="${bx0 + 26}" y="${stripY + 2}" width="11" height="8" rx="1" fill="#17191E"/><rect x="${bx0 + 27}" y="${stripY + 10}" width="2.4" height="4" fill="url(#hw-metal-h)"/><rect x="${bx0 + 31}" y="${stripY + 10}" width="2.4" height="4" fill="url(#hw-metal-h)"/><rect x="${bx0 + 34}" y="${stripY + 10}" width="2.4" height="4" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx0 + 40}" y="${stripY + 3}" width="13" height="6" rx="1" fill="#1D2027"/><text x="${bx0 + 46.5}" y="${stripY + 7.5}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="4">152</text>` +
        smdLed(bx0 + 56, stripY + 6, '#30D158', onCh, 'IN' + (i + 1));
      if (!inStudio) {
        s += `<text x="${bx0 + 10}" y="36" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="800">NO</text>` +
          `<text x="${bx0 + 26}" y="36" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="800">COM</text>` +
          `<text x="${bx0 + 42}" y="36" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="800">NC</text>`;
      }
    }
    const hdrLabels = nCh === 4 ? ['GND', 'IN1', 'IN2', 'IN3', 'IN4', 'VCC'] : ['GND', 'IN1', 'IN2', 'VCC'];
    s += hdr(hdrX, hdrY, hdrLabels.length, 14, false, 'male');
    if (!inStudio) hdrLabels.forEach((t, i) => {
      s += `<text x="${hdrX + (i + 0.5) * 14}" y="${hdrY - 4}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="800">${t}</text>`;
    });
    s += hdr(jdX, hdrY, 3, 14, false, 'male') +
      `<rect x="${jdX + 14}" y="${hdrY - 1}" width="28" height="11" rx="2" fill="#E8B923" stroke="#8C6B08"/>` +
      smdLed(hdrX + hdrLabels.length * 14 + 6, hdrY + 6, '#FF453A', st.powered != null ? st.powered : true, 'PWR') + // PWR LED follows coil power in Studio; lit in catalog illustration
      (!inStudio ? ['GND', 'VCC', 'JD-VCC'].map((t, i) => `<text x="${jdX + (i + 0.5) * 14}" y="${hdrY - 4}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="800">${t}</text>`).join('') : '');
    return { w: W, h: H, svg: s };
  }

  if (beh === 'relay' || slug === 'relay-1ch' || slug.startsWith('relay-module-')) {
    // Blue JD-VCC board, coherent variant (CU7): screw terminal LEFT edge, 3-pin header RIGHT edge (silk − + S),
    // Songle can centre with real print order, PC817 + driver strip along bottom, JD-VCC jumper with cap.
    const W = 200, H = 140;
    const coilV = (String(specVal(c, 'coil') || '5').match(/\d+/) || ['5'])[0].padStart(2, '0'); // SRD-05VDC... print format (was printing the whole "5 V, ~71 mA" spec string)
    const on = Boolean(st.on);
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(14, 14, 4) + hole(W - 34, 14, 4) + hole(14, H - 14, 4) + hole(W - 14, H - 14, 4);
    s += screwBlock(6, 38, 3, true, '#2470C8');
    if (!inStudio) ['NO', 'COM', 'NC'].forEach((t, i) => {
      const cy = 48 + i * 16;
      s += `<text x="34" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="5.5" font-weight="800" transform="rotate(90 34 ${cy})">${t}</text>`;
    });
    // Songle cube ~38%x43% of board (was oversized), print left-aligned as pad-printed: triple-bar logo + SONGLE,
    // CQC oval / △ / cRUus row with mould dimple centre + top-right corner dot, full rating lines (both 10A present)
    s += `<polygon points="62,30 70,23 146,23 138,30" fill="#2B5FD9"/>` +
      `<polygon points="138,30 146,23 146,83 138,90" fill="#0E3473"/>` +
      `<rect x="62" y="30" width="76" height="60" rx="5" fill="url(#hw-servo-blue)" stroke="#123A78" stroke-width="1.2"/>` +
      `<rect x="62" y="30" width="76" height="12" rx="5" fill="#FFFFFF" opacity=".13"/>` +
      `<rect x="68" y="38" width="12" height="2.2" fill="#FFFFFF"/><rect x="68" y="42" width="12" height="2.2" fill="#FFFFFF"/><rect x="68" y="46" width="12" height="2.2" fill="#FFFFFF"/>` +
      `<text x="84" y="47" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800" font-style="italic">SONGLE</text>` +
      `<ellipse cx="74" cy="58" rx="8" ry="4.5" fill="none" stroke="#B8D4FA" stroke-width="0.9"/><text x="74" y="60" text-anchor="middle" fill="#B8D4FA" font-family="monospace" font-size="4.5">CQC</text>` +
      `<path d="M88 54 L93 62 H83 Z" fill="none" stroke="#B8D4FA" stroke-width="0.9"/>` +
      `<text x="98" y="61" fill="#B8D4FA" font-family="sans-serif" font-size="6" font-weight="700">cRUus</text>` +
      `<circle cx="94" cy="58" r="2.4" fill="none" stroke="rgba(255,255,255,.45)"/><circle cx="132" cy="36" r="2.6" fill="none" stroke="rgba(255,255,255,.45)"/>` +
      `<text x="68" y="72" fill="#DCEBFF" font-family="monospace" font-size="5.8">10A 250VAC  10A 125VAC</text>` +
      `<text x="68" y="81" fill="#DCEBFF" font-family="monospace" font-size="5.8">10A  30VDC  10A  28VDC</text>` +
      `<text x="68" y="92" fill="#FFFFFF" font-family="monospace" font-size="7" font-weight="700">SRD-${esc(coilV)}DC-SL-C</text>`;
    // Bottom strip: SMD PC817 optocoupler (flat black + silver gull pins, unlabelled) + SOT-23 driver + 152 resistor
    s += `<rect x="32" y="116" width="4" height="12" fill="url(#hw-metal-h)"/><rect x="58" y="116" width="4" height="12" fill="url(#hw-metal-h)"/><rect x="36" y="116" width="22" height="12" rx="1.5" fill="#17191E"/>` +
      `<rect x="64" y="118" width="13" height="8" rx="1" fill="#17191E"/>`;
    s += smd(62, 120, 12, 5, '#1D2027') + `<rect x="80" y="118" width="14" height="6" rx="1" fill="#1D2027"/><text x="87" y="122.5" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="4">152</text>`;
    s += smdLed(128, 121, '#FF453A', st.powered != null ? st.powered : true, 'PWR') + smdLed(146, 121, '#30D158', on, 'IN'); // PWR LED gated on coil power in Studio
    // JD-VCC jumper header + cap bridging first two
    s += hdr(158, 114, 3, 12, false, 'male') +
      `<rect x="170" y="113" width="21" height="11" rx="2" fill="#17191E" stroke="#3E444F"/>` +
      (!inStudio ? ['GND', 'VCC', 'JD-VCC'].map((t, i) => `<text x="${164 + i * 12}" y="134" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${t}</text>`).join('') : '');
    // Right-edge input header − + S top→bottom
    s += hdr(W - 12, 32, 3, 18, true, 'male');
    if (!inStudio) ['−', '+', 'S'].forEach((t, i) => {
      s += `<text x="${W - 19}" y="${32 + (i + 0.5) * 18 + 2}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="800">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'l298n-module') {
    const W = 210, H = 180;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += hole(14, 14, 4.5) + hole(W - 14, 14, 4.5) + hole(14, H - 14, 4.5) + hole(W - 14, H - 14, 4.5);
    // Iconic ribbed black/silver aluminum heatsink with top + side faces (fins continue over the top edge)
    s += `<polygon points="54,18 62,10 164,10 156,18" fill="#3A4048"/>` +
      `<polygon points="156,18 164,10 164,68 156,76" fill="#171A20"/>` +
      `<path d="M68 12 L164 12 M68 16 L160 16" stroke="#565E6C" stroke-width="1"/>` +
      `<rect x="54" y="18" width="102" height="58" rx="3" fill="#232730" stroke="#626A78" stroke-width="1.2"/>`;
    for (let i = 0; i < 8; i++) s += `<rect x="${60 + i * 12}" y="20" width="6" height="54" rx="1" fill="#464E5D"/>`;
    // Heatsink is BLANK on real boards (no L298N print) — labels go on the terminals/header silkscreen instead
    // Left/Right blue motor output terminals + bottom-left 3-pin power terminal (+12V GND +5V)
    s += screwBlock(8, 56, 2, true, '#1B68C4') + screwBlock(W - 30, 56, 2, true, '#1B68C4');
    s += screwBlock(26, H - 30, 3, false, '#1B68C4');
    if (!inStudio) {
      s += `<text x="32" y="52" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">OUT1</text><text x="32" y="96" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">OUT2</text>` +
        `<text x="${W - 32}" y="52" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">OUT4</text><text x="${W - 32}" y="96" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">OUT3</text>` +
        `<text x="34" y="${H - 34}" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="800">+12V</text><text x="52" y="${H - 34}" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="800">GND</text><text x="72" y="${H - 34}" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="800">+5V</text>`;
    }
    // Two black 220uF electrolytics DIAGONAL (mid-left + mid-right-lower, photo audit): side wall + scored silver top
    s += [[56, 100], [152, 122]].map(([ccx, ccy]) =>
      `<path d="M${ccx - 14} ${ccy} V${ccy + 14} Q${ccx} ${ccy + 24} ${ccx + 14} ${ccy + 14} V${ccy} Z" fill="#171A21"/>` +
      `<ellipse cx="${ccx}" cy="${ccy}" rx="14" ry="5.5" fill="url(#hw-can-top)" stroke="#68707E"/>` +
      `<path d="M${ccx - 9} ${ccy} H${ccx + 9} M${ccx} ${ccy - 2.5} V${ccy + 2.5}" stroke="#69717F" stroke-width="1.1"/>`).join('');
    // 78M05 TO-252 regulator between the caps + M7 diode columns flanking the heatsink + HW-095 silk
    s += `<rect x="96" y="108" width="20" height="16" rx="2" fill="#17191E" stroke="#3A4048"/><rect x="100" y="103" width="12" height="5" fill="url(#hw-metal-h)"/>` +
      (!inStudio ? `<text x="106" y="119" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="4.6">78M05</text><text x="${W - 12}" y="${H - 16}" text-anchor="end" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="700" opacity=".8">HW-095</text>` : '') +
      [0, 1, 2, 3].map((i) => `<rect x="46" y="${86 + i * 13}" width="9" height="6" rx="1" fill="#1D2027"/><rect x="158" y="${86 + i * 13}" width="9" height="6" rx="1" fill="#1D2027"/>`).join('');
    // 6-pin logic header (ENA IN1 IN2 IN3 IN4 ENB) with jumper caps on ENA/ENB
    s += hdr(96, H - 24, 6, 13, false, 'male') +
      `<rect x="96" y="${H - 25}" width="11" height="11" rx="2" fill="#17191E"/><rect x="161" y="${H - 25}" width="11" height="11" rx="2" fill="#17191E"/>`;
    if (!inStudio) ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].forEach((t, i) => {
      s += `<text x="${96 + (i + 0.5) * 13}" y="${H - 28}" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5" font-weight="800">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tb6612fng' || /tb6612/.test(slug)) {
    // Generic red clone (photo audit): LANDSCAPE board, 7-pin male headers on BOTH LONG edges (VM row top,
    // logic row bottom), SSOP-24 centre-east, tantalum + resistors west. NO silkscreen title on the clone.
    const W = 190, H = 130;
    let s = pcbBoard(W, H, 'hw-pcb-red', 6);
    s += hdr(19, 2, 7, 22, false, 'male') + hdr(19, H - 11, 7, 22, false, 'male');
    s += icChip(104, 38, 54, 54, 'TB6612', 'FNG', 12, 'soic');
    s += smd(28, 52, 18, 10, '#C88D48') + smd(28, 76, 14, 7, '#1D2027') + smd(54, 76, 14, 7, '#1D2027') + smd(28, 96, 14, 7, '#1D2027');
    if (!inStudio) {
      const topL = ['VM', 'VCC', 'GND', 'AO1', 'AO2', 'BO2', 'BO1'], botL = ['PWMA', 'AIN2', 'AIN1', 'STBY', 'BIN1', 'BIN2', 'PWMB'];
      topL.forEach((t, i) => { s += `<text x="${30 + i * 22}" y="20" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700">${t}</text>`; });
      botL.forEach((t, i) => { s += `<text x="${30 + i * 22}" y="${H - 16}" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700">${t}</text>`; });
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pca9685') {
    // Real board 62.5x25.4mm (2.46:1): V+ screw terminal at SHORT end, ONE 6-pin male header along top long edge,
    // PCA9685 is TSSOP-28 (14/side), 16x3 black servo pin blocks along bottom (displays audit).
    const W = 220, H = 96;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(12, 12, 3.5) + hole(W - 12, 12, 3.5) + hole(12, H - 10, 3.5) + hole(W - 12, H - 10, 3.5);
    // Fitted generic board (photo audit): identical 6-pin headers on BOTH short ends (chainable), GREEN 2-pin
    // V+ screw terminal top-centre w/ screw heads, tall black bulk cap top-LEFT w/ silver scored top.
    s += screwBlock(92, 2, 2, false, '#1F8A4C');
    s += `<circle cx="26" cy="16" r="9.5" fill="#17191E" stroke="#3A4048"/><ellipse cx="26" cy="12.5" rx="6" ry="3.2" fill="url(#hw-can-top)" stroke="#69717F"/><path d="M22 12.5 H30 M26 10.5 V14.5" stroke="#5F6775" stroke-width="1"/>`;
    s += hdr(2, 18, 6, 12, true, 'male') + hdr(W - 11, 18, 6, 12, true, 'male');
    if (!inStudio) ['GND', 'VCC', 'SCL', 'SDA', 'OE', 'V+'].forEach((t, i) => {
      const cy = 18 + (i + 0.5) * 12;
      s += `<text x="14" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.4" font-weight="700" transform="rotate(90 14 ${cy})">${t}</text>` +
        `<text x="${W - 14}" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.4" font-weight="700" transform="rotate(90 ${W - 14} ${cy})">${t}</text>`;
    });
    // PCA9685PW TSSOP-28 centre with LONG AXIS VERTICAL (14 leads per long side), laser text rotated 90°,
    // flanked by black SMD resistor packs
    s += [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => { const ly = 26 + i * 3.4; return `<rect x="103" y="${ly}" width="4" height="1.8" fill="url(#hw-metal-h)"/>` + `<rect x="125" y="${ly}" width="4" height="1.8" fill="url(#hw-metal-h)"/>`; }).join('') +
      `<rect x="107" y="24" width="18" height="50" rx="1.5" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="0.9"/>` +
      `<circle cx="111" cy="28" r="1.8" fill="#24272F" stroke="#565E6C" stroke-width="0.5"/>` +
      `<text x="116" y="49" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="6.5" font-weight="700" transform="rotate(-90 116 49)">PCA9685</text>` +
      `<rect x="90" y="34" width="8" height="22" rx="1" fill="#1D2027" stroke="#363B45"/>` +
      `<rect x="134" y="34" width="8" height="22" rx="1" fill="#1D2027" stroke="#363B45"/>` +
      (!inStudio ? `<text x="116" y="86" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700">16ch · 12-bit PWM</text>` : '');
    // 6 rectangular gold address pads in white boxes, top-right (A5..A0, 1 = closed)
    for (let i = 0; i < 6; i++) s += `<rect x="${178 + i * 7}" y="5" width="5.5" height="8" fill="url(#hw-gold)" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="0.7"/>`;
    if (!inStudio) s += `<text x="199" y="21" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4">A5-A0</text>`;
    // 16x3 servo blocks: black housings, gold pins (PWM/V+/GND rows), channel numbers every 4
    for (let i = 0; i < 16; i++) {
      const px = 14 + i * 12.4;
      s += `<rect x="${px}" y="62" width="9" height="18" rx="1" fill="#17191E"/>` +
        `<rect x="${px + 3}" y="65" width="3" height="3" fill="url(#hw-gold)"/><rect x="${px + 3}" y="70.5" width="3" height="3" fill="url(#hw-gold)"/><rect x="${px + 3}" y="76" width="3" height="3" fill="url(#hw-gold)"/>` +
        (!inStudio ? `<text x="${px + 4.5}" y="92" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4">${i}</text>` : '');
    }
    return { w: W, h: H, svg: s };
  }

  if (beh === 'stepper' || slug === 'stepper-28byj48' || /nema17|28byj/.test(slug)) {
    const rot = st.rot || 0;
    if (/nema17/i.test(slug)) {
      // 3/4 cube view (photo audit): silver cast front plate (parallelogram), top face, right side face with BLACK
      // lamination band, raised boss + long bright-steel shaft toward viewer with milled flat, wires exit REAR-left.
      const W = 240, H = 190;
      const facetOff = (3.2 * Math.sin((rot * Math.PI) / 180)).toFixed(1);
      let s = `<ellipse cx="132" cy="168" rx="105" ry="13" fill="url(#hw-ground)"/>` +
        // Rear-exit wires looping away left (red/yellow coil A, green/grey coil B — never from the front)
        `<path d="M66 84 C42 96 30 120 20 148" stroke="#D9342B" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M66 98 C40 112 26 134 16 160" stroke="#E8B923" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M66 112 C44 128 34 148 28 170" stroke="#29A84C" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M66 124 C48 140 40 158 36 176" stroke="#8A93A3" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
        // Side face + lamination band, top face + band sliver, front face
        `<polygon points="164,64 192,42 192,126 164,148" fill="#9AA3B2"/>` +
        `<polygon points="164,90 192,68 192,94 164,116" fill="#23262D"/>` +
        `<path d="M166 96 L190 78 M166 104 L190 86" stroke="#454C59" stroke-width="1"/>` +
        `<polygon points="64,48 92,26 192,42 164,64" fill="#B9BEC4"/>` +
        `<polygon points="88,34 118,28 146,46 164,64 138,52 110,40" fill="#23262D" opacity=".85"/>` +
        `<polygon points="64,48 164,64 164,148 64,132" fill="url(#hw-rf-can)" stroke="#7B8392" stroke-width="1.2"/>` +
        // Corner mounting holes on front plate
        [[82, 64], [150, 76], [150, 132], [82, 120]].map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="4.5" fill="#2A2F3A" stroke="#7B8392" stroke-width="0.8"/>`).join('') +
        // Raised boss (ellipse cylinder) + groove ring
        `<ellipse cx="117" cy="98" rx="26" ry="14" fill="#B9BEC4" stroke="#7B8392"/>` +
        `<ellipse cx="117" cy="98" rx="19" ry="10" fill="none" stroke="#8A93A3" stroke-width="1.2"/>` +
        // Shaft barrel toward viewer: bright steel, milled flat facet (moves across shaft as it spins), flat-cut tip
        `<path d="M117 98 L158 112" stroke="#D7DCE4" stroke-width="9" stroke-linecap="round"/>` +
        `<g class="hw-anim-facet" transform="translate(${facetOff} ${(Number(facetOff) * 0.4).toFixed(1)})"><path d="M120 94 L158 106" stroke="#FFFFFF" stroke-width="3" opacity=".85" stroke-linecap="round"/></g>` +
        `<ellipse cx="160" cy="113" rx="4" ry="6.5" fill="#C8CFD9" stroke="#7B8392" transform="rotate(20 160 113)"/>` +
        (inStudio ? '' : `<text x="130" y="188" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">NEMA17 · 1.8°/step</text>`);
      return { w: W, h: H, svg: s };
    }
    // 28BYJ-48 + ULN2003 kit (CU37): motor left, green ULN2003 board right, 5-wire JST-XH cable between.
    // Wire order at JST (photo-verified): blue, pink, yellow, orange, red = IN1..IN4, COM (clone-dependent).
    const W = 264, H = 168;
    const phase = running ? Math.abs(Math.floor(((st.rot || 0) * 4096) / 360)) % 4 : -1;
    const wireCols = ['#2456C8', '#EE7CA6', '#EAB308', '#F97316', '#D92D20'];
    // 3/4 view (photo audit): can SIDE WALL is a major surface, gearbox disc is an ellipse on top, shaft is a
    // short VERTICAL barrel (eccentric, brass, D-flat facet), wires arc HIGH between blue block and board socket.
    let s = `<ellipse cx="68" cy="140" rx="58" ry="9" fill="url(#hw-ground)"/>` +
      `<ellipse cx="196" cy="150" rx="52" ry="8" fill="url(#hw-ground)"/>`;
    wireCols.forEach((wc, i) => {
      const y1 = 88 + i * 7;
      s += `<path d="M52 ${104 + i * 2} C80 ${18 + i * 3} 112 ${10 + i * 3} 140 ${y1}" stroke="${wc}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    });
    // Mounting ear tabs at gearbox level, left/right (near ear overlaps can wall)
    s += `<ellipse cx="16" cy="92" rx="15" ry="8" fill="#B9BEC4" stroke="#7B8392"/><circle cx="16" cy="92" r="3.5" fill="#14171D"/>` +
      `<ellipse cx="112" cy="92" rx="15" ry="8" fill="#B9BEC4" stroke="#7B8392"/><circle cx="112" cy="92" r="3.5" fill="#14171D"/>` +
      // Can side wall (light grey pressed steel, brush streaks) + gearbox top ellipse with rim crimp tabs and dimples
      `<path d="M26 78 V118 Q26 130 40 130 H96 Q110 130 110 118 V78 Z" fill="#B9BEC4" stroke="#7B8392" stroke-width="1.1"/>` +
      `<path d="M40 84 V124 M56 84 V126 M72 84 V126 M88 84 V124" stroke="#9AA3B2" stroke-width="1.4" opacity=".7"/>` +
      `<rect x="34" y="100" width="28" height="17" rx="3" fill="#1F6ED4" stroke="#134A8A"/>` +
      `<ellipse cx="68" cy="78" rx="42" ry="16" fill="#A8ADB3" stroke="#68707E" stroke-width="1.3"/>` +
      [0, 60, 120, 180, 240, 300].map((deg) => { const a = deg * Math.PI / 180; return `<rect x="${(68 + 40 * Math.cos(a)).toFixed(1)}" y="${(78 + 14.5 * Math.sin(a)).toFixed(1)}" width="5" height="3" fill="#787F8C"/>`; }).join('') +
      `<circle cx="52" cy="74" r="1.7" fill="#565E6C"/><circle cx="76" cy="72" r="1.7" fill="#565E6C"/><circle cx="64" cy="82" r="1.7" fill="#565E6C"/>` +
      // Eccentric boss + vertical brass D-shaft barrel (facet sweeps across barrel as it spins)
      `<ellipse cx="84" cy="70" rx="11" ry="5.5" fill="#787F8C" stroke="#565E6C"/>` +
      `<rect x="80" y="44" width="8" height="26" fill="url(#hw-gold)" stroke="#8A6112" stroke-width="0.7"/>` +
      `<g class="hw-anim-facet28" transform="translate(${(1.8 * Math.sin((rot * Math.PI) / 180)).toFixed(1)} 0)"><rect x="82.5" y="45" width="2.4" height="24" fill="#E8C97A" opacity=".9"/></g>` +
      `<ellipse cx="84" cy="44" rx="4" ry="2" fill="#E8C97A"/>` +
      (inStudio ? '' : `<text x="64" y="160" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="8.5">28BYJ-48</text>`);
    // ULN2003 board in table plane, tilted -9° (variant B green): DIP-16, JST-XH west (tall white socket),
    // 7-pin header east, phase LEDs along south edge, axial resistors west, yellow disc cap
    s += `<g transform="rotate(-9 194 98)">` +
      `<rect x="148" y="50" width="92" height="84" rx="6" fill="url(#hw-pcb-green)" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>` +
      `<rect x="150" y="52" width="88" height="80" rx="5" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="0.9"/>` +
      hole(156, 58, 3) + hole(232, 58, 3) + hole(156, 126, 3) + hole(232, 126, 3) +
      icChip(172, 62, 34, 62, 'ULN2003AN', '', 8, 'dip') +
      [0, 1, 2, 3].map((i) => `<rect x="154" y="${62 + i * 11}" width="15" height="5" rx="2" fill="#D7B572" stroke="#8F7434" stroke-width="0.5"/><rect x="158" y="${62 + i * 11}" width="2.4" height="5" fill="#B03A2E"/>`).join('') +
      `<circle cx="162" cy="112" r="5" fill="#E8A020" stroke="#8C5F08"/>` +
      [0, 1, 2, 3].map((i) => `<circle class="hw-phase-halo" data-i="${i}" cx="${166 + i * 15}" cy="120" r="9" fill="#FF453A" opacity="${phase === i ? '.3' : '0'}"/><circle class="hw-phase-led" data-i="${i}" cx="${166 + i * 15}" cy="120" r="5" fill="${phase === i ? '#FF453A' : '#E8EDF2'}" stroke="#9AA3B2" stroke-width="0.8"/>`).join('') +
      `<rect x="136" y="78" width="14" height="42" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/>` +
      wireCols.map((wc, i) => `<rect x="139" y="${84 + i * 8}" width="8" height="4" fill="${wc}"/>`).join('') +
      hdr(226, 56, 7, 12, true, 'male') +
      (!inStudio ? ['IN1', 'IN2', 'IN3', 'IN4', 'COM', '+5V', 'GND'].map((t, i) => { const cy = 56 + (i + 0.5) * 12; return `<text x="221" y="${cy}" text-anchor="middle" fill="#D5F5DF" font-family="sans-serif" font-size="4.5" font-weight="700" transform="rotate(90 221 ${cy})">${t}</text>`; }).join('') : '') +
      `</g>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'motor-load' || slug === 'dc-motor' || /motor|blower|solenoid/.test(slug)) {
    const W = 180, H = 128;
    const rot = st.rot || 0;
    if (/solenoid/.test(slug)) {
      // JF-0530 push solenoid (photo audit): open U-frame zinc plates, bright-blue coil tape visible in the open
      // sides, small top-plate label (JF-0530 · DC), plunger shaft with return SPRING + washer + slotted fork tip,
      // red/black wires exiting the coil rear (left) with bare tinned ends.
      let s = `<ellipse cx="90" cy="112" rx="82" ry="10" fill="url(#hw-ground)"/>` +
        `<path d="M36 46 C22 42 12 46 5 54" stroke="#D9342B" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M36 82 C22 86 12 82 5 74" stroke="#23262D" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
        `<rect x="34" y="88" width="112" height="10" rx="2" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="48" y="38" width="64" height="50" rx="3" fill="#1F6ED4"/>` +
        `<path d="M58 38 V88 M72 38 V88 M86 38 V88 M100 38 V88" stroke="#0F3C7A" stroke-width="2"/>` +
        `<rect x="34" y="28" width="112" height="12" rx="2" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
        `<rect x="112" y="40" width="7" height="48" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="34" y="38" width="7" height="50" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
        `<rect x="62" y="30" width="52" height="8" rx="1.5" fill="#F2F4F8"/>` +
        `<text x="88" y="36.5" text-anchor="middle" fill="#242933" font-family="monospace" font-size="5" font-weight="800">JF-0530 · DC</text>` +
        `<path d="M119 61 l5 -6 l5 12 l5 -12 l5 12 l5 -12 l5 6" fill="none" stroke="#8A93A3" stroke-width="1.8"/>` +
        `<rect x="119" y="58" width="55" height="6" rx="3" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
        `<rect x="146" y="54" width="4" height="14" fill="#23262D"/>` +
        `<rect x="170" y="56" width="9" height="10" rx="2" fill="url(#hw-metal-h)" stroke="#68707E"/><line x1="176.5" y1="57" x2="176.5" y2="65" stroke="#454C59" stroke-width="1.6"/>`;
      return { w: W, h: H, svg: s };
    }
    if (/coin/.test(slug)) {
      // Coin vibration motor: plain sealed disc (no ring/hub print), red(+)/blue(−) leads soldered together at ONE rim point, exiting parallel
      let s = `<ellipse cx="70" cy="64" rx="44" ry="40" fill="#C8CFD9" stroke="#7B8392" stroke-width="1.4"/>` +
        `<ellipse cx="70" cy="64" rx="44" ry="40" fill="url(#hw-sheen)"/>` +
        `<path d="M110 59 C140 51 154 49 172 47" stroke="#D9342B" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
        `<path d="M110 69 C140 77 154 79 172 81" stroke="#2B5FD9" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
      return { w: W, h: H, svg: s };
    }
    if (/blower|5015/.test(slug)) {
      // 5015 tangential BLOWER (not an axial fan): square housing, tangential outlet duct on the top-left edge,
      // closed intake face with shallow recess + round spec sticker, diagonal mounting ears, wires exit together.
      let s = `<rect x="34" y="20" width="104" height="90" rx="6" fill="#23262D" stroke="#4A515C" stroke-width="1.4"/>` +
        `<polygon points="138,28 156,20 158,36 138,42" fill="#23262D" stroke="#4A515C"/><circle cx="150" cy="29" r="3.5" fill="#0B0D12"/>` +
        `<polygon points="34,98 18,106 16,90 34,84" fill="#23262D" stroke="#4A515C"/><circle cx="24" cy="97" r="3.5" fill="#0B0D12"/>` +
        `<rect x="36" y="6" width="44" height="16" rx="2" fill="#2E333D" stroke="#454C59"/><rect x="41" y="9" width="34" height="9" rx="1.5" fill="#101216"/>` +
        `<circle cx="86" cy="66" r="31" fill="#2B2F37" stroke="#454C59" stroke-width="1.2"/>` +
        `<circle cx="86" cy="66" r="21" fill="#E8ECF2" stroke="#B8C0CC"/>` +
        `<text x="86" y="64" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="7" font-weight="800">${esc(specVal(c, 'supply') ? 'DC ' + specVal(c, 'supply') : (/12v/.test(slug) ? 'DC 12V' : 'DC 5V'))}</text>` +
        `<text x="86" y="74" text-anchor="middle" fill="#5A616E" font-family="sans-serif" font-size="4">BRUSHLESS</text>` +
        `<rect x="74" y="108" width="26" height="8" rx="2" fill="#17191E"/>` +
        `<path d="M83 116 V125" stroke="#D9342B" stroke-width="3.2" stroke-linecap="round"/><path d="M92 116 V125" stroke="#23262D" stroke-width="3.2" stroke-linecap="round"/>`;
      return { w: W, h: H, svg: s };
    }
    // Can motors: RF-370 (370-class, flat flush metal rear + copper spade lugs) vs RF-130 toy motor (cream plastic
    // endbell ~40% of length, silver lugs). REAL CANS ARE BLANK — no printed model text (photo audit).
    // Rotation cue is the shaft flat stripe offset (side view spin about horizontal axis).
    const is130 = /130/.test(slug + ' ' + name);
    const stripeDy = (Math.sin((rot * Math.PI) / 180) * 2).toFixed(1);
    let s = `<ellipse cx="90" cy="112" rx="84" ry="11" fill="url(#hw-ground)"/>` +
      `<rect x="42" y="26" width="86" height="72" rx="9" fill="url(#hw-metal-h)" stroke="#68707E" stroke-width="1.4"/>` +
      `<line x1="46" y1="26" x2="46" y2="98" stroke="#7B8392" stroke-width="1.6"/>` +
      `<rect x="40" y="34" width="6" height="7" fill="#9AA3B2"/><rect x="40" y="83" width="6" height="7" fill="#9AA3B2"/>` +
      `<line x1="116" y1="26" x2="116" y2="98" stroke="#7B8392" stroke-width="1.4"/>` +
      `<rect x="92" y="80" width="24" height="3.5" rx="1.7" fill="#3A404B"/><rect x="92" y="88" width="24" height="3.5" rx="1.7" fill="#3A404B"/>` +
      `<rect x="128" y="52" width="8" height="20" rx="2" fill="#C8CFD9" stroke="#7B8392"/>` +
      `<rect x="136" y="59" width="38" height="6" rx="2" fill="url(#hw-metal-v)" stroke="#7B8392" stroke-width="0.6"/>` +
      `<rect class="hw-anim-stripe" data-base="61" x="138" y="${(61 + Number(stripeDy)).toFixed(1)}" width="34" height="2" fill="#5F6775" opacity=".7"/>` +
      (is130
        ? `<rect x="24" y="30" width="22" height="68" rx="7" fill="#ECE7DA" stroke="#B5AE99" stroke-width="1.1"/>` +
          `<ellipse cx="24" cy="64" rx="4" ry="14" fill="#F5F1E4"/>` +
          `<rect x="10" y="38" width="15" height="5" rx="2" fill="url(#hw-metal-h)" stroke="#7B8392" stroke-width="0.6"/>` +
          `<rect x="10" y="85" width="15" height="5" rx="2" fill="url(#hw-metal-h)" stroke="#7B8392" stroke-width="0.6"/>`
        : `<rect x="26" y="28" width="16" height="72" rx="3" fill="#9AA3B2" stroke="#68707E" stroke-width="1.1"/>` +
          `<rect x="10" y="30" width="17" height="5" rx="1.5" fill="url(#hw-copper)" stroke="#7D4214" stroke-width="0.6"/><rect x="12" y="31.6" width="8" height="1.8" fill="#3A2410"/>` +
          `<rect x="10" y="89.5" width="17" height="5" rx="1.5" fill="url(#hw-copper)" stroke="#7D4214" stroke-width="0.6"/><rect x="12" y="91.1" width="8" height="1.8" fill="#3A2410"/>`);
    return { w: W, h: H, svg: s };
  }

  /* ================= 4. PASSIVE COMPONENTS & DISCRETE ICs (11,900+ variants!) ================= */
  if (slug.startsWith('connector-')) {
    const W = 200, H = 104;
    if (/usb/i.test(slug)) {
      // Per-type shell aspect + mount/orientation actually drawn (CU connector audit)
      const ty = specVal(c, 'type') || 'USB';
      const mount = specVal(c, 'mounting') || '';
      const ori = specVal(c, 'orientation') || '';
      const boxes = { 'USB-A': [54, 30, 92, 38, 'usb-a'], 'USB-B': [71, 19, 58, 53, 'usb-b'], 'USB-C': [54, 38, 92, 28, 'usb-c'], 'Micro-USB': [66, 43, 68, 18, 'micro'], 'Mini-USB': [64, 36, 72, 32, 'mini-front'] }; // front aspects: A 2.44 / B 1.09 / C 3.26 / Micro 3.73 / Mini 2.23
      const [bx, by, bw2, bh2, kind] = boxes[ty] || [54, 24, 92, 52, 'micro'];
      let inner = usb(bx, by, bw2, bh2, kind);
      if (/Panel/i.test(mount)) inner = `<rect x="${bx - 9}" y="${by - 5}" width="${bw2 + 18}" height="${bh2 + 10}" rx="3" fill="#C8CFD9" stroke="#7B8392"/>` + inner +
        `<circle cx="${bx - 4}" cy="${by + bh2 / 2}" r="3" fill="#171A21"/><circle cx="${bx + bw2 + 4}" cy="${by + bh2 / 2}" r="3" fill="#171A21"/>`;
      if (/Breakout/i.test(mount)) inner = `<rect x="30" y="${by - 6}" width="140" height="${bh2 + 26}" rx="4" fill="url(#hw-pcb-blue)" stroke="#0E3473"/>` + inner +
        [0, 1, 2, 3].map((i) => `<rect x="${62 + i * 20}" y="${by + bh2 + 8}" width="8" height="8" fill="url(#hw-gold)"/>`).join('');
      let s = (/Vertical/i.test(ori) ? `<g transform="rotate(90 100 52)">${inner}</g>` : inner) +
        `<text x="100" y="98" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${esc(ty)} · ${esc(mount)} · ${esc(ori)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/jst-xh/.test(slug)) {
      // Variants drawn distinctly: Plug (populated housing + wire stubs out the back), top-entry receptacle
      // (exposed pins facing viewer + PCB hint below), side-entry receptacle (pins entering from the side).
      const m = slug.match(/(\d+)p/);
      const np = m ? Math.min(8, Math.max(2, +m[1])) : 4;
      const variant = specVal(c, 'variant') || (p && p.variant) || '';
      const bw = 24 + np * 16;
      const x0 = (W - bw) / 2;
      let s = '';
      if (/Plug/i.test(variant)) {
        const wireCols = ['#D9342B', '#23262D', '#E8B923', '#29A84C', '#2B5FD9', '#F2F4F8', '#FF7A1A', '#9B59B6'];
        for (let i = 0; i < np; i++) s += `<path d="M${x0 + 18 + i * 16} 22 C${x0 + 18 + i * 16} 10 ${x0 + 8 + i * 13} 6 ${x0 + 2 + i * 11} 2" stroke="${wireCols[i % wireCols.length]}" stroke-width="3" fill="none"/>`;
      }
      s += `<rect x="${x0}" y="22" width="${bw}" height="52" rx="4" fill="#F2F4F8" stroke="#9AA3B2" stroke-width="1.4"/>` +
        `<rect x="${x0 + 6}" y="28" width="${bw - 12}" height="38" rx="2" fill="#DCE1EA"/>` +
        // Friction-lock ramp on top edge + pin-1 marker triangle at left end
        `<path d="M${x0 + bw / 2 - 10} 22 L${x0 + bw / 2} 15 L${x0 + bw / 2 + 10} 22 Z" fill="#F2F4F8" stroke="#9AA3B2"/>` +
        `<path d="M${x0 - 1} 30 L${x0 + 5} 34 L${x0 - 1} 38 Z" fill="none" stroke="#9AA3B2" stroke-width="1.2"/>`;
      if (/Top-entry/i.test(variant)) {
        s += `<rect x="${x0 - 8}" y="74" width="${bw + 16}" height="8" fill="url(#hw-pcb-green)"/>`;
        for (let i = 0; i < np; i++) s += `<rect x="${x0 + 18 + i * 16 - 1.5}" y="30" width="3" height="12" fill="url(#hw-metal-v)"/>`; // tin blades, short, at the back wall — never gold
      } else if (/Side-entry/i.test(variant)) {
        s += `<rect x="${x0 - 8}" y="74" width="${bw + 16}" height="8" fill="url(#hw-pcb-green)"/>`;
        for (let i = 0; i < np; i++) s += `<rect x="${x0 + 6}" y="${40 + i * 6}" width="14" height="3" fill="url(#hw-metal-v)"/>`; // blades point sideways, seen end-on
      } else {
        for (let i = 0; i < np; i++) s += `<rect x="${x0 + 18 + i * 16 - 1.5}" y="44" width="3" height="7" fill="url(#hw-metal-v)"/>`;
      }
      s += `<text x="100" y="96" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">JST-XH ${np}P · 2.50mm · ${esc(variant)}</text>`;
      return { w: W, h: H, svg: s };
    }
    // Pin headers: pitch drives BOTH axes (2.54mm->15px, 2.00mm->11.8px), pin-1 marker, female segmentation
    const m = slug.match(/header-(\d)x(\d+)/);
    const rows = m ? +m[1] : 1, cols = m ? Math.min(12, +m[2]) : 6;
    const isFem = /female/.test(slug);
    const pitchMm = (p && p.pitchMm) || (parseFloat(specVal(c, 'pitch')) || (/200mm/.test(slug) ? 2 : 2.54));
    const pitch = pitchMm === 2 ? 11.8 : 15;
    const bw = cols * pitch + 8, bh = rows * pitch + 10;
    const x0 = (W - bw) / 2, y0 = (82 - bh) / 2;
    const cell = pitchMm === 2 ? 4 : 5;
    let s = `<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="2.5" fill="#17191E" stroke="#454C59" stroke-width="1.2"/>`;
    for (let col = 1; col < cols; col++) {
      if (isFem) s += `<line x1="${(x0 + 4 + col * pitch).toFixed(1)}" y1="${y0 + 2}" x2="${(x0 + 4 + col * pitch).toFixed(1)}" y2="${y0 + bh - 2}" stroke="#2E333D" stroke-width="1"/>`;
    }
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const cx = x0 + 4 + (col + 0.5) * pitch, cy = y0 + 5 + (r + 0.5) * pitch;
      const fh = pitch * 0.72; // female socket mouth ~0.72×pitch wide, gold leaf glint deep inside
      s += isFem
        ? `<rect x="${cx - fh / 2}" y="${cy - fh / 2}" width="${fh}" height="${fh}" rx="0.8" fill="#06070A" stroke="#5A6372" stroke-width="0.8"/><rect x="${cx - 1.6}" y="${cy + fh * 0.18}" width="3.2" height="2.2" fill="url(#hw-gold)"/>`
        : `<rect x="${cx - cell * 0.42}" y="${cy - cell * 0.42}" width="${cell * 0.84}" height="${cell * 0.84}" fill="url(#hw-gold)" stroke="#75520D" stroke-width="0.5"/>`; // pin ~0.25×pitch; no pin-1 keying mark on unshrouded strips
    }
    s += `<text x="100" y="98" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${rows}×${cols} ${isFem ? 'Female' : 'Male'} Header · ${pitchMm}mm</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug.startsWith('fuse-')) {
    const W = 210, H = 104;
    const rating = specVal(c, 'rating') || '1A';
    const isBlade = /blade/i.test(slug), isSmd = /smd/i.test(slug);
    if (isBlade) {
      // ISO 8820 ATO colour code is the primary ID (was: everything unmapped rendered purple)
      const isoCol = { '1A': '#23262D', '2A': '#8A8F98', '3A': '#7A4FA3', '4A': '#E88BB0', '5A': '#E68A1E', '7.5A': '#8A5A2B', '10A': '#D9342B', '15A': '#1F6ED4', '20A': '#F2C230', '25A': '#C8CDD6', '30A': '#29A84C', '40A': '#E67E22' };
      const bCol = isoCol[String(rating).toUpperCase().replace(/\s/g, '')] || '#9B59B6';
      let s = `<path d="M74 30 L90 44 L106 32 L122 46 L136 34" fill="none" stroke="#C8CFD9" stroke-width="3"/>` +
        `<rect x="61" y="8" width="88" height="74" rx="5" fill="${bCol}" opacity=".78" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>` +
        `<rect x="61" y="8" width="88" height="10" rx="5" fill="#FFFFFF" opacity=".16"/>` +
        `<rect x="62" y="82" width="24" height="18" rx="2" fill="url(#hw-metal-v)"/><rect x="124" y="82" width="24" height="18" rx="2" fill="url(#hw-metal-v)"/>` +
        `<text x="105" y="64" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="12" font-weight="800">${esc(rating)}</text>` +
        `<text x="105" y="76" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="700" opacity=".8">32V</text>`;
      return { w: W, h: H, svg: s };
    }
    if (isSmd) {
      // 1206 chip fuse: WHITE ceramic body + silver end terminations, small black print (bare-code style)
      let s = `<rect x="49" y="22" width="112" height="56" rx="4" fill="#E8E6DF" stroke="#B8B2A0" stroke-width="1.1"/>` +
        `<rect x="49" y="22" width="20" height="56" rx="4" fill="url(#hw-metal-h)"/><rect x="141" y="22" width="20" height="56" rx="4" fill="url(#hw-metal-h)"/>` +
        `<rect x="49" y="22" width="112" height="9" fill="#FFFFFF" opacity=".5"/>` +
        `<text x="105" y="56" text-anchor="middle" fill="#242933" font-family="monospace" font-size="12" font-weight="800">${esc(rating)}</text>`;
      return { w: W, h: H, svg: s };
    }
    const isSlow = /slow/i.test(slug);
    let s = `<rect x="26" y="26" width="158" height="44" rx="6" fill="rgba(232,236,242,.18)" stroke="#9AA3B2" stroke-width="1.3"/>` +
      `<rect x="22" y="26" width="34" height="44" rx="3" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
      `<rect x="154" y="26" width="34" height="44" rx="3" fill="url(#hw-metal-h)" stroke="#68707E"/>` +
      `<line x1="52" y1="26" x2="52" y2="70" stroke="#68707E" stroke-width="1.2"/><line x1="158" y1="26" x2="158" y2="70" stroke="#68707E" stroke-width="1.2"/>` +
      `<text x="39" y="52" text-anchor="middle" fill="#2A303B" font-family="monospace" font-size="8" font-weight="800">${esc(rating)}</text>` +
      (isSlow ? `<path d="M56 48 Q68 42 80 48 T104 48 T128 48 T154 48" fill="none" stroke="#D5DBE4" stroke-width="2.2"/>`
              : `<line x1="56" y1="48" x2="154" y2="48" stroke="#D5DBE4" stroke-width="1.8"/>`) +
      `<text x="105" y="92" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">5×20mm</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug.startsWith('crystal-')) {
    const W = 180, H = 114;
    // Real cans etch BARE digits/code only ('16.000', '4.000J') — never units (CU audio audit)
    const freq = p.hz ? (p.hz >= 1e6 ? (p.hz / 1e6).toFixed(p.hz % 1000000 === 0 ? 3 : 4).replace(/0$/, '') : String(p.hz)) : (specVal(c, 'frequency') || '16.000').replace(/[^0-9.]/g, '');
    const isSmd = /smd/i.test(slug);
    if (isSmd) {
      // 5032 SMD: silver lid at true 5.0×3.2 aspect (96×62), seam step inset, freq + small lot line etched
      let s = `<rect x="42" y="26" width="96" height="62" rx="8" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="1.1"/>` +
        `<rect x="50" y="34" width="80" height="46" rx="6" fill="none" stroke="#69717F" stroke-opacity=".65" stroke-width="1"/>` +
        `<rect x="50" y="34" width="80" height="8" rx="4" fill="#FFFFFF" opacity=".35"/>` +
        `<text x="90" y="60" text-anchor="middle" fill="#2B313C" font-family="monospace" font-size="13" font-weight="700">${esc(freq)}</text>` +
        `<text x="90" y="74" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6.5" opacity=".8">${esc(specVal(c, 'lot code') || '2412')}</text>`;
      return { w: W, h: H, svg: s };
    }
    let s = `<rect x="62" y="72" width="5" height="32" fill="url(#hw-metal-v)"/><rect x="112" y="72" width="5" height="32" fill="url(#hw-metal-v)"/>` +
      `<rect x="32" y="24" width="116" height="48" rx="24" fill="url(#hw-metal-h)" stroke="#68707E" stroke-width="1.4"/>` +
      `<rect x="38" y="30" width="104" height="36" rx="18" fill="none" stroke="#69717F" stroke-opacity=".7" stroke-width="1.2"/>` +
      `<rect x="44" y="32" width="92" height="10" rx="5" fill="#FFFFFF" opacity=".3"/>` +
      `<text x="86" y="55" text-anchor="middle" fill="#2B313C" font-family="monospace" font-size="14" font-weight="800">${esc(freq)}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'resistor' || slug === 'resistor' || slug.startsWith('resistor-') || slug.startsWith('power-resistor-')) {
    const ohms = p.ohms || 220;
    const tol = p.tolPct || (/1pct|e96/.test(slug) ? 1 : 5);
    const isSmd = /0603|0805|1206|smd/i.test(pkg || slug);
    const isCeramic = /ceramic/i.test(pkg || slug);
    const fmt = L ? L.fmtOhms(ohms) : (ohms + 'Ω');
    if (isSmd) {
      // Real chip aspects: 0603/0805 ≈1.6:1, 1206 ≈2:1; silver terminations wrap the short ends ON the top face
      const W = 220, H = 96;
      const is1206 = /1206/.test(pkg || slug);
      const bw = is1206 ? 116 : 100, bh = is1206 ? 56 : 62, bx = (W - bw) / 2, by = (H - bh) / 2;
      const code = eiaSmdCode(ohms, tol === 1);
      const eW = Math.round(bw * 0.19);
      let s = `<rect x="${bx + 3}" y="${by + 4}" width="${bw}" height="${bh}" rx="6" fill="#000000" opacity=".2"/>` +
        `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6" fill="#14171D" stroke="#363C47"/>` +
        `<rect x="${bx}" y="${by}" width="${eW}" height="${bh}" rx="6" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx + bw - eW}" y="${by}" width="${eW}" height="${bh}" rx="6" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx}" y="${by}" width="${bw}" height="${Math.round(bh * 0.22)}" fill="#FFFFFF" opacity=".12"/>` +
        `<text x="${W / 2}" y="${by + bh / 2 + (code.length >= 4 ? 5 : 7)}" text-anchor="middle" fill="#F2F5FA" font-family="monospace" font-size="${code.length >= 4 ? 15 : 19}" font-weight="800" letter-spacing="1">${esc(code)}</text>` +
        (inStudio ? '' : `<text x="110" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${esc(fmt)} · ${esc(pkg || '0805 SMD')}</text>`);
      return { w: W, h: H, svg: s };
    }
    if (isCeramic) {
      // Cement/power ceramic block: plain cream chamfered block, leads from end-face centres, 2-line print
      // (power + valueJ) — no end bands, no ±% line (photo audit)
      const W = 240, H = 96;
      let s = `<line x1="16" y1="48" x2="50" y2="48" stroke="url(#hw-metal-h)" stroke-width="6" stroke-linecap="round"/>` +
        `<line x1="190" y1="48" x2="224" y2="48" stroke="url(#hw-metal-h)" stroke-width="6" stroke-linecap="round"/>` +
        `<rect x="44" y="20" width="152" height="56" rx="4" fill="#ECEAE2" stroke="#ABA698" stroke-width="1.4"/>` +
        `<rect x="44" y="20" width="152" height="10" fill="#FFFFFF" opacity=".45"/>` +
        `<text x="120" y="50" text-anchor="middle" fill="#2A2D33" font-family="monospace" font-size="13" font-weight="800">${esc(p.power || '5W')} ${esc(fmt)}J</text>` +
        `<text x="120" y="66" text-anchor="middle" fill="#5E636E" font-family="monospace" font-size="6" opacity=".75">24 15</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/metal-oxide|mox/i.test(pkg + ' ' + slug)) {
      // Metal-oxide axial: matte grey-blue cylinder with PRINTED value, no colour bands (photo audit)
      const W = 240, H = 96;
      let s = `<line x1="16" y1="48" x2="52" y2="48" stroke="url(#hw-metal-h)" stroke-width="4" stroke-linecap="round"/>` +
        `<line x1="188" y1="48" x2="224" y2="48" stroke="url(#hw-metal-h)" stroke-width="4" stroke-linecap="round"/>` +
        `<rect x="48" y="32" width="144" height="32" rx="14" fill="#7A8694" stroke="#59636F" stroke-width="1.2"/>` +
        `<rect x="48" y="32" width="144" height="9" rx="4" fill="#FFFFFF" opacity=".22"/>` +
        `<text x="120" y="53" text-anchor="middle" fill="#1C212B" font-family="monospace" font-size="12" font-weight="800">${esc(p.power || '2W')} ${esc(fmt)}</text>`;
      return { w: W, h: H, svg: s };
    }
    // Axial carbon dog-bone: bulbous shoulders narrowing to a neck at each lead exit; value bands CLUSTERED at
    // the left shoulder, tolerance band isolated at the right (photo audit); highlight under the bands.
    const W = 240, H = 96;
    const bands = L && L.resistorColorBands ? L.resistorColorBands(ohms, tol) : [];
    const bodyGrad = tol <= 1 ? 'hw-res-blue' : 'hw-res-tan';
    let s = `<line x1="16" y1="48" x2="56" y2="48" stroke="url(#hw-metal-h)" stroke-width="6.5" stroke-linecap="round"/>` +
      `<line x1="184" y1="48" x2="224" y2="48" stroke="url(#hw-metal-h)" stroke-width="6.5" stroke-linecap="round"/>` +
      `<path d="M52 40 C52 26 66 20 78 24 H162 C174 20 188 26 188 40 V56 C188 70 174 76 162 72 H78 C66 76 52 70 52 56 Z" fill="url(#${bodyGrad})" stroke="rgba(0,0,0,.38)" stroke-width="1.3"/>` +
      `<path d="M64 32 H176" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity=".3"/>`;
    if (bands && bands.length) {
      const xs = bands.length >= 5 ? [66, 82, 98, 116, 158] : [70, 88, 106, 158];
      bands.slice(0, 5).forEach((b, i) => {
        s += `<rect x="${xs[i]}" y="25" width="10" height="46" fill="${b.hex}" stroke="rgba(0,0,0,.22)" stroke-width="0.5"/>`;
      });
    }
    s +=
      `<text x="120" y="${inStudio ? 16 : 91}" text-anchor="middle" fill="${inStudio ? '#DCE4F0' : '#9DA3AD'}" font-family="monospace" font-size="${inStudio ? 12 : 10.5}" font-weight="700">${esc(fmt)}${inStudio ? '' : ` ±${tol}%`}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'capacitor' || slug === 'capacitor' || /^(ceramic|electrolytic|film|tantalum)-cap-/.test(slug)) {
    const fVal = p.farad || 1e-4;
    const fmtF = L && fVal ? L.fmtFarad(fVal) : '100 µF';
    const wv = p.wv || specVal(c, 'working voltage') || '25V';
    if (slug.startsWith('tantalum-cap-')) {
      // Molded tantalum SMD: ONE darker anode stripe (the stripe IS the polarity mark — no + glyph), terminations
      // tucked under the ends, bare 2-line code print; body aspect by case letter in pkg/slug (A 3216 … D 7343)
      const W = 200, H = 104;
      const caseM = (pkg + ' ' + slug).match(/case\s*([a-d])/i) || (pkg + ' ' + slug).match(/(3216|3528|6032|7343)/);
      const dims = caseM && /3216|case\s*a/i.test(caseM[0]) ? [118, 44] : caseM && /3528|case\s*b/i.test(caseM[0]) ? [132, 52] : caseM && /6032|case\s*c/i.test(caseM[0]) ? [150, 60] : caseM && /7343|case\s*d/i.test(caseM[0]) ? [164, 68] : [148, 52];
      const bw = dims[0], bh = dims[1], bx = (W - bw) / 2, by = (H - bh) / 2;
      const tcode = (L && fVal ? L.ceramicCode(fVal).split(' ')[0] : '106');
      let s = `<rect x="${bx - 3}" y="${by + 4}" width="8" height="${bh - 8}" fill="url(#hw-metal-v)"/>` +
        `<rect x="${bx + bw - 5}" y="${by + 4}" width="8" height="${bh - 8}" fill="url(#hw-metal-v)"/>` +
        `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="#E39B27" stroke="#99610D" stroke-width="1.3"/>` +
        `<rect x="${bx}" y="${by}" width="${Math.round(bw * 0.18)}" height="${bh}" rx="4" fill="#B5651D"/>` +
        `<text x="${bx + bw / 2 + bw * 0.06}" y="${by + bh / 2 - 2}" text-anchor="middle" fill="#3D2204" font-family="monospace" font-size="13" font-weight="800">${esc(tcode)}</text>` +
        `<text x="${bx + bw / 2 + bw * 0.06}" y="${by + bh / 2 + 15}" text-anchor="middle" fill="#59350A" font-family="monospace" font-size="9.5">${esc(wv)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/0805|1206/i.test(pkg || slug)) {
      // MLCC top-down: plain tan body, silver terminations wrap ONLY the short ends (~20%, on the top face)
      const W = 190, H = 96;
      const bw2 = 112, bh2 = 56, bx2 = (W - bw2) / 2, by2 = (H - bh2) / 2 - 6, eW2 = Math.round(bw2 * 0.2);
      let s = `<rect x="${bx2 + 3}" y="${by2 + 4}" width="${bw2}" height="${bh2}" rx="5" fill="#000000" opacity=".2"/>` +
        `<rect x="${bx2}" y="${by2}" width="${bw2}" height="${bh2}" rx="5" fill="#B07A45" stroke="#7A5323" stroke-width="1.1"/>` +
        `<rect x="${bx2}" y="${by2}" width="${eW2}" height="${bh2}" rx="5" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx2 + bw2 - eW2}" y="${by2}" width="${eW2}" height="${bh2}" rx="5" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx2 + eW2}" y="${by2 + 4}" width="${bw2 - 2 * eW2}" height="9" fill="#FFFFFF" opacity=".18"/>` +
        (inStudio ? '' : `<text x="95" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">MLCC ${esc(fmtF)} · ${esc(pkg)}</text>`);
      return { w: W, h: H, svg: s };
    }
    if (slug.startsWith('film-cap-')) {
      const W = 170, H = 136;
      let s = `<rect x="54" y="96" width="5" height="32" fill="url(#hw-metal-v)"/><rect x="111" y="96" width="5" height="32" fill="url(#hw-metal-v)"/>` +
        `<rect x="26" y="18" width="118" height="80" rx="5" fill="url(#hw-pcb-red)" stroke="#751015" stroke-width="1.3"/>` +
        `<text x="85" y="54" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="14" font-weight="800">${esc(fmtF)}</text>` +
        `<text x="85" y="74" text-anchor="middle" fill="#FFD6D6" font-family="monospace" font-size="10">${/polyester|mkt/i.test((p.dielectric || '') + ' ' + slug + ' ' + specVal(c, 'dielectric')) ? 'MKT' : 'MKP'} · ${esc(wv)}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (slug.startsWith('ceramic-cap-')) {
      // Loose disc: tan matte disc w/ two bottom lobes, LONG thin radial leads (span ≥2.5× disc Ø),
      // print = 3-digit code + tolerance letter only (no voltage on small discs; value lives in the caption)
      const W = 156, H = 148;
      const tolL = ({ 0.5: 'D', 1: 'F', 2: 'G', 5: 'J', 10: 'K', 20: 'Z' })[p.tolPct] || 'K';
      const code = ((L && fVal ? L.ceramicCode(fVal).split(' ')[0] : '104') + tolL);
      let s = `<path d="M60 84 L54 142" fill="none" stroke="url(#hw-metal-v)" stroke-width="2.6" stroke-linecap="round"/><path d="M96 84 L102 142" fill="none" stroke="url(#hw-metal-v)" stroke-width="2.6" stroke-linecap="round"/>` +
        `<circle cx="78" cy="50" r="34" fill="#C0853F" stroke="#8A5F22" stroke-width="1.4"/>` +
        `<circle cx="60" cy="76" r="10" fill="#C0853F" stroke="#8A5F22" stroke-width="1.2"/><circle cx="96" cy="76" r="10" fill="#C0853F" stroke="#8A5F22" stroke-width="1.2"/>` +
        `<ellipse cx="66" cy="36" rx="12" ry="6" fill="#FFFFFF" opacity=".25"/>` +
        `<text x="78" y="56" text-anchor="middle" fill="#2E1F08" font-family="monospace" font-size="11" font-weight="800">${esc(code)}</text>` +
        (inStudio ? '' : `<text x="78" y="82" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(fmtF)} · ${esc(wv)}</text>`);
      return { w: W, h: H, svg: s };
    }
    // SMD V-chip electrolytic (photo audit): SILVER can, black chamfered base plate wider than the can,
    // gull feet at the plate's short ends, +/− moulded on the plate corners, dark print on the sleeve.
    if (/v-chip/i.test(pkg || slug)) {
      const W2 = 170, H2 = 120;
      let s2 = `<polygon points="26,78 144,78 138,98 32,98" fill="#101216"/>` +
        `<rect x="8" y="82" width="20" height="10" fill="url(#hw-metal-v)"/><rect x="142" y="82" width="20" height="10" fill="url(#hw-metal-v)"/>` +
        `<rect x="42" y="22" width="86" height="58" rx="6" fill="url(#hw-metal-v)" stroke="#7B8392" stroke-width="1.2"/>` +
        `<rect x="52" y="24" width="10" height="54" fill="#FFFFFF" opacity=".4"/>` +
        `<rect x="112" y="24" width="12" height="54" fill="#2B2F37"/>` +
        `<text x="118" y="42" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="8" font-weight="800">−</text>` +
        `<text x="118" y="58" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="8" font-weight="800">−</text>` +
        `<ellipse cx="85" cy="22" rx="43" ry="8" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="1"/>` +
        `<path d="M85 23 L85 16 M85 23 L79 26 M85 23 L91 26" stroke="#6E7685" stroke-width="1.2"/>` +
        `<text x="36" y="95" fill="#E6ECF2" font-family="monospace" font-size="8" font-weight="800">+</text>` +
        `<text x="126" y="95" fill="#E6ECF2" font-family="monospace" font-size="8" font-weight="800">−</text>` +
        `<text x="76" y="54" text-anchor="middle" fill="#242933" font-family="monospace" font-size="11" font-weight="800">${esc(wv)} ${esc(fmtF)}</text>` +
        `<text x="76" y="68" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="8">${/85c/i.test(slug) ? '-40+85°C' : '-40+105°C'}</text>`;
      return { w: W2, h: H2, svg: s2 };
    }
    // Radial electrolytic FRONT elevation: gloss black can sized by capacitance class, rolled-rim top edge
    // (line + score ticks, not a top-down ellipse), value+voltage printed TWICE along the sleeve, thin round
    // tinned leads (anode longer), negative stripe with repeated − marks.
    const W = 148, H = 160;
    const canW = fVal >= 1e-3 ? 96 : fVal >= 1e-4 ? 84 : 68;
    const canH = fVal >= 1e-3 ? 104 : fVal >= 1e-4 ? 92 : 78;
    const cx0 = Math.round(74 - canW / 2), cy0 = 114 - canH, stripeX = cx0 + canW - 16;
    const printTxt = `${esc(fmtF)} ${esc(wv)}`;
    let s = `<rect x="55" y="114" width="2.6" height="38" fill="url(#hw-metal-v)"/><rect x="93" y="114" width="2.6" height="28" fill="url(#hw-metal-v)"/>` +
      `<rect x="${cx0}" y="${cy0}" width="${canW}" height="${canH}" rx="4" fill="#101216" stroke="#3A4048" stroke-width="1.2"/>` +
      `<rect x="${cx0 + 10}" y="${cy0 + 2}" width="13" height="${canH - 4}" fill="#FFFFFF" opacity=".16"/>` +
      `<rect x="${cx0 + canW - 14}" y="${cy0 + 2}" width="12" height="${canH - 4}" fill="#000000" opacity=".3"/>` +
      `<rect x="${cx0}" y="${cy0 + canH - 10}" width="${canW}" height="10" fill="#05070A"/>` +
      `<rect x="${stripeX}" y="${cy0 + 2}" width="14" height="${canH - 4}" fill="#D5DBE4"/>` +
      [0.22, 0.5, 0.78].map((f) => `<text x="${stripeX + 7}" y="${Math.round(cy0 + canH * f)}" text-anchor="middle" fill="#1C2029" font-family="monospace" font-size="9" font-weight="800">−</text>`).join('') +
      `<rect x="${cx0}" y="${cy0}" width="${canW}" height="7" fill="url(#hw-can-top)" stroke="#6C7482" stroke-width="0.9"/>` +
      `<path d="M74 ${cy0 + 1} L74 ${cy0 + 6} M74 ${cy0 + 1} L68 ${cy0 + 5} M74 ${cy0 + 1} L80 ${cy0 + 5}" stroke="#6E7685" stroke-width="1.1"/>` +
      `<g transform="rotate(-90 ${cx0 + 32} ${cy0 + canH * 0.3})"><text x="${cx0 + 32}" y="${cy0 + canH * 0.3 + 4}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="10.5" font-weight="700">${printTxt}</text></g>` +
      `<g transform="rotate(-90 ${cx0 + 32} ${cy0 + canH * 0.68})"><text x="${cx0 + 32}" y="${cy0 + canH * 0.68 + 4}" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="10.5" font-weight="700">${printTxt}</text></g>` +
      `<g transform="rotate(-90 ${cx0 + 32} ${cy0 + canH * 0.88})"><text x="${cx0 + 32}" y="${cy0 + canH * 0.88 + 3}" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="6.5">${/85c/i.test(slug) ? '-40+85°C' : '-40+105°C'}</text></g>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'inductor' || slug.startsWith('inductor-')) {
    const W = 210, H = 108;
    const hVal = p.henry || 1e-4;
    const eiaCode = (() => {
      const uh = hVal * 1e6;
      if (uh < 1) return 'R' + Math.round(uh * 100);
      if (uh < 10) { const v = Math.round(uh * 10); return Math.floor(v / 10) + 'R' + (v % 10); }
      const e = Math.floor(Math.log10(uh)) - 1;
      return String(Math.round(uh / Math.pow(10, e))) + e;
    })();
    const tolLetter = p.tolPct === 5 ? 'J' : p.tolPct === 20 ? 'M' : 'K';
    if (/0805|1210|smd/i.test(pkg || slug)) {
      // Chip inductor: black block with SILVER wrap-around end terminations, 3-char EIA code + tol letter (never human units)
      const bw = /1210/.test(pkg || slug) ? 132 : 112, bh = /1210/.test(pkg || slug) ? 68 : 54;
      const bx2 = (W - bw) / 2, by2 = (H - bh) / 2;
      const ewid = Math.round(bw * 0.15);
      let s = `<rect x="${bx2 + 4}" y="${by2 + 5}" width="${bw}" height="${bh}" rx="7" fill="#000000" opacity=".22"/>` +
        `<rect x="${bx2}" y="${by2}" width="${bw}" height="${bh}" rx="7" fill="#2A2F38" stroke="#454C59" stroke-width="1.1"/>` +
        `<rect x="${bx2}" y="${by2}" width="${ewid}" height="${bh}" rx="7" fill="url(#hw-metal-h)"/>` +
        `<rect x="${bx2 + bw - ewid}" y="${by2}" width="${ewid}" height="${bh}" rx="7" fill="url(#hw-metal-h)"/>` +
        `<text x="${W / 2}" y="${H / 2 + 5}" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="13" font-weight="700">${eiaCode}${tolLetter}</text>`;
      return { w: W, h: H, svg: s };
    }
    // EC24-type axial: GREEN painted hourglass drum (bulbous ends, narrow waist), colour stripes clustered
    // centre-left, very long thin leads. NO label plate / human-units print on the drum (photo audit).
    const drumPath = 'M44 48 C44 32 56 24 70 28 C84 32 88 40 96 40 H114 C122 40 126 32 140 28 C154 24 166 32 166 48 C166 64 154 72 140 68 C126 64 122 56 114 56 H96 C88 56 84 64 70 68 C56 72 44 64 44 48 Z';
    const drumBands = L && L.resistorColorBands ? L.resistorColorBands(Math.max(10, hVal * 1e6), parseFloat(specVal(c, 'tolerance') || '5') || 5).slice(0, 4) : [];
    let s = `<line x1="14" y1="48" x2="52" y2="48" stroke="url(#hw-metal-h)" stroke-width="2.6" stroke-linecap="round"/>` +
      `<line x1="158" y1="48" x2="196" y2="48" stroke="url(#hw-metal-h)" stroke-width="2.6" stroke-linecap="round"/>` +
      `<clipPath id="hw-ec24-clip"><path d="${drumPath}"/></clipPath>` +
      `<path d="${drumPath}" fill="#1E7A4C" stroke="#145A36" stroke-width="1.3"/>` +
      `<path d="M52 32 C70 26 84 34 96 34" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".3"/>` +
      `<g clip-path="url(#hw-ec24-clip)">` +
      drumBands.map((b, i) => `<rect x="${60 + i * 12}" y="20" width="7" height="56" fill="${b.hex}"/>`).join('') +
      `</g>`;
    return { w: 210, h: 96, svg: s };
  }

  if (beh === 'potentiometer' || slug === 'potentiometer' || slug.startsWith('potentiometer-')) {
    // Per-size bodies (photo audit — ONE drawing for all sizes was wrong): 16mm = round metal panel pot w/
    // knurled bezel + hex nut; 9mm RV09 = blue square body w/ silver top plate; 6mm = small black square.
    // Panel mounts get holed solder lugs; PCB mounts get long straight pins + 2 locator pins.
    const W = 152, H = 162;
    const wiper = p.wiper != null ? p.wiper : 50;
    const rot = -135 + (wiper / 100) * 270;
    const val = L && p.totalOhms ? L.fmtOhms(p.totalOhms) : (p.ohms ? L.fmtOhms(p.ohms) : '10 kΩ'); // totalOhms first: body print tracks the slider after migration
    const taper = /log/i.test(slug) ? 'A' : 'B';
    const szSrc = slug + ' ' + (specVal(c, 'size') || '');
    const is16 = /16mm/.test(szSrc), is6 = /6mm/.test(szSrc);
    const isPcb = /pcb/i.test(slug);
    const shaftGrp = (cx, cy, r) =>
      // Bare shaft end-on: circle with a MILLED FLAT (chord highlight that rotates) — no pointer line/disc
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.8"/>` +
      `<g transform="rotate(${rot.toFixed(1)} ${cx} ${cy})"><line x1="${(cx - r * 0.8).toFixed(1)}" y1="${(cy - r * 0.42).toFixed(1)}" x2="${(cx + r * 0.8).toFixed(1)}" y2="${(cy - r * 0.42).toFixed(1)}" stroke="#F4F6F9" stroke-width="2.2" opacity=".9"/></g>` +
      `<circle cx="${cx}" cy="${cy}" r="${Math.max(1.6, r * 0.22)}" fill="#565E6C"/>`;
    const thumbwheel = (cx, cy, r) =>
      // 9mm RV09 thumbwheel: knurled adjuster disc with screwdriver SLOT + moulded rim arrow (rotates with wiper)
      Array.from({ length: 18 }, (_, i) => { const a = i * 20 * Math.PI / 180; return `<line x1="${(cx + (r - 2) * Math.cos(a)).toFixed(1)}" y1="${(cy + (r - 2) * Math.sin(a)).toFixed(1)}" x2="${(cx + r * Math.cos(a)).toFixed(1)}" y2="${(cy + r * Math.sin(a)).toFixed(1)}" stroke="#39548A" stroke-width="1.6"/>`; }).join('') +
      `<circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="#1F5CB8" stroke="#113875"/>` +
      `<g transform="rotate(${rot.toFixed(1)} ${cx} ${cy})"><line x1="${cx - r * 0.55}" y1="${cy}" x2="${cx + r * 0.55}" y2="${cy}" stroke="#0B0D12" stroke-width="3" stroke-linecap="round"/><polygon points="${cx + r * 0.62},${cy - 3.5} ${cx + r * 0.62},${cy + 3.5} ${cx + r * 0.95},${cy}" fill="#E6ECF2"/></g>`;
    const termY = isPcb ? 106 : 110, termH = isPcb ? 46 : 36;
    let terms = [44, 72, 100].map((tx) =>
      `<rect x="${tx}" y="${termY}" width="7" height="${termH}" rx="1.5" fill="url(#hw-metal-v)" stroke="#68707E"/>` +
      (isPcb ? '' : `<circle cx="${tx + 3.5}" cy="${termY + termH - 7}" r="2.2" fill="#39404A"/>`)).join('') +
      (isPcb ? `<rect x="32" y="${termY - 4}" width="5" height="18" fill="url(#hw-metal-v)"/><rect x="115" y="${termY - 4}" width="5" height="18" fill="url(#hw-metal-v)"/>` : '');
    let s = terms;
    if (is16) {
      const hex = Array.from({ length: 6 }, (_, i) => { const a = (i * 60 + 30) * Math.PI / 180; return `${(76 + 21 * Math.cos(a)).toFixed(1)},${(62 + 21 * Math.sin(a)).toFixed(1)}`; }).join(' ');
      s += `<circle cx="76" cy="62" r="49" fill="url(#hw-metal-v)" stroke="#7B8392" stroke-width="1.3"/>` +
        `<circle cx="76" cy="62" r="37" fill="#B9BEC4" stroke="#8A93A3"/>` +
        `<polygon points="${hex}" fill="url(#hw-metal-h)" stroke="#6E7785"/>` +
        `<circle cx="76" cy="62" r="15" fill="none" stroke="#8A93A3" stroke-width="1.2"/>` +
        shaftGrp(76, 62, 11) +
        `<text x="76" y="100" text-anchor="middle" fill="#565E6C" font-family="monospace" font-size="8" font-weight="800">${taper}${esc(val.replace(/\s+/g, ''))}</text>`;
    } else if (is6) {
      // 6mm mini: black square body, WHITE plastic adjuster disc with slot, code printed below it
      s += `<rect x="42" y="26" width="68" height="84" rx="7" fill="#23262D" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="48" y="32" width="56" height="72" rx="5" fill="#2A2F38"/>` +
        `<circle cx="76" cy="58" r="17" fill="#E8ECF2" stroke="#9AA3B2"/>` +
        `<g transform="rotate(${rot.toFixed(1)} 76 58)"><line x1="66" y1="58" x2="86" y2="58" stroke="#39404A" stroke-width="3" stroke-linecap="round"/></g>` +
        `<text x="76" y="94" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="7.5" font-weight="700">${taper}${esc(val.replace(/\s+/g, ''))}</text>`;
    } else {
      // 9mm RV09 (and the generic core pot): blue square body, thumbwheel adjuster on top, code on the side strip
      s += (isPcb ? '' : `<rect x="24" y="52" width="14" height="16" rx="2" fill="url(#hw-metal-v)"/><rect x="114" y="52" width="14" height="16" rx="2" fill="url(#hw-metal-v)"/>`) +
        `<rect x="36" y="20" width="80" height="90" rx="8" fill="#1F5CB8" stroke="#113875" stroke-width="1.4"/>` +
        `<rect x="36" y="20" width="80" height="14" rx="7" fill="#FFFFFF" opacity=".14"/>` +
        thumbwheel(76, 56, 19) +
        `<rect x="36" y="92" width="80" height="18" rx="4" fill="#174285"/>` +
        `<text x="76" y="104" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="7.5" font-weight="800">${taper}${esc(val.replace(/\s+/g, ''))}</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pushbutton' || slug.startsWith('switch-')) {
    const W = 156, H = 136;
    const capName = (specVal(c, 'cap color') || 'black').toLowerCase();
    const capCol = CAP_COLOR_HEX[capName] || '#23262D';
    if (/dip-4|dip-8/.test(slug)) {
      // Real ratio ~3:1 (19.6x6.35mm 8-way): short wide slots (pitch 0.4x width), white paddles travel short transverse slots toward ON edge, terminal hints along bottom edge.
      const nSw = /dip-8/.test(slug) ? 8 : 4;
      const bw = 16 + nSw * 12;
      const x0 = (W - bw) / 2, by = 44, bh = 36;
      const dipCol = /black/i.test(capName) ? '#23262D' : /red/i.test(capName) ? '#B02A24' : '#B02A24';
      let s = `<rect x="${x0}" y="${by}" width="${bw}" height="${bh}" rx="4" fill="${dipCol}" stroke="rgba(0,0,0,.4)" stroke-width="1.3"/>`;
      for (let i = 0; i < nSw; i++) {
        const sx = x0 + 9 + i * 12;
        s += `<rect x="${sx}" y="${by + 9}" width="7" height="18" rx="1.5" fill="#171A21"/>` +
          `<rect x="${sx + 0.5}" y="${by + 20}" width="6" height="7" rx="1" fill="#F2F5FA"/>` +
          `<rect x="${sx + 1}" y="${by + bh}" width="5" height="5" fill="url(#hw-metal-v)"/><rect x="${sx + 1}" y="${by - 5}" width="5" height="5" fill="url(#hw-metal-v)"/>` +
          `<text x="${sx + 10}" y="${by + 15}" fill="#FFFFFF" font-family="monospace" font-size="5.5">${i + 1}</text>`;
      }
      s += `<text x="${x0 + 8}" y="${by + 8}" fill="#FFFFFF" font-family="monospace" font-size="6.5" font-weight="800">ON ↑</text>`;
      return { w: W, h: H, svg: s };
    }
    if (/toggle/.test(slug)) {
      // MTS mini bat toggle FRONT: thin washer ring + prominent hex nut on the threaded bushing, TAPERED bat
      // (wide at pivot, flat rounded tip, no ball), body hidden behind the panel. Terminals by type (SPST 2, DPDT 6).
      const isDpdt = /dpdt/.test(slug);
      const hexPts = Array.from({ length: 6 }, (_, i) => { const a = (i * 60 + 30) * Math.PI / 180; return `${(78 + 18 * Math.cos(a)).toFixed(1)},${(50 + 18 * Math.sin(a)).toFixed(1)}`; }).join(' ');
      let s = `<circle cx="78" cy="50" r="27" fill="none" stroke="#9AA3B2" stroke-width="2.4"/>` +
        `<polygon points="${hexPts}" fill="url(#hw-metal-h)" stroke="#6E7785"/>` +
        `<circle cx="78" cy="50" r="9" fill="#565E6C" stroke="#3A4048"/>` +
        `<polygon points="72,57 86,39 101,23 106,27 93,45 83,59" fill="#B9BEC4" stroke="#7B8392" stroke-width="0.8"/>`;
      if (isDpdt) {
        [52, 72, 92].forEach((lx) => { s += `<rect x="${lx}" y="104" width="8" height="16" fill="url(#hw-metal-v)"/><rect x="${lx}" y="124" width="8" height="16" fill="url(#hw-metal-v)"/>`; });
      } else {
        s += `<rect x="68" y="104" width="8" height="26" fill="url(#hw-metal-v)"/><rect x="84" y="104" width="8" height="26" fill="url(#hw-metal-v)"/>`;
      }
      return { w: W, h: 150, svg: s };
    }
    if (/rotary/.test(slug)) {
      // Panel rotary selector REUSES the toggle front (audit): washer + hex nut on the threaded bushing, shaft
      // with milled flat + index tick — no invented knurled ring or fanned blades; PCB type keeps a straight
      // pin row behind the body. Phenolic colour shows only as the thin disc behind the washer (black/red).
      const discCol = /blue/i.test(slug) ? '#1F6ED4' : /green/i.test(slug) ? '#1B8A4C' : /yellow/i.test(slug) ? '#C9930A' : /white/i.test(slug) ? '#E8ECF2' : /red/i.test(slug) ? '#8F2B20' : '#23262D';
      const isPcbR = /pcb/i.test(slug);
      const hexPts = Array.from({ length: 6 }, (_, i) => { const a = (i * 60 + 30) * Math.PI / 180; return `${(78 + 18 * Math.cos(a)).toFixed(1)},${(58 + 18 * Math.sin(a)).toFixed(1)}`; }).join(' ');
      let s = `<circle cx="78" cy="58" r="34" fill="${discCol}"/>` +
        `<circle cx="78" cy="58" r="27" fill="none" stroke="#9AA3B2" stroke-width="2.4"/>` +
        `<polygon points="${hexPts}" fill="url(#hw-metal-h)" stroke="#6E7785"/>` +
        `<circle cx="78" cy="58" r="11" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.8"/>` +
        `<path d="M70 56 A8 8 0 0 1 86 56 Z" fill="#F4F6F9" opacity=".9"/>` +
        `<path d="M78 28 V36" stroke="#E6ECF2" stroke-width="2.4" stroke-linecap="round"/>`;
      if (isPcbR) {
        s += [52, 72, 92].map((lx) => `<rect x="${lx}" y="98" width="6" height="28" fill="url(#hw-metal-v)"/>`).join(''); // 3 pins matching data (COM/1/2)
      } else {
        s += [52, 72, 92].map((lx) => `<rect x="${lx}" y="98" width="6" height="24" fill="url(#hw-metal-v)"/>`).join(''); // panel solder lugs (were drawn missing entirely)
      }
      return { w: W, h: H, svg: s };
    }
    if (/slide/.test(slug)) {
      // Folded metal shell wrapping the body (fold lines at edges), slot barely wider than the small black knob,
      // 3 terminals in a line along one long side at tight pitch (SS-12D00 class).
      let s = `<rect x="28" y="34" width="100" height="44" rx="4" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.3"/>` +
        `<rect x="28" y="70" width="100" height="13" rx="3" fill="${capCol}"/>` +
        `<line x1="28" y1="42" x2="128" y2="42" stroke="#7B8392" stroke-width="1.2"/><line x1="28" y1="70" x2="128" y2="70" stroke="#7B8392" stroke-width="1.2"/>` +
        `<rect x="52" y="50" width="52" height="12" rx="2" fill="#171A21"/>` +
        `<ellipse cx="63" cy="62" rx="12" ry="3" fill="#000000" opacity=".35"/>` +
        `<rect x="55" y="44" width="17" height="20" rx="2.5" fill="${capCol}" stroke="#7A8291"/><rect x="57" y="46" width="13" height="5" rx="1.5" fill="#FFFFFF" opacity=".35"/>` +
        `<rect x="66" y="83" width="6" height="20" fill="url(#hw-gold)"/><rect x="79" y="83" width="6" height="20" fill="url(#hw-gold)"/><rect x="92" y="83" width="6" height="20" fill="url(#hw-gold)"/>`;
      return { w: W, h: H, svg: s };
    }
    let s = // TH tactile: short legs inset at corners (SMT gull-wings only for smd slugs)
      (/smd/i.test(slug)
        ? `<rect x="18" y="36" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/><rect x="18" y="86" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/><rect x="118" y="36" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/><rect x="118" y="86" width="20" height="8" rx="1.5" fill="url(#hw-metal-h)"/>`
        : `<rect x="29" y="36" width="10" height="7" rx="1.5" fill="url(#hw-metal-h)"/><rect x="29" y="86" width="10" height="7" rx="1.5" fill="url(#hw-metal-h)"/><rect x="117" y="36" width="10" height="7" rx="1.5" fill="url(#hw-metal-h)"/><rect x="117" y="86" width="10" height="7" rx="1.5" fill="url(#hw-metal-h)"/>`) +
      `<rect x="34" y="20" width="88" height="88" rx="8" fill="#17191E" stroke="#3A4048" stroke-width="1.3"/>` +
      `<rect x="40" y="26" width="76" height="76" rx="6" fill="url(#hw-metal-h)" stroke="#5E6674" stroke-width="1"/>` +
      `<circle cx="47" cy="33" r="2.5" fill="#23262E"/><circle cx="109" cy="33" r="2.5" fill="#23262E"/>` +
      `<circle cx="47" cy="95" r="2.5" fill="#23262E"/><circle cx="109" cy="95" r="2.5" fill="#23262E"/>` +
      `<circle cx="78" cy="64" r="24" fill="${capCol}" stroke="rgba(0,0,0,.45)" stroke-width="1.5"/>` +
      `<circle cx="78" cy="64" r="18" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>`;
    return { w: W, h: H, svg: s };
  }

  if (/bridge|rb400/.test(slug)) {
    // RB400VAM bridge rectifier: black square epoxy block, 4 bent flat leads underneath, ~ + − ~ silk on top
    const W = 220, H = 120;
    let s = `<ellipse cx="110" cy="104" rx="82" ry="9" fill="url(#hw-ground)"/>` +
      [56, 86, 116, 146].map((lx) => `<rect x="${lx}" y="72" width="8" height="30" fill="url(#hw-metal-v)"/>`).join('') +
      `<rect x="40" y="24" width="140" height="52" rx="6" fill="#1D2027" stroke="#363C47" stroke-width="1.3"/>` +
      `<rect x="48" y="30" width="124" height="10" fill="#FFFFFF" opacity=".07"/>` +
      `<text x="110" y="58" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="11" font-weight="800">RB400VAM</text>` +
      (!inStudio ? `<text x="60" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="10" font-weight="800">~</text><text x="90" y="90" text-anchor="middle" fill="#FF9F0A" font-family="monospace" font-size="10" font-weight="800">+</text><text x="120" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="10" font-weight="800">−</text><text x="150" y="90" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="10" font-weight="800">~</text>` : '');
    return { w: W, h: H, svg: s };
  }
  if (slug === 'diode-1n4148' || slug.startsWith('diode-') || slug.startsWith('zener-diode-')) {
    const W = 220, H = 96;
    const isZener = /zener/.test(slug);
    const isGlass = /1n4148|do-35|bzx55/i.test(slug + pkg) || (isZener && /do-41/.test(slug + pkg)); // DO-15 = black epoxy body; glass only DO-35/DO-41
    const isSmd = /sma|sod-123/i.test(pkg || slug);
    let code = (specVal(c, 'type') || specVal(c, 'zener') || '1N4148').slice(0, 10);
    if (isZener) { // real zener marking is a compact code like C5V1, not '5.1 V'
      const vv = String(specVal(c, 'zener voltage') || specVal(c, 'voltage') || code).replace(/[^0-9.]/g, '');
      code = vv ? ('C' + (vv.includes('.') ? vv.replace('.', 'V') : vv + 'V')) : code;
    }
    if (isSmd) {
      // SOD-123/SMA: flat black body, short silver GULL leads at the short ends, cathode band across the top
      // face at the cathode end; marking is a 2-char laser code (omitted here — caption identifies the part)
      let s = `<path d="M54 42 H34 V56 M166 42 H186 V56" fill="none" stroke="url(#hw-metal-v)" stroke-width="7"/>` +
        `<rect x="54" y="21" width="112" height="54" rx="4" fill="#1D2027" stroke="#363C47" stroke-width="1.1"/>` +
        `<rect x="148" y="21" width="12" height="54" fill="#C8CFD9"/>` +
        `<rect x="54" y="21" width="112" height="10" fill="#FFFFFF" opacity=".1"/>` +
        (inStudio ? '' : `<text x="110" y="92" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9.5">${esc(code)}</text>`);
      return { w: W, h: H, svg: s };
    }
    if (isGlass) {
      // DO-35 glass (1N4148/zener): slim capsule ~3.7×Ø with LONG thin leads, black cathode ring ~15% from the
      // cathode end, faint internal die + bond wire visible through the glass (photo audit)
      let s = `<line x1="14" y1="48" x2="86" y2="48" stroke="url(#hw-metal-h)" stroke-width="2.5" stroke-linecap="round"/>` +
        `<line x1="134" y1="48" x2="206" y2="48" stroke="url(#hw-metal-h)" stroke-width="2.5" stroke-linecap="round"/>` +
        `<rect x="84" y="35" width="52" height="26" rx="13" fill="#D98A4A" opacity=".85" stroke="#9C4312" stroke-width="1.1"/>` +
        `<rect x="102" y="43" width="14" height="10" rx="2" fill="#8A4A2B" opacity=".55"/>` +
        `<path d="M102 48 L92 48 M116 48 L128 48" stroke="#B98A5A" stroke-width="1.4"/>` +
        `<rect x="124" y="35" width="5" height="26" fill="#17191E"/>` +
        `<path d="M90 41 H128" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>` +
        (inStudio ? '' : `<text x="110" y="88" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">A (+) ──▷|── K (−) · ${esc(code)}</text>`);
      return { w: W, h: H, svg: s };
    }
    // DO-41 black plastic (1N400x/UF): silver cathode band as a full-width rect inside the right end, thinner leads
    let s = `<line x1="14" y1="48" x2="64" y2="48" stroke="url(#hw-metal-h)" stroke-width="3.5" stroke-linecap="round"/>` +
      `<line x1="156" y1="48" x2="206" y2="48" stroke="url(#hw-metal-h)" stroke-width="3.5" stroke-linecap="round"/>` +
      `<rect x="62" y="26" width="96" height="44" rx="8" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="1.3"/>` +
      `<rect x="140" y="26" width="16" height="44" fill="#C8CFD9"/>` +
      `<text x="98" y="53" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="11" font-weight="700">${esc(code)}</text>` +
      (inStudio ? '' : `<text x="110" y="88" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">A (+) ──▷|── K (−) · ${esc(code)}</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ds18b20-waterproof' || /sensor-module-ds18b20/.test(slug)) {
    // Adafruit-style probe (photo audit): slender Ø6x30 stainless tube (flat tip), TWO-STEP black gland ~35mm,
    // coiled-look cable arc, stripped wire ends with bare copper: red=VDD, YELLOW=DQ, black=GND (colour<->label bug fixed).
    const W = 220, H = 110;
    let s = `<ellipse cx="70" cy="72" rx="52" ry="7" fill="url(#hw-ground)"/>` +
      `<path d="M130 51 C158 51 172 34 198 30" stroke="#17191E" stroke-width="4.5" fill="none" stroke-linecap="round"/>` +
      `<rect x="10" y="43" width="86" height="15" rx="7.5" fill="url(#hw-metal-h)" stroke="#7B8392" stroke-width="1.1"/>` +
      `<line x1="14" y1="44" x2="14" y2="57" stroke="#8A93A3" stroke-width="1.6"/>` +
      `<rect x="96" y="40" width="18" height="21" rx="3" fill="#17191E" stroke="#3A4048"/>` +
      `<rect x="114" y="43" width="16" height="15" rx="3" fill="#23262D" stroke="#3A4048"/>` +
      `<path d="M198 26 L212 14" stroke="#D9342B" stroke-width="3.2" stroke-linecap="round"/><path d="M200 30 H216" stroke="#E8B923" stroke-width="3.2" stroke-linecap="round"/><path d="M198 34 L212 46" stroke="#23262D" stroke-width="3.2" stroke-linecap="round"/>` +
      `<path d="M212 14 L218 10 M216 30 H219 M212 46 L218 50" stroke="#B87333" stroke-width="1.8" stroke-linecap="round"/>` +
      (!inStudio ? `<text x="196" y="13" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">VDD</text><text x="198" y="27" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">DQ</text><text x="196" y="56" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">GND</text>` : '');
    return { w: W, h: H, svg: s };
  }

  if (/sensor-module-hall-a3144-module/.test(slug)) {
    // KY-024 Hall module (photo audit): blue landscape board, A3144 TO-92S upright at the LEFT short end,
    // LM393 SOIC centre, blue 3296 trimpot top-right, red PWR + green DO LEDs mid-right, 4-pin header
    // along the BOTTOM long edge (VCC GND DO AO — matches the generator pin override).
    const W = 190, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(12, 55, 3.5) + hole(W - 12, 55, 3.5);
    // TO-92S sensor standing at the left end: dark slab + 3 legs + faint laser etch
    s += `<rect x="22" y="28" width="24" height="36" rx="4" fill="#1D2027" stroke="#3A4048"/>` +
      `<text x="34" y="50" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="7" font-weight="700" opacity=".7">44E</text>` +
      `<rect x="26" y="64" width="3.5" height="14" fill="url(#hw-metal-v)"/><rect x="33" y="64" width="3.5" height="14" fill="url(#hw-metal-v)"/><rect x="40" y="64" width="3.5" height="14" fill="url(#hw-metal-v)"/>` +
      icChip(78, 36, 34, 26, 'LM393', '', 4, 'soic') +
      `<rect x="138" y="14" width="26" height="26" rx="3" fill="#1F6ED4" stroke="#0E3B7A"/><circle cx="151" cy="27" r="8" fill="url(#hw-can-top)"/><path d="M146 27 H156 M151 22 V32" stroke="#5E430C" stroke-width="1.4"/>` +
      smdLed(136, 54, '#FF453A', true, 'PWR') + smdLed(158, 54, '#30D158', running, 'DO');
    if (!inStudio) ['VCC', 'GND', 'DO', 'AO'].forEach((t, i) => {
      s += `<text x="${50 + i * 34}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${t}</text>`;
    });
    s += `<text x="34" y="22" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800">A3144</text>`;
    s += hdr(33, H - 14, 4, 34, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-l298') {
    // Multiwatt-15: vertical bent-metal tab body, 15 staggered leads in a row along the bottom edge, tab = pin 8 GND.
    const W = 220, H = 150;
    let s = `<rect x="14" y="14" width="192" height="30" rx="5" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.2"/>` +
      `<rect x="26" y="44" width="168" height="62" rx="4" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      Array.from({ length: 15 }, (_, i) => 18 + i * 13.5).map((lx, idx) => `<rect x="${lx - 2.5}" y="106" width="5" height="${idx === 7 ? 36 : 28}" rx="1" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="0.5"/>`).join('') +
      `<circle cx="36" cy="56" r="3" fill="#0B0D12"/>` +
      (inStudio ? '' : `<text x="110" y="82" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="11" font-weight="700">L298</text><text x="110" y="146" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">SenseA Out1 Out2 VS In1 ENA In2 GND VSS In3 ENB In4 Out3 Out4 SenseB</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-ov2640') {
    // OV2640 bare module: small PCB, square lens housing upper-centre, 24-contact FPC socket along bottom edge.
    const W = 200, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-green', 6);
    s += `<rect x="62" y="18" width="76" height="52" rx="4" fill="#17191E" stroke="#3A4048"/>` +
      `<circle cx="100" cy="44" r="19" fill="#232833" stroke="#4A5262"/><circle cx="100" cy="44" r="11" fill="#0B0D12"/><circle cx="96" cy="40" r="3.5" fill="#5B8DD9" opacity=".8"/>` +
      icChip(152, 24, 30, 20, '2640', '', 3, 'qfn') +
      `<rect x="10" y="84" width="180" height="14" rx="2" fill="#E8ECF2" stroke="#9AA3B2"/>` +
      Array.from({ length: 24 }, (_, i) => 12 + i * 8).map((lx) => `<rect x="${lx}" y="87" width="4" height="8" fill="#C9A86A"/>`).join('');
    if (!inStudio) s += `<text x="100" y="80" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="700">OV2640 · 24P FPC</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-mlx90615') {
    // Bare TO-46 can: smaller metal can, lens window, 4 inline leads below (SDA/PWM VDD SCL VSS).
    const W = 124, H = 110;
    let s = [26, 50, 74, 98].map((px) => `<rect x="${px - 3}" y="62" width="6" height="38" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
      `<rect x="38" y="14" width="48" height="50" rx="10" fill="url(#hw-metal-v)" stroke="#626A78"/>` +
      `<circle cx="62" cy="39" r="11" fill="#14161B" stroke="#4A505C"/><circle cx="62" cy="39" r="5.5" fill="#232833"/>` +
      (inStudio ? '' : `<text x="62" y="84" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="700">MLX90615</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-mlx90614' || slug === 'ic-mlx90621' || slug === 'ic-mlx90640') {
    // Bare TO-39 can: round metal can, top tab, lens window centre, 4 leads (SCL/SDA west, VDD/VSS east).
    const W = 120, H = 100;
    let s = `<rect x="22" y="27" width="12" height="6" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/><rect x="22" y="59" width="12" height="6" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/><rect x="86" y="27" width="12" height="6" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/><rect x="86" y="59" width="12" height="6" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/>` +
      `<rect x="34" y="20" width="52" height="52" rx="26" fill="url(#hw-metal-v)" stroke="#626A78"/>` +
      `<rect x="52" y="8" width="16" height="14" rx="3" fill="url(#hw-metal-v)" stroke="#626A78"/>` +
      `<circle cx="60" cy="46" r="13" fill="#14161B" stroke="#4A505C"/><circle cx="60" cy="46" r="7" fill="#232833"/>` +
      (inStudio ? '' : `<text x="60" y="86" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="700">${slug === 'ic-mlx90621' ? 'MLX90621' : slug === 'ic-mlx90640' ? 'MLX90640' : 'MLX90614'}</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-sht41') {
    // SHT41 DFN-4 bare: tiny open-cavity slab, 2 leads/side (SDA/SCL west, VDD/VSS east), die pad unconnected.
    const W = 120, H = 90;
    let s = [32, 58].map((cy) => `<rect x="28" y="${cy - 3}" width="12" height="6" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/><rect x="80" y="${cy - 3}" width="12" height="6" fill="url(#hw-metal-v)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
      `<rect x="40" y="22" width="40" height="46" rx="4" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      `<circle cx="48" cy="30" r="2.4" fill="#0B0D12"/>` +
      (inStudio ? '' : `<text x="60" y="50" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="7" font-weight="700">SHT41</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-xc6206' || slug === 'ic-ref3025') {
    // SOT-23-3: small slab, 1 top-west lead (VSS), 2 bottom leads (VOUT west, VIN east), pin-1 dot.
    const W = 120, H = 100;
    let s = `<rect x="28" y="25" width="12" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/><rect x="28" y="69" width="12" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/><rect x="80" y="69" width="12" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/>` +
      `<rect x="40" y="24" width="40" height="52" rx="4" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      `<circle cx="48" cy="32" r="2.4" fill="#0B0D12"/>` +
      (inStudio ? '' : `<text x="60" y="54" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="7" font-weight="700">${slug === 'ic-ref3025' ? 'REF3025' : 'XC6206'}</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-me6211' || slug === 'ic-mic5205' || slug === 'ic-sy8089') {
    // SOT-23-5 (C/H series): small slab, 3 gull leads west (VIN VSS CE), 2 east (VOUT top, NC bottom), pin-1 dot NW.
    const W = 120, H = 100;
    let s = [30, 50, 70].map((cy) => `<rect x="28" y="${cy - 3}" width="12" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/><rect x="80" y="${cy - 3}" width="12" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
      `<rect x="40" y="24" width="40" height="52" rx="4" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      `<circle cx="48" cy="32" r="2.4" fill="#0B0D12"/>` +
      (inStudio ? '' : `<text x="60" y="54" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="7" font-weight="700">${slug === 'ic-mic5205' ? 'MIC5205' : slug === 'ic-sy8089' ? 'SY8089' : 'ME6211'}</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'lm7805' || slug === 'ds18b20' || slug === 'transistor-2n2222' || slug === 'tl431' || slug === 'a3144-hall' || /hall-a3144/.test(slug) || slug.startsWith('transistor-') || slug === 'tip120' || slug === 'ic-78l05' || slug === 's8050') {
    const isTo220 = slug === 'lm7805' || /to-220/i.test(pkg || slug);
    const isSot23 = /sot-23/i.test(String(pkg || '').split('/')[0]) || (/sot-23/i.test(slug) && !/to-92/i.test(String(pkg || '').split('/')[0]));
    const lbl = slug === 'lm7805' ? 'L7805CV' : slug === 'ds18b20' ? 'DS18B20' : slug === 'tl431' ? 'TL431' : (slug === 'a3144-hall' || /hall/.test(slug)) ? 'A3144' : (specVal(c, 'device') || '2N2222');
    if (isSot23) {
      // Real SOT-23: short gull leads with bent feet, pin-1 dot, tiny 1-3 char laser code (never the full number in bold)
      const W = 156, H = 122;
      const mark = specVal(c, 'marking') || specVal(c, 'code') || '';
      let s = `<path d="M68 36 V18 H88 V36" fill="none" stroke="url(#hw-metal-v)" stroke-width="7"/>` +
        `<path d="M38 82 V102 H58 V82 M98 82 V102 H118 V82" fill="none" stroke="url(#hw-metal-v)" stroke-width="7"/>` +
        `<rect x="28" y="36" width="100" height="48" rx="5" fill="url(#hw-ic)" stroke="#4D5462" stroke-width="1.3"/>` +
        `<circle cx="38" cy="46" r="2.6" fill="#0B0D12"/>` +
        (mark ? `<text x="84" y="66" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="10" font-weight="700" opacity=".75">${esc(mark)}</text>` : '') +
        (!inStudio && !mark ? `<text x="78" y="112" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(lbl)}</text>` : '');
      return { w: W, h: H, svg: s };
    }
    if (isTo220) {
      // Device-correct etch + leg labels (was hard-coded L7805CV/IN-GND-OUT on EVERY TO-220 part!)
      const W = 148, H = 186;
      const isReg220 = slug === 'lm7805';
      const leg220 = isReg220 ? ['IN', 'GND', 'OUT'] : /irf|mosfet|2n7000|bs170|fqp/i.test(slug + ' ' + lbl) ? ['G', 'D', 'S'] : ['B', 'C', 'E'];
      let s = `<rect x="36" y="8" width="76" height="44" rx="5" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.3"/>` +
        `<circle cx="74" cy="28" r="11" fill="#171A21" stroke="#626A78" stroke-width="1.2"/>` +
        `<rect x="30" y="50" width="88" height="72" rx="4" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="1.3"/>` +
        `<text x="38" y="72" fill="#9AA3B2" font-family="monospace" font-size="8" font-weight="600">${esc(lbl)}</text>` +
        `<text x="38" y="84" fill="#9AA3B2" font-family="monospace" font-size="6.5">${esc(specVal(c, 'lot code') || '24C7')}</text>` +
        (isReg220
          ? `<text x="38" y="95" fill="#9AA3B2" font-family="monospace" font-size="6.5">CHN D37</text>` +
            `<circle cx="42" cy="108" r="4" fill="none" stroke="#9AA3B2" stroke-width="0.9"/><text x="42" y="110.5" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="4.5">e3</text>`
          : '') +
        `<rect x="41" y="122" width="13" height="11" fill="url(#hw-metal-v)"/><rect x="67" y="122" width="13" height="11" fill="url(#hw-metal-v)"/><rect x="93" y="122" width="13" height="11" fill="url(#hw-metal-v)"/>` +
        `<rect x="44" y="131" width="7" height="45" fill="url(#hw-metal-v)"/><rect x="70" y="131" width="7" height="45" fill="url(#hw-metal-v)"/><rect x="96" y="131" width="7" height="45" fill="url(#hw-metal-v)"/>` +
        (!inStudio ? leg220.map((t, i) => `<text x="${47 + i * 26}" y="184" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="8" font-weight="800">${t}</text>`).join('') : '');
      return { w: W, h: H, svg: s };
    }
    const W = 148, H = 172;
    const legLbl = /2n7000/.test(slug) ? ['D', 'G', 'S'] : /bs170/.test(slug) ? ['S', 'G', 'D'] : /bc5(47|48|56|57)|bc3(37|27)/.test(slug) ? ['E', 'B', 'C'] : (slug === 'a3144-hall' || /hall/.test(slug)) ? ['VCC', 'GND', 'OUT'] : slug === 'ds18b20' ? ['GND', 'DQ', 'VDD'] : slug === 'tl431' ? ['K', 'A', 'REF'] : slug === 's8050' ? ['E', 'B', 'C'] : /^transistor-2n/.test(slug) ? ['E', 'B', 'C'] : null; // per-family TO-92 pin order (flat face L->R = datasheet pin numbers: Philips BC547/BC557 both 1=E 2=B 3=C, 2N7000 D-G-S, BS170 S-G-D)
    // ALL TO-92 front elevations are FLAT slabs (2N2222A photo) — the old domed "tombstone" was the side profile.
    const slabY = slug === 'ds18b20' ? 26 : 36, slabH = slug === 'ds18b20' ? 58 : 66;
    const legY = slug === 'ds18b20' ? 84 : 102, legH = slug === 'ds18b20' ? 66 : 48;
    let s = `<rect x="49" y="${legY}" width="5" height="${legH}" fill="url(#hw-metal-v)"/><rect x="71" y="${legY}" width="5" height="${legH}" fill="url(#hw-metal-v)"/><rect x="93" y="${legY}" width="5" height="${legH}" fill="url(#hw-metal-v)"/>` +
      `<rect x="34" y="${slabY}" width="80" height="${slabH}" rx="7" fill="url(#hw-ic)" stroke="#4C5362" stroke-width="1.4"/><rect x="40" y="${slabY + 6}" width="68" height="10" rx="3" fill="#FFFFFF" opacity=".07"/>` +
      `<circle cx="44" cy="${slabY + 10}" r="2.2" fill="#0B0D12"/>` +
      `<text x="74" y="${slabY + Math.round(slabH * 0.55)}" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="10" font-weight="800" opacity=".6">${esc(lbl)}</text>` +
      `<text x="74" y="${slabY + Math.round(slabH * 0.55) + 14}" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="7.5" opacity=".8">${esc(specVal(c, 'lot code') || 'A2417')}</text>` +
      (legLbl && !inStudio ? legLbl.map((t, i) => `<text x="${51.5 + i * 22}" y="162" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="8" font-weight="700">${t}</text>`).join('') : '');
    return { w: W, h: H, svg: s };
  }

  if (/actuator-module-l293d-module/.test(slug)) {
    // L293D driver MODULE (batch 34): red PCB, DIP-16 chip centre, green screw terminals west (motor A)
    // and east (motor B), 8-pin logic header south — was rendered as a bare DIP-16 (wrong product photo).
    const W = 190, H = 220;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += hole(10, 10, 3.5) + hole(W - 10, 10, 3.5) + hole(10, H - 10, 3.5) + hole(W - 10, H - 10, 3.5) +
      screwBlock(4, 22, 2, true, '#1F8A4C') + screwBlock(W - 32, 22, 2, true, '#1F8A4C') +
      icChip(63, 84, 64, 54, 'L293D', '', 8, 'dip') +
      smd(24, 120, 13, 6, '#C88D48') + smd(152, 120, 13, 6, '#1D2027') + smdLed(95, 66, '#FF453A', true, '') +
      hdr(21, 160, 8, 18, false, 'male');
    if (!inStudio) {
      s += `<text x="24" y="36" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">M1A</text><text x="24" y="52" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">M1B</text>` +
        `<text x="166" y="36" text-anchor="end" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">M2A</text><text x="166" y="52" text-anchor="end" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="800">M2B</text>`;
      [['EN1', 30], ['IN1', 48], ['IN2', 66], ['IN3', 84], ['IN4', 102], ['EN2', 120], ['VCC', 138], ['GND', 156]].forEach(([pl, lx]) => { s += `<text x="${lx}" y="156" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`; }); // separate statement: mid-chain forEach appended literal 'undefined' text to the board
    }
    return { w: W, h: H, svg: s };
  }

  // All DIP / SOIC / TSSOP ICs (NE555, LM358, LM393, 24C02, 74HC595, 74HC165, L293D, MCP23017, Logic ICs, Op-Amps, Comparators, bare ATmega328P)
  if (/^(ne555|tlc555|uln2003|uln2803|attiny85|pcf8574a|pcf8574|max232|max485|drv8833|cd4060b|cd74hc4051|drv8871|drv2605l|ch340g|lm5164|at24c256c|max31856|ft232rl|w25q128jv|ic-max7219|tps259571|ads1220|mcp4728|lm358|lm393|24c02|sn74hc595|74hc165|l293d|mcp23017|mcp3008|logic-ic-|opamp-|comparator-|board-atmega328p)/.test(slug) || /l293d/.test(slug)) { // generated actuator-module-l293d-* variants inherit the DIP-16 art, not the generic fallback
    const nPins = /lm324|lm339/.test(slug) ? 14 : Math.max(8, (c.pins || []).length || 8); // CU31 P0-3: quads are DIP-14
    const side = Math.ceil(nPins / 2);
    const pkgHead = String(pkg || '').split('/')[0].trim(); // CU31 P0-1: "DIP-8 / SOIC-8" must not read as SOIC
    const isTssop = /tssop/i.test(pkgHead || slug);
    const isSoic = !isTssop && /soic/i.test(pkgHead || slug);
    const W = 136, H = Math.max(126, 32 + side * 16);
    const dev = specVal(c, 'device') || (/l293d/.test(slug) ? 'L293D' : slug === 'ne555' ? 'NE555P' : slug === 'sn74hc595' ? '74HC595' : slug === '74hc165' ? '74HC165' : slug === 'mcp23017' ? 'MCP23017' : /mcp3008/.test(slug) ? 'MCP3008' : slug === '24c02' ? 'AT24C02' : slug === 'lm358' ? 'LM358N' : slug === 'lm393' ? 'LM393N' : 'ATMEGA328P');
    let sub = '';
    if (live.showReadout && st.freq) sub = st.freq.toFixed(2) + ' Hz';
    const icW = isTssop ? 56 : isSoic ? 62 : (side <= 4 ? 84 : side <= 7 ? 56 : side <= 10 ? 48 : 40);
    const s = icChip((W - icW) / 2, 12, icW, H - 24, dev, sub, side, isTssop ? 'tssop' : isSoic ? 'soic' : 'dip');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max17048') {
    // MAX17048 TDFN-8 fuel gauge: 4 pads per side (pins 1-4 west top-down, 5-8 east bottom-up), exposed pad centre.
    const W = 160, H = 120;
    let s = `<rect x="44" y="22" width="72" height="76" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="56" cy="34" r="3" fill="#C8CFD9"/>` +
      [38, 54, 70, 86].map((y) => `<rect x="38" y="${y - 4}" width="7" height="8" fill="url(#hw-gold)"/><rect x="115" y="${y - 4}" width="7" height="8" fill="url(#hw-gold)"/>`).join('') +
      `<rect x="72" y="54" width="16" height="12" fill="url(#hw-metal-h)"/>`;
    if (!inStudio) s += `<text x="80" y="46" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="9" font-weight="800">MAX17048</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'dw01a') {
    // DW01A SOT-23-6 protection IC: 3 legs per side (1-3 west top-down, 4-6 east bottom-up), pin-1 dot.
    const W = 150, H = 110;
    let s = `<rect x="45" y="28" width="60" height="54" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="55" cy="38" r="3" fill="#C8CFD9"/>` +
      [38, 55, 72].map((y) => `<rect x="37" y="${y - 3}" width="9" height="6" fill="url(#hw-metal-h)"/><rect x="104" y="${y - 3}" width="9" height="6" fill="url(#hw-metal-h)"/>`).join('');
    if (!inStudio) s += `<text x="75" y="59" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="10" font-weight="800">DW01A</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mcp4725') {
    // MCP4725 SOT-23-6 DAC: 3 legs per side (1-3 west top-down, 4-6 east bottom-up), pin-1 dot.
    const W = 150, H = 110;
    let s = `<rect x="45" y="28" width="60" height="54" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="55" cy="38" r="3" fill="#C8CFD9"/>` +
      [38, 55, 72].map((y) => `<rect x="37" y="${y - 3}" width="9" height="6" fill="url(#hw-metal-h)"/><rect x="104" y="${y - 3}" width="9" height="6" fill="url(#hw-metal-h)"/>`).join('');
    if (!inStudio) s += `<text x="75" y="59" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="10" font-weight="800">4725</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bq24190') {
    // BQ24190 VQFN-24 (RGE): pads 6 per side, CCW from pin 1 — west top-down 1-6, south right-left 7-12, east bottom-up 13-18, north left-right 19-24; EP centre pad.
    const W = 220, H = 200;
    let s = `<rect x="62" y="44" width="96" height="96" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="74" cy="56" r="3" fill="#C8CFD9"/>` +
      `<rect x="100" y="86" width="20" height="14" fill="url(#hw-metal-h)"/>` +
      [56, 71, 86, 101, 116, 131].map((y) => `<rect x="54" y="${y - 3}" width="8" height="7" fill="url(#hw-gold)"/><rect x="158" y="${y - 3}" width="8" height="7" fill="url(#hw-gold)"/>`).join('') +
      [74, 89, 104, 119, 134, 149].map((x) => `<rect x="${x - 3}" y="36" width="7" height="8" fill="url(#hw-gold)"/><rect x="${x - 3}" y="140" width="7" height="8" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="110" y="80" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="10" font-weight="800">BQ24190</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bq24074') {
    // BQ24074 VQFN-16 (RGT): pads 4 per side, CCW from pin 1 — west top-down 1-4, south left-right 5-8, east bottom-up 9-12, north right-left 13-16; EP centre.
    const W = 180, H = 180;
    let s = `<rect x="44" y="44" width="92" height="92" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="56" cy="56" r="3" fill="#C8CFD9"/>` +
      `<rect x="82" y="82" width="16" height="16" fill="url(#hw-metal-h)"/>` +
      [62, 86, 110, 134].map((c) => `<rect x="36" y="${c - 5}" width="8" height="10" fill="url(#hw-gold)"/><rect x="136" y="${c - 5}" width="8" height="10" fill="url(#hw-gold)"/><rect x="${c - 5}" y="136" width="10" height="8" fill="url(#hw-gold)"/><rect x="${c - 5}" y="36" width="10" height="8" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="90" y="78" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="10" font-weight="800">BQ24074</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'cp2102n' || slug === 'sx1276') {
    // QFN-28: pads 7 per side, CCW from pin 1 — west top-down 1-7, south left-right 8-14, east bottom-up 15-21, north right-left 22-28; EP centre.
    const W = 200, H = 200;
    let s = `<rect x="44" y="44" width="112" height="112" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="58" cy="58" r="3.5" fill="#C8CFD9"/>` +
      `<rect x="92" y="92" width="16" height="16" fill="url(#hw-metal-h)"/>` +
      [58, 74, 90, 106, 122, 138, 154].map((c) => `<rect x="36" y="${c - 5}" width="8" height="10" fill="url(#hw-gold)"/><rect x="156" y="${c - 5}" width="8" height="10" fill="url(#hw-gold)"/><rect x="${c - 5}" y="156" width="10" height="8" fill="url(#hw-gold)"/><rect x="${c - 5}" y="36" width="10" height="8" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="100" y="84" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="10" font-weight="800">${slug === 'sx1276' ? 'SX1276' : 'CP2102N'}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'esp32-s3-wroom-1') {
    // ESP32-S3-WROOM-1 module: tall silver shield can, castellated pads both sides (pins 1-20 west top-down, 21-40 east bottom-up), EPAD centre.
    const W = 170, H = 260;
    let s = `<rect x="35" y="12" width="100" height="236" rx="4" fill="#B9C0C9" stroke="#8A94A2" stroke-width="1.2"/>` +
      Array.from({ length: 20 }, (_, i) => 24 + i * 12).map((y) => `<rect x="23" y="${y - 5}" width="12" height="10" fill="url(#hw-gold)"/><rect x="135" y="${y - 5}" width="12" height="10" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="85" y="128" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="800">ESP32-S3</text><text x="85" y="142" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="8" font-weight="700">WROOM-1</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'esp32-wroom-32e') {
    // ESP32-WROOM-32E: tall silver shield can, castellated pads both sides (pins 1-19 west top-down, 20-38 east bottom-up), EPAD centre ⚠ figure-only.
    const W = 170, H = 260;
    let s = `<rect x="35" y="12" width="100" height="236" rx="4" fill="#B9C0C9" stroke="#8A94A2" stroke-width="1.2"/>` +
      Array.from({ length: 19 }, (_, i) => 24 + i * 12).map((y) => `<rect x="23" y="${y - 5}" width="12" height="10" fill="url(#hw-gold)"/><rect x="135" y="${y - 5}" width="12" height="10" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="85" y="128" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="800">ESP32-WROOM-32E</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'esp32-c3-wroom-02') {
    // ESP32-C3-WROOM-02 module: silver shield can, castellated pads both sides (pins 1-10 west top-down, 11-19 east bottom-up).
    const W = 150, H = 190;
    let s = `<rect x="35" y="16" width="80" height="160" rx="4" fill="#B9C0C9" stroke="#8A94A2" stroke-width="1.2"/>` +
      [24, 40, 56, 72, 88, 104, 120, 136, 152, 168].map((y) => `<rect x="23" y="${y - 5}" width="12" height="10" fill="url(#hw-gold)"/>`).join('') +
      [40, 56, 72, 88, 104, 120, 136, 152, 168].map((y) => `<rect x="115" y="${y - 5}" width="12" height="10" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="75" y="92" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="800">ESP32-C3</text><text x="75" y="106" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="8" font-weight="700">WROOM-02</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug.startsWith('power-transformer') || slug.startsWith('ferrite-bead') || slug.startsWith('varistor-mov')) {
    const W = 180, H = 136;
    if (slug.startsWith('ferrite-bead')) {
      // Chip bead (specs describe BLM21-class 1206): flat black rectangle + silver wrap terminations, NO leads, unmarked.
      let s = `<rect x="30" y="44" width="120" height="48" rx="6" fill="#17191E" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="30" y="44" width="17" height="48" rx="6" fill="url(#hw-metal-h)"/><rect x="133" y="44" width="17" height="48" rx="6" fill="url(#hw-metal-h)"/>` +
        (inStudio ? '' : `<text x="90" y="112" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="9">${esc(specVal(c, 'impedance') || '120 Ω @100MHz')}</text>`);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'varistor-mov') {
      let s = `<rect x="64" y="96" width="5.5" height="32" fill="url(#hw-metal-v)"/><rect x="110" y="96" width="5.5" height="32" fill="url(#hw-metal-v)"/>` +
        `<circle cx="90" cy="56" r="44" fill="url(#hw-servo-blue)" stroke="#133D82" stroke-width="1.5"/>` +
        `<text x="90" y="54" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="12" font-weight="800">14D431K</text>` +
        `<text x="90" y="72" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="9">275V MOV</text>`;
      return { w: W, h: H, svg: s };
    }
    // EI laminated core: stack lines at both ends + black-taped bobbin centre with spec label; primary leads top (red), secondary bottom (blue)
    let s = `<rect x="34" y="24" width="112" height="86" rx="4" fill="#5A6372" stroke="#3A4048" stroke-width="1.4"/>`;
    for (let i = 0; i < 5; i++) {
      s += `<line x1="38" y1="${34 + i * 16}" x2="142" y2="${34 + i * 16}" stroke="#454C59" stroke-width="2"/>`;
    }
    s += `<rect x="58" y="36" width="64" height="62" rx="3" fill="#1D2028" stroke="#6B370E"/>` +
      `<rect x="58" y="44" width="64" height="3" fill="url(#hw-copper)"/><rect x="58" y="52" width="64" height="3" fill="url(#hw-copper)"/><rect x="58" y="60" width="64" height="3" fill="url(#hw-copper)"/><rect x="58" y="68" width="64" height="3" fill="url(#hw-copper)"/><rect x="58" y="76" width="64" height="3" fill="url(#hw-copper)"/><rect x="58" y="84" width="64" height="3" fill="url(#hw-copper)"/>` +
      `<rect x="66" y="48" width="48" height="26" rx="2" fill="#E8ECF2"/>` +
      `<text x="90" y="60" text-anchor="middle" fill="#242933" font-family="monospace" font-size="7.5" font-weight="800">230V/12V</text>` +
      `<text x="90" y="70" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6.5">10 VA</text>` +
      `<path d="M58 24 V8 M122 24 V8" stroke="#D9342B" stroke-width="4"/><path d="M58 110 V126 M122 110 V126" stroke="#1F6ED4" stroke-width="4"/>` +
      (!inStudio ? `<text x="52" y="7" text-anchor="middle" fill="#FF8A80" font-family="monospace" font-size="7" font-weight="800">P1</text><text x="128" y="7" text-anchor="middle" fill="#FF8A80" font-family="monospace" font-size="7" font-weight="800">P2</text><text x="52" y="135" text-anchor="middle" fill="#82B4FF" font-family="monospace" font-size="7" font-weight="800">S1</text><text x="128" y="135" text-anchor="middle" fill="#82B4FF" font-family="monospace" font-size="7" font-weight="800">S2</text>` : '');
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
      const bandFill = /nimh/i.test(slug) ? '#1B8A5A' : /li-ion/i.test(slug) ? '#2563A8' : 'url(#hw-gold)';
      let s = `<rect x="26" y="24" width="84" height="140" rx="8" fill="#181B22" stroke="#5A6372" stroke-width="1.4"/>` +
        `<rect x="26" y="24" width="84" height="44" rx="6" fill="${bandFill}"/>` +
        `<polygon points="48,6 56,11 56,19 48,24 40,19 40,11" fill="url(#hw-metal-h)" stroke="#5A6372"/><circle cx="88" cy="14" r="8" fill="url(#hw-metal-h)" stroke="#5A6372"/>` +
        (!inStudio ? `<text x="48" y="36" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800">−</text><text x="88" y="36" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800">+</text>` : '') +
        `<text x="68" y="106" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="800">${esc(specVal(c, 'nominal voltage') || '9V')}</text>` +
        `<text x="68" y="124" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="7.5">${esc((specVal(c, 'chemistry') || 'ALKALINE').toUpperCase())}${/alkaline/i.test(slug) ? ' · 6LR61' : ''}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (slug.startsWith('battery-phone-')) {
      // Phone pouch pack (BL-5C class): silver laminate pouch, label, east-end gold strip contacts at pin rows y36/68.
      const W = 224, H = 104;
      let s = `<rect x="14" y="22" width="196" height="60" rx="9" fill="#C3CDD6" stroke="#7C8894" stroke-width="1.4"/>` +
        `<rect x="14" y="22" width="196" height="60" rx="9" fill="url(#hw-metal-h)" opacity=".3"/>` +
        `<rect x="176" y="22" width="34" height="60" rx="9" fill="#EDF1F4"/>` +
        `<rect x="192" y="30" width="18" height="12" fill="url(#hw-gold)"/><rect x="192" y="62" width="18" height="12" fill="url(#hw-gold)"/>` +
        `<text x="26" y="50" fill="#33404C" font-family="monospace" font-size="13" font-weight="800">${esc(specVal(c, 'model') || 'BL-5C')}</text>` +
        `<text x="26" y="66" fill="#57656F" font-family="monospace" font-size="9">${esc(specVal(c, 'nominal voltage') || '3.7 V')} · ${esc(specVal(c, 'capacity') || '1020mAh')}</text>` +
        `<text x="26" y="78" fill="#57656F" font-family="monospace" font-size="7.5">LI-ION POUCH</text>`;
      return { w: W, h: H, svg: s };
    }
    const W = 224, H = 104;
    const isPack = slug.startsWith('battery-pack-');
    const col = /lifepo4/i.test(slug) ? '#1B8A5A' : /nimh/i.test(slug) ? '#C9CFC2' : /alkaline/i.test(slug) ? '#17191E' : '#4A86B8';
    const vLbl = specVal(c, 'nominal voltage') || '3.7 V';
    if (isPack) {
      // Pack (CU18/power audit): N cells side-by-side in heatshrink, seam lines, BOTH output leads exit the EAST end.
      const nS = Math.max(1, Math.min(4, parseInt(specVal(c, 'configuration') || '2', 10) || 2));
      const rowH = 56 / nS, y0 = 22;
      let s = '';
      for (let i = 0; i < nS; i++) {
        const ry = y0 + i * rowH;
        s += `<rect x="20" y="${ry.toFixed(1)}" width="176" height="${(rowH - 2).toFixed(1)}" rx="6" fill="${col}" stroke="rgba(255,255,255,.3)" stroke-width="1.2"/>`;
      }
      s += `<rect x="20" y="22" width="176" height="56" rx="6" fill="url(#hw-sheen)"/>` +
        `<rect x="196" y="26" width="8" height="48" rx="2" fill="#E8ECF2" stroke="#9AA3B2"/>` +
        // + / − wire stubs + balance JST, all at east end
        `<path d="M204 34 H218" stroke="#D9342B" stroke-width="4" stroke-linecap="round"/>` +
        `<path d="M204 70 H218" stroke="#23262D" stroke-width="4" stroke-linecap="round"/>` +
        (nS >= 2 && /jst/i.test(specVal(c, 'connector') || '') ? `<rect x="200" y="46" width="20" height="12" rx="2" fill="#F2F4F8" stroke="#9AA3B2"/><path d="M204 52 H220 M204 56 H220" stroke="#E8B923" stroke-width="1.6"/>`
          : (nS >= 2 && /xt30/i.test(specVal(c, 'connector') || '') ? `<rect x="202" y="46" width="16" height="12" rx="2" fill="#E8B923" stroke="#8C6B08"/>` : '')) +
        `<text x="108" y="50" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="12" font-weight="800">${esc(specVal(c, 'configuration') || '2S Li-ion')} · ${esc(vLbl)}</text>` +
        `<text x="108" y="66" text-anchor="middle" fill="#EAF2FF" font-family="monospace" font-size="8.5">${esc(specVal(c, 'capacity') || '')} · ${esc(specVal(c, 'connector') || '')}</text>`;
      return { w: W, h: H, svg: s };
    }
    // Single cylindrical cell: squared shoulders, steel end discs, small black axial wrap print.
    // Button-top nub when the Terminals spec says so (14500/AA/AAA retail); alkaline = black body + copper shoulder (Duracell-generic).
    const sizeLbl = slug === 'cell-18650' ? '18650' : (specVal(c, 'size') || '18650');
    const capLbl = slug === 'cell-18650' ? '' : (specVal(c, 'capacity') || ''); // core 18650 print carries no invented capacity (genuine range 2000–3500 mAh)
    const chemPrefix = /lifepo4/i.test(slug) ? 'IFR' : /^battery-li-ion/.test(slug) ? 'INR' : '';
    const isButton = /button/i.test(specVal(c, 'terminals') || '');
    const isAlk = /alkaline/i.test(slug);
    // Body height follows the real cell diameter (L/D: AAA ~4.2 slim, 26650 ~2.5 fat, 18650 3.6)
    const cellH = /26650/.test(slug + sizeLbl) ? 66 : /21700/.test(slug + sizeLbl) ? 58 : /aaa|10440/i.test(slug + sizeLbl) ? 38 : /aa(?!a)|14500/i.test(slug + sizeLbl) ? 46 : 52;
    const bodyY = Math.round((104 - cellH) / 2), endY = bodyY + 4, endH = cellH - 8;
    const btnH = Math.round(cellH * 0.38), btnY = Math.round(52 - btnH / 2);
    let s = `<rect x="24" y="${bodyY}" width="168" height="${cellH}" rx="6" fill="${col}" stroke="rgba(255,255,255,.28)" stroke-width="1.4"/>` +
      (isAlk ? `<rect x="160" y="${bodyY}" width="32" height="${cellH}" rx="6" fill="#B87333"/>` : '') +
      `<rect x="24" y="${bodyY}" width="168" height="${cellH}" rx="6" fill="url(#hw-sheen)"/>` +
      `<rect x="24" y="${bodyY + 4}" width="5" height="${cellH - 8}" fill="#C8CFD9"/>` +
      `<rect x="188" y="${endY + 2}" width="4" height="${endH - 4}" rx="2" fill="#E8ECF2"/>` +
      `<rect x="192" y="${endY}" width="10" height="${endH}" rx="2" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.8"/>` +
      (isButton
        ? `<rect x="200" y="${btnY}" width="11" height="${btnH}" rx="5" fill="url(#hw-metal-h)" stroke="#7B8392" stroke-width="0.7"/>`
        : `<rect x="200" y="${btnY}" width="6" height="${btnH}" rx="2" fill="url(#hw-metal-h)" stroke="#7B8392" stroke-width="0.6"/>`) +
      `<text x="38" y="${Math.round(bodyY + cellH * 0.4)}" fill="${isAlk ? '#FFFFFF' : '#101216'}" font-family="monospace" font-size="8.5" font-weight="800" opacity=".9">${esc(chemPrefix + String(sizeLbl))} ${esc(vLbl)}${capLbl ? ' ' + esc(capLbl) : ''}</text>` +
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<rect x="${38 + i * 3.4}" y="${Math.round(bodyY + cellH * 0.52)}" width="${i % 3 === 0 ? 2 : 1.2}" height="${Math.round(cellH * 0.18)}" fill="${isAlk ? '#C8CFD9' : '#101216'}" opacity=".8"/>`).join('') +
      `<text x="32" y="${Math.round(bodyY + cellH * 0.38)}" fill="#101216" font-family="monospace" font-size="10" font-weight="800" opacity=".8">−</text>` +
      `<text x="176" y="${Math.round(bodyY + cellH * 0.38)}" fill="#101216" font-family="monospace" font-size="10" font-weight="800" opacity=".8">+</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'digital-multimeter') {
    // DT-830 class (real form): yellow rubber holster over a DARK body, LCD top, black rotary dial with light silk
    // (OFF at NW, single pointer line parked there), hFE socket west, THREE jacks along the BOTTOM edge
    // L-to-R COM (black) / VΩmA (red) / 10ADC (red). Canvas/sim stay 200x280; jack centres = data pin pos.
    const W = 200, H = 280;
    const detents = [[315, 'OFF', '#E8ECF2'], [339, '750', '#E8ECF2'], [359, '200', '#E8ECF2'], [17, '2000µ', '#FF6B60'], [33, '20m', '#FF6B60'], [49, '200m', '#FF6B60'], [65, '10A', '#FF6B60'], [83, 'hFE', '#E8ECF2'], [101, '▶|', '#E8ECF2'], [123, '2000k', '#E8ECF2'], [143, '200k', '#E8ECF2'], [163, '20k', '#E8ECF2'], [183, '2000', '#E8ECF2'], [203, '200', '#E8ECF2'], [223, '1000V', '#E8ECF2'], [241, '200', '#E8ECF2'], [259, '20', '#E8ECF2'], [277, '2000m', '#E8ECF2'], [295, '200m', '#E8ECF2']];
    const dPos = (deg, r) => { const a = deg * Math.PI / 180; return [100 + r * Math.sin(a), 138 - r * Math.cos(a)]; };
    const dialSilk = detents.map(([deg, t, col]) => { const [lx, ly] = dPos(deg, 57); const [dx2, dy2] = dPos(deg, 49); return `<circle cx="${dx2.toFixed(1)}" cy="${dy2.toFixed(1)}" r="1.5" fill="${col}"/><text x="${lx.toFixed(1)}" y="${(ly + 2.5).toFixed(1)}" text-anchor="middle" fill="${col}" font-family="sans-serif" font-size="6.5" font-weight="700">${t}</text>`; }).join('');
    const sector = (deg, t, col) => { const [lx, ly] = dPos(deg, 66); return `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" fill="${col}" font-family="sans-serif" font-size="7.5" font-weight="800">${t}</text>`; };
    const jack = (cx, fill, stroke) => `<circle cx="${cx}" cy="240" r="11" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/><circle cx="${cx}" cy="240" r="6" fill="#0B0D12" stroke="rgba(255,255,255,.28)" stroke-width="0.8"/><path d="M${cx - 4.5} 237.5 A6 6 0 0 1 ${cx + 2.5} 235.5" fill="none" stroke="#FFFFFF" stroke-opacity=".5" stroke-width="1.3"/>`;
    const hfeHoles = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 + 0.4; return `<circle cx="${(44 + 7 * Math.cos(a)).toFixed(1)}" cy="${(203 + 7 * Math.sin(a)).toFixed(1)}" r="1.6" fill="#0B0D12"/>`; }).join('');
    const ribs = [0, 1, 2, 3, 4].map((i) => `<rect x="12" y="${104 + i * 18}" width="6" height="10" rx="3" fill="#E5AE0D" stroke="#A67C08" stroke-width="0.7"/><rect x="182" y="${104 + i * 18}" width="6" height="10" rx="3" fill="#E5AE0D" stroke="#A67C08" stroke-width="0.7"/>`).join('');
    let s = `<rect x="8" y="6" width="184" height="268" rx="18" fill="#F2C230" stroke="#A67C08" stroke-width="1.5"/>` + ribs +
      `<rect x="20" y="18" width="160" height="244" rx="12" fill="#23262D" stroke="#0F1115" stroke-width="1.2"/>` +
      `<rect x="8" y="6" width="184" height="268" rx="18" fill="url(#hw-sheen)" pointer-events="none"/>` +
      `<rect x="40" y="24" width="120" height="32" rx="3" fill="#14171D" stroke="#4A515C"/>` +
      `<rect x="44" y="28" width="112" height="24" rx="2" fill="#B9C6B4"/>` +
      `<text x="50" y="46" fill="#14181A" font-family="monospace" font-size="11" font-weight="700">-</text>` +
      `<text x="148" y="47" text-anchor="end" fill="#14181A" font-family="monospace" font-size="15" font-weight="700">${st.mode === 'OFF' ? '' : (st.reading != null ? (Math.abs(st.reading) < 10 ? (+st.reading).toFixed(2) : (+st.reading).toFixed(1)) : (st.mode === 'diode' ? 'OL' : '00.0'))}</text>` +
      `<circle cx="100" cy="138" r="46" fill="#14171D" stroke="#8A93A3" stroke-width="1.2"/>` +
      `<circle cx="100" cy="138" r="43" fill="none" stroke="#454C59" stroke-width="2.5" stroke-dasharray="3 3"/>` +
      `<circle cx="100" cy="138" r="40" fill="#2E333D" stroke="#4A515C"/>` +
      dialSilk +
      sector(270, 'V⎓', '#E8ECF2') + sector(349, 'V~', '#E8ECF2') + sector(51, 'A⎓', '#FF6B60') + sector(170, 'Ω', '#E8ECF2') +
      `<path d="M100 138 L73 111" stroke="#E8ECF2" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="138" r="6" fill="#14171D" stroke="#8A93A3"/>` +
      `<circle cx="44" cy="203" r="11" fill="#2E333D" stroke="#4A515C"/>` + hfeHoles + `<circle cx="44" cy="203" r="2" fill="#0B0D12"/>` +
      `<text x="44" y="190" text-anchor="middle" fill="#E8ECF2" font-family="monospace" font-size="5" font-weight="700">E B C E B C</text>` +
      jack(54, '#14171D', '#8A93A3') + jack(100, '#B02A24', '#8F1D1D') + jack(146, '#B02A24', '#8F1D1D') +
      `<text x="54" y="224" text-anchor="middle" fill="#E8ECF2" font-family="sans-serif" font-size="7.5" font-weight="800">COM ⏚</text>` +
      `<text x="100" y="224" text-anchor="middle" fill="#FF6B60" font-family="sans-serif" font-size="7.5" font-weight="800">VΩmA</text>` +
      `<text x="146" y="224" text-anchor="middle" fill="#FF6B60" font-family="sans-serif" font-size="7.5" font-weight="800">10ADC</text>` +
      `<text x="100" y="269" text-anchor="middle" fill="#5E430C" font-family="sans-serif" font-size="6.5" font-weight="800">DT830D · DIGITAL MULTIMETER</text>` +
      (!inStudio ? `<text x="100" y="259" text-anchor="middle" fill="#F2C230" font-family="sans-serif" font-size="4.2" font-weight="700">⚠ UNFUSED 10A MAX 10sec · 750V~ 1000V⎓ 200mA MAX</text>` : '');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'logic-analyzer-8ch') {
    // Generic 8CH USB logic analyzer: blue board, FX2 chip + crystal centre, mini-USB at one end, 10-pin
    // header along the bottom edge (GND D0–D7 VCC) — pad centres x20+i*20 match data pos.
    const W = 220, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(10, 10, 3) + hole(W - 10, 10, 3) +
      icChip(94, 24, 34, 34, 'FX2', '', 7, 'qfn') +
      xtal(140, 38, 22, 9, '24M') +
      smd(36, 34, 14, 7, '#1D2027') + smd(36, 48, 14, 7, '#C88D48') + smd(160, 34, 14, 7, '#1D2027') +
      usb(188, 16, 26, 18, 'mini-top') +
      (!inStudio ? `<text x="110" y="76" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="7" font-weight="800" opacity=".85">8CH LOGIC ANALYZER</text>` : '') +
      hdr(10, 96, 10, 20, false, 'male') +
      (inStudio ? `<circle cx="184" cy="14" r="2.5" fill="${st.powered ? '#30D158' : '#23262D'}" stroke="#0F3C22" stroke-width="0.6"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${36 + i * 20}" y="82" width="8" height="6" rx="1" fill="${st.bits != null && (st.bits & (1 << i)) ? '#30D158' : '#23262D'}" stroke="#39424F" stroke-width="0.6"/>`).join('') : ''); // Studio channel indicators over D0-D7 (centres x40+i*20)
    if (!inStudio) ['GND', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'VCC'].forEach((t, i) => {
      s += `<text x="${20 + i * 20}" y="92" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pcf8574-expander') {
    // PCF8574 backpack/expander board: P0–P7 header along the TOP edge (solder pads), PCF8574 SOIC centre,
    // A0–A2 address pads east, VCC/GND/SDA/SCL header along the BOTTOM (centres x25+i*25 — matches data pos).
    const W = 150, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(8, 24, 3) + hole(W - 8, 24, 3) +
      hdr(6, 4, 8, 17, false, 'solder') +
      icChip(50, 40, 48, 32, 'PCF8574', '', 8, 'soic') +
      `<rect x="112" y="44" width="26" height="20" rx="2" fill="none" stroke="#FFFFFF" stroke-opacity=".6"/>` +
      [0, 1, 2].map((i) => `<rect x="${116 + i * 8}" y="48" width="5" height="8" fill="url(#hw-gold)"/>`).join('') +
      hdr(13, 98, 4, 25, false, 'male');
    if (!inStudio) {
      ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'].forEach((t, i) => { s += `<text x="${15 + i * 17}" y="20" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${t}</text>`; });
      ['VCC', 'GND', 'SDA', 'SCL'].forEach((t, i) => { s += `<text x="${25 + i * 25}" y="95" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`; });
      s += `<text x="125" y="74" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.5">A2 A1 A0</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ads1115') {
    // GY-ADS1115 module (photo audit): blue landscape board, ADS1115 SOIC centre-right, SMD cluster west,
    // 8 plated holes along the bottom edge (centres x25.5+i*12.9 — matches data pos).
    const W = 140, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(10, 10, 3) + hole(W - 10, 10, 3) +
      icChip(76, 28, 36, 28, 'ADS1115', '', 4, 'soic') +
      smd(18, 32, 12, 5, '#1D2027') + smd(36, 32, 12, 5, '#C88D48') + smd(18, 44, 12, 5, '#C88D48') + smd(18, 62, 14, 6, '#1D2027') +
      `<text x="70" y="20" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800" opacity=".9">ADS1115</text>` +
      (!inStudio ? `<text x="70" y="29" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.5" opacity=".8">16-BIT I2C ADC</text>` : '') +
      hdr(19, 88, 8, 12.9, false, 'solder');
    if (!inStudio) ['VCC', 'GND', 'SCL', 'SDA', 'A0', 'A1', 'A2', 'A3'].forEach((t, i) => { s += `<text x="${(25.5 + i * 12.9).toFixed(1)}" y="85" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700">${t}</text>`; });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hx711') {
    // HX711 clone module (photo audit): RED board, green 4-way screw terminal on the west short end (load-cell
    // wires RED/BLK/WHT/GRN), HX711 SOIC-16 centre, tantalum caps east of it, 4-pin header on the EAST edge.
    const W = 140, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += hole(9, 9, 3) + hole(W - 9, H - 9, 3) +
      screwBlock(6, 28, 4, true, '#1F8A4C') +
      [38, 54, 70, 86].map((cy, i) => `<rect x="0" y="${cy - 3}" width="6" height="6" fill="${['#D9342B', '#17191E', '#E8ECF2', '#29A84C'][i]}"/>`).join('') +
      icChip(52, 24, 28, 52, 'HX711', '', 8, 'soic') +
      `<rect x="92" y="26" width="14" height="9" rx="2" fill="#D9A441"/><rect x="92" y="42" width="14" height="9" rx="2" fill="#D9A441"/>` +
      smd(92, 62, 12, 5, '#1D2027') + smd(92, 72, 12, 5, '#C88D48') +
      hdr(128, 22, 4, 15, true, 'male') +
      (!inStudio ? `<text x="70" y="94" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="6" font-weight="800">LOAD CELL AMP</text>` +
        `<text x="124" y="52" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 124 52)">VCC GND DT SCK</text>` : '');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'acs712') {
    // ACS712 blue clone module (photo audit): 3-pin header west short end (VCC OUT GND), ACS712 SOIC-8 with
    // wide leads centre, thick copper current path EAST to a big green 2-pin screw terminal (VIN+/VIN−).
    const W = 160, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(10, 10, 3) + hole(W - 12, 10, 3) +
      hdr(2, 22, 3, 15, true, 'male') +
      icChip(60, 34, 46, 36, 'ACS712', '', 4, 'soic') +
      `<path d="M106 44 H130 M106 62 H130" stroke="#B87333" stroke-width="6"/>` +
      screwBlock(130, 34, 2, true, '#1F8A4C') +
      smd(64, 84, 12, 5, '#1D2027') + smd(84, 84, 12, 5, '#C88D48') +
      smdLed(28, 92, '#FF453A', running, '');
    if (!inStudio) s += `<text x="14" y="45" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 14 45)">VCC OUT GND</text>` +
      `<text x="126" y="52" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 126 52)">VIN+ VIN−</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ds1302-rtc-module') {
    // DS1302 RTC module (photo audit): GREEN board, huge CR2032 coin holder dominating the east ~60%,
    // DS1302 DIP-8 west-centre, silver 32.768 kHz crystal can north of it, 5-pin header on the west edge.
    const W = 150, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-green', 7);
    s += hole(8, 8, 3) + hole(W - 8, 8, 3) + hole(8, H - 8, 3) + hole(W - 8, H - 8, 3) +
      hdr(2, 18, 5, 17, true, 'male') +
      xtal(32, 20, 28, 10, '32.768') +
      icChip(30, 44, 44, 30, 'DS1302', '', 4, 'dip') +
      `<circle cx="112" cy="58" r="34" fill="#17191E" stroke="#3A4048" stroke-width="1.4"/>` +
      `<circle cx="112" cy="58" r="26" fill="url(#hw-can-top)" stroke="#69717F"/>` +
      `<rect x="86" y="52" width="6" height="12" fill="url(#hw-metal-v)"/>` +
      `<text x="112" y="56" text-anchor="middle" fill="#2B313C" font-family="sans-serif" font-size="11" font-weight="800">+</text>` +
      `<text x="112" y="70" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="6" font-weight="700">CR2032</text>`;
    if (!inStudio) ['VCC', 'GND', 'CLK', 'DAT', 'RST'].forEach((t, i) => { const cy = 26.5 + i * 17; s += `<text x="15" y="${cy}" text-anchor="middle" fill="#D5F5DF" font-family="monospace" font-size="4.4" font-weight="700" transform="rotate(90 15 ${cy})">${t}</text>`; });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'xl4015-buck-module') {
    // XL4015 plain buck module (photo audit): red board, blue screw terminals on BOTH short ends, XL4015E1
    // TO-263 west, big yellow-tape TOROID centre (the salient feature), blue trimpot north, SS54 south,
    // 470µF caps SW + NE. Pad centres match data pos (IN west pair, OUT east pair).
    const W = 190, H = 110;
    const capTop = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="12" fill="#17191E" stroke="#3A4048"/><circle cx="${cx}" cy="${cy}" r="8" fill="url(#hw-can-top)" stroke="#69717F"/><path d="M${cx - 5} ${cy} H${cx + 5} M${cx} ${cy - 3} V${cy + 3}" stroke="#69717F" stroke-width="1"/>`;
    let s = pcbBoard(W, H, 'hw-pcb-red', 6);
    s += hole(10, 10, 3) + hole(W - 10, 10, 3) + hole(10, H - 10, 3) + hole(W - 10, H - 10, 3) +
      screwBlock(6, 32, 2, true, '#1B68C4') + screwBlock(158, 32, 2, true, '#1B68C4') +
      capTop(30, 88) + capTop(150, 28) +
      `<rect x="28" y="38" width="36" height="30" rx="2" fill="#17191E" stroke="#3A4048"/><rect x="36" y="32" width="20" height="8" fill="url(#hw-metal-v)"/>` +
      `<text x="46" y="57" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="6">XL4015</text>` +
      `<rect x="84" y="12" width="22" height="15" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="95" cy="19.5" r="4.5" fill="url(#hw-gold)" stroke="#75520D"/><path d="M92 19.5 H98" stroke="#5E430C" stroke-width="1.2"/>` +
      `<circle cx="95" cy="55" r="23" fill="#E8C97A" stroke="#B98A1E" stroke-width="1.4"/><circle cx="95" cy="55" r="9" fill="#A11C21" stroke="#8A6D1F"/>` +
      `<path d="M80 38 V72 M110 38 V72" stroke="#B98A1E" stroke-width="2" opacity=".7"/>` +
      `<rect x="84" y="86" width="20" height="10" rx="1.5" fill="#17191E"/>` +
      (!inStudio ? `<text x="94" y="94" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="4.5">SS54</text>` : '') +
      smdLed(124, 88, '#FF453A', running, '');
    if (!inStudio) {
      s += `<text x="27" y="45" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 27 45)">IN+</text>` +
        `<text x="27" y="61" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 27 61)">IN−</text>` +
        `<text x="165" y="45" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 165 45)">OUT+</text>` +
        `<text x="165" y="61" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 165 61)">OUT−</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'irf520-mosfet-module') {
    // IRF520 MOSFET module (photo audit): RED board, black TO-220 with silver tab+hole standing NW,
    // optocoupler/LED/resistors centre, blue screw-terminal blocks along the TOP edge east, 3-pin signal
    // header along the bottom edge (IN VCC GND).
    const W = 180, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += hole(10, H - 10, 3) + hole(W - 10, H - 10, 3) +
      `<rect x="16" y="6" width="24" height="20" rx="2" fill="url(#hw-metal-h)" stroke="#7B8392"/><circle cx="28" cy="16" r="5" fill="#17191E"/>` +
      `<rect x="12" y="24" width="32" height="42" rx="3" fill="#17191E" stroke="#3A4048"/>` +
      `<text x="28" y="46" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="6" font-weight="700">IRF520</text>` +
      `<text x="28" y="57" text-anchor="middle" fill="#7B8392" font-family="monospace" font-size="4.5">N-CH</text>` +
      icChip(64, 48, 22, 14, '817', '', 2, 'soic') +
      smd(62, 74, 12, 5, '#1D2027') + smd(80, 74, 12, 5, '#C88D48') +
      smdLed(66, 88, '#FF453A', running, '') +
      screwBlock(92, 6, 2, false, '#1B68C4') + screwBlock(136, 6, 2, false, '#1B68C4') +
      hdr(18, 96, 3, 18, false, 'male');
    if (!inStudio) {
      s += `<text x="110" y="32" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700">VIN+ VIN−</text>` +
        `<text x="154" y="32" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="4.6" font-weight="700">LOAD</text>`;
      ['IN', 'VCC', 'GND'].forEach((t, i) => { s += `<text x="${27 + i * 18}" y="93" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5" font-weight="700">${t}</text>`; }); // separate statement (mid-chain forEach printed literal 'undefined')
      s += `<text x="28" y="80" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="5" font-weight="800">MOS MODULE</text>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'dso138-oscilloscope') {
    // JYE Tech DSO138 kit board (photo audit): RED PCB, black 2.4" TFT module centre-left, silver BNC on the
    // west edge with slide switches + green trim pots below, 4 tactile buttons east column, DC barrel north,
    // mini-USB + pin header south. Pins: 5V=barrel, IN=BNC, GND/TP=south header.
    const W = 200, H = 150;
    const traceLine = !inStudio
      ? `<polyline points="44,68 58,68 66,40 74,92 84,58 96,72 108,68 124,68" fill="none" stroke="#30D158" stroke-width="1.8"/>`
      : (st.powered && st.samples && st.samples.length > 1
        ? `<polyline points="${st.samples.map((v, i) => `${(44 + i * (80 / (st.samples.length - 1))).toFixed(1)},${(68 - Math.max(-16, Math.min(16, v)) * 2).toFixed(1)}`).join(' ')}" fill="none" stroke="#30D158" stroke-width="1.8"/>`
        : ''); // Studio: live IN trace (blank screen trace when unpowered); poster keeps the static illustration
    let s = pcbBoard(W, H, 'hw-pcb-red', 6);
    s += hole(8, 8, 3) + hole(W - 8, 8, 3) + hole(8, H - 8, 3) + hole(W - 8, H - 8, 3) +
      `<rect x="118" y="0" width="24" height="12" rx="2" fill="#17191E"/><circle cx="130" cy="6" r="3.5" fill="#0B0D12"/>` +
      `<rect x="36" y="28" width="96" height="80" rx="4" fill="#101216" stroke="#3A4048"/>` +
      `<rect x="41" y="33" width="86" height="70" rx="2" fill="#06121A"/>` +
      `<path d="M41 50 H127 M41 68 H127 M41 86 H127 M58 33 V103 M75 33 V103 M92 33 V103 M109 33 V103" stroke="#1E4A66" stroke-width="0.7"/>` +
      traceLine +
      (!inStudio ? `<text x="45" y="42" fill="#7DD3FF" font-family="monospace" font-size="5">CH1 1.00V</text><text x="124" y="100" text-anchor="end" fill="#7DD3FF" font-family="monospace" font-size="5">200us</text>` +
        `<text x="84" y="122" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="5.5" opacity=".85">2.4" TFT LCD</text>` +
        `<text x="122" y="136" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6.5" font-weight="800">DSO138 DIGITAL OSCILLOSCOPE</text>` : '') +
      `<circle cx="15" cy="72" r="11" fill="url(#hw-metal-v)" stroke="#7B8392"/><circle cx="15" cy="72" r="5" fill="#101216"/><circle cx="15" cy="72" r="1.8" fill="#C8CFD9"/>` +
      [96, 108, 120].map((sy) => `<rect x="22" y="${sy}" width="16" height="7" rx="1.5" fill="#2B2F37"/>`).join('') +
      `<rect x="44" y="118" width="10" height="8" rx="1.5" fill="#29A84C"/><rect x="58" y="118" width="10" height="8" rx="1.5" fill="#29A84C"/>` +
      [30, 48, 66, 84].map((by2) => `<rect x="170" y="${by2}" width="18" height="12" rx="2" fill="#17191E" stroke="#3A4048"/>`).join('') +
      (!inStudio ? ['+', '−', 'OK', 'HOLD'].map((t, i) => `<text x="179" y="${40 + i * 18}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6" font-weight="800">${t}</text>`).join('') : '') +
      usb(16, 136, 20, 12, 'mini-top') +
      hdr(38, 140, 1, 13, false, 'male') + hdr(64, 140, 1, 13, false, 'male'); // only GND (pad1) + TP (pad3) carry pins — no orphan pads 2/4
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tp4056') {
    // Protected module matching its linked photo (CU power audit): Micro-B west (not USB-C),
    // SIX square silver pads (IN± west flanking USB; OUT+/B+/B−/OUT− east) all labelled — B+ vs OUT+ is THE trap,
    // DW01A small top-right, FS8205A larger below it, Rprog + passives cluster around TP4056.
    const W = 180, H = 122;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += `<g transform="rotate(-90 10 61)">${usb(-3, 40, 26, 42, 'micro-top')}</g>`;
    const pad = (x, y) => `<rect x="${x}" y="${y}" width="14" height="14" rx="2" fill="#C8CFD9" stroke="#7B8392"/><circle cx="${x + 7}" cy="${y + 7}" r="3" fill="#171A20"/>`;
    s += pad(16, 18) + pad(16, 90) + pad(160, 18) + pad(160, 42) + pad(160, 66) + pad(160, 90);
    // East-edge semicircular notches between OUT+/B+ and B−/OUT− (signature detail, photo audit)
    s += `<circle cx="180" cy="36" r="5" fill="#0E3473"/><circle cx="180" cy="78" r="5" fill="#0E3473"/>`;
    if (!inStudio) {
      // West silk is only + / − (above/beside pads); east labels west of each pad
      s += `<text x="34" y="28" fill="#DDEBFF" font-family="sans-serif" font-size="9" font-weight="800">+</text>` +
        `<text x="34" y="104" fill="#DDEBFF" font-family="sans-serif" font-size="9" font-weight="800">−</text>` +
        [`OUT+`, `B+`, `B−`, `OUT−`].map((t, i) => `<text x="156" y="${29 + i * 24}" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="6.5" font-weight="800">${t}</text>`).join('');
    }
    // Faint grey laser etch as on real chips (4056E lot line, DW01A, 8205A vertical) — not white bold names (batch 27 photo nits)
    s += icChip(46, 42, 34, 30, '4056E', 'F6D4G1', 4, 'soic');
    s += icChip(116, 26, 22, 16, 'DW01A', '', 3, 'soic') +
      `<rect x="116" y="50" width="22" height="34" rx="2" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      [54, 62, 70, 78].map((ly) => `<rect x="112" y="${ly}" width="4" height="3" fill="url(#hw-metal-v)"/><rect x="138" y="${ly}" width="4" height="3" fill="url(#hw-metal-v)"/>`).join('') +
      `<text x="127" y="70" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="6" transform="rotate(-90 127 70)">8205A</text>`;
    s += `<rect x="44" y="82" width="17" height="8" rx="1.5" fill="#1D2027"/>` +
      smd(66, 83, 12, 5, '#C88D48') + smd(84, 83, 12, 5, '#1D2027') + smd(48, 24, 12, 5, '#C88D48') + smd(66, 24, 12, 5, '#1D2027') +
      smd(100, 28, 10, 5, '#C88D48') + smd(100, 48, 10, 5, '#1D2027') + smd(100, 68, 10, 5, '#C88D48') + smd(100, 88, 10, 5, '#1D2027');
    // Both clear LEDs north-centre above the 4056 (unpowered pale in photos; CHRG lights while charging in sim)
    s += smdLed(78, 22, '#FF6B60', running, '') + smdLed(100, 22, '#7FD8A0', (p.cellPct || 0) >= 100, ''); // STDBY green lights when charge complete
    if (!inStudio) s += `<text x="52" y="38" fill="#DDEBFF" font-family="sans-serif" font-size="4.5" opacity=".75">R2</text><text x="88" y="38" fill="#DDEBFF" font-family="sans-serif" font-size="4.5" opacity=".75">R1</text>`;
    s += `<text x="90" y="114" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6.5" opacity=".7">03962A</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hc-06') {
    // HC-06: silver shield can, NO KEY button, NO STATE pin, 4-pin header VCC TXD RXD GND
    const W = 130, H = 190;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += `<path d="M10 20 V12 H30 V20 H50 V12 H70 V20 H90 V12 H110 V20 H122" fill="none" stroke="url(#hw-gold)" stroke-width="2.5"/>` +
      `<rect x="26" y="26" width="78" height="84" rx="4" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<circle cx="40" cy="38" r="1.8" fill="#6E7685"/><circle cx="48" cy="38" r="1.8" fill="#6E7685"/><circle cx="56" cy="38" r="1.8" fill="#6E7685"/>` +
      `<text x="65" y="72" text-anchor="middle" fill="#464E5D" font-family="monospace" font-size="8" font-weight="700">HC-06</text>` +
      xtal(38, 124, 26, 10, '26M') +
      `<rect x="90" y="120" width="20" height="14" rx="2" fill="#17191E"/><text x="100" y="130" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="5">1117</text>` +
      smdLed(96, 146, '#FF453A', running, '');
    if (!inStudio) ['VCC', 'TXD', 'RXD', 'GND'].forEach((t, i) => { s += `<text x="${44 + i * 17}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${t}</text>`; });
    s += hdr(36, H - 14, 4, 17, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hc-05') {
    const W = 148, H = 224;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    // Green HC-05 daughterboard on blue carrier (ZS-040): antenna fingers at far end, BC417 + flash STACKED vertically,
    // crystal beside BC417, KEY button + LED cluster just above the 6-pin header, 3.3V regulator on carrier.
    s += `<rect x="18" y="10" width="112" height="148" rx="4" fill="url(#hw-pcb-green)" stroke="#8AE8AE" stroke-width="1"/>` +
      `<polyline points="26,30 26,16 44,16 44,30 62,30 62,16 80,16 80,30 98,30 98,16 116,16 116,30 122,30" fill="none" stroke="url(#hw-gold)" stroke-width="3"/>` +
      icChip(30, 52, 38, 38, 'BC417', 'BT2.0', 6, 'qfn') +
      xtal(16, 58, 22, 14, '26M', true) +
      icChip(76, 52, 28, 20, 'FLASH', '', 4, 'soic') +
      `<rect x="118" y="120" width="24" height="18" rx="2" fill="url(#hw-ic)" stroke="#484E5A"/><text x="130" y="131" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="5">3.3</text>`;
    s += tact(52, 170, 16, 16, '#1B1E24', '') +
      (!inStudio ? `<text x="60" y="196" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">KEY</text>` : '') +
      smdLed(36, 166, '#FF453A', true, '') + smdLed(100, 166, '#0A84FF', running, '');
    if (!inStudio) ['STATE', 'RXD', 'TXD', 'GND', 'VCC', 'KEY'].forEach((t, i) => {
      s += `<text x="${32.5 + i * 17}" y="${H - 18}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
    });
    s += hdr(24, H - 14, 6, 17, false, 'male');
    return { w: W, h: H, svg: s };
  }


  if (slug === 'gps-neo6m' || /sensor-module-gps/.test(slug) || /neo-m[89]n|gps.*m[89]n/i.test(slug)) {
    // GY-GPS portrait front (photo audit): silver u-blox shield top-LEFT (white sticker, variant-parameterised),
    // cream ceramic PATCH ANTENNA top-right (~45% board width), u.FL socket between them, backup coin disc
    // bottom-centre, 4 castellated pins along the bottom edge (silk VCC RX TX GND; +PPS pad on M9N variants), 4 corner holes.
    const W = 150, H = 210;
    const sticker = /m9n/i.test(slug) ? 'NEO-M9N' : /m8n/i.test(slug) ? 'NEO-M8N-0-10' : 'NEO-6M';
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(12, 12, 3.6) + hole(W - 12, 12, 3.6) + hole(12, H - 12, 3.6) + hole(W - 12, H - 12, 3.6);
    s += `<rect x="12" y="14" width="62" height="62" rx="4" fill="url(#hw-rf-can)" stroke="#626A78" stroke-width="1.2"/>` +
      `<rect x="18" y="24" width="50" height="30" rx="2" fill="#F2F4F8" stroke="#C8CFD9"/>` +
      `<text x="43" y="40" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="7.5" font-weight="800">${sticker}</text>` +
      `<text x="43" y="50" text-anchor="middle" fill="#5A616E" font-family="sans-serif" font-size="4.6" font-weight="700">u-blox</text>` +
      `<rect x="80" y="22" width="58" height="58" rx="5" fill="#F0EBE0" stroke="#A69F8F" stroke-width="1.3"/>` +
      `<rect x="86" y="28" width="46" height="46" rx="3" fill="none" stroke="#C9B382" stroke-width="1.4"/>` +
      `<circle cx="109" cy="51" r="7" fill="none" stroke="#2E7D32" stroke-width="2.4"/><circle cx="109" cy="51" r="3" fill="url(#hw-gold)" stroke="#8A6112" stroke-width="0.6"/>` +
      `<circle cx="75" cy="30" r="6" fill="url(#hw-can-top)" stroke="#69717F"/><circle cx="75" cy="30" r="2.4" fill="#171A20"/>` +
      `<circle cx="75" cy="150" r="24" fill="url(#hw-can-top)" stroke="#69717F" stroke-width="1.2"/><circle cx="75" cy="150" r="17" fill="url(#hw-rf-can)"/>` +
      smdLed(30, 140, '#FF453A', true, 'PWR') + smd(30, 110, 12, 5, '#1D2027') + smd(108, 130, 12, 5, '#C88D48');
    const gpsPins = c.pins || [];
    const gpsSimW = (c.sim && c.sim.w) || W;
    const nPads = gpsPins.some((pp) => pp.pos && pp.pos[0] / gpsSimW > 0.75) ? 5 : 4; // M9N variants carry PPS at fraction .83 — draw its pad too (was missing)
    if (!inStudio && gpsPins.length) gpsPins.forEach((pp) => {
      if (!pp.pos) return;
      s += `<text x="${(pp.pos[0] / gpsSimW * W).toFixed(1)}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${esc(pp.id)}</text>`;
    });
    // Bottom castellated pads at data fractions x .30/.43/.56/.69 (+ .83 PPS on 5-pad variants) of the 150-wide canvas
    s += hdr(35, H - 14, nPads, 20, false, 'cast');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'rfid-rc522' || /sensor-module-rfid/.test(slug)) {
    // Real orientation (CU7, photo-verified): header along TOP edge (male in black housing),
    // electronics strip top ~35%, 3-turn loop antenna occupies lower 65%, holes inside loop field at bottom.
    const W = 150, H = 220;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += `<rect x="12" y="5" width="126" height="11" rx="2" fill="#17191E"/>` +
      hdr(16, 3, 8, 15, false, 'male') +
      (!inStudio ? ['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', '3.3V'].map((t, i) => `<text x="${23.5 + i * 15}" y="24" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${t}</text>`).join('') : ''); // silk west→east = SDA…3.3V (matches data pin pos)
    s += icChip(56, 34, 22, 22, 'RC522', '', 6, 'qfn');
    s += xtal(118, 28, 26, 12, '27.120', true);
    s += smd(24, 36, 12, 5, '#C88D48') + smd(24, 48, 12, 5, '#1D2027') + smd(100, 62, 12, 5, '#1D2027') + smd(84, 68, 12, 5, '#C88D48');
    // Antenna loop field lower 65%: single spiral impression, top-centre feed break + cap row
    for (let i = 0; i < 3; i++) {
      s += `<rect x="${14 + i * 8}" y="${96 + i * 8}" width="${122 - i * 16}" height="${104 - i * 16}" rx="${14 - i * 3}" fill="none" stroke="#4FA3FF" stroke-opacity=".85" stroke-width="2.2"/>`;
    }
    s += `<rect x="68" y="94" width="14" height="6" fill="url(#hw-pcb-blue)"/>` +
      [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${52 + i * 9}" y="100" width="6" height="4" rx="1" fill="#C88D48"/>`).join('');
    s += hole(24, 190, 4.5) + hole(W - 24, 190, 4.5);
    s += `<text x="${W / 2}" y="84" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="7" font-weight="800" opacity=".85">RFID-RC522</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ds3231') {
    // ZS-042 front (CU GPS audit): coin holder is on the UNDERSIDE — front shows DS3231 + AT24C32 + POWER LED,
    // 6-pin header on left short edge (32K SQW SCL SDA VCC GND), 4 unpopulated pads on right edge.
    const W = 200, H = 128;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += hole(24, 14, 4) + hole(W - 14, 14, 4) + hole(24, H - 14, 4) + hole(W - 14, H - 14, 4);
    s += icChip(62, 26, 52, 34, 'DS3231', 'SN', 8, 'soic') + icChip(66, 74, 42, 26, '24C32', '', 4, 'soic');
    s += smdLed(150, 40, '#FF453A', true, 'POWER');
    s += hdr(4, 24, 6, 13, true, 'male');
    if (!inStudio) {
      ['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND'].forEach((t, i) => {
        const cy = 24 + (i + 0.5) * 13;
        s += `<text x="16" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700" transform="rotate(90 16 ${cy})">${t}</text>`;
      });
      ['SCL', 'SDA', 'VCC', 'GND'].forEach((t, i) => {
        const cy = 34 + i * 18;
        s += `<circle cx="188" cy="${cy}" r="3" fill="#C8CFD9" stroke="#6E7785" stroke-width="0.5"/><text x="182" y="${cy + 2}" text-anchor="end" fill="#DDEBFF" font-family="monospace" font-size="4.6" font-weight="700">${t}</text>`;
      });
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sx1278' || slug === 'sim800l' || slug === 'w5500' || slug === 'sd-card-module' || slug === 'ft232r') {
    const W = 160, H = 180;
    if (slug === 'w5500') {
      // Generic W5500 module (photo audit): tiny GREEN board almost entirely covered by the RJ45 jack seen from
      // the TOP (etched top face + EMI slots; opening is only a thin strip on the front edge), pale-yellow
      // header housing along the south edge. Header centres x27+i*15 preserved for data pin dots.
      let s = pcbBoard(W, H, 'hw-pcb-green', 6);
      s += `<rect x="24" y="8" width="112" height="118" rx="3" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.3"/>` +
        `<rect x="34" y="34" width="12" height="44" rx="2" fill="#23262D"/><rect x="114" y="34" width="12" height="44" rx="2" fill="#23262D"/>` +
        `<rect x="36" y="40" width="8" height="3" fill="#9AA3B2"/><rect x="116" y="40" width="8" height="3" fill="#9AA3B2"/>` +
        `<rect x="34" y="8" width="92" height="15" fill="#101216"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${40 + i * 9.5}" y="19" width="6" height="3" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="37" y="11" width="8" height="5" rx="1" fill="#30D158"/><rect x="115" y="11" width="8" height="5" rx="1" fill="#FFD60A"/>` +
        `<text x="80" y="88" text-anchor="middle" fill="#6E7685" font-family="monospace" font-size="9" font-weight="700" transform="rotate(-90 80 88)">HanRun HR961160C</text>` +
        `<text x="22" y="148" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800">W5500</text>` +
        icChip(58, 130, 34, 20, 'W5500', '', 6, 'qfn') + xtal(104, 136, 18, 8) +
      `<rect x="18" y="158" width="124" height="10" rx="2" fill="#E8C97A" stroke="#8A6112"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${25 + i * 15}" y="168" width="4" height="10" fill="url(#hw-gold)"/>`).join('');
      if (!inStudio) ['3V3', 'GND', 'CS', 'SCK', 'MOSI', 'MISO', 'INT', 'RST'].forEach((t, i) => {
        s += `<text x="${27 + i * 15}" y="154" text-anchor="middle" fill="#D5F5DF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`;
      });
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sd-card-module') {
      // HW-125 style: brushed-steel push-push socket (slot opening + gold contact row, no text on socket),
      // 74LVC125A + AMS1117 labelled, 6-pin header bottom.
      let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
      s += `<rect x="24" y="12" width="112" height="96" rx="4" fill="url(#hw-rf-can)" stroke="#626A78" stroke-width="1.4"/>` +
        // Card slot = thin DARK opening across the TOP short edge; gold contact row just inside it
        `<rect x="28" y="13" width="104" height="7" rx="2" fill="#101216"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${38 + i * 11}" y="23" width="5" height="10" fill="url(#hw-gold)"/>`).join('') +
        (!inStudio ? ['GND', 'VCC', 'MISO', 'MOSI', 'SCK', 'CS'].map((t, i) => `<text x="${40 + i * 16}" y="${H - 20}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${t}</text>`).join('') : '') +
        icChip(36, 122, 42, 24, 'LVC125', '', 6, 'soic') +
        `<rect x="96" y="124" width="26" height="18" rx="2" fill="url(#hw-ic)"/><text x="109" y="135" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="6">1117</text>` +
        hdr(32, H - 14, 6, 16, false, 'male');
      return { w: W, h: H, svg: s };
    }
    if (slug === 'ft232r') {
      // SparkFun FT232R Breakout 12731 (canonical): RED board, Micro-B, BLACK slide switch under USB (VCC/3.3V),
      // SSOP-28 FT232RL, polyfuse F, castellated bottom pads RX GND RX-I TX-O 3.3V TX, TX/RX LEDs.
      let s = pcbBoard(W, H, 'hw-pcb-red', 6);
      s += usb(W / 2 - 20, -3, 40, 28, 'micro-top') +
        `<rect x="68" y="28" width="24" height="12" rx="2" fill="#17191E"/><rect x="72" y="30" width="10" height="8" rx="1" fill="#454C59"/>` +
        (!inStudio ? `<text x="64" y="37" text-anchor="end" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="700">3.3V</text><text x="96" y="37" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="700">VCC</text>` : '') +
        icChip(48, 58, 64, 48, 'FT232RL', 'FTDI', 14, 'tssop') +
        `<rect x="26" y="118" width="14" height="8" rx="2" fill="url(#hw-gold)"/><text x="33" y="124.5" text-anchor="middle" fill="#3B2906" font-family="monospace" font-size="5.5" font-weight="800">F</text>` +
        smdLed(28, 72, '#FF9F0A', running, 'TX') + smdLed(28, 88, '#30D158', false, 'RX');
      if (!inStudio) ['RX', 'GND', 'RX-I', 'TX-O', '3.3V', 'TX'].forEach((t, i) => {
        s += `<text x="${40 + i * 16}" y="${H - 18}" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5" font-weight="700">${t}</text>`;
      });
      s += hdr(32, H - 14, 6, 16, false, 'cast');
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sx1278') {
      // Ra-02 (Ai-Thinker V1.1): 17x16mm SMD-16, 8 castellated pads/side (hdr centres y35+i*18 = data pins),
      // ANT unnumbered testpad (128,44), IPEX Gen-1 socket at antenna-end corner ⚠ (population conflicts §6.3).
      let s = pcbBoard(W, H, 'hw-pcb-black', 6);
      s += `<rect x="30" y="36" width="100" height="96" rx="4" fill="#17191E" stroke="#3A4048" stroke-width="1.3"/>` +
        `<text x="80" y="72" text-anchor="middle" fill="#E6ECF2" font-family="sans-serif" font-size="12" font-weight="800">Ra-02</text>` +
        `<text x="80" y="88" text-anchor="middle" fill="#9DA3AD" font-family="sans-serif" font-size="8">Ai-Thinker</text>` +
        `<text x="80" y="102" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="6.5">ISM:410-525MHz</text>` +
        `<text x="80" y="114" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="6.5">PA:+20dBm LoRa/FSK/OOK</text>` +
        `<circle cx="118" cy="22" r="7" fill="#C8CFD9" stroke="#7B8392"/><circle cx="118" cy="22" r="2.8" fill="#171A21"/>` +
        `<rect x="124" y="40" width="8" height="8" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.5"/>` +
        hdr(4, 26, 8, 18, true, 'cast') + hdr(W - 12, 26, 8, 18, true, 'cast');
      return { w: W, h: H, svg: s };
    }
    // SIM800L (photo audit): WHITE SIMCom sticker label on the can (red logo block, P/N + IMEI lines, QR square
    // SE), gold u.FL north of can, SIM holder as flat outline, ONE scored bulk cap, NET/PWR LEDs adjacent SW,
    // 5-pin header centres x48+i*20 matching data pin dots (was offset 10px west with a fake black QR + dup cap).
    let s = pcbBoard(W, H, 'hw-pcb-red', 6);
    s += `<rect x="22" y="26" width="100" height="92" rx="4" fill="#E8ECF2" stroke="#626A78" stroke-width="1.3"/>` +
      `<rect x="30" y="34" width="26" height="12" rx="1" fill="#D9342B"/><circle cx="35" cy="40" r="1.6" fill="#FFFFFF"/><circle cx="41" cy="40" r="1.6" fill="#FFFFFF"/><circle cx="47" cy="40" r="1.6" fill="#FFFFFF"/>` +
      `<text x="88" y="52" text-anchor="middle" fill="#1C212B" font-family="sans-serif" font-size="11" font-weight="800">SIM800L</text>` +
      `<rect x="30" y="62" width="44" height="3" fill="#7B8392"/><rect x="30" y="68" width="36" height="3" fill="#7B8392"/><rect x="30" y="74" width="40" height="3" fill="#7B8392"/>` +
      `<text x="30" y="86" fill="#464E5D" font-family="monospace" font-size="3.5">IMEI: 86xxxxxxxxxxxxxx</text>` +
      `<rect x="96" y="80" width="20" height="20" fill="#FFFFFF" stroke="#17191E"/><rect x="98" y="82" width="5" height="5" fill="#17191E"/><rect x="108" y="82" width="5" height="5" fill="#17191E"/><rect x="98" y="92" width="5" height="5" fill="#17191E"/><rect x="106" y="90" width="4" height="4" fill="#17191E"/><rect x="111" y="96" width="3" height="3" fill="#17191E"/>` +
      `<circle cx="140" cy="20" r="6" fill="url(#hw-gold)" stroke="#75520D"/><circle cx="140" cy="20" r="2.4" fill="#171A21"/>` +
      `<rect x="128" y="52" width="26" height="36" rx="2" fill="none" stroke="#7B8392" stroke-width="1.4"/>` +
      smdLed(34, 134, '#FF453A', running, 'NET') + smdLed(52, 134, '#30D158', true, 'PWR') +
      `<circle cx="138" cy="124" r="11" fill="#23262D" stroke="#68707E"/><path d="M132 124 H144 M138 118 V130" stroke="#C8CFD9" stroke-width="1.4"/>`;
    if (!inStudio) ['VCC', 'GND', 'TXD', 'RXD', 'RST'].forEach((t, i) => {
      s += `<text x="${48 + i * 20}" y="${H - 18}" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="700">${t}</text>`;
    });
    s += hdr(38, H - 14, 5, 20, false, 'male');
    return { w: W, h: H, svg: s };
  }

  if (String(slug).startsWith('breadboard-')) {
    const is170 = slug === 'breadboard-170', is400 = slug === 'breadboard-400';
    const W = is170 ? 150 : is400 ? 200 : 280, H = is170 ? 110 : 130;
    const cols = is170 ? 10 : is400 ? 14 : 24;
    let s = `<rect x="4" y="6" width="${W - 8}" height="${H - 12}" rx="8" fill="#EEF0F4" stroke="#B8C0CC" stroke-width="1.4"/>` +
      (is170 ? '' : `<line x1="16" y1="13" x2="${W - 16}" y2="13" stroke="#D9342B" stroke-width="2"/><line x1="16" y1="34" x2="${W - 16}" y2="34" stroke="#1F6ED4" stroke-width="2"/>` +
      `<line x1="16" y1="96" x2="${W - 16}" y2="96" stroke="#D9342B" stroke-width="2"/><line x1="16" y1="117" x2="${W - 16}" y2="117" stroke="#1F6ED4" stroke-width="2"/>`) +
      `<rect x="16" y="60" width="${W - 32}" height="10" rx="3" fill="#D5DAE3"/>`;
    for (let c2 = 0; c2 < cols; c2++) for (let r2 = 0; r2 < 5; r2++) {
      const x = 22 + c2 * 10;
      s += `<rect x="${x}" y="${32 + r2 * 5.2}" width="3" height="3" fill="#2C303A"/><rect x="${x}" y="${74 + r2 * 5.2}" width="3" height="3" fill="#2C303A"/>`;
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'dfplayer-mini') {
    // DFPlayer Mini (DFR0299): square 20x20 black board, microSD slot covers ~2/3 of face with contact slits + latch
    // window, semicircular top-edge notch, tiny LED + 4 gold test pads top, 16 octagonal pads 8/side (silk only in diagrams).
    const W = 160, H = 160;
    let s = pcbBoard(W, H, 'hw-pcb-black', 6);
    s += `<circle cx="80" cy="2" r="9" fill="#101216" stroke="#3A4048"/>` +
      // TF socket (photo audit): BRIGHT SILVER metal covering most of the face, contact windows along its north
      // interior, slit pairs + east latch lever, embossed logo; name silk in the NORTH strip, west-of-centre LED
      `<rect x="14" y="52" width="132" height="98" rx="3" fill="url(#hw-metal-v)" stroke="#69717F" stroke-width="1.3"/>` +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<rect x="${24 + i * 12}" y="58" width="6" height="12" fill="#3A4048"/>`).join('') +
      `<rect x="36" y="80" width="4" height="26" rx="2" fill="#17191E"/><rect x="48" y="80" width="4" height="26" rx="2" fill="#17191E"/>` +
      `<rect x="92" y="80" width="4" height="26" rx="2" fill="#17191E"/><rect x="104" y="80" width="4" height="26" rx="2" fill="#17191E"/>` +
      `<rect x="122" y="92" width="16" height="30" rx="2" fill="#17191E"/><polygon points="126,97 134,101 130,113 124,105" fill="#565E6C"/>` +
      `<text x="80" y="130" text-anchor="middle" fill="#6E7685" font-family="sans-serif" font-size="7" font-weight="700" opacity=".8">DFPlayer</text>` +
      `<text x="80" y="36" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="10" font-weight="800">DFPlayer Mini</text>` +
      `<ellipse cx="58" cy="24" rx="5" ry="3" fill="${running ? '#FF453A' : '#C2554F'}"/>` +
      [24, 34, 44].map((tx) => `<rect x="${tx}" y="14" width="6" height="4" fill="url(#hw-gold)"/>`).join('') +
      [104, 114, 124, 134].map((tx) => `<rect x="${tx}" y="14" width="4" height="5" fill="#C8CFD9"/>`).join('');
    s += hdr(1, 24, 8, 16, true, 'cast') + hdr(W - 9, 24, 8, 16, true, 'cast');
    if (!inStudio) {
      const dfL = ['VCC', 'RX', 'TX', 'DAC_R', 'DAC_L', 'SPK_1', 'GND', 'SPK_2'];
      const dfR = ['BUSY', 'USB-', 'USB+', 'ADKEY_2', 'ADKEY_1', 'IO_2', 'GND', 'IO_1'];
      dfL.forEach((t, i) => { const cy = 24 + (i + 0.5) * 16; s += `<text x="12" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.4" font-weight="700" transform="rotate(90 12 ${cy})">${t}</text>`; });
      dfR.forEach((t, i) => { const cy = 24 + (i + 0.5) * 16; s += `<text x="${W - 12}" y="${cy}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="4.4" font-weight="700" transform="rotate(90 ${W - 12} ${cy})">${t}</text>`; });
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'lm2596-module') {
    // Bare blue buck module (photo audit): silver-sleeve caps at FAR WEST/EAST ends w/ top print, LM2596S TO-263
    // w/ silver tab + 5 south gull leads, SS34 diode, square inductor w/ raised inset disc '470', blue 3296 pot w/ BRASS
    // screw on north edge, corner plated holes labelled BESIDE each hole (2 per short edge).
    const W = 200, H = 98;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 6);
    s += hole(10, 10, 3.5) + hole(W - 10, 10, 3.5) + hole(10, H - 10, 3.5) + hole(W - 10, H - 10, 3.5);
    s += `<circle cx="27" cy="49" r="17" fill="#C8CFD9" stroke="#7B8392"/><circle cx="27" cy="49" r="11" fill="#E8ECF2"/>` +
      `<text x="27" y="47" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="6.5" font-weight="800">100</text>` +
      `<text x="27" y="56" text-anchor="middle" fill="#464E5D" font-family="sans-serif" font-size="4.5" font-weight="700">50V RVT</text>` +
      `<circle cx="173" cy="49" r="19" fill="#C8CFD9" stroke="#7B8392"/><circle cx="173" cy="49" r="12" fill="#E8ECF2"/>` +
      `<text x="173" y="47" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="6.5" font-weight="800">220</text>` +
      `<text x="173" y="56" text-anchor="middle" fill="#464E5D" font-family="sans-serif" font-size="4.5" font-weight="700">35V RVT</text>` +
      `<rect x="52" y="35" width="40" height="28" rx="2" fill="#17191E" stroke="#3A4048"/>` +
      `<text x="72" y="53" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="6" font-weight="700">LM2596S</text>` +
      `<rect x="92" y="38" width="10" height="22" fill="url(#hw-metal-h)"/>` +
      [0, 1, 2, 3, 4].map((i) => `<rect x="${56 + i * 7}" y="63" width="4" height="7" fill="url(#hw-metal-h)"/>`).join('') +
      `<rect x="56" y="80" width="22" height="10" rx="1.5" fill="#17191E"/><text x="67" y="88" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="5.5" font-weight="700">SS34</text>` +
      `<rect x="104" y="28" width="44" height="44" rx="4" fill="#23262D" stroke="#4A515C"/>` +
      `<circle cx="126" cy="50" r="13" fill="#2A2F3A" stroke="#3A4048"/><text x="126" y="54" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="9" font-weight="700">470</text>` +
      `<rect x="104" y="4" width="20" height="14" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="118" cy="11" r="4" fill="url(#hw-gold)" stroke="#75520D"/><path d="M115 11 H121" stroke="#5E430C" stroke-width="1.2"/>` +
      (!inStudio ? `<text x="20" y="14" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">IN+</text><text x="20" y="94" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">IN−</text>` +
        `<text x="180" y="14" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">OUT+</text><text x="180" y="94" text-anchor="end" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="800">OUT−</text>` : '');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'solar-panel' || slug.startsWith('solar-panel-')) {
    // Hobby epoxy solar panel (photo audit): pale clear-epoxy edge (NO metal frame), LONG cell strips running
    // the panel length with fine horizontal finger gridlines, red(+)/black(−) leads exiting the bottom edge.
    const W = 220, H = 160;
    let s = `<rect x="6" y="6" width="208" height="132" rx="6" fill="#D8E2EE" stroke="#9AA3B2" stroke-width="1.2"/>`;
    // Large panels (≥10W / 18V) are aluminium-FRAMED with a junction box — not bare epoxy hobby panels
    if (parseFloat(specVal(c, 'power') || '0') >= 10 || /18V/.test(specVal(c, 'voltage') || ''))
      s = `<rect x="2" y="2" width="216" height="156" rx="8" fill="#C8CFD9" stroke="#7B8392"/>` + s +
        `<rect x="92" y="126" width="36" height="16" rx="2" fill="#17191E" opacity=".85"/>`;
    for (let col = 0; col < 5; col++) {
      const cx = 14 + col * 39;
      s += `<rect x="${cx}" y="14" width="34" height="116" fill="#1B3A8F" stroke="#0E2560" stroke-width="1"/>` +
        [0, 1, 2, 3, 4, 5].map((i) => `<line x1="${cx + 2}" y1="${22 + i * 18}" x2="${cx + 32}" y2="${22 + i * 18}" stroke="#7FA3E8" stroke-width="0.9" opacity=".55"/>`).join('');
    }
    s += `<path d="M84 138 V152" stroke="#D9342B" stroke-width="4" stroke-linecap="round"/><path d="M136 138 V152" stroke="#23262D" stroke-width="4" stroke-linecap="round"/>` +
      (!inStudio ? `<text x="76" y="156" fill="#D9342B" font-family="monospace" font-size="8" font-weight="800">+</text><text x="142" y="156" fill="#9DA3AD" font-family="monospace" font-size="8" font-weight="800">−</text>` : '');
    return { w: W, h: H, svg: s };
  }

  /* ================= 6a. BATCH 29 MODULES ================= */
  if (slug === 'scd41-co2-sensor') {
    // Sensirion SCD41 adapter: blue PCB, white sensor cap with twin vents top-centre, 4 castellated pads south.
    const W = 120, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += `<rect x="34" y="12" width="52" height="46" rx="7" fill="#E8ECF2" stroke="#9AA3B2" stroke-width="1"/>` +
      `<rect x="40" y="18" width="40" height="34" rx="5" fill="#D8DEE8" stroke="#B4BCC9" stroke-width="0.8"/>` +
      `<circle cx="52" cy="35" r="4" fill="#3A4048"/><circle cx="68" cy="35" r="4" fill="#3A4048"/>` +
      `<rect x="44" y="44" width="32" height="3" rx="1.5" fill="#8C94A3"/>` +
      icChip(14, 66, 26, 15, 'SCD41', '', 3, 'soic') +
      smd(92, 66, 12, 6, '#C88D48') +
      hdr(13, 88, 4, 25, false, 'cast');
    if (!inStudio) s += `<text x="60" y="76" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">SCD41 CO₂</text>` +
      [['VCC', 25], ['GND', 50], ['SCL', 75], ['SDA', 100]].map(([pl, lx]) => `<text x="${lx}" y="84" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bh1750-lux-sensor') {
    // GY-302: dark board, white epoxy light window west with BH1750 die behind, 5 pads south incl ADDR.
    const W = 120, H = 95;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += `<rect x="12" y="12" width="36" height="30" rx="4" fill="#F2F5FA" stroke="#B4BCC9"/>` +
      `<rect x="17" y="17" width="26" height="20" rx="2" fill="#D8DEE8"/>` +
      `<rect x="20" y="21" width="20" height="2.4" fill="#8C94A3"/><rect x="20" y="26" width="20" height="2.4" fill="#8C94A3"/><rect x="20" y="31" width="20" height="2.4" fill="#8C94A3"/>` +
      icChip(62, 16, 36, 22, 'BH1750', '', 4, 'soic') +
      smd(64, 52, 14, 6, '#1D2027') +
      hdr(8, 82, 5, 22, false, 'cast');
    if (!inStudio) s += `<text x="30" y="56" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6.5" font-weight="800">GY-302</text>` +
      [['VCC', 20], ['GND', 42], ['SCL', 64], ['SDA', 86], ['ADDR', 108]].map(([pl, lx]) => `<text x="${lx}" y="78" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mlx90614-ir-thermometer') {
    // GY-906: blue module, TO-39 steel can with dark thermopile window facing up, regulator west.
    const W = 120, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += `<circle cx="62" cy="36" r="21" fill="url(#hw-can-top)" stroke="#69717F" stroke-width="1.2"/>` +
      `<circle cx="62" cy="36" r="15" fill="#C8CFD9" stroke="#7B8392" stroke-width="0.8"/>` +
      `<circle cx="62" cy="36" r="8.5" fill="#101216"/>` +
      `<ellipse cx="56" cy="29" rx="5" ry="3" fill="#FFFFFF" opacity=".35"/>` +
      icChip(14, 62, 26, 15, '', '', 2, 'soic') + smd(88, 64, 13, 6, '#C88D48') +
      hdr(13, 88, 4, 25, false, 'cast');
    if (!inStudio) s += `<text x="60" y="68" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">MLX90614</text>` +
      [['VCC', 25], ['GND', 50], ['SCL', 75], ['SDA', 100]].map(([pl, lx]) => `<text x="${lx}" y="84" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'as5600-rotary-encoder') {
    // AS5600 breakout: SOIC chip centre inside dashed magnet-alignment circle, caps + LED, 5 pads south.
    const W = 120, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += `<circle cx="60" cy="38" r="21" fill="none" stroke="#DDEBFF" stroke-width="1.4" stroke-dasharray="4 3" opacity=".8"/>` +
      icChip(43, 25, 34, 26, 'AS5600', '', 4, 'soic') +
      smd(16, 66, 13, 6, '#C88D48') + smd(92, 66, 13, 6, '#1D2027') + smdLed(100, 14, '#30D158', true) +
      hdr(6, 88, 5, 22, false, 'cast');
    if (!inStudio) s += `<text x="60" y="80" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6.5" font-weight="800">AS5600</text>` +
      [['VCC', 18], ['GND', 40], ['SCL', 62], ['SDA', 84], ['OUT', 106]].map(([pl, lx]) => `<text x="${lx}" y="84" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'vs1838b-ir-receiver') {
    // VS1838B: black epoxy slab, silver shield band on top half, smoked window, 3 flat legs OUT/GND/VCC.
    const W = 64, H = 84;
    let s = `<rect x="12" y="74" width="6" height="10" fill="url(#hw-metal-h)"/><rect x="29" y="74" width="6" height="10" fill="url(#hw-metal-h)"/><rect x="45" y="74" width="6" height="10" fill="url(#hw-metal-h)"/>` +
      `<rect x="10" y="4" width="44" height="72" rx="9" fill="#17191E" stroke="#3A4048" stroke-width="1.2"/>` +
      `<path d="M10 13 a9 9 0 0 1 9-9 h26 a9 9 0 0 1 9 9 v18 H10 Z" fill="url(#hw-metal-h)" stroke="#69717F" stroke-width="0.8"/>` +
      `<rect x="23" y="12" width="18" height="13" rx="3" fill="#2B2F37" stroke="#454C59" stroke-width="0.7"/>` +
      `<rect x="14" y="40" width="36" height="30" rx="5" fill="#101216"/>`;
    if (!inStudio) s += `<text x="32" y="58" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="6" font-weight="700">VS1838B</text>` +
      `<text x="16" y="82" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="5">OUT</text><text x="32" y="82" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="5">GND</text><text x="48" y="82" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="5">VCC</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ina3221-power-monitor') {
    // Triple-channel monitor board: 3 green screw-terminal pairs east (VIN± per channel), INA3221 centre.
    const W = 170, H = 140;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += screwBlock(136, 12, 2, true, '#1F8A4C') + screwBlock(136, 56, 2, true, '#1F8A4C') + screwBlock(136, 100, 2, true, '#1F8A4C') +
      icChip(38, 44, 46, 30, 'INA3221', '', 5, 'soic') +
      smd(30, 88, 16, 7, '#181A20') + smd(92, 88, 16, 7, '#181A20') + smd(30, 102, 16, 7, '#181A20') + smd(92, 102, 16, 7, '#181A20') +
      hdr(10, 128, 4, 22, false, 'cast');
    if (!inStudio) s += `<text x="58" y="34" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800">INA3221</text>` +
      `<text x="128" y="26" text-anchor="end" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">CH1</text><text x="128" y="70" text-anchor="end" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">CH2</text><text x="128" y="114" text-anchor="end" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">CH3</text>` +
      [['VCC', 22], ['GND', 44], ['SCL', 66], ['SDA', 88]].map(([pl, lx]) => `<text x="${lx}" y="124" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'mt3608-boost-module') {
    // Red MT3608 boost: square shielded inductor east, SOT-23-6 chip, blue trimpot north, gold edge pads.
    const W = 170, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += hole(10, 10, 3.5) + hole(W - 10, 10, 3.5) + hole(10, H - 10, 3.5) + hole(W - 10, H - 10, 3.5) +
      `<rect x="104" y="26" width="44" height="44" rx="4" fill="#23262D" stroke="#4A515C"/>` +
      `<circle cx="126" cy="48" r="12" fill="#2A2F3A" stroke="#3A4048"/><text x="126" y="52" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="8" font-weight="700">470</text>` +
      icChip(54, 40, 24, 16, 'MT3608', '', 3, 'soic') +
      `<circle cx="38" cy="64" r="10" fill="#C8CFD9" stroke="#7B8392"/><circle cx="38" cy="64" r="6" fill="#E8ECF2"/>` +
      `<rect x="20" y="4" width="20" height="14" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="30" cy="11" r="4" fill="url(#hw-gold)" stroke="#75520D"/>` +
      smd(88, 80, 14, 6, '#1D2027') + smdLed(146, 80, '#30D158', true) +
      `<circle cx="20" cy="32" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/><circle cx="20" cy="68" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/>` +
      `<circle cx="150" cy="32" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/><circle cx="150" cy="68" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/>`;
    if (!inStudio) s += `<text x="20" y="22" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="6.5" font-weight="800">IN+</text><text x="20" y="82" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="6.5" font-weight="800">IN−</text>` +
      `<text x="150" y="22" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="6.5" font-weight="800">OUT+</text><text x="150" y="82" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="6.5" font-weight="800">OUT−</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ams1117-33-module') {
    // Black AMS1117-3.3 board: SOT-223 with tab north, two silver radial caps, red power LED.
    const W = 130, H = 90;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<rect x="54" y="16" width="24" height="16" rx="2" fill="url(#hw-metal-v)" stroke="#69717F"/>` +
      `<circle cx="66" cy="24" r="3" fill="#2B2F37"/>` +
      `<rect x="48" y="30" width="36" height="30" rx="2" fill="#17191E" stroke="#3A4048"/>` +
      `<circle cx="26" cy="42" r="13" fill="#C8CFD9" stroke="#7B8392"/><circle cx="26" cy="42" r="8" fill="#E8ECF2"/>` +
      `<circle cx="108" cy="42" r="13" fill="#C8CFD9" stroke="#7B8392"/><circle cx="108" cy="42" r="8" fill="#E8ECF2"/>` +
      smdLed(66, 68, '#FF453A', true) +
      hdr(12, 78, 4, 26, false, 'male');
    if (!inStudio) s += `<text x="66" y="50" text-anchor="middle" fill="#F2F5FA" font-family="monospace" font-size="5.5" font-weight="700">AMS1117-3.3</text>` +
      [['VIN', 25], ['GND', 52], ['VOUT', 79], ['GND', 106]].map(([pl, lx]) => `<text x="${lx}" y="74" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bss138-level-shifter') {
    // 4-ch BSS138 translator: twin SOT-23 MOSFET rows, pull-up resistor banks, 12-pad single row south.
    const W = 200, H = 115;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += icChip(28, 26, 30, 18, 'BSS138', '', 3, 'soic') + icChip(118, 26, 30, 18, 'BSS138', '', 3, 'soic') +
      smd(74, 30, 30, 8, '#181A20') + smd(74, 48, 30, 8, '#181A20') + smd(164, 30, 30, 8, '#181A20') + smd(164, 48, 30, 8, '#181A20') +
      smd(74, 66, 30, 8, '#181A20') + smd(164, 66, 30, 8, '#181A20') +
      hdr(6, 100, 12, 16, false, 'cast');
    if (!inStudio) s += `<text x="100" y="18" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7.5" font-weight="800">BSS138 LEVEL SHIFTER</text>` +
      [['LVB', 14], ['HVB', 30], ['GNDB', 46], ['GNDH', 62], ['LV1', 78], ['HV1', 94], ['LV2', 110], ['HV2', 126], ['LV3', 142], ['HV3', 158], ['LV4', 174], ['HV4', 190]].map(([pl, lx]) => `<text x="${lx}" y="96" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'nrf24l01-module') {
    // nRF24L01+ module: black PCB, gold meander PCB antenna north, shield can centre, 8-pin header south.
    const W = 150, H = 175;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<rect x="18" y="8" width="114" height="54" rx="3" fill="#0C0E13"/>` +
      `<path d="M30 56 V16 H122 V24 H42 V32 H110 V40 H54 V48 H98" fill="none" stroke="url(#hw-gold)" stroke-width="3.2" stroke-linecap="square" opacity=".95"/>` +
      `<rect x="42" y="68" width="66" height="46" rx="3" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<text x="75" y="88" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="9" font-weight="800">nRF24L01+</text>` +
      `<text x="75" y="102" text-anchor="middle" fill="#464E5D" font-family="sans-serif" font-size="6.5" font-weight="700">2.4GHz TRANSCEIVER</text>` +
      smd(20, 124, 13, 6, '#C88D48') + smd(118, 124, 13, 6, '#1D2027') +
      hdr(8, 160, 8, 17, false, 'female');
    if (!inStudio) s += [['GND', 16], ['VCC', 33], ['CE', 50], ['CSN', 67], ['SCK', 84], ['MOSI', 101], ['MISO', 118], ['IRQ', 135]].map(([pl, lx]) => `<text x="${lx}" y="156" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'hc-12-module') {
    // HC-12: black module, etched shield can centre, coiled spring antenna soldered at north edge.
    const W = 120, H = 155;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<path d="M54 58 q12-8 0-16 q-12-8 0-16 q12-8 0-16" fill="none" stroke="url(#hw-metal-v)" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M66 58 q12-8 0-16 q-12-8 0-16 q12-8 0-16" fill="none" stroke="url(#hw-metal-v)" stroke-width="3" stroke-linecap="round"/>` +
      `<rect x="22" y="60" width="76" height="56" rx="3" fill="url(#hw-rf-can)" stroke="#68707E"/>` +
      `<text x="60" y="86" text-anchor="middle" fill="#242933" font-family="sans-serif" font-size="13" font-weight="800">HC-12</text>` +
      `<text x="60" y="102" text-anchor="middle" fill="#464E5D" font-family="sans-serif" font-size="7" font-weight="700">433MHz SERIAL</text>` +
      smdLed(102, 126, '#FF453A', true) +
      hdr(9, 140, 5, 18, false, 'female');
    if (!inStudio) s += `<text x="84" y="16" fill="#FFFFFF" font-family="monospace" font-size="6" font-weight="700">ANT</text>` +
      [['VCC', 18], ['GND', 36], ['RXD', 54], ['TXD', 72], ['SET', 90]].map(([pl, lx]) => `<text x="${lx}" y="136" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join(''); // ANT is the north spring pad, not a 6th header pin
    return { w: W, h: H, svg: s };
  }

  if (slug === 'a4988-stepper-driver') {
    // Pololu-format A4988 carrier: black PCB, QFN chip centre, brass current-limit pot, pin fields both sides.
    const W = 150, H = 170;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += icChip(55, 62, 40, 44, 'A4988', '', 8, 'qfn') +
      `<rect x="10" y="84" width="18" height="14" rx="2" fill="#1F6ED4" stroke="#0F3C7A"/><circle cx="19" cy="91" r="4.5" fill="url(#hw-gold)" stroke="#75520D"/>` +
      `<circle cx="126" cy="40" r="12" fill="#C8CFD9" stroke="#7B8392"/><circle cx="126" cy="40" r="7.5" fill="#E8ECF2"/>` +
      `<circle cx="24" cy="140" r="12" fill="#C8CFD9" stroke="#7B8392"/><circle cx="24" cy="140" r="7.5" fill="#E8ECF2"/>` +
      hdr(4, 6, 8, 19, true, 'solder') + hdr(138, 6, 8, 19, true, 'solder');
    if (!inStudio) s += `<text x="75" y="124" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800">A4988</text>` +
      `<text x="75" y="134" text-anchor="middle" fill="#C8CFD9" font-family="sans-serif" font-size="5.5">RST—SLP jumper on top</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'stlink-v2-programmer') {
    // ST-LINK/V2 dongle: black stick, USB-A plug west, white silk, red LED, 6-way socket east.
    const W = 170, H = 64;
    let s = `<rect x="30" y="12" width="112" height="40" rx="9" fill="#17191E" stroke="#3A4048" stroke-width="1.2"/>` +
      `<rect x="6" y="19" width="30" height="26" rx="2" fill="url(#hw-metal-h)" stroke="#5B6270"/>` +
      `<rect x="6" y="24" width="5" height="16" rx="1" fill="#101216"/><rect x="11" y="29" width="10" height="6" rx="1" fill="#E8ECF2"/>` +
      `<rect x="98" y="22" width="68" height="20" rx="3" fill="#0C0E13" stroke="#3A4048"/>` +
      [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${101 + i * 12}" y="29" width="6" height="6" rx="1" fill="#101216" stroke="#565E6C" stroke-width="0.5"/>`).join('') +
      `<circle cx="48" cy="32" r="3" fill="#FF453A"/>`;
    if (!inStudio) s += `<text x="72" y="36" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="9" font-weight="800">ST-LINK/V2</text>` +
      [['SWCLK', 104], ['SWDIO', 116], ['SWO', 128], ['GND', 140], ['3V3', 152], ['RST', 164]].map(([pl, lx]) => `<text x="${lx}" y="18" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'cp2102-usb-ttl') {
    // CP2102N dongle: USB-C north, QFN bridge chip, 6-pin male header south with silk labels.
    const W = 140, H = 105;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += usb(56, -2, 28, 20, 'usb-c') +
      icChip(52, 36, 36, 28, 'CP2102N', '', 6, 'qfn') +
      smd(20, 44, 13, 6, '#C88D48') + smd(108, 44, 13, 6, '#1D2027') + smdLed(124, 18, '#30D158', true) +
      hdr(10, 90, 6, 20, false, 'male');
    if (!inStudio) s += `<text x="70" y="82" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">USB-TTL CP2102</text>` +
      [['TXD', 20], ['RXD', 40], ['VCC', 60], ['GND', 80], ['DTR', 100], ['CTS', 120]].map(([pl, lx]) => `<text x="${lx}" y="86" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'tp5100-charger-module') {
    // TP5100 charger: green PCB, SOIC-16 chip, shielded inductor, 1S/2S slide switch, status LEDs.
    const W = 170, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-green', 7);
    s += icChip(58, 32, 44, 26, 'TP5100', '', 8, 'soic') +
      `<rect x="116" y="28" width="32" height="32" rx="4" fill="#23262D" stroke="#4A515C"/>` +
      `<circle cx="132" cy="44" r="10" fill="#2A2F3A" stroke="#3A4048"/>` +
      `<rect x="70" y="70" width="24" height="13" rx="2" fill="#C8CFD9" stroke="#7B8392"/><rect x="74" y="73" width="8" height="7" fill="#3A4048"/>` +
      smdLed(30, 50, '#FF453A', true) + smdLed(30, 64, '#30D158', false) +
      `<circle cx="20" cy="32" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/><circle cx="20" cy="68" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/>` +
      `<circle cx="150" cy="32" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/><circle cx="150" cy="68" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/>`;
    if (!inStudio) s += `<text x="20" y="22" text-anchor="middle" fill="#DFF5E3" font-family="sans-serif" font-size="6.5" font-weight="800">IN+</text><text x="20" y="82" text-anchor="middle" fill="#DFF5E3" font-family="sans-serif" font-size="6.5" font-weight="800">IN−</text>` +
      `<text x="150" y="22" text-anchor="middle" fill="#DFF5E3" font-family="sans-serif" font-size="6.5" font-weight="800">BAT+</text><text x="150" y="82" text-anchor="middle" fill="#DFF5E3" font-family="sans-serif" font-size="6.5" font-weight="800">BAT−</text>` +
      `<text x="82" y="66" text-anchor="middle" fill="#DFF5E3" font-family="monospace" font-size="5.5" font-weight="700">1S · 2S</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'gc9a01-round-tft') {
    // GC9A01 round module: black circular bezel, circular IPS glass with gauge demo, west pin rail.
    const W = 190, H = 190;
    let s = `<rect x="0" y="16" width="24" height="158" rx="4" fill="#17191E" stroke="#3A4048"/>` +
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<circle cx="12" cy="${26 + i * 18}" r="4.6" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.7"/>`).join('') +
      `<g transform="translate(-8 0)"><circle cx="108" cy="95" r="88" fill="#101216" stroke="#3A4048" stroke-width="1.5"/>` +
      `<circle cx="108" cy="95" r="76" fill="url(#hw-pcb-navy)" stroke="#454C59"/>` +
      `<path d="M48 128 A68 68 0 0 1 168 128" fill="none" stroke="#FF9F0A" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M58 128 A58 58 0 0 1 158 128" fill="none" stroke="#30D158" stroke-width="5" stroke-linecap="round"/>` +
      `<line x1="108" y1="128" x2="140" y2="86" stroke="#FF453A" stroke-width="4" stroke-linecap="round"/><circle cx="108" cy="128" r="6" fill="#E8ECF2"/>` +
      `<text x="108" y="152" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="800">240×240</text>` +
      (st.tftOps ? `<clipPath id="gc9clip"><circle cx="108" cy="95" r="74"/></clipPath><g clip-path="url(#gc9clip)">${tftOpsSvg(st.tftOps, 34, 21, 148, 148)}</g>` : '') + `</g>`;
    if (!inStudio) s += [['VCC', 26], ['GND', 44], ['CS', 62], ['RST', 80], ['DC', 98], ['MOSI', 116], ['SCK', 134], ['LED', 152]].map(([pl, py]) => `<text x="30" y="${py + 3}" fill="#9DA3AD" font-family="monospace" font-size="6" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max31865-pt100') {
    // GY-MAX31865: red board, SOIC converter west, green PT100 screw pair east, 6-pin SPI header south.
    const W = 150, H = 115;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += screwBlock(118, 4, 2, true, '#1F8A4C') +
      icChip(16, 28, 42, 28, 'MAX31865', '', 4, 'soic') +
      smd(70, 34, 14, 6, '#C88D48') + smd(92, 34, 14, 6, '#1D2027') + smdLed(92, 18, '#30D158', true) +
      hdr(9, 100, 6, 19, false, 'cast');
    if (!inStudio) s += `<text x="58" y="72" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="7.5" font-weight="800">MAX31865 PT100</text>` +
      [['VIN', 18], ['GND', 37], ['SCLK', 56], ['SDO', 75], ['SDI', 94], ['CS', 113]].map(([pl, lx]) => `<text x="${lx}" y="96" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pn532-nfc-module') {
    // Elechouse PN532 V4 (verified form): RED square ~42.7x40.4mm, etched concentric rectangular
    // coil around ALL FOUR edges (perimeter), 4-pin I2C header bottom (SCL SDA VCC GND) + 8-pin
    // SPI header east edge (SCK MISO MOSI SS VCC GND IRQ RSTO). V3 differs (9+5 headers) ⚠.
    const W = 170, H = 120;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += [0, 1, 2, 3].map((i) => `<rect x="${10 + i * 6}" y="${10 + i * 6}" width="${150 - i * 12}" height="${100 - i * 12}" rx="8" fill="none" stroke="#E8B25A" stroke-width="2.4" opacity="${0.95 - i * 0.13}"/>`).join('') +
      icChip(66, 42, 38, 28, 'PN532', '', 8, 'qfn') +
      smd(30, 32, 14, 6, '#1D2027') + smdLed(140, 38, '#30D158', true) +
      hdr(12, 104, 4, 21, false, 'cast') + hdr(158, 14, 8, 13, true, 'cast');
    if (!inStudio) {
      s += `<text x="85" y="92" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">NFC 13.56MHz</text>` +
        [['SCL', 24], ['SDA', 45], ['VCC', 66], ['GND', 87]].map(([pl, lx]) => `<text x="${lx}" y="100" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('') +
        ['SCK', 'MISO', 'MOSI', 'SS', 'VCC', 'GND', 'IRQ', 'RSTO'].map((pl, i) => { const cy = 14 + (i + 0.5) * 13; return `<text x="150" y="${cy}" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5" font-weight="700" transform="rotate(90 150 ${cy})">${pl}</text>`; }).join('');
    }
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max98357a-amplifier') {
    // MAX98357A I2S amp: purple PCB, converter chip west, speaker screw pair east, I2S header south.
    const W = 140, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-purple', 7);
    s += screwBlock(110, 20, 1, true, '#23262D') + screwBlock(110, 44, 1, true, '#23262D') +
      icChip(16, 22, 44, 28, 'MAX98357A', '', 8, 'tssop') +
      `<circle cx="84" cy="36" r="11" fill="#C8CFD9" stroke="#7B8392"/><circle cx="84" cy="36" r="7" fill="#E8ECF2"/>` +
      smd(20, 62, 14, 6, '#C88D48') + smd(84, 62, 14, 6, '#1D2027') + smdLed(120, 66, '#FF453A', true) +
      hdr(9, 96, 6, 17, false, 'cast');
    if (!inStudio) s += `<text x="44" y="84" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">3W I2S AMP</text>` +
      [['VIN', 18], ['GND', 35], ['BCLK', 52], ['LRC', 69], ['DIN', 86], ['SD', 103]].map(([pl, lx]) => `<text x="${lx}" y="92" text-anchor="middle" fill="#E6DFF5" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'inmp441-i2s-mic') {
    // INMP441 module: MEMS capsule with gold sound port north, tiny ADC south, 6-pin header bottom.
    const W = 130, H = 105;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    // Single LGA MEMS+ADC package with centre port hole (was a gold capsule PLUS a second INMP441 SOIC — double-counted)
    s += `<rect x="41" y="20" width="48" height="34" rx="3" fill="#D8DCE2" stroke="#9AA3B2"/>` +
      `<circle cx="65" cy="34" r="5" fill="#101216"/><circle cx="65" cy="34" r="2" fill="#454C59"/>` +
      smd(16, 64, 14, 6, '#17191E') + smd(100, 64, 14, 6, '#17191E') + smd(52, 64, 12, 5, '#C88D48') +
      hdr(9, 91, 6, 19, false, 'cast');
    if (!inStudio) s += `<text x="65" y="88" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6.5" font-weight="800">I2S MEMS MIC</text>` +
      [['VDD', 18], ['GND', 37], ['SCK', 56], ['WS', 75], ['L/R', 94], ['SD', 113]].map(([pl, lx]) => `<text x="${lx}" y="87" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'usb-c-pd-trigger') {
    // PD decoy board: USB-C receptacle west edge, 4-way DIP request switches, gold output pads south.
    const W = 120, H = 85;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += usb(2, 32, 22, 18, 'usb-c') +
      `<rect x="40" y="24" width="56" height="22" rx="3" fill="#23262D" stroke="#454C59"/>` +
      [0, 1, 2, 3].map((i) => `<rect x="${46 + i * 13}" y="30" width="8" height="10" rx="1.5" fill="#E8ECF2" stroke="#9AA3B2" stroke-width="0.5"/>`).join('') +
      smdLed(104, 28, '#30D158', true) +
      `<circle cx="38" cy="75" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/><circle cx="82" cy="75" r="6.5" fill="url(#hw-gold)" stroke="#6E4C0B"/>`;
    if (!inStudio) s += `<text x="60" y="18" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">PD TRIGGER</text>` +
      `<text x="38" y="64" text-anchor="middle" fill="#FFD9D9" font-family="monospace" font-size="6" font-weight="700">VBUS</text><text x="82" y="64" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="6" font-weight="700">GND</text>` +
      `<text x="68" y="58" text-anchor="middle" fill="#9DA3AD" font-family="monospace" font-size="5.5">9V · 12V · 15V · 20V</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bms-2s-protection') {
    // 2S PCM: DW01A protector + 8205A dual MOSFET, wide nickel pads B west / P east.
    const W = 150, H = 95;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += icChip(48, 34, 28, 17, 'DW01A', '', 3, 'soic') + icChip(88, 34, 28, 17, '8205A', '', 4, 'tssop') +
      `<rect x="12" y="22" width="16" height="16" rx="2" fill="url(#hw-metal-h)" stroke="#69717F"/><rect x="12" y="57" width="16" height="16" rx="2" fill="url(#hw-metal-h)" stroke="#69717F"/>` +
      `<rect x="122" y="22" width="16" height="16" rx="2" fill="url(#hw-metal-h)" stroke="#69717F"/><rect x="122" y="57" width="16" height="16" rx="2" fill="url(#hw-metal-h)" stroke="#69717F"/>` +
      smd(66, 62, 14, 6, '#C88D48') + smd(84, 62, 14, 6, '#1D2027');
    if (!inStudio) s += `<text x="20" y="18" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">B+</text><text x="20" y="84" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">B−</text>` +
      `<text x="130" y="18" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">P+</text><text x="130" y="84" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">P−</text>` +
      `<text x="75" y="78" text-anchor="middle" fill="#DDEBFF" font-family="sans-serif" font-size="6" font-weight="700">2S PROTECTION</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'xt60-connector') {
    // XT60 pair: keyed yellow housing with ribbed grip, twin gold bullet sockets, red/black wires south.
    const W = 90, H = 115;
    let s = `<path d="M20 62 C18 84 20 98 24 115" fill="none" stroke="#D92323" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M34 62 C36 84 38 98 40 112" fill="none" stroke="#17191E" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M58 62 C56 84 58 98 58 112" fill="none" stroke="#D92323" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M72 62 C74 84 74 98 72 115" fill="none" stroke="#17191E" stroke-width="7" stroke-linecap="round"/>` +
      // Female half (left): keyed housing + hollow socket face
      `<rect x="4" y="6" width="40" height="60" rx="10" fill="#F2C230" stroke="#B8860B" stroke-width="1.4"/>` +
      [0, 1].map((i) => `<rect x="${12 + i * 12}" y="10" width="4" height="52" rx="2" fill="#D9A821" opacity=".7"/>`).join('') +
      `<rect x="10" y="16" width="28" height="32" rx="6" fill="#C79412" stroke="#8F6408"/>` +
      `<rect x="14" y="20" width="20" height="24" rx="4" fill="#2B2F37"/>` +
      `<circle cx="19" cy="32" r="4.5" fill="#101216" stroke="#E8B923" stroke-width="1.2"/><circle cx="29" cy="32" r="4.5" fill="#101216" stroke="#E8B923" stroke-width="1.2"/>` +
      // Male half (right): housing + protruding gold bullet pins
      `<rect x="48" y="6" width="40" height="60" rx="10" fill="#F2C230" stroke="#B8860B" stroke-width="1.4"/>` +
      [0, 1].map((i) => `<rect x="${56 + i * 12}" y="10" width="4" height="52" rx="2" fill="#D9A821" opacity=".7"/>`).join('') +
      `<rect x="54" y="16" width="28" height="32" rx="6" fill="#C79412" stroke="#8F6408"/>` +
      `<circle cx="63" cy="32" r="5" fill="url(#hw-gold)" stroke="#6E4C0B"/><circle cx="73" cy="32" r="5" fill="url(#hw-gold)" stroke="#6E4C0B"/>`;
    if (!inStudio) s += `<text x="45" y="94" text-anchor="middle" fill="#464E5D" font-family="sans-serif" font-size="8" font-weight="800">XT60</text>` +
      `<text x="28" y="110" text-anchor="middle" fill="#D92323" font-family="monospace" font-size="8" font-weight="800">+</text><text x="62" y="110" text-anchor="middle" fill="#17191E" font-family="monospace" font-size="8" font-weight="800">−</text>`;
    return { w: W, h: H, svg: s };
  }

  /* ================= 6b. BATCH 33 PARITY-AUDIT BRANCHES (were generic fallback) ================= */
  if (slug === 'aht20') {
    // GY-AHT20: black mini board, white AHT20 sensor package (twin vent holes) top-centre, 4 cast pads south.
    const W = 120, H = 90;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<rect x="38" y="10" width="44" height="34" rx="4" fill="#F2F4F8" stroke="#B4BCC9"/>` +
      `<rect x="44" y="16" width="32" height="22" rx="2" fill="#D8DEE8"/>` +
      `<circle cx="53" cy="27" r="3.2" fill="#3A4048"/><circle cx="67" cy="27" r="3.2" fill="#3A4048"/>` +
      icChip(12, 54, 22, 13, '', '', 2, 'soic') + smd(90, 56, 12, 6, '#C88D48') + smdLed(96, 24, '#30D158', true) +
      hdr(38, 80, 4, 10.7, false, 'cast');
    if (!inStudio) s += `<text x="60" y="58" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7" font-weight="800">AHT20</text>` +
      [['VCC', 44], ['GND', 55], ['SCL', 65], ['SDA', 76]].map(([pl, lx]) => `<text x="${lx}" y="76" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'veml7700') {
    // GY-VEML7700: black board, VEML7700 chip with pale light window top-centre, 4 cast pads south.
    const W = 120, H = 90;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<rect x="46" y="14" width="28" height="22" rx="2" fill="#17191E" stroke="#3A4048"/>` +
      `<rect x="53" y="19" width="14" height="12" rx="1" fill="#BFE3FF" opacity=".85"/>` +
      icChip(12, 54, 22, 13, '', '', 2, 'soic') + smd(90, 56, 12, 6, '#1D2027') + smdLed(96, 24, '#30D158', true) +
      hdr(38, 80, 4, 10.7, false, 'cast');
    if (!inStudio) s += `<text x="60" y="58" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="6.5" font-weight="800">VEML7700</text>` +
      [['SCL', 44], ['VDD', 55], ['GND', 65], ['SDA', 76]].map(([pl, lx]) => `<text x="${lx}" y="76" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ch340-usb-ttl') {
    // CH340G USB-TTL dongle (batch 33): red board, USB-C north, SOIC-16 CH340G centre, crystal east, 5-pin header south.
    const W = 160, H = 100;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += usb(66, -2, 28, 20, 'usb-c') +
      icChip(62, 34, 36, 30, 'CH340G', '', 8, 'soic') +
      xtal(108, 42, 20, 8) + smd(112, 62, 12, 6, '#C88D48') + smd(28, 52, 12, 6, '#1D2027') +
      smdLed(24, 30, '#30D158', true) +
      hdr(44, 89, 5, 14.5, false, 'male');
    if (!inStudio) s += `<text x="80" y="82" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="7" font-weight="800">USB-TTL CH340</text>` +
      [['TXD', 51], ['RXD', 65], ['VCC', 80], ['GND', 95], ['3V3', 109]].map(([pl, lx]) => `<text x="${lx}" y="85" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'as608-fingerprint') {
    // AS608 optical fingerprint module (batch 33): black board, round optical window housing, header south.
    const W = 160, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-black', 7);
    s += `<circle cx="80" cy="38" r="27" fill="#23262D" stroke="#454C59" stroke-width="1.2"/>` +
      `<circle cx="80" cy="38" r="18" fill="#101216"/>` +
      `<circle cx="80" cy="38" r="11" fill="#2B4A6B"/><ellipse cx="76" cy="34" rx="4" ry="2.4" fill="#FFFFFF" opacity=".5"/>` +
      icChip(16, 72, 24, 14, '', '', 3, 'soic') + smd(122, 74, 12, 6, '#C88D48') +
      hdr(44, 98, 5, 14.5, false, 'male');
    if (!inStudio) s += `<text x="80" y="80" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="7.5" font-weight="800">AS608</text>` +
      [['VCC', 51], ['TXD', 65], ['RXD', 80], ['GND', 95], ['IRQ', 109]].map(([pl, lx]) => `<text x="${lx}" y="94" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="5.5" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pam8403-amplifier') {
    // PAM8403 breakout (batch 33): red board, PAM8403 SOIC, two electrolytic cans, 8-pin header south (VCC GND LIN RIN L+ L− R+ R−).
    const W = 220, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-red', 7);
    s += icChip(22, 28, 42, 28, 'PAM8403', '', 5, 'soic') +
      `<circle cx="118" cy="38" r="12" fill="#C8CFD9" stroke="#7B8392"/><circle cx="118" cy="38" r="7.5" fill="#E8ECF2"/>` +
      `<circle cx="162" cy="38" r="12" fill="#C8CFD9" stroke="#7B8392"/><circle cx="162" cy="38" r="7.5" fill="#E8ECF2"/>` +
      `<rect x="192" y="22" width="22" height="14" rx="2" fill="#17191E" stroke="#3A4048"/>` +
      smd(84, 66, 13, 6, '#C88D48') + smdLed(200, 62, '#FF453A', true) +
      hdr(30, 98, 8, 20, false, 'male');
    if (!inStudio) s += `<text x="110" y="20" text-anchor="middle" fill="#FFE3E3" font-family="sans-serif" font-size="8" font-weight="800">PAM8403 3W×2</text>` +
      [['VCC', 40], ['GND', 60], ['LIN', 80], ['RIN', 100], ['L+', 120], ['L−', 140], ['R+', 160], ['R−', 180]].map(([pl, lx]) => `<text x="${lx}" y="94" text-anchor="middle" fill="#FFE3E3" font-family="monospace" font-size="6" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max485-module') {
    // MAX485 manual module (verified): narrow blue strip, 1x4 TTL header WEST (RO RE DE DI),
    // 1x4 power/bus header EAST (VCC B A GND from VCC end ⚠ A/B spatial varies), A/B duplicated
    // on NE screw block (pin centres 160/176,38). Centre hdr pitches match data pin xs.
    const W = 220, H = 110;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 7);
    s += screwBlock(150, 24, 2, false, '#1F8A4C') +
      icChip(88, 26, 44, 28, 'MAX485', '', 4, 'soic') +
      smd(36, 40, 13, 6, '#C88D48') + smd(36, 56, 13, 6, '#1D2027') + smdLed(204, 66, '#FF453A', true) +
      hdr(18, 98, 4, 24, false, 'male') + hdr(118, 98, 4, 24, false, 'male');
    if (!inStudio) s += `<text x="110" y="18" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="800">RS485 MAX485</text>` +
      `<text x="160" y="20" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6.5" font-weight="800">A</text><text x="176" y="20" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6.5" font-weight="800">B</text>` +
      [['RO', 32], ['RE', 56], ['DE', 80], ['DI', 104], ['VCC', 132], ['B', 156], ['A', 180], ['GND', 204]].map(([pl, lx]) => `<text x="${lx}" y="94" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${pl}</text>`).join('');
    return { w: W, h: H, svg: s };
  }

  /* ================= 6c. PHONES & COMPUTERS: PC PARTS ================= */
  if (beh === 'atx-psu') {
    // ATX PSU brick: steel box, rear fan grill, spec label, cable bundle into the 24-pin connector (pins y160).
    const W = 240, H = 170;
    let s = `<rect x="18" y="14" width="204" height="118" rx="8" fill="#23262D" stroke="#4A505C" stroke-width="1.5"/>` +
      `<circle cx="74" cy="73" r="34" fill="#15181E" stroke="#3A4048" stroke-width="2"/>` +
      `<circle cx="74" cy="73" r="34" fill="none" stroke="#454C58" stroke-width="6" stroke-dasharray="3 7"/>` +
      `<circle cx="74" cy="73" r="9" fill="#2B3038" stroke="#454C58"/>` +
      `<rect x="126" y="30" width="84" height="34" rx="3" fill="#E8ECF2"/>` +
      `<text x="134" y="45" fill="#1B2129" font-family="monospace" font-size="9" font-weight="800">${esc(specVal(c, 'device') || 'ATX12V PSU')}</text>` +
      `<text x="134" y="57" fill="#57606C" font-family="monospace" font-size="7">24-PIN · +5VSB</text>` +
      `<path d="M60 132 C 60 146, 84 152, 110 156" stroke="#E5C33B" stroke-width="5" fill="none"/><path d="M100 132 C 104 148, 128 152, 152 156" stroke="#D9342B" stroke-width="5" fill="none"/><path d="M140 132 C 148 148, 172 152, 196 156" stroke="#2F7DE1" stroke-width="5" fill="none"/><path d="M80 132 C 84 146, 106 151, 132 156" stroke="#17191E" stroke-width="5" fill="none"/>` +
      `<rect x="14" y="150" width="212" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>`;
    [24, 56, 88, 120, 152, 184, 208, 228].forEach((px) => { s += `<line x1="${px}" y1="153" x2="${px}" y2="165" stroke="#B9C0C9" stroke-width="2.4"/>`; });
    return { w: W, h: H, svg: s };
  }

  if (/^(atx-motherboard|motherboard-.+)$/.test(slug)) {
    // ATX board (representative Z790-class): LGA1700 socket, 4 DIMM slots, 2 PCIe x16 slots, ATX24 west, EPS8 NW.
    const W = 320, H = 256;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 8);
    s += hole(10, 10, 3.5) + hole(W - 10, 10, 3.5) + hole(10, H - 10, 3.5) + hole(W - 10, H - 10, 3.5);
    s += `<rect x="52" y="18" width="76" height="76" rx="4" fill="#C9D2DC" stroke="#8A94A2"/><rect x="62" y="28" width="56" height="56" rx="3" fill="#39404C"/>` +
      `<text x="90" y="60" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="8" font-weight="800">LGA1700</text>` +
      `<rect x="52" y="6" width="76" height="8" rx="3" fill="#9AA4B1"/>`;
    for (let i = 0; i < 4; i++) s += `<rect x="${150 + i * 16}" y="14" width="10" height="150" rx="2" fill="#14171C" stroke="#3A4048"/>`;
    s += `<rect x="52" y="196" width="220" height="10" rx="2" fill="#14171C" stroke="#3A4048"/><rect x="52" y="222" width="220" height="10" rx="2" fill="#14171C" stroke="#3A4048"/>` +
      `<rect x="52" y="196" width="30" height="10" fill="#2E6DB4"/>` +
      `<rect x="6" y="40" width="26" height="96" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/><rect x="10" y="48" width="18" height="80" fill="#D9DEE5"/>` +
      `<rect x="6" y="12" width="26" height="16" rx="2" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      `<rect x="296" y="128" width="20" height="24" rx="2" fill="#2F6DB4"/><rect x="296" y="156" width="20" height="24" rx="2" fill="#2F6DB4"/>` +
      hdr(10, 166, 4, 8, true, 'male') + hdr(10, 206, 6, 8, true, 'male') +
      `<rect x="140" y="176" width="60" height="7" rx="2" fill="#14171C"/><rect x="140" y="188" width="60" height="7" rx="2" fill="#14171C"/>` +
      `<rect x="250" y="198" width="58" height="9" rx="2" fill="#14171C" stroke="#3A4048"/>` +
      icChip(150, 96, 44, 34, 'Z790', '', 3, 'qfn') + smd(60, 120, 13, 6, '#1C1F26') + smd(60, 134, 13, 6, '#C88D48') + smdLed(200, 170, '#30D158', true);
    if (!inStudio) s += `<text x="160" y="250" text-anchor="middle" fill="#DCEBFF" font-family="sans-serif" font-size="9" font-weight="800">${esc(specVal(c, 'form factor') || 'ATX · LGA1700')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/ddr[45]-(udimm|sodimm|rdimm)/.test(slug)) {
    // DIMM stick: DRAM chips + gold edge fingers; notch position differs by generation (exact offsets per JEDEC).
    const isSodimm = /sodimm/.test(slug);
    const W = isSodimm ? 240 : 320, H = isSodimm ? 80 : 96;
    const fy = H - 18;
    let s = pcbBoard(W, H, isSodimm ? 'hw-pcb-green' : 'hw-pcb-blue', 4);
    const nChips = isSodimm ? 4 : 8, cw = isSodimm ? 40 : 28;
    for (let i = 0; i < nChips; i++) s += `<rect x="${16 + i * (cw + 12)}" y="10" width="${cw}" height="26" rx="2" fill="#14171C" stroke="#3A4048"/>`;
    const notchX = /ddr5/.test(slug) ? W * 0.52 : W * 0.34;
    for (let x = 8; x < W - 10; x += 7) { if (Math.abs(x + 3 - notchX) < 9) continue; s += `<rect x="${x}" y="${fy}" width="4" height="12" fill="url(#hw-gold)"/>`; }
    if (!inStudio) s += `<text x="${W / 2}" y="52" text-anchor="middle" fill="#D8E8D8" font-family="monospace" font-size="9" font-weight="800">${esc(specVal(c, 'device') || '')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^(m2-nvme-2280|ssd-t700-\d+tb|ssd-t705-\d+tb|ssd-sn850x-\d+tb|ssd-990-pro-\d+tb|ssd-gx7100-\d+tb|ssd-990-evo-plus-\d+tb|ssd-renegade-g5-\d+tb|ssd-9100-pro-\d+tb|ssd-kc3000-\d+tb|ssd-optimus-5100-\d+tb|ssd-p310-\d+tb)$/.test(slug)) {
    const W = 220, H = 64;
    let s = pcbBoard(W, H, 'hw-pcb-black', 4);
    for (let x = 8; x < 160; x += 6) { if (x > 54 && x < 68) continue; s += `<rect x="${x}" y="42" width="4" height="14" fill="url(#hw-gold)"/>`; } /* M-key notch gap */
    s += `<rect x="78" y="12" width="52" height="26" rx="2" fill="#14171C" stroke="#3A4048"/><rect x="140" y="12" width="52" height="26" rx="2" fill="#14171C" stroke="#3A4048"/>` +
      `<circle cx="202" cy="18" r="4" fill="none" stroke="#C8CFD9"/>`;
    if (!inStudio) s += `<text x="140" y="52" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="8" font-weight="800">${slug === 'ssd-t705-2tb' ? 'T705 · GEN5 · M-KEY' : slug === 'ssd-t700-2tb' ? 'T700 · GEN5 · M-KEY' : slug.startsWith('ssd-sn850x-') ? 'SN850X · GEN4 · M-KEY' : slug.startsWith('ssd-990-pro-') ? '990 PRO · GEN4 · M-KEY' : slug === 'ssd-gx7100-2tb' ? 'GX 7100 · GEN4 · M-KEY' : slug === 'ssd-990-evo-plus-2tb' ? '990 EVO+ · GEN4/5 · M-KEY' : slug === 'ssd-renegade-g5-2tb' ? 'RENEGADE G5 · GEN5 · M-KEY' : slug === 'ssd-9100-pro-2tb' ? '9100 PRO · GEN5 · M-KEY' : slug === 'ssd-kc3000-2tb' ? 'KC3000 · GEN4 · M-KEY' : slug === 'ssd-optimus-5100-2tb' ? 'OPTIMUS 5100 · GEN4' : slug === 'ssd-p310-2tb' ? 'P310 · GEN4 · M-KEY' : 'NVME 2280 · M-KEY'}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^(sata-ssd-25|ssd-870-evo-1tb|wd-blue-2tb-hdd|hdd-barracuda-4tb|hdd-barracuda-8tb|hdd-wd-gold-4tb)$/.test(slug)) {
    const W = 220, H = 190;
    let s = `<rect x="8" y="8" width="204" height="174" rx="8" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.4"/>` +
      `<rect x="20" y="44" width="180" height="52" rx="4" fill="#E8ECF2"/>` +
      `<text x="110" y="66" text-anchor="middle" fill="#1B2129" font-family="sans-serif" font-size="15" font-weight="800">${slug === 'hdd-wd-gold-4tb' ? 'WD GOLD' : (slug === 'hdd-barracuda-4tb' || slug === 'hdd-barracuda-8tb') ? 'BARRACUDA' : slug === 'wd-blue-2tb-hdd' ? 'WD BLUE' : slug === 'ssd-870-evo-1tb' ? '870 EVO' : 'SATA SSD'}</text>` +
      `<text x="110" y="84" text-anchor="middle" fill="#57606C" font-family="monospace" font-size="8">${slug === 'hdd-wd-gold-4tb' ? '4TB · CMR · 7200RPM' : slug === 'hdd-barracuda-8tb' ? '8TB · SMR · 3.5-INCH' : slug === 'hdd-barracuda-4tb' ? '4TB · SMR · 3.5-INCH' : slug === 'wd-blue-2tb-hdd' ? '2TB · CMR · 3.5-INCH' : slug === 'ssd-870-evo-1tb' ? '1TB · SATA III' : '2.5-INCH · 6GB/S'}</text>` +
      `<rect x="2" y="14" width="18" height="112" rx="2" fill="#14171C"/><rect x="2" y="128" width="18" height="64" rx="2" fill="#14171C"/>`;
    for (let i = 0; i < 7; i++) s += `<rect x="4" y="${18 + i * 16}" width="14" height="7" fill="url(#hw-gold)"/>`;
    for (let i = 0; i < 4; i++) s += `<rect x="4" y="${132 + i * 16}" width="14" height="7" fill="url(#hw-gold)"/>`;
    return { w: W, h: H, svg: s };
  }

  if (/^(gpu-rtx(4070|4070-super|4080-super|5060|5070|5070-ti|5080|5090)|gpu-rx7900xtx|gpu-rx7800xt|gpu-rx9070|gpu-rx9070xt|gpu-arc-a770|gpu-arc-b580|gpu-voodoo-graphics|gpu-geforce-256|gpu-radeon-9700pro|gpu-8800-ultra|gpu-gtx480|gpu-gtx1080ti)$/.test(slug)) {
    const W = 310, H = 148;
    const isRadeon = /gpu-rx|radeon/.test(slug);
    const isArc = /gpu-arc/.test(slug);
    const accent = isRadeon ? '#C82A2E' : isArc ? '#2D7FF9' : '#76B900';
    const fans = isRadeon ? [62, 138, 214] : [76, 198];
    const fanR = isRadeon ? 31 : 40;
    let s = `<rect x="10" y="18" width="264" height="106" rx="9" fill="#1B1F27" stroke="#565E6D" stroke-width="1.6"/>` +
      // Dense aluminum heatsink fin stack visible behind shroud
      Array.from({ length: 24 }, (_, i) => `<line x1="${20 + i * 10}" y1="22" x2="${20 + i * 10}" y2="120" stroke="#2D333F" stroke-width="1.5"/>`).join('') +
      // Gunmetal shroud frame / X-frame accent
      `<path d="M16 24 H268 L254 44 H30 Z" fill="#262B35" stroke="#4A5262" stroke-width="0.9"/>` +
      `<path d="M16 118 H268 L254 98 H30 Z" fill="#262B35" stroke="#4A5262" stroke-width="0.9"/>` +
      `<rect x="16" y="18" width="252" height="3" rx="1.5" fill="${accent}" opacity="0.85"/>`;
    fans.forEach((fx) => {
      s += `<circle cx="${fx}" cy="71" r="${fanR}" fill="#101318" stroke="#4A5262" stroke-width="2"/>`;
      for (let i = 0; i < 9; i++) s += `<path d="M${fx} 71 m-5 -3 q${(fanR * 0.65).toFixed(1)} -13 ${(fanR * 0.94).toFixed(1)} -2 q-${(fanR * 0.4).toFixed(1)} 10 -${(fanR * 0.78).toFixed(1)} 8 z" fill="#2E3440" transform="rotate(${i * 40} ${fx} 71)"/>`;
      s += `<circle cx="${fx}" cy="71" r="11" fill="url(#hw-metal-h)" stroke="#454C58"/><circle cx="${fx}" cy="71" r="6" fill="#1B1F27"/>`;
    });
    // Stainless I/O bracket + 16-pin 12VHPWR power header + PCIe x16 gold fingers
    s += `<rect x="274" y="12" width="24" height="118" rx="2" fill="url(#hw-metal-h)" stroke="#6A7382" stroke-width="1.1"/>` +
      `<rect x="124" y="6" width="42" height="13" rx="2" fill="#14171C" stroke="#4A5262"/>` +
      Array.from({ length: 6 }, (_, i) => `<rect x="${128 + i * 6}" y="9" width="3.5" height="7" fill="url(#hw-gold)"/>`).join('') +
      `<rect x="36" y="124" width="140" height="14" rx="2" fill="#14171C"/>` +
      Array.from({ length: 24 }, (_, i) => (i === 5 ? '' : `<rect x="${40 + i * 5.5}" y="126" width="3.4" height="11" fill="url(#hw-gold)"/>`)).join('') +
      `<rect x="279" y="30" width="14" height="16" rx="1" fill="#0E1013"/><rect x="279" y="54" width="14" height="16" rx="1" fill="#0E1013"/><rect x="279" y="78" width="14" height="16" rx="1" fill="#0E1013"/><rect x="279" y="102" width="14" height="16" rx="1" fill="#0E1013"/>`;
    if (!inStudio) s += `<text x="24" y="35" fill="#E8EDF2" font-family="sans-serif" font-size="9.5" font-weight="800">${esc(specVal(c, 'device') || c.name || 'GPU')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^soc-/.test(slug)) {
    // Flagship Mobile SoC PoP/FCBGA: dark substrate border with gold MLCC array, matte obsidian PoP epoxy top, laser vendor etching & pin-1 triangle
    const W = 200, H = 200;
    const dev = String(specVal(c, 'device') || c.name || 'SOC').replace(/^Qualcomm |^MediaTek |^Apple |^Google |^Samsung /i, '').trim();
    const vendor = /tensor/i.test(slug) ? 'GOOGLE' : /snapdragon/i.test(slug) ? 'QUALCOMM' : /dimensity/i.test(slug) ? 'MEDIATEK' : /apple|a1\d|m[1-4]/i.test(slug) ? 'APPLE' : /exynos/i.test(slug) ? 'SAMSUNG' : 'ARM SOC';
    let s = `<rect x="18" y="18" width="164" height="164" rx="8" fill="#1B2822" stroke="#385447" stroke-width="1.4"/>` +
      Array.from({ length: 9 }, (_, i) => smd(30 + i * 16, 22, 7, 3.5, '#C88D48') + smd(30 + i * 16, 174, 7, 3.5, '#C88D48')).join('') +
      Array.from({ length: 7 }, (_, i) => smd(22, 42 + i * 17, 3.5, 7, '#C88D48', true) + smd(174, 42 + i * 17, 3.5, 7, '#C88D48', true)).join('') +
      `<rect x="32" y="32" width="136" height="136" rx="5" fill="url(#hw-ic)" stroke="#4A515E" stroke-width="1.2"/>` +
      `<rect x="38" y="38" width="124" height="124" rx="3" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="0.8"/>` +
      `<polygon points="42,158 54,158 42,146" fill="#8E96A4" opacity="0.85"/>` +
      `<text x="100" y="88" text-anchor="middle" fill="#9AA3B2" font-family="sans-serif" font-size="9" font-weight="800" letter-spacing="1.5">${esc(vendor)}</text>` +
      `<text x="100" y="110" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="11" font-weight="800">${esc(dev.slice(0, 16))}</text>` +
      `<text x="100" y="128" text-anchor="middle" fill="#6E7785" font-family="monospace" font-size="6.5">PoP FCBGA · ARM64</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^cpu-/.test(slug)) {
    if (slug === 'cpu-intel-8086') {
      // 8086 era DIP silhouette (package flagged unverified in-entry; drawn as the classic 40-pin DIP housing).
      const W = 200, H = 200;
      let s = icChip(62, 14, 76, 172, '8086', 'INTEL', 20, 'dip');
      return { w: W, h: H, svg: s };
    }
    if (slug === 'cpu-pentium-iii-katmai-500') {
      // Katmai Slot 1 SECC cartridge: tall housing with gold edge fingers along the bottom edge.
      const W = 200, H = 200;
      let s = `<rect x="38" y="14" width="124" height="140" rx="6" fill="#23262D" stroke="#4A505C" stroke-width="1.5"/>` +
        `<rect x="50" y="26" width="100" height="88" rx="4" fill="#39404C" stroke="#454C58"/>` +
        `<text x="100" y="66" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="11" font-weight="800">PENTIUM III</text>` +
        `<text x="100" y="84" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="9">500 MHz · SLOT 1</text>` +
        Array.from({ length: 12 }, (_, i) => `<rect x="${46 + i * 10}" y="154" width="6" height="18" fill="url(#hw-gold)"/>`).join('');
      return { w: W, h: H, svg: s };
    }
    // CPU package: substrate with gold land field peeking around the silver IHS; label from Device/Socket specs.
    const W = 200, H = 200;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 10);
    for (let ry = 0; ry < 12; ry++) for (let rx = 0; rx < 12; rx++) s += `<circle cx="${22 + rx * 14}" cy="${22 + ry * 14}" r="2.2" fill="url(#hw-gold)" opacity=".5"/>`;
    s += `<rect x="45" y="45" width="110" height="110" rx="8" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
      `<text x="100" y="96" text-anchor="middle" fill="#2A303B" font-family="monospace" font-size="10" font-weight="800">${esc(specVal(c, 'device') || 'CPU')}</text>` +
      `<text x="100" y="111" text-anchor="middle" fill="#57606C" font-family="monospace" font-size="7.5">${esc(specVal(c, 'socket') || '')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^case-fan-(120|3pin)$/.test(slug)) {
    const W = 160, H = 160;
    const is3fan = slug === 'case-fan-3pin';
    let s = `<rect x="6" y="6" width="148" height="148" rx="14" fill="#1D2129" stroke="#3A4048" stroke-width="1.5"/>` +
      hole(20, 20, 4) + hole(140, 20, 4) + hole(20, 140, 4) + hole(140, 140, 4);
    for (let i = 0; i < 9; i++) s += `<path d="M80 80 m-7 -5 q34 -20 52 -4 q-20 15 -42 12 z" fill="#2A303A" stroke="#12151B" transform="rotate(${i * 40} 80 80)"/>`;
    s += `<circle cx="80" cy="80" r="17" fill="#232833" stroke="#454C58" stroke-width="1.5"/>` +
      `<rect x="2" y="30" width="12" height="92" rx="3" fill="#14171C"/>` +
      `<path d="M14 40 L4 40" stroke="#17191E" stroke-width="4"/><path d="M14 64 L4 64" stroke="${is3fan ? '#D9342B' : '#E5C33B'}" stroke-width="4"/><path d="M14 88 L4 88" stroke="${is3fan ? '#E5C33B' : '#3FA34D'}" stroke-width="4"/>${is3fan ? '' : `<path d="M14 112 L4 112" stroke="#2F7DE1" stroke-width="4"/>`}`;
    return { w: W, h: H, svg: s };
  }

  if (beh === 'phone-board') {
    // Phone logic board (portrait): black PCB, RF shield can, SoC with silk label, PMIC, camera/display
    // flex connectors, east battery gold contacts (pins 158,36/52), charge port south (85,252), side-key flex west.
    const W = 170, H = 260;
    let s = pcbBoard(W, H, 'hw-pcb-black', 8);
    s += `<rect x="14" y="14" width="84" height="52" rx="4" fill="url(#hw-metal-h)" stroke="#7C8894"/>` +
      `<rect x="100" y="14" width="56" height="34" rx="3" fill="#14171C" stroke="#3A4048"/>` +
      `<rect x="18" y="76" width="52" height="52" rx="4" fill="#1B1F27" stroke="#3A4048"/>` +
      `<rect x="78" y="80" width="44" height="16" rx="2" fill="#14171C" stroke="#3A4048"/>` +
      `<rect x="78" y="104" width="44" height="16" rx="2" fill="#14171C" stroke="#3A4048"/>` +
      `<rect x="148" y="28" width="14" height="32" rx="2" fill="url(#hw-gold)"/>` +
      `<rect x="4" y="68" width="16" height="24" rx="2" fill="#1B1F27" stroke="#3A4048"/>` +
      `<rect x="60" y="248" width="50" height="10" rx="4" fill="#C8CFD9" stroke="#7C8894"/>` +
      smd(24, 140, 13, 6, '#1C1F26') + smd(24, 152, 13, 6, '#C88D48') + smd(120, 140, 13, 6, '#1C1F26') +
      icChip(96, 150, 36, 26, 'PMIC', '', 3, 'qfn') + xtal(30, 190, 20, 8, '') +
      smd(120, 190, 13, 6, '#C88D48') + smdLed(140, 220, '#30D158', true);
    if (!inStudio) s += `<text x="44" y="106" text-anchor="middle" fill="#9AA3B2" font-family="monospace" font-size="7.5" font-weight="800">${esc(String(specVal(c, 'soc') || '').slice(0, 18))}</text>` +
      `<text x="85" y="238" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="8" font-weight="800">${esc(name.split('—')[0].trim().slice(0, 22))}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/-port$|-receptacle$|-socket$|-connector$|-jack$|-ph$|-5521$|^conn-jst-/.test(slug)) {
    // Ports & connectors: recognisable shell per family + grouped pin strip/ticks aligned to data pin coords.
    const tick = (xs, y1, y2) => xs.map((x) => `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#8A94A2" stroke-width="2"/>`).join('');
    const lbl = (t, x, y) => (!inStudio ? `<text x="${x}" y="${y}" text-anchor="middle" fill="#39404C" font-family="sans-serif" font-size="9" font-weight="800">${t}</text>` : '');
    if (slug === 'usb-c-receptacle') {
      const W = 200, H = 110;
      let s = `<rect x="30" y="24" width="140" height="42" rx="21" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<rect x="38" y="32" width="124" height="26" rx="13" fill="#14171C"/>` +
        `<rect x="76" y="40" width="48" height="10" rx="5" fill="#2B3038" stroke="#454C58"/>` +
        [0, 1, 2, 3].map((i) => `<rect x="${82 + i * 10}" y="44" width="5" height="3" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="14" y="90" width="172" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([24, 44, 64, 84, 104, 124, 144, 164, 184], 93, 105) + lbl('USB-C · 24-PIN', 100, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'thunderbolt-5-port') {
      const W = 200, H = 110;
      let s = `<rect x="30" y="24" width="140" height="42" rx="21" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<rect x="38" y="32" width="124" height="26" rx="13" fill="#14171C"/>` +
        `<rect x="76" y="40" width="48" height="10" rx="5" fill="#2B3038" stroke="#454C58"/>` +
        `<path d="M104 38 L94 52 L102 52 L96 62 L112 46 L104 46 L110 38 Z" fill="#E5C33B"/>` +
        `<rect x="14" y="90" width="172" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([24, 44, 64, 84, 104, 124, 144, 164, 184], 93, 105) + lbl('THUNDERBOLT 5', 100, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'usb-a-port') {
      const W = 180, H = 100;
      let s = `<rect x="25" y="28" width="130" height="34" rx="4" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<rect x="33" y="34" width="114" height="22" fill="#14171C"/>` +
        `<rect x="40" y="40" width="100" height="12" rx="2" fill="#2F6DB4"/>` +
        Array.from({ length: 9 }, (_, i) => `<rect x="${46 + i * 11}" y="43" width="6" height="6" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="14" y="78" width="152" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([24, 47, 70, 93, 116, 139, 162], 81, 93) + lbl('USB-A · TYPE-A', 90, 18);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'micro-usb-port') {
      const W = 180, H = 100;
      let s = `<polygon points="42,28 138,28 130,60 50,60" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<polygon points="51,34 129,34 123,56 57,56" fill="#14171C"/>` +
        `<rect x="72" y="40" width="36" height="8" fill="#2B3038" stroke="#454C58"/>` +
        `<rect x="14" y="78" width="152" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([30, 60, 90, 120, 150], 81, 93) + lbl('MICRO-USB · 5-PIN', 90, 18);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'hdmi-a-port') {
      const W = 210, H = 110;
      let s = `<polygon points="36,26 174,26 158,62 52,62" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<polygon points="47,32 163,32 152,58 58,58" fill="#14171C"/>` +
        `<rect x="70" y="45" width="70" height="9" fill="#2B3038" stroke="#454C58"/>` +
        `<rect x="14" y="90" width="182" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([22, 43, 64, 85, 106, 127, 148, 169, 190], 93, 105) + lbl('HDMI-A · 19-PIN', 105, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sim-socket') {
      const W = 190, H = 130;
      let s = `<rect x="22" y="24" width="146" height="74" rx="6" fill="#1B1F27" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="34" y="34" width="122" height="52" rx="3" fill="none" stroke="#7C8894"/>` +
        [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${35 + i * 24}" y="56" width="14" height="12" rx="2" fill="url(#hw-gold)"/>`).join('') +
        lbl('SIM · ISO 7816', 95, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sata-data-connector') {
      const W = 190, H = 92;
      let s = `<polygon points="18,26 172,26 172,62 118,62 118,52 18,52" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${27 + i * 20}" y="33" width="12" height="16" fill="url(#hw-gold)"/>`).join('') +
        lbl('SATA DATA · 7-PIN', 95, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sata-power-connector') {
      const W = 220, H = 110;
      let s = `<rect x="20" y="30" width="180" height="36" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        Array.from({ length: 15 }, (_, i) => `<rect x="${28 + i * 12}" y="42" width="7" height="14" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="14" y="90" width="192" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([30, 58, 86, 114, 142, 170, 198], 93, 105) + lbl('SATA POWER · 15-PIN', 110, 18);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'atx24-connector') {
      const W = 230, H = 120;
      let s = `<rect x="90" y="16" width="50" height="10" rx="2" fill="#C9D2DC" stroke="#8A94A2"/>` +
        `<rect x="16" y="26" width="198" height="46" rx="4" fill="#EDEFF2" stroke="#9AA3AD" stroke-width="1.3"/>` +
        `<rect x="24" y="34" width="182" height="30" fill="#D9DEE5"/>` +
        tick(Array.from({ length: 12 }, (_, i) => 32 + i * 16), 38, 60) +
        `<rect x="14" y="92" width="198" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([28, 52, 76, 100, 124, 148, 172, 196], 95, 107) + lbl('ATX24 MAIN', 115, 12);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'eps12v-connector') {
      const W = 190, H = 110;
      let s = `<rect x="70" y="16" width="50" height="12" rx="2" fill="#2B3038" stroke="#454C58"/>` +
        `<rect x="40" y="28" width="110" height="54" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        [0, 1, 2, 3].map((j) => `<rect x="${52 + j * 26}" y="38" width="14" height="12" fill="#EDEFF2"/><rect x="${52 + j * 26}" y="62" width="14" height="12" fill="#EDEFF2"/>`).join('') +
        lbl('EPS12V · 8-PIN', 95, 104);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'pcie-8pin-connector') {
      const W = 220, H = 120;
      let s = `<path d="M52 34 L52 20 M84 34 L84 20 M116 34 L116 20" stroke="#E5C33B" stroke-width="5"/><path d="M148 34 L148 20 M180 34 L180 20" stroke="#17191E" stroke-width="5"/>` +
        `<rect x="28" y="34" width="140" height="52" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="132" y="34" width="36" height="52" rx="4" fill="none" stroke="#C9D2DC" stroke-width="1.4" stroke-dasharray="4 3"/>` +
        [0, 1, 2].map((i) => `<rect x="${38 + i * 32}" y="42" width="14" height="10" fill="#E5C33B"/><rect x="${38 + i * 32}" y="64" width="14" height="10" fill="#17191E" stroke="#3A4048"/>`).join('') +
        `<rect x="134" y="42" width="14" height="10" fill="#EDEFF2"/><rect x="134" y="64" width="14" height="10" fill="#17191E" stroke="#3A4048"/>` +
        `<rect x="86" y="24" width="48" height="10" rx="2" fill="#2B3038" stroke="#454C58"/>` +
        `<rect x="14" y="92" width="192" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([28, 52, 76, 100, 124, 148, 172, 196], 95, 107) + lbl('PCIE 8-PIN · 6+2', 110, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sd-card-socket') {
      const W = 200, H = 120;
      let s = `<rect x="28" y="26" width="144" height="46" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="38" y="36" width="124" height="22" fill="#232833"/>` +
        Array.from({ length: 9 }, (_, i) => `<rect x="${45 + i * 13}" y="42" width="7" height="10" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="14" y="90" width="172" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([24, 44, 64, 84, 104, 124, 144, 164, 184], 93, 105) + lbl('SD CARD · 9-PIN', 100, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'microsd-socket') {
      const W = 170, H = 110;
      let s = `<rect x="35" y="28" width="100" height="40" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="45" y="36" width="80" height="20" fill="#232833"/>` +
        Array.from({ length: 8 }, (_, i) => `<rect x="${50 + i * 10}" y="41" width="5" height="9" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="14" y="84" width="142" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([26, 44, 62, 80, 98, 116, 134, 152], 87, 99) + lbl('MICROSD · 8-PIN', 85, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'displayport-port') {
      const W = 210, H = 110;
      let s = `<polygon points="36,28 174,28 174,58 158,64 52,64 36,58" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<polygon points="47,34 163,34 163,54 154,58 57,58 47,54" fill="#14171C"/>` +
        `<rect x="14" y="90" width="182" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
        tick([24, 43, 62, 81, 100, 119, 138, 157, 176, 193], 93, 105) + lbl('DISPLAYPORT · 20-PIN', 105, 16);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'trrs-jack') {
      const W = 180, H = 110;
      let s = `<rect x="18" y="38" width="144" height="28" rx="14" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        [52, 82, 112].map((x) => `<rect x="${x}" y="38" width="6" height="28" fill="#14171C" opacity=".55"/>`).join('') +
        [35, 67, 97, 137].map((x) => `<rect x="${x - 6}" y="48" width="12" height="8" fill="url(#hw-gold)"/>`).join('') +
        lbl('3.5MM TRRS · 4-POLE', 90, 24);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'barrel-jack-5521') {
      const W = 180, H = 110;
      let s = `<rect x="42" y="38" width="118" height="34" rx="10" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
        `<rect x="64" y="38" width="10" height="34" fill="#14171C" opacity=".45"/><rect x="104" y="38" width="10" height="34" fill="#14171C" opacity=".45"/>` +
        `<rect x="16" y="50" width="28" height="10" rx="3" fill="url(#hw-gold)"/>` +
        `<circle cx="140" cy="55" r="4" fill="#14171C"/>` +
        lbl('DC BARREL · 5.5×2.1', 90, 24);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'fpc-zif-connector') {
      const W = 220, H = 110;
      let s = `<rect x="150" y="2" width="42" height="36" fill="#E8D9B0" stroke="#A68B4A"/>` +
        `<rect x="150" y="2" width="42" height="14" fill="#2F6DB4"/>` +
        Array.from({ length: 10 }, (_, i) => `<rect x="${154 + i * 4}" y="30" width="2" height="8" fill="url(#hw-gold)"/>`).join('') +
        `<rect x="20" y="30" width="180" height="34" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
        `<rect x="20" y="22" width="180" height="10" rx="3" fill="#C9D2DC" stroke="#8A94A2"/>` +
        Array.from({ length: 10 }, (_, i) => `<rect x="${28 + i * 17}" y="47" width="9" height="8" fill="url(#hw-gold)"/>`).join('') +
        lbl('FPC/FFC ZIF · FH12 CLASS', 110, 102);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'connector-jst-ph') {
      const W = 180, H = 110;
      let s = `<path d="M58 34 C58 22, 66 16, 76 16" stroke="#D9342B" stroke-width="4" fill="none"/><path d="M118 34 C118 22, 110 16, 100 16" stroke="#17191E" stroke-width="4" fill="none"/>` +
        `<rect x="30" y="34" width="120" height="44" rx="4" fill="#EDEFF2" stroke="#9AA3AD" stroke-width="1.4"/>` +
        `<rect x="44" y="48" width="28" height="18" rx="2" fill="#14171C"/><rect x="104" y="48" width="28" height="18" rx="2" fill="#14171C"/>` +
        `<rect x="52" y="52" width="12" height="10" fill="url(#hw-gold)"/><rect x="112" y="52" width="12" height="10" fill="url(#hw-gold)"/>` +
        lbl('JST PH · 2.0MM', 90, 24);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'conn-jst-gh') {
      const W = 210, H = 110;
      let s = `<rect x="22" y="30" width="166" height="44" rx="4" fill="#F2EFE6" stroke="#9AA3AD" stroke-width="1.3"/>` +
        `<rect x="76" y="22" width="58" height="12" rx="2" fill="#E2DEC8" stroke="#8E8A78"/>` +
        Array.from({ length: 10 }, (_, i) => `<rect x="${32 + i * 15}" y="44" width="7" height="14" rx="1" fill="url(#hw-gold)"/>`).join('') +
        lbl('JST GH · 1.25MM LOCKING', 105, 96);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'sd-express-connector') {
      const W = 210, H = 128;
      let s = `<rect x="20" y="22" width="170" height="78" rx="5" fill="url(#hw-metal-h)" stroke="#6A7382" stroke-width="1.4"/>` +
        `<rect x="30" y="32" width="150" height="56" rx="3" fill="#171B22"/>` +
        Array.from({ length: 9 }, (_, i) => `<rect x="${38 + i * 15}" y="40" width="9" height="12" fill="url(#hw-gold)"/>`).join('') +
        Array.from({ length: 8 }, (_, i) => `<rect x="${44 + i * 15}" y="62" width="9" height="12" fill="url(#hw-gold)"/>`).join('') +
        lbl('SD EXPRESS · PCIE/NVME', 105, 118);
      return { w: W, h: H, svg: s };
    }
    if (slug === 'oculink-4i-connector') {
      const W = 210, H = 114;
      let s = `<rect x="24" y="28" width="162" height="44" rx="4" fill="url(#hw-metal-h)" stroke="#626A78" stroke-width="1.4"/>` +
        `<rect x="34" y="36" width="142" height="28" rx="2" fill="#14171C"/>` +
        `<rect x="42" y="46" width="126" height="8" rx="1" fill="#2B303A"/>` +
        Array.from({ length: 12 }, (_, i) => `<rect x="${46 + i * 10}" y="44" width="5" height="3" fill="url(#hw-gold)"/><rect x="${46 + i * 10}" y="53" width="5" height="3" fill="url(#hw-gold)"/>`).join('') +
        lbl('OCULINK 4I · SFF-8612', 105, 96);
      return { w: W, h: H, svg: s };
    }
  }

  if (slug === 'desktop-framework-desktop') {
    // Framework Desktop: compact cube with vertical front slats, front-edge ports, bottom pin strip.
    const W = 300, H = 210;
    let s = `<rect x="58" y="22" width="184" height="132" rx="8" fill="#23262D" stroke="#4A505C" stroke-width="1.5"/>` +
      Array.from({ length: 9 }, (_, i) => `<rect x="${74 + i * 19}" y="38" width="7" height="78" rx="3" fill="#39404C"/>`).join('') +
      `<rect x="58" y="128" width="184" height="26" fill="#14171C"/>` +
      `<rect x="78" y="136" width="30" height="10" rx="5" fill="#2B3038" stroke="#454C58"/><rect x="196" y="136" width="30" height="10" rx="5" fill="#2B3038" stroke="#454C58"/>` +
      `<rect x="12" y="186" width="276" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [30, 70, 110, 150, 190, 230, 270].map((x) => `<line x1="${x}" y1="189" x2="${x}" y2="201" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="150" y="172" text-anchor="middle" fill="#39404C" font-family="sans-serif" font-size="10" font-weight="800">FRAMEWORK DESKTOP</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^laptop-/.test(slug) && !/-board$/.test(slug)) {
    // Whole laptop: open clamshell — lid/screen + keyboard deck, bottom pin strip aligned to data pins.
    const W = 300, H = 210;
    const isT480 = /t480/.test(slug);
    let s = `<rect x="45" y="10" width="210" height="128" rx="6" fill="#23262D" stroke="#4A505C" stroke-width="1.5"/>` +
      `<rect x="57" y="22" width="186" height="104" rx="3" fill="${isT480 ? '#1B2A3A' : '#101820'}" stroke="#39404C"/>` +
      (isT480
        ? `<text x="72" y="48" fill="#7EA6C9" font-family="sans-serif" font-size="11" font-weight="700">ThinkPad T480</text><rect x="72" y="58" width="156" height="4" fill="#2E4A63"/><rect x="72" y="70" width="156" height="4" fill="#2E4A63"/><rect x="72" y="82" width="110" height="4" fill="#2E4A63"/>`
        : `<text x="72" y="48" fill="#C9D2DC" font-family="sans-serif" font-size="11" font-weight="700">${/nitro-5-an515/.test(slug) ? 'Acer Nitro 5 AN515-58' : /loq-15iax9/.test(slug) ? 'Lenovo LOQ 15IAX9' : /helios-neo-14-phn14/.test(slug) ? 'Predator Helios Neo 14' : /gram-pro-17/.test(slug) ? 'LG gram Pro 17 (2024)' : /tuf-f15/.test(slug) ? 'TUF Gaming F15 (2023)' : /cyborg-15/.test(slug) ? 'MSI Cyborg 15' : /g5-kf/.test(slug) ? 'Gigabyte G5 KF (2023)' : /thinkbook-14-g7/.test(slug) ? 'ThinkBook 14 G7 IML' : /latitude-5450/.test(slug) ? 'Latitude 5450' : /strix-g16/.test(slug) ? 'ROG Strix G16 (2024)' : /zbook-firefly/.test(slug) ? 'HP ZBook Firefly 16 G11' : /g15-5530/.test(slug) ? 'Dell G15 5530' : /loq-15aph8/.test(slug) ? 'Lenovo LOQ 15APH8' : /blade-14-2025/.test(slug) ? 'Razer Blade 14 (2025)' : /framework-16/.test(slug) ? 'Framework Laptop 16' : /framework-12/.test(slug) ? 'Framework Laptop 12' : /framework-13-ai300/.test(slug) ? 'Framework 13 · Ryzen AI 300' : /framework-13/.test(slug) ? 'Framework Laptop 13' : /x1-carbon-gen13/.test(slug) ? 'ThinkPad X1 Carbon G13' : /x1-carbon-g12/.test(slug) ? 'ThinkPad X1 Carbon G12' : /x1-carbon/.test(slug) ? 'ThinkPad X1 Carbon G11' : /vivobook/.test(slug) ? 'Vivobook S 14 OLED' : /stealth/.test(slug) ? 'MSI Stealth 16 Studio' : /legion-slim5-16aph8/.test(slug) ? 'Legion Slim 5 16APH8' : /legion/.test(slug) ? 'Legion Slim 5 14' : /zephyrus/.test(slug) ? 'ROG Zephyrus G14' : /pavilion/.test(slug) ? 'HP Pavilion 15' : /xps-16/.test(slug) ? 'XPS 16 9640' : /xps-14/.test(slug) ? 'XPS 14 9440' : /xps-13-9350/.test(slug) ? 'XPS 13 9350 · Lunar Lake' : /xps/.test(slug) ? 'XPS 13 9340' : /inspiron-14-5441/.test(slug) ? 'Inspiron 14 5441' : /omnibook-ultra/.test(slug) ? 'OmniBook Ultra 14 (FD)' : /precision-5690/.test(slug) ? 'Precision 5690' : /elitebook-1040-g11/.test(slug) ? 'EliteBook 1040 G11' : /inspiron-16-plus-7640/.test(slug) ? 'Inspiron 16 Plus 7640' : /lg-gram-17/.test(slug) ? 'LG gram 17 (2024)' : /surface-laptop-go-3/.test(slug) ? 'Surface Laptop Go 3' : /prestige-13/.test(slug) ? 'MSI Prestige 13 AI Evo' : /galaxy-book5-pro/.test(slug) ? 'Galaxy Book5 Pro 16' : /galaxy-book4-pro/.test(slug) ? 'Galaxy Book4 Pro 16' : /zenbook-14-ux3405/.test(slug) ? 'Zenbook 14 OLED (UX3405)' : /blade-18/.test(slug) ? 'Razer Blade 18 (2024)' : /x1-nano-gen3/.test(slug) ? 'ThinkPad X1 Nano G3' : /expertbook-p5/.test(slug) ? 'ExpertBook P5 (P5405)' : /p16-gen3/.test(slug) ? 'ThinkPad P16 Gen 3' : /spectre-x360/.test(slug) ? 'HP Spectre x360 14' : /elitebook-ultra-g1q/.test(slug) ? 'EliteBook Ultra G1q' : /elitebook-x-g1i/.test(slug) ? 'EliteBook X G1i' : /elitebook-x-g1a/.test(slug) ? 'EliteBook X G1a' : /t14s-gen6-intel/.test(slug) ? 'ThinkPad T14s Gen 6 (Intel)' : /t14s-gen6/.test(slug) ? 'ThinkPad T14s Gen 6 (AMD)' : /t14s-gen5/.test(slug) ? 'ThinkPad T14s Gen 5' : /blade-16/.test(slug) ? 'Razer Blade 16 (2024)' : /helios-neo-16/.test(slug) ? 'Predator Helios Neo 16' : /swift-go-14/.test(slug) ? 'Acer Swift Go 14' : /yoga-slim-7x/.test(slug) ? 'Yoga Slim 7x 14Q8X9' : /yoga-pro-7/.test(slug) ? 'Yoga Pro 7 14IMH9' : /surface-pro-12/.test(slug) ? 'Surface Pro 12 (2025)' : /surface-pro-11/.test(slug) ? 'Surface Pro 11 · OLED' : /surface-laptop-7/.test(slug) ? 'Surface Laptop 7' : /macbook-pro-13-m2/.test(slug) ? 'MacBook Pro 13 · M2' : /t16-gen3/.test(slug) ? 'ThinkPad T16 Gen 3' : /t14-gen6/.test(slug) ? 'ThinkPad T14 Gen 6' : /t14-gen5/.test(slug) ? 'ThinkPad T14 Gen 5' : /p1-gen7/.test(slug) ? 'ThinkPad P1 Gen 7' : /proart-px13/.test(slug) ? 'ProArt PX13 (HN7306)' : /x13-gen5/.test(slug) ? 'ThinkPad X13 Gen 5' : /p14s-gen6/.test(slug) ? 'ThinkPad P14s Gen 6' : /p14s-gen5/.test(slug) ? 'ThinkPad P14s Gen 5' : /inspiron-7441/.test(slug) ? 'Inspiron 14 Plus 7441' : /latitude-7650/.test(slug) ? 'Latitude 7650 (16in)' : /latitude-7450/.test(slug) ? 'Latitude 7450' : /lg-gram-pro/.test(slug) ? 'LG gram Pro 16' : /lg-gram-14/.test(slug) ? 'LG gram 14 (2024)' : /summit-e13/.test(slug) ? 'MSI Summit E13 AI Evo' : /razer-blade-14/.test(slug) ? 'Razer Blade 14 (2024)' : /prestige-14-ai-plus/.test(slug) ? 'Prestige 14 AI+ Evo' : /prestige-14/.test(slug) ? 'MSI Prestige 14 AI Evo' : /aero-16/.test(slug) ? 'Gigabyte Aero 16 OLED' : /alienware-m16/.test(slug) ? 'Alienware m16 R2' : /vivobook-pro-15/.test(slug) ? 'Vivobook Pro 15 OLED' : /macbook-pro-14-m1/.test(slug) ? 'MacBook Pro 14 · M1' : /macbook-pro-16-m1/.test(slug) ? 'MacBook Pro 16 · M1' : /macbook-air-15-m2/.test(slug) ? 'MacBook Air 15 · M2' : /macbook-air-15-m3/.test(slug) ? 'MacBook Air 15 · M3' : /x1-carbon-g12/.test(slug) ? 'ThinkPad X1 Carbon G12' : /zenbook-s14/.test(slug) ? 'Zenbook S 14 OLED' : /swift-14-ai/.test(slug) ? 'Swift 14 AI' : /omnibook-x/.test(slug) ? 'OmniBook X 14' : /flow-z13/.test(slug) ? 'ROG Flow Z13 (2025)' : /macbook-air-m2-13/.test(slug) ? 'MacBook Air 13 · M2' : /macbook-air-m3-13/.test(slug) ? 'MacBook Air 13 · M3' : /macbook-air-m4-13/.test(slug) ? 'MacBook Air 13 · M4' : /macbook-air-m4-15/.test(slug) ? 'MacBook Air 15 · M4' : /macbook-pro-16-m3/.test(slug) ? 'MacBook Pro 16 · M3 Pro' : /macbook-pro-16-m4/.test(slug) ? 'MacBook Pro 16 · M4 Pro' : /m4/.test(slug) ? 'MacBook Pro 14 · M4 Pro' : 'MacBook Pro 14 · M3 Pro'}</text><circle cx="200" cy="92" r="24" fill="none" stroke="#31435C" stroke-width="5"/><circle cx="200" cy="92" r="24" fill="none" stroke="#5B7CA3" stroke-width="5" stroke-dasharray="40 111"/>`) +
      `<polygon points="35,140 265,140 285,178 15,178" fill="#2B3038" stroke="#4A505C" stroke-width="1.3"/>` +
      Array.from({ length: 5 }, (_, r) => `<rect x="${48 + (r % 2) * 6}" y="${148 + r * 5}" width="204" height="2.6" fill="#454C58"/>`).join('') +
      `<rect x="105" y="160" width="90" height="10" rx="3" fill="#1B1F27" stroke="#3A4048"/>` +
      `<rect x="12" y="186" width="276" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [30, 70, 110, 150, 190, 230, 270].map((x) => `<line x1="${x}" y1="189" x2="${x}" y2="201" stroke="#8A94A2" stroke-width="2"/>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (/^(laptop-.*|desktop-framework-desktop)-board$/.test(slug)) {
    // Laptop mainboard: PCB with SoC, memory slots (T480) or Apple unified-memory layout, bottom pin strip.
    const W = 300, H = 220;
    const isT480 = /t480/.test(slug);
    let s = pcbBoard(W, H, isT480 ? 'hw-pcb-black' : 'hw-pcb-blue', 8);
    s += hole(10, 10, 3.5) + hole(W - 10, 10, 3.5) + hole(10, H - 26, 3.5) + hole(W - 10, H - 26, 3.5);
    if (isT480) {
      s += `<rect x="24" y="22" width="86" height="62" rx="4" fill="#C9D2DC" stroke="#8A94A2"/><rect x="34" y="32" width="66" height="42" rx="3" fill="#39404C"/>` +
        `<text x="67" y="58" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="9" font-weight="800">8TH GEN U</text>` +
        `<rect x="126" y="18" width="150" height="16" rx="2" fill="#14171C" stroke="#3A4048"/><rect x="126" y="42" width="150" height="16" rx="2" fill="#14171C" stroke="#3A4048"/>` +
        `<rect x="24" y="100" width="120" height="34" rx="3" fill="#14171C" stroke="#3A4048"/><rect x="170" y="100" width="106" height="34" rx="3" fill="#14171C" stroke="#3A4048"/>` +
        icChip(130, 146, 44, 34, 'PMIC', '', 3, 'qfn') + smd(60, 150, 13, 6, '#1C1F26') + smd(220, 150, 13, 6, '#C88D48');
    } else if (/framework/.test(slug)) {
      s += `<rect x="24" y="22" width="86" height="62" rx="4" fill="#C9D2DC" stroke="#8A94A2"/><rect x="34" y="32" width="66" height="42" rx="3" fill="#39404C"/>` +
        `<text x="67" y="58" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="9" font-weight="800">MAINBOARD</text>` +
        (/framework-12/.test(slug)
          ? `<rect x="126" y="18" width="150" height="16" rx="2" fill="#14171C" stroke="#3A4048"/><rect x="126" y="42" width="70" height="12" rx="2" fill="#2F6DB4"/>`
          : `<rect x="126" y="18" width="150" height="16" rx="2" fill="#14171C" stroke="#3A4048"/><rect x="126" y="42" width="150" height="16" rx="2" fill="#14171C" stroke="#3A4048"/>`) +
        `<rect x="24" y="100" width="120" height="34" rx="3" fill="#14171C" stroke="#3A4048"/><rect x="170" y="100" width="106" height="34" rx="3" fill="#14171C" stroke="#3A4048"/>` +
        icChip(130, 146, 44, 34, 'EC', '', 3, 'qfn') + smd(60, 150, 13, 6, '#C88D48') + smd(220, 150, 13, 6, '#1C1F26');
    } else if (/xps|x1-carbon|zephyrus|legion/.test(slug)) {
      s += `<rect x="24" y="22" width="86" height="62" rx="4" fill="#C9D2DC" stroke="#8A94A2"/><rect x="34" y="32" width="66" height="42" rx="3" fill="#39404C"/>` +
        `<text x="67" y="58" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="8" font-weight="800">${/framework-desktop/.test(slug) ? 'AI MAX' : /legion/.test(slug) ? 'RYZEN HS' : /zephyrus/.test(slug) ? 'RYZEN 9' : /x1-carbon/.test(slug) ? '13TH GEN' : 'CORE ULTRA'}</text>` +
        `<rect x="126" y="18" width="64" height="40" rx="2" fill="#14171C" stroke="#3A4048"/><rect x="198" y="18" width="64" height="40" rx="2" fill="#14171C" stroke="#3A4048"/>` +
        `<rect x="126" y="72" width="136" height="16" rx="2" fill="#2F6DB4"/>` +
        `<rect x="24" y="100" width="252" height="30" rx="3" fill="#14171C" stroke="#3A4048"/>` +
        icChip(128, 146, 44, 34, 'PMIC', '', 3, 'qfn') + smd(60, 150, 13, 6, '#C88D48') + smd(220, 150, 13, 6, '#1C1F26');
    } else {
      s += `<rect x="92" y="26" width="116" height="86" rx="6" fill="#C9D2DC" stroke="#8A94A2"/>` +
        `<rect x="104" y="38" width="92" height="62" rx="4" fill="#39404C"/>` +
        `<text x="150" y="72" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="10" font-weight="800">${/m4/.test(slug) ? 'M4 PRO' : 'M3 PRO'}</text>` +
        `<rect x="24" y="30" width="52" height="30" rx="3" fill="url(#hw-metal-h)" stroke="#7C8894"/><rect x="224" y="30" width="52" height="30" rx="3" fill="url(#hw-metal-h)" stroke="#7C8894"/>` +
        `<rect x="24" y="120" width="252" height="36" rx="3" fill="#14171C" stroke="#3A4048"/>` +
        icChip(128, 164, 44, 26, 'PMIC', '', 3, 'qfn') + smd(60, 140, 13, 6, '#C88D48') + smd(226, 140, 13, 6, '#1C1F26');
    }
    s += `<rect x="12" y="200" width="276" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [24, 58, 92, 126, 160, 194, 228, 262].map((x) => `<line x1="${x}" y1="203" x2="${x}" y2="215" stroke="#8A94A2" stroke-width="2"/>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'cooler-hyper-212-evo') {
    // Hyper 212 EVO tower cooler: fin stack + 120mm fan on the front face, heatpipe tips on top, fan-header pin strip.
    const W = 190, H = 200;
    let s = `<rect x="78" y="16" width="92" height="150" rx="4" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.3"/>` +
      Array.from({ length: 7 }, (_, i) => `<line x1="84" y1="${34 + i * 18}" x2="164" y2="${34 + i * 18}" stroke="#8A94A2" stroke-width="1.6"/>`).join('') +
      [92, 112, 132, 152].map((x) => `<circle cx="${x}" cy="16" r="3" fill="#C8A24A"/>`).join('') +
      `<rect x="14" y="34" width="62" height="132" rx="6" fill="#1D2129" stroke="#454C58" stroke-width="1.4"/>` +
      `<circle cx="45" cy="100" r="24" fill="#12151B" stroke="#3A4048" stroke-width="2"/>` +
      Array.from({ length: 9 }, (_, i) => `<path d="M45 100 m-4 -3 q15 -10 24 -2 q-10 8 -20 6 z" fill="#2A303A" transform="rotate(${i * 40} 45 100)"/>`).join('') +
      `<circle cx="45" cy="100" r="8" fill="#232833" stroke="#454C58"/>` +
      `<rect x="12" y="178" width="166" height="16" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [26, 60, 94, 128].map((x) => `<line x1="${x}" y1="181" x2="${x}" y2="191" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="95" y="173" text-anchor="middle" fill="#39404C" font-family="sans-serif" font-size="9" font-weight="800">HYPER 212 EVO</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'desktop-mac-mini-m4') {
    // Mac mini (M4): small square slab seen from above, front USB-C + headphone ports on the front edge.
    const W = 240, H = 150;
    let s = `<rect x="30" y="18" width="180" height="96" rx="10" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.5"/>` +
      `<rect x="30" y="104" width="180" height="10" fill="#9AA4B1"/>` +
      `<rect x="42" y="122" width="36" height="12" rx="6" fill="#14171C"/><circle cx="168" cy="128" r="6" fill="#14171C"/>` +
      `<circle cx="120" cy="66" r="5" fill="#E8EDF2" stroke="#9AA4B1"/>`;
    if (!inStudio) s += `<text x="120" y="52" text-anchor="middle" fill="#39404C" font-family="sans-serif" font-size="10" font-weight="800">MAC MINI · M4</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'crystal-3225-xrcjh') {
    // 3225 metal-can crystal: silver rounded rect, 4 corner pads (crystal diagonal / GND diagonal).
    const W = 200, H = 140;
    let s = `<rect x="34" y="26" width="132" height="88" rx="10" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.4"/>` +
      [[44, 44], [156, 44], [156, 96], [44, 96]].map(([x, y]) => `<rect x="${x - 9}" y="${y - 6}" width="18" height="12" rx="2" fill="url(#hw-gold)"/>`).join('');
    if (!inStudio) s += `<text x="100" y="126" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="700">3225 · 3.2×2.5</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'inductor-shielded-4x4-lqh44pn') {
    // Shielded power inductor: dark resin body, copper winding window on top, end terminals.
    const W = 180, H = 140;
    let s = `<rect x="38" y="28" width="104" height="84" rx="6" fill="#23262D" stroke="#4A505C" stroke-width="1.4"/>` +
      `<circle cx="90" cy="66" r="24" fill="none" stroke="#B87333" stroke-width="7"/>` +
      `<circle cx="90" cy="66" r="13" fill="#14171C"/>` +
      `<rect x="30" y="100" width="16" height="14" fill="url(#hw-metal-h)"/><rect x="134" y="100" width="16" height="14" fill="url(#hw-metal-h)"/>`;
    if (!inStudio) s += `<text x="90" y="130" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="700">10µH · SHIELDED</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'switch-tactile-smd-6x6') {
    // 6×6mm SMD tactile: black body, centre actuator, 4 side pads (2 per side, pairs common).
    const W = 180, H = 140;
    let s = `<rect x="48" y="24" width="84" height="92" rx="6" fill="#17191E" stroke="#3A4048" stroke-width="1.4"/>` +
      `<circle cx="90" cy="62" r="17" fill="#2B3038" stroke="#454C58"/>` +
      [[40, 45], [40, 95], [140, 45], [140, 95]].map(([x, y]) => `<rect x="${x - 9}" y="${y - 6}" width="18" height="12" rx="2" fill="url(#hw-metal-h)"/>`).join('');
    if (!inStudio) s += `<text x="90" y="104" text-anchor="middle" fill="#E8EDF2" font-family="sans-serif" font-size="8" font-weight="800">TACT 6×6</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^ic-/.test(slug)) {
    // Teardown-documented phone audio/haptic ICs: QFN body labelled from Device spec, placeholder pin strip.
    const W = 170, H = 140;
    let s = icChip(48, 22, 74, 74, String(specVal(c, 'device') || 'IC').slice(0, 14), '', 6, 'qfn') +
      `<rect x="24" y="112" width="122" height="16" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [36, 68, 100, 132].map((x) => `<line x1="${x}" y1="115" x2="${x}" y2="125" stroke="#8A94A2" stroke-width="2"/>`).join('');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'bq25790') {
    // BQ25790 WCSP: 8 rows (A-H) × 7 cols ball array, A1 upper-left; verified balls grouped in data.
    const W = 200, H = 196;
    let s = `<rect x="18" y="16" width="164" height="164" rx="8" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      Array.from({ length: 8 }, (_, r) => Array.from({ length: 7 }, (_, c2) => `<circle cx="${30 + c2 * 24}" cy="${28 + r * 20}" r="3.2" fill="url(#hw-gold)"/>`).join('')).join('');
    if (!inStudio) s += `<text x="100" y="190" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="700">BQ25790 · WCSP-56</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^socket-(lga|am)/.test(slug)) {
    // LGA socket: frame with retention lever, gold land field inside, ILM hinge on top.
    const W = 200, H = 200;
    let s = `<rect x="30" y="30" width="140" height="140" rx="8" fill="#23262D" stroke="#4A505C" stroke-width="1.5"/>` +
      `<rect x="42" y="42" width="116" height="116" rx="4" fill="#14171C"/>` +
      Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c2) => `<circle cx="${54 + c2 * 12}" cy="${54 + r * 12}" r="1.7" fill="url(#hw-gold)" opacity=".55"/>`).join('')).join('') +
      `<rect x="30" y="16" width="140" height="10" rx="4" fill="#9AA4B1"/>` +
      `<rect x="168" y="52" width="10" height="70" rx="4" fill="#9AA4B1"/>`;
    return { w: W, h: H, svg: s };
  }

  if (/^sensor-(imx|jn1|gn2|samsung)/.test(slug)) {
    // Mobile camera sensor: square package with exposed die window + bond frame, placeholder pin strip.
    const W = 170, H = 140;
    let s = `<rect x="38" y="18" width="94" height="84" rx="6" fill="#14171C" stroke="#3A4048" stroke-width="1.4"/>` +
      `<rect x="62" y="34" width="46" height="38" rx="3" fill="#1B2A3A" stroke="#31435C"/>` +
      `<circle cx="85" cy="53" r="10" fill="#0E1E33" stroke="#5B7CA3"/>` +
      `<rect x="24" y="112" width="122" height="16" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [36, 68, 100, 132].map((x) => `<line x1="${x}" y1="115" x2="${x}" y2="125" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="85" y="90" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="10" font-weight="800">${esc(specVal(c, 'device') || 'SENSOR')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'lan8720a') {
    // LAN8720A 24-QFN: perimeter pads CCW from pin-1 marker (west 1-6, south 7-12, east 13-18, north 19-24), EP centre.
    const W = 200, H = 190;
    let s = `<rect x="50" y="30" width="100" height="100" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      `<circle cx="62" cy="42" r="3" fill="#C8CFD9"/>` +
      [42, 58, 74, 90, 106, 122].map((y) => `<rect x="42" y="${y - 4}" width="8" height="8" fill="url(#hw-gold)"/><rect x="150" y="${y - 4}" width="8" height="8" fill="url(#hw-gold)"/>`).join('') +
      [62, 78, 94, 110, 126, 142].map((x) => `<rect x="${x - 4}" y="22" width="8" height="8" fill="url(#hw-gold)"/><rect x="${x - 4}" y="130" width="8" height="8" fill="url(#hw-gold)"/>`).join('') +
      `<rect x="92" y="72" width="16" height="16" fill="url(#hw-metal-h)"/>`;
    if (!inStudio) s += `<text x="100" y="182" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="700">LAN8720A · RMII PHY</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'pcie-x16-slot') {
    // PCIe x16 slot: long black housing, gold contact fingers along the bottom edge, latch at right end.
    const W = 220, H = 120;
    let s = `<rect x="14" y="34" width="192" height="30" rx="4" fill="#14171C" stroke="#3A4048" stroke-width="1.3"/>` +
      Array.from({ length: 24 }, (_, i) => `<rect x="${20 + i * 8}" y="56" width="5" height="14" fill="url(#hw-gold)"/>`).join('') +
      `<rect x="196" y="28" width="10" height="42" rx="3" fill="#C9D2DC"/>` +
      `<rect x="14" y="92" width="192" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [28, 52, 76, 100, 124, 148, 172, 196].map((x) => `<line x1="${x}" y1="95" x2="${x}" y2="107" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="110" y="20" text-anchor="middle" fill="#39404C" font-family="sans-serif" font-size="10" font-weight="800">PCIE X16 SLOT</text>`;
    return { w: W, h: H, svg: s };
  }

  if (/^cooler-(dark-rock|nh-u12a|nh-d15)/.test(slug)) {
    // Dual-tower cooler: two fin stacks, front fan between towers, fan-header pin strip.
    const W = 190, H = 200;
    let s = `<rect x="34" y="18" width="38" height="148" rx="4" fill="url(#hw-metal-h)" stroke="#7C8894"/>` +
      `<rect x="118" y="18" width="38" height="148" rx="4" fill="url(#hw-metal-h)" stroke="#7C8894"/>` +
      Array.from({ length: 7 }, (_, i) => `<line x1="38" y1="${36 + i * 18}" x2="68" y2="${36 + i * 18}" stroke="#8A94A2" stroke-width="1.6"/><line x1="122" y1="${36 + i * 18}" x2="152" y2="${36 + i * 18}" stroke="#8A94A2" stroke-width="1.6"/>`).join('') +
      `<rect x="76" y="30" width="38" height="124" rx="6" fill="#1D2129" stroke="#454C58"/>` +
      `<circle cx="95" cy="92" r="16" fill="#12151B" stroke="#3A4048" stroke-width="2"/>` +
      `<rect x="12" y="178" width="166" height="16" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [26, 60, 94, 128].map((x) => `<line x1="${x}" y1="181" x2="${x}" y2="191" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="95" y="172" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="9" font-weight="800">${esc(specVal(c, 'device') || 'COOLER')}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-bmp390') {
    // BMP390 LGA-10: metal-lid body with sequential pad strip presentation (pin 1 at left).
    const W = 220, H = 150;
    let s = `<rect x="40" y="18" width="140" height="64" rx="8" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.4"/>` +
      `<circle cx="58" cy="36" r="4" fill="#14171C"/>` +
      `<rect x="14" y="104" width="192" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [28, 47, 66, 85, 104, 123, 142, 161, 180, 199].map((x) => `<line x1="${x}" y1="107" x2="${x}" y2="119" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="110" y="58" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="10" font-weight="800">BMP390</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-bme690') {
    // BME690 LGA-8: metal-lid body with sequential pad strip presentation (pin 1 at left).
    const W = 200, H = 140;
    let s = `<rect x="44" y="16" width="112" height="62" rx="7" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.4"/>` +
      `<circle cx="62" cy="34" r="3.5" fill="#14171C"/><circle cx="138" cy="60" r="5" fill="#14171C" opacity=".65"/>` +
      `<rect x="16" y="100" width="168" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [30, 52, 74, 96, 118, 140, 162, 184].map((x) => `<line x1="${x}" y1="103" x2="${x}" y2="115" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="100" y="52" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="10" font-weight="800">BME690</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-bma400') {
    // BMA400 LGA-12: metal-lid body with sequential pad strip presentation (pin 1 at left).
    const W = 200, H = 140;
    let s = `<rect x="52" y="16" width="96" height="62" rx="7" fill="url(#hw-metal-h)" stroke="#7C8894" stroke-width="1.4"/>` +
      `<circle cx="68" cy="34" r="3.5" fill="#14171C"/>` +
      `<rect x="10" y="100" width="180" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [24, 39, 54, 69, 84, 99, 114, 129, 144, 159, 174, 189].map((x) => `<line x1="${x}" y1="103" x2="${x}" y2="115" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="100" y="52" text-anchor="middle" fill="#39404C" font-family="monospace" font-size="10" font-weight="800">BMA400</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-sgp41') {
    // SGP41 DFN-6: dark body, centre GND pad, 6-pad strip presentation (pin 1 at left).
    const W = 200, H = 140;
    let s = `<rect x="44" y="16" width="112" height="62" rx="7" fill="#171A20" stroke="#454C58" stroke-width="1.4"/>` +
      `<circle cx="62" cy="34" r="4" fill="#C8CFD9"/>` +
      `<rect x="90" y="40" width="20" height="14" fill="url(#hw-metal-h)"/>` +
      `<rect x="16" y="100" width="172" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [38, 64, 90, 116, 142, 168].map((x) => `<line x1="${x}" y1="103" x2="${x}" y2="115" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="100" y="92" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="10" font-weight="800">SGP41</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'max17055') {
    // MAX17055 TDFN-10: black body, exposed pad centre, 10-pad strip presentation (pin 1 at left).
    const W = 220, H = 150;
    let s = `<rect x="44" y="18" width="132" height="70" rx="6" fill="#14171C" stroke="#454C58" stroke-width="1.4"/>` +
      `<circle cx="62" cy="36" r="4" fill="#C8CFD9"/>` +
      `<rect x="100" y="44" width="20" height="16" fill="url(#hw-metal-h)"/>` +
      `<rect x="14" y="104" width="192" height="18" rx="3" fill="#EDEFF2" stroke="#9AA3AD"/>` +
      [28, 47, 66, 85, 104, 123, 142, 161, 180, 199].map((x) => `<line x1="${x}" y1="107" x2="${x}" y2="119" stroke="#8A94A2" stroke-width="2"/>`).join('');
    if (!inStudio) s += `<text x="110" y="80" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="10" font-weight="800">MAX17055</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-ams1117' || slug === 'ic-lm1117' || slug === 'ic-sgm2212') {
    // SOT-223 bare LDO: wide body, full-width top tab (VOUT side ⚠ TO-252 drawing only), 3 gull-wing leads
    // on the bottom edge — pin 1 GND/ADJ, 2 VOUT, 3 VIN left-to-right (top view). Lead centres = data pin x.
    const W = 150, H = 110;
    let s = `<rect x="58" y="12" width="34" height="24" rx="2" fill="url(#hw-metal-h)" stroke="#69717F"/>` +
      `<rect x="34" y="34" width="82" height="52" rx="4" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      [52, 83, 114].map((lx) => `<rect x="${lx - 4}" y="86" width="8" height="12" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/><rect x="${lx - 6}" y="98" width="12" height="4" rx="1" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
      `<circle cx="44" cy="46" r="3" fill="#24272F" stroke="#565E6C"/>` +
      `<text x="75" y="68" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="11" font-weight="700">${slug === 'ic-sgm2212' ? 'SGM2212' : slug === 'ic-lm1117' ? 'LM1117' : 'AMS1117'}</text>`;
    if (!inStudio) (slug === 'ic-sgm2212' ? [['GND', 52], ['VOUT', 83], ['VIN', 114]] : [['ADJ', 52], ['VOUT', 83], ['VIN', 114]]).forEach(([t, lx]) => { s += `<text x="${lx}" y="109" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="6" font-weight="700">${t}</text>`; });
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-tsl2591' || slug === 'ic-sgp30' || slug === 'ic-aht20' || slug === 'ic-sgp40') {
    // FN/DFN-6 dual-flat-no-leads: 3 pads per long side, pin-1 dot.
    // TSL2591: SCL INT GND | SDA VDD NC. SGP30: VDD VSS SDA | SCL VDDH R.
    const W = 96, H = 80;
    let s = `<rect x="30" y="18" width="36" height="44" rx="3" fill="url(#hw-ic)" stroke="#484E5A"/>` +
      [26, 40, 54].map((cy) => `<rect x="22" y="${cy - 4}" width="8" height="8" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/><rect x="66" y="${cy - 4}" width="8" height="8" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
      `<circle cx="36" cy="25" r="2.4" fill="#9AA3B2"/>` +
      (inStudio ? '' : `<text x="48" y="44" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="6.5" font-weight="700">${slug === 'ic-sgp40' ? 'SGP40' : slug === 'ic-sgp30' ? 'SGP30' : slug === 'ic-aht20' ? 'AHT20' : 'TSL2591'}</text>`);
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-st7796s' || slug === 'ic-pcd8544' || slug === 'ic-ssd1680' || slug === 'ic-ssd1306' || slug === 'ic-ili9341' || slug === 'ic-gc9a01' || slug === 'ic-st7789v') {
    // COG bare driver dies: long thin silicon strip with gold bump rows along both long edges + tray pads row.
    const isPcd = slug === 'ic-pcd8544';
    const dieName = slug === 'ic-ssd1680' ? 'SSD1680' : slug === 'ic-ssd1306' ? 'SSD1306' : slug === 'ic-ili9341' ? 'ILI9341' : slug === 'ic-gc9a01' ? 'GC9A01A' : slug === 'ic-st7789v' ? 'ST7789V' : isPcd ? 'PCD8544' : 'ST7796S';
    const W = 200, H = isPcd ? 100 : 110, dieY = 34, dieH = isPcd ? 22 : 28;
    const pinMap = { 'ic-ssd1680': [[44, 'VCI'], [60, 'VDD'], [76, 'SCL'], [92, 'SDA'], [108, 'CS#'], [124, 'D/C#'], [140, 'RES#'], [156, 'BUSY'], [172, 'TSDA'], [188, 'TSCL']], 'ic-ssd1306': [[52, 'VDD'], [68, 'VCC'], [84, 'VSS'], [100, 'SCLK'], [116, 'SDIN'], [132, 'CS#'], [148, 'D/C#'], [164, 'RES#']], 'ic-ili9341': [[52, 'VDDI'], [68, 'VCI'], [84, 'SCL'], [100, 'SDA'], [116, 'SDO'], [132, 'CSX'], [148, 'D/CX'], [164, 'RESX']], 'ic-gc9a01': [[52, 'IOVCC'], [68, 'VCI'], [84, 'SCL'], [100, 'SDA'], [116, 'SDO'], [132, 'CSX'], [148, 'DCX'], [164, 'RESX']], 'ic-st7789v': [[52, 'VDDI'], [68, 'VDD'], [84, 'CSX'], [100, 'DCX'], [116, 'SDA'], [132, 'SDO'], [148, 'SCL*']] };
    const pm = pinMap[slug];
    const pinXs = pm ? pm.map((q) => q[0]) : isPcd ? [52, 68, 84, 100, 116, 132, 148, 164, 180] : [52, 68, 84, 100, 116, 132, 148, 164];
    const pinLbl = pm ? pm.map((q) => q[1]) : isPcd ? ['VSS', 'VDD', 'VLCD', 'SCLK', 'SDIN', 'D/C', 'SCE', 'RES', 'OSC'] : ['VDDI', 'VDD', 'VDDA', 'SCL', 'SDA', 'SDO', 'CSX', 'DCX'];
    let s = `<rect x="${slug === 'ic-ssd1680' ? 28 : 36}" y="${dieY}" width="${slug === 'ic-ssd1680' ? 168 : 128}" height="${dieH}" rx="2" fill="#232833" stroke="#4A5262"/>` +
      Array.from({ length: 16 }, (_, i) => 40 + i * 8).map((bx) => `<rect x="${bx}" y="${dieY - 5}" width="3.4" height="5" fill="url(#hw-gold)"/><rect x="${bx}" y="${dieY + dieH}" width="3.4" height="5" fill="url(#hw-gold)"/>`).join('') +
      `<text x="100" y="${dieY + dieH / 2 + 4}" text-anchor="middle" fill="#C8CFD9" font-family="monospace" font-size="9" font-weight="700">${dieName}</text>` +
      pinXs.map((px) => `<rect x="${px - 4}" y="${isPcd ? 80 : 88}" width="8" height="8" rx="1" fill="url(#hw-gold)" stroke="#6E4C0B" stroke-width="0.5"/>`).join('');
    if (!inStudio) pinXs.forEach((px, i) => { s += `<text x="${px}" y="${isPcd ? 76 : 84}" text-anchor="middle" fill="#DDEBFF" font-family="monospace" font-size="5" font-weight="700">${pinLbl[i]}</text>`; });
    return { w: W, h: H, svg: s };
  }

  if (/^chipset-/.test(slug)) {
    // Desktop PCH/Chipset FCBGA (e.g. AMD X870E dual-die Promontory 21): green substrate, twin mirror silicon dies, MLCC ring
    const W = 210, H = 180;
    const lbl = (slug.replace(/^chipset-/, '').toUpperCase());
    let s = `<rect x="22" y="16" width="166" height="148" rx="8" fill="url(#hw-pcb-green)" stroke="#2D6B42" stroke-width="1.5"/>` +
      Array.from({ length: 8 }, (_, i) => smd(34 + i * 18, 26, 8, 4, '#C88D48') + smd(34 + i * 18, 150, 8, 4, '#C88D48')).join('') +
      `<rect x="42" y="46" width="56" height="86" rx="3" fill="#262E3A" stroke="#7E8BA0" stroke-width="1.2"/>` +
      `<rect x="112" y="46" width="56" height="86" rx="3" fill="#262E3A" stroke="#7E8BA0" stroke-width="1.2"/>` +
      `<rect x="48" y="52" width="44" height="74" rx="2" fill="url(#hw-sheen)"/>` +
      `<rect x="118" y="52" width="44" height="74" rx="2" fill="url(#hw-sheen)"/>` +
      `<circle cx="34" cy="148" r="3" fill="url(#hw-gold)"/>` +
      `<text x="105" y="174" text-anchor="middle" fill="#DCE4EE" font-family="monospace" font-size="9" font-weight="800">AMD ${esc(lbl)} CHIPSET</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sensor-ov5647') {
    // OmniVision OV5647 5MP CSP camera sensor: dark package with iridescent CMOS pixel array window + gold bond pads
    const W = 170, H = 140;
    let s = `<rect x="22" y="18" width="126" height="104" rx="5" fill="url(#hw-ic)" stroke="#4A515E" stroke-width="1.2"/>` +
      `<rect x="44" y="34" width="82" height="62" rx="3" fill="#1B2D47" stroke="#6E93C4" stroke-width="1.2"/>` +
      `<rect x="54" y="42" width="62" height="46" rx="2" fill="#2E4F7A" opacity="0.85"/>` +
      `<line x1="54" y1="56" x2="116" y2="56" stroke="#7DB2F0" stroke-width="0.6" opacity="0.4"/>` +
      `<line x1="54" y1="72" x2="116" y2="72" stroke="#7DB2F0" stroke-width="0.6" opacity="0.4"/>` +
      `<circle cx="32" cy="28" r="2.6" fill="url(#hw-gold)"/>` +
      `<text x="85" y="113" text-anchor="middle" fill="#C8D0DC" font-family="monospace" font-size="8" font-weight="700">OV5647 5MP CMOS</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sensor-scd30') {
    // Sensirion SCD30 NDIR CO2 sensor module: green PCB + white/gold optical waveguide cavity + 7-pin header
    const W = 210, H = 148;
    let s = pcbBoard(W, H, 'hw-pcb-green', 6) +
      `<rect x="18" y="16" width="174" height="78" rx="6" fill="#F0F2F5" stroke="#A6AEBC" stroke-width="1.3"/>` +
      `<rect x="30" y="26" width="72" height="58" rx="24" fill="url(#hw-gold)" stroke="#946D1B" stroke-width="1"/>` +
      `<circle cx="66" cy="55" r="16" fill="#1D2129" stroke="#C99D38" stroke-width="1.2"/>` +
      `<text x="146" y="50" text-anchor="middle" fill="#232833" font-family="sans-serif" font-size="9.5" font-weight="800">SENSIRION</text>` +
      `<text x="146" y="65" text-anchor="middle" fill="#4D5566" font-family="monospace" font-size="8.5" font-weight="700">SCD30 CO2</text>` +
      hdr(36, 128, 7, 22, false, 'gold');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'module-hm10') {
    // HMSoft HM-10 BLE 4.0 module: blue PCB, gold 2.4GHz PCB meander antenna at top, CC2541 QFN, 32MHz crystal, castellated pads
    const W = 156, H = 220;
    let s = pcbBoard(W, H, 'hw-pcb-blue', 5) +
      `<path d="M26 40 V16 H44 V36 H62 V16 H80 V36 H98 V16 H116 V36 H130 V16" fill="none" stroke="url(#hw-gold)" stroke-width="4" stroke-linecap="square"/>` +
      icChip(46, 74, 64, 64, 'CC2541', 'TI BLE', 8, 'qfn') +
      `<rect x="58" y="152" width="40" height="22" rx="3" fill="url(#hw-metal-h)" stroke="#69717F"/>` +
      `<text x="78" y="166" text-anchor="middle" fill="#232833" font-family="monospace" font-size="7" font-weight="700">32.000</text>` +
      Array.from({ length: 13 }, (_, i) => `<rect x="0" y="${48 + i * 12}" width="8" height="6" rx="1" fill="url(#hw-gold)"/><rect x="${W - 8}" y="${48 + i * 12}" width="8" height="6" rx="1" fill="url(#hw-gold)"/>`).join('') +
      `<text x="78" y="204" text-anchor="middle" fill="#E8EDF2" font-family="monospace" font-size="9" font-weight="800">HM-10 BLE 4.0</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sfa30') {
    // Sensirion SFA30 formaldehyde electrochemical module: white housing with circular gas diffusion membrane + 7-pin edge
    const W = 180, H = 140;
    let s = `<rect x="18" y="14" width="144" height="108" rx="7" fill="#F2F4F7" stroke="#9AA3B2" stroke-width="1.4"/>` +
      `<circle cx="66" cy="66" r="30" fill="#DCE1E8" stroke="#8D96A6" stroke-width="1.2"/>` +
      `<circle cx="66" cy="66" r="22" fill="#FFFFFF" stroke="#B5BDC9" stroke-width="0.9"/>` +
      `<text x="126" y="58" text-anchor="middle" fill="#232833" font-family="sans-serif" font-size="9" font-weight="800">SENSIRION</text>` +
      `<text x="126" y="73" text-anchor="middle" fill="#4D5566" font-family="monospace" font-size="8.5" font-weight="700">SFA30</text>` +
      `<text x="126" y="85" text-anchor="middle" fill="#6A7382" font-family="monospace" font-size="6.5">HCHO</text>` +
      hdr(38, 126, 7, 16, false, 'gold');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'sdp810') {
    // Sensirion SDP810 differential pressure sensor: blue/black body + dual protruding barbed hose ports + 4-pin header
    const W = 180, H = 156;
    let s = `<rect x="48" y="8" width="18" height="34" rx="4" fill="#232833" stroke="#565E6E" stroke-width="1"/>` +
      `<rect x="114" y="8" width="18" height="34" rx="4" fill="#232833" stroke="#565E6E" stroke-width="1"/>` +
      `<rect x="28" y="38" width="124" height="86" rx="8" fill="url(#hw-pcb-blue)" stroke="#1C4E9E" stroke-width="1.4"/>` +
      `<text x="90" y="74" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="10" font-weight="800">SENSIRION</text>` +
      `<text x="90" y="92" text-anchor="middle" fill="#DCEBFF" font-family="monospace" font-size="9" font-weight="700">SDP810</text>` +
      hdr(54, 134, 4, 24, false, 'gold');
    return { w: W, h: H, svg: s };
  }

  if (slug === 'slf3s-0600f') {
    // Sensirion SLF3S-0600F liquid flow sensor: white medical microfluidic body with inline dual fluid ports + 6-pin electrical tab
    const W = 220, H = 120;
    let s = `<rect x="10" y="48" width="32" height="24" rx="4" fill="#E3E7EE" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<rect x="178" y="48" width="32" height="24" rx="4" fill="#E3E7EE" stroke="#9AA3B2" stroke-width="1.2"/>` +
      `<rect x="40" y="24" width="140" height="72" rx="8" fill="#F5F7FA" stroke="#9AA3B2" stroke-width="1.4"/>` +
      `<rect x="62" y="52" width="96" height="16" rx="8" fill="#D8E8F8" stroke="#7AA8D8" stroke-width="1"/>` +
      `<text x="110" y="42" text-anchor="middle" fill="#232833" font-family="sans-serif" font-size="8.5" font-weight="800">SENSIRION SLF3S-0600F</text>` +
      hdr(62, 102, 6, 18, false, 'gold');
    return { w: W, h: H, svg: s };
  }
  if (slug === 'ic-sph0641' || slug === 'ic-sph0645') {
    // Knowles MEMS microphone: brushed metallic acoustic shield can + gold acoustic port ring
    const W = 180, H = 128;
    const lbl = slug === 'ic-sph0641' ? 'SPH0641' : 'SPH0645';
    let s = `<rect x="22" y="20" width="136" height="88" rx="5" fill="url(#hw-rf-can)" stroke="#6D7584" stroke-width="1.2"/>` +
      `<rect x="27" y="25" width="126" height="78" rx="3" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="0.7"/>` +
      `<circle cx="56" cy="64" r="16" fill="url(#hw-gold)" stroke="#7D5B14" stroke-width="1"/>` +
      `<circle cx="56" cy="64" r="9.5" fill="#121419" stroke="#4A515E" stroke-width="0.8"/>` +
      `<text x="112" y="58" text-anchor="middle" fill="#2A303C" font-family="monospace" font-size="10.5" font-weight="800">${lbl}</text>` +
      `<text x="112" y="73" text-anchor="middle" fill="#4D5566" font-family="monospace" font-size="7">KNOWLES MEMS</text>` +
      `<circle cx="144" cy="34" r="2.8" fill="#3A404D"/>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-ms5837' || slug === 'ic-ms4525do') {
    // TE Connectivity ceramic base + stainless steel circular gel-filled pressure port cap
    const W = 160, H = 160;
    const lbl = slug === 'ic-ms5837' ? 'MS5837' : 'MS4525DO';
    let s = `<rect x="24" y="24" width="112" height="112" rx="8" fill="#E5E1D6" stroke="#9A9486" stroke-width="1.2"/>` +
      `<circle cx="80" cy="80" r="42" fill="url(#hw-can-top)" stroke="#6A7382" stroke-width="1.4"/>` +
      `<circle cx="80" cy="80" r="28" fill="#252A34" stroke="#8C95A6" stroke-width="1"/>` +
      `<circle cx="80" cy="80" r="22" fill="#3A5878" opacity="0.78"/>` +
      `<ellipse cx="73" cy="72" rx="8" ry="4" fill="#FFFFFF" opacity="0.32" transform="rotate(-25 73 72)"/>` +
      `<text x="80" y="148" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="8.5" font-weight="700">${lbl}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-vl53l1x' || slug === 'ic-vl53l7cx') {
    // ST Optical LGA Time-of-Flight sensor: dark matte housing + dual SPAD/VCSEL IR optical apertures
    const W = 190, H = 120;
    const lbl = slug === 'ic-vl53l1x' ? 'VL53L1X' : 'VL53L7CX';
    let s = `<rect x="20" y="18" width="150" height="84" rx="5" fill="url(#hw-ic)" stroke="#4A515E" stroke-width="1.2"/>` +
      `<circle cx="66" cy="60" r="18" fill="#1B1117" stroke="#6E4858" stroke-width="1.2"/>` +
      `<circle cx="66" cy="60" r="11" fill="#4A192C" stroke="#944362" stroke-width="0.8"/>` +
      `<circle cx="124" cy="60" r="14" fill="#17121E" stroke="#5D4B7A" stroke-width="1.2"/>` +
      `<circle cx="124" cy="60" r="8" fill="#362154"/>` +
      `<circle cx="33" cy="30" r="2.8" fill="url(#hw-gold)"/>` +
      `<text x="95" y="95" text-anchor="middle" fill="#AEB6C4" font-family="monospace" font-size="8" font-weight="700">ST ${lbl} ToF</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-veml6075' || slug === 'ic-veml6070') {
    // Vishay OPLGA UV sensor: dark frame with transparent quartz window & visible silicon die
    const W = 160, H = 120;
    const lbl = slug === 'ic-veml6075' ? 'VEML6075' : 'VEML6070';
    let s = `<rect x="26" y="18" width="108" height="84" rx="4" fill="#1B1E26" stroke="#4A515E" stroke-width="1.1"/>` +
      `<rect x="42" y="30" width="76" height="52" rx="3" fill="#26344A" stroke="#6B84A8" stroke-width="1"/>` +
      `<rect x="58" y="42" width="24" height="24" rx="1.5" fill="#5E789E" stroke="#99B8E6" stroke-width="0.7"/>` +
      `<rect x="88" y="46" width="16" height="16" rx="1" fill="#465C7D" stroke="#83A1CC" stroke-width="0.7"/>` +
      `<circle cx="35" cy="28" r="2.4" fill="url(#hw-gold)"/>` +
      `<text x="80" y="96" text-anchor="middle" fill="#C8D0DC" font-family="monospace" font-size="7.5" font-weight="700">${lbl}</text>`;
    return { w: W, h: H, svg: s };
  }

  if (slug === 'ic-tgs2620') {
    // Figaro TO-5 stainless-steel cylindrical gas sensor can with double flameproof mesh cap
    const W = 150, H = 150;
    let s = `<circle cx="75" cy="75" r="54" fill="url(#hw-can-top)" stroke="#687180" stroke-width="1.4"/>` +
      `<circle cx="75" cy="75" r="40" fill="#1F242D" stroke="#8A93A3" stroke-width="1"/>` +
      `<circle cx="75" cy="75" r="38" fill="url(#hw-mesh)"/>` +
      `<rect x="122" y="69" width="12" height="12" rx="2" fill="url(#hw-metal-h)" stroke="#687180" stroke-width="0.8"/>` +
      `<text x="75" y="142" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="8.5" font-weight="700">FIGARO TGS2620</text>`;
    return { w: W, h: H, svg: s };
  }
  /* ================= 6a. BARE-CHIP PACKAGE ART (1:1 package shape by verified pin count) =================
     For bare ICs/sensors with no dedicated branch: package family is read from the entry's own
     verified text (specs/lead), body proportions from the electrical pin count. EP/PAD entries
     don't count as perimeter pins. Modules with dedicated branches never reach here. */
  {
    const pkgText = ((c.specs || []).map((s) => s.join(' ')).join(' ') + ' ' + (c.lead || '') + ' ' + (c.how || '')).toLowerCase();
    const isEda = c && (c.cat === 'EDA' || /^eda-/.test(slug));
    const isBare = isEda || /^ic-/.test(slug) || /^sensor-(sht|scd|vl53|bme|bmp|ccs|sgp|ina|ads|mcp|tmp|max|lm75|pcf|tca|tps|bq|dr?w|tpa|pcm|ina|acs|lis|icm|lsm|bmi|bma)/.test(slug) || /package|qfn|soic|tssop|ssop|dip|lqfp|vssop|lga|dfn|htsso|dsbga|sot/.test(pkgText);
    const elecPins = (c.pins || []).filter((p) => !/^(EP|PAD)$/i.test(p.id));
    const hasEP = (c.pins || []).some((p) => /^(EP|PAD)$/i.test(p.id)) || /ep|thermalpad/.test(pkgText);
    const inferredPinMatch = pkgText.match(/(?:lqfp|tqfp|qfp|qfn|wqfn|vqfn|dfn|soic|sop|ssop|tssop|msop|vssop|dip|pdip|bga|lga|sot-?23|to-?220|to-?252|to-?263|to-?92|pinheader_[12]x)[-_]?(\d{1,3})/);
    const inferredPins = inferredPinMatch ? Math.min(144, Math.max(2, parseInt(inferredPinMatch[1], 10) || 0)) : 0;
    const pinTotal = elecPins.length >= 3 ? elecPins.length : (isEda ? inferredPins : 0);
    const pkgKind = /to-?263|to263|to-?220|to220|to-?252|to252|dpak|d2pak/.test(pkgText) ? 'to263'
      : /lqfp|tqfp|qfp/.test(pkgText) ? 'qfp'
      : /htssop/.test(pkgText) ? 'htssop'
      : /tssop|msop/.test(pkgText) ? 'tssop'
      : /ssop/.test(pkgText) ? 'soic'
      : /dsbga|qfn|dfn|lga|bga|wson|ufqfpn|vqfn/.test(pkgText) ? 'qfn4'
      : /vssop|sot-?23|sot-?25|sot-?89|sot-?223|sot563|sot263|sc-?70/.test(pkgText) ? 'soic'
      : /soic|sop-?|so8|esop|spdip/.test(pkgText) ? 'soic'
      : /pdip|dip-?\d|\bdip\b/.test(pkgText) ? 'dip'
      : null;
    if (isBare && pkgKind && pinTotal >= 3) {
      const mark = (isEda && c.name ? String(c.name).split(':').pop() : slug.replace(/^(ic-|sensor-|eda-)/, '').replace(/-/g, ' ')).toUpperCase().slice(0, 14);
      if (pkgKind === 'to263') {
        // TO-263-5L (XL6019): body + center tab (=SW) + 2 leads/side
        const W = 150, H = 180;
        let s = `<rect x="38" y="34" width="74" height="112" rx="4" fill="url(#hw-ic)" stroke="#484E5A" stroke-width="1"/>` +
          `<rect x="55" y="6" width="40" height="34" rx="3" fill="url(#hw-metal-h)" stroke="#69717F"/>` +
          `<rect x="62" y="30" width="26" height="12" fill="#17191E"/>` +
          [0, 1].map((i) => `<rect x="22" y="${108 + i * 22}" width="18" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/><rect x="110" y="${108 + i * 22}" width="18" height="6" fill="url(#hw-metal-h)" stroke="#5C6470" stroke-width="0.5"/>`).join('') +
          `<circle cx="48" cy="48" r="3" fill="#24272F" stroke="#565E6C"/>` +
          `<text x="75" y="92" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="11" font-weight="700">${esc(mark)}</text>` +
          `<text x="75" y="108" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="6.5">${slug === 'ic-lm2596' ? 'TAB ?' : slug === 'ic-lm2576' ? 'TAB=GND' : 'TAB=SW'}</text>`;
        return { w: W, h: H, svg: s };
      }
      if (pkgKind === 'qfn4' || pkgKind === 'qfp') {
        const per = Math.min(20, Math.max(2, Math.ceil(pinTotal / 4)));
        const pitch = pkgKind === 'qfp' ? (per > 12 ? 6.5 : 9) : (per > 10 ? 7.5 : 11);
        const body = per * pitch + 26;
        const W = body + 36, H = body + 36, bx = (W - body) / 2, by = (H - body) / 2;
        let s = '';
        if (hasEP) s += `<rect x="${bx - 3}" y="${by - 3}" width="${body + 6}" height="${body + 6}" rx="3" fill="#3A4048"/>`;
        s += icChip(bx, by, body, body, mark, '', per, pkgKind);
        return { w: W, h: H, svg: s };
      }
      // dual-row packages (dip/soic/tssop/ssop/htssop/vssop/sot)
      const sidePins = Math.min(24, Math.max(2, Math.ceil(pinTotal / 2)));
      const pitch = pkgKind === 'dip' ? 11 : pkgKind === 'htssop' ? 13 : pkgKind === 'tssop' ? 8 : 10;
      const bodyW = pkgKind === 'dip' ? 52 : pkgKind === 'htssop' ? 66 : pkgKind === 'tssop' ? 46 : 54;
      const bodyH = sidePins * pitch + 18;
      const W = bodyW + 44, H = bodyH + 28, bx = (W - bodyW) / 2, by = 14;
      let s = '';
      if (hasEP) s += `<rect x="${bx - 4}" y="${by + 4}" width="${bodyW + 8}" height="${bodyH - 8}" rx="3" fill="#3A4048"/>`;
      s += icChip(bx, by, bodyW, bodyH, mark, '', sidePins, pkgKind === 'htssop' ? 'soic' : pkgKind);
      return { w: W, h: H, svg: s };
    }
    if (isEda && /pinheader|connector|socket|terminal|jst|molex|usb/.test(pkgText)) {
      const cols = Math.min(12, Math.max(2, pinTotal || 6));
      const W = Math.max(150, cols * 16 + 36), H = 96;
      const hx = (W - cols * 16) / 2;
      let s = `<rect x="${hx - 6}" y="22" width="${cols * 16 + 12}" height="38" rx="4" fill="#1D2129" stroke="#484F5E" stroke-width="1"/>`;
      s += hdr(hx + 8, 41, cols, 16, false, 'gold');
      s += `<text x="${W / 2}" y="80" text-anchor="middle" fill="#D5DBE4" font-family="monospace" font-size="9" font-weight="700">${esc(String(c.name || '').split(':').pop().slice(0, 18))}</text>`;
      return { w: W, h: H, svg: s };
    }
    if (isEda && /0402|0603|0805|1206|1210|2512|diode|resistor|capacitor|inductor/.test(pkgText)) {
      const W = 160, H = 96;
      const bodyCol = /capacitor/.test(pkgText) ? '#B87A3D' : /inductor/.test(pkgText) ? '#3A3F4B' : '#1E222A';
      let s = `<rect x="28" y="24" width="104" height="40" rx="5" fill="url(#hw-metal-v)" stroke="#5E6675" stroke-width="0.9"/>` +
        `<rect x="46" y="24" width="68" height="40" fill="${bodyCol}"/>` +
        `<text x="80" y="48" text-anchor="middle" fill="#E6ECF2" font-family="monospace" font-size="9" font-weight="700">${esc(String(c.name || '').split(':').pop().slice(0, 12))}</text>` +
        `<text x="80" y="82" text-anchor="middle" fill="#8C94A3" font-family="monospace" font-size="7.5">${esc((c._sub || 'SMD Component').slice(0, 22))}</text>`;
      return { w: W, h: H, svg: s };
    }
  }

  /* ================= 6. SMART HARDWARE FALLBACK (never a generic circle-box!) ================= */
  // For any remaining variant, render a realistic breakout PCB matching its pin count & family metadata
  const W = 176, H = 136;
  const nP = (c && c.pins && c.pins.length) || 4;
  const shortNm = name.split('—')[0].split('(')[0].trim().slice(0, 16);
  const subTxt = String((c && c._sub) || '').toLowerCase();
  const grad = c && (c.cat === 'Microcontrollers' || /microcontroller|fpga|processor|dsp/.test(subTxt)) ? 'hw-pcb-teal'
    : c && (c.cat === 'Sensors' || /sensor/.test(subTxt)) ? 'hw-pcb-purple'
    : c && (c.cat === 'Power & Modules' || /regulator|power|converter|battery/.test(subTxt)) ? 'hw-pcb-blue'
    : /rf|wireless|interface/.test(subTxt) ? 'hw-pcb-navy'
    : /amplifier|analog|audio|comparator/.test(subTxt) ? 'hw-pcb-green'
    : /relay|driver|motor/.test(subTxt) ? 'hw-pcb-red'
    : 'hw-pcb-black';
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
