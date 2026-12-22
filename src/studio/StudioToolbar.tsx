// SPDX-License-Identifier: MIT
/* Clean-slate unified persistent top chrome for Schemarick Studio.
 * Stays mounted across Board, Schematic, PCB, and Split-View modes with dark/light
 * CSS token styling, persistent simulation transport, unified Undo/Redo, and Split-View controls.
 */
import { useEffect, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { BrandLogo, Icon } from '../icons.tsx';
import { detectPlatform, formatShortcut } from './a11y-shortcuts.ts';
import type { StudioSplitMode, StudioViewMode } from './StudioSplitStage.tsx';

interface StudioAppChrome {
  onGoHome: () => void;
  sidebarOpen: boolean;
  onToggleAppSidebar: () => void;
  onOpenSearch: () => void;
  theme: string;
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  isMac: boolean;
}

interface StudioPresetSummary {
  id: string;
  title: string;
}

interface StudioToolbarProps {
  appChrome?: StudioAppChrome | null;
  partsOpen: boolean;
  onToggleParts: () => void;
  presetId: string | null;
  presets: StudioPresetSummary[];
  onSelectPreset: (e: { target: { value: string } }) => void;
  onResetCircuit: () => void;
  viewMode: StudioViewMode;
  setViewMode: (m: StudioViewMode) => void;
  splitMode?: StudioSplitMode;
  onChangeSplitMode?: (next: StudioSplitMode) => void;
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
  undoLabel?: string | null;
  redoLabel?: string | null;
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
  onResetPanels?: () => void;
  zenActive?: boolean;
  onToggleZen?: () => void;
  projectorMode?: boolean;
  onToggleProjector?: () => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  onOpenGit?: () => void;
}

type StudioTopMenuKey = 'edit' | 'view' | 'verify' | 'export' | 'split' | null;

const SPLIT_OPTIONS: ReadonlyArray<{ id: StudioSplitMode; label: string }> = [
  { id: 'off', label: 'Single View (Off)' },
  { id: 'board-pcb', label: 'Board + Live PCB' },
  { id: 'board-schematic', label: 'Board + Schematic' },
  { id: 'schematic-pcb', label: 'Schematic + Live PCB' },
  { id: 'pcb-3d', label: '2D PCB + 3D Orbit' }
];

export function StudioToolbar({
  appChrome = null,
  partsOpen,
  onToggleParts,
  presetId,
  presets,
  onSelectPreset,
  onResetCircuit,
  viewMode,
  setViewMode,
  splitMode = 'off',
  onChangeSplitMode,
  onExportSpice,
  onRunErc,
  runningUi,
  simMs,
  onToggleRun,
  bpPausedUi,
  sketchRunning,
  onResumeBp,
  onStopSketch,
  onRunSketch,
  onStep,
  simSpeed,
  onCycleSpeed,
  clockRef,
  clockShortRef,
  onResetTimer,
  toolMode,
  switchTool,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  undoLabel = null,
  redoLabel = null,
  busyAction = null,
  fileMenuOpen,
  setFileMenuOpen,
  onNewBlank,
  onExportJson,
  onImportJson,
  onExportSvg,
  onCopyShareLink,
  onCopyShareCode,
  onCopyEmbed,
  onSaveLayout,
  onRestoreLayout,
  layoutSaved,
  onOpenProjects,
  onExportBom,
  onExportPlatformIo,
  onExportArduinoIde,
  onExportCMake,
  onExportStandaloneHtml,
  onExportDiagnostics,
  onClearWires,
  rightOpen,
  onToggleRight,
  onResetPanels,
  zenActive,
  onToggleZen,
  projectorMode,
  onToggleProjector,
  gitBranch = 'main',
  gitDirtyCount = 0,
  onOpenGit
}: StudioToolbarProps) {
  const navRef = useRef<HTMLElement>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const fileBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const platform = detectPlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const undoKeys = formatShortcut('Mod+Z', platform);
  const redoKeys = formatShortcut('Mod+Shift+Z', platform);
  const [activeMenu, setActiveMenu] = useState<StudioTopMenuKey>(null);

  useEffect(() => {
    if (!fileMenuOpen && !activeMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
        setActiveMenu(null);
      } else if (fileMenuOpen && menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFileMenuOpen(false);
        setActiveMenu(null);
        fileBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [fileMenuOpen, activeMenu, setFileMenuOpen]);

  const onMenuKeyDown = (e: { key: string; preventDefault: () => void }) => {
    const items = menuRef.current
      ? Array.from(menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'))
      : [];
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

  const toggleNamedMenu = (key: Exclude<StudioTopMenuKey, null>) => {
    setFileMenuOpen(false);
    setActiveMenu((prev) => (prev === key ? null : key));
  };

  const hasBoardCanvas = viewMode === 'breadboard' || splitMode === 'board-pcb' || splitMode === 'board-schematic';

  return (
    <header ref={navRef} className="sw-header" role={appChrome ? 'banner' : undefined}>
      {/* Unified Single-Row Studio & App Workspace Header */}
      <div className="sw-topbar-row" role="toolbar" aria-label="Studio Workspace Header">
        {/* Left Zone: Brand + Site Nav + Tri-View Mode Tabs + Split-View + Menus */}
        <div className="sw-cluster">
          {appChrome && (
            <>
              <button
                type="button"
                className="sw-btn sw-brand-btn"
                aria-label="Schemarick home"
                title="Schemarick — go home"
                onClick={appChrome.onGoHome}
              >
                <BrandLogo size={20} />
              </button>
              <button
                type="button"
                className={`sw-btn${appChrome.sidebarOpen ? ' active' : ''}`}
                aria-label="Toggle site navigation"
                title="Site navigation (Catalog, Learn, Projects, Tools)"
                aria-expanded={appChrome.sidebarOpen}
                onClick={appChrome.onToggleAppSidebar}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M2.5 4.2h11M2.5 8h11M2.5 11.8h11" />
                </svg>
              </button>
              <span className="sw-sep" aria-hidden="true" />
            </>
          )}

          <button
            type="button"
            className={`sw-btn${partsOpen ? ' active' : ''}`}
            aria-pressed={partsOpen}
            aria-label={partsOpen ? 'Hide left sidebar' : 'Show left sidebar'}
            title={partsOpen ? 'Hide left sidebar' : 'Show left sidebar'}
            onClick={onToggleParts}
          >
            <Icon name="sidebar" size={14} />
          </button>

          <div
            role="tablist"
            aria-label="Workspace view mode"
            data-testid="studio-mode-switcher"
            className="sw-mode-switcher"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'breadboard'}
              title="Switch to Board (Build) view"
              className={`sw-mode-tab${viewMode === 'breadboard' ? ' active' : ''}`}
              onClick={() => setViewMode('breadboard')}
            >
              <span>Board</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'schematic'}
              title="Switch to Schematic view"
              className={`sw-mode-tab${viewMode === 'schematic' ? ' active' : ''}`}
              onClick={() => setViewMode('schematic')}
            >
              <span>Schematic</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'pcb'}
              title="Switch to PCB view"
              className={`sw-mode-tab${viewMode === 'pcb' ? ' active' : ''}`}
              onClick={() => setViewMode('pcb')}
            >
              <span>PCB</span>
            </button>
          </div>

          {/* Side-by-Side Split View Menu */}
          {onChangeSplitMode && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={`sw-btn${splitMode !== 'off' ? ' active' : ' subtle'}`}
                aria-haspopup="menu"
                aria-expanded={activeMenu === 'split'}
                title="Split View — view and edit two synchronized canvases side-by-side"
                onClick={() => toggleNamedMenu('split')}
              >
                <Icon name="grid" size={13} />
                <span>{splitMode === 'off' ? 'Split' : SPLIT_OPTIONS.find((s) => s.id === splitMode)?.label ?? 'Split'}</span>
              </button>
              {activeMenu === 'split' && (
                <div className="sw-dropdown" role="menu" aria-label="Split View Layout">
                  <div className="sw-dd-sec">Live Side-by-Side Sync</div>
                  {SPLIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitem"
                      className="sw-dd-item"
                      onClick={() => {
                        setActiveMenu(null);
                        onChangeSplitMode(opt.id);
                      }}
                    >
                      <span>
                        <span className="mac-menu-check" aria-hidden="true">{splitMode === opt.id ? '✓' : ''}</span>
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <span className="sw-sep" aria-hidden="true" />

          {/* File Menu */}
          <div ref={menuWrapRef} style={{ position: 'relative' }}>
            <button
              ref={fileBtnRef}
              type="button"
              className={`sw-btn${fileMenuOpen ? ' active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={fileMenuOpen}
              onMouseEnter={() => { if (activeMenu) { setActiveMenu(null); setFileMenuOpen(true); } }}
              onClick={() => { setActiveMenu(null); setFileMenuOpen((v) => !v); }}
              onKeyDown={(e: { key: string; preventDefault: () => void }) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveMenu(null);
                  setFileMenuOpen(true);
                  requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus());
                }
              }}
            >
              <span>File</span>
            </button>
            {fileMenuOpen && (
              <div ref={menuRef} className="sw-dropdown" role="menu" aria-label="File menu" onKeyDown={onMenuKeyDown}>
                <div className="sw-dd-sec">Project</div>
                <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setFileMenuOpen(false); onNewBlank(); }}>
                  <span>New Blank Project</span><span className="sw-dd-hint">⌘N</span>
                </button>
                <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setFileMenuOpen(false); onOpenProjects(); }}>
                  <span>Saved Projects…</span><span className="sw-dd-hint">⌘O</span>
                </button>
                <div className="sw-dd-div" />
                <div className="sw-dd-sec">Circuit Data</div>
                <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setFileMenuOpen(false); onImportJson(); }}>
                  <span>Import Circuit JSON…</span>
                </button>
                <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setFileMenuOpen(false); onExportJson(); }}>
                  <span>Export Circuit JSON</span>
                </button>
                <div className="sw-dd-div" />
                <div className="sw-dd-sec">Share</div>
                <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setFileMenuOpen(false); onCopyShareLink(); }}>
                  <span>Copy Shareable Link</span>
                </button>
                <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setFileMenuOpen(false); onCopyShareCode(); }}>
                  <span>Copy Share Code</span>
                </button>
                <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setFileMenuOpen(false); onCopyEmbed(); }}>
                  <span>Copy Markdown Embed</span>
                </button>
              </div>
            )}
          </div>

          {/* Edit / View / Export Menus */}
          {([
            { id: 'edit' as const, label: 'Edit' },
            { id: 'view' as const, label: 'View' },
            { id: 'export' as const, label: 'Export' }
          ]).map((menu) => (
            <div key={menu.id} style={{ position: 'relative' }}>
              <button
                type="button"
                className={`sw-btn${activeMenu === menu.id ? ' active' : ''}`}
                aria-haspopup="menu"
                aria-expanded={activeMenu === menu.id}
                onMouseEnter={() => {
                  if (fileMenuOpen || (activeMenu && activeMenu !== menu.id)) {
                    setFileMenuOpen(false);
                    setActiveMenu(menu.id);
                  }
                }}
                onClick={() => toggleNamedMenu(menu.id)}
              >
                <span>{menu.label}</span>
              </button>
              {activeMenu === menu.id && menu.id === 'edit' && (
                <div className="sw-dropdown" role="menu" aria-label="Edit menu">
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!canUndo} onClick={() => { setActiveMenu(null); onUndo(); }}>
                    <span>Undo {undoLabel || ''}</span><span className="sw-dd-hint">{undoKeys}</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!canRedo} onClick={() => { setActiveMenu(null); onRedo(); }}>
                    <span>Redo {redoLabel || ''}</span><span className="sw-dd-hint">{redoKeys}</span>
                  </button>
                  <div className="sw-dd-div" />
                  <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onResetCircuit(); }}>
                    <span>Reset Active Preset</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item danger" onClick={() => { setActiveMenu(null); onClearWires(); }}>
                    <span>Clear All Wires</span>
                  </button>
                </div>
              )}
              {activeMenu === menu.id && menu.id === 'view' && (
                <div className="sw-dropdown" role="menu" aria-label="View menu">
                  <div className="sw-dd-sec">Sidebars</div>
                  <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onToggleParts(); }}>
                    <span><span className="mac-menu-check" aria-hidden="true">{partsOpen ? '✓' : ''}</span>{partsOpen ? 'Hide' : 'Show'} Left Sidebar</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onToggleRight(); }}>
                    <span><span className="mac-menu-check" aria-hidden="true">{rightOpen ? '✓' : ''}</span>{rightOpen ? 'Hide' : 'Show'} Right Sidebar</span>
                  </button>
                  <div className="sw-dd-div" />
                  <div className="sw-dd-sec">Workspace Layout</div>
                  <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onSaveLayout(); }}>
                    <span><span className="mac-menu-check" aria-hidden="true" />Save Workspace Layout</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!layoutSaved} onClick={() => { setActiveMenu(null); onRestoreLayout(); }}>
                    <span><span className="mac-menu-check" aria-hidden="true" />Restore Saved Layout</span>
                  </button>
                  {onResetPanels && (
                    <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onResetPanels(); }}>
                      <span><span className="mac-menu-check" aria-hidden="true" />Restore Default Panels</span>
                    </button>
                  )}
                  {onToggleProjector && (
                    <>
                      <div className="sw-dd-div" />
                      <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onToggleProjector(); }}>
                        <span><span className="mac-menu-check" aria-hidden="true">{projectorMode ? '✓' : ''}</span>{projectorMode ? 'Exit' : 'Enter'} Presenter Laser Mode</span>
                      </button>
                    </>
                  )}
                </div>
              )}
              {activeMenu === menu.id && menu.id === 'export' && (
                <div className="sw-dropdown" role="menu" aria-label="Export menu">
                  <div className="sw-dd-sec">EDA &amp; Documentation</div>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setActiveMenu(null); onExportBom(); }}>
                    <span>Bill of Materials (BOM CSV)</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onExportSvg(); }}>
                    <span>Board Vector SVG</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" onClick={() => { setActiveMenu(null); onExportSpice(); }}>
                    <span>SPICE Netlist (.cir)</span>
                  </button>
                  <div className="sw-dd-div" />
                  <div className="sw-dd-sec">Firmware &amp; Bundles</div>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setActiveMenu(null); onExportPlatformIo(); }}>
                    <span>PlatformIO Project (.zip)</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setActiveMenu(null); onExportArduinoIde(); }}>
                    <span>Arduino IDE Sketch (.zip)</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setActiveMenu(null); onExportCMake(); }}>
                    <span>CMake Firmware (.zip)</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setActiveMenu(null); onExportStandaloneHtml(); }}>
                    <span>Standalone HTML Bundle</span>
                  </button>
                  <button type="button" role="menuitem" className="sw-dd-item" disabled={!!busyAction} onClick={() => { setActiveMenu(null); onExportDiagnostics(); }}>
                    <span>Diagnostics Bundle</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Center Zone: Preset Selector + Always-Available Live Simulation Transport */}
        <div className="sw-cluster">
          <select
            className="sw-select"
            aria-label="Select starter circuit preset"
            title="Load a runnable starter circuit or PCB reference preset"
            value={presetId || presets[0]?.id || ''}
            onChange={onSelectPreset}
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          <button
            type="button"
            className="sw-btn"
            aria-label="Reset active preset"
            title="Reset active preset"
            onClick={onResetCircuit}
          >
            <Icon name="reset" size={13} />
          </button>

          <span className="sw-sep" aria-hidden="true" />

          {/* Simulation Transport */}
          <button
            type="button"
            className={`sw-btn ${runningUi ? 'pause' : 'run'}`}
            aria-pressed={runningUi}
            title={runningUi ? 'Pause simulation' : 'Run simulation'}
            onClick={onToggleRun}
          >
            <Icon name={runningUi ? 'pause' : 'play'} size={12} />
            <span>{runningUi ? 'Pause' : 'Run'}</span>
          </button>

          {bpPausedUi ? (
            <button type="button" className="sw-btn subtle" onClick={onResumeBp} aria-label="Resume from breakpoint" title="Resume from breakpoint">
              <Icon name="play" size={11} /><span>Resume</span>
            </button>
          ) : sketchRunning ? (
            <button type="button" className="sw-btn danger" onClick={onStopSketch} aria-label="Stop sketch" title="Stop sketch">
              <Icon name="stop" size={11} /><span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              className="sw-btn subtle"
              disabled={!!busyAction}
              onClick={onRunSketch}
              aria-label="Check code and run sketch"
              title={busyAction ? busyAction + ' in progress…' : 'Check code, then run sketch'}
            >
              <Icon name="code" size={12} /><span>Build</span>
            </button>
          )}

          <button type="button" className="sw-btn" title="Advance one simulation tick" aria-label="Step simulation" onClick={onStep}>
            <Icon name="step" size={13} />
          </button>

          <button
            type="button"
            className="sw-btn"
            style={{ fontFamily: 'var(--mono)', minWidth: 34 }}
            title="Cycle simulation speed (0.5× / 1× / 2×)"
            aria-label={'Simulation speed ' + simSpeed + '× — activate to cycle 0.5×, 1×, 2×'}
            onClick={onCycleSpeed}
          >
            {simSpeed}×
          </button>

          <span className={'stb-clock' + (runningUi ? ' live' : '')} title={runningUi ? 'Simulation running' : 'Simulation paused'}>
            <i className="stb-dot" aria-hidden="true" />
            <span ref={clockRef}>{(simMs / 1000).toFixed(1)} s</span>
            <span className="clock-short" ref={clockShortRef}>SHORT</span>
          </span>

          <button type="button" className="sw-btn" title="Reset simulation clock" aria-label="Reset simulation clock" onClick={onResetTimer}>
            <Icon name="target" size={13} />
          </button>
        </div>

        {/* Right Zone: Tools, Unified Undo/Redo, ERC, Git & Right Dock */}
        <div className="sw-cluster">
          {(viewMode === 'breadboard' || splitMode === 'board-pcb' || splitMode === 'board-schematic') && (
            <>
              <div role="group" aria-label="Board tools" className="sw-mode-switcher">
                <button
                  type="button"
                  aria-pressed={toolMode === 'select'}
                  aria-label="Select and wire tool (V)"
                  title="Select & wire (V)"
                  className={`sw-mode-tab${toolMode === 'select' ? ' active' : ''}`}
                  onClick={() => switchTool('select')}
                >
                  <Icon name="pointer" size={12} />
                </button>
                <button
                  type="button"
                  aria-pressed={toolMode === 'pan'}
                  aria-label="Pan camera tool (H)"
                  title="Hand / Pan camera (H)"
                  className={`sw-mode-tab${toolMode === 'pan' ? ' active' : ''}`}
                  onClick={() => switchTool('pan')}
                >
                  <Icon name="hand" size={12} />
                </button>
                <button
                  type="button"
                  aria-pressed={toolMode === 'hole'}
                  aria-label="Breadboard hole wiring tool (B)"
                  title="Breadboard hole wiring (B)"
                  className={`sw-mode-tab${toolMode === 'hole' ? ' active' : ''}`}
                  onClick={() => switchTool(toolMode === 'hole' ? 'select' : 'hole')}
                >
                  <Icon name="holes" size={12} />
                </button>
              </div>
              <span className="sw-sep" aria-hidden="true" />
            </>
          )}

          {viewMode === 'breadboard' && (
            <>
              <button
                type="button"
                className="sw-btn"
                disabled={!canUndo}
                title={`Undo: ${undoLabel || 'last edit'} (${undoKeys})`}
                aria-label={`Undo${undoLabel ? ' ' + undoLabel : ' last edit'}, shortcut ${undoKeys}`}
                onClick={onUndo}
              >
                <Icon name="undo" size={14} />
              </button>
              <button
                type="button"
                className="sw-btn"
                disabled={!canRedo}
                title={`Redo: ${redoLabel || 'last undone edit'} (${redoKeys})`}
                aria-label={`Redo${redoLabel ? ' ' + redoLabel : ' last undone edit'}, shortcut ${redoKeys}`}
                onClick={onRedo}
              >
                <Icon name="redo" size={14} />
              </button>

              <button type="button" className="sw-btn subtle" title="Run Electrical Rules Check (ERC)" onClick={onRunErc}>
                <span>ERC</span>
              </button>
            </>
          )}

          {onOpenGit && (
            <button type="button" className="sw-btn subtle" title={`Git VCS (${gitBranch})`} onClick={onOpenGit}>
              <span>⎇ {gitBranch}</span>
              {gitDirtyCount > 0 && <span style={{ color: 'var(--orange)', fontWeight: 700 }}>●{gitDirtyCount}</span>}
            </button>
          )}

          {busyAction && (
            <span
              role="status"
              aria-live="polite"
              aria-busy="true"
              data-testid="studio-busy"
              title={busyAction}
              style={{ fontSize: 11, color: 'var(--accent-bright)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {busyAction}…
            </span>
          )}

          {onToggleZen && (
            <button
              type="button"
              className={`sw-btn${zenActive ? ' active' : ''}`}
              title="Zen mode (hide side panels)"
              aria-pressed={zenActive}
              aria-label="Zen mode"
              onClick={onToggleZen}
            >
              <Icon name="maximize" size={13} />
            </button>
          )}

          <button
            type="button"
            className={`sw-btn${rightOpen ? ' active' : ''}`}
            aria-pressed={rightOpen}
            aria-label={rightOpen ? 'Hide right sidebar' : 'Show right sidebar'}
            title={rightOpen ? 'Hide right sidebar' : 'Show right sidebar'}
            onClick={onToggleRight}
          >
            <Icon name="code" size={14} />
          </button>

          {appChrome && (
            <>
              <span className="sw-sep" aria-hidden="true" />
              <button
                type="button"
                className="sw-btn"
                id="open-palette"
                aria-haspopup="dialog"
                aria-label="Spotlight search components"
                title={`Search parts, pins & circuits (${appChrome.isMac ? '⌘K' : 'Ctrl+K'})`}
                onClick={appChrome.onOpenSearch}
              >
                <Icon name="search" size={14} />
              </button>
              <button
                type="button"
                className="sw-btn"
                aria-label="Toggle light or dark appearance"
                title={`Switch to ${appChrome.theme === 'dark' ? 'light' : 'dark'} mode`}
                onClick={appChrome.onToggleTheme}
              >
                <Icon name={appChrome.theme === 'dark' ? 'sun' : 'moon'} size={14} />
              </button>
              <button
                type="button"
                className="sw-btn"
                aria-label="Maker profile"
                title="Maker profile"
                onClick={appChrome.onOpenProfile}
              >
                <Icon name="user" size={14} />
              </button>
            </>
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
