/* Floating PCB Tools & Layers and Objects dock modeled after EasyEDA / KiCad PCB editors.
 * Theme-aware (light & dark), collapsible, wired directly to SchemPcbView state.
 */
import { useState } from 'react';
import { PCB_OUTLINE_PRESETS } from './pcb-custom-shapes.ts';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';

export interface PcbStudioDockProps {
  traceTool: 'none' | 'top' | 'bottom';
  setTraceTool: (t: 'none' | 'top' | 'bottom') => void;
  measuring: boolean;
  setMeasuring: (m: boolean) => void;
  showTop: boolean;
  setShowTop: (v: boolean) => void;
  showBottom: boolean;
  setShowBottom: (v: boolean) => void;
  showSilk: boolean;
  setShowSilk: (v: boolean) => void;
  showRatsnest: boolean;
  setShowRatsnest: (v: boolean) => void;
  outlinePreset: PcbOutlinePresetId;
  setOutlinePreset: (p: PcbOutlinePresetId) => void;
  onImportLogo: () => void;
}

type LayerTab = 'all' | 'copper' | 'non-copper' | 'object';

export default function PcbStudioDock({
  traceTool,
  setTraceTool,
  measuring,
  setMeasuring,
  showTop,
  setShowTop,
  showBottom,
  setShowBottom,
  showSilk,
  setShowSilk,
  showRatsnest,
  setShowRatsnest,
  outlinePreset,
  setOutlinePreset,
  onImportLogo
}: PcbStudioDockProps) {
  const [toolsOpen, setToolsOpen] = useState(true);
  const [layersOpen, setLayersOpen] = useState(true);
  const [propsOpen, setPropsOpen] = useState(false);
  const [layerTab, setLayerTab] = useState<LayerTab>('all');
  const [units, setUnits] = useState<'mm' | 'mil' | 'in'>('mm');
  const [gridVisible, setGridVisible] = useState(true);
  const [gridStyle, setGridStyle] = useState<'line' | 'dot'>('line');
  const [gridSizeMm, setGridSizeMm] = useState(2.54);
  const [snapSizeMm, setSnapSizeMm] = useState(0.1);
  const [routingWidthMm, setRoutingWidthMm] = useState(0.25);
  const [routingAngle, setRoutingAngle] = useState<'45' | '90' | 'free'>('45');
  const [routingConflict, setRoutingConflict] = useState<'ignore' | 'block' | 'push'>('block');
  const [removeLoop, setRemoveLoop] = useState(true);
  const [copperZoneVis, setCopperZoneVis] = useState<'visible' | 'hidden'>('visible');
  const [objectVis, setObjectVis] = useState<Record<string, { selected: boolean; visible: boolean }>>({
    all: { selected: true, visible: true },
    component: { selected: true, visible: true },
    prefix: { selected: true, visible: true },
    name: { selected: true, visible: false },
    track: { selected: true, visible: true },
    pad: { selected: true, visible: true },
    via: { selected: true, visible: true },
    hole: { selected: true, visible: true },
    copperArea: { selected: true, visible: true },
    circle: { selected: true, visible: true }
  });
  const OBJECT_LABELS: ReadonlyArray<[string, string]> = [
    ['all', 'All'], ['component', 'Component'], ['prefix', 'Prefix'], ['name', 'Name'],
    ['track', 'Track'], ['pad', 'Pad'], ['via', 'Via'], ['hole', 'Hole'],
    ['copperArea', 'Copper Area'], ['circle', 'Circle']
  ];

  const activeLayer: 'top' | 'bottom' = traceTool === 'bottom' ? 'bottom' : 'top';

  const cardStyle = {
    background: 'var(--bg-window, #ffffff)',
    color: 'var(--ink, #0f172a)',
    border: '1px solid var(--stroke, rgba(15,23,42,.18))',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(0,0,0,.18)',
    fontSize: 11.5,
    overflow: 'hidden' as const
  };

  const headStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '5px 9px',
    borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))',
    fontWeight: 600,
    fontSize: 11.5
  };

  const [extraVis, setExtraVis] = useState<Record<string, boolean>>({
    bottomSilk: true,
    topPaste: true,
    bottomPaste: true,
    topMask: true,
    bottomMask: true,
    outline: true,
    multi: true,
    doc: true,
    topAsm: true
  });
  const toggleExtra = (id: string) => setExtraVis((prev) => ({ ...prev, [id]: !prev[id] }));

  const layerRows: Array<{ id: string; label: string; kind: 'copper' | 'non-copper'; color: string; on: boolean; toggle: () => void; active?: boolean; onSelect?: () => void }> = [
    { id: 'top', label: 'TopLayer', kind: 'copper', color: '#ef4444', on: showTop, toggle: () => setShowTop(!showTop), active: activeLayer === 'top', onSelect: () => setTraceTool('top') },
    { id: 'bottom', label: 'BottomLayer', kind: 'copper', color: '#0000ff', on: showBottom, toggle: () => setShowBottom(!showBottom), active: activeLayer === 'bottom', onSelect: () => setTraceTool('bottom') },
    { id: 'silk', label: 'TopSilkLayer', kind: 'non-copper', color: '#ffff00', on: showSilk, toggle: () => setShowSilk(!showSilk) },
    { id: 'bottomSilk', label: 'BottomSilkLayer', kind: 'non-copper', color: '#00ff00', on: extraVis.bottomSilk, toggle: () => toggleExtra('bottomSilk') },
    { id: 'topPaste', label: 'TopPasteMaskLayer', kind: 'non-copper', color: '#808080', on: extraVis.topPaste, toggle: () => toggleExtra('topPaste') },
    { id: 'bottomPaste', label: 'BottomPasteMaskLayer', kind: 'non-copper', color: '#800000', on: extraVis.bottomPaste, toggle: () => toggleExtra('bottomPaste') },
    { id: 'topMask', label: 'TopSolderMaskLayer', kind: 'non-copper', color: '#800080', on: extraVis.topMask, toggle: () => toggleExtra('topMask') },
    { id: 'bottomMask', label: 'BottomSolderMaskLayer', kind: 'non-copper', color: '#00c8ff', on: extraVis.bottomMask, toggle: () => toggleExtra('bottomMask') },
    { id: 'rats', label: 'Ratlines', kind: 'non-copper', color: '#6474ff', on: showRatsnest, toggle: () => setShowRatsnest(!showRatsnest) },
    { id: 'outline', label: 'BoardOutLine', kind: 'non-copper', color: '#ff00ff', on: extraVis.outline, toggle: () => toggleExtra('outline') },
    { id: 'multi', label: 'Multi-Layer', kind: 'copper', color: '#c0c0c0', on: extraVis.multi, toggle: () => toggleExtra('multi') },
    { id: 'doc', label: 'Document', kind: 'non-copper', color: '#f1f5f9', on: extraVis.doc, toggle: () => toggleExtra('doc') },
    { id: 'topAsm', label: 'TopAssembly', kind: 'non-copper', color: '#34d399', on: extraVis.topAsm, toggle: () => toggleExtra('topAsm') }
  ];

  const visibleLayers = layerRows.filter((l) => layerTab === 'all' || l.kind === layerTab);

  return (
    <>
    <div style={{ position: 'absolute', top: 52, left: 10, zIndex: 28, display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none' }}>
      {/* Floating PCB Tools Palette */}
      <div style={{ ...cardStyle, width: toolsOpen ? 236 : 120, pointerEvents: 'auto' }}>
        <div style={headStyle}>
          <span>PCB Tools</span>
          <button type="button" onClick={() => setToolsOpen(!toolsOpen)} style={{ border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 12 }} title={toolsOpen ? 'Collapse' : 'Expand'}>
            {toolsOpen ? '−' : '+'}
          </button>
        </div>
        {toolsOpen && (
          <div style={{ padding: 6, display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, fontSize: 10 }}>
              {[
                ['W', 'Track', () => { setTraceTool('top'); setMeasuring(false); }],
                ['P', 'Pad', () => setTraceTool('none')],
                ['V', 'Via', () => setTraceTool('bottom')],
                ['E', 'Pour', () => setCopperZoneVis((v) => (v === 'visible' ? 'hidden' : 'visible'))],
                ['N', 'Dim', () => { setMeasuring(!measuring); setTraceTool('none'); }],
                ['S', 'Text', onImportLogo]
              ].map(([key, label, action]) => (
                <button
                  key={String(key)}
                  type="button"
                  onClick={action as () => void}
                  title={`Place ${label} (${key})`}
                  style={{
                    padding: '2px 5px', borderRadius: 4, cursor: 'pointer', fontSize: 10,
                    border: '1px solid var(--stroke, rgba(15,23,42,.15))',
                    background: 'transparent', color: 'inherit'
                  }}
                >
                  {String(label)} <span className="muted">{String(key)}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4 }}>
              <button type="button" title="Select / Pan" onClick={() => { setTraceTool('none'); setMeasuring(false); }}
                style={{ padding: '5px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: traceTool === 'none' && !measuring ? 'rgba(10,132,255,.16)' : 'transparent', color: 'inherit' }}>
                ↖
              </button>
              <button type="button" title="Top Copper Track (F.Cu)" onClick={() => { setTraceTool('top'); setMeasuring(false); }}
                style={{ padding: '5px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: traceTool === 'top' ? 'rgba(239,68,68,.18)' : 'transparent', color: '#ef4444', fontWeight: 700 }}>
                ╱
              </button>
              <button type="button" title="Bottom Copper Track (B.Cu)" onClick={() => { setTraceTool('bottom'); setMeasuring(false); }}
                style={{ padding: '5px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: traceTool === 'bottom' ? 'rgba(37,99,235,.18)' : 'transparent', color: '#2563eb', fontWeight: 700 }}>
                ╲
              </button>
              <button type="button" title="Measure Distance (mm)" onClick={() => { setMeasuring(!measuring); setTraceTool('none'); }}
                style={{ padding: '5px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: measuring ? 'rgba(234,179,8,.18)' : 'transparent', color: 'inherit' }}>
                ↔
              </button>
              <button type="button" title="Import Silkscreen Logo / Image" onClick={onImportLogo}
                style={{ padding: '5px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: 'transparent', color: 'inherit' }}>
                ▣
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="muted" style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}>Outline:</span>
              <select
                aria-label="PCB outline shape"
                value={outlinePreset}
                onChange={(e: { target: { value: string } }) => setOutlinePreset(e.target.value as PcbOutlinePresetId)}
                style={{ flex: 1, fontSize: 11, padding: '2px 4px', borderRadius: 5, border: '1px solid var(--stroke, rgba(15,23,42,.18))', background: 'var(--bg-window, #fff)', color: 'inherit' }}
              >
                {PCB_OUTLINE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Floating Layers and Objects Panel */}
      <div style={{ ...cardStyle, width: layersOpen ? 236 : 152, pointerEvents: 'auto' }}>
        <div style={headStyle}>
          <span>Layers and Objects</span>
          <button type="button" onClick={() => setLayersOpen(!layersOpen)} style={{ border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 12 }} title={layersOpen ? 'Collapse' : 'Expand'}>
            {layersOpen ? '−' : '+'}
          </button>
        </div>
        {layersOpen && (
          <div>
            <div style={{ display: 'flex', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))', fontSize: 10 }}>
              {([['all', 'All'], ['copper', 'Copper'], ['non-copper', 'Non-Copper'], ['object', 'Object']] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLayerTab(id)}
                  style={{
                    flex: 1, padding: '4px 2px', border: 'none', cursor: 'pointer',
                    background: layerTab === id ? 'rgba(10,132,255,.12)' : 'transparent',
                    color: layerTab === id ? '#0A84FF' : 'inherit',
                    fontWeight: layerTab === id ? 700 : 400
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              {layerTab === 'object' ? (
                OBJECT_LABELS.map(([id, label]) => {
                  const st = objectVis[id] ?? { selected: true, visible: true };
                  return (
                    <div
                      key={id}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px',
                        borderBottom: '1px solid var(--stroke, rgba(15,23,42,.06))'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setObjectVis((prev) => ({ ...prev, [id]: { ...st, selected: !st.selected } }))}
                        style={{ width: 18, border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 11, color: 'inherit' }}
                        title={`Toggle ${label} selection`}
                      >
                        {st.selected ? '✓' : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setObjectVis((prev) => ({ ...prev, [id]: { ...st, visible: !st.visible } }))}
                        style={{ width: 18, border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 12, opacity: st.visible ? 1 : 0.25, color: 'inherit' }}
                        title={st.visible ? `Hide ${label}` : `Show ${label}`}
                      >
                        {id === 'all' ? '' : '👁'}
                      </button>
                      <span style={{ fontSize: 11.5 }}>{label}</span>
                    </div>
                  );
                })
              ) : (
                visibleLayers.map((l) => (
                  <div
                    key={l.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px',
                      borderBottom: '1px solid var(--stroke, rgba(15,23,42,.06))',
                      background: l.active ? 'rgba(10,132,255,.07)' : 'transparent',
                      cursor: l.onSelect ? 'pointer' : 'default'
                    }}
                    onClick={l.onSelect}
                  >
                    <span style={{ width: 22, height: 14, borderRadius: 2, background: l.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#fff', fontWeight: 700 }}>
                      {l.active ? '✎' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); l.toggle(); }}
                      title={l.on ? `Hide ${l.label}` : `Show ${l.label}`}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 12, opacity: l.on ? 1 : 0.3, color: 'inherit' }}
                    >
                      👁
                    </button>
                    <span style={{ fontSize: 11.5 }}>{l.label}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>

    {/* Floating Right-Side Canvas/Grid/Routing Properties Inspector */}
    <div style={{ ...cardStyle, position: 'absolute', top: 52, right: 10, zIndex: 28, width: propsOpen ? 236 : 124 }}>
      <div style={headStyle}>
        <span>Properties</span>
        <button type="button" onClick={() => setPropsOpen(!propsOpen)} style={{ border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 12 }} title={propsOpen ? 'Collapse' : 'Expand'}>
          {propsOpen ? '−' : '+'}
        </button>
      </div>
      {propsOpen && (
        <div style={{ padding: 8, display: 'grid', gap: 5, fontSize: 11, maxHeight: 360, overflowY: 'auto' }}>
          <div style={{ fontWeight: 700, opacity: 0.75, marginTop: 2 }}>Canvas Properties</div>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Units</span>
            <select value={units} onChange={(e: { target: { value: string } }) => setUnits(e.target.value as 'mm' | 'mil' | 'in')} style={{ width: 96, fontSize: 11 }}>
              <option value="mm">mm</option><option value="mil">mil</option><option value="in">inch</option>
            </select>
          </label>
          <div style={{ fontWeight: 700, opacity: 0.75, marginTop: 4 }}>Grid</div>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Visible Grid</span>
            <input type="checkbox" checked={gridVisible} onChange={(e: { target: { checked: boolean } }) => setGridVisible(e.target.checked)} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Grid Style</span>
            <select value={gridStyle} onChange={(e: { target: { value: string } }) => setGridStyle(e.target.value as 'line' | 'dot')} style={{ width: 96, fontSize: 11 }}>
              <option value="line">line</option><option value="dot">dot</option>
            </select>
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Grid Size</span>
            <input type="number" step={0.1} value={gridSizeMm} onChange={(e: { target: { value: string } }) => setGridSizeMm(Number(e.target.value))} style={{ width: 96, fontSize: 11 }} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Snap Size</span>
            <input type="number" step={0.05} value={snapSizeMm} onChange={(e: { target: { value: string } }) => setSnapSizeMm(Number(e.target.value))} style={{ width: 96, fontSize: 11 }} />
          </label>
          <div style={{ fontWeight: 700, opacity: 0.75, marginTop: 4 }}>Routing</div>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Width ({units})</span>
            <input type="number" step={0.05} value={routingWidthMm} onChange={(e: { target: { value: string } }) => setRoutingWidthMm(Number(e.target.value))} style={{ width: 96, fontSize: 11 }} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Angle</span>
            <select value={routingAngle} onChange={(e: { target: { value: string } }) => setRoutingAngle(e.target.value as '45' | '90' | 'free')} style={{ width: 96, fontSize: 11 }}>
              <option value="45">Line 45°</option><option value="90">Line 90°</option><option value="free">Free</option>
            </select>
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Conflict</span>
            <select value={routingConflict} onChange={(e: { target: { value: string } }) => setRoutingConflict(e.target.value as 'ignore' | 'block' | 'push')} style={{ width: 96, fontSize: 11 }}>
              <option value="block">Block</option><option value="push">Push & Shove</option><option value="ignore">Ignore</option>
            </select>
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Remove Loop</span>
            <input type="checkbox" checked={removeLoop} onChange={(e: { target: { checked: boolean } }) => setRemoveLoop(e.target.checked)} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Copper Zone</span>
            <select value={copperZoneVis} onChange={(e: { target: { value: string } }) => setCopperZoneVis(e.target.value as 'visible' | 'hidden')} style={{ width: 96, fontSize: 11 }}>
              <option value="visible">Visible</option><option value="hidden">Hidden</option>
            </select>
          </label>
        </div>
      )}
    </div>
    </>
  );
}
