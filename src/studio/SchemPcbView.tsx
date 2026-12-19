/* Interactive Schematic & 2-Layer PCB view overlay with:
   - drag-to-rearrange parts with localStorage persistence + Undo + Snap Grid
   - live voltage badges on schematic nets + power budget indicator
   - lightweight CSS 3D board tilt toggle + layer visibility toggles (Top/Bot/Silk/Rat)
   - PCB mm measurement tool + ERC/DRC checks (Rust/WASM when loaded)
   - SVG / single-click Gerber ZIP / BOM CSV / KiCad .net / SPICE .cir exports */
import { useEffect, useMemo, useRef, useState } from 'react';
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

export interface SchemPcbViewProps {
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
  viewMode, setViewMode, instances, wires, nets, bySlug, L, download, onToast,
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
  const [schemTheme, setSchemTheme] = useState<SchematicTheme>('dark');
  const [schemFrame, setSchemFrame] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [measurePts, setMeasurePts] = useState<Array<[number, number]>>([]);
  const [undoStack, setUndoStack] = useState<Array<{ mode: 'schematic' | 'pcb'; pos: Record<string, PosEntry> }>>([]);
  const schKey = useMemo(() => layoutKey('schematic', instances), [instances]);
  const pcbKey = useMemo(() => layoutKey('pcb', instances), [instances]);
  const [schPos, setSchPos] = useState<Record<string, PosEntry>>(() => loadLayout(schKey));
  const [pcbPos, setPcbPos] = useState<Record<string, PosEntry>>(() => loadLayout(pcbKey));
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setSchPos(loadLayout(schKey)); }, [schKey]);
  useEffect(() => { setPcbPos(loadLayout(pcbKey)); }, [pcbKey]);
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

  const erc = useMemo(() => {
    const base = runErc(instances, wires, nets, bySlug);
    if (viewMode === 'pcb' && rects && rects.length > 1) {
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
          if (Array.isArray(drc)) base.push(...drc);
        } catch {
          /* keep JS ERC findings */
        }
      }
    }
    return base;
  }, [viewMode, instances, wires, nets, bySlug, rects]);

  const ercErrs = erc.filter((f) => f.kind === 'error').length;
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
        if (measuring) { setMeasuring(false); setMeasurePts([]); }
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
        transform: `perspective(1100px) rotateX(46deg) rotateZ(-14deg) scale(${viewZoom * 0.9})${pcbFlip ? ' scaleX(-1)' : ''}`,
        transformOrigin: 'center center',
        borderRadius: 14,
        overflow: 'hidden',
        boxShadow: '0 22px 0 #0f3a20, 0 38px 56px rgba(0,0,0,.68)',
        transition: 'transform .35s ease, box-shadow .35s ease'
      }
    : {
        transform: `scale(${viewZoom})${viewMode === 'pcb' && pcbFlip ? ' scaleX(-1)' : ''}`,
        transformOrigin: viewMode === 'pcb' && pcbFlip ? 'center center' : 'top left',
        width: `${100 / viewZoom}%`,
        height: `${100 / viewZoom}%`,
        transition: 'transform .2s ease'
      };

  return (
    <div role="region" aria-label={viewMode === 'schematic' ? 'Schematic view' : 'PCB preview'}
      style={{ position: 'absolute', inset: 0, zIndex: 25, background: '#0b0f14', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,.1)', background: 'rgba(15,20,29,.94)', fontSize: 12, flexWrap: 'wrap' }}>
        <b>{viewMode === 'schematic' ? 'IEEE/IEC Schematic' : '2-Layer PCB Preview'}</b>
        <span className="muted mono">{instances.length} parts · {wires.length} traces</span>
        <span className="mono" title="Estimated active current draw vs 500 mA USB limit"
          style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 6, background: 'rgba(148,163,184,.12)', color: powerCol }}>
          ~{powerMa} mA
        </span>
        <span className="mono" title={wasmReady ? 'Rust/WASM sim-core active' : 'Pure-JS fallback solver active'}
          style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 6, background: wasmReady ? 'rgba(48,209,88,.16)' : 'rgba(148,163,184,.14)', color: wasmReady ? '#30d158' : '#9aa3b2' }}>
          {wasmReady ? 'WASM' : 'JS'}
        </span>
        <button type="button" className="btn btn-sm" onClick={() => setViewZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))} title="Zoom out">−</button>
        <button type="button" className="btn btn-sm mono" onClick={() => setViewZoom(1)} title="Reset zoom">{Math.round(viewZoom * 100)}%</button>
        <button type="button" className="btn btn-sm" onClick={() => setViewZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))} title="Zoom in">+</button>
        <button type="button" className="btn btn-sm" disabled={!undoStack.length} onClick={undoLayout} title="Undo last layout move">Undo</button>
        <button type="button" className="btn btn-sm" onClick={() => { setUndoStack((s) => [...s.slice(-24), { mode: viewMode, pos: posMap }]); setPosMap({}); onToast('Auto-layout reset.'); }} title="Reset dragged part positions">Auto</button>
        <button type="button" className="btn btn-sm mono" onClick={() => setSnapGrid((g) => (g === 4 ? 10 : g === 10 ? 20 : 4))} title="Cycle snap grid (G)">Grid {snapGrid}</button>
        {viewMode === 'schematic' && (
          <>
            <select aria-label="Schematic theme" className="btn btn-sm" value={schemTheme} onChange={(e: any) => setSchemTheme(e.target.value as SchematicTheme)} title="Schematic theme" style={{ padding: '2px 4px', cursor: 'pointer' }}>
              <option value="dark">Dark</option>
              <option value="paper">Paper</option>
              <option value="blueprint">Blueprint</option>
            </select>
            <button type="button" className={'btn btn-sm' + (schemFrame ? ' btn-active-soft' : '')} aria-pressed={schemFrame} onClick={() => setSchemFrame((v) => !v)} title="Toggle ISO/ANSI drawing border frame">Frame</button>
          </>
        )}
        {viewMode === 'pcb' && (
          <>
            <button type="button" className={'btn btn-sm' + (showTop ? ' btn-active-soft' : '')} aria-pressed={showTop} onClick={() => setShowTop((v) => !v)} title="Toggle Top Copper layer">Top</button>
            <button type="button" className={'btn btn-sm' + (showBottom ? ' btn-active-soft' : '')} aria-pressed={showBottom} onClick={() => setShowBottom((v) => !v)} title="Toggle Bottom Copper layer">Bot</button>
            <button type="button" className={'btn btn-sm' + (showSilk ? ' btn-active-soft' : '')} aria-pressed={showSilk} onClick={() => setShowSilk((v) => !v)} title="Toggle Silkscreen layer">Silk</button>
            <button type="button" className={'btn btn-sm' + (showRatsnest ? ' btn-active-soft' : '')} aria-pressed={showRatsnest} onClick={() => setShowRatsnest((v) => !v)} title="Toggle Ratsnest airwires">Rat</button>
            <select aria-label="Solder mask color" className="btn btn-sm" value={maskColor} onChange={(e: any) => setMaskColor(e.target.value as PcbMaskColor)} title="Solder mask color" style={{ padding: '2px 4px', cursor: 'pointer' }}>
              <option value="green">Green</option>
              <option value="black">Black</option>
              <option value="matte">Matte Blk</option>
              <option value="white">White</option>
              <option value="red">Red</option>
              <option value="blue">Blue</option>
              <option value="purple">Purple</option>
            </select>
            <select aria-label="Surface finish" className="btn btn-sm" value={finish} onChange={(e: any) => setFinish(e.target.value as PcbSurfaceFinish)} title="Pad surface finish" style={{ padding: '2px 4px', cursor: 'pointer' }}>
              <option value="enig">ENIG</option>
              <option value="hasl">HASL</option>
              <option value="osp">OSP</option>
            </select>
            <select aria-label="Board thickness" className="btn btn-sm" value={thicknessMm} onChange={(e: any) => setThicknessMm(parseFloat(e.target.value))} title="PCB board thickness (mm)" style={{ padding: '2px 4px', cursor: 'pointer' }}>
              <option value="0.8">0.8mm</option>
              <option value="1.0">1.0mm</option>
              <option value="1.2">1.2mm</option>
              <option value="1.6">1.6mm</option>
              <option value="2.0">2.0mm</option>
            </select>
            <select aria-label="Copper weight" className="btn btn-sm" value={copperOz} onChange={(e: any) => setCopperOz(parseFloat(e.target.value))} title="Copper weight (oz/ft²)" style={{ padding: '2px 4px', cursor: 'pointer' }}>
              <option value="0.5">0.5oz</option>
              <option value="1">1oz</option>
              <option value="2">2oz</option>
            </select>
            <select aria-label="Fab house preset" className="btn btn-sm" value={fabPreset} onChange={(e: any) => {
              const id = e.target.value as FabPresetId;
              setFabPreset(id);
              const fp = FAB_PRESETS[id];
              setMaskColor(fp.mask);
              setFinish(fp.finish);
              onToast(`${fp.label} rules applied: trace ≥ ${fp.minTraceMm}mm, drill ≥ ${fp.minDrillMm}mm.`);
            }} title="Apply fabrication house design-rules preset" style={{ padding: '2px 4px', cursor: 'pointer' }}>
              <option value="jlcpcb">JLCPCB</option>
              <option value="oshpark">OSH Park</option>
              <option value="pcbway">PCBWay</option>
              <option value="aisler">AISLER</option>
            </select>
            <button type="button" className={'btn btn-sm' + (measuring ? ' btn-active-soft' : '')} aria-pressed={measuring} onClick={() => { setMeasuring((v) => !v); setMeasurePts([]); }} title="Measure physical mm distance between two clicks">Measure</button>
            <button type="button" className={'btn btn-sm' + (pcbFlip ? ' btn-active-soft' : '')} aria-pressed={pcbFlip} onClick={() => setPcbFlip((v) => !v)} title="Mirror board horizontally to inspect bottom silkscreen">Flip</button>
            <button type="button" className={'btn btn-sm' + (pcb3d ? ' btn-active-soft' : '')} aria-pressed={pcb3d} onClick={() => setPcb3d((v) => !v)} title="Toggle isometric 3D board preview">3D</button>
          </>
        )}
        {viewMode === 'pcb' && measuring && (
          <span className="mono" style={{ fontSize: 11, padding: '2px 7px', borderRadius: 6, background: 'rgba(255,214,10,.16)', color: '#ffd60a' }}>
            {measureText}
          </span>
        )}
        {activeNet != null && (
          <button type="button" className="btn btn-sm mono" onClick={() => setActiveNet && setActiveNet(null)} title="Clear highlighted net"
            style={{ background: 'rgba(56,189,248,.18)', color: '#7dd3fc', borderColor: 'rgba(56,189,248,.4)' }}>
            Net N{activeNet} ×
          </button>
        )}
        <button type="button" className={'btn btn-sm' + (ercErrs ? ' btn-danger' : '')} style={{ marginLeft: 'auto' }}
          onClick={() => onToast(erc.length ? `ERC/DRC (${erc.length}): ${erc[0].message}` : 'ERC/DRC passed — 0 issues found.')}>
          ERC: {erc.length ? `${erc.length} note${erc.length === 1 ? '' : 's'}` : 'OK'}
        </button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download(`schemarick-${viewMode}.svg`, svgMarkup, 'image/svg+xml');
          onToast(`Exported ${viewMode} SVG.`);
        }}>SVG</button>
        <button type="button" className="btn btn-sm" onClick={() => {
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
        }} title="Export high-DPI 3x PNG render">PNG</button>
        {viewMode === 'pcb' && (
          <>
            <button type="button" className="btn btn-sm" onClick={() => {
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
            }} title="Download single Gerber RS-274X + PTH/NPTH Excellon ZIP bundle">Gerber ZIP</button>
            <button type="button" className="btn btn-sm" onClick={() => {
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
            }} title="One-click fabrication package (Gerbers + BOM + CPL + DRC rules)">Fab ZIP</button>
            <button type="button" className="btn btn-sm" onClick={() => {
              download('schemarick-cpl.csv', exportCplCsv(instances, bySlug, L, pcbPos), 'text/csv');
              onToast('Exported Pick-and-Place CPL (.csv).');
            }} title="Export SMT Pick-and-Place centroid CSV">CPL</button>
            <button type="button" className="btn btn-sm" onClick={() => {
              download('schemarick-outline.dxf', exportDxfOutline(instances, bySlug, pcbPos), 'application/dxf');
              onToast('Exported mechanical outline (.dxf).');
            }} title="Export AutoCAD R12 DXF outline for CNC / laser cutting">DXF</button>
            <button type="button" className="btn btn-sm" onClick={() => {
              download('schemarick-board.stl', exportBoardStl(instances, bySlug, pcbPos, thicknessMm), 'model/stl');
              onToast(`Exported 3D PCB slab (.stl, ${thicknessMm.toFixed(1)}mm thick).`);
            }} title="Export watertight ASCII STL 3D board slab for CAD enclosures">STL</button>
            <button type="button" className="btn btn-sm" onClick={() => {
              download('schemarick-ibom.html', exportInteractiveHtmlBom(instances, bySlug, L), 'text/html');
              onToast('Exported interactive HTML BOM checklist.');
            }} title="Export self-contained interactive HTML BOM (iBOM)">iBOM</button>
          </>
        )}
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv');
          onToast('Exported Bill of Materials (.csv).');
        }} title="Export Bill of Materials CSV">BOM</button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-wire-cutlist.csv', exportWireCutListCsv(instances, wires), 'text/csv');
          onToast('Exported jumper-wire cut list (.csv).');
        }} title="Export physical jumper-wire cut-list CSV">Wires</button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-circuit.net', exportKicadNetlist(instances, nets, bySlug, L), 'text/plain');
          onToast('Exported KiCad netlist (.net).');
        }} title="Export KiCad S-expression netlist">KiCad</button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-circuit.cir', exportSpiceNetlist(instances, nets, bySlug), 'text/plain');
          onToast('Exported SPICE netlist (.cir).');
        }}>SPICE</button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-circuit.asc', exportLtspiceAsc(instances, bySlug, L, schPos), 'text/plain');
          onToast('Exported LTspice schematic (.asc).');
        }} title="Export LTspice Version 4 schematic (.asc)">.asc</button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setViewMode('breadboard')}>Board</button>
      </div>
      <div
        ref={svgWrapRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        title={measuring ? 'Click two points to measure mm distance' : (viewMode === 'pcb' && pcb3d ? 'Exit 3D mode to drag components' : 'Drag any component to rearrange (auto-saved)')}
        style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12, display: (viewMode === 'pcb' && pcb3d) ? 'grid' : 'block', placeItems: 'center', cursor: measuring ? 'crosshair' : ((viewMode === 'pcb' && pcb3d) ? 'default' : 'grab') }}
      >
        <div style={boardStyle} dangerouslySetInnerHTML={{ __html: svgMarkup }} />
      </div>
    </div>
  );
}
