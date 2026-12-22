// SPDX-License-Identifier: MIT
/* Modernized Theme-Aware Contextual CAD Ribbon & Menu Bar for Schematic and PCB Panes.
 * Uses Schemarick dark/light CSS variables (--bg-window, --surface-1, --text-1, --stroke)
 * and integrates cleanly beneath the persistent StudioToolbar in both Single and Split views.
 */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { detectPlatform, formatShortcut } from './a11y-shortcuts.ts';

export interface PcbTopMenuBarProps {
  viewMode: 'schematic' | 'pcb';
  setViewMode?: (mode: 'breadboard' | 'schematic' | 'pcb') => void;
  embeddedInSplit?: boolean;
  hasSelection?: boolean;
  photoView?: boolean;
  pcb3d?: boolean;
  readOnlyView?: boolean;
  measuring?: boolean;
  traceTool?: 'none' | 'top' | 'bottom';
  schemTheme?: 'dark' | 'paper' | 'blueprint' | 'kicad';
  schemFrame?: boolean;
  electronFlow?: boolean;
  ercLabel?: string;
  ercHasErrors?: boolean;
  leftSidebarOpen?: boolean;
  onToggleLeftSidebar?: () => void;
  rightSidebarOpen?: boolean;
  onToggleRightSidebar?: () => void;
  cursorTool?: 'select' | 'pan' | 'crosshair';
  onChangeCursorTool?: (tool: 'select' | 'pan') => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo: () => void;
  onRedo?: () => void;
  onSelectAll?: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggle2d?: () => void;
  onToggle3d: () => void;
  onToggleMeasure: () => void;
  onToggleTopTrace: () => void;
  onToggleBottomTrace: () => void;
  onToggleDesignManager: () => void;
  onOpenLibrary: () => void;
  onOpenIndustrial: () => void;
  onOpenLayerManager?: () => void;
  onOpenDesignRule?: () => void;
  onOpenFindSimilar?: () => void;
  onOpenCanvasProps?: () => void;
  onOpenShortcuts?: () => void;
  onRotateSelected?: (deg: number) => void;
  onFlipSelected?: () => void;
  onDeleteSelected?: () => void;
  onDuplicateSelected?: () => void;
  onCycleSchemTheme?: () => void;
  onToggleSchemFrame?: () => void;
  onToggleElectronFlow?: () => void;
  onExportSvg?: () => void;
  onExportPng?: () => void;
  onExportSpice?: () => void;
  onExportKicad?: () => void;
  onExportLtspice?: () => void;
  onExportWireCutList?: () => void;
  onExportGerberZip: () => void;
  onExportFabZip?: () => void;
  onExportBoardStl?: () => void;
  onExportBom: () => void;
  onExportCpl: () => void;
  onImportLogo: () => void;
  onResetLayout: () => void;
  onToast?: (msg: string) => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  onOpenGit?: (() => void) | undefined;
}

type MenuKey = 'place' | 'route' | 'design' | 'fab' | null;

function Ico({ children, size = 15 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export default function PcbTopMenuBar(props: PcbTopMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const platform = detectPlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const undoKeys = formatShortcut('Mod+Z', platform);
  const redoKeys = formatShortcut('Mod+Shift+Z', platform);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const isPcb = props.viewMode === 'pcb';
  const ro = Boolean(props.readOnlyView);
  const sel = Boolean(props.hasSelection) && !ro;

  const menus: Array<{ id: Exclude<MenuKey, null>; label: string; items: Array<{ label: string; hint?: string; action: () => void }> }> = isPcb
    ? [
        {
          id: 'place',
          label: 'Place',
          items: [
            { label: 'Component Library…', hint: 'Shift+F', action: props.onOpenLibrary },
            { label: 'Route Top Track (F.Cu)', hint: 'W', action: props.onToggleTopTrace },
            { label: 'Route Bottom Track (B.Cu)', action: props.onToggleBottomTrace },
            { label: 'Silkscreen Logo…', action: props.onImportLogo }
          ]
        },
        {
          id: 'design',
          label: 'Design',
          items: [
            { label: 'Design Manager', action: props.onToggleDesignManager },
            { label: 'Design Rules…', action: () => (props.onOpenDesignRule ? props.onOpenDesignRule() : props.onOpenIndustrial()) },
            { label: 'Layer Manager…', action: () => props.onOpenLayerManager?.() },
            { label: 'Find Similar Objects…', hint: 'Ctrl+F', action: () => props.onOpenFindSimilar?.() },
            { label: 'Canvas Grid & Snap…', action: () => props.onOpenCanvasProps?.() },
            { label: 'Reset PCB Auto-Layout', action: props.onResetLayout }
          ]
        },
        {
          id: 'fab',
          label: 'Fabrication',
          items: [
            { label: 'Generate Gerber & Drill ZIP', action: props.onExportGerberZip },
            ...(props.onExportFabZip ? [{ label: 'Export JLCPCB Fab Bundle ZIP', action: props.onExportFabZip }] : []),
            ...(props.onExportBoardStl ? [{ label: 'Export 3D Board Mesh (.stl)', action: props.onExportBoardStl }] : []),
            { label: 'Export BOM (CSV)', action: props.onExportBom },
            { label: 'Export Pick & Place (CPL)', action: props.onExportCpl },
            { label: 'Export High-DPI PNG', action: () => props.onExportPng?.() },
            { label: 'Industrial Release Gate…', action: props.onOpenIndustrial }
          ]
        }
      ]
    : [
        {
          id: 'place',
          label: 'Schematic',
          items: [
            { label: 'Place Component…', hint: 'Shift+F', action: props.onOpenLibrary },
            { label: 'Cycle Sheet Theme', action: () => props.onCycleSchemTheme?.() },
            { label: 'Toggle Title Frame', action: () => props.onToggleSchemFrame?.() },
            { label: 'Toggle Electron Flow', action: () => props.onToggleElectronFlow?.() },
            { label: 'Reset Symbol Layout', action: props.onResetLayout }
          ]
        },
        {
          id: 'fab',
          label: 'Netlists & Export',
          items: [
            { label: 'Export SPICE (.cir)', action: () => props.onExportSpice?.() },
            { label: 'Export KiCad Netlist (.net)', action: () => props.onExportKicad?.() },
            { label: 'Export LTspice (.asc)', action: () => props.onExportLtspice?.() },
            { label: 'Export Wire Cut List (.csv)', action: () => props.onExportWireCutList?.() },
            { label: 'Export Vector SVG', action: () => props.onExportSvg?.() },
            { label: 'Export High-DPI PNG', action: () => props.onExportPng?.() }
          ]
        }
      ];

  return (
    <div ref={ref} className="sw-ribbon-row" role="toolbar" aria-label={isPcb ? 'PCB CAD Ribbon' : 'Schematic CAD Ribbon'}>
      <div className="sw-cluster">
        {props.onToggleLeftSidebar && (
          <button
            type="button"
            className={`sw-btn${props.leftSidebarOpen ? ' active' : ''}`}
            aria-label={props.leftSidebarOpen ? 'Hide CAD drawer' : 'Show CAD drawer'}
            title={props.leftSidebarOpen ? 'Hide CAD drawer' : 'Show CAD drawer'}
            onClick={props.onToggleLeftSidebar}
          >
            <Ico><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><line x1="7.5" y1="3.5" x2="7.5" y2="16.5" /></Ico>
          </button>
        )}

        {/* Contextual CAD Dropdown Menus */}
        {menus.map((m) => (
          <div key={m.id} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`sw-btn${openMenu === m.id ? ' active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === m.id}
              onClick={() => setOpenMenu((prev) => (prev === m.id ? null : m.id))}
            >
              <span>{m.label}</span>
            </button>
            {openMenu === m.id && (
              <div className="sw-dropdown" role="menu" aria-label={`${m.label} menu`}>
                {m.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    className="sw-dd-item"
                    onClick={() => { setOpenMenu(null); item.action(); }}
                  >
                    <span>{item.label}</span>
                    {item.hint && <span className="sw-dd-hint">{item.hint}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        <span className="sw-sep" aria-hidden="true" />

        {/* Cursor & Pan Tools */}
        <button
          type="button"
          className={`sw-btn${props.cursorTool === 'select' && props.traceTool === 'none' ? ' active' : ''}`}
          aria-label="Select tool (V)"
          title="Select tool (V)"
          onClick={() => props.onChangeCursorTool?.('select')}
        >
          <Ico><path d="M5 3.5L15 9.5L10.2 11L8.5 16L5 3.5Z" /></Ico>
        </button>
        <button
          type="button"
          className={`sw-btn${props.cursorTool === 'pan' ? ' active' : ''}`}
          aria-label="Pan camera tool (H)"
          title="Pan camera tool (H)"
          onClick={() => props.onChangeCursorTool?.('pan')}
        >
          <Ico><path d="M7 10V4.5a1 1 0 0 1 2 0V9m0 0V3.8a1 1 0 0 1 2 0V9m0 0V4.8a1 1 0 0 1 2 0V11m0 0v-2a1 1 0 0 1 2 0v4.2a4.5 4.5 0 0 1-4.5 4.5H9.2a4.5 4.5 0 0 1-3.8-2.1L3.8 13a1 1 0 0 1 1.6-1.2L7 13V10Z" /></Ico>
        </button>

        {/* Zoom Controls */}
        <button type="button" className="sw-btn" aria-label="Zoom in (+)" title="Zoom in (+)" onClick={props.onZoomIn}>
          <Ico><circle cx="9" cy="9" r="5.5" /><line x1="9" y1="6.5" x2="9" y2="11.5" /><line x1="6.5" y1="9" x2="11.5" y2="9" /><line x1="13.2" y1="13.2" x2="16.8" y2="16.8" /></Ico>
        </button>
        <button type="button" className="sw-btn" aria-label="Zoom out (-)" title="Zoom out (-)" onClick={props.onZoomOut}>
          <Ico><circle cx="9" cy="9" r="5.5" /><line x1="6.5" y1="9" x2="11.5" y2="9" /><line x1="13.2" y1="13.2" x2="16.8" y2="16.8" /></Ico>
        </button>
        <button type="button" className="sw-btn" aria-label="Fit board in window (F)" title="Fit board in window (F)" onClick={props.onZoomReset}>
          <Ico><path d="M3.5 7V3.5H7M13 3.5h3.5V7M16.5 13v3.5H13M7 16.5H3.5V13" /></Ico>
        </button>

        <span className="sw-sep" aria-hidden="true" />

        {/* Undo / Redo */}
        <button
          type="button"
          className="sw-btn"
          disabled={!props.canUndo}
          aria-label={`Undo (${undoKeys})`}
          title={`Undo (${undoKeys})`}
          onClick={props.onUndo}
        >
          <Ico><path d="M7 6L3.5 9.5L7 13" /><path d="M4 9.5h8a4 4 0 0 1 0 8h-2" /></Ico>
        </button>
        <button
          type="button"
          className="sw-btn"
          disabled={!props.canRedo}
          aria-label={`Redo (${redoKeys})`}
          title={`Redo (${redoKeys})`}
          onClick={() => props.onRedo?.()}
        >
          <Ico><path d="M13 6l3.5 3.5L13 13" /><path d="M16 9.5H8a4 4 0 0 0 0 8h2" /></Ico>
        </button>

        <span className="sw-sep" aria-hidden="true" />

        {/* Mode-Specific Primary CAD Actions */}
        {isPcb ? (
          <>
            <button
              type="button"
              className={`sw-btn${props.traceTool === 'top' ? ' active' : ' subtle'}`}
              disabled={ro}
              aria-label="Route Track"
              title="Route Top Copper Track (W) — click pad A then pad B to connect on PCB & Board"
              onClick={props.onToggleTopTrace}
            >
              <span>Route Track</span>
            </button>
            <button
              type="button"
              className={`sw-btn${props.traceTool === 'bottom' ? ' active' : ''}`}
              disabled={ro}
              title="Route Bottom Copper Track (B.Cu)"
              onClick={props.onToggleBottomTrace}
            >
              <span>B.Cu Track</span>
            </button>
            <button
              type="button"
              className={`sw-btn${props.measuring ? ' active' : ''}`}
              disabled={ro}
              title="Measure millimeter distance (M)"
              onClick={props.onToggleMeasure}
            >
              <span>Measure</span>
            </button>
            <button type="button" className="sw-btn" title="Open Component Library (Shift+F)" onClick={props.onOpenLibrary}>
              <span>Library</span>
            </button>
            <button type="button" className="sw-btn" title="Open Design Manager" onClick={props.onToggleDesignManager}>
              <span>Design Manager</span>
            </button>
            <button
              type="button"
              className={`sw-btn${props.photoView ? ' active' : ''}`}
              title="Open 2D Photorealistic Fabrication Preview"
              onClick={() => props.onToggle2d?.()}
            >
              <span>2D Photo</span>
            </button>
            <button
              type="button"
              className={`sw-btn${props.pcb3d ? ' active' : ''}`}
              title="Open Interactive 3D Orbit View"
              onClick={props.onToggle3d}
            >
              <span>3D View</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="sw-btn subtle" title="Place Component into Schematic, Board & PCB" onClick={props.onOpenLibrary}>
              <span>+ Place Part</span>
            </button>
            <button type="button" className="sw-btn" title="Cycle Schematic Sheet Theme" onClick={() => props.onCycleSchemTheme?.()}>
              <span>Theme: {props.schemTheme || 'dark'}</span>
            </button>
            <button
              type="button"
              className={`sw-btn${props.electronFlow ? ' active' : ''}`}
              title="Animate live current / electron flow"
              onClick={() => props.onToggleElectronFlow?.()}
            >
              <span>Current Flow</span>
            </button>
            <button type="button" className="sw-btn" title="Open Design Manager" onClick={props.onToggleDesignManager}>
              <span>Design Manager</span>
            </button>
          </>
        )}

        {/* Selected Component Actions */}
        {sel && (
          <>
            <span className="sw-sep" aria-hidden="true" />
            <button type="button" className="sw-btn" aria-label="Rotate selected 90° (R)" title="Rotate selected 90° (R)" onClick={() => props.onRotateSelected?.(90)}>
              <Ico><path d="M14.5 5.5A6 6 0 1 0 16 10" /><path d="M15 2.5v3.5h-3.5" /></Ico>
            </button>
            {isPcb && (
              <button type="button" className="sw-btn" title="Flip Component Layer Top ↔ Bottom (X)" onClick={() => props.onFlipSelected?.()}>
                <span>Flip</span>
              </button>
            )}
            <button type="button" className="sw-btn" title="Duplicate selected (Ctrl+D)" onClick={() => props.onDuplicateSelected?.()}>
              <span>Duplicate</span>
            </button>
            <button type="button" className="sw-btn danger" title="Delete selected across all views (Del)" onClick={() => props.onDeleteSelected?.()}>
              <span>Delete</span>
            </button>
          </>
        )}
      </div>

      {/* Right Ribbon Cluster: DRC, Gerber Export, Keyboard Shortcuts */}
      <div className="sw-cluster">
        <button
          type="button"
          className={`sw-btn ${props.ercHasErrors ? 'danger' : 'subtle'}`}
          aria-label="DRC"
          title="Run Design & Electrical Rules Check (DRC / Industrial Console)"
          onClick={props.onOpenIndustrial}
        >
          <span>DRC</span>
        </button>

        {isPcb && (
          <button
            type="button"
            className="sw-btn primary"
            title="Export Fabrication Gerber + Drill ZIP"
            onClick={props.onExportGerberZip}
          >
            <span>Generate Gerber</span>
          </button>
        )}

        {props.onOpenShortcuts && (
          <button
            type="button"
            className="sw-btn"
            aria-label="Keyboard Shortcuts"
            title="Keyboard Shortcuts (?)"
            onClick={props.onOpenShortcuts}
          >
            <Ico><rect x="2.5" y="5" width="15" height="10" rx="2" /><line x1="6" y1="8" x2="6.01" y2="8" /><line x1="10" y1="8" x2="10.01" y2="8" /><line x1="14" y1="8" x2="14.01" y2="8" /><line x1="6.5" y1="12" x2="13.5" y2="12" /></Ico>
          </button>
        )}
      </div>
    </div>
  );
}
