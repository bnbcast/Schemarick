/* Fritzing-style Schematic View, PCB View, SPICE netlist export, and ERC checks for Studio.
   Reuses the live circuit state (`instances`, `wires`, `nets`, `bySlug`) with zero extra state. */
import { esc } from '../shared.js';

function fmtVal(L, params) {
  if (!params) return '';
  if (params.ohms != null) return L.fmtOhms(Math.round(params.ohms));
  if (params.totalOhms != null) return L.fmtOhms(Math.round(params.totalOhms));
  if (params.cFarad != null) return L.fmtFarad(params.cFarad);
  if (params.henry != null) return L.fmtHenry(params.henry);
  return '';
}

function pinSideXY(pins, w, h) {
  const n = pins.length;
  const out = {};
  if (!n) return out;
  const leftN = Math.ceil(n / 2);
  const rightN = n - leftN;
  pins.forEach((p, i) => {
    if (i < leftN) {
      const y = (h / (leftN + 1)) * (i + 1);
      out[p.id] = { x: 0, y, side: 'L' };
    } else {
      const ri = i - leftN;
      const y = (h / (rightN + 1)) * (ri + 1);
      out[p.id] = { x: w, y, side: 'R' };
    }
  });
  return out;
}

function symbolSize(c, beh) {
  if (beh === 'resistor' || beh === 'capacitor' || beh === 'inductor' || beh === 'led' || beh === 'diode' || beh === 'button' || beh === 'switch') {
    return { w: 72, h: 36 };
  }
  if (beh === 'potentiometer' || beh === 'battery') {
    return { w: 76, h: 48 };
  }
  const n = (c && c.pins && c.pins.length) || 2;
  const rows = Math.max(2, Math.ceil(n / 2));
  return { w: 128, h: Math.max(64, rows * 18 + 20) };
}

function drawSymbolBody(beh, w, h, label, val) {
  const cy = h / 2;
  const cx = w / 2;
  if (beh === 'resistor') {
    return `<path d="M0 ${cy} H14 L19 ${cy - 8} L27 ${cy + 8} L35 ${cy - 8} L43 ${cy + 8} L51 ${cy - 8} L57 ${cy + 8} L60 ${cy} H${w}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>` +
      `<text x="${cx}" y="${cy - 13}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(label)}</text>` +
      (val ? `<text x="${cx}" y="${cy + 20}" text-anchor="middle" font-size="9" fill="var(--text-2,#9aa3b2)">${esc(val)}</text>` : '');
  }
  if (beh === 'capacitor') {
    return `<path d="M0 ${cy} H${cx - 4} M${cx + 4} ${cy} H${w} M${cx - 4} ${cy - 12} V${cy + 12} M${cx + 4} ${cy - 12} V${cy + 12}" fill="none" stroke="currentColor" stroke-width="2"/>` +
      `<text x="${cx}" y="${cy - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(label)}</text>` +
      (val ? `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="9" fill="var(--text-2,#9aa3b2)">${esc(val)}</text>` : '');
  }
  if (beh === 'inductor') {
    return `<path d="M0 ${cy} H14 A6 6 0 0 1 26 ${cy} A6 6 0 0 1 38 ${cy} A6 6 0 0 1 50 ${cy} A6 6 0 0 1 62 ${cy} H${w}" fill="none" stroke="currentColor" stroke-width="2"/>` +
      `<text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(label)}</text>` +
      (val ? `<text x="${cx}" y="${cy + 19}" text-anchor="middle" font-size="9" fill="var(--text-2,#9aa3b2)">${esc(val)}</text>` : '');
  }
  if (beh === 'led' || beh === 'diode') {
    const arrows = beh === 'led'
      ? `<path d="M${cx + 2} ${cy - 12} l6 -6 m-3 0 h3 v3 M${cx + 9} ${cy - 10} l6 -6 m-3 0 h3 v3" fill="none" stroke="#ff9f0a" stroke-width="1.3"/>`
      : '';
    return `<path d="M0 ${cy} H${cx - 9} M${cx + 9} ${cy} H${w}" fill="none" stroke="currentColor" stroke-width="2"/>` +
      `<polygon points="${cx - 9},${cy - 9} ${cx - 9},${cy + 9} ${cx + 9},${cy}" fill="none" stroke="currentColor" stroke-width="2"/>` +
      `<line x1="${cx + 9}" y1="${cy - 9}" x2="${cx + 9}" y2="${cy + 9}" stroke="currentColor" stroke-width="2"/>` +
      arrows +
      `<text x="${cx}" y="${cy + 20}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(label)}</text>`;
  }
  if (beh === 'button' || beh === 'switch') {
    return `<path d="M0 ${cy} H22 M50 ${cy} H${w} M22 ${cy} L48 ${cy - 10}" fill="none" stroke="currentColor" stroke-width="2"/>` +
      `<circle cx="22" cy="${cy}" r="2.5" fill="currentColor"/><circle cx="50" cy="${cy}" r="2.5" fill="currentColor"/>` +
      `<text x="${cx}" y="${cy + 19}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(label)}</text>`;
  }
  if (beh === 'battery') {
    return `<path d="M0 ${cy} H${cx - 6} M${cx + 6} ${cy} H${w} M${cx - 6} ${cy - 13} V${cy + 13} M${cx + 6} ${cy - 7} V${cy + 7}" fill="none" stroke="currentColor" stroke-width="2.2"/>` +
      `<text x="${cx - 12}" y="${cy - 12}" font-size="10" font-weight="700" fill="#ff453a">+</text>` +
      `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(label)}</text>`;
  }
  // Generic IC / board / sensor / module box
  return `<rect x="10" y="2" width="${w - 20}" height="${h - 4}" rx="4" fill="var(--surface-2,#181d27)" stroke="currentColor" stroke-width="1.8"/>` +
    `<text x="${cx}" y="16" text-anchor="middle" font-size="10" font-weight="700" fill="#64d2ff">${esc(label)}</text>`;
}

/** Build an IEEE/IEC-style schematic SVG from the current Studio circuit. */
export function renderSchematicSvg(instances, wires, nets, bySlug, L) {
  if (!instances.length) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 240" width="100%" height="100%"><text x="300" y="120" text-anchor="middle" fill="#8a93a6" font-family="system-ui,sans-serif" font-size="14">Add components in Breadboard view to generate a schematic.</text></svg>';
  }

  const placed = [];
  const cols = Math.max(2, Math.ceil(Math.sqrt(instances.length * 1.4)));
  let col = 0, curX = 60, curY = 60, rowH = 0;
  const pinAbs = new Map();

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    const { w, h } = symbolSize(c, beh);
    const x = curX;
    const y = curY;
    const pins = (c && c.pins) || [];
    const local = pinSideXY(pins, w, h);
    const isBox = !(beh === 'resistor' || beh === 'capacitor' || beh === 'inductor' || beh === 'led' || beh === 'diode' || beh === 'button' || beh === 'switch' || beh === 'battery');

    const pSvg = pins.map((p) => {
      const lp = local[p.id];
      if (!lp) return '';
      pinAbs.set(`${inst.id}:${p.id}`, { x: x + lp.x, y: y + lp.y, side: lp.side });
      if (!isBox) return '';
      const stubX = lp.side === 'L' ? 10 : w - 10;
      const lblX = lp.side === 'L' ? 14 : w - 14;
      const anchor = lp.side === 'L' ? 'start' : 'end';
      return `<line x1="${lp.x}" y1="${lp.y}" x2="${stubX}" y2="${lp.y}" stroke="currentColor" stroke-width="1.4"/>` +
        `<text x="${lblX}" y="${lp.y + 3}" text-anchor="${anchor}" font-size="8.5" font-family="monospace" fill="var(--text-2,#c5ccd8)">${esc(p.id)}</text>`;
    }).join('');

    const val = fmtVal(L, inst.params);
    placed.push({ x, y, w, h, svg: `<g transform="translate(${x} ${y})" data-inst="${esc(inst.id)}">${drawSymbolBody(beh, w, h, inst.k, val)}${pSvg}</g>` });

    rowH = Math.max(rowH, h);
    curX += w + 88;
    col++;
    if (col >= cols) {
      col = 0;
      curX = 60;
      curY += rowH + 68;
      rowH = 0;
    }
  }

  let maxX = 480, maxY = 300;
  for (const p of placed) {
    maxX = Math.max(maxX, p.x + p.w + 70);
    maxY = Math.max(maxY, p.y + p.h + 70);
  }

  // Orthogonal Manhattan wire routing + junction dots for shared endpoints
  const ptCount = new Map();
  const wireSvg = wires.map((w, wi) => {
    const a = w.a && w.a.inst ? pinAbs.get(`${w.a.inst}:${w.a.pin}`) : null;
    const b = w.b && w.b.inst ? pinAbs.get(`${w.b.inst}:${w.b.pin}`) : null;
    if (!a || !b) return '';
    const midX = Math.round(((a.x + b.x) / 2) + ((wi % 3) - 1) * 8);
    const d = `M${a.x} ${a.y} H${midX} V${b.y} H${b.x}`;
    const kA = `${a.x},${a.y}`, kB = `${b.x},${b.y}`;
    ptCount.set(kA, (ptCount.get(kA) || 0) + 1);
    ptCount.set(kB, (ptCount.get(kB) || 0) + 1);
    const colHex = w.color || '#30d158';
    return `<path d="${d}" fill="none" stroke="${esc(colHex)}" stroke-width="1.8" stroke-linejoin="round" opacity="0.92"/>`;
  }).join('');

  let juncSvg = '';
  ptCount.forEach((cnt, key) => {
    if (cnt >= 2) {
      const [jx, jy] = key.split(',');
      juncSvg += `<circle cx="${jx}" cy="${jy}" r="3.2" fill="#f5f7fa"/>`;
    }
  });

  const grid = '<defs><pattern id="sch-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0 H0 V20" fill="none" stroke="rgba(148,163,184,.12)" stroke-width="0.6"/></pattern></defs>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" width="100%" height="100%" style="color:#e6edf7;font-family:system-ui,sans-serif">${grid}<rect width="${maxX}" height="${maxY}" fill="#0f141d"/><rect width="${maxX}" height="${maxY}" fill="url(#sch-grid)"/>${wireSvg}${juncSvg}${placed.map((p) => p.svg).join('')}</svg>`;
}

/** Build a simplified Fritzing-style PCB layout SVG (board outline, copper pads, silkscreen, airwires). */
export function renderPcbSvg(instances, wires, nets, bySlug) {
  if (!instances.length) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 240" width="100%" height="100%"><text x="300" y="120" text-anchor="middle" fill="#8a93a6" font-family="system-ui,sans-serif" font-size="14">Add components in Breadboard view to generate a PCB preview.</text></svg>';
  }

  const cols = Math.max(2, Math.ceil(Math.sqrt(instances.length * 1.4)));
  let col = 0, curX = 64, curY = 64, rowH = 0, maxX = 420, maxY = 260;
  const padMap = new Map();
  const fps = [];

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const pins = (c && c.pins) || [];
    const perSide = Math.max(2, Math.ceil(pins.length / 2));
    const w = Math.max(44, perSide * 14 + 16);
    const h = 44;
    const x = curX, y = curY;

    const pads = pins.map((p, i) => {
      const top = i < Math.ceil(pins.length / 2);
      const idx = top ? i : i - Math.ceil(pins.length / 2);
      const px = x + 12 + idx * 14;
      const py = top ? y + 10 : y + h - 10;
      padMap.set(`${inst.id}:${p.id}`, { x: px, y: py });
      return `<circle cx="${px}" cy="${py}" r="4.2" fill="#d4a74a" stroke="#182b1e" stroke-width="0.8"/><circle cx="${px}" cy="${py}" r="1.8" fill="#0d1410"/>`;
    }).join('');

    fps.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="none" stroke="rgba(248,250,252,.78)" stroke-width="1.2" stroke-dasharray="4 2"/><text x="${x + w / 2}" y="${y + h / 2 + 3.5}" text-anchor="middle" font-size="9" font-family="monospace" font-weight="700" fill="#f8fafc">${esc(inst.k)}</text>${pads}`);
    rowH = Math.max(rowH, h);
    maxX = Math.max(maxX, x + w + 56);
    maxY = Math.max(maxY, y + h + 56);
    curX += w + 48;
    col++;
    if (col >= cols) { col = 0; curX = 64; curY += rowH + 46; rowH = 0; }
  }

  // Routed top-copper traces (copper orange/green tint)
  const traces = wires.map((w, wi) => {
    const a = w.a && w.a.inst ? padMap.get(`${w.a.inst}:${w.a.pin}`) : null;
    const b = w.b && w.b.inst ? padMap.get(`${w.b.inst}:${w.b.pin}`) : null;
    if (!a || !b) return '';
    const midY = Math.round(((a.y + b.y) / 2) + ((wi % 3) - 1) * 6);
    return `<path d="M${a.x} ${a.y} V${midY} H${b.x} V${b.y}" fill="none" stroke="#c85a32" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" opacity="0.88"/>`;
  }).join('');

  const holes = [[24, 24], [maxX - 24, 24], [24, maxY - 24], [maxX - 24, maxY - 24]]
    .map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="7" fill="#c9a24b"/><circle cx="${hx}" cy="${hy}" r="4.2" fill="#0d1410"/>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" width="100%" height="100%">` +
    `<rect width="${maxX}" height="${maxY}" fill="#0c1015"/>` +
    `<rect x="10" y="10" width="${maxX - 20}" height="${maxY - 20}" rx="12" fill="#1b5e36" stroke="#2d8a52" stroke-width="2"/>` +
    holes + traces + fps.join('') +
    `<text x="${maxX - 22}" y="${maxY - 16}" text-anchor="end" font-size="8.5" font-family="monospace" fill="rgba(255,255,255,.65)">SCHEMARICK 2-LAYER PCB PREVIEW · ${instances.length} PARTS · ${wires.length} TRACES</text></svg>`;
}

/** Export a SPICE-like netlist (`.cir`) for use in LTspice / KiCad / ngspice. */
export function exportSpiceNetlist(instances, nets, bySlug) {
  const lines = ['* Schemarick SPICE netlist', '* Generated from live Studio circuit', ''];
  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    const pins = (c && c.pins) || [];
    const nodes = pins.map((p) => {
      const ni = nets ? nets.netOf(inst.id, p.id) : -1;
      return ni >= 0 ? 'N' + ni : 'NC';
    });
    if (beh === 'resistor') {
      const ohms = Math.round((inst.params && inst.params.ohms) || 1000);
      lines.push(`R_${inst.k} ${nodes.slice(0, 2).join(' ')} ${ohms}`);
    } else if (beh === 'capacitor') {
      const cf = (inst.params && inst.params.cFarad) || 1e-6;
      lines.push(`C_${inst.k} ${nodes.slice(0, 2).join(' ')} ${cf}`);
    } else if (beh === 'inductor') {
      const h = (inst.params && inst.params.henry) || 1e-3;
      lines.push(`L_${inst.k} ${nodes.slice(0, 2).join(' ')} ${h}`);
    } else if (beh === 'battery') {
      const v = (inst.params && inst.params.voltage) || 5;
      lines.push(`V_${inst.k} ${nodes.slice(0, 2).join(' ')} DC ${v}`);
    } else {
      lines.push(`X_${inst.k} ${nodes.join(' ')} ${inst.slug}`);
    }
  }
  lines.push('', '.end', '');
  return lines.join('\n');
}

/** Lightweight Electrical Rules Check (ERC) returning structured warnings. */
export function runErc(instances, wires, nets, bySlug) {
  const findings = [];
  if (!instances.length) return findings;

  const pinNet = (instId, pinId) => (nets ? nets.netOf(instId, pinId) : -1);
  const railNets = new Set();
  const gndNets = new Set();

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const pins = (c && c.pins) || [];
    for (const p of pins) {
      const ni = pinNet(inst.id, p.id);
      if (ni < 0) continue;
      if (/^GND$/i.test(p.id) || /^NEG$/i.test(p.id)) gndNets.add(ni);
      else if (/^(5V|3V3|VCC|VIN|VDD|\+)$/i.test(p.id)) railNets.add(ni);
    }
  }

  for (const ni of railNets) {
    if (gndNets.has(ni)) {
      findings.push({ kind: 'error', message: `Short circuit: power rail and GND share net N${ni}.` });
    }
  }

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    if (beh === 'led') {
      const pins = (c && c.pins) || [];
      const anode = pins[0], cathode = pins[1];
      if (anode && cathode) {
        const na = pinNet(inst.id, anode.id), nc = pinNet(inst.id, cathode.id);
        if (na >= 0 && railNets.has(na) && nc >= 0 && gndNets.has(nc)) {
          findings.push({ kind: 'warn', message: `${inst.k} is connected straight across power and GND with no series resistor.` });
        }
      }
    }
  }

  if (nets && Array.isArray(nets.list)) {
    let floating = 0;
    nets.list.forEach((n) => {
      if (n && n.pins && n.pins.length === 1) floating++;
    });
    if (floating > 0) {
      findings.push({ kind: 'info', message: `${floating} pin${floating === 1 ? ' is' : 's are'} on single-pin nets (unconnected).` });
    }
  }
  return findings;
}
