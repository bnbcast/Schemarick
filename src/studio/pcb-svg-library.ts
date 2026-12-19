/* Standalone SVG symbol/footprint exporters, stencil cutouts, assembly guide & PID loop (strict TS, zero deps). */

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Generate an SVG drill-hole cluster representing a breakaway mouse-bite panel tab (mm). */
export function generateBreakawayTabsSvg(cx: number, cy: number, holes = 5, pitchMm = 0.8, drillMm = 0.5): string {
  const r = drillMm / 2;
  const startX = cx - ((holes - 1) * pitchMm) / 2;
  const circles = Array.from({ length: holes }, (_, i) =>
    `<circle cx="${(startX + i * pitchMm).toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="none" stroke="#94a3b8" stroke-width="0.1"/>`
  ).join('');
  return `<g class="mouse-bite-tab">${circles}</g>`;
}

/** Generate a custom text solder-stencil cutout SVG snippet. */
export function generateStencilTextSvg(text: string, widthMm = 40, heightMm = 12, fontSizeMm = 4): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${widthMm} ${heightMm}">` +
    `<rect width="${widthMm}" height="${heightMm}" fill="#0f172a"/>` +
    `<text x="${widthMm / 2}" y="${heightMm / 2 + fontSizeMm * 0.35}" text-anchor="middle" font-family="monospace" font-size="${fontSizeMm}" fill="#f8fafc">${esc(text)}</text>` +
    `</svg>`
  );
}

/** Diff two PCB layout snapshots returning added/removed/moved part counts and trace/via deltas. */
export function diffPcbRevisions(
  before: { parts: Array<{ ref: string; x: number; y: number }>; traces: number; vias: number },
  after: { parts: Array<{ ref: string; x: number; y: number }>; traces: number; vias: number }
): { added: string[]; removed: string[]; moved: string[]; traceDelta: number; viaDelta: number } {
  const bm = new Map(before.parts.map((p) => [p.ref, p]));
  const am = new Map(after.parts.map((p) => [p.ref, p]));
  const added: string[] = [];
  const removed: string[] = [];
  const moved: string[] = [];
  for (const [ref, p] of am) {
    const prev = bm.get(ref);
    if (!prev) added.push(ref);
    else if (prev.x !== p.x || prev.y !== p.y) moved.push(ref);
  }
  for (const ref of bm.keys()) if (!am.has(ref)) removed.push(ref);
  return { added, removed, moved, traceDelta: after.traces - before.traces, viaDelta: after.vias - before.vias };
}

/** Generate a numbered Markdown assembly guide ordered smallest-to-tallest component style. */
export function buildAssemblyGuideMarkdown(
  projectTitle: string,
  parts: Array<{ ref: string; value: string; footprint?: string }>
): string {
  const lines = [`# ${projectTitle} — Assembly Guide`, ''];
  parts.forEach((p, idx) => {
    lines.push(`${idx + 1}. Solder **${p.ref}** (${p.value}${p.footprint ? `, ${p.footprint}` : ''}).`);
  });
  return lines.join('\n');
}

/** Export a standalone rectangular schematic symbol SVG with pin stubs. */
export function exportSchematicSymbolSvg(name: string, leftPins: string[], rightPins: string[]): string {
  const rows = Math.max(leftPins.length, rightPins.length, 1);
  const h = rows * 18 + 28;
  const w = 140;
  const pinSvg = (label: string, i: number, side: 'L' | 'R') => {
    const y = 26 + i * 18;
    const x0 = side === 'L' ? 0 : w;
    const x1 = side === 'L' ? 24 : w - 24;
    const tx = side === 'L' ? 29 : w - 29;
    const anchor = side === 'L' ? 'start' : 'end';
    return `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#e2e8f0" stroke-width="1.5"/>` +
      `<text x="${tx}" y="${y + 3}" font-family="monospace" font-size="9" text-anchor="${anchor}" fill="#cbd5e1">${esc(label)}</text>`;
  };
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect x="24" y="10" width="${w - 48}" height="${h - 20}" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/>` +
    `<text x="${w / 2}" y="22" font-family="sans-serif" font-size="10" font-weight="700" text-anchor="middle" fill="#38bdf8">${esc(name)}</text>` +
    leftPins.map((p, i) => pinSvg(p, i, 'L')).join('') +
    rightPins.map((p, i) => pinSvg(p, i, 'R')).join('') +
    `</svg>`
  );
}

/** Export a standalone PCB footprint SVG showing courtyard and copper pads (mm). */
export function exportPcbFootprintSvg(
  name: string,
  pads: Array<{ xMm: number; yMm: number; wMm: number; hMm: number }>,
  wMm = 12,
  hMm = 8
): string {
  const padSvg = pads
    .map((p) => `<rect x="${(p.xMm - p.wMm / 2).toFixed(2)}" y="${(p.yMm - p.hMm / 2).toFixed(2)}" width="${p.wMm}" height="${p.hMm}" fill="#d4a017"/>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wMm}mm" height="${hMm}mm" viewBox="0 0 ${wMm} ${hMm}">` +
    `<rect x="0.2" y="0.2" width="${wMm - 0.4}" height="${hMm - 0.4}" fill="none" stroke="#94a3b8" stroke-dasharray="0.6 0.4" stroke-width="0.12"/>` +
    padSvg +
    `<text x="${wMm / 2}" y="${hMm - 0.6}" font-size="0.9" text-anchor="middle" fill="#e2e8f0">${esc(name)}</text>` +
    `</svg>`
  );
}

/** Generate a printable 1:1 SVG breadboard overlay template marking component pin holes. */
export function buildBreadboardOverlaySvg(
  markers: Array<{ label: string; xMm: number; yMm: number }>,
  widthMm = 85,
  heightMm = 55
): string {
  const items = markers
    .map((m) => `<circle cx="${m.xMm}" cy="${m.yMm}" r="0.9" fill="none" stroke="#0f172a" stroke-width="0.25"/>` +
      `<text x="${m.xMm + 1.4}" y="${m.yMm + 0.8}" font-size="1.8" fill="#0f172a">${esc(m.label)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${widthMm} ${heightMm}"><rect width="${widthMm}" height="${heightMm}" fill="#ffffff" stroke="#0f172a" stroke-width="0.3"/>${items}</svg>`;
}

/** Produce a compact CI-friendly summary line and exit code from ERC/DRC counts. */
export function formatCliCheckSummary(ercErrors: number, drcErrors: number, warnings = 0): { exitCode: 0 | 1; line: string } {
  const ok = ercErrors === 0 && drcErrors === 0;
  return {
    exitCode: ok ? 0 : 1,
    line: `${ok ? 'PASS' : 'FAIL'} ERC=${ercErrors} DRC=${drcErrors} WARN=${warnings}`
  };
}

/** Generate a compact printable pocket pinout cheat-sheet SVG card. */
export function buildPocketPinoutCardSvg(boardName: string, pins: Array<{ num: number | string; label: string }>): string {
  const rows = pins
    .map((p, i) => `<text x="16" y="${54 + i * 16}" font-family="monospace" font-size="11" fill="#e2e8f0">${esc(String(p.num).padEnd(3, ' '))} ${esc(p.label)}</text>`)
    .join('');
  const h = Math.max(120, 68 + pins.length * 16);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="${h}" viewBox="0 0 240 ${h}">` +
    `<rect width="240" height="${h}" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>` +
    `<text x="16" y="30" font-family="sans-serif" font-size="14" font-weight="700" fill="#38bdf8">${esc(boardName)}</text>` +
    rows +
    `</svg>`
  );
}

/** Discrete PID feedback controller for live motor/heater tuning sandboxes. */
export class PidController {
  private integral = 0;
  private prevError = 0;

  constructor(
    public kp = 1.0,
    public ki = 0.0,
    public kd = 0.0
  ) {}

  reset(): void {
    this.integral = 0;
    this.prevError = 0;
  }

  step(setpoint: number, measured: number, dtSec: number): number {
    const dt = Math.max(1e-6, dtSec);
    const err = setpoint - measured;
    this.integral += err * dt;
    const deriv = (err - this.prevError) / dt;
    this.prevError = err;
    return this.kp * err + this.ki * this.integral + this.kd * deriv;
  }
}

