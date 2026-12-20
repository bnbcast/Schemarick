/* Millimeter top and left canvas rulers matching EasyEDA/KiCad PCB editors.
 * Supports zoom scaling, live mouse cursor tick indicators, and light/dark CSS variable theming.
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
}

export function PcbTopRuler({ widthPx, mmPerPx, zoom, cursorX }: Pick<PcbRulersProps, 'widthPx' | 'mmPerPx' | 'zoom' | 'cursorX'>) {
  const ticks = buildRulerTicks(widthPx, mmPerPx, zoom);
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        height: 20,
        marginLeft: 20,
        background: 'var(--bg-window, #f8fafc)',
        borderBottom: '1px solid var(--stroke, rgba(15,23,42,.18))',
        overflow: 'hidden',
        flexShrink: 0,
        fontSize: 9.5,
        lineHeight: '10px',
        color: 'var(--muted, #64748b)',
        fontFamily: 'monospace'
      }}
    >
      {ticks.map((t) => (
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

export function PcbLeftRuler({ heightPx, mmPerPx, zoom, cursorY }: Pick<PcbRulersProps, 'heightPx' | 'mmPerPx' | 'zoom' | 'cursorY'>) {
  const ticks = buildRulerTicks(heightPx, mmPerPx, zoom);
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        width: 20,
        background: 'var(--bg-window, #f8fafc)',
        borderRight: '1px solid var(--stroke, rgba(15,23,42,.18))',
        overflow: 'hidden',
        flexShrink: 0,
        fontSize: 9,
        color: 'var(--muted, #64748b)',
        fontFamily: 'monospace'
      }}
    >
      {ticks.map((t) => (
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
