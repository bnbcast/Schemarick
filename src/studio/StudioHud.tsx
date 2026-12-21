/* Extracted floating camera HUD and keyboard shortcuts popover for Studio. */
import { useMemo, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Icon } from '../icons.tsx';
import { KEYBOARD_SHORTCUTS } from './examples-catalog.ts';
import { STUDIO_MESSAGES } from './i18n-messages.ts';
import { filterShortcutEntries } from './a11y-shortcuts.ts';
import {
  applyShortcutPreferences,
  DEFAULT_SHORTCUT_PREFERENCES,
  parseShortcutPreferences,
  serializeShortcutPreferences,
  shortcutEntryId
} from './ux-resilience.ts';
import type { ShortcutPreferences } from './ux-resilience.ts';
import { reportCaughtError } from './error-reporting.ts';

const SHORTCUT_PREFS_KEY = 'schemarick:shortcut-prefs:v1';

interface ShortcutEntry {
  keys: string;
  action: string;
  scope?: string;
}

const BASE_SHORTCUTS: ReadonlyArray<ShortcutEntry> = [
  { keys: 'Right-Click', action: 'Context menu' },
  { keys: 'Click Canvas', action: 'Wire checkpoint' },
  { keys: 'Backspace', action: 'Undo checkpoint' },
  { keys: 'Drag empty · Space+Drag', action: 'Pan canvas' },
  { keys: 'Wheel · ⇧+Wheel · Alt+Drag', action: 'Scroll / pan (Select mode)' },
  { keys: 'Drag empty canvas', action: 'Pan canvas (touch)' },
  { keys: 'R / ⇧R', action: 'Rotate selected part' },
  { keys: 'F / C', action: 'Fit all / Center part' },
  { keys: '+ / − / 0 · ⌃+Wheel', action: 'Zoom in / out / 100%' },
  { keys: '⌘Z / ⌘⇧Z', action: 'Undo / Redo' },
  { keys: 'Del', action: 'Delete part or wire' },
  { keys: '⇧+Drag empty · ⇧Click · ⌘A', action: 'Select parts (multi)' },
  { keys: 'WASD / Arrows', action: 'Pan camera (keys)' },
  { keys: '2×Click wire', action: 'Wiring checkpoint on wire' },
  { keys: 'Esc · 2×Click empty · far Click', action: 'Cancel wiring' },
  { keys: '⌘⏎ (in editor)', action: 'Run sketch' },
  { keys: '⌘F / ⌘H', action: 'Find / Replace' },
  { keys: 'Alt+↑ / Alt+↓', action: 'Move line up / down' },
  { keys: '⌘/', action: 'Toggle line comment' },
  { keys: '⌘⇧\\', action: 'Jump to matching bracket' },
  { keys: '⌘G', action: 'Go to line' },
  { keys: '⌘P', action: 'Quick open file' },
  { keys: '⌘⇧P', action: 'Action palette' },
  { keys: '⌘⇧O', action: 'Go to symbol' },
  { keys: '⇧Alt+F', action: 'Format code' },
  { keys: '⌘S', action: 'Format & autosave' },
  { keys: '?', action: 'Toggle this cheat-sheet' }
];

const ALL_SHORTCUTS: ReadonlyArray<ShortcutEntry> = [
  ...BASE_SHORTCUTS,
  ...KEYBOARD_SHORTCUTS
    .filter((sc) => !['Shift+Alt+F', 'Ctrl+/'].includes(sc.keys))
    .map((sc) => ({ keys: sc.keys, action: sc.action, scope: sc.scope }))
];

function StudioShortcutsPopover({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [customizing, setCustomizing] = useState(false);
  const [prefs, setPrefs] = useState<ShortcutPreferences>(() => {
    try {
      return parseShortcutPreferences(typeof localStorage === 'undefined' ? null : localStorage.getItem(SHORTCUT_PREFS_KEY));
    } catch (caught) {
      reportCaughtError('StudioHud', caught);
      return { ...DEFAULT_SHORTCUT_PREFERENCES };
    }
  });
  const updatePrefs = (next: ShortcutPreferences) => {
    setPrefs(next);
    try { localStorage.setItem(SHORTCUT_PREFS_KEY, serializeShortcutPreferences(next)); } catch (caught) { reportCaughtError('StudioHud', caught); }
  };
  const toggle = (list: 'hidden' | 'pinned', id: string) => {
    const has = prefs[list].includes(id);
    const other = list === 'hidden' ? 'pinned' : 'hidden';
    updatePrefs({
      ...prefs,
      [list]: has ? prefs[list].filter((x) => x !== id) : [...prefs[list], id],
      [other]: prefs[other].filter((x) => x !== id)
    });
  };
  const matches = useMemo(() => applyShortcutPreferences(filterShortcutEntries(ALL_SHORTCUTS, query), prefs), [query, prefs]);
  return (
    <div
      className="studio-shortcuts-pop"
      role="dialog"
      aria-label={STUDIO_MESSAGES['shortcuts.title']}
      onKeyDown={(e: { key: string; stopPropagation: () => void }) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
    >
      <h4>{STUDIO_MESSAGES['shortcuts.title']}</h4>
      <input
        type="search"
        autoFocus
        aria-label={STUDIO_MESSAGES['shortcuts.search']}
        placeholder={STUDIO_MESSAGES['shortcuts.search']}
        value={query}
        onChange={(e: { target: { value: string } }) => setQuery(e.target.value)}
        style={{ width: '100%', margin: '2px 0 8px', height: 26, padding: '0 8px', borderRadius: 5, border: '1px solid var(--stroke-strong, #cfcfcf)', background: 'transparent', color: 'inherit', font: 'inherit' }}
      />
      <div aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {matches.length} shortcuts
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 6px' }}>
        <button type="button" aria-pressed={customizing} onClick={() => setCustomizing((c) => !c)} style={{ border: '1px solid var(--stroke, #d4d4d4)', background: 'transparent', color: 'inherit', borderRadius: 5, padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}>
          {customizing ? 'Done customizing' : 'Customize'}
        </button>
        {(prefs.hidden.length > 0 || prefs.pinned.length > 0) && (
          <button type="button" onClick={() => updatePrefs({ ...DEFAULT_SHORTCUT_PREFERENCES })} style={{ border: 'none', background: 'transparent', color: 'var(--text-3, #888)', fontSize: 11, cursor: 'pointer' }}>
            Reset {prefs.hidden.length + prefs.pinned.length} change(s)
          </button>
        )}
      </div>
      {matches.length === 0 ? (
        <div className="muted" style={{ padding: '8px 2px' }}>{STUDIO_MESSAGES['shortcuts.noResults'].replace('{query}', query)}</div>
      ) : matches.map((entry) => {
        const id = shortcutEntryId(entry);
        const hidden = prefs.hidden.includes(id);
        const pinned = prefs.pinned.includes(id);
        return (
          <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {entry.action}{entry.scope ? <span className="muted"> ({entry.scope})</span> : null}
            </span>
            {customizing && (
              <>
                <button type="button" aria-label={`${pinned ? 'Unpin' : 'Pin'} ${entry.action}`} aria-pressed={pinned} title={pinned ? 'Unpin from top' : 'Pin to top'} onClick={() => toggle('pinned', id)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: pinned ? 'var(--accent-bright, #0a84ff)' : 'inherit', padding: 0 }}>★</button>
                <button type="button" aria-label={`${hidden ? 'Show' : 'Hide'} ${entry.action}`} aria-pressed={hidden} title={hidden ? 'Show this shortcut' : 'Hide this shortcut'} onClick={() => toggle('hidden', id)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0 }}>{hidden ? '＋' : '－'}</button>
              </>
            )}
            <kbd style={{ flex: 'none' }}>{entry.keys}</kbd>
          </div>
        );
      })}
    </div>
  );
}

interface CameraHudProps {
  zoomLabelRef: RefObject<HTMLButtonElement>;
  zoomMenuOpen: boolean;
  setZoomMenuOpen: Dispatch<SetStateAction<boolean>>;
  zoomCentre: (factor: number) => void;
  setZoomExact: (zoom: number) => void;
  fitView: () => void;
  snapUi: boolean;
  toggleSnap: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  minimapOpen: boolean;
  setMinimapOpen: Dispatch<SetStateAction<boolean>>;
  shortcutsOpen: boolean;
  setShortcutsOpen: Dispatch<SetStateAction<boolean>>;
}

export function CameraHud({
  zoomLabelRef, zoomMenuOpen, setZoomMenuOpen, zoomCentre, setZoomExact,
  fitView, snapUi, toggleSnap, showLabels, onToggleLabels,
  minimapOpen, setMinimapOpen, shortcutsOpen, setShortcutsOpen
}: CameraHudProps) {
  return (
    <div className="studio-cam-hud" role="group" aria-label="Camera controls">
      <button className="cam-btn cam-step" aria-label="Zoom out (-)" title="Zoom out (-)" onClick={() => zoomCentre(1 / 1.25)}><Icon name="minus" size={13} /></button>
      <div className="cam-zoom-wrap">
        <button ref={zoomLabelRef} className="cam-btn cam-pct mono" title="Zoom presets (0 = 100%)" aria-haspopup="menu" aria-expanded={zoomMenuOpen} onClick={() => setZoomMenuOpen((o) => !o)}>100%</button>
        {zoomMenuOpen && (
          <div className="cam-zoom-menu" role="menu">
            {[0.5, 0.75, 1, 1.5, 2].map((z) => (
              <button key={z} role="menuitem" onClick={() => { setZoomMenuOpen(false); setZoomExact(z); }}>{Math.round(z * 100)}%</button>
            ))}
          </div>
        )}
      </div>
      <button className="cam-btn cam-step" aria-label="Zoom in (+)" title="Zoom in (+)" onClick={() => zoomCentre(1.25)}><Icon name="plus" size={13} /></button>
      <span className="cam-div" aria-hidden="true" />
      <button className="cam-btn" title="Fit all parts (F)" onClick={() => fitView()}><Icon name="maximize" size={12} /> Fit</button>
      <button className={'cam-btn' + (snapUi ? ' on' : '')} aria-pressed={snapUi} title="Grid snap (G)" onClick={toggleSnap}><Icon name="grid" size={12} /> Snap</button>
      <button className={'cam-btn' + (showLabels ? ' on' : '')} aria-pressed={showLabels} title="Toggle pin labels" onClick={onToggleLabels}><Icon name="tag" size={12} /> Pins</button>
      <button className={'cam-btn' + (minimapOpen ? ' on' : '')} aria-pressed={minimapOpen} title="Toggle Minimap" onClick={() => setMinimapOpen((o) => !o)}><Icon name="map" size={12} /> Map</button>
      <div className="cam-zoom-wrap">
        <button className={'cam-btn cam-step' + (shortcutsOpen ? ' on' : '')} aria-expanded={shortcutsOpen} title="Keyboard shortcuts" aria-label="Keyboard shortcuts" onClick={() => setShortcutsOpen((o) => !o)}><Icon name="help" size={13} /></button>
        {shortcutsOpen && <StudioShortcutsPopover onClose={() => setShortcutsOpen(false)} />}
      </div>
    </div>
  );
}
