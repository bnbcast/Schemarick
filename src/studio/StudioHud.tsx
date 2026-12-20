/* Extracted floating camera HUD and keyboard shortcuts popover for Studio. */
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Icon } from '../icons.tsx';
import { KEYBOARD_SHORTCUTS } from './examples-catalog.ts';

function StudioShortcutsPopover() {
  return (
    <div className="studio-shortcuts-pop" role="dialog" aria-label="Keyboard shortcuts">
      <h4>Studio Shortcuts</h4>
      <div><span>Context menu</span><kbd>Right-Click</kbd></div>
      <div><span>Wire checkpoint</span><kbd>Click Canvas</kbd></div>
      <div><span>Undo checkpoint</span><kbd>Backspace</kbd></div>
      <div><span>Pan canvas</span><kbd>Drag empty · Space+Drag</kbd></div>
      <div><span>Scroll / pan (Select mode)</span><kbd>Wheel · ⇧+Wheel · Alt+Drag</kbd></div>
      <div><span>Pan canvas (touch)</span><kbd>Drag empty canvas</kbd></div>
      <div><span>Rotate selected part</span><kbd>R / ⇧R</kbd></div>
      <div><span>Fit all / Center part</span><kbd>F / C</kbd></div>
      <div><span>Zoom in / out / 100%</span><kbd>+ / − / 0 · ⌃+Wheel</kbd></div>
      <div><span>Undo / Redo</span><kbd>⌘Z / ⌘⇧Z</kbd></div>
      <div><span>Delete part or wire</span><kbd>Del</kbd></div>
      <div><span>Select parts (multi)</span><kbd>⇧+Drag empty · ⇧Click · ⌘A</kbd></div>
      <div><span>Pan camera (keys)</span><kbd>WASD / Arrows</kbd></div>
      <div><span>Wiring checkpoint on wire</span><kbd>2×Click wire</kbd></div>
      <div><span>Cancel wiring</span><kbd>Esc · 2×Click empty · far Click</kbd></div>
      <div><span>Run sketch</span><kbd>⌘⏎ (in editor)</kbd></div>
      <div><span>Find / Replace</span><kbd>⌘F / ⌘H</kbd></div>
      <div><span>Move line up / down</span><kbd>Alt+↑ / Alt+↓</kbd></div>
      <div><span>Toggle line comment</span><kbd>⌘/</kbd></div>
      <div><span>Jump to matching bracket</span><kbd>⌘⇧\</kbd></div>
      <div><span>Go to line</span><kbd>⌘G</kbd></div>
      <div><span>Quick open file</span><kbd>⌘P</kbd></div>
      <div><span>Action palette</span><kbd>⌘⇧P</kbd></div>
      <div><span>Go to symbol</span><kbd>⌘⇧O</kbd></div>
      <div><span>Format code</span><kbd>⇧Alt+F</kbd></div>
      <div><span>Format &amp; autosave</span><kbd>⌘S</kbd></div>
      <div><span>Toggle this cheat-sheet</span><kbd>?</kbd></div>
      {KEYBOARD_SHORTCUTS.filter((sc) => !['Shift+Alt+F', 'Ctrl+/'].includes(sc.keys)).map((sc, i) => (
        <div key={'ks' + i}><span>{sc.action} <span className="muted">({sc.scope})</span></span><kbd>{sc.keys}</kbd></div>
      ))}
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
        {shortcutsOpen && <StudioShortcutsPopover />}
      </div>
    </div>
  );
}
