// SPDX-License-Identifier: MIT
/* Modernized macOS Contextual CAD Menu Bar & Action Toolbar for PCB and Schematic Panes.
 * Restores full PCB menu coverage (Place, Format, Design, Route, Tools, Fabrication, Advanced, Setting, Help),
 * matching Schematic menu coverage (Place, Format, Design, Tools, Export, Setting, Help),
 * and full icon action strip (Select/Pan, Undo/Redo, Edit, Find, Route, Measure, Zoom/Fit, 2D/3D,
 * 8-action Align & Distribute, DRC/ERC, BOM, Gerber, CPL, Layers, Shortcuts).
 */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { menuIndexForKey } from './a11y-popup.ts';

export type PcbAlignOp =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'middle-v'
  | 'bottom'
  | 'dist-h'
  | 'dist-v';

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
  leftSidebarOpen?: boolean | undefined;
  onToggleLeftSidebar?: (() => void) | undefined;
  rightSidebarOpen?: boolean | undefined;
  onToggleRightSidebar?: (() => void) | undefined;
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
  onAlignSelected?: (op: PcbAlignOp) => void;
  onToggleCopperPour?: () => void;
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

type MenuKey = 'place' | 'format' | 'design' | 'route' | 'tools' | 'fabrication' | 'setting' | 'help' | null;

type MenuEntry =
  | { kind: 'item'; label: string; hint?: string; checked?: boolean; danger?: boolean; disabled?: boolean; action: () => void }
  | { kind: 'sec'; label: string; key: string }
  | { kind: 'div'; key: string };

function Ico({ children, size = 14 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const ALIGN_ACTIONS: ReadonlyArray<{ op: PcbAlignOp; title: string; svg: ReactNode }> = [
  { op: 'left', title: 'Align Left', svg: <><line x1="3.5" y1="3" x2="3.5" y2="17" /><rect x="6" y="4.5" width="9.5" height="4" rx="1" /><rect x="6" y="11.5" width="6.5" height="4" rx="1" /></> },
  { op: 'center-h', title: 'Align Center Horizontally', svg: <><line x1="10" y1="3" x2="10" y2="17" /><rect x="4.5" y="4.5" width="11" height="4" rx="1" /><rect x="6.5" y="11.5" width="7" height="4" rx="1" /></> },
  { op: 'right', title: 'Align Right', svg: <><line x1="16.5" y1="3" x2="16.5" y2="17" /><rect x="4.5" y="4.5" width="9.5" height="4" rx="1" /><rect x="7.5" y="11.5" width="6.5" height="4" rx="1" /></> },
  { op: 'top', title: 'Align Top', svg: <><line x1="3" y1="3.5" x2="17" y2="3.5" /><rect x="4.5" y="6" width="4" height="9.5" rx="1" /><rect x="11.5" y="6" width="4" height="6.5" rx="1" /></> },
  { op: 'middle-v', title: 'Align Middle Vertically', svg: <><line x1="3" y1="10" x2="17" y2="10" /><rect x="4.5" y="4.5" width="4" height="11" rx="1" /><rect x="11.5" y="6.5" width="4" height="7" rx="1" /></> },
  { op: 'bottom', title: 'Align Bottom', svg: <><line x1="3" y1="16.5" x2="17" y2="16.5" /><rect x="4.5" y="4.5" width="4" height="9.5" rx="1" /><rect x="11.5" y="7.5" width="4" height="6.5" rx="1" /></> },
  { op: 'dist-h', title: 'Distribute Horizontally', svg: <><line x1="3" y1="3.5" x2="3" y2="16.5" /><line x1="17" y1="3.5" x2="17" y2="16.5" /><rect x="7.5" y="5.5" width="5" height="9" rx="1" /></> },
  { op: 'dist-v', title: 'Distribute Vertically', svg: <><line x1="3.5" y1="3" x2="16.5" y2="3" /><line x1="3.5" y1="17" x2="16.5" y2="17" /><rect x="5.5" y="7.5" width="9" height="5" rx="1" /></> }
];

export default function PcbTopMenuBar(props: PcbTopMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const menuPanelRef = useRef<HTMLDivElement | null>(null);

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

  const menus: Array<{ id: Exclude<MenuKey, null>; label: string; items: MenuEntry[] }> = isPcb
    ? [
        {
          id: 'place',
          label: 'Place',
          items: [
            { kind: 'item', label: 'Component Library…', hint: '⇧F', action: props.onOpenLibrary },
            { kind: 'div', key: 'p-1' },
            { kind: 'item', label: 'Silkscreen Image / Logo…', disabled: ro, action: props.onImportLogo }
          ]
        },
        {
          id: 'format',
          label: 'Format',
          items: [
            { kind: 'sec', key: 'f-s1', label: 'Transform' },
            { kind: 'item', label: 'Rotate 90° Clockwise', hint: 'R', disabled: !sel, action: () => props.onRotateSelected?.(90) },
            { kind: 'item', label: 'Rotate 90° Counter-Clockwise', disabled: !sel, action: () => props.onRotateSelected?.(-90) },
            { kind: 'item', label: 'Flip Top ↔ Bottom Layer', hint: 'X', disabled: !sel, action: () => props.onFlipSelected?.() },
            { kind: 'div', key: 'f-1' },
            { kind: 'sec', key: 'f-s2', label: 'Align & Distribute' },
            { kind: 'item', label: 'Align Left', disabled: ro, action: () => props.onAlignSelected?.('left') },
            { kind: 'item', label: 'Align Top', disabled: ro, action: () => props.onAlignSelected?.('top') },
            { kind: 'item', label: 'Distribute Horizontally', disabled: ro, action: () => props.onAlignSelected?.('dist-h') },
            { kind: 'item', label: 'Distribute Vertically', disabled: ro, action: () => props.onAlignSelected?.('dist-v') },
            { kind: 'div', key: 'f-2' },
            { kind: 'item', label: 'Duplicate Selection', hint: '⌘D', disabled: !sel, action: () => props.onDuplicateSelected?.() },
            { kind: 'item', label: 'Select All Objects', hint: '⌘A', action: () => props.onSelectAll?.() },
            { kind: 'div', key: 'f-3' },
            { kind: 'item', label: 'Delete Selection', hint: '⌫', danger: true, disabled: !sel, action: () => props.onDeleteSelected?.() }
          ]
        },
        {
          id: 'design',
          label: 'Design',
          items: [
            { kind: 'item', label: 'Design Manager', action: props.onToggleDesignManager },
            { kind: 'item', label: 'Design Rules (DRC)…', action: () => (props.onOpenDesignRule ? props.onOpenDesignRule() : props.onOpenIndustrial()) },
            { kind: 'div', key: 'd-1' },
            { kind: 'item', label: 'Toggle Copper Pour', action: () => props.onToggleCopperPour?.() },
            { kind: 'item', label: 'Reset PCB Auto-Layout', action: props.onResetLayout }
          ]
        },
        {
          id: 'route',
          label: 'Route',
          items: [
            { kind: 'item', label: 'Route Top Layer (F.Cu)', hint: 'W', checked: props.traceTool === 'top', disabled: ro, action: props.onToggleTopTrace },
            { kind: 'item', label: 'Route Bottom Layer (B.Cu)', checked: props.traceTool === 'bottom', disabled: ro, action: props.onToggleBottomTrace },
            { kind: 'div', key: 'r-1' },
            { kind: 'item', label: 'Exit Routing Tool', hint: 'Esc', action: () => props.onChangeCursorTool?.('select') }
          ]
        },
        {
          id: 'tools',
          label: 'Tools',
          items: [
            { kind: 'item', label: 'Find Similar Objects…', hint: '⌘F', action: () => props.onOpenFindSimilar?.() },
            { kind: 'item', label: 'Measure Distance (mm)', hint: 'M', checked: Boolean(props.measuring), disabled: ro, action: props.onToggleMeasure },
            { kind: 'div', key: 't-1' },
            { kind: 'sec', key: 't-s1', label: 'Preview' },
            { kind: 'item', label: '2D Photo Fabrication Preview', checked: Boolean(props.photoView), action: () => props.onToggle2d?.() },
            { kind: 'item', label: '3D Orbit Assembly View', checked: Boolean(props.pcb3d), action: props.onToggle3d }
          ]
        },
        {
          id: 'fabrication',
          label: 'Fabrication',
          items: [
            { kind: 'sec', key: 'fab-s1', label: 'Manufacturing Outputs' },
            { kind: 'item', label: 'Generate Gerber & Drill ZIP', action: props.onExportGerberZip },
            ...(props.onExportFabZip ? [{ kind: 'item' as const, label: 'JLCPCB Fab Bundle ZIP', action: props.onExportFabZip }] : []),
            ...(props.onExportBoardStl ? [{ kind: 'item' as const, label: 'Export 3D Board Mesh (.stl)', action: props.onExportBoardStl }] : []),
            { kind: 'div', key: 'fab-1' },
            { kind: 'sec', key: 'fab-s2', label: 'Assembly & Docs' },
            { kind: 'item', label: 'Export BOM (CSV)', action: props.onExportBom },
            { kind: 'item', label: 'Export Pick & Place (CPL)', action: props.onExportCpl },
            { kind: 'item', label: 'Export High-DPI PNG', action: () => props.onExportPng?.() },
            { kind: 'div', key: 'fab-2' },
            { kind: 'item', label: 'Industrial Release Gate…', action: props.onOpenIndustrial }
          ]
        },
        {
          id: 'setting',
          label: 'Setting',
          items: [
            { kind: 'item', label: 'Canvas Grid & Snap…', action: () => props.onOpenCanvasProps?.() },
            { kind: 'item', label: 'Layer Manager…', action: () => props.onOpenLayerManager?.() }
          ]
        },
        {
          id: 'help',
          label: 'Help',
          items: [
            { kind: 'item', label: 'Keyboard Shortcuts…', hint: '?', action: () => props.onOpenShortcuts?.() },
            { kind: 'item', label: 'Fit Board in Window', hint: 'F', action: props.onZoomReset }
          ]
        }
      ]
    : [
        {
          id: 'place',
          label: 'Place',
          items: [
            { kind: 'item', label: 'Component Library…', hint: '⇧F', action: props.onOpenLibrary },
            { kind: 'div', key: 'sp-1' },
            { kind: 'item', label: 'Select All Symbols', hint: '⌘A', action: () => props.onSelectAll?.() }
          ]
        },
        {
          id: 'format',
          label: 'Format',
          items: [
            { kind: 'item', label: 'Rotate 90° Clockwise', hint: 'R', disabled: !sel, action: () => props.onRotateSelected?.(90) },
            { kind: 'item', label: 'Rotate 90° Counter-Clockwise', disabled: !sel, action: () => props.onRotateSelected?.(-90) },
            { kind: 'div', key: 'sf-1' },
            { kind: 'item', label: 'Duplicate Selection', hint: '⌘D', disabled: !sel, action: () => props.onDuplicateSelected?.() },
            { kind: 'item', label: 'Delete Selection', hint: '⌫', danger: true, disabled: !sel, action: () => props.onDeleteSelected?.() }
          ]
        },
        {
          id: 'design',
          label: 'Design',
          items: [
            { kind: 'item', label: 'Design Manager', action: props.onToggleDesignManager },
            { kind: 'item', label: 'ERC & Diagnostics Gate…', action: props.onOpenIndustrial },
            { kind: 'div', key: 'sd-1' },
            { kind: 'item', label: 'Reset Symbol Layout', action: props.onResetLayout }
          ]
        },
        {
          id: 'tools',
          label: 'Tools',
          items: [
            { kind: 'item', label: 'Switch to PCB Layout', action: () => props.setViewMode?.('pcb') },
            { kind: 'item', label: 'Switch to Board Canvas', action: () => props.setViewMode?.('breadboard') }
          ]
        },
        {
          id: 'fabrication',
          label: 'Netlist',
          items: [
            { kind: 'sec', key: 'se-s1', label: 'Netlists & Simulation' },
            { kind: 'item', label: 'Export SPICE Netlist (.cir)', action: () => props.onExportSpice?.() },
            { kind: 'item', label: 'Export KiCad Netlist (.net)', action: () => props.onExportKicad?.() },
            { kind: 'item', label: 'Export LTspice (.asc)', action: () => props.onExportLtspice?.() },
            { kind: 'item', label: 'Export Wire Cut List (.csv)', action: () => props.onExportWireCutList?.() },
            { kind: 'div', key: 'se-1' },
            { kind: 'sec', key: 'se-s2', label: 'Graphics' },
            { kind: 'item', label: 'Export Vector SVG', action: () => props.onExportSvg?.() },
            { kind: 'item', label: 'Export High-DPI PNG', action: () => props.onExportPng?.() }
          ]
        },
        {
          id: 'setting',
          label: 'Setting',
          items: [
            { kind: 'sec', key: 'ss-s1', label: 'Sheet Appearance' },
            { kind: 'item', label: `Cycle Sheet Theme (${props.schemTheme || 'dark'})`, action: () => props.onCycleSchemTheme?.() },
            { kind: 'item', label: 'Title Block Frame', checked: Boolean(props.schemFrame), action: () => props.onToggleSchemFrame?.() },
            { kind: 'item', label: 'Animate Current Flow', checked: Boolean(props.electronFlow), action: () => props.onToggleElectronFlow?.() }
          ]
        },
        {
          id: 'help',
          label: 'Help',
          items: [
            { kind: 'item', label: 'Keyboard Shortcuts…', hint: '?', action: () => props.onOpenShortcuts?.() },
            { kind: 'item', label: 'Fit Sheet in Window', hint: 'F', action: props.onZoomReset }
          ]
        }
      ];

  const handleMenuKeyDown = (e: { key: string; preventDefault: () => void }) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpenMenu(null);
      return;
    }
    const items = menuPanelRef.current
      ? Array.from(menuPanelRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'))
      : [];
    const next = menuIndexForKey(items.indexOf(document.activeElement as HTMLElement), items.length, e.key);
    if (next == null) return;
    e.preventDefault();
    items[next]?.focus();
  };

  return (
    <div ref={ref} className="sw-cad-ribbon" role="region" aria-label={isPcb ? 'PCB CAD Ribbon' : 'Schematic CAD Ribbon'}>
      {/* Deck 1: macOS CAD Menu Bar (Place, Format, Design, Route, Tools, Fabrication, Advanced, Setting, Help) */}
      <div className="sw-cad-menubar" role="menubar" aria-label={isPcb ? 'PCB Menu Bar' : 'Schematic Menu Bar'}>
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

          {menus.map((m) => (
            <div key={m.id} style={{ position: 'relative' }}>
              <button
                type="button"
                className={`sw-btn${openMenu === m.id ? ' active' : ''}`}
                aria-haspopup="menu"
                aria-expanded={openMenu === m.id}
                onMouseEnter={() => { if (openMenu && openMenu !== m.id) setOpenMenu(m.id); }}
                onClick={() => setOpenMenu((prev) => (prev === m.id ? null : m.id))}
              >
                <span>{m.label}</span>
              </button>
              {openMenu === m.id && (
                <div
                  ref={menuPanelRef}
                  className="sw-dropdown"
                  role="menu"
                  aria-label={`${m.label} menu`}
                  onKeyDown={handleMenuKeyDown}
                >
                  {(() => {
                    const hasChecks = m.items.some((it) => it.kind === 'item' && it.checked !== undefined);
                    return m.items.map((item) =>
                      item.kind === 'div' ? (
                        <div key={item.key} className="sw-dd-div" />
                      ) : item.kind === 'sec' ? (
                        <div key={item.key} className="sw-dd-sec">{item.label}</div>
                      ) : (
                        <button
                          key={item.label}
                          type="button"
                          role="menuitem"
                          className={`sw-dd-item${item.danger ? ' danger' : ''}`}
                          disabled={item.disabled}
                          onClick={() => {
                            setOpenMenu(null);
                            item.action();
                          }}
                        >
                          <span>
                            {hasChecks && (
                              <span className="mac-menu-check" aria-hidden="true">{item.checked ? '✓' : ''}</span>
                            )}
                            {item.label}
                          </span>
                          {item.hint && <span className="sw-dd-hint">{item.hint}</span>}
                        </button>
                      )
                    );
                  })()}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Left-Aligned Quick Status & Export Icon Cluster (DRC/ERC keeps text, rest are crisp macOS icons) */}
        <span className="sw-sep" aria-hidden="true" />
        <div className="sw-cluster">
          <button
            type="button"
            className={`sw-btn ${props.ercHasErrors ? 'danger' : 'subtle'}`}
            aria-label={isPcb ? 'Run DRC' : 'Run ERC'}
            title={isPcb ? 'Run Design Rules Check (DRC)' : 'Run Electrical Rules Check (ERC)'}
            onClick={props.onOpenIndustrial}
          >
            <span>{isPcb ? 'DRC' : 'ERC'}</span>
          </button>

          {isPcb ? (
            <>
              <button type="button" className="sw-btn" aria-label="Export BOM CSV" title="Export Bill of Materials (BOM CSV)" onClick={props.onExportBom}>
                <Ico><rect x="4" y="3" width="12" height="14" rx="1.8" /><path d="M7.5 7.5h4.2a1.4 1.4 0 0 1 0 2.8H7.5V7.5Zm0 2.8h4.5a1.5 1.5 0 0 1 0 3H7.5v-3Z" /></Ico>
              </button>
              <button type="button" className="sw-btn primary" aria-label="Generate Gerber ZIP" title="Generate Fabrication Gerber + Drill ZIP" onClick={props.onExportGerberZip}>
                <Ico><path d="M10 3.5v8.5M6.8 8.8L10 12l3.2-3.2" /><path d="M4 13.5v1.8A1.7 1.7 0 0 0 5.7 17h8.6a1.7 1.7 0 0 0 1.7-1.7v-1.8" /></Ico>
              </button>
              <button type="button" className="sw-btn" aria-label="Export Pick and Place CPL" title="Export Pick & Place CPL (.csv)" onClick={props.onExportCpl}>
                <Ico><rect x="3.5" y="5" width="13" height="10" rx="2" /><circle cx="10" cy="10" r="2.4" /></Ico>
              </button>
              {props.onOpenLayerManager && (
                <button type="button" className="sw-btn" aria-label="Layer Manager" title="Layer Manager…" onClick={props.onOpenLayerManager}>
                  <Ico><path d="M10 3.2L17 7l-7 3.8L3 7l7-3.8Z" /><path d="M3 10.5L10 14.2l7-3.7" /><path d="M3 13.8L10 17.5l7-3.7" /></Ico>
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="sw-btn" aria-label="Export Vector SVG" title="Export Vector SVG (.svg)" onClick={() => props.onExportSvg?.()}>
                <Ico><path d="M4 15.5l4.5-11 3 6.5 2.5-3.5L16.5 15.5" /><circle cx="4" cy="15.5" r="1.2" /><circle cx="16.5" cy="15.5" r="1.2" /></Ico>
              </button>
              <button type="button" className="sw-btn" aria-label="Export SPICE Netlist" title="Export SPICE Netlist (.cir)" onClick={() => props.onExportSpice?.()}>
                <Ico><path d="M2.8 10h2.4l2.1-5.2 3.2 10.4 2.4-7.2 1.6 2h2.7" /></Ico>
              </button>
            </>
          )}

          {props.onOpenShortcuts && (
            <button type="button" className="sw-btn" aria-label="Keyboard Shortcuts" title="Keyboard Shortcuts (?)" onClick={props.onOpenShortcuts}>
              <Ico><circle cx="10" cy="10" r="7" /><path d="M8.2 8a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.4M10 14.2h.01" /></Ico>
            </button>
          )}
        </div>
      </div>

      {/* Deck 2: macOS CAD Action Icon Strip (Restored from 63d8f9ac + Schematic Parity) */}
      <div className="sw-cad-toolbar" role="toolbar" aria-label={isPcb ? 'PCB Action Toolbar' : 'Schematic Action Toolbar'}>
        <div className="sw-cluster">
          {/* Segmented Select | Pan */}
          <div className="sw-mode-switcher" role="group" aria-label="Pointer mode">
            <button
              type="button"
              className={`sw-mode-tab${props.cursorTool === 'select' && props.traceTool === 'none' ? ' active' : ''}`}
              aria-label="Select tool (V)"
              title="Select tool (V)"
              onClick={() => props.onChangeCursorTool?.('select')}
            >
              <Ico size={12.5}><path d="M5 3.5L15 9.5L10.2 11L8.5 16L5 3.5Z" /></Ico>
            </button>
            <button
              type="button"
              className={`sw-mode-tab${props.cursorTool === 'pan' ? ' active' : ''}`}
              aria-label="Pan camera tool (H)"
              title="Pan camera tool (H)"
              onClick={() => props.onChangeCursorTool?.('pan')}
            >
              <Ico size={12.5}><path d="M7 10V4.5a1 1 0 0 1 2 0V9m0 0V3.8a1 1 0 0 1 2 0V9m0 0V4.8a1 1 0 0 1 2 0V11m0 0v-2a1 1 0 0 1 2 0v4.2a4.5 4.5 0 0 1-4.5 4.5H9.2a4.5 4.5 0 0 1-3.8-2.1L3.8 13a1 1 0 0 1 1.6-1.2L7 13V10Z" /></Ico>
            </button>
          </div>

          <span className="sw-sep" aria-hidden="true" />

          {/* Undo / Redo */}
          <button type="button" className="sw-btn" disabled={!props.canUndo} aria-label="Undo" title="Undo (⌘Z)" onClick={props.onUndo}>
            <Ico><path d="M4.5 8.5H12a4.2 4.2 0 1 1 0 8.4H8.5" /><path d="M7.5 5.5L4.5 8.5l3 3" /></Ico>
          </button>
          <button type="button" className="sw-btn" disabled={!props.canRedo} aria-label="Redo" title="Redo (⇧⌘Z)" onClick={() => props.onRedo?.()}>
            <Ico><path d="M15.5 8.5H8a4.2 4.2 0 1 0 0 8.4h3.5" /><path d="M12.5 5.5l3 3-3 3" /></Ico>
          </button>

          <span className="sw-sep" aria-hidden="true" />

          {/* Edit Selection Cluster (Duplicate, Rotate, Flip, Delete) */}
          <button type="button" className="sw-btn" disabled={!sel} aria-label="Duplicate selected" title="Duplicate selected (⌘D)" onClick={() => props.onDuplicateSelected?.()}>
            <Ico><rect x="6.5" y="6.5" width="9.5" height="9.5" rx="1.5" /><path d="M4 13.5V5.5A1.5 1.5 0 0 1 5.5 4h8" /></Ico>
          </button>
          <button type="button" className="sw-btn" disabled={!sel} aria-label="Rotate selected 90° (R)" title="Rotate selected 90° (R)" onClick={() => props.onRotateSelected?.(90)}>
            <Ico><path d="M14.5 5.5A6 6 0 1 0 16 10" /><path d="M15 2.5v3.5h-3.5" /></Ico>
          </button>
          {isPcb && (
            <button type="button" className="sw-btn" disabled={!sel} aria-label="Flip component layer (X)" title="Flip Top ↔ Bottom Layer (X)" onClick={() => props.onFlipSelected?.()}>
              <Ico><path d="M10 3v14M6.5 6.5L3.5 10l3 3.5M13.5 6.5l3 3.5-3 3.5" /></Ico>
            </button>
          )}
          <button type="button" className="sw-btn danger" disabled={!sel} aria-label="Delete selected" title="Delete selected (Del)" onClick={() => props.onDeleteSelected?.()}>
            <Ico><path d="M4.5 6h11M8 6V4.5h4V6M6.5 6l.7 10h5.6l.7-10" /></Ico>
          </button>

          <span className="sw-sep" aria-hidden="true" />

          {/* Zoom & Fit Controls */}
          <button type="button" className="sw-btn" aria-label="Zoom in (+)" title="Zoom in (+)" onClick={props.onZoomIn}>
            <Ico><circle cx="9" cy="9" r="5.5" /><line x1="9" y1="6.5" x2="9" y2="11.5" /><line x1="6.5" y1="9" x2="11.5" y2="9" /><line x1="13.2" y1="13.2" x2="16.8" y2="16.8" /></Ico>
          </button>
          <button type="button" className="sw-btn" aria-label="Zoom out (-)" title="Zoom out (-)" onClick={props.onZoomOut}>
            <Ico><circle cx="9" cy="9" r="5.5" /><line x1="6.5" y1="9" x2="11.5" y2="9" /><line x1="13.2" y1="13.2" x2="16.8" y2="16.8" /></Ico>
          </button>
          <button type="button" className="sw-btn" aria-label="Fit board in window (F)" title="Fit in window (F)" onClick={props.onZoomReset}>
            <Ico><path d="M3.5 7V3.5H7M13 3.5h3.5V7M16.5 13v3.5H13M7 16.5H3.5V13" /></Ico>
          </button>

          <span className="sw-sep" aria-hidden="true" />

          {isPcb ? (
            <>
              {/* Find, Route, Measure, Library */}
              {props.onOpenFindSimilar && (
                <button type="button" className="sw-btn" aria-label="Find Similar Objects" title="Find Similar Objects (⌘F)" onClick={props.onOpenFindSimilar}>
                  <Ico><circle cx="9" cy="9" r="5.2" /><path d="M13 13l3.6 3.6" /></Ico>
                </button>
              )}
              <button
                type="button"
                className={`sw-btn${props.traceTool === 'top' || props.traceTool === 'bottom' ? ' active' : ''}`}
                disabled={ro}
                aria-label={props.traceTool === 'bottom' ? 'Route Bottom Layer Track (B.Cu)' : 'Route Copper Track (W)'}
                title={props.traceTool === 'bottom' ? 'Routing Bottom Layer (B.Cu) — click to toggle' : 'Route Copper Track (W)'}
                onClick={props.onToggleTopTrace}
              >
                <Ico><circle cx="4.5" cy="15.5" r="2" /><circle cx="15.5" cy="4.5" r="2" /><path d="M6.2 13.8L9.5 10.5h3l1.6-4.4" /></Ico>
              </button>
              <button
                type="button"
                className={`sw-btn${props.measuring ? ' active' : ''}`}
                disabled={ro}
                aria-label="Measure distance (M)"
                title="Measure millimeter distance (M)"
                onClick={props.onToggleMeasure}
              >
                <Ico><path d="M3.5 14.5L14.5 3.5l2 2-11 11-2-2Z" /><path d="M7 11l1.5 1.5M10 8l1.5 1.5" /></Ico>
              </button>
              <button type="button" className="sw-btn" aria-label="Component Library" title="Component Library (⇧F)" onClick={props.onOpenLibrary}>
                <Ico><rect x="5" y="5" width="10" height="10" rx="1.6" /><path d="M8 2.5V5M12 2.5V5M8 15v2.5M12 15v2.5M2.5 8H5M2.5 12H5M15 8h2.5M15 12h2.5" /></Ico>
              </button>

              <span className="sw-sep" aria-hidden="true" />

              {/* Segmented 2D | 3D Preview */}
              <div className="sw-mode-switcher" role="group" aria-label="Board preview">
                <button
                  type="button"
                  className={`sw-mode-tab${props.photoView ? ' active' : ''}`}
                  aria-label="2D Photo Preview"
                  title="2D Photorealistic Fabrication Preview"
                  onClick={() => props.onToggle2d?.()}
                >
                  2D
                </button>
                <button
                  type="button"
                  className={`sw-mode-tab${props.pcb3d ? ' active' : ''}`}
                  aria-label="3D View"
                  title="Interactive 3D Assembly View"
                  onClick={props.onToggle3d}
                >
                  3D
                </button>
              </div>

              <span className="sw-sep" aria-hidden="true" />

              {/* Restored 8-Icon Alignment & Distribution Cluster */}
              {ALIGN_ACTIONS.map((a) => (
                <button
                  key={a.op}
                  type="button"
                  className="sw-btn"
                  disabled={ro}
                  aria-label={a.title}
                  title={a.title}
                  onClick={() => props.onAlignSelected?.(a.op)}
                >
                  <Ico size={13.5}>{a.svg}</Ico>
                </button>
              ))}
            </>
          ) : (
            <>
              <button
                type="button"
                className="sw-btn"
                aria-label="Place Component"
                title="Place Component into Schematic, Board & PCB (⇧F)"
                onClick={props.onOpenLibrary}
              >
                <Ico><rect x="4.5" y="4.5" width="9" height="9" rx="1.6" /><path d="M7.5 2.5v2M10.5 2.5v2M7.5 13.5v2M2.5 7.5h2M2.5 10.5h2M13.5 7.5h2M14.5 12v5M12 14.5h5" /></Ico>
              </button>
              <button
                type="button"
                className="sw-btn"
                aria-label="Design Manager"
                title="Toggle Design Manager"
                onClick={props.onToggleDesignManager}
              >
                <Ico><rect x="3.2" y="4" width="13.6" height="12" rx="1.8" /><path d="M8 4v12M11 8h3.2M11 11.5h3.2" /></Ico>
              </button>
              <span className="sw-sep" aria-hidden="true" />
              <button
                type="button"
                className="sw-btn"
                aria-label={`Cycle Schematic Sheet Theme (${props.schemTheme || 'dark'})`}
                title={`Sheet Theme: ${props.schemTheme || 'dark'} — click to cycle`}
                onClick={() => props.onCycleSchemTheme?.()}
              >
                <Ico><circle cx="10" cy="10" r="6.8" /><path d="M10 3.2A6.8 6.8 0 0 1 10 16.8V3.2Z" fill="currentColor" stroke="none" opacity="0.35" /><circle cx="7.3" cy="8.2" r="1" fill="currentColor" /><circle cx="7.8" cy="12" r="1" fill="currentColor" /></Ico>
              </button>
              <button
                type="button"
                className={`sw-btn${props.schemFrame ? ' active' : ''}`}
                aria-pressed={Boolean(props.schemFrame)}
                aria-label="Toggle Title Block Frame"
                title="Toggle Title Block Frame"
                onClick={() => props.onToggleSchemFrame?.()}
              >
                <Ico><rect x="3" y="4" width="14" height="12" rx="1.5" /><rect x="10.5" y="12" width="6.5" height="4" rx="0.6" /></Ico>
              </button>
              <button
                type="button"
                className={`sw-btn${props.electronFlow ? ' active' : ''}`}
                aria-pressed={Boolean(props.electronFlow)}
                aria-label="Toggle Live Current Flow"
                title="Animate Live Current / Electron Flow"
                onClick={() => props.onToggleElectronFlow?.()}
              >
                <Ico><path d="M11.2 2.8L5.2 10.6h4.4L8.8 17.2l6-7.8h-4.4l.8-6.6Z" /></Ico>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
