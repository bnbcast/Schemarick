/* Shared UI constants and formatting helpers for Schemarick (TypeScript). */
import './core/logic.ts';
import { reportCaughtError } from './studio/error-reporting.ts';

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

/* ------------------------------------------------------------------ */
/* 0795: clipboard writes with a restricted-API fallback               */
/* ------------------------------------------------------------------ */

export type CopyMethod = 'clipboard' | 'execCommand' | 'manual';

export interface CopyTextResult {
  ok: boolean;
  /** clipboard = async Clipboard API, execCommand = legacy textarea copy, manual = text left selected for the user. */
  method: CopyMethod;
  text: string;
}

export interface CopyTextOptions {
  /** Injectable for tests; defaults to the global document. */
  doc?: Document | null;
  /** Injectable for tests; defaults to the global navigator. */
  nav?: Navigator | null;
}

/**
 * Copy text with graceful degradation: async Clipboard API when allowed,
 * otherwise a temporary selected <textarea> + execCommand('copy'), and as a
 * last resort the text stays selected so the user can press Ctrl+C.
 */
export async function copyTextToClipboard(text: string, options: CopyTextOptions = {}): Promise<CopyTextResult> {
  const value = String(text ?? '');
  const nav = options.nav !== undefined ? options.nav : (typeof navigator !== 'undefined' ? navigator : null);
  const doc = options.doc !== undefined ? options.doc : (typeof document !== 'undefined' ? document : null);
  const clipboard = nav && (nav as Navigator & { clipboard?: Clipboard }).clipboard;
  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(value);
      return { ok: true, method: 'clipboard', text: value };
    } catch (caught) {
      /* permission denied / non-secure context / sandboxed iframe: fall through */
      reportCaughtError('shared-clipboard', caught);
    }
  }
  if (doc && doc.body && typeof doc.execCommand === 'function') {
    const ta = doc.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    doc.body.appendChild(ta);
    let copied = false;
    try {
      ta.select();
      ta.setSelectionRange(0, value.length);
      copied = doc.execCommand('copy');
    } catch (caught) {
      reportCaughtError('shared-clipboard', caught);
      copied = false;
    }
    if (copied) { ta.remove(); return { ok: true, method: 'execCommand', text: value }; }
    /* Leave the text selected so the user's Ctrl+C still works; clean it up shortly. */
    try { ta.focus(); ta.select(); } catch (caught) { reportCaughtError('shared-clipboard', caught); }
    const timer = setTimeout(() => { try { ta.remove(); } catch (caught) { reportCaughtError('shared-clipboard', caught); } }, 10000);
    (timer as unknown as { unref?: () => void }).unref?.();
    return { ok: false, method: 'manual', text: value };
  }
  return { ok: false, method: 'manual', text: value };
}
