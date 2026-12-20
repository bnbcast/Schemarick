/* Accessible vertical drag-resizer handle for Schematic, PCB, and Board sidebars.
 * Supports pointer capture drag resizing and double-click to restore default width.
 */
import { useState } from 'react';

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

  const onPointerDown = (e: { button: number; clientX: number; preventDefault: () => void; stopPropagation: () => void }) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = width;
    setDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const raw = side === 'left' ? startW + dx : startW - dx;
      const clamped = Math.max(minWidth, Math.min(maxWidth, Math.round(raw)));
      onChangeWidth(clamped);
    };

    const onUp = () => {
      setDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const active = dragging || hovered;

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={width}
      data-testid={testId}
      title="Drag to resize · Double-click to reset"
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
