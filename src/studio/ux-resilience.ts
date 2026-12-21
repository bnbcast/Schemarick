/* UX resilience helpers for Domain 16 (0753-0799): shortcut-sheet customization (0760),
 * empty states (0767), actionable error recovery (0768), the toast queue (0769),
 * viewport/zoom layout contracts (0770/0771), the busy-action guard (0782),
 * determinate progress (0783), length units for grid settings (0794) and structured
 * usability feedback (0799). Pure data and logic, no React or DOM, so every rule is
 * unit-testable under the Node test runner. */

import { categorizeError, ERROR_CATEGORIES } from './errors.ts';
import type { ErrorCategory } from './errors.ts';
import { STUDIO_MESSAGES } from './i18n-messages.ts';

/* ------------------------------------------------------------------ */
/* 0760: searchable, customizable keyboard cheat-sheet                */
/* ------------------------------------------------------------------ */

export interface ShortcutEntryLike {
  keys: string;
  action: string;
  scope?: string;
}

export interface ShortcutPreferences {
  /** Entry ids hidden from the cheat-sheet. */
  hidden: string[];
  /** Entry ids sorted to the top. */
  pinned: string[];
}

export const DEFAULT_SHORTCUT_PREFERENCES: ShortcutPreferences = Object.freeze({ hidden: [], pinned: [] });

/** Stable id for a cheat-sheet row: the action is the identity, keys may be rebound. */
export function shortcutEntryId(entry: ShortcutEntryLike): string {
  return `${entry.scope ? entry.scope + ':' : ''}${entry.action}`;
}

/** Parse persisted preferences defensively; malformed JSON falls back to defaults. */
export function parseShortcutPreferences(raw: string | null | undefined): ShortcutPreferences {
  if (!raw) return { ...DEFAULT_SHORTCUT_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as { hidden?: unknown; pinned?: unknown };
    const strings = (value: unknown): string[] => Array.isArray(value)
      ? [...new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0))].slice(0, 500)
      : [];
    const hidden = strings(parsed.hidden);
    const hiddenSet = new Set(hidden);
    return { hidden, pinned: strings(parsed.pinned).filter((id) => !hiddenSet.has(id)) };
  } catch {
    return { ...DEFAULT_SHORTCUT_PREFERENCES };
  }
}

export function serializeShortcutPreferences(prefs: ShortcutPreferences): string {
  return JSON.stringify({ hidden: [...new Set(prefs.hidden)].sort(), pinned: [...new Set(prefs.pinned)].sort() });
}

/** Apply hide/pin preferences: pinned first (in their existing order), hidden removed. */
export function applyShortcutPreferences<T extends ShortcutEntryLike>(entries: ReadonlyArray<T>, prefs: ShortcutPreferences): T[] {
  const hidden = new Set(prefs.hidden);
  const pinned = new Set(prefs.pinned);
  const visible = entries.filter((entry) => !hidden.has(shortcutEntryId(entry)));
  return [...visible.filter((e) => pinned.has(shortcutEntryId(e))), ...visible.filter((e) => !pinned.has(shortcutEntryId(e)))];
}

/* ------------------------------------------------------------------ */
/* 0767: explicit empty states for every panel                         */
/* ------------------------------------------------------------------ */

export type EmptyPanelId =
  | 'projects' | 'search' | 'drc' | 'serial' | 'parts' | 'examples'
  | 'bom' | 'layers' | 'nets' | 'find-similar';

export interface EmptyStateSpec {
  title: string;
  hint: string;
  /** Optional primary action label the panel can render as a button. */
  action?: string;
}

/* Strings come from the typed i18n catalog (0774), so a translation can replace
 * them without touching this logic. */
export const EMPTY_STATES: Readonly<Record<EmptyPanelId, EmptyStateSpec>> = Object.freeze({
  projects: { title: STUDIO_MESSAGES['empty.projects.title'], hint: STUDIO_MESSAGES['empty.projects.hint'], action: STUDIO_MESSAGES['empty.projects.action'] },
  search: { title: STUDIO_MESSAGES['empty.search.title'], hint: STUDIO_MESSAGES['empty.search.hint'] },
  drc: { title: STUDIO_MESSAGES['empty.drc.title'], hint: STUDIO_MESSAGES['empty.drc.hint'], action: STUDIO_MESSAGES['empty.drc.action'] },
  serial: { title: STUDIO_MESSAGES['empty.serial.title'], hint: STUDIO_MESSAGES['empty.serial.hint'], action: STUDIO_MESSAGES['empty.serial.action'] },
  parts: { title: STUDIO_MESSAGES['empty.parts.title'], hint: STUDIO_MESSAGES['empty.parts.hint'] },
  examples: { title: STUDIO_MESSAGES['empty.examples.title'], hint: STUDIO_MESSAGES['empty.examples.hint'] },
  bom: { title: STUDIO_MESSAGES['empty.bom.title'], hint: STUDIO_MESSAGES['empty.bom.hint'], action: STUDIO_MESSAGES['empty.bom.action'] },
  layers: { title: STUDIO_MESSAGES['empty.layers.title'], hint: STUDIO_MESSAGES['empty.layers.hint'], action: STUDIO_MESSAGES['empty.layers.action'] },
  nets: { title: STUDIO_MESSAGES['empty.nets.title'], hint: STUDIO_MESSAGES['empty.nets.hint'], action: STUDIO_MESSAGES['empty.nets.action'] },
  'find-similar': { title: STUDIO_MESSAGES['empty.findSimilar.title'], hint: STUDIO_MESSAGES['empty.findSimilar.hint'] }
});

export function emptyStateFor(panel: EmptyPanelId): EmptyStateSpec {
  return EMPTY_STATES[panel];
}

/* ------------------------------------------------------------------ */
/* 0768: actionable recovery messages, never raw stack traces         */
/* ------------------------------------------------------------------ */

export interface RecoveryMessage {
  category: ErrorCategory;
  /** Short human headline. */
  title: string;
  /** Sanitized detail (single line, no stack frames). */
  detail: string;
  /** Concrete next steps, most useful first. */
  actions: string[];
  recoverable: boolean;
}

const RECOVERY_ACTIONS: Readonly<Record<ErrorCategory, ReadonlyArray<string>>> = Object.freeze({
  cancelled: ['Nothing was changed.', 'Retry when you are ready.'],
  timeout: ['Retry the operation.', 'Reduce the design size or split the job if it keeps timing out.'],
  network: ['Check your connection.', 'Retry; offline mode keeps local work safe.'],
  storage: ['Free space by deleting an old project or exporting a backup.', 'Retry the save.'],
  permission: ['Grant the permission in the browser prompt.', 'Use the manual copy/export fallback if the API stays blocked.'],
  'user-input': ['Correct the highlighted value.', 'Submit again.'],
  validation: ['Fix the highlighted field.', 'Submit again.'],
  wasm: ['Reload the page to reinitialise the simulator core.', 'Export your work first if the reload loses state.'],
  simulation: ['Check the netlist for shorts or floating nodes.', 'Rerun the simulation; export the netlist if it still fails.'],
  invariant: ['Export your work as a backup.', 'Reload and report this with the diagnostics bundle.'],
  unknown: ['Retry once.', 'If it persists, open Diagnostics and export a bundle.']
});

/** Strip stack frames, absolute paths and multi-line noise from an error message. */
export function sanitizeErrorMessage(value: unknown): string {
  const raw = value instanceof Error ? value.message : typeof value === 'string' ? value : value && typeof value === 'object' && 'message' in value ? String((value as { message?: unknown }).message ?? '') : String(value ?? '');
  const firstLine = raw.split(/\r?\n/).find((line) => line.trim() && !/^\s*at\s/.test(line)) ?? '';
  return firstLine
    .replace(/[A-Za-z]:\\[^\s'")]+/g, '<path>')
    .replace(/\/[^\s'")]*\/[^\s'")]+/g, '<path>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/** Turn any thrown value into a headline plus concrete recovery actions. */
export function recoveryMessage(value: unknown, context?: string): RecoveryMessage {
  const category = categorizeError(value);
  const info = ERROR_CATEGORIES[category];
  const detail = sanitizeErrorMessage(value) || 'The operation did not complete.';
  return {
    category,
    title: (context ? context + ': ' : '') + info.label,
    detail,
    actions: [...RECOVERY_ACTIONS[category]],
    recoverable: info.recoverable
  };
}

/** One-line toast text: headline, detail and the first recovery step. */
export function recoveryToast(value: unknown, context?: string): string {
  const message = recoveryMessage(value, context);
  const first = message.actions[0];
  return `${message.title} - ${message.detail}${first ? ' ' + first : ''}`;
}

/* ------------------------------------------------------------------ */
/* 0769: toast queue - stacks, hover pause, critical persists          */
/* ------------------------------------------------------------------ */

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  /** Critical toasts never auto-dismiss. Errors are critical by default. */
  critical?: boolean;
  durationMs?: number;
  actionLabel?: string;
  id?: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
  critical: boolean;
  durationMs: number;
  actionLabel?: string;
  /** Milliseconds left before auto-dismiss; Infinity while paused or critical. */
  remainingMs: number;
  paused: boolean;
  createdAt: number;
}

export const MAX_VISIBLE_TOASTS = 4;
export const DEFAULT_TOAST_MS = 2800;

/** Strip stack frames and collapse whitespace so a toast never shows a raw trace. */
export function sanitizeToastMessage(message: string): string {
  return String(message ?? '')
    .split(/\r?\n/)
    .filter((line) => !/^\s*at\s/.test(line))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

/**
 * Infer a tone from a plain toast string so legacy `onToast('Save failed')`
 * callers get a persistent, assertive error without changing every call site.
 * "0 ERC errors" is a pass, not an error.
 */
export function classifyToastTone(message: string): ToastTone {
  const text = String(message ?? '');
  const negative = /\b(failed|failure|could not|cannot|can't|blocked|denied|damaged|crash(?:ed)?|unavailable|timed out)\b/i.test(text) || (/\berrors?\b/i.test(text) && !/\b(0|no)\s+(erc\s+|drc\s+)?errors?\b/i.test(text));
  if (negative) return 'error';
  if (/\b(warn(?:ing)?s?|skipped|invalid|too large|storage full|mismatch)\b/i.test(text)) return 'warning';
  if (/\b(passed|saved|copied|exported|restored|downloaded|loaded|created|deleted|undone|redone|complete|done|ready)\b/i.test(text)) return 'success';
  return 'info';
}

/**
 * Time-injected toast queue. The UI feeds `now` from its clock and renders
 * `items()`; the model decides stacking, hover pause and critical persistence.
 */
export class ToastQueue {
  private list: ToastItem[] = [];
  private seq = 0;
  private readonly maxVisible: number;

  constructor(maxVisible = MAX_VISIBLE_TOASTS) {
    this.maxVisible = Math.max(1, maxVisible);
  }

  push(input: ToastInput, now = 0): ToastItem {
    const tone = input.tone ?? 'info';
    const critical = input.critical ?? tone === 'error';
    const durationMs = critical ? Number.POSITIVE_INFINITY : Math.max(500, input.durationMs ?? DEFAULT_TOAST_MS);
    this.seq += 1;
    const item: ToastItem = {
      id: input.id ?? `toast-${this.seq}`,
      message: sanitizeToastMessage(String(input.message ?? '')),
      tone,
      critical,
      durationMs,
      ...(input.actionLabel ? { actionLabel: input.actionLabel } : {}),
      remainingMs: durationMs,
      paused: false,
      createdAt: now
    };
    /* Stacking: newest on top, drop the oldest non-critical beyond the cap so a
       burst of info toasts can never hide an unacknowledged error. */
    this.list = [item, ...this.list.filter((t) => t.id !== item.id)];
    while (this.list.length > this.maxVisible) {
      const lastNonCritical = [...this.list].reverse().find((t) => !t.critical);
      if (!lastNonCritical) break;
      this.list = this.list.filter((t) => t !== lastNonCritical);
    }
    return item;
  }

  items(): ReadonlyArray<ToastItem> {
    return this.list;
  }

  dismiss(id: string): boolean {
    const before = this.list.length;
    this.list = this.list.filter((t) => t.id !== id);
    return this.list.length !== before;
  }

  dismissAll(): void {
    this.list = [];
  }

  /** Hover/focus enters the stack: every timer pauses. */
  pause(now = 0): void {
    this.list = this.list.map((t) => (t.critical || t.paused ? t : { ...t, paused: true, remainingMs: this.remainingAt(t, now) }));
  }

  /** Hover/focus leaves: timers resume from where they were paused. */
  resume(now = 0): void {
    this.list = this.list.map((t) => (t.critical || !t.paused ? t : { ...t, paused: false, remainingMs: t.durationMs, createdAt: now - (t.durationMs - t.remainingMs) }));
  }

  /** Advance the clock and return ids that expired. Critical toasts never expire. */
  tick(now = 0): string[] {
    const expired: string[] = [];
    this.list = this.list.filter((t) => {
      if (t.critical || t.paused) return true;
      if (this.remainingAt(t, now) <= 0) { expired.push(t.id); return false; }
      return true;
    });
    return expired;
  }

  private remainingAt(item: ToastItem, now: number): number {
    if (!Number.isFinite(item.durationMs)) return Number.POSITIVE_INFINITY;
    if (item.paused) return item.remainingMs;
    return Math.max(0, item.durationMs - Math.max(0, now - item.createdAt));
  }
}

/* ------------------------------------------------------------------ */
/* 0770/0771: viewport matrix, layout contract and 200% zoom reflow     */
/* ------------------------------------------------------------------ */

export type ViewportClass = 'phone' | 'compact' | 'tablet' | 'small-laptop' | 'laptop' | 'desktop' | 'ultrawide';

/** Device-class breakpoints used to name the viewport matrix (0770). */
export const VIEWPORT_BREAKPOINTS = Object.freeze({ phone: 560, compact: 760, tablet: 900, smallLaptop: 1080, laptop: 1440, desktop: 1920 });

/** Layout breakpoints that must stay in sync with src/styles/responsive.css. */
export const CSS_LAYOUT_BREAKPOINTS = Object.freeze({ studioSheets: 1080, compactGutters: 900, sidebarOverlay: 760, narrowToolbar: 560 });

/** The viewport matrix required by 0770, with names used in test output. */
export const VIEWPORT_TEST_MATRIX = Object.freeze([
  { name: 'laptop', width: 1280, height: 720 },
  { name: 'ultrawide', width: 3440, height: 1440 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'split-screen', width: 640, height: 800 }
]);

export function classifyViewport(width: number): ViewportClass {
  const w = Number.isFinite(width) ? Math.max(0, width) : 0;
  if (w <= VIEWPORT_BREAKPOINTS.phone) return 'phone';
  if (w <= VIEWPORT_BREAKPOINTS.compact) return 'compact';
  if (w <= VIEWPORT_BREAKPOINTS.tablet) return 'tablet';
  if (w <= VIEWPORT_BREAKPOINTS.smallLaptop) return 'small-laptop';
  if (w <= VIEWPORT_BREAKPOINTS.laptop) return 'laptop';
  if (w <= VIEWPORT_BREAKPOINTS.desktop) return 'desktop';
  return 'ultrawide';
}

export interface StudioLayoutContract {
  viewport: ViewportClass;
  /** Studio side panes are inline on wide screens and overlay sheets on tablets/phones. */
  panes: 'inline' | 'sheet';
  /** Workbench docks to the right on wide screens, to the bottom on tablets/phones. */
  workbench: 'right' | 'bottom';
  sidebar: 'inline' | 'overlay';
}

export function studioLayoutForWidth(width: number): StudioLayoutContract {
  const viewport = classifyViewport(width);
  const narrow = (Number.isFinite(width) ? width : 0) <= VIEWPORT_BREAKPOINTS.smallLaptop;
  const mobile = (Number.isFinite(width) ? width : 0) <= VIEWPORT_BREAKPOINTS.compact;
  return {
    viewport,
    panes: narrow ? 'sheet' : 'inline',
    workbench: narrow ? 'bottom' : 'right',
    sidebar: mobile ? 'overlay' : 'inline'
  };
}

/** Browser zoom shrinks the CSS-pixel viewport; 200% halves it. */
export function effectiveViewportAtZoom(width: number, height: number, zoomPercent = 100): { width: number; height: number; zoom: number } {
  const zoom = Math.max(25, Math.min(500, Number.isFinite(zoomPercent) ? zoomPercent : 100)) / 100;
  return { width: Math.floor(Math.max(1, width) / zoom), height: Math.floor(Math.max(1, height) / zoom), zoom };
}

/** True when a 200% zoom still lands in a layout band that reflows instead of clipping. */
export function reflowsAtZoom(width: number, height: number): boolean {
  const effective = effectiveViewportAtZoom(width, height, 200);
  return studioLayoutForWidth(effective.width).panes === 'sheet' || effective.width >= 1024;
}

/* ------------------------------------------------------------------ */
/* 0782: re-entrancy guard for slow actions                            */
/* ------------------------------------------------------------------ */

export interface BusyState {
  key: string | null;
  label: string;
}

/** Synchronous single-flight guard: the second click is rejected before any await. */
export class BusyGuard {
  private current: BusyState = { key: null, label: '' };

  get busy(): boolean { return this.current.key !== null; }
  get label(): string { return this.current.label; }
  state(): BusyState { return { ...this.current }; }

  /** Returns false when another action is already in flight. */
  start(key: string, label: string): boolean {
    if (this.current.key !== null) return false;
    this.current = { key, label };
    return true;
  }

  /** Only the owning action can release the guard. */
  finish(key?: string): boolean {
    if (this.current.key === null) return false;
    if (key !== undefined && key !== this.current.key) return false;
    this.current = { key: null, label: '' };
    return true;
  }
}

/* ------------------------------------------------------------------ */
/* 0783: determinate progress with cancel for slow operations          */
/* ------------------------------------------------------------------ */

export const SLOW_OPERATION_MS = 500;

export interface ProgressState {
  visible: boolean;
  indeterminate: boolean;
  percent: number | null;
  label: string;
  cancellable: boolean;
}

/**
 * Decide what the progress UI shows after `elapsedMs`: nothing under 500 ms,
 * a determinate bar when step counts are known, and Cancel once visible.
 */
export function progressAfter(elapsedMs: number, completed: number, total: number, label = '', cancelled = false): ProgressState {
  const visible = elapsedMs >= SLOW_OPERATION_MS;
  if (!visible) return { visible: false, indeterminate: true, percent: null, label, cancellable: false };
  const determinate = Number.isFinite(total) && total > 0;
  const percent = determinate ? Math.max(0, Math.min(100, Math.round((completed / total) * 100))) : null;
  return {
    visible: true,
    indeterminate: !determinate,
    percent,
    label: cancelled ? 'Cancelling…' : label,
    cancellable: !cancelled && percent !== 100
  };
}

/* ------------------------------------------------------------------ */
/* 0794: metric/imperial length units for grid and snap settings       */
/* ------------------------------------------------------------------ */

export type LengthUnit = 'mm' | 'mil' | 'inch';

export const MM_PER_INCH = 25.4;
export const MM_PER_MIL = 0.0254;

export function unitToMm(value: number, unit: LengthUnit): number {
  const v = Number.isFinite(value) ? value : 0;
  if (unit === 'mil') return v * MM_PER_MIL;
  if (unit === 'inch') return v * MM_PER_INCH;
  return v;
}

export function mmToUnit(mm: number, unit: LengthUnit): number {
  const v = Number.isFinite(mm) ? mm : 0;
  if (unit === 'mil') return v / MM_PER_MIL;
  if (unit === 'inch') return v / MM_PER_INCH;
  return v;
}

/** Round-trip through a fixed precision so the UI never shows 1.9999999mil. */
export function formatLength(mm: number, unit: LengthUnit, digits = 4): string {
  const rounded = Number(mmToUnit(mm, unit).toFixed(digits));
  return `${rounded} ${unit}`;
}

/** Parse a user-typed length (optionally with a unit suffix) back to millimetres. */
export function parseLength(text: string, fallbackUnit: LengthUnit = 'mm'): number | null {
  const match = /^\s*(-?\d*\.?\d+(?:e[+-]?\d+)?)\s*(mm|mil|inch|in)?\s*$/i.exec(String(text ?? ''));
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const suffix = (match[2] || fallbackUnit).toLowerCase();
  const unit: LengthUnit = suffix === 'mil' ? 'mil' : suffix === 'inch' || suffix === 'in' ? 'inch' : 'mm';
  return unitToMm(value, unit);
}

/* ------------------------------------------------------------------ */
/* 0799: structured usability feedback                                */
/* ------------------------------------------------------------------ */

export type FeedbackSeverity = 'blocker' | 'major' | 'minor';

export interface UsabilityFeedback {
  workflow: string;
  whatHappened: string;
  expected: string;
  severity: FeedbackSeverity;
  browser?: string | undefined;
}

/** Structured issue URL so free-form complaints become triageable fields. */
export function buildUsabilityFeedbackUrl(repo: string, feedback: UsabilityFeedback): string {
  const title = `[UX] ${feedback.severity}: ${feedback.workflow} - ${feedback.whatHappened}`.slice(0, 120);
  const body = [
    `### Workflow\n${feedback.workflow}`,
    `### Severity\n${feedback.severity}`,
    `### What happened\n${feedback.whatHappened}`,
    `### What I expected\n${feedback.expected}`,
    feedback.browser ? `### Environment\n${feedback.browser}` : ''
  ].filter(Boolean).join('\n\n');
  return `https://github.com/${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=ux`;
}
