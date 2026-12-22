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
  hideCollapseButton?: boolean;
}

const rowStyle: CSSProperties = { display: 'grid', gridTemplateColumns: '100px minmax(0, 1fr)', alignItems: 'center', gap: 6, padding: '5px 10px', borderBottom: '1px solid var(--stroke)' };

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
  width = 248,
  hideCollapseButton = false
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
    height: 25,
    padding: '0 7px',
    borderRadius: 6,
    border: '1px solid var(--mac-hairline-strong)',
    background: 'var(--mac-field-bg)',
    color: 'var(--text-1)',
    fontSize: 12
  };

  const sectionHdr: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 10px',
    background: 'var(--mac-hover)',
    borderBlock: '1px solid var(--mac-hairline)',
    fontWeight: 600,
    fontSize: 11,
    letterSpacing: '0.01em',
    color: 'var(--text-2)'
  };

  const lblStyle: CSSProperties = { color: 'var(--text-2)', fontSize: 11.5 };

  if (collapsed) {
    return (
      <div style={{
        width: 26, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center',
        paddingTop: 8, background: 'var(--mac-inspector-bg)', color: 'var(--text-2)', borderLeft: '1px solid var(--mac-hairline)'
      }}>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Property Inspector"
          aria-label="Expand PCB Property Inspector"
          className="sw-btn"
          style={{ width: 22, height: 24, minWidth: 22, padding: 0 }}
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
      className="sw-inspector-aside"
      style={{ width }}
    >
      {/* Top Selected Objects Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '8px 10px', background: 'transparent', borderBottom: '1px solid var(--mac-hairline)',
        fontSize: 12, fontWeight: 600, color: 'var(--text-1)', flexShrink: 0
      }}>
        <span>Selected Objects <strong style={{ marginLeft: 6, fontVariantNumeric: 'tabular-nums' }}>{selectedCount ?? (selected ? 1 : 0)}</strong></span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {selected && (
            <button
              type="button"
              onClick={() => onSelectComponent(null)}
              className="sw-btn"
              style={{ height: 22, padding: '0 6px', color: 'var(--accent-bright)', fontSize: 11 }}
            >
              Clear
            </button>
          )}
          {!hideCollapseButton && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Collapse Inspector"
              aria-label="Collapse PCB Property Inspector"
              className="sw-btn"
              style={{ width: 22, height: 22, minWidth: 22, padding: 0, color: 'var(--text-2)' }}
            >
              »
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Properties Body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {selected ? (
          <>
            <div style={sectionHdr}>▾ Component Properties</div>
            <div style={rowStyle}>
              <span style={lblStyle}>Prefix</span>
              <input aria-label="Component Prefix" style={inputStyle} value={selected.prefix} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { prefix: e.target.value })} />
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Name</span>
              <input aria-label="Component Name" style={inputStyle} value={selected.name} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { name: e.target.value })} />
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Value</span>
              <input aria-label="Component Value" style={inputStyle} value={selected.value} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { value: e.target.value })} />
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Footprint</span>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis' }} title={selected.footprint}>{selected.footprint}</span>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Layer</span>
              <select aria-label="Component Layer" style={inputStyle} value={selected.layer} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { layer: e.target.value as PcbLayerName })}>
                <option value="TopLayer">TopLayer</option>
                <option value="BottomLayer">BottomLayer</option>
                <option value="Multi-Layer">Multi-Layer</option>
                <option value="TopAssembly">TopAssembly</option>
                <option value="TopSilkLayer">TopSilkLayer</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Center-X (mm)</span>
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
              <span style={lblStyle}>Center-Y (mm)</span>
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
              <span style={lblStyle}>Rotation (°)</span>
              <select aria-label="Component rotation" style={inputStyle} value={selected.rotationDeg} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { rotationDeg: parseInt(e.target.value, 10) || 0 })}>
                <option value={0}>0</option>
                <option value={90}>90</option>
                <option value={180}>180</option>
                <option value={270}>270</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Lock</span>
              <select aria-label="Lock component" style={inputStyle} value={selected.locked ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { locked: e.target.value === 'Yes' })}>
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Display Prefix</span>
              <select aria-label="Display Prefix" style={inputStyle} value={selected.prefixVisible ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => onUpdateComponent(selected.id, { prefixVisible: e.target.value === 'Yes' })}>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>

            <div style={sectionHdr}>▾ Custom Properties</div>
            <div style={rowStyle}><span style={lblStyle}>Supplier Part</span><span style={{ color: 'var(--accent-bright)', fontFamily: 'var(--mono)', fontSize: 11 }} title={selected.lcsc}>{selected.lcsc}</span></div>
            <div style={rowStyle}><span style={lblStyle}>Manufacturer</span><span style={{ fontSize: 11, color: 'var(--text-1)' }} title={selected.manufacturer}>{selected.manufacturer}</span></div>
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
                className="sw-btn subtle"
                style={{ flex: 1, height: 26 }}
              >
                + Add Parameter
              </button>
              <button
                type="button"
                onClick={() => onResetComponent(selected.id)}
                className="sw-btn danger"
                style={{ height: 26, borderColor: 'rgba(255,69,58,.35)' }}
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
                          padding: '4px 6px', border: 'none', borderRadius: 6, cursor: 'pointer',
                          background: isNetOn ? 'var(--mac-sel-bg)' : 'transparent',
                          color: isNetOn ? 'var(--accent-bright)' : 'var(--text-1)',
                          fontSize: 11, fontFamily: 'var(--mono)', textAlign: 'left'
                        }}
                      >
                        <span style={{ color: 'var(--text-3)' }}>{p.pin}</span>
                        <span>{p.name}</span>
                        <span style={{ color: 'var(--accent-bright)' }}>{p.net}</span>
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
                className="sw-btn subtle"
                style={{ width: '100%', height: 26 }}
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
              <span style={lblStyle}>Units</span>
              <select aria-label="Canvas Units" style={inputStyle} value={units} onChange={(e: { target: { value: string } }) => setUnits(e.target.value as 'mm' | 'mil' | 'inch')}>
                <option value="mm">mm</option>
                <option value="mil">mil</option>
                <option value="inch">inch</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Grid Visible</span>
              <select aria-label="Grid Visible" style={inputStyle} value={grid.brightness > 0.05 ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => setGrid({ ...grid, brightness: e.target.value === 'Yes' ? 1.0 : 0 })}>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Grid Style</span>
              <select aria-label="Grid style" style={inputStyle} value={grid.style} onChange={(e: { target: { value: string } }) => setGrid({ ...grid, style: e.target.value as 'lines' | 'dots' })}>
                <option value="lines">Line</option>
                <option value="dots">Dot</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Routing Width</span>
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
              <span style={lblStyle}>Routing Angle</span>
              <select aria-label="Routing Angle" style={inputStyle} value={routingAngle} onChange={(e: { target: { value: string } }) => setRoutingAngle(e.target.value)}>
                <option value="45°">45°</option>
                <option value="90°">90°</option>
                <option value="Free Angle">Free Angle</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Routing Conflict</span>
              <select aria-label="Routing Conflict" style={inputStyle} value={routingConflict} onChange={(e: { target: { value: string } }) => setRoutingConflict(e.target.value)}>
                <option value="Ignore">Ignore</option>
                <option value="Block">Block</option>
                <option value="RoundTrack">RoundTrack</option>
              </select>
            </div>
            <div style={rowStyle}>
              <span style={lblStyle}>Remove Loop</span>
              <select aria-label="Remove Loop" style={inputStyle} value={removeLoop} onChange={(e: { target: { value: string } }) => setRemoveLoop(e.target.value)}>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>

            {/* Grid Section */}
            <div style={sectionHdr}>▾ Grid</div>
            <div style={rowStyle}>
              <span style={lblStyle}>Grid Size</span>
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
              <span style={lblStyle}>Snap Size</span>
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
            <div style={rowStyle}><span style={lblStyle}>Board Size</span><span style={{ fontFamily: 'var(--mono)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>150 × 85 mm</span></div>
            <div style={rowStyle}><span style={lblStyle}>Objects</span><span style={{ fontFamily: 'var(--mono)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{components.length}p · {boardStats.traces}t · {boardStats.vias}v</span></div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', padding: '6px 10px', fontSize: 11, color: 'var(--text-1)' }}>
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
            <div style={{ padding: '6px 8px' }}>
              <input
                type="search"
                aria-label="Find component"
                placeholder="Find U2, R4, LED1…"
                value={finderQuery}
                onChange={(e: { target: { value: string } }) => setFinderQuery(e.target.value)}
                style={{ ...inputStyle, height: 26 }}
              />
            </div>
            <div style={{ maxHeight: 150, overflowY: 'auto', padding: '0 6px 6px' }}>
              {filteredComponents.slice(0, 24).map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => onSelectComponent(comp.id)}
                  style={{
                    width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '4px 7px', border: 'none', borderRadius: 6, marginBottom: 1,
                    background: 'transparent', color: 'var(--text-1)', cursor: 'pointer', fontSize: 11, textAlign: 'left'
                  }}
                >
                  <span><strong style={{ fontFamily: 'var(--mono)', color: 'var(--text-1)' }}>{comp.prefix}</strong> <span style={{ color: 'var(--text-2)' }}>{comp.value}</span></span>
                  <span style={{ color: 'var(--text-3)', fontFamily: 'var(--mono)', fontSize: 10 }}>{comp.footprint}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Pinned Bottom macOS Coordinate Readout */}
      <div style={{
        borderTop: '1px solid var(--mac-hairline)',
        background: 'var(--mac-hover)',
        padding: '6px 10px',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '3px 8px',
        fontSize: 10.5,
        fontFamily: 'var(--mono)',
        fontVariantNumeric: 'tabular-nums',
        color: 'var(--text-2)',
        flexShrink: 0
      }}>
        <div>X: <strong style={{ color: 'var(--text-1)' }}>{cursorMm ? cursorMm.x.toFixed(2) : '0.00'}</strong></div>
        <div>Y: <strong style={{ color: 'var(--text-1)' }}>{cursorMm ? cursorMm.y.toFixed(2) : '0.00'}</strong></div>
        <div>DX: <strong style={{ color: 'var(--text-1)' }}>0.00</strong></div>
        <div>DY: <strong style={{ color: 'var(--text-1)' }}>0.00</strong></div>
      </div>
    </aside>
  );
}

/* 0735: the inspector re-renders on every pointer move; memo with a structural
 * comparator keeps it from re-diffing hundreds of rows when nothing it shows changed. */
export default memo(PcbInspectorPanelBase, arePcbInspectorPropsEqual);
