/* Floating, Draggable, Collapsible EasyEDA Windows over the PCB Canvas:
 * 1. "PCB Tools" (19 monochrome CAD SVG icons, starts minimized bar with □ expand)
 * 2. "Layers and Objects" (All / Copper / Non-Copper / Object tabs, starts minimized bar with 📌 ⚙ □)
 * 3. Exact 21-Row EasyEDA "Layer Manager" Modal (rows 1..21 including BottomAssembly..DRCError,
 *    ComponentShapeLayer 40% transparency, Ratlines blank transparency, Copper Layer selector).
 */
import { reportCaughtError } from './error-reporting.ts';
import { useEffect, useRef, useState } from 'react';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import { STATUS_STYLES } from './a11y-palette.ts';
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

const MACOS_LAYER_SWATCH_DARK: Readonly<Record<string, string>> = {
  top: '#FF453A',
  bottom: '#0A84FF',
  silk: '#FFD60A',
  bottomSilk: '#30D158',
  topPaste: '#98989D',
  bottomPaste: '#FF9F0A',
  topMask: '#BF5AF2',
  bottomMask: '#64D2FF',
  rats: '#5E5CE6',
  outline: '#FF375F',
  multi: '#D1D1D6',
  doc: '#40C8E0',
  topAsm: '#32D74B',
  bottomAsm: '#5E5CE6',
  mechanical: '#FF6482',
  model3d: '#64D2FF',
  compShape: '#40C8E0',
  leadShape: '#AC8E68',
  compMark: '#66D4CF',
  hole: '#AEAEB2',
  drcError: '#FF453A'
};

const MACOS_LAYER_SWATCH_LIGHT: Readonly<Record<string, string>> = {
  top: '#D70015',
  bottom: '#007AFF',
  silk: '#B28700',
  bottomSilk: '#248A3D',
  topPaste: '#636366',
  bottomPaste: '#C93400',
  topMask: '#8944AB',
  bottomMask: '#0071A4',
  rats: '#3634A3',
  outline: '#D30F45',
  multi: '#8E8E93',
  doc: '#0071A4',
  topAsm: '#248A3D',
  bottomAsm: '#3634A3',
  mechanical: '#C71F5A',
  model3d: '#0071A4',
  compShape: '#008299',
  leadShape: '#7F6545',
  compMark: '#0C817B',
  hole: '#636366',
  drcError: '#D70015'
};

export const EASYEDA_21_LAYERS: ReadonlyArray<LayerDef> = [
  { num: 1, id: 'top', name: 'TopLayer', type: 'Signal', kind: 'copper', color: MACOS_LAYER_SWATCH_DARK.top!, defaultVisible: true, defaultTransparency: 0 },
  { num: 2, id: 'bottom', name: 'BottomLayer', type: 'Signal', kind: 'copper', color: MACOS_LAYER_SWATCH_DARK.bottom!, defaultVisible: true, defaultTransparency: 0 },
  { num: 3, id: 'silk', name: 'TopSilkLayer', type: 'Non-Signal', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.silk!, defaultVisible: true, defaultTransparency: 0 },
  { num: 4, id: 'bottomSilk', name: 'BottomSilkLayer', type: 'Non-Signal', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.bottomSilk!, defaultVisible: true, defaultTransparency: 0 },
  { num: 5, id: 'topPaste', name: 'TopPasteMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.topPaste!, defaultVisible: true, defaultTransparency: 0 },
  { num: 6, id: 'bottomPaste', name: 'BottomPasteMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.bottomPaste!, defaultVisible: true, defaultTransparency: 0 },
  { num: 7, id: 'topMask', name: 'TopSolderMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.topMask!, defaultVisible: true, defaultTransparency: 0 },
  { num: 8, id: 'bottomMask', name: 'BottomSolderMaskLayer', type: 'Non-Signal', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.bottomMask!, defaultVisible: true, defaultTransparency: 0 },
  { num: 9, id: 'rats', name: 'Ratlines', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.rats!, defaultVisible: true, defaultTransparency: null },
  { num: 10, id: 'outline', name: 'BoardOutLine', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.outline!, defaultVisible: true, defaultTransparency: 0 },
  { num: 11, id: 'multi', name: 'Multi-Layer', type: 'Signal', kind: 'copper', color: MACOS_LAYER_SWATCH_DARK.multi!, defaultVisible: true, defaultTransparency: 0 },
  { num: 12, id: 'doc', name: 'Document', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.doc!, defaultVisible: true, defaultTransparency: 0 },
  { num: 13, id: 'topAsm', name: 'TopAssembly', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.topAsm!, defaultVisible: true, defaultTransparency: 0 },
  { num: 14, id: 'bottomAsm', name: 'BottomAssembly', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.bottomAsm!, defaultVisible: false, defaultTransparency: 0 },
  { num: 15, id: 'mechanical', name: 'Mechanical', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.mechanical!, defaultVisible: false, defaultTransparency: 0 },
  { num: 16, id: 'model3d', name: '3DModel', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.model3d!, defaultVisible: false, defaultTransparency: 0 },
  { num: 17, id: 'compShape', name: 'ComponentShapeLayer', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.compShape!, defaultVisible: false, defaultTransparency: 40 },
  { num: 18, id: 'leadShape', name: 'LeadShapeLayer', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.leadShape!, defaultVisible: false, defaultTransparency: 0 },
  { num: 19, id: 'compMark', name: 'ComponentMarkingLayer', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.compMark!, defaultVisible: false, defaultTransparency: 0 },
  { num: 20, id: 'hole', name: 'Hole', type: 'Other', kind: 'non-copper', color: MACOS_LAYER_SWATCH_DARK.hole!, defaultVisible: true, defaultTransparency: 0 },
  { num: 21, id: 'drcError', name: 'DRCError', type: 'Other', kind: 'non-copper', color: STATUS_STYLES.error.color, defaultVisible: true, defaultTransparency: 0 }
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
  if (!visible) {
    return (
      <svg width="14" height="12" viewBox="0 0 20 14" fill="none" style={{ opacity: 0.42 }} aria-hidden="true">
        <path d="M2 7c2-3.5 4.8-5 8-5 1.3 0 2.6.3 3.7.9M18 7c-2 3.5-4.8 5-8 5-1.4 0-2.7-.3-3.9-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M3.5 12.5L16.5 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="12" viewBox="0 0 20 14" fill="none" aria-hidden="true">
      <path d="M1.5 7C3.5 3.3 6.5 1.8 10 1.8S16.5 3.3 18.5 7c-2 3.7-5 5.2-8.5 5.2S3.5 10.7 1.5 7Z" fill="var(--mac-hover)" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="10" cy="7" r="2.3" fill="currentColor" />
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

  const [toolsPos, setToolsPos] = useState({ x: 16, y: 12 });
  const [layersPos, setLayersPos] = useState<{ x: number | null; y: number }>({ x: null, y: 12 });
  const layersPanelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ target: 'tools' | 'layers'; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [extraVis, setExtraVis] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    EASYEDA_21_LAYERS.forEach((l) => { init[l.id] = l.defaultVisible; });
    return init;
  });
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light'
  );
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => setIsLightTheme(document.documentElement.dataset.theme === 'light');
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  const [layerColors] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    EASYEDA_21_LAYERS.forEach((l) => { init[l.id] = l.color; });
    return init;
  });
  const resolveLayerColor = (id: string, fallback: string) =>
    (isLightTheme ? MACOS_LAYER_SWATCH_LIGHT[id] : MACOS_LAYER_SWATCH_DARK[id]) ?? layerColors[id] ?? fallback;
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
    if (target === 'tools') {
      dragRef.current = { target, startX: e.clientX, startY: e.clientY, origX: toolsPos.x, origY: toolsPos.y };
    } else {
      const origX = layersPos.x ?? (layersPanelRef.current?.offsetLeft ?? 360);
      dragRef.current = { target, startX: e.clientX, startY: e.clientY, origX, origY: layersPos.y };
    }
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
      {/* 1. Floating Draggable macOS HUD "PCB Tools" Utility Panel */}
      <div
        role="region"
        aria-label="PCB Tools"
        className="mac-float-panel"
        style={{
          left: toolsPos.x,
          top: toolsPos.y,
          width: toolsMin ? 222 : 336,
          zIndex: 35,
          fontSize: 12
        }}
      >
        <div
          className={`mac-float-head${toolsMin ? ' collapsed' : ''}`}
          onPointerDown={(e: { target: unknown; clientX: number; clientY: number }) => startDrag('tools', e)}
        >
          <span className="mac-float-title-group">
            <span className="mac-float-grip" aria-hidden="true" />
            <span>PCB Tools</span>
            <span className="mac-float-badge" aria-hidden="true">·</span>
            <span className="mac-float-badge">
              {traceTool === 'top' ? 'F.Cu' : traceTool === 'bottom' ? 'B.Cu' : measuring ? 'Measure' : (PCB_TOOL_BUTTONS.find((t) => t.id === activeToolId)?.title.split(' ')[0] ?? 'Select')}
            </span>
          </span>
          <button
            type="button"
            className="mac-float-icon-btn"
            aria-label={toolsMin ? 'Expand PCB Tools' : 'Minimize PCB Tools'}
            title={toolsMin ? 'Expand' : 'Minimize'}
            onClick={() => setToolsMin((v) => !v)}
          >
            {toolsMin ? '□' : '−'}
          </button>
        </div>

        {!toolsMin && (
          <>
            <div style={{
              padding: '8px 10px 9px',
              display: 'grid',
              gridTemplateColumns: 'repeat(10, 1fr)',
              gap: '4px',
              background: 'transparent'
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
                    className={`mac-float-tool-btn${active ? ' active' : ''}`}
                    onClick={() => handleToolClick(tool.id, tool.title)}
                  >
                    <PcbToolIcon id={tool.id} />
                  </button>
                );
              })}
            </div>
            <div className="mac-float-footer">
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {traceTool === 'top'
                  ? 'Top Copper Track (W)'
                  : traceTool === 'bottom'
                    ? 'Bottom Copper / Via'
                    : measuring
                      ? 'Measure Distance (M)'
                      : (PCB_TOOL_BUTTONS.find((t) => t.id === activeToolId)?.title ?? 'Ready · Pick a CAD tool')}
              </span>
              {((activeToolId && activeToolId !== 'select') || traceTool !== 'none' || measuring) && (
                <button
                  type="button"
                  className="sw-btn"
                  style={{ height: 19, minWidth: 19, padding: '0 6px', fontSize: 10 }}
                  onClick={() => { setActiveToolId('select'); setTraceTool('none'); setMeasuring(false); }}
                >
                  Esc
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* 2. Floating Draggable macOS HUD "Layers and Objects" Utility Panel */}
      <div
        ref={layersPanelRef}
        role="region"
        aria-label="Layers and Objects"
        className="mac-float-panel"
        style={{
          ...(layersPos.x === null ? { right: 12 } : { left: layersPos.x }),
          top: layersPos.y,
          width: layersMin ? 242 : 264,
          zIndex: 35,
          fontSize: 12
        }}
      >
        <div
          className={`mac-float-head${layersMin ? ' collapsed' : ''}`}
          onPointerDown={(e: { target: unknown; clientX: number; clientY: number }) => startDrag('layers', e)}
        >
          <span className="mac-float-title-group">
            <span className="mac-float-grip" aria-hidden="true" />
            <span>Layers and Objects</span>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className={`mac-float-icon-btn${layersPinned ? ' active' : ''}`}
              aria-label="Pin Layers and Objects"
              title={layersPinned ? 'Unpin window' : 'Pin window'}
              onClick={() => setLayersPinned((v) => !v)}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M9.8 2.2l4 4-1.2 1.2-1-.3-2.3 2.3.5 2-1 1-2.5-2.5-3.4 3.4-.9-.9 3.4-3.4L3 6.5l1-1 2 .5 2.3-2.3-.3-1 1.8-.5Z" />
              </svg>
            </button>
            <button
              type="button"
              className="mac-float-icon-btn"
              aria-label="Open Layer Manager"
              title="Layer Manager…"
              onClick={() => setLayerMgrOpen(true)}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <circle cx="8" cy="8" r="2.2" />
                <path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              className="mac-float-icon-btn"
              aria-label={layersMin ? 'Expand Layers and Objects' : 'Minimize Layers and Objects'}
              title={layersMin ? 'Expand' : 'Minimize'}
              onClick={() => setLayersMin((v) => !v)}
            >
              {layersMin ? '□' : '−'}
            </button>
          </div>
        </div>

        {!layersMin && (
          <div style={{ position: 'relative' }}>
            <div style={{ padding: '6px 8px', borderBottom: '1px solid var(--mac-hairline)' }}>
              <div
                role="tablist" aria-label="Layer categories"
                className="sw-mode-switcher"
                style={{ width: '100%', display: 'grid', gridTemplateColumns: '0.8fr 1fr 1.35fr 0.95fr' }}
              >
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
                      className={`sw-mode-tab${active ? ' active' : ''}`}
                      style={{ height: 22, padding: '0 4px', fontSize: 11 }}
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
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div role="tabpanel" id={`pcb-layer-panel-${layerTab}`} aria-labelledby={`pcb-layer-tab-${layerTab}`} tabIndex={0}>
            {layerTab === 'object' ? (
              <div style={{ maxHeight: 380, overflowY: 'auto', padding: '4px 6px 8px' }}>
                {OBJECT_LABELS.map(([id, label]) => {
                  const st = objectVis[id] ?? { selected: true, visible: true };
                  const isAllRow = id === 'all';
                  return (
                    <div
                      key={id}
                      className="mac-float-layer-row"
                      style={{
                        height: isAllRow ? 28 : 25,
                        borderBottom: isAllRow ? '1px solid var(--mac-hairline-strong)' : 'none',
                        marginBottom: isAllRow ? 3 : 1,
                        padding: '0 4px'
                      }}
                    >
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
                          width: 24,
                          height: '100%',
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          padding: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          color: 'var(--accent-bright)'
                        }}
                      >
                        {st.selected && (
                          <svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2.5 7.5l3 3 6-6.5" />
                          </svg>
                        )}
                      </button>

                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 4 }}>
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
                            color: st.visible ? 'var(--text-2)' : 'var(--text-3)',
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
                        <span style={{ fontSize: 12, fontWeight: isAllRow ? 600 : 400, color: st.visible ? 'var(--text-1)' : 'var(--text-3)' }}>{label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ maxHeight: 330, overflowY: 'auto', padding: '4px 6px 8px' }}>
                {visibleLayers.map((l) => {
                  const on = getLayerVisible(l.id);
                  const isAct = (l.id === 'top' && activeLayer === 'top') || (l.id === 'bottom' && activeLayer === 'bottom');
                  const swatchHex = resolveLayerColor(l.id, l.color);
                  return (
                    <div
                      key={l.id}
                      className={`mac-float-layer-row${isAct ? ' active' : ''}`}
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
                        <span
                          className="mac-color-well"
                          style={{
                            background: swatchHex,
                            color: isLightHex(swatchHex) ? '#111' : '#fff'
                          }}
                        >
                          {isAct ? '✎' : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="mac-layer-eye"
                        onClick={() => toggleLayerVisible(l.id)}
                        title={on ? `Hide ${l.name}` : `Show ${l.name}`}
                        aria-label={on ? `Hide ${l.name}` : `Show ${l.name}`}
                        style={{
                          width: 20, height: 18, border: 'none', background: 'transparent', cursor: 'pointer',
                          color: on ? 'var(--text-2)' : 'var(--text-3)',
                          padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}
                      >
                        <EyeSvg visible={on} />
                      </button>
                      <span
                        className="mac-layer-name"
                        style={{ fontSize: 11.5, fontWeight: isAct ? 600 : 400, color: on ? 'var(--text-1)' : 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                      >
                        {l.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
            <div className="mac-float-footer">
              <span>Active: <strong style={{ color: 'var(--text-1)' }}>{activeLayer === 'top' ? 'TopLayer' : 'BottomLayer'}</strong></span>
              <div style={{ display: 'inline-flex', gap: 4 }}>
                <button
                  type="button"
                  className="sw-btn"
                  style={{ height: 19, padding: '0 6px', fontSize: 10 }}
                  onClick={() => { setShowTop(true); setShowBottom(true); setShowSilk(true); setShowRatsnest(true); }}
                >
                  All On
                </button>
                <button
                  type="button"
                  className="sw-btn subtle"
                  style={{ height: 19, padding: '0 6px', fontSize: 10 }}
                  onClick={() => setLayerMgrOpen(true)}
                >
                  Manager…
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. macOS 21-Row "Layer Manager" Sheet Modal */}
      {layerMgrOpen && (
        <div
          ref={layerMgrRef}
          role="dialog"
          aria-modal="true"
          aria-label="Layer Manager"
          style={{
            position: 'fixed', inset: 0, zIndex: 1260, background: 'rgba(0,0,0,0.48)',
            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
          onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) setLayerMgrOpen(false); }}
        >
          <div style={{
            width: 'min(760px, 95vw)', height: 'min(610px, 88vh)',
            background: 'var(--mac-sheet-bg)', color: 'var(--text-1)',
            backdropFilter: 'saturate(185%) blur(28px)', WebkitBackdropFilter: 'saturate(185%) blur(28px)',
            border: '1px solid var(--mac-hairline-strong)', borderRadius: 12,
            boxShadow: 'var(--shadow-pop)', display: 'flex', flexDirection: 'column', overflow: 'hidden', fontSize: 12.5
          }}>
            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 16px', background: 'var(--mac-bar-bg)', borderBottom: '1px solid var(--mac-hairline)', flexShrink: 0
            }}>
              <span style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-1)', fontFamily: 'var(--font-display)' }}>Layer Manager</span>
              <button
                type="button"
                className="mac-float-icon-btn"
                aria-label="Close Layer Manager"
                onClick={() => setLayerMgrOpen(false)}
              >
                ✕
              </button>
            </div>

            {/* Copper Layer Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '1px solid var(--mac-hairline)', flexShrink: 0 }}>
              <label htmlFor="pcb-copper-layers" style={{ color: 'var(--text-2)', fontSize: 12.5, fontWeight: 500 }}>Copper Layers</label>
              <select
                id="pcb-copper-layers"
                value={copperLayerCount}
                onChange={(e: { target: { value: string } }) => setCopperLayerCount(e.target.value)}
                className="sw-select"
                style={{ width: 120 }}
              >
                <option value="2">2 Layers</option>
                <option value="4">4 Layers</option>
                <option value="6">6 Layers</option>
              </select>
            </div>

            {/* 21-Row Layer Table */}
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <tbody>
                  {EASYEDA_21_LAYERS.map((l) => {
                    const checked = getLayerVisible(l.id);
                    const hex = resolveLayerColor(l.id, l.color);
                    const trans = layerTrans[l.id];
                    const darkText = isLightHex(hex);
                    return (
                      <tr key={l.num} style={{ borderBottom: '1px solid var(--mac-hairline)', height: 34 }}>
                        <td style={{ width: 40, textAlign: 'center', borderRight: '1px solid var(--mac-hairline)', color: 'var(--text-3)', fontFamily: 'var(--mono)', fontVariantNumeric: 'tabular-nums' }}>{l.num}</td>
                        <td style={{ width: 76, textAlign: 'center', borderRight: '1px solid var(--mac-hairline)' }}>
                          <input
                            type="checkbox"
                            aria-label={`Toggle ${l.name} visibility`}
                            checked={checked}
                            onChange={() => toggleLayerVisible(l.id)}
                            style={{ width: 14, height: 14, accentColor: 'var(--accent)', cursor: 'pointer' }}
                          />
                        </td>
                        <td style={{ textAlign: 'left', borderRight: '1px solid var(--mac-hairline)', color: 'var(--text-1)', padding: '0 12px', fontWeight: 500 }}>
                          {l.name}
                        </td>
                        <td style={{ width: 104, textAlign: 'center', borderRight: '1px solid var(--mac-hairline)', color: 'var(--text-2)' }}>
                          {l.type}
                        </td>
                        <td style={{ width: 132, textAlign: 'center', padding: '3px 10px' }}>
                          <span style={{
                            display: 'inline-block',
                            minWidth: 80,
                            padding: '2px 8px',
                            borderRadius: 5,
                            background: hex,
                            color: darkText ? '#111111' : '#ffffff',
                            border: '1px solid var(--mac-hairline-strong)',
                            fontFamily: 'var(--mono)',
                            fontSize: 11.5
                          }}>
                            {hex}
                          </span>
                        </td>
                        <td style={{ width: 110, textAlign: 'center', padding: '3px 10px' }}>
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
                                border: '1px solid var(--mac-hairline-strong)', borderRadius: 6, fontSize: 12,
                                fontFamily: 'var(--mono)', fontVariantNumeric: 'tabular-nums',
                                background: 'var(--mac-field-bg)', color: 'var(--text-1)'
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
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
              padding: '10px 16px', borderTop: '1px solid var(--mac-hairline)', background: 'var(--mac-bar-bg)', flexShrink: 0
            }}>
              <button
                type="button"
                className="sw-btn subtle"
                aria-label="Layer Manager Help"
                title="Layer Manager Help"
                onClick={() => onToast && onToast('Configure layer visibility, color hex, and transparency (0–100%).')}
              >
                Help
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="sw-btn subtle" onClick={() => setLayerMgrOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="sw-btn primary"
                  onClick={() => {
                    setLayerMgrOpen(false);
                    if (onToast) onToast(`Layer Manager applied (${copperLayerCount} copper layers, 21 layers configured).`);
                  }}
                >
                  Apply Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
