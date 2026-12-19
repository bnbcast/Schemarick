/* Interactive Schematic & 2-Layer PCB view overlay with:
   - drag-to-rearrange parts with localStorage persistence + Undo
   - live voltage badges on schematic nets + power budget indicator
   - lightweight CSS 3D board tilt toggle in PCB view
   - ERC/DRC checks (Rust/WASM when loaded) and SVG/Gerber(5-layer)/SPICE export */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { renderSchematicSvg, renderPcbSvg, exportSpiceNetlist, exportKicadNetlist, exportBomCsv, exportGerber, estimatePowerMa, runErc } from './schematic.ts';
import { getSimCoreWasm } from '../wasm/sim-core-loader.ts';
import { buildZip, downloadBytes } from './zip.ts';

function layoutKey(mode, instances) {
  const sig = instances.map((i) => i.id + ':' + i.slug).sort().join(',');
  return `schemarick:layout:v1:${mode}:${sig}`;
}

function loadLayout(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

function saveLayout(key, pos) {
  try {
    if (!Object.keys(pos).length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(pos));
  } catch { /* ignore quota errors */ }
}

export default function SchemPcbView({
  viewMode, setViewMode, instances, wires, nets, bySlug, L, download, onToast,
  activeNet, setActiveNet, onLayoutChange
}) {
  const [viewZoom, setViewZoom] = useState(1);
  const [pcb3d, setPcb3d] = useState(false);
  const [snapGrid, setSnapGrid] = useState(4);
  const [showTop, setShowTop] = useState(true);
  const [showBottom, setShowBottom] = useState(true);
  const [showSilk, setShowSilk] = useState(true);
  const [showRatsnest, setShowRatsnest] = useState(false);
  const [undoStack, setUndoStack] = useState([]);
  const schKey = useMemo(() => layoutKey('schematic', instances), [instances]);
  const pcbKey = useMemo(() => layoutKey('pcb', instances), [instances]);
  const [schPos, setSchPos] = useState(() => loadLayout(schKey));
  const [pcbPos, setPcbPos] = useState(() => loadLayout(pcbKey));
  const dragRef = useRef(null);
  const svgWrapRef = useRef(null);

  useEffect(() => { setSchPos(loadLayout(schKey)); }, [schKey]);
  useEffect(() => { setPcbPos(loadLayout(pcbKey)); }, [pcbKey]);
  useEffect(() => { saveLayout(schKey, schPos); if (onLayoutChange) onLayoutChange({ schPos, pcbPos }); }, [schKey, schPos, pcbPos, onLayoutChange]);
  useEffect(() => { saveLayout(pcbKey, pcbPos); if (onLayoutChange) onLayoutChange({ schPos, pcbPos }); }, [pcbKey, pcbPos, schPos, onLayoutChange]);

  const posMap = viewMode === 'schematic' ? schPos : pcbPos;
  const setPosMap = viewMode === 'schematic' ? setSchPos : setPcbPos;

  const { svgMarkup, rects } = useMemo(() => {
    if (viewMode === 'schematic') {
      return renderSchematicSvg(instances, wires, nets, bySlug, L, posMap, true, activeNet);
    }
    return renderPcbSvg(instances, wires, nets, bySlug, L, posMap, true, activeNet, {
      showTop, showBottom, showSilk, showRatsnest
    });
  }, [viewMode, instances, wires, nets, bySlug, L, posMap, activeNet, showTop, showBottom, showSilk, showRatsnest]);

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
          const drc = JSON.parse(wasm.check_drc_wasm(flat, 4));
          if (Array.isArray(drc)) base.push(...drc);
        } catch (e) { /* keep JS ERC findings */ }
      }
    }
    return base;
  }, [viewMode, instances, wires, nets, bySlug, rects]);

  const ercErrs = erc.filter((f) => f.kind === 'error').length;
  const wasmReady = !!getSimCoreWasm();

  const onPointerDown = (e) => {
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
      try { svgWrapRef.current.setPointerCapture(e.pointerId); } catch (err) {}
    }
    dragRef.current = { id: instId, startX: e.clientX, startY: e.clientY, origX: rec.x, origY: rec.y };
  };

  const onPointerMove = (e) => {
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
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || '';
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
      } else if (e.key === 'Escape' && setActiveNet) {
        setActiveNet(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const powerCol = powerMa > 500 ? '#ff5f56' : powerMa > 350 ? '#ff9f0a' : '#64d2ff';
  const boardStyle = (viewMode === 'pcb' && pcb3d)
    ? {
        transform: `perspective(1100px) rotateX(46deg) rotateZ(-14deg) scale(${viewZoom * 0.9})`,
        transformOrigin: 'center center',
        borderRadius: 14,
        overflow: 'hidden',
        boxShadow: '0 22px 0 #0f3a20, 0 38px 56px rgba(0,0,0,.68)',
        transition: 'transform .35s ease, box-shadow .35s ease'
      }
    : {
        transform: `scale(${viewZoom})`,
        transformOrigin: 'top left',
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
        {viewMode === 'pcb' && (
          <>
            <button type="button" className={'btn btn-sm' + (showTop ? ' btn-active-soft' : '')} aria-pressed={showTop} onClick={() => setShowTop((v) => !v)} title="Toggle Top Copper layer">Top</button>
            <button type="button" className={'btn btn-sm' + (showBottom ? ' btn-active-soft' : '')} aria-pressed={showBottom} onClick={() => setShowBottom((v) => !v)} title="Toggle Bottom Copper layer">Bot</button>
            <button type="button" className={'btn btn-sm' + (showSilk ? ' btn-active-soft' : '')} aria-pressed={showSilk} onClick={() => setShowSilk((v) => !v)} title="Toggle Silkscreen layer">Silk</button>
            <button type="button" className={'btn btn-sm' + (showRatsnest ? ' btn-active-soft' : '')} aria-pressed={showRatsnest} onClick={() => setShowRatsnest((v) => !v)} title="Toggle Ratsnest airwires">Rat</button>
            <button type="button" className={'btn btn-sm' + (pcb3d ? ' btn-active-soft' : '')} aria-pressed={pcb3d} onClick={() => setPcb3d((v) => !v)} title="Toggle isometric 3D board preview">3D</button>
          </>
        )}
        {activeNet != null && (
          <button type="button" className="btn btn-sm mono" onClick={() => setActiveNet(null)} title="Clear highlighted net"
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
        {viewMode === 'pcb' && (
          <button type="button" className="btn btn-sm" onClick={() => {
            const g = exportGerber(instances, wires, bySlug, pcbPos);
            const zipBytes = buildZip([
              { name: 'schemarick-top.gtl', content: g.gerber },
              { name: 'schemarick-bottom.gbl', content: g.bottom },
              { name: 'schemarick-silk.gto', content: g.silk },
              { name: 'schemarick-outline.gko', content: g.outline },
              { name: 'schemarick-drill.drl', content: g.drill }
            ]);
            downloadBytes('schemarick-gerber.zip', zipBytes);
            onToast('Exported schemarick-gerber.zip (5 manufacturing layers).');
          }} title="Download single Gerber RS-274X + Excellon ZIP bundle">Gerber ZIP</button>
        )}
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-bom.csv', exportBomCsv(instances, bySlug, L), 'text/csv');
          onToast('Exported Bill of Materials (.csv).');
        }} title="Export Bill of Materials CSV">BOM</button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-circuit.net', exportKicadNetlist(instances, nets, bySlug, L), 'text/plain');
          onToast('Exported KiCad netlist (.net).');
        }} title="Export KiCad S-expression netlist">KiCad</button>
        <button type="button" className="btn btn-sm" onClick={() => {
          download('schemarick-circuit.cir', exportSpiceNetlist(instances, nets, bySlug), 'text/plain');
          onToast('Exported SPICE netlist (.cir).');
        }}>SPICE</button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setViewMode('breadboard')}>Board</button>
      </div>
      <div
        ref={svgWrapRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        title={viewMode === 'pcb' && pcb3d ? 'Exit 3D mode to drag components' : 'Drag any component to rearrange (auto-saved)'}
        style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12, display: (viewMode === 'pcb' && pcb3d) ? 'grid' : 'block', placeItems: 'center', cursor: (viewMode === 'pcb' && pcb3d) ? 'default' : 'grab' }}
      >
        <div style={boardStyle} dangerouslySetInnerHTML={{ __html: svgMarkup }} />
      </div>
    </div>
  );
}
