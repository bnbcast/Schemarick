/* Keyboard shortcut normalization, collision detection, and browser-reserved guards.
 *
 * The primary modifier is canonicalized as "Mod": Ctrl on Windows/Linux, Cmd on macOS.
 * That lets the same binding table be audited on every platform, so a shortcut that
 * collides only on one OS cannot hide (0758).
 */

export type ShortcutPlatform = 'mac' | 'windows' | 'linux';

export interface ShortcutKeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export interface ShortcutBinding {
  id: string;
  combo: string;
  scope: string;
  description?: string;
}

export interface ShortcutCollision {
  scope: string;
  combo: string;
  display: string;
  ids: string[];
}

export function detectPlatform(userAgent: string): ShortcutPlatform {
  if (/mac|iphone|ipad|ipod/i.test(userAgent)) return 'mac';
  if (/linux|android/i.test(userAgent)) return 'linux';
  return 'windows';
}

export function primaryModifierLabel(platform: ShortcutPlatform): string {
  return platform === 'mac' ? '⌘' : 'Ctrl';
}

const KEY_ALIASES: Readonly<Record<string, string>> = {
  ' ': 'Space',
  space: 'Space',
  spacebar: 'Space',
  esc: 'Escape',
  escape: 'Escape',
  del: 'Delete',
  delete: 'Delete',
  ins: 'Insert',
  insert: 'Insert',
  backspace: 'Backspace',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  plus: '+',
  minus: '-',
  '=': '=',
  comma: ',',
  period: '.'
};

const MODIFIER_ALIASES: Readonly<Record<string, string>> = {
  mod: 'Mod',
  cmdorctrl: 'Mod',
  commandorcontrol: 'Mod',
  shift: 'Shift',
  alt: 'Alt',
  option: 'Alt',
  opt: 'Alt'
};

function normalizeKeyPart(part: string): string {
  const lower = part.toLowerCase();
  if (KEY_ALIASES[lower]) return KEY_ALIASES[lower];
  if (part.length === 1) return part.toUpperCase();
  return part.charAt(0).toUpperCase() + part.slice(1);
}

/** Canonical "Mod+Shift+Z" form. Platform-independent for comparison, platform-aware for Mod. */
export function normalizeShortcutCombo(combo: string, platform: ShortcutPlatform = 'windows'): string {
  let text = String(combo || '').trim();
  if (!text) return '';
  const mods = new Set<string>();
  let key = '';
  if (text === '+') {
    key = '+';
  } else {
    const parts = text.split('+').map((p) => p.trim());
    /* "Ctrl++" splits to ["Ctrl", "", ""] - the trailing empty parts are the plus key. */
    if (parts.length > 1 && parts[parts.length - 1] === '') {
      parts.pop();
      if (parts[parts.length - 1] === '') parts.pop();
      key = '+';
    }
    for (const part of parts) {
      if (!part) continue;
      const lower = part.toLowerCase();
      const mod = MODIFIER_ALIASES[lower];
      if (mod) {
        mods.add(mod);
        continue;
      }
      /* Ctrl is distinct from the primary modifier on macOS. */
      if (lower === 'ctrl' || lower === 'control') {
        mods.add(platform === 'mac' ? 'Ctrl' : 'Mod');
        continue;
      }
      if (lower === 'cmd' || lower === 'command' || lower === 'meta' || lower === 'super' || lower === 'win') {
        mods.add(platform === 'mac' ? 'Mod' : 'Meta');
        continue;
      }
      key = normalizeKeyPart(part);
    }
  }
  const order = ['Mod', 'Ctrl', 'Alt', 'Shift', 'Meta'];
  const prefix = order.filter((m) => mods.has(m));
  return [...prefix, key].filter(Boolean).join('+');
}

/** Platform display form: "⌘⇧Z" on macOS, "Ctrl+Shift+Z" elsewhere. */
export function formatShortcut(combo: string, platform: ShortcutPlatform = 'windows'): string {
  const normalized = normalizeShortcutCombo(combo, platform);
  if (!normalized) return '';
  const plusKey = normalized.endsWith('++');
  const parts = (plusKey ? normalized.slice(0, -2) : normalized).split('+');
  const key = plusKey ? '+' : parts.pop() || '';
  const mods = new Set(parts);
  const keyLabel = key === 'ArrowUp' ? '↑' : key === 'ArrowDown' ? '↓' : key === 'ArrowLeft' ? '←' : key === 'ArrowRight' ? '→'
    : key === 'Enter' ? '⏎' : key === 'Escape' ? 'Esc' : key === 'Space' ? 'Space' : key;
  if (platform === 'mac') {
    const modLabel = [
      mods.has('Ctrl') ? '⌃' : '',
      mods.has('Alt') ? '⌥' : '',
      mods.has('Shift') ? '⇧' : '',
      mods.has('Mod') ? '⌘' : '',
      mods.has('Meta') ? '⌘' : ''
    ].join('');
    return modLabel + keyLabel;
  }
  const labels: string[] = [];
  if (mods.has('Mod')) labels.push('Ctrl');
  if (mods.has('Meta')) labels.push('Win');
  if (mods.has('Ctrl')) labels.push('Ctrl');
  if (mods.has('Alt')) labels.push('Alt');
  if (mods.has('Shift')) labels.push('Shift');
  return [...labels, keyLabel].join('+');
}

export function eventToShortcut(e: ShortcutKeyLike, platform: ShortcutPlatform = 'windows'): string {
  const parts: string[] = [];
  if (platform === 'mac') {
    if (e.metaKey) parts.push('Mod');
    if (e.ctrlKey) parts.push('Ctrl');
  } else {
    if (e.ctrlKey) parts.push('Mod');
    if (e.metaKey) parts.push('Meta');
  }
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(normalizeKeyPart(e.key || ''));
  return parts.filter(Boolean).join('+');
}

/**
 * Browser/OS shortcuts the app must never preventDefault or swallow.
 * Includes the explicit list from the hardening checklist plus nearby browser keys.
 */
export function isBrowserReservedShortcut(e: ShortcutKeyLike, platform: ShortcutPlatform = 'windows'): boolean {
  const key = String(e.key || '');
  const lower = key.toLowerCase();
  if (key === 'F12' || key === 'F5' || key === 'F11') return true;
  const mod = platform === 'mac' ? Boolean(e.metaKey) : Boolean(e.ctrlKey);
  if (!mod || e.altKey) {
    /* Alt+Left/Right = browser back/forward; Alt+Home = home page. */
    if (e.altKey && (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home')) return true;
    return false;
  }
  if (['t', 'w', 'n', 'r', 'l', 'j', 'i', 'c', 'p', 's', 'o', 'f', 'g', 'd', 'h', 'u'].includes(lower)) {
    /* Ctrl/Cmd+P/S/F/G/D/H/U are app-useful; only the explicitly browser-critical ones
       are reserved here. Ctrl+Shift+I/J/C opens devtools on every platform. */
    if (['t', 'w', 'n', 'r', 'l'].includes(lower)) return true;
    if (e.shiftKey && ['i', 'j', 'c'].includes(lower)) return true;
    return false;
  }
  return false;
}

export interface EditableLike {
  tagName?: string;
  isContentEditable?: boolean;
}

/** True for inputs where the browser's native typing/editing must win. */
export function isEditableTarget(target: EditableLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = String(target.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Should a key handler bail out? Reserves browser shortcuts always, and inside text
 * fields leaves printable keys and native editing (Ctrl+Z/A/C/V/X) to the browser,
 * while still letting Escape and function keys through.
 */
export function shouldIgnoreShortcut(
  e: ShortcutKeyLike,
  target: EditableLike | null | undefined,
  platform: ShortcutPlatform = 'windows'
): boolean {
  if (isBrowserReservedShortcut(e, platform)) return true;
  if (!isEditableTarget(target)) return false;
  const key = String(e.key || '');
  if (key === 'Escape' || /^F\d{1,2}$/.test(key)) return false;
  const mod = platform === 'mac' ? Boolean(e.metaKey) : Boolean(e.ctrlKey);
  const lower = key.toLowerCase();
  if (mod && ['z', 'y', 'a', 'c', 'v', 'x'].includes(lower)) return true;
  if (['Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Tab'].includes(key)) return true;
  if (!mod && !e.altKey && key.length === 1) return true;
  return false;
}

export interface ShortcutCheatSheetEntry {
  keys: string;
  action: string;
  scope?: string;
}

/** Case-insensitive search across keys, action and scope for the cheat-sheet overlay. */
export function filterShortcutEntries<T extends ShortcutCheatSheetEntry>(entries: ReadonlyArray<T>, query: string): T[] {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return entries.slice() as T[];
  return entries.filter((entry) => `${entry.keys} ${entry.action} ${entry.scope || ''}`.toLowerCase().includes(q)) as T[];
}

/**
 * Find bindings that resolve to the same combo within the same scope.
 * Scopes are independent on purpose: Ctrl+F in the editor and on the canvas
 * are allowed to coexist, but two canvas actions may not share a combo.
 */
export function detectShortcutCollisions(
  bindings: ReadonlyArray<ShortcutBinding>,
  platform: ShortcutPlatform = 'windows'
): ShortcutCollision[] {
  const groups = new Map<string, { scope: string; combo: string; ids: string[] }>();
  for (const binding of bindings) {
    const combo = normalizeShortcutCombo(binding.combo, platform);
    if (!combo) continue;
    const groupKey = binding.scope + '\u0000' + combo;
    const group = groups.get(groupKey) || { scope: binding.scope, combo, ids: [] };
    if (!group.ids.includes(binding.id)) group.ids.push(binding.id);
    groups.set(groupKey, group);
  }
  const out: ShortcutCollision[] = [];
  for (const group of groups.values()) {
    if (group.ids.length > 1) {
      out.push({
        scope: group.scope,
        combo: group.combo,
        display: formatShortcut(group.combo, platform),
        ids: [...group.ids].sort()
      });
    }
  }
  return out.sort((a, b) => (a.scope + a.combo).localeCompare(b.scope + b.combo));
}
