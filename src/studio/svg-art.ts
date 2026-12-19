/* Breadboard SVG symbols, static canvas defs, and LRU hardware art caches for Studio. */
import '../core/logic.js';
import { HARDWARE_DEFS, renderHardwareLayout, renderHardwareSvg } from '../hardware-art.js';
import { paramsKey, quantizeStateKey } from './helpers.ts';
import type { ComponentDef } from '../types/schemarick.d.ts';

interface BreadboardSize {
  w: number;
  h: number;
  rows: number;
  railSegs: unknown[];
}

interface LogicBbLike {
  BB_COL_Y: Record<string, number>;
  bbAllHoles: (slug: string) => string[];
  bbHolePos: (id: string) => [number, number];
  bbSizeFor: (slug: string) => BreadboardSize;
}

export interface StudioHardwareLive {
  running?: boolean;
  params?: Record<string, unknown>;
  state?: Record<string, unknown>;
}

const L = window.SchemarickLogic as unknown as LogicBbLike;

export const isBreadboardSlug = (s: unknown): s is string => typeof s === 'string' && s.startsWith('breadboard-');
const bbHolePathD = (slug: string): string => L.bbAllHoles(slug).map((id) => {
  const p = L.bbHolePos(id);
  return `M${p[0] - 3} ${p[1]}a3 3 0 1 1 6 0a3 3 0 1 1 -6 0`;
}).join('');
const BB_LETTER_COL = (x: number): string => 'abcdefghij'.split('').map((ch) =>
  `<text x="${x}" y="${L.BB_COL_Y[ch] + 3}" text-anchor="middle" font-size="9" font-weight="700" fill="#55555A">${ch}</text>`
).join('');

const bbSymbolFor = (slug: string): string => {
  const s = L.bbSizeFor(slug);
  const id = slug === 'breadboard-830' ? 'bb102-static' : slug === 'breadboard-400' ? 'bb400-static' : 'bb170-static';
  const label = slug === 'breadboard-830' ? 'MB-102 · 830' : slug === 'breadboard-400' ? 'MB-102 · 400' : 'Mini · 170';
  const letters = BB_LETTER_COL(13) + BB_LETTER_COL(s.w - 13);
  const numSet = (y: number) => [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 63]
    .filter((n) => n <= s.rows)
    .map((n) => `<text x="${L.bbHolePos('a' + n)[0]}" y="${y}" text-anchor="middle" font-size="8" fill="#55555A">${n}</text>`)
    .join('');
  const numbers = numSet(54) + numSet(220);
  const railLines = s.railSegs.length ? ([[11, '#C2241F'], [42, '#1D6FD1'], [225, '#C2241F'], [256, '#1D6FD1']] as Array<[number, string]>).map(([y, col]) => {
    const x2a = 26 + 24 * 13;
    const mid = s.railSegs.length > 1 ? `<line x1="353" y1="${y}" x2="${Math.min(s.w - 176, 26 + (s.rows - 1) * 13 + 6)}" y2="${y}" stroke="${col}" stroke-width="2"/>` : '';
    return `<line x1="32" y1="${y}" x2="${x2a}" y2="${y}" stroke="${col}" stroke-width="2"/>${mid}`;
  }).join('') : '';
  const signs = s.railSegs.length ? [18, s.w - 168].map((x) =>
    `<text x="${x}" y="23" font-size="11" font-weight="800" fill="#C2241F">+</text><text x="${x}" y="36" font-size="11" font-weight="800" fill="#1D6FD1">−</text>` +
    `<text x="${x}" y="237" font-size="11" font-weight="800" fill="#C2241F">+</text><text x="${x}" y="250" font-size="11" font-weight="800" fill="#1D6FD1">−</text>`).join('') : '';
  return `<symbol id="${id}" viewBox="0 0 ${s.w} ${s.h}"><rect x="2" y="2" width="${s.w - 4}" height="${s.h - 4}" rx="14" fill="#E9EBEF" stroke="#C7CAD1"/><rect x="30" y="120" width="${s.w - 48}" height="22" rx="6" fill="#DFE2E8"/>${railLines}${letters}${numbers}${signs}<text x="${s.w - 8}" y="14" text-anchor="end" font-size="8" fill="#9A9EA8">${label}</text><path d="${bbHolePathD(slug)}" fill="#26282E" pointer-events="none"/></symbol>`;
};

const BB_SYMBOLS = bbSymbolFor('breadboard-830') + bbSymbolFor('breadboard-400') + bbSymbolFor('breadboard-170');

export const SVG_DEFS = '<defs>' + BB_SYMBOLS + HARDWARE_DEFS +
  ([['Red', '#ff453a'], ['Green', '#30d158'], ['Blue', '#0a84ff'], ['Amber', '#ff9f0a'], ['Purple', '#bf5af2'], ['White', '#ffffff']] as Array<[string, string]>).map(([n, c]) =>
    `<radialGradient id="glow${n}"><stop offset="0%" stop-color="${c}" stop-opacity=".9"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('') +
  '<filter id="part-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.5" stdDeviation="3" flood-opacity=".28"/></filter>' +
  '<filter id="sel-glow" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="0" stdDeviation="3.4" flood-color="#0A84FF" flood-opacity=".95"/><feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity=".28"/></filter>' +
  '<pattern id="studio-grid" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="var(--surface-1)"/><circle cx="1.5" cy="1.5" r="1.15" fill="var(--text-3)" opacity=".28"/></pattern>' +
  '<pattern id="studio-grid-major" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#studio-grid)"/><path d="M 100 0 L 0 0 0 100" fill="none" stroke="var(--text-3)" stroke-opacity=".08" stroke-width="1"/></pattern>' +
  '</defs><g id="cam-world"><rect x="-4000" y="-4000" width="9000" height="8000" fill="url(#studio-grid-major)"/><g id="wires-hit-layer"></g><g id="comps-layer"></g><g id="wires-layer"></g><g id="holes-layer"></g><g id="wire-ui-layer"></g><g id="sel-rect-layer" pointer-events="none"></g></g>';

const _studioArtCache = new Map<string, unknown>();
export const _compNodeCache = new Map<string, { key: string }>();

export function getStudioHardware(c: ComponentDef, w: number, h: number, fit: string, live: StudioHardwareLive): unknown {
  const key = `${c.slug}|${w}|${h}|${fit}|${live.running ? 1 : 0}|${paramsKey(live.params)}|${quantizeStateKey(live.state)}`;
  let hit = _studioArtCache.get(key);
  if (hit) {
    _studioArtCache.delete(key);
    _studioArtCache.set(key, hit);
    return hit;
  }
  hit = renderHardwareLayout(c, { x: 0, y: 0, w, h, fit, live });
  if (_studioArtCache.size > 260) {
    const oldest = _studioArtCache.keys().next().value;
    if (oldest !== undefined) _studioArtCache.delete(oldest);
  }
  _studioArtCache.set(key, hit);
  return hit;
}

const _thumbCache = new Map<string, string>();
export function getPartThumb(c: ComponentDef | null | undefined): string {
  if (!c) return '';
  const hit = _thumbCache.get(c.slug);
  if (hit) return hit;
  const svg: string = renderHardwareSvg(c, { width: 64, height: 38, pad: 2 }) || '';
  if (_thumbCache.size > 160) {
    const oldest = _thumbCache.keys().next().value;
    if (oldest !== undefined) _thumbCache.delete(oldest);
  }
  _thumbCache.set(c.slug, svg);
  return svg;
}
