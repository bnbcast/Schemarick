// SPDX-License-Identifier: MIT
/* Shared viewport resize, cursor-anchored wheel zoom, and editable-target helpers
 * for the interactive 2D PCB, 2D Photo, and 3D Orbit canvases.
 */
import { useEffect, useRef } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import { computeWheelZoomFactor, PCB_MAX_ZOOM, PCB_MIN_ZOOM } from './pcb-shortcuts.ts';
import { normalizeWheelDeltaY } from './perf-input.ts';

export interface PcbCamera {
  x: number;
  y: number;
  k: number;
}

export function isEditableFormTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
}

export function useViewportSizeObserver(
  wrapRef: RefObject<HTMLDivElement | null>,
  onMeasured: (size: { w: number; h: number }) => void,
  minPx = 16
): void {
  const cbRef = useRef(onMeasured);
  cbRef.current = onMeasured;
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > minPx && r.height > minPx) {
        cbRef.current({ w: Math.round(r.width), h: Math.round(r.height) });
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [wrapRef, minPx]);
}

export function usePcbWheelZoom(
  wrapRef: RefObject<HTMLDivElement | null>,
  camRef: MutableRefObject<PcbCamera>,
  onCommitCamRef: MutableRefObject<(next: PcbCamera) => void>
): void {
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
        onCommitCamRef.current(next);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey && typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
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
    el.addEventListener('selectstart', preventNative);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventNative);
      el.removeEventListener('gesturechange', preventNative);
      el.removeEventListener('selectstart', preventNative);
    };
  }, [wrapRef, camRef, onCommitCamRef]);
}
