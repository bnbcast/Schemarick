/* Resizable Right Property Inspector Panel for Schematic Mode.
 * Mirrors PCB's EasyEDA Property Inspector: Sheet Settings, Active Nets, ERC Diagnostics, and Component List.
 */
import type { CSSProperties } from 'react';
import type { CircuitInstance, ComponentDef, Netlist } from '../types/schemarick.d.ts';
import type { AnnotatedFinding } from './studio-wiring.ts';
import type { SchematicTheme } from './schematic.ts';

export interface SchematicInspectorPanelProps {
  width: number;
  instances: CircuitInstance[];
  nets: Netlist | null;
  bySlug: Map<string, ComponentDef>;
  findings: AnnotatedFinding[];
  activeNet: string | null;
  onSelectNet: (net: string | null) => void;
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
  schemTheme,
  onChangeTheme,
  schemFrame,
  onToggleFrame,
  electronFlow,
  onToggleElectronFlow,
  onClose
}: SchematicInspectorPanelProps) {
  const netList = nets?.list ?? [];
  const ercFindings = findings.filter((f) => f.source === 'erc');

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

        <div style={secHdr}>
          <span>ERC Diagnostics</span>
          <span style={{ fontSize: 11, color: ercFindings.length ? '#dc2626' : '#16a34a' }}>
            {ercFindings.length ? `${ercFindings.length} issues` : 'Clean'}
          </span>
        </div>
        <div style={{ padding: '6px 10px' }}>
          {ercFindings.length === 0 ? (
            <div style={{ color: '#16a34a', fontSize: 11.5 }}>0 ERC errors · All connected nets verified.</div>
          ) : (
            ercFindings.slice(0, 8).map((f, idx) => (
              <div key={idx} style={{ fontSize: 11.5, color: f.kind === 'error' ? '#dc2626' : '#b45309', padding: '3px 0', borderBottom: '1px solid #f5f5f5' }}>
                {f.message}
              </div>
            ))
          )}
        </div>

        <div style={secHdr}>
          <span>Nets ({netList.length})</span>
          {activeNet && (
            <button type="button" onClick={() => onSelectNet(null)} style={{ border: 'none', background: 'none', color: '#2563eb', fontSize: 11, cursor: 'pointer', padding: 0 }}>
              Clear
            </button>
          )}
        </div>
        <div style={{ maxHeight: 170, overflowY: 'auto' }}>
          {netList.slice(0, 40).map((n, idx) => {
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
          {instances.map((inst) => {
            const def = bySlug.get(inst.slug);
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
                <span style={{ color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {def?.name || inst.slug}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
