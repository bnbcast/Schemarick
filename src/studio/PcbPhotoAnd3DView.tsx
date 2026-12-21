/* Read-Only Photorealistic 2D Photo View & Interactive 360° 3D View for EasyEDA PCB Mode.
 * - Photo View: read-only fabricated PCB on #000000 CAD grid + synced rulers, pan/zoom only, zero editing.
 * - 3D View: read-only #808080 studio viewport with smooth 360° orbit (Front & Back sides), pan/zoom,
 *   real 3D FR-4 board thickness + Layer Distance explosion, bottom-left reset arrow, and EasyEDA Right Inspectors.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  GAMEPAD_BOARD_HEIGHT_MM,
  GAMEPAD_BOARD_WIDTH_MM,
  GAMEPAD_OUTLINE_PATH_MM,
  GAMEPAD_TRACES,
  GAMEPAD_VIAS
} from './pcb-gamepad-data.ts';
import type { PcbCamera } from './PcbGamepadCanvas.tsx';
import { planViewportExport, resetCamera, zoomToFit } from './camera.ts';
import {
  buildPcbGridPaths,
  computeWheelZoomFactor,
  PCB_3D_MAX_SCALE,
  PCB_3D_MIN_SCALE,
  PCB_MAX_ZOOM,
  PCB_MIN_ZOOM
} from './pcb-shortcuts.ts';
import { normalizeWheelDeltaY } from './perf-input.ts';
import { compute3dFitScale } from './viewer3d-tools.ts';
import { quarantine3dModelAssets, type Custom3dModelAsset } from './interop-archive.ts';
import { CanvasSurfaceController } from './display-shader-helpers.ts';
import type { CanvasBackend, CanvasLike } from './display-shader-helpers.ts';
import { DEFAULT_3D_SETTINGS, DEFAULT_PHOTO_SETTINGS } from './pcb-view-settings.ts';
import type {
  PcbProbeOverlay,
  PhotoBoardColor,
  PhotoSurfaceFinish,
  PhotoViewSettings,
  View3DLayerFlags,
  View3DSettings
} from './pcb-view-settings.ts';

/* 0732: the settings model lives in pcb-view-settings.ts so panels can import
 * it without pulling in this heavy viewer; keep the old import path working. */
export { DEFAULT_3D_SETTINGS, DEFAULT_PHOTO_SETTINGS };
export type { PcbProbeOverlay, PhotoBoardColor, PhotoSurfaceFinish, PhotoViewSettings, View3DLayerFlags, View3DSettings };

const viewBtnStyle: CSSProperties = {
  padding: '3px 9px',
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,.28)',
  background: 'rgba(15,23,42,.55)',
  color: '#f8fafc',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer',
  backdropFilter: 'none'
};

const BOARD_PALETTES: Record<PhotoBoardColor, { mask: string; trace: string; edge: string; dark: string; silk: string }> = {  Blue: { mask: '#0051a5', trace: '#003e84', edge: '#193b6b', dark: '#00326b', silk: '#ffffff' },
  Green: { mask: '#0d6b38', trace: '#09522a', edge: '#1b4d2e', dark: '#063d1e', silk: '#ffffff' },
  Red: { mask: '#a81919', trace: '#851111', edge: '#691515', dark: '#5e0b0b', silk: '#ffffff' },
  Black: { mask: '#1c1f24', trace: '#121519', edge: '#2a2e35', dark: '#0d0f12', silk: '#f3f4f6' },
  White: { mask: '#eceef2', trace: '#d6dae2', edge: '#bfc5d0', dark: '#c7ccd6', silk: '#1f2329' },
  Purple: { mask: '#4c1d7a', trace: '#38135c', edge: '#2d1149', dark: '#270c40', silk: '#ffffff' },
  Yellow: { mask: '#c99714', trace: '#a87d0d', edge: '#87630a', dark: '#785807', silk: '#1f2329' }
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
}

/** Photorealistic fabricated PCB SVG for both Front (Top) and Back (Bottom) sides. */
export function PcbPhotoBoardSvg({
  side,
  boardColor,
  surfaceFinish,
  showSilk,
  showCopper = true,
  showMask = true,
  showPaste = true,
  show3dBodies = false,
  is3dShade = false
}: PhotoBoardSvgProps) {
  const pal = BOARD_PALETTES[boardColor];
  const padMain = surfaceFinish === 'Gold' ? '#dfa823' : '#cfd6de';
  const padHi = surfaceFinish === 'Gold' ? '#f2c64b' : '#eef2f6';
  const padStroke = surfaceFinish === 'Gold' ? '#9e7210' : '#7b8794';
  const drill = '#15181c';
  const maskFill = showMask ? (is3dShade ? pal.dark : pal.mask) : '#a49368';
  const traceColor = showMask ? pal.trace : '#c87d32';
  const silk = pal.silk;

  const p4Labels = ['GND', '3V3', 'TX', 'RX', 'PA13', 'PA14', 'GND', '3V3', 'SWDIO', 'SWCLK'];
  const oledLabels = ['GND', 'VCC', 'D0', 'D1', 'RES#', 'D/C#', 'CS#'];
  const m1TopLabels = ['3V3', 'CSN', 'MOSI', 'IRQ'];
  const m1BotLabels = ['GND', 'CE', 'SCK', 'MISO'];

  const renderTactSwitchFront = (cx: number, cy: number, label: string, labelPos: 'top' | 'left' | 'right') => (
    <g key={`sw_${label}`} transform={`translate(${cx}, ${cy})`}>
      {showSilk && (
        <>
          <rect x={-3.1} y={-2.8} width={6.2} height={5.6} rx={0.4} fill="none" stroke={silk} strokeWidth={0.32} />
          <circle cx={0} cy={0} r={1.85} fill="none" stroke={silk} strokeWidth={0.28} />
          {labelPos === 'top' && (
            <text x={0} y={-3.9} fontSize={2.4} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif">{label}</text>
          )}
          {labelPos === 'left' && (
            <text x={-4.2} y={0.9} fontSize={2.35} fill={silk} fontWeight={700} textAnchor="end" fontFamily="sans-serif">{label}</text>
          )}
          {labelPos === 'right' && (
            <text x={4.2} y={0.9} fontSize={2.35} fill={silk} fontWeight={700} textAnchor="start" fontFamily="sans-serif">{label}</text>
          )}
        </>
      )}
      {showCopper && [[-3.3, -2.2], [3.3, -2.2], [-3.3, 2.2], [3.3, 2.2]].map(([px, py], i) => (
        <g key={i}>
          <circle cx={px} cy={py} r={0.82} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
          <circle cx={px} cy={py} r={0.42} fill={drill} />
        </g>
      ))}
    </g>
  );

  const renderJoystickFront = (cx: number, cy: number, refName: string) => (
    <g key={refName} transform={`translate(${cx}, ${cy})`}>
      {showSilk && (
        <>
          <circle cx={0} cy={0} r={12.4} fill="none" stroke={silk} strokeWidth={0.34} />
          <rect x={-7.8} y={-7.6} width={15.6} height={15.2} rx={0.4} fill="none" stroke={silk} strokeWidth={0.34} />
          {/* Top VR2 header outline */}
          <rect x={-4.6} y={-10.6} width={9.2} height={3.0} fill="none" stroke={silk} strokeWidth={0.3} />
          <text x={-5.2} y={-9.2} fontSize={1.85} fill={silk} fontWeight={700} textAnchor="end" fontFamily="sans-serif">VR2</text>
          {/* Left VR1 header outline */}
          <rect x={-10.7} y={-4.6} width={3.0} height={9.2} fill="none" stroke={silk} strokeWidth={0.3} />
          <text x={-9.2} y={-5.3} fontSize={1.85} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif">VR1</text>
          {/* Right tactile box */}
          <rect x={7.8} y={-4.4} width={4.1} height={8.8} fill="none" stroke={silk} strokeWidth={0.3} />
          <text x={12.8} y={0.7} fontSize={1.9} fill={silk} fontWeight={700} fontFamily="sans-serif">{refName}</text>
        </>
      )}
      {showCopper && (
        <>
          {/* 4 large square mounting lugs */}
          {[[-6.5, -6.3], [6.5, -6.3], [-6.5, 6.3], [6.5, 6.3]].map(([px = 0, py = 0], i) => (
            <g key={`lug_${i}`}>
              <rect x={px - 1.5} y={py - 1.5} width={3.0} height={3.0} rx={0.25} fill={padMain} stroke={padStroke} strokeWidth={0.16} />
              <circle cx={px} cy={py} r={0.78} fill={drill} />
            </g>
          ))}
          {/* Top VR2 3 pins */}
          {[-2.5, 0, 2.5].map((px, i) => (
            <g key={`vr2_${i}`}>
              <circle cx={px} cy={-9.1} r={0.95} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
              <circle cx={px} cy={-9.1} r={0.48} fill={drill} />
            </g>
          ))}
          {/* Left VR1 3 pins */}
          {[-2.5, 0, 2.5].map((py, i) => (
            <g key={`vr1_${i}`}>
              <circle cx={-9.2} cy={py} r={0.95} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
              <circle cx={-9.2} cy={py} r={0.48} fill={drill} />
            </g>
          ))}
          {/* Right click switch 4 pins */}
          {[[7.8, -2.7], [11.6, -2.7], [7.8, 2.7], [11.6, 2.7]].map(([px, py], i) => (
            <g key={`swp_${i}`}>
              <circle cx={px} cy={py} r={0.8} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
              <circle cx={px} cy={py} r={0.42} fill={drill} />
            </g>
          ))}
        </>
      )}
    </g>
  );

  if (side === 'Bottom') {
    /* BOTTOM SIDE (Viewed from Back — mirrored horizontally around X=75) */
    const mx = (x: number) => GAMEPAD_BOARD_WIDTH_MM - x;
    return (
      <g>
        {/* Board substrate & mask silhouette */}
        <path
          d={GAMEPAD_OUTLINE_PATH_MM}
          fill={maskFill}
          stroke={pal.edge}
          strokeWidth={0.45}
        />

        {/* Subtle routed copper traces under bottom solder mask */}
        {showCopper && (
          <g opacity={showMask ? 0.72 : 0.9}>
            {GAMEPAD_TRACES.map((tr) => (
              <polyline
                key={`btr_${tr.id}`}
                points={tr.points.map(([x, y]) => `${mx(x)},${y}`).join(' ')}
                fill="none"
                stroke={traceColor}
                strokeWidth={Math.max(tr.widthMm * 1.45, 0.42)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
        )}

        {/* Large white top-left corner silkscreen patch around large mounting hole (matches EasyEDA back screenshot) */}
        {showSilk && (
          <g>
            <path
              d="M 27.5 1.8 C 36 1.1, 41.5 2.0, 42.5 9.2 C 42.8 14.5, 36.5 19.6, 27.5 19.8 C 21.8 19.9, 17.8 16.5, 19.0 11.2 C 20.6 5.8, 23.6 2.8, 27.5 1.8 Z"
              fill={silk}
            />
          </g>
        )}

        {/* Mounting holes (mirrored X) */}
        {[
          { x: mx(117.0), y: 9.2, outer: 4.5, drillR: 2.3, ring: false },
          { x: mx(122.4), y: 15.2, outer: 2.2, drillR: 1.05, ring: false },
          { x: mx(26.5), y: 15.2, outer: 2.6, drillR: 1.3, ring: true },
          { x: mx(19.0), y: 37.5, outer: 2.6, drillR: 1.3, ring: true },
          { x: mx(131.0), y: 37.5, outer: 2.6, drillR: 1.3, ring: true }
        ].map((h, i) => (
          <g key={`bmh_${i}`}>
            {h.ring && showCopper && <circle cx={h.x} cy={h.y} r={h.outer} fill={padMain} stroke={padStroke} strokeWidth={0.18} />}
            <circle cx={h.x} cy={h.y} r={h.drillR} fill={drill} />
          </g>
        ))}

        {/* Mirrored P4 Header (now on top-left next to white patch) */}
        <g transform={`translate(${mx(98.5)}, 9.4)`}>
          {showSilk && (
            <>
              <rect x={-10.8} y={-5.8} width={21.6} height={11.6} fill="none" stroke={silk} strokeWidth={0.35} />
              <line x1={-10.8} y1={-3.2} x2={10.8} y2={-3.2} stroke={silk} strokeWidth={0.3} />
            </>
          )}
          {[...p4Labels].reverse().map((lbl, i) => {
            const px = -9.6 + i * 2.13;
            return (
              <g key={`bp4_${i}`}>
                {showSilk && (
                  <>
                    <line x1={px + 1.06} y1={-3.2} x2={px + 1.06} y2={5.8} stroke={silk} strokeWidth={0.2} opacity={0.65} />
                    <text x={px} y={1.5} fontSize={1.75} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif" transform={`rotate(-90 ${px} 1.5)`}>
                      {lbl}
                    </text>
                  </>
                )}
                {showCopper && (
                  <>
                    <circle cx={px} cy={-4.5} r={0.82} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
                    <circle cx={px} cy={-4.5} r={0.42} fill={drill} />
                  </>
                )}
              </g>
            );
          })}
        </g>

        {/* Mirrored M1 2x4 RF Header */}
        <g transform={`translate(${mx(74.8)}, 7.2)`}>
          {showSilk && (
            <rect x={-5.4} y={-4.2} width={10.8} height={8.4} fill="none" stroke={silk} strokeWidth={0.3} />
          )}
          {[0, 1, 2, 3].map((col) =>
            [0, 1].map((row) => {
              const px = -3.8 + col * 2.54;
              const py = -0.3 + row * 2.54;
              return showCopper ? (
                <g key={`bm1_${col}_${row}`}>
                  <rect x={px - 0.85} y={py - 0.85} width={1.7} height={1.7} rx={0.2} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
                  <circle cx={px} cy={py} r={0.45} fill={drill} />
                </g>
              ) : null;
            })
          )}
          {/* White ring mount hole next to M1 */}
          {showSilk && <circle cx={-8.0} cy={1.8} r={2.0} fill={silk} />}
          <circle cx={-8.0} cy={1.8} r={0.95} fill={drill} />
        </g>

        {/* Mirrored SW1 + P1 on top-right with "OFF  ON" silkscreen */}
        <g transform={`translate(${mx(44.5)}, 7.8)`}>
          {showSilk && (
            <>
              <rect x={-5.0} y={-2.5} width={10.0} height={4.6} rx={0.4} fill="none" stroke={silk} strokeWidth={0.32} />
              <text x={-4.8} y={3.8} fontSize={1.8} fill={silk} fontWeight={700} fontFamily="sans-serif">OFF</text>
              <text x={4.8} y={3.8} fontSize={1.8} fill={silk} fontWeight={700} textAnchor="end" fontFamily="sans-serif">ON</text>
            </>
          )}
          {showCopper && [-3.6, -1.8, 0, 1.8, 3.6].map((px, i) => (
            <g key={`bsw1_${i}`}>
              <circle cx={px} cy={-0.2} r={0.72} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
              <circle cx={px} cy={-0.2} r={0.36} fill={drill} />
            </g>
          ))}
        </g>
        <g transform={`translate(${mx(34.2)}, 9.2)`}>
          {showSilk && <rect x={-3.9} y={-3.6} width={7.8} height={7.2} fill="none" stroke={silk} strokeWidth={0.32} />}
          {showCopper && [-1.2, 1.2].map((py, i) => (
            <g key={`bp1_${i}`}>
              <circle cx={-3.4} cy={py} r={0.75} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
              <circle cx={-3.4} cy={py} r={0.38} fill={drill} />
            </g>
          ))}
        </g>

        {/* Mirrored OLED Header + 4 White-Ring Mounting Holes */}
        <g transform={`translate(${mx(76.2)}, 18.8)`}>
          {showSilk && <rect x={-9.2} y={-3.4} width={18.4} height={6.8} fill="none" stroke={silk} strokeWidth={0.32} />}
          {[...oledLabels].reverse().map((lbl, i) => {
            const px = -7.6 + i * 2.53;
            return (
              <g key={`boled_${i}`}>
                {showSilk && (
                  <>
                    <line x1={px + 1.26} y1={-3.4} x2={px + 1.26} y2={3.4} stroke={silk} strokeWidth={0.18} opacity={0.65} />
                    <text x={px} y={1.2} fontSize={1.55} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif" transform={`rotate(-90 ${px} 1.2)`}>
                      {lbl}
                    </text>
                  </>
                )}
                {showCopper && (
                  <>
                    <circle cx={px} cy={-2.1} r={0.72} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
                    <circle cx={px} cy={-2.1} r={0.38} fill={drill} />
                  </>
                )}
              </g>
            );
          })}
          {/* 4 White OLED Stand-off Rings */}
          {[[-12.2, -1.6], [12.2, -1.6], [-12.2, 22.8], [12.2, 22.8]].map(([hx, hy], i) => (
            <g key={`boledh_${i}`}>
              {showSilk && <circle cx={hx} cy={hy} r={2.1} fill={silk} />}
              <circle cx={hx} cy={hy} r={1.05} fill={drill} />
            </g>
          ))}
        </g>

        {/* CENTER BOLD BACK SILKSCREEN: RF-2.4G / Telecontrol Board / V1.0 */}
        {showSilk && (
          <g textAnchor="middle" fontFamily="sans-serif" fill={silk} fontWeight={800}>
            <text x={73.5} y={29.5} fontSize={5.4} letterSpacing="0.25">RF-2.4G</text>
            <text x={73.5} y={36.2} fontSize={4.8} letterSpacing="0.12">Telecontrol Board</text>
            <text x={73.5} y={42.6} fontSize={5.0} letterSpacing="0.2">V1.0</text>
          </g>
        )}

        {/* Through-hole Joystick Lugs & Pins (Both Grips, Back Side) */}
        {showCopper && [mx(36.8), mx(113.2)].map((jx, ji) => (
          <g key={`bj_${ji}`} transform={`translate(${jx}, 28.5)`}>
            {[[-6.5, -6.3], [6.5, -6.3], [-6.5, 6.3], [6.5, 6.3]].map(([px = 0, py = 0], i) => (
              <g key={`blug_${i}`}>
                <rect x={px - 1.5} y={py - 1.5} width={3.0} height={3.0} rx={0.25} fill={padMain} stroke={padStroke} strokeWidth={0.16} />
                <circle cx={px} cy={py} r={0.78} fill={drill} />
              </g>
            ))}
            {[-2.5, 0, 2.5].map((px, i) => (
              <g key={`bvr2_${i}`}>
                <circle cx={px} cy={-9.1} r={0.92} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
                <circle cx={px} cy={-9.1} r={0.46} fill={drill} />
              </g>
            ))}
            {[-2.5, 0, 2.5].map((py, i) => (
              <g key={`bvr1_${i}`}>
                <circle cx={9.2} cy={py} r={0.92} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
                <circle cx={9.2} cy={py} r={0.46} fill={drill} />
              </g>
            ))}
            {[[-7.8, -2.7], [-11.6, -2.7], [-7.8, 2.7], [-11.6, 2.7]].map(([px, py], i) => (
              <g key={`bswp_${i}`}>
                <circle cx={px} cy={py} r={0.78} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
                <circle cx={px} cy={py} r={0.4} fill={drill} />
              </g>
            ))}
          </g>
        ))}

        {/* Through-hole Button Pads (Back Side) */}
        {showCopper && [
          [mx(26.5), 48.0], [mx(17.5), 55.8], [mx(35.5), 55.8], [mx(26.5), 63.6],
          [mx(60.0), 47.0], [mx(75.0), 47.0], [mx(90.0), 47.0],
          [mx(119.5), 50.2], [mx(133.0), 50.2], [mx(119.5), 60.8], [mx(133.0), 60.8]
        ].map(([bx, by], idx) => (
          <g key={`bbtn_${idx}`} transform={`translate(${bx}, ${by})`}>
            {[[-3.3, -2.2], [3.3, -2.2], [-3.3, 2.2], [3.3, 2.2]].map(([px, py], i) => (
              <g key={i}>
                <circle cx={px} cy={py} r={0.78} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
                <circle cx={px} cy={py} r={0.4} fill={drill} />
              </g>
            ))}
          </g>
        ))}

        {/* Gold ENIG Fighter Jet Silhouette (Back Bottom-Left Grip) */}
        {showCopper && (
          <g transform="translate(17.2, 68.5) rotate(-32) scale(0.95)" fill={padMain}>
            <path d="M 0 -9.5 L 1.4 -4.8 L 1.7 -1.5 L 8.2 2.4 L 8.2 4.3 L 2.2 2.8 L 1.9 5.5 L 4.5 7.4 L 4.5 8.8 L 1.2 7.8 L 0.5 9.2 L -0.5 9.2 L -1.2 7.8 L -4.5 8.8 L -4.5 7.4 L -1.9 5.5 L -2.2 2.8 L -8.2 4.3 L -8.2 2.4 L -1.7 -1.5 L -1.4 -4.8 Z" />
          </g>
        )}

        {/* Gold ENIG Cargo Ship + Ship's Helm / Anchor Wheel (Back Bottom-Right Grip) */}
        {showCopper && (
          <g transform="translate(131.5, 69.5)" fill={padMain}>
            {/* Cargo / Naval Vessel Silhouette */}
            <path d="M -13.5 1.5 L 13.8 1.5 L 15.2 -2.6 L 10.6 -2.6 L 9.8 -5.4 L 8.8 -5.4 L 8.8 -2.6 L 2.8 -2.6 L 2.2 -5.0 L -1.2 -5.0 L -1.8 -7.8 L -5.8 -7.8 L -6.4 -5.0 L -9.2 -5.0 L -10.8 -2.4 L -13.8 -2.4 Z" />
            <rect x={-4.8} y={-9.8} width={0.7} height={2.4} />
            <rect x={-3.0} y={-10.6} width={0.6} height={3.0} />
            <rect x={9.4} y={-7.8} width={0.55} height={3.2} />
            <rect x={-13.6} y={1.4} width={27.8} height={1.4} rx={0.4} />
            {/* Ship's Helm Wheel + Anchor below hull */}
            <g transform="translate(1.2, 6.8)">
              <circle cx={0} cy={0} r={2.4} fill="none" stroke={padMain} strokeWidth={0.55} />
              <circle cx={0} cy={0} r={0.65} fill={padMain} />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((ang) => (
                <line
                  key={ang}
                  x1={0}
                  y1={-3.4}
                  x2={0}
                  y2={3.4}
                  stroke={padMain}
                  strokeWidth={0.42}
                  transform={`rotate(${ang})`}
                />
              ))}
            </g>
          </g>
        )}
      </g>
    );
  }

  /* FRONT (TOP) SIDE — Photorealistic Blue/Gold/White Gamepad PCB */
  return (
    <g>
      {/* Board Silhouette */}
      <path
        d={GAMEPAD_OUTLINE_PATH_MM}
        fill={maskFill}
        stroke={pal.edge}
        strokeWidth={0.45}
      />

      {/* Subtle Copper Traces & Pour Reliefs Under Solder Mask */}
      {showCopper && (
        <g opacity={showMask ? 0.78 : 0.92}>
          {GAMEPAD_TRACES.map((tr) => (
            <polyline
              key={`ptr_${tr.id}`}
              points={tr.points.map(([x, y]) => `${x},${y}`).join(' ')}
              fill="none"
              stroke={traceColor}
              strokeWidth={Math.max(tr.widthMm * 1.45, 0.4)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {GAMEPAD_VIAS.map((v) => (
            <g key={`pvia_${v.id}`}>
              <circle cx={v.xMm} cy={v.yMm} r={v.outerMm * 0.55} fill={traceColor} />
              <circle cx={v.xMm} cy={v.yMm} r={v.drillMm * 0.45} fill={drill} />
            </g>
          ))}
        </g>
      )}

      {/* Mounting Holes (Top-Right Large Gold Ring + 4 Gold Rings) */}
      {[
        { x: 117.0, y: 9.2, outer: 4.8, drillR: 2.35 },
        { x: 122.4, y: 15.2, outer: 2.3, drillR: 1.05 },
        { x: 26.5, y: 15.2, outer: 2.6, drillR: 1.3 },
        { x: 19.0, y: 37.5, outer: 2.6, drillR: 1.3 },
        { x: 131.0, y: 37.5, outer: 2.6, drillR: 1.3 }
      ].map((h, i) => (
        <g key={`mh_${i}`}>
          {showCopper && <circle cx={h.x} cy={h.y} r={h.outer} fill={padMain} stroke={padStroke} strokeWidth={0.18} />}
          <circle cx={h.x} cy={h.y} r={h.drillR} fill={drill} />
        </g>
      ))}

      {/* Top Row: P1 Battery + SW1 Power Slide Switch + P2 Micro-USB + U1 LDO + C1/C2 + R7/R8 */}
      <g transform="translate(34.2, 9.2)">
        {showSilk && (
          <>
            <rect x={-3.9} y={-3.6} width={7.8} height={7.2} fill="none" stroke={silk} strokeWidth={0.32} />
            <line x1={-3.9} y1={-0.6} x2={2.5} y2={-0.6} stroke={silk} strokeWidth={0.28} />
            <text x={2.6} y={-4.3} fontSize={1.75} fill={silk} fontWeight={700} fontFamily="sans-serif">P1</text>
          </>
        )}
        {showCopper && [-1.2, 1.2].map((py, i) => (
          <g key={i}>
            <circle cx={3.4} cy={py} r={0.82} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
            <circle cx={3.4} cy={py} r={0.4} fill={drill} />
          </g>
        ))}
      </g>

      <g transform="translate(44.5, 7.8)">
        {showSilk && (
          <>
            <rect x={-5.0} y={-2.3} width={10.0} height={4.4} rx={0.4} fill="none" stroke={silk} strokeWidth={0.32} />
            <text x={-4.8} y={-3.1} fontSize={1.75} fill={silk} fontWeight={700} fontFamily="sans-serif">SW1</text>
          </>
        )}
        {showCopper && [-3.6, -1.8, 0, 1.8, 3.6].map((px, i) => (
          <g key={i}>
            <circle cx={px} cy={-0.1} r={0.75} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
            <circle cx={px} cy={-0.1} r={0.38} fill={drill} />
          </g>
        ))}
        {/* R7 & R8 below SW1 */}
        {[-2.2, 1.6].map((rx, idx) => (
          <g key={`r78_${idx}`} transform={`translate(${rx}, 4.5)`}>
            {showCopper && (
              <>
                <rect x={-1.35} y={-0.7} width={0.95} height={1.4} fill={padMain} />
                <rect x={0.4} y={-0.7} width={0.95} height={1.4} fill={padMain} />
              </>
            )}
            {showSilk && (
              <>
                <rect x={-1.5} y={-0.9} width={3.0} height={1.8} fill="none" stroke={silk} strokeWidth={0.22} />
                <text x={0} y={2.5} fontSize={1.45} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif">{idx === 0 ? 'R7' : 'R8'}</text>
              </>
            )}
          </g>
        ))}
      </g>

      {/* P2 USB Connector */}
      <g transform="translate(55.8, 10.6)">
        {showCopper && (
          <>
            <rect x={-5.2} y={-3.2} width={1.8} height={2.4} fill={padMain} />
            <rect x={3.4} y={-3.2} width={1.8} height={2.4} fill={padMain} />
            <rect x={-5.2} y={1.6} width={2.1} height={2.2} fill={padMain} />
            <rect x={3.1} y={1.6} width={2.1} height={2.2} fill={padMain} />
            {[-1.6, -0.8, 0, 0.8, 1.6].map((px, i) => (
              <rect key={i} x={px - 0.25} y={2.1} width={0.5} height={2.4} fill={padMain} />
            ))}
            {/* 4x4 thermal vias */}
            {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => (
              <circle key={`tv_${r}_${c}`} cx={-1.4 + c * 0.9} cy={-2.2 + r * 0.9} r={0.22} fill={drill} />
            )))}
          </>
        )}
        {showSilk && (
          <>
            <rect x={-3.4} y={-3.6} width={6.8} height={6.6} fill="none" stroke={silk} strokeWidth={0.26} />
            <text x={4.4} y={-3.2} fontSize={1.65} fill={silk} fontWeight={700} fontFamily="sans-serif">P2</text>
          </>
        )}
      </g>

      {/* C1, C2 & U1 SOT-23-5 */}
      <g transform="translate(65.0, 9.6)">
        {showCopper && (
          <>
            <rect x={-3.2} y={-2.4} width={1.1} height={0.8} fill={padMain} />
            <rect x={-3.2} y={-0.6} width={1.1} height={0.8} fill={padMain} />
            <rect x={-3.2} y={1.6} width={1.1} height={0.8} fill={padMain} />
            <rect x={-3.2} y={3.4} width={1.1} height={0.8} fill={padMain} />
            <rect x={0.2} y={-1.8} width={0.8} height={1.2} fill={padMain} />
            <rect x={1.5} y={-1.8} width={0.8} height={1.2} fill={padMain} />
            <rect x={-0.1} y={1.0} width={0.7} height={1.2} fill={padMain} />
            <rect x={0.9} y={1.0} width={0.7} height={1.2} fill={padMain} />
            <rect x={1.9} y={1.0} width={0.7} height={1.2} fill={padMain} />
          </>
        )}
        {showSilk && (
          <>
            <text x={-4.1} y={-0.8} fontSize={1.4} fill={silk} fontWeight={700} textAnchor="middle" transform="rotate(-90 -4.1 -0.8)">C1</text>
            <text x={-4.1} y={3.1} fontSize={1.4} fill={silk} fontWeight={700} textAnchor="middle" transform="rotate(-90 -4.1 3.1)">C2</text>
            <text x={1.2} y={-2.6} fontSize={1.5} fill={silk} fontWeight={700} textAnchor="middle">U1</text>
          </>
        )}
      </g>

      {/* M1 2x4 RF Header + White Mount Hole */}
      <g transform="translate(74.8, 7.2)">
        {showSilk && (
          <>
            <rect x={-5.4} y={-4.2} width={10.8} height={8.4} fill="none" stroke={silk} strokeWidth={0.32} />
            <line x1={-5.4} y1={-1.4} x2={5.4} y2={-1.4} stroke={silk} strokeWidth={0.22} />
            {m1TopLabels.map((l, i) => (
              <text key={l} x={-3.8 + i * 2.54} y={-2.9} fontSize={0.95} fill={silk} fontWeight={700} textAnchor="middle">{l}</text>
            ))}
            {m1BotLabels.map((l, i) => (
              <text key={l} x={-3.8 + i * 2.54} y={-1.8} fontSize={0.95} fill={silk} fontWeight={700} textAnchor="middle">{l}</text>
            ))}
            <text x={6.4} y={-2.5} fontSize={1.6} fill={silk} fontWeight={700}>M1</text>
          </>
        )}
        {showCopper && [0, 1, 2, 3].map((col) =>
          [0, 1].map((row) => {
            const px = -3.8 + col * 2.54;
            const py = -0.1 + row * 2.54;
            return (
              <g key={`m1p_${col}_${row}`}>
                <rect x={px - 0.85} y={py - 0.85} width={1.7} height={1.7} rx={0.2} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
                <circle cx={px} cy={py} r={0.45} fill={drill} />
              </g>
            );
          })
        )}
        {/* White mount hole between M1 and P4 */}
        {showSilk && <circle cx={8.0} cy={1.8} r={2.0} fill={silk} />}
        <circle cx={8.0} cy={1.8} r={0.95} fill={drill} />
      </g>

      {/* P4 1x10 Pin Header Table */}
      <g transform="translate(98.5, 9.4)">
        {showSilk && (
          <>
            <rect x={-10.8} y={-5.8} width={21.6} height={11.6} fill="none" stroke={silk} strokeWidth={0.38} />
            <line x1={-10.8} y1={-3.2} x2={10.8} y2={-3.2} stroke={silk} strokeWidth={0.3} />
            <text x={-11.5} y={-4.2} fontSize={1.65} fill={silk} fontWeight={700} textAnchor="end">P4</text>
          </>
        )}
        {p4Labels.map((lbl, i) => {
          const px = -9.6 + i * 2.13;
          return (
            <g key={`fp4_${i}`}>
              {showSilk && (
                <>
                  <line x1={px + 1.06} y1={-3.2} x2={px + 1.06} y2={5.8} stroke={silk} strokeWidth={0.2} opacity={0.68} />
                  <text x={px} y={1.5} fontSize={1.78} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif" transform={`rotate(-90 ${px} 1.5)`}>
                    {lbl}
                  </text>
                </>
              )}
              {showCopper && (
                <>
                  <circle cx={px} cy={-4.5} r={0.82} fill={padMain} stroke={padStroke} strokeWidth={0.14} />
                  <circle cx={px} cy={-4.5} r={0.42} fill={drill} />
                </>
              )}
            </g>
          );
        })}
      </g>

      {/* Center OLED Frame (P3) + STM32 LQFP-48 (U2) + Surrounding Passives + Crystal (Y1) */}
      <g transform="translate(75.2, 28.5)">
        {showSilk && (
          <>
            <rect x={-14.6} y={-13.2} width={29.2} height={27.2} rx={0.9} fill="none" stroke={silk} strokeWidth={0.38} />
            <text x={9.8} y={-11.0} fontSize={1.6} fill={silk} fontWeight={700} transform="rotate(90 9.8 -11.0)">P3</text>
          </>
        )}
        {/* 4 White Stand-off Holes */}
        {[[-12.2, -10.8], [12.2, -10.8], [-12.2, 11.4], [12.2, 11.4]].map(([hx, hy], i) => (
          <g key={`oledh_${i}`}>
            {showSilk && <circle cx={hx} cy={hy} r={2.1} fill={silk} />}
            <circle cx={hx} cy={hy} r={1.05} fill={drill} />
          </g>
        ))}

        {/* OLED 7-pin Header */}
        <g transform="translate(0, -9.2)">
          {showSilk && <rect x={-9.2} y={-3.5} width={18.4} height={7.0} fill="none" stroke={silk} strokeWidth={0.32} />}
          {oledLabels.map((lbl, i) => {
            const px = -7.6 + i * 2.53;
            return (
              <g key={`foled_${lbl}`}>
                {showSilk && (
                  <>
                    <line x1={px + 1.26} y1={-3.5} x2={px + 1.26} y2={3.5} stroke={silk} strokeWidth={0.18} opacity={0.68} />
                    <text x={px} y={1.1} fontSize={1.6} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif" transform={`rotate(90 ${px} 1.1)`}>
                      {lbl}
                    </text>
                  </>
                )}
                {showCopper && (
                  <>
                    <circle cx={px} cy={-2.1} r={0.75} fill={padMain} stroke={padStroke} strokeWidth={0.12} />
                    <circle cx={px} cy={-2.1} r={0.38} fill={drill} />
                  </>
                )}
              </g>
            );
          })}
        </g>

        {/* U2 STM32 LQFP-48 Pads & Body */}
        <g transform="translate(-5.8, 2.2)">
          {show3dBodies && (
            <rect x={-3.4} y={-3.4} width={6.8} height={6.8} rx={0.4} fill="#1f2329" stroke="#374151" strokeWidth={0.25} />
          )}
          {showSilk && (
            <>
              <rect x={-3.5} y={-3.5} width={7.0} height={7.0} fill="none" stroke={silk} strokeWidth={0.28} />
              <circle cx={-2.5} cy={-2.5} r={0.42} fill={silk} />
              <text x={0} y={6.5} fontSize={1.6} fill={silk} fontWeight={700} textAnchor="middle">U2</text>
            </>
          )}
          {showCopper && Array.from({ length: 12 }).map((_, i) => {
            const p = -2.75 + i * 0.5;
            return (
              <g key={`qfp_${i}`}>
                <rect x={p - 0.14} y={-4.8} width={0.28} height={1.2} fill={showPaste ? padHi : padMain} />
                <rect x={p - 0.14} y={3.6} width={0.28} height={1.2} fill={showPaste ? padHi : padMain} />
                <rect x={-4.8} y={p - 0.14} width={1.2} height={0.28} fill={showPaste ? padHi : padMain} />
                <rect x={3.6} y={p - 0.14} width={1.2} height={0.28} fill={showPaste ? padHi : padMain} />
              </g>
            );
          })}
        </g>

        {/* R4, R5, R6, C5, C8, C4, C3, C9, Y1, C6, C7, LED1, R1 */}
        {showCopper && (
          <g>
            {/* Right column passives */}
            {[-3.4, -1.6, 0.2, 2.0, 3.8].map((py, i) => (
              <g key={`rc_${i}`} transform={`translate(2.6, ${py})`}>
                <rect x={-1.3} y={-0.55} width={0.95} height={1.1} fill={padMain} />
                <rect x={0.35} y={-0.55} width={0.95} height={1.1} fill={padMain} />
              </g>
            ))}
            {/* Large Y1 Crystal gold pads */}
            <rect x={7.6} y={-4.2} width={2.2} height={4.4} fill={padMain} />
            <rect x={7.6} y={3.2} width={2.2} height={4.4} fill={padMain} />
            {/* C7 & C6 beside Y1 */}
            <rect x={11.4} y={-3.6} width={1.4} height={0.9} fill={padMain} />
            <rect x={11.4} y={-1.8} width={1.4} height={0.9} fill={padMain} />
            <rect x={11.4} y={3.8} width={1.4} height={0.9} fill={padMain} />
            <rect x={11.4} y={5.6} width={1.4} height={0.9} fill={padMain} />
            {/* C4 & C3 left of U2 */}
            <rect x={-10.8} y={-4.0} width={1.0} height={0.8} fill={padMain} />
            <rect x={-10.8} y={-2.2} width={1.0} height={0.8} fill={padMain} />
            <rect x={-11.8} y={5.0} width={0.85} height={1.1} fill={padMain} />
            <rect x={-10.1} y={5.0} width={0.85} height={1.1} fill={padMain} />
            {/* LED1 + R1 along bottom of OLED frame */}
            {[-0.8, 1.0, 3.0, 4.8].map((px, i) => (
              <rect key={`lr1_${i}`} x={px} y={10.2} width={1.1} height={1.4} fill={padMain} />
            ))}
          </g>
        )}
        {showSilk && (
          <g fontSize={1.45} fill={silk} fontWeight={700} fontFamily="sans-serif">
            <text x={-9.2} y={-3.2}>C4</text>
            <text x={-12.0} y={7.6}>C3</text>
            <text x={-0.8} y={-3.0}>R5</text>
            <text x={4.4} y={-0.6}>C8</text>
            <text x={4.4} y={0.9}>R6</text>
            <text x={4.4} y={2.4}>C5</text>
            <text x={4.4} y={4.3}>R4</text>
            <text x={11.5} y={1.8}>Y1</text>
            <text x={-5.4} y={11.4}>LED1</text>
            <text x={6.5} y={11.4}>R1</text>
          </g>
        )}
      </g>

      {/* Left & Right Joysticks (U3 & U4) */}
      {renderJoystickFront(36.8, 28.5, 'U3')}
      {renderJoystickFront(113.2, 28.5, 'U4')}

      {/* D-Pad Buttons (UP, LEFT, RIGHT, DOWN) */}
      {renderTactSwitchFront(26.5, 48.0, 'UP', 'top')}
      {renderTactSwitchFront(17.5, 55.8, 'LEFT', 'top')}
      {renderTactSwitchFront(35.5, 55.8, 'RIGHT', 'top')}
      {renderTactSwitchFront(26.5, 63.6, 'DOWN', 'top')}

      {/* Center Function Buttons (WKUP, RESET, KEY_1) + LED2/R2 + LED3/R3 */}
      {renderTactSwitchFront(60.0, 47.0, 'WKUP', 'left')}
      {renderTactSwitchFront(75.0, 47.0, 'RESET', 'top')}
      {renderTactSwitchFront(90.0, 47.0, 'KEY_1', 'right')}

      {/* R2/LED2 & R3/LED3 between center buttons */}
      {showCopper && [67.2, 82.6].map((cx, i) => (
        <g key={`midled_${i}`} transform={`translate(${cx}, 46.2)`}>
          <rect x={-1.2} y={-1.8} width={0.9} height={1.0} fill={padMain} />
          <rect x={0.4} y={-1.8} width={0.9} height={1.0} fill={padMain} />
          <rect x={-1.2} y={0.4} width={0.9} height={1.0} fill={padMain} />
          <rect x={0.4} y={0.4} width={0.9} height={1.0} fill={padMain} />
        </g>
      ))}
      {showSilk && (
        <g fontSize={1.4} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="sans-serif">
          <text x={67.2} y={49.6}>LED2</text>
          <text x={82.6} y={49.6}>LED3</text>
        </g>
      )}

      {/* Action Buttons (A+, B+, A, B) */}
      {renderTactSwitchFront(119.5, 50.2, 'A+', 'top')}
      {renderTactSwitchFront(133.0, 50.2, 'B+', 'top')}
      {renderTactSwitchFront(119.5, 60.8, 'A', 'top')}
      {renderTactSwitchFront(133.0, 60.8, 'B', 'top')}

      {/* Gold ENIG "技小新 jixin.pro" Badges (Left & Right) */}
      {showCopper && [
        { x: 26.5, y: 55.8 },
        { x: 126.2, y: 55.5 }
      ].map((b, i) => (
        <g key={`badge_${i}`} transform={`translate(${b.x}, ${b.y})`}>
          <rect x={-4.2} y={-2.2} width={8.4} height={4.4} rx={0.4} fill={padMain} />
          <text x={0} y={-0.1} fontSize={2.0} fill={maskFill} fontWeight={800} textAnchor="middle" fontFamily="sans-serif">技小新</text>
          <text x={0} y={1.65} fontSize={1.3} fill={maskFill} fontWeight={700} textAnchor="middle" fontFamily="monospace">jixin.pro</text>
        </g>
      ))}

      {/* Gold ENIG Wireless Gamepad Icon (Front Bottom-Left Grip) */}
      {showCopper && (
        <g transform="translate(16.5, 73.5)">
          {/* Wi-Fi arcs above gamepad */}
          <path d="M -4.2 -7.6 A 5.8 5.8 0 0 1 4.2 -7.6" fill="none" stroke={padMain} strokeWidth={0.95} strokeLinecap="round" />
          <path d="M -2.6 -5.8 A 3.6 3.6 0 0 1 2.6 -5.8" fill="none" stroke={padMain} strokeWidth={0.95} strokeLinecap="round" />
          <circle cx={0} cy={-4.1} r={0.85} fill={padMain} />
          {/* Gamepad body */}
          <path
            d="M -5.8 -3.0 L 5.8 -3.0 C 7.8 -3.0, 9.0 -1.2, 9.6 1.5 L 10.6 5.4 C 11.0 7.2, 9.4 8.5, 7.6 7.8 C 6.2 7.2, 5.4 5.2, 4.2 3.8 L -4.2 3.8 C -5.4 5.2, -6.2 7.2, -7.6 7.8 C -9.4 8.5, -11.0 7.2, -10.6 5.4 L -9.6 1.5 C -9.0 -1.2, -7.8 -3.0, -5.8 -3.0 Z"
            fill={padMain}
          />
          {/* Cutout D-Pad + Buttons */}
          <rect x={-6.8} y={-0.6} width={3.6} height={1.2} rx={0.25} fill={maskFill} />
          <rect x={-5.6} y={-1.8} width={1.2} height={3.6} rx={0.25} fill={maskFill} />
          <circle cx={5.0} cy={-1.4} r={0.75} fill={maskFill} />
          <circle cx={5.0} cy={1.4} r={0.75} fill={maskFill} />
          <circle cx={3.6} cy={0} r={0.75} fill={maskFill} />
          <circle cx={6.4} cy={0} r={0.75} fill={maskFill} />
        </g>
      )}

      {/* Gold ENIG Racing Go-Kart "#1" Icon (Front Bottom-Right Grip) */}
      {showCopper && (
        <g transform="translate(133.5, 73.5)">
          {/* Driver Helmet */}
          <circle cx={0} cy={-6.4} r={2.6} fill="none" stroke={padMain} strokeWidth={1.0} />
          <path d="M -2.2 -6.4 C -1.2 -7.6, 1.2 -7.6, 2.2 -6.4" fill="none" stroke={padMain} strokeWidth={0.8} />
          {/* Shoulders & Steering */}
          <path d="M -4.2 -2.0 C -4.2 -4.0, 4.2 -4.0, 4.2 -2.0 L 5.2 2.4 L -5.2 2.4 Z" fill="none" stroke={padMain} strokeWidth={1.0} />
          {/* Nose Cone + "#1" */}
          <rect x={-2.5} y={-2.2} width={5.0} height={5.2} rx={0.7} fill={padMain} />
          <text x={0} y={1.5} fontSize={3.6} fill={maskFill} fontWeight={900} textAnchor="middle" fontFamily="sans-serif">1</text>
          {/* Rear / Front Wheels & Bumper */}
          <rect x={-8.4} y={2.0} width={3.0} height={5.6} rx={0.6} fill={padMain} />
          <rect x={5.4} y={2.0} width={3.0} height={5.6} rx={0.6} fill={padMain} />
          <rect x={-5.4} y={3.4} width={10.8} height={2.4} rx={0.4} fill={padMain} />
          <rect x={-6.6} y={6.4} width={13.2} height={1.2} rx={0.4} fill={padMain} />
        </g>
      )}
    </g>
  );
}

/* ============================================================================
 * 1. READ-ONLY 2D PHOTO VIEW CANVAS
 * ========================================================================== */

/**
 * Board minimap: WebGL2 -> WebGL1 -> 2D Canvas fallback with context-loss
 * recovery. Renders the board outline plus the current camera viewport.
 */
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

    const margin = 6;
    const scale = Math.min((cssW - margin * 2) / boardW, (cssH - margin * 2) / boardH);
    const toPx = (wx: number, wy: number): [number, number] => [margin + (wx + boardW / 2) * scale, margin + (wy + boardH / 2) * scale];
    const [bx, by] = toPx(-boardW / 2, -boardH / 2);
    const bw = boardW * scale;
    const bh = boardH * scale;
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
  /** DRC cross-probe marker (board millimetres, origin top-left). */
  probe?: PcbProbeOverlay | null;
}

export function PcbPhotoViewCanvas({
  settings,
  camera,
  onCameraChange,
  onViewportSize,
  onCursorMm,
  probe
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

  // Coalesce pointer panning/cursor readouts into one render pass per frame.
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

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) {
        const next = { w: Math.round(r.width), h: Math.round(r.height) };
        setVp(next);
        if (onViewportSize) onViewportSize(next);
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onViewportSize]);

  // Single mounted wheel listener with rAF coalescing & ultra-deep/ultra-wide zoom bounds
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
        onCamRef.current(next);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cur = pendingCam || camRef.current;
      const safeK = Math.max(0.05, cur.k);
      const wx = cur.x + sx / safeK;
      const wy = cur.y + sy / safeK;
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

  const vbX = camera.x;
  const vbY = camera.y;
  const vbW = vp.w / Math.max(0.05, camera.k);
  const vbH = vp.h / Math.max(0.05, camera.k);

  const gridPaths = useMemo(
    () => buildPcbGridPaths(vbX, vbY, vbW, vbH, camera.k, settings.gridSizeMm, 5, 0.75),
    [vbX, vbY, vbW, vbH, camera.k, settings.gridSizeMm]
  );

  // High-DPI PNG export through an isolated camera plan: the live viewport camera is never touched.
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
            {gridPaths.subPath && (
              <path
                d={gridPaths.subPath}
                fill="none"
                stroke="#ffffff"
                strokeWidth={settings.gridStyle === 'Dot' ? 1.0 : 0.75}
                strokeDasharray={settings.gridStyle === 'Dot' ? '0.01 8' : undefined}
                strokeLinecap={settings.gridStyle === 'Dot' ? 'round' : undefined}
                vectorEffect="non-scaling-stroke"
                opacity={gridPaths.subAlpha}
              />
            )}
            {gridPaths.minorPath && (
              <path
                d={gridPaths.minorPath}
                fill="none"
                stroke="#ffffff"
                strokeWidth={settings.gridStyle === 'Dot' ? 1.2 : 0.85}
                strokeDasharray={settings.gridStyle === 'Dot' ? '0.01 10' : undefined}
                strokeLinecap={settings.gridStyle === 'Dot' ? 'round' : undefined}
                vectorEffect="non-scaling-stroke"
                opacity={gridPaths.minorAlpha}
              />
            )}
            {gridPaths.majorPath && (
              <path
                d={gridPaths.majorPath}
                fill="none"
                stroke="#ffffff"
                strokeWidth={settings.gridStyle === 'Dot' ? 1.5 : 1.0}
                strokeDasharray={settings.gridStyle === 'Dot' ? '0.01 12' : undefined}
                strokeLinecap={settings.gridStyle === 'Dot' ? 'round' : undefined}
                vectorEffect="non-scaling-stroke"
                opacity={gridPaths.majorAlpha}
              />
            )}
          </g>
        )}

        {/* Origin Axes */}
        <line x1={0} y1={vbY} x2={0} y2={vbY + vbH} stroke="#737373" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.75} />
        <line x1={vbX} y1={0} x2={vbX + vbW} y2={0} stroke="#737373" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.75} />

        {/* Centered Read-Only Fabricated PCB */}
        <g transform={`translate(${-GAMEPAD_BOARD_WIDTH_MM / 2}, ${-GAMEPAD_BOARD_HEIGHT_MM / 2})`} pointerEvents="none">
          <PcbPhotoBoardSvg
            side={settings.boardSide}
            boardColor={settings.boardColor}
            surfaceFinish={settings.surfaceFinish}
            showSilk={settings.silkScreen}
          />
        </g>

        {/* DRC cross-probe marker (board coordinates centered on the photo view) */}
        {probe?.point && (
          <g data-probe-marker="drc" pointerEvents="none">
            <circle
              cx={probe.point.x - GAMEPAD_BOARD_WIDTH_MM / 2}
              cy={probe.point.y - GAMEPAD_BOARD_HEIGHT_MM / 2}
              r={2.4}
              fill="none"
              stroke="#f97316"
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={probe.point.x - GAMEPAD_BOARD_WIDTH_MM / 2} cy={probe.point.y - GAMEPAD_BOARD_HEIGHT_MM / 2} r={0.5} fill="#f97316" />
            <text
              x={probe.point.x - GAMEPAD_BOARD_WIDTH_MM / 2 + 3.4}
              y={probe.point.y - GAMEPAD_BOARD_HEIGHT_MM / 2 - 2.6}
              fontSize={3}
              fill="#f97316"
              fontWeight={700}
              fontFamily="monospace"
            >
              {probe.refs.join(',') || 'DRC'}
            </text>
          </g>
        )}
      </svg>
      <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 6 }}>
        <button type="button" aria-label="Export view as PNG" title="Export PNG" onClick={exportViewPng} style={viewBtnStyle}>
          PNG
        </button>
        <button
          type="button"
          aria-label="Zoom to fit board"
          title="Zoom to fit"
          onClick={() =>
            onCamRef.current(
              zoomToFit(
                {
                  minX: -GAMEPAD_BOARD_WIDTH_MM / 2,
                  minY: -GAMEPAD_BOARD_HEIGHT_MM / 2,
                  maxX: GAMEPAD_BOARD_WIDTH_MM / 2,
                  maxY: GAMEPAD_BOARD_HEIGHT_MM / 2
                },
                vp.w,
                vp.h,
                28
              )
            )
          }
          style={viewBtnStyle}
        >
          Fit
        </button>
        <button type="button" aria-label="Reset view to 100%" title="Reset view" onClick={() => onCamRef.current(resetCamera())} style={viewBtnStyle}>
          100%
        </button>
      </div>
      <PcbMiniMap camera={camera} viewport={vp} boardW={GAMEPAD_BOARD_WIDTH_MM} boardH={GAMEPAD_BOARD_HEIGHT_MM} />
    </div>
  );
}

/* ============================================================================
 * 2. READ-ONLY INTERACTIVE 360° 3D STUDIO VIEWPORT
 * ========================================================================== */
export interface Pcb3DViewCanvasProps {
  settings: View3DSettings;
  zoomSignal?: number;
  zoomDeltaSignal?: { seq: number; factor: number; reset?: boolean };
  /** Custom STEP/OBJ/glTF models; malformed ones are quarantined, never rendered. */
  modelAssets?: readonly Custom3dModelAsset[];
  /** DRC cross-probe marker (board millimetres, origin top-left). */
  probe?: PcbProbeOverlay | null;
}

const NO_MODEL_ASSETS: readonly Custom3dModelAsset[] = [];

export function Pcb3DViewCanvas({ settings, zoomDeltaSignal, modelAssets, probe }: Pcb3DViewCanvasProps) {
  const modelQuarantine = useMemo(() => quarantine3dModelAssets(modelAssets ?? NO_MODEL_ASSETS), [modelAssets]);
  const [rotX, setRotX] = useState(24);
  const [rotY, setRotY] = useState(-14);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1.0);
  const [smoothReset, setSmoothReset] = useState(false);
  const scaleRef = useRef(1.0);
  scaleRef.current = scale;
  const dragRef = useRef<{ mode: 'orbit' | 'pan'; startX: number; startY: number; rx: number; ry: number; px: number; py: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const resetTimerRef = useRef(0);
  const spaceHeldRef = useRef(false);

  useEffect(() => () => {
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
  }, []);

  // Spacebar = temporary hand tool (space-drag pans instead of orbiting).
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el || !el.tagName) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code !== 'Space' && e.key !== ' ') || isTypingTarget(e.target)) return;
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

  const boardW = 630;
  const boardH = Math.round(boardW * (GAMEPAD_BOARD_HEIGHT_MM / GAMEPAD_BOARD_WIDTH_MM));
  const thicknessPx = Math.max(2, Math.min(24, settings.boardThicknessMm * 4.2));
  const layerGapPx = Math.max(0, Math.min(36, settings.layerDistanceMm * 6));
  const sliceCount = 8;
  const pal = BOARD_PALETTES[settings.boardColor];
  const L = settings.layers;

  const toggleResetOrFlip = () => {
    // Flip cleanly between Front 3D hero angle and Back 3D hero angle (matches EasyEDA bottom-left orbit button)
    setSmoothReset(true);
    const normY = ((rotY % 360) + 360) % 360;
    const showingBack = normY > 90 && normY < 270;
    if (showingBack) {
      setRotX(24);
      setRotY(-14);
    } else {
      setRotX(16);
      setRotY(172);
    }
    setPan({ x: 0, y: 0 });
    scaleRef.current = 1.0;
    setScale(1.0);
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setSmoothReset(false), 260);
  };

  const reset3dView = () => {
    setSmoothReset(true);
    setRotX(24);
    setRotY(-14);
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
        if (d.mode === 'pan') {
          setPan({ x: d.px + dx, y: d.py + dy });
        } else {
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
      {/* 3D Board Assembly Container */}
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
        {/* Extruded FR-4 Core Edge Slices */}
        {L.substrate1 && Array.from({ length: sliceCount }).map((_, i) => {
          const t = (i / (sliceCount - 1) - 0.5) * thicknessPx;
          return (
            <svg
              key={`slice_${i}`}
              viewBox={`0 0 ${GAMEPAD_BOARD_WIDTH_MM} ${GAMEPAD_BOARD_HEIGHT_MM}`}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                transform: `translateZ(${t}px)`
              }}
            >
              <path d={GAMEPAD_OUTLINE_PATH_MM} fill={i === 0 || i === sliceCount - 1 ? pal.edge : '#8c8660'} />
            </svg>
          );
        })}

        {/* FRONT (TOP) FACE */}
        <svg
          viewBox={`0 0 ${GAMEPAD_BOARD_WIDTH_MM} ${GAMEPAD_BOARD_HEIGHT_MM}`}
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
          />
          {probe?.point && (
            <g data-probe-marker="drc" pointerEvents="none" transform={`translate(${probe.point.x}, ${probe.point.y})`}>
              <circle r={5} fill="none" stroke="#f97316" strokeWidth={0.8} strokeDasharray="1.5 1" />
              <circle r={1} fill="#f97316" />
              {probe.refs.map((ref, index) => (
                <text key={ref} x={6} y={-6 - index * 3} fontSize={2.6} fill="#f97316" fontWeight={700} fontFamily="monospace">{ref}</text>
              ))}
            </g>
          )}
        </svg>

        {/* BACK (BOTTOM) FACE (rotated 180° around Y so it faces outward on the back!) */}
        <svg
          viewBox={`0 0 ${GAMEPAD_BOARD_WIDTH_MM} ${GAMEPAD_BOARD_HEIGHT_MM}`}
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
            show3dBodies={false}
            is3dShade={true}
          />
        </svg>
      </div>

      {/* Malformed custom 3D models are quarantined here; they never reach the viewport. */}
      {modelQuarantine.quarantined.length > 0 && (
        <div
          data-testid="pcb-3d-model-quarantine"
          role="status"
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            right: 12,
            maxHeight: 96,
            overflow: 'hidden',
            padding: '8px 10px',
            borderRadius: 6,
            background: 'rgba(127,29,29,.85)',
            color: '#fee2e2',
            font: '11px/1.4 ui-monospace, monospace',
            pointerEvents: 'none'
          }}
        >
          {modelQuarantine.quarantined.map((q) => (
            <div key={q.name}>{q.name} quarantined: {q.errors[0]}</div>
          ))}
        </div>
      )}

      {/* Bottom-Left EasyEDA 3D Reset / Flip Circular Arrow Button */}
      <button
        type="button"
        aria-label="Reset or Flip 3D Camera"
        title="Flip Front / Back & Reset 3D Camera (Drag to orbit 360°, Scroll to zoom)"
        onClick={(e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          toggleResetOrFlip();
        }}
        onPointerDown={(e: { stopPropagation: () => void }) => e.stopPropagation()}
        style={{
          position: 'absolute',
          left: 16,
          bottom: 16,
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: 'none',
          background: 'transparent',
          color: '#2e2e2e',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <svg width="34" height="34" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M 28.5 22.5 A 12.5 12.5 0 1 1 27.5 11.5" />
          <path d="M 27.5 5.5 V 12.2 H 20.8" />
        </svg>
      </button>

      {/* One-click Fit / Reset view controls */}
      <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 6 }}>
        <button type="button" aria-label="Zoom to fit 3D board" title="Zoom to fit" onClick={fit3dView} style={viewBtnStyle}>
          Fit
        </button>
        <button type="button" aria-label="Reset 3D view" title="Reset view" onClick={reset3dView} style={viewBtnStyle}>
          Reset
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. RIGHT INSPECTORS FOR PHOTO VIEW & 3D VIEW (Exact EasyEDA Styling)
 * ========================================================================== */
const secHdrStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '5px 10px',
  background: '#efefef',
  borderTop: '1px solid #dddddd',
  borderBottom: '1px solid #dddddd',
  color: '#262626',
  fontSize: 12.5,
  fontWeight: 500
};

const propRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '102px 1fr',
  alignItems: 'center',
  gap: 6,
  padding: '4px 10px',
  fontSize: 12,
  color: '#262626'
};

const propInputStyle: CSSProperties = {
  width: '100%',
  height: 24,
  padding: '0 6px',
  border: '1px solid #d0d0d0',
  borderRadius: 2,
  background: '#ffffff',
  color: '#1f2329',
  fontSize: 12,
  colorScheme: 'light'
};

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
      style={{
        width,
        flexShrink: 0,
        background: '#ffffff',
        color: '#1f2329',
        borderLeft: '1px solid #d0d0d0',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        userSelect: 'none',
        colorScheme: 'light'
      }}
    >
      <div style={{ padding: '7px 10px', background: '#e8e8e8', borderBottom: '1px solid #d4d4d4', fontSize: 12, display: 'flex', gap: 16 }}>
        <span>Selected Objects</span>
        <span style={{ fontWeight: 500 }}>0</span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Canvas Properties</span>
        </div>
        <div style={propRowStyle}>
          <span>Background</span>
          <label style={{ display: 'flex', alignItems: 'center', height: 22, padding: '0 6px', background: settings.background, color: '#ffffff', border: '1px solid #bdbdbd', fontSize: 11.5, fontFamily: 'monospace', cursor: 'pointer' }}>
            <span>{settings.background}</span>
            <input
              type="color"
              value={settings.background}
              onChange={(e: { target: { value: string } }) => onChange({ ...settings, background: e.target.value })}
              style={{ opacity: 0, width: 1, height: 1, position: 'absolute' }}
            />
          </label>
        </div>
        <div style={propRowStyle}>
          <span>Units</span>
          <select
            aria-label="Photo View Units"
            value={settings.units}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, units: e.target.value as PhotoViewSettings['units'] })}
            style={propInputStyle}
          >
            <option value="mm">mm</option>
            <option value="mil">mil</option>
            <option value="inch">inch</option>
          </select>
        </div>

        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Grid</span>
        </div>
        <div style={propRowStyle}>
          <span>Visible</span>
          <select
            aria-label="Photo Grid Visible"
            value={settings.gridVisible ? 'Yes' : 'No'}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, gridVisible: e.target.value === 'Yes' })}
            style={propInputStyle}
          >
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </div>
        <div style={propRowStyle}>
          <span>Grid Style</span>
          <select
            aria-label="Photo Grid Style"
            value={settings.gridStyle}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, gridStyle: e.target.value as 'Line' | 'Dot' })}
            style={propInputStyle}
          >
            <option value="Line">Line</option>
            <option value="Dot">Dot</option>
          </select>
        </div>
        <div style={propRowStyle}>
          <span>Grid Size</span>
          <input
            type="text"
            aria-label="Photo Grid Size"
            value={`${settings.gridSizeMm}mm`}
            onChange={(e: { target: { value: string } }) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v) && v >= 0.2 && v <= 50) onChange({ ...settings, gridSizeMm: v });
            }}
            style={propInputStyle}
          />
        </div>

        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Display</span>
        </div>
        <div style={propRowStyle}>
          <span>Board Side</span>
          <select
            aria-label="Board Side"
            value={settings.boardSide}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, boardSide: e.target.value as 'Top' | 'Bottom' })}
            style={propInputStyle}
          >
            <option value="Top">Top</option>
            <option value="Bottom">Bottom</option>
          </select>
        </div>
        <div style={propRowStyle}>
          <span>Silk Screen</span>
          <select
            aria-label="Silk Screen"
            value={settings.silkScreen ? 'Yes' : 'No'}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, silkScreen: e.target.value === 'Yes' })}
            style={propInputStyle}
          >
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </div>
        <div style={propRowStyle}>
          <span>Board Color</span>
          <select
            aria-label="Photo Board Color"
            value={settings.boardColor}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, boardColor: e.target.value as PhotoBoardColor })}
            style={propInputStyle}
          >
            {(['Blue', 'Green', 'Red', 'Black', 'White', 'Purple', 'Yellow'] as const).map((col) => (
              <option key={col} value={col}>{col}</option>
            ))}
          </select>
        </div>
        <div style={propRowStyle}>
          <span>Surface Finish</span>
          <select
            aria-label="Photo Surface Finish"
            value={settings.surfaceFinish}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, surfaceFinish: e.target.value as PhotoSurfaceFinish })}
            style={propInputStyle}
          >
            <option value="Gold">Gold</option>
            <option value="Silver">Silver</option>
          </select>
        </div>
      </div>

      {/* Pinned Mouse Coordinates Footer */}
      <div style={{ borderTop: '1px solid #d4d4d4', background: '#f5f5f5', padding: '6px 10px', fontSize: 11.5, fontFamily: 'monospace' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
          <span>Mouse-X</span>
          <span>{cursorMm ? `${cursorMm.x.toFixed(2)}${settings.units}` : `0.00${settings.units}`}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
          <span>Mouse-Y</span>
          <span>{cursorMm ? `${cursorMm.y.toFixed(2)}${settings.units}` : `0.00${settings.units}`}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
          <span>Mouse-DX</span>
          <span>0.00{settings.units}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
          <span>Mouse-DY</span>
          <span>0.00{settings.units}</span>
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
    ['model3d', '3DModel'],
    ['topSilk', 'TopSilkLayer'],
    ['topSolderMask', 'TopSolderMaskLayer'],
    ['topPasteMask', 'TopPasteMaskLayer'],
    ['topLayer', 'TopLayer'],
    ['substrate1', 'Substrate1'],
    ['bottomLayer', 'BottomLayer'],
    ['bottomPasteMask', 'BottomPasteMaskLayer'],
    ['bottomSolderMask', 'BottomSolderMaskLayer'],
    ['bottomSilk', 'BottomSilkLayer']
  ];

  return (
    <aside
      aria-label="3D View Properties"
      data-testid="pcb-right-sidebar"
      style={{
        width,
        flexShrink: 0,
        background: '#ffffff',
        color: '#1f2329',
        borderLeft: '1px solid #d0d0d0',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        userSelect: 'none',
        colorScheme: 'light'
      }}
    >
      <div style={{ padding: '7px 10px', background: '#e8e8e8', borderBottom: '1px solid #d4d4d4', fontSize: 12, display: 'flex', gap: 16 }}>
        <span>Selected Objects</span>
        <span style={{ fontWeight: 500 }}>0</span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {/* Canvas Properties */}
        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Canvas Properties</span>
        </div>
        <div style={propRowStyle}>
          <span>Units</span>
          <select
            aria-label="3D Units"
            value={settings.units}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, units: e.target.value as View3DSettings['units'] })}
            style={propInputStyle}
          >
            <option value="mm">mm</option>
            <option value="mil">mil</option>
            <option value="inch">inch</option>
          </select>
        </div>
        <div style={propRowStyle}>
          <span>Background</span>
          <label style={{ display: 'flex', alignItems: 'center', height: 22, padding: '0 6px', background: settings.background, color: '#ffffff', border: '1px solid #bdbdbd', fontSize: 11.5, fontFamily: 'monospace', cursor: 'pointer' }}>
            <span>{settings.background}</span>
            <input
              type="color"
              value={settings.background}
              onChange={(e: { target: { value: string } }) => onChange({ ...settings, background: e.target.value })}
              style={{ opacity: 0, width: 1, height: 1, position: 'absolute' }}
            />
          </label>
        </div>

        {/* Size */}
        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Size</span>
        </div>
        <div style={propRowStyle}>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Board Thickness</span>
          <input
            type="text"
            aria-label="Board Thickness"
            value={`${settings.boardThicknessMm}mm`}
            onChange={(e: { target: { value: string } }) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v) && v >= 0.4 && v <= 5) onChange({ ...settings, boardThicknessMm: v });
            }}
            style={propInputStyle}
          />
        </div>
        <div style={propRowStyle}>
          <span>Layer Distance</span>
          <input
            type="text"
            aria-label="Layer Distance"
            value={`${settings.layerDistanceMm}mm`}
            onChange={(e: { target: { value: string } }) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v) && v >= 0 && v <= 10) onChange({ ...settings, layerDistanceMm: v });
            }}
            style={propInputStyle}
          />
        </div>

        {/* Colors */}
        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Colors</span>
        </div>
        <div style={propRowStyle}>
          <span>Board Color</span>
          <select
            aria-label="3D Board Color"
            value={settings.boardColor}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, boardColor: e.target.value as PhotoBoardColor })}
            style={propInputStyle}
          >
            {(['Blue', 'Green', 'Red', 'Black', 'White', 'Purple', 'Yellow'] as const).map((col) => (
              <option key={col} value={col}>{col}</option>
            ))}
          </select>
        </div>
        <div style={propRowStyle}>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Surface Finish</span>
          <select
            aria-label="3D Surface Finish"
            value={settings.surfaceFinish}
            onChange={(e: { target: { value: string } }) => onChange({ ...settings, surfaceFinish: e.target.value as PhotoSurfaceFinish })}
            style={propInputStyle}
          >
            <option value="Gold">Gold</option>
            <option value="Silver">Silver</option>
          </select>
        </div>

        {/* Layers (10 Visible/Hidden Dropdowns matching EasyEDA 3D Inspector) */}
        <div style={secHdrStyle}>
          <span style={{ fontSize: 9, color: '#8c8c8c' }}>◢</span>
          <span>Layers</span>
        </div>
        {layerRows.map(([key, label]) => (
          <div key={key} style={propRowStyle}>
            <span title={label} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
            <select
              aria-label={label}
              value={settings.layers[key] ? 'Visible' : 'Hidden'}
              onChange={(e: { target: { value: string } }) =>
                onChange({
                  ...settings,
                  layers: { ...settings.layers, [key]: e.target.value === 'Visible' }
                })
              }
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
