/* Docked, non-overlapping PCB Tools, 13-Layer Stack (All / Copper / Non-Copper / Object),
 * and Canvas/Grid/Routing Properties panel for Schemarick PCB Studio.
 * Designed to sit cleanly inside a flex workspace row so nothing ever overlaps the PCB or clips under rulers.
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
  darkStudio?: boolean;
  onLayerExtraChange?: (extra: Record<string, boolean>) => void;
  onObjectVisChange?: (obj: Record<string, { selected: boolean; visible: boolean }>) => void;
}

type LayerTab = 'all' | 'copper' | 'non-copper' | 'object';

const OBJECT_LABELS: ReadonlyArray<[string, string]> = [
  ['all', 'All'], ['component', 'Component'], ['prefix', 'Prefix'], ['name', 'Name'],
  ['track', 'Track'], ['pad', 'Pad'], ['via', 'Via'], ['hole', 'Hole'],
  ['copperArea', 'Copper Area'], ['circle', 'Circle']
];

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
  onImportLogo,
  darkStudio,
  onLayerExtraChange,
  onObjectVisChange
}: PcbStudioDockProps) {
  const [layerTab, setLayerTab] = useState<LayerTab>('all');
  const [collapsed, setCollapsed] = useState(false);
  const [copperZoneVis, setCopperZoneVis] = useState<'visible' | 'hidden'>('visible');
  const [extraVis, setExtraVis] = useState<Record<string, boolean>>({
    bottomSilk: true, topPaste: true, bottomPaste: true, topMask: true,
    bottomMask: true, outline: true, multi: true, doc: true, topAsm: true
  });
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

  const activeLayer: 'top' | 'bottom' = traceTool === 'bottom' ? 'bottom' : 'top';
  const toggleExtra = (id: string) => {
    setExtraVis((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (onLayerExtraChange) onLayerExtraChange(next);
      return next;
    });
  };

  const layerRows: Array<{ id: string; label: string; kind: 'copper' | 'non-copper'; color: string; on: boolean; toggle: () => void; active?: boolean; onSelect?: () => void }> = [
    { id: 'top', label: 'TopLayer', kind: 'copper', color: '#ef4444', on: showTop, toggle: () => setShowTop(!showTop), active: activeLayer === 'top', onSelect: () => setTraceTool('top') },
    { id: 'bottom', label: 'BottomLayer', kind: 'copper', color: '#2563eb', on: showBottom, toggle: () => setShowBottom(!showBottom), active: activeLayer === 'bottom', onSelect: () => setTraceTool('bottom') },
    { id: 'silk', label: 'TopSilkLayer', kind: 'non-copper', color: '#eab308', on: showSilk, toggle: () => setShowSilk(!showSilk) },
    { id: 'bottomSilk', label: 'BottomSilkLayer', kind: 'non-copper', color: '#22c55e', on: extraVis.bottomSilk, toggle: () => toggleExtra('bottomSilk') },
    { id: 'topPaste', label: 'TopPasteMask', kind: 'non-copper', color: '#64748b', on: extraVis.topPaste, toggle: () => toggleExtra('topPaste') },
    { id: 'bottomPaste', label: 'BottomPasteMask', kind: 'non-copper', color: '#991b1b', on: extraVis.bottomPaste, toggle: () => toggleExtra('bottomPaste') },
    { id: 'topMask', label: 'TopSolderMask', kind: 'non-copper', color: '#7e22ce', on: extraVis.topMask, toggle: () => toggleExtra('topMask') },
    { id: 'bottomMask', label: 'BottomSolderMask', kind: 'non-copper', color: '#06b6d4', on: extraVis.bottomMask, toggle: () => toggleExtra('bottomMask') },
    { id: 'rats', label: 'Ratlines', kind: 'non-copper', color: '#6366f1', on: showRatsnest, toggle: () => setShowRatsnest(!showRatsnest) },
    { id: 'outline', label: 'BoardOutLine', kind: 'non-copper', color: '#d946ef', on: extraVis.outline, toggle: () => toggleExtra('outline') },
    { id: 'multi', label: 'Multi-Layer', kind: 'copper', color: '#94a3b8', on: extraVis.multi, toggle: () => toggleExtra('multi') },
    { id: 'doc', label: 'Document', kind: 'non-copper', color: '#cbd5e1', on: extraVis.doc, toggle: () => toggleExtra('doc') },
    { id: 'topAsm', label: 'TopAssembly', kind: 'non-copper', color: '#10b981', on: extraVis.topAsm, toggle: () => toggleExtra('topAsm') }
  ];

  const visibleLayers = layerRows.filter((l) => layerTab === 'all' || l.kind === layerTab);

  const dockBg = darkStudio ? '#111827' : 'var(--bg-window, #ffffff)';
  const dockInk = darkStudio ? '#e2e8f0' : 'var(--ink, #0f172a)';
  const dockBorder = darkStudio ? 'rgba(148,163,184,0.18)' : 'var(--stroke, rgba(15,23,42,.14))';

  if (collapsed) {
    return (
      <div style={{
        width: 28, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center',
        paddingTop: 8, background: dockBg, color: dockInk,
        borderRight: `1px solid ${dockBorder}`
      }}>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand PCB Tools & Layers"
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit', fontSize: 13, fontWeight: 700 }}
        >
          »
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="PCB Tools and Layers"
      style={{
        width: 220, flexShrink: 0, minHeight: 0, display: 'flex', flexDirection: 'column',
        background: dockBg, color: dockInk,
        borderRight: `1px solid ${dockBorder}`, fontSize: 11.5, overflow: 'hidden'
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '6px 10px', borderBottom: `1px solid ${dockBorder}`,
        background: darkStudio ? '#0b1120' : undefined,
        fontWeight: 700, fontSize: 11.5, flexShrink: 0
      }}>
        <span>PCB Tools &amp; Layers</span>
        <button type="button" onClick={() => setCollapsed(true)} title="Collapse panel"
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit', fontSize: 13 }}>
          «
        </button>
      </div>

      {/* Tools Section */}
      <div style={{ padding: 8, borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))', display: 'grid', gap: 6, flexShrink: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4 }}>
          <button type="button" title="Select / Pan" onClick={() => { setTraceTool('none'); setMeasuring(false); }}
            style={{ padding: '4px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: traceTool === 'none' && !measuring ? 'rgba(37,99,235,.16)' : 'transparent', color: 'inherit' }}>
            ↖
          </button>
          <button type="button" title="Top Copper Track (F.Cu)" onClick={() => { setTraceTool('top'); setMeasuring(false); }}
            style={{ padding: '4px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: traceTool === 'top' ? 'rgba(239,68,68,.18)' : 'transparent', color: '#ef4444', fontWeight: 700 }}>
            ╱
          </button>
          <button type="button" title="Bottom Copper Track (B.Cu)" onClick={() => { setTraceTool('bottom'); setMeasuring(false); }}
            style={{ padding: '4px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: traceTool === 'bottom' ? 'rgba(37,99,235,.18)' : 'transparent', color: '#2563eb', fontWeight: 700 }}>
            ╲
          </button>
          <button type="button" title="Measure Distance (mm)" onClick={() => { setMeasuring(!measuring); setTraceTool('none'); }}
            style={{ padding: '4px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: measuring ? 'rgba(234,179,8,.18)' : 'transparent', color: 'inherit' }}>
            ↔
          </button>
          <button type="button" title="Import Silkscreen Logo" onClick={onImportLogo}
            style={{ padding: '4px 0', borderRadius: 5, cursor: 'pointer', border: '1px solid var(--stroke, rgba(15,23,42,.16))', background: 'transparent', color: 'inherit' }}>
            ▣
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
          {([
            ['W', 'Track', () => { setTraceTool('top'); setMeasuring(false); }],
            ['V', 'Via', () => { setTraceTool('bottom'); setMeasuring(false); }],
            ['E', copperZoneVis === 'visible' ? 'Hide Pour' : 'Show Pour', () => setCopperZoneVis((v) => (v === 'visible' ? 'hidden' : 'visible'))],
            ['N', 'Dim', () => { setMeasuring(!measuring); setTraceTool('none'); }]
          ] as const).map(([key, label, fn]) => (
            <button key={key} type="button" onClick={fn}
              style={{
                padding: '2px 5px', borderRadius: 4, cursor: 'pointer', fontSize: 10,
                border: '1px solid var(--stroke, rgba(15,23,42,.14))', background: 'transparent', color: 'inherit'
              }}>
              {label} <span className="muted">{key}</span>
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
          <span className="muted">Shape:</span>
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
        </label>
      </div>

      {/* Layer Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))', fontSize: 10, flexShrink: 0 }}>
        {([['all', 'All'], ['copper', 'Copper'], ['non-copper', 'Non-Cu'], ['object', 'Object']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setLayerTab(id)}
            style={{
              flex: 1, padding: '5px 2px', border: 'none', cursor: 'pointer',
              background: layerTab === id ? 'rgba(37,99,235,.12)' : 'transparent',
              color: layerTab === id ? '#2563eb' : 'inherit',
              fontWeight: layerTab === id ? 700 : 500
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Layer / Object Rows */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {layerTab === 'object' ? (
          OBJECT_LABELS.map(([id, label]) => {
            const st = objectVis[id] ?? { selected: true, visible: true };
            return (
              <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.06))' }}>
                <button type="button" onClick={() => setObjectVis((prev) => ({ ...prev, [id]: { ...st, selected: !st.selected } }))}
                  style={{ width: 16, border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 11, color: 'inherit' }}>
                  {st.selected ? '✓' : ''}
                </button>
                <button type="button" onClick={() => setObjectVis((prev) => {
                  const next = { ...prev, [id]: { ...st, visible: !st.visible } };
                  if (onObjectVisChange) onObjectVisChange(next);
                  return next;
                })}
                  style={{ width: 18, border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 11, opacity: st.visible ? 1 : 0.25, color: 'inherit' }}>
                  {id === 'all' ? '' : '👁'}
                </button>
                <span style={{ fontSize: 11 }}>{label}</span>
              </div>
            );
          })
        ) : (
          visibleLayers.map((l) => (
            <div
              key={l.id}
              onClick={l.onSelect}
              style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px',
                borderBottom: '1px solid var(--stroke, rgba(15,23,42,.06))',
                background: l.active ? 'rgba(37,99,235,.08)' : 'transparent',
                cursor: l.onSelect ? 'pointer' : 'default'
              }}
            >
              <span style={{ width: 18, height: 12, borderRadius: 2, background: l.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: '#fff', fontWeight: 700, flexShrink: 0 }}>
                {l.active ? '✎' : ''}
              </span>
              <button
                type="button"
                onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); l.toggle(); }}
                title={l.on ? `Hide ${l.label}` : `Show ${l.label}`}
                style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, fontSize: 11, opacity: l.on ? 1 : 0.25, color: 'inherit' }}
              >
                👁
              </button>
              <span style={{ fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.label}</span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
