/* Millimeter top and left canvas rulers matching EasyEDA PCB editor.
 * Supports both legacy (mmPerPx, zoom) props and camera-synced (worldStartMm, pxPerMm, invertY)
 * negative/positive millimeter ticks (-400..500, 200..-600) with live blue cursor hairlines.
 */

import { buildRulerTicks } from './pcb-ui-state.ts';
export type { RulerTick } from './pcb-ui-state.ts';
export { buildRulerTicks } from './pcb-ui-state.ts';

export interface PcbRulersProps {
  widthPx: number;
  heightPx: number;
  mmPerPx: number;
  zoom: number;
  cursorX?: number | null;
  cursorY?: number | null;
  worldStartMm?: number;
  pxPerMm?: number;
  invertY?: boolean;
  lightEasyEda?: boolean;
}

function buildCameraTicks(spanPx: number, worldStartMm: number, pxPerMm: number, invertY = false) {
  const safePxPerMm = Math.max(0.05, pxPerMm);
  // Choose crisp EasyEDA major interval from 0.1mm (microscope zoom) up to 2000mm (far zoom-out)
  const targetMajorPx = 88;
  const rawMajorMm = targetMajorPx / safePxPerMm;
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  let majorMm = steps[steps.length - 1] ?? 1;
  for (const s of steps) {
    if (s >= rawMajorMm) {
      majorMm = s;
      break;
    }
  }
  const minorMm = majorMm / 10;
  const worldEndMm = worldStartMm + spanPx / safePxPerMm;
  const firstTick = Math.floor(worldStartMm / minorMm) * minorMm;
  const ticks: Array<{ key: string; px: number; label: string; major: boolean; mid: boolean }> = [];
  let guard = 0;
  const eps = minorMm * 0.05;
  for (let w = firstTick; w <= worldEndMm + minorMm && guard < 400; w += minorMm, guard++) {
    const px = (w - worldStartMm) * safePxPerMm;
    if (px < -20 || px > spanPx + 20) continue;
    const rounded = Math.round(w * 1000) / 1000;
    const major = Math.abs(Math.round(rounded / majorMm) * majorMm - rounded) < eps;
    const mid = !major && Math.abs(Math.round(rounded / (majorMm / 2)) * (majorMm / 2) - rounded) < eps;
    const displayVal = invertY ? -rounded : rounded;
    const cleanVal = Object.is(displayVal, -0) ? 0 : displayVal;
    const label = majorMm < 1 ? cleanVal.toFixed(1) : String(Math.round(cleanVal));
    ticks.push({
      key: String(rounded),
      px,
      label,
      major,
      mid
    });
  }
  return ticks;
}

export function PcbTopRuler({
  widthPx,
  mmPerPx,
  zoom,
  cursorX,
  worldStartMm,
  pxPerMm,
  lightEasyEda
}: Pick<PcbRulersProps, 'widthPx' | 'mmPerPx' | 'zoom' | 'cursorX' | 'worldStartMm' | 'pxPerMm' | 'lightEasyEda'>) {
  const useCam = typeof worldStartMm === 'number' && typeof pxPerMm === 'number';
  const camTicks = useCam ? buildCameraTicks(widthPx, worldStartMm, pxPerMm, false) : null;
  const legacyTicks = useCam ? null : buildRulerTicks(widthPx, mmPerPx, zoom);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        height: 20,
        marginLeft: 20,
        background: lightEasyEda ? '#f7f7f7' : 'var(--bg-window, #f8fafc)',
        borderBottom: lightEasyEda ? '1px solid #c8c8c8' : '1px solid var(--stroke, rgba(15,23,42,.18))',
        overflow: 'hidden',
        flexShrink: 0,
        fontSize: 9.5,
        lineHeight: '10px',
        color: lightEasyEda ? '#767676' : 'var(--muted, #64748b)',
        fontFamily: 'sans-serif'
      }}
    >
      {camTicks
        ? camTicks.map((t) => (
            <div
              key={t.key}
              style={{
                position: 'absolute',
                left: t.px,
                top: 0,
                bottom: 0,
                pointerEvents: 'none'
              }}
            >
              {t.major && (
                <>
                  <span style={{ position: 'absolute', left: 0, top: 2, bottom: 0, width: 1, background: '#a3a3a3' }} />
                  <span style={{ position: 'absolute', top: 2, left: 3, whiteSpace: 'nowrap' }}>{t.label}</span>
                </>
              )}
              {!t.major && (
                <span
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    width: 1,
                    height: t.mid ? 7 : 4,
                    background: '#bdbdbd'
                  }}
                />
              )}
            </div>
          ))
        : (legacyTicks ?? []).map((t) => (
            <div
              key={t.mm}
              style={{
                position: 'absolute',
                left: t.px,
                top: 0,
                bottom: 0,
                borderLeft: t.major ? '1px solid var(--stroke, rgba(15,23,42,.32))' : '1px solid transparent'
              }}
            >
              {t.major && <span style={{ position: 'absolute', top: 2, left: 3, whiteSpace: 'nowrap' }}>{t.mm}</span>}
              {!t.major && <span style={{ position: 'absolute', bottom: 0, left: 0, width: 1, height: 5, background: 'var(--stroke, rgba(15,23,42,.24))' }} />}
            </div>
          ))}
      {cursorX != null && (
        <div style={{ position: 'absolute', left: cursorX, top: 0, bottom: 0, width: 1.5, background: '#2563eb' }} />
      )}
    </div>
  );
}

export function PcbLeftRuler({
  heightPx,
  mmPerPx,
  zoom,
  cursorY,
  worldStartMm,
  pxPerMm,
  invertY,
  lightEasyEda
}: Pick<PcbRulersProps, 'heightPx' | 'mmPerPx' | 'zoom' | 'cursorY' | 'worldStartMm' | 'pxPerMm' | 'invertY' | 'lightEasyEda'>) {
  const useCam = typeof worldStartMm === 'number' && typeof pxPerMm === 'number';
  const camTicks = useCam ? buildCameraTicks(heightPx, worldStartMm, pxPerMm, Boolean(invertY)) : null;
  const legacyTicks = useCam ? null : buildRulerTicks(heightPx, mmPerPx, zoom);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        width: 20,
        background: lightEasyEda ? '#f7f7f7' : 'var(--bg-window, #f8fafc)',
        borderRight: lightEasyEda ? '1px solid #c8c8c8' : '1px solid var(--stroke, rgba(15,23,42,.18))',
        overflow: 'hidden',
        flexShrink: 0,
        fontSize: 9,
        color: lightEasyEda ? '#767676' : 'var(--muted, #64748b)',
        fontFamily: 'sans-serif'
      }}
    >
      {camTicks
        ? camTicks.map((t) => (
            <div
              key={t.key}
              style={{
                position: 'absolute',
                top: t.px,
                right: 0,
                width: t.major ? 18 : t.mid ? 7 : 4,
                borderTop: t.major ? '1px solid #a3a3a3' : '1px solid #bdbdbd',
                pointerEvents: 'none'
              }}
            >
              {t.major && (
                <span
                  style={{
                    position: 'absolute',
                    left: 1,
                    top: 14,
                    transform: 'rotate(-90deg)',
                    transformOrigin: 'left top',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {t.label}
                </span>
              )}
            </div>
          ))
        : (legacyTicks ?? []).map((t) => (
            <div
              key={t.mm}
              style={{
                position: 'absolute',
                top: t.px,
                right: 0,
                width: t.major ? 10 : 5,
                borderTop: '1px solid var(--stroke, rgba(15,23,42,.28))'
              }}
            >
              {t.major && (
                <span style={{ position: 'absolute', left: -12, top: 2, transform: 'rotate(-90deg)', transformOrigin: 'left top' }}>
                  {t.mm}
                </span>
              )}
            </div>
          ))}
      {cursorY != null && (
        <div style={{ position: 'absolute', top: cursorY, left: 0, right: 0, height: 1.5, background: '#2563eb' }} />
      )}
    </div>
  );
}
