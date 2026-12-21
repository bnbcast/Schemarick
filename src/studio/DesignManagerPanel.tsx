/* Collapsible EasyEDA-style Design Manager panel: Filter, Components (N), Nets (routed/total), DRC Errors (N).
 * Theme-aware (light & dark CSS variables).
 */
import { useMemo, useState } from 'react';
import type { CircuitInstance, Netlist } from '../types/schemarick.d.ts';
import type { AnnotatedFinding } from './studio-wiring.ts';
import { summarizeDesignManager } from './pcb-ui-state.ts';
import { explainFinding } from './a11y-diagnostics.ts';
import { stableListKeys } from './perf-list.ts';
export { summarizeDesignManager } from './pcb-ui-state.ts';

export interface DesignManagerPanelProps {
  open: boolean;
  onClose: () => void;
  instances: CircuitInstance[];
  nets: Netlist | null | undefined;
  findings: AnnotatedFinding[];
  activeNet: number | null;
  onSelectNet?: ((idx: number | null) => void) | undefined;
}

export default function DesignManagerPanel({
  open,
  onClose,
  instances,
  nets,
  findings,
  activeNet,
  onSelectNet
}: DesignManagerPanelProps) {
  const [filter, setFilter] = useState('');
  const [openSec, setOpenSec] = useState<'comps' | 'nets' | 'drc' | null>('nets');

  const summary = useMemo(() => summarizeDesignManager(instances, nets, findings), [instances, nets, findings]);
  const q = filter.trim().toLowerCase();

  const filteredComps = useMemo(
    () => instances.filter((i) => !q || `${i.k ?? ''} ${i.slug}`.toLowerCase().includes(q)),
    [instances, q]
  );
  const filteredNets = useMemo(
    () => (nets?.list ?? []).map((n, idx) => ({ n, idx })).filter(({ n, idx }) => !q || `net${idx} ${(n as { name?: string }).name ?? ''}`.toLowerCase().includes(q)),
    [nets, q]
  );
  const filteredFindings = useMemo(
    () => findings.filter((f) => !q || f.message.toLowerCase().includes(q)),
    [findings, q]
  );
  /* 0734: keys follow the net/finding identity, not the row position. */
  const netKeys = useMemo(
    () => stableListKeys(filteredNets, ({ n, idx }) => `net:${(n as { name?: string }).name ?? ''}:${idx}`),
    [filteredNets]
  );
  const findingKeys = useMemo(
    () => stableListKeys(filteredFindings, (f) => `${f.source}:${f.rule ?? ''}:${f.message}`),
    [filteredFindings]
  );

  if (!open) return null;

  return (
    <div
      role="region"
      aria-label="Design Manager"
      style={{
        position: 'absolute', top: 72, left: 256, zIndex: 29, width: 244, maxHeight: '72%',
        display: 'flex', flexDirection: 'column',
        background: 'var(--bg-window, #ffffff)', color: 'var(--ink, #0f172a)',
        border: '1px solid var(--stroke, rgba(15,23,42,.18))', borderRadius: 8,
        boxShadow: '0 10px 28px rgba(0,0,0,.2)', overflow: 'hidden', fontSize: 11.5
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))', fontWeight: 700 }}>
        <span>Design Manager</span>
        <button type="button" onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit' }} aria-label="Close">✕</button>
      </div>
      <div style={{ padding: 6, borderBottom: '1px solid var(--stroke, rgba(15,23,42,.1))' }}>
        <input
          type="search"
          placeholder="Filter"
          value={filter}
          onChange={(e: { target: { value: string } }) => setFilter(e.target.value)}
          style={{ width: '100%', padding: '3px 7px', borderRadius: 5, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'transparent', color: 'inherit', fontSize: 11.5 }}
        />
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 6, display: 'grid', gap: 4 }}>
        {/* Components */}
        <button type="button" onClick={() => setOpenSec(openSec === 'comps' ? null : 'comps')}
          style={{ textAlign: 'left', padding: '5px 7px', borderRadius: 5, border: 'none', cursor: 'pointer', background: 'rgba(148,163,184,.12)', color: 'inherit', fontWeight: 600 }}>
          {openSec === 'comps' ? '▾' : '▸'} Components ({summary.componentCount})
        </button>
        {openSec === 'comps' && filteredComps.map((c) => (
          <div key={c.id} className="mono" style={{ padding: '2px 14px', fontSize: 11 }}>
            <strong>{String(c.k ?? c.id).toUpperCase()}</strong> <span className="muted">{c.slug}</span>
          </div>
        ))}

        {/* Nets */}
        <button type="button" onClick={() => setOpenSec(openSec === 'nets' ? null : 'nets')}
          style={{ textAlign: 'left', padding: '5px 7px', borderRadius: 5, border: 'none', cursor: 'pointer', background: 'rgba(148,163,184,.12)', color: 'inherit', fontWeight: 600 }}>
          {openSec === 'nets' ? '▾' : '▸'} Nets ({summary.netCount} / {summary.netCount})
        </button>
        {openSec === 'nets' && filteredNets.map(({ n, idx }, row) => (
          <button
            key={netKeys[row]}
            type="button"
            onClick={() => onSelectNet && onSelectNet(activeNet === idx ? null : idx)}
            className="mono"
            style={{
              textAlign: 'left', padding: '3px 14px', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11,
              background: activeNet === idx ? 'rgba(37,99,235,.16)' : 'transparent',
              color: activeNet === idx ? '#2563eb' : 'inherit'
            }}
          >
            {(n as { name?: string }).name || `NET_${idx}`} <span className="muted">({n.pins.length}p)</span>
          </button>
        ))}

        {/* DRC / ERC Errors */}
        <button type="button" onClick={() => setOpenSec(openSec === 'drc' ? null : 'drc')}
          style={{ textAlign: 'left', padding: '5px 7px', borderRadius: 5, border: 'none', cursor: 'pointer', background: 'rgba(148,163,184,.12)', color: 'inherit', fontWeight: 600 }}>
          {openSec === 'drc' ? '▾' : '▸'} DRC / ERC Issues ({findings.length})
        </button>
        {openSec === 'drc' && filteredFindings.map((f, i) => {
          const info = explainFinding(f);
          return (
            <details key={findingKeys[i]} style={{ padding: '1px 14px', fontSize: 10.5 }}>
              <summary style={{ cursor: 'pointer', color: f.kind === 'error' ? '#dc2626' : '#d97706' }}>
                [{f.source.toUpperCase()}] {f.message}
              </summary>
              <div style={{ color: '#475569', padding: '2px 0 4px', lineHeight: 1.45 }}>
                {info.explanation}<br /><b>Fix:</b> {info.remediation}
              </div>
            </details>
          );
        })}
        {openSec === 'drc' && filteredFindings.length === 0 && (
          <div style={{ padding: '3px 14px', fontSize: 10.5, color: '#16a34a' }}>✓ Zero violations</div>
        )}
      </div>
    </div>
  );
}
