/* Resizable Right Property Inspector Panel for Schematic Mode.
 * Mirrors PCB's EasyEDA Property Inspector: Sheet Settings, Active Nets, ERC Diagnostics, and Component List.
 */
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { CircuitInstance, ComponentDef, Netlist } from '../types/schemarick.d.ts';
import type { AnnotatedFinding } from './studio-wiring.ts';
import type { SchematicTheme } from './schematic.ts';
import type { AnnotationDiff, NetlistParity } from './schematic-tools.ts';
import { summarizeErcSeverities } from './schematic-tools.ts';
import { Icon } from '../icons.tsx';
import { explainFinding, findingTone } from './a11y-diagnostics.ts';
import { statusStyle } from './a11y-palette.ts';
import { STUDIO_MESSAGES } from './i18n-messages.ts';

export interface SchematicInspectorPanelProps {
  width: number;
  instances: CircuitInstance[];
  nets: Netlist | null;
  bySlug: Map<string, ComponentDef>;
  findings: AnnotatedFinding[];
  activeNet: string | null;
  onSelectNet: (net: string | null) => void;
  onFocusFinding?: (finding: AnnotatedFinding) => void;
  annotationDiff?: { forward: AnnotationDiff; backward: AnnotationDiff };
  netlistParity?: NetlistParity;
  exportDpi?: 300 | 600;
  onChangeExportDpi?: (dpi: 300 | 600) => void;
  schemTheme: SchematicTheme;
  onChangeTheme: (theme: SchematicTheme) => void;
  schemFrame: boolean;
  onToggleFrame: () => void;
  electronFlow: boolean;
  onToggleElectronFlow: () => void;
  onClose: () => void;
  hideCollapseButton?: boolean;
}

export default function SchematicInspectorPanel({
  width,
  instances,
  nets,
  bySlug,
  findings,
  activeNet,
  onSelectNet,
  onFocusFinding,
  annotationDiff,
  netlistParity,
  exportDpi = 300,
  onChangeExportDpi,
  schemTheme,
  onChangeTheme,
  schemFrame,
  onToggleFrame,
  electronFlow,
  onToggleElectronFlow,
  onClose,
  hideCollapseButton = false
}: SchematicInspectorPanelProps) {
  const [focusedFinding, setFocusedFinding] = useState<string | null>(null);
  const netList = nets?.list ?? [];
  const ercFindings = findings.filter((f) => f.source === 'erc');
  const severity = summarizeErcSeverities(ercFindings);

  const renderAnnotationDiff = (label: string, diff: AnnotationDiff) => (
    <div key={label} style={{ padding: '4px 0', borderBottom: '1px solid var(--mac-hairline)' }}>
      <div style={{ fontWeight: 600, color: 'var(--text-1)', fontSize: 11.5 }}>{label}</div>
      <div style={{ color: 'var(--text-2)', fontSize: 10.5, marginBottom: 2 }}>{diff.summary}</div>
      {diff.added.map((e) => (
        <div key={`a-${e.ref}`} style={{ color: 'var(--green)', fontSize: 10.5, fontFamily: 'var(--mono)' }}>+ {e.ref}{e.footprint ? ` · ${e.footprint}` : ''}</div>
      ))}
      {diff.removed.map((e) => (
        <div key={`r-${e.ref}`} style={{ color: 'var(--red)', fontSize: 10.5, fontFamily: 'var(--mono)' }}>− {e.ref}{e.footprint ? ` · ${e.footprint}` : ''}</div>
      ))}
      {diff.changed.map((e) => (
        <div key={`c-${e.ref}`} style={{ color: 'var(--orange)', fontSize: 10.5, fontFamily: 'var(--mono)' }}>~ {e.ref}: {e.fields.join(', ')}</div>
      ))}
      {diff.duplicateRefs.map((ref) => (
        <div key={`d-${ref}`} style={{ color: 'var(--red)', fontSize: 10.5, fontFamily: 'var(--mono)' }}>! duplicate {ref}</div>
      ))}
    </div>
  );

  const secHdr: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '6px 10px',
    background: 'var(--mac-hover)',
    borderBlock: '1px solid var(--mac-hairline)',
    fontWeight: 600,
    fontSize: 11,
    letterSpacing: '0.01em',
    color: 'var(--text-2)'
  };
  const rowStyle: CSSProperties = { display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr)', alignItems: 'center', gap: 8, padding: '5px 10px', borderBottom: '1px solid var(--mac-hairline)' };
  const fieldStyle: CSSProperties = { height: 25, padding: '0 7px', borderRadius: 6, border: '1px solid var(--mac-hairline-strong)', background: 'var(--mac-field-bg)', color: 'var(--text-1)', fontSize: 12 };

  return (
    <aside
      aria-label="Schematic Property Inspector"
      data-testid="schematic-right-sidebar"
      className="sw-inspector-aside"
      style={{ width }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          background: 'transparent',
          borderBottom: '1px solid var(--mac-hairline)',
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--text-1)',
          flexShrink: 0
        }}
      >
        <span>Schematic Inspector</span>
        {!hideCollapseButton && (
          <button
            type="button"
            aria-label="Collapse Schematic Property Inspector"
            onClick={onClose}
            className="sw-btn"
            style={{ width: 22, height: 22, minWidth: 22, padding: 0, color: 'var(--text-2)' }}
          >
            »
          </button>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <div style={{ ...secHdr, borderTop: 'none' }}>
          <span>Sheet Attributes</span>
        </div>
        <div style={rowStyle}>
          <span style={{ color: 'var(--text-2)' }}>Sheet</span>
          <span style={{ fontFamily: 'var(--mono)', color: 'var(--text-1)' }}>Schematic_1.sch</span>
        </div>
        <div style={rowStyle}>
          <span style={{ color: 'var(--text-2)' }}>Theme</span>
          <select
            aria-label="Schematic sheet theme"
            value={schemTheme}
            onChange={(e: { target: { value: string } }) => onChangeTheme(e.target.value as SchematicTheme)}
            style={fieldStyle}
          >
            <option value="dark">Dark CAD</option>
            <option value="kicad">KiCad Classic</option>
            <option value="paper">Paper White</option>
            <option value="blueprint">Blueprint</option>
          </select>
        </div>
        <div style={rowStyle}>
          <span style={{ color: 'var(--text-2)' }}>Title Block</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: 'var(--text-1)' }}>
            <input type="checkbox" checked={schemFrame} onChange={onToggleFrame} />
            <span>{schemFrame ? 'Visible' : 'Hidden'}</span>
          </label>
        </div>
        <div style={rowStyle}>
          <span style={{ color: 'var(--text-2)' }}>Current Flow</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: 'var(--text-1)' }}>
            <input type="checkbox" checked={electronFlow} onChange={onToggleElectronFlow} />
            <span>{electronFlow ? 'Animated' : 'Off'}</span>
          </label>
        </div>
        <div style={rowStyle}>
          <span style={{ color: 'var(--text-2)' }}>Print DPI</span>
          <select
            aria-label="Print export DPI"
            value={exportDpi}
            onChange={(e: { target: { value: string } }) => onChangeExportDpi?.(Number(e.target.value) === 600 ? 600 : 300)}
            style={fieldStyle}
          >
            <option value={300}>300 DPI</option>
            <option value={600}>600 DPI</option>
          </select>
        </div>

        <div style={secHdr}>
          <span>ERC Diagnostics</span>
          <span
            aria-live="polite"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: ercFindings.length ? 'var(--red)' : 'var(--green)' }}
          >
            <span aria-hidden="true"><Icon name={ercFindings.length ? 'alert' : 'check'} size={12} /></span>
            {severity.total ? STUDIO_MESSAGES['inspector.ercIssues'].replace('{count}', String(severity.total)) : 'Clean'}
          </span>
        </div>
        <div
          data-testid="erc-severity-breakdown"
          style={{ display: 'flex', gap: 10, padding: '5px 10px', fontSize: 10.5, borderBottom: '1px solid var(--mac-hairline)', background: 'var(--mac-hover)', fontVariantNumeric: 'tabular-nums' }}
        >
          <span style={{ color: 'var(--red)', fontWeight: 600 }}>Errors {severity.error}</span>
          <span style={{ color: 'var(--orange)', fontWeight: 600 }}>Warnings {severity.warning}</span>
          <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Info {severity.info}</span>
        </div>
        <div style={{ padding: '6px 10px', maxHeight: 220, overflowY: 'auto' }}>
          {ercFindings.length === 0 ? (
            <div style={{ color: 'var(--green)', fontSize: 11.5 }}>{STUDIO_MESSAGES['inspector.ercClean']}</div>
          ) : (
            ercFindings.map((f, idx) => {
              const tone = statusStyle(findingTone(f), 'light');
              const info = explainFinding(f);
              const key = `${idx}:${f.rule ?? ''}:${f.message}`;
              const focused = focusedFinding === key;
              return (
                <div key={key} style={{ padding: '4px 0', borderBottom: '1px solid var(--mac-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedFinding(key);
                      onFocusFinding?.(f);
                    }}
                    aria-pressed={focused}
                    title="Focus this issue on the schematic"
                    style={{
                      display: 'flex',
                      gap: 6,
                      alignItems: 'flex-start',
                      fontSize: 11.5,
                      width: '100%',
                      textAlign: 'left',
                      border: 'none',
                      borderRadius: 6,
                      padding: '3px 5px',
                      background: focused ? 'var(--mac-sel-bg)' : 'transparent',
                      cursor: onFocusFinding ? 'pointer' : 'default'
                    }}
                  >
                    <span aria-hidden="true" style={{ color: f.kind === 'error' ? 'var(--red)' : 'var(--orange)', lineHeight: '16px' }}><Icon name={tone.icon} size={12} /></span>
                    <span style={{ color: f.kind === 'error' ? 'var(--red)' : 'var(--orange)' }}>{f.message}</span>
                  </button>
                  <details style={{ marginLeft: 18, marginTop: 2 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--accent-bright)', fontSize: 11 }}>{STUDIO_MESSAGES['inspector.explain']} this rule</summary>
                    <p style={{ margin: '3px 0', fontSize: 11, color: 'var(--text-2)' }}>{info.explanation}</p>
                    <p style={{ margin: '2px 0', fontSize: 11, color: 'var(--green)' }}><strong>Fix:</strong> {info.remediation}</p>
                  </details>
                </div>
              );
            })
          )}
        </div>

        {annotationDiff && (
          <>
            <div style={secHdr}>
              <span>PCB Annotation Diff</span>
            </div>
            <div style={{ padding: '4px 10px', maxHeight: 190, overflowY: 'auto' }}>
              {renderAnnotationDiff('Forward (Schematic → PCB)', annotationDiff.forward)}
              {renderAnnotationDiff('Back (PCB → Schematic)', annotationDiff.backward)}
            </div>
          </>
        )}

        {netlistParity && (
          <>
            <div style={secHdr}>
              <span>Netlist Parity</span>
            </div>
            <div style={{ padding: '5px 10px', fontSize: 10.5, borderBottom: '1px solid var(--mac-hairline)' }}>
              <div style={{ fontWeight: 600, color: netlistParity.equal ? 'var(--green)' : 'var(--red)' }}>
                {netlistParity.equal ? 'MATCH' : 'MISMATCH'} · {netlistParity.checksumA} / {netlistParity.checksumB}
              </div>
              {netlistParity.onlyInA.length > 0 && (
                <div style={{ color: 'var(--text-2)' }}>
                  Only schematic: {netlistParity.onlyInA.slice(0, 12).join(', ')}
                  {netlistParity.onlyInA.length > 12 ? ` +${netlistParity.onlyInA.length - 12}` : ''}
                </div>
              )}
              {netlistParity.onlyInB.length > 0 && (
                <div style={{ color: 'var(--text-2)' }}>
                  Only PCB: {netlistParity.onlyInB.slice(0, 12).join(', ')}
                  {netlistParity.onlyInB.length > 12 ? ` +${netlistParity.onlyInB.length - 12}` : ''}
                </div>
              )}
              {netlistParity.moved.slice(0, 8).map((entry) => (
                <div key={entry.pin} style={{ color: 'var(--orange)', fontFamily: 'var(--mono)' }}>
                  {entry.pin}: {entry.from} → {entry.to}
                </div>
              ))}
            </div>
          </>
        )}

        <div style={secHdr}>
          <span>Nets ({netList.length})</span>
          {activeNet && (
            <button type="button" onClick={() => onSelectNet(null)} style={{ border: 'none', background: 'none', color: 'var(--accent-bright)', fontSize: 11, cursor: 'pointer', padding: 0 }}>
              Clear
            </button>
          )}
        </div>
        <div style={{ maxHeight: 170, overflowY: 'auto', padding: '4px 6px' }}>
          {netList.length === 0 ? (
            <div style={{ padding: '8px 6px', fontSize: 11.5, color: 'var(--text-3)' }}>{STUDIO_MESSAGES['inspector.noNets']}</div>
          ) : netList.slice(0, 40).map((n, idx) => {
            const name = `N${idx}`;
            const isActive = activeNet === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => onSelectNet(isActive ? null : name)}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '4px 8px',
                  border: 'none',
                  borderRadius: 6,
                  marginBottom: 1,
                  background: isActive ? 'var(--mac-sel-bg)' : 'transparent',
                  color: isActive ? 'var(--accent-bright)' : 'var(--text-1)',
                  fontSize: 11.5,
                  fontFamily: 'var(--mono)',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                <span style={{ color: 'var(--text-3)', fontSize: 10.5, fontVariantNumeric: 'tabular-nums' }}>{n.pins.length} pins</span>
              </button>
            );
          })}
        </div>

        <div style={secHdr}>
          <span>Symbols ({instances.length})</span>
        </div>
        <div style={{ padding: '4px 6px' }}>
          {instances.length === 0 ? (
            <div style={{ padding: '8px 6px', fontSize: 11.5, color: 'var(--text-3)' }}>{STUDIO_MESSAGES['inspector.noSymbols']}</div>
          ) : instances.map((inst) => {
            const def = bySlug.get(inst.slug);
            const name = def?.name || inst.slug;
            return (
              <div
                key={inst.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 8px',
                  borderBottom: '1px solid var(--mac-hairline)',
                  fontSize: 11.5
                }}
              >
                <strong style={{ fontFamily: 'var(--mono)', color: 'var(--text-1)' }}>{inst.k}</strong>
                <span
                  title={name}
                  style={{ color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {name}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
