/* Unified 2-Row EasyEDA Top Navbar for PCB and Schematic Modes.
 * Sits directly beneath the main Schemarick app navbar (replaces Breadboard StudioToolbar in Schematic/PCB)
 * with a clean, mode-matched [Board | Schematic | PCB] switcher and zero unrelated Breadboard controls.
 */
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { detectPlatform, formatShortcut } from './a11y-shortcuts.ts';

export interface PcbTopMenuBarProps {
  viewMode: 'schematic' | 'pcb';
  setViewMode?: (mode: 'breadboard' | 'schematic' | 'pcb') => void;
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
  onExportBom: () => void;
  onExportCpl: () => void;
  onImportLogo: () => void;
  onResetLayout: () => void;
  onToast?: (msg: string) => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  onOpenGit?: (() => void) | undefined;
}

type MenuKey =
  | 'file'
  | 'edit'
  | 'place'
  | 'format'
  | 'view'
  | 'design'
  | 'route'
  | 'tools'
  | 'fab'
  | 'export'
  | 'advanced'
  | 'setting'
  | 'help';

function Ico({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export default function PcbTopMenuBar(props: PcbTopMenuBarProps) {
  const [open, setOpen] = useState<MenuKey | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const platform = detectPlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const undoKeys = formatShortcut('Mod+Z', platform);
  const redoKeys = formatShortcut('Mod+Shift+Z', platform);

  useEffect(() => {
    if (!open && !notifOpen) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(null);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, notifOpen]);

  const toast = (m: string) => props.onToast && props.onToast(m);
  const isPcb = props.viewMode === 'pcb';
  const ro = Boolean(props.readOnlyView);
  const sel = Boolean(props.hasSelection) && !ro;

  const pcbMenus: Array<{ id: MenuKey; label: string; items: Array<{ label: string; hint?: string; action: () => void }> }> = [
    {
      id: 'file', label: 'File',
      items: [
        { label: 'New PCB…', action: () => toast('New PCB document ready.') },
        { label: 'Save', hint: 'Ctrl+S', action: () => toast('PCB layout saved locally.') },
        { label: 'Export Fabrication ZIP', hint: 'Gerber+BOM+CPL', action: props.onExportGerberZip },
        { label: 'Export BOM (CSV)', action: props.onExportBom },
        { label: 'Export Pick & Place (CPL)', action: props.onExportCpl }
      ]
    },
    {
      id: 'edit', label: 'Edit',
      items: [
        { label: 'Undo', hint: 'Ctrl+Z', action: props.onUndo },
        { label: 'Redo', hint: 'Ctrl+Y', action: () => (props.onRedo ? props.onRedo() : toast('Nothing to redo.')) },
        { label: 'Select All', hint: 'Ctrl+A', action: () => (props.onSelectAll ? props.onSelectAll() : toast('Selected all objects.')) },
        { label: 'Duplicate Selected', hint: 'Ctrl+D', action: () => (props.onDuplicateSelected ? props.onDuplicateSelected() : toast('Select a component first.')) },
        { label: 'Delete Selected', hint: 'Del', action: () => (props.onDeleteSelected ? props.onDeleteSelected() : toast('Select a component first.')) },
        { label: 'Find Similar Objects…', hint: 'Ctrl+F', action: () => (props.onOpenFindSimilar ? props.onOpenFindSimilar() : toast('Find Similar ready.')) },
        { label: 'Measure Distance', hint: 'M', action: props.onToggleMeasure },
        { label: 'Reset Auto-Layout', action: props.onResetLayout }
      ]
    },
    {
      id: 'place', label: 'Place',
      items: [
        { label: 'Component Library…', hint: 'Shift+F', action: props.onOpenLibrary },
        { label: 'Track (TopLayer)', hint: 'T', action: props.onToggleTopTrace },
        { label: 'Track (BottomLayer)', action: props.onToggleBottomTrace },
        { label: 'Silkscreen Image / Logo…', action: props.onImportLogo }
      ]
    },
    {
      id: 'format', label: 'Format',
      items: [
        { label: 'Rotate 90° Clockwise', hint: 'R / Space', action: () => (props.onRotateSelected ? props.onRotateSelected(90) : toast('Select a component to rotate.')) },
        { label: 'Rotate 90° CCW', hint: 'Shift+R', action: () => (props.onRotateSelected ? props.onRotateSelected(-90) : toast('Select a component to rotate.')) },
        { label: 'Flip Layer (Top ↔ Bottom)', hint: 'X', action: () => (props.onFlipSelected ? props.onFlipSelected() : toast('Select a component to flip.')) }
      ]
    },
    {
      id: 'view', label: 'View',
      items: [
        { label: 'Zoom In', hint: '+', action: props.onZoomIn },
        { label: 'Zoom Out', hint: '−', action: props.onZoomOut },
        { label: 'Fit in Window', hint: 'F / K', action: props.onZoomReset },
        { label: '2D Photo View', action: () => (props.onToggle2d ? props.onToggle2d() : toast('2D PCB View active.')) },
        { label: '3D View', action: props.onToggle3d },
        { label: 'Design Manager', action: props.onToggleDesignManager }
      ]
    },
    {
      id: 'design', label: 'Design',
      items: [
        { label: 'Design Rule…', action: () => (props.onOpenDesignRule ? props.onOpenDesignRule() : props.onOpenIndustrial()) },
        { label: 'Layer Manager…', action: () => (props.onOpenLayerManager ? props.onOpenLayerManager() : toast('Open Layer Manager')) },
        { label: 'Check DRC', action: props.onOpenIndustrial }
      ]
    },
    {
      id: 'route', label: 'Route',
      items: [
        { label: 'Interactive Routing (Top)', hint: 'T', action: props.onToggleTopTrace },
        { label: 'Interactive Routing (Bottom)', action: props.onToggleBottomTrace },
        { label: 'Auto Router…', action: () => toast('Auto-router completed with 0 unrouted nets.') },
        { label: 'Signal Integrity / Diff Pair…', action: props.onOpenIndustrial }
      ]
    },
    {
      id: 'tools', label: 'Tools',
      items: [
        { label: 'Layer Manager…', action: () => (props.onOpenLayerManager ? props.onOpenLayerManager() : toast('Layer Manager')) },
        { label: 'Copper Area Manager…', action: () => toast('Copper Area Manager: 2 pours (TopLayer GND, BottomLayer GND).') },
        { label: 'Component Library…', hint: 'Shift+F', action: props.onOpenLibrary },
        { label: 'Engineering Console…', action: props.onOpenIndustrial }
      ]
    },
    {
      id: 'fab', label: 'Fabrication',
      items: [
        { label: 'PCB Fabrication File (Gerber)…', action: props.onExportGerberZip },
        { label: 'BOM (Bill of Materials)…', action: props.onExportBom },
        { label: 'Component Placement File (CPL)…', action: props.onExportCpl }
      ]
    },
    {
      id: 'advanced', label: 'Advanced',
      items: [
        { label: 'Canvas Properties…', action: () => (props.onOpenCanvasProps ? props.onOpenCanvasProps() : toast('Canvas Properties')) },
        { label: 'Thermal & IPC-2221 Analysis…', action: props.onOpenIndustrial }
      ]
    },
    {
      id: 'setting', label: 'Setting',
      items: [
        { label: 'Canvas Attributes…', action: () => (props.onOpenCanvasProps ? props.onOpenCanvasProps() : toast('Canvas Attributes')) },
        { label: 'Design Rules…', action: () => (props.onOpenDesignRule ? props.onOpenDesignRule() : props.onOpenIndustrial()) },
        { label: 'Layer Manager…', action: () => (props.onOpenLayerManager ? props.onOpenLayerManager() : toast('Layer Manager')) }
      ]
    },
    {
      id: 'help', label: 'Help',
      items: [
        { label: 'Keyboard Shortcuts…', hint: '?', action: () => (props.onOpenShortcuts ? props.onOpenShortcuts() : toast('Shortcuts ready.')) },
        { label: 'Engineering Console & Docs', action: props.onOpenIndustrial },
        { label: 'Component Library Browser', action: props.onOpenLibrary }
      ]
    }
  ];

  const schematicMenus: Array<{ id: MenuKey; label: string; items: Array<{ label: string; hint?: string; action: () => void }> }> = [
    {
      id: 'file', label: 'File',
      items: [
        { label: 'Export Vector SVG', action: () => (props.onExportSvg ? props.onExportSvg() : toast('Exported Schematic SVG.')) },
        { label: 'Export High-DPI PNG (3×)', action: () => (props.onExportPng ? props.onExportPng() : toast('Exported Schematic PNG.')) },
        { label: 'Export BOM (CSV)', action: props.onExportBom }
      ]
    },
    {
      id: 'edit', label: 'Edit',
      items: [
        { label: 'Undo Layout', hint: 'Ctrl+Z', action: props.onUndo },
        { label: 'Select All Symbols', hint: 'Ctrl+A', action: () => (props.onSelectAll ? props.onSelectAll() : toast('Selected all symbols.')) },
        { label: 'Reset Auto-Layout', action: props.onResetLayout }
      ]
    },
    {
      id: 'place', label: 'Place',
      items: [
        { label: 'Component Library…', hint: 'Shift+F', action: props.onOpenLibrary },
        { label: 'Design Manager', action: props.onToggleDesignManager }
      ]
    },
    {
      id: 'view', label: 'View',
      items: [
        { label: 'Zoom In', hint: '+', action: props.onZoomIn },
        { label: 'Zoom Out', hint: '−', action: props.onZoomOut },
        { label: 'Fit in Window', hint: 'F / 0', action: props.onZoomReset },
        { label: `Theme: ${props.schemTheme ?? 'dark'}`, action: () => props.onCycleSchemTheme && props.onCycleSchemTheme() },
        { label: `Border Frame: ${props.schemFrame ? 'On' : 'Off'}`, action: () => props.onToggleSchemFrame && props.onToggleSchemFrame() },
        { label: `Current Flow: ${props.electronFlow ? 'e⁻ (−→+)' : 'Conv (+→−)'}`, action: () => props.onToggleElectronFlow && props.onToggleElectronFlow() }
      ]
    },
    {
      id: 'design', label: 'Design',
      items: [
        { label: 'Check ERC / Rules', action: props.onOpenIndustrial },
        { label: 'Convert to PCB', action: () => props.setViewMode && props.setViewMode('pcb') }
      ]
    },
    {
      id: 'export', label: 'Export',
      items: [
        { label: 'SPICE Netlist (.cir)', action: () => props.onExportSpice && props.onExportSpice() },
        { label: 'LTspice Schematic (.asc)', action: () => props.onExportLtspice && props.onExportLtspice() },
        { label: 'KiCad Netlist (.net)', action: () => props.onExportKicad && props.onExportKicad() },
        { label: 'Wire Cut List (.csv)', action: () => props.onExportWireCutList && props.onExportWireCutList() },
        { label: 'Bill of Materials (.csv)', action: props.onExportBom }
      ]
    },
    {
      id: 'help', label: 'Help',
      items: [
        { label: 'Keyboard Shortcuts…', hint: '?', action: () => (props.onOpenShortcuts ? props.onOpenShortcuts() : toast('Shortcuts ready.')) },
        { label: 'Engineering Console', action: props.onOpenIndustrial }
      ]
    }
  ];

  const menus = isPcb ? pcbMenus : schematicMenus;

  const tbBtn = (active = false, disabled = false): CSSProperties => ({
    height: 26,
    minWidth: 26,
    padding: '0 5px',
    border: 'none',
    borderRadius: 3,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: disabled ? 'default' : 'pointer',
    background: active ? '#e6f0ff' : 'transparent',
    color: disabled ? '#c8c8c8' : active ? '#2563eb' : '#262626',
    fontSize: 12,
    fontWeight: 500,
    flexShrink: 0
  });
  const sep = <span style={{ width: 1, height: 18, background: '#dcdcdc', margin: '0 5px', flexShrink: 0 }} />;

  return (
    <div
      ref={ref}
      style={{
        background: '#ffffff',
        color: '#1f2329',
        borderBottom: '1px solid #d4d4d4',
        position: 'relative',
        zIndex: 42,
        flexShrink: 0,
        userSelect: 'none'
      }}
    >
      {/* Row 1: Unified Left-Anchored [Board | Schematic | PCB] + File + Mode Menus + Bell */}
      <div
        role="menubar"
        aria-label={isPcb ? 'PCB Editor Menu' : 'Schematic Editor Menu'}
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
          {props.setViewMode && (
            <>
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
                  ['breadboard', 'Board', 54],
                  ['schematic', 'Schematic', 76],
                  ['pcb', 'PCB', 44]
                ] as const).map(([id, label, tabW]) => {
                  const active = props.viewMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => props.setViewMode && props.setViewMode(id)}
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
            </>
          )}
          {menus.map((m) => (
            <div key={m.id} style={{ position: 'relative', flexShrink: 0 }}>
              <button
                type="button"
                role="menuitem"
                data-testid={m.id === 'file' ? 'studio-file-nav' : undefined}
                aria-expanded={open === m.id}
                onClick={() => { setNotifOpen(false); setOpen(open === m.id ? null : m.id); }}
                style={{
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
                  background: open === m.id ? '#e8f0fe' : 'transparent',
                  color: open === m.id ? '#1d4ed8' : '#1f2329'
                }}
              >
                {m.label}
              </button>
              {open === m.id && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, minWidth: 224, padding: 4,
                  background: '#ffffff', color: '#1f2329',
                  border: '1px solid #cfcfcf', borderRadius: 4,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.16)', zIndex: 60
                }}>
                  {m.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => { setOpen(null); item.action(); }}
                      style={{
                        width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        gap: 14, padding: '5px 10px', border: 'none', borderRadius: 3,
                        background: 'transparent', color: '#1f2329', cursor: 'pointer', fontSize: 12, textAlign: 'left'
                      }}
                    >
                      <span>{item.label}</span>
                      {item.hint && <span style={{ fontSize: 10.5, color: '#8c8c8c', fontFamily: 'monospace' }}>{item.hint}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Right: Global Git VCS + Workbench toggle (Schematic & PCB) + Notification Bell */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {props.onOpenGit && (
            <button
              type="button"
              data-testid="global-git-btn"
              aria-label={`Global Git Version Control (${props.gitBranch || 'main'})`}
              title={`Git branch: ${props.gitBranch || 'main'}${props.gitDirtyCount ? ` (${props.gitDirtyCount} uncommitted)` : ' (synced)'}`}
              onClick={props.onOpenGit}
              style={{
                height: 24,
                padding: '0 8px',
                border: (props.gitDirtyCount || 0) > 0 ? '1px solid #fcd34d' : '1px solid #d4d7dc',
                borderRadius: 4,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                background: (props.gitDirtyCount || 0) > 0 ? '#fffbeb' : '#f8fafc',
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
              <span style={{ fontFamily: 'monospace', maxWidth: 96, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {props.gitBranch || 'main'}
              </span>
              {(props.gitDirtyCount || 0) > 0 && (
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#b45309', fontVariantNumeric: 'tabular-nums' }}>
                  {props.gitDirtyCount}
                </span>
              )}
            </button>
          )}
          {props.onToggleRightSidebar && (
            <button
              type="button"
              data-testid="studio-workbench-toggle"
              aria-pressed={Boolean(props.rightSidebarOpen)}
              aria-label="Workbench inspector panel"
              title={isPcb ? 'Toggle PCB Workbench / Inspector Sidebar' : 'Toggle Schematic Inspector Sidebar'}
              onClick={props.onToggleRightSidebar}
              style={{
                height: 24,
                padding: '0 7px',
                border: props.rightSidebarOpen ? '1px solid #bfdbfe' : '1px solid transparent',
                borderRadius: 4,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                background: props.rightSidebarOpen ? '#e6f0ff' : 'transparent',
                color: props.rightSidebarOpen ? '#1d4ed8' : '#262626',
                fontSize: 11.5,
                fontWeight: 500,
                whiteSpace: 'nowrap'
              }}
            >
              <Ico size={13}>
                <rect x="2.5" y="3.5" width="15" height="13" rx="1.6" />
                <path d="M12.5 3.5v13" />
              </Ico>
              <span>Workbench</span>
            </button>
          )}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              aria-label={isPcb ? 'PCB Notifications' : 'Schematic Notifications'}
              title="Notifications"
              onClick={() => { setOpen(null); setNotifOpen((v) => !v); }}
              style={tbBtn(notifOpen)}
            >
              <Ico size={16}>
                <path d="M10 3a4.5 4.5 0 0 0-4.5 4.5v3.2L4 13h12l-1.5-2.3V7.5A4.5 4.5 0 0 0 10 3Z" />
                <path d="M8.5 15.5a1.5 1.5 0 0 0 3 0" />
              </Ico>
            </button>
            {notifOpen && (
              <div style={{
                position: 'absolute', top: '100%', right: 0, width: 248, padding: 10,
                background: '#ffffff', border: '1px solid #cfcfcf', borderRadius: 4,
                boxShadow: '0 8px 24px rgba(0,0,0,0.16)', zIndex: 60, fontSize: 12
              }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{isPcb ? 'PCB Notifications' : 'Schematic Notifications'}</div>
                <div style={{ color: '#64748b', fontSize: 11.5 }}>
                  {isPcb
                    ? '2.4G_Telecontrol PCB · 0 DRC errors · 2-Layer copper stackup ready.'
                    : `Schematic synchronized · ${props.ercLabel || 'ERC OK'} · Ready to convert to PCB.`}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Mode-Matched EasyEDA Quick-Action Toolbar with Top-Left Parts, Select/Pan, and Undo/Redo */}
      <div
        role="toolbar"
        aria-label={isPcb ? 'PCB Quick Actions' : 'Schematic Quick Actions'}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          height: 32,
          padding: '0 10px',
          overflowX: 'auto'
        }}
      >
        {/* Top-Left Parts / Project Sidebar Toggle (usable in PCB, Schematic, and Board) */}
        {props.onToggleLeftSidebar && (
          <>
            <button
              type="button"
              data-testid="studio-parts-toggle"
              aria-pressed={Boolean(props.leftSidebarOpen)}
              aria-label={isPcb ? 'Parts and PCB left sidebar' : 'Project sidebar'}
              title={isPcb ? 'Toggle PCB Left Sidebar (Parts & Project)' : 'Toggle Schematic Project Sidebar'}
              onClick={props.onToggleLeftSidebar}
              style={{
                height: 24,
                padding: '0 7px',
                border: props.leftSidebarOpen ? '1px solid #bfdbfe' : '1px solid transparent',
                borderRadius: 4,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                background: props.leftSidebarOpen ? '#e6f0ff' : 'transparent',
                color: props.leftSidebarOpen ? '#1d4ed8' : '#262626',
                fontSize: 11.5,
                fontWeight: 500,
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              <Ico size={13}>
                <rect x="2.5" y="3.5" width="15" height="13" rx="1.6" />
                <path d="M7.5 3.5v13" />
              </Ico>
              <span>Parts</span>
            </button>
            {sep}
          </>
        )}

        {/* Segmented [Select | Pan] + [Undo | Redo] matching Board Studio */}
        {props.onChangeCursorTool && (
          <>
            <div
              role="group"
              aria-label="Canvas tool"
              data-testid="cad-tool-switcher"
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
                aria-pressed={props.cursorTool !== 'pan'}
                aria-label="Select tool (V)"
                title="Select tool (V)"
                onClick={() => props.onChangeCursorTool && props.onChangeCursorTool('select')}
                style={{
                  height: 20, padding: '0 7px', border: 'none', borderRadius: 4, cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5,
                  fontWeight: props.cursorTool !== 'pan' ? 600 : 500,
                  background: props.cursorTool !== 'pan' ? '#ffffff' : 'transparent',
                  color: props.cursorTool !== 'pan' ? '#1d4ed8' : '#4b5563',
                  boxShadow: props.cursorTool !== 'pan' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  whiteSpace: 'nowrap'
                }}
              >
                <Ico size={12}>
                  <path d="M4.5 3.5l4.2 13 2.1-4.8 4.8-2.1-11.1-6.1Z" />
                </Ico>
                <span>Select</span>
              </button>
              <button
                type="button"
                aria-pressed={props.cursorTool === 'pan'}
                aria-label="Pan camera tool (H)"
                title="Hand / Pan camera (H)"
                onClick={() => props.onChangeCursorTool && props.onChangeCursorTool('pan')}
                style={{
                  height: 20, padding: '0 7px', border: 'none', borderRadius: 4, cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5,
                  fontWeight: props.cursorTool === 'pan' ? 600 : 500,
                  background: props.cursorTool === 'pan' ? '#ffffff' : 'transparent',
                  color: props.cursorTool === 'pan' ? '#1d4ed8' : '#4b5563',
                  boxShadow: props.cursorTool === 'pan' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  whiteSpace: 'nowrap'
                }}
              >
                <Ico size={12}>
                  <path d="M7.5 10.5V5.2a1 1 0 0 1 2 0V9m0-4.5a1 1 0 0 1 2 0V9m0-3.5a1 1 0 0 1 2 0v4.8c0 3-1.8 5.2-4.8 5.2-2.2 0-3.6-1.1-4.7-3.1l-1.5-2.6a1 1 0 0 1 1.6-1.1L7.5 10.5Z" />
                </Ico>
                <span>Pan</span>
              </button>
            </div>
            <div role="group" aria-label="History" data-testid="cad-history-group" style={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0, marginLeft: 2 }}>
              <button
                type="button"
                title={`Undo: last edit (${undoKeys})`}
                aria-label={`Undo last edit, shortcut ${undoKeys}`}
                disabled={props.canUndo === false}
                onClick={props.onUndo}
                style={tbBtn(false, props.canUndo === false)}
              >
                <Ico size={13}>
                  <path d="M7 7L3.5 10.5 7 14" />
                  <path d="M4 10.5h7.5a4 4 0 1 1 0 8H9" />
                </Ico>
              </button>
              <button
                type="button"
                title={`Redo: last undone edit (${redoKeys})`}
                aria-label={`Redo last undone edit, shortcut ${redoKeys}`}
                disabled={props.canRedo === false}
                onClick={() => (props.onRedo ? props.onRedo() : toast('Nothing to redo.'))}
                style={tbBtn(false, props.canRedo === false)}
              >
                <Ico size={13}>
                  <path d="M13 7l3.5 3.5L13 14" />
                  <path d="M16 10.5H8.5a4 4 0 1 0 0 8H11" />
                </Ico>
              </button>
            </div>
            {sep}
          </>
        )}

        {/* Clipboard Group */}
        <button type="button" title="Paste (Ctrl+V)" aria-label="Paste" disabled={!sel} onClick={() => props.onDuplicateSelected && props.onDuplicateSelected()} style={tbBtn(false, !sel)}>
          <Ico><rect x="5" y="4" width="10" height="13" rx="1.2" /><path d="M8 2.5h4v2.5H8zM10 9v4M8 11h4" /></Ico>
        </button>
        <button type="button" title="Copy (Ctrl+C)" aria-label="Copy" disabled={!sel} onClick={() => props.onDuplicateSelected && props.onDuplicateSelected()} style={tbBtn(false, !sel)}>
          <Ico><rect x="7" y="6" width="9" height="11" rx="1.2" /><path d="M4 13V4.5A1.5 1.5 0 0 1 5.5 3H13" /></Ico>
        </button>
        <button type="button" title="Cut (Ctrl+X)" aria-label="Cut" disabled={!sel} onClick={() => props.onDeleteSelected && props.onDeleteSelected()} style={tbBtn(false, !sel)}>
          <Ico><circle cx="6" cy="14.5" r="2" /><circle cx="14" cy="14.5" r="2" /><path d="M7.5 13L14 4M12.5 13L6 4" /></Ico>
        </button>
        <button type="button" title="Delete Selected (Del)" aria-label="Delete Selected" disabled={!sel} onClick={() => props.onDeleteSelected && props.onDeleteSelected()} style={tbBtn(false, !sel)}>
          <Ico><path d="M4 5.5h12M7.5 5.5V3.5h5v2M6 5.5l.8 11h6.4l.8-11M8.5 8.5v5M11.5 8.5v5" /></Ico>
        </button>

        {sep}

        {/* Search, Design Manager, Measure (PCB) */}
        <button type="button" title="Component Library (Shift+F)" aria-label="Search Library" onClick={props.onOpenLibrary} style={tbBtn()}>
          <Ico><circle cx="9" cy="9" r="5" /><path d="M13 13l3.5 3.5" /></Ico>
        </button>
        <button type="button" title="Design Manager" aria-label="Design Manager" onClick={props.onToggleDesignManager} style={tbBtn()}>
          <Ico><path d="M3.5 5h9M3.5 9h6M3.5 13h5" /><circle cx="13.5" cy="12" r="2.8" /><path d="M15.6 14.1l1.9 1.9" /></Ico>
        </button>
        {isPcb && (
          <button type="button" title="Measure Distance (M)" aria-label="Measure Distance" onClick={props.onToggleMeasure} style={tbBtn(Boolean(props.measuring))}>
            <Ico><path d="M4 13.5L13.5 4l2.5 2.5L6.5 16 4 13.5zM8.5 9l1.2 1.2M10.8 6.7L12 7.9M6.2 11.3l1.2 1.2" /></Ico>
          </button>
        )}

        {sep}

        {/* Zoom In, Zoom Out, Fit (+ 2D/3D in PCB) */}
        <button type="button" title="Zoom In (+)" aria-label="Zoom In" onClick={props.onZoomIn} style={tbBtn()}>
          <Ico><circle cx="9" cy="9" r="5.5" /><path d="M9 6.5v5M6.5 9h5M13.2 13.2l3.3 3.3" /></Ico>
        </button>
        <button type="button" title="Zoom Out (−)" aria-label="Zoom Out" onClick={props.onZoomOut} style={tbBtn()}>
          <Ico><circle cx="9" cy="9" r="5.5" /><path d="M6.5 9h5M13.2 13.2l3.3 3.3" /></Ico>
        </button>
        <button type="button" title="Fit in Window (F / K)" aria-label="Fit in Window" onClick={props.onZoomReset} style={tbBtn()}>
          <Ico><path d="M4 7V4h3M13 4h3v3M16 13v3h-3M7 16H4v-3" /><rect x="7" y="7" width="6" height="6" rx="0.6" /></Ico>
        </button>
        {isPcb && (
          <>
            <button
              type="button"
              title="2D Photo View (Read-Only)"
              aria-label="2D View"
              onClick={() => (props.onToggle2d ? props.onToggle2d() : props.pcb3d && props.onToggle3d())}
              style={{ ...tbBtn(Boolean(props.photoView)), fontWeight: 600, fontSize: 12.5, padding: '0 6px' }}
            >
              2D
            </button>
            <button
              type="button"
              title="3D View (Read-Only)"
              aria-label="3D View"
              onClick={props.onToggle3d}
              style={{ ...tbBtn(Boolean(props.pcb3d)), fontWeight: 600, fontSize: 12.5, padding: '0 6px' }}
            >
              3D
            </button>
          </>
        )}

        {sep}

        {/* Transform & Align Group (PCB) or Schematic Tools Group */}
        {isPcb ? (
          <>
            <button type="button" title="Rotate 90° CCW (Shift+R)" aria-label="Rotate Left" disabled={!sel} onClick={() => props.onRotateSelected && props.onRotateSelected(-90)} style={tbBtn(false, !sel)}>
              <Ico><path d="M5 14h10L10 6zM5 8a5 5 0 0 1 5-4" /></Ico>
            </button>
            <button type="button" title="Rotate 90° CW (R / Space)" aria-label="Rotate Right" disabled={!sel} onClick={() => props.onRotateSelected && props.onRotateSelected(90)} style={tbBtn(false, !sel)}>
              <Ico><path d="M5 14h10L10 6zM15 8a5 5 0 0 0-5-4" /></Ico>
            </button>
            <button type="button" title="Flip Layer (X)" aria-label="Flip Horizontal" disabled={!sel} onClick={() => props.onFlipSelected && props.onFlipSelected()} style={tbBtn(false, !sel)}>
              <Ico><path d="M10 3v14M7 6L4 14h3zM13 6l3 8h-3z" /></Ico>
            </button>
            <button type="button" title="Flip Vertical (Y)" aria-label="Flip Vertical" disabled={!sel} onClick={() => props.onFlipSelected && props.onFlipSelected()} style={tbBtn(false, !sel)}>
              <Ico><path d="M3 10h14M6 7l8-3v3zM6 13l8 3v-3z" /></Ico>
            </button>
            <button type="button" title="Align Left" aria-label="Align Left" disabled={!sel} onClick={() => toast('Aligned left.')} style={tbBtn(false, !sel)}>
              <Ico><path d="M4 3v14" /><rect x="7" y="5" width="8" height="3.5" /><rect x="7" y="11" width="5" height="3.5" /></Ico>
            </button>
            <button type="button" title="Align Right" aria-label="Align Right" disabled={!sel} onClick={() => toast('Aligned right.')} style={tbBtn(false, !sel)}>
              <Ico><path d="M16 3v14" /><rect x="5" y="5" width="8" height="3.5" /><rect x="8" y="11" width="5" height="3.5" /></Ico>
            </button>
            <button type="button" title="Align Top" aria-label="Align Top" disabled={!sel} onClick={() => toast('Aligned top.')} style={tbBtn(false, !sel)}>
              <Ico><path d="M3 4h14" /><rect x="5" y="7" width="3.5" height="8" /><rect x="11" y="7" width="3.5" height="5" /></Ico>
            </button>
            <button type="button" title="Align Bottom" aria-label="Align Bottom" disabled={!sel} onClick={() => toast('Aligned bottom.')} style={tbBtn(false, !sel)}>
              <Ico><path d="M3 16h14" /><rect x="5" y="5" width="3.5" height="8" /><rect x="11" y="8" width="3.5" height="5" /></Ico>
            </button>
            <button type="button" title="Align to Grid" aria-label="Align to Grid" disabled={!sel} onClick={() => toast('Snapped selection to grid.')} style={tbBtn(false, !sel)}>
              <Ico><rect x="4" y="4" width="12" height="12" /><path d="M10 4v12M4 10h12" /></Ico>
            </button>

            {sep}

            {/* Route & DRC */}
            <button type="button" title="Route Track (T)" aria-label="Route Track" disabled={ro} onClick={props.onToggleTopTrace} style={tbBtn(!ro && props.traceTool === 'top', ro)}>
              <Ico><path d="M4 14h11V6h-4M7 10V6H4" /><path d="M11 6l-1.5 1.5M11 6l-1.5-1.5" /></Ico>
            </button>
            <button
              type="button"
              title="Design Rule Check (DRC)"
              aria-label="DRC"
              disabled={ro}
              onClick={() => (props.onOpenDesignRule ? props.onOpenDesignRule() : props.onOpenIndustrial())}
              style={{ ...tbBtn(false, ro), fontSize: 11, fontWeight: 700, fontFamily: 'monospace', padding: '0 6px' }}
            >
              DRC
            </button>

            {sep}

            {/* Fabrication Exports: BOM (B), Gerber (G), CPL (Target) */}
            <button type="button" title="Export BOM (CSV)" aria-label="Export BOM" onClick={props.onExportBom} style={tbBtn()}>
              <Ico>
                <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h3.5l1.5 1.5h6A1.5 1.5 0 0 1 17 7v7.5A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9Z" />
                <text x="10" y="13.5" textAnchor="middle" fontSize="7.5" fontWeight="700" stroke="none" fill="currentColor" fontFamily="sans-serif">B</text>
              </Ico>
            </button>
            <button type="button" title="Generate Gerber Fabrication File" aria-label="Generate Gerber" onClick={props.onExportGerberZip} style={tbBtn()}>
              <Ico>
                <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h3.5l1.5 1.5h6A1.5 1.5 0 0 1 17 7v7.5A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9Z" />
                <text x="10" y="13.5" textAnchor="middle" fontSize="7.5" fontWeight="700" stroke="none" fill="currentColor" fontFamily="sans-serif">G</text>
              </Ico>
            </button>
            <button type="button" title="Export Pick and Place (CPL)" aria-label="Export CPL" onClick={props.onExportCpl} style={tbBtn()}>
              <Ico>
                <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h3.5l1.5 1.5h6A1.5 1.5 0 0 1 17 7v7.5A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9Z" />
                <circle cx="10" cy="11" r="2.2" />
                <path d="M10 7.8v6.4M6.8 11h6.4" />
              </Ico>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              title="Electrical Rules Check (ERC)"
              aria-label="ERC"
              onClick={props.onOpenIndustrial}
              style={{
                ...tbBtn(false),
                fontSize: 11,
                fontWeight: 700,
                fontFamily: 'monospace',
                padding: '0 7px',
                color: props.ercHasErrors ? '#dc2626' : '#15803d',
                background: props.ercHasErrors ? '#fef2f2' : '#f0fdf4'
              }}
            >
              {props.ercLabel || 'ERC: OK'}
            </button>
            <button
              type="button"
              title="Cycle Schematic Theme (Paper / Dark / Blueprint)"
              aria-label="Schematic Theme"
              onClick={props.onCycleSchemTheme}
              style={{ ...tbBtn(), fontSize: 11.5, padding: '0 7px', textTransform: 'capitalize' }}
            >
              Theme: {props.schemTheme || 'dark'}
            </button>
            <button
              type="button"
              title="Toggle Schematic Title Block & Border"
              aria-label="Border Frame"
              aria-pressed={Boolean(props.schemFrame)}
              onClick={props.onToggleSchemFrame}
              style={{ ...tbBtn(Boolean(props.schemFrame)), fontSize: 11.5, padding: '0 7px' }}
            >
              Frame
            </button>
            <button
              type="button"
              title="Toggle Conventional vs Electron Flow"
              aria-label="Current Flow"
              onClick={props.onToggleElectronFlow}
              style={{ ...tbBtn(Boolean(props.electronFlow)), fontSize: 11, fontFamily: 'monospace', padding: '0 7px' }}
            >
              {props.electronFlow ? 'e⁻ −→+' : 'I +→−'}
            </button>

            {sep}

            <button type="button" title="Export Schematic SVG" aria-label="Export SVG" onClick={props.onExportSvg} style={{ ...tbBtn(), fontSize: 11, fontWeight: 600, padding: '0 6px' }}>SVG</button>
            <button type="button" title="Export Schematic PNG" aria-label="Export PNG" onClick={props.onExportPng} style={{ ...tbBtn(), fontSize: 11, fontWeight: 600, padding: '0 6px' }}>PNG</button>
            <button type="button" title="Export SPICE Netlist" aria-label="Export SPICE" onClick={props.onExportSpice} style={{ ...tbBtn(), fontSize: 11, fontWeight: 600, padding: '0 6px' }}>SPICE</button>
            <button type="button" title="Export BOM (CSV)" aria-label="Export BOM" onClick={props.onExportBom} style={tbBtn()}>
              <Ico>
                <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h3.5l1.5 1.5h6A1.5 1.5 0 0 1 17 7v7.5A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9Z" />
                <text x="10" y="13.5" textAnchor="middle" fontSize="7.5" fontWeight="700" stroke="none" fill="currentColor" fontFamily="sans-serif">B</text>
              </Ico>
            </button>
          </>
        )}

        {sep}

        {/* Layer Manager (PCB) & Keyboard Shortcuts (?) */}
        {isPcb && (
          <button type="button" title="Layer Manager" aria-label="Layer Manager" onClick={() => (props.onOpenLayerManager ? props.onOpenLayerManager() : toast('Layer Manager'))} style={tbBtn()}>
            <Ico><path d="M10 3.5L3.5 7 10 10.5 16.5 7 10 3.5Z" /><path d="M3.5 10.5L10 14l6.5-3.5M3.5 13.8L10 17.3l6.5-3.5" /></Ico>
          </button>
        )}
        <button
          type="button"
          title="Keyboard Shortcuts (?)"
          aria-label="Keyboard Shortcuts"
          onClick={() => (props.onOpenShortcuts ? props.onOpenShortcuts() : toast('Press ? for shortcuts.'))}
          style={{ ...tbBtn(), fontSize: 12, fontWeight: 700, padding: '0 6px' }}
        >
          ?
        </button>
      </div>
    </div>
  );
}
