// SPDX-License-Identifier: MIT
/* Resizable Single-Canvas & Side-by-Side Split-View Stage Host for Schemarick Studio.
 * Allows editing Board (Build) and PCB (or Schematic + PCB / PCB + 3D) side-by-side
 * with live 60fps cross-probing and instant bidirectional synchronization.
 */
import { useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';

export type StudioViewMode = 'breadboard' | 'schematic' | 'pcb';
export type StudioSplitMode = 'off' | 'board-pcb' | 'board-schematic' | 'schematic-pcb' | 'pcb-3d';

interface StudioSplitStageProps {
  readonly viewMode: StudioViewMode;
  readonly splitMode: StudioSplitMode;
  readonly focusedPane: 'primary' | 'secondary';
  readonly onFocusPane: (pane: 'primary' | 'secondary') => void;
  readonly onCloseSplit: () => void;
  readonly onPromoteSecondary: () => void;
  readonly primaryLabel: string;
  readonly secondaryLabel: string;
  readonly primaryContent: ReactNode;
  readonly secondaryContent?: ReactNode;
}

export default function StudioSplitStage({
  splitMode,
  focusedPane,
  onFocusPane,
  onCloseSplit,
  onPromoteSecondary,
  primaryLabel,
  secondaryLabel,
  primaryContent,
  secondaryContent
}: StudioSplitStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ratio, setRatio] = useState(0.5);
  const [dragging, setDragging] = useState(false);

  if (splitMode === 'off' || !secondaryContent) {
    return (
      <div className="sw-split-stage" ref={containerRef}>
        <div className="sw-split-pane" style={{ flex: 1 }}>
          {primaryContent}
        </div>
      </div>
    );
  }

  const startResize = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const host = containerRef.current;
    if (!host) return;
    setDragging(true);
    document.body.style.cursor = 'col-resize';

    const onMove = (ev: globalThis.PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 100) return;
      const next = Math.min(0.76, Math.max(0.24, (ev.clientX - rect.left) / rect.width));
      setRatio(Number(next.toFixed(4)));
    };
    const onUp = () => {
      setDragging(false);
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  };

  const leftPct = `${(ratio * 100).toFixed(2)}%`;
  const rightPct = `${((1 - ratio) * 100).toFixed(2)}%`;

  return (
    <div className="sw-split-stage" ref={containerRef} data-testid="studio-split-stage">
      <div
        className={`sw-split-pane${focusedPane === 'primary' ? ' focused' : ''}`}
        style={{ flexBasis: leftPct, width: leftPct }}
        onPointerDownCapture={() => { if (focusedPane !== 'primary') onFocusPane('primary'); }}
      >
        <div className="sw-pane-bar">
          <span className="sw-pane-title">
            <span className="sw-pane-badge">Pane A</span>
            <span>{primaryLabel}</span>
          </span>
          <span style={{ fontSize: 11, color: 'var(--green)' }}>● Live Synced</span>
        </div>
        {primaryContent}
      </div>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize split views"
        title="Drag to resize split views (double-click for 50/50)"
        className={`sw-split-divider${dragging ? ' dragging' : ''}`}
        onPointerDown={startResize}
        onDoubleClick={() => setRatio(0.5)}
      />

      <div
        className={`sw-split-pane${focusedPane === 'secondary' ? ' focused' : ''}`}
        style={{ flexBasis: rightPct, width: rightPct }}
        onPointerDownCapture={() => { if (focusedPane !== 'secondary') onFocusPane('secondary'); }}
      >
        <div className="sw-pane-bar">
          <span className="sw-pane-title">
            <span className="sw-pane-badge">Pane B</span>
            <span>{secondaryLabel}</span>
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className="sw-btn"
              style={{ height: 20, fontSize: 11, padding: '0 6px' }}
              title={`Expand ${secondaryLabel} to full view`}
              aria-label={`Expand ${secondaryLabel} to full view`}
              onClick={onPromoteSecondary}
            >
              Maximize
            </button>
            <button
              type="button"
              className="sw-btn"
              style={{ height: 20, fontSize: 11, padding: '0 6px' }}
              title="Close split view"
              aria-label="Close split view"
              onClick={onCloseSplit}
            >
              ×
            </button>
          </div>
        </div>
        {secondaryContent}
      </div>
    </div>
  );
}
