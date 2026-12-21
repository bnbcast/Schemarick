/* Shared UI constants and formatting helpers for Schemarick (TypeScript). */
import './core/logic.ts';

interface LogicApi {
  fmtFarad(v: number): string;
  fmtHenry(v: number): string;
  fmtOhms(v: number): string;
}

interface PinLike {
  id: string;
  type: string;
}

interface ControlLike {
  id?: string;
  kind?: string;
  step?: number;
  unit?: string;
}

const L = (globalThis as unknown as { SchemarickLogic: LogicApi }).SchemarickLogic;

export const PIN_COLORS: Record<string, string> = {
  power: '#FF9F0A',
  gnd: '#8A8F98',
  digital: '#30D158',
  'analog-in': '#64D2FF',
  'analog-out': '#7D7AFF',
  pwm: '#BF5AF2',
  i2c: '#409CFF',
  spi: '#FF6482',
  uart: '#FFD60A',
  signal: '#A7ADB8'
};

const pinFillOf = (p: PinLike): string =>
  /^GND/i.test(p.id) ? (PIN_COLORS.gnd ?? '#888') : (PIN_COLORS[p.type] || '#888');

const ESC_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function esc(s: unknown): string {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC_MAP[c] ?? c);
}

export function fmtCtlValue(ctl: ControlLike, v: number): string {
  /* Check specific physical units before generic logselect/ohms so cap/inductor/baud sliders don't read as Ω. */
  if (ctl.id === 'cFarad') return L.fmtFarad(v);
  if (ctl.id === 'henry') return L.fmtHenry(v);
  if (ctl.id === 'baud') return Math.round(v) + ' baud';
  if (ctl.kind === 'logselect' || ctl.id === 'ohms') return L.fmtOhms(Math.round(v));
  return (+v).toFixed(Math.abs(ctl.step || 1) < 1 ? 1 : 0) + (ctl.unit ? ' ' + ctl.unit : '');
}
