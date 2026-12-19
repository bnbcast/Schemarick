/* Interactive Schematic & 2-Layer PCB view overlay with drag-to-rearrange,
   zoom controls, ERC/DRC checks (Rust/WASM when loaded), and SVG/Gerber/SPICE export. */
import React, { useMemo, useRef, useState } from 'react';
import { renderSchematicSvg, renderPcbSvg, exportSpiceNetlist, exportGerber, runErc } from './schematic.js';
import { getSimCoreWasm } from '../wasm/sim-core-loader.js';

export default function SchemPcbView({
  viewMode, setViewMode, instances, wires, nets, bySlug, L, download, onToast
}) {
  const [viewZoom, setViewZoom] = useState(1);
  const [schPos, setSchPos] = useState({});
  const [pcbPos, setPcbPos] = useState({});
  const dragRef = useRef(null);
  const svgWrapRef = useRef(null);

  const posMap = viewMode === 'schematic' ? schPos : pcbPos;
  const setPosMap = viewMode === 'schematic' ? setSchPos : setPcbPos;

  const { svgMarkup, rects } = useMemo(() => {
    if (viewMode === 'schematic') {
      return renderSchematicSvg(instances, wires, nets, bySlug, L, posMap, true);
    }
    return renderPcbSvg(instances, wires, nets, bySlug, L, posMap, true);
  }, [viewMode, instances, wires, nets, bySlug, L, posMap]);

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
    const target = e.target && e.target.closest ? e.target.closest('[data-inst]') : null;
    if (!target) return;
    const instId = target.getAttribute('data-inst');
    if (!instId) return;
    const rec = rects.find((r) => r.id === instId);
    if (!rec) return;
    e.preventDefault();
    if (svgWrapRef.current && svgWrapRef.current.setPointerCapture) {
      try { svgWrapRef.current.setPointerCapture(e.pointerId); } catch (err) {}
    }
    dragRef.current = {
      id: instId,
      startX: e.clientX,
      startY: e.clientY,
      origX: rec.x,
      origY: rec.y
    };
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const svg = svgWrapRef.current ? svgWrapRef.current.querySelector('svg') : null;
    let scale = viewZoom;
    if (svg && svg.viewBox && svg.viewBox.baseVal && svg.clientWidth > 0) {
      scale = (svg.clientWidth / svg.viewBox.baseVal.width) * viewZoom || viewZoom;
    }
    const nx = Math.max(20, Math.round((d.origX + (e.clientX - d.startX) / scale) / 4) * 4);
    const ny = Math.max(36, Math.round((d.origY + (e.clientY - d.startY) / scale) / 4) * 4);
    setPosMap((prev) => ({ ...prev, [d.id]: { x: nx, y: ny } }));
  };

  const endDrag = () => { dragRef.current = null; };

  return (
    <div role="region" aria-label={viewMode === 'schematic' ? 'Schematic view' : 'PCB preview'}
      style={{ position: 'absolute', inset: 0, zIndex: 25, background: '#0b0f14', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,.1)', background: 'rgba(15,20,29,.94)', fontSize: 12, flexWrap: 'wrap' }}>
        <b>{viewMode === 'schematic' ? 'IEEE/IEC Schematic' : '2-Layer PCB Preview'}</b>
        <span className="muted mono">{instances.length} parts · {wires.length} traces</span>
        <span className="mono" title={wasmReady ? 'Rust/WASM sim-core active' : 'Pure-JS fallback solver active'}
          style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 6, background: wasmReady ? 'rgba(48,209,88,.16)' : 'rgba(148,163,184,.14)', color: wasmReady ? '#30d158' : '#9aa3b2' }}>
          {wasmReady ? 'WASM' : 'JS'}
        </span>
        <button type="button" className="btn btn-sm" onClick={() => setViewZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))} title="Zoom out">−</button>
        <button type="button" className="btn btn-sm mono" onClick={() => setViewZoom(1)} title="Reset zoom">{Math.round(viewZoom * 100)}%</button>
        <button type="button" className="btn btn-sm" onClick={() => setViewZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))} title="Zoom in">+</button>
        <button type="button" className="btn btn-sm" onClick={() => { setPosMap({}); onToast('Auto-layout reset.'); }} title="Reset dragged part positions">Auto Layout</button>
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
            const { gerber, drill } = exportGerber(instances, wires, bySlug, pcbPos);
            download('schemarick-top.gtl', gerber, 'text/plain');
            download('schemarick-drill.drl', drill, 'text/plain');
            onToast('Exported Gerber (.gtl) + Excellon drill (.drl).');
          }}>Gerber</button>
        )}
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
        title="Drag any component to rearrange"
        style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12, cursor: 'grab' }}
      >
        <div
          style={{ transform: `scale(${viewZoom})`, transformOrigin: 'top left', width: `${100 / viewZoom}%`, height: `${100 / viewZoom}%` }}
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      </div>
    </div>
  );
}
