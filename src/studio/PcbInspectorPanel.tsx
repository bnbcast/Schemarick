/* Docked Desktop Studio Right-Side Property Inspector (EasyEDA Pro / Altium style).
 * Inspects every single component on the PCB down to 0603 SMD resistors/capacitors/LEDs,
 * mounting holes, silkscreen logos, headers, and traces with live-editable properties.
 */
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GamepadComponentSpec, PcbLayerName } from './pcb-gamepad-data.ts';
import type { GamepadGridSettings, GamepadLayerVisibility } from './PcbGamepadCanvas.tsx';

export interface PcbInspectorPanelProps {
  components: GamepadComponentSpec[];
  selectedId: string | null;
  onSelectComponent: (id: string | null) => void;
  onUpdateComponent: (id: string, patch: Partial<GamepadComponentSpec>) => void;
  onResetComponent: (id: string) => void;
  activeNetName: string | null;
  onSelectNet: (netName: string | null) => void;
  grid: GamepadGridSettings;
  setGrid: (next: GamepadGridSettings) => void;
  layers: GamepadLayerVisibility;
  setLayers: (next: GamepadLayerVisibility) => void;
  boardStats: { vias: number; traces: number; nets: number };
  onCopyText: (label: string, text: string) => void;
}

const sectionTitle: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: '#94a3b8',
  padding: '6px 10px 4px',
  background: 'rgba(255,255,255,0.03)',
  borderTop: '1px solid rgba(255,255,255,0.07)',
  borderBottom: '1px solid rgba(255,255,255,0.07)'
};

const rowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '92px 1fr',
  alignItems: 'center',
  gap: 6,
  padding: '3px 10px',
  fontSize: 11
};

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '2px 5px',
  borderRadius: 4,
  border: '1px solid rgba(148,163,184,0.24)',
  background: '#0f172a',
  color: '#f8fafc',
  fontSize: 11,
  fontFamily: 'monospace'
};

export default function PcbInspectorPanel({
  components,
  selectedId,
  onSelectComponent,
  onUpdateComponent,
  onResetComponent,
  activeNetName,
  onSelectNet,
  grid,
  setGrid,
  layers,
  setLayers,
  boardStats,
  onCopyText
}: PcbInspectorPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [finderQuery, setFinderQuery] = useState('');

  const selected = useMemo(
    () => (selectedId ? components.find((c) => c.id === selectedId) ?? null : null),
    [selectedId, components]
  );

  const filteredComponents = useMemo(() => {
    const q = finderQuery.trim().toLowerCase();
    return components.filter(
      (c) => !q || `${c.prefix} ${c.name} ${c.footprint} ${c.value} ${c.kind}`.toLowerCase().includes(q)
    );
  }, [components, finderQuery]);

  if (collapsed) {
    return (
      <div
        style={{
          width: 28,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          paddingTop: 8,
          background: '#111827',
          color: '#e2e8f0',
          borderLeft: '1px solid rgba(148,163,184,0.18)'
        }}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Property Inspector"
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit', fontSize: 13, fontWeight: 700 }}
        >
          «
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="PCB Property Inspector"
      style={{
        width: 274,
        flexShrink: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#111827',
        color: '#e2e8f0',
        borderLeft: '1px solid rgba(148,163,184,0.18)',
        fontSize: 11.5,
        overflow: 'hidden'
      }}
    >
      {/* Inspector Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 10px',
          borderBottom: '1px solid rgba(148,163,184,0.16)',
          background: '#0b1120',
          fontWeight: 700,
          fontSize: 11.5,
          flexShrink: 0
        }}
      >
        <span>{selected ? `Inspector — ${selected.prefix}` : 'Inspector & Canvas'}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {selected && (
            <button
              type="button"
              onClick={() => onSelectComponent(null)}
              title="Deselect component (Esc)"
              style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 11 }}
            >
              All
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse Inspector"
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 13 }}
          >
            »
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingBottom: 14 }}>
        {selected ? (
          <>
            {/* Component Summary Banner */}
            <div style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ padding: '1px 6px', borderRadius: 4, background: 'rgba(250,204,21,0.18)', color: '#facc15', fontFamily: 'monospace', fontWeight: 700, fontSize: 12 }}>
                    {selected.prefix}
                  </span>
                  <span style={{ fontSize: 10, textTransform: 'uppercase', color: '#38bdf8', fontFamily: 'monospace' }}>
                    {selected.kind}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {selected.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateComponent(selected.id, { locked: !selected.locked })}
                style={{
                  padding: '3px 7px',
                  borderRadius: 4,
                  fontSize: 10.5,
                  cursor: 'pointer',
                  border: '1px solid rgba(148,163,184,0.28)',
                  background: selected.locked ? 'rgba(239,68,68,0.2)' : 'rgba(15,23,42,0.7)',
                  color: selected.locked ? '#f87171' : '#cbd5e1'
                }}
              >
                {selected.locked ? 'Locked' : 'Unlocked'}
              </button>
            </div>

            {/* Basic Properties */}
            <div style={sectionTitle}>Basic Properties</div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Prefix</span>
              <input
                aria-label="Component Prefix"
                style={inputStyle}
                value={selected.prefix}
                onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { prefix: e.target.value })}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Name</span>
              <input
                aria-label="Component Name"
                style={inputStyle}
                value={selected.name}
                onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { name: e.target.value })}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Value</span>
              <input
                aria-label="Component Value"
                style={inputStyle}
                value={selected.value}
                onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { value: e.target.value })}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Footprint</span>
              <span style={{ fontFamily: 'monospace', color: '#f1f5f9', fontSize: 10.5 }}>{selected.footprint}</span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Layer</span>
              <select
                aria-label="Component Layer"
                style={inputStyle}
                value={selected.layer}
                onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { layer: e.target.value as PcbLayerName })}
              >
                <option value="TopLayer">TopLayer</option>
                <option value="BottomLayer">BottomLayer</option>
                <option value="Multi-Layer">Multi-Layer</option>
                <option value="TopAssembly">TopAssembly</option>
                <option value="TopSilkLayer">TopSilkLayer</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>LCSC / Part</span>
              <span style={{ fontFamily: 'monospace', color: '#7dd3fc', fontSize: 10.5 }}>{selected.lcsc}</span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Mfr</span>
              <span style={{ color: '#cbd5e1', fontSize: 10.5 }}>{selected.manufacturer}</span>
            </div>

            {/* Placement & Geometry */}
            <div style={sectionTitle}>Location &amp; Geometry</div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>X (mm)</span>
              <input
                aria-label="X position in mm"
                type="number"
                step="0.5"
                style={inputStyle}
                value={selected.xMm}
                onChange={(e: { target: { value: string } }) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) onUpdateComponent(selected.id, { xMm: v });
                }}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Y (mm)</span>
              <input
                aria-label="Y position in mm"
                type="number"
                step="0.5"
                style={inputStyle}
                value={selected.yMm}
                onChange={(e: { target: { value: string } }) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) onUpdateComponent(selected.id, { yMm: v });
                }}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Rotation (°)</span>
              <select
                aria-label="Component rotation"
                style={inputStyle}
                value={selected.rotationDeg}
                onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { rotationDeg: parseInt(e.target.value, 10) || 0 })}
              >
                <option value={0}>0°</option>
                <option value={90}>90°</option>
                <option value={180}>180°</option>
                <option value={270}>270°</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Size (mm)</span>
              <span style={{ fontFamily: 'monospace', fontSize: 10.5 }}>{selected.widthMm.toFixed(1)} × {selected.heightMm.toFixed(1)}</span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Pads / Drill</span>
              <span style={{ fontFamily: 'monospace', fontSize: 10.5 }}>
                {selected.padCount} pads{selected.drillMm ? ` · Ø${selected.drillMm}mm` : ' · SMD'}
              </span>
            </div>

            {/* Silkscreen */}
            <div style={sectionTitle}>Silkscreen &amp; Visibility</div>
            <div style={{ display: 'flex', gap: 12, padding: '5px 10px', fontSize: 11 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selected.prefixVisible}
                  onChange={(e: { target: { checked: boolean } }) => onUpdateComponent(selected.id, { prefixVisible: e.target.checked })}
                />
                <span>Show Prefix</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selected.nameVisible}
                  onChange={(e: { target: { checked: boolean } }) => onUpdateComponent(selected.id, { nameVisible: e.target.checked })}
                />
                <span>Show Name</span>
              </label>
            </div>

            {/* Electrical */}
            <div style={sectionTitle}>Electrical Specification</div>
            <div style={{ padding: '4px 10px 6px', fontSize: 10.5, color: '#cbd5e1', lineHeight: 1.45 }}>
              {selected.tolerance && <div>Tolerance: <span style={{ fontFamily: 'monospace', color: '#f8fafc' }}>{selected.tolerance}</span></div>}
              {selected.rating && <div>Rating: <span style={{ fontFamily: 'monospace', color: '#f8fafc' }}>{selected.rating}</span></div>}
              <div style={{ marginTop: 4, color: '#94a3b8' }}>{selected.description}</div>
            </div>

            {/* Pinout & Nets */}
            {selected.pins.length > 0 && (
              <>
                <div style={sectionTitle}>Pins &amp; Nets ({selected.pins.length})</div>
                <div style={{ padding: '4px 6px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '42px 58px 1fr 34px', fontSize: 9.5, color: '#64748b', padding: '2px 4px', fontFamily: 'monospace' }}>
                    <span>PIN</span><span>NAME</span><span>NET</span><span>TYPE</span>
                  </div>
                  {selected.pins.map((p) => {
                    const isNetOn = activeNetName === p.net;
                    return (
                      <button
                        key={p.pin}
                        type="button"
                        onClick={() => onSelectNet(isNetOn ? null : p.net)}
                        style={{
                          width: '100%',
                          display: 'grid',
                          gridTemplateColumns: '42px 58px 1fr 34px',
                          alignItems: 'center',
                          textAlign: 'left',
                          padding: '3px 4px',
                          border: 'none',
                          borderRadius: 4,
                          cursor: 'pointer',
                          fontSize: 10,
                          fontFamily: 'monospace',
                          background: isNetOn ? 'rgba(56,189,248,0.2)' : 'transparent',
                          color: isNetOn ? '#38bdf8' : '#e2e8f0'
                        }}
                      >
                        <span style={{ color: '#94a3b8' }}>{p.pin}</span>
                        <span>{p.name}</span>
                        <span style={{ color: isNetOn ? '#38bdf8' : '#facc15', fontWeight: isNetOn ? 700 : 500 }}>{p.net}</span>
                        <span style={{ color: '#64748b', fontSize: 9 }}>{p.type}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Quick Actions */}
            <div style={{ display: 'flex', gap: 6, padding: '8px 10px 0' }}>
              <button
                type="button"
                onClick={() => onCopyText('coords', `${selected.prefix}: (${selected.xMm.toFixed(2)}mm, ${selected.yMm.toFixed(2)}mm)`)}
                style={{ flex: 1, padding: '4px 6px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.28)', background: '#1e293b', color: '#f8fafc', fontSize: 10.5, cursor: 'pointer' }}
              >
                Copy Coords
              </button>
              <button
                type="button"
                onClick={() => onResetComponent(selected.id)}
                style={{ flex: 1, padding: '4px 6px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.28)', background: '#1e293b', color: '#fca5a5', fontSize: 10.5, cursor: 'pointer' }}
              >
                Reset
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Canvas & Grid Settings */}
            <div style={sectionTitle}>Board Specification</div>
            <div style={rowStyle}><span style={{ color: '#94a3b8' }}>Outline</span><span style={{ fontFamily: 'monospace' }}>150 × 85 mm</span></div>
            <div style={rowStyle}><span style={{ color: '#94a3b8' }}>Layers</span><span style={{ fontFamily: 'monospace' }}>2 (Top / Bottom)</span></div>
            <div style={rowStyle}><span style={{ color: '#94a3b8' }}>Stats</span><span style={{ fontFamily: 'monospace', fontSize: 10 }}>{components.length}p · {boardStats.traces}t · {boardStats.vias}v · {boardStats.nets}n</span></div>

            <div style={sectionTitle}>Grid &amp; View Settings</div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Grid Size</span>
              <select
                aria-label="Grid size in mm"
                style={inputStyle}
                value={grid.sizeMm}
                onChange={(e: { target: { value: string } }) => setGrid({ ...grid, sizeMm: parseFloat(e.target.value) || 1 })}
              >
                <option value={0.5}>0.5 mm (Ultra Fine)</option>
                <option value={1}>1.0 mm (Dense)</option>
                <option value={2}>2.0 mm</option>
                <option value={2.54}>2.54 mm (100 mil)</option>
                <option value={5}>5.0 mm</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Major Step</span>
              <select
                aria-label="Major grid multiplier"
                style={inputStyle}
                value={grid.majorMult}
                onChange={(e: { target: { value: string } }) => setGrid({ ...grid, majorMult: parseInt(e.target.value, 10) || 5 })}
              >
                <option value={2}>Every 2 cells</option>
                <option value={5}>Every 5 cells</option>
                <option value={10}>Every 10 cells</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Grid Style</span>
              <select
                aria-label="Grid style"
                style={inputStyle}
                value={grid.style}
                onChange={(e: { target: { value: string } }) => setGrid({ ...grid, style: e.target.value as 'lines' | 'dots' })}
              >
                <option value="lines">Lines</option>
                <option value="dots">Dots</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#94a3b8' }}>Contrast</span>
              <input
                aria-label="Grid brightness"
                type="range"
                min={0.4}
                max={1.8}
                step={0.1}
                value={grid.brightness}
                onChange={(e: { target: { value: string } }) => setGrid({ ...grid, brightness: parseFloat(e.target.value) })}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', padding: '6px 10px', fontSize: 10.5 }}>
              {([
                ['copperPour', 'Copper Pour'],
                ['dimensions', 'Dimensions'],
                ['keepouts', 'Keepout Boxes'],
                ['originAxes', 'Origin Axes'],
                ['vias', 'Stitch Vias'],
                ['tracks', 'Copper Tracks']
              ] as const).map(([key, label]) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={(e: { target: { checked: boolean } }) => setLayers({ ...layers, [key]: e.target.checked })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {/* Quick Component Finder for every tiny part */}
            <div style={sectionTitle}>All Components ({filteredComponents.length})</div>
            <div style={{ padding: '6px 8px 4px' }}>
              <input
                type="search"
                placeholder="Search R4, C7, LED1, U2, Y1…"
                value={finderQuery}
                onChange={(e: { target: { value: string } }) => setFinderQuery(e.target.value)}
                style={{ ...inputStyle, fontFamily: 'sans-serif', padding: '4px 7px' }}
              />
            </div>
            <div style={{ display: 'grid', gap: 1, padding: '0 6px' }}>
              {filteredComponents.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => onSelectComponent(comp.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '4px 6px',
                    border: 'none',
                    borderRadius: 4,
                    background: 'transparent',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                    fontSize: 10.5,
                    textAlign: 'left'
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <strong style={{ color: '#facc15', fontFamily: 'monospace', minWidth: 42 }}>{comp.prefix}</strong>
                    <span style={{ color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {comp.value}
                    </span>
                  </span>
                  <span style={{ color: '#64748b', fontFamily: 'monospace', fontSize: 9.5, flexShrink: 0 }}>
                    {comp.footprint}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
