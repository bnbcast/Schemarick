/* Share links, blink testbench grader, templates, command palette, Okabe-Ito palette & i18n (strict TS, zero deps). */
import type { CollaborationRole } from './collab-presence.ts';

interface ShareLinkMeta {
  url: string;
  readOnly: boolean;
  expiresAtIso?: string | undefined;
}

/** Construct share-link metadata and check whether an expiring link is still valid. */
export function buildShareLinkMeta(url: string, opts?: { readOnly?: boolean; ttlHours?: number }): ShareLinkMeta {
  const expiresAtIso = opts?.ttlHours && opts.ttlHours > 0
    ? new Date(Date.now() + opts.ttlHours * 3600 * 1000).toISOString()
    : undefined;
  return { url, readOnly: opts?.readOnly ?? true, expiresAtIso };
}

/** Fork a project snapshot with a new ID and attribution pointing to the original. */
export function forkProjectSnapshot<T extends { id: string; title: string }>(
  source: T,
  newId: string,
  author?: string
): T & { forkedFrom: string; author?: string | undefined } {
  return { ...source, id: newId, title: `${source.title} (Remix)`, forkedFrom: source.id, author };
}

/* ---------------------------------------------------------------------------
 * 0664. Read-only share links and viewer-role enforcement.
 * ------------------------------------------------------------------------- */

export type ShareLinkMode = 'view' | 'comment' | 'edit';

const SHARE_MODE_RANK: Record<ShareLinkMode, number> = { view: 0, comment: 1, edit: 2 };

export interface ShareLinkMetaLike {
  url: string;
  readOnly?: boolean;
  mode?: ShareLinkMode;
  expiresAtIso?: string;
}

export interface ShareLinkAccess {
  mode: ShareLinkMode;
  requestedMode: ShareLinkMode;
  role: CollaborationRole;
  readOnly: boolean;
  expired: boolean;
}

/** Resolves the effective capabilities of a share link for a given viewer role. */
export function resolveShareLinkAccess(meta: ShareLinkMetaLike, viewerRole: CollaborationRole, nowMs = Date.now()): ShareLinkAccess {
  const requestedMode: ShareLinkMode = meta.mode ?? (meta.readOnly === false ? 'edit' : 'view');
  const readOnly = meta.readOnly !== false;
  const expired = Boolean(meta.expiresAtIso) && new Date(meta.expiresAtIso as string).getTime() <= nowMs;
  const roleCap: ShareLinkMode = viewerRole === 'viewer' ? 'view' : viewerRole === 'commenter' ? 'comment' : 'edit';
  let effective: ShareLinkMode = SHARE_MODE_RANK[requestedMode] <= SHARE_MODE_RANK[roleCap] ? requestedMode : roleCap;
  if (readOnly && SHARE_MODE_RANK[effective] > SHARE_MODE_RANK.view) effective = 'view';
  return { mode: expired ? 'view' : effective, requestedMode, role: viewerRole, readOnly, expired };
}

/** Reviewers on a read-only link can never mutate the board, even with an editor role. */
export function canMutateThroughShareLink(access: ShareLinkAccess): boolean {
  return !access.expired && access.mode === 'edit';
}

export function enforceShareLinkPermission(
  access: ShareLinkAccess,
  action: 'read' | 'comment' | 'edit'
): { allowed: boolean; reason?: string } {
  if (access.expired) return { allowed: false, reason: 'Share link has expired.' };
  if (action === 'read') return { allowed: true };
  if (action === 'comment') {
    return SHARE_MODE_RANK[access.mode] >= SHARE_MODE_RANK.comment
      ? { allowed: true }
      : { allowed: false, reason: 'This share link is view-only.' };
  }
  return canMutateThroughShareLink(access) ? { allowed: true } : { allowed: false, reason: 'This share link is read-only.' };
}

/** Automated testbench grader verifying whether a sampled digital pin toggles near a target frequency (Hz). */
export function evaluateBlinkTestbench(
  samples: boolean[],
  sampleRateHz: number,
  targetHz: number,
  tolerancePct = 15
): { passed: boolean; measuredHz: number; targetHz: number } {
  const edges: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    if (!samples[i - 1] && samples[i]) edges.push(i);
  }
  if (edges.length < 2 || sampleRateHz <= 0) return { passed: false, measuredHz: 0, targetHz };
  const avgPeriodSec = (((edges[edges.length - 1] ?? 0) - (edges[0] ?? 0)) / (edges.length - 1)) / sampleRateHz;
  const measuredHz = avgPeriodSec > 0 ? Math.round((1 / avgPeriodSec) * 100) / 100 : 0;
  const errPct = Math.abs(measuredHz - targetHz) / Math.max(1e-6, targetHz) * 100;
  return { passed: errPct <= tolerancePct, measuredHz, targetHz };
}

export const PROJECT_TEMPLATES_META: ReadonlyArray<{ id: string; title: string; category: 'robotics' | 'iot' | 'audio' | 'analog' }> = [
  { id: 'bot-diff', title: 'Differential Drive Robot', category: 'robotics' },
  { id: 'iot-esp32', title: 'ESP32 MQTT Sensor Node', category: 'iot' },
  { id: 'audio-synth', title: '555 Tone Synthesizer', category: 'audio' },
  { id: 'analog-amp', title: 'Op-Amp Preamp Stage', category: 'analog' }
];

/** Filter saved projects by case-insensitive title query and optional tag. */
export function filterSavedProjects<T extends { title: string; tags?: string[] }>(
  projects: T[],
  query: string,
  tag?: string
): T[] {
  const q = query.trim().toLowerCase();
  const t = tag?.trim().toLowerCase() ?? '';
  return projects.filter((p) => {
    const matchQ = !q || p.title.toLowerCase().includes(q);
    const matchT = !t || t === 'all' || (p.tags ?? []).some((x) => x.toLowerCase() === t);
    return matchQ && matchT;
  });
}

/** Track starred/bookmarked community circuit IDs. */
export class StarredCircuitsStore {
  private ids = new Set<string>();

  toggle(id: string): boolean {
    if (this.ids.has(id)) {
      this.ids.delete(id);
      return false;
    }
    this.ids.add(id);
    return true;
  }

  isStarred(id: string): boolean {
    return this.ids.has(id);
  }

  list(): string[] {
    return Array.from(this.ids);
  }
}

/** Filter command palette actions matching a query string. */
export function filterCommandPalette<T extends { label: string; keywords?: string[] }>(
  commands: T[],
  query: string
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return commands.slice();
  return commands.filter(
    (c) => c.label.toLowerCase().includes(q) || (c.keywords ?? []).some((k) => k.toLowerCase().includes(q))
  );
}

/** Okabe-Ito colorblind-safe wire palette for accessible circuits. */
export const COLORBLIND_WIRE_PALETTE: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Orange', hex: '#E69F00' },
  { name: 'Sky Blue', hex: '#56B4E9' },
  { name: 'Bluish Green', hex: '#009E73' },
  { name: 'Yellow', hex: '#F0E442' },
  { name: 'Blue', hex: '#0072B2' },
  { name: 'Vermilion', hex: '#D55E00' },
  { name: 'Reddish Purple', hex: '#CC79A7' }
];

const UI_STRINGS: Record<string, Record<string, string>> = {
  en: { run: 'Run', stop: 'Stop', export: 'Export', schematic: 'Schematic', pcb: 'PCB' },
  es: { run: 'Ejecutar', stop: 'Detener', export: 'Exportar', schematic: 'Esquema', pcb: 'PCB' },
  de: { run: 'Starten', stop: 'Stopp', export: 'Exportieren', schematic: 'Schaltplan', pcb: 'Leiterplatte' },
  fr: { run: 'Lancer', stop: 'Arrêter', export: 'Exporter', schematic: 'Schéma', pcb: 'PCB' },
  ja: { run: '実行', stop: '停止', export: '書き出し', schematic: '回路図', pcb: '基板' }
};

/** Look up a localized UI label falling back gracefully to English. */
export function tUi(key: string, locale = 'en'): string {
  const lang = locale.slice(0, 2).toLowerCase();
  return UI_STRINGS[lang]?.[key] ?? UI_STRINGS.en?.[key] ?? key;
}

/** Format a numeric spec using a chosen locale decimal separator. */
export function formatLocalizedNumber(value: number, locale = 'en-US', maxDigits = 2): string {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: maxDigits }).format(value);
  } catch {
    return value.toFixed(maxDigits);
  }
}
