// SPDX-License-Identifier: MIT
/* Synchronized Schematic, 2D PCB, 2D Photo & 360° 3D CAD Pane Host.
 * Driven entirely by ProjectStore selectors and Studio bidirectional sync callbacks:
 * zero isolated component state, theme-aware dark/light surfaces, and full support
 * for both full-stage single view and side-by-side Split View.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { detectPlatform, shouldIgnoreShortcut } from './a11y-shortcuts.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import DesignManagerPanel from './DesignManagerPanel.tsx';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { DrcCrossProbe, probeTargetsFromFindings, type DrcProbeTarget } from './drc-cross-probe.ts';
import { reportCaughtError } from './error-reporting.ts';
import type { GitCommit } from './git-vcs.ts';
import { copyTextToClipboard } from './helpers.ts';
import type { IndustrialConsoleProps } from './IndustrialConsole.tsx';
import { LayoutCommitTracker, type ViewLayoutSnapshot } from './layout-history.ts';
import { LazyPaneFallback, lazyWithRetry } from './LazyBoundary.tsx';
import type { LibraryBrowserModalProps } from './LibraryBrowserModal.tsx';
import { projectCircuitToPcbScene, type PcbLiveScene } from './pcb-board-bridge.ts';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import { PcbCanvasPropertiesModal, PcbDesignRuleModal, PcbFindSimilarModal } from './PcbDialogs.tsx';
import PcbGamepadCanvas, {
  type GamepadGridSettings,
  type GamepadLayerVisibility,
  type PcbCamera
} from './PcbGamepadCanvas.tsx';
import PcbInspectorPanel from './PcbInspectorPanel.tsx';
import PcbLeftSidebar, { type DeletedPcbItem, type LeftRailTab } from './PcbLeftSidebar.tsx';
import type { PcbLibraryModalProps } from './PcbLibraryModal.tsx';
import type { Pcb3DViewCanvasProps, PcbPhotoViewCanvasProps } from './PcbPhotoAnd3DView.tsx';
import { PcbLeftRuler, PcbTopRuler } from './PcbRulers.tsx';
import { computeRouteHud, type RouteHud } from './pcb-route-constraints.ts';
import { DEFAULT_NET_CLASSES } from './industrial-engine.ts';
import {
  CANVAS_SHORTCUT_LIST,
  PCB_MAX_ZOOM,
  PCB_MIN_ZOOM,
  resolveCanvasShortcut,
  toggleSelectionId
} from './pcb-shortcuts.ts';
import PcbStudioDock from './PcbStudioDock.tsx';
import { checkSegmentClearance, detectAcidTraps } from './pcb-tools.ts';
import PcbTopMenuBar from './PcbTopMenuBar.tsx';
import type { PcbAlignOp } from './PcbTopMenuBar.tsx';
import {
  DEFAULT_3D_SETTINGS,
  DEFAULT_PHOTO_SETTINGS,
  type PhotoViewSettings,
  type View3DSettings
} from './pcb-view-settings.ts';
import { EMPTY_PCB_STATE, type PcbDocumentState } from './project-store.ts';
import { arrayOf, isBoolean, isFiniteNumber, isString, objectOf, oneOf, optional, parseJsonWith, recordOf } from './schema-guards.ts';
import {
  dpiRasterScale,
  estimatePowerMa,
  exportBoardStl,
  exportBomCsv,
  exportCplCsv,
  exportDrillLegendSvg,
  exportEtchMaskSvg,
  exportGerber,
  exportIpcD356,
  exportJlcpcbBomCsv,
  exportKicadNetlist,
  exportLtspiceAsc,
  exportSpiceNetlist,
  exportWireCutListCsv,
  FAB_PRESETS,
  formatFabRules,
  renderPcbSvg,
  renderSchematicSvg,
  runErc,
  type FabPresetId,
  type LogicFmtLike,
  type PcbMaskColor,
  type PcbSurfaceFinish,
  type PosEntry,
  type RectBox,
  type SchematicTheme
} from './schematic.ts';
import {
  compareNetlistChecksums,
  computeErcFocus,
  diffAnnotationSets,
  evaluateErcReleaseGate,
  summarizeErcSeverities,
  type ErcIssue
} from './schematic-tools.ts';
import SchematicCadCanvas from './SchematicCadCanvas.tsx';
import SchematicInspectorPanel from './SchematicInspectorPanel.tsx';
import SidebarResizer from './SidebarResizer.tsx';
import type { AddPartCommandInput, ComponentPatchInput } from './studio-sync-commands.ts';
import {
  annotateFindings,
  buildCurrentFlowOverlaySvg,
  buildManualTraceSvg,
  buildMarkerOverlaySvg,
  buildSilkLogoSvg,
  buildThermalOverlaySvg,
  checkPcbRectDrc,
  type AnnotatedFinding,
  type ManualTrace,
  type SilkLogo
} from './studio-wiring.ts';
import { componentPowerColor } from './sim-instruments.ts';
import WorkspaceProjectPanel, { type SavedProjectSummary } from './WorkspaceProjectPanel.tsx';
import WorkspaceStartPage, { type StartPresetItem } from './WorkspaceStartPage.tsx';
import { buildZip, downloadBytes } from './zip.ts';
import { checkDrcWasm } from '../wasm/sim-core-loader.ts';
import type { CircuitInstance, CircuitWire, ComponentDef, Netlist } from '../types/schemarick.d.ts';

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

/* 0732: heavy panes stay code-split on first use with retryable dynamic imports (0733). */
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

const MM_PER_PX = 2.54 / 18;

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

function traceStorageKey(instances: readonly CircuitInstance[]): string {
  const sig = instances.map((i) => `${i.id}:${i.slug}`).sort().join(',');
  return `schemarick:layout:v1:traces:${sig}`;
}

export type { ViewLayoutSnapshot } from './layout-history.ts';

interface SchemPcbViewProps {
  viewMode: 'schematic' | 'pcb';
  setViewMode: (mode: 'breadboard' | 'schematic' | 'pcb') => void;
  embeddedInSplit?: boolean;
  initialDocTab?: 'start' | 'pcb' | 'photo' | 'view3d';
  instances: CircuitInstance[];
  wires: CircuitWire[];
  nets: Netlist | null | undefined;
  pcb?: PcbDocumentState;
  pcbScene?: PcbLiveScene;
  bySlug: Map<string, ComponentDef>;
  L: LogicFmtLike;
  download: (name: string, text: string, type: string) => void;
  onToast: (msg: string) => void;
  selectedInstId?: string | null;
  onSelectInstId?: (instId: string | null) => void;
  activeNet: number | null;
  setActiveNet?: (v: number | null | ((prev: number | null) => number | null)) => void;
  activePcbNetName?: string | null;
  onSelectPcbNetName?: (netName: string | null) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onBeginUndoGesture?: (label: string) => void;
  onCommitUndoGesture?: () => void;
  onLayoutChange?: (layout: ViewLayoutSnapshot) => void;
  layout?: ViewLayoutSnapshot;
  layoutRevision?: number;
  onLayoutCommit?: (before: ViewLayoutSnapshot, after: ViewLayoutSnapshot, label: string) => void;
  onAddPart?: (input: AddPartCommandInput) => void;
  onDeleteParts?: (idsOrRefs: ReadonlyArray<string>) => void;
  onDuplicateParts?: (idsOrRefs: ReadonlyArray<string>) => void;
  onPatchPart?: (idOrRef: string, patch: ComponentPatchInput) => void;
  onMovePcbParts?: (refs: ReadonlyArray<string>, dxMm: number, dyMm: number) => void;
  onRotatePcbParts?: (refs: ReadonlyArray<string>, deltaDeg: number) => void;
  onFlipPcbParts?: (refs: ReadonlyArray<string>) => void;
  onConnectPins?: (
    from: { idOrRef: string; pin: string },
    to: { idOrRef: string; pin: string },
    pcbTrack?: { layer: 'TopLayer' | 'BottomLayer'; widthMm: number; points: Array<[number, number]> }
  ) => void;
  onAddFreeTrack?: (track: { layer: 'TopLayer' | 'BottomLayer'; net: string; widthMm: number; points: Array<[number, number]> }) => void;
  onDeleteTrack?: (trackId: string, disconnectWire: boolean) => void;
  onDeleteWireIdx?: (wireIdx: number) => void;
  onChangeOutlinePreset?: (preset: PcbOutlinePresetId) => void;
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
  leftSidebarSlot?: HTMLElement | null;
  rightInspectorSlot?: HTMLElement | null;
  onEnsureLeftSidebarOpen?: () => void;
  onEnsureRightSidebarOpen?: () => void;
  onCloseRightSidebar?: () => void;
}

export default function SchemPcbView({
  viewMode,
  setViewMode,
  embeddedInSplit = false,
  initialDocTab = 'pcb',
  instances,
  wires,
  nets,
  pcb = EMPTY_PCB_STATE,
  pcbScene: externalPcbScene,
  bySlug,
  L,
  download,
  onToast,
  selectedInstId,
  onSelectInstId,
  activeNet,
  setActiveNet,
  activePcbNetName,
  onSelectPcbNetName,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onBeginUndoGesture,
  onCommitUndoGesture,
  onLayoutChange,
  layout,
  layoutRevision,
  onLayoutCommit,
  onAddPart,
  onDeleteParts,
  onDuplicateParts,
  onPatchPart,
  onMovePcbParts,
  onRotatePcbParts,
  onFlipPcbParts,
  onConnectPins,
  onAddFreeTrack,
  onDeleteTrack,
  onDeleteWireIdx,
  onChangeOutlinePreset,
  boardFileName = '*Circuit_1.brd',
  projectTitle = 'Active Circuit',
  codeTitle = 'main.ino',
  codeFileCount = 1,
  activePresetId,
  presets = [],
  savedProjects = [],
  onOpenSavedProject,
  onNewBlank,
  onImportJson,
  onLoadPreset,
  onManageProjects,
  onOpenCode,
  gitBranch = 'main',
  gitDirtyCount = 0,
  recentCommits = [],
  onOpenGit,
  leftSidebarSlot = null,
  rightInspectorSlot = null,
  onEnsureLeftSidebarOpen,
  onEnsureRightSidebarOpen,
  onCloseRightSidebar
}: SchemPcbViewProps) {
  const [viewZoom, setViewZoom] = useState(1);
  const [exportDpi, setExportDpi] = useState<300 | 600>(300);
  const [pcbFlip] = useState(false);
  const [snapGrid, setSnapGrid] = useState(4);
  const [showTop, setShowTop] = useState(true);
  const [showBottom, setShowBottom] = useState(true);
  const [showSilk, setShowSilk] = useState(true);
  const [showRatsnest, setShowRatsnest] = useState(true);
  const [maskColor] = useState<PcbMaskColor>('green');
  const [finish] = useState<PcbSurfaceFinish>('enig');
  const [thicknessMm] = useState<number>(1.6);
  const [copperOz] = useState<number>(1);
  const [schemTheme, setSchemTheme] = useState<SchematicTheme>(() =>
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light' ? 'paper' : 'dark'
  );
  const [schemFrame, setSchemFrame] = useState(true);
  const [electronFlow, setElectronFlow] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [traceTool, setTraceTool] = useState<'none' | 'top' | 'bottom'>('none');
  const [ipcTraceWidth] = useState<number>(0.3);
  const [showThermal] = useState(false);
  const [silkLogo, setSilkLogo] = useState<SilkLogo | null>(null);
  const [showMarkers] = useState(true);

  const [pcbVp, setPcbVp] = useState({ w: 1080, h: 660 });
  const [pcbCam, setPcbCam] = useState<PcbCamera>({ x: -165, y: -105, k: 2.2 });
  const [docTab, setDocTab] = useState<'start' | 'pcb' | 'photo' | 'view3d'>(initialDocTab);
  const [photoSettings, setPhotoSettings] = useState<PhotoViewSettings>(() => ({ ...DEFAULT_PHOTO_SETTINGS }));
  const [view3dSettings, setView3dSettings] = useState<View3DSettings>(() => ({
    ...DEFAULT_3D_SETTINGS,
    layers: { ...DEFAULT_3D_SETTINGS.layers }
  }));

  const [pcbLibOpen, setPcbLibOpen] = useState(false);
  const [pcbLibEngine, setPcbLibEngine] = useState<'EasyEDA' | 'LCSC'>('EasyEDA');
  const [libOpen, setLibOpen] = useState(false);
  const [dmOpen, setDmOpen] = useState(false);
  const [indOpen, setIndOpen] = useState(false);
  const [layerMgrSignal, setLayerMgrSignal] = useState(0);
  const [designRuleOpen, setDesignRuleOpen] = useState(false);
  const [findSimilarOpen, setFindSimilarOpen] = useState(false);
  const [canvasPropsOpen, setCanvasPropsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const confirmReqRef = useRef<{ resolve: (ok: boolean) => void } | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<{
    title: string;
    message: string;
    detail?: string | readonly string[];
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
  } | null>(null);

  const [leftExtTab, setLeftExtTab] = useState<LeftRailTab>(null);
  const [pcbSnapMm, setPcbSnapMm] = useState(0.25);
  const [deletedParts, setDeletedParts] = useState<DeletedPcbItem[]>([]);
  const [pcbCursorTool, setPcbCursorTool] = useState<'select' | 'pan' | 'crosshair'>('select');
  const [cadLeftOpen, setCadLeftOpen] = useState(false);
  const [cadRightOpen, setCadRightOpen] = useState(false);
  const [leftSidebarW, setLeftSidebarW] = useState(246);
  const [rightSidebarW, setRightSidebarW] = useState(256);
  const [view3dZoomSig, setView3dZoomSig] = useState<{ seq: number; factor: number; reset?: boolean }>({ seq: 0, factor: 1 });

  const [gpSelectedIds, setGpSelectedIds] = useState<string[]>([]);
  const [gpAllSelected, setGpAllSelected] = useState(false);
  const [gpClipboardRefs, setGpClipboardRefs] = useState<string[]>([]);
  const [schSelectedIds, setSchSelectedIds] = useState<string[]>([]);
  const [schAllSelected, setSchAllSelected] = useState(false);
  const [selectedWireIdx, setSelectedWireIdx] = useState<number | null>(null);
  const [schPan, setSchPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rulerCursor, setRulerCursor] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [localPcbNet, setLocalPcbNet] = useState<string | null>(null);
  const [gpCursorMm, setGpCursorMm] = useState<{ x: number; y: number } | null>(null);
  const [drcProbe, setDrcProbe] = useState<DrcProbeTarget | null>(null);

  const [gpGrid, setGpGrid] = useState<GamepadGridSettings>({ sizeMm: 1, majorMult: 5, style: 'lines', brightness: 1.0 });
  const [gpLayerFlags, setGpLayerFlags] = useState<GamepadLayerVisibility>({
    topLayer: true, bottomLayer: true, topSilk: true, bottomSilk: true, outline: true,
    multiLayer: true, doc: true, topAsm: true, copperPour: true, vias: true, pads: true,
    tracks: true, prefixes: true, names: false, dimensions: true, keepouts: true, originAxes: true
  });

  const dragRef = useRef<{ active: boolean } | null>(null);
  const schPanRef = useRef<{ active: boolean } | null>(null);
  const schPinchRef = useRef<{ active: boolean } | null>(null);
  const schPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const shortcutsRef = useRef<HTMLDivElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useDialogA11y(shortcutsRef, () => setShortcutsOpen(false), shortcutsOpen);
  useModalScrollLock(shortcutsOpen);

  /* 0788: release drags cleanly on window blur, pointercancel, or visibility loss. */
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

  const [schPos, setSchPos] = useState<Record<string, PosEntry>>(() => {
    if (layout && Object.keys(layout.schPos).length > 0) return layout.schPos;
    try {
      const parsed = parseJsonWith(recordOf(posEntryGuard), localStorage.getItem(`schemarick:layout:v1:schematic`), 'layout');
      return parsed.ok ? parsed.value : {};
    } catch { return {}; }
  });
  const [pcbPos, setPcbPos] = useState<Record<string, PosEntry>>(() => layout?.pcbPos ?? {});
  const schPosRef = useRef(schPos); schPosRef.current = schPos;
  const pcbPosRef = useRef(pcbPos); pcbPosRef.current = pcbPos;
  const layoutTrackerRef = useRef(new LayoutCommitTracker());
  const appliedLayoutRevisionRef = useRef(-1);

  useEffect(() => {
    if (layoutRevision == null || layoutRevision === appliedLayoutRevisionRef.current) return;
    appliedLayoutRevisionRef.current = layoutRevision;
    setSchPos(layout?.schPos ?? {});
    setPcbPos(layout?.pcbPos ?? {});
  }, [layoutRevision, layout]);

  const traceKey = useMemo(() => traceStorageKey(instances), [instances]);
  const [manualTraces] = useState<ManualTrace[]>(() => {
    try {
      const parsed = parseJsonWith(arrayOf(manualTraceGuard, { maxLength: 20000 }), localStorage.getItem(traceKey), 'traces');
      return parsed.ok ? parsed.value : [];
    } catch (caught) {
      reportCaughtError('SchemPcbView', caught);
      return [];
    }
  });

  const pcbScene = useMemo<PcbLiveScene>(
    () => externalPcbScene ?? projectCircuitToPcbScene(instances, wires, nets, bySlug, { schPos, pcbPos }, pcb),
    [externalPcbScene, instances, wires, nets, bySlug, schPos, pcbPos, pcb]
  );

  const gpComponents = pcbScene.components;
  const gpNetNames = pcbScene.netNames;
  const effectivePcbNet = activePcbNetName !== undefined ? activePcbNetName : localPcbNet;
  const setEffectivePcbNet = (next: string | null) => {
    setLocalPcbNet(next);
    onSelectPcbNetName?.(next);
  };

  // Keep cross-view component selection synchronized between Board (`inst.id`) and PCB (`inst.k`)!
  useEffect(() => {
    if (!selectedInstId) return;
    const ref = pcbScene.instIdToRef.get(selectedInstId);
    if (ref && !gpSelectedIds.includes(ref)) {
      setGpSelectedIds([ref]);
    }
    if (!schSelectedIds.includes(selectedInstId)) {
      setSchSelectedIds([selectedInstId]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedInstId]);

  const gpSelectedId = gpSelectedIds[0] ?? null;
  const gpSelectedSet = useMemo(() => new Set(gpSelectedIds), [gpSelectedIds]);

  const selectPcbRef = (ref: string | null, additive = false) => {
    setGpAllSelected(false);
    if (!ref) {
      setGpSelectedIds([]);
      onSelectInstId?.(null);
      return;
    }
    const next = toggleSelectionId(gpSelectedIds, ref, additive);
    setGpSelectedIds(next);
    const primaryRef = next[0];
    const mappedInstId = primaryRef ? (pcbScene.refToInstId.get(primaryRef) ?? null) : null;
    onSelectInstId?.(mappedInstId);
  };

  const fitPcbCamera = (vpSize = pcbVp) => {
    const bw = Math.max(40, pcbScene.outline.widthMm);
    const bh = Math.max(30, pcbScene.outline.heightMm);
    const k = Math.max(0.9, Math.min(4.2, Math.min((vpSize.w * 0.68) / bw, (vpSize.h * 0.68) / bh)));
    setPcbCam({ x: -vpSize.w / (2 * k), y: -vpSize.h / (2 * k), k: Number(k.toFixed(3)) });
  };

  // Auto-fit PCB camera when board outline dimensions change meaningfully
  useEffect(() => {
    fitPcbCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcbScene.outline.id, pcbScene.outline.widthMm, pcbScene.outline.heightMm]);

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
      return { x: Number((wx - cx / nextK).toFixed(4)), y: Number((wy - cy / nextK).toFixed(4)), k: nextK };
    });
  };

  const currentLayout = (): ViewLayoutSnapshot => ({ schPos: { ...schPosRef.current }, pcbPos: { ...pcbPosRef.current } });

  const { svgMarkup, rects } = useMemo(() => {
    const res = viewMode === 'schematic'
      ? renderSchematicSvg(instances, wires, nets, bySlug, L, schPos, true, activeNet, schemTheme, schemFrame)
      : renderPcbSvg(instances, wires, nets, bySlug, L, pcbPos, true, activeNet, {
          showTop, showBottom, showSilk, showRatsnest, maskColor, finish, thicknessMm, copperOz
        });
    return typeof res === 'string' ? { svgMarkup: res, rects: [] as RectBox[] } : res;
  }, [viewMode, instances, wires, nets, bySlug, L, schPos, pcbPos, activeNet, schemTheme, schemFrame, showTop, showBottom, showSilk, showRatsnest, maskColor, finish, thicknessMm, copperOz]);

  const findings: AnnotatedFinding[] = useMemo(() => {
    const ercBase = annotateFindings(runErc(instances, wires, nets, bySlug), instances, nets, rects);
    if (viewMode === 'pcb' && rects.length > 1) {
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
          reportCaughtError('SchemPcbView', caught);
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
          const A = tracesMm[i];
          const B = tracesMm[j];
          if (!A || !B || A.layer !== B.layer) continue;
          const cl = checkSegmentClearance(A.a, A.b, A.widthMm, B.a, B.b, B.widthMm);
          if (!cl.ok) ercBase.push({ kind: 'warn', source: 'drc', rule: 'trace-clearance', message: `Trace clearance ${cl.clearanceMm.toFixed(2)} mm < 0.15 mm` });
        }
      }
      detectAcidTraps(tracesMm.flatMap((t) => [t.a, t.b])).forEach((h) =>
        ercBase.push({ kind: 'info', source: 'drc', rule: 'acid-trap', message: `Acid trap: ${h.angleDeg}° bend` })
      );
    }
    return ercBase;
  }, [viewMode, instances, wires, nets, bySlug, rects, manualTraces]);

  const drcCrossProbe = useMemo(() => new DrcCrossProbe(), []);
  const drcProbes = useMemo(() => probeTargetsFromFindings(findings.filter((f) => f.source === 'drc')), [findings]);
  const drcProbeViews = drcProbe
    ? drcCrossProbe.views({ components: gpComponents.map((c) => ({ ref: c.id, x: c.xMm, y: c.yMm })) })
    : null;
  const crossProbeDrc = (target: DrcProbeTarget) => {
    drcCrossProbe.select(target);
    setDrcProbe(target);
    if (target.refs[0] !== undefined) selectPcbRef(target.refs[0]);
    if (target.nets[0] !== undefined) setEffectivePcbNet(target.nets[0]);
    onToast(`Cross-probed ${target.ruleId} across views.`);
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
    } else {
      const flowSvg = buildCurrentFlowOverlaySvg(svgMarkup, electronFlow);
      if (flowSvg) extras.push(flowSvg);
    }
    if (viewMode === 'schematic' && (schAllSelected || schSelectedIds.length > 0)) {
      const selSet = new Set(schSelectedIds);
      const selRects = rects.filter((r) => schAllSelected || selSet.has(r.id));
      const isLightTheme = schemTheme === 'paper' || schemTheme === 'kicad';
      const selAccent = isLightTheme ? '#2563eb' : '#38bdf8';
      const selFill = isLightTheme ? 'rgba(37,99,235,0.07)' : 'rgba(56,189,248,0.09)';
      const selOverlay = selRects
        .map((r) => `<rect x="${r.x - 4}" y="${r.y - 4}" width="${r.w + 8}" height="${r.h + 8}" rx="4" fill="${selFill}" stroke="${selAccent}" stroke-width="1.4" stroke-dasharray="4 3" pointer-events="none"/>`)
        .join('');
      extras.push(`<g data-schem-selection="true">${selOverlay}</g>`);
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
  const ercGate = evaluateErcReleaseGate(ercIssues);

  const pcbNetGroups = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const comp of gpComponents) {
      for (const pin of comp.pins) {
        if (!pin.net || pin.net === 'NC') continue;
        const instId = pcbScene.refToInstId.get(comp.id) ?? comp.id;
        map.set(pin.net, [...(map.get(pin.net) ?? []), `${instId}.${pin.pin}`]);
      }
    }
    return [...map.entries()].map(([id, pins]) => ({ id, pins }));
  }, [gpComponents, pcbScene.refToInstId]);

  const netlistParity = useMemo(
    () => compareNetlistChecksums(
      { groups: (nets?.list ?? []).filter((n) => n.pins.length >= 2).map((n, i) => ({ id: i, pins: n.pins.map((p) => `${p.inst}.${p.pin}`) })) },
      { groups: pcbNetGroups }
    ),
    [nets, pcbNetGroups]
  );

  const annotationDiff = useMemo(() => ({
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
  }), [instances, gpComponents]);

  const askConfirm = (options: { title: string; message: string; detail?: string | readonly string[]; confirmLabel?: string; cancelLabel?: string; danger?: boolean }): Promise<boolean> =>
    new Promise((resolve) => {
      confirmReqRef.current = { resolve };
      setConfirmRequest(options);
    });

  const settleConfirm = (ok: boolean): void => {
    const request = confirmReqRef.current;
    confirmReqRef.current = null;
    setConfirmRequest(null);
    if (request) request.resolve(ok);
  };

  const confirmErcRelease = async (): Promise<boolean> => {
    const reasons: string[] = [];
    if (!ercGate.pass) reasons.push(`ERC: ${ercGate.summary}`);
    if (!netlistParity.equal) reasons.push(`Netlist checksum mismatch`);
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

  const isReadOnlyPcbTab = viewMode === 'pcb' && (docTab === 'photo' || docTab === 'view3d');
  const catalogList = useMemo(() => Array.from(bySlug.values()), [bySlug]);

  const deleteSelectedSynced = () => {
    if (viewMode === 'pcb') {
      const refs = gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds;
      if (!refs.length) return;
      const targets = gpComponents.filter((c) => refs.includes(c.id) && !c.locked);
      if (!targets.length) { onToast('Selected component(s) are locked.'); return; }
      const now = new Date().toLocaleTimeString();
      setDeletedParts((prev) => [
        ...targets.map((t) => ({ id: `${t.id}_${Date.now()}_${Math.random()}`, prefix: t.prefix, name: t.name, deletedAt: now, spec: t })),
        ...prev
      ]);
      onDeleteParts?.(targets.map((t) => t.id));
      setGpAllSelected(false);
      setGpSelectedIds([]);
    } else {
      const ids = schAllSelected ? instances.map((i) => i.id) : schSelectedIds;
      if (!ids.length) return;
      onDeleteParts?.(ids);
      setSchAllSelected(false);
      setSchSelectedIds([]);
    }
  };

  const duplicateSelectedSynced = () => {
    const targets = viewMode === 'pcb'
      ? (gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds)
      : (schAllSelected ? instances.map((i) => i.id) : schSelectedIds);
    if (!targets.length) { onToast('Select a component to duplicate.'); return; }
    onDuplicateParts?.(targets);
  };

  const rotateSelectedSynced = (deltaDeg: number) => {
    const targets = viewMode === 'pcb'
      ? (gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds)
      : (schAllSelected ? instances.map((i) => i.id) : schSelectedIds);
    if (!targets.length) return;
    onRotatePcbParts?.(targets, deltaDeg);
  };

  const flipSelectedSynced = () => {
    const targets = gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds;
    if (!targets.length) return;
    onFlipPcbParts?.(targets);
  };

  /* 0085: keyboard shortcut dispatcher handling every CANVAS_SHORTCUT_ACTIONS entry. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ae = document.activeElement as HTMLElement | null;
      if (shouldIgnoreShortcut(e, ae, detectPlatform(navigator.userAgent))) return;
      const hasSel = viewMode === 'pcb'
        ? (gpAllSelected || gpSelectedIds.length > 0)
        : (schAllSelected || schSelectedIds.length > 0);
      const resolved = resolveCanvasShortcut(e, hasSel);
      if (!resolved) return;

      const { action, fast } = resolved;
      if (action === 'shortcuts-help') { e.preventDefault(); setShortcutsOpen((v) => !v); return; }
      if (action === 'escape') {
        setShortcutsOpen(false);
        setDesignRuleOpen(false);
        setFindSimilarOpen(false);
        setCanvasPropsOpen(false);
        setPcbLibOpen(false);
        setMeasuring(false);
        setTraceTool('none');
        setPcbCursorTool('select');
        setGpAllSelected(false);
        setGpSelectedIds([]);
        setEffectivePcbNet(null);
        setSchAllSelected(false);
        setSchSelectedIds([]);
        setActiveNet?.(null);
        return;
      }
      if (action === 'zoom-in') {
        e.preventDefault();
        if (viewMode === 'pcb') zoomPcbAroundCenter(1.25);
        else setViewZoom((z) => Math.min(4.0, Math.round(z * 1.2 * 100) / 100));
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

      if (action === 'select-all') {
        e.preventDefault();
        if (viewMode === 'pcb') { setGpAllSelected(true); setGpSelectedIds(gpComponents.map((c) => c.id)); }
        else { setSchAllSelected(true); setSchSelectedIds(instances.map((i) => i.id)); }
        return;
      }
      if (action === 'undo') { e.preventDefault(); onUndo?.(); return; }
      if (action === 'redo') { e.preventDefault(); onRedo?.(); return; }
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
      if (action === 'copy') {
        e.preventDefault();
        const refs = viewMode === 'pcb' ? gpSelectedIds : schSelectedIds;
        setGpClipboardRefs(refs);
        if (refs.length) onToast(`Copied ${refs.length} part(s).`);
        return;
      }
      if (action === 'cut') {
        e.preventDefault();
        const refs = viewMode === 'pcb' ? gpSelectedIds : schSelectedIds;
        setGpClipboardRefs(refs);
        deleteSelectedSynced();
        return;
      }
      if (action === 'paste') {
        e.preventDefault();
        const src = gpClipboardRefs.length ? gpClipboardRefs : gpSelectedIds;
        if (src.length) onDuplicateParts?.(src);
        return;
      }
      if (action === 'duplicate') { e.preventDefault(); duplicateSelectedSynced(); return; }
      if (action === 'delete') { e.preventDefault(); deleteSelectedSynced(); return; }
      if (action === 'rotate-cw') { e.preventDefault(); rotateSelectedSynced(90); return; }
      if (action === 'rotate-ccw') { e.preventDefault(); rotateSelectedSynced(-90); return; }
      if (action === 'flip') { e.preventDefault(); flipSelectedSynced(); return; }
      if (action === 'nudge-left' || action === 'nudge-right' || action === 'nudge-up' || action === 'nudge-down') {
        e.preventDefault();
        if (viewMode === 'pcb') {
          const step = Math.max(0.25, pcbSnapMm) * (fast ? 5 : 1);
          const dx = action === 'nudge-left' ? -step : action === 'nudge-right' ? step : 0;
          const dy = action === 'nudge-up' ? -step : action === 'nudge-down' ? step : 0;
          const refs = gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds;
          if (refs.length) onMovePcbParts?.(refs, dx, dy);
        } else {
          const step = snapGrid * (fast ? 4 : 1);
          const dx = action === 'nudge-left' ? -step : action === 'nudge-right' ? step : 0;
          const dy = action === 'nudge-up' ? -step : action === 'nudge-down' ? step : 0;
          const ids = schAllSelected ? instances.map((i) => i.id) : schSelectedIds;
          if (!ids.length) return;
          const before = currentLayout();
          const next = { ...schPosRef.current };
          ids.forEach((id) => {
            const rec = rects.find((r) => r.id === id);
            const cur = next[id] || (rec ? { x: rec.x, y: rec.y } : { x: 80, y: 80 });
            next[id] = { x: Math.max(20, cur.x + dx), y: Math.max(36, cur.y + dy) };
          });
          schPosRef.current = next;
          setSchPos(next);
          onLayoutChange?.({ schPos: next, pcbPos: { ...pcbPosRef.current } });
          onLayoutCommit?.(before, { schPos: next, pcbPos: { ...pcbPosRef.current } }, 'Nudge schematic symbols');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const exportPng = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const vbMatch = svgMarkup.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
      const w = vbMatch ? Number.parseFloat(vbMatch[1] ?? '') : 800;
      const h = vbMatch ? Number.parseFloat(vbMatch[2] ?? '') : 500;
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
            a.download = `schemarick-${viewMode}.png`;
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

  const fabPreset: FabPresetId = 'jlcpcb';
  const estPowerMa = useMemo(() => estimatePowerMa(instances, bySlug), [instances, bySlug]);
  const activeRouteHud: RouteHud | null = useMemo(() => {
    if (viewMode !== 'pcb' || traceTool === 'none' || !gpCursorMm) return null;
    const rule = DEFAULT_NET_CLASSES[0] ?? { id: 'default', traceWidthMm: ipcTraceWidth, clearanceMm: 0.15, viaDrillMm: 0.3, viaPadMm: 0.6 };
    return computeRouteHud({ x: gpCursorMm.x, y: gpCursorMm.y, layer: traceTool === 'top' ? 'F.Cu' : 'B.Cu' }, [{ x: 0, y: 0 }], [], rule);
  }, [viewMode, traceTool, gpCursorMm, ipcTraceWidth]);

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
      { name: 'design-rules.txt', content: `${formatFabRules(fabPreset, thicknessMm, copperOz)}\nEst. Supply Current: ${estPowerMa} mA` }
    ]);
    downloadBytes(`schemarick-${fabPreset}.zip`, zipBytes);
    onToast(`Exported schemarick-${fabPreset}.zip (${FAB_PRESETS[fabPreset].label} bundle).`);
  };

  const exportStlMesh = () => {
    const stl = exportBoardStl(instances, bySlug, pcbPos, thicknessMm);
    download('schemarick-board.stl', stl, 'model/stl');
    onToast(`Exported 3D PCB mesh (${thicknessMm}mm FR-4 STL).`);
  };

  const gpLayersSynced: GamepadLayerVisibility = {
    ...gpLayerFlags,
    topLayer: showTop,
    bottomLayer: showBottom,
    topSilk: showSilk
  };

  return (
    <div
      role="region"
      aria-label={viewMode === 'schematic' ? 'Schematic view' : 'PCB editor'}
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        background: 'var(--bg-canvas)',
        color: 'var(--text-1)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative'
      }}
    >
      <input
        ref={logoInputRef}
        type="file"
        accept=".png,.svg,.jpg,.jpeg,.webp"
        hidden
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const f = e.target.files?.[0];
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

      {/* Contextual Theme-Aware CAD Ribbon */}
      <PcbTopMenuBar
        viewMode={viewMode}
        setViewMode={setViewMode}
        embeddedInSplit={embeddedInSplit}
        hasSelection={viewMode === 'pcb' ? (gpAllSelected || gpSelectedIds.length > 0) : (schAllSelected || schSelectedIds.length > 0)}
        photoView={viewMode === 'pcb' && docTab === 'photo'}
        pcb3d={viewMode === 'pcb' && docTab === 'view3d'}
        readOnlyView={isReadOnlyPcbTab}
        measuring={measuring}
        traceTool={traceTool}
        schemTheme={schemTheme}
        schemFrame={schemFrame}
        electronFlow={electronFlow}
        ercLabel={`ERC: ${ercSeverity.label}${activeRouteHud ? ` · ${activeRouteHud.status}` : ''}`}
        ercHasErrors={ercSeverity.error > 0}
        leftSidebarOpen={Boolean(leftSidebarSlot) || cadLeftOpen}
        onToggleLeftSidebar={onEnsureLeftSidebarOpen ? undefined : () => setCadLeftOpen((v) => !v)}
        rightSidebarOpen={Boolean(rightInspectorSlot) || cadRightOpen}
        onToggleRightSidebar={onEnsureRightSidebarOpen ? undefined : () => setCadRightOpen((v) => !v)}
        gitBranch={gitBranch}
        gitDirtyCount={gitDirtyCount}
        onOpenGit={onOpenGit}
        cursorTool={pcbCursorTool}
        onChangeCursorTool={(t) => { setPcbCursorTool(t); setTraceTool('none'); setMeasuring(false); }}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => onUndo?.()}
        onRedo={() => onRedo?.()}
        onSelectAll={() => {
          if (viewMode === 'pcb') { setGpAllSelected(true); setGpSelectedIds(gpComponents.map((c) => c.id)); }
          else { setSchAllSelected(true); setSchSelectedIds(instances.map((i) => i.id)); }
        }}
        onZoomIn={() => {
          if (viewMode === 'pcb') zoomPcbAroundCenter(1.25);
          else setViewZoom((z) => Math.min(4.0, Math.round(z * 1.2 * 100) / 100));
        }}
        onZoomOut={() => {
          if (viewMode === 'pcb') zoomPcbAroundCenter(1 / 1.25);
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
        onToggle2d={() => setDocTab((prev) => (prev === 'photo' ? 'pcb' : 'photo'))}
        onToggle3d={() => setDocTab((prev) => (prev === 'view3d' ? 'pcb' : 'view3d'))}
        onToggleMeasure={() => setMeasuring((v) => !v)}
        onToggleTopTrace={() => setTraceTool((t) => (t === 'top' ? 'none' : 'top'))}
        onToggleBottomTrace={() => setTraceTool((t) => (t === 'bottom' ? 'none' : 'bottom'))}
        onToggleDesignManager={() => {
          if (viewMode === 'pcb') {
            if (onEnsureLeftSidebarOpen) onEnsureLeftSidebarOpen();
            else setCadLeftOpen(true);
            setLeftExtTab('design-manager');
          } else {
            setDmOpen(true);
          }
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
        onRotateSelected={rotateSelectedSynced}
        onFlipSelected={flipSelectedSynced}
        onDeleteSelected={deleteSelectedSynced}
        onDuplicateSelected={duplicateSelectedSynced}
        onAlignSelected={(op: PcbAlignOp) => {
          const selIds = gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds;
          const targets = selIds.length >= 2
            ? gpComponents.filter((c) => selIds.includes(c.id))
            : gpComponents;
          if (targets.length < 2) { onToast('Select at least 2 PCB components to align or distribute.'); return; }
          const xs = targets.map((c) => c.xMm);
          const ys = targets.map((c) => c.yMm);
          const minX = Math.min(...xs), maxX = Math.max(...xs), midX = (minX + maxX) / 2;
          const minY = Math.min(...ys), maxY = Math.max(...ys), midY = (minY + maxY) / 2;
          if (op === 'dist-h') {
            const sorted = [...targets].sort((a, b) => a.xMm - b.xMm);
            const step = sorted.length > 1 ? (maxX - minX) / (sorted.length - 1) : 0;
            sorted.forEach((c, idx) => onPatchPart?.(c.id, { xMm: Math.round((minX + step * idx) * 100) / 100 }));
          } else if (op === 'dist-v') {
            const sorted = [...targets].sort((a, b) => a.yMm - b.yMm);
            const step = sorted.length > 1 ? (maxY - minY) / (sorted.length - 1) : 0;
            sorted.forEach((c, idx) => onPatchPart?.(c.id, { yMm: Math.round((minY + step * idx) * 100) / 100 }));
          } else {
            targets.forEach((c) => {
              if (op === 'left') onPatchPart?.(c.id, { xMm: minX });
              else if (op === 'center-h') onPatchPart?.(c.id, { xMm: Math.round(midX * 100) / 100 });
              else if (op === 'right') onPatchPart?.(c.id, { xMm: maxX });
              else if (op === 'top') onPatchPart?.(c.id, { yMm: minY });
              else if (op === 'middle-v') onPatchPart?.(c.id, { yMm: Math.round(midY * 100) / 100 });
              else if (op === 'bottom') onPatchPart?.(c.id, { yMm: maxY });
            });
          }
          onToast(`Aligned ${targets.length} components (${op}).`);
        }}
        onToggleCopperPour={() => {
          setGpLayerFlags((prev) => {
            const next = !prev.copperPour;
            onToast(next ? 'Copper pour enabled.' : 'Copper pour hidden.');
            return { ...prev, copperPour: next };
          });
        }}
        onCycleSchemTheme={() => setSchemTheme((t) => (t === 'dark' ? 'paper' : t === 'paper' ? 'kicad' : t === 'kicad' ? 'blueprint' : 'dark'))}
        onToggleSchemFrame={() => setSchemFrame((v) => !v)}
        onToggleElectronFlow={() => setElectronFlow((v) => !v)}
        onExportSvg={() => { download(`schemarick-${viewMode}.svg`, svgMarkup, 'image/svg+xml'); onToast(`Exported ${viewMode} SVG.`); }}
        onExportPng={exportPng}
        onExportSpice={() => { download('schemarick-circuit.cir', exportSpiceNetlist(instances, nets, bySlug), 'text/plain'); onToast('Exported SPICE netlist (.cir).'); }}
        onExportKicad={() => { download('schemarick-circuit.net', exportKicadNetlist(instances, nets, bySlug, L), 'text/plain'); onToast('Exported KiCad netlist (.net).'); }}
        onExportLtspice={() => { download('schemarick-circuit.asc', exportLtspiceAsc(instances, bySlug, L, schPos), 'text/plain'); onToast('Exported LTspice schematic (.asc).'); }}
        onExportWireCutList={() => { download('schemarick-wire-cutlist.csv', exportWireCutListCsv(instances, wires), 'text/csv'); onToast('Exported wire cut list (.csv).'); }}
        onExportGerberZip={() => { void exportGerberZip(); }}
        onExportFabZip={() => { void exportFabZip(); }}
        onExportBoardStl={exportStlMesh}
        onExportBom={() => { download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv'); onToast('Exported BOM (.csv).'); }}
        onExportCpl={() => { download('schemarick-cpl.csv', exportCplCsv(instances, bySlug, L, pcbPos), 'text/csv'); onToast('Exported Pick & Place CPL (.csv).'); }}
        onImportLogo={() => logoInputRef.current?.click()}
        onResetLayout={() => {
          const before = currentLayout();
          if (viewMode === 'pcb') {
            pcbPosRef.current = {};
            setPcbPos({});
            fitPcbCamera();
            onLayoutChange?.({ schPos: { ...schPosRef.current }, pcbPos: {} });
            onLayoutCommit?.(before, { schPos: { ...schPosRef.current }, pcbPos: {} }, 'Reset PCB auto-placement');
          } else {
            schPosRef.current = {};
            setSchPos({});
            setViewZoom(1);
            setSchPan({ x: 0, y: 0 });
            onLayoutChange?.({ schPos: {}, pcbPos: { ...pcbPosRef.current } });
            onLayoutCommit?.(before, { schPos: {}, pcbPos: { ...pcbPosRef.current } }, 'Reset schematic auto-layout');
          }
        }}
        onToast={onToast}
      />

      {/* Portal PCB Left Sidebar into Studio's Single Left Sidebar Slot when active */}
      {viewMode === 'pcb' && leftSidebarSlot && createPortal(
        <PcbLeftSidebar
          components={gpComponents}
          selectedId={gpSelectedId}
          onSelectComponent={(id) => selectPcbRef(id)}
          activeNetName={effectivePcbNet}
          onSelectNet={setEffectivePcbNet}
          deletedItems={deletedParts}
          onRestoreItem={(delId) => {
            const found = deletedParts.find((d) => d.id === delId);
            if (!found) return;
            onAddPart?.({
              name: found.spec.name,
              value: found.spec.value,
              footprint: found.spec.footprint,
              manufacturer: found.spec.manufacturer,
              lcsc: found.spec.lcsc,
              designatorPrefix: found.spec.prefix.replace(/\d+$/, '') || 'U',
              pcbMm: { xMm: found.spec.xMm, yMm: found.spec.yMm, layer: found.spec.layer === 'BottomLayer' ? 'BottomLayer' : 'TopLayer', rot: found.spec.rotationDeg }
            });
            setDeletedParts((prev) => prev.filter((d) => d.id !== delId));
          }}
          onOpenLibraryModal={(eng) => { setPcbLibEngine(eng ?? 'EasyEDA'); setPcbLibOpen(true); }}
          onPlaceCommonPart={(label, variant, footprint) => {
            onAddPart?.({
              name: label,
              value: variant,
              footprint,
              designatorPrefix: label.slice(0, 1).toUpperCase(),
              pcbMm: { xMm: pcbScene.outline.widthMm / 2, yMm: pcbScene.outline.heightMm / 2 }
            });
          }}
          onToast={onToast}
          externalOpenTab={leftExtTab}
          onClearExternalTab={() => setLeftExtTab(null)}
          drawerWidth={leftSidebarW}
          onChangeDrawerWidth={setLeftSidebarW}
          hideCollapseButton
          onExportGerberZip={() => { void exportGerberZip(); }}
          onExportFabZip={() => { void exportFabZip(); }}
          onExportBom={() => { download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv'); onToast('Exported BOM (.csv).'); }}
          onExportCpl={() => { download('schemarick-cpl.csv', exportCplCsv(instances, bySlug, L, pcbPos), 'text/csv'); onToast('Exported Pick & Place CPL (.csv).'); }}
          onOpenIndustrial={() => setIndOpen(true)}
          projectPanel={(
            <WorkspaceProjectPanel
              activeFile="pcb"
              boardFileName={boardFileName}
              codeTitle={codeTitle}
              savedProjects={savedProjects}
              testId="pcb-project-sidebar"
              onOpenBoard={() => setViewMode('breadboard')}
              onOpenSchematic={() => setViewMode('schematic')}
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
        />,
        leftSidebarSlot
      )}

      {/* Main CAD Workspace Body */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {viewMode === 'pcb' && !leftSidebarSlot && !onEnsureLeftSidebarOpen && cadLeftOpen && (
          <PcbLeftSidebar
            components={gpComponents}
            selectedId={gpSelectedId}
            onSelectComponent={(id) => selectPcbRef(id)}
            activeNetName={effectivePcbNet}
            onSelectNet={setEffectivePcbNet}
            deletedItems={deletedParts}
            onRestoreItem={(delId) => {
              const found = deletedParts.find((d) => d.id === delId);
              if (!found) return;
              onAddPart?.({
                name: found.spec.name,
                value: found.spec.value,
                footprint: found.spec.footprint,
                manufacturer: found.spec.manufacturer,
                lcsc: found.spec.lcsc,
                designatorPrefix: found.spec.prefix.replace(/\d+$/, '') || 'U',
                pcbMm: { xMm: found.spec.xMm, yMm: found.spec.yMm, layer: found.spec.layer === 'BottomLayer' ? 'BottomLayer' : 'TopLayer', rot: found.spec.rotationDeg }
              });
              setDeletedParts((prev) => prev.filter((d) => d.id !== delId));
            }}
            onOpenLibraryModal={(eng) => { setPcbLibEngine(eng ?? 'EasyEDA'); setPcbLibOpen(true); }}
            onPlaceCommonPart={(label, variant, footprint) => {
              onAddPart?.({
                name: label,
                value: variant,
                footprint,
                designatorPrefix: label.slice(0, 1).toUpperCase(),
                pcbMm: { xMm: pcbScene.outline.widthMm / 2, yMm: pcbScene.outline.heightMm / 2 }
              });
            }}
            onToast={onToast}
            externalOpenTab={leftExtTab}
            onClearExternalTab={() => setLeftExtTab(null)}
            drawerWidth={leftSidebarW}
            onChangeDrawerWidth={setLeftSidebarW}
            projectPanel={(
              <WorkspaceProjectPanel
                activeFile="pcb"
                boardFileName={boardFileName}
                codeTitle={codeTitle}
                savedProjects={savedProjects}
                testId="pcb-project-sidebar"
                onOpenBoard={() => setViewMode('breadboard')}
                onOpenSchematic={() => setViewMode('schematic')}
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

        {/* Center Document Tabs + Ruler + Canvas Stage */}
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          {!embeddedInSplit && (() => {
            const rawName = boardFileName.replace(/\.brd$/i, viewMode === 'pcb' ? '.pcb' : '.sch');
            const isDirty = rawName.startsWith('*');
            const extMatch = rawName.match(/(\.[a-z0-9]+)$/i);
            const ext = extMatch ? extMatch[1] : (viewMode === 'pcb' ? '.pcb' : '.sch');
            const cleanTitle = rawName.replace(/^\*/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
            return (
              <div className="mac-doc-tabs" role="tablist" aria-label={viewMode === 'pcb' ? 'PCB Documents' : 'Schematic Documents'} data-testid={viewMode === 'pcb' ? 'pcb-doc-tabs' : 'schematic-doc-tabs'}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={docTab === 'start'}
                  data-testid={viewMode === 'pcb' ? 'pcb-tab-start' : 'schematic-tab-start'}
                  className={`mac-doc-tab${docTab === 'start' ? ' active' : ''}`}
                  onClick={() => setDocTab('start')}
                >
                  <svg width="12.5" height="12.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.5 9.5L10 3.8l6.5 5.7" />
                    <path d="M5.5 8.5v7.2a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8.5" />
                  </svg>
                  <span>Start</span>
                </button>
                <span className="mac-doc-sep" aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={docTab === 'pcb'}
                  data-testid={viewMode === 'pcb' ? 'pcb-tab-current' : 'schematic-tab-current'}
                  className={`mac-doc-tab${docTab === 'pcb' ? ' active' : ''}`}
                  onClick={() => setDocTab('pcb')}
                >
                  {viewMode === 'pcb' ? (
                    <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="var(--green)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="4" width="14" height="12" rx="2" />
                      <circle cx="7" cy="10" r="1.4" />
                      <circle cx="13" cy="10" r="1.4" />
                      <path d="M8.4 10h3.2" />
                    </svg>
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="var(--accent-bright)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="4" y="3" width="12" height="14" rx="2" />
                      <path d="M7 8h6M7 11.5h4" />
                    </svg>
                  )}
                  <span className="mac-doc-tab-name">{cleanTitle}</span>
                  <span className="mac-doc-ext">{ext}</span>
                  {isDirty && <span className="mac-doc-dirty" title="Unsaved changes" aria-hidden="true" />}
                </button>
                {viewMode === 'pcb' && docTab === 'photo' && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={true}
                    className="mac-doc-tab active"
                    onClick={() => setDocTab('photo')}
                  >
                    <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="var(--teal)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="5" width="14" height="10" rx="2" />
                      <circle cx="10" cy="10" r="2.5" />
                    </svg>
                    <span>2D Photo</span>
                  </button>
                )}
                {viewMode === 'pcb' && docTab === 'view3d' && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={true}
                    className="mac-doc-tab active"
                    onClick={() => setDocTab('view3d')}
                  >
                    <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="var(--purple)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M10 3l6.5 3.7v6.6L10 17l-6.5-3.7V6.7L10 3Z" />
                      <path d="M10 10v7M10 10L3.5 6.7M10 10l6.5-3.3" />
                    </svg>
                    <span>3D View</span>
                  </button>
                )}
              </div>
            );
          })()}
          {(docTab === 'pcb' || docTab === 'photo') && (
            <PcbTopRuler
              widthPx={pcbVp.w}
              mmPerPx={MM_PER_PX}
              zoom={viewZoom}
              cursorX={rulerCursor.x}
              worldStartMm={viewMode === 'pcb' ? pcbCam.x : (-schPan.x / Math.max(0.25, viewZoom)) * MM_PER_PX - 120}
              pxPerMm={viewMode === 'pcb' ? pcbCam.k : (viewZoom / MM_PER_PX) * 0.28}
            />
          )}

          <div style={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative' }}>
            {(docTab === 'pcb' || docTab === 'photo') && (
              <PcbLeftRuler
                heightPx={pcbVp.h}
                mmPerPx={MM_PER_PX}
                zoom={viewZoom}
                cursorY={rulerCursor.y}
                worldStartMm={viewMode === 'pcb' ? pcbCam.y : (-schPan.y / Math.max(0.25, viewZoom)) * MM_PER_PX - 80}
                pxPerMm={viewMode === 'pcb' ? pcbCam.k : (viewZoom / MM_PER_PX) * 0.28}
                invertY={true}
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
                ercFindingsCount={ercFindingsForSummary.length}
                activePresetId={activePresetId}
                presets={presets}
                savedProjects={savedProjects}
                gitBranch={gitBranch}
                gitDirtyCount={gitDirtyCount}
                recentCommits={recentCommits}
                onResumeActive={() => setDocTab('pcb')}
                onOpenBoard={() => setViewMode('breadboard')}
                onOpenSchematic={() => { if (viewMode === 'schematic') setDocTab('pcb'); else setViewMode('schematic'); }}
                onOpenPcb={() => { if (viewMode === 'pcb') setDocTab('pcb'); else setViewMode('pcb'); }}
                onOpenCode={() => onOpenCode?.()}
                onNewBlank={() => { onNewBlank?.(); setDocTab('pcb'); }}
                onImportJson={onImportJson}
                onLoadPreset={(pid) => { onLoadPreset?.(pid); setDocTab('pcb'); }}
                onOpenSavedProject={(pr) => { onOpenSavedProject?.(pr); setDocTab('pcb'); }}
                onManageProjects={() => onManageProjects?.()}
                onOpenGit={() => onOpenGit?.()}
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
                  onViewportSize={(sz) => setPcbVp((prev) => (prev.w === sz.w && prev.h === sz.h ? prev : sz))}
                  onCursorMm={setGpCursorMm}
                  probe={pcbProbeOverlay}
                  scene={pcbScene}
                />
              </div>
            ) : viewMode === 'pcb' && docTab === 'view3d' ? (
              <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: view3dSettings.background, position: 'relative' }}>
                <Pcb3DViewCanvas
                  settings={view3dSettings}
                  zoomDeltaSignal={view3dZoomSig}
                  probe={pcbProbeOverlay}
                  scene={pcbScene}
                />
              </div>
            ) : viewMode === 'pcb' ? (
              <div
                ref={svgWrapRef}
                onMouseMove={(e: { clientX: number; clientY: number }) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  if (rect) setRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                }}
                onMouseLeave={() => setRulerCursor({ x: null, y: null })}
                style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: '#07090d', position: 'relative' }}
                onPointerUp={() => onCommitUndoGesture?.()}
              >
                <PcbGamepadCanvas
                  components={gpComponents}
                  scene={pcbScene}
                  showRatsnest={showRatsnest}
                  traceTool={traceTool}
                  traceWidthMm={ipcTraceWidth}
                  onCancelTraceTool={() => setTraceTool('none')}
                  onRouteConnectPads={(from, to, track) => {
                    onConnectPins?.({ idOrRef: from.ref, pin: from.pin }, { idOrRef: to.ref, pin: to.pin }, track);
                  }}
                  onAddFreeTrack={(track) => onAddFreeTrack?.(track)}
                  onDeleteTrack={(trackId, disconnectWire) => onDeleteTrack?.(trackId, disconnectWire)}
                  onDropCatalogPart={(slug, xMm, yMm) => {
                    onAddPart?.({ slug, pcbMm: { xMm, yMm, layer: 'TopLayer' } });
                  }}
                  selectedId={gpSelectedId}
                  selectedIds={gpSelectedSet}
                  allSelected={gpAllSelected}
                  onSelectComponent={selectPcbRef}
                  onSelectAll={() => { setGpAllSelected(true); setGpSelectedIds(gpComponents.map((c) => c.id)); }}
                  onDragStartCommit={() => onBeginUndoGesture?.('Move PCB footprint')}
                  onMoveSelected={(dxMm, dyMm) => {
                    const targets = gpAllSelected ? gpComponents.map((c) => c.id) : gpSelectedIds;
                    onMovePcbParts?.(targets, dxMm, dyMm);
                  }}
                  cursorMode={pcbCursorTool}
                  activeNetName={effectivePcbNet}
                  onSelectNet={setEffectivePcbNet}
                  probeRefs={drcProbe?.refs ?? []}
                  probeNets={drcProbe?.nets ?? []}
                  layers={gpLayersSynced}
                  grid={gpGrid}
                  onChangeGrid={setGpGrid}
                  snapSizeMm={pcbSnapMm}
                  onChangeSnapSize={setPcbSnapMm}
                  maskColorOverride={maskColor === 'blue' ? '#0e3260' : maskColor === 'red' ? '#5c1216' : maskColor === 'black' ? '#14171c' : maskColor === 'purple' ? '#32184f' : '#143d25'}
                  zoom={viewZoom}
                  camera={pcbCam}
                  onCameraChange={setPcbCam}
                  onViewportSize={(sz) => setPcbVp((prev) => (prev.w === sz.w && prev.h === sz.h ? prev : sz))}
                  onCursorMm={setGpCursorMm}
                  onFitView={() => fitPcbCamera()}
                  onOpenFindSimilar={() => setFindSimilarOpen(true)}
                  onOpenLibrary={() => { setPcbLibEngine('EasyEDA'); setPcbLibOpen(true); }}
                  onOpenDesignRule={() => setDesignRuleOpen(true)}
                  onOpenLayerManager={() => setLayerMgrSignal((s) => s + 1)}
                  onOpenCanvasProperties={() => setCanvasPropsOpen(true)}
                  onPasteComponent={() => {
                    const src = gpClipboardRefs.length ? gpClipboardRefs : gpSelectedIds;
                    if (src.length) onDuplicateParts?.(src);
                  }}
                  onToast={onToast}
                />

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
                  outlinePreset={pcb.outlinePreset}
                  setOutlinePreset={(preset) => onChangeOutlinePreset?.(preset)}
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
              <SchematicCadCanvas
                displaySvgMarkup={displaySvgMarkup}
                rects={rects}
                totalInstances={instances.length}
                schemTheme={schemTheme}
                viewZoom={viewZoom}
                setViewZoom={setViewZoom}
                schPan={schPan}
                setSchPan={setSchPan}
                snapGrid={snapGrid}
                cursorTool={pcbCursorTool}
                schSelectedIds={schSelectedIds}
                setSchSelectedIds={(updater) => {
                  setSchSelectedIds((prev) => {
                    const next = typeof updater === 'function' ? updater(prev) : updater;
                    onSelectInstId?.(next[0] ?? null);
                    return next;
                  });
                }}
                schAllSelected={schAllSelected}
                setSchAllSelected={setSchAllSelected}
                selectedWireIdx={selectedWireIdx}
                onSelectWireIdx={setSelectedWireIdx}
                {...(onDeleteWireIdx !== undefined ? { onDeleteWireIdx } : {})}
                activeNet={activeNet}
                {...(setActiveNet !== undefined ? { setActiveNet } : {})}
                posMap={schPos}
                onBeginSymbolDrag={() => layoutTrackerRef.current.begin(currentLayout(), 'Move schematic symbol')}
                onMoveSymbol={(id, nx, ny) => {
                  setSchPos((prev) => {
                    const next = { ...prev, [id]: { ...prev[id], x: nx, y: ny } };
                    schPosRef.current = next;
                    onLayoutChange?.({ schPos: next, pcbPos: { ...pcbPosRef.current } });
                    return next;
                  });
                }}
                onCommitSymbolDrag={() => {
                  const commit = layoutTrackerRef.current.commit(currentLayout());
                  if (commit) onLayoutCommit?.(commit.before, commit.after, commit.label);
                }}
                onCancelSymbolDrag={() => layoutTrackerRef.current.cancel()}
                onConnectPins={(from, to) => onConnectPins?.(from, to)}
                onDropCatalogPart={(slug, sx, sy) => onAddPart?.({ slug, schXY: [sx, sy] })}
                onRulerCursor={setRulerCursor}
                onToast={onToast}
              />
            )}
          </div>
        </div>

        {/* Unified Right CAD Inspector: Portals seamlessly into Studio's Single Right Sidebar */}
        {(() => {
          const activeInspectorNode =
            viewMode === 'schematic' ? (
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
                  setActiveNet(Number.isFinite(idx) && idx >= 0 ? idx : null);
                }}
                onFocusFinding={(finding) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  const target = computeErcFocus(finding, { width: rect?.width ?? 0, height: rect?.height ?? 0 }, viewZoom);
                  if (target.net != null) setActiveNet?.(target.net);
                  setViewZoom(target.zoom);
                  if (target.panX != null && target.panY != null) setSchPan({ x: target.panX, y: target.panY });
                }}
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
                onClose={() => { if (rightInspectorSlot && onCloseRightSidebar) onCloseRightSidebar(); else setCadRightOpen(false); }}
                hideCollapseButton={Boolean(rightInspectorSlot)}
              />
            ) : docTab === 'photo' ? (
              <PcbPhotoInspector settings={photoSettings} onChange={setPhotoSettings} cursorMm={gpCursorMm} width={rightSidebarW} />
            ) : docTab === 'view3d' ? (
              <Pcb3DInspector settings={view3dSettings} onChange={setView3dSettings} width={rightSidebarW} />
            ) : (
              <PcbInspectorPanel
                components={gpComponents}
                selectedId={gpSelectedId}
                selectedCount={gpAllSelected ? gpComponents.length : gpSelectedIds.length}
                onSelectComponent={(id) => selectPcbRef(id)}
                onUpdateComponent={(id, patch) => {
                  onPatchPart?.(id, {
                    ...(patch.prefix !== undefined ? { k: patch.prefix } : {}),
                    ...(patch.value !== undefined ? { value: patch.value } : {}),
                    ...(patch.footprint !== undefined ? { footprint: patch.footprint } : {}),
                    ...(patch.xMm !== undefined ? { xMm: patch.xMm } : {}),
                    ...(patch.yMm !== undefined ? { yMm: patch.yMm } : {}),
                    ...(patch.rotationDeg !== undefined ? { rotationDeg: patch.rotationDeg } : {}),
                    ...(patch.layer === 'TopLayer' || patch.layer === 'BottomLayer' ? { layer: patch.layer } : {}),
                    ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
                    ...(patch.prefixVisible !== undefined ? { prefixVisible: patch.prefixVisible } : {}),
                    ...(patch.nameVisible !== undefined ? { nameVisible: patch.nameVisible } : {})
                  });
                }}
                onResetComponent={(id) => onPatchPart?.(id, { rotationDeg: 0, layer: 'TopLayer' })}
                activeNetName={effectivePcbNet}
                onSelectNet={setEffectivePcbNet}
                grid={gpGrid}
                setGrid={setGpGrid}
                snapSize={pcbSnapMm}
                onChangeSnapSize={setPcbSnapMm}
                cursorMm={gpCursorMm}
                layers={gpLayerFlags}
                setLayers={setGpLayerFlags}
                boardStats={{ vias: pcbScene.vias.length, traces: pcbScene.tracks.length, nets: gpNetNames.length }}
                width={rightSidebarW}
                onCopyText={async (label, text) => {
                  const result = await copyTextToClipboard(text);
                  onToast(result === 'failed' ? `Copy failed for ${label}` : `Copied ${label}: ${text}`);
                }}
                hideCollapseButton={Boolean(rightInspectorSlot)}
              />
            );

          if (rightInspectorSlot) {
            return createPortal(activeInspectorNode, rightInspectorSlot);
          }
          if (!onEnsureRightSidebarOpen && cadRightOpen) {
            return (
              <>
                {viewMode === 'schematic' && (
                  <SidebarResizer side="right" width={rightSidebarW} minWidth={210} maxWidth={480} defaultWidth={256} onChangeWidth={setRightSidebarW} ariaLabel="Resize schematic inspector" testId="schematic-right-resizer" />
                )}
                {activeInspectorNode}
              </>
            );
          }
          return null;
        })()}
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
        onPlace={(part) => {
          onAddPart?.({ slug: part.slug });
          setLibOpen(false);
        }}
      />)}
      {pcbLibOpen && (<PcbLibraryModal
        open={pcbLibOpen}
        initialEngine={pcbLibEngine}
        catalog={catalogList}
        onClose={() => setPcbLibOpen(false)}
        onPlacePart={(part) => {
          if (part.catalogSlug) {
            onAddPart?.({
              slug: part.catalogSlug,
              pcbMm: { xMm: pcbScene.outline.widthMm / 2, yMm: pcbScene.outline.heightMm / 2, layer: 'TopLayer' }
            });
          } else {
            onAddPart?.({
              partNo: part.partNo,
              name: part.partNo,
              value: part.value,
              footprint: part.footprint,
              manufacturer: part.manufacturer,
              pcbMm: { xMm: pcbScene.outline.widthMm / 2, yMm: pcbScene.outline.heightMm / 2, layer: 'TopLayer' }
            });
          }
        }}
        onToast={onToast}
      />)}
      <PcbDesignRuleModal open={designRuleOpen} nets={gpNetNames} onClose={() => setDesignRuleOpen(false)} onApply={(summary) => onToast(summary)} />
      <PcbFindSimilarModal
        open={findSimilarOpen}
        components={gpComponents}
        onClose={() => setFindSimilarOpen(false)}
        onSelectMatches={(ids, summary) => { setGpAllSelected(false); setGpSelectedIds(ids); onToast(summary); }}
      />
      <PcbCanvasPropertiesModal
        open={canvasPropsOpen}
        grid={gpGrid}
        snapSizeMm={pcbSnapMm}
        onClose={() => setCanvasPropsOpen(false)}
        onUpdate={(nextGrid, nextSnap) => { setGpGrid(nextGrid); setPcbSnapMm(nextSnap); onToast(`Grid ${nextGrid.sizeMm}mm · Snap ${nextSnap}mm`); }}
      />
      {shortcutsOpen && (
        <div
          ref={shortcutsRef}
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          onClick={() => setShortcutsOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 1350, background: 'rgba(2,6,23,0.58)', display: 'grid', placeItems: 'center' }}
        >
          <div
            onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
            style={{
              width: 440, maxWidth: '92vw', background: 'var(--surface-1)', color: 'var(--text-1)',
              border: '1px solid var(--stroke-strong)', borderRadius: 12, boxShadow: 'var(--shadow-pop)', overflow: 'hidden'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-2)', borderBottom: '1px solid var(--stroke)', fontSize: 13, fontWeight: 600 }}>
              <span>Keyboard Shortcuts ({viewMode === 'pcb' ? 'PCB' : 'Schematic'})</span>
              <button type="button" aria-label="Close shortcuts" onClick={() => setShortcutsOpen(false)} className="sw-btn">×</button>
            </div>
            <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
              {CANVAS_SHORTCUT_LIST.map((row) => (
                <div key={row.keys} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--stroke)', paddingBottom: 4 }}>
                  <kbd>{row.keys}</kbd>
                  <span style={{ color: 'var(--text-2)', textAlign: 'right' }}>{row.desc}</span>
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
