/* Interactive, pixel-accurate EasyEDA Pro-style 150×85mm Gamepad PCB SVG Canvas.
 * Every single component (IC, module, header, joystick, button, SMD resistor/cap,
 * LED, crystal, mounting hole, logo badge, shoulder pad) is clickable & inspectable.
 * Dense dual CAD grid, exact color matching, net highlighting, and live layer visibility.
 */
import { useMemo, useState } from 'react';
import {
  EASYEDA_COLORS,
  GAMEPAD_BOARD_HEIGHT_MM,
  GAMEPAD_BOARD_WIDTH_MM,
  GAMEPAD_OUTLINE_PATH_MM,
  GAMEPAD_TRACES,
  GAMEPAD_VIAS
} from './pcb-gamepad-data.ts';
import type { GamepadComponentSpec } from './pcb-gamepad-data.ts';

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
  brightness: number; // 0.4..1.8
}

export interface PcbGamepadCanvasProps {
  components: GamepadComponentSpec[];
  selectedId: string | null;
  onSelectComponent: (id: string | null) => void;
  activeNetName: string | null;
  onSelectNet: (netName: string | null) => void;
  layers: GamepadLayerVisibility;
  grid: GamepadGridSettings;
  maskColorOverride?: string | null;
  zoom: number;
  onCursorMm?: (pt: { x: number; y: number } | null) => void;
}

export default function PcbGamepadCanvas({
  components,
  selectedId,
  onSelectComponent,
  activeNetName,
  onSelectNet,
  layers,
  grid,
  maskColorOverride,
  zoom,
  onCursorMm
}: PcbGamepadCanvasProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const c = EASYEDA_COLORS;
  const copperFill = maskColorOverride || c.topCopper;

  // ViewBox gives room around board for M1 (29mm above top), 150mm bottom dim, 85mm left dim
  const vbX = -18;
  const vbY = -28;
  const vbW = 186;
  const vbH = 128;

  const majorStep = Math.max(2, grid.sizeMm * grid.majorMult);
  const minorAlpha = Math.min(1, Math.max(0.15, 0.72 * grid.brightness));
  const majorAlpha = Math.min(1, Math.max(0.25, 0.92 * grid.brightness));

  const hoveredComp = useMemo(
    () => (hoveredId ? components.find((item) => item.id === hoveredId) ?? null : null),
    [hoveredId, components]
  );

  const handleSvgMove = (e: { clientX: number; clientY: number; currentTarget: SVGSVGElement }) => {
    if (!onCursorMm) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = vbX + ((e.clientX - rect.left) / rect.width) * vbW;
    const y = vbY + ((e.clientY - rect.top) / rect.height) * vbH;
    onCursorMm({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  };

  const renderComponent = (comp: GamepadComponentSpec) => {
    const isSel = selectedId === comp.id;
    const isHov = hoveredId === comp.id;
    const netMatch = activeNetName != null && comp.pins.some((p) => p.net === activeNetName);
    const padColor = c.padMetal;
    const holeColor = c.drillHole;
    const silk = c.silkYellow;

    const hitW = Math.max(comp.widthMm + 1.4, 3.2);
    const hitH = Math.max(comp.heightMm + 1.4, 2.8);

    const commonProps = {
      key: comp.id,
      transform: `translate(${comp.xMm}, ${comp.yMm}) rotate(${comp.rotationDeg})`,
      style: { cursor: 'pointer' },
      onClick: (e: { stopPropagation: () => void }) => {
        e.stopPropagation();
        onSelectComponent(comp.id);
      },
      onMouseEnter: () => setHoveredId(comp.id),
      onMouseLeave: () => setHoveredId((prev) => (prev === comp.id ? null : prev))
    };

    const selectionBox = (isSel || isHov || netMatch) && (
      <rect
        x={-comp.widthMm / 2 - 0.85}
        y={-comp.heightMm / 2 - 0.85}
        width={comp.widthMm + 1.7}
        height={comp.heightMm + 1.7}
        rx={0.5}
        fill={isSel ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255, 255, 255, 0.06)'}
        stroke={isSel ? '#38bdf8' : netMatch ? '#facc15' : '#e2e8f0'}
        strokeWidth={isSel ? 0.55 : 0.35}
        strokeDasharray={isSel ? undefined : '1 0.8'}
        pointerEvents="none"
      />
    );

    const renderBody = () => {
      switch (comp.kind) {
        case 'wireless': {
          // M1 nRF24L01+P-V2.0 extending 29mm above PCB top edge
          if (!layers.topAsm && !layers.bottomSilk) return null;
          const pinLabels = ['GND', 'VDD', 'CE', 'CSN', 'SCK', 'MOSI', 'MISO', 'IRQ'];
          return (
            <>
              <rect x={-7.4} y={-14.5} width={14.8} height={29.0} fill="none" stroke={c.assemblyTeal} strokeWidth={0.38} />
              <line x1={-7.4} y1={-4.8} x2={7.4} y2={-4.8} stroke={c.assemblyTeal} strokeWidth={0.28} />
              <line x1={-7.4} y1={2.5} x2={7.4} y2={2.5} stroke={c.assemblyTeal} strokeWidth={0.28} />
              {/* Vertical silkscreen text inside module */}
              <text x={-4.6} y={-1.0} fontSize={1.85} fill={c.assemblyTeal} fontFamily="monospace" textAnchor="middle" transform="rotate(-90 -4.6 -1.0)">3.3V</text>
              <text x={-0.6} y={-1.0} fontSize={1.7} fill={c.assemblyTeal} fontFamily="monospace" textAnchor="middle" transform="rotate(-90 -0.6 -1.0)">Wireless-2.4G</text>
              <text x={3.2} y={-1.0} fontSize={1.65} fill={c.assemblyTeal} fontFamily="monospace" textAnchor="middle" transform="rotate(-90 3.2 -1.0)">NRF24L01+P-V2.0</text>
              {/* 2x4 pin header grid inside top edge of board */}
              <rect x={-6.8} y={6.2} width={10.2} height={8.0} fill="none" stroke={c.assemblyTeal} strokeWidth={0.28} />
              {pinLabels.map((lbl, idx) => {
                const col = idx % 4;
                const row = Math.floor(idx / 4);
                const px = -5.5 + col * 2.54;
                const py = 10.6 + row * 2.54;
                return (
                  <g key={lbl}>
                    <text x={px} y={8.3 + row * 0.1} fontSize={1.35} fill={c.assemblyTeal} fontFamily="monospace" textAnchor="middle" transform={`rotate(-90 ${px} 8.3)`}>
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
              {/* Right yellow ring fiducial inside M1 area */}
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
          // P1 JST-PH 2P battery header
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
                  {/* Shield mounting tabs */}
                  <rect x={-3.8} y={-3.2} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  <rect x={2.3} y={-3.2} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  <rect x={-3.8} y={1.4} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  <rect x={2.3} y={1.4} width={1.5} height={2.0} rx={0.2} fill={padColor} />
                  {/* 5 micro USB signal pads */}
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
          // STM32F103C8T6 LQFP-48 + pins on all 4 sides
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

        case 'joystick': {
          // Full ALPS 2-axis joystick footprint matching U3 / U4 in the screenshot
          return (
            <>
              {layers.topSilk && (
                <>
                  <circle cx={0} cy={0} r={13.5} fill="none" stroke={silk} strokeWidth={0.48} />
                  <rect x={-8.0} y={-7.8} width={16.0} height={15.6} fill="none" stroke={silk} strokeWidth={0.32} />
                  {/* Top VR2 pot box */}
                  <rect x={-4.6} y={-10.9} width={9.2} height={3.1} fill="none" stroke={silk} strokeWidth={0.38} />
                  <text x={-5.3} y={-9.0} fontSize={1.5} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="end">VR2</text>
                  {/* Left VR1 pot box */}
                  <rect x={-10.9} y={-4.6} width={3.1} height={9.2} fill="none" stroke={silk} strokeWidth={0.38} />
                  <text x={-9.4} y={-5.3} fontSize={1.5} fill={silk} fontFamily="monospace" fontWeight={700} textAnchor="middle">VR1</text>
                  {/* Right click switch box */}
                  <rect x={7.8} y={-4.6} width={3.4} height={9.2} fill="none" stroke={silk} strokeWidth={0.34} />
                </>
              )}
              {layers.pads && (
                <>
                  {/* 4 heavy square mounting legs */}
                  {[[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6], [6.6, 6.6]].map(([px, py]) => (
                    <g key={`${px}_${py}`}>
                      <rect x={px - 1.5} y={py - 1.5} width={3.0} height={3.0} rx={0.25} fill={padColor} stroke="#1f2937" strokeWidth={0.2} />
                      <circle cx={px} cy={py} r={0.85} fill={holeColor} />
                    </g>
                  ))}
                  {/* VR2 3 pads */}
                  {[-2.5, 0, 2.5].map((px) => (
                    <g key={`vr2_${px}`}>
                      <circle cx={px} cy={-9.35} r={0.95} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                      <circle cx={px} cy={-9.35} r={0.5} fill={holeColor} />
                    </g>
                  ))}
                  {/* VR1 3 pads */}
                  {[-2.5, 0, 2.5].map((py) => (
                    <g key={`vr1_${py}`}>
                      <circle cx={-9.35} cy={py} r={0.95} fill={padColor} stroke="#1f2937" strokeWidth={0.18} />
                      <circle cx={-9.35} cy={py} r={0.5} fill={holeColor} />
                    </g>
                  ))}
                  {/* Right switch 4 pads */}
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
        }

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
              <circle cx={0} cy={0} r={comp.widthMm / 2} fill={c.padRing} stroke="#1e1e1e" strokeWidth={0.35} />
              <circle cx={0} cy={0} r={(comp.drillMm ?? 3.2) / 2} fill={c.drillHole} />
            </>
          );

        case 'bumper':
          return (
            <>
              <circle cx={0} cy={0} r={comp.widthMm / 2} fill="#3f3f46" stroke="#18181b" strokeWidth={0.4} />
              <circle cx={0} cy={0} r={(comp.drillMm ?? 5.2) / 2} fill="#52525b" />
            </>
          );

        case 'logo':
          if (!layers.topSilk) return null;
          return (
            <>
              <rect x={-3.9} y={-2.4} width={7.8} height={4.8} rx={0.25} fill={c.logoBlue} stroke={c.logoBlue} strokeWidth={0.2} />
              <text x={0} y={-0.1} fontSize={2.0} fill={silk} fontWeight={800} textAnchor="middle" fontFamily="sans-serif">技小新</text>
              <text x={0} y={1.7} fontSize={1.35} fill={silk} fontWeight={700} textAnchor="middle" fontFamily="monospace">jixin.pro</text>
            </>
          );

        default:
          return null;
      }
    };

    return (
      <g {...commonProps}>
        {renderBody()}
        {selectionBox}
        {/* Transparent generous hit target so even tiny 0603 SMD parts are easy to click */}
        <rect
          x={-hitW / 2}
          y={-hitH / 2}
          width={hitW}
          height={hitH}
          fill="transparent"
          pointerEvents="all"
        />
      </g>
    );
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: c.canvasBg,
        overflow: 'auto',
        display: 'grid',
        placeItems: 'center'
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        style={{
          width: `${Math.max(40, zoom * 100)}%`,
          height: `${Math.max(40, zoom * 100)}%`,
          minWidth: 720,
          minHeight: 480,
          display: 'block',
          userSelect: 'none'
        }}
        onClick={() => {
          onSelectComponent(null);
          onSelectNet(null);
        }}
        onMouseMove={handleSvgMove}
        onMouseLeave={() => onCursorMm && onCursorMm(null)}
      >
        <defs>
          {/* Minor 1mm grid pattern */}
          <pattern id="gp-grid-minor" width={grid.sizeMm} height={grid.sizeMm} patternUnits="userSpaceOnUse">
            {grid.style === 'lines' ? (
              <path
                d={`M ${grid.sizeMm} 0 L 0 0 0 ${grid.sizeMm}`}
                fill="none"
                stroke={c.gridMinor}
                strokeWidth={0.14}
                opacity={minorAlpha}
              />
            ) : (
              <circle cx={0} cy={0} r={0.14} fill={c.gridMinor} opacity={minorAlpha} />
            )}
          </pattern>
          {/* Major 5mm grid pattern */}
          <pattern id="gp-grid-major" width={majorStep} height={majorStep} patternUnits="userSpaceOnUse">
            <rect width={majorStep} height={majorStep} fill="url(#gp-grid-minor)" />
            {grid.style === 'lines' ? (
              <path
                d={`M ${majorStep} 0 L 0 0 0 ${majorStep}`}
                fill="none"
                stroke={c.gridMajor}
                strokeWidth={0.22}
                opacity={majorAlpha}
              />
            ) : (
              <circle cx={0} cy={0} r={0.24} fill={c.gridMajor} opacity={majorAlpha} />
            )}
          </pattern>
        </defs>

        {/* 1. Pure dark background + dense dual CAD grid */}
        <rect x={vbX} y={vbY} width={vbW} height={vbH} fill={c.canvasBg} />
        <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#gp-grid-major)" />

        {/* 2. Origin axes & center crosshair (exact EasyEDA style) */}
        {layers.originAxes && (
          <g pointerEvents="none">
            <line x1={-15.5} y1={vbY} x2={-15.5} y2={vbY + vbH} stroke={c.originRed} strokeWidth={0.38} strokeDasharray="2.2 1.2" />
            <line x1={-11.0} y1={vbY} x2={-11.0} y2={vbY + vbH} stroke={c.originBlue} strokeWidth={0.38} strokeDasharray="2.2 1.2" />
            <line x1={75} y1={vbY} x2={75} y2={vbY + vbH} stroke={c.axisCenter} strokeWidth={0.22} opacity={0.65} />
            <line x1={vbX} y1={42.5} x2={vbX + vbW} y2={42.5} stroke={c.axisCenter} strokeWidth={0.22} opacity={0.65} />
            {/* White dashed frame corner in top-right */}
            <polyline points="96,-28 96,-19 168,-19" fill="none" stroke="#e5e7eb" strokeWidth={0.48} strokeDasharray="2.0 1.4" opacity={0.85} />
          </g>
        )}

        {/* 3. Outer red/blue dashed annotation/keepout frames extending above PCB */}
        {layers.keepouts && (
          <g pointerEvents="none">
            <polyline points="54,2 54,-11 96,-11 96,2" fill="none" stroke={c.keepoutRed} strokeWidth={0.42} strokeDasharray="2.2 1.3" />
            <polyline points="35,1.5 35,-3.2 114,-3.2 114,1.5" fill="none" stroke={c.keepoutRed} strokeWidth={0.38} strokeDasharray="1.8 1.2" />
            <polyline points="42,1.5 42,-8 93,-8 93,1.5" fill="none" stroke={c.keepoutBlue} strokeWidth={0.38} strokeDasharray="1.8 1.2" />
            <polyline points="96,2 96,-2.8 112,-2.8 112,2" fill="none" stroke={c.keepoutBlue} strokeWidth={0.38} strokeDasharray="1.8 1.2" />
          </g>
        )}

        {/* 4. Top-right green peeking shoulder bumper cap (behind board edge) */}
        <circle cx={121.8} cy={5.2} r={8.6} fill={c.shoulderGreen} pointerEvents="none" />

        {/* 5. Main Gamepad PCB silhouette: TopLayer red copper pour + purple BoardOutLine */}
        <path
          d={GAMEPAD_OUTLINE_PATH_MM}
          fill={layers.copperPour && layers.topLayer ? copperFill : '#1a0a0a'}
          stroke={layers.outline ? c.outlinePurple : 'none'}
          strokeWidth={0.5}
          onClick={() => {
            onSelectComponent(null);
            onSelectNet(null);
          }}
        />

        {/* 6. Center MCU Core U2 yellow rounded box + 4 corner gold/green mounting holes */}
        {layers.topSilk && (
          <g pointerEvents="none">
            <rect x={60.2} y={13.0} width={31.2} height={28.8} rx={2.2} fill="none" stroke={c.silkYellow} strokeWidth={0.55} />
            {/* 4 corner mounting rings inside U2 box */}
            {[[62.2, 15.0], [89.4, 15.0], [62.2, 39.8], [89.4, 39.8]].map(([hx, hy]) => (
              <g key={`u2h_${hx}_${hy}`}>
                <circle cx={hx} cy={hy} r={1.8} fill="#78716c" stroke={c.silkYellow} strokeWidth={0.35} />
                <circle cx={hx} cy={hy} r={0.9} fill="#14532d" />
              </g>
            ))}
          </g>
        )}

        {/* 7. BottomLayer Blue Copper Tracks + TopLayer Red Tracks */}
        {layers.tracks && (
          <g>
            {GAMEPAD_TRACES.map((tr) => {
              const visible = tr.layer === 'BottomLayer' ? layers.bottomLayer : layers.topLayer;
              if (!visible) return null;
              const isNetActive = activeNetName != null && tr.net === activeNetName;
              const d = tr.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
              return (
                <path
                  key={tr.id}
                  d={d}
                  fill="none"
                  stroke={isNetActive ? '#38bdf8' : tr.layer === 'BottomLayer' ? c.bottomCopper : c.topCopperStroke}
                  strokeWidth={isNetActive ? tr.widthMm + 0.35 : tr.widthMm}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ cursor: 'pointer' }}
                  onClick={(e: { stopPropagation: () => void }) => {
                    e.stopPropagation();
                    onSelectNet(activeNetName === tr.net ? null : tr.net);
                  }}
                />
              );
            })}
          </g>
        )}

        {/* 8. Stitching & signal via array */}
        {layers.vias && (
          <g>
            {GAMEPAD_VIAS.map((v) => {
              const isNetActive = activeNetName != null && v.net === activeNetName;
              return (
                <g key={v.id} style={{ cursor: 'pointer' }} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); onSelectNet(v.net); }}>
                  <circle cx={v.xMm} cy={v.yMm} r={v.outerMm / 2} fill={isNetActive ? '#38bdf8' : '#737373'} stroke="#1f2937" strokeWidth={0.12} />
                  <circle cx={v.xMm} cy={v.yMm} r={v.drillMm / 2} fill={c.drillHole} />
                </g>
              );
            })}
          </g>
        )}

        {/* 9. All individual inspectable components */}
        <g>{components.map(renderComponent)}</g>

        {/* 10. Exact millimeter dimension callouts (150mm, 85mm, 29mm) */}
        {layers.dimensions && layers.doc && (
          <g stroke={c.dimGray} strokeWidth={0.28} fill={c.dimGray} fontFamily="monospace" pointerEvents="none">
            {/* Bottom 150mm */}
            <line x1={0} y1={95.2} x2={GAMEPAD_BOARD_WIDTH_MM} y2={95.2} />
            <line x1={0} y1={72} x2={0} y2={96.8} opacity={0.55} />
            <line x1={GAMEPAD_BOARD_WIDTH_MM} y1={72} x2={GAMEPAD_BOARD_WIDTH_MM} y2={96.8} opacity={0.55} />
            <polyline points="2.2,94.0 0,95.2 2.2,96.4" fill="none" />
            <polyline points="147.8,94.0 150,95.2 147.8,96.4" fill="none" />
            <text x={75} y={96.8} fontSize={4.8} textAnchor="middle" stroke={c.canvasBg} strokeWidth={0.9} paintOrder="stroke">
              150mm
            </text>

            {/* Left 85mm */}
            <line x1={-6.8} y1={0} x2={-6.8} y2={GAMEPAD_BOARD_HEIGHT_MM} />
            <line x1={-8.5} y1={0} x2={44} y2={0} opacity={0.55} />
            <line x1={-8.5} y1={GAMEPAD_BOARD_HEIGHT_MM} x2={15} y2={GAMEPAD_BOARD_HEIGHT_MM} opacity={0.55} />
            <polyline points="-8.0,2.2 -6.8,0 -5.6,2.2" fill="none" />
            <polyline points="-8.0,82.8 -6.8,85 -5.6,82.8" fill="none" />
            <text x={-5.3} y={42.5} fontSize={4.8} textAnchor="middle" transform="rotate(-90 -5.3 42.5)" stroke={c.canvasBg} strokeWidth={0.9} paintOrder="stroke">
              85mm
            </text>

            {/* Top center 29mm (wireless module extension) */}
            <line x1={65.4} y1={-20} x2={65.4} y2={9.0} />
            <line x1={64.0} y1={-20} x2={67.4} y2={-20} opacity={0.65} />
            <line x1={64.0} y1={9.0} x2={67.4} y2={9.0} opacity={0.65} />
            <polyline points="64.6,-18.2 65.4,-20 66.2,-18.2" fill="none" />
            <polyline points="64.6,7.2 65.4,9.0 66.2,7.2" fill="none" />
            <text x={66.2} y={-5.5} fontSize={3.2} textAnchor="middle" transform="rotate(-90 66.2 -5.5)" stroke={c.canvasBg} strokeWidth={0.7} paintOrder="stroke">
              29mm
            </text>
          </g>
        )}
      </svg>

      {/* Floating hover badge for tiny components */}
      {hoveredComp && (
        <div
          style={{
            position: 'fixed',
            bottom: 36,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            pointerEvents: 'none',
            padding: '4px 10px',
            borderRadius: 6,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1px solid #38bdf8',
            color: '#f8fafc',
            fontSize: 11.5,
            fontFamily: 'monospace',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 8px 22px rgba(0,0,0,0.45)'
          }}
        >
          <strong style={{ color: '#facc15' }}>{hoveredComp.prefix}</strong>
          <span>{hoveredComp.name}</span>
          <span style={{ color: '#94a3b8' }}>({hoveredComp.footprint})</span>
          <span style={{ color: '#38bdf8' }}>X:{hoveredComp.xMm.toFixed(1)} Y:{hoveredComp.yMm.toFixed(1)}mm</span>
        </div>
      )}
    </div>
  );
}
