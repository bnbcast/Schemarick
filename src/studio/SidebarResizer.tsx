/* Accessible vertical drag-resizer handle for Schematic, PCB, and Board sidebars.
 * Supports pointer capture drag resizing and double-click to restore default width.
 */
import { useEffect, useRef, useState } from 'react';
import { clampPanelWidth, resizePanelWidthByKey } from './helpers.ts';

export interface SidebarResizerProps {
  side: 'left' | 'right';
  width: number;
  minWidth: number;
  maxWidth: number;
  defaultWidth: number;
  onChangeWidth: (nextWidth: number) => void;
  ariaLabel: string;
  testId?: string;
}

export default function SidebarResizer({
  side,
  width,
  minWidth,
  maxWidth,
  defaultWidth,
  onChangeWidth,
  ariaLabel,
  testId
}: SidebarResizerProps) {
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const rafRef = useRef(0);
  const pendingWidthRef = useRef<number | null>(null);

  // If the component unmounts mid-drag, remove window listeners and flush the frame.
  useEffect(() => () => {
    cleanupDragRef.current?.();
    cleanupDragRef.current = null;
  }, []);

  const onPointerDown = (e: { button: number; clientX: number; preventDefault: () => void; stopPropagation: () => void }) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = width;
    setDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    // Coalesce pointermove storms into one width update per animation frame.
    const flush = () => {
      rafRef.current = 0;
      const next = pendingWidthRef.current;
      pendingWidthRef.current = null;
      if (next != null) onChangeWidth(next);
    };
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const raw = side === 'left' ? startW + dx : startW - dx;
      pendingWidthRef.current = Math.max(minWidth, Math.min(maxWidth, Math.round(raw)));
      if (!rafRef.current) rafRef.current = window.requestAnimationFrame(flush);
    };

    const cleanup = () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      const pending = pendingWidthRef.current;
      pendingWidthRef.current = null;
      if (pending != null) onChangeWidth(pending);
      setDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
      cleanupDragRef.current = null;
    };
    cleanupDragRef.current = cleanup;

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  const active = dragging || hovered;

  const onKeyDown = (e: { key: string; shiftKey: boolean; preventDefault: () => void; currentTarget: { blur: () => void } }) => {
    const next = resizePanelWidthByKey(width, e.key, {
      side,
      min: minWidth,
      max: maxWidth,
      step: e.shiftKey ? 50 : 10,
      largeStep: 100
    });
    if (next != null) {
      e.preventDefault();
      onChangeWidth(next);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onChangeWidth(clampPanelWidth(defaultWidth, minWidth, maxWidth));
      return;
    }
    if (e.key === 'Escape') e.currentTarget.blur();
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={width}
      aria-valuetext={`${width} pixels`}
      aria-keyshortcuts="ArrowLeft ArrowRight PageUp PageDown Home End Enter"
      data-testid={testId}
      title="Drag to resize · Double-click or Enter to reset · Arrow keys resize (Shift = 50 px)"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onDoubleClick={() => onChangeWidth(defaultWidth)}
      style={{
        width: 5,
        marginLeft: side === 'left' ? -2 : -3,
        marginRight: side === 'left' ? -3 : -2,
        cursor: 'col-resize',
        flexShrink: 0,
        position: 'relative',
        zIndex: 35,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
        touchAction: 'none'
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: active ? 2 : 1,
          height: '100%',
          background: active ? '#2563eb' : 'transparent',
          transition: 'background 120ms ease, width 120ms ease'
        }}
      />
    </div>
  );
}
