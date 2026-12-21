/* Interactive Schematic & 2-Layer PCB view overlay:
   - Schematic Mode: preserves Schemarick toolbar, themes, ERC, exports, and drag-to-rearrange layout.
   - PCB Mode: full-width EasyEDA PCB Editor workspace beneath the main app navbar:
     merged 2-row white PCB navbar, 58px left icon rail + drawer, Document Tab Bar,
     camera-synced millimeter rulers, infinite #000000 CAD canvas, floating draggable
     PCB Tools & Layers and Objects windows + 21-row Layer Manager, MIN/MAX Library Modal,
     Design Rule & Canvas Properties modals, and EasyEDA Right Property Inspector. */
import { reportCaughtError } from './error-reporting.ts';
import { arrayOf, isBoolean, isFiniteNumber, isString, objectOf, oneOf, optional, parseJsonWith, recordOf } from './schema-guards.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, CSSProperties, PointerEvent } from 'react';
import {
  renderSchematicSvg,
  renderPcbSvg,
  exportSpiceNetlist,
  exportLtspiceAsc,
  exportKicadNetlist,
  exportBomCsv,
  exportCplCsv,
  exportJlcpcbBomCsv,
  exportIpcD356,
  exportDxfOutline,
  exportBoardStl,
  exportDrillLegendSvg,
  exportEtchMaskSvg,
  exportInteractiveHtmlBom,
  FAB_PRESETS,
  formatFabRules,
  exportWireCutListCsv,
  exportGerber,
  dpiRasterScale,
  estimatePowerMa,
  runErc
} from './schematic.ts';
import type { FabPresetId, LogicFmtLike, PcbMaskColor, PcbSurfaceFinish, PosEntry, RectBox, SchematicTheme } from './schematic.ts';
import { compareNetlistChecksums, computeErcFocus, diffAnnotationSets, evaluateErcReleaseGate, summarizeErcSeverities } from './schematic-tools.ts';
import type { ErcIssue } from './schematic-tools.ts';
import { getSimCoreWasm, checkDrcWasm } from '../wasm/sim-core-loader.ts';
import { buildZip, downloadBytes } from './zip.ts';
import {
  annotateFindings,
  buildManualTraceSvg,
  buildMarkerOverlaySvg,
  buildSilkLogoSvg,
  buildThermalOverlaySvg,
  buildCurrentFlowOverlaySvg,
  checkPcbRectDrc,
  computeIpc2221Summary
} from './studio-wiring.ts';
import type { AnnotatedFinding, ManualTrace, SilkLogo } from './studio-wiring.ts';
import { componentPowerColor } from './sim-instruments.ts';
import { checkSegmentClearance, detectAcidTraps } from './pcb-tools.ts';
import { computeRouteHud } from './pcb-route-constraints.ts';
import type { RouteHud } from './pcb-route-constraints.ts';
import { DEFAULT_NET_CLASSES, computeMicrostripImpedance } from './industrial-engine.ts';
import { DrcCrossProbe, probeTargetsFromFindings } from './drc-cross-probe.ts';
import type { DrcProbeTarget } from './drc-cross-probe.ts';
import { HtmlMarkup } from './SafeMarkup.tsx';
import type { PcbLibraryModalProps } from './PcbLibraryModal.tsx';
import PcbLeftSidebar from './PcbLeftSidebar.tsx';
import type { DeletedPcbItem, LeftRailTab } from './PcbLeftSidebar.tsx';
import { PcbDesignRuleModal, PcbCanvasPropertiesModal, PcbFindSimilarModal } from './PcbDialogs.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { DEFAULT_PHOTO_SETTINGS, DEFAULT_3D_SETTINGS } from './pcb-view-settings.ts';
import type { PhotoViewSettings, View3DSettings } from './pcb-view-settings.ts';
import type { Pcb3DViewCanvasProps, PcbPhotoViewCanvasProps } from './PcbPhotoAnd3DView.tsx';
import type { IndustrialConsoleProps } from './IndustrialConsole.tsx';
import type { LibraryBrowserModalProps } from './LibraryBrowserModal.tsx';
import { LazyPaneFallback, lazyWithRetry } from './LazyBoundary.tsx';
import PcbStudioDock from './PcbStudioDock.tsx';
import PcbTopMenuBar from './PcbTopMenuBar.tsx';
import DesignManagerPanel from './DesignManagerPanel.tsx';
import { PcbTopRuler, PcbLeftRuler } from './PcbRulers.tsx';
import { buildPcbOutline, renderCustomPcbOutlineSvg } from './pcb-custom-shapes.ts';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import PcbGamepadCanvas from './PcbGamepadCanvas.tsx';
import type { GamepadGridSettings, GamepadLayerVisibility, PcbCamera } from './PcbGamepadCanvas.tsx';
import PcbInspectorPanel from './PcbInspectorPanel.tsx';
import { GAMEPAD_COMPONENTS, GAMEPAD_TRACES, GAMEPAD_VIAS } from './pcb-gamepad-data.ts';
import type { GamepadComponentSpec } from './pcb-gamepad-data.ts';
import {
  CANVAS_SHORTCUT_LIST,
  computePinchZoom,
  computeWheelZoomFactor,
  duplicateComponents,
  flipComponents,
  nudgeComponents,
  PCB_MAX_ZOOM,
  PCB_MIN_ZOOM,
  resolveCanvasShortcut,
  rotateComponents,
  toggleSelectionId
} from './pcb-shortcuts.ts';
import type { CircuitInstance, CircuitWire, ComponentDef, Netlist } from '../types/schemarick.d.ts';
import WorkspaceProjectPanel from './WorkspaceProjectPanel.tsx';
import type { SavedProjectSummary } from './WorkspaceProjectPanel.tsx';
import SidebarResizer from './SidebarResizer.tsx';
import { detectPlatform, shouldIgnoreShortcut } from './a11y-shortcuts.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { LayoutCommitTracker } from './layout-history.ts';
import type { ViewLayoutSnapshot } from './layout-history.ts';
import { copyTextToClipboard } from './helpers.ts';
import SchematicInspectorPanel from './SchematicInspectorPanel.tsx';
import WorkspaceStartPage from './WorkspaceStartPage.tsx';
import type { StartPresetItem } from './WorkspaceStartPage.tsx';
import type { GitCommit } from './git-vcs.ts';

/* 0732: heavy panes are code-split on first use. Each lazy component retries a
 * failed chunk request instead of leaving a blank panel (0733). */
type PhotoInspectorProps = {
  settings: PhotoViewSettings;
  onChange: (next: PhotoViewSettings) => void;
  cursorMm: { x: number; y: number } | null;
  width?: number;
};
type View3DInspectorProps = {
  settings: View3DSettings;
  onChange: (next: View3DSettings) => void;
  width?: number;
};
const PcbPhotoViewCanvas = lazyWithRetry<PcbPhotoViewCanvasProps>(
  () => import('./PcbPhotoAnd3DView.tsx').then((m) => ({ default: m.PcbPhotoViewCanvas })),
  { label: 'PCB photo view', fallback: <LazyPaneFallback label="PCB photo view" /> }
);
const Pcb3DViewCanvas = lazyWithRetry<Pcb3DViewCanvasProps>(
  () => import('./PcbPhotoAnd3DView.tsx').then((m) => ({ default: m.Pcb3DViewCanvas })),
  { label: 'PCB 3D view', fallback: <LazyPaneFallback label="PCB 3D view" /> }
);
const PcbPhotoInspector = lazyWithRetry<PhotoInspectorProps>(
  () => import('./PcbPhotoAnd3DView.tsx').then((m) => ({ default: m.PcbPhotoInspector })),
  { label: 'Photo inspector', fallback: <LazyPaneFallback label="photo inspector" /> }
);
const Pcb3DInspector = lazyWithRetry<View3DInspectorProps>(
  () => import('./PcbPhotoAnd3DView.tsx').then((m) => ({ default: m.Pcb3DInspector })),
  { label: '3D inspector', fallback: <LazyPaneFallback label="3D inspector" /> }
);
const IndustrialConsole = lazyWithRetry<IndustrialConsoleProps>(() => import('./IndustrialConsole.tsx'), {
  label: 'Industrial console',
  fallback: <LazyPaneFallback label="industrial console" />
});
const LibraryBrowserModal = lazyWithRetry<LibraryBrowserModalProps>(() => import('./LibraryBrowserModal.tsx'), {
  label: 'Library browser',
  fallback: <LazyPaneFallback label="library browser" />
});
const PcbLibraryModal = lazyWithRetry<PcbLibraryModalProps>(() => import('./PcbLibraryModal.tsx'), {
  label: 'PCB library',
  fallback: <LazyPaneFallback label="PCB library" />
});

function layoutKey(mode: string, instances: CircuitInstance[]): string {
  const sig = instances.map((i) => i.id + ':' + i.slug).sort().join(',');
  return `schemarick:layout:v1:${mode}:${sig}`;
}

/* External JSON (localStorage) is validated before use (0066). */
const posEntryGuard = objectOf<PosEntry>({
  x: isFiniteNumber,
  y: isFiniteNumber,
  rot: optional(isFiniteNumber),
  flip: optional(isBoolean)
});

const manualTraceGuard = objectOf<ManualTrace>({
  id: isString,
  layer: oneOf(['top', 'bottom'] as const),
  widthMm: isFiniteNumber,
  x1: isFiniteNumber,
  y1: isFiniteNumber,
  x2: isFiniteNumber,
  y2: isFiniteNumber
});

function loadLayout(key: string): Record<string, PosEntry> {
  try {
    const parsed = parseJsonWith(recordOf(posEntryGuard), localStorage.getItem(key), 'layout');
    return parsed.ok ? parsed.value : {};
  } catch (caught) {
    reportCaughtError('studio-SchemPcbView', caught);
    return {};
  }
}

function saveLayout(key: string, pos: Record<string, PosEntry>): void {
  try {
    if (!Object.keys(pos).length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(pos));
  } catch (caught) { reportCaughtError('studio-SchemPcbView', caught); /* ignore quota errors */ }
}

const MM_PER_PX = 2.54 / 18;

export type { ViewLayoutSnapshot } from './layout-history.ts';

interface SchemPcbViewProps {
  viewMode: 'schematic' | 'pcb';
  setViewMode: (mode: 'breadboard' | 'schematic' | 'pcb') => void;
  instances: CircuitInstance[];
  wires: CircuitWire[];
  nets: Netlist | null | undefined;
  bySlug: Map<string, ComponentDef>;
  L: LogicFmtLike;
  download: (name: string, text: string, type: string) => void;
  onToast: (msg: string) => void;
  activeNet: number | null;
  setActiveNet?: (v: number | null | ((prev: number | null) => number | null)) => void;
  onLayoutChange?: (layout: ViewLayoutSnapshot) => void;
  /** Authoritative layout from the project store; applied when layoutRevision changes (0008). */
  layout?: ViewLayoutSnapshot;
  layoutRevision?: number;
  /** Called once per completed layout edit so Studio can push exactly one undo entry. */
  onLayoutCommit?: (before: ViewLayoutSnapshot, after: ViewLayoutSnapshot, label: string) => void;
  boardFileName?: string;
  projectTitle?: string;
  codeTitle?: string;
  codeFileCount?: number;
  activePresetId?: string | null;
  presets?: ReadonlyArray<StartPresetItem>;
  savedProjects?: ReadonlyArray<SavedProjectSummary>;
  onOpenSavedProject?: (pr: SavedProjectSummary) => void;
  onNewBlank?: () => void;
  onImportJson?: () => void;
  onLoadPreset?: (presetId: string) => void;
  onManageProjects?: () => void;
  onOpenCode?: () => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  recentCommits?: ReadonlyArray<GitCommit>;
  onOpenGit?: () => void;
}

export default function SchemPcbView({
  viewMode, setViewMode, instances, wires, nets, bySlug, L, download, onToast,
  activeNet, setActiveNet, onLayoutChange, layout, layoutRevision, onLayoutCommit,
  boardFileName = '*Circuit_1.brd', projectTitle = 'Active Circuit', codeTitle = 'main.ino', codeFileCount = 1,
  activePresetId, presets = [], savedProjects = [],
  onOpenSavedProject, onNewBlank, onImportJson, onLoadPreset, onManageProjects, onOpenCode,
  gitBranch = 'main', gitDirtyCount = 0, recentCommits = [], onOpenGit
}: SchemPcbViewProps) {
  const [viewZoom, setViewZoom] = useState(1);
  const [exportDpi, setExportDpi] = useState<300 | 600>(300);
  const [pcb3d, setPcb3d] = useState(false);
  const [pcbFlip, setPcbFlip] = useState(false);
  const [snapGrid, setSnapGrid] = useState(4);
  const [showTop, setShowTop] = useState(true);
  const [showBottom, setShowBottom] = useState(true);
  const [showSilk, setShowSilk] = useState(true);
  const [showRatsnest, setShowRatsnest] = useState(true);
  const [maskColor, setMaskColor] = useState<PcbMaskColor>('green');
  const [finish, setFinish] = useState<PcbSurfaceFinish>('enig');
  const [thicknessMm, setThicknessMm] = useState<number>(1.6);
  const [copperOz, setCopperOz] = useState<number>(1);
  const [fabPreset, setFabPreset] = useState<FabPresetId>('jlcpcb');
  const [appIsLight, setAppIsLight] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light'
  );
  const [schemTheme, setSchemTheme] = useState<SchematicTheme>('dark');
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const syncTheme = () => {
      setAppIsLight(document.documentElement.getAttribute('data-theme') === 'light');
    };
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  const [schemFrame, setSchemFrame] = useState(true);
  const [measuring, setMeasuring] = useState(false);
  const [measurePts, setMeasurePts] = useState<Array<[number, number]>>([]);
  const [traceTool, setTraceTool] = useState<'none' | 'top' | 'bottom'>('none');
  const [traceStart, setTraceStart] = useState<[number, number] | null>(null);
  /* 0333: live clearance halo + length/impedance tooltip while routing a trace. */
  const [routeHud, setRouteHud] = useState<RouteHud | null>(null);
  const [showThermal, setShowThermal] = useState(false);

  // EasyEDA PCB & Schematic camera, selection & UI state
  const [pcbVp, setPcbVp] = useState({ w: 1080, h: 660 });
  const [pcbCam, setPcbCam] = useState<PcbCamera>({ x: -340, y: -210, k: 1.55 });
  const [docTab, setDocTab] = useState<'start' | 'pcb' | 'photo' | 'view3d'>('pcb');
  const [extraTabs, setExtraTabs] = useState<Array<'photo' | 'view3d'>>([]);
  const [photoSettings, setPhotoSettings] = useState<PhotoViewSettings>(() => ({ ...DEFAULT_PHOTO_SETTINGS }));
  const [view3dSettings, setView3dSettings] = useState<View3DSettings>(() => ({
    ...DEFAULT_3D_SETTINGS,
    layers: { ...DEFAULT_3D_SETTINGS.layers }
  }));
  const [pcbLibOpen, setPcbLibOpen] = useState(false);
  const [pcbLibEngine, setPcbLibEngine] = useState<'EasyEDA' | 'LCSC'>('EasyEDA');
  const [layerMgrSignal, setLayerMgrSignal] = useState(0);
  const [designRuleOpen, setDesignRuleOpen] = useState(false);
  const [findSimilarOpen, setFindSimilarOpen] = useState(false);
  const [canvasPropsOpen, setCanvasPropsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const confirmReqRef = useRef<{ resolve: (ok: boolean) => void } | null>(null); // 0766
  const [confirmRequest, setConfirmRequest] = useState<{ title: string; message: string; detail?: string | readonly string[]; confirmLabel?: string; cancelLabel?: string; danger?: boolean } | null>(null);
  const [leftExtTab, setLeftExtTab] = useState<LeftRailTab>(null);
  const [pcbSnapMm, setPcbSnapMm] = useState(0.127);
  const [deletedParts, setDeletedParts] = useState<DeletedPcbItem[]>([]);
  const [pcbCursorTool, setPcbCursorTool] = useState<'select' | 'pan' | 'crosshair'>('select');
  const [pcbLeftOpen, setPcbLeftOpen] = useState(true);
  const [pcbRightOpen, setPcbRightOpen] = useState(true);
  const [schemProjectOpen, setSchemProjectOpen] = useState(true);
  const [schemRightOpen, setSchemRightOpen] = useState(true);
  const [leftSidebarW, setLeftSidebarW] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('schemarick:sidebar:leftW'));
      return saved >= 180 && saved <= 460 ? saved : 246;
    } catch { return 246; }
  });
  const [rightSidebarW, setRightSidebarW] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('schemarick:sidebar:rightW'));
      return saved >= 210 && saved <= 480 ? saved : 256;
    } catch { return 256; }
  });
  const updateLeftSidebarW = (nextW: number) => {
    setLeftSidebarW(nextW);
    try { localStorage.setItem('schemarick:sidebar:leftW', String(nextW)); } catch (caught) { reportCaughtError('studio-SchemPcbView', caught); /* ignore */ }
  };
  const updateRightSidebarW = (nextW: number) => {
    setRightSidebarW(nextW);
    try { localStorage.setItem('schemarick:sidebar:rightW', String(nextW)); } catch (caught) { reportCaughtError('studio-SchemPcbView', caught); /* ignore */ }
  };
  const [view3dZoomSig, setView3dZoomSig] = useState<{ seq: number; factor: number; reset?: boolean }>({ seq: 0, factor: 1 });

  // Multi-selection, Undo/Redo, and Clipboard for PCB & Schematic
  const [gpSelectedIds, setGpSelectedIds] = useState<string[]>([]);
  const [gpAllSelected, setGpAllSelected] = useState(false);
  const [gpUndoStack, setGpUndoStack] = useState<GamepadComponentSpec[][]>([]);
  const [gpRedoStack, setGpRedoStack] = useState<GamepadComponentSpec[][]>([]);
  const [gpClipboard, setGpClipboard] = useState<GamepadComponentSpec[]>([]);
  const [schSelectedIds, setSchSelectedIds] = useState<string[]>([]);
  const [schAllSelected, setSchAllSelected] = useState(false);
  const [schPan, setSchPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const schPanRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const schPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const schPinchRef = useRef<{ startDist: number; startZoom: number; startMidX: number; startMidY: number; startPanX: number; startPanY: number } | null>(null);
  const schSuppressClickRef = useRef(false);

  const gpSelectedId = gpSelectedIds[0] ?? null;
  const gpSelectedSet = useMemo(() => new Set(gpSelectedIds), [gpSelectedIds]);

  const setGpSelectedId = (id: string | null, additive = false) => {
    setGpAllSelected(false);
    if (!id) {
      setGpSelectedIds([]);
      return;
    }
    setGpSelectedIds((prev) => toggleSelectionId(prev, id, additive));
  };

  const openPhotoViewTab = () => {
    setExtraTabs((prev) => (prev.includes('photo') ? prev : [...prev, 'photo']));
    setDocTab('photo');
    setPcb3d(false);
    setGpAllSelected(false);
    setGpSelectedIds([]);
  };

  const open3dViewTab = () => {
    setExtraTabs((prev) => (prev.includes('view3d') ? prev : [...prev, 'view3d']));
    setDocTab('view3d');
    setPcb3d(true);
    setGpAllSelected(false);
    setGpSelectedIds([]);
  };

  const closeExtraTab = (tab: 'photo' | 'view3d') => {
    setExtraTabs((prev) => prev.filter((t) => t !== tab));
    if (docTab === tab) {
      setDocTab('pcb');
      setPcb3d(false);
    }
  };

  const fitPcbCamera = (vpSize = pcbVp) => {
    const k = Math.max(0.8, Math.min(2.6, Math.min((vpSize.w * 0.56) / 172, (vpSize.h * 0.56) / 125)));
    setPcbCam({ x: -vpSize.w / (2 * k), y: -vpSize.h / (2 * k), k: Number(k.toFixed(3)) });
  };

  const zoomPcbAroundCenter = (factor: number) => {
    if (viewMode === 'pcb' && docTab === 'view3d') {
      setView3dZoomSig((prev) => ({ seq: prev.seq + 1, factor }));
      return;
    }
    const cx = pcbVp.w / 2;
    const cy = pcbVp.h / 2;
    setPcbCam((c) => {
      const safeK = Math.max(0.05, c.k);
      const wx = c.x + cx / safeK;
      const wy = c.y + cy / safeK;
      const nextK = Math.max(PCB_MIN_ZOOM, Math.min(PCB_MAX_ZOOM, Number((c.k * factor).toFixed(4))));
      return {
        x: Number((wx - cx / nextK).toFixed(4)),
        y: Number((wy - cy / nextK).toFixed(4)),
        k: nextK
      };
    });
  };

  useEffect(() => {
    const el = svgWrapRef.current;
    if (!el || viewMode === 'pcb') return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey && typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
      const factor = computeWheelZoomFactor(e.deltaY, e.ctrlKey);
      setViewZoom((z) => Math.max(0.45, Math.min(2.8, Math.round((z * factor) * 1000) / 1000)));
    };
    const preventNative = (ev: Event) => { ev.preventDefault(); };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventNative, { passive: false });
    el.addEventListener('gesturechange', preventNative, { passive: false });
    el.addEventListener('selectstart', preventNative);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventNative);
      el.removeEventListener('gesturechange', preventNative);
      el.removeEventListener('selectstart', preventNative);
    };
  }, [viewMode]);

  const [electronFlow, setElectronFlow] = useState(false);
  const [silkLogo, setSilkLogo] = useState<SilkLogo | null>(null);
  const [showMarkers, setShowMarkers] = useState(true);
  const [ipcTempRise, setIpcTempRise] = useState<number>(10);
  const [ipcTraceWidth, setIpcTraceWidth] = useState<number>(0.25);
  const [indOpen, setIndOpen] = useState(false);
  const [drcProbe, setDrcProbe] = useState<DrcProbeTarget | null>(null);
  const [libOpen, setLibOpen] = useState(false);
  const [dmOpen, setDmOpen] = useState(false);
  const [rulerCursor, setRulerCursor] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [outlinePreset, setOutlinePreset] = useState<PcbOutlinePresetId>('gamepad');
  const [gpComponents, setGpComponents] = useState<GamepadComponentSpec[]>(() => GAMEPAD_COMPONENTS.map((c) => ({ ...c })));
  const [gpActiveNetName, setGpActiveNetName] = useState<string | null>(null);
  const [gpCursorMm, setGpCursorMm] = useState<{ x: number; y: number } | null>(null);
  const [gpGrid, setGpGrid] = useState<GamepadGridSettings>({ sizeMm: 1, majorMult: 5, style: 'lines', brightness: 1.0 });
  const [gpLayerFlags, setGpLayerFlags] = useState<GamepadLayerVisibility>({
    topLayer: true,
    bottomLayer: true,
    topSilk: true,
    bottomSilk: true,
    outline: true,
    multiLayer: true,
    doc: true,
    topAsm: true,
    copperPour: true,
    vias: true,
    pads: true,
    tracks: true,
    prefixes: true,
    names: false,
    dimensions: true,
    keepouts: true,
    originAxes: true
  });

  const gpNetNames = useMemo(() => {
    const s = new Set<string>();
    gpComponents.forEach((c) => c.pins.forEach((p) => { if (p.net && p.net !== 'NC') s.add(p.net); }));
    GAMEPAD_TRACES.forEach((t) => s.add(t.net));
    return Array.from(s).sort();
  }, [gpComponents]);

  const gpLayersSynced: GamepadLayerVisibility = {
    ...gpLayerFlags,
    topLayer: showTop,
    bottomLayer: showBottom,
    topSilk: showSilk
  };
  const isReadOnlyPcbTab = viewMode === 'pcb' && (docTab === 'photo' || docTab === 'view3d');
  const isGamepadStudio = viewMode === 'pcb' && outlinePreset === 'gamepad' && docTab === 'pcb';
  const catalogList = useMemo(() => Array.from(bySlug.values()), [bySlug]);
  const [undoStack, setUndoStack] = useState<Array<{ mode: 'schematic' | 'pcb'; pos: Record<string, PosEntry> }>>([]);
  const schKey = useMemo(() => layoutKey('schematic', instances), [instances]);
  const pcbKey = useMemo(() => layoutKey('pcb', instances), [instances]);
  const traceKey = useMemo(() => layoutKey('traces', instances), [instances]);
  const [manualTraces, setManualTraces] = useState<ManualTrace[]>(() => {
    try {
      const parsed = parseJsonWith(arrayOf(manualTraceGuard, { maxLength: 20000 }), localStorage.getItem(layoutKey('traces', instances)), 'traces');
      return parsed.ok ? parsed.value : [];
    } catch (caught) {
      reportCaughtError('studio-SchemPcbView', caught);
      return [];
    }
  });
  const [schPos, setSchPos] = useState<Record<string, PosEntry>>(() => loadLayout(schKey));
  const [pcbPos, setPcbPos] = useState<Record<string, PosEntry>>(() => loadLayout(pcbKey));
  const schPosRef = useRef(schPos); schPosRef.current = schPos;
  const pcbPosRef = useRef(pcbPos); pcbPosRef.current = pcbPos;
  const layoutTrackerRef = useRef(new LayoutCommitTracker());
  const appliedLayoutRevisionRef = useRef(0);
  // 0008: undo/redo in Studio publishes an authoritative layout; apply it once per revision.
  useEffect(() => {
    if (layoutRevision == null || layoutRevision <= appliedLayoutRevisionRef.current) return;
    appliedLayoutRevisionRef.current = layoutRevision;
    setSchPos(layout?.schPos || {});
    setPcbPos(layout?.pcbPos || {});
  }, [layoutRevision, layout]);
  const currentLayout = (): ViewLayoutSnapshot => ({ schPos: { ...schPosRef.current }, pcbPos: { ...pcbPosRef.current } });
  const beginLayoutCommit = (label: string) => { layoutTrackerRef.current.begin(currentLayout(), label); };
  const commitLayoutEdit = () => {
    const commit = layoutTrackerRef.current.commit(currentLayout());
    if (commit && onLayoutCommit) onLayoutCommit(commit.before, commit.after, commit.label);
  };
  const cancelLayoutEdit = () => { layoutTrackerRef.current.cancel(); };
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const shortcutsRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y(shortcutsRef, () => setShortcutsOpen(false), shortcutsOpen);
  useModalScrollLock(shortcutsOpen);

  /* 0788: a drag must not stay glued to the cursor when the window loses focus or
   * the OS cancels the pointer (e.g. alt-tab, pen leaving range, browser gesture). */
  useEffect(() => {
    const releaseDrags = () => {
      dragRef.current = null;
      schPanRef.current = null;
      schPinchRef.current = null;
      schPointersRef.current.clear();
    };
    const onPointerCancel = (e: globalThis.PointerEvent) => {
      schPointersRef.current.delete(e.pointerId);
      if (schPointersRef.current.size === 0) releaseDrags();
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') releaseDrags(); };
    window.addEventListener('blur', releaseDrags);
    window.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', releaseDrags);
      window.removeEventListener('pointercancel', onPointerCancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { setSchPos(loadLayout(schKey)); }, [schKey]);
  useEffect(() => { setPcbPos(loadLayout(pcbKey)); }, [pcbKey]);
  useEffect(() => {
    try {
      const parsed = parseJsonWith(arrayOf(manualTraceGuard, { maxLength: 20000 }), localStorage.getItem(traceKey), 'traces');
      setManualTraces(parsed.ok ? parsed.value : []);
    } catch (caught) {
      reportCaughtError('studio-SchemPcbView', caught);
      setManualTraces([]);
    }
  }, [traceKey]);
  useEffect(() => {
    try {
      if (!manualTraces.length) localStorage.removeItem(traceKey);
      else localStorage.setItem(traceKey, JSON.stringify(manualTraces));
    } catch (caught) { reportCaughtError('studio-SchemPcbView', caught); /* ignore quota */ }
  }, [traceKey, manualTraces]);
  useEffect(() => { saveLayout(schKey, schPos); if (onLayoutChange) onLayoutChange({ schPos, pcbPos }); }, [schKey, schPos, pcbPos, onLayoutChange]);
  useEffect(() => { saveLayout(pcbKey, pcbPos); if (onLayoutChange) onLayoutChange({ schPos, pcbPos }); }, [pcbKey, pcbPos, schPos, onLayoutChange]);

  const posMap = viewMode === 'schematic' ? schPos : pcbPos;
  const setPosMap = viewMode === 'schematic' ? setSchPos : setPcbPos;

  const { svgMarkup, rects } = useMemo(() => {
    const res = viewMode === 'schematic'
      ? renderSchematicSvg(instances, wires, nets, bySlug, L, posMap, true, activeNet, schemTheme, schemFrame)
      : renderPcbSvg(instances, wires, nets, bySlug, L, posMap, true, activeNet, {
          showTop, showBottom, showSilk, showRatsnest, maskColor, finish, thicknessMm, copperOz
        });
    return typeof res === 'string' ? { svgMarkup: res, rects: [] as RectBox[] } : res;
  }, [viewMode, instances, wires, nets, bySlug, L, posMap, activeNet, schemTheme, schemFrame, showTop, showBottom, showSilk, showRatsnest, maskColor, finish, thicknessMm, copperOz]);

  const powerMa = useMemo(() => estimatePowerMa(instances, bySlug), [instances, bySlug]);
  const ipc = useMemo(
    () => computeIpc2221Summary(powerMa, copperOz, ipcTempRise, ipcTraceWidth),
    [powerMa, copperOz, ipcTempRise, ipcTraceWidth]
  );

  const findings: AnnotatedFinding[] = useMemo(() => {
    const ercBase = annotateFindings(runErc(instances, wires, nets, bySlug), instances, nets, rects);
    if (viewMode === 'pcb' && rects && rects.length > 1) {
      const jsDrc = checkPcbRectDrc(rects, 6, MM_PER_PX);
      const flat = new Int32Array(rects.length * 4);
      rects.forEach((r, i) => {
        flat[i * 4] = Math.round(r.x);
        flat[i * 4 + 1] = Math.round(r.y);
        flat[i * 4 + 2] = Math.round(r.w);
        flat[i * 4 + 3] = Math.round(r.h);
      });
      const drcJson = checkDrcWasm(flat, 4);
      if (drcJson !== null) {
        try {
          const drc: unknown = JSON.parse(drcJson);
          if (Array.isArray(drc)) {
            drc.forEach((d: unknown) => {
              const finding: { kind?: string; message?: string } = d && typeof d === 'object' ? (d as { kind?: string; message?: string }) : {};
              const kind = finding.kind === 'error' || finding.kind === 'info' ? finding.kind : 'warn';
              ercBase.push({ kind, source: 'drc', message: String(finding.message ?? d), rule: 'wasm-drc' });
            });
          }
        } catch (caught) {
          reportCaughtError('studio-schem-pcb', caught);
          ercBase.push(...jsDrc);
        }
      } else {
        ercBase.push(...jsDrc);
      }
    }
    if (viewMode === 'pcb' && manualTraces.length) {
      const tracesMm = manualTraces.map((t) => ({
        ...t,
        a: { x: t.x1 * MM_PER_PX, y: t.y1 * MM_PER_PX },
        b: { x: t.x2 * MM_PER_PX, y: t.y2 * MM_PER_PX }
      }));
      for (let i = 0; i < tracesMm.length; i++) {
        for (let j = i + 1; j < tracesMm.length; j++) {
          const A = tracesMm[i], B = tracesMm[j];
          if (A === undefined || B === undefined) continue;
          if (A.layer !== B.layer) continue;
          const cl = checkSegmentClearance(A.a, A.b, A.widthMm, B.a, B.b, B.widthMm);
          if (!cl.ok) ercBase.push({ kind: 'warn', source: 'drc', rule: 'trace-clearance', message: 'Trace clearance ' + cl.clearanceMm.toFixed(2) + ' mm < 0.15 mm (' + A.id + ' ↔ ' + B.id + ')' });
        }
      }
      const usedT = new Set();
      const chains: Array<Array<{ x: number; y: number }>> = [];
      tracesMm.forEach((t0, i0) => {
        if (usedT.has(i0)) return;
        usedT.add(i0);
        const pts = [t0.a, t0.b];
        let grew = true;
        while (grew) {
          grew = false;
          const last = pts[pts.length - 1];
          if (last === undefined) break;
          for (let j = 0; j < tracesMm.length; j++) {
            const o = tracesMm[j];
            if (o === undefined || usedT.has(j) || o.layer !== t0.layer) continue;
            if (Math.hypot(o.a.x - last.x, o.a.y - last.y) < 0.02) { pts.push(o.b); usedT.add(j); grew = true; break; }
            if (Math.hypot(o.b.x - last.x, o.b.y - last.y) < 0.02) { pts.push(o.a); usedT.add(j); grew = true; break; }
          }
        }
        if (pts.length >= 3) chains.push(pts);
      });
      chains.forEach((pts, ci) => {
        detectAcidTraps(pts).forEach((h) => ercBase.push({ kind: 'info', source: 'drc', rule: 'acid-trap', message: 'Acid trap: ' + h.angleDeg + '° bend (chain ' + (ci + 1) + ', point ' + h.index + ')' }));
      });
    }
    return ercBase;
  }, [viewMode, instances, wires, nets, bySlug, rects, manualTraces]);

  // 0375: one DRC probe drives the Industrial Console row, the 2D PCB canvas and the 3D viewer.
  const drcCrossProbe = useMemo(() => new DrcCrossProbe(), []);
  const drcProbes = useMemo(() => probeTargetsFromFindings(findings.filter((f) => f.source === 'drc')), [findings]);
  useEffect(() => {
    if (drcProbe && !drcProbes.some((probe) => probe.key === drcProbe.key)) setDrcProbe(null);
  }, [drcProbe, drcProbes]);
  const drcProbeViews = drcProbe
    ? drcCrossProbe.views({ components: gpComponents.map((component) => ({ ref: component.id, x: component.xMm, y: component.yMm })) })
    : null;
  const crossProbeDrc = (target: DrcProbeTarget) => {
    drcCrossProbe.select(target);
    setDrcProbe(target);
    if (target.refs[0] !== undefined) setGpSelectedId(target.refs[0]);
    if (target.nets[0] !== undefined) setGpActiveNetName(target.nets[0]);
    onToast(`Cross-probed ${target.ruleId} in the PCB canvas and 3D viewer.`);
  };
  const pcbProbeOverlay = drcProbe
    ? { refs: [...drcProbe.refs], point: drcProbeViews?.viewer3d.focus ?? null, label: drcProbe.message }
    : null;

  const displaySvgMarkup = useMemo(() => {
    const extras: string[] = [];
    if (viewMode === 'pcb') {
      const mTraces = buildManualTraceSvg(manualTraces, showTop, showBottom);
      if (mTraces) extras.push(mTraces);
      const logoSvg = buildSilkLogoSvg(silkLogo, showSilk);
      if (logoSvg) extras.push(logoSvg);
      if (showThermal) {
        const thermalSvg = buildThermalOverlaySvg(rects, instances, (watts, rated) => componentPowerColor(watts, rated));
        if (thermalSvg) extras.push(thermalSvg);
      }
    } else if (viewMode === 'schematic') {
      const flowSvg = buildCurrentFlowOverlaySvg(svgMarkup, electronFlow);
      if (flowSvg) extras.push(flowSvg);
    }
    if (viewMode === 'schematic' && (schAllSelected || schSelectedIds.length > 0)) {
      const selSet = new Set(schSelectedIds);
      const selRects = rects.filter((r) => schAllSelected || selSet.has(r.id));
      const isLightTheme = schemTheme === 'paper' || schemTheme === 'kicad';
      const selAccent = isLightTheme ? '#2563eb' : '#38bdf8';
      const selFill = isLightTheme ? 'rgba(37,99,235,0.07)' : 'rgba(56,189,248,0.09)';
      const shapeSelector = schAllSelected
        ? '[data-inst] rect, [data-inst] path, [data-inst] line, [data-inst] polyline, [data-inst] polygon, [data-inst] circle, [data-inst] ellipse, [data-net] path'
        : selRects
            .map((r) =>
              `[data-inst="${r.id}"] rect, [data-inst="${r.id}"] path, [data-inst="${r.id}"] line, [data-inst="${r.id}"] polyline, [data-inst="${r.id}"] polygon, [data-inst="${r.id}"] circle, [data-inst="${r.id}"] ellipse`
            )
            .join(', ');
      const textSelector = schAllSelected
        ? '[data-inst] text'
        : selRects.map((r) => `[data-inst="${r.id}"] text`).join(', ');
      const cssRules = `${shapeSelector} { stroke: ${selAccent} !important; } ${textSelector} { stroke: none !important; }`;
      const selOverlay = selRects
        .map((r) => `<rect x="${r.x - 4}" y="${r.y - 4}" width="${r.w + 8}" height="${r.h + 8}" rx="4" fill="${selFill}" stroke="${selAccent}" stroke-width="1.25" stroke-dasharray="4 3" pointer-events="none"/>`)
        .join('');
      extras.push(`<style>${cssRules}</style><g data-schem-selection="true">${selOverlay}</g>`);
    }
    if (showMarkers) {
      const overlay = buildMarkerOverlaySvg(findings);
      if (overlay) extras.push(overlay);
    }
    let base = svgMarkup;
    if (viewMode === 'schematic') {
      base = base.replace(/<rect width="\d+(?:\.\d+)?" height="\d+(?:\.\d+)?" fill="[^"]+"\/>\s*<rect width="\d+(?:\.\d+)?" height="\d+(?:\.\d+)?" fill="url\(#sch-grid-maj\)"\/>/, '');
    }
    if (!extras.length) return base;
    return base.replace(/<\/svg>\s*$/, extras.join('') + '</svg>');
  }, [svgMarkup, viewMode, schemTheme, manualTraces, showTop, showBottom, silkLogo, showSilk, showThermal, electronFlow, rects, instances, findings, showMarkers, schAllSelected, schSelectedIds]);

  const ercFindingsForSummary = findings.filter((f) => f.source === 'erc');
  const ercSeverity = summarizeErcSeverities(ercFindingsForSummary);
  const ercIssues: ErcIssue[] = ercFindingsForSummary.map((f) => ({
    rule: f.rule ?? 'ERC',
    severity: f.kind === 'error' ? 'error' : f.kind === 'warn' ? 'warning' : 'info',
    message: f.message,
    ...(f.net != null ? { location: { net: `N${f.net}` } } : f.ref ? { location: { instanceId: f.ref } } : {})
  }));
  const ercErrs = ercSeverity.error;
  const ercWarns = ercSeverity.warning;
  const ercInfos = ercSeverity.info;
  const ercGate = evaluateErcReleaseGate(ercIssues);
  const pcbNetGroups = (() => {
    const map = new Map<string, string[]>();
    for (const comp of gpComponents) {
      for (const pin of comp.pins) {
        if (!pin.net || pin.net === 'NC') continue;
        map.set(pin.net, [...(map.get(pin.net) ?? []), `${comp.id}.${pin.pin}`]);
      }
    }
    return [...map.entries()].map(([id, pins]) => ({ id, pins }));
  })();
  const netlistParity = compareNetlistChecksums(
    { groups: (nets?.list ?? []).map((n, i) => ({ id: i, pins: n.pins.map((p) => `${p.inst}.${p.pin}`) })) },
    { groups: pcbNetGroups }
  );
  const confirmErcRelease = async (): Promise<boolean> => {
    const reasons: string[] = [];
    if (!ercGate.pass) reasons.push(`ERC: ${ercGate.summary}`);
    if (!netlistParity.equal) {
      reasons.push(`Netlist checksum mismatch (Schematic ${netlistParity.checksumA} vs PCB ${netlistParity.checksumB})`);
    }
    if (!reasons.length) return true;
    const proceed = await askConfirm({
      title: 'Release gate',
      message: 'The board has unresolved checks. Export manufacturing files anyway?',
      detail: reasons,
      confirmLabel: 'Export anyway',
      danger: true
    });
    if (!proceed) onToast(`Export blocked by release gate (${reasons.join('; ')}).`);
    return proceed;
  };
  /* 0766: in-app confirmation instead of window.confirm. */
  const askConfirm = (options: { title: string; message: string; detail?: string | readonly string[]; confirmLabel?: string; cancelLabel?: string; danger?: boolean }): Promise<boolean> => {
    return new Promise((resolve) => {
      confirmReqRef.current = { resolve };
      setConfirmRequest(options);
    });
  };
  const settleConfirm = (ok: boolean): void => {
    const request = confirmReqRef.current;
    confirmReqRef.current = null;
    setConfirmRequest(null);
    if (request) request.resolve(ok);
  };

  const focusErcFinding = (finding: AnnotatedFinding) => {
    const rect = svgWrapRef.current?.getBoundingClientRect();
    const target = computeErcFocus(finding, { width: rect?.width ?? 0, height: rect?.height ?? 0 }, viewZoom);
    if (target.net != null && setActiveNet) setActiveNet(target.net);
    setViewZoom(target.zoom);
    if (target.panX != null && target.panY != null) setSchPan({ x: target.panX, y: target.panY });
    setSchemRightOpen(true);
  };

  const annotationDiff = {
    forward: diffAnnotationSets(
      instances.map((inst) => ({
        ref: inst.k,
        slug: inst.slug,
        ...(typeof inst.params?.footprint === 'string' ? { footprint: inst.params.footprint } : {})
      })),
      gpComponents.map((comp) => ({ ref: comp.id, slug: comp.kind, footprint: comp.footprint, value: comp.value }))
    ),
    backward: diffAnnotationSets(
      gpComponents.map((comp) => ({ ref: comp.id, slug: comp.kind, footprint: comp.footprint, value: comp.value })),
      instances.map((inst) => ({
        ref: inst.k,
        slug: inst.slug,
        ...(typeof inst.params?.footprint === 'string' ? { footprint: inst.params.footprint } : {})
      }))
    )
  };

  const clientToSvg = (clientX: number, clientY: number): [number, number] => {
    const svg = svgWrapRef.current ? svgWrapRef.current.querySelector('svg') : null;
    if (!svg) return [clientX, clientY];
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const sx = vb && r.width > 0 ? vb.width / r.width : 1;
    const sy = vb && r.height > 0 ? vb.height / r.height : 1;
    return [(clientX - r.left) * sx, (clientY - r.top) * sy];
  };

  /* 0333: recompute the routing HUD (halo radius, clearance status, length/Z0 tooltip)
   * for the in-progress trace from the last click to the current cursor position. */
  const updateRouteHud = (clientX: number, clientY: number) => {
    if (viewMode !== 'pcb' || traceTool === 'none' || !traceStart) {
      setRouteHud((prev) => (prev === null ? prev : null));
      return;
    }
    const pt = clientToSvg(clientX, clientY);
    const sx = Math.round(pt[0] / snapGrid) * snapGrid;
    const sy = Math.round(pt[1] / snapGrid) * snapGrid;
    const layer = traceTool === 'top' ? ('F.Cu' as const) : ('B.Cu' as const);
    const obstacles = manualTraces
      .filter((t) => (t.layer === 'top' ? 'F.Cu' : 'B.Cu') === layer)
      .map((t) => ({
        id: t.id,
        netId: `trace:${t.id}`,
        layer,
        segment: { x1: t.x1 * MM_PER_PX, y1: t.y1 * MM_PER_PX, x2: t.x2 * MM_PER_PX, y2: t.y2 * MM_PER_PX }
      }));
    const rule = DEFAULT_NET_CLASSES[0] ?? {
      id: 'default',
      traceWidthMm: ipcTraceWidth,
      clearanceMm: 0.15,
      viaDrillMm: 0.3,
      viaPadMm: 0.6
    };
    // Average dielectric height per copper layer (no stackup editor data is available here).
    const copperLayers = Math.max(1, (showTop ? 1 : 0) + (showBottom ? 1 : 0));
    const z0 = computeMicrostripImpedance({
      traceWidthMm: ipcTraceWidth,
      dielectricHeightMm: Math.max(0.05, thicknessMm / copperLayers)
    }).z0Ohm;
    setRouteHud(
      computeRouteHud(
        { x: sx * MM_PER_PX, y: sy * MM_PER_PX, layer },
        [{ x: traceStart[0] * MM_PER_PX, y: traceStart[1] * MM_PER_PX }],
        obstacles,
        rule,
        { impedanceOhm: z0, warnFactor: 2 }
      )
    );
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    /* Only the primary mouse button starts a drag; right/middle clicks belong to menus. */
    if (e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0) return;
    if (viewMode === 'pcb' && traceTool !== 'none') {
      const pt = clientToSvg(e.clientX, e.clientY);
      const sx = Math.round(pt[0] / snapGrid) * snapGrid;
      const sy = Math.round(pt[1] / snapGrid) * snapGrid;
      if (!traceStart) {
        setTraceStart([sx, sy]);
        onToast(`${traceTool === 'top' ? 'F.Cu' : 'B.Cu'} trace start set — click end point.`);
      } else {
        const t: ManualTrace = {
          id: 'mt_' + Date.now().toString(36),
          layer: traceTool,
          widthMm: ipcTraceWidth,
          x1: traceStart[0],
          y1: traceStart[1],
          x2: sx,
          y2: sy
        };
        setManualTraces((prev) => [...prev, t]);
        setTraceStart(null);
        setRouteHud(null);
        onToast(`Added ${traceTool === 'top' ? 'F.Cu' : 'B.Cu'} trace (${ipcTraceWidth.toFixed(2)} mm).`);
      }
      return;
    }
    if (viewMode === 'pcb' && measuring) {
      const pt = clientToSvg(e.clientX, e.clientY);
      setMeasurePts((prev) => {
        const p0 = prev[0];
        if (prev.length === 1 && p0 !== undefined) {
          const dx = Math.abs(pt[0] - p0[0]) * MM_PER_PX;
          const dy = Math.abs(pt[1] - p0[1]) * MM_PER_PX;
          const dist = Math.hypot(dx, dy);
          onToast(`Distance: ${dist.toFixed(2)} mm (ΔX ${dx.toFixed(2)} mm, ΔY ${dy.toFixed(2)} mm)`);
          return [p0, pt];
        }
        return [pt];
      });
      return;
    }
    if (viewMode === 'schematic' && typeof e.pointerId === 'number') {
      schPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (schPointersRef.current.size >= 2) {
        if (e.preventDefault) e.preventDefault();
        if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
        dragRef.current = null;
        schPanRef.current = null;
        schSuppressClickRef.current = true;
        const pts = Array.from(schPointersRef.current.values());
        const p0 = pts[0], p1 = pts[1];
        if (p0 === undefined || p1 === undefined) return;
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        schPinchRef.current = {
          startDist: Math.max(10, dist),
          startZoom: viewZoom,
          startMidX: (p0.x + p1.x) / 2,
          startMidY: (p0.y + p1.y) / 2,
          startPanX: schPan.x,
          startPanY: schPan.y
        };
        return;
      }
      if (schPinchRef.current || schSuppressClickRef.current) return;
    }
    const netEl = e.target && e.target.closest ? e.target.closest('[data-net]') : null;
    if (netEl && setActiveNet) {
      const n = parseInt(netEl.getAttribute('data-net') ?? '', 10);
      if (!Number.isNaN(n)) {
        setActiveNet((prev) => (prev === n ? null : n));
        return;
      }
    }
    if (viewMode === 'pcb' && pcb3d) return;
    const target = e.target && e.target.closest ? e.target.closest('[data-inst]') : null;
    if (!target) {
      if (viewMode === 'schematic') {
        if (e.preventDefault) e.preventDefault();
        schPanRef.current = { startX: e.clientX, startY: e.clientY, origX: schPan.x, origY: schPan.y, moved: false };
      }
      if (setActiveNet) setActiveNet(null);
      return;
    }
    const instId = target.getAttribute('data-inst');
    if (!instId) return;
    if (viewMode === 'schematic') {
      setSchAllSelected(false);
      setSchSelectedIds((prev) => toggleSelectionId(prev, instId, Boolean(e.shiftKey)));
    }
    const rec = rects.find((r) => r.id === instId);
    if (!rec) return;
    e.preventDefault();
    setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]);
    beginLayoutCommit(viewMode === 'pcb' ? 'Move PCB footprint' : 'Move schematic symbol');
    if (svgWrapRef.current && svgWrapRef.current.setPointerCapture) {
      try { svgWrapRef.current.setPointerCapture(e.pointerId); } catch (caught) { reportCaughtError('studio-SchemPcbView', caught); /* ignore */ }
    }
    dragRef.current = { id: instId, startX: e.clientX, startY: e.clientY, origX: rec.x, origY: rec.y };
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (viewMode === 'schematic' && typeof e.pointerId === 'number' && schPointersRef.current.has(e.pointerId)) {
      schPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (viewMode === 'schematic' && schPinchRef.current && schPointersRef.current.size >= 2) {
      if (e.preventDefault) e.preventDefault();
      const pts = Array.from(schPointersRef.current.values());
      const p0 = pts[0], p1 = pts[1];
      if (p0 === undefined || p1 === undefined) return;
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const midX = (p0.x + p1.x) / 2;
      const midY = (p0.y + p1.y) / 2;
      const nextZoom = computePinchZoom(schPinchRef.current.startZoom, schPinchRef.current.startDist, dist, 0.45, 2.8);
      setViewZoom(nextZoom);
      setSchPan({
        x: schPinchRef.current.startPanX + (midX - schPinchRef.current.startMidX),
        y: schPinchRef.current.startPanY + (midY - schPinchRef.current.startMidY)
      });
      return;
    }
    if (viewMode === 'pcb' && traceTool !== 'none') updateRouteHud(e.clientX, e.clientY);
    const sp = schPanRef.current;
    if (sp && viewMode === 'schematic') {
      const dx = e.clientX - sp.startX;
      const dy = e.clientY - sp.startY;
      if (Math.hypot(dx, dy) > 4) sp.moved = true;
      if (sp.moved) setSchPan({ x: sp.origX + dx, y: sp.origY + dy });
      return;
    }
    const d = dragRef.current;
    if (!d) return;
    const svg = svgWrapRef.current ? svgWrapRef.current.querySelector('svg') : null;
    let scale = viewZoom;
    if (svg && svg.viewBox && svg.viewBox.baseVal && svg.clientWidth > 0) {
      scale = (svg.clientWidth / svg.viewBox.baseVal.width) * viewZoom || viewZoom;
    }
    const nx = Math.max(20, Math.round((d.origX + (e.clientX - d.startX) / scale) / snapGrid) * snapGrid);
    const ny = Math.max(36, Math.round((d.origY + (e.clientY - d.startY) / scale) / snapGrid) * snapGrid);
    setPosMap((prev) => {
      const next = { ...prev, [d.id]: { x: nx, y: ny } };
      if (viewMode === 'schematic') schPosRef.current = next; else pcbPosRef.current = next;
      return next;
    });
  };

  const endDrag = (e?: PointerEvent<SVGSVGElement>) => {
    if (e && typeof e.pointerId === 'number') {
      schPointersRef.current.delete(e.pointerId);
    }
    if (schPinchRef.current) {
      if (schPointersRef.current.size < 2) schPinchRef.current = null;
      if (schPointersRef.current.size === 0) {
        setTimeout(() => { schSuppressClickRef.current = false; }, 60);
      }
      schPanRef.current = null;
      dragRef.current = null;
      cancelLayoutEdit();
      return;
    }
    if (schSuppressClickRef.current) {
      if (schPointersRef.current.size === 0) schSuppressClickRef.current = false;
      schPanRef.current = null;
      dragRef.current = null;
      cancelLayoutEdit();
      return;
    }
    if (schPanRef.current) {
      const moved = schPanRef.current.moved;
      schPanRef.current = null;
      if (!moved) {
        setSchAllSelected(false);
        setSchSelectedIds([]);
      }
    }
    if (dragRef.current) {
      dragRef.current = null;
      commitLayoutEdit();
    }
  };

  const pushPcbUndo = (snapshot = gpComponents) => {
    setGpUndoStack((prev) => [...prev.slice(-29), snapshot.map((c) => ({ ...c }))]);
    setGpRedoStack([]);
  };

  const undoLayout = () => {
    if (viewMode === 'pcb' && isGamepadStudio) {
      const last = gpUndoStack[gpUndoStack.length - 1];
      if (!last) { onToast('Nothing to undo.'); return; }
      setGpRedoStack((r) => [...r.slice(-29), gpComponents.map((c) => ({ ...c }))]);
      setGpUndoStack((s) => s.slice(0, -1));
      setGpComponents(last);
      onToast('Undid last PCB change.');
      return;
    }
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((s) => s.slice(0, -1));
    if (last.mode === 'schematic') { schPosRef.current = last.pos; setSchPos(last.pos); }
    else { pcbPosRef.current = last.pos; setPcbPos(last.pos); }
  };

  const redoLayout = () => {
    if (viewMode === 'pcb' && isGamepadStudio) {
      const next = gpRedoStack[gpRedoStack.length - 1];
      if (!next) { onToast('Nothing to redo.'); return; }
      setGpUndoStack((u) => [...u.slice(-29), gpComponents.map((c) => ({ ...c }))]);
      setGpRedoStack((r) => r.slice(0, -1));
      setGpComponents(next);
      onToast('Redid PCB change.');
    }
  };

  const selectAllObjects = () => {
    if (viewMode === 'pcb') {
      if (isReadOnlyPcbTab) return;
      setGpAllSelected(true);
      setGpSelectedIds(gpComponents.map((c) => c.id));
      onToast(`Selected all ${gpComponents.length} PCB objects (Esc to clear).`);
    } else {
      setSchAllSelected(true);
      setSchSelectedIds(instances.map((i) => i.id));
      onToast(`Selected all ${instances.length} schematic symbols (Esc to clear).`);
    }
  };

  const copySelectedPcb = () => {
    const targets = gpComponents.filter((c) => gpAllSelected || gpSelectedSet.has(c.id));
    if (!targets.length) { onToast('Select at least one component first.'); return; }
    setGpClipboard(targets.map((c) => ({ ...c })));
    onToast(`Copied ${targets.length} component${targets.length === 1 ? '' : 's'}.`);
  };

  const pasteClipboardPcb = () => {
    const src = gpClipboard.length ? gpClipboard : gpComponents.filter((c) => gpSelectedSet.has(c.id));
    if (!src.length) { onToast('Clipboard is empty.'); return; }
    pushPcbUndo();
    const { next, addedIds } = duplicateComponents(gpComponents, new Set(src.map((c) => c.id)), 4);
    setGpComponents(next);
    setGpAllSelected(false);
    setGpSelectedIds(addedIds);
    onToast(`Pasted ${addedIds.length} component${addedIds.length === 1 ? '' : 's'}.`);
  };

  const duplicateSelectedPcb = () => {
    const ids = gpAllSelected ? new Set(gpComponents.map((c) => c.id)) : gpSelectedSet;
    if (!ids.size) { onToast('Select a component to duplicate.'); return; }
    pushPcbUndo();
    const { next, addedIds } = duplicateComponents(gpComponents, ids, 4);
    setGpComponents(next);
    setGpAllSelected(false);
    setGpSelectedIds(addedIds);
    onToast(`Duplicated ${addedIds.length} component${addedIds.length === 1 ? '' : 's'}.`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ae = document.activeElement as HTMLElement | null;
      /* Never swallow browser-critical shortcuts, and let text fields keep native typing. */
      if (shouldIgnoreShortcut(e, ae, detectPlatform(navigator.userAgent))) return;

      const hasSel = viewMode === 'pcb'
        ? (gpAllSelected || gpSelectedIds.length > 0)
        : (schAllSelected || schSelectedIds.length > 0);
      const resolved = resolveCanvasShortcut(e, hasSel);
      if (!resolved) return;

      const { action, fast } = resolved;
      if (action === 'shortcuts-help') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (action === 'escape') {
        setShortcutsOpen(false);
        setDesignRuleOpen(false);
        setFindSimilarOpen(false);
        setCanvasPropsOpen(false);
        setPcbLibOpen(false);
        setMeasuring(false);
        setMeasurePts([]);
        setTraceTool('none');
        setPcbCursorTool('crosshair');
        setGpAllSelected(false);
        setGpSelectedIds([]);
        setGpActiveNetName(null);
        setSchAllSelected(false);
        setSchSelectedIds([]);
        if (setActiveNet) setActiveNet(null);
        return;
      }
      if (action === 'zoom-in') {
        e.preventDefault();
        if (viewMode === 'pcb') zoomPcbAroundCenter(1.25);
        else setViewZoom((z) => Math.min(4.0, Math.round((z * 1.2) * 100) / 100));
        return;
      }
      if (action === 'zoom-out') {
        e.preventDefault();
        if (viewMode === 'pcb') zoomPcbAroundCenter(1 / 1.25);
        else setViewZoom((z) => Math.max(0.25, Math.round((z / 1.2) * 100) / 100));
        return;
      }
      if (action === 'fit-view') {
        e.preventDefault();
        if (viewMode === 'pcb') {
          if (docTab === 'view3d') setView3dZoomSig((prev) => ({ seq: prev.seq + 1, factor: 1, reset: true }));
          else fitPcbCamera();
        } else {
          setViewZoom(1);
          setSchPan({ x: 0, y: 0 });
        }
        return;
      }
      if (action === 'pan-left' || action === 'pan-right' || action === 'pan-up' || action === 'pan-down') {
        e.preventDefault();
        const step = fast ? 24 : 10;
        const dx = action === 'pan-left' ? -step : action === 'pan-right' ? step : 0;
        const dy = action === 'pan-up' ? -step : action === 'pan-down' ? step : 0;
        if (viewMode === 'pcb') {
          setPcbCam((c) => ({ ...c, x: Number((c.x + dx / Math.max(0.25, c.k)).toFixed(2)), y: Number((c.y + dy / Math.max(0.25, c.k)).toFixed(2)) }));
        } else {
          setSchPan((p) => ({ x: p.x - dx * 2, y: p.y - dy * 2 }));
        }
        return;
      }

      if (isReadOnlyPcbTab) return;

      if (action === 'select-all') { e.preventDefault(); selectAllObjects(); return; }
      if (action === 'undo') { e.preventDefault(); undoLayout(); return; }
      if (action === 'redo') { e.preventDefault(); redoLayout(); return; }
      if (action === 'open-library') {
        e.preventDefault();
        if (viewMode === 'pcb') { setPcbLibEngine('EasyEDA'); setPcbLibOpen(true); }
        else setLibOpen(true);
        return;
      }
      if (action === 'find-similar' && viewMode === 'pcb') { e.preventDefault(); setFindSimilarOpen(true); return; }
      if (action === 'cycle-grid') {
        e.preventDefault();
        if (viewMode === 'pcb') {
          setGpGrid((g) => {
            const nextSize = g.sizeMm <= 0.5 ? 1 : g.sizeMm <= 1 ? 2 : g.sizeMm <= 2 ? 5 : 0.5;
            onToast(`Grid size: ${nextSize} mm`);
            return { ...g, sizeMm: nextSize };
          });
        } else {
          setSnapGrid((g) => (g === 4 ? 10 : g === 10 ? 20 : 4));
        }
        return;
      }
      if (action === 'tool-select') { setPcbCursorTool('select'); setTraceTool('none'); setMeasuring(false); return; }
      if (action === 'tool-pan') { setPcbCursorTool('pan'); setTraceTool('none'); setMeasuring(false); return; }
      if (action === 'tool-track' && viewMode === 'pcb') { setTraceTool((t) => (t === 'top' ? 'none' : 'top')); return; }
      if (action === 'tool-measure' && viewMode === 'pcb') { setMeasuring((v) => !v); return; }

      if (viewMode === 'pcb' && isGamepadStudio) {
        if (action === 'copy') { e.preventDefault(); copySelectedPcb(); return; }
        if (action === 'cut') { e.preventDefault(); copySelectedPcb(); deleteSelectedPcbComp(); return; }
        if (action === 'paste') { e.preventDefault(); pasteClipboardPcb(); return; }
        if (action === 'duplicate') { e.preventDefault(); duplicateSelectedPcb(); return; }
        if (action === 'delete') { e.preventDefault(); deleteSelectedPcbComp(); return; }
        if (action === 'rotate-cw') { e.preventDefault(); rotateSelectedPcbComp(90); return; }
        if (action === 'rotate-ccw') { e.preventDefault(); rotateSelectedPcbComp(-90); return; }
        if (action === 'flip') { e.preventDefault(); flipSelectedPcbComp(); return; }
        if (action === 'nudge-left' || action === 'nudge-right' || action === 'nudge-up' || action === 'nudge-down') {
          e.preventDefault();
          const step = Math.max(0.25, pcbSnapMm) * (fast ? 5 : 1);
          const dx = action === 'nudge-left' ? -step : action === 'nudge-right' ? step : 0;
          const dy = action === 'nudge-up' ? -step : action === 'nudge-down' ? step : 0;
          pushPcbUndo();
          setGpComponents((prev) => nudgeComponents(prev, gpAllSelected ? new Set(prev.map((c) => c.id)) : gpSelectedSet, dx, dy));
        }
      } else if (viewMode === 'schematic' && (action === 'nudge-left' || action === 'nudge-right' || action === 'nudge-up' || action === 'nudge-down')) {
        e.preventDefault();
        const step = snapGrid * (fast ? 4 : 1);
        const dx = action === 'nudge-left' ? -step : action === 'nudge-right' ? step : 0;
        const dy = action === 'nudge-up' ? -step : action === 'nudge-down' ? step : 0;
        const ids = schAllSelected ? instances.map((i) => i.id) : schSelectedIds;
        if (!ids.length) return;
        const before = currentLayout();
        setUndoStack((s) => [...s.slice(-24), { mode: 'schematic', pos: schPos }]);
        const next = { ...schPosRef.current };
        ids.forEach((id) => {
          const rec = rects.find((r) => r.id === id);
          const cur = next[id] || (rec ? { x: rec.x, y: rec.y } : { x: 80, y: 80 });
          next[id] = { x: Math.max(20, cur.x + dx), y: Math.max(36, cur.y + dy) };
        });
        schPosRef.current = next;
        setSchPos(next);
        if (onLayoutCommit) onLayoutCommit(before, { schPos: next, pcbPos: { ...pcbPosRef.current } }, 'Nudge schematic symbols');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const boardStyle: CSSProperties = {
    transform: `translate(${schPan.x}px, ${schPan.y}px) scale(${viewZoom})`,
    transformOrigin: 'center center',
    transition: 'transform 0.06s linear'
  };

  const exportPng = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const vbMatch = svgMarkup.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
      const w = vbMatch ? parseFloat(vbMatch[1] ?? '') : 800;
      const h = vbMatch ? parseFloat(vbMatch[2] ?? '') : 500;
      const scale = dpiRasterScale(exportDpi);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (viewMode === 'pcb' && pcbFlip) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((png) => {
          if (png) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(png);
            a.download = `schemarick-${viewMode}${viewMode === 'pcb' && pcbFlip ? '-bottom' : ''}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            onToast(`Exported high-DPI ${viewMode} PNG (${canvas.width}×${canvas.height}).`);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); onToast('PNG export failed.'); };
    img.src = url;
  };

  const exportGerberZip = async () => {
    if (!(await confirmErcRelease())) return;
    const g = exportGerber(instances, wires, bySlug, pcbPos);
    const zipBytes = buildZip([
      { name: 'schemarick-top.gtl', content: g.gerber },
      { name: 'schemarick-bottom.gbl', content: g.bottom },
      { name: 'schemarick-top-mask.gts', content: g.topMask },
      { name: 'schemarick-bottom-mask.gbs', content: g.bottomMask },
      { name: 'schemarick-top-paste.gtp', content: g.topPaste },
      { name: 'schemarick-bottom-paste.gbp', content: g.bottomPaste },
      { name: 'schemarick-silk.gto', content: g.silk },
      { name: 'schemarick-bottom-silk.gbo', content: g.bottomSilk },
      { name: 'schemarick-outline.gko', content: g.outline },
      { name: 'schemarick-drill-PTH.drl', content: g.drill },
      { name: 'schemarick-drill-NPTH.drl', content: g.drillNpth },
      { name: 'schemarick-test.ipc', content: exportIpcD356(instances, nets, bySlug, pcbPos) },
      { name: 'schemarick-drill-legend.svg', content: exportDrillLegendSvg(instances, wires, bySlug, pcbPos) },
      { name: 'etch-top-1to1.svg', content: exportEtchMaskSvg(instances, wires, bySlug, pcbPos, 'top') },
      { name: 'etch-bottom-mirrored-1to1.svg', content: exportEtchMaskSvg(instances, wires, bySlug, pcbPos, 'bottom') }
    ]);
    downloadBytes('schemarick-gerber.zip', zipBytes);
    onToast(`Exported schemarick-gerber.zip (15 files · ${g.drillCount} PTH + ${g.npthCount} NPTH).`);
  };

  const exportFabZip = async () => {
    if (!(await confirmErcRelease())) return;
    const g = exportGerber(instances, wires, bySlug, pcbPos);
    const bom = exportJlcpcbBomCsv(instances, bySlug, L);
    const cpl = exportCplCsv(instances, bySlug, L, pcbPos);
    const zipBytes = buildZip([
      { name: 'gerbers/schemarick-top.gtl', content: g.gerber },
      { name: 'gerbers/schemarick-bottom.gbl', content: g.bottom },
      { name: 'gerbers/schemarick-top-mask.gts', content: g.topMask },
      { name: 'gerbers/schemarick-bottom-mask.gbs', content: g.bottomMask },
      { name: 'gerbers/schemarick-top-paste.gtp', content: g.topPaste },
      { name: 'gerbers/schemarick-bottom-paste.gbp', content: g.bottomPaste },
      { name: 'gerbers/schemarick-silk.gto', content: g.silk },
      { name: 'gerbers/schemarick-bottom-silk.gbo', content: g.bottomSilk },
      { name: 'gerbers/schemarick-outline.gko', content: g.outline },
      { name: 'gerbers/schemarick-drill-PTH.drl', content: g.drill },
      { name: 'gerbers/schemarick-drill-NPTH.drl', content: g.drillNpth },
      { name: 'bom-jlcpcb.csv', content: bom },
      { name: 'cpl-jlcpcb.csv', content: cpl },
      { name: 'design-rules.txt', content: formatFabRules(fabPreset, thicknessMm, copperOz) }
    ]);
    downloadBytes(`schemarick-${fabPreset}.zip`, zipBytes);
    onToast(`Exported schemarick-${fabPreset}.zip (${FAB_PRESETS[fabPreset].label} rules).`);
  };

  const placeNewPcbComponent = (prefixBase: string, name: string, value: string, footprint: string, manufacturer = 'LCSC') => {
    const nextIdx = gpComponents.length + 1;
    const id = `${prefixBase}${nextIdx}`;
    const newComp: GamepadComponentSpec = {
      id,
      prefix: id,
      name,
      value,
      footprint,
      kind: 'resistor',
      layer: 'TopLayer',
      xMm: 75 + ((nextIdx % 5) - 2) * 5,
      yMm: 42 + ((Math.floor(nextIdx / 5) % 4) - 1.5) * 4,
      widthMm: 3.2,
      heightMm: 2.0,
      rotationDeg: 0,
      padCount: 2,
      lcsc: 'C25804',
      manufacturer,
      description: `${name} (${footprint}) placed from Library`,
      prefixVisible: true,
      nameVisible: false,
      locked: false,
      pins: [
        { pin: '1', name: '1', net: 'VCC', type: 'PWR' },
        { pin: '2', name: '2', net: 'GND', type: 'GND' }
      ]
    };
    pushPcbUndo();
    setGpComponents((prev) => [...prev, newComp]);
    setGpAllSelected(false);
    setGpSelectedIds([id]);
    setDocTab('pcb');
    onToast(`Placed ${name} (${footprint}) as ${id} on PCB.`);
  };

  const deleteSelectedPcbComp = () => {
    const ids = gpAllSelected ? new Set(gpComponents.map((c) => c.id)) : gpSelectedSet;
    if (!ids.size) return;
    const targets = gpComponents.filter((c) => ids.has(c.id) && !c.locked);
    if (!targets.length) { onToast('Selected component(s) are locked.'); return; }
    pushPcbUndo();
    const delIds = new Set(targets.map((t) => t.id));
    setGpComponents((prev) => prev.filter((c) => !delIds.has(c.id)));
    const now = new Date().toLocaleTimeString();
    setDeletedParts((prev) => [
      ...targets.map((target) => ({ id: target.id + '_' + Date.now() + Math.random(), prefix: target.prefix, name: target.name, deletedAt: now, spec: target })),
      ...prev
    ]);
    setGpAllSelected(false);
    setGpSelectedIds([]);
    onToast(`Moved ${targets.length === 1 ? (targets[0]?.prefix ?? '') : `${targets.length} components`} to Recycle Bin.`);
  };

  const rotateSelectedPcbComp = (deltaDeg: number) => {
    const ids = gpAllSelected ? new Set(gpComponents.map((c) => c.id)) : gpSelectedSet;
    if (!ids.size) return;
    pushPcbUndo();
    setGpComponents((prev) => rotateComponents(prev, ids, deltaDeg));
  };

  const flipSelectedPcbComp = () => {
    const ids = gpAllSelected ? new Set(gpComponents.map((c) => c.id)) : gpSelectedSet;
    if (!ids.size) return;
    pushPcbUndo();
    setGpComponents((prev) => flipComponents(prev, ids));
  };

  return (
    <div role="region" aria-label={viewMode === 'schematic' ? 'Schematic view' : 'PCB preview'}
      style={{
        position: 'absolute', inset: 0, zIndex: 25,
        background: '#e6e6e6',
        colorScheme: 'light',
        display: 'flex', flexDirection: 'column'
      }}>
      <input
        ref={logoInputRef}
        type="file"
        accept=".png,.svg,.jpg,.jpeg,.webp"
        hidden
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setSilkLogo({ dataUrl: reader.result, x: 24, y: 24, size: 42 });
              setShowSilk(true);
              onToast(`Imported silkscreen logo: ${f.name}`);
            }
          };
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
      />

      {/* Unified 2-Row EasyEDA Top Navbar (Mode-Matched for Schematic & PCB with [Board | Schematic | PCB] Switcher) */}
      <PcbTopMenuBar
        viewMode={viewMode}
        setViewMode={setViewMode}
        hasSelection={viewMode === 'pcb' ? (gpAllSelected || gpSelectedIds.length > 0) : (schAllSelected || schSelectedIds.length > 0)}
        photoView={viewMode === 'pcb' && docTab === 'photo'}
        pcb3d={viewMode === 'pcb' && docTab === 'view3d'}
        readOnlyView={isReadOnlyPcbTab}
        measuring={measuring}
        traceTool={traceTool}
        schemTheme={schemTheme}
        schemFrame={schemFrame}
        electronFlow={electronFlow}
        ercLabel={`ERC: ${ercSeverity.label}`}
        ercHasErrors={ercErrs > 0}
        leftSidebarOpen={viewMode === 'pcb' ? pcbLeftOpen : schemProjectOpen}
        onToggleLeftSidebar={() => {
          if (viewMode === 'pcb') setPcbLeftOpen((v) => !v);
          else setSchemProjectOpen((v) => !v);
        }}
        rightSidebarOpen={viewMode === 'pcb' ? pcbRightOpen : schemRightOpen}
        onToggleRightSidebar={() => {
          if (viewMode === 'pcb') setPcbRightOpen((v) => !v);
          else setSchemRightOpen((v) => !v);
        }}
        gitBranch={gitBranch}
        gitDirtyCount={gitDirtyCount}
        onOpenGit={onOpenGit}
        cursorTool={pcbCursorTool}
        onChangeCursorTool={(t) => {
          setPcbCursorTool(t);
          setTraceTool('none');
          setMeasuring(false);
        }}
        canUndo={viewMode === 'pcb' ? gpUndoStack.length > 0 : undoStack.length > 0}
        canRedo={viewMode === 'pcb' ? gpRedoStack.length > 0 : false}
        onUndo={undoLayout}
        onRedo={redoLayout}
        onSelectAll={selectAllObjects}
        onZoomIn={() => {
          if (viewMode === 'pcb') zoomPcbAroundCenter(1.3);
          else setViewZoom((z) => Math.min(4.0, Math.round((z * 1.2) * 100) / 100));
        }}
        onZoomOut={() => {
          if (viewMode === 'pcb') zoomPcbAroundCenter(1 / 1.3);
          else setViewZoom((z) => Math.max(0.25, Math.round((z / 1.2) * 100) / 100));
        }}
        onZoomReset={() => {
          if (viewMode === 'pcb') {
            if (docTab === 'view3d') setView3dZoomSig((prev) => ({ seq: prev.seq + 1, factor: 1, reset: true }));
            else fitPcbCamera();
          } else {
            setViewZoom(1);
            setSchPan({ x: 0, y: 0 });
          }
        }}
        onToggle2d={() => {
          if (viewMode === 'pcb') openPhotoViewTab();
        }}
        onToggle3d={() => {
          if (viewMode === 'pcb') open3dViewTab();
        }}
        onToggleMeasure={() => setMeasuring((v) => !v)}
        onToggleTopTrace={() => setTraceTool((t) => (t === 'top' ? 'none' : 'top'))}
        onToggleBottomTrace={() => setTraceTool((t) => (t === 'bottom' ? 'none' : 'bottom'))}
        onToggleDesignManager={() => {
          if (viewMode === 'pcb') setLeftExtTab('design-manager');
          else setDmOpen(true);
        }}
        onOpenLibrary={() => {
          if (viewMode === 'pcb') { setPcbLibEngine('EasyEDA'); setPcbLibOpen(true); }
          else setLibOpen(true);
        }}
        onOpenIndustrial={() => setIndOpen(true)}
        onOpenLayerManager={() => setLayerMgrSignal((s) => s + 1)}
        onOpenDesignRule={() => setDesignRuleOpen(true)}
        onOpenFindSimilar={() => setFindSimilarOpen(true)}
        onOpenCanvasProps={() => setCanvasPropsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onRotateSelected={rotateSelectedPcbComp}
        onFlipSelected={flipSelectedPcbComp}
        onDeleteSelected={deleteSelectedPcbComp}
        onDuplicateSelected={duplicateSelectedPcb}
        onCycleSchemTheme={() => setSchemTheme((t) => (t === 'dark' ? 'kicad' : t === 'kicad' ? 'paper' : t === 'paper' ? 'blueprint' : 'dark'))}
        onToggleSchemFrame={() => setSchemFrame((v) => !v)}
        onToggleElectronFlow={() => setElectronFlow((v) => !v)}
        onExportSvg={() => { download(`schemarick-${viewMode}.svg`, svgMarkup, 'image/svg+xml'); onToast(`Exported ${viewMode} SVG.`); }}
        onExportPng={exportPng}
        onExportSpice={() => { download('schemarick-circuit.cir', exportSpiceNetlist(instances, nets, bySlug), 'text/plain'); onToast('Exported SPICE netlist (.cir).'); }}
        onExportKicad={() => { download('schemarick-circuit.net', exportKicadNetlist(instances, nets, bySlug, L), 'text/plain'); onToast('Exported KiCad netlist (.net).'); }}
        onExportLtspice={() => { download('schemarick-circuit.asc', exportLtspiceAsc(instances, bySlug, L, schPos), 'text/plain'); onToast('Exported LTspice schematic (.asc).'); }}
        onExportWireCutList={() => { download('schemarick-wire-cutlist.csv', exportWireCutListCsv(instances, wires), 'text/csv'); onToast('Exported wire cut list (.csv).'); }}
        onExportGerberZip={exportGerberZip}
        onExportBom={() => { download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv'); onToast('Exported BOM (.csv).'); }}
        onExportCpl={() => { download('schemarick-cpl.csv', exportCplCsv(instances, bySlug, L, pcbPos), 'text/csv'); onToast('Exported Pick & Place CPL (.csv).'); }}
        onImportLogo={() => logoInputRef.current?.click()}
        onResetLayout={() => {
          if (viewMode === 'pcb') {
            pushPcbUndo();
            setGpComponents(GAMEPAD_COMPONENTS.map((c) => ({ ...c })));
            fitPcbCamera();
            onToast('Reset PCB layout & view.');
          } else {
            const before = currentLayout();
            setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]);
            schPosRef.current = {};
            setPosMap({});
            setViewZoom(1);
            setSchPan({ x: 0, y: 0 });
            if (onLayoutCommit) onLayoutCommit(before, currentLayout(), 'Reset schematic layout');
            onToast('Schematic auto-layout reset.');
          }
        }}
        onToast={onToast}
      />

      {/* Main Workspace Row */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {/* EasyEDA Left Icon Rail + Collapsible Drawer (PCB — toggled by top-left Parts button) */}
        {viewMode === 'pcb' && pcbLeftOpen && (
          <PcbLeftSidebar
            components={gpComponents}
            selectedId={gpSelectedId}
            onSelectComponent={(id) => setGpSelectedId(id)}
            activeNetName={gpActiveNetName}
            onSelectNet={setGpActiveNetName}
            deletedItems={deletedParts}
            onRestoreItem={(delId) => {
              const found = deletedParts.find((d) => d.id === delId);
              if (!found) return;
              pushPcbUndo();
              setGpComponents((prev) => [...prev, found.spec]);
              setDeletedParts((prev) => prev.filter((d) => d.id !== delId));
              onToast(`Restored ${found.prefix} to PCB.`);
            }}
            onOpenLibraryModal={(eng) => {
              setPcbLibEngine(eng ?? 'EasyEDA');
              setPcbLibOpen(true);
            }}
            onPlaceCommonPart={(label, variant, footprint) => {
              placeNewPcbComponent(label.slice(0, 1).toUpperCase(), variant, variant, footprint);
            }}
            onToast={onToast}
            externalOpenTab={leftExtTab}
            onClearExternalTab={() => setLeftExtTab(null)}
            drawerWidth={leftSidebarW}
            onChangeDrawerWidth={updateLeftSidebarW}
            projectPanel={(
              <WorkspaceProjectPanel
                activeFile="pcb"
                boardFileName={boardFileName}
                codeTitle={codeTitle}
                savedProjects={savedProjects}
                lightSurface={true}
                testId="pcb-project-sidebar"
                onOpenBoard={() => setViewMode && setViewMode('breadboard')}
                onOpenSchematic={() => setViewMode && setViewMode('schematic')}
                onOpenPcb={() => setDocTab('pcb')}
                onOpenCode={onOpenCode}
                onOpenSavedProject={onOpenSavedProject}
                onNewBlank={onNewBlank}
                onManageProjects={onManageProjects}
                gitBranch={gitBranch}
                gitDirtyCount={gitDirtyCount}
                onOpenGit={onOpenGit}
              />
            )}
          />
        )}

        {/* Schematic Project Sidebar (identical Workspace Files & Saved Projects panel as Board & PCB, resizable + toggled by top-left Parts button) */}
        {viewMode === 'schematic' && schemProjectOpen && (
          <>
            <aside
              aria-label="Schematic Project Sidebar"
              data-testid="schematic-project-sidebar"
              style={{
                width: leftSidebarW,
                flexShrink: 0,
                background: '#ffffff',
                color: '#1f2329',
                borderRight: '1px solid #d4d4d4',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                userSelect: 'none',
                colorScheme: 'light'
              }}
            >
              <div style={{
                height: 29,
                padding: '0 10px',
                background: '#f5f6f8',
                borderBottom: '1px solid #e0e0e0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
                fontWeight: 600
              }}>
                <span>Project</span>
                <button
                  type="button"
                  aria-label="Hide Project Sidebar"
                  onClick={() => setSchemProjectOpen(false)}
                  style={{ border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}
                >
                  ×
                </button>
              </div>
              <WorkspaceProjectPanel
                activeFile="schematic"
                boardFileName={boardFileName}
                codeTitle={codeTitle}
                savedProjects={savedProjects}
                lightSurface={true}
                testId="schematic-project-panel"
                onOpenBoard={() => setViewMode && setViewMode('breadboard')}
                onOpenSchematic={() => setDocTab('pcb')}
                onOpenPcb={() => setViewMode && setViewMode('pcb')}
                onOpenCode={onOpenCode}
                onOpenSavedProject={onOpenSavedProject}
                onNewBlank={onNewBlank}
                onManageProjects={onManageProjects}
                gitBranch={gitBranch}
                gitDirtyCount={gitDirtyCount}
                onOpenGit={onOpenGit}
              />
            </aside>
            <SidebarResizer
              side="left"
              width={leftSidebarW}
              minWidth={180}
              maxWidth={460}
              defaultWidth={246}
              onChangeWidth={updateLeftSidebarW}
              ariaLabel="Resize schematic project sidebar"
              testId="schematic-left-resizer"
            />
          </>
        )}

        {/* Center Canvas Column */}
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          {/* EasyEDA Document Tab Strip (Start + Current File across both Schematic & PCB) */}
          <div style={{
            height: 28, background: '#e5e5e5', borderBottom: '1px solid #c8c8c8',
            display: 'flex', alignItems: 'flex-end', paddingLeft: 2, gap: 1, flexShrink: 0, userSelect: 'none'
          }}>
            <button
              type="button"
              data-testid={viewMode === 'pcb' ? 'pcb-tab-start' : 'schematic-tab-start'}
              onClick={() => { setDocTab('start'); setPcb3d(false); }}
              style={{
                height: 25, padding: '0 14px', border: 'none',
                borderRight: '1px solid #cccccc',
                background: docTab === 'start' ? '#ffffff' : '#e5e5e5',
                color: '#333333', fontSize: 12, cursor: 'pointer'
              }}
            >
              Start
            </button>
            <button
              type="button"
              data-testid={viewMode === 'pcb' ? 'pcb-tab-current' : 'schematic-tab-current'}
              onClick={() => { setDocTab('pcb'); setPcb3d(false); }}
              style={{
                height: 26, padding: '0 12px', border: '1px solid #c8c8c8', borderBottom: 'none',
                borderRadius: '3px 3px 0 0',
                background: docTab === 'pcb' ? '#ffffff' : '#dcdcdc',
                color: '#1f2329', fontSize: 12, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 6
              }}
            >
              <span style={{ color: viewMode === 'pcb' ? '#22c55e' : '#3b82f6', fontSize: 11 }} aria-hidden="true">▣</span>
              <span>{viewMode === 'pcb' ? '*2.4G_Telecontr...' : '*Schematic_1'}</span>
            </button>
            {viewMode === 'pcb' && extraTabs.map((tab) => {
                const isActive = docTab === tab;
                const label = tab === 'photo' ? 'Photo View' : '3D View';
                return (
                  <div
                    key={tab}
                    style={{
                      height: 26,
                      padding: '0 8px 0 12px',
                      border: '1px solid #c8c8c8',
                      borderBottom: 'none',
                      borderRadius: '3px 3px 0 0',
                      background: isActive ? '#ffffff' : '#dcdcdc',
                      color: '#1f2329',
                      fontSize: 12,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => { setDocTab(tab); setPcb3d(tab === 'view3d'); }}
                      style={{
                        border: 'none', background: 'transparent', color: '#1f2329',
                        cursor: 'pointer', fontSize: 12, padding: 0,
                        display: 'inline-flex', alignItems: 'center', gap: 5
                      }}
                    >
                      {tab === 'photo' && <span style={{ color: '#22c55e', fontSize: 11 }} aria-hidden="true">▣</span>}
                      <span>{label}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Close ${label}`}
                      onClick={() => closeExtraTab(tab)}
                      style={{
                        border: 'none', background: 'transparent', color: '#7a7a7a',
                        cursor: 'pointer', fontSize: 12, padding: '0 2px', lineHeight: 1
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
            })}
          </div>

          {/* Top Ruler (shown in editable PCB, Schematic, and 2D Photo View; hidden in Start & 3D View) */}
          {(docTab === 'pcb' || docTab === 'photo') && (
            <PcbTopRuler
              widthPx={pcbVp.w}
              mmPerPx={MM_PER_PX}
              zoom={viewZoom}
              cursorX={rulerCursor.x}
              worldStartMm={viewMode === 'pcb' ? pcbCam.x : -schPan.x / Math.max(0.25, viewZoom) * MM_PER_PX - 120}
              pxPerMm={viewMode === 'pcb' ? pcbCam.k : viewZoom / MM_PER_PX * 0.28}
              lightEasyEda={true}
            />
          )}

          {/* Left Ruler + Canvas + Floating Toolboxes */}
          <div style={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative' }}>
            {(docTab === 'pcb' || docTab === 'photo') && (
              <PcbLeftRuler
                heightPx={pcbVp.h}
                mmPerPx={MM_PER_PX}
                zoom={viewZoom}
                cursorY={rulerCursor.y}
                worldStartMm={viewMode === 'pcb' ? pcbCam.y : -schPan.y / Math.max(0.25, viewZoom) * MM_PER_PX - 80}
                pxPerMm={viewMode === 'pcb' ? pcbCam.k : viewZoom / MM_PER_PX * 0.28}
                invertY={true}
                lightEasyEda={true}
              />
            )}

            {docTab === 'start' ? (
              <WorkspaceStartPage
                activeView={viewMode === 'pcb' ? 'pcb' : 'schematic'}
                testId={viewMode === 'pcb' ? 'pcb-start-page' : 'schematic-start-page'}
                projectTitle={projectTitle}
                boardFileName={boardFileName}
                codeTitle={codeTitle}
                codeFileCount={codeFileCount}
                partsCount={instances.length}
                wiresCount={wires.length}
                netsCount={(nets?.list ?? []).length}
                ercFindingsCount={findings.filter((f) => f.source === 'erc').length}
                activePresetId={activePresetId}
                presets={presets}
                savedProjects={savedProjects}
                gitBranch={gitBranch}
                gitDirtyCount={gitDirtyCount}
                recentCommits={recentCommits}
                onResumeActive={() => setDocTab('pcb')}
                onOpenBoard={() => setViewMode && setViewMode('breadboard')}
                onOpenSchematic={() => {
                  if (viewMode === 'schematic') setDocTab('pcb');
                  else if (setViewMode) setViewMode('schematic');
                }}
                onOpenPcb={() => {
                  if (viewMode === 'pcb') setDocTab('pcb');
                  else if (setViewMode) setViewMode('pcb');
                }}
                onOpenCode={() => onOpenCode && onOpenCode()}
                onNewBlank={() => {
                  if (onNewBlank) onNewBlank();
                  setDocTab('pcb');
                }}
                onImportJson={onImportJson}
                onLoadPreset={(pid) => {
                  if (onLoadPreset) onLoadPreset(pid);
                  setDocTab('pcb');
                }}
                onOpenSavedProject={(pr) => {
                  if (onOpenSavedProject) onOpenSavedProject(pr);
                  setDocTab('pcb');
                }}
                onManageProjects={() => onManageProjects && onManageProjects()}
                onOpenGit={() => onOpenGit && onOpenGit()}
              />
            ) : viewMode === 'pcb' && docTab === 'photo' ? (
              <div
                ref={svgWrapRef}
                onMouseMove={(e: { clientX: number; clientY: number }) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  if (rect) setRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                }}
                onMouseLeave={() => setRulerCursor({ x: null, y: null })}
                style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: photoSettings.background, position: 'relative' }}
              >
                <PcbPhotoViewCanvas
                  settings={photoSettings}
                  camera={pcbCam}
                  onCameraChange={setPcbCam}
                  onViewportSize={(sz) => {
                    setPcbVp((prev) => (prev.w === sz.w && prev.h === sz.h ? prev : sz));
                  }}
                  onCursorMm={setGpCursorMm}
                  probe={pcbProbeOverlay}
                />
              </div>
            ) : viewMode === 'pcb' && docTab === 'view3d' ? (
              <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: view3dSettings.background, position: 'relative' }}>
                <Pcb3DViewCanvas settings={view3dSettings} zoomDeltaSignal={view3dZoomSig} probe={pcbProbeOverlay} />
              </div>
            ) : isGamepadStudio ? (
              <div
                ref={svgWrapRef}
                onMouseMove={(e: { clientX: number; clientY: number }) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  if (rect) setRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                }}
                onMouseLeave={() => setRulerCursor({ x: null, y: null })}
                style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: '#000000', position: 'relative' }}
              >
                <PcbGamepadCanvas
                  components={gpComponents}
                  selectedId={gpSelectedId}
                  selectedIds={gpSelectedSet}
                  allSelected={gpAllSelected}
                  onSelectComponent={setGpSelectedId}
                  onSelectAll={selectAllObjects}
                  onDragStartCommit={() => pushPcbUndo()}
                  onMoveSelected={(dxMm, dyMm) => {
                    setGpComponents((prev) => nudgeComponents(prev, gpAllSelected ? new Set(prev.map((c) => c.id)) : gpSelectedSet, dxMm, dyMm));
                  }}
                  cursorMode={pcbCursorTool}
                  activeNetName={gpActiveNetName}
                  onSelectNet={setGpActiveNetName}
                  probeRefs={drcProbe?.refs ?? []}
                  probeNets={drcProbe?.nets ?? []}
                  layers={gpLayersSynced}
                  grid={gpGrid}
                  onChangeGrid={setGpGrid}
                  snapSizeMm={pcbSnapMm}
                  onChangeSnapSize={setPcbSnapMm}
                  maskColorOverride={maskColor === 'blue' ? '#0038a8' : maskColor === 'green' ? '#ff0000' : maskColor === 'black' ? '#18181b' : maskColor === 'purple' ? '#581c87' : '#ff0000'}
                  zoom={viewZoom}
                  camera={pcbCam}
                  onCameraChange={setPcbCam}
                  onViewportSize={(sz) => {
                    setPcbVp((prev) => {
                      if (prev.w === sz.w && prev.h === sz.h) return prev;
                      return sz;
                    });
                  }}
                  onCursorMm={setGpCursorMm}
                  onFitView={() => fitPcbCamera()}
                  onOpenFindSimilar={() => setFindSimilarOpen(true)}
                  onOpenLibrary={() => { setPcbLibEngine('EasyEDA'); setPcbLibOpen(true); }}
                  onOpenDesignRule={() => setDesignRuleOpen(true)}
                  onOpenLayerManager={() => setLayerMgrSignal((s) => s + 1)}
                  onOpenCanvasProperties={() => setCanvasPropsOpen(true)}
                  onPasteComponent={pasteClipboardPcb}
                  onToast={onToast}
                />

                {/* Floating, Draggable PCB Tools & Layers and Objects Windows (NEVER docked) */}
                <PcbStudioDock
                  traceTool={traceTool}
                  setTraceTool={setTraceTool}
                  measuring={measuring}
                  setMeasuring={setMeasuring}
                  showTop={showTop}
                  setShowTop={setShowTop}
                  showBottom={showBottom}
                  setShowBottom={setShowBottom}
                  showSilk={showSilk}
                  setShowSilk={setShowSilk}
                  showRatsnest={showRatsnest}
                  setShowRatsnest={setShowRatsnest}
                  outlinePreset={outlinePreset}
                  setOutlinePreset={setOutlinePreset}
                  onImportLogo={() => logoInputRef.current?.click()}
                  defaultToolsMin={true}
                  defaultLayersMin={true}
                  workspaceKey={`${projectTitle}:${boardFileName}`}
                  openLayerManagerSignal={layerMgrSignal}
                  onLayerExtraChange={(extra) => setGpLayerFlags((prev) => ({
                    ...prev,
                    bottomSilk: extra.bottomSilk ?? prev.bottomSilk,
                    outline: extra.outline ?? prev.outline,
                    multiLayer: extra.multi ?? prev.multiLayer,
                    doc: extra.doc ?? prev.doc,
                    topAsm: extra.topAsm ?? prev.topAsm
                  }))}
                  onObjectVisChange={(obj) => setGpLayerFlags((prev) => ({
                    ...prev,
                    prefixes: obj.prefix?.visible ?? prev.prefixes,
                    names: obj.name?.visible ?? prev.names,
                    tracks: obj.track?.visible ?? prev.tracks,
                    pads: obj.pad?.visible ?? prev.pads,
                    vias: obj.via?.visible ?? prev.vias,
                    copperPour: obj.copperArea?.visible ?? prev.copperPour
                  }))}
                  onToast={onToast}
                />
              </div>
            ) : (
              <div
                ref={svgWrapRef}
                data-testid="schematic-cad-canvas"
                data-all-selected={schAllSelected ? 'true' : 'false'}
                data-selected-count={schAllSelected ? instances.length : schSelectedIds.length}
                onPointerDown={onPointerDown}
                onPointerMove={(e: PointerEvent<SVGSVGElement>) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  if (rect) setRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                  onPointerMove(e);
                }}
                onPointerLeave={() => { setRulerCursor({ x: null, y: null }); setRouteHud(null); }}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflow: 'hidden',
                  position: 'relative',
                  display: 'grid',
                  placeItems: 'center',
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                  touchAction: 'none',
                  overscrollBehaviorX: 'contain',
                  cursor: pcbCursorTool === 'pan' ? 'grab' : 'crosshair',
                  backgroundColor: schemTheme === 'kicad' ? '#f7f6f2' : schemTheme === 'paper' ? '#f8fafc' : schemTheme === 'blueprint' ? '#072a4c' : '#000000',
                  backgroundImage: schemTheme === 'kicad'
                    ? 'radial-gradient(circle, rgba(120,115,104,0.48) 1px, transparent 1px)'
                    : schemTheme === 'paper'
                      ? 'linear-gradient(to right, rgba(15,23,42,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.08) 1px, transparent 1px), linear-gradient(to right, rgba(15,23,42,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.16) 1px, transparent 1px)'
                      : 'linear-gradient(to right, rgba(255,255,255,0.13) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.13) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.26) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.26) 1px, transparent 1px)',
                  backgroundSize: schemTheme === 'kicad'
                    ? `${10 * viewZoom}px ${10 * viewZoom}px`
                    : `${8 * viewZoom}px ${8 * viewZoom}px, ${8 * viewZoom}px ${8 * viewZoom}px, ${40 * viewZoom}px ${40 * viewZoom}px, ${40 * viewZoom}px ${40 * viewZoom}px`,
                  backgroundPosition: `${schPan.x}px ${schPan.y}px`
                }}
              >
                {/* Origin X=0 / Y=0 Crosshair Axes matching PCB CAD Canvas */}
                <div style={{ position: 'absolute', left: `calc(50% + ${schPan.x}px)`, top: 0, bottom: 0, width: 1, background: schemTheme === 'kicad' ? 'rgba(132,0,0,0.18)' : schemTheme === 'paper' ? 'rgba(100,116,139,0.35)' : 'rgba(140,140,140,0.55)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', top: `calc(50% + ${schPan.y}px)`, left: 0, right: 0, height: 1, background: schemTheme === 'kicad' ? 'rgba(132,0,0,0.18)' : schemTheme === 'paper' ? 'rgba(100,116,139,0.35)' : 'rgba(140,140,140,0.55)', pointerEvents: 'none' }} />
                {viewMode === 'pcb' && traceTool !== 'none' && routeHud && rulerCursor.x !== null && rulerCursor.y !== null && (
                  <>
                    <div
                      aria-hidden="true"
                      data-testid="route-halo"
                      style={{
                        position: 'absolute',
                        left: rulerCursor.x,
                        top: rulerCursor.y,
                        width: (routeHud.haloRadiusMm * 2) / MM_PER_PX,
                        height: (routeHud.haloRadiusMm * 2) / MM_PER_PX,
                        transform: 'translate(-50%, -50%)',
                        borderRadius: '50%',
                        border: `1.5px dashed ${routeHud.status === 'violation' ? '#dc2626' : routeHud.status === 'warn' ? '#d97706' : '#16a34a'}`,
                        background: routeHud.status === 'violation' ? 'rgba(220,38,38,.10)' : routeHud.status === 'warn' ? 'rgba(217,119,6,.08)' : 'rgba(22,163,74,.07)',
                        pointerEvents: 'none',
                        zIndex: 4
                      }}
                    />
                    <div
                      data-testid="route-hud"
                      data-status={routeHud.status}
                      className="mono"
                      style={{
                        position: 'absolute',
                        left: rulerCursor.x,
                        top: rulerCursor.y,
                        transform: 'translate(14px, 14px)',
                        padding: '4px 8px',
                        borderRadius: 6,
                        fontSize: 11,
                        whiteSpace: 'nowrap',
                        color: '#e2e8f0',
                        background: routeHud.status === 'violation' ? 'rgba(153,27,27,.92)' : routeHud.status === 'warn' ? 'rgba(146,64,14,.92)' : 'rgba(6,78,59,.92)',
                        pointerEvents: 'none',
                        zIndex: 5
                      }}
                    >
                      {routeHud.status.toUpperCase()} · {routeHud.tooltip}
                    </div>
                  </>
                )}
                {viewMode === 'pcb' && outlinePreset !== 'rect' && !pcb3d ? (
                  <HtmlMarkup style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}
                    html={renderCustomPcbOutlineSvg(buildPcbOutline(outlinePreset), {
                      maskColor: maskColor === 'red' ? '#b91c1c' : maskColor === 'blue' ? '#1d4ed8' : maskColor === 'black' ? '#18181b' : '#15803d',
                      showDimensions: true,
                      lightMode: appIsLight
                    })}
                  />
                ) : (
                  <HtmlMarkup style={{ ...boardStyle, width: 'min(86%, 1040px)', position: 'relative', zIndex: 2, userSelect: 'none', WebkitUserSelect: 'none' }} html={displaySvgMarkup} />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Resizable Right Property Inspector (Schematic Inspector / PCB CAD / Photo / 3D — toggled by top-right Workbench button) */}
        {viewMode === 'schematic' && schemRightOpen && (
          <>
            <SidebarResizer
              side="right"
              width={rightSidebarW}
              minWidth={210}
              maxWidth={480}
              defaultWidth={256}
              onChangeWidth={updateRightSidebarW}
              ariaLabel="Resize schematic right inspector"
              testId="schematic-right-resizer"
            />
            <SchematicInspectorPanel
              width={rightSidebarW}
              instances={instances}
              nets={nets ?? null}
              bySlug={bySlug}
              findings={findings}
              activeNet={activeNet != null ? `N${activeNet}` : null}
              onSelectNet={(name) => {
                if (!setActiveNet) return;
                if (!name) { setActiveNet(null); return; }
                const idx = Number.parseInt(name.replace(/^N/i, ''), 10);
                setActiveNet(Number.isFinite(idx) && idx >= 0 && idx < (nets?.list?.length ?? 0) ? idx : null);
              }}
              onFocusFinding={focusErcFinding}
              annotationDiff={annotationDiff}
              netlistParity={netlistParity}
              exportDpi={exportDpi}
              onChangeExportDpi={setExportDpi}
              schemTheme={schemTheme}
              onChangeTheme={setSchemTheme}
              schemFrame={schemFrame}
              onToggleFrame={() => setSchemFrame((v) => !v)}
              electronFlow={electronFlow}
              onToggleElectronFlow={() => setElectronFlow((v) => !v)}
              onClose={() => setSchemRightOpen(false)}
            />
          </>
        )}
        {pcbRightOpen && viewMode === 'pcb' && (docTab === 'photo' || docTab === 'view3d' || isGamepadStudio) && (
          <SidebarResizer
            side="right"
            width={rightSidebarW}
            minWidth={210}
            maxWidth={480}
            defaultWidth={256}
            onChangeWidth={updateRightSidebarW}
            ariaLabel="Resize PCB right inspector"
            testId="pcb-right-resizer"
          />
        )}
        {pcbRightOpen && viewMode === 'pcb' && docTab === 'photo' && (
          <PcbPhotoInspector
            settings={photoSettings}
            onChange={setPhotoSettings}
            cursorMm={gpCursorMm}
            width={rightSidebarW}
          />
        )}
        {pcbRightOpen && viewMode === 'pcb' && docTab === 'view3d' && (
          <Pcb3DInspector
            settings={view3dSettings}
            onChange={setView3dSettings}
            width={rightSidebarW}
          />
        )}
        {pcbRightOpen && isGamepadStudio && (
          <PcbInspectorPanel
            components={gpComponents}
            selectedId={gpSelectedId}
            selectedCount={gpAllSelected ? gpComponents.length : gpSelectedIds.length}
            onSelectComponent={(id) => setGpSelectedId(id)}
            onUpdateComponent={(id, patch) => {
              pushPcbUndo();
              setGpComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
            }}
            onResetComponent={(id) => {
              const orig = GAMEPAD_COMPONENTS.find((c) => c.id === id);
              if (!orig) return;
              pushPcbUndo();
              setGpComponents((prev) => prev.map((c) => (c.id === id ? { ...orig } : c)));
              onToast(`Reset ${orig.prefix} to factory placement.`);
            }}
            activeNetName={gpActiveNetName}
            onSelectNet={setGpActiveNetName}
            grid={gpGrid}
            setGrid={setGpGrid}
            snapSize={pcbSnapMm}
            onChangeSnapSize={setPcbSnapMm}
            cursorMm={gpCursorMm}
            layers={gpLayerFlags}
            setLayers={setGpLayerFlags}
            boardStats={{ vias: GAMEPAD_VIAS.length, traces: GAMEPAD_TRACES.length, nets: gpNetNames.length }}
            defaultCollapsed={false}
            lightMode={true}
            width={rightSidebarW}
            onCopyText={async (label, text) => {
              /* 0795: fall back to execCommand when the Clipboard API is restricted, and never claim success blindly. */
              const result = await copyTextToClipboard(text);
              onToast(result === 'failed' ? `Copy failed for ${label} - select the text and press Ctrl+C.` : `Copied ${label}: ${text}`);
            }}
          />
        )}
      </div>

      {/* Modals */}
      <DesignManagerPanel
        open={dmOpen}
        onClose={() => setDmOpen(false)}
        instances={instances}
        nets={nets}
        findings={findings}
        activeNet={activeNet}
        onSelectNet={setActiveNet}
      />
      {indOpen && (<IndustrialConsole
        open={indOpen}
        onClose={() => setIndOpen(false)}
        ercErrors={findings.filter((f) => f.source === 'erc' && f.kind === 'error').length}
        drcErrors={findings.filter((f) => f.source === 'drc' && f.kind === 'error').length}
        drcProbes={drcProbes}
        activeProbeKey={drcProbe?.key ?? null}
        onCrossProbe={crossProbeDrc}
        onDownload={download}
      />)}
      {libOpen && (<LibraryBrowserModal
        open={libOpen}
        onClose={() => setLibOpen(false)}
        catalog={catalogList}
        onPlace={(part) => onToast(`Selected ${part.name} (${part.slug})`)}
      />)}
      {pcbLibOpen && (<PcbLibraryModal
        open={pcbLibOpen}
        initialEngine={pcbLibEngine}
        onClose={() => setPcbLibOpen(false)}
        onPlacePart={(part) => placeNewPcbComponent('U', part.partNo, part.value, part.footprint, part.manufacturer)}
        onToast={onToast}
      />)}
      <PcbDesignRuleModal
        open={designRuleOpen}
        nets={gpNetNames}
        onClose={() => setDesignRuleOpen(false)}
        onApply={(summary) => onToast(summary)}
      />
      <PcbFindSimilarModal
        open={findSimilarOpen}
        components={gpComponents}
        onClose={() => setFindSimilarOpen(false)}
        onSelectMatches={(ids, summary) => {
          setGpAllSelected(false);
          setGpSelectedIds(ids);
          onToast(summary);
        }}
      />
      <PcbCanvasPropertiesModal
        open={canvasPropsOpen}
        grid={gpGrid}
        snapSizeMm={pcbSnapMm}
        onClose={() => setCanvasPropsOpen(false)}
        onUpdate={(nextGrid, nextSnap) => {
          setGpGrid(nextGrid);
          setPcbSnapMm(nextSnap);
          onToast(`Canvas properties updated (Grid ${nextGrid.sizeMm}mm, Snap ${nextSnap}mm).`);
        }}
      />
      {shortcutsOpen && (
        <div
          ref={shortcutsRef}
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          onClick={() => setShortcutsOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1350, background: 'rgba(15,23,42,0.45)',
            display: 'grid', placeItems: 'center', colorScheme: 'light'
          }}
        >
          <div
            onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
            style={{
              width: 440, maxWidth: '92vw', background: '#ffffff', color: '#1f2329',
              border: '1px solid #c6c6c6', borderRadius: 6, boxShadow: '0 14px 36px rgba(0,0,0,0.28)', overflow: 'hidden'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#f2f3f5', borderBottom: '1px solid #d4d4d4', fontSize: 13, fontWeight: 600 }}>
              <span>Keyboard Shortcuts ({viewMode === 'pcb' ? 'PCB' : 'Schematic'})</span>
              <button type="button" aria-label="Close shortcuts" onClick={() => setShortcutsOpen(false)} style={{ border: 'none', background: 'transparent', fontSize: 16, cursor: 'pointer', color: '#555' }}>×</button>
            </div>
            <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
              {CANVAS_SHORTCUT_LIST.map((row) => (
                <div key={row.keys} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 4 }}>
                  <kbd style={{ fontFamily: 'monospace', fontSize: 11, padding: '2px 6px', borderRadius: 3, background: '#f3f4f6', border: '1px solid #d1d5db', color: '#111827', whiteSpace: 'nowrap' }}>{row.keys}</kbd>
                  <span style={{ color: '#4b5563', textAlign: 'right' }}>{row.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={!!confirmRequest}
        title={confirmRequest?.title || 'Confirm'}
        message={confirmRequest?.message || ''}
        detail={confirmRequest?.detail}
        confirmLabel={confirmRequest?.confirmLabel}
        cancelLabel={confirmRequest?.cancelLabel}
        danger={!!confirmRequest?.danger}
        onConfirm={() => settleConfirm(true)}
        onCancel={() => settleConfirm(false)}
      />
    </div>
  );
}
