/* Infinite #000000 EasyEDA PCB SVG Canvas with camera-driven pan/zoom, adaptive white CAD grid,
 * full-viewport X=0/Y=0 origin axes, centered 150×85mm Gamepad PCB wrapped in a dashed red box,
 * clickable/inspectable components, and the complete EasyEDA Canvas Right-Click Context Menu
 * (Grid Size ▸, Snap Size ▸, Copper Area ▸, Design Rule..., Layer Manager..., Canvas Properties...).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { screenToWorld } from './camera.ts';
import { clampContextMenu, menuIndexForKey } from './a11y-popup.ts';
import {
  EASYEDA_COLORS,
  GAMEPAD_BOARD_HEIGHT_MM,
  GAMEPAD_BOARD_WIDTH_MM,
  GAMEPAD_OUTLINE_PATH_MM,
  GAMEPAD_TRACES,
  GAMEPAD_VIAS
} from './pcb-gamepad-data.ts';
import type { GamepadComponentSpec } from './pcb-gamepad-data.ts';
import { buildPcbGridPaths, computePinchZoom, computeWheelZoomFactor, PCB_MAX_ZOOM, PCB_MIN_ZOOM } from './pcb-shortcuts.ts';
import { normalizeWheelDeltaY, resolveDragIntent } from './perf-input.ts';
import { zoomToFit } from './camera.ts';
import { PerfOverlayState, formatPerfOverlayLines } from './perf-utils.ts';

/** Default view of the 150×85mm gamepad board (also used by the one-click Reset). */
const DEFAULT_GAMEPAD_CAMERA: PcbCamera = { x: -340, y: -195, k: 1.35 };

const viewBtnStyle: CSSProperties = {
  padding: '3px 9px',
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,.28)',
  background: 'rgba(15,23,42,.55)',
  color: '#f8fafc',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer'
};

export interface PcbCamera {
  x: number; // world mm at left edge of viewport
  y: number; // world mm at top edge of viewport
  k: number; // pixels per mm
}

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
  brightness: number; // 0..1.8
}

export interface PcbGamepadCanvasProps {
  components: GamepadComponentSpec[];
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
  /** DRC cross-probe: component refs and nets highlighted across views (0375). */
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

const GRID_MIL_PRESETS: ReadonlyArray<{ label: string; mm: number }> = [
  { label: '1.000mil | 0.025mm', mm: 0.0254 },
  { label: '2.000mil | 0.051mm', mm: 0.0508 },
  { label: '2.500mil | 0.064mm', mm: 0.0635 },
  { label: '5.000mil | 0.127mm', mm: 0.127 },
  { label: '10.00mil | 0.254mm', mm: 0.254 },
  { label: '20.00mil | 0.508mm', mm: 0.508 },
  { label: '25.00mil | 0.635mm', mm: 0.635 },
  { label: '50.00mil | 1.270mm', mm: 1.27 },
  { label: '100.0mil | 2.540mm', mm: 2.54 }
];

const GRID_MM_PRESETS: ReadonlyArray<{ label: string; mm: number }> = [
  { label: '0.010mm | 0.394mil', mm: 0.01 },
  { label: '0.025mm | 0.984mil', mm: 0.025 },
  { label: '0.050mm | 1.969mil', mm: 0.05 },
  { label: '0.100mm | 3.937mil', mm: 0.1 },
  { label: '0.200mm | 7.874mil', mm: 0.2 },
  { label: '0.250mm | 9.843mil', mm: 0.25 },
  { label: '0.500mm | 19.685mil', mm: 0.5 },
  { label: '1.000mm | 39.37mil', mm: 1.0 },
  { label: '2.500mm | 98.425mil', mm: 2.5 },
  { label: '5.000mm | 196.85mil', mm: 5.0 }
];

const SNAP_MIL_PRESETS: ReadonlyArray<{ label: string; mm: number }> = [
  { label: '0.100mil | 0.003mm', mm: 0.00254 },
  { label: '0.200mil | 0.005mm', mm: 0.00508 },
  { label: '0.500mil | 0.013mm', mm: 0.0127 },
  ...GRID_MIL_PRESETS
];

type SubMenuId = 'grid' | 'snap' | 'copper' | null;

export default function PcbGamepadCanvas({
  components,
  selectedId,
  selectedIds,
  allSelected = false,
  onSelectComponent,
  onSelectAll,
  onMoveSelected,
  onDragStartCommit,
  cursorMode = 'crosshair',
  activeNetName,
  onSelectNet,
  probeRefs,
  probeNets,
  layers,
  grid,
  onChangeGrid,
  snapSizeMm = 0.127,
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
  const [internalCam, setInternalCam] = useState<PcbCamera>({ ...DEFAULT_GAMEPAD_CAMERA });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [openSub, setOpenSub] = useState<SubMenuId>(null);
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const panRafRef = useRef(0);
  const panPendingRef = useRef<PcbCamera | null>(null);
  const suppressTimerRef = useRef(0);
  const compDragRef = useRef<{ lastX: number; lastY: number; accX: number; accY: number; moved: boolean; committed: boolean } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startK: number; worldMidX: number; worldMidY: number } | null>(null);
  const suppressClickRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const [perfVisible, setPerfVisible] = useState(false);
  const [perfSnap, setPerfSnap] = useState({ visible: false, fps: 60, p95Ms: 16.7, entityCount: 0 });
  const perfStateRef = useRef<PerfOverlayState | null>(null);
  if (perfStateRef.current === null) perfStateRef.current = new PerfOverlayState();
  const entityTotal = components.length + GAMEPAD_TRACES.length + GAMEPAD_VIAS.length;

  // FPS / p95 / entity-count diagnostics overlay: samples every frame, re-renders twice a second.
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

  // Coalesce pointer panning into one camera commit per frame; clean everything up on unmount.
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

  // Spacebar = temporary hand tool (space-drag pan), released on keyup/blur.
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el || !el.tagName) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (isTypingTarget(e.target)) return;
      spaceHeldRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') spaceHeldRef.current = false;
    };
    const onBlur = () => { spaceHeldRef.current = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        const next = { w: Math.round(r.width), h: Math.round(r.height) };
        setVp(next);
        if (onViewportSize) onViewportSize(next);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onViewportSize]);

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
    /* 0790: the menu takes focus so arrow keys work immediately. */
    const first = ctxMenuRef.current ? ctxMenuRef.current.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])') : null;
    if (first) first.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  // Cursor-anchored wheel & trackpad-pinch zoom mounted ONCE (uses camRef to avoid listener churn & stale-closure jump/glitch)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let rafId = 0;
    let pendingCam: PcbCamera | null = null;
    const flushCam = () => {
      rafId = 0;
      if (pendingCam) {
        const next = pendingCam;
        pendingCam = null;
        setCamRef.current(next);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey && typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cur = pendingCam || camRef.current;
      const [wx, wy] = screenToWorld(sx, sy, cur);
      const factor = computeWheelZoomFactor(normalizeWheelDeltaY(e), e.ctrlKey);
      const nextK = Math.max(PCB_MIN_ZOOM, Math.min(PCB_MAX_ZOOM, Number((cur.k * factor).toFixed(4))));
      const next: PcbCamera = {
        x: Number((wx - sx / nextK).toFixed(4)),
        y: Number((wy - sy / nextK).toFixed(4)),
        k: nextK
      };
      camRef.current = next;
      pendingCam = next;
      if (!rafId) rafId = window.requestAnimationFrame(flushCam);
    };
    const preventNative = (ev: Event) => {
      ev.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventNative, { passive: false });
    el.addEventListener('gesturechange', preventNative, { passive: false });
    el.addEventListener('selectstart', preventNative);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventNative);
      el.removeEventListener('gesturechange', preventNative);
      el.removeEventListener('selectstart', preventNative);
    };
  }, []);

  const c = EASYEDA_COLORS;
  const copperFill = maskColorOverride || c.topCopper;

  const vbX = cam.x;
  const vbY = cam.y;
  const vbW = vp.w / Math.max(0.05, cam.k);
  const vbH = vp.h / Math.max(0.05, cam.k);

  // Explicit world-space CAD grid paths (zero nested SVG <pattern> cache tearing/glitching on zoom)
  const gridPaths = useMemo(
    () => buildPcbGridPaths(vbX, vbY, vbW, vbH, cam.k, grid.sizeMm, grid.majorMult, grid.brightness),
    [vbX, vbY, vbW, vbH, cam.k, grid.sizeMm, grid.majorMult, grid.brightness]
  );
  const minorStep = gridPaths.minorStep;
  const majorStep = gridPaths.majorStep;
  const minorAlpha = gridPaths.minorAlpha;
  const majorAlpha = gridPaths.majorAlpha;

  const hoveredComp = useMemo(
    () => (hoveredId ? components.find((item) => item.id === hoveredId) ?? null : null),
    [hoveredId, components]
  );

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
        const pts = Array.from(pointersRef.current.values());
        const p0 = pts[0], p1 = pts[1];
        if (p0 === undefined || p1 === undefined) return;
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const rect = wrapRef.current?.getBoundingClientRect();
        const midX = (p0.x + p1.x) / 2 - (rect?.left ?? 0);
        const midY = (p0.y + p1.y) / 2 - (rect?.top ?? 0);
        const [wx, wy] = screenToWorld(midX, midY, cam);
        pinchRef.current = { startDist: Math.max(10, dist), startK: cam.k, worldMidX: wx, worldMidY: wy };
        return;
      }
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
      const pts = Array.from(pointersRef.current.values());
      const p0 = pts[0], p1 = pts[1];
      if (p0 === undefined || p1 === undefined) return;
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const rect = wrapRef.current?.getBoundingClientRect();
      const midX = (p0.x + p1.x) / 2 - (rect?.left ?? 0);
      const midY = (p0.y + p1.y) / 2 - (rect?.top ?? 0);
      const nextK = computePinchZoom(pinchRef.current.startK, pinchRef.current.startDist, dist, PCB_MIN_ZOOM, PCB_MAX_ZOOM);
      setCam({
        x: pinchRef.current.worldMidX - midX / nextK,
        y: pinchRef.current.worldMidY - midY / nextK,
        k: nextK
      });
      return;
    }
    const el = wrapRef.current;
    if (el && onCursorMm) {
      const rect = el.getBoundingClientRect();
      const [wx, wy] = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam);
      onCursorMm({ x: Number(wx.toFixed(2)), y: Number((-wy).toFixed(2)) });
    }
    const cd = compDragRef.current;
    if (cd && onMoveSelected) {
      const k = Math.max(0.1, cam.k);
      cd.accX += (e.clientX - cd.lastX) / k;
      cd.accY += (e.clientY - cd.lastY) / k;
      cd.lastX = e.clientX;
      cd.lastY = e.clientY;
      const step = Math.max(0.25, snapSizeMm);
      const sx = Math.trunc(cd.accX / step) * step;
      const sy = Math.trunc(cd.accY / step) * step;
      if (Math.abs(sx) >= step * 0.5 || Math.abs(sy) >= step * 0.5) {
        if (!cd.committed) {
          cd.committed = true;
          if (onDragStartCommit) onDragStartCommit();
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
    if (e && typeof e.pointerId === 'number') {
      pointersRef.current.delete(e.pointerId);
    }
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
    if (p && !p.moved) {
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

  const renderComponent = (comp: GamepadComponentSpec) => {
    const isSel = Boolean(allSelected || selectedId === comp.id || selectedIds?.has(comp.id));
    const isHov = hoveredId === comp.id;
    const netMatch = activeNetName != null && comp.pins.some((p) => p.net === activeNetName);
    const isProbe = probeRefs?.includes(comp.id) ?? false;
    const padColor = isSel ? '#ffffff' : c.padMetal;
    const holeColor = isSel ? '#4b5563' : c.drillHole;
    const silk = isSel ? '#ffffff' : c.silkYellow;
    const asmCol = isSel ? '#ffffff' : c.assemblyTeal;

    const hitW = Math.max(comp.widthMm + 1.6, 3.6);
    const hitH = Math.max(comp.heightMm + 1.6, 3.2);

    const commonProps = {
      'data-pcb-part': comp.id,
      'data-selected': isSel ? 'true' : 'false',
      transform: `translate(${comp.xMm}, ${comp.yMm}) rotate(${comp.rotationDeg})`,
      style: { cursor: cursorMode === 'pan' ? 'grab' : 'pointer' },
      onPointerDown: (e: { pointerId?: number; pointerType?: string; button: number; shiftKey?: boolean; stopPropagation: () => void; clientX: number; clientY: number }) => {
        if (typeof e.pointerId === 'number') {
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointersRef.current.size >= 2) {
            // Second finger joined on a component -> let pinch handler zoom instead of selecting!
            compDragRef.current = null;
            panRef.current = null;
            suppressClickRef.current = true;
            const pts = Array.from(pointersRef.current.values());
            const p0 = pts[0], p1 = pts[1];
            if (p0 === undefined || p1 === undefined) return;
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const rect = wrapRef.current?.getBoundingClientRect();
            const midX = (p0.x + p1.x) / 2 - (rect?.left ?? 0);
            const midY = (p0.y + p1.y) / 2 - (rect?.top ?? 0);
            const [wx, wy] = screenToWorld(midX, midY, cam);
            pinchRef.current = { startDist: Math.max(10, dist), startK: cam.k, worldMidX: wx, worldMidY: wy };
            e.stopPropagation();
            return;
          }
        }
        if (pinchRef.current || suppressClickRef.current) {
          e.stopPropagation();
          return;
        }
        if (e.button !== 0 || cursorMode === 'pan' || spaceHeldRef.current) return;
        e.stopPropagation();
        setSelectedTraceId(null);
        const already = isSel && !e.shiftKey;
        if (!already) onSelectComponent(comp.id, Boolean(e.shiftKey));
        if (!comp.locked && onMoveSelected) {
          compDragRef.current = { lastX: e.clientX, lastY: e.clientY, accX: 0, accY: 0, moved: false, committed: false };
        }
      },
      onClick: (e: { stopPropagation: () => void }) => {
        e.stopPropagation();
      },
      onMouseEnter: () => setHoveredId(comp.id),
      onMouseLeave: () => setHoveredId((prev) => (prev === comp.id ? null : prev))
    };

    const selectionBox = ((isSel && !allSelected) || isHov || netMatch || isProbe) && (
      <rect
        x={-comp.widthMm / 2 - 0.9}
        y={-comp.heightMm / 2 - 0.9}
        width={comp.widthMm + 1.8}
        height={comp.heightMm + 1.8}
        rx={0.4}
        fill={isSel ? 'rgba(255, 255, 255, 0.08)' : isProbe ? 'rgba(249, 115, 22, 0.10)' : 'rgba(255, 255, 255, 0.05)'}
        stroke={isSel ? '#ffffff' : isProbe ? '#f97316' : netMatch ? '#facc15' : '#e2e8f0'}
        strokeWidth={isSel ? 0.45 : isProbe ? 0.42 : 0.32}
        strokeDasharray="1.2 0.8"
        pointerEvents="none"
      />
    );

    const renderBody = () => {
      switch (comp.kind) {
        case 'wireless': {
          if (!layers.topAsm && !layers.bottomSilk) return null;
          const pinLabels = ['GND', 'VDD', 'CE', 'CSN', 'SCK', 'MOSI', 'MISO', 'IRQ'];
          return (
            <>
              <rect x={-7.4} y={-14.5} width={14.8} height={29.0} fill="none" stroke={asmCol} strokeWidth={0.38} />
              <line x1={-7.4} y1={-4.8} x2={7.4} y2={-4.8} stroke={asmCol} strokeWidth={0.28} />
              <line x1={-7.4} y1={2.5} x2={7.4} y2={2.5} stroke={asmCol} strokeWidth={0.28} />
              <text x={-4.6} y={-1.0} fontSize={1.85} fill={asmCol} fontFamily="monospace" textAnchor="middle" transform="rotate(-90 -4.6 -1.0)">3.3V</text>
              <text x={-0.6} y={-1.0} fontSize={1.7} fill={asmCol} fontFamily="monospace" textAnchor="middle" transform="rotate(-90 -0.6 -1.0)">Wireless-2.4G</text>
              <text x={3.2} y={-1.0} fontSize={1.65} fill={asmCol} fontFamily="monospace" textAnchor="middle" transform="rotate(-90 3.2 -1.0)">NRF24L01+P-V2.0</text>
              <rect x={-6.8} y={6.2} width={10.2} height={8.0} fill="none" stroke={asmCol} strokeWidth={0.28} />
              {pinLabels.map((lbl, idx) => {
                const col = idx % 4;
                const row = Math.floor(idx / 4);
                const px = -5.5 + col * 2.54;
                const py = 10.6 + row * 2.54;
                return (
                  <g key={lbl}>
                    <text x={px} y={8.3 + row * 0.1} fontSize={1.35} fill={asmCol} fontFamily="monospace" textAnchor="middle" transform={`rotate(-90 ${px} 8.3)`}>
                      {lbl}
                    </text>
                    {layers.pads && (
                      <>
                        <rect x={px - 0.85} y={py - 0.85} width={1.7} height={1.7} rx={0.2} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                        <circle cx={px} cy={py} r={0.48} fill={holeColor} />
                      </>
                    )}
                  </g>
                );
              })}
              <circle cx={5.6} cy={13.0} r={1.8} fill="none" stroke={silk} strokeWidth={0.45} />
              <circle cx={5.6} cy={13.0} r={0.95} fill={holeColor} />
              {layers.prefixes && comp.prefixVisible && (
                <text x={7.8} y={13.6} fontSize={1.7} fill={silk} fontFamily="monospace" fontWeight={700}>{comp.prefix}</text>
              )}
            </>
          );
        }

        case 'header': {
          if (comp.id === 'P4') {
            const labels = ['GND', '3V3', 'TX', 'RX', 'PA13', 'PA14', 'GND', '3V3', 'SWDIO', 'SWCLK'];
            return (
              <>
                {layers.topSilk && (
                  <>
                    <rect x={-10.8} y={-5.4} width={21.6} height={10.8} fill="none" stroke={silk} strokeWidth={0.4} />
                    <line x1={-10.8} y1={-3.1} x2={10.8} y2={-3.1} stroke={silk} strokeWidth={0.32} />
                  </>
                )}
                {labels.map((lbl, i) => {
                  const px = -9.6 + i * 2.13;
                  return (
                    <g key={`${lbl}_${i}`}>
                      {layers.topSilk && (
                        <>
                          <line x1={px + 1.06} y1={-3.1} x2={px + 1.06} y2={5.4} stroke={silk} strokeWidth={0.15} opacity={0.45} />
                          <text x={px} y={1.5} fontSize={1.65} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle" transform={`rotate(-90 ${px} 1.5)`}>
                            {lbl}
                          </text>
                        </>
                      )}
                      {layers.pads && (
                        <>
                          <circle cx={px} cy={-4.2} r={0.78} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                          <circle cx={px} cy={-4.2} r={0.42} fill={holeColor} />
                        </>
                      )}
                    </g>
                  );
                })}
                {layers.prefixes && comp.prefixVisible && (
                  <text x={-11.2} y={-3.8} fontSize={1.6} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="end">{comp.prefix}</text>
                )}
              </>
            );
          }
          if (comp.id === 'OLED1') {
            const labels = ['GND', 'VCC', 'D0', 'D1', 'RES', 'DC', 'CS'];
            return (
              <>
                {layers.topSilk && (
                  <rect x={-9.0} y={-3.1} width={18.0} height={6.2} fill="none" stroke={silk} strokeWidth={0.32} />
                )}
                {labels.map((lbl, i) => {
                  const px = -7.6 + i * 2.53;
                  return (
                    <g key={lbl}>
                      {layers.pads && (
                        <>
                          <circle cx={px} cy={-1.8} r={0.72} fill={padColor} stroke="#1f2937" strokeWidth={0.15} />
                          <circle cx={px} cy={-1.8} r={0.38} fill={holeColor} />
                        </>
                      )}
                      {layers.topSilk && (
                        <text x={px} y={1.2} fontSize={1.45} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle" transform={`rotate(-90 ${px} 1.2)`}>
                          {lbl}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            );
          }
          return (
            <>
              {layers.topSilk && (
                <rect x={-3.1} y={-4.1} width={6.2} height={8.2} fill="none" stroke={silk} strokeWidth={0.36} />
              )}
              {layers.pads && (
                <>
                  <rect x={-2.6} y={-2.5} width={5.2} height={1.4} fill={padColor} stroke="#1f2937" strokeWidth={0.16} />
                  <rect x={-2.6} y={1.1} width={5.2} height={1.4} fill={padColor} stroke="#1f2937" strokeWidth={0.16} />
                </>
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text x={0} y={-4.8} fontSize={1.55} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">{comp.prefix}</text>
              )}
            </>
          );
        }

        case 'switch':
          return (
            <>
              {layers.topSilk && (
                <rect x={-4.5} y={-2.4} width={9.0} height={4.8} fill="none" stroke={silk} strokeWidth={0.36} />
              )}
              {layers.pads && [-3.0, -1.0, 1.0, 3.0].map((px) => (
                <g key={px}>
                  <circle cx={px} cy={0} r={0.78} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                  <circle cx={px} cy={0} r={0.4} fill={holeColor} />
                </g>
              ))}
              {layers.prefixes && comp.prefixVisible && (
                <text x={0} y={-3.0} fontSize={1.55} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">{comp.prefix}</text>
              )}
            </>
          );

        case 'usb':
          return (
            <>
              {layers.topSilk && (
                <>
                  <rect x={-4.1} y={-3.7} width={8.2} height={7.4} fill="none" stroke={silk} strokeWidth={0.36} />
                  <rect x={-2.6} y={-1.8} width={5.2} height={3.8} fill="none" stroke={silk} strokeWidth={0.22} opacity={0.7} />
                </>
              )}
              {layers.pads && (
                <>
                  <rect x={-3.8} y={-3.2} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  <rect x={2.3} y={-3.2} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  <rect x={-3.8} y={1.4} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  <rect x={2.3} y={1.4} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  {[-1.3, -0.65, 0, 0.65, 1.3].map((px) => (
                    <rect key={px} x={px - 0.2} y={2.1} width={0.4} height={1.4} fill={padColor} />
                  ))}
                </>
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text x={4.5} y={-2.4} fontSize={1.55} fill={silk} fontFamily="monospace" fontWeight={700}>{comp.prefix}</text>
              )}
            </>
          );

        case 'ldo':
          return (
            <>
              {layers.topSilk && (
                <rect x={-1.4} y={-1.55} width={2.8} height={3.1} fill="none" stroke={silk} strokeWidth={0.26} />
              )}
              {layers.pads && (
                <>
                  <rect x={-1.2} y={-2.0} width={0.55} height={0.9} fill={padColor} />
                  <rect x={-0.28} y={-2.0} width={0.55} height={0.9} fill={padColor} />
                  <rect x={0.65} y={-2.0} width={0.55} height={0.9} fill={padColor} />
                  <rect x={-1.1} y={1.1} width={0.6} height={0.9} fill={padColor} />
                  <rect x={0.5} y={1.1} width={0.6} height={0.9} fill={padColor} />
                </>
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text x={0} y={-2.6} fontSize={1.5} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">{comp.prefix}</text>
              )}
            </>
          );

        case 'mcu': {
          const pinOffsets = Array.from({ length: 12 }, (_, i) => -2.75 + i * 0.5);
          return (
            <>
              {layers.topSilk && (
                <>
                  <rect x={-3.5} y={-3.5} width={7.0} height={7.0} fill="none" stroke={silk} strokeWidth={0.32} />
                  <circle cx={-2.6} cy={-2.6} r={0.35} fill={silk} />
                  <circle cx={0} cy={0} r={1.8} fill="none" stroke={silk} strokeWidth={0.18} opacity={0.4} />
                </>
              )}
              {layers.pads && pinOffsets.map((p, i) => (
                <g key={i}>
                  <rect x={p - 0.14} y={-4.45} width={0.28} height={1.0} fill={padColor} />
                  <rect x={p - 0.14} y={3.45} width={0.28} height={1.0} fill={padColor} />
                  <rect x={-4.45} y={p - 0.14} width={1.0} height={0.28} fill={padColor} />
                  <rect x={3.45} y={p - 0.14} width={1.0} height={0.28} fill={padColor} />
                </g>
              ))}
              {layers.prefixes && comp.prefixVisible && (
                <text x={0} y={6.6} fontSize={1.8} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">{comp.prefix}</text>
              )}
            </>
          );
        }

        case 'crystal':
          return (
            <>
              {layers.topSilk && (
                <rect x={-5.3} y={-1.7} width={10.6} height={3.4} rx={1.1} fill="none" stroke={silk} strokeWidth={0.34} />
              )}
              {layers.pads && (
                <>
                  <rect x={-4.6} y={-1.2} width={2.2} height={2.4} rx={0.2} fill={padColor} />
                  <rect x={2.4} y={-1.2} width={2.2} height={2.4} rx={0.2} fill={padColor} />
                </>
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text x={0} y={-2.2} fontSize={1.45} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">{comp.prefix}</text>
              )}
            </>
          );

        case 'resistor':
        case 'capacitor':
        case 'led':
          return (
            <>
              {layers.topSilk && (
                <rect x={-0.95} y={-0.55} width={1.9} height={1.1} fill="none" stroke={silk} strokeWidth={0.2} />
              )}
              {layers.pads && (
                <>
                  <rect x={-1.05} y={-0.48} width={0.58} height={0.96} fill={padColor} stroke="#1f2937" strokeWidth={0.1} />
                  <rect x={0.47} y={-0.48} width={0.58} height={0.96} fill={padColor} stroke="#1f2937" strokeWidth={0.1} />
                </>
              )}
              {comp.kind === 'led' && layers.topSilk && (
                <polygon points="-0.2,-0.32 0.3,0 -0.2,0.32" fill={silk} opacity={0.85} />
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text x={comp.rotationDeg === 90 ? 0 : 1.55} y={comp.rotationDeg === 90 ? -1.1 : 0.45} fontSize={1.32} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor={comp.rotationDeg === 90 ? 'middle' : 'start'}>
                  {comp.prefix}
                </text>
              )}
            </>
          );

        case 'joystick':
          return (
            <>
              {layers.topSilk && (
                <>
                  <circle cx={0} cy={0} r={13.5} fill="none" stroke={silk} strokeWidth={0.48} />
                  <rect x={-8.0} y={-7.8} width={16.0} height={15.6} fill="none" stroke={silk} strokeWidth={0.32} />
                  <rect x={-4.6} y={-10.9} width={9.2} height={3.1} fill="none" stroke={silk} strokeWidth={0.38} />
                  <text x={-5.3} y={-9.0} fontSize={1.5} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="end">VR2</text>
                  <rect x={-10.9} y={-4.6} width={3.1} height={9.2} fill="none" stroke={silk} strokeWidth={0.38} />
                  <text x={-9.4} y={-5.3} fontSize={1.5} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">VR1</text>
                  <rect x={7.8} y={-4.6} width={3.4} height={9.2} fill="none" stroke={silk} strokeWidth={0.34} />
                </>
              )}
              {layers.pads && (
                <>
                  {[[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6], [6.6, 6.6]].map((ptPair) => (
                    <g key={`${ptPair[0] ?? 0}_${ptPair[1] ?? 0}`}>
                      <rect x={(ptPair[0] ?? 0) - 1.5} y={(ptPair[1] ?? 0) - 1.5} width={3.0} height={3.0} rx={0.25} fill={padColor} stroke="#1f2937" strokeWidth={0.2} />
                      <circle cx={ptPair[0] ?? 0} cy={ptPair[1] ?? 0} r={0.85} fill={holeColor} />
                    </g>
                  ))}
                  {[-2.5, 0, 2.5].map((px) => (
                    <g key={`vr2_${px}`}>
                      <circle cx={px} cy={-9.35} r={0.95} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                      <circle cx={px} cy={-9.35} r={0.5} fill={holeColor} />
                    </g>
                  ))}
                  {[-2.5, 0, 2.5].map((py) => (
                    <g key={`vr1_${py}`}>
                      <circle cx={-9.35} cy={py} r={0.95} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                      <circle cx={-9.35} cy={py} r={0.5} fill={holeColor} />
                    </g>
                  ))}
                  {[[8.6, -3.2], [10.4, -3.2], [8.6, 3.2], [10.4, 3.2]].map(([px, py]) => (
                    <g key={`sw_${px}_${py}`}>
                      <circle cx={px} cy={py} r={0.78} fill={padColor} stroke="#1f2937" strokeWidth={0.16} />
                      <circle cx={px} cy={py} r={0.42} fill={holeColor} />
                    </g>
                  ))}
                </>
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text x={11.8} y={0.8} fontSize={1.55} fill={silk} fontFamily="monospace" fontWeight={700}>{comp.prefix}</text>
              )}
            </>
          );

        case 'button':
          return (
            <>
              {layers.topSilk && (
                <>
                  <rect x={-3.1} y={-3.1} width={6.2} height={6.2} rx={0.4} fill="none" stroke={silk} strokeWidth={0.42} />
                  <circle cx={0} cy={0} r={1.85} fill="none" stroke={silk} strokeWidth={0.38} />
                </>
              )}
              {layers.pads && [[-3.15, -2.25], [3.15, -2.25], [-3.15, 2.25], [3.15, 2.25]].map(([px, py]) => (
                <g key={`${px}_${py}`}>
                  <circle cx={px} cy={py} r={0.78} fill={padColor} stroke="#1f2937" strokeWidth={0.16} />
                  <circle cx={px} cy={py} r={0.42} fill={holeColor} />
                </g>
              ))}
              {comp.id === 'WKUP' && (
                <circle cx={2.2} cy={-2.9} r={0.62} fill="#ffffff" />
              )}
              {layers.prefixes && comp.prefixVisible && (
                <text
                  x={comp.id === 'WKUP' ? -4.2 : comp.id === 'KEY_1' ? 4.3 : 0}
                  y={comp.id === 'WKUP' || comp.id === 'KEY_1' ? 0.8 : -4.2}
                  fontSize={comp.id === 'RESET' || comp.id === 'WKUP' || comp.id === 'KEY_1' ? 2.4 : 2.6}
                  fill={silk}
                  fontFamily="sans-serif"
                  fontWeight={800}
                  textAnchor={comp.id === 'WKUP' ? 'end' : comp.id === 'KEY_1' ? 'start' : 'middle'}
                >
                  {comp.prefix}
                </text>
              )}
            </>
          );

        case 'hole':
          return (
            <>
              <circle cx={0} cy={0} r={comp.widthMm / 2} fill={isSel ? '#ffffff' : c.padRing} stroke={isSel ? '#e5e7eb' : '#1e1e1e'} strokeWidth={0.35} />
              <circle cx={0} cy={0} r={(comp.drillMm ?? 3.2) / 2} fill={isSel ? '#6b7280' : c.drillHole} />
            </>
          );

        case 'bumper':
          return (
            <>
              <circle cx={0} cy={0} r={comp.widthMm / 2} fill={isSel ? '#ffffff' : '#3f3f46'} stroke={isSel ? '#d4d4d8' : '#18181b'} strokeWidth={0.4} />
              <circle cx={0} cy={0} r={(comp.drillMm ?? 5.2) / 2} fill={isSel ? '#6b7280' : '#52525b'} />
            </>
          );

        case 'logo':
          if (!layers.topSilk) return null;
          return (
            <>
              <rect x={-3.9} y={-2.4} width={7.8} height={4.8} rx={0.25} fill={c.logoBlue} stroke={isSel ? '#ffffff' : c.logoBlue} strokeWidth={isSel ? 0.35 : 0.2} />
              <text x={0} y={-0.1} fontSize={2.0} fill={silk} fontWeight={800} textAnchor="middle" fontFamily="sans-serif">技小新</text>
              <text x={0} y={1.7} fontSize={1.35} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="monospace">jixin.pro</text>
            </>
          );

        default:
          return null;
      }
    };

    return (
      <g key={comp.id} {...commonProps}>
        {renderBody()}
        {selectionBox}
        <rect x={-hitW / 2} y={-hitH / 2} width={hitW} height={hitH} fill="transparent" pointerEvents="all" />
      </g>
    );
  };

  const ctxBtnStyle: CSSProperties = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    padding: '5px 12px',
    border: 'none',
    background: 'transparent',
    color: '#1f2329',
    fontSize: 12,
    textAlign: 'left',
    cursor: 'pointer'
  };

  return (
    <div
      ref={wrapRef}
      data-testid="pcb-infinite-canvas"
      data-zoom={cam.k}
      data-all-selected={allSelected ? 'true' : 'false'}
      data-selected-count={allSelected ? components.length : (selectedIds?.size ?? (selectedId ? 1 : 0))}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#000000',
        overflow: 'hidden',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        overscrollBehaviorX: 'contain',
        touchAction: 'none'
      }}
      onContextMenu={(e: { preventDefault: () => void; clientX: number; clientY: number }) => {
        e.preventDefault();
        setCtxMenu({ x: e.clientX, y: e.clientY });
        setOpenSub(null);
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="100%"
        height="100%"
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        preserveAspectRatio="none"
        style={{ display: 'block', width: '100%', height: '100%', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'none', cursor: cursorMode === 'pan' ? 'grab' : cursorMode === 'select' ? 'default' : 'crosshair' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (pointersRef.current.size < 2) {
            panRef.current = null;
            compDragRef.current = null;
          }
          if (onCursorMm) onCursorMm(null);
        }}
      >
        {grid.style === 'dots' && (
          <defs>
            <pattern id="gp-grid-dots-minor" width={minorStep} height={minorStep} patternUnits="userSpaceOnUse">
              <circle cx={0} cy={0} r={0.85 / Math.max(0.25, cam.k)} fill="#ffffff" opacity={minorAlpha} />
            </pattern>
            <pattern id="gp-grid-dots-major" width={majorStep} height={majorStep} patternUnits="userSpaceOnUse">
              <circle cx={0} cy={0} r={1.25 / Math.max(0.25, cam.k)} fill="#ffffff" opacity={majorAlpha} />
            </pattern>
          </defs>
        )}

        {/* Infinite Pure Black Background + Glitch-Free Screen-Sharp Multi-Tier CAD Grid */}
        <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="#000000" />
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

        {/* Full-Viewport X=0 / Y=0 Origin Axes */}
        {layers.originAxes && (
          <g pointerEvents="none" shapeRendering="crispEdges">
            <line x1={0} y1={vbY} x2={0} y2={vbY + vbH} stroke="#8c8c8c" strokeWidth={1.1} vectorEffect="non-scaling-stroke" opacity={0.85} />
            <line x1={vbX} y1={0} x2={vbX + vbW} y2={0} stroke="#8c8c8c" strokeWidth={1.1} vectorEffect="non-scaling-stroke" opacity={0.85} />
          </g>
        )}

        {/* Centered 150×85mm Gamepad PCB Assembly (center at world 0,0) */}
        <g transform={`translate(${-GAMEPAD_BOARD_WIDTH_MM / 2}, ${-GAMEPAD_BOARD_HEIGHT_MM / 2})`}>
          {/* EasyEDA Dual Dashed Red + Dashed Blue Copper Pour Bounding Frames (turn crisp white on Ctrl+A) */}
          {layers.keepouts && (
            <g pointerEvents="none">
              <rect
                x={-13.5}
                y={-24.5}
                width={GAMEPAD_BOARD_WIDTH_MM + 27}
                height={GAMEPAD_BOARD_HEIGHT_MM + 45}
                fill="none"
                stroke={allSelected ? '#ffffff' : '#1d4ed8'}
                strokeWidth={1.05 / Math.max(0.25, cam.k)}
                strokeDasharray={`${4 / Math.max(0.25, cam.k)} ${3 / Math.max(0.25, cam.k)}`}
              />
              <rect
                x={-11}
                y={-22}
                width={GAMEPAD_BOARD_WIDTH_MM + 22}
                height={GAMEPAD_BOARD_HEIGHT_MM + 40}
                fill="none"
                stroke={allSelected ? '#ffffff' : '#cc1f1f'}
                strokeWidth={1.1 / Math.max(0.25, cam.k)}
                strokeDasharray={`${4 / Math.max(0.25, cam.k)} ${3 / Math.max(0.25, cam.k)}`}
              />
              {allSelected && (
                <>
                  {/* Additional EasyEDA dashed module keepout frames highlighted white on Ctrl+A */}
                  <rect
                    x={31}
                    y={-2.5}
                    width={82}
                    height={16}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={0.9 / Math.max(0.25, cam.k)}
                    strokeDasharray={`${3.5 / Math.max(0.25, cam.k)} ${2.5 / Math.max(0.25, cam.k)}`}
                    opacity={0.9}
                  />
                  <rect
                    x={52}
                    y={-11}
                    width={46}
                    height={63}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={0.9 / Math.max(0.25, cam.k)}
                    strokeDasharray={`${3.5 / Math.max(0.25, cam.k)} ${2.5 / Math.max(0.25, cam.k)}`}
                    opacity={0.9}
                  />
                </>
              )}
            </g>
          )}

          {/* Top-right peeking shoulder bumper cap (turns silver-grey + white highlight on Ctrl+A) */}
          <circle
            cx={121.8}
            cy={5.2}
            r={8.6}
            fill={allSelected ? '#a3a3a3' : c.shoulderGreen}
            stroke={allSelected ? '#ffffff' : 'none'}
            strokeWidth={allSelected ? 0.4 : 0}
            pointerEvents="none"
          />

          {/* Main Gamepad PCB silhouette */}
          <path
            d={GAMEPAD_OUTLINE_PATH_MM}
            fill={layers.copperPour && layers.topLayer ? copperFill : '#1a0a0a'}
            stroke={layers.outline ? (allSelected ? '#ffffff' : c.outlinePurple) : 'none'}
            strokeWidth={allSelected ? 0.6 : 0.5}
          />

          {/* Center MCU Core U2 silkscreen box + 4 corner mounting holes (turns crisp white when U2 or Ctrl+A selected) */}
          {layers.topSilk && (() => {
            const u2Sel = Boolean(allSelected || selectedId === 'U2' || selectedIds?.has('U2'));
            const u2Stroke = u2Sel ? '#ffffff' : c.silkYellow;
            return (
              <g pointerEvents="none">
                <rect x={60.2} y={13.0} width={31.2} height={28.8} rx={2.2} fill="none" stroke={u2Stroke} strokeWidth={0.55} />
                {[[62.2, 15.0], [89.4, 15.0], [62.2, 39.8], [89.4, 39.8]].map(([hx, hy]) => (
                  <g key={`u2h_${hx}_${hy}`}>
                    <circle cx={hx} cy={hy} r={1.8} fill={u2Sel ? '#ffffff' : '#78716c'} stroke={u2Stroke} strokeWidth={0.35} />
                    <circle cx={hx} cy={hy} r={0.9} fill={u2Sel ? '#52525b' : '#14532d'} />
                  </g>
                ))}
              </g>
            );
          })()}

          {/* Copper Tracks (clicking a trace highlights it white + selects net) */}
          {layers.tracks && (
            <g>
              {GAMEPAD_TRACES.map((tr) => {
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
                    stroke={isTraceSel ? '#ffffff' : isProbeNet ? '#f97316' : isNetActive ? '#38bdf8' : tr.layer === 'BottomLayer' ? c.bottomCopper : c.topCopperStroke}
                    strokeWidth={isTraceSel || isNetActive || isProbeNet ? tr.widthMm + 0.35 : tr.widthMm}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ cursor: 'pointer' }}
                    onClick={(e: { stopPropagation: () => void }) => {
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
              {GAMEPAD_VIAS.map((v) => {
                const isNetActive = activeNetName != null && v.net === activeNetName;
                const isProbeNet = probeNets?.includes(v.net) ?? false;
                return (
                  <g key={v.id} style={{ cursor: 'pointer' }} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); onSelectNet(v.net); }}>
                    <circle cx={v.xMm} cy={v.yMm} r={v.outerMm / 2} fill={allSelected ? '#ffffff' : isProbeNet ? '#f97316' : isNetActive ? '#38bdf8' : '#737373'} stroke="#1f2937" strokeWidth={0.12} />
                    <circle cx={v.xMm} cy={v.yMm} r={v.drillMm / 2} fill={allSelected ? '#52525b' : c.drillHole} />
                  </g>
                );
              })}
            </g>
          )}

          {/* Components */}
          <g>{components.map(renderComponent)}</g>

          {/* Dimensions (turn bright white on Ctrl+A) */}
          {layers.dimensions && layers.doc && (
            <g stroke={allSelected ? '#ffffff' : c.dimGray} strokeWidth={0.28} fill={allSelected ? '#ffffff' : c.dimGray} fontFamily="monospace" pointerEvents="none">
              <line x1={0} y1={95.2} x2={GAMEPAD_BOARD_WIDTH_MM} y2={95.2} />
              <line x1={0} y1={72} x2={0} y2={96.8} opacity={allSelected ? 0.9 : 0.55} />
              <line x1={GAMEPAD_BOARD_WIDTH_MM} y1={72} x2={GAMEPAD_BOARD_WIDTH_MM} y2={96.8} opacity={allSelected ? 0.9 : 0.55} />
              <text x={75} y={96.8} fontSize={4.8} textAnchor="middle" stroke="#000000" strokeWidth={0.9} paintOrder="stroke">
                150mm
              </text>
              <line x1={-6.8} y1={0} x2={-6.8} y2={GAMEPAD_BOARD_HEIGHT_MM} />
              <text x={-5.3} y={42.5} fontSize={4.8} textAnchor="middle" transform="rotate(-90 -5.3 42.5)" stroke="#000000" strokeWidth={0.9} paintOrder="stroke">
                85mm
              </text>
              <line x1={65.4} y1={-20} x2={65.4} y2={9.0} />
              <text x={66.2} y={-5.5} fontSize={3.2} textAnchor="middle" transform="rotate(-90 66.2 -5.5)" stroke="#000000" strokeWidth={0.7} paintOrder="stroke">
                29mm
              </text>
            </g>
          )}
        </g>
      </svg>

      {/* FPS / frame-time p95 / entity-count diagnostics overlay */}
      {perfVisible && (
        <div
          data-testid="pcb-perf-overlay"
          style={{
            position: 'absolute', top: 10, right: 10, zIndex: 32, pointerEvents: 'none',
            display: 'grid', gap: 1, padding: '6px 10px', borderRadius: 8,
            background: 'rgba(2,6,23,.82)', color: '#e2e8f0', fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5
          }}
        >
          <span>{perfLines.fps}</span>
          <span>{perfLines.p95}</span>
          <span>{perfLines.entities}</span>
        </div>
      )}

      {/* Subtle Component Hover Badge */}
      {hoveredComp && !ctxMenu && (
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 30,
            pointerEvents: 'none',
            padding: '3px 10px',
            borderRadius: 4,
            background: 'rgba(20, 20, 20, 0.92)',
            border: '1px solid #38bdf8',
            color: '#f8fafc',
            fontSize: 11,
            fontFamily: 'monospace',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <strong style={{ color: '#facc15' }}>{hoveredComp.prefix}</strong>
          <span>{hoveredComp.name}</span>
          <span style={{ color: '#94a3b8' }}>({hoveredComp.footprint})</span>
        </div>
      )}

      {/* One-click Fit / Reset view controls */}
      <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 6, zIndex: 31 }}>
        <button
          type="button"
          aria-label="Zoom to fit board"
          title="Zoom to fit"
          onClick={() => {
            if (onFitView) { onFitView(); return; }
            setCam(
              zoomToFit(
                {
                  minX: -GAMEPAD_BOARD_WIDTH_MM / 2,
                  minY: -GAMEPAD_BOARD_HEIGHT_MM / 2,
                  maxX: GAMEPAD_BOARD_WIDTH_MM / 2,
                  maxY: GAMEPAD_BOARD_HEIGHT_MM / 2
                },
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
          onClick={() => setCam({ ...DEFAULT_GAMEPAD_CAMERA })}
          style={viewBtnStyle}
        >
          Reset
        </button>
      </div>

      {/* EasyEDA Canvas Right-Click Context Menu */}
      {ctxMenu && (() => {
        const viewport = { width: typeof window !== 'undefined' ? window.innerWidth : 1200, height: typeof window !== 'undefined' ? window.innerHeight : 800 };
        const pos = clampContextMenu(ctxMenu.x, ctxMenu.y, { width: 196, height: 340 }, viewport);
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
            width: 196,
            background: '#ffffff',
            border: '1px solid #c6c6c6',
            borderRadius: 4,
            boxShadow: '0 8px 26px rgba(0,0,0,0.28)',
            padding: '4px 0',
            zIndex: 1290
          }}
        >
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); if (onSelectAll) onSelectAll(); }}>
            <span>Select All</span>
            <span style={{ color: '#9ca3af', fontSize: 10.5 }}>Ctrl+A</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); if (onOpenFindSimilar) onOpenFindSimilar(); else if (onToast) onToast('Find Similar Objects filter ready.'); }}>
            <span>Find Similar Objects...</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenLibrary && onOpenLibrary(); }}>
            <span>Place Component...</span>
          </button>
          <div style={{ height: 1, background: '#e5e7eb', margin: '3px 0' }} />
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onPasteComponent && onPasteComponent(); }}>
            <span>Paste</span>
            <span style={{ color: '#9ca3af', fontSize: 10.5 }}>Ctrl+V</span>
          </button>
          <div style={{ height: 1, background: '#e5e7eb', margin: '3px 0' }} />
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { zoomAroundCenter(1.25); setCtxMenu(null); }}>
            <span>Zoom In</span><span style={{ color: '#9ca3af', fontSize: 10.5 }}>+</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { zoomAroundCenter(0.8); setCtxMenu(null); }}>
            <span>Zoom Out</span><span style={{ color: '#9ca3af', fontSize: 10.5 }}>−</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onFitView && onFitView(); }}>
            <span>Fit in Window</span><span style={{ color: '#9ca3af', fontSize: 10.5 }}>K</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); setPerfVisible((v) => !v); }}>
            <span>{perfVisible ? 'Hide' : 'Show'} Performance Overlay</span>
            <span style={{ color: '#9ca3af', fontSize: 10.5 }}>{entityTotal}</span>
          </button>
          <div style={{ height: 1, background: '#e5e7eb', margin: '3px 0' }} />

          {/* Grid Size ▸ */}
          <div style={{ position: 'relative' }} onMouseEnter={() => setOpenSub('grid')}>
            <button
              type="button"
              role="menuitem"
              style={{
                ...ctxBtnStyle,
                background: openSub === 'grid' ? '#4d88ff' : 'transparent',
                color: openSub === 'grid' ? '#ffffff' : '#1f2329'
              }}
              onClick={() => setOpenSub(openSub === 'grid' ? null : 'grid')}
            >
              <span>Grid Size</span><span>▸</span>
            </button>
            {openSub === 'grid' && (
              <div style={{
                position: 'absolute', left: '100%', top: -120, width: 174, maxHeight: 480, overflowY: 'auto',
                background: '#ffffff', border: '1px solid #c6c6c6', borderRadius: 2,
                boxShadow: '0 8px 22px rgba(0,0,0,0.22)', padding: '4px 0', zIndex: 1300
              }}>
                {GRID_MIL_PRESETS.map((p) => {
                  const active = Math.abs(grid.sizeMm - p.mm) < 0.004;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        if (onChangeGrid) onChangeGrid({ ...grid, sizeMm: p.mm });
                        setCtxMenu(null);
                        setOpenSub(null);
                        if (onToast) onToast(`Grid size set to ${p.label}.`);
                      }}
                      style={{ ...ctxBtnStyle, padding: '4px 12px', background: active ? '#eaf2ff' : 'transparent', color: active ? '#1d4ed8' : '#1f2329' }}
                    >
                      <span>{p.label}</span>
                    </button>
                  );
                })}
                <div style={{ height: 1, background: '#e5e7eb', margin: '4px 6px' }} />
                {GRID_MM_PRESETS.map((p) => {
                  const active = Math.abs(grid.sizeMm - p.mm) < 0.004;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        if (onChangeGrid) onChangeGrid({ ...grid, sizeMm: p.mm });
                        setCtxMenu(null);
                        setOpenSub(null);
                        if (onToast) onToast(`Grid size set to ${p.label}.`);
                      }}
                      style={{ ...ctxBtnStyle, padding: '4px 12px', background: active ? '#eaf2ff' : 'transparent', color: active ? '#1d4ed8' : '#1f2329' }}
                    >
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Snap Size ▸ */}
          <div style={{ position: 'relative' }} onMouseEnter={() => setOpenSub('snap')}>
            <button
              type="button"
              role="menuitem"
              style={{
                ...ctxBtnStyle,
                background: openSub === 'snap' ? '#4d88ff' : 'transparent',
                color: openSub === 'snap' ? '#ffffff' : '#1f2329'
              }}
              onClick={() => setOpenSub(openSub === 'snap' ? null : 'snap')}
            >
              <span>Snap Size</span><span>▸</span>
            </button>
            {openSub === 'snap' && (
              <div style={{
                position: 'absolute', left: '100%', top: -155, width: 174, maxHeight: 520, overflowY: 'auto',
                background: '#ffffff', border: '1px solid #c6c6c6', borderRadius: 2,
                boxShadow: '0 8px 22px rgba(0,0,0,0.22)', padding: '4px 0', zIndex: 1300
              }}>
                {SNAP_MIL_PRESETS.map((p) => {
                  const active = Math.abs(snapSizeMm - p.mm) < 0.0015;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        if (onChangeSnapSize) onChangeSnapSize(p.mm);
                        setCtxMenu(null);
                        setOpenSub(null);
                        if (onToast) onToast(`Snap size set to ${p.label}.`);
                      }}
                      style={{ ...ctxBtnStyle, padding: '4px 12px', background: active ? '#eaf2ff' : 'transparent', color: active ? '#1d4ed8' : '#1f2329' }}
                    >
                      <span>{p.label}</span>
                    </button>
                  );
                })}
                <div style={{ height: 1, background: '#e5e7eb', margin: '4px 6px' }} />
                {GRID_MM_PRESETS.map((p) => {
                  const active = Math.abs(snapSizeMm - p.mm) < 0.0015;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        if (onChangeSnapSize) onChangeSnapSize(p.mm);
                        setCtxMenu(null);
                        setOpenSub(null);
                        if (onToast) onToast(`Snap size set to ${p.label}.`);
                      }}
                      style={{ ...ctxBtnStyle, padding: '4px 12px', background: active ? '#eaf2ff' : 'transparent', color: active ? '#1d4ed8' : '#1f2329' }}
                    >
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Copper Area ▸ */}
          <div style={{ position: 'relative' }} onMouseEnter={() => setOpenSub('copper')}>
            <button type="button" role="menuitem" style={{ ...ctxBtnStyle, background: openSub === 'copper' ? '#eaf2ff' : 'transparent' }} onClick={() => setOpenSub(openSub === 'copper' ? null : 'copper')}>
              <span>Copper Area</span><span>▸</span>
            </button>
            {openSub === 'copper' && (
              <div style={{
                position: 'absolute', left: '100%', top: -4, width: 174,
                background: '#ffffff', border: '1px solid #c6c6c6', borderRadius: 4,
                boxShadow: '0 8px 22px rgba(0,0,0,0.22)', padding: '3px 0', zIndex: 1300
              }}>
                <button type="button" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); setOpenSub(null); onToast && onToast('Rebuilt selected copper pour.'); }}>
                  <span>Rebuild Selected</span>
                </button>
                <button type="button" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); setOpenSub(null); onToast && onToast('Rebuilt all copper areas (TopLayer GND, BottomLayer GND).'); }}>
                  <span>Rebuild All</span>
                </button>
                <button type="button" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); setOpenSub(null); onToast && onToast('Copper Area Manager: 2 pours active.'); }}>
                  <span>Copper Area Manager…</span>
                </button>
              </div>
            )}
          </div>

          <div style={{ height: 1, background: '#e5e7eb', margin: '3px 0' }} />
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenDesignRule && onOpenDesignRule(); }}>
            <span>Design Rule…</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenLayerManager && onOpenLayerManager(); }}>
            <span>Layer Manager…</span>
          </button>
          <button type="button" role="menuitem" style={ctxBtnStyle} onClick={() => { setCtxMenu(null); onOpenCanvasProperties && onOpenCanvasProperties(); }}>
            <span>Canvas Properties…</span>
          </button>
        </div>
        );
      })()}
    </div>
  );
}
