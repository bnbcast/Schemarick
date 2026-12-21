// SPDX-License-Identifier: MIT
/* PCB Canvas Properties Modal Dialog extracted from PcbDialogs.tsx (0091). */
import { useRef } from 'react';
import type { CSSProperties } from 'react';
import type { GamepadGridSettings } from './PcbGamepadCanvas.tsx';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { useDialogDraft } from './use-dialog-draft.ts';
import { mmToUnit, parseLength } from './ux-resilience.ts';
import type { LengthUnit } from './ux-resilience.ts';

export const blueFooterBtn: CSSProperties = {
  height: 30,
  padding: '0 18px',
  borderRadius: 4,
  border: 'none',
  background: '#4d88ff',
  color: '#ffffff',
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 500,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6
};

export interface PcbCanvasPropertiesModalProps {
  open: boolean;
  grid: GamepadGridSettings;
  snapSizeMm: number;
  onClose: () => void;
  onUpdate: (nextGrid: GamepadGridSettings, nextSnapMm: number) => void;
}

export function PcbCanvasPropertiesModal({
  open,
  grid,
  snapSizeMm,
  onClose,
  onUpdate
}: PcbCanvasPropertiesModalProps) {
  interface CanvasDraft {
    units: LengthUnit;
    gridVisible: boolean;
    gridStyle: 'lines' | 'dots';
    gridSize: string;
    snapSize: string;
    routingAngle: string;
  }
  const initialDraft: CanvasDraft = {
    units: 'mm', gridVisible: true, gridStyle: grid.style,
    gridSize: String(grid.sizeMm), snapSize: String(snapSizeMm), routingAngle: '45°'
  };
  const draft = useDialogDraft<CanvasDraft>(open, initialDraft);
  const d = draft.value;
  const patch = (next: Partial<CanvasDraft>) => draft.update((current) => ({ ...current, ...next }));
  /* 0794: the unit selector converts the displayed grid/snap values, so mm and
     mil are the same physical setting in either notation. */
  const changeUnits = (next: LengthUnit) => {
    const gridMm = parseLength(d.gridSize, d.units) ?? grid.sizeMm;
    const snapMm = parseLength(d.snapSize, d.units) ?? snapSizeMm;
    const show = (mm: number) => String(Number(mmToUnit(mm, next).toFixed(4)));
    patch({ units: next, gridSize: show(gridMm), snapSize: show(snapMm) });
  };
  const stepFor = (unit: LengthUnit) => (unit === 'mm' ? 0.254 : unit === 'mil' ? 10 : 0.01);
  const cancel = () => { draft.discard(); onClose(); };

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open);
  useModalScrollLock(open);

  if (!open) return null;

  const ctrlStyle: CSSProperties = {
    height: 28, border: '1px solid #ccc', borderRadius: 3, padding: '0 6px',
    background: '#ffffff', color: '#1f2329', colorScheme: 'light'
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Canvas Properties"
      style={{
        position: 'fixed', inset: 0, zIndex: 1265, background: 'rgba(0,0,0,0.42)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        colorScheme: 'light'
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div style={{
        width: 390, background: '#ffffff', color: '#262626',
        border: '1px solid #b8b8b8', borderRadius: 4, boxShadow: '0 20px 56px rgba(0,0,0,0.42)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden', fontSize: 12.5
      }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '8px 14px', background: '#f2f2f2', borderBottom: '1px solid #dadada'
        }}>
          <span style={{ fontWeight: 500 }}>Canvas Properties</span>
          <button type="button" aria-label="Close Canvas Properties" onClick={cancel} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: '#666666' }}>✕</button>
        </div>

        <div style={{ padding: 14, display: 'grid', gap: 9 }}>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Units</span>
            <select value={d.units} onChange={(e: { target: { value: string } }) => changeUnits(e.target.value as LengthUnit)} style={ctrlStyle}>
              <option value="mm">mm</option>
              <option value="mil">mil</option>
              <option value="inch">inch</option>
            </select>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Grid Visible</span>
            <select value={d.gridVisible ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => patch({ gridVisible: e.target.value === 'Yes' })} style={ctrlStyle}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Grid Style</span>
            <select value={d.gridStyle} onChange={(e: { target: { value: string } }) => patch({ gridStyle: e.target.value as 'lines' | 'dots' })} style={ctrlStyle}>
              <option value="lines">Line</option>
              <option value="dots">Dot</option>
            </select>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Grid Size ({d.units})</span>
            <input type="number" step={stepFor(d.units)} value={d.gridSize} onChange={(e: { target: { value: string } }) => patch({ gridSize: e.target.value })} style={{ ...ctrlStyle, padding: '0 8px' }} />
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Snap Size ({d.units})</span>
            <input type="number" step={stepFor(d.units)} value={d.snapSize} onChange={(e: { target: { value: string } }) => patch({ snapSize: e.target.value })} style={{ ...ctrlStyle, padding: '0 8px' }} />
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Routing Angle</span>
            <select value={d.routingAngle} onChange={(e: { target: { value: string } }) => patch({ routingAngle: e.target.value })} style={ctrlStyle}>
              <option value="45°">45°</option>
              <option value="90°">90°</option>
              <option value="Free Angle">Free Angle</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '8px 14px', borderTop: '1px solid #e0e0e0' }}>
          <button
            type="button"
            onClick={() => {
              const committed = draft.commit();
              const g = Math.max(0.1, parseLength(committed.gridSize, committed.units) ?? grid.sizeMm);
              const s = Math.max(0.01, parseLength(committed.snapSize, committed.units) ?? snapSizeMm);
              onUpdate({ ...grid, sizeMm: g, style: committed.gridStyle, brightness: committed.gridVisible ? Math.max(0.4, grid.brightness) : 0 }, s);
              onClose();
            }}
            style={blueFooterBtn}
          >
            ✓ Update
          </button>
          <button type="button" onClick={cancel} style={blueFooterBtn}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
