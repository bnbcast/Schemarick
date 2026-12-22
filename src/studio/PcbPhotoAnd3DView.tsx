// SPDX-License-Identifier: MIT
/* Live Circuit Photorealistic 2D Photo View & Interactive 360° 3D Orbit Viewport.
 * Renders the active synchronized ProjectDocument circuit (any board outline, live components,
 * physical pads, copper tracks, vias, and shaded 3D component bodies), plus theme-aware inspectors.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import { planViewportExport, resetCamera, zoomToFit } from './camera.ts';
import { CanvasSurfaceController, type CanvasBackend, type CanvasLike } from './display-shader-helpers.ts';
import { quarantine3dModelAssets, type Custom3dModelAsset } from './interop-archive.ts';
import type { PcbLiveScene } from './pcb-board-bridge.ts';
import { buildPcbOutline } from './pcb-custom-shapes.ts';
import { computeComponentPadsMm } from './pcb-footprint-mapper.ts';
import { GAMEPAD_COMPONENTS, GAMEPAD_TRACES, GAMEPAD_VIAS, type GamepadComponentSpec } from './pcb-gamepad-data.ts';
import {
  buildPcbGridPaths,
  computeWheelZoomFactor,
  PCB_3D_MAX_SCALE,
  PCB_3D_MIN_SCALE,
  PCB_MAX_ZOOM,
  PCB_MIN_ZOOM
} from './pcb-shortcuts.ts';
import {
  DEFAULT_3D_SETTINGS,
  DEFAULT_PHOTO_SETTINGS,
  type PcbProbeOverlay,
  type PhotoBoardColor,
  type PhotoSurfaceFinish,
  type PhotoViewSettings,
  type View3DLayerFlags,
  type View3DSettings
} from './pcb-view-settings.ts';
import { normalizeWheelDeltaY } from './perf-input.ts';
import {
  isEditableFormTarget,
  usePcbWheelZoom,
  useViewportSizeObserver,
  type PcbCamera
} from './use-pcb-canvas-hooks.ts';
import { compute3dFitScale } from './viewer3d-tools.ts';

export { DEFAULT_3D_SETTINGS, DEFAULT_PHOTO_SETTINGS };
export type { PcbProbeOverlay, PhotoBoardColor, PhotoSurfaceFinish, PhotoViewSettings, View3DLayerFlags, View3DSettings };

const viewBtnStyle: CSSProperties = {
  padding: '4px 10px',
  borderRadius: 7,
  border: '1px solid rgba(255,255,255,.24)',
  background: 'rgba(15,23,42,.72)',
  color: '#f8fafc',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer'
};

const BOARD_PALETTES: Record<PhotoBoardColor, { mask: string; trace: string; edge: string; dark: string; silk: string }> = {
  Blue: { mask: '#0051a5', trace: '#0768cc', edge: '#193b6b', dark: '#00326b', silk: '#ffffff' },
  Green: { mask: '#0d6b38', trace: '#158448', edge: '#1b4d2e', dark: '#063d1e', silk: '#ffffff' },
  Red: { mask: '#a81919', trace: '#cc2929', edge: '#691515', dark: '#5e0b0b', silk: '#ffffff' },
  Black: { mask: '#1c1f24', trace: '#2c313a', edge: '#2a2e35', dark: '#0d0f12', silk: '#f3f4f6' },
  White: { mask: '#eceef2', trace: '#d6dae2', edge: '#bfc5d0', dark: '#c7ccd6', silk: '#1f2329' },
  Purple: { mask: '#4c1d7a', trace: '#6629a3', edge: '#2d1149', dark: '#270c40', silk: '#ffffff' },
  Yellow: { mask: '#c99714', trace: '#e0ab1f', edge: '#87630a', dark: '#785807', silk: '#1f2329' }
};

interface PhotoBoardSvgProps {
  side: 'Top' | 'Bottom';
  boardColor: PhotoBoardColor;
  surfaceFinish: PhotoSurfaceFinish;
  showSilk: boolean;
  showCopper?: boolean;
  showMask?: boolean;
  showPaste?: boolean;
  show3dBodies?: boolean;
  is3dShade?: boolean;
  scene?: PcbLiveScene;
}

function renderComponent3DBody(comp: GamepadComponentSpec): ReactElement {
  const hw = comp.widthMm / 2;
  const hh = comp.heightMm / 2;
  switch (comp.kind) {
    case 'led':
      return (
        <g>
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.85} fill="#ef4444" stroke="#fca5a5" strokeWidth={0.25} opacity={0.92} />
          <circle cx={-hw * 0.22} cy={-hh * 0.22} r={Math.min(hw, hh) * 0.28} fill="#ffffff" opacity={0.65} />
        </g>
      );
    case 'resistor':
      return (
        <g>
          <rect x={-hw * 0.68} y={-hh * 0.72} width={comp.widthMm * 0.68} height={comp.heightMm * 0.72} rx={0.2} fill="#18181b" stroke="#3f3f46" strokeWidth={0.14} />
        </g>
      );
    case 'capacitor':
      return comp.footprint.includes('Radial') ? (
        <g>
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.88} fill="#27272a" stroke="#a1a1aa" strokeWidth={0.28} />
          <path d={`M ${hw * 0.45} ${-hh * 0.65} A ${hw * 0.8} ${hh * 0.8} 0 0 1 ${hw * 0.45} ${hh * 0.65} Z`} fill="#d4d4d8" />
        </g>
      ) : (
        <rect x={-hw * 0.68} y={-hh * 0.72} width={comp.widthMm * 0.68} height={comp.heightMm * 0.72} rx={0.2} fill="#92400e" stroke="#b45309" strokeWidth={0.14} />
      );
    case 'button':
    case 'switch':
      return (
        <g>
          <rect x={-hw * 0.86} y={-hh * 0.86} width={comp.widthMm * 0.86} height={comp.heightMm * 0.86} rx={0.45} fill="#d4d4d8" stroke="#52525b" strokeWidth={0.22} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.44} fill="#18181b" />
        </g>
      );
    case 'joystick':
      return (
        <g>
          <rect x={-hw * 0.82} y={-hh * 0.82} width={comp.widthMm * 0.82} height={comp.heightMm * 0.82} rx={0.6} fill="#334155" stroke="#64748b" strokeWidth={0.25} />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.56} fill="#1e293b" stroke="#94a3b8" strokeWidth={0.28} />
        </g>
      );
    case 'header':
      if (comp.footprint.includes('OLED')) {
        return (
          <g>
            <rect x={-hw * 0.94} y={-hh * 0.94} width={comp.widthMm * 0.94} height={comp.heightMm * 0.94} rx={0.7} fill="#0f172a" stroke="#1e3a8a" strokeWidth={0.3} />
            <rect x={-hw * 0.82} y={-hh * 0.58} width={comp.widthMm * 0.82} height={comp.heightMm * 0.62} rx={0.35} fill="#020617" stroke="#38bdf8" strokeWidth={0.2} />
          </g>
        );
      }
      if (comp.footprint.includes('SR04')) {
        return (
          <g>
            <rect x={-hw * 0.94} y={-hh * 0.9} width={comp.widthMm * 0.94} height={comp.heightMm * 0.9} rx={0.8} fill="#1d4ed8" stroke="#60a5fa" strokeWidth={0.28} />
            <circle cx={-hw * 0.48} cy={0} r={Math.min(7.5, hh * 0.72)} fill="#cbd5e1" stroke="#475569" strokeWidth={0.4} />
            <circle cx={hw * 0.48} cy={0} r={Math.min(7.5, hh * 0.72)} fill="#cbd5e1" stroke="#475569" strokeWidth={0.4} />
          </g>
        );
      }
      return <rect x={-hw * 0.86} y={-hh * 0.78} width={comp.widthMm * 0.86} height={comp.heightMm * 0.78} rx={0.3} fill="#1e293b" stroke="#475569" strokeWidth={0.2} />;
    default:
      return (
        <g>
          <rect
            x={-hw * 0.88}
            y={-hh * 0.88}
            width={comp.widthMm * 0.88}
            height={comp.heightMm * 0.88}
            rx={0.55}
            fill={comp.widthMm > 24 ? '#0f3f5c' : '#18181b'}
            stroke={comp.widthMm > 24 ? '#38bdf8' : '#3f3f46'}
            strokeWidth={0.28}
          />
          {comp.widthMm > 12 && (
            <rect x={-hw * 0.36} y={-hh * 0.36} width={comp.widthMm * 0.36} height={comp.heightMm * 0.36} rx={0.35} fill="#18181b" stroke="#52525b" strokeWidth={0.22} />
          )}
        </g>
      );
  }
}

/** Dynamic fabricated PCB SVG for both Front (Top) and Back (Bottom) sides of the active circuit. */
export function PcbPhotoBoardSvg({
  side,
  boardColor,
  surfaceFinish,
  showSilk,
  showCopper = true,
  showMask = true,
  showPaste = true,
  show3dBodies = false,
  is3dShade = false,
  scene
}: PhotoBoardSvgProps) {
  const pal = BOARD_PALETTES[boardColor];
  const padMain = surfaceFinish === 'Gold' ? '#dfa823' : '#cfd6de';
  const padHi = surfaceFinish === 'Gold' ? '#f2c64b' : '#eef2f6';
  const padStroke = surfaceFinish === 'Gold' ? '#9e7210' : '#7b8794';
  const drill = '#12151a';
  const maskFill = showMask ? (is3dShade ? pal.dark : pal.mask) : '#a49368';
  const traceColor = showMask ? pal.trace : '#c87d32';
  const silk = pal.silk;

  const outline = scene?.outline ?? buildPcbOutline('rect', 100, 65);
  const components = scene?.components ?? GAMEPAD_COMPONENTS;
  const tracks = scene?.tracks ?? GAMEPAD_TRACES.map((t) => ({ id: t.id, layer: t.layer, net: t.net, widthMm: t.widthMm, points: t.points }));
  const vias = scene?.vias ?? GAMEPAD_VIAS;
  const pads = useMemo(
    () => scene?.pads ?? components.flatMap((c) => computeComponentPadsMm(c, c.id)),
    [scene?.pads, components]
  );

  const targetLayer = side === 'Top' ? 'TopLayer' : 'BottomLayer';

  return (
    <g transform={side === 'Bottom' ? `translate(${outline.widthMm}, 0) scale(-1, 1)` : undefined}>
      {/* Substrate & Solder Mask */}
      <path d={outline.pathMm} fill={maskFill} stroke={pal.edge} strokeWidth={0.6} />

      {/* Board Mounting Holes */}
      {outline.mountingHoles.map((mh, idx) => (
        <g key={`photo_mh_${idx}`}>
          {showCopper && <circle cx={mh.xMm} cy={mh.yMm} r={mh.padMm / 2} fill={padMain} stroke={padStroke} strokeWidth={0.18} />}
          <circle cx={mh.xMm} cy={mh.yMm} r={mh.drillMm / 2} fill={drill} />
        </g>
      ))}

      {/* Masked Copper Tracks */}
      {showCopper && tracks.filter((t) => t.layer === targetLayer).map((tr) => {
        const d = tr.points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`).join(' ');
        return (
          <path
            key={tr.id}
            d={d}
            fill="none"
            stroke={traceColor}
            strokeWidth={tr.widthMm}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}

      {/* Plated Through-Hole Vias */}
      {showCopper && vias.map((v) => (
        <g key={v.id}>
          <circle cx={v.xMm} cy={v.yMm} r={v.outerMm / 2} fill={padMain} stroke={padStroke} strokeWidth={0.1} />
          <circle cx={v.xMm} cy={v.yMm} r={v.drillMm / 2} fill={drill} />
        </g>
      ))}

      {/* Metallic Component Pads (THT appear on both sides; SMD appear on their layer side) */}
      {showCopper && pads.filter((p) => p.drillMm > 0 || p.layer === targetLayer).map((pad) => (
        <g key={`photo_pad_${pad.ref}_${pad.pin}`}>
          {pad.drillMm > 0 ? (
            <>
              <circle cx={pad.xMm} cy={pad.yMm} r={Math.max(0.75, pad.wMm * 0.56)} fill={showPaste ? padHi : padMain} stroke={padStroke} strokeWidth={0.14} />
              <circle cx={pad.xMm} cy={pad.yMm} r={pad.drillMm * 0.45} fill={drill} />
            </>
          ) : (
            <rect
              x={pad.xMm - pad.wMm / 2}
              y={pad.yMm - pad.hMm / 2}
              width={pad.wMm}
              height={pad.hMm}
              rx={0.18}
              fill={showPaste ? padHi : padMain}
              stroke={padStroke}
              strokeWidth={0.1}
            />
          )}
        </g>
      ))}

      {/* Silkscreen Outlines, Designators & Optional Shaded 3D Component Bodies */}
      {components.filter((comp) => (side === 'Top' ? comp.layer !== 'BottomLayer' : comp.layer === 'BottomLayer')).map((comp) => {
        const hw = comp.widthMm / 2;
        const hh = comp.heightMm / 2;
        return (
          <g key={`photo_comp_${comp.id}`} transform={`translate(${comp.xMm}, ${comp.yMm}) rotate(${comp.rotationDeg})`}>
            {showSilk && (
              <>
                <rect x={-hw} y={-hh} width={comp.widthMm} height={comp.heightMm} rx={0.45} fill="none" stroke={silk} strokeWidth={0.28} />
                <circle cx={-hw + Math.min(1.3, comp.widthMm * 0.2)} cy={-hh + Math.min(1.3, comp.heightMm * 0.2)} r={0.35} fill={silk} />
                {comp.prefixVisible && (
                  <text
                    x={0}
                    y={-hh - 0.85}
                    fontSize={Math.max(1.35, Math.min(2.3, comp.widthMm * 0.2))}
                    fill={silk}
                    fontWeight={700}
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    {comp.prefix}
                  </text>
                )}
              </>
            )}
            {show3dBodies && renderComponent3DBody(comp)}
          </g>
        );
      })}
    </g>
  );
}

function PcbMiniMap({
  camera,
  viewport,
  boardW,
  boardH
}: {
  camera: PcbCamera;
  viewport: { w: number; h: number };
  boardW: number;
  boardH: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<CanvasSurfaceController | null>(null);
  const [backend, setBackend] = useState<CanvasBackend>('canvas2d');
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new CanvasSurfaceController({
      canvas: canvas as unknown as CanvasLike,
      scratchCanvas: () => (typeof document !== 'undefined' ? document.createElement('canvas') : null),
      onBackend: (next) => setBackend(next),
      onLost: () => setContextLost(true),
      onRestored: () => setContextLost(false)
    });
    controllerRef.current = controller;
    setBackend(controller.currentBackend);
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const controller = controllerRef.current;
    if (!canvas || !controller || contextLost) return;
    const ctx = controller.currentContext;
    if (!ctx) return;
    const activeBackend = controller.currentBackend;
    const dpr = typeof window !== 'undefined' ? Math.max(1, Math.min(2, window.devicePixelRatio || 1)) : 1;
    const cssW = 148;
    const cssH = 96;
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    const safeW = Math.max(10, boardW);
    const safeH = Math.max(10, boardH);
    const margin = 6;
    const scale = Math.min((cssW - margin * 2) / safeW, (cssH - margin * 2) / safeH);
    const toPx = (wx: number, wy: number): [number, number] => [margin + (wx + safeW / 2) * scale, margin + (wy + safeH / 2) * scale];
    const [bx, by] = toPx(-safeW / 2, -safeH / 2);
    const bw = safeW * scale;
    const bh = safeH * scale;
    const [vx, vy] = toPx(camera.x, camera.y);
    const vw = Math.max(2, (viewport.w / Math.max(0.05, camera.k)) * scale);
    const vh = Math.max(2, (viewport.h / Math.max(0.05, camera.k)) * scale);

    if (activeBackend === 'canvas2d') {
      const c2d = ctx as CanvasRenderingContext2D;
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      c2d.clearRect(0, 0, cssW, cssH);
      c2d.fillStyle = 'rgba(2,6,23,.82)';
      c2d.fillRect(0, 0, cssW, cssH);
      c2d.fillStyle = 'rgba(37,99,235,.55)';
      c2d.fillRect(bx, by, bw, bh);
      c2d.strokeStyle = '#f8fafc';
      c2d.lineWidth = 1;
      c2d.strokeRect(vx + 0.5, vy + 0.5, vw, vh);
      return;
    }

    const gl = ctx as WebGLRenderingContext;
    const flipY = (y: number, h: number) => Math.round(pxH - (y + h) * dpr);
    gl.viewport(0, 0, pxW, pxH);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0.008, 0.024, 0.09, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.round(bx * dpr), flipY(by, bh), Math.max(1, Math.round(bw * dpr)), Math.max(1, Math.round(bh * dpr)));
    gl.clearColor(0.145, 0.388, 0.922, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0.973, 0.98, 0.988, 1);
    const t = Math.max(1, Math.round(dpr));
    const vxp = Math.round(vx * dpr);
    const vyp = flipY(vy, vh);
    const vwp = Math.max(2, Math.round(vw * dpr));
    const vhp = Math.max(2, Math.round(vh * dpr));
    gl.scissor(vxp, vyp, vwp, t);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.scissor(vxp, vyp + vhp - t, vwp, t);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.scissor(vxp, vyp, t, vhp);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.scissor(vxp + vwp - t, vyp, t, vhp);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
  }, [camera, viewport, backend, contextLost, boardW, boardH]);

  return (
    <div style={{ position: 'absolute', left: 10, bottom: 10, display: 'grid', gap: 4, zIndex: 30 }}>
      <canvas
        ref={canvasRef}
        data-testid="pcb-minimap"
        data-backend={backend}
        role="img"
        aria-label="Board minimap"
        style={{ borderRadius: 8, border: '1px solid rgba(255,255,255,.18)', display: 'block' }}
      />
      {contextLost && (
        <span role="status" style={{ fontSize: 10, color: '#f8fafc', background: 'rgba(2,6,23,.8)', padding: '2px 6px', borderRadius: 4 }}>
          GPU context lost – restoring…
        </span>
      )}
    </div>
  );
}

export interface PcbPhotoViewCanvasProps {
  settings: PhotoViewSettings;
  camera: PcbCamera;
  onCameraChange: (next: PcbCamera) => void;
  onViewportSize?: (size: { w: number; h: number }) => void;
  onCursorMm?: (pt: { x: number; y: number } | null) => void;
  probe?: PcbProbeOverlay | null;
  scene?: PcbLiveScene;
}

export function PcbPhotoViewCanvas({
  settings,
  camera,
  onCameraChange,
  onViewportSize,
  onCursorMm,
  probe,
  scene
}: PcbPhotoViewCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [vp, setVp] = useState({ w: 960, h: 640 });
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const camRef = useRef<PcbCamera>(camera);
  camRef.current = camera;
  const onCamRef = useRef(onCameraChange);
  onCamRef.current = onCameraChange;
  const onCursorRef = useRef(onCursorMm);
  onCursorRef.current = onCursorMm;
  const panRafRef = useRef(0);
  const panPendingRef = useRef<{ cam: PcbCamera | null; cursor: { x: number; y: number } | null }>({ cam: null, cursor: null });

  const boardW = scene?.outline.widthMm ?? 100;
  const boardH = scene?.outline.heightMm ?? 65;

  const flushPan = () => {
    panRafRef.current = 0;
    const pending = panPendingRef.current;
    if (pending.cam) {
      const nextCam = pending.cam;
      pending.cam = null;
      onCamRef.current(nextCam);
    }
    if (pending.cursor) {
      const nextCursor = pending.cursor;
      pending.cursor = null;
      onCursorRef.current?.(nextCursor);
    }
  };

  useEffect(() => () => {
    if (panRafRef.current) window.cancelAnimationFrame(panRafRef.current);
  }, []);

  useViewportSizeObserver(wrapRef, (next) => {
    setVp(next);
    onViewportSize?.(next);
  }, 40);

  usePcbWheelZoom(wrapRef, camRef, onCamRef);

  const vbX = camera.x;
  const vbY = camera.y;
  const vbW = vp.w / Math.max(0.05, camera.k);
  const vbH = vp.h / Math.max(0.05, camera.k);

  const gridPaths = useMemo(
    () => buildPcbGridPaths(vbX, vbY, vbW, vbH, camera.k, settings.gridSizeMm, 5, 0.75),
    [vbX, vbY, vbW, vbH, camera.k, settings.gridSizeMm]
  );

  const exportViewPng = () => {
    const svg = svgRef.current;
    if (!svg || typeof window === 'undefined') return;
    const plan = planViewportExport(camera, vp, {
      dpr: window.devicePixelRatio || 1,
      zoomLimits: { minK: PCB_MIN_ZOOM, maxK: PCB_MAX_ZOOM }
    });
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('viewBox', `${plan.viewBox.x} ${plan.viewBox.y} ${plan.viewBox.w} ${plan.viewBox.h}`);
    clone.setAttribute('width', String(plan.backing.width));
    clone.setAttribute('height', String(plan.backing.height));
    const markup = new XMLSerializer().serializeToString(clone);
    const svgUrl = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(svgUrl);
      const canvas = document.createElement('canvas');
      canvas.width = plan.backing.width;
      canvas.height = plan.backing.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'pcb-photo-view.png';
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };
    img.onerror = () => URL.revokeObjectURL(svgUrl);
    img.src = svgUrl;
  };

  return (
    <div
      ref={wrapRef}
      data-testid="pcb-photo-view"
      data-zoom={camera.k}
      onContextMenu={(e: { preventDefault: () => void }) => e.preventDefault()}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: settings.background,
        overflow: 'hidden',
        userSelect: 'none',
        touchAction: 'none',
        cursor: panRef.current ? 'grabbing' : 'grab'
      }}
      onPointerDown={(e: { clientX: number; clientY: number }) => {
        panRef.current = { startX: e.clientX, startY: e.clientY, origX: camera.x, origY: camera.y };
      }}
      onPointerMove={(e: { clientX: number; clientY: number }) => {
        const rect = wrapRef.current?.getBoundingClientRect();
        const safeK = Math.max(0.05, camera.k);
        const pending = panPendingRef.current;
        if (rect && onCursorRef.current) {
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          pending.cursor = { x: camera.x + sx / safeK, y: -(camera.y + sy / safeK) };
        }
        const p = panRef.current;
        if (p) {
          pending.cam = {
            ...camera,
            x: p.origX - (e.clientX - p.startX) / safeK,
            y: p.origY - (e.clientY - p.startY) / safeK
          };
        }
        if ((pending.cam || pending.cursor) && !panRafRef.current) {
          panRafRef.current = window.requestAnimationFrame(flushPan);
        }
      }}
      onPointerUp={() => {
        panRef.current = null;
        if (panRafRef.current || panPendingRef.current.cam) flushPan();
      }}
      onPointerCancel={() => { panRef.current = null; }}
      onLostPointerCapture={() => { panRef.current = null; }}
      onPointerLeave={() => {
        panRef.current = null;
        if (panRafRef.current) {
          window.cancelAnimationFrame(panRafRef.current);
          panRafRef.current = 0;
        }
        panPendingRef.current.cam = null;
        panPendingRef.current.cursor = null;
        onCursorRef.current?.(null);
      }}
    >
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        width="100%"
        height="100%"
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        preserveAspectRatio="none"
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <rect x={vbX} y={vbY} width={vbW} height={vbH} fill={settings.background} />
        {settings.gridVisible && (
          <g pointerEvents="none" shapeRendering="crispEdges">
            {gridPaths.minorPath && (
              <path d={gridPaths.minorPath} fill="none" stroke="#ffffff" strokeWidth={0.85} vectorEffect="non-scaling-stroke" opacity={gridPaths.minorAlpha} />
            )}
            {gridPaths.majorPath && (
              <path d={gridPaths.majorPath} fill="none" stroke="#ffffff" strokeWidth={1.0} vectorEffect="non-scaling-stroke" opacity={gridPaths.majorAlpha} />
            )}
          </g>
        )}
        <line x1={0} y1={vbY} x2={0} y2={vbY + vbH} stroke="#64748b" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.6} />
        <line x1={vbX} y1={0} x2={vbX + vbW} y2={0} stroke="#64748b" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.6} />

        <g transform={`translate(${-boardW / 2}, ${-boardH / 2})`} pointerEvents="none">
          <PcbPhotoBoardSvg
            side={settings.boardSide}
            boardColor={settings.boardColor}
            surfaceFinish={settings.surfaceFinish}
            showSilk={settings.silkScreen}
            {...(scene !== undefined ? { scene } : {})}
          />
        </g>

        {probe?.point && (
          <g data-probe-marker="drc" pointerEvents="none">
            <circle cx={probe.point.x - boardW / 2} cy={probe.point.y - boardH / 2} r={2.4} fill="none" stroke="#f97316" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            <circle cx={probe.point.x - boardW / 2} cy={probe.point.y - boardH / 2} r={0.5} fill="#f97316" />
          </g>
        )}
      </svg>
      <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 6 }}>
        <button type="button" aria-label="Export view as PNG" title="Export PNG" onClick={exportViewPng} style={viewBtnStyle}>PNG</button>
        <button
          type="button"
          aria-label="Zoom to fit board"
          title="Zoom to fit"
          onClick={() => onCamRef.current(zoomToFit({ minX: -boardW / 2, minY: -boardH / 2, maxX: boardW / 2, maxY: boardH / 2 }, vp.w, vp.h, 28))}
          style={viewBtnStyle}
        >
          Fit
        </button>
        <button type="button" aria-label="Reset view to 100%" title="Reset view" onClick={() => onCamRef.current(resetCamera())} style={viewBtnStyle}>100%</button>
      </div>
      <PcbMiniMap camera={camera} viewport={vp} boardW={boardW} boardH={boardH} />
    </div>
  );
}

export interface Pcb3DViewCanvasProps {
  settings: View3DSettings;
  zoomSignal?: number;
  zoomDeltaSignal?: { seq: number; factor: number; reset?: boolean };
  modelAssets?: readonly Custom3dModelAsset[];
  probe?: PcbProbeOverlay | null;
  scene?: PcbLiveScene;
}

const NO_MODEL_ASSETS: readonly Custom3dModelAsset[] = [];

export function Pcb3DViewCanvas({ settings, zoomDeltaSignal, modelAssets, probe, scene }: Pcb3DViewCanvasProps) {
  const modelQuarantine = useMemo(() => quarantine3dModelAssets(modelAssets ?? NO_MODEL_ASSETS), [modelAssets]);
  const [rotX, setRotX] = useState(26);
  const [rotY, setRotY] = useState(-16);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1.0);
  const [smoothReset, setSmoothReset] = useState(false);
  const scaleRef = useRef(1.0);
  scaleRef.current = scale;
  const dragRef = useRef<{ mode: 'orbit' | 'pan'; startX: number; startY: number; rx: number; ry: number; px: number; py: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const resetTimerRef = useRef(0);
  const spaceHeldRef = useRef(false);

  const outline = scene?.outline ?? buildPcbOutline('rect', 100, 65);
  const mmW = Math.max(20, outline.widthMm);
  const mmH = Math.max(20, outline.heightMm);

  useEffect(() => () => {
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
  }, []);

  useEffect(() => {
    const handle3dKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.type === 'keydown' && !isEditableFormTarget(e.target)) spaceHeldRef.current = true;
      else if (e.type === 'keyup') spaceHeldRef.current = false;
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
      dragRef.current = null;
    };
    window.addEventListener('keydown', handle3dKey);
    window.addEventListener('keyup', handle3dKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', handle3dKey);
      window.removeEventListener('keyup', handle3dKey);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!zoomDeltaSignal || zoomDeltaSignal.seq === 0) return;
    if (zoomDeltaSignal.reset) {
      setSmoothReset(true);
      setPan({ x: 0, y: 0 });
      setScale(1.0);
      scaleRef.current = 1.0;
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => setSmoothReset(false), 260);
      return;
    }
    setSmoothReset(false);
    const next = Math.max(PCB_3D_MIN_SCALE, Math.min(PCB_3D_MAX_SCALE, Number((scaleRef.current * zoomDeltaSignal.factor).toFixed(4))));
    scaleRef.current = next;
    setScale(next);
  }, [zoomDeltaSignal]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let rafId = 0;
    let pendingScale: number | null = null;
    const flushScale = () => {
      rafId = 0;
      if (pendingScale != null) {
        const next = pendingScale;
        pendingScale = null;
        setScale(next);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setSmoothReset(false);
      const cur = pendingScale ?? scaleRef.current;
      const factor = computeWheelZoomFactor(normalizeWheelDeltaY(e), e.ctrlKey);
      const next = Math.max(PCB_3D_MIN_SCALE, Math.min(PCB_3D_MAX_SCALE, Number((cur * factor).toFixed(4))));
      scaleRef.current = next;
      pendingScale = next;
      if (!rafId) rafId = window.requestAnimationFrame(flushScale);
    };
    const preventNative = (ev: Event) => { ev.preventDefault(); };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventNative, { passive: false });
    el.addEventListener('gesturechange', preventNative, { passive: false });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventNative);
      el.removeEventListener('gesturechange', preventNative);
    };
  }, []);

  const boardW = 580;
  const boardH = Math.max(220, Math.round(boardW * (mmH / mmW)));
  const thicknessPx = Math.max(2, Math.min(24, settings.boardThicknessMm * 4.2));
  const layerGapPx = Math.max(0, Math.min(36, settings.layerDistanceMm * 6));
  const sliceCount = 8;
  const pal = BOARD_PALETTES[settings.boardColor];
  const L = settings.layers;

  const toggleFlipFrontBack = () => {
    setSmoothReset(true);
    const normY = ((rotY % 360) + 360) % 360;
    const showingBack = normY > 90 && normY < 270;
    setRotX(showingBack ? 26 : 18);
    setRotY(showingBack ? -16 : 168);
    setPan({ x: 0, y: 0 });
    scaleRef.current = 1.0;
    setScale(1.0);
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setSmoothReset(false), 260);
  };

  const fit3dView = () => {
    const rect = wrapRef.current?.getBoundingClientRect();
    const next = compute3dFitScale(rect?.width ?? 960, rect?.height ?? 640, boardW, boardH, 0.08, PCB_3D_MIN_SCALE, PCB_3D_MAX_SCALE);
    setSmoothReset(true);
    setPan({ x: 0, y: 0 });
    scaleRef.current = next;
    setScale(next);
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setSmoothReset(false), 260);
  };

  return (
    <div
      ref={wrapRef}
      data-testid="pcb-3d-view"
      data-zoom={scale}
      data-model-assets={modelQuarantine.accepted.map((a) => a.name).join(',')}
      onContextMenu={(e: { preventDefault: () => void }) => e.preventDefault()}
      onPointerDown={(e: { button: number; shiftKey: boolean; clientX: number; clientY: number }) => {
        setSmoothReset(false);
        const mode = e.button === 2 || e.button === 1 || e.shiftKey || spaceHeldRef.current ? 'pan' : 'orbit';
        dragRef.current = { mode, startX: e.clientX, startY: e.clientY, rx: rotX, ry: rotY, px: pan.x, py: pan.y };
      }}
      onPointerMove={(e: { clientX: number; clientY: number }) => {
        const d = dragRef.current;
        if (!d) return;
        const dx = e.clientX - d.startX;
        const dy = e.clientY - d.startY;
        if (d.mode === 'pan') setPan({ x: d.px + dx, y: d.py + dy });
        else {
          setRotY(d.ry + dx * 0.55);
          setRotX(Math.max(-85, Math.min(85, d.rx - dy * 0.45)));
        }
      }}
      onPointerUp={() => { dragRef.current = null; }}
      onPointerCancel={() => { dragRef.current = null; }}
      onLostPointerCapture={() => { dragRef.current = null; }}
      onPointerLeave={() => { dragRef.current = null; }}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: settings.background,
        overflow: 'hidden',
        userSelect: 'none',
        touchAction: 'none',
        display: 'grid',
        placeItems: 'center',
        cursor: 'grab',
        perspective: 1400
      }}
    >
      <div
        style={{
          position: 'relative',
          width: boardW,
          height: boardH,
          transformStyle: 'preserve-3d',
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0px) scale(${scale}) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          transition: smoothReset ? 'transform 0.24s ease-out' : 'none',
          willChange: 'transform',
          pointerEvents: 'none'
        }}
      >
        {L.substrate1 && Array.from({ length: sliceCount }).map((_, i) => {
          const t = (i / (sliceCount - 1) - 0.5) * thicknessPx;
          return (
            <svg
              key={`slice_${i}`}
              viewBox={`0 0 ${mmW} ${mmH}`}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: `translateZ(${t}px)` }}
            >
              <path d={outline.pathMm} fill={i === 0 || i === sliceCount - 1 ? pal.edge : '#8c8660'} />
            </svg>
          );
        })}

        <svg
          viewBox={`0 0 ${mmW} ${mmH}`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: `translateZ(${thicknessPx / 2 + 0.6 + layerGapPx}px)`,
            backfaceVisibility: 'hidden'
          }}
        >
          <PcbPhotoBoardSvg
            side="Top"
            boardColor={settings.boardColor}
            surfaceFinish={settings.surfaceFinish}
            showSilk={L.topSilk}
            showCopper={L.topLayer}
            showMask={L.topSolderMask}
            showPaste={L.topPasteMask}
            show3dBodies={L.model3d}
            is3dShade={true}
            {...(scene !== undefined ? { scene } : {})}
          />
          {probe?.point && (
            <g data-probe-marker="drc" pointerEvents="none" transform={`translate(${probe.point.x}, ${probe.point.y})`}>
              <circle r={5} fill="none" stroke="#f97316" strokeWidth={0.8} strokeDasharray="1.5 1" />
              <circle r={1} fill="#f97316" />
            </g>
          )}
        </svg>

        <svg
          viewBox={`0 0 ${mmW} ${mmH}`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: `translateZ(${-thicknessPx / 2 - 0.6 - layerGapPx}px) rotateY(180deg)`,
            backfaceVisibility: 'hidden'
          }}
        >
          <PcbPhotoBoardSvg
            side="Bottom"
            boardColor={settings.boardColor}
            surfaceFinish={settings.surfaceFinish}
            showSilk={L.bottomSilk}
            showCopper={L.bottomLayer}
            showMask={L.bottomSolderMask}
            showPaste={L.bottomPasteMask}
            show3dBodies={L.model3d}
            is3dShade={true}
            {...(scene !== undefined ? { scene } : {})}
          />
        </svg>
      </div>

      {modelQuarantine.quarantined.length > 0 && (
        <div
          data-testid="pcb-3d-model-quarantine"
          role="status"
          style={{
            position: 'absolute', top: 12, left: 12, right: 12, maxHeight: 96, overflow: 'hidden',
            padding: '8px 10px', borderRadius: 6, background: 'rgba(127,29,29,.85)', color: '#fee2e2',
            font: '11px/1.4 ui-monospace, monospace', pointerEvents: 'none'
          }}
        >
          {modelQuarantine.quarantined.map((q) => (
            <div key={q.name}>{q.name} quarantined: {q.errors[0]}</div>
          ))}
        </div>
      )}

      <div style={{ position: 'absolute', right: 12, bottom: 12, display: 'flex', gap: 6 }}>
        <button type="button" aria-label="Flip Front / Back 3D Side" title="Flip Front / Back" onClick={toggleFlipFrontBack} style={viewBtnStyle}>Flip Side</button>
        <button type="button" aria-label="Fit 3D board" title="Fit 3D board" onClick={fit3dView} style={viewBtnStyle}>Fit</button>
        <button
          type="button"
          aria-label="Reset 3D camera"
          title="Reset 3D camera"
          onClick={() => { setSmoothReset(true); setRotX(26); setRotY(-16); setPan({ x: 0, y: 0 }); scaleRef.current = 1; setScale(1); }}
          style={viewBtnStyle}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

const secHdrStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '6px 12px',
  background: 'var(--surface-2)',
  borderTop: '1px solid var(--stroke)',
  borderBottom: '1px solid var(--stroke)',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--text-2)'
};

const propRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '108px minmax(0, 1fr)',
  alignItems: 'center',
  gap: 8,
  padding: '6px 12px',
  fontSize: 12,
  borderBottom: '1px solid var(--stroke)'
};

const propInputStyle: CSSProperties = {
  width: '100%',
  height: 26,
  padding: '0 8px',
  borderRadius: 6,
  border: '1px solid var(--stroke-strong)',
  background: 'var(--surface-1)',
  color: 'var(--text-1)',
  fontSize: 12
};

const PHOTO_BOARD_COLORS = ['Green', 'Blue', 'Red', 'Black', 'White', 'Purple', 'Yellow'] as const;

function BoardColorAndFinishRows({
  prefixLabel,
  boardColor,
  surfaceFinish,
  onPickColor,
  onPickFinish
}: {
  prefixLabel: string;
  boardColor: PhotoBoardColor;
  surfaceFinish: PhotoSurfaceFinish;
  onPickColor: (col: PhotoBoardColor) => void;
  onPickFinish: (fin: PhotoSurfaceFinish) => void;
}) {
  return (
    <>
      <div style={propRowStyle}>
        <span>Board Color</span>
        <select aria-label={`${prefixLabel} Board Color`} value={boardColor} onChange={(e: { target: { value: string } }) => onPickColor(e.target.value as PhotoBoardColor)} style={propInputStyle}>
          {PHOTO_BOARD_COLORS.map((col) => (
            <option key={col} value={col}>{col}</option>
          ))}
        </select>
      </div>
      <div style={propRowStyle}>
        <span>Finish</span>
        <select aria-label={`${prefixLabel} Surface Finish`} value={surfaceFinish} onChange={(e: { target: { value: string } }) => onPickFinish(e.target.value as PhotoSurfaceFinish)} style={propInputStyle}>
          <option value="Gold">ENIG Gold</option>
          <option value="Silver">HASL Silver</option>
        </select>
      </div>
    </>
  );
}

export const PcbPhotoInspector = memo(function PcbPhotoInspector({
  settings,
  onChange,
  cursorMm,
  width = 266
}: {
  settings: PhotoViewSettings;
  onChange: (next: PhotoViewSettings) => void;
  cursorMm: { x: number; y: number } | null;
  width?: number;
}) {
  return (
    <aside
      aria-label="Photo View Properties"
      data-testid="pcb-right-sidebar"
      className="sw-inspector-aside"
      style={{ width }}
    >
      <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--stroke)', fontSize: 12, fontWeight: 600 }}>
        2D Fabrication Preview
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={secHdrStyle}><span>Display</span></div>
        <div style={propRowStyle}>
          <span>Board Side</span>
          <select aria-label="Board Side" value={settings.boardSide} onChange={(e: { target: { value: string } }) => onChange({ ...settings, boardSide: e.target.value as 'Top' | 'Bottom' })} style={propInputStyle}>
            <option value="Top">Top</option>
            <option value="Bottom">Bottom</option>
          </select>
        </div>
        <BoardColorAndFinishRows
          prefixLabel="Photo"
          boardColor={settings.boardColor}
          surfaceFinish={settings.surfaceFinish}
          onPickColor={(boardColor) => onChange({ ...settings, boardColor })}
          onPickFinish={(surfaceFinish) => onChange({ ...settings, surfaceFinish })}
        />
        <div style={propRowStyle}>
          <span>Silk Screen</span>
          <select aria-label="Silk Screen" value={settings.silkScreen ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => onChange({ ...settings, silkScreen: e.target.value === 'Yes' })} style={propInputStyle}>
            <option value="Yes">Visible</option>
            <option value="No">Hidden</option>
          </select>
        </div>
        <div style={secHdrStyle}><span>Grid</span></div>
        <div style={propRowStyle}>
          <span>Visible</span>
          <select aria-label="Photo Grid Visible" value={settings.gridVisible ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => onChange({ ...settings, gridVisible: e.target.value === 'Yes' })} style={propInputStyle}>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--stroke)', background: 'var(--surface-1)', padding: '8px 12px', fontSize: 11.5, fontFamily: 'var(--mono)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Cursor</span>
          <span>{cursorMm ? `${cursorMm.x.toFixed(2)}, ${cursorMm.y.toFixed(2)} ${settings.units}` : `0.00, 0.00 ${settings.units}`}</span>
        </div>
      </div>
    </aside>
  );
});

export const Pcb3DInspector = memo(function Pcb3DInspector({
  settings,
  onChange,
  width = 266
}: {
  settings: View3DSettings;
  onChange: (next: View3DSettings) => void;
  width?: number;
}) {
  const layerRows: Array<[keyof View3DLayerFlags, string]> = [
    ['model3d', '3D Component Bodies'],
    ['topSilk', 'Top Silkscreen'],
    ['topSolderMask', 'Top Solder Mask'],
    ['topLayer', 'Top Copper'],
    ['substrate1', 'FR-4 Substrate'],
    ['bottomLayer', 'Bottom Copper'],
    ['bottomSolderMask', 'Bottom Solder Mask'],
    ['bottomSilk', 'Bottom Silkscreen']
  ];

  return (
    <aside
      aria-label="3D View Properties"
      data-testid="pcb-right-sidebar"
      className="sw-inspector-aside"
      style={{ width }}
    >
      <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--stroke)', fontSize: 12, fontWeight: 600 }}>
        3D Assembly Viewport
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={secHdrStyle}><span>Stackup &amp; Finish</span></div>
        <BoardColorAndFinishRows
          prefixLabel="3D"
          boardColor={settings.boardColor}
          surfaceFinish={settings.surfaceFinish}
          onPickColor={(boardColor) => onChange({ ...settings, boardColor })}
          onPickFinish={(surfaceFinish) => onChange({ ...settings, surfaceFinish })}
        />
        <div style={propRowStyle}>
          <span>Thickness (mm)</span>
          <input
            type="number"
            step="0.2"
            min="0.4"
            max="5"
            aria-label="Board Thickness"
            value={settings.boardThicknessMm}
            onChange={(e: { target: { value: string } }) => {
              const v = Number.parseFloat(e.target.value);
              if (Number.isFinite(v) && v >= 0.4 && v <= 5) onChange({ ...settings, boardThicknessMm: v });
            }}
            style={propInputStyle}
          />
        </div>
        <div style={propRowStyle}>
          <span>Explode Layers</span>
          <input
            type="range"
            min="0"
            max="8"
            step="0.5"
            aria-label="Layer Distance"
            value={settings.layerDistanceMm}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, layerDistanceMm: Number.parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div style={secHdrStyle}><span>3D Layer Stack</span></div>
        {layerRows.map(([key, label]) => (
          <div key={key} style={propRowStyle}>
            <span>{label}</span>
            <select
              aria-label={label}
              value={settings.layers[key] ? 'Visible' : 'Hidden'}
              onChange={(e: { target: { value: string } }) => onChange({ ...settings, layers: { ...settings.layers, [key]: e.target.value === 'Visible' } })}
              style={propInputStyle}
            >
              <option value="Visible">Visible</option>
              <option value="Hidden">Hidden</option>
            </select>
          </div>
        ))}
      </div>
    </aside>
  );
});
