/* EasyEDA-exact Right-Side Property Inspector Panel.
 * Default open showing "Selected Objects 0" -> Canvas Properties, Grid, Other, and pinned Mouse-X/Y/DX/DY.
 * Clicking any PCB component switches to "Selected Objects 1" -> Component Properties, Custom Properties,
 * Add Parameter, and interactive Pins & Nets list.
 */
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { arePcbInspectorPropsEqual } from './inspector-memo.ts';
import type { GamepadComponentSpec, PcbLayerName } from './pcb-gamepad-data.ts';
import type { GamepadGridSettings, GamepadLayerVisibility } from './PcbGamepadCanvas.tsx';
import { validateNumericInput } from './a11y-numeric.ts';
import type { UnitKind } from './a11y-numeric.ts';

export interface PcbInspectorPanelProps {
  components: GamepadComponentSpec[];
  selectedId: string | null;
  selectedCount?: number;
  onSelectComponent: (id: string | null) => void;
  onUpdateComponent: (id: string, patch: Partial<GamepadComponentSpec>) => void;
  onResetComponent: (id: string) => void;
  activeNetName: string | null;
  onSelectNet: (netName: string | null) => void;
  grid: GamepadGridSettings;
  setGrid: (next: GamepadGridSettings) => void;
  snapSize?: number;
  onChangeSnapSize?: (mm: number) => void;
  cursorMm?: { x: number; y: number } | null;
  layers: GamepadLayerVisibility;
  setLayers: (next: GamepadLayerVisibility) => void;
  boardStats: { vias: number; traces: number; nets: number };
  onCopyText: (label: string, text: string) => void;
  defaultCollapsed?: boolean;
  lightMode?: boolean;
  width?: number;
}

const rowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '104px 1fr',
  alignItems: 'center',
  gap: 6,
  padding: '4px 10px',
  fontSize: 12,
  borderBottom: '1px solid #f0f0f0'
};

interface UnitNumberInputProps {
  label: string;
  value: number;
  unit: string;
  expected?: UnitKind;
  min?: number;
  max?: number;
  step?: number;
  style?: CSSProperties;
  onCommit: (value: number) => void;
}

let unitInputSeq = 0;
let customParamSeq = 0;

interface CustomParam {
  id: string;
  key: string;
  value: string;
}

/**
 * Numeric field that accepts engineering suffixes (10mil, 0.25mm, 4k7, 100nF)
 * without swallowing intermediate typing, and explains range errors inline.
 */
function UnitNumberInput({ label, value, unit, expected, min, max, step, style, onCommit }: UnitNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const errorIdRef = useRef<string>('');
  if (!errorIdRef.current) errorIdRef.current = `pcb-unit-error-${++unitInputSeq}`;
  const errorId = errorIdRef.current;
  const text = draft ?? String(value);
  const validation = validateNumericInput(text, { min, max, unit, step }, expected);

  const commit = () => {
    if (draft == null) return;
    const check = validateNumericInput(draft, { min, max, unit, step }, expected);
    if (check.value != null && !check.error) {
      onCommit(check.value);
      setDraft(null);
    } else if (check.draft.state === 'empty') {
      setDraft(null);
    }
    /* Invalid drafts stay visible with their inline error until fixed or escaped. */
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <input
        aria-label={label}
        aria-invalid={validation.error ? true : undefined}
        aria-describedby={validation.error ? errorId : undefined}
        inputMode="text"
        style={{ ...style, borderColor: validation.error ? '#dc2626' : undefined }}
        value={text}
        onChange={(e: { target: { value: string } }) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e: { key: string; preventDefault: () => void; currentTarget: { blur: () => void } }) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
            if (!validation.error) e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setDraft(null);
          }
        }}
        title={validation.error || `Accepts ${unit}, mil, in and SI suffixes (4k7, 100nF, 3.3V)`}
      />
      {validation.error ? (
        <span id={errorId} role="alert" style={{ color: '#b91c1c', fontSize: 10.5, lineHeight: 1.25 }}>{validation.error}</span>
      ) : draft != null && validation.normalized ? (
        <span style={{ color: '#047857', fontSize: 10.5, lineHeight: 1.25 }}>{validation.normalized}</span>
      ) : null}
    </div>
  );
}

function PcbInspectorPanelBase({
  components,
  selectedId,
  selectedCount,
  onSelectComponent,
  onUpdateComponent,
  onResetComponent,
  activeNetName,
  onSelectNet,
  grid,
  setGrid,
  snapSize = 0.127,
  onChangeSnapSize,
  cursorMm,
  layers,
  setLayers,
  boardStats,
  onCopyText,
  defaultCollapsed = false,
  width = 248
}: PcbInspectorPanelProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [units, setUnits] = useState<'mm' | 'mil' | 'inch'>('mm');
  const [routingAngle, setRoutingAngle] = useState('45°');
  const [routingWidth, setRoutingWidth] = useState('0.254');
  const [routingConflict, setRoutingConflict] = useState('Ignore');
  const [removeLoop, setRemoveLoop] = useState('Yes');
  const [customParams, setCustomParams] = useState<CustomParam[]>([]);
  const [finderQuery, setFinderQuery] = useState('');

  /* Stable callbacks for the rows below: the per-row closures no longer
   * invalidate the memoized rows when the panel re-renders (0735). */
  const updateParam = useCallback((id: string, patch: Partial<Omit<CustomParam, 'id'>>) => {
    setCustomParams((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);
  const addParam = useCallback(() => {
    setCustomParams((prev) => [...prev, { id: `param-${++customParamSeq}`, key: `Param${prev.length + 1}`, value: '' }]);
  }, []);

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

  const inputStyle: CSSProperties = {
    width: '100%',
    height: 24,
    padding: '0 6px',
    borderRadius: 2,
    border: '1px solid #cccccc',
    background: '#ffffff',
    color: '#1f2329',
    fontSize: 12
  };

  const sectionHdr: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    padding: '6px 10px',
    background: '#f2f2f2',
    borderTop: '1px solid #dcdcdc',
    borderBottom: '1px solid #dcdcdc',
    fontWeight: 600,
    fontSize: 12,
    color: '#333333'
  };

  if (collapsed) {
    return (
      <div style={{
        width: 24, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center',
        paddingTop: 8, background: '#f5f5f5', color: '#333333', borderLeft: '1px solid #d4d4d4'
      }}>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Property Inspector"
          aria-label="Expand PCB Property Inspector"
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#4b5563', fontSize: 13, fontWeight: 700 }}
        >
          «
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="PCB Property Inspector"
      data-testid="pcb-right-sidebar"
      style={{
        width,
        flexShrink: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        color: '#262626',
        borderLeft: '1px solid #d4d4d4',
        fontSize: 12,
        overflow: 'hidden',
        colorScheme: 'light'
      }}
    >
      {/* Top Selected Objects Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '7px 10px', background: '#e8e8e8', borderBottom: '1px solid #d4d4d4',
        fontSize: 12, color: '#262626', flexShrink: 0
      }}>
        <span>Selected Objects <strong style={{ marginLeft: 8 }}>{selectedCount ?? (selected ? 1 : 0)}</strong></span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {selected && (
            <button
              type="button"
              onClick={() => onSelectComponent(null)}
              style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#2563eb', fontSize: 11 }}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse Inspector"
            aria-label="Collapse PCB Property Inspector"
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#666666', fontSize: 13 }}
          >
            »
          </button>
        </div>
      </div>

      {/* Scrollable Properties Body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {selected ? (
          <>
            <div style={sectionHdr}>▾ Component Properties</div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Prefix</span>
              <input aria-label="Component Prefix" style={inputStyle} value={selected.prefix} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { prefix: e.target.value })} />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Name</span>
              <input aria-label="Component Name" style={inputStyle} value={selected.name} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { name: e.target.value })} />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Value</span>
              <input aria-label="Component Value" style={inputStyle} value={selected.value} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { value: e.target.value })} />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Footprint</span>
              <span style={{ fontFamily: 'monospace', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis' }} title={selected.footprint}>{selected.footprint}</span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Layer</span>
              <select aria-label="Component Layer" style={inputStyle} value={selected.layer} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { layer: e.target.value as PcbLayerName })}>
                <option value="TopLayer">TopLayer</option>
                <option value="BottomLayer">BottomLayer</option>
                <option value="Multi-Layer">Multi-Layer</option>
                <option value="TopAssembly">TopAssembly</option>
                <option value="TopSilkLayer">TopSilkLayer</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Center-X (mm)</span>
              <UnitNumberInput
                label="X position in mm"
                value={selected.xMm}
                unit="mm"
                expected="length"
                step={0.5}
                style={inputStyle}
                onCommit={(v) => onUpdateComponent(selected.id, { xMm: v })}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Center-Y (mm)</span>
              <UnitNumberInput
                label="Y position in mm"
                value={selected.yMm}
                unit="mm"
                expected="length"
                step={0.5}
                style={inputStyle}
                onCommit={(v) => onUpdateComponent(selected.id, { yMm: v })}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Rotation (°)</span>
              <select aria-label="Component rotation" style={inputStyle} value={selected.rotationDeg} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { rotationDeg: parseInt(e.target.value, 10) || 0 })}>
                <option value={0}>0</option>
                <option value={90}>90</option>
                <option value={180}>180</option>
                <option value={270}>270</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Lock</span>
              <select aria-label="Lock component" style={inputStyle} value={selected.locked ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { locked: e.target.value === 'Yes' })}>
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Display Prefix</span>
              <select aria-label="Display Prefix" style={inputStyle} value={selected.prefixVisible ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { prefixVisible: e.target.value === 'Yes' })}>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>

            <div style={sectionHdr}>▾ Custom Properties</div>
            <div style={rowStyle}><span style={{ color: '#595959' }}>Supplier Part</span><span style={{ color: '#2563eb', fontFamily: 'monospace', fontSize: 11 }} title={selected.lcsc}>{selected.lcsc}</span></div>
            <div style={rowStyle}><span style={{ color: '#595959' }}>Manufacturer</span><span style={{ fontSize: 11 }} title={selected.manufacturer}>{selected.manufacturer}</span></div>
            {customParams.map((cp) => (
              <div key={cp.id} style={rowStyle}>
                <input
                  aria-label={`Custom parameter ${cp.key || 'name'}`}
                  style={{ ...inputStyle, fontSize: 11 }}
                  value={cp.key}
                  onChange={(e: { target: { value: string } }) => updateParam(cp.id, { key: e.target.value })}
                />
                <input
                  aria-label={`Custom parameter ${cp.key || 'value'}`}
                  style={{ ...inputStyle, fontSize: 11 }}
                  value={cp.value}
                  onChange={(e: { target: { value: string } }) => updateParam(cp.id, { value: e.target.value })}
                />
              </div>
            ))}
            <div style={{ padding: '6px 10px', display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={addParam}
                style={{ flex: 1, padding: '4px 6px', borderRadius: 3, border: '1px solid #cccccc', background: '#f7f7f7', color: '#1f2329', cursor: 'pointer', fontSize: 11.5 }}
              >
                + Add Parameter
              </button>
              <button
                type="button"
                onClick={() => onResetComponent(selected.id)}
                style={{ padding: '4px 8px', borderRadius: 3, border: '1px solid #cccccc', background: '#fff5f5', color: '#dc2626', cursor: 'pointer', fontSize: 11.5 }}
              >
                Reset
              </button>
            </div>

            {selected.pins.length > 0 && (
              <>
                <div style={sectionHdr}>▾ Pins &amp; Nets ({selected.pins.length})</div>
                <div style={{ padding: '4px 6px' }}>
                  {selected.pins.map((p) => {
                    const isNetOn = activeNetName === p.net;
                    return (
                      <button
                        key={p.pin}
                        type="button"
                        onClick={() => onSelectNet(isNetOn ? null : p.net)}
                        style={{
                          width: '100%', display: 'grid', gridTemplateColumns: '24px 1fr 1fr',
                          padding: '3px 4px', border: 'none', borderRadius: 2, cursor: 'pointer',
                          background: isNetOn ? '#eaf2ff' : 'transparent', color: isNetOn ? '#1d4ed8' : '#262626',
                          fontSize: 11, fontFamily: 'monospace', textAlign: 'left'
                        }}
                      >
                        <span style={{ color: '#8c8c8c' }}>{p.pin}</span>
                        <span>{p.name}</span>
                        <span style={{ color: '#2563eb' }}>{p.net}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div style={{ padding: '6px 10px' }}>
              <button
                type="button"
                onClick={() => onCopyText('coords', `${selected.prefix}: (${selected.xMm.toFixed(2)}mm, ${selected.yMm.toFixed(2)}mm)`)}
                style={{ width: '100%', padding: '4px 8px', borderRadius: 3, border: '1px solid #cccccc', background: '#ffffff', color: '#1f2329', cursor: 'pointer', fontSize: 11.5 }}
              >
                Copy Coordinates
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Canvas Properties */}
            <div style={sectionHdr}>▾ Canvas Properties</div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Units</span>
              <select aria-label="Canvas Units" style={inputStyle} value={units} onChange={(e: { target: { value: string } }) => setUnits(e.target.value as 'mm' | 'mil' | 'inch')}>
                <option value="mm">mm</option>
                <option value="mil">mil</option>
                <option value="inch">inch</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Grid Visible</span>
              <select aria-label="Grid Visible" style={inputStyle} value={grid.brightness > 0.05 ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => setGrid({ ...grid, brightness: e.target.value === 'Yes' ? 1.0 : 0 })}>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Grid Style</span>
              <select aria-label="Grid style" style={inputStyle} value={grid.style} onChange={(e: { target: { value: string } }) => setGrid({ ...grid, style: e.target.value as 'lines' | 'dots' })}>
                <option value="lines">Line</option>
                <option value="dots">Dot</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Routing Width</span>
              <UnitNumberInput
                label="Routing Width"
                value={Number.parseFloat(routingWidth) || 0.254}
                unit="mm"
                expected="length"
                min={0.05}
                max={10}
                step={0.01}
                style={inputStyle}
                onCommit={(v) => setRoutingWidth(String(v))}
              />
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Routing Angle</span>
              <select aria-label="Routing Angle" style={inputStyle} value={routingAngle} onChange={(e: { target: { value: string } }) => setRoutingAngle(e.target.value)}>
                <option value="45°">45°</option>
                <option value="90°">90°</option>
                <option value="Free Angle">Free Angle</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Routing Conflict</span>
              <select aria-label="Routing Conflict" style={inputStyle} value={routingConflict} onChange={(e: { target: { value: string } }) => setRoutingConflict(e.target.value)}>
                <option value="Ignore">Ignore</option>
                <option value="Block">Block</option>
                <option value="RoundTrack">RoundTrack</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Remove Loop</span>
              <select aria-label="Remove Loop" style={inputStyle} value={removeLoop} onChange={(e: { target: { value: string } }) => setRemoveLoop(e.target.value)}>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>

            {/* Grid Section */}
            <div style={sectionHdr}>▾ Grid</div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Grid Size</span>
              <select aria-label="Grid size in mm" style={inputStyle} value={grid.sizeMm} onChange={(e: { target: { value: string } }) => setGrid({ ...grid, sizeMm: parseFloat(e.target.value) || 1 })}>
                <option value={0.5}>0.5 mm</option>
                <option value={1}>1 mm</option>
                <option value={2}>2 mm</option>
                <option value={2.54}>2.54 mm</option>
                <option value={5}>5 mm</option>
                <option value={10}>10 mm</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={{ color: '#595959' }}>Snap Size</span>
              <select
                aria-label="Snap size in mm"
                style={inputStyle}
                value={snapSize}
                onChange={(e: { target: { value: string } }) => onChangeSnapSize && onChangeSnapSize(parseFloat(e.target.value) || 0.127)}
              >
                <option value={0.0254}>0.0254 mm</option>
                <option value={0.127}>0.127 mm</option>
                <option value={0.254}>0.254 mm</option>
                <option value={0.5}>0.5 mm</option>
                <option value={1}>1 mm</option>
                <option value={2.54}>2.54 mm</option>
              </select>
            </div>

            {/* Other Section */}
            <div style={sectionHdr}>▾ Other</div>
            <div style={rowStyle}><span style={{ color: '#595959' }}>Board Size</span><span style={{ fontFamily: 'monospace', fontSize: 11 }}>150 × 85 mm</span></div>
            <div style={rowStyle}><span style={{ color: '#595959' }}>Objects</span><span style={{ fontFamily: 'monospace', fontSize: 11 }}>{components.length}p · {boardStats.traces}t · {boardStats.vias}v</span></div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', padding: '6px 10px', fontSize: 11 }}>
              {([
                ['copperPour', 'Copper Pour'],
                ['dimensions', 'Dimensions'],
                ['keepouts', 'Keepout'],
                ['originAxes', 'Origin Axes']
              ] as const).map(([key, label]) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                  <input type="checkbox" aria-label={label} checked={layers[key]} onChange={(e: { target: { checked: boolean } }) => setLayers({ ...layers, [key]: e.target.checked })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {/* Quick Part Finder */}
            <div style={sectionHdr}>▾ Components ({filteredComponents.length})</div>
            <div style={{ padding: '5px 8px' }}>
              <input
                type="search"
                aria-label="Find component"
                placeholder="Find U2, R4, LED1…"
                value={finderQuery}
                onChange={(e: { target: { value: string } }) => setFinderQuery(e.target.value)}
                style={{ ...inputStyle, height: 26 }}
              />
            </div>
            <div style={{ maxHeight: 150, overflowY: 'auto' }}>
              {filteredComponents.slice(0, 24).map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => onSelectComponent(comp.id)}
                  style={{
                    width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '4px 10px', border: 'none', borderBottom: '1px solid #f5f5f5',
                    background: '#ffffff', color: '#1f2329', cursor: 'pointer', fontSize: 11, textAlign: 'left'
                  }}
                >
                  <span><strong style={{ fontFamily: 'monospace', color: '#1f2329' }}>{comp.prefix}</strong> <span style={{ color: '#6b7280' }}>{comp.value}</span></span>
                  <span style={{ color: '#9ca3af', fontFamily: 'monospace', fontSize: 10 }}>{comp.footprint}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Pinned Bottom EasyEDA Mouse Coordinate Readout */}
      <div style={{
        borderTop: '1px solid #d4d4d4',
        background: '#f7f7f7',
        padding: '6px 10px',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '3px 8px',
        fontSize: 11,
        fontFamily: 'monospace',
        color: '#434343',
        flexShrink: 0
      }}>
        <div>Mouse-X: <strong>{cursorMm ? cursorMm.x.toFixed(2) : '0.00'}</strong></div>
        <div>Mouse-Y: <strong>{cursorMm ? cursorMm.y.toFixed(2) : '0.00'}</strong></div>
        <div>Mouse-DX: <strong>0.00</strong></div>
        <div>Mouse-DY: <strong>0.00</strong></div>
      </div>
    </aside>
  );
}

/* 0735: the inspector re-renders on every pointer move; memo with a structural
 * comparator keeps it from re-diffing hundreds of rows when nothing it shows changed. */
export default memo(PcbInspectorPanelBase, arePcbInspectorPropsEqual);
