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
  onClose
}: SchematicInspectorPanelProps) {
  const [focusedFinding, setFocusedFinding] = useState<string | null>(null);
  const netList = nets?.list ?? [];
  const ercFindings = findings.filter((f) => f.source === 'erc');
  const severity = summarizeErcSeverities(ercFindings);

  const renderAnnotationDiff = (label: string, diff: AnnotationDiff) => (
    <div key={label} style={{ padding: '4px 0', borderBottom: '1px solid #f5f5f5' }}>
      <div style={{ fontWeight: 600, color: '#334155', fontSize: 11.5 }}>{label}</div>
      <div style={{ color: '#475569', fontSize: 10.5, marginBottom: 2 }}>{diff.summary}</div>
      {diff.added.map((e) => (
        <div key={`a-${e.ref}`} style={{ color: '#166534', fontSize: 10.5, fontFamily: 'monospace' }}>+ {e.ref}{e.footprint ? ` · ${e.footprint}` : ''}</div>
      ))}
      {diff.removed.map((e) => (
        <div key={`r-${e.ref}`} style={{ color: '#b91c1c', fontSize: 10.5, fontFamily: 'monospace' }}>− {e.ref}{e.footprint ? ` · ${e.footprint}` : ''}</div>
      ))}
      {diff.changed.map((e) => (
        <div key={`c-${e.ref}`} style={{ color: '#92400e', fontSize: 10.5, fontFamily: 'monospace' }}>~ {e.ref}: {e.fields.join(', ')}</div>
      ))}
      {diff.duplicateRefs.map((ref) => (
        <div key={`d-${ref}`} style={{ color: '#b91c1c', fontSize: 10.5, fontFamily: 'monospace' }}>! duplicate {ref}</div>
      ))}
    </div>
  );

  const secHdr: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '6px 10px',
    background: '#f2f2f2',
    borderTop: '1px solid #dcdcdc',
    borderBottom: '1px solid #dcdcdc',
    fontWeight: 600,
    fontSize: 12,
    color: '#333333'
  };

  const rowStyle: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: '96px minmax(0, 1fr)',
    alignItems: 'center',
    gap: 6,
    padding: '5px 10px',
    fontSize: 12,
    borderBottom: '1px solid #f0f0f0'
  };

  return (
    <aside
      aria-label="Schematic Property Inspector"
      data-testid="schematic-right-sidebar"
      style={{
        width,
        flexShrink: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        color: '#1f2329',
        borderLeft: '1px solid #d4d4d4',
        fontSize: 12,
        overflow: 'hidden',
        colorScheme: 'light'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '7px 10px',
          background: '#e8e8e8',
          borderBottom: '1px solid #d4d4d4',
          fontSize: 12,
          fontWeight: 600,
          flexShrink: 0
        }}
      >
        <span>Schematic Inspector</span>
        <button
          type="button"
          aria-label="Collapse Schematic Property Inspector"
          onClick={onClose}
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b', fontSize: 14, lineHeight: 1 }}
        >
          »
        </button>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <div style={{ ...secHdr, borderTop: 'none' }}>
          <span>Sheet Attributes</span>
        </div>
        <div style={rowStyle}>
          <span style={{ color: '#475569' }}>Sheet</span>
          <span style={{ fontFamily: 'monospace' }}>Schematic_1.sch</span>
        </div>
        <div style={rowStyle}>
          <span style={{ color: '#475569' }}>Theme</span>
          <select
            aria-label="Schematic sheet theme"
            value={schemTheme}
            onChange={(e: { target: { value: string } }) => onChangeTheme(e.target.value as SchematicTheme)}
            style={{ height: 24, padding: '0 6px', borderRadius: 3, border: '1px solid #cccccc', background: '#ffffff', color: '#1f2329', fontSize: 12 }}
          >
            <option value="dark">Dark CAD</option>
            <option value="kicad">KiCad Classic</option>
            <option value="paper">Paper White</option>
            <option value="blueprint">Blueprint</option>
          </select>
        </div>
        <div style={rowStyle}>
          <span style={{ color: '#475569' }}>Title Block</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={schemFrame} onChange={onToggleFrame} />
            <span>{schemFrame ? 'Visible' : 'Hidden'}</span>
          </label>
        </div>
        <div style={rowStyle}>
          <span style={{ color: '#475569' }}>Current Flow</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={electronFlow} onChange={onToggleElectronFlow} />
            <span>{electronFlow ? 'Animated' : 'Off'}</span>
          </label>
        </div>
        <div style={rowStyle}>
          <span style={{ color: '#475569' }}>Print DPI</span>
          <select
            aria-label="Print export DPI"
            value={exportDpi}
            onChange={(e: { target: { value: string } }) => onChangeExportDpi?.(Number(e.target.value) === 600 ? 600 : 300)}
            style={{ height: 24, padding: '0 6px', borderRadius: 3, border: '1px solid #cccccc', background: '#ffffff', color: '#1f2329', fontSize: 12 }}
          >
            <option value={300}>300 DPI</option>
            <option value={600}>600 DPI</option>
          </select>
        </div>

        <div style={secHdr}>
          <span>ERC Diagnostics</span>
          <span
            aria-live="polite"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: ercFindings.length ? '#b91c1c' : '#166534' }}
          >
            <span aria-hidden="true"><Icon name={ercFindings.length ? 'alert' : 'check'} size={12} /></span>
            {severity.total ? STUDIO_MESSAGES['inspector.ercIssues'].replace('{count}', String(severity.total)) : 'Clean'}
          </span>
        </div>
        <div
          data-testid="erc-severity-breakdown"
          style={{ display: 'flex', gap: 10, padding: '4px 10px', fontSize: 10.5, borderBottom: '1px solid #f0f0f0', background: '#fafafa' }}
        >
          <span style={{ color: '#b91c1c', fontWeight: 600 }}>Errors {severity.error}</span>
          <span style={{ color: '#92400e', fontWeight: 600 }}>Warnings {severity.warning}</span>
          <span style={{ color: '#475569', fontWeight: 600 }}>Info {severity.info}</span>
        </div>
        <div style={{ padding: '6px 10px', maxHeight: 220, overflowY: 'auto' }}>
          {ercFindings.length === 0 ? (
            <div style={{ color: '#166534', fontSize: 11.5 }}>{STUDIO_MESSAGES['inspector.ercClean']}</div>
          ) : (
            ercFindings.map((f, idx) => {
              const tone = statusStyle(findingTone(f), 'light');
              const info = explainFinding(f);
              const key = `${idx}:${f.rule ?? ''}:${f.message}`;
              const focused = focusedFinding === key;
              return (
                <div key={key} style={{ padding: '4px 0', borderBottom: '1px solid #f5f5f5' }}>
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
                      borderRadius: 3,
                      padding: '2px 4px',
                      background: focused ? '#e8f0fe' : 'transparent',
                      cursor: onFocusFinding ? 'pointer' : 'default'
                    }}
                  >
                    <span aria-hidden="true" style={{ color: tone.resolvedColor, lineHeight: '16px' }}><Icon name={tone.icon} size={12} /></span>
                    <span style={{ color: f.kind === 'error' ? '#b91c1c' : '#92400e' }}>{f.message}</span>
                  </button>
                  <details style={{ marginLeft: 18, marginTop: 2 }}>
                    <summary style={{ cursor: 'pointer', color: '#1d4ed8', fontSize: 11 }}>{STUDIO_MESSAGES['inspector.explain']} this rule</summary>
                    <p style={{ margin: '3px 0', fontSize: 11, color: '#475569' }}>{info.explanation}</p>
                    <p style={{ margin: '2px 0', fontSize: 11, color: '#166534' }}><strong>Fix:</strong> {info.remediation}</p>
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
            <div style={{ padding: '5px 10px', fontSize: 10.5, borderBottom: '1px solid #f0f0f0' }}>
              <div style={{ fontWeight: 600, color: netlistParity.equal ? '#166534' : '#b91c1c' }}>
                {netlistParity.equal ? 'MATCH' : 'MISMATCH'} · {netlistParity.checksumA} / {netlistParity.checksumB}
              </div>
              {netlistParity.onlyInA.length > 0 && (
                <div style={{ color: '#475569' }}>
                  Only schematic: {netlistParity.onlyInA.slice(0, 12).join(', ')}
                  {netlistParity.onlyInA.length > 12 ? ` +${netlistParity.onlyInA.length - 12}` : ''}
                </div>
              )}
              {netlistParity.onlyInB.length > 0 && (
                <div style={{ color: '#475569' }}>
                  Only PCB: {netlistParity.onlyInB.slice(0, 12).join(', ')}
                  {netlistParity.onlyInB.length > 12 ? ` +${netlistParity.onlyInB.length - 12}` : ''}
                </div>
              )}
              {netlistParity.moved.slice(0, 8).map((entry) => (
                <div key={entry.pin} style={{ color: '#92400e', fontFamily: 'monospace' }}>
                  {entry.pin}: {entry.from} → {entry.to}
                </div>
              ))}
            </div>
          </>
        )}

        <div style={secHdr}>
          <span>Nets ({netList.length})</span>
          {activeNet && (
            <button type="button" onClick={() => onSelectNet(null)} style={{ border: 'none', background: 'none', color: '#2563eb', fontSize: 11, cursor: 'pointer', padding: 0 }}>
              Clear
            </button>
          )}
        </div>
        <div style={{ maxHeight: 170, overflowY: 'auto' }}>
          {netList.length === 0 ? (
            <div style={{ padding: '8px 10px', fontSize: 11.5, color: '#64748b' }}>{STUDIO_MESSAGES['inspector.noNets']}</div>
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
                  padding: '4px 10px',
                  border: 'none',
                  borderBottom: '1px solid #f4f4f4',
                  background: isActive ? '#e8f0fe' : '#ffffff',
                  color: isActive ? '#1d4ed8' : '#1f2329',
                  fontSize: 11.5,
                  fontFamily: 'monospace',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                <span style={{ color: '#64748b', fontSize: 10.5 }}>{n.pins.length} pins</span>
              </button>
            );
          })}
        </div>

        <div style={secHdr}>
          <span>Symbols ({instances.length})</span>
        </div>
        <div>
          {instances.length === 0 ? (
            <div style={{ padding: '8px 10px', fontSize: 11.5, color: '#64748b' }}>{STUDIO_MESSAGES['inspector.noSymbols']}</div>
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
                  padding: '5px 10px',
                  borderBottom: '1px solid #f4f4f4',
                  fontSize: 11.5
                }}
              >
                <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{inst.k}</strong>
                <span
                  title={name}
                  style={{ color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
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
