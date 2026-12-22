// SPDX-License-Identifier: MIT
/* Interactive Schematic CAD Canvas supporting symbol drag, multi-selection,
 * interactive pin-to-pin wiring (syncing live to Board & PCB), wire deletion,
 * and direct drag-and-drop component placement from the unified catalog.
 */
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, DragEvent, PointerEvent } from 'react';
import { reportCaughtError } from './error-reporting.ts';
import { computePinchZoom, computeWheelZoomFactor, toggleSelectionId } from './pcb-shortcuts.ts';
import { HtmlMarkup } from './SafeMarkup.tsx';
import type { PosEntry, RectBox, SchematicTheme } from './schematic.ts';

interface SchematicPendingPin {
  readonly instId: string;
  readonly pinId: string;
  readonly x: number;
  readonly y: number;
}

interface SchematicCadCanvasProps {
  readonly displaySvgMarkup: string;
  readonly rects: readonly RectBox[];
  readonly totalInstances: number;
  readonly schemTheme: SchematicTheme;
  readonly viewZoom: number;
  readonly setViewZoom: (updater: number | ((prev: number) => number)) => void;
  readonly schPan: { readonly x: number; readonly y: number };
  readonly setSchPan: (updater: { x: number; y: number } | ((prev: { x: number; y: number }) => { x: number; y: number })) => void;
  readonly snapGrid: number;
  readonly cursorTool: 'select' | 'pan' | 'crosshair' | 'wire';
  readonly schSelectedIds: readonly string[];
  readonly setSchSelectedIds: (updater: string[] | ((prev: string[]) => string[])) => void;
  readonly schAllSelected: boolean;
  readonly setSchAllSelected: (v: boolean) => void;
  readonly selectedWireIdx: number | null;
  readonly onSelectWireIdx: (idx: number | null) => void;
  readonly onDeleteWireIdx?: (idx: number) => void;
  readonly activeNet: number | null;
  readonly setActiveNet?: (v: number | null | ((prev: number | null) => number | null)) => void;
  readonly posMap: Readonly<Record<string, PosEntry>>;
  readonly onMoveSymbol: (id: string, nextX: number, nextY: number) => void;
  readonly onBeginSymbolDrag: () => void;
  readonly onCommitSymbolDrag: () => void;
  readonly onCancelSymbolDrag: () => void;
  readonly onConnectPins?: (
    from: { idOrRef: string; pin: string },
    to: { idOrRef: string; pin: string }
  ) => void;
  readonly onDropCatalogPart?: (slug: string, svgX: number, svgY: number) => void;
  readonly onRulerCursor?: (cursor: { x: number | null; y: number | null }) => void;
  readonly onToast?: (msg: string) => void;
}

export default function SchematicCadCanvas({
  displaySvgMarkup,
  rects,
  totalInstances,
  schemTheme,
  viewZoom,
  setViewZoom,
  schPan,
  setSchPan,
  snapGrid,
  cursorTool,
  schSelectedIds,
  setSchSelectedIds,
  schAllSelected,
  setSchAllSelected,
  selectedWireIdx,
  onSelectWireIdx,
  onDeleteWireIdx,
  setActiveNet,
  onMoveSymbol,
  onBeginSymbolDrag,
  onCommitSymbolDrag,
  onCancelSymbolDrag,
  onConnectPins,
  onDropCatalogPart,
  onRulerCursor,
  onToast
}: SchematicCadCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number; startMidX: number; startMidY: number; startPanX: number; startPanY: number } | null>(null);
  const suppressClickRef = useRef(false);

  const [pendingPin, setPendingPin] = useState<SchematicPendingPin | null>(null);
  const [wireCursor, setWireCursor] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey && typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
      const factor = computeWheelZoomFactor(e.deltaY, e.ctrlKey);
      setViewZoom((z) => Math.max(0.45, Math.min(2.8, Math.round(z * factor * 1000) / 1000)));
    };
    const preventNative = (ev: Event) => { ev.preventDefault(); };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventNative, { passive: false });
    el.addEventListener('gesturechange', preventNative, { passive: false });
    el.addEventListener('selectstart', preventNative);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventNative);
      el.removeEventListener('gesturechange', preventNative);
      el.removeEventListener('selectstart', preventNative);
    };
  }, [setViewZoom]);

  /* 0788: release in-flight gestures cleanly on blur, pointercancel, or visibility loss. */
  useEffect(() => {
    const releaseDrags = () => {
      dragRef.current = null;
      panRef.current = null;
      pinchRef.current = null;
      pointersRef.current.clear();
    };
    const onPointerCancel = (e: globalThis.PointerEvent) => {
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size === 0) releaseDrags();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') releaseDrags();
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingPin(null);
        setWireCursor(null);
        onSelectWireIdx(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedWireIdx !== null && onDeleteWireIdx) {
        const ae = document.activeElement;
        if (ae && /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName)) return;
        e.preventDefault();
        onDeleteWireIdx(selectedWireIdx);
        onSelectWireIdx(null);
      }
    };
    window.addEventListener('blur', releaseDrags);
    window.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('blur', releaseDrags);
      window.removeEventListener('pointercancel', onPointerCancel);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedWireIdx, onDeleteWireIdx, onSelectWireIdx]);

  const clientToSvg = (clientX: number, clientY: number): [number, number] => {
    const svg = wrapRef.current?.querySelector('svg');
    if (!svg) return [clientX, clientY];
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox?.baseVal;
    const sx = vb && r.width > 0 ? vb.width / r.width : 1;
    const sy = vb && r.height > 0 ? vb.height / r.height : 1;
    return [(clientX - r.left) * sx, (clientY - r.top) * sy];
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0) return;

    if (typeof e.pointerId === 'number') {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size >= 2) {
        e.preventDefault();
        if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
        dragRef.current = null;
        panRef.current = null;
        suppressClickRef.current = true;
        const pts = Array.from(pointersRef.current.values());
        const p0 = pts[0];
        const p1 = pts[1];
        if (!p0 || !p1) return;
        pinchRef.current = {
          startDist: Math.max(10, Math.hypot(p1.x - p0.x, p1.y - p0.y)),
          startZoom: viewZoom,
          startMidX: (p0.x + p1.x) / 2,
          startMidY: (p0.y + p1.y) / 2,
          startPanX: schPan.x,
          startPanY: schPan.y
        };
        return;
      }
      if (pinchRef.current || suppressClickRef.current) return;
    }

    const targetEl = e.target as Element | null;

    // 1. Pin hit -> start or finish interactive schematic wire!
    const pinEl = targetEl?.closest ? targetEl.closest('[data-sch-pin]') : null;
    if (pinEl && cursorTool !== 'pan') {
      e.preventDefault();
      e.stopPropagation();
      const instId = pinEl.getAttribute('data-sch-inst') ?? '';
      const pinId = pinEl.getAttribute('data-sch-pin') ?? '';
      const absX = Number(pinEl.getAttribute('data-abs-x') ?? 0);
      const absY = Number(pinEl.getAttribute('data-abs-y') ?? 0);
      if (!instId || !pinId) return;

      if (!pendingPin) {
        setPendingPin({ instId, pinId, x: absX, y: absY });
        setWireCursor({ x: absX, y: absY });
        onSelectWireIdx(null);
        onToast?.(`Wiring from ${pinId} — click target pin to connect (Esc to cancel).`);
      } else if (pendingPin.instId === instId && pendingPin.pinId === pinId) {
        setPendingPin(null);
        setWireCursor(null);
      } else {
        onConnectPins?.({ idOrRef: pendingPin.instId, pin: pendingPin.pinId }, { idOrRef: instId, pin: pinId });
        setPendingPin(null);
        setWireCursor(null);
      }
      return;
    }

    // 2. Wire hit -> select wire + highlight net
    const wireEl = targetEl?.closest ? targetEl.closest('[data-wire-idx]') : null;
    if (wireEl && cursorTool !== 'pan') {
      const wIdx = Number.parseInt(wireEl.getAttribute('data-wire-idx') ?? '', 10);
      if (Number.isFinite(wIdx)) {
        onSelectWireIdx(selectedWireIdx === wIdx ? null : wIdx);
      }
      const netAttr = wireEl.getAttribute('data-net');
      if (netAttr != null && setActiveNet) {
        const n = Number.parseInt(netAttr, 10);
        if (!Number.isNaN(n)) setActiveNet((prev) => (prev === n ? null : n));
      }
      return;
    }

    // 3. Net label/stub hit
    const netEl = targetEl?.closest ? targetEl.closest('[data-net]') : null;
    if (netEl && setActiveNet) {
      const n = Number.parseInt(netEl.getAttribute('data-net') ?? '', 10);
      if (!Number.isNaN(n)) {
        setActiveNet((prev) => (prev === n ? null : n));
        return;
      }
    }

    // 4. Symbol hit -> select & drag symbol
    const instEl = targetEl?.closest ? targetEl.closest('[data-inst]') : null;
    if (!instEl || cursorTool === 'pan') {
      e.preventDefault();
      if (pendingPin) {
        setPendingPin(null);
        setWireCursor(null);
      }
      onSelectWireIdx(null);
      panRef.current = { startX: e.clientX, startY: e.clientY, origX: schPan.x, origY: schPan.y, moved: false };
      if (setActiveNet) setActiveNet(null);
      return;
    }

    const instId = instEl.getAttribute('data-inst');
    if (!instId) return;
    onSelectWireIdx(null);
    setSchAllSelected(false);
    setSchSelectedIds((prev) => toggleSelectionId(prev, instId, Boolean(e.shiftKey)));
    const rec = rects.find((r) => r.id === instId);
    if (!rec) return;
    e.preventDefault();
    onBeginSymbolDrag();
    if (wrapRef.current?.setPointerCapture) {
      try { wrapRef.current.setPointerCapture(e.pointerId); } catch (caught) { reportCaughtError('SchematicCadCanvas', caught); }
    }
    dragRef.current = { id: instId, startX: e.clientX, startY: e.clientY, origX: rec.x, origY: rec.y };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect && onRulerCursor) {
      onRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    if (typeof e.pointerId === 'number' && pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current && pointersRef.current.size >= 2) {
      e.preventDefault();
      const pts = Array.from(pointersRef.current.values());
      const p0 = pts[0];
      const p1 = pts[1];
      if (!p0 || !p1) return;
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const midX = (p0.x + p1.x) / 2;
      const midY = (p0.y + p1.y) / 2;
      const nextZoom = computePinchZoom(pinchRef.current.startZoom, pinchRef.current.startDist, dist, 0.45, 2.8);
      setViewZoom(nextZoom);
      setSchPan({
        x: pinchRef.current.startPanX + (midX - pinchRef.current.startMidX),
        y: pinchRef.current.startPanY + (midY - pinchRef.current.startMidY)
      });
      return;
    }

    if (pendingPin) {
      const [sx, sy] = clientToSvg(e.clientX, e.clientY);
      setWireCursor({ x: sx, y: sy });
    }

    const sp = panRef.current;
    if (sp) {
      const dx = e.clientX - sp.startX;
      const dy = e.clientY - sp.startY;
      if (Math.hypot(dx, dy) > 4) sp.moved = true;
      if (sp.moved) setSchPan({ x: sp.origX + dx, y: sp.origY + dy });
      return;
    }

    const d = dragRef.current;
    if (!d) return;
    const svg = wrapRef.current?.querySelector('svg');
    let scale = viewZoom;
    if (svg?.viewBox?.baseVal && svg.clientWidth > 0) {
      scale = (svg.clientWidth / svg.viewBox.baseVal.width) * viewZoom || viewZoom;
    }
    const nx = Math.max(20, Math.round((d.origX + (e.clientX - d.startX) / scale) / snapGrid) * snapGrid);
    const ny = Math.max(36, Math.round((d.origY + (e.clientY - d.startY) / scale) / snapGrid) * snapGrid);
    onMoveSymbol(d.id, nx, ny);
  };

  const handlePointerUp = (e?: PointerEvent<HTMLDivElement>) => {
    if (e && typeof e.pointerId === 'number') pointersRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) pinchRef.current = null;
      if (pointersRef.current.size === 0) setTimeout(() => { suppressClickRef.current = false; }, 60);
      panRef.current = null;
      dragRef.current = null;
      onCancelSymbolDrag();
      return;
    }
    if (suppressClickRef.current) {
      if (pointersRef.current.size === 0) suppressClickRef.current = false;
      panRef.current = null;
      dragRef.current = null;
      onCancelSymbolDrag();
      return;
    }
    if (panRef.current) {
      const moved = panRef.current.moved;
      panRef.current = null;
      if (!moved) {
        setSchAllSelected(false);
        setSchSelectedIds([]);
      }
    }
    if (dragRef.current) {
      dragRef.current = null;
      onCommitSymbolDrag();
    }
  };

  // Inject live pending schematic wire preview into the SVG when wiring two pins
  let finalSvg = displaySvgMarkup;
  if (pendingPin && wireCursor) {
    const midX = Math.round((pendingPin.x + wireCursor.x) / 2);
    const previewD = `M${pendingPin.x} ${pendingPin.y} H${midX} V${wireCursor.y} H${wireCursor.x}`;
    const previewMarkup =
      `<g pointer-events="none"><path d="${previewD}" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-dasharray="5 3"/>` +
      `<circle cx="${pendingPin.x}" cy="${pendingPin.y}" r="4.2" fill="none" stroke="#38bdf8" stroke-width="1.8"/>` +
      `<circle cx="${wireCursor.x}" cy="${wireCursor.y}" r="3.4" fill="#38bdf8"/></g>`;
    finalSvg = finalSvg.replace(/<\/svg>\s*$/, previewMarkup + '</svg>');
  }

  const boardStyle: CSSProperties = {
    transform: `translate(${schPan.x}px, ${schPan.y}px) scale(${viewZoom})`,
    transformOrigin: 'center center',
    transition: 'transform 0.05s linear'
  };

  return (
    <div
      ref={wrapRef}
      className="sw-cad-viewport"
      data-testid="schematic-cad-canvas"
      data-all-selected={schAllSelected ? 'true' : 'false'}
      data-selected-count={schAllSelected ? totalInstances : schSelectedIds.length}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => onRulerCursor?.({ x: null, y: null })}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDragOver={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); }}
      onDrop={(e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const dropped = e.dataTransfer.getData('text/plain');
        if (!dropped || !onDropCatalogPart) return;
        const [sx, sy] = clientToSvg(e.clientX, e.clientY);
        onDropCatalogPart(dropped, Math.max(24, Math.round(sx)), Math.max(36, Math.round(sy)));
      }}
      style={{
        flex: 1,
        minHeight: 0,
        display: 'grid',
        placeItems: 'center',
        cursor: cursorTool === 'pan' ? 'grab' : pendingPin || cursorTool === 'wire' ? 'crosshair' : 'default',
        backgroundColor: schemTheme === 'kicad' ? '#f7f6f2' : schemTheme === 'paper' ? '#f8fafc' : schemTheme === 'blueprint' ? '#072a4c' : '#0b0e14',
        backgroundImage: schemTheme === 'kicad'
          ? 'radial-gradient(circle, rgba(120,115,104,0.48) 1px, transparent 1px)'
          : schemTheme === 'paper'
            ? 'linear-gradient(to right, rgba(15,23,42,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.07) 1px, transparent 1px), linear-gradient(to right, rgba(15,23,42,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.14) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.15) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.15) 1px, transparent 1px)',
        backgroundSize: schemTheme === 'kicad'
          ? `${10 * viewZoom}px ${10 * viewZoom}px`
          : `${8 * viewZoom}px ${8 * viewZoom}px, ${8 * viewZoom}px ${8 * viewZoom}px, ${40 * viewZoom}px ${40 * viewZoom}px, ${40 * viewZoom}px ${40 * viewZoom}px`,
        backgroundPosition: `${schPan.x}px ${schPan.y}px`
      }}
    >
      {/* Origin Crosshair Axes */}
      <div style={{ position: 'absolute', left: `calc(50% + ${schPan.x}px)`, top: 0, bottom: 0, width: 1, background: schemTheme === 'kicad' ? 'rgba(132,0,0,0.18)' : schemTheme === 'paper' ? 'rgba(100,116,139,0.28)' : 'rgba(148,163,184,0.22)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', top: `calc(50% + ${schPan.y}px)`, left: 0, right: 0, height: 1, background: schemTheme === 'kicad' ? 'rgba(132,0,0,0.18)' : schemTheme === 'paper' ? 'rgba(100,116,139,0.28)' : 'rgba(148,163,184,0.22)', pointerEvents: 'none' }} />

      <HtmlMarkup style={{ ...boardStyle, width: 'min(88%, 1060px)', position: 'relative', zIndex: 2, userSelect: 'none', WebkitUserSelect: 'none' }} html={finalSvg} />

      {/* Floating Schematic Wire / Pending Action Pill */}
      {(pendingPin || selectedWireIdx !== null) && (
        <div className="sw-floating-pill" role="status">
          {pendingPin ? (
            <>
              <span>Wiring pin <code>{pendingPin.pinId}</code> — click another symbol pin to connect</span>
              <button type="button" className="sw-pill-btn danger" onClick={() => { setPendingPin(null); setWireCursor(null); }}>Cancel</button>
            </>
          ) : selectedWireIdx !== null ? (
            <>
              <span>Wire #{selectedWireIdx + 1} selected</span>
              {onDeleteWireIdx && (
                <button
                  type="button"
                  className="sw-pill-btn danger"
                  onClick={() => { onDeleteWireIdx(selectedWireIdx); onSelectWireIdx(null); }}
                >
                  Disconnect Wire (Board · Schem · PCB)
                </button>
              )}
              <button type="button" className="sw-pill-btn" onClick={() => onSelectWireIdx(null)}>Clear</button>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
