/* Extracted top toolbar and guided tutor banner for Studio. */
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, Dispatch, RefObject, SetStateAction } from 'react';
import { Icon } from '../icons.tsx';
import { detectPlatform, formatShortcut } from './a11y-shortcuts.ts';

interface StudioPresetSummary {
  id: string;
  title: string;
}

interface StudioToolbarProps {
  partsOpen: boolean;
  onToggleParts: () => void;
  presetId: string | null;
  presets: StudioPresetSummary[];
  onSelectPreset: (e: { target: { value: string } }) => void;
  onResetCircuit: () => void;
  viewMode: 'breadboard' | 'schematic' | 'pcb';
  setViewMode: (m: 'breadboard' | 'schematic' | 'pcb') => void;
  onExportSpice: () => void;
  onRunErc: () => void;
  runningUi: boolean;
  simMs: number;
  onToggleRun: () => void;
  bpPausedUi: boolean;
  sketchRunning: boolean;
  onResumeBp: () => void;
  onStopSketch: () => void;
  onRunSketch: () => void;
  onStep: () => void;
  simSpeed: number;
  onCycleSpeed: () => void;
  clockRef: RefObject<HTMLSpanElement>;
  clockShortRef: RefObject<HTMLSpanElement>;
  onResetTimer: () => void;
  toolMode: 'select' | 'pan' | 'hole';
  switchTool: (tool: 'select' | 'pan' | 'hole') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** 0789: optional action labels for descriptive Undo/Redo tooltips ("Move R4"). */
  undoLabel?: string | null;
  redoLabel?: string | null;
  /** 0782: non-null while a slow action is in flight; disables re-submission. */
  busyAction?: string | null;
  fileMenuOpen: boolean;
  setFileMenuOpen: Dispatch<SetStateAction<boolean>>;
  onNewBlank: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onExportSvg: () => void;
  onCopyShareLink: () => void;
  onCopyShareCode: () => void;
  onCopyEmbed: () => void;
  onSaveLayout: () => void;
  onRestoreLayout: () => void;
  layoutSaved: boolean;
  onOpenProjects: () => void;
  onExportBom: () => void;
  onExportPlatformIo: () => void;
  onExportArduinoIde: () => void;
  onExportCMake: () => void;
  onExportStandaloneHtml: () => void;
  onExportDiagnostics: () => void;
  onClearWires: () => void;
  rightOpen: boolean;
  onToggleRight: () => void;
  /** 0773: restore the default panel arrangement after accidental collapse. */
  onResetPanels?: () => void;
  zenActive?: boolean;
  onToggleZen?: () => void;
  projectorMode?: boolean;
  onToggleProjector?: () => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  onOpenGit?: () => void;
}

type BoardMenuKey = 'edit' | 'view' | 'simulate' | 'export' | null;

export function StudioToolbar({
  partsOpen, onToggleParts, presetId, presets, onSelectPreset, onResetCircuit,
  viewMode, setViewMode, onExportSpice, onRunErc,
  runningUi, simMs, onToggleRun, bpPausedUi, sketchRunning, onResumeBp, onStopSketch, onRunSketch,
  onStep, simSpeed, onCycleSpeed, clockRef, clockShortRef, onResetTimer,
  toolMode, switchTool, canUndo, canRedo, onUndo, onRedo, undoLabel = null, redoLabel = null, busyAction = null,
  fileMenuOpen, setFileMenuOpen, onNewBlank, onExportJson, onImportJson, onExportSvg,
  onCopyShareLink, onCopyShareCode, onCopyEmbed, onSaveLayout, onRestoreLayout, layoutSaved, onOpenProjects, onExportBom, onExportPlatformIo, onExportArduinoIde, onExportCMake, onExportStandaloneHtml, onExportDiagnostics, onClearWires,
  rightOpen, onToggleRight, onResetPanels, zenActive, onToggleZen, projectorMode, onToggleProjector,
  gitBranch = 'main', gitDirtyCount = 0, onOpenGit
}: StudioToolbarProps) {
  const navRef = useRef<HTMLElement>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const fileBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const platform = detectPlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const undoKeys = formatShortcut('Mod+Z', platform);
  const redoKeys = formatShortcut('Mod+Shift+Z', platform);
  const [boardMenu, setBoardMenu] = useState<BoardMenuKey>(null);
  const activePreset = presets.find((p) => p.id === (presetId || presets[0]?.id)) || presets[0];

  useEffect(() => {
    if (!fileMenuOpen && !boardMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
        setBoardMenu(null);
      } else if (fileMenuOpen && menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFileMenuOpen(false);
        setBoardMenu(null);
        fileBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [fileMenuOpen, boardMenu, setFileMenuOpen]);

  const onMenuKeyDown = (e: { key: string; preventDefault: () => void }) => {
    const items = menuRef.current ? Array.from(menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')) : [];
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const onFileBtnKeyDown = (e: { key: string; preventDefault: () => void }) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setBoardMenu(null);
      setFileMenuOpen(true);
      requestAnimationFrame(() => {
        menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
      });
    }
  };

  const menuBtnStyle = (active: boolean): CSSProperties => ({
    height: 26,
    padding: '0 8px',
    border: 'none',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 12.5,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    display: 'inline-flex',
    alignItems: 'center',
    background: active ? '#e8f0fe' : 'transparent',
    color: active ? '#1d4ed8' : '#1f2329'
  });

  const tbBtn = (active = false, disabled = false): CSSProperties => ({
    height: 24,
    minWidth: 24,
    padding: '0 7px',
    border: active ? '1px solid #bfdbfe' : '1px solid transparent',
    borderRadius: 4,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    cursor: disabled ? 'default' : 'pointer',
    background: active ? '#e6f0ff' : 'transparent',
    color: disabled ? '#c0c4cc' : active ? '#1d4ed8' : '#262626',
    fontSize: 11.5,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    flexShrink: 0
  });

  const ddBox: CSSProperties = {
    position: 'absolute',
    top: '100%',
    left: 0,
    minWidth: 216,
    padding: 4,
    background: '#ffffff',
    color: '#1f2329',
    border: '1px solid #cfcfcf',
    borderRadius: 4,
    boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
    zIndex: 60
  };

  const ddItem = (danger = false, disabled = false): CSSProperties => ({
    width: '100%',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    padding: '5px 10px',
    border: 'none',
    borderRadius: 3,
    background: 'transparent',
    color: disabled ? '#9ca3af' : danger ? '#dc2626' : '#1f2329',
    cursor: disabled ? 'default' : 'pointer',
    fontSize: 12,
    textAlign: 'left'
  });

  const sep = <span style={{ width: 1, height: 18, background: '#dcdcdc', margin: '0 5px', flexShrink: 0 }} aria-hidden="true" />;

  return (
    <header
      ref={navRef}
      style={{
        background: '#ffffff',
        color: '#1f2329',
        borderBottom: '1px solid #d4d4d4',
        position: 'relative',
        zIndex: 42,
        flexShrink: 0,
        userSelect: 'none',
        colorScheme: 'light'
      }}
    >
      {/* Row 1: Unified Left-Anchored [Board | Schematic | PCB] + File + Board Menus (exact same geometry as Schematic & PCB) */}
      <div
        role="menubar"
        aria-label="Board Studio Menu"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 36,
          padding: '0 10px',
          borderBottom: '1px solid #ececec',
          fontSize: 12.5
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0, overflow: 'visible' }}>
          <div
            role="tablist"
            aria-label="Workspace view mode"
            data-testid="studio-mode-switcher"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              height: 26,
              background: '#f1f3f5',
              border: '1px solid #d4d7dc',
              borderRadius: 6,
              padding: 2,
              gap: 1,
              flexShrink: 0
            }}
          >
            {([
              ['breadboard', 'Board', 'Breadboard / Physical view', 54],
              ['schematic', 'Schematic', 'IEEE/IEC Schematic view', 76],
              ['pcb', 'PCB', '2-layer PCB editor', 44]
            ] as const).map(([id, label, tip, tabW]) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={tip}
                  onClick={() => setViewMode(id)}
                  style={{
                    height: 20,
                    width: tabW,
                    padding: 0,
                    border: 'none',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 11.5,
                    fontWeight: active ? 600 : 500,
                    background: active ? '#ffffff' : 'transparent',
                    color: active ? '#1d4ed8' : '#4b5563',
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <span style={{ width: 1, height: 18, background: '#dcdcdc', margin: '0 6px', flexShrink: 0 }} aria-hidden="true" />

          {/* File Menu — locked at exact same (x, y) position as Schematic & PCB */}
          <div style={{ position: 'relative', flexShrink: 0 }} ref={menuWrapRef}>
            <button
              ref={fileBtnRef}
              type="button"
              role="menuitem"
              data-testid="studio-file-nav"
              aria-expanded={fileMenuOpen}
              aria-haspopup="menu"
              onClick={() => { setBoardMenu(null); setFileMenuOpen((o) => !o); }}
              onKeyDown={onFileBtnKeyDown}
              style={menuBtnStyle(fileMenuOpen)}
            >
              File
            </button>
            {fileMenuOpen && (
              <div
                ref={menuRef}
                className="studio-file-menu"
                role="menu"
                onKeyDown={onMenuKeyDown}
                style={{
                  left: 0,
                  right: 'auto',
                  top: '100%',
                  minWidth: 232,
                  background: '#ffffff',
                  color: '#1f2329',
                  borderColor: '#cfcfcf',
                  colorScheme: 'light',
                  ['--text-1' as string]: '#1f2329',
                  ['--text-3' as string]: '#6b7280',
                  ['--stroke' as string]: '#e5e7eb',
                  ['--surface-1' as string]: '#ffffff',
                  ['--red' as string]: '#dc2626',
                  ['--accent' as string]: '#2563eb'
                }}
              >
                <div className="menu-lbl">Circuit</div>
                <button type="button" role="menuitem" onClick={onNewBlank}><Icon name="plus" size={13} /> New Blank Circuit</button>
                <button type="button" role="menuitem" onClick={onOpenProjects}><Icon name="file" size={13} /> Saved Projects…</button>
                <button type="button" role="menuitem" onClick={onImportJson}><Icon name="upload" size={13} /> Import Circuit JSON…</button>
                <button type="button" role="menuitem" onClick={onExportJson}><Icon name="download" size={13} /> Save / Export JSON</button>
                <div className="menu-div" />
                <div className="menu-lbl">Workspace</div>
                <button type="button" role="menuitem" onClick={onSaveLayout}><Icon name="layers" size={13} /> Save Layout</button>
                <button type="button" role="menuitem" onClick={onRestoreLayout} disabled={!layoutSaved}><Icon name="layers" size={13} /> Restore Layout</button>
                <div className="menu-div" />
                <button type="button" role="menuitem" className="danger" onClick={onClearWires}><Icon name="trash" size={13} /> Clear All Wires</button>
                <div className="menu-foot">Autosaves locally in your browser</div>
              </div>
            )}
          </div>

          {/* Edit Menu */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              role="menuitem"
              aria-expanded={boardMenu === 'edit'}
              onClick={() => { setFileMenuOpen(false); setBoardMenu((m) => (m === 'edit' ? null : 'edit')); }}
              style={menuBtnStyle(boardMenu === 'edit')}
            >
              Edit
            </button>
            {boardMenu === 'edit' && (
              <div style={ddBox}>
                <button type="button" disabled={!canUndo} onClick={() => { setBoardMenu(null); onUndo(); }} style={ddItem(false, !canUndo)}>
                  <span>Undo{undoLabel ? ': ' + undoLabel : ''}</span><span style={{ fontSize: 10.5, color: '#8c8c8c', fontFamily: 'monospace' }}>{undoKeys}</span>
                </button>
                <button type="button" disabled={!canRedo} onClick={() => { setBoardMenu(null); onRedo(); }} style={ddItem(false, !canRedo)}>
                  <span>Redo{redoLabel ? ': ' + redoLabel : ''}</span><span style={{ fontSize: 10.5, color: '#8c8c8c', fontFamily: 'monospace' }}>{redoKeys}</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); onResetCircuit(); }} style={ddItem()}>
                  <span>Reset Starter Circuit</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); onClearWires(); }} style={ddItem(true)}>
                  <span>Clear All Wires</span>
                </button>
              </div>
            )}
          </div>

          {/* View Menu */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              role="menuitem"
              aria-expanded={boardMenu === 'view'}
              onClick={() => { setFileMenuOpen(false); setBoardMenu((m) => (m === 'view' ? null : 'view')); }}
              style={menuBtnStyle(boardMenu === 'view')}
            >
              View
            </button>
            {boardMenu === 'view' && (
              <div style={ddBox}>
                <button type="button" onClick={() => { setBoardMenu(null); onToggleParts(); }} style={ddItem()}>
                  <span>{partsOpen ? 'Hide Parts Library' : 'Show Parts Library'}</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); onToggleRight(); }} style={ddItem()}>
                  <span>{rightOpen ? 'Hide Workbench' : 'Show Workbench'}</span>
                </button>
                {onToggleZen && (
                  <button type="button" onClick={() => { setBoardMenu(null); onToggleZen(); }} style={ddItem()}>
                    <span>Zen Mode: {zenActive ? 'On' : 'Off'}</span>
                  </button>
                )}
                {onToggleProjector && (
                  <button type="button" onClick={() => { setBoardMenu(null); onToggleProjector(); }} style={ddItem()}>
                    <span>Projector Mode: {projectorMode ? 'On' : 'Off'}</span>
                  </button>
                )}
                {onResetPanels && (
                  <button type="button" onClick={() => { setBoardMenu(null); onResetPanels(); }} style={ddItem()}>
                    <span>Restore Default Panels</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Simulate Menu */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              role="menuitem"
              aria-expanded={boardMenu === 'simulate'}
              onClick={() => { setFileMenuOpen(false); setBoardMenu((m) => (m === 'simulate' ? null : 'simulate')); }}
              style={menuBtnStyle(boardMenu === 'simulate')}
            >
              Simulate
            </button>
            {boardMenu === 'simulate' && (
              <div style={ddBox}>
                <button type="button" onClick={() => { setBoardMenu(null); onToggleRun(); }} style={ddItem()}>
                  <span>{runningUi ? 'Pause Simulation' : 'Run Simulation'}</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); sketchRunning ? onStopSketch() : onRunSketch(); }} style={ddItem()}>
                  <span>{sketchRunning ? 'Stop Sketch' : 'Run Sketch'}</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); onStep(); }} style={ddItem()}>
                  <span>Step Tick</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); onResetTimer(); }} style={ddItem()}>
                  <span>Reset Timer</span>
                </button>
                <button type="button" onClick={() => { setBoardMenu(null); onRunErc(); }} style={ddItem()}>
                  <span>Run ERC / DRC</span>
                </button>
              </div>
            )}
          </div>
          {/* Export & Share Menu — keeps File concise and cleanly groups exports/firmware/share */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              role="menuitem"
              data-testid="studio-export-nav"
              aria-expanded={boardMenu === 'export'}
              disabled={!!busyAction}
              title={busyAction ? busyAction + ' in progress…' : 'Export, share and build tools'}
              onClick={() => { if (busyAction) return; setFileMenuOpen(false); setBoardMenu((m) => (m === 'export' ? null : 'export')); }}
              style={menuBtnStyle(boardMenu === 'export')}
            >
              Export
            </button>
            {boardMenu === 'export' && (
              <div style={{ ...ddBox, minWidth: 236 }}>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: '#6b7280', padding: '4px 10px 2px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Circuit &amp; EDA</div>
                <button type="button" onClick={() => { setBoardMenu(null); onExportSvg(); }} style={ddItem()}><span>SVG Snapshot</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onExportSpice(); }} style={ddItem()}><span>SPICE Netlist (.cir)</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onExportBom(); }} style={ddItem()}><span>Bill of Materials (.csv)</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onRunErc(); }} style={ddItem()}><span>Run ERC / DRC Check</span></button>
                <div style={{ height: 1, background: '#ececec', margin: '4px 6px' }} />
                <div style={{ fontSize: 10.5, fontWeight: 600, color: '#6b7280', padding: '3px 10px 2px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Firmware &amp; Build</div>
                <button type="button" onClick={() => { setBoardMenu(null); onExportPlatformIo(); }} style={ddItem()}><span>PlatformIO Project (.zip)</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onExportArduinoIde(); }} style={ddItem()}><span>Arduino IDE Sketch (.zip)</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onExportCMake(); }} style={ddItem()}><span>CMakeLists.txt</span></button>
                <div style={{ height: 1, background: '#ececec', margin: '4px 6px' }} />
                <div style={{ fontSize: 10.5, fontWeight: 600, color: '#6b7280', padding: '3px 10px 2px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Share &amp; Reports</div>
                <button type="button" onClick={() => { setBoardMenu(null); onCopyShareLink(); }} style={ddItem()}><span>Copy Share Link</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onCopyShareCode(); }} style={ddItem()}><span>Copy Share Code</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onCopyEmbed(); }} style={ddItem()}><span>Copy Embed Markdown</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onExportStandaloneHtml(); }} style={ddItem()}><span>Standalone HTML</span></button>
                <button type="button" onClick={() => { setBoardMenu(null); onExportDiagnostics(); }} style={ddItem()}><span>Diagnostic Bundle (.json)</span></button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Global Git VCS + Workbench Toggle (identical layout across Board, Schematic, and PCB) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {onOpenGit && (
            <button
              type="button"
              data-testid="global-git-btn"
              aria-label={`Global Git Version Control (${gitBranch})`}
              title={`Git branch: ${gitBranch}${gitDirtyCount ? ` (${gitDirtyCount} uncommitted)` : ' (synced)'}`}
              onClick={onOpenGit}
              style={{
                height: 24,
                padding: '0 8px',
                border: gitDirtyCount > 0 ? '1px solid #fcd34d' : '1px solid #d4d7dc',
                borderRadius: 4,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                background: gitDirtyCount > 0 ? '#fffbeb' : '#f8fafc',
                color: '#1f2329',
                fontSize: 11.5,
                fontWeight: 500,
                whiteSpace: 'nowrap'
              }}
            >
              <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="#2563eb" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="6" cy="5" r="2.2" />
                <circle cx="6" cy="15" r="2.2" />
                <circle cx="14.5" cy="8.5" r="2.2" />
                <path d="M6 7.2v5.6M6 7.5c0 2.5 2 3.5 6.3 1.5" />
              </svg>
              <span style={{ fontFamily: 'monospace', maxWidth: 96, overflow: 'hidden', textOverflow: 'ellipsis' }}>{gitBranch}</span>
              {gitDirtyCount > 0 && (
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#b45309', fontVariantNumeric: 'tabular-nums' }}>
                  {gitDirtyCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            data-testid="studio-workbench-toggle"
            aria-pressed={rightOpen}
            aria-label="Workbench panel"
            title="Toggle Workbench Panel"
            onClick={onToggleRight}
            style={tbBtn(rightOpen)}
          >
            <Icon name="panelRight" size={13} />
            <span>Workbench</span>
          </button>
        </div>
      </div>

      {/* Row 2: Balanced 3-Zone Board Toolbar (Left: Parts + Preset | Center: Run + Tools + History | Right: Zen) */}
      <div
        role="toolbar"
        aria-label="Studio toolbar"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
          alignItems: 'center',
          gap: 6,
          height: 32,
          padding: '0 10px',
          overflowX: 'auto'
        }}
      >
        {/* Left Zone: Top-Left Parts Toggle + Starter Circuit Picker */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, minWidth: 0, justifySelf: 'start', maxWidth: '100%', overflow: 'hidden' }}>
          <button
            type="button"
            data-testid="studio-parts-toggle"
            aria-pressed={partsOpen}
            aria-label="Parts and project sidebar"
            title="Toggle Parts & Project Sidebar"
            onClick={onToggleParts}
            style={tbBtn(partsOpen)}
          >
            <Icon name="panelLeft" size={13} />
            <span>Parts</span>
          </button>
          {sep}
          <select
            id="preset-sel"
            aria-label="Starter circuit"
            title={activePreset ? 'Starter circuit: ' + activePreset.title : 'Starter circuit'}
            value={activePreset?.id || ''}
            onChange={onSelectPreset}
            style={{
              height: 24,
              width: 'clamp(96px, 11vw, 148px)',
              minWidth: 80,
              padding: '0 6px',
              fontSize: 11.5,
              fontWeight: 500,
              borderRadius: 4,
              border: '1px solid #d4d7dc',
              background: '#ffffff',
              color: '#1f2329',
              flexShrink: 1
            }}
          >
            {presets.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <button
            type="button"
            title="Reset circuit (⌘Z undoes)"
            aria-label="Reset circuit"
            onClick={onResetCircuit}
            style={{ ...tbBtn(), padding: '0 5px' }}
          >
            <Icon name="reset" size={13} />
          </button>
        </div>

        {/* Center Zone: Run, Sketch, Step, Clock, Select/Pan/Holes, Undo/Redo */}
        <div
          data-testid="board-center-controls"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 3, justifySelf: 'center', flexShrink: 0 }}
        >
          <div role="group" aria-label="Simulation controls" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
            <button
              type="button"
              aria-pressed={runningUi}
              title={runningUi ? 'Pause simulation' : 'Run simulation'}
              onClick={onToggleRun}
              style={{
                height: 24,
                padding: '0 9px',
                borderRadius: 4,
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                fontSize: 11.5,
                fontWeight: 600,
                background: runningUi ? '#fef3c7' : '#22c55e',
                color: runningUi ? '#b45309' : '#052e16'
              }}
            >
              <Icon name={runningUi ? 'pause' : 'play'} size={11} />
              <span>{runningUi ? 'Pause' : 'Run'}</span>
            </button>
            {bpPausedUi ? (
              <button
                type="button"
                onClick={onResumeBp}
                aria-label="Resume from breakpoint"
                title="Resume from breakpoint"
                style={{ ...tbBtn(), background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontWeight: 600 }}
              >
                <Icon name="play" size={11} /><span>Resume</span>
              </button>
            ) : sketchRunning ? (
              <button
                type="button"
                onClick={onStopSketch}
                aria-label="Stop sketch"
                title="Stop sketch"
                style={{ ...tbBtn(), background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', fontWeight: 600 }}
              >
                <Icon name="stop" size={11} /><span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!!busyAction}
                onClick={onRunSketch}
                aria-label="Check code and run sketch"
                title={busyAction ? busyAction + ' in progress…' : 'Check code, then run sketch'}
                style={{ ...tbBtn(false, !!busyAction), background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', fontWeight: 600 }}
              >
                <Icon name="play" size={11} /><span>Sketch</span>
              </button>
            )}
            <button type="button" title="Advance one simulation tick" aria-label="Step simulation" onClick={onStep} style={tbBtn()}>
              <Icon name="step" size={13} /><span>Step</span>
            </button>
            <button
              type="button"
              title="Cycle simulation speed (0.5× / 1× / 2×)"
              aria-label={'Simulation speed ' + simSpeed + '× — activate to cycle 0.5×, 1×, 2×'}
              onClick={onCycleSpeed}
              style={{ ...tbBtn(), fontFamily: 'monospace', minWidth: 30, padding: '0 5px', color: '#4b5563' }}
            >
              {simSpeed}×
            </button>
            <span
              className={'stb-clock' + (runningUi ? ' live' : '')}
              title={runningUi ? 'Simulation running' : 'Simulation paused'}
              style={{
                height: 22,
                background: runningUi ? '#f0fdf4' : '#f3f4f6',
                borderColor: runningUi ? '#86efac' : '#d4d7dc',
                color: runningUi ? '#15803d' : '#4b5563'
              }}
            >
              <i className="stb-dot" aria-hidden="true" />
              <span ref={clockRef}>{(simMs / 1000).toFixed(1)} s</span>
              <span className="clock-short" ref={clockShortRef}>SHORT</span>
            </span>
            <button type="button" title="Reset timer" aria-label="Reset timer" onClick={onResetTimer} style={{ ...tbBtn(), padding: '0 5px' }}>
              <Icon name="reset" size={12} />
            </button>
          </div>

          {sep}

          {/* Canvas Tools */}
          <div
            role="group"
            aria-label="Canvas tool"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              height: 24,
              background: '#f1f3f5',
              border: '1px solid #d4d7dc',
              borderRadius: 5,
              padding: 1,
              gap: 1,
              flexShrink: 0
            }}
          >
            <button
              type="button"
              aria-pressed={toolMode === 'select'}
              aria-label="Select and wire tool (V)"
              title="Select & wire (V) — drag empty canvas to pan · Shift+drag to multi-select"
              onClick={() => switchTool('select')}
              style={{
                height: 20, padding: '0 7px', border: 'none', borderRadius: 4, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: toolMode === 'select' ? 600 : 500,
                background: toolMode === 'select' ? '#ffffff' : 'transparent',
                color: toolMode === 'select' ? '#1d4ed8' : '#4b5563',
                boxShadow: toolMode === 'select' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
              }}
            >
              <Icon name="pointer" size={12} /><span>Select</span>
            </button>
            <button
              type="button"
              aria-pressed={toolMode === 'pan'}
              aria-label="Pan camera tool (H)"
              title="Hand / Pan camera (H or Space-drag)"
              onClick={() => switchTool('pan')}
              style={{
                height: 20, padding: '0 7px', border: 'none', borderRadius: 4, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: toolMode === 'pan' ? 600 : 500,
                background: toolMode === 'pan' ? '#ffffff' : 'transparent',
                color: toolMode === 'pan' ? '#1d4ed8' : '#4b5563',
                boxShadow: toolMode === 'pan' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
              }}
            >
              <Icon name="hand" size={12} /><span>Pan</span>
            </button>
            <button
              type="button"
              aria-pressed={toolMode === 'hole'}
              aria-label="Breadboard hole wiring tool (B)"
              title="Breadboard hole wiring (B) — click holes to wire jumpers"
              onClick={() => switchTool(toolMode === 'hole' ? 'select' : 'hole')}
              style={{
                height: 20, padding: '0 7px', border: 'none', borderRadius: 4, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: toolMode === 'hole' ? 600 : 500,
                background: toolMode === 'hole' ? '#ffffff' : 'transparent',
                color: toolMode === 'hole' ? '#1d4ed8' : '#4b5563',
                boxShadow: toolMode === 'hole' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
              }}
            >
              <Icon name="holes" size={12} /><span>Holes</span>
            </button>
          </div>

          {sep}

          {/* History */}
          <div role="group" aria-label="History" style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
            <button type="button" disabled={!canUndo} title={`Undo: ${undoLabel || 'last edit'} (${undoKeys})`} aria-label={`Undo${undoLabel ? ' ' + undoLabel : ' last edit'}, shortcut ${undoKeys}`} onClick={onUndo} style={{ ...tbBtn(false, !canUndo), padding: '0 5px' }}>
              <Icon name="undo" size={13} />
            </button>
            <button type="button" disabled={!canRedo} title={`Redo: ${redoLabel || 'last undone edit'} (${redoKeys})`} aria-label={`Redo${redoLabel ? ' ' + redoLabel : ' last undone edit'}, shortcut ${redoKeys}`} onClick={onRedo} style={{ ...tbBtn(false, !canRedo), padding: '0 5px' }}>
              <Icon name="redo" size={13} />
            </button>
          </div>
        </div>

        {/* Right Zone: Zen Mode + busy status */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifySelf: 'end', flexShrink: 0 }}>
          {busyAction && (
            <span role="status" aria-live="polite" aria-busy="true" data-testid="studio-busy" title={busyAction}
              style={{ fontSize: 11, color: '#6b7280', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {busyAction}…
            </span>
          )}
          {onToggleZen && (
            <button
              type="button"
              title="Zen mode (hide side panels)"
              aria-pressed={zenActive}
              aria-label="Zen mode"
              onClick={onToggleZen}
              style={{ ...tbBtn(Boolean(zenActive)), padding: '0 6px' }}
            >
              <Icon name="maximize" size={12} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

interface TutorBannerProps {
  tc: { title: string; blurb: string; steps?: string[] };
  tutorStep: number;
  stepDone: boolean;
  quizHref: string;
  onPrev: () => void;
  onRun: () => void;
  onNext: () => void;
}

export function TutorBanner({ tc, tutorStep, stepDone, quizHref, onPrev, onRun, onNext }: TutorBannerProps) {
  const steps = tc.steps && tc.steps.length ? tc.steps : [tc.blurb];
  const curStep = Math.min(tutorStep, steps.length - 1);
  return (
    <div className="wire-hint" role="status" style={{ background: 'rgba(191,90,242,.13)', color: 'var(--purple)', borderBottomColor: 'rgba(191,90,242,.35)' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <Icon name="learn" size={15} /> <b>{tc.title}</b> — step {curStep + 1}/{steps.length}{stepDone && <Icon name="check" size={13} />}: {steps[curStep]}
      </span>
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
        <button className="btn btn-sm" disabled={tutorStep === 0} onClick={onPrev}><Icon name="arrowLeft" size={13} /> Prev</button>
        <button className="btn btn-sm btn-green" onClick={onRun}><Icon name="play" size={12} /> Run</button>
        {tutorStep < steps.length - 1
          ? <button className="btn btn-sm btn-primary" onClick={onNext}>Next <Icon name="arrowRight" size={13} /></button>
          : <a className="btn btn-sm btn-primary" href={quizHref}>Take Quiz</a>}
      </span>
    </div>
  );
}
