/* Shared UI constants and formatting helpers for Schemarick (App, Studio). */
import './core/logic.js';

const L = window.SchemarickLogic;

export const PIN_COLORS = {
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

export const pinFillOf = (p) => (/^GND/i.test(p.id) ? PIN_COLORS.gnd : (PIN_COLORS[p.type] || '#888'));

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

export function fmtCtlValue(ctl, v) {
  /* Check specific physical units before generic logselect/ohms so cap/inductor/baud sliders don't read as Ω. */
  if (ctl.id === 'cFarad') return L.fmtFarad(v);
  if (ctl.id === 'henry') return L.fmtHenry(v);
  if (ctl.id === 'baud') return Math.round(v) + ' baud';
  if (ctl.kind === 'logselect' || ctl.id === 'ohms') return L.fmtOhms(Math.round(v));
  return (+v).toFixed(Math.abs(ctl.step) < 1 ? 1 : 0) + (ctl.unit ? ' ' + ctl.unit : '');
}
