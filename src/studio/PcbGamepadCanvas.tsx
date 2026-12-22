// SPDX-License-Identifier: MIT
/* Live Interactive 2-Layer PCB CAD Canvas with camera-driven pan/zoom, adaptive CAD grid,
 * dynamic board outlines (Rect, Rounded, Badge, Uno Shield, 150x85mm Gamepad),
 * live ratsnest airwires, interactive pad-to-pad & free copper track routing
 * (bidirectionally synced with Board & Schematic), drag-and-drop catalog placement,
 * and viewport-clamped keyboard-accessible context menu.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, DragEvent } from 'react';
import { clampContextMenu, menuIndexForKey } from './a11y-popup.ts';
import { screenToWorld, zoomToFit } from './camera.ts';
import type { PcbLiveScene, PcbRatsnestAirwire } from './pcb-board-bridge.ts';
import { buildPcbOutline, type PcbOutlineGeometry } from './pcb-custom-shapes.ts';
import { computeComponentPadsMm, type PcbPadWorldMm } from './pcb-footprint-mapper.ts';
import {
  EASYEDA_COLORS,
  GAMEPAD_BOARD_HEIGHT_MM,
  GAMEPAD_BOARD_WIDTH_MM,
  GAMEPAD_TRACES,
  GAMEPAD_VIAS,
  type GamepadComponentSpec
} from './pcb-gamepad-data.ts';
import { buildPcbGridPaths, computePinchZoom, PCB_MAX_ZOOM, PCB_MIN_ZOOM } from './pcb-shortcuts.ts';
import { resolveDragIntent } from './perf-input.ts';
import { PerfOverlayState, formatPerfOverlayLines } from './perf-utils.ts';
import type { PcbTrackRecord, PcbViaRecord } from './project-store.ts';
import {
  isEditableFormTarget,
  usePcbWheelZoom,
  useViewportSizeObserver,
  type PcbCamera
} from './use-pcb-canvas-hooks.ts';

export type { PcbCamera };

const DEFAULT_CAMERA: PcbCamera = { x: -180, y: -120, k: 2.1 };

const viewBtnStyle: CSSProperties = {
  padding: '4px 10px',
  borderRadius: 7,
  border: '1px solid rgba(255,255,255,.22)',
  background: 'rgba(15,23,42,.72)',
  color: '#f8fafc',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer'
};

export interface GamepadLayerVisibility {
  topLayer: boolean;
  bottomLayer: boolean;
  topSilk: boolean;
  bottomSilk: boolean;
  outline: boolean;
  multiLayer: boolean;
  doc: boolean;
  topAsm: boolean;
  copperPour: boolean;
  vias: boolean;
  pads: boolean;
  tracks: boolean;
  prefixes: boolean;
  names: boolean;
  dimensions: boolean;
  keepouts: boolean;
  originAxes: boolean;
}

export interface GamepadGridSettings {
  sizeMm: number;
  majorMult: number;
  style: 'lines' | 'dots';
  brightness: number;
}

export interface PcbGamepadCanvasProps {
  components: GamepadComponentSpec[];
  scene?: PcbLiveScene;
  outlineGeometry?: PcbOutlineGeometry;
  tracks?: ReadonlyArray<PcbTrackRecord>;
  vias?: ReadonlyArray<PcbViaRecord>;
  pads?: ReadonlyArray<PcbPadWorldMm>;
  ratsnest?: ReadonlyArray<PcbRatsnestAirwire>;
  showRatsnest?: boolean;
  traceTool?: 'none' | 'top' | 'bottom';
  traceWidthMm?: number;
  onCancelTraceTool?: () => void;
  onRouteConnectPads?: (
    from: { ref: string; pin: string },
    to: { ref: string; pin: string },
    track: { layer: 'TopLayer' | 'BottomLayer'; widthMm: number; points: Array<[number, number]> }
  ) => void;
  onAddFreeTrack?: (track: {
    layer: 'TopLayer' | 'BottomLayer';
    net: string;
    widthMm: number;
    points: Array<[number, number]>;
  }) => void;
  onDeleteTrack?: (trackId: string, disconnectWire: boolean) => void;
  onDropCatalogPart?: (slug: string, xMm: number, yMm: number) => void;
  selectedId: string | null;
  selectedIds?: ReadonlySet<string>;
  allSelected?: boolean;
  onSelectComponent: (id: string | null, additive?: boolean) => void;
  onSelectAll?: () => void;
  onMoveSelected?: (dxMm: number, dyMm: number) => void;
  onDragStartCommit?: () => void;
  cursorMode?: 'select' | 'pan' | 'crosshair';
  activeNetName: string | null;
  onSelectNet: (netName: string | null) => void;
  probeRefs?: ReadonlyArray<string>;
  probeNets?: ReadonlyArray<string>;
  layers: GamepadLayerVisibility;
  grid: GamepadGridSettings;
  onChangeGrid?: (next: GamepadGridSettings) => void;
  snapSizeMm?: number;
  onChangeSnapSize?: (mm: number) => void;
  maskColorOverride?: string | null;
  zoom: number;
  camera?: PcbCamera;
  onCameraChange?: (next: PcbCamera) => void;
  onViewportSize?: (size: { w: number; h: number }) => void;
  onCursorMm?: (pt: { x: number; y: number } | null) => void;
  onFitView?: () => void;
  onOpenFindSimilar?: () => void;
  onOpenLibrary?: () => void;
  onOpenDesignRule?: () => void;
  onOpenLayerManager?: () => void;
  onOpenCanvasProperties?: () => void;
  onPasteComponent?: () => void;
  onToast?: (msg: string) => void;
}

const GRID_MM_PRESETS: ReadonlyArray<{ label: string; mm: number }> = [
  { label: '0.10mm', mm: 0.1 },
  { label: '0.25mm', mm: 0.25 },
  { label: '0.50mm', mm: 0.5 },
  { label: '1.00mm', mm: 1.0 },
  { label: '1.27mm (50mil)', mm: 1.27 },
  { label: '2.54mm (100mil)', mm: 2.54 },
  { label: '5.00mm', mm: 5.0 }
];

type SubMenuId = 'grid' | 'snap' | null;

interface RouteDraftState {
  readonly startPad: PcbPadWorldMm | null;
  readonly points: Array<[number, number]>;
}

export default function PcbGamepadCanvas({
  components,
  scene,
  outlineGeometry,
  tracks,
  vias,
  pads,
  ratsnest,
  showRatsnest = true,
  traceTool = 'none',
  traceWidthMm = 0.3,
  onCancelTraceTool,
  onRouteConnectPads,
  onAddFreeTrack,
  onDeleteTrack,
  onDropCatalogPart,
  selectedId,
  selectedIds,
  allSelected = false,
  onSelectComponent,
  onSelectAll,
  onMoveSelected,
  onDragStartCommit,
  cursorMode = 'select',
  activeNetName,
  onSelectNet,
  probeRefs,
  probeNets,
  layers,
  grid,
  onChangeGrid,
  snapSizeMm = 0.25,
  onChangeSnapSize,
  maskColorOverride,
  camera,
  onCameraChange,
  onViewportSize,
  onCursorMm,
  onFitView,
  onOpenFindSimilar,
  onOpenLibrary,
  onOpenDesignRule,
  onOpenLayerManager,
  onOpenCanvasProperties,
  onPasteComponent,
  onToast
}: PcbGamepadCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const ctxMenuRef = useRef<HTMLDivElement | null>(null);
  const [vp, setVp] = useState({ w: 960, h: 640 });
  const [internalCam, setInternalCam] = useState<PcbCamera>({ ...DEFAULT_CAMERA });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredPadKey, setHoveredPadKey] = useState<string | null>(null);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [openSub, setOpenSub] = useState<SubMenuId>(null);
  const [routeDraft, setRouteDraft] = useState<RouteDraftState | null>(null);
  const [boardCursorMm, setBoardCursorMm] = useState<{ x: number; y: number } | null>(null);

  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const panRafRef = useRef(0);
  const panPendingRef = useRef<PcbCamera | null>(null);
  const suppressTimerRef = useRef(0);
  const compDragRef = useRef<{ lastX: number; lastY: number; accX: number; accY: number; moved: boolean; committed: boolean } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startK: number; worldMidX: number; worldMidY: number } | null>(null);
  const suppressClickRef = useRef(false);
  const spaceHeldRef = useRef(false);

  const activeOutline = useMemo<PcbOutlineGeometry>(
    () => scene?.outline ?? outlineGeometry ?? buildPcbOutline('rect', 100, 65),
    [scene?.outline, outlineGeometry]
  );
  const boardW = activeOutline.widthMm || GAMEPAD_BOARD_WIDTH_MM;
  const boardH = activeOutline.heightMm || GAMEPAD_BOARD_HEIGHT_MM;

  const activeTracks: ReadonlyArray<PcbTrackRecord> = useMemo(() => {
    if (scene) return scene.tracks;
    if (tracks) return tracks;
    return GAMEPAD_TRACES.map((t) => ({
      id: t.id,
      layer: t.layer,
      net: t.net,
      widthMm: t.widthMm,
      points: t.points
    }));
  }, [scene, tracks]);

  const activeVias: ReadonlyArray<PcbViaRecord> = useMemo(() => {
    if (scene) return scene.vias;
    if (vias) return vias;
    return GAMEPAD_VIAS;
  }, [scene, vias]);

  const activePads: ReadonlyArray<PcbPadWorldMm> = useMemo(() => {
    if (scene) return scene.pads;
    if (pads) return pads;
    return components.flatMap((comp) => computeComponentPadsMm(comp, comp.id));
  }, [scene, pads, components]);

  const activeRatsnest: ReadonlyArray<PcbRatsnestAirwire> = useMemo(
    () => scene?.ratsnest ?? ratsnest ?? [],
    [scene?.ratsnest, ratsnest]
  );

  const [perfVisible, setPerfVisible] = useState(false);
  const [perfSnap, setPerfSnap] = useState({ visible: false, fps: 60, p95Ms: 16.7, entityCount: 0 });
  const perfStateRef = useRef<PerfOverlayState | null>(null);
  if (perfStateRef.current === null) perfStateRef.current = new PerfOverlayState();
  const entityTotal = components.length + activeTracks.length + activeVias.length + activeRatsnest.length;

  useEffect(() => {
    if (traceTool === 'none') setRouteDraft(null);
  }, [traceTool]);

  useEffect(() => {
    if (!perfVisible) return;
    const perf = perfStateRef.current;
    if (!perf) return;
    perf.toggle(true);
    perf.setEntityCount(entityTotal);
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      if (last > 0) perf.recordFrame(now - last);
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const id = window.setInterval(() => setPerfSnap({ ...perf.snapshot() }), 500);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [perfVisible, entityTotal]);
  const perfLines = formatPerfOverlayLines(perfSnap);

  const cam = camera ?? internalCam;
  const camRef = useRef<PcbCamera>(cam);
  camRef.current = cam;
  const setCam = (next: PcbCamera) => {
    camRef.current = next;
    if (onCameraChange) onCameraChange(next);
    else setInternalCam(next);
  };
  const setCamRef = useRef(setCam);
  setCamRef.current = setCam;

  const flushPan = () => {
    panRafRef.current = 0;
    const next = panPendingRef.current;
    panPendingRef.current = null;
    if (next) setCamRef.current(next);
  };

  useEffect(() => () => {
    if (panRafRef.current) window.cancelAnimationFrame(panRafRef.current);
    if (suppressTimerRef.current) window.clearTimeout(suppressTimerRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableFormTarget(e.target)) return;
      if (e.code === 'Space' || e.key === ' ') {
        spaceHeldRef.current = true;
        return;
      }
      if (e.key === 'Escape' && routeDraft) {
        e.preventDefault();
        setRouteDraft(null);
        onCancelTraceTool?.();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTraceId && onDeleteTrack) {
        e.preventDefault();
        onDeleteTrack(selectedTraceId, Boolean(e.shiftKey));
        setSelectedTraceId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') spaceHeldRef.current = false;
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
      panRef.current = null;
      compDragRef.current = null;
      pinchRef.current = null;
      pointersRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [routeDraft, selectedTraceId, onDeleteTrack, onCancelTraceTool]);

  useViewportSizeObserver(wrapRef, (next) => {
    setVp(next);
    if (onViewportSize) onViewportSize(next);
  }, 10);

  useEffect(() => {
    if (!ctxMenu) return;
    const onDown = (e: MouseEvent) => {
      if (ctxMenuRef.current && !ctxMenuRef.current.contains(e.target as Node)) {
        setCtxMenu(null);
        setOpenSub(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCtxMenu(null);
        setOpenSub(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    const first = ctxMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])');
    if (first) first.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  usePcbWheelZoom(wrapRef, camRef, setCamRef);

  const c = EASYEDA_COLORS;
  const copperFill = maskColorOverride || '#143d25';

  const vbX = cam.x;
  const vbY = cam.y;
  const vbW = vp.w / Math.max(0.05, cam.k);
  const vbH = vp.h / Math.max(0.05, cam.k);

  const gridPaths = useMemo(
    () => buildPcbGridPaths(vbX, vbY, vbW, vbH, cam.k, grid.sizeMm, grid.majorMult, grid.brightness),
    [vbX, vbY, vbW, vbH, cam.k, grid.sizeMm, grid.majorMult, grid.brightness]
  );

  const hoveredComp = useMemo(
    () => (hoveredId ? components.find((item) => item.id === hoveredId) ?? null : null),
    [hoveredId, components]
  );

  /** Convert client screen coordinates to board-local millimeters `(0..boardW, 0..boardH)`. */
  const clientToBoardMm = (clientX: number, clientY: number): [number, number] => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return [boardW / 2, boardH / 2];
    const [wx, wy] = screenToWorld(clientX - rect.left, clientY - rect.top, camRef.current);
    const step = Math.max(0.05, snapSizeMm);
    const bx = Math.round((wx + boardW / 2) / step) * step;
    const by = Math.round((wy + boardH / 2) / step) * step;
    return [Number(bx.toFixed(3)), Number(by.toFixed(3))];
  };

  /** Find a physical pad within snap tolerance (`1.45 mm`) of board coordinates. */
  const findNearestPad = (bxMm: number, byMm: number): PcbPadWorldMm | null => {
    let best: PcbPadWorldMm | null = null;
    let bestDist = 1.55;
    for (const p of activePads) {
      const d = Math.hypot(p.xMm - bxMm, p.yMm - byMm);
      if (d <= bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  };

  /** Orthogonal + 45° chamfered PCB copper path builder between two mm points. */
  const build45CopperSegment = (p0: [number, number], p1: [number, number]): Array<[number, number]> => {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (adx < 0.05 || ady < 0.05 || Math.abs(adx - ady) < 0.05) {
      return [p0, p1];
    }
    const diag = Math.min(adx, ady);
    const midX = p0[0] + Math.sign(dx) * diag;
    const midY = p0[1] + Math.sign(dy) * diag;
    return [p0, [Number(midX.toFixed(3)), Number(midY.toFixed(3))], p1];
  };

  const handlePadRouteClick = (pad: PcbPadWorldMm) => {
    const layerName: 'TopLayer' | 'BottomLayer' = traceTool === 'bottom' ? 'BottomLayer' : 'TopLayer';
    if (!routeDraft) {
      setRouteDraft({ startPad: pad, points: [[pad.xMm, pad.yMm]] });
      onSelectNet(pad.net && pad.net !== 'NC' ? pad.net : null);
      onToast?.(`Routing ${layerName === 'TopLayer' ? 'F.Cu' : 'B.Cu'} from ${pad.ref}:${pad.pin} — click target pad to connect.`);
      return;
    }
    if (routeDraft.startPad && routeDraft.startPad.ref === pad.ref && routeDraft.startPad.pin === pad.pin) {
      setRouteDraft(null);
      return;
    }
    const lastPt = routeDraft.points[routeDraft.points.length - 1] ?? [pad.xMm, pad.yMm];
    const seg = build45CopperSegment(lastPt, [pad.xMm, pad.yMm]);
    const allPts: Array<[number, number]> = [...routeDraft.points, ...seg.slice(1)];

    if (routeDraft.startPad && onRouteConnectPads) {
      onRouteConnectPads(
        { ref: routeDraft.startPad.ref, pin: routeDraft.startPad.pin },
        { ref: pad.ref, pin: pad.pin },
        { layer: layerName, widthMm: traceWidthMm, points: allPts }
      );
    } else if (onAddFreeTrack) {
      onAddFreeTrack({
        layer: layerName,
        net: pad.net && pad.net !== 'NC' ? pad.net : 'NET_CU',
        widthMm: traceWidthMm,
        points: allPts
      });
    }
    setRouteDraft(null);
  };

  const readPinchMetrics = (): { dist: number; midX: number; midY: number } | null => {
    const pts = Array.from(pointersRef.current.values());
    const p0 = pts[0];
    const p1 = pts[1];
    if (!p0 || !p1) return null;
    const rect = wrapRef.current?.getBoundingClientRect();
    return {
      dist: Math.hypot(p1.x - p0.x, p1.y - p0.y),
      midX: (p0.x + p1.x) / 2 - (rect?.left ?? 0),
      midY: (p0.y + p1.y) / 2 - (rect?.top ?? 0)
    };
  };

  const handlePointerDown = (e: { pointerId?: number; pointerType?: string; button: number; target: unknown; clientX: number; clientY: number; preventDefault?: () => void }) => {
    const intent = resolveDragIntent({ button: e.button, spaceHeld: spaceHeldRef.current, cursorMode, surface: 'pan' });
    if (intent === 'ignore' && e.pointerType !== 'touch') return;

    if (typeof e.pointerId === 'number') {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size >= 2) {
        if (e.preventDefault) e.preventDefault();
        if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
        panRef.current = null;
        compDragRef.current = null;
        suppressClickRef.current = true;
        const m = readPinchMetrics();
        if (!m) return;
        const [wx, wy] = screenToWorld(m.midX, m.midY, cam);
        pinchRef.current = { startDist: Math.max(10, m.dist), startK: cam.k, worldMidX: wx, worldMidY: wy };
        return;
      }
    }

    // Active copper routing mode (`traceTool !== 'none'`)
    if (e.button === 0 && traceTool !== 'none' && !spaceHeldRef.current && cursorMode !== 'pan') {
      const [bx, by] = clientToBoardMm(e.clientX, e.clientY);
      const hitPad = findNearestPad(bx, by);
      if (hitPad) {
        handlePadRouteClick(hitPad);
        return;
      }
      const layerName: 'TopLayer' | 'BottomLayer' = traceTool === 'bottom' ? 'BottomLayer' : 'TopLayer';
      if (!routeDraft) {
        setRouteDraft({ startPad: null, points: [[bx, by]] });
        onToast?.(`${layerName === 'TopLayer' ? 'F.Cu' : 'B.Cu'} track started — click next point or target pad.`);
      } else if (routeDraft.startPad) {
        // Add intermediate bend waypoint while routing pad-to-pad!
        const lastPt = routeDraft.points[routeDraft.points.length - 1] ?? [bx, by];
        const seg = build45CopperSegment(lastPt, [bx, by]);
        setRouteDraft({
          startPad: routeDraft.startPad,
          points: [...routeDraft.points, ...seg.slice(1)]
        });
      } else {
        const lastPt = routeDraft.points[routeDraft.points.length - 1] ?? [bx, by];
        const seg = build45CopperSegment(lastPt, [bx, by]);
        onAddFreeTrack?.({
          layer: layerName,
          net: activeNetName ?? 'NET_CU',
          widthMm: traceWidthMm,
          points: [...routeDraft.points, ...seg.slice(1)]
        });
        setRouteDraft(null);
      }
      return;
    }

    if (intent !== 'pan' && (e.target as Element)?.closest('[data-pcb-part]')) return;
    panRef.current = { startX: e.clientX, startY: e.clientY, origX: cam.x, origY: cam.y, moved: false };
  };

  const handlePointerMove = (e: { pointerId?: number; clientX: number; clientY: number; preventDefault?: () => void }) => {
    if (typeof e.pointerId === 'number' && pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current && pointersRef.current.size >= 2) {
      if (e.preventDefault) e.preventDefault();
      const m = readPinchMetrics();
      if (!m) return;
      const nextK = computePinchZoom(pinchRef.current.startK, pinchRef.current.startDist, m.dist, PCB_MIN_ZOOM, PCB_MAX_ZOOM);
      setCam({
        x: pinchRef.current.worldMidX - m.midX / nextK,
        y: pinchRef.current.worldMidY - m.midY / nextK,
        k: nextK
      });
      return;
    }
    const el = wrapRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const [wx, wy] = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam);
      if (onCursorMm) onCursorMm({ x: Number(wx.toFixed(2)), y: Number((-wy).toFixed(2)) });
      if (traceTool !== 'none') {
        const [bx, by] = clientToBoardMm(e.clientX, e.clientY);
        const snapPad = findNearestPad(bx, by);
        setBoardCursorMm(snapPad ? { x: snapPad.xMm, y: snapPad.yMm } : { x: bx, y: by });
      }
    }
    const cd = compDragRef.current;
    if (cd && onMoveSelected) {
      const k = Math.max(0.1, cam.k);
      cd.accX += (e.clientX - cd.lastX) / k;
      cd.accY += (e.clientY - cd.lastY) / k;
      cd.lastX = e.clientX;
      cd.lastY = e.clientY;
      const step = Math.max(0.1, snapSizeMm);
      const sx = Math.trunc(cd.accX / step) * step;
      const sy = Math.trunc(cd.accY / step) * step;
      if (Math.abs(sx) >= step * 0.5 || Math.abs(sy) >= step * 0.5) {
        if (!cd.committed) {
          cd.committed = true;
          onDragStartCommit?.();
        }
        cd.moved = true;
        cd.accX -= sx;
        cd.accY -= sy;
        onMoveSelected(sx, sy);
      }
      return;
    }
    const p = panRef.current;
    if (!p) return;
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (Math.hypot(dx, dy) > 4) p.moved = true;
    if (p.moved) {
      panPendingRef.current = {
        x: p.origX - dx / Math.max(0.05, cam.k),
        y: p.origY - dy / Math.max(0.05, cam.k),
        k: cam.k
      };
      if (!panRafRef.current) panRafRef.current = window.requestAnimationFrame(flushPan);
    }
  };

  const handlePointerUp = (e?: { pointerId?: number }) => {
    if (panRafRef.current || panPendingRef.current) flushPan();
    if (e && typeof e.pointerId === 'number') pointersRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) pinchRef.current = null;
      if (pointersRef.current.size === 0) {
        suppressTimerRef.current = window.setTimeout(() => { suppressClickRef.current = false; }, 60);
      }
      panRef.current = null;
      compDragRef.current = null;
      return;
    }
    if (suppressClickRef.current) {
      if (pointersRef.current.size === 0) suppressClickRef.current = false;
      panRef.current = null;
      compDragRef.current = null;
      return;
    }
    if (compDragRef.current) {
      compDragRef.current = null;
      return;
    }
    const p = panRef.current;
    panRef.current = null;
    if (p && !p.moved && traceTool === 'none') {
      setSelectedTraceId(null);
      onSelectComponent(null);
      onSelectNet(null);
    }
  };

  const zoomAroundCenter = (factor: number) => {
    const cx = vp.w / 2;
    const cy = vp.h / 2;
    const [wx, wy] = screenToWorld(cx, cy, cam);
    const nextK = Math.max(PCB_MIN_ZOOM, Math.min(PCB_MAX_ZOOM, Number((cam.k * factor).toFixed(4))));
    setCam({ x: wx - cx / nextK, y: wy - cy / nextK, k: nextK });
  };

  const padsByCompRef = useMemo(() => {
    const map = new Map<string, PcbPadWorldMm[]>();
    for (const p of activePads) {
      const list = map.get(p.ref);
      if (list) list.push(p);
      else map.set(p.ref, [p]);
    }
    return map;
  }, [activePads]);

  const renderComponent = (comp: GamepadComponentSpec) => {
    const isBottom = comp.layer === 'BottomLayer';
    if (isBottom && !layers.bottomLayer && !layers.bottomSilk) return null;
    if (!isBottom && !layers.topLayer && !layers.topSilk) return null;

    const isSel = Boolean(allSelected || selectedId === comp.id || selectedIds?.has(comp.id));
    const isHov = hoveredId === comp.id;
    const netMatch = activeNetName != null && comp.pins.some((p) => p.net === activeNetName);
    const isProbe = probeRefs?.includes(comp.id) ?? false;
    const silk = isSel ? '#ffffff' : isBottom ? c.bottomSilkGreen : c.silkYellow;
    const hw = comp.widthMm / 2;
    const hh = comp.heightMm / 2;
    const hitW = Math.max(comp.widthMm + 1.5, 3.6);
    const hitH = Math.max(comp.heightMm + 1.5, 3.2);

    return (
      <g
        key={comp.id}
        data-pcb-part={comp.id}
        data-selected={isSel ? 'true' : 'false'}
        transform={`translate(${comp.xMm}, ${comp.yMm}) rotate(${comp.rotationDeg})`}
        style={{ cursor: traceTool !== 'none' ? 'crosshair' : cursorMode === 'pan' ? 'grab' : 'pointer' }}
        onPointerDown={(e: { pointerId?: number; button: number; shiftKey?: boolean; stopPropagation: () => void; clientX: number; clientY: number }) => {
          if (traceTool !== 'none') return; // let canvas route handler snap to pad
          if (typeof e.pointerId === 'number') {
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointersRef.current.size >= 2) {
              compDragRef.current = null;
              panRef.current = null;
              suppressClickRef.current = true;
              e.stopPropagation();
              return;
            }
          }
          if (e.button !== 0 || cursorMode === 'pan' || spaceHeldRef.current) return;
          e.stopPropagation();
          setSelectedTraceId(null);
          if (!(isSel && !e.shiftKey)) onSelectComponent(comp.id, Boolean(e.shiftKey));
          if (!comp.locked && onMoveSelected) {
            compDragRef.current = { lastX: e.clientX, lastY: e.clientY, accX: 0, accY: 0, moved: false, committed: false };
          }
        }}
        onClick={(e: { stopPropagation: () => void }) => {
          if (traceTool === 'none') e.stopPropagation();
        }}
        onMouseEnter={() => setHoveredId(comp.id)}
        onMouseLeave={() => setHoveredId((prev) => (prev === comp.id ? null : prev))}
      >
        {/* Dynamic Package Silkscreen Outline */}
        {(isBottom ? layers.bottomSilk : layers.topSilk) && (
          <>
            {comp.kind === 'led' && comp.footprint === 'LED-5mm' ? (
              <>
                <circle cx={0} cy={0} r={hw} fill="none" stroke={silk} strokeWidth={0.32} />
                <line x1={hw * 0.72} y1={-hh * 0.7} x2={hw * 0.72} y2={hh * 0.7} stroke={silk} strokeWidth={0.38} />
              </>
            ) : comp.kind === 'joystick' && comp.footprint.includes('JOY') ? (
              <>
                <rect x={-hw} y={-hh} width={comp.widthMm} height={comp.heightMm} rx={0.8} fill="none" stroke={silk} strokeWidth={0.34} />
                <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.72} fill="none" stroke={silk} strokeWidth={0.28} />
              </>
            ) : comp.kind === 'button' ? (
              <>
                <rect x={-hw} y={-hh} width={comp.widthMm} height={comp.heightMm} rx={0.5} fill="none" stroke={silk} strokeWidth={0.34} />
                <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.52} fill="none" stroke={silk} strokeWidth={0.28} />
              </>
            ) : (
              <>
                <rect x={-hw} y={-hh} width={comp.widthMm} height={comp.heightMm} rx={0.45} fill="rgba(15,23,42,0.28)" stroke={silk} strokeWidth={0.3} />
                {/* Pin-1 Notch / Polarity Marker */}
                <circle cx={-hw + Math.min(1.4, comp.widthMm * 0.2)} cy={-hh + Math.min(1.4, comp.heightMm * 0.2)} r={0.38} fill={silk} />
              </>
            )}
          </>
        )}

        {/* Reference Designator & Optional Value Label */}
        {layers.prefixes && comp.prefixVisible && (
          <text
            x={0}
            y={-hh - 0.85}
            fontSize={Math.max(1.35, Math.min(2.3, comp.widthMm * 0.22))}
            fill={silk}
            fontFamily="monospace"
            fontWeight={700}
            textAnchor="middle"
            pointerEvents="none"
          >
            {comp.prefix}
          </text>
        )}
        {layers.names && (comp.nameVisible || comp.widthMm >= 12) && (
          <text
            x={0}
            y={0.55}
            fontSize={Math.max(1.15, Math.min(2.0, comp.widthMm * 0.12))}
            fill={silk}
            opacity={0.82}
            fontFamily="monospace"
            textAnchor="middle"
            pointerEvents="none"
          >
            {comp.value}
          </text>
        )}

        {/* Selection / Cross-Probe Halo */}
        {((isSel && !allSelected) || isHov || netMatch || isProbe) && (
          <rect
            x={-hw - 0.9}
            y={-hh - 0.9}
            width={comp.widthMm + 1.8}
            height={comp.heightMm + 1.8}
            rx={0.5}
            fill={isSel ? 'rgba(56, 189, 248, 0.11)' : isProbe ? 'rgba(249, 115, 22, 0.12)' : 'rgba(255, 255, 255, 0.05)'}
            stroke={isSel ? '#38bdf8' : isProbe ? '#f97316' : netMatch ? '#facc15' : '#e2e8f0'}
            strokeWidth={isSel ? 0.45 : 0.32}
            strokeDasharray="1.2 0.8"
            pointerEvents="none"
          />
        )}
        <rect x={-hitW / 2} y={-hitH / 2} width={hitW} height={hitH} fill="transparent" pointerEvents="all" />
      </g>
    );
  };

  // Live copper route preview path
  const routePreviewPath = useMemo(() => {
    if (!routeDraft || !boardCursorMm || routeDraft.points.length === 0) return '';
    const lastPt = routeDraft.points[routeDraft.points.length - 1] ?? [boardCursorMm.x, boardCursorMm.y];
    const seg = build45CopperSegment(lastPt, [boardCursorMm.x, boardCursorMm.y]);
    const full = [...routeDraft.points, ...seg.slice(1)];
    return full.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`).join(' ');
  }, [routeDraft, boardCursorMm]);

  const ctxBtnStyle: CSSProperties = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    padding: '6px 12px',
    border: 'none',
    borderRadius: 5,
    background: 'transparent',
    color: 'var(--text-1, #f5f6f8)',
    fontSize: 12,
    textAlign: 'left',
    cursor: 'pointer'
  };

  return (
    <div
      ref={wrapRef}
      className="sw-cad-viewport"
      data-testid="pcb-infinite-canvas"
      data-zoom={cam.k}
      data-all-selected={allSelected ? 'true' : 'false'}
      data-selected-count={allSelected ? components.length : (selectedIds?.size ?? (selectedId ? 1 : 0))}
      style={{ background: '#07090d' }}
      onContextMenu={(e: { preventDefault: () => void; clientX: number; clientY: number }) => {
        e.preventDefault();
        setCtxMenu({ x: e.clientX, y: e.clientY });
        setOpenSub(null);
      }}
      onDragOver={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDrop={(e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const droppedSlug = e.dataTransfer.getData('text/plain');
        if (!droppedSlug || !onDropCatalogPart) return;
        const [bx, by] = clientToBoardMm(e.clientX, e.clientY);
        onDropCatalogPart(droppedSlug, bx, by);
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="100%"
        height="100%"
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        preserveAspectRatio="none"
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          touchAction: 'none',
          cursor: traceTool !== 'none' ? 'crosshair' : cursorMode === 'pan' ? 'grab' : 'default'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (pointersRef.current.size < 2) {
            panRef.current = null;
            compDragRef.current = null;
          }
          setBoardCursorMm(null);
          onCursorMm?.(null);
        }}
      >
        {grid.style === 'dots' && (
          <defs>
            <pattern id="gp-grid-dots-minor" width={gridPaths.minorStep} height={gridPaths.minorStep} patternUnits="userSpaceOnUse">
              <circle cx={0} cy={0} r={0.85 / Math.max(0.25, cam.k)} fill="#ffffff" opacity={gridPaths.minorAlpha} />
            </pattern>
            <pattern id="gp-grid-dots-major" width={gridPaths.majorStep} height={gridPaths.majorStep} patternUnits="userSpaceOnUse">
              <circle cx={0} cy={0} r={1.25 / Math.max(0.25, cam.k)} fill="#ffffff" opacity={gridPaths.majorAlpha} />
            </pattern>
          </defs>
        )}

        <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="#07090d" />
        {grid.style === 'lines' ? (
          <g pointerEvents="none" shapeRendering="crispEdges">
            {gridPaths.subPath && (
              <path d={gridPaths.subPath} fill="none" stroke="#ffffff" strokeWidth={0.65} vectorEffect="non-scaling-stroke" opacity={gridPaths.subAlpha} />
            )}
            {gridPaths.minorPath && (
              <path d={gridPaths.minorPath} fill="none" stroke="#ffffff" strokeWidth={0.85} vectorEffect="non-scaling-stroke" opacity={gridPaths.minorAlpha} />
            )}
            {gridPaths.majorPath && (
              <path d={gridPaths.majorPath} fill="none" stroke="#ffffff" strokeWidth={1.05} vectorEffect="non-scaling-stroke" opacity={gridPaths.majorAlpha} />
            )}
          </g>
        ) : (
          <g pointerEvents="none">
            <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#gp-grid-dots-minor)" />
            <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#gp-grid-dots-major)" />
          </g>
        )}

        {layers.originAxes && (
          <g pointerEvents="none" shapeRendering="crispEdges">
            <line x1={0} y1={vbY} x2={0} y2={vbY + vbH} stroke="#64748b" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.55} />
            <line x1={vbX} y1={0} x2={vbX + vbW} y2={0} stroke="#64748b" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.55} />
          </g>
        )}

        {/* Centered Dynamic PCB Board Assembly */}
        <g transform={`translate(${-boardW / 2}, ${-boardH / 2})`}>
          {/* Dynamic Board Substrate & Outline */}
          <path
            d={activeOutline.pathMm}
            fill={layers.copperPour && layers.topLayer ? copperFill : '#111827'}
            stroke={layers.outline ? (allSelected ? '#ffffff' : c.outlinePurple) : 'none'}
            strokeWidth={allSelected ? 0.65 : 0.55}
          />

          {/* Board Mounting Holes */}
          {layers.multiLayer && activeOutline.mountingHoles.map((mh, idx) => (
            <g key={`mh_${idx}_${mh.xMm}_${mh.yMm}`} pointerEvents="none">
              <circle cx={mh.xMm} cy={mh.yMm} r={mh.padMm / 2} fill="#64748b" stroke="#1e293b" strokeWidth={0.22} />
              <circle cx={mh.xMm} cy={mh.yMm} r={mh.drillMm / 2} fill="#07090d" />
            </g>
          ))}

          {/* Copper Tracks */}
          {layers.tracks && (
            <g>
              {activeTracks.map((tr) => {
                const visible = tr.layer === 'BottomLayer' ? layers.bottomLayer : layers.topLayer;
                if (!visible) return null;
                const isTraceSel = selectedTraceId === tr.id;
                const isNetActive = activeNetName != null && tr.net === activeNetName;
                const isProbeNet = probeNets?.includes(tr.net) ?? false;
                const d = tr.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
                return (
                  <path
                    key={tr.id}
                    d={d}
                    fill="none"
                    stroke={isTraceSel ? '#ffffff' : isProbeNet ? '#f97316' : isNetActive ? '#38bdf8' : tr.layer === 'BottomLayer' ? '#3b82f6' : '#ef4444'}
                    strokeWidth={isTraceSel || isNetActive || isProbeNet ? tr.widthMm + 0.32 : tr.widthMm}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ cursor: 'pointer' }}
                    onClick={(e: { stopPropagation: () => void }) => {
                      if (traceTool !== 'none') return;
                      e.stopPropagation();
                      setSelectedTraceId((prev) => (prev === tr.id ? null : tr.id));
                      onSelectNet(activeNetName === tr.net ? null : tr.net);
                    }}
                  />
                );
              })}
            </g>
          )}

          {/* Vias */}
          {layers.vias && (
            <g>
              {activeVias.map((v) => {
                const isNetActive = activeNetName != null && v.net === activeNetName;
                const isProbeNet = probeNets?.includes(v.net) ?? false;
                return (
                  <g key={v.id} style={{ cursor: 'pointer' }} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); onSelectNet(v.net); }}>
                    <circle cx={v.xMm} cy={v.yMm} r={v.outerMm / 2} fill={isProbeNet ? '#f97316' : isNetActive ? '#38bdf8' : '#cbd5e1'} stroke="#1e293b" strokeWidth={0.14} />
                    <circle cx={v.xMm} cy={v.yMm} r={v.drillMm / 2} fill="#07090d" />
                  </g>
                );
              })}
            </g>
          )}

          {/* Component Silkscreen & Hit Bodies */}
          <g>{components.map(renderComponent)}</g>

          {/* World-Space Physical Pads (Interactive for Net Inspection & Pad-to-Pad Routing!) */}
          {layers.pads && (
            <g>
              {activePads.map((pad) => {
                const padKey = `${pad.ref}:${pad.pin}`;
                const isPadHov = hoveredPadKey === padKey;
                const isRouteStart = routeDraft?.startPad?.ref === pad.ref && routeDraft.startPad.pin === pad.pin;
                const isSameTargetNet = Boolean(
                  routeDraft?.startPad?.net &&
                  routeDraft.startPad.net !== 'NC' &&
                  pad.net === routeDraft.startPad.net &&
                  !isRouteStart
                );
                const isNetActive = activeNetName != null && pad.net === activeNetName;
                const fillCol = isRouteStart || isSameTargetNet
                  ? '#38bdf8'
                  : isPadHov || isNetActive
                    ? '#facc15'
                    : pad.drillMm > 0
                      ? '#d4af37'
                      : '#cbd5e1';

                return (
                  <g
                    key={padKey}
                    data-pcb-pad={padKey}
                    style={{ cursor: traceTool !== 'none' ? 'crosshair' : 'pointer' }}
                    onMouseEnter={() => setHoveredPadKey(padKey)}
                    onMouseLeave={() => setHoveredPadKey((prev) => (prev === padKey ? null : prev))}
                    onPointerDown={(e: { button: number; stopPropagation: () => void }) => {
                      if (e.button !== 0 || cursorMode === 'pan' || spaceHeldRef.current) return;
                      if (traceTool !== 'none') {
                        e.stopPropagation();
                        handlePadRouteClick(pad);
                      }
                    }}
                    onClick={(e: { stopPropagation: () => void }) => {
                      e.stopPropagation();
                      if (traceTool === 'none' && pad.net && pad.net !== 'NC') {
                        onSelectNet(activeNetName === pad.net ? null : pad.net);
                      }
                    }}
                  >
                    <title>{`${pad.ref}:${pad.pin}${pad.net && pad.net !== 'NC' ? ` (${pad.net})` : ''}`}</title>
                    {pad.drillMm > 0 ? (
                      <>
                        <circle cx={pad.xMm} cy={pad.yMm} r={Math.max(0.75, pad.wMm * 0.56)} fill={fillCol} stroke="#0f172a" strokeWidth={0.14} />
                        <circle cx={pad.xMm} cy={pad.yMm} r={pad.drillMm * 0.45} fill="#07090d" />
                      </>
                    ) : (
                      <rect x={pad.xMm - pad.wMm / 2} y={pad.yMm - pad.hMm / 2} width={pad.wMm} height={pad.hMm} rx={0.2} fill={fillCol} stroke="#0f172a" strokeWidth={0.13} />
                    )}
                    {(isRouteStart || isSameTargetNet || (traceTool !== 'none' && isPadHov)) && (
                      <circle cx={pad.xMm} cy={pad.yMm} r={1.45} fill="none" stroke="#38bdf8" strokeWidth={0.28} />
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Unrouted Ratsnest Airwires (Synced Live from Board & Schematic Wires!) */}
          {showRatsnest && activeRatsnest.length > 0 && (
            <g pointerEvents="none">
              {activeRatsnest.map((air) => {
                const hi = activeNetName != null && air.net === activeNetName;
                return (
                  <line
                    key={air.id}
                    x1={air.x1Mm}
                    y1={air.y1Mm}
                    x2={air.x2Mm}
                    y2={air.y2Mm}
                    stroke={hi ? '#38bdf8' : '#fde047'}
                    strokeWidth={hi ? 0.36 : 0.22}
                    strokeDasharray="0.9 0.65"
                    opacity={hi ? 0.98 : 0.78}
                  />
                );
              })}
            </g>
          )}

          {/* Live Copper Track Route Preview */}
          {routePreviewPath && (
            <path
              d={routePreviewPath}
              fill="none"
              stroke={traceTool === 'bottom' ? '#60a5fa' : '#f87171'}
              strokeWidth={traceWidthMm}
              strokeDasharray="1.1 0.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {/* Dynamic Millimeter Dimension Callouts */}
          {layers.dimensions && layers.doc && (
            <g stroke={c.dimGray} strokeWidth={0.26} fill={c.dimGray} fontFamily="monospace" pointerEvents="none">
              <line x1={0} y1={boardH + 6} x2={boardW} y2={boardH + 6} />
              <line x1={0} y1={boardH + 1.5} x2={0} y2={boardH + 7.5} opacity={0.6} />
              <line x1={boardW} y1={boardH + 1.5} x2={boardW} y2={boardH + 7.5} opacity={0.6} />
              <text x={boardW / 2} y={boardH + 9.6} fontSize={3.6} textAnchor="middle" stroke="#07090d" strokeWidth={0.7} paintOrder="stroke">
                {`${Number(boardW.toFixed(1))} mm`}
              </text>
              <line x1={-6} y1={0} x2={-6} y2={boardH} />
              <text x={-7.8} y={boardH / 2} fontSize={3.6} textAnchor="middle" transform={`rotate(-90 -7.8 ${boardH / 2})`} stroke="#07090d" strokeWidth={0.7} paintOrder="stroke">
                {`${Number(boardH.toFixed(1))} mm`}
              </text>
            </g>
          )}
        </g>
      </svg>

      {perfVisible && (
        <div
          data-testid="pcb-perf-overlay"
          style={{
            position: 'absolute', top: 10, right: 10, zIndex: 32, pointerEvents: 'none',
            display: 'grid', gap: 1, padding: '6px 10px', borderRadius: 8,
            background: 'rgba(2,6,23,.85)', color: '#e2e8f0', fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5
          }}
        >
          <span>{perfLines.fps}</span>
          <span>{perfLines.p95}</span>
          <span>{perfLines.entities}</span>
        </div>
      )}

      {/* Selected Copper Track Action Pill (supports bidirectional Board wire disconnect!) */}
      {selectedTraceId && !ctxMenu && (
        <div className="sw-floating-pill" role="toolbar" aria-label="Selected copper track actions">
          <span>Copper track selected</span>
          {onDeleteTrack && (
            <>
              <button
                type="button"
                className="sw-pill-btn"
                onClick={() => { onDeleteTrack(selectedTraceId, false); setSelectedTraceId(null); }}
              >
                Delete Copper Only
              </button>
              <button
                type="button"
                className="sw-pill-btn danger"
                onClick={() => { onDeleteTrack(selectedTraceId, true); setSelectedTraceId(null); }}
              >
                Delete &amp; Disconnect Wire
              </button>
            </>
          )}
        </div>
      )}

      {/* Hover Component / Pad Readout Badge */}
      {(hoveredComp || hoveredPadKey) && !ctxMenu && (
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 30,
            pointerEvents: 'none',
            padding: '4px 12px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid rgba(56, 189, 248, 0.45)',
            color: '#f8fafc',
            fontSize: 11.5,
            fontFamily: 'monospace',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          {hoveredPadKey ? (
            <>
              <strong style={{ color: '#38bdf8' }}>Pad {hoveredPadKey}</strong>
              {(() => {
                const p = activePads.find((item) => `${item.ref}:${item.pin}` === hoveredPadKey);
                return p?.net && p.net !== 'NC' ? <span style={{ color: '#fde047' }}>Net: {p.net}</span> : <span style={{ color: '#94a3b8' }}>Unconnected</span>;
              })()}
            </>
          ) : hoveredComp ? (
            <>
              <strong style={{ color: '#facc15' }}>{hoveredComp.prefix}</strong>
              <span>{hoveredComp.name}</span>
              <span style={{ color: '#94a3b8' }}>{hoveredComp.value} · {hoveredComp.footprint}</span>
            </>
          ) : null}
        </div>
      )}

      {/* Fit / Reset Camera Controls */}
      <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 6, zIndex: 31 }}>
        <button
          type="button"
          aria-label="Zoom to fit board"
          title="Zoom to fit"
          onClick={() => {
            if (onFitView) { onFitView(); return; }
            setCam(
              zoomToFit(
                { minX: -boardW / 2, minY: -boardH / 2, maxX: boardW / 2, maxY: boardH / 2 },
                vp.w,
                vp.h,
                28,
                { minK: PCB_MIN_ZOOM, maxK: PCB_MAX_ZOOM }
              )
            );
          }}
          style={viewBtnStyle}
        >
          Fit
        </button>
        <button
          type="button"
          aria-label="Reset view"
          title="Reset view"
          onClick={() =>
            setCam(
              zoomToFit(
                { minX: -boardW / 2, minY: -boardH / 2, maxX: boardW / 2, maxY: boardH / 2 },
                vp.w,
                vp.h,
                36,
                { minK: PCB_MIN_ZOOM, maxK: PCB_MAX_ZOOM }
              )
            )
          }
          style={viewBtnStyle}
        >
          Reset
        </button>
      </div>

      {/* Theme-Aware Viewport-Clamped Right-Click Context Menu */}
      {ctxMenu && (() => {
        const viewport = { width: typeof window !== 'undefined' ? window.innerWidth : 1200, height: typeof window !== 'undefined' ? window.innerHeight : 800 };
        const pos = clampContextMenu(ctxMenu.x, ctxMenu.y, { width: 214, height: 340 }, viewport);
        return (
          <div
            ref={ctxMenuRef}
            role="menu"
            aria-label="PCB Canvas Context Menu"
            onKeyDown={(e: { key: string; preventDefault: () => void }) => {
              if (e.key === 'Escape') { e.preventDefault(); setCtxMenu(null); setOpenSub(null); return; }
              const items = ctxMenuRef.current ? Array.from(ctxMenuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')).filter((el) => el.offsetParent !== null) : [];
              const next = menuIndexForKey(items.indexOf(document.activeElement as HTMLElement), items.length, e.key);
              if (next == null) return;
              e.preventDefault();
              items[next]?.focus();
            }}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              width: 214,
              background: 'var(--surface-1, #1f2228)',
              color: 'var(--text-1, #f5f6f8)',
              border: '1px solid var(--stroke-strong, rgba(255,255,255,.16))',
              borderRadius: 10,
              boxShadow: 'var(--shadow-pop, 0 18px 48px rgba(0,0,0,0.45))',
              padding: 5,
              zIndex: 1290
            }}
          >
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onSelectAll?.(); }}>
              <span>Select All</span>
              <span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>Ctrl+A</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenLibrary?.(); }}>
              <span>Place Component…</span>
              <span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>Shift+F</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenFindSimilar?.(); }}>
              <span>Find Similar Objects…</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onPasteComponent?.(); }}>
              <span>Paste</span>
              <span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>Ctrl+V</span>
            </button>
            {selectedTraceId && onDeleteTrack && (
              <>
                <div style={{ height: 1, background: 'var(--stroke)', margin: '4px 6px' }} />
                <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { onDeleteTrack(selectedTraceId, false); setSelectedTraceId(null); setCtxMenu(null); }}>
                  <span>Delete Copper Track</span>
                </button>
                <button type="button" role="menuitem" style={{ ...ctxBtnStyle, color: 'var(--red, #ff453a)' }} onClick={() => { onDeleteTrack(selectedTraceId, true); setSelectedTraceId(null); setCtxMenu(null); }}>
                  <span>Disconnect Track &amp; Board Wire</span>
                </button>
              </>
            )}
            <div style={{ height: 1, background: 'var(--stroke)', margin: '4px 6px' }} />
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { zoomAroundCenter(1.25); setCtxMenu(null); }}>
              <span>Zoom In</span><span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>+</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { zoomAroundCenter(0.8); setCtxMenu(null); }}>
              <span>Zoom Out</span><span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>−</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onFitView?.(); }}>
              <span>Fit in Window</span><span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>F</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); setPerfVisible((v) => !v); }}>
              <span>{perfVisible ? 'Hide' : 'Show'} Performance HUD</span>
              <span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>{entityTotal}</span>
            </button>
            <div style={{ height: 1, background: 'var(--stroke)', margin: '4px 6px' }} />

            {([
              {
                key: 'grid' as const,
                title: `Grid Size (${grid.sizeMm}mm)`,
                currentMm: grid.sizeMm,
                commit: (mm: number, label: string) => {
                  onChangeGrid?.({ ...grid, sizeMm: mm });
                  onToast?.(`Grid size set to ${label}.`);
                }
              },
              {
                key: 'snap' as const,
                title: `Snap Size (${snapSizeMm}mm)`,
                currentMm: snapSizeMm,
                commit: (mm: number, label: string) => {
                  onChangeSnapSize?.(mm);
                  onToast?.(`Snap size set to ${label}.`);
                }
              }
            ]).map((sub) => (
              <div key={sub.key} style={{ position: 'relative' }} onMouseEnter={() => setOpenSub(sub.key)}>
                <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => setOpenSub(openSub === sub.key ? null : sub.key)}>
                  <span>{sub.title}</span><span>▸</span>
                </button>
                {openSub === sub.key && (
                  <div style={{
                    position: 'absolute', left: '100%', top: -24, width: 156,
                    background: 'var(--surface-1, #1f2228)', border: '1px solid var(--stroke-strong)', borderRadius: 8,
                    boxShadow: 'var(--shadow-pop)', padding: 4, zIndex: 1300
                  }}>
                    {GRID_MM_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        style={{ ...ctxBtnStyle, color: Math.abs(sub.currentMm - p.mm) < 0.004 ? 'var(--accent-bright)' : 'var(--text-1)' }}
                        onClick={() => {
                          sub.commit(p.mm, p.label);
                          setCtxMenu(null);
                          setOpenSub(null);
                        }}
                      >
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <div style={{ height: 1, background: 'var(--stroke)', margin: '4px 6px' }} />
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenDesignRule?.(); }}>
              <span>Design Rules…</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenLayerManager?.(); }}>
              <span>Layer Manager…</span>
            </button>
            <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenCanvasProperties?.(); }}>
              <span>Canvas Properties…</span>
            </button>
          </div>
        );
      })()}
    </div>
  );
}
