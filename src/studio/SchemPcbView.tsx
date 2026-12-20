/* Interactive Schematic & 2-Layer PCB view overlay with:
   - drag-to-rearrange parts with localStorage persistence + Undo + Snap Grid
   - live voltage badges on schematic nets + power budget indicator
   - lightweight CSS 3D board tilt toggle + layer visibility toggles (Top/Bot/Silk/Rat)
   - PCB mm measurement tool + ERC/DRC checks (Rust/WASM when loaded)
   - SVG / single-click Gerber ZIP / BOM CSV / KiCad .net / SPICE .cir exports */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  renderSchematicSvg,
  renderPcbSvg,
  exportSpiceNetlist,
  exportLtspiceAsc,
  exportKicadNetlist,
  exportBomCsv,
  exportCplCsv,
  exportJlcpcbBomCsv,
  exportIpcD356,
  exportDxfOutline,
  exportBoardStl,
  exportDrillLegendSvg,
  exportEtchMaskSvg,
  exportInteractiveHtmlBom,
  FAB_PRESETS,
  formatFabRules,
  exportWireCutListCsv,
  exportGerber,
  estimatePowerMa,
  runErc
} from './schematic.ts';
import type { FabPresetId, LogicFmtLike, PcbMaskColor, PcbSurfaceFinish, PosEntry, RectBox, SchematicTheme } from './schematic.ts';
import { getSimCoreWasm } from '../wasm/sim-core-loader.ts';
import { buildZip, downloadBytes } from './zip.ts';
import {
  annotateFindings,
  buildManualTraceSvg,
  buildMarkerOverlaySvg,
  buildSilkLogoSvg,
  buildThermalOverlaySvg,
  buildCurrentFlowOverlaySvg,
  checkPcbRectDrc,
  computeIpc2221Summary
} from './studio-wiring.ts';
import type { AnnotatedFinding, ManualTrace, SilkLogo } from './studio-wiring.ts';
import { componentPowerColor } from './sim-instruments.ts';
import { checkSegmentClearance, detectAcidTraps } from './pcb-tools.ts';
import { CAMERA_PRESETS, cameraPresetForKey, thermalFalseColor } from './viewer3d-tools.ts';
import IndustrialConsole from './IndustrialConsole.tsx';
import LibraryBrowserModal from './LibraryBrowserModal.tsx';
import PcbStudioDock from './PcbStudioDock.tsx';
import PcbTopMenuBar from './PcbTopMenuBar.tsx';
import DesignManagerPanel from './DesignManagerPanel.tsx';
import { PcbTopRuler, PcbLeftRuler } from './PcbRulers.tsx';
import { buildPcbOutline, renderCustomPcbOutlineSvg } from './pcb-custom-shapes.ts';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import PcbGamepadCanvas from './PcbGamepadCanvas.tsx';
import type { GamepadGridSettings, GamepadLayerVisibility } from './PcbGamepadCanvas.tsx';
import PcbInspectorPanel from './PcbInspectorPanel.tsx';
import { GAMEPAD_COMPONENTS, GAMEPAD_TRACES, GAMEPAD_VIAS } from './pcb-gamepad-data.ts';
import type { GamepadComponentSpec } from './pcb-gamepad-data.ts';
import type { CircuitInstance, CircuitWire, ComponentDef, Netlist } from '../types/schemarick.d.ts';

function layoutKey(mode: string, instances: CircuitInstance[]): string {
  const sig = instances.map((i) => i.id + ':' + i.slug).sort().join(',');
  return `schemarick:layout:v1:${mode}:${sig}`;
}

function loadLayout(key: string): Record<string, PosEntry> {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PosEntry>) : {};
  } catch {
    return {};
  }
}

function saveLayout(key: string, pos: Record<string, PosEntry>): void {
  try {
    if (!Object.keys(pos).length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(pos));
  } catch {
    /* ignore quota errors */
  }
}

const MM_PER_PX = 2.54 / 18;

interface SchemPcbViewProps {
  viewMode: 'schematic' | 'pcb';
  setViewMode: (mode: 'breadboard' | 'schematic' | 'pcb') => void;
  instances: CircuitInstance[];
  wires: CircuitWire[];
  nets: Netlist | null | undefined;
  bySlug: Map<string, ComponentDef>;
  L: LogicFmtLike;
  download: (name: string, text: string, type: string) => void;
  onToast: (msg: string) => void;
  activeNet: number | null;
  setActiveNet?: (v: number | null | ((prev: number | null) => number | null)) => void;
  onLayoutChange?: (layout: { schPos: Record<string, PosEntry>; pcbPos: Record<string, PosEntry> }) => void;
}

export default function SchemPcbView({
  viewMode, instances, wires, nets, bySlug, L, download, onToast,
  activeNet, setActiveNet, onLayoutChange
}: SchemPcbViewProps) {
  const [viewZoom, setViewZoom] = useState(1);
  const [pcb3d, setPcb3d] = useState(false);
  const [pcbFlip, setPcbFlip] = useState(false);
  const [snapGrid, setSnapGrid] = useState(4);
  const [showTop, setShowTop] = useState(true);
  const [showBottom, setShowBottom] = useState(true);
  const [showSilk, setShowSilk] = useState(true);
  const [showRatsnest, setShowRatsnest] = useState(false);
  const [maskColor, setMaskColor] = useState<PcbMaskColor>('green');
  const [finish, setFinish] = useState<PcbSurfaceFinish>('enig');
  const [thicknessMm, setThicknessMm] = useState<number>(1.6);
  const [copperOz, setCopperOz] = useState<number>(1);
  const [fabPreset, setFabPreset] = useState<FabPresetId>('jlcpcb');
  const [appIsLight, setAppIsLight] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light'
  );
  const [schemTheme, setSchemTheme] = useState<SchematicTheme>(() =>
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light' ? 'paper' : 'dark'
  );
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const syncTheme = () => {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      setAppIsLight(isLight);
      setSchemTheme((prev) => (prev === 'blueprint' ? prev : (isLight ? 'paper' : 'dark')));
    };
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  const [schemFrame, setSchemFrame] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [measurePts, setMeasurePts] = useState<Array<[number, number]>>([]);
  const [traceTool, setTraceTool] = useState<'none' | 'top' | 'bottom'>('none');
  const [traceStart, setTraceStart] = useState<[number, number] | null>(null);
  const [pcbOrtho, setPcbOrtho] = useState(false);
  const [showThermal, setShowThermal] = useState(false);
  const [thermalFalse, setThermalFalse] = useState(false); // ironbow false-color thermal camera mapping
  const [cam3d, setCam3d] = useState<ReturnType<typeof cameraPresetForKey>>(null); // 3D inspection camera pose preset (null = default tilt)
  useEffect(() => { // Ctrl/Cmd + wheel zooms the schematic/PCB around its center
    const el = svgWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setViewZoom((z) => Math.max(0.5, Math.min(2.5, Math.round((z + (e.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  useEffect(() => { // number keys 1-4 snap the 3D camera to standard inspection angles
    if (!(viewMode === 'pcb' && pcb3d)) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target && (e.target as HTMLElement).tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const pose = cameraPresetForKey(e.key);
      if (pose) setCam3d(pose);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, pcb3d]);
  const [electronFlow, setElectronFlow] = useState(false);
  const [silkLogo, setSilkLogo] = useState<SilkLogo | null>(null);
  const [showMarkers, setShowMarkers] = useState(true);
  const [ipcTempRise, setIpcTempRise] = useState<number>(10);
  const [ipcTraceWidth, setIpcTraceWidth] = useState<number>(0.25);
  const [openMenu, setOpenMenu] = useState<'layers' | 'board' | 'export' | 'options' | 'erc' | null>(null);
  const [indOpen, setIndOpen] = useState(false);
  const [libOpen, setLibOpen] = useState(false);
  const [dmOpen, setDmOpen] = useState(false);
  const [rulerCursor, setRulerCursor] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [outlinePreset, setOutlinePreset] = useState<PcbOutlinePresetId>('gamepad');
  const [gpComponents, setGpComponents] = useState<GamepadComponentSpec[]>(() => GAMEPAD_COMPONENTS.map((c) => ({ ...c })));
  const [gpSelectedId, setGpSelectedId] = useState<string | null>('U2');
  const [gpActiveNetName, setGpActiveNetName] = useState<string | null>(null);
  const [gpCursorMm, setGpCursorMm] = useState<{ x: number; y: number } | null>(null);
  const [gpGrid, setGpGrid] = useState<GamepadGridSettings>({ sizeMm: 1, majorMult: 5, style: 'lines', brightness: 1.0 });
  const [gpLayerFlags, setGpLayerFlags] = useState<GamepadLayerVisibility>({
    topLayer: true,
    bottomLayer: true,
    topSilk: true,
    bottomSilk: true,
    outline: true,
    multiLayer: true,
    doc: true,
    topAsm: true,
    copperPour: true,
    vias: true,
    pads: true,
    tracks: true,
    prefixes: true,
    names: false,
    dimensions: true,
    keepouts: true,
    originAxes: true
  });
  const gpUniqueNets = useMemo(() => {
    const s = new Set<string>();
    gpComponents.forEach((c) => c.pins.forEach((p) => { if (p.net && p.net !== 'NC') s.add(p.net); }));
    GAMEPAD_TRACES.forEach((t) => s.add(t.net));
    return s.size;
  }, [gpComponents]);
  const gpLayersSynced: GamepadLayerVisibility = {
    ...gpLayerFlags,
    topLayer: showTop,
    bottomLayer: showBottom,
    topSilk: showSilk
  };
  const isGamepadStudio = viewMode === 'pcb' && outlinePreset === 'gamepad' && !pcb3d;
  const catalogList = useMemo(() => Array.from(bySlug.values()), [bySlug]);
  const [undoStack, setUndoStack] = useState<Array<{ mode: 'schematic' | 'pcb'; pos: Record<string, PosEntry> }>>([]);
  const schKey = useMemo(() => layoutKey('schematic', instances), [instances]);
  const pcbKey = useMemo(() => layoutKey('pcb', instances), [instances]);
  const traceKey = useMemo(() => layoutKey('traces', instances), [instances]);
  const [manualTraces, setManualTraces] = useState<ManualTrace[]>(() => {
    try { const raw = localStorage.getItem(layoutKey('traces', instances)); return raw ? JSON.parse(raw) : []; } catch { return []; }
  });
  const [schPos, setSchPos] = useState<Record<string, PosEntry>>(() => loadLayout(schKey));
  const [pcbPos, setPcbPos] = useState<Record<string, PosEntry>>(() => loadLayout(pcbKey));
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDocDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [openMenu]);

  useEffect(() => { setSchPos(loadLayout(schKey)); }, [schKey]);
  useEffect(() => { setPcbPos(loadLayout(pcbKey)); }, [pcbKey]);
  useEffect(() => {
    try { const raw = localStorage.getItem(traceKey); setManualTraces(raw ? JSON.parse(raw) : []); } catch { setManualTraces([]); }
  }, [traceKey]);
  useEffect(() => {
    try {
      if (!manualTraces.length) localStorage.removeItem(traceKey);
      else localStorage.setItem(traceKey, JSON.stringify(manualTraces));
    } catch { /* ignore quota */ }
  }, [traceKey, manualTraces]);
  useEffect(() => { saveLayout(schKey, schPos); if (onLayoutChange) onLayoutChange({ schPos, pcbPos }); }, [schKey, schPos, pcbPos, onLayoutChange]);
  useEffect(() => { saveLayout(pcbKey, pcbPos); if (onLayoutChange) onLayoutChange({ schPos, pcbPos }); }, [pcbKey, pcbPos, schPos, onLayoutChange]);

  const posMap = viewMode === 'schematic' ? schPos : pcbPos;
  const setPosMap = viewMode === 'schematic' ? setSchPos : setPcbPos;

  const { svgMarkup, rects } = useMemo(() => {
    const res = viewMode === 'schematic'
      ? renderSchematicSvg(instances, wires, nets, bySlug, L, posMap, true, activeNet, schemTheme, schemFrame)
      : renderPcbSvg(instances, wires, nets, bySlug, L, posMap, true, activeNet, {
          showTop, showBottom, showSilk, showRatsnest, maskColor, finish, thicknessMm, copperOz
        });
    return typeof res === 'string' ? { svgMarkup: res, rects: [] as RectBox[] } : res;
  }, [viewMode, instances, wires, nets, bySlug, L, posMap, activeNet, schemTheme, schemFrame, showTop, showBottom, showSilk, showRatsnest, maskColor, finish, thicknessMm, copperOz]);

  const powerMa = useMemo(() => estimatePowerMa(instances, bySlug), [instances, bySlug]);

  const ipc = useMemo(
    () => computeIpc2221Summary(powerMa, copperOz, ipcTempRise, ipcTraceWidth),
    [powerMa, copperOz, ipcTempRise, ipcTraceWidth]
  );

  const findings: AnnotatedFinding[] = useMemo(() => {
    const ercBase = annotateFindings(runErc(instances, wires, nets, bySlug), instances, nets, rects);
    if (viewMode === 'pcb' && rects && rects.length > 1) {
      const jsDrc = checkPcbRectDrc(rects, 6, MM_PER_PX);
      const wasm = getSimCoreWasm();
      if (wasm && typeof wasm.check_drc_wasm === 'function') {
        try {
          const flat = new Int32Array(rects.length * 4);
          rects.forEach((r, i) => {
            flat[i * 4] = Math.round(r.x);
            flat[i * 4 + 1] = Math.round(r.y);
            flat[i * 4 + 2] = Math.round(r.w);
            flat[i * 4 + 3] = Math.round(r.h);
          });
          const drc = JSON.parse((wasm.check_drc_wasm as any)(flat, 4));
          if (Array.isArray(drc)) {
            drc.forEach((d: any) => {
              ercBase.push({ kind: d.kind || 'warn', source: 'drc', message: String(d.message || d), rule: 'wasm-drc' });
            });
          }
        } catch {
          ercBase.push(...jsDrc);
        }
      } else {
        ercBase.push(...jsDrc);
      }
    }
    if (viewMode === 'pcb' && manualTraces.length) {
      // Trace-geometry DRC in millimetres: segment clearance and acid-trap bends on chained traces.
      const tracesMm = manualTraces.map((t) => ({
        ...t,
        a: { x: t.x1 * MM_PER_PX, y: t.y1 * MM_PER_PX },
        b: { x: t.x2 * MM_PER_PX, y: t.y2 * MM_PER_PX }
      }));
      for (let i = 0; i < tracesMm.length; i++) {
        for (let j = i + 1; j < tracesMm.length; j++) {
          const A = tracesMm[i], B = tracesMm[j];
          if (A.layer !== B.layer) continue;
          const cl = checkSegmentClearance(A.a, A.b, A.widthMm, B.a, B.b, B.widthMm);
          if (!cl.ok) ercBase.push({ kind: 'warn', source: 'drc', rule: 'trace-clearance', message: 'Trace clearance ' + cl.clearanceMm.toFixed(2) + ' mm < 0.15 mm (' + A.id + ' ↔ ' + B.id + ')' });
        }
      }
      const usedT = new Set();
      const chains: Array<Array<{ x: number; y: number }>> = [];
      tracesMm.forEach((t0, i0) => {
        if (usedT.has(i0)) return;
        usedT.add(i0);
        const pts = [t0.a, t0.b];
        let grew = true;
        while (grew) {
          grew = false;
          const last = pts[pts.length - 1];
          for (let j = 0; j < tracesMm.length; j++) {
            if (usedT.has(j) || tracesMm[j].layer !== t0.layer) continue;
            const o = tracesMm[j];
            if (Math.hypot(o.a.x - last.x, o.a.y - last.y) < 0.02) { pts.push(o.b); usedT.add(j); grew = true; break; }
            if (Math.hypot(o.b.x - last.x, o.b.y - last.y) < 0.02) { pts.push(o.a); usedT.add(j); grew = true; break; }
          }
        }
        if (pts.length >= 3) chains.push(pts);
      });
      chains.forEach((pts, ci) => {
        detectAcidTraps(pts).forEach((h) => ercBase.push({ kind: 'info', source: 'drc', rule: 'acid-trap', message: 'Acid trap: ' + h.angleDeg + '° bend (chain ' + (ci + 1) + ', point ' + h.index + ')' }));
      });
    }
    return ercBase;
  }, [viewMode, instances, wires, nets, bySlug, rects, manualTraces, svgMarkup]);

  const displaySvgMarkup = useMemo(() => {
    const extras: string[] = [];
    if (viewMode === 'pcb') {
      const mTraces = buildManualTraceSvg(manualTraces, showTop, showBottom);
      if (mTraces) extras.push(mTraces);
      const logoSvg = buildSilkLogoSvg(silkLogo, showSilk);
      if (logoSvg) extras.push(logoSvg);
      if (showThermal) {
        const thermalSvg = buildThermalOverlaySvg(rects, instances, (watts, rated) => {
          const base = componentPowerColor(watts, rated);
          return thermalFalse ? { ...base, color: thermalFalseColor(base.ratio) } : base;
        });
        if (thermalSvg) extras.push(thermalSvg);
      }
    } else if (viewMode === 'schematic') {
      const flowSvg = buildCurrentFlowOverlaySvg(svgMarkup, electronFlow);
      if (flowSvg) extras.push(flowSvg);
    }
    if (showMarkers) {
      const overlay = buildMarkerOverlaySvg(findings);
      if (overlay) extras.push(overlay);
    }
    if (!extras.length) return svgMarkup;
    return svgMarkup.replace(/<\/svg>\s*$/, extras.join('') + '</svg>');
  }, [svgMarkup, viewMode, manualTraces, showTop, showBottom, silkLogo, showSilk, showThermal, thermalFalse, electronFlow, rects, instances, findings, showMarkers]);

  const ercErrs = findings.filter((f) => f.kind === 'error').length;
  const ercWarns = findings.filter((f) => f.kind === 'warn').length;
  const ercInfos = findings.filter((f) => f.kind === 'info').length;
  const wasmReady = !!getSimCoreWasm();

  const clientToSvg = (clientX: number, clientY: number): [number, number] => {
    const svg = svgWrapRef.current ? svgWrapRef.current.querySelector('svg') : null;
    if (!svg) return [clientX, clientY];
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const sx = vb && r.width > 0 ? vb.width / r.width : 1;
    const sy = vb && r.height > 0 ? vb.height / r.height : 1;
    return [(clientX - r.left) * sx, (clientY - r.top) * sy];
  };

  const onPointerDown = (e: any) => {
    if (viewMode === 'pcb' && traceTool !== 'none') {
      const pt = clientToSvg(e.clientX, e.clientY);
      const sx = Math.round(pt[0] / snapGrid) * snapGrid;
      const sy = Math.round(pt[1] / snapGrid) * snapGrid;
      if (!traceStart) {
        setTraceStart([sx, sy]);
        onToast(`${traceTool === 'top' ? 'F.Cu' : 'B.Cu'} trace start set — click end point.`);
      } else {
        const t: ManualTrace = {
          id: 'mt_' + Date.now().toString(36),
          layer: traceTool,
          widthMm: ipcTraceWidth,
          x1: traceStart[0],
          y1: traceStart[1],
          x2: sx,
          y2: sy
        };
        setManualTraces((prev) => [...prev, t]);
        setTraceStart(null);
        onToast(`Added ${traceTool === 'top' ? 'F.Cu' : 'B.Cu'} trace (${ipcTraceWidth.toFixed(2)} mm).`);
      }
      return;
    }
    if (viewMode === 'pcb' && measuring) {
      const pt = clientToSvg(e.clientX, e.clientY);
      setMeasurePts((prev) => {
        if (prev.length === 1) {
          const dx = Math.abs(pt[0] - prev[0][0]) * MM_PER_PX;
          const dy = Math.abs(pt[1] - prev[0][1]) * MM_PER_PX;
          const dist = Math.hypot(dx, dy);
          onToast(`Distance: ${dist.toFixed(2)} mm (ΔX ${dx.toFixed(2)} mm, ΔY ${dy.toFixed(2)} mm)`);
          return [prev[0], pt];
        }
        return [pt];
      });
      return;
    }
    const netEl = e.target && e.target.closest ? e.target.closest('[data-net]') : null;
    if (netEl && setActiveNet) {
      const n = parseInt(netEl.getAttribute('data-net'), 10);
      if (!Number.isNaN(n)) {
        setActiveNet((prev) => (prev === n ? null : n));
        return;
      }
    }
    if (viewMode === 'pcb' && pcb3d) return;
    const target = e.target && e.target.closest ? e.target.closest('[data-inst]') : null;
    if (!target) {
      if (setActiveNet) setActiveNet(null);
      return;
    }
    const instId = target.getAttribute('data-inst');
    if (!instId) return;
    const rec = rects.find((r) => r.id === instId);
    if (!rec) return;
    e.preventDefault();
    setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]);
    if (svgWrapRef.current && svgWrapRef.current.setPointerCapture) {
      try { svgWrapRef.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    dragRef.current = { id: instId, startX: e.clientX, startY: e.clientY, origX: rec.x, origY: rec.y };
  };

  const onPointerMove = (e: any) => {
    const d = dragRef.current;
    if (!d) return;
    const svg = svgWrapRef.current ? svgWrapRef.current.querySelector('svg') : null;
    let scale = viewZoom;
    if (svg && svg.viewBox && svg.viewBox.baseVal && svg.clientWidth > 0) {
      scale = (svg.clientWidth / svg.viewBox.baseVal.width) * viewZoom || viewZoom;
    }
    const nx = Math.max(20, Math.round((d.origX + (e.clientX - d.startX) / scale) / snapGrid) * snapGrid);
    const ny = Math.max(36, Math.round((d.origY + (e.clientY - d.startY) / scale) / snapGrid) * snapGrid);
    setPosMap((prev) => ({ ...prev, [d.id]: { x: nx, y: ny } }));
  };

  const endDrag = () => { dragRef.current = null; };

  const undoLayout = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((s) => s.slice(0, -1));
    if (last.mode === 'schematic') setSchPos(last.pos);
    else setPcbPos(last.pos);
  };

  useEffect(() => { setOpenMenu(null); }, [viewMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target && (e.target as HTMLElement).tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoLayout();
      } else if (e.key === '+' || e.key === '=') {
        setViewZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100));
      } else if (e.key === '-') {
        setViewZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
      } else if (e.key === '0') {
        setViewZoom(1);
      } else if (e.key.toLowerCase() === 'g') {
        setSnapGrid((g) => (g === 4 ? 10 : g === 10 ? 20 : 4));
      } else if (e.key === 'Escape') {
        if (openMenu) setOpenMenu(null);
        else if (measuring) { setMeasuring(false); setMeasurePts([]); }
        else if (setActiveNet) setActiveNet(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const measureText = measurePts.length === 2
    ? `${(Math.hypot(measurePts[1][0] - measurePts[0][0], measurePts[1][1] - measurePts[0][1]) * MM_PER_PX).toFixed(2)} mm`
    : measurePts.length === 1 ? 'Pick 2nd point…' : 'Pick 1st point…';

  const powerCol = powerMa > 500 ? '#ff5f56' : powerMa > 350 ? '#ff9f0a' : '#64d2ff';
  const boardStyle = (viewMode === 'pcb' && pcb3d)
    ? {
        transform: `${pcbOrtho ? '' : 'perspective(1200px) '}rotateX(${cam3d ? Math.max(0, 90 - cam3d.elevationDeg) : 44}deg) rotateZ(${cam3d ? -cam3d.azimuthDeg : -12}deg) scale(${viewZoom * 0.9 * (cam3d ? 140 / cam3d.distanceMm : 1)})${pcbFlip ? ' scaleX(-1)' : ''}`,
        transformOrigin: 'center center',
        borderRadius: 15,
        overflow: 'hidden',
        boxShadow: '0 6px 0 #1e293b, 0 18px 0 #0a2615, 0 42px 68px rgba(0,0,0,.78)',
        transition: 'transform .35s ease, box-shadow .35s ease'
      }
    : {
        transform: viewMode === 'pcb' && pcbFlip ? 'scaleX(-1)' : 'none',
        transformOrigin: 'center center',
        width: `${viewZoom * 100}%`,
        height: `${viewZoom * 100}%`,
        transition: 'width .2s ease, height .2s ease'
      };

  const menuStyle: CSSProperties = {
    position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 50,
    minWidth: 204, padding: 8, borderRadius: 10,
    background: 'var(--surface-1)', border: '1px solid var(--stroke-strong)',
    boxShadow: '0 14px 36px rgba(0,0,0,.58)',
    display: 'flex', flexDirection: 'column', gap: 4
  };
  const menuHdrStyle: CSSProperties = {
    fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase',
    color: '#64748b', padding: '4px 6px 2px'
  };
  const menuItemStyle: CSSProperties = {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    width: '100%', padding: '5px 8px', borderRadius: 6, border: 'none',
    background: 'transparent', color: 'var(--text-1)', fontSize: 12, textAlign: 'left', cursor: 'pointer'
  };
  const dividerStyle: CSSProperties = {
    width: 1, height: 18, background: 'rgba(255,255,255,.1)', flexShrink: 0
  };

  const exportPng = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const vbMatch = svgMarkup.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
      const w = vbMatch ? parseFloat(vbMatch[1]) : 800;
      const h = vbMatch ? parseFloat(vbMatch[2]) : 500;
      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (viewMode === 'pcb' && pcbFlip) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((png) => {
          if (png) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(png);
            a.download = `schemarick-${viewMode}${viewMode === 'pcb' && pcbFlip ? '-bottom' : ''}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            onToast(`Exported high-DPI ${viewMode} PNG (${canvas.width}×${canvas.height}).`);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); onToast('PNG export failed.'); };
    img.src = url;
  };

  const exportGerberZip = () => {
    const g = exportGerber(instances, wires, bySlug, pcbPos);
    const zipBytes = buildZip([
      { name: 'schemarick-top.gtl', content: g.gerber },
      { name: 'schemarick-bottom.gbl', content: g.bottom },
      { name: 'schemarick-top-mask.gts', content: g.topMask },
      { name: 'schemarick-bottom-mask.gbs', content: g.bottomMask },
      { name: 'schemarick-top-paste.gtp', content: g.topPaste },
      { name: 'schemarick-bottom-paste.gbp', content: g.bottomPaste },
      { name: 'schemarick-silk.gto', content: g.silk },
      { name: 'schemarick-bottom-silk.gbo', content: g.bottomSilk },
      { name: 'schemarick-outline.gko', content: g.outline },
      { name: 'schemarick-drill-PTH.drl', content: g.drill },
      { name: 'schemarick-drill-NPTH.drl', content: g.drillNpth },
      { name: 'schemarick-test.ipc', content: exportIpcD356(instances, nets, bySlug, pcbPos) },
      { name: 'schemarick-drill-legend.svg', content: exportDrillLegendSvg(instances, wires, bySlug, pcbPos) },
      { name: 'etch-top-1to1.svg', content: exportEtchMaskSvg(instances, wires, bySlug, pcbPos, 'top') },
      { name: 'etch-bottom-mirrored-1to1.svg', content: exportEtchMaskSvg(instances, wires, bySlug, pcbPos, 'bottom') }
    ]);
    downloadBytes('schemarick-gerber.zip', zipBytes);
    onToast(`Exported schemarick-gerber.zip (15 files · ${g.drillCount} PTH + ${g.npthCount} NPTH + IPC + Legend + 1:1 Etch).`);
  };

  const exportFabZip = () => {
    const g = exportGerber(instances, wires, bySlug, pcbPos);
    const bom = exportJlcpcbBomCsv(instances, bySlug, L);
    const cpl = exportCplCsv(instances, bySlug, L, pcbPos);
    const zipBytes = buildZip([
      { name: 'gerbers/schemarick-top.gtl', content: g.gerber },
      { name: 'gerbers/schemarick-bottom.gbl', content: g.bottom },
      { name: 'gerbers/schemarick-top-mask.gts', content: g.topMask },
      { name: 'gerbers/schemarick-bottom-mask.gbs', content: g.bottomMask },
      { name: 'gerbers/schemarick-top-paste.gtp', content: g.topPaste },
      { name: 'gerbers/schemarick-bottom-paste.gbp', content: g.bottomPaste },
      { name: 'gerbers/schemarick-silk.gto', content: g.silk },
      { name: 'gerbers/schemarick-bottom-silk.gbo', content: g.bottomSilk },
      { name: 'gerbers/schemarick-outline.gko', content: g.outline },
      { name: 'gerbers/schemarick-drill-PTH.drl', content: g.drill },
      { name: 'gerbers/schemarick-drill-NPTH.drl', content: g.drillNpth },
      { name: 'bom-jlcpcb.csv', content: bom },
      { name: 'cpl-jlcpcb.csv', content: cpl },
      { name: 'design-rules.txt', content: formatFabRules(fabPreset, thicknessMm, copperOz) }
    ]);
    downloadBytes(`schemarick-${fabPreset}.zip`, zipBytes);
    onToast(`Exported schemarick-${fabPreset}.zip (Gerbers + BOM + CPL + ${FAB_PRESETS[fabPreset].label} rules).`);
  };

  return (
    <div role="region" aria-label={viewMode === 'schematic' ? 'Schematic view' : 'PCB preview'}
      style={{
        position: 'absolute', inset: 0, zIndex: 25,
        background: viewMode === 'schematic'
          ? (schemTheme === 'paper' ? '#eef1f5' : schemTheme === 'blueprint' ? '#072a4c' : '#0b0f14')
          : (appIsLight ? '#e8edf3' : '#0b0f14'),
        display: 'flex', flexDirection: 'column'
      }}>
      <div ref={barRef} style={{
        display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 4, padding: '6px 8px', minHeight: 42,
        borderBottom: '1px solid var(--stroke)', background: 'var(--bg-window)',
        fontSize: 11.5, position: 'relative', zIndex: 30, overflow: 'visible'
      }}>
        <b style={{ whiteSpace: 'nowrap' }}>{viewMode === 'schematic' ? 'Schematic' : 'PCB'}</b>
        {!(viewMode === 'pcb' && (pcb3d || traceTool !== 'none')) && (
          <span className="muted mono" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
            {instances.length}p · {wires.length}t
          </span>
        )}
        <span className="mono" title={`Estimated active current draw vs 500 mA USB limit · ${wasmReady ? 'Rust/WASM solver' : 'JS solver'}`}
          style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 6, background: 'rgba(148,163,184,.1)', color: powerCol, whiteSpace: 'nowrap' }}>
          ~{powerMa} mA
        </span>
        {viewMode === 'pcb' && (
          <button
            type="button"
            className="mono"
            onClick={() => setOpenMenu((m) => (m === 'board' ? null : 'board'))}
            title={`IPC-2221 (${copperOz} oz, ΔT ${ipcTempRise}°C): theoretical min ${ipc.minWidthMm.toFixed(3)} mm · rec ${ipc.recommendedWidthMm.toFixed(2)} mm · ${ipc.traceWidthMm.toFixed(2)} mm trace carries ${ipc.traceCapacityA.toFixed(2)} A`}
            style={{
              fontSize: 10.5,
              padding: '2px 6px',
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              background: ipc.status === 'under' ? 'rgba(255,95,86,.18)' : ipc.status === 'tight' ? 'rgba(255,159,10,.16)' : 'rgba(48,209,88,.14)',
              color: ipc.status === 'under' ? '#ff5f56' : ipc.status === 'tight' ? '#ff9f0a' : '#30d158'
            }}
          >
            ≥{ipc.recommendedWidthMm.toFixed(2)}mm
          </button>
        )}
        {!(viewMode === 'pcb' && (pcb3d || traceTool !== 'none')) && (
          <span className="mono" title={wasmReady ? 'Rust/WASM sim-core active' : 'Pure-JS fallback solver active'}
            style={{ fontSize: 10, padding: '1px 5px', borderRadius: 5, background: wasmReady ? 'rgba(48,209,88,.14)' : 'rgba(148,163,184,.12)', color: wasmReady ? '#30d158' : '#9aa3b2', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {wasmReady ? 'WASM' : 'JS'}
          </span>
        )}
        {viewMode === 'schematic' && (
          <button type="button" className="mono" onClick={() => setElectronFlow((v) => !v)}
            title="Toggle conventional current (+→−) vs electron flow (−→+)"
            style={{ fontSize: 10, padding: '1px 6px', borderRadius: 5, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, background: electronFlow ? 'rgba(191,90,242,.2)' : 'rgba(148,163,184,.12)', color: electronFlow ? '#bf5af2' : '#9aa3b2' }}>
            {electronFlow ? 'e⁻ −→+' : 'I +→−'}
          </button>
        )}
        {viewMode === 'pcb' && traceTool !== 'none' && (
          <button type="button" className="mono" onClick={() => { setTraceTool('none'); setTraceStart(null); }}
            title="Click to exit manual trace drawing"
            style={{ fontSize: 10, padding: '1px 5px', borderRadius: 5, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, background: traceTool === 'top' ? 'rgba(249,115,22,.22)' : 'rgba(56,189,248,.22)', color: traceTool === 'top' ? '#fb923c' : '#7dd3fc' }}>
            {traceTool === 'top' ? 'F.Cu' : 'B.Cu'} {traceStart ? 'end' : 'pt'} ×
          </button>
        )}
        {viewMode === 'pcb' && measuring && (
          <span className="mono" style={{ fontSize: 11, padding: '2px 7px', borderRadius: 6, background: 'rgba(255,214,10,.16)', color: '#ffd60a', whiteSpace: 'nowrap' }}>
            {measureText}
          </span>
        )}
        {activeNet != null && (
          <button type="button" className="btn btn-sm mono" onClick={() => setActiveNet && setActiveNet(null)} title="Clear highlighted net"
            style={{ background: 'rgba(56,189,248,.16)', color: '#7dd3fc', borderColor: 'rgba(56,189,248,.35)', whiteSpace: 'nowrap' }}>
            N{activeNet} ×
          </button>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <button type="button" className="btn btn-sm" style={{ whiteSpace: 'nowrap', padding: '4px 7px' }} onClick={() => setViewZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))} title="Zoom out (−)">−</button>
          <button type="button" className="btn btn-sm mono" onClick={() => setViewZoom(1)} title="Reset zoom to 100% (0) · Ctrl+scroll to zoom" style={{ minWidth: 44, whiteSpace: 'nowrap', padding: '4px 6px' }}>{Math.round(viewZoom * 100)}%</button>
          <button type="button" className="btn btn-sm" style={{ whiteSpace: 'nowrap', padding: '4px 7px' }} onClick={() => setViewZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))} title="Zoom in (+)">+</button>
          <button type="button" className="btn btn-sm" style={{ whiteSpace: 'nowrap', padding: '4px 6px' }} disabled={!undoStack.length} onClick={undoLayout} title="Undo last layout move (Ctrl+Z)" aria-label="Undo">{viewMode === 'pcb' ? '↺' : 'Undo'}</button>
          <button type="button" className={'btn btn-sm' + (indOpen ? ' btn-active-soft' : '')} style={{ whiteSpace: 'nowrap', padding: '4px 8px' }} onClick={() => setIndOpen(true)} title="Open Industrial Engineering Console">Eng</button>
          <button type="button" className={'btn btn-sm' + (libOpen ? ' btn-active-soft' : '')} style={{ whiteSpace: 'nowrap', padding: '4px 8px' }} onClick={() => setLibOpen(true)} title="Open Component Library Browser">Lib</button>
          <button type="button" className={'btn btn-sm' + (dmOpen ? ' btn-active-soft' : '')} style={{ whiteSpace: 'nowrap', padding: '4px 8px' }} onClick={() => setDmOpen((v) => !v)} title="Toggle Design Manager">DM</button>

          <span style={dividerStyle} />

          {viewMode === 'schematic' && (
            <div style={{ position: 'relative' }}>
              <button type="button" className={'btn btn-sm' + (openMenu === 'options' ? ' btn-active-soft' : '')}
                style={{ whiteSpace: 'nowrap', padding: '4px 8px' }}
                aria-expanded={openMenu === 'options'} onClick={() => setOpenMenu((m) => (m === 'options' ? null : 'options'))}>
                View ▾
              </button>
              {openMenu === 'options' && (
                <div style={menuStyle}>
                  <div style={menuHdrStyle}>Theme</div>
                  <select aria-label="Schematic theme" className="btn btn-sm" value={schemTheme}
                    onChange={(e: any) => setSchemTheme(e.target.value as SchematicTheme)}
                    style={{ width: '100%', padding: '4px 6px', cursor: 'pointer' }}>
                    <option value="dark">Dark</option>
                    <option value="paper">Paper</option>
                    <option value="blueprint">Blueprint</option>
                  </select>
                  <button type="button" style={menuItemStyle} onClick={() => setSchemFrame((v) => !v)}>
                    <span>Border Frame</span><span className="mono muted">{schemFrame ? 'On' : 'Off'}</span>
                  </button>
                  <button type="button" style={menuItemStyle} onClick={() => setElectronFlow((v) => !v)}>
                    <span>Current Flow</span><span className="mono muted">{electronFlow ? 'e⁻ (−→+)' : 'Conv (+→−)'}</span>
                  </button>
                  <div style={menuHdrStyle}>Layout</div>
                  <button type="button" style={menuItemStyle} onClick={() => setSnapGrid((g) => (g === 4 ? 10 : g === 10 ? 20 : 4))}>
                    <span>Snap Grid</span><span className="mono muted">{snapGrid}px</span>
                  </button>
                  <button type="button" style={menuItemStyle} onClick={() => { setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]); setPosMap({}); setOpenMenu(null); onToast('Auto-layout reset.'); }}>
                    <span>Reset Auto-Layout</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {viewMode === 'pcb' && (
            <>
              <div style={{ position: 'relative' }}>
                <button type="button" className={'btn btn-sm' + (openMenu === 'layers' ? ' btn-active-soft' : '')}
                  style={{ whiteSpace: 'nowrap', padding: '4px 8px' }}
                  aria-expanded={openMenu === 'layers'} onClick={() => setOpenMenu((m) => (m === 'layers' ? null : 'layers'))}>
                  Layers ▾
                </button>
                {openMenu === 'layers' && (
                  <div style={menuStyle}>
                    <div style={menuHdrStyle}>Visibility</div>
                    <button type="button" style={menuItemStyle} onClick={() => setShowTop((v) => !v)}>
                      <span>Top Copper</span><span className="mono muted">{showTop ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setShowBottom((v) => !v)}>
                      <span>Bottom Copper</span><span className="mono muted">{showBottom ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setShowSilk((v) => !v)}>
                      <span>Silkscreen</span><span className="mono muted">{showSilk ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setShowRatsnest((v) => !v)}>
                      <span>Ratsnest</span><span className="mono muted">{showRatsnest ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setShowThermal((v) => !v)}>
                      <span>Thermal Map</span><span className="mono muted">{showThermal ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setThermalFalse((v) => !v)}>
                      <span>Thermal False Color</span><span className="mono muted">{thermalFalse ? 'On' : 'Off'}</span>
                    </button>
                    <div style={menuHdrStyle}>Manual Traces</div>
                    <button type="button" style={menuItemStyle} onClick={() => { setTraceTool((t) => (t === 'top' ? 'none' : 'top')); setTraceStart(null); setOpenMenu(null); }}>
                      <span>Draw F.Cu (Top)</span><span className="mono muted">{traceTool === 'top' ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setTraceTool((t) => (t === 'bottom' ? 'none' : 'bottom')); setTraceStart(null); setOpenMenu(null); }}>
                      <span>Draw B.Cu (Bot)</span><span className="mono muted">{traceTool === 'bottom' ? 'On' : 'Off'}</span>
                    </button>
                    {manualTraces.length > 0 && (
                      <button type="button" style={menuItemStyle} onClick={() => { setManualTraces([]); setTraceStart(null); onToast('Manual traces cleared.'); }}>
                        <span>Clear Traces ({manualTraces.length})</span><span className="mono muted">×</span>
                      </button>
                    )}
                    <div style={menuHdrStyle}>Tools</div>
                    <button type="button" style={menuItemStyle} onClick={() => { setMeasuring((v) => !v); setMeasurePts([]); setOpenMenu(null); }}>
                      <span>Measure (mm)</span><span className="mono muted">{measuring ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setPcbFlip((v) => !v)}>
                      <span>Flip Bottom</span><span className="mono muted">{pcbFlip ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setPcb3d((v) => !v)}>
                      <span>3D Preview</span><span className="mono muted">{pcb3d ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setPcbOrtho((v) => !v)}>
                      <span>3D Projection</span><span className="mono muted">{pcbOrtho ? 'Ortho' : 'Persp'}</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => setSnapGrid((g) => (g === 4 ? 10 : g === 10 ? 20 : 4))}>
                      <span>Snap Grid</span><span className="mono muted">{snapGrid}px</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]); setPosMap({}); setOpenMenu(null); onToast('Auto-layout reset.'); }}>
                      <span>Reset Auto-Layout</span>
                    </button>
                  </div>
                )}
              </div>

              <div style={{ position: 'relative' }}>
                <button type="button" className={'btn btn-sm' + (openMenu === 'board' ? ' btn-active-soft' : '')}
                  style={{ whiteSpace: 'nowrap', padding: '4px 8px' }}
                  aria-expanded={openMenu === 'board'} onClick={() => setOpenMenu((m) => (m === 'board' ? null : 'board'))}>
                  Board ▾
                </button>
                {openMenu === 'board' && (
                  <div style={{ ...menuStyle, minWidth: 216, gap: 6 }}>
                    <div style={menuHdrStyle}>Fabrication Spec</div>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Mask</span>
                      <select aria-label="Solder mask color" className="btn btn-sm" value={maskColor} onChange={(e: any) => setMaskColor(e.target.value as PcbMaskColor)} style={{ width: 108, padding: '2px 4px' }}>
                        <option value="green">Green</option>
                        <option value="black">Black</option>
                        <option value="matte">Matte Blk</option>
                        <option value="white">White</option>
                        <option value="red">Red</option>
                        <option value="blue">Blue</option>
                        <option value="purple">Purple</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Finish</span>
                      <select aria-label="Surface finish" className="btn btn-sm" value={finish} onChange={(e: any) => setFinish(e.target.value as PcbSurfaceFinish)} style={{ width: 108, padding: '2px 4px' }}>
                        <option value="enig">ENIG</option>
                        <option value="hasl">HASL</option>
                        <option value="osp">OSP</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Thickness</span>
                      <select aria-label="Board thickness" className="btn btn-sm" value={thicknessMm} onChange={(e: any) => setThicknessMm(parseFloat(e.target.value))} style={{ width: 108, padding: '2px 4px' }}>
                        <option value="0.8">0.8 mm</option>
                        <option value="1.0">1.0 mm</option>
                        <option value="1.2">1.2 mm</option>
                        <option value="1.6">1.6 mm</option>
                        <option value="2.0">2.0 mm</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Copper</span>
                      <select aria-label="Copper weight" className="btn btn-sm" value={copperOz} onChange={(e: any) => setCopperOz(parseFloat(e.target.value))} style={{ width: 108, padding: '2px 4px' }}>
                        <option value="0.5">0.5 oz</option>
                        <option value="1">1 oz</option>
                        <option value="2">2 oz</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Fab Preset</span>
                      <select aria-label="Fab house preset" className="btn btn-sm" value={fabPreset} onChange={(e: any) => {
                        const id = e.target.value as FabPresetId;
                        setFabPreset(id);
                        const fp = FAB_PRESETS[id];
                        setMaskColor(fp.mask);
                        setFinish(fp.finish);
                        onToast(`${fp.label} rules applied: trace ≥ ${fp.minTraceMm}mm, drill ≥ ${fp.minDrillMm}mm.`);
                      }} style={{ width: 108, padding: '2px 4px' }}>
                        <option value="jlcpcb">JLCPCB</option>
                        <option value="oshpark">OSH Park</option>
                        <option value="pcbway">PCBWay</option>
                        <option value="aisler">AISLER</option>
                      </select>
                    </label>
                    <div style={{ height: 1, background: 'rgba(255,255,255,.08)', margin: '2px 0' }} />
                    <div style={menuHdrStyle}>IPC-2221 Trace Width</div>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Temp Rise</span>
                      <select aria-label="IPC-2221 temperature rise" className="btn btn-sm" value={ipcTempRise} onChange={(e: any) => setIpcTempRise(parseFloat(e.target.value))} style={{ width: 108, padding: '2px 4px' }}>
                        <option value="10">10 °C</option>
                        <option value="20">20 °C</option>
                        <option value="30">30 °C</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#cbd5e1', padding: '0 4px' }}>
                      <span>Trace (mm)</span>
                      <input aria-label="Trace width in millimeters" className="btn btn-sm mono" type="number" min="0.1" max="5" step="0.05" value={ipcTraceWidth}
                        onChange={(e: any) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 0.1) setIpcTraceWidth(v); }}
                        style={{ width: 108, padding: '2px 6px', textAlign: 'right' }} />
                    </label>
                    <div className="mono" style={{ fontSize: 10.5, lineHeight: 1.45, padding: '6px 8px', borderRadius: 6, background: 'var(--surface-2)', color: 'var(--text-1)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Load</span><span>{ipc.currentA.toFixed(2)} A</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>IPC min</span><span>{ipc.minWidthMm.toFixed(3)} mm</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rec. (+20%)</span><span>{ipc.recommendedWidthMm.toFixed(2)} mm</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: ipc.status === 'under' ? '#ff5f56' : ipc.status === 'tight' ? '#ff9f0a' : '#30d158' }}>
                        <span>Capacity</span><span>{ipc.traceCapacityA.toFixed(2)} A</span>
                      </div>
                    </div>
                    <div style={{ height: 1, background: 'rgba(255,255,255,.08)', margin: '2px 0' }} />
                    <div style={menuHdrStyle}>Silkscreen Logo</div>
                    <button type="button" style={menuItemStyle} onClick={() => logoInputRef.current && logoInputRef.current.click()}>
                      <span>Import PNG/SVG Logo</span><span className="mono muted">{silkLogo ? 'Replace' : 'Add'}</span>
                    </button>
                    {silkLogo && (
                      <button type="button" style={menuItemStyle} onClick={() => { setSilkLogo(null); onToast('Silkscreen logo removed.'); }}>
                        <span>Remove Logo</span><span className="mono muted">×</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button type="button" className={'btn btn-sm' + (pcb3d ? ' btn-active-soft' : '')} style={{ whiteSpace: 'nowrap', padding: '4px 8px' }} aria-pressed={pcb3d} onClick={() => setPcb3d((v) => !v)} title="Toggle isometric 3D board preview">3D</button>
              {pcb3d && (
                <button type="button" className="btn btn-sm mono" style={{ whiteSpace: 'nowrap', padding: '4px 6px', fontSize: 10.5 }} onClick={() => setPcbOrtho((v) => !v)} title="Toggle perspective vs orthographic 3D projection">
                  {pcbOrtho ? 'Ortho' : 'Persp'}
                </button>
              )}
              {pcb3d && (['top', 'iso', 'front', 'bottom'] as const).map((k) => (
                <button key={k} type="button" className={'btn btn-sm mono' + (cam3d === CAMERA_PRESETS[k] ? ' btn-active-soft' : '')} style={{ whiteSpace: 'nowrap', padding: '4px 6px', fontSize: 10.5 }}
                  title={'Camera: ' + CAMERA_PRESETS[k].name}
                  onClick={() => setCam3d(cam3d === CAMERA_PRESETS[k] ? null : CAMERA_PRESETS[k])}>
                  {CAMERA_PRESETS[k].name.slice(0, 3)}
                </button>
              ))}
            </>
          )}

          <span style={dividerStyle} />

          <div style={{ position: 'relative' }}>
            <button type="button" className={'btn btn-sm' + (ercErrs ? ' btn-danger' : (openMenu === 'erc' ? ' btn-active-soft' : ''))}
              style={{ whiteSpace: 'nowrap', padding: '4px 8px' }}
              aria-expanded={openMenu === 'erc'}
              title="Open ERC/DRC findings and marker controls"
              onClick={() => setOpenMenu((m) => (m === 'erc' ? null : 'erc'))}>
              {viewMode === 'pcb' ? 'DRC' : 'ERC'}: {findings.length ? findings.length : 'OK'} ▾
            </button>
            {openMenu === 'erc' && (
              <div role="dialog" aria-label="ERC and DRC findings" style={{ ...menuStyle, minWidth: 288, maxWidth: 340, maxHeight: 320, overflowY: 'auto' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px 4px' }}>
                  <span style={{ ...menuHdrStyle, padding: 0 }}>
                    {ercErrs} err · {ercWarns} warn · {ercInfos} info
                  </span>
                  <button type="button" className="btn btn-sm" onClick={() => setShowMarkers((v) => !v)} style={{ padding: '2px 7px', fontSize: 10.5 }}>
                    Markers: {showMarkers ? 'On' : 'Off'}
                  </button>
                </div>
                {!findings.length ? (
                  <div style={{ fontSize: 12, color: '#30d158', padding: '10px 8px', background: 'rgba(48,209,88,.08)', borderRadius: 6 }}>
                    All ERC/DRC checks passed — 0 issues found.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {findings.map((f, i) => {
                      const col = f.kind === 'error' ? 'var(--red)' : f.kind === 'warn' ? 'var(--orange)' : 'var(--accent-bright)';
                      return (
                        <div key={i} style={{ display: 'flex', gap: 7, alignItems: 'flex-start', padding: '6px 8px', borderRadius: 6, background: 'var(--surface-2)', fontSize: 11.5, lineHeight: 1.35 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: col, marginTop: 4, flexShrink: 0 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                              <span className="mono" style={{ fontSize: 9.5, textTransform: 'uppercase', color: col, fontWeight: 700 }}>{f.source}</span>
                              {f.rule && <span className="muted mono" style={{ fontSize: 9.5 }}>{f.rule}</span>}
                            </div>
                            <div style={{ color: 'var(--text-1)' }}>{f.message}</div>
                          </div>
                          {f.net != null && setActiveNet && (
                            <button type="button" className="btn btn-sm mono" onClick={() => { setActiveNet(f.net as number); setOpenMenu(null); }}
                              style={{ padding: '1px 5px', fontSize: 10, flexShrink: 0 }}>
                              N{f.net}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }}>
            <button type="button" className={'btn btn-sm btn-primary'}
              style={{ whiteSpace: 'nowrap', padding: '4px 9px' }}
              aria-expanded={openMenu === 'export'} onClick={() => setOpenMenu((m) => (m === 'export' ? null : 'export'))}>
              Export ▾
            </button>
            {openMenu === 'export' && (
              <div style={{ ...menuStyle, minWidth: 210 }}>
                <div style={menuHdrStyle}>Image</div>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download(`schemarick-${viewMode}.svg`, svgMarkup, 'image/svg+xml'); onToast(`Exported ${viewMode} SVG.`); }}>
                  <span>Vector SVG</span><span className="mono muted">.svg</span>
                </button>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); exportPng(); }}>
                  <span>High-DPI PNG (3×)</span><span className="mono muted">.png</span>
                </button>

                {viewMode === 'pcb' && (
                  <>
                    <div style={menuHdrStyle}>Fabrication</div>
                    <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); exportGerberZip(); }}>
                      <span>Gerber + Drills (15)</span><span className="mono muted">.zip</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); exportFabZip(); }}>
                      <span>Fab Pack ({FAB_PRESETS[fabPreset].label})</span><span className="mono muted">.zip</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-cpl.csv', exportCplCsv(instances, bySlug, L, pcbPos), 'text/csv'); onToast('Exported Pick-and-Place CPL (.csv).'); }}>
                      <span>Pick-and-Place CPL</span><span className="mono muted">.csv</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-outline.dxf', exportDxfOutline(instances, bySlug, pcbPos), 'application/dxf'); onToast('Exported mechanical outline (.dxf).'); }}>
                      <span>Outline DXF</span><span className="mono muted">.dxf</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-board.stl', exportBoardStl(instances, bySlug, pcbPos, thicknessMm), 'model/stl'); onToast(`Exported 3D PCB slab (.stl, ${thicknessMm.toFixed(1)}mm thick).`); }}>
                      <span>3D Board Slab</span><span className="mono muted">.stl</span>
                    </button>
                    <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-ibom.html', exportInteractiveHtmlBom(instances, bySlug, L), 'text/html'); onToast('Exported interactive HTML BOM checklist.'); }}>
                      <span>Interactive BOM</span><span className="mono muted">.html</span>
                    </button>
                  </>
                )}

                <div style={menuHdrStyle}>Netlists & Lists</div>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv'); onToast('Exported Bill of Materials (.csv).'); }}>
                  <span>Bill of Materials</span><span className="mono muted">.csv</span>
                </button>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-wire-cutlist.csv', exportWireCutListCsv(instances, wires), 'text/csv'); onToast('Exported jumper-wire cut list (.csv).'); }}>
                  <span>Wire Cut List</span><span className="mono muted">.csv</span>
                </button>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-circuit.net', exportKicadNetlist(instances, nets, bySlug, L), 'text/plain'); onToast('Exported KiCad netlist (.net).'); }}>
                  <span>KiCad Netlist</span><span className="mono muted">.net</span>
                </button>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-circuit.cir', exportSpiceNetlist(instances, nets, bySlug), 'text/plain'); onToast('Exported SPICE netlist (.cir).'); }}>
                  <span>SPICE Netlist</span><span className="mono muted">.cir</span>
                </button>
                <button type="button" style={menuItemStyle} onClick={() => { setOpenMenu(null); download('schemarick-circuit.asc', exportLtspiceAsc(instances, bySlug, L, schPos), 'text/plain'); onToast('Exported LTspice schematic (.asc).'); }}>
                  <span>LTspice Schematic</span><span className="mono muted">.asc</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <input
        ref={logoInputRef}
        type="file"
        accept=".png,.svg,.jpg,.jpeg,.webp"
        hidden
        onChange={(e: any) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setSilkLogo({ dataUrl: reader.result, x: 24, y: 24, size: 42 });
              setShowSilk(true);
              onToast(`Imported silkscreen logo: ${f.name}`);
            }
          };
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
      />
      <PcbTopMenuBar
        viewMode={viewMode}
        onUndo={undoLayout}
        onZoomIn={() => setViewZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
        onZoomOut={() => setViewZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
        onZoomReset={() => setViewZoom(1)}
        onToggle3d={() => { if (viewMode === 'pcb') setPcb3d((v) => !v); }}
        onToggleMeasure={() => setMeasuring((v) => !v)}
        onToggleTopTrace={() => setTraceTool((t) => (t === 'top' ? 'none' : 'top'))}
        onToggleBottomTrace={() => setTraceTool((t) => (t === 'bottom' ? 'none' : 'bottom'))}
        onToggleDesignManager={() => setDmOpen((v) => !v)}
        onOpenLibrary={() => setLibOpen(true)}
        onOpenIndustrial={() => setIndOpen(true)}
        onExportGerberZip={exportGerberZip}
        onExportBom={() => download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv')}
        onExportCpl={() => download('schemarick-cpl.csv', exportCplCsv(instances, bySlug, L, pcbPos), 'text/csv')}
        onImportLogo={() => logoInputRef.current?.click()}
        onResetLayout={() => { setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]); setPosMap({}); onToast('Auto-layout reset.'); }}
      />
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {viewMode === 'pcb' && !pcb3d && (
          <PcbStudioDock
            traceTool={traceTool}
            setTraceTool={setTraceTool}
            measuring={measuring}
            setMeasuring={setMeasuring}
            showTop={showTop}
            setShowTop={setShowTop}
            showBottom={showBottom}
            setShowBottom={setShowBottom}
            showSilk={showSilk}
            setShowSilk={setShowSilk}
            showRatsnest={showRatsnest}
            setShowRatsnest={setShowRatsnest}
            outlinePreset={outlinePreset}
            setOutlinePreset={setOutlinePreset}
            onImportLogo={() => logoInputRef.current?.click()}
            darkStudio={isGamepadStudio}
            onLayerExtraChange={(extra) => setGpLayerFlags((prev) => ({
              ...prev,
              bottomSilk: extra.bottomSilk ?? prev.bottomSilk,
              outline: extra.outline ?? prev.outline,
              multiLayer: extra.multi ?? prev.multiLayer,
              doc: extra.doc ?? prev.doc,
              topAsm: extra.topAsm ?? prev.topAsm
            }))}
            onObjectVisChange={(obj) => setGpLayerFlags((prev) => ({
              ...prev,
              prefixes: obj.prefix?.visible ?? prev.prefixes,
              names: obj.name?.visible ?? prev.names,
              tracks: obj.track?.visible ?? prev.tracks,
              pads: obj.pad?.visible ?? prev.pads,
              vias: obj.via?.visible ?? prev.vias,
              copperPour: obj.copperArea?.visible ?? prev.copperPour
            }))}
          />
        )}
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <PcbTopRuler widthPx={1400} mmPerPx={MM_PER_PX} zoom={viewZoom} cursorX={rulerCursor.x} />
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <PcbLeftRuler heightPx={900} mmPerPx={MM_PER_PX} zoom={viewZoom} cursorY={rulerCursor.y} />
            {isGamepadStudio ? (
              <div
                ref={svgWrapRef}
                onMouseMove={(e: { clientX: number; clientY: number }) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  if (rect) setRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                }}
                onMouseLeave={() => setRulerCursor({ x: null, y: null })}
                style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: '#090909' }}
              >
                <PcbGamepadCanvas
                  components={gpComponents}
                  selectedId={gpSelectedId}
                  onSelectComponent={setGpSelectedId}
                  activeNetName={gpActiveNetName}
                  onSelectNet={setGpActiveNetName}
                  layers={gpLayersSynced}
                  grid={gpGrid}
                  maskColorOverride={maskColor === 'blue' ? '#0038a8' : maskColor === 'green' ? '#ff0000' : maskColor === 'black' ? '#18181b' : maskColor === 'purple' ? '#581c87' : '#ff0000'}
                  zoom={viewZoom}
                  onCursorMm={setGpCursorMm}
                />
              </div>
            ) : (
              <div
                ref={svgWrapRef}
                onPointerDown={onPointerDown}
                onPointerMove={(e: { clientX: number; clientY: number }) => {
                  const rect = svgWrapRef.current?.getBoundingClientRect();
                  if (rect) setRulerCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                  onPointerMove(e as any);
                }}
                onPointerLeave={() => setRulerCursor({ x: null, y: null })}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                title={traceTool !== 'none' ? `Click start & end to draw ${traceTool === 'top' ? 'F.Cu' : 'B.Cu'} trace` : (measuring ? 'Click two points to measure mm distance' : (viewMode === 'pcb' && pcb3d ? 'Exit 3D mode to drag components' : 'Drag any component to rearrange (auto-saved)'))}
                style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12, display: (viewMode === 'pcb' && pcb3d) ? 'grid' : 'block', placeItems: 'center', cursor: (measuring || traceTool !== 'none') ? 'crosshair' : ((viewMode === 'pcb' && pcb3d) ? 'default' : 'grab') }}
              >
                {viewMode === 'pcb' && outlinePreset !== 'rect' && !pcb3d ? (
                  <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}
                    dangerouslySetInnerHTML={{
                      __html: renderCustomPcbOutlineSvg(buildPcbOutline(outlinePreset), {
                        maskColor: maskColor === 'red' ? '#b91c1c' : maskColor === 'blue' ? '#1d4ed8' : maskColor === 'black' ? '#18181b' : '#15803d',
                        showDimensions: true,
                        lightMode: appIsLight
                      })
                    }}
                  />
                ) : (
                  <div style={boardStyle} dangerouslySetInnerHTML={{ __html: displaySvgMarkup }} />
                )}
              </div>
            )}
          </div>
          {isGamepadStudio && (
            <div
              role="status"
              style={{
                height: 24,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '0 10px',
                background: '#0b1120',
                color: '#cbd5e1',
                borderTop: '1px solid rgba(148,163,184,0.18)',
                fontSize: 10.5,
                fontFamily: 'monospace'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span>X: <strong style={{ color: '#f8fafc' }}>{gpCursorMm ? gpCursorMm.x.toFixed(2) : '—'}</strong> mm</span>
                <span>Y: <strong style={{ color: '#f8fafc' }}>{gpCursorMm ? gpCursorMm.y.toFixed(2) : '—'}</strong> mm</span>
                <span>Grid: <strong style={{ color: '#38bdf8' }}>{gpGrid.sizeMm.toFixed(2)} mm</strong> (×{gpGrid.majorMult})</span>
                <span>Zoom: <strong>{Math.round(viewZoom * 100)}%</strong></span>
                <span style={{ color: traceTool === 'bottom' ? '#60a5fa' : '#f87171' }}>
                  Active: {traceTool === 'bottom' ? 'BottomLayer' : 'TopLayer'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {gpActiveNetName && (
                  <span style={{ color: '#38bdf8' }}>NET: <strong>{gpActiveNetName}</strong></span>
                )}
                {gpSelectedId && (
                  <span style={{ color: '#facc15' }}>SEL: <strong>{gpSelectedId}</strong></span>
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#ff0000' }} title="TopLayer" />
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#0000ff' }} title="BottomLayer" />
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#ffff00' }} title="TopSilkLayer" />
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#0d7a5f' }} title="TopAssembly" />
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#7c3aed' }} title="BoardOutLine" />
                </span>
              </div>
            </div>
          )}
        </div>
        {isGamepadStudio && (
          <PcbInspectorPanel
            components={gpComponents}
            selectedId={gpSelectedId}
            onSelectComponent={setGpSelectedId}
            onUpdateComponent={(id, patch) => {
              setGpComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
            }}
            onResetComponent={(id) => {
              const orig = GAMEPAD_COMPONENTS.find((c) => c.id === id);
              if (!orig) return;
              setGpComponents((prev) => prev.map((c) => (c.id === id ? { ...orig } : c)));
              onToast(`Reset ${orig.prefix} to factory placement.`);
            }}
            activeNetName={gpActiveNetName}
            onSelectNet={setGpActiveNetName}
            grid={gpGrid}
            setGrid={setGpGrid}
            layers={gpLayerFlags}
            setLayers={setGpLayerFlags}
            boardStats={{ vias: GAMEPAD_VIAS.length, traces: GAMEPAD_TRACES.length, nets: gpUniqueNets }}
            onCopyText={(label, text) => {
              if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
              onToast(`Copied ${label}: ${text}`);
            }}
          />
        )}
      </div>
      <DesignManagerPanel
        open={dmOpen}
        onClose={() => setDmOpen(false)}
        instances={instances}
        nets={nets}
        findings={findings}
        activeNet={activeNet}
        onSelectNet={setActiveNet}
      />
      <IndustrialConsole
        open={indOpen}
        onClose={() => setIndOpen(false)}
        ercErrors={findings.filter((f) => f.source === 'erc' && f.kind === 'error').length}
        drcErrors={findings.filter((f) => f.source === 'drc' && f.kind === 'error').length}
        onDownload={download}
      />
      <LibraryBrowserModal
        open={libOpen}
        onClose={() => setLibOpen(false)}
        catalog={catalogList}
        onPlace={(part) => onToast(`Selected ${part.name} (${part.slug})`)}
      />
    </div>
  );
}
