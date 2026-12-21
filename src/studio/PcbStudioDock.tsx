/* Floating, Draggable, Collapsible EasyEDA Windows over the PCB Canvas:
 * 1. "PCB Tools" (19 monochrome CAD SVG icons, starts minimized bar with □ expand)
 * 2. "Layers and Objects" (All / Copper / Non-Copper / Object tabs, starts minimized bar with 📌 ⚙ □)
 * 3. Exact 21-Row EasyEDA "Layer Manager" Modal (rows 1..21 including BottomAssembly..DRCError,
 *    ComponentShapeLayer 40% transparency, Ratlines blank transparency, Copper Layer selector).
 */
import { reportCaughtError } from './error-reporting.ts';
import { useEffect, useRef, useState } from 'react';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import { PCB_LAYER_PALETTE, STATUS_STYLES } from './a11y-palette.ts';
import { menuIndexForKey, tabIndexForKey } from './a11y-popup.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { ToolSession, toolKindForUiTool } from './tool-state-machine.ts';

export interface PcbStudioDockProps {
  traceTool: 'none' | 'top' | 'bottom';
  setTraceTool: (t: 'none' | 'top' | 'bottom') => void;
  measuring: boolean;
  setMeasuring: (m: boolean) => void;
  showTop: boolean;
  setShowTop: (v: boolean) => void;
  showBottom: boolean;
  setShowBottom: (v: boolean) => void;
  showSilk: boolean;
  setShowSilk: (v: boolean) => void;
  showRatsnest: boolean;
  setShowRatsnest: (v: boolean) => void;
  outlinePreset: PcbOutlinePresetId;
  setOutlinePreset: (p: PcbOutlinePresetId) => void;
  onImportLogo: () => void;
  darkStudio?: boolean;
  lightMode?: boolean;
  defaultToolsMin?: boolean;
  defaultLayersMin?: boolean;
  openLayerManagerSignal?: number;
  onLayerExtraChange?: (extra: Record<string, boolean>) => void;
  onObjectVisChange?: (obj: Record<string, { selected: boolean; visible: boolean }>) => void;
  onToast?: (msg: string) => void;
  /** Workspace/project identity so dock pane selection is restored per workspace (0796). */
  workspaceKey?: string;
}

type LayerTab = 'all' | 'copper' | 'non-copper' | 'object';

const LAYER_TABS: ReadonlyArray<{ id: LayerTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'copper', label: 'Copper' },
  { id: 'non-copper', label: 'Non-Copper' },
  { id: 'object', label: 'Object' }
];

interface StoredDockState {
  activeToolId?: string;
  layerTab?: LayerTab;
  toolsMin?: boolean;
  layersMin?: boolean;
}

function dockStorageKey(workspaceKey: string): string {
  return `schemarick:pcb-dock:v1:${workspaceKey || 'default'}`;
}

function loadDockState(workspaceKey: string): StoredDockState {
  try {
    const raw = localStorage.getItem(dockStorageKey(workspaceKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: StoredDockState = {};
    if (typeof parsed.activeToolId === 'string') out.activeToolId = parsed.activeToolId;
    if (LAYER_TABS.some((t) => t.id === parsed.layerTab)) out.layerTab = parsed.layerTab as LayerTab;
    if (typeof parsed.toolsMin === 'boolean') out.toolsMin = parsed.toolsMin;
    if (typeof parsed.layersMin === 'boolean') out.layersMin = parsed.layersMin;
    return out;
  } catch {
    return {};
  }
}

function saveDockState(workspaceKey: string, state: StoredDockState): void {
  try {
    localStorage.setItem(dockStorageKey(workspaceKey), JSON.stringify(state));
  } catch (caught) { reportCaughtError('studio-PcbStudioDock', caught); /* quota or privacy mode: dock state simply is not persisted */ }
}

interface LayerDef {
  num: number;
  id: string;
  name: string;
  type: 'Signal' | 'Non-Signal' | 'Other';
  kind: 'copper' | 'non-copper';
  color: string;
  defaultVisible: boolean;
  defaultTransparency: number | null; // null = Ratlines blank cell
}

export const EASYEDA_21_LAYERS: ReadonlyArray<LayerDef> = [
  { num: 1, id: 'top', name: 'TopLayer', type: 'Signal', kind: 'copper', color: PCB_LAYER_PALETTE.light.topCopper, defaultVisible: true, defaultTransparency: 0 },
  { num: 2, id: 'bottom', name: 'BottomLayer', type: 'Signal', kind: 'copper', color: PCB_LAYER_PALETTE.light.bottomCopper, defaultVisible: true, defaultTransparency: 0 },
  { num: 3, id: 'silk', name: 'TopSilkLayer', type: 'Non-Signal', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.topSilk, defaultVisible: true, defaultTransparency: 0 },
  { num: 4, id: 'bottomSilk', name: 'BottomSilkLayer', type: 'Non-Signal', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.bottomSilk, defaultVisible: true, defaultTransparency: 0 },
  { num: 5, id: 'topPaste', name: 'TopPasteMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.paste, defaultVisible: true, defaultTransparency: 0 },
  { num: 6, id: 'bottomPaste', name: 'BottomPasteMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: '#800000', defaultVisible: true, defaultTransparency: 0 },
  { num: 7, id: 'topMask', name: 'TopSolderMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.solderMask, defaultVisible: true, defaultTransparency: 0 },
  { num: 8, id: 'bottomMask', name: 'BottomSolderMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: '#00CCFF', defaultVisible: true, defaultTransparency: 0 },
  { num: 9, id: 'rats', name: 'Ratlines', type: 'Other', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.ratsnest, defaultVisible: true, defaultTransparency: null },
  { num: 10, id: 'outline', name: 'BoardOutLine', type: 'Other', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.edgeCuts, defaultVisible: true, defaultTransparency: 0 },
  { num: 11, id: 'multi', name: 'Multi-Layer', type: 'Signal', kind: 'copper', color: '#C0C0C0', defaultVisible: true, defaultTransparency: 0 },
  { num: 12, id: 'doc', name: 'Document', type: 'Other', kind: 'non-copper', color: '#4B5563', defaultVisible: true, defaultTransparency: 0 },
  { num: 13, id: 'topAsm', name: 'TopAssembly', type: 'Other', kind: 'non-copper', color: '#33CC99', defaultVisible: true, defaultTransparency: 0 },
  { num: 14, id: 'bottomAsm', name: 'BottomAssembly', type: 'Other', kind: 'non-copper', color: '#5555FF', defaultVisible: false, defaultTransparency: 0 },
  { num: 15, id: 'mechanical', name: 'Mechanical', type: 'Other', kind: 'non-copper', color: '#F022F0', defaultVisible: false, defaultTransparency: 0 },
  { num: 16, id: 'model3d', name: '3DModel', type: 'Other', kind: 'non-copper', color: '#66CCFF', defaultVisible: false, defaultTransparency: 0 },
  { num: 17, id: 'compShape', name: 'ComponentShapeLayer', type: 'Other', kind: 'non-copper', color: '#00CCCC', defaultVisible: false, defaultTransparency: 40 },
  { num: 18, id: 'leadShape', name: 'LeadShapeLayer', type: 'Other', kind: 'non-copper', color: '#CC9999', defaultVisible: false, defaultTransparency: 0 },
  { num: 19, id: 'compMark', name: 'ComponentMarkingLayer', type: 'Other', kind: 'non-copper', color: '#66FFCC', defaultVisible: false, defaultTransparency: 0 },
  { num: 20, id: 'hole', name: 'Hole', type: 'Other', kind: 'non-copper', color: PCB_LAYER_PALETTE.light.drill, defaultVisible: true, defaultTransparency: 0 },
  { num: 21, id: 'drcError', name: 'DRCError', type: 'Other', kind: 'non-copper', color: STATUS_STYLES.error.lightColor, defaultVisible: true, defaultTransparency: 0 }
];

const OBJECT_LABELS: ReadonlyArray<[string, string]> = [
  ['all', 'All'],
  ['component', 'Component'],
  ['prefix', 'Prefix'],
  ['name', 'Name'],
  ['track', 'Track'],
  ['pad', 'Pad'],
  ['via', 'Via'],
  ['hole', 'Hole'],
  ['copperArea', 'Copper Area'],
  ['circle', 'Circle'],
  ['arc', 'Arc'],
  ['solidRegion', 'Solid Region'],
  ['text', 'Text'],
  ['image', 'Image'],
  ['rect', 'Rect'],
  ['dimension', 'Dimension'],
  ['protractor', 'Protractor']
];

interface PcbToolDef {
  id: string;
  title: string;
}

const PCB_TOOL_BUTTONS: ReadonlyArray<PcbToolDef> = [
  // Row 1 (10 icons matching EasyEDA PCB Tools UI)
  { id: 'track', title: 'Track (W)' },
  { id: 'pad', title: 'Pad (P)' },
  { id: 'via', title: 'Via (V)' },
  { id: 'text', title: 'Text (T)' },
  { id: 'arc-center', title: 'Arc (Center)' },
  { id: 'arc-3pt', title: 'Arc (3-Point)' },
  { id: 'circle', title: 'Circle' },
  { id: 'drag', title: 'Drag / Move' },
  { id: 'hole', title: 'Hole' },
  { id: 'image', title: 'Image / Logo' },
  // Row 2 (9 icons matching EasyEDA PCB Tools UI)
  { id: 'origin', title: 'Canvas Origin' },
  { id: 'protract', title: 'Protractor' },
  { id: 'connect', title: 'Connect Pad to Pad' },
  { id: 'copper', title: 'Copper Area (E)' },
  { id: 'solid', title: 'Solid Region' },
  { id: 'dim', title: 'Dimension (N)' },
  { id: 'rect', title: 'Rect' },
  { id: 'group', title: 'Group / Ungroup' },
  { id: 'frame', title: 'Sheet Frame / Title Block' }
];

function PcbToolIcon({ id }: { id: string }) {
  const s = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.55, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (id) {
    case 'track':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="5.5" cy="7" r="2.1" />
          <circle cx="18.5" cy="17.5" r="2.1" />
          <path d="M7.6 7H12v10.5h4.4" />
        </svg>
      );
    case 'pad':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="12" cy="12" r="6.2" strokeWidth="3.8" />
        </svg>
      );
    case 'via':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="9.5" cy="9.5" r="4" strokeWidth="2" />
          <path d="M13.5 9.5H20M9.5 13.5V20" strokeWidth="2.1" />
        </svg>
      );
    case 'text':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M5.5 7.5V5.5h13v2h-1.8c-.4-1-.9-1.2-2.2-1.2h-1.3v11.2c0 1 .4 1.3 1.5 1.3h.6v1.2H8.7v-1.2h.6c1.1 0 1.5-.3 1.5-1.3V6.3H9.5c-1.3 0-1.8.2-2.2 1.2H5.5Z" strokeWidth="1.35" />
        </svg>
      );
    case 'arc-center':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M12 19.5A7.5 7.5 0 1 1 19.5 12" />
          <path d="M12 12v7.5M12 12h7.5" strokeDasharray="2.2 2" strokeWidth="1.3" />
        </svg>
      );
    case 'arc-3pt':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M12 19.5A7.5 7.5 0 1 1 19.3 10.5" />
          <path d="M12 12v7.5" strokeDasharray="2 2" strokeWidth="1.3" />
          <circle cx="12" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'circle':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" />
        </svg>
      );
    case 'drag':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M8.5 12V6.5a1.1 1.1 0 0 1 2.2 0V11M10.7 10.5V5.2a1.1 1.1 0 0 1 2.2 0V10.5M12.9 10.8V6.2a1.1 1.1 0 0 1 2.2 0V11.2M15.1 11.4V8.5a1.1 1.1 0 0 1 2.2 0v5.3c0 3.3-2.2 5.7-5.4 5.7-2.6 0-4.4-1.4-5.7-3.8l-1.4-2.4a1.1 1.1 0 0 1 1.8-1.2l1.9 1.7V12" strokeWidth="1.4" />
        </svg>
      );
    case 'hole':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="12" cy="12" r="5.2" />
          <path d="M5 5l3.3 3.3M19 5l-3.3 3.3M5 19l3.3-3.3M19 19l-3.3-3.3" />
        </svg>
      );
    case 'image':
      return (
        <svg {...s} aria-hidden="true">
          <rect x="4" y="6" width="16" height="12.5" rx="0.8" />
          <circle cx="15.5" cy="10" r="1.3" fill="currentColor" stroke="none" />
          <path d="M4.5 16l4.8-5 3.6 3.7 2.4-2.2 4.2 3.8" />
        </svg>
      );
    case 'origin':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="6.5" cy="6.5" r="1.5" fill="currentColor" stroke="none" />
          <path d="M6.5 6.5h12.5M16.5 4.3l2.6 2.2-2.6 2.2M6.5 6.5v12.5M4.3 16.5l2.2 2.6 2.2-2.6" />
        </svg>
      );
    case 'protract':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M19 18H5.5L16.5 7" />
          <path d="M10.5 18a5 5 0 0 0-1.6-3.7" />
        </svg>
      );
    case 'connect':
      return (
        <svg {...s} aria-hidden="true">
          <circle cx="6" cy="6.5" r="2.1" />
          <circle cx="18" cy="17.5" r="2.1" />
          <path d="M7.8 8.2l8.4 7.6" strokeDasharray="2.8 2.2" />
        </svg>
      );
    case 'copper':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M5 12h4.5V6.5h9.5V13h-3.5v5.5H5V12Z" strokeDasharray="2.4 1.8" />
        </svg>
      );
    case 'solid':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M5 11.5h4.5V6.5h9.5V18.5H5v-7Z" />
        </svg>
      );
    case 'dim':
      return (
        <svg {...s} aria-hidden="true">
          <path d="M8.5 10l5.5 5.5M10.8 7.5l5.5 5.5M5 19l5-5M5 15.8V19h3.2M19 5l-5 5M15.8 5H19v3.2" />
        </svg>
      );
    case 'rect':
      return (
        <svg {...s} aria-hidden="true">
          <rect x="5" y="6" width="14" height="12.5" />
        </svg>
      );
    case 'group':
      return (
        <svg {...s} aria-hidden="true">
          <rect x="7.5" y="7.5" width="7.2" height="7.2" />
          <rect x="10.2" y="10.2" width="7.2" height="7.2" />
          <rect x="4.5" y="4.5" width="2.2" height="2.2" />
          <rect x="17.3" y="4.5" width="2.2" height="2.2" />
          <rect x="4.5" y="17.3" width="2.2" height="2.2" />
          <rect x="17.3" y="17.3" width="2.2" height="2.2" />
        </svg>
      );
    case 'frame':
    default:
      return (
        <svg {...s} aria-hidden="true">
          <rect x="4" y="6" width="16" height="12.5" />
          <path d="M12 13h8M12 13v5.5M16 13v5.5M12 15.8h8" strokeWidth="1.25" />
        </svg>
      );
  }
}

function EyeSvg({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <svg width="16" height="12" viewBox="0 0 20 14" fill="none" aria-hidden="true">
      <path d="M1.5 7C3.5 3.3 6.5 1.8 10 1.8S16.5 3.3 18.5 7c-2 3.7-5 5.2-8.5 5.2S3.5 10.7 1.5 7Z" fill="#e5e7eb" stroke="#4b5563" strokeWidth="1.4" />
      <circle cx="10" cy="7" r="2.7" fill="#374151" />
      <circle cx="9.2" cy="6.2" r="0.8" fill="#ffffff" />
    </svg>
  );
}

export default function PcbStudioDock({
  traceTool,
  setTraceTool,
  measuring,
  setMeasuring,
  showTop,
  setShowTop,
  showBottom,
  setShowBottom,
  showSilk,
  setShowSilk,
  showRatsnest,
  setShowRatsnest,
  onImportLogo,
  defaultToolsMin = true,
  defaultLayersMin = true,
  openLayerManagerSignal = 0,
  onLayerExtraChange,
  onObjectVisChange,
  onToast,
  workspaceKey = 'default'
}: PcbStudioDockProps) {
  const [initialDock] = useState(() => loadDockState(workspaceKey));
  const [toolsMin, setToolsMin] = useState(initialDock.toolsMin ?? defaultToolsMin);
  const [layersMin, setLayersMin] = useState(initialDock.layersMin ?? defaultLayersMin);
  const [layersPinned, setLayersPinned] = useState(true);
  const [layerTab, setLayerTab] = useState<LayerTab>(initialDock.layerTab ?? 'all');
  const [activeToolId, setActiveToolId] = useState<string>(initialDock.activeToolId ?? 'select');
  /* 0037: one explicit gesture machine per tool; switching tools cancels the previous one. */
  const [toolSession] = useState(() => new ToolSession());
  const [layerMgrOpen, setLayerMgrOpen] = useState(false);
  const [copperLayerCount, setCopperLayerCount] = useState('2');
  const layerTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const layerMgrRef = useRef<HTMLDivElement | null>(null);

  const [toolsPos, setToolsPos] = useState({ x: 96, y: 12 });
  const [layersPos, setLayersPos] = useState({ x: 468, y: 12 });
  const dragRef = useRef<{ target: 'tools' | 'layers'; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [extraVis, setExtraVis] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    EASYEDA_21_LAYERS.forEach((l) => { init[l.id] = l.defaultVisible; });
    return init;
  });
  const [layerColors, setLayerColors] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    EASYEDA_21_LAYERS.forEach((l) => { init[l.id] = l.color; });
    return init;
  });
  const [layerTrans, setLayerTrans] = useState<Record<string, number | null>>(() => {
    const init: Record<string, number | null> = {};
    EASYEDA_21_LAYERS.forEach((l) => { init[l.id] = l.defaultTransparency; });
    return init;
  });

  const [objectVis, setObjectVis] = useState<Record<string, { selected: boolean; visible: boolean }>>({
    all: { selected: true, visible: true },
    component: { selected: true, visible: true },
    prefix: { selected: true, visible: true },
    name: { selected: true, visible: false },
    track: { selected: true, visible: true },
    pad: { selected: true, visible: true },
    via: { selected: true, visible: true },
    hole: { selected: true, visible: true },
    copperArea: { selected: true, visible: true },
    circle: { selected: true, visible: true },
    arc: { selected: true, visible: true },
    solidRegion: { selected: true, visible: true },
    text: { selected: true, visible: true },
    image: { selected: true, visible: true },
    rect: { selected: true, visible: true },
    dimension: { selected: true, visible: true },
    protractor: { selected: true, visible: true }
  });

  useEffect(() => {
    if (openLayerManagerSignal > 0) setLayerMgrOpen(true);
  }, [openLayerManagerSignal]);

  /* 0796: persist the active dock pane per workspace so switching files/views does not reset it. */
  useEffect(() => {
    saveDockState(workspaceKey, { activeToolId, layerTab, toolsMin, layersMin });
  }, [workspaceKey, activeToolId, layerTab, toolsMin, layersMin]);

  useDialogA11y(layerMgrRef, () => setLayerMgrOpen(false), layerMgrOpen);

  /* 0792: lock background canvas scrolling while the layer manager is open. */
  useModalScrollLock(layerMgrOpen);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const nx = Math.max(4, d.origX + (e.clientX - d.startX));
      const ny = Math.max(4, d.origY + (e.clientY - d.startY));
      if (d.target === 'tools') setToolsPos({ x: nx, y: ny });
      else setLayersPos({ x: nx, y: ny });
    };
    const onUp = () => { dragRef.current = null; };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, []);

  const startDrag = (target: 'tools' | 'layers', e: { target: unknown; clientX: number; clientY: number }) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const pos = target === 'tools' ? toolsPos : layersPos;
    dragRef.current = { target, startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
  };

  const getLayerVisible = (id: string): boolean => {
    if (id === 'top') return showTop;
    if (id === 'bottom') return showBottom;
    if (id === 'silk') return showSilk;
    if (id === 'rats') return showRatsnest;
    return Boolean(extraVis[id]);
  };

  const toggleLayerVisible = (id: string) => {
    if (id === 'top') { setShowTop(!showTop); return; }
    if (id === 'bottom') { setShowBottom(!showBottom); return; }
    if (id === 'silk') { setShowSilk(!showSilk); return; }
    if (id === 'rats') { setShowRatsnest(!showRatsnest); return; }
    setExtraVis((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (onLayerExtraChange) onLayerExtraChange(next);
      return next;
    });
  };

  const activeLayer: 'top' | 'bottom' = traceTool === 'bottom' ? 'bottom' : 'top';
  const visibleLayers = EASYEDA_21_LAYERS.filter((l) => layerTab === 'all' || l.kind === layerTab);

  const handleToolClick = (id: string, title: string) => {
    setActiveToolId(id);
    const toolKind = toolKindForUiTool(id);
    if (toolKind) {
      const cancelled = toolSession.activate(toolKind);
      if (cancelled.length > 0 && onToast) onToast(`Cancelled in-progress ${cancelled[0]?.tool ?? 'tool'} gesture.`);
    } else {
      toolSession.deactivate();
    }
    if (id === 'track') { setTraceTool('top'); setMeasuring(false); }
    else if (id === 'via') { setTraceTool('bottom'); setMeasuring(false); }
    else if (id === 'measure' || id === 'dim') { setMeasuring(!measuring); setTraceTool('none'); }
    else if (id === 'image') { onImportLogo(); }
    else if (id === 'select') { setTraceTool('none'); setMeasuring(false); }
    else if (onToast) onToast(`Active PCB tool: ${title}`);
  };

  const isLightHex = (hex: string) => {
    const h = hex.replace('#', '');
    if (h.length !== 6) return false;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 148;
  };

  return (
    <>
      {/* 1. Floating Draggable "PCB Tools" Window (Exact EasyEDA 2x10 Rounded UI) */}
      <div
        role="region"
        aria-label="PCB Tools"
        style={{
          position: 'absolute',
          left: toolsPos.x,
          top: toolsPos.y,
          width: toolsMin ? 228 : 332,
          background: '#ffffff',
          color: '#262626',
          border: '1px solid #c6c6c6',
          borderRadius: 6,
          boxShadow: '0 4px 16px rgba(0,0,0,0.42)',
          zIndex: 35,
          userSelect: 'none',
          overflow: 'hidden',
          fontSize: 12.5,
          colorScheme: 'light'
        }}
      >
        <div
          onPointerDown={(e: { target: unknown; clientX: number; clientY: number }) => startDrag('tools', e)}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '5px 10px', background: '#efefef', borderBottom: toolsMin ? 'none' : '1px solid #d8d8d8',
            cursor: 'move', fontWeight: 400, fontSize: 13, color: '#262626'
          }}
        >
          <span>PCB Tools</span>
          <button
            type="button"
            aria-label={toolsMin ? 'Expand PCB Tools' : 'Minimize PCB Tools'}
            title={toolsMin ? 'Expand' : 'Minimize'}
            onClick={() => setToolsMin((v) => !v)}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#595959', fontSize: 13, padding: '0 2px', lineHeight: 1 }}
          >
            {toolsMin ? '□' : '—'}
          </button>
        </div>

        {!toolsMin && (
          <div style={{
            padding: '9px 10px 10px',
            display: 'grid',
            gridTemplateColumns: 'repeat(10, 1fr)',
            gap: '6px 4px',
            background: '#ffffff'
          }}>
            {PCB_TOOL_BUTTONS.map((tool) => {
              const active =
                (tool.id === 'track' && traceTool === 'top') ||
                (tool.id === 'via' && traceTool === 'bottom') ||
                (tool.id === 'dim' && measuring) ||
                activeToolId === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  title={tool.title}
                  aria-label={tool.title}
                  aria-pressed={active}
                  onClick={() => handleToolClick(tool.id, tool.title)}
                  style={{
                    width: 28,
                    height: 28,
                    border: active ? '1px solid #3b82f6' : '1px solid transparent',
                    borderRadius: 3,
                    background: active ? '#eaf2ff' : 'transparent',
                    color: active ? '#1d4ed8' : '#262626',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <PcbToolIcon id={tool.id} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Floating Draggable "Layers and Objects" Window */}
      <div
        role="region"
        aria-label="Layers and Objects"
        style={{
          position: 'absolute',
          left: layersPos.x,
          top: layersPos.y,
          width: layersMin ? 200 : 254,
          background: '#f7f7f7',
          color: '#262626',
          border: '1px solid #b8b8b8',
          borderRadius: 2,
          boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
          zIndex: 35,
          userSelect: 'none',
          overflow: 'hidden',
          fontSize: 12,
          colorScheme: 'light'
        }}
      >
        <div
          onPointerDown={(e: { target: unknown; clientX: number; clientY: number }) => startDrag('layers', e)}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '5px 8px', background: '#ebebeb', borderBottom: layersMin ? 'none' : '1px solid #d4d4d4',
            cursor: 'move', fontWeight: 400, fontSize: 12, color: '#262626'
          }}
        >
          <span>Layers and Objects</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <button
              type="button"
              aria-label="Pin Layers and Objects"
              title="Pin window"
              onClick={() => setLayersPinned((v) => !v)}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: layersPinned ? '#4b5563' : '#9ca3af', padding: 1, display: 'inline-flex' }}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M9.8 2.2l4 4-1.2 1.2-1-.3-2.3 2.3.5 2-1 1-2.5-2.5-3.4 3.4-.9-.9 3.4-3.4L3 6.5l1-1 2 .5 2.3-2.3-.3-1 1.8-.5Z" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Open Layer Manager"
              title="Layer Manager…"
              onClick={() => setLayerMgrOpen(true)}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#4b5563', padding: 1, display: 'inline-flex' }}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <circle cx="8" cy="8" r="2.2" />
                <path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              aria-label={layersMin ? 'Expand Layers and Objects' : 'Minimize Layers and Objects'}
              title={layersMin ? 'Expand' : 'Minimize'}
              onClick={() => setLayersMin((v) => !v)}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#4b5563', fontSize: 12, padding: '0 2px', lineHeight: 1 }}
            >
              {layersMin ? '□' : '—'}
            </button>
          </div>
        </div>

        {!layersMin && (
          <div style={{ background: '#ffffff', position: 'relative' }}>
            <div role="tablist" aria-label="Layer categories" style={{ display: 'flex', borderBottom: '1px solid #d4d4d4', fontSize: 11.5, background: '#e4e4e4' }}>
              {LAYER_TABS.map(({ id, label }, index) => {
                const active = layerTab === id;
                return (
                  <button
                    key={id}
                    ref={(el: HTMLButtonElement | null) => { layerTabRefs.current[id] = el; }}
                    type="button"
                    role="tab"
                    id={`pcb-layer-tab-${id}`}
                    aria-selected={active}
                    aria-controls={`pcb-layer-panel-${id}`}
                    tabIndex={active ? 0 : -1}
                    onKeyDown={(e: { key: string; preventDefault: () => void }) => {
                      const nextIndex = tabIndexForKey(index, LAYER_TABS.length, e.key, 'horizontal');
                      if (nextIndex == null) return;
                      e.preventDefault();
                      const next = LAYER_TABS[nextIndex];
                      if (!next) return;
                      setLayerTab(next.id);
                      layerTabRefs.current[next.id]?.focus();
                    }}
                    onClick={() => setLayerTab(id)}
                    style={{
                      flex: id === 'non-copper' ? 1.45 : 1,
                      padding: '6px 4px',
                      border: 'none',
                      borderRight: '1px solid #d4d4d4',
                      cursor: 'pointer',
                      background: active ? '#ffffff' : '#e4e4e4',
                      color: active ? '#2563eb' : '#262626',
                      fontWeight: active ? 700 : 400,
                      marginBottom: active ? -1 : 0
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div role="tabpanel" id={`pcb-layer-panel-${layerTab}`} aria-labelledby={`pcb-layer-tab-${layerTab}`} tabIndex={0}>

            {layerTab === 'object' ? (
              <div style={{ maxHeight: 432, overflowY: 'auto', background: '#ffffff', padding: '4px 4px 10px' }}>
                {OBJECT_LABELS.map(([id, label], idx) => {
                  const st = objectVis[id] ?? { selected: true, visible: true };
                  const isAllRow = id === 'all';
                  return (
                    <div
                      key={id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        height: isAllRow ? 28 : 24,
                        borderBottom: isAllRow ? '1.5px solid #4b5563' : 'none',
                        marginBottom: isAllRow ? 1 : 0
                      }}
                    >
                      {/* Left white check column */}
                      <button
                        type="button"
                        aria-label={`Toggle ${label} selectable`}
                        onClick={() => {
                          if (isAllRow) {
                            const nextSel = !st.selected;
                            setObjectVis((prev) => {
                              const next: Record<string, { selected: boolean; visible: boolean }> = {};
                              OBJECT_LABELS.forEach(([k]) => {
                                next[k] = { ...(prev[k] ?? { selected: true, visible: true }), selected: nextSel };
                              });
                              if (onObjectVisChange) onObjectVisChange(next);
                              return next;
                            });
                          } else {
                            setObjectVis((prev) => {
                              const next = { ...prev, [id]: { ...st, selected: !st.selected } };
                              if (onObjectVisChange) onObjectVisChange(next);
                              return next;
                            });
                          }
                        }}
                        style={{
                          width: 32,
                          height: '100%',
                          border: 'none',
                          background: '#ffffff',
                          cursor: 'pointer',
                          padding: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        {st.selected && (
                          <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="#1f2329" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2.5 7.5l3 3 6-6.5" />
                          </svg>
                        )}
                      </button>

                      {/* Right #dcdcdc grey eye + label column */}
                      <div
                        style={{
                          flex: 1,
                          height: '100%',
                          background: '#dcdcdc',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          paddingLeft: 8,
                          paddingRight: 8,
                          borderTop: idx === 1 ? 'none' : undefined
                        }}
                      >
                        <button
                          type="button"
                          aria-label={isAllRow ? 'Toggle all objects visibility' : `Toggle ${label} visibility`}
                          onClick={() => {
                            if (isAllRow) {
                              const nextVis = !st.visible;
                              setObjectVis((prev) => {
                                const next: Record<string, { selected: boolean; visible: boolean }> = {};
                                OBJECT_LABELS.forEach(([k]) => {
                                  next[k] = { ...(prev[k] ?? { selected: true, visible: true }), visible: nextVis };
                                });
                                if (onObjectVisChange) onObjectVisChange(next);
                                return next;
                              });
                            } else {
                              setObjectVis((prev) => {
                                const next = { ...prev, [id]: { ...st, visible: !st.visible } };
                                if (onObjectVisChange) onObjectVisChange(next);
                                return next;
                              });
                            }
                          }}
                          style={{
                            width: 22,
                            height: 20,
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          {!isAllRow && <EyeSvg visible={st.visible} />}
                        </button>
                        <span style={{ fontSize: 12, color: '#1f2329' }}>{label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ maxHeight: 330, overflowY: 'auto' }}>
                {visibleLayers.map((l) => {
                  const on = getLayerVisible(l.id);
                  const isAct = (l.id === 'top' && activeLayer === 'top') || (l.id === 'bottom' && activeLayer === 'bottom');
                  return (
                    <div
                      key={l.id}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 7, padding: '4px 8px',
                        borderBottom: '1px solid #f0f0f0',
                        background: isAct ? '#eaf2ff' : '#ffffff'
                      }}
                    >
                      <button
                        type="button"
                        disabled={l.id !== 'top' && l.id !== 'bottom'}
                        aria-pressed={isAct}
                        aria-label={l.id === 'top' || l.id === 'bottom' ? `Set active layer ${l.name}` : `${l.name} layer swatch`}
                        title={l.id === 'top' || l.id === 'bottom' ? `Draw on ${l.name}` : undefined}
                        onClick={() => { if (l.id === 'top' || l.id === 'bottom') setTraceTool(l.id); }}
                        style={{ border: 'none', background: 'transparent', padding: 0, display: 'inline-flex', flexShrink: 0, cursor: l.id === 'top' || l.id === 'bottom' ? 'pointer' : 'default' }}
                      >
                        <span style={{
                          width: 18, height: 12, borderRadius: 2, background: layerColors[l.id] || l.color,
                          border: '1px solid #cccccc', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 8, color: isLightHex(layerColors[l.id] || l.color) ? '#111' : '#fff', flexShrink: 0
                        }}>
                          {isAct ? '✎' : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLayerVisible(l.id)}
                        title={on ? `Hide ${l.name}` : `Show ${l.name}`}
                        aria-label={on ? `Hide ${l.name}` : `Show ${l.name}`}
                        style={{
                          width: 20, height: 16, border: 'none', background: 'transparent', cursor: 'pointer',
                          padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}
                      >
                        <EyeSvg visible={on} />
                      </button>
                      <span style={{ fontSize: 11.5, color: '#262626', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.name}</span>
                    </div>
                  );
                })}
              </div>
            )}
            </div>

            {/* Subtle bottom-right EasyEDA resize grip */}
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ position: 'absolute', right: 2, bottom: 2, pointerEvents: 'none' }}>
              <path d="M11 3L3 11M11 6.5L6.5 11M11 9.5L9.5 11" stroke="#6b7280" strokeWidth="1.2" />
            </svg>
          </div>
        )}
      </div>

      {/* 3. Exact 21-Row EasyEDA "Layer Manager" Modal */}
      {layerMgrOpen && (
        <div
          ref={layerMgrRef}
          role="dialog"
          aria-modal="true"
          aria-label="Layer Manager"
          style={{
            position: 'fixed', inset: 0, zIndex: 1260, background: 'rgba(0,0,0,0.42)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
          onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) setLayerMgrOpen(false); }}
        >
          <div style={{
            width: 'min(760px, 95vw)', height: 'min(610px, 88vh)',
            background: '#ffffff', color: '#262626', border: '1px solid #b8b8b8', borderRadius: 4,
            boxShadow: '0 20px 56px rgba(0,0,0,0.42)', display: 'flex', flexDirection: 'column', overflow: 'hidden', fontSize: 13,
            colorScheme: 'light'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '8px 14px', background: '#f2f2f2', borderBottom: '1px solid #dadada', flexShrink: 0
            }}>
              <span style={{ fontWeight: 500, color: '#434343' }}>Layer Manager</span>
              <button
                type="button"
                aria-label="Close Layer Manager"
                onClick={() => setLayerMgrOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: '#595959', lineHeight: 1 }}
              >
                ✕
              </button>
            </div>

            {/* Copper Layer Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid #e0e0e0', flexShrink: 0 }}>
              <label htmlFor="pcb-copper-layers" style={{ color: '#262626', fontSize: 13 }}>Copper Layer:</label>
              <select
                id="pcb-copper-layers"
                value={copperLayerCount}
                onChange={(e: { target: { value: string } }) => setCopperLayerCount(e.target.value)}
                style={{
                  width: 170, height: 30, padding: '0 8px', border: '1px solid #cccccc',
                  borderRadius: 4, background: '#ffffff', color: '#1f2329', fontSize: 13
                }}
              >
                <option value="2">2</option>
                <option value="4">4</option>
                <option value="6">6</option>
              </select>
            </div>

            {/* 21-Row Layer Table */}
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {EASYEDA_21_LAYERS.map((l) => {
                    const checked = getLayerVisible(l.id);
                    const hex = layerColors[l.id] || l.color;
                    const trans = layerTrans[l.id];
                    const darkText = isLightHex(hex);
                    return (
                      <tr key={l.num} style={{ borderBottom: '1px solid #dcdcdc', height: 34 }}>
                        <td style={{ width: 38, textAlign: 'center', borderRight: '1px solid #dcdcdc', color: '#434343' }}>{l.num}</td>
                        <td style={{ width: 108, textAlign: 'center', borderRight: '1px solid #dcdcdc' }}>
                          <input
                            type="checkbox"
                            aria-label={`Toggle ${l.name} visibility`}
                            checked={checked}
                            onChange={() => toggleLayerVisible(l.id)}
                            style={{ width: 15, height: 15, accentColor: '#1677ff', cursor: 'pointer' }}
                          />
                        </td>
                        <td style={{ textAlign: 'center', borderRight: '1px solid #dcdcdc', color: '#262626', padding: '0 10px' }}>
                          {l.name}
                        </td>
                        <td style={{ width: 104, textAlign: 'center', borderRight: '1px solid #dcdcdc', color: '#262626' }}>
                          {l.type}
                        </td>
                        <td style={{ width: 136, textAlign: 'center', padding: '3px 10px' }}>
                          <span style={{
                            display: 'inline-block',
                            minWidth: 82,
                            padding: '3px 8px',
                            borderRadius: 2,
                            background: hex,
                            color: darkText ? '#111111' : '#ffffff',
                            border: hex.toUpperCase() === '#FFFFFF' ? '1px solid #d4d4d4' : 'none',
                            fontFamily: 'sans-serif',
                            fontSize: 12.5
                          }}>
                            {hex}
                          </span>
                        </td>
                        <td style={{ width: 120, textAlign: 'center', padding: '3px 10px' }}>
                          {trans !== null && (
                            <input
                              type="number"
                              aria-label={`${l.name} transparency`}
                              min={0}
                              max={100}
                              value={trans}
                              onChange={(e: { target: { value: string } }) => {
                                const val = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
                                setLayerTrans((prev) => ({ ...prev, [l.id]: val }));
                              }}
                              style={{
                                width: 64, height: 24, padding: '0 6px', textAlign: 'center',
                                border: '1px solid #cccccc', borderRadius: 3, fontSize: 12.5,
                                background: '#ffffff', color: '#1f2329', colorScheme: 'light'
                              }}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8,
              padding: '8px 14px', borderTop: '1px solid #e0e0e0', background: '#ffffff', flexShrink: 0
            }}>
              <button
                type="button"
                onClick={() => {
                  setLayerMgrOpen(false);
                  if (onToast) onToast(`Layer Manager settings applied (${copperLayerCount} copper layers, 21 layers configured).`);
                }}
                style={{
                  padding: '6px 18px', borderRadius: 4, border: 'none',
                  background: '#4d88ff', color: '#ffffff', fontSize: 13, cursor: 'pointer'
                }}
              >
                ✓ Setting
              </button>
              <button
                type="button"
                onClick={() => setLayerMgrOpen(false)}
                style={{
                  padding: '6px 18px', borderRadius: 4, border: 'none',
                  background: '#4d88ff', color: '#ffffff', fontSize: 13, cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                aria-label="Layer Manager Help"
                title="Layer Manager Help"
                onClick={() => onToast && onToast('Configure layer visibility, color hex, and transparency (0-100%).')}
                style={{
                  width: 22, height: 22, borderRadius: '50%', border: '2px solid #4d88ff',
                  background: '#ffffff', color: '#4d88ff', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                ?
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
