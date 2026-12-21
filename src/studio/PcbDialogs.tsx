/* EasyEDA-exact Design Rule, Find Similar Objects, and Canvas Properties Modal Dialogs. */
import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GamepadGridSettings } from './PcbGamepadCanvas.tsx';
import type { GamepadComponentSpec } from './pcb-gamepad-data.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { useDialogDraft } from './use-dialog-draft.ts';
import { mmToUnit, parseLength } from './ux-resilience.ts';
import type { LengthUnit } from './ux-resilience.ts';

export interface PcbDesignRuleModalProps {
  open: boolean;
  nets: string[];
  onClose: () => void;
  onApply: (summary: string) => void;
}

interface RuleRow {
  name: string;
  trackWidth: string;
  clearance: string;
  viaDia: string;
  viaDrill: string;
  trackLengthMax: string;
}

const TELECONTROL_DEFAULT_NETS: ReadonlyArray<string> = [
  'AGND', 'C6_1', 'C7_1', 'GND', 'KEY_1', 'LED1_1',
  'PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PA8',
  'PA11', 'PA12', 'PA13', 'PA14', 'PA15',
  'PB0', 'PB1', 'PB3', 'PB4', 'PB5', 'PB6', 'PB7', 'PB8', 'PB9',
  'PB10', 'PB11', 'PB12', 'PB13', 'PB14', 'PB15',
  'PC13', 'PC15', 'R2_1', 'R3_1', 'R5_2', 'RESET', 'U1_1',
  'USART1_RXD', 'USART1_TXD', 'VCC_3V3', 'VUSB'
];

const blueFooterBtn: CSSProperties = {
  height: 30,
  padding: '0 18px',
  borderRadius: 4,
  border: 'none',
  background: '#4d88ff',
  color: '#ffffff',
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 500,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6
};

const tealOutlineBtn: CSSProperties = {
  height: 27,
  minWidth: 64,
  padding: '0 14px',
  borderRadius: 3,
  border: '1px solid #14b8a6',
  background: '#ffffff',
  color: '#14b8a6',
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 500
};

export function PcbDesignRuleModal({ open, nets, onClose, onApply }: PcbDesignRuleModalProps) {
  interface DesignRuleDraft {
    rules: RuleRow[];
    realtimeDrc: boolean;
    drcBoundary: boolean;
    applyWhileRouting: boolean;
    checkBoardOutline: boolean;
    outlineClearance: string;
    netRuleMap: Record<string, string>;
  }
  const draft = useDialogDraft<DesignRuleDraft>(open, {
    rules: [{ name: 'Default', trackWidth: '0.2', clearance: '0.2', viaDia: '0.6', viaDrill: '0.3', trackLengthMax: '' }],
    realtimeDrc: true,
    drcBoundary: true,
    applyWhileRouting: false,
    checkBoardOutline: false,
    outlineClearance: '',
    netRuleMap: {}
  });
  const dr = draft.value;
  const patch = (next: Partial<DesignRuleDraft>) => draft.update((current) => ({ ...current, ...next }));
  const cancel = () => { draft.discard(); onClose(); };
  const [selectedRule, setSelectedRule] = useState('Default');

  const allNetNames = Array.from(new Set([...TELECONTROL_DEFAULT_NETS, ...nets])).sort();
  const [selectedNets, setSelectedNets] = useState<Record<string, boolean>>({});
  const [ruleFilter, setRuleFilter] = useState('All');
  const [netSearch, setNetSearch] = useState('');
  const [assignRuleName, setAssignRuleName] = useState('Default');

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open);
  useModalScrollLock(open);

  if (!open) return null;

  const visibleNets = allNetNames.filter((n) => {
    const assigned = dr.netRuleMap[n] ?? 'Default';
    if (ruleFilter !== 'All' && assigned !== ruleFilter) return false;
    if (netSearch.trim() && !n.toLowerCase().includes(netSearch.trim().toLowerCase())) return false;
    return true;
  });

  const cellInputStyle: CSSProperties = {
    width: 44,
    height: 28,
    padding: '0 5px',
    border: '1px solid #d4d4d4',
    borderRadius: 2,
    background: '#ffffff',
    color: '#1f2329',
    fontSize: 12.5,
    textAlign: 'left',
    colorScheme: 'light'
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Design Rule"
      style={{
        position: 'fixed', inset: 0, zIndex: 1265, background: 'rgba(0,0,0,0.42)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        colorScheme: 'light'
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div style={{
        width: 'min(856px, 96vw)', background: '#f8f8f8', color: '#262626',
        border: '1px solid #b8b8b8', borderRadius: 4, boxShadow: '0 20px 56px rgba(0,0,0,0.42)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden', fontSize: 12.5
      }}>
        {/* Title Bar */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '8px 14px', background: '#efefef', borderBottom: '1px solid #dcdcdc'
        }}>
          <span style={{ fontWeight: 400, color: '#595959', fontSize: 13 }}>Design Rule</span>
          <button type="button" aria-label="Close Design Rule" onClick={cancel} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: '#666666', lineHeight: 1 }}>✕</button>
        </div>

        {/* Main 2-Column Body */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 246px', gap: 10, padding: '12px 14px 10px', background: '#f8f8f8' }}>
          {/* LEFT: Rule Table + Add/Delete + DRC Checkboxes */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div style={{
              height: 368,
              background: '#ffffff',
              border: '1px solid #dadada',
              overflowY: 'auto'
            }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: '#f7f7f7', borderBottom: '1px solid #dadada' }}>
                    <th style={{ padding: '8px 8px', fontWeight: 600, color: '#262626', textAlign: 'center', width: 64 }}>Rule</th>
                    <th style={{ padding: '8px 6px', fontWeight: 600, color: '#262626', textAlign: 'center' }}>Track Width<br />(min)</th>
                    <th style={{ padding: '8px 6px', fontWeight: 600, color: '#262626', textAlign: 'center' }}>Clearance<br />(min)</th>
                    <th style={{ padding: '8px 6px', fontWeight: 600, color: '#262626', textAlign: 'center' }}>Via Diameter<br />(min)</th>
                    <th style={{ padding: '8px 6px', fontWeight: 600, color: '#262626', textAlign: 'center' }}>Via Drill Diameter<br />(min)</th>
                    <th style={{ padding: '8px 6px', fontWeight: 600, color: '#262626', textAlign: 'center' }}>Track Length<br />(max)</th>
                  </tr>
                </thead>
                <tbody>
                  {dr.rules.map((r, idx) => (
                    <tr
                      key={r.name}
                      onClick={() => setSelectedRule(r.name)}
                      style={{
                        background: selectedRule === r.name ? '#f5f9ff' : '#ffffff',
                        borderBottom: '1px solid #dadada'
                      }}
                    >
                      <td style={{ padding: '8px 8px', borderRight: '1px solid #e5e5e5', textAlign: 'center', fontWeight: 400 }}>{r.name}</td>
                      {(['trackWidth', 'clearance', 'viaDia', 'viaDrill', 'trackLengthMax'] as const).map((field, fi) => (
                        <td key={field} style={{ padding: '6px 6px', borderRight: fi < 4 ? '1px solid #e5e5e5' : 'none', textAlign: 'center' }}>
                          <input
                            type="text"
                            aria-label={`${r.name} ${field}`}
                            value={r[field]}
                            onChange={(e: { target: { value: string } }) => {
                              const v = e.target.value;
                              patch({ rules: dr.rules.map((row, i) => (i === idx ? { ...row, [field]: v } : row)) });
                            }}
                            style={cellInputStyle}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add / Delete Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button
                type="button"
                onClick={() => {
                  const n = `Rule${dr.rules.length}`;
                  patch({ rules: [...dr.rules, { name: n, trackWidth: '0.25', clearance: '0.2', viaDia: '0.6', viaDrill: '0.3', trackLengthMax: '' }] });
                  setSelectedRule(n);
                  setAssignRuleName(n);
                }}
                style={tealOutlineBtn}
              >
                Add
              </button>
              <button
                type="button"
                disabled={selectedRule === 'Default'}
                onClick={() => {
                  patch({ rules: dr.rules.filter((r) => r.name !== selectedRule) });
                  setSelectedRule('Default');
                  setAssignRuleName('Default');
                }}
                style={{ ...tealOutlineBtn, opacity: selectedRule === 'Default' ? 0.55 : 1, cursor: selectedRule === 'Default' ? 'default' : 'pointer' }}
              >
                Delete
              </button>
            </div>

            {/* Unit + Checkboxes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 2 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Unit</span>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: 38, height: 28, background: '#dfdfdf', border: '1px solid #cccccc',
                  borderRadius: 2, color: '#6b7280', fontSize: 12.5
                }}>
                  mm
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', minWidth: 185 }}>
                  <input type="checkbox" checked={dr.realtimeDrc} onChange={(e: { target: { checked: boolean } }) => patch({ realtimeDrc: e.target.checked })} style={{ accentColor: '#2563eb' }} />
                  <span>Realtime DRC</span>
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input type="checkbox" checked={dr.applyWhileRouting} onChange={(e: { target: { checked: boolean } }) => patch({ applyWhileRouting: e.target.checked })} style={{ accentColor: '#2563eb' }} />
                  <span>Apply Design Rule While Routing and Auto Placing Via</span>
                </label>
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={dr.drcBoundary} onChange={(e: { target: { checked: boolean } }) => patch({ drcBoundary: e.target.checked })} style={{ accentColor: '#2563eb' }} />
                <span>Show DRC Boundary while Routing</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input type="checkbox" checked={dr.checkBoardOutline} onChange={(e: { target: { checked: boolean } }) => patch({ checkBoardOutline: e.target.checked })} style={{ accentColor: '#2563eb' }} />
                  <span>Check Object to Board Outline</span>
                </label>
                <input
                  type="text"
                  aria-label="Board outline clearance"
                  value={dr.outlineClearance}
                  onChange={(e: { target: { value: string } }) => patch({ outlineClearance: e.target.value })}
                  style={{ width: 42, height: 26, border: '1px solid #d4d4d4', borderRadius: 2, background: '#ffffff', color: '#1f2329', padding: '0 5px', fontSize: 12 }}
                />
              </div>
            </div>
          </div>

          {/* RIGHT: All Dropdown + Filter Nets + Scrollable Net List | Rule + Set Rule / Apply */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <select
              aria-label="Filter nets by rule"
              value={ruleFilter}
              onChange={(e: { target: { value: string } }) => setRuleFilter(e.target.value)}
              style={{ height: 30, border: '1px solid #d4d4d4', borderRadius: 3, background: '#ffffff', color: '#1f2329', padding: '0 8px', fontSize: 12.5 }}
            >
              <option value="All">All</option>
              {dr.rules.map((r) => (
                <option key={r.name} value={r.name}>{r.name}</option>
              ))}
            </select>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type="text"
                aria-label="Filter nets"
                placeholder="Filter nets"
                value={netSearch}
                onChange={(e: { target: { value: string } }) => setNetSearch(e.target.value)}
                style={{
                  width: '100%', height: 30, padding: '0 28px 0 8px',
                  border: '1px solid #d4d4d4', borderRadius: 3,
                  background: '#ffffff', color: '#1f2329', fontSize: 12.5
                }}
              />
              <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="#374151" strokeWidth="1.8" style={{ position: 'absolute', right: 8, pointerEvents: 'none' }} aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13.2 13.2l3.8 3.8" strokeLinecap="round" />
              </svg>
            </div>

            <div style={{ flex: 1, maxHeight: 382, overflowY: 'auto', border: '1px solid #d4d4d4', background: '#ffffff' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead style={{ position: 'sticky', top: 0, background: '#f5f5f5', zIndex: 1 }}>
                  <tr style={{ borderBottom: '1px solid #d4d4d4' }}>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, color: '#262626', width: '60%' }}>Net List</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, color: '#262626' }}>Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleNets.map((net) => {
                    const isSel = Boolean(selectedNets[net]);
                    return (
                      <tr
                        key={net}
                        onClick={() => setSelectedNets((prev) => ({ ...prev, [net]: !prev[net] }))}
                        style={{
                          cursor: 'pointer',
                          background: isSel ? '#e6f0ff' : '#ffffff',
                          borderBottom: '1px solid #e5e5e5'
                        }}
                      >
                        <td style={{ padding: '5px 8px', borderRight: '1px solid #e5e5e5', color: '#262626' }}>{net}</td>
                        <td style={{ padding: '5px 8px', color: '#262626' }}>{dr.netRuleMap[net] ?? 'Default'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 2 }}>
              <span style={{ fontSize: 12, whiteSpace: 'nowrap' }}>Set Rule</span>
              <select
                aria-label="Set Rule for selected nets"
                value={assignRuleName}
                onChange={(e: { target: { value: string } }) => setAssignRuleName(e.target.value)}
                style={{ flex: 1, height: 28, border: '1px solid #d4d4d4', borderRadius: 3, background: '#ffffff', color: '#1f2329', padding: '0 6px', fontSize: 12 }}
              >
                {dr.rules.map((r) => (
                  <option key={r.name} value={r.name}>{r.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const chosen = Object.keys(selectedNets).filter((k) => selectedNets[k]);
                  if (chosen.length === 0) return;
                  patch({
                    netRuleMap: (() => {
                      const next = { ...dr.netRuleMap };
                      chosen.forEach((n) => { next[n] = assignRuleName; });
                      return next;
                    })()
                  });
                }}
                style={{ ...tealOutlineBtn, minWidth: 56, padding: '0 10px' }}
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        {/* Footer: ✓ Setting | Cancel | (?) */}
        <div style={{
          display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8,
          padding: '9px 14px', background: '#f5f5f5', borderTop: '1px solid #e0e0e0'
        }}>
          <button
            type="button"
            onClick={() => {
              const committed = draft.commit();
              onApply(`Design Rule updated (${committed.rules.length} rule${committed.rules.length > 1 ? 's' : ''}, Realtime DRC ${committed.realtimeDrc ? 'On' : 'Off'}).`);
              onClose();
            }}
            style={blueFooterBtn}
          >
            <span>✓</span>
            <span>Setting</span>
          </button>
          <button type="button" onClick={cancel} style={blueFooterBtn}>
            Cancel
          </button>
          <button
            type="button"
            title="Design Rule Help"
            aria-label="Design Rule Help"
            onClick={() => onApply('Default DRC rules: 0.2mm track width, 0.2mm clearance, 0.6mm/0.3mm via.')}
            style={{
              width: 24, height: 24, borderRadius: '50%', border: '1.5px solid #2563eb',
              background: '#ffffff', color: '#2563eb', fontWeight: 700, fontSize: 13,
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            ?
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * FIND SIMILAR OBJECTS MODAL (Exact EasyEDA Right-Click Dialog)
 * ========================================================================== */
export interface PcbFindSimilarModalProps {
  open: boolean;
  components: GamepadComponentSpec[];
  onClose: () => void;
  onSelectMatches: (matchedIds: string[], summary: string) => void;
}

type MatchOp = 'Any' | 'Same' | 'Different';

export function PcbFindSimilarModal({ open, components, onClose, onSelectMatches }: PcbFindSimilarModalProps) {
  interface FindFilters {
    kind: string; layerOp: MatchOp; layerVal: string; prefixOp: MatchOp; prefixVal: string;
    dispPrefixOp: MatchOp; dispPrefixVal: string; nameOp: MatchOp; nameVal: string;
    dispNameOp: MatchOp; dispNameVal: string; xOp: MatchOp; xVal: string; yOp: MatchOp; yVal: string;
    rotOp: MatchOp; rotVal: string; bomOp: MatchOp; bomVal: string; lockedOp: MatchOp; lockedVal: string;
    idOp: MatchOp; idVal: string; fpOp: MatchOp; fpVal: string;
  }
  const draft = useDialogDraft<FindFilters>(open, {
    kind: 'Component', layerOp: 'Any', layerVal: 'TopLayer', prefixOp: 'Any', prefixVal: '',
    dispPrefixOp: 'Any', dispPrefixVal: 'Yes', nameOp: 'Any', nameVal: '',
    dispNameOp: 'Any', dispNameVal: 'Yes', xOp: 'Any', xVal: '', yOp: 'Any', yVal: '',
    rotOp: 'Any', rotVal: '', bomOp: 'Any', bomVal: 'Yes', lockedOp: 'Any', lockedVal: 'Yes',
    idOp: 'Any', idVal: '', fpOp: 'Any', fpVal: ''
  });
  const {
    kind, layerOp, layerVal, prefixOp, prefixVal, dispPrefixOp, dispPrefixVal, nameOp, nameVal,
    dispNameOp, dispNameVal, xOp, xVal, yOp, yVal, rotOp, rotVal, bomOp, bomVal, lockedOp, lockedVal,
    idOp, idVal, fpOp, fpVal
  } = draft.value;
  const patch = (next: Partial<FindFilters>) => draft.update((current) => ({ ...current, ...next }));
  const setKind = (v: string) => patch({ kind: v });
  const setLayerOp = (v: MatchOp) => patch({ layerOp: v });
  const setLayerVal = (v: string) => patch({ layerVal: v });
  const setPrefixOp = (v: MatchOp) => patch({ prefixOp: v });
  const setPrefixVal = (v: string) => patch({ prefixVal: v });
  const setDispPrefixOp = (v: MatchOp) => patch({ dispPrefixOp: v });
  const setDispPrefixVal = (v: string) => patch({ dispPrefixVal: v });
  const setNameOp = (v: MatchOp) => patch({ nameOp: v });
  const setNameVal = (v: string) => patch({ nameVal: v });
  const setDispNameOp = (v: MatchOp) => patch({ dispNameOp: v });
  const setDispNameVal = (v: string) => patch({ dispNameVal: v });
  const setXOp = (v: MatchOp) => patch({ xOp: v });
  const setXVal = (v: string) => patch({ xVal: v });
  const setYOp = (v: MatchOp) => patch({ yOp: v });
  const setYVal = (v: string) => patch({ yVal: v });
  const setRotOp = (v: MatchOp) => patch({ rotOp: v });
  const setRotVal = (v: string) => patch({ rotVal: v });
  const setBomOp = (v: MatchOp) => patch({ bomOp: v });
  const setBomVal = (v: string) => patch({ bomVal: v });
  const setLockedOp = (v: MatchOp) => patch({ lockedOp: v });
  const setLockedVal = (v: string) => patch({ lockedVal: v });
  const setIdOp = (v: MatchOp) => patch({ idOp: v });
  const setIdVal = (v: string) => patch({ idVal: v });
  const setFpOp = (v: MatchOp) => patch({ fpOp: v });
  const setFpVal = (v: string) => patch({ fpVal: v });
  const cancel = () => { draft.discard(); onClose(); };

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open);
  useModalScrollLock(open);

  if (!open) return null;

  const opSelectStyle: CSSProperties = {
    height: 30,
    padding: '0 8px',
    border: '1px solid #d4d4d4',
    borderRadius: 3,
    background: '#ffffff',
    color: '#1f2329',
    fontSize: 13
  };

  const valInputStyle: CSSProperties = {
    height: 30,
    padding: '0 8px',
    border: '1px solid #d4d4d4',
    borderRadius: 3,
    background: '#ffffff',
    color: '#1f2329',
    fontSize: 13,
    width: '100%'
  };

  const rowGrid: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: '126px 96px 1fr',
    alignItems: 'center',
    gap: 8
  };

  const matchField = (op: MatchOp, actual: string, target: string): boolean => {
    if (op === 'Any') return true;
    const eq = actual.toLowerCase() === target.trim().toLowerCase();
    return op === 'Same' ? eq : !eq;
  };

  const handleFind = () => {
    const matched = components.filter((c) => {
      if (!matchField(layerOp, c.layer, layerVal)) return false;
      if (!matchField(prefixOp, c.prefix, prefixVal)) return false;
      if (!matchField(dispPrefixOp, c.prefixVisible ? 'Yes' : 'No', dispPrefixVal)) return false;
      if (!matchField(nameOp, c.name, nameVal)) return false;
      if (!matchField(dispNameOp, c.nameVisible ? 'Yes' : 'No', dispNameVal)) return false;
      if (!matchField(xOp, String(c.xMm), xVal)) return false;
      if (!matchField(yOp, String(c.yMm), yVal)) return false;
      if (!matchField(rotOp, String(c.rotationDeg), rotVal)) return false;
      if (!matchField(bomOp, 'Yes', bomVal)) return false;
      if (!matchField(lockedOp, c.locked ? 'Yes' : 'No', lockedVal)) return false;
      if (!matchField(idOp, c.id, idVal)) return false;
      if (!matchField(fpOp, c.footprint, fpVal)) return false;
      return true;
    });
    draft.commit();
    onSelectMatches(
      matched.map((m) => m.id),
      `Find Similar Objects (${kind}): matched ${matched.length} object${matched.length === 1 ? '' : 's'}.`
    );
    onClose();
  };

  const OpSelect = ({ label, value, onChange }: { label: string; value: MatchOp; onChange: (v: MatchOp) => void }) => (
    <select aria-label={`${label} match mode`} value={value} onChange={(e: { target: { value: string } }) => onChange(e.target.value as MatchOp)} style={opSelectStyle}>
      <option value="Any">Any</option>
      <option value="Same">Same</option>
      <option value="Different">Different</option>
    </select>
  );

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Find Similar Objects"
      style={{
        position: 'fixed', inset: 0, zIndex: 1270, background: 'rgba(0,0,0,0.38)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        colorScheme: 'light'
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div style={{
        width: 'min(470px, 95vw)',
        maxHeight: '86vh',
        background: '#ffffff',
        color: '#262626',
        border: '1px solid #b8b8b8',
        borderRadius: 4,
        boxShadow: '0 20px 56px rgba(0,0,0,0.42)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontSize: 13
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '8px 14px', background: '#efefef', borderBottom: '1px solid #dcdcdc', flexShrink: 0
        }}>
          <span style={{ color: '#6b7280', fontSize: 13 }}>Find Similar Objects</span>
          <button type="button" aria-label="Close Find Similar Objects" onClick={cancel} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: '#666666', lineHeight: 1 }}>✕</button>
        </div>

        {/* Scrollable Properties List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 18px 16px', display: 'flex', flexDirection: 'column', gap: 11 }}>
          {/* Kind */}
          <div style={{ display: 'grid', gridTemplateColumns: '126px 1fr', alignItems: 'center', gap: 8 }}>
            <span>Kind</span>
            <select aria-label="Object Kind" value={kind} onChange={(e: { target: { value: string } }) => setKind(e.target.value)} style={opSelectStyle}>
              {['Component', 'Track', 'Pad', 'Via', 'Hole', 'Text', 'Copper Area', 'Solid Region', 'Circle', 'Arc', 'Rect', 'Dimension'].map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>

          <div style={{ fontSize: 15, fontWeight: 700, color: '#262626', marginTop: 4 }}>Component Properties</div>

          <div style={rowGrid}>
            <span>Layer</span>
            <OpSelect label="Layer" value={layerOp} onChange={setLayerOp} />
            <select aria-label="Layer value" value={layerVal} onChange={(e: { target: { value: string } }) => setLayerVal(e.target.value)} style={opSelectStyle}>
              <option value="TopLayer">TopLayer</option>
              <option value="BottomLayer">BottomLayer</option>
              <option value="Multi-Layer">Multi-Layer</option>
              <option value="TopAssembly">TopAssembly</option>
            </select>
          </div>

          <div style={rowGrid}>
            <span>Prefix</span>
            <OpSelect label="Prefix" value={prefixOp} onChange={setPrefixOp} />
            <input type="text" aria-label="Prefix value" value={prefixVal} onChange={(e: { target: { value: string } }) => setPrefixVal(e.target.value)} style={valInputStyle} />
          </div>

          <div style={rowGrid}>
            <span>Display Prefix</span>
            <OpSelect label="Display Prefix" value={dispPrefixOp} onChange={setDispPrefixOp} />
            <select aria-label="Display Prefix value" value={dispPrefixVal} onChange={(e: { target: { value: string } }) => setDispPrefixVal(e.target.value)} style={opSelectStyle}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div style={rowGrid}>
            <span>Name</span>
            <OpSelect label="Name" value={nameOp} onChange={setNameOp} />
            <input type="text" aria-label="Name value" value={nameVal} onChange={(e: { target: { value: string } }) => setNameVal(e.target.value)} style={valInputStyle} />
          </div>

          <div style={rowGrid}>
            <span>Display Name</span>
            <OpSelect label="Display Name" value={dispNameOp} onChange={setDispNameOp} />
            <select aria-label="Display Name value" value={dispNameVal} onChange={(e: { target: { value: string } }) => setDispNameVal(e.target.value)} style={opSelectStyle}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div style={rowGrid}>
            <span>X Location</span>
            <OpSelect label="X Location" value={xOp} onChange={setXOp} />
            <input type="text" aria-label="X Location value" value={xVal} onChange={(e: { target: { value: string } }) => setXVal(e.target.value)} style={valInputStyle} />
          </div>

          <div style={rowGrid}>
            <span>Y Location</span>
            <OpSelect label="Y Location" value={yOp} onChange={setYOp} />
            <input type="text" aria-label="Y Location value" value={yVal} onChange={(e: { target: { value: string } }) => setYVal(e.target.value)} style={valInputStyle} />
          </div>

          <div style={rowGrid}>
            <span>Rotation</span>
            <OpSelect label="Rotation" value={rotOp} onChange={setRotOp} />
            <input type="text" aria-label="Rotation value" value={rotVal} onChange={(e: { target: { value: string } }) => setRotVal(e.target.value)} style={valInputStyle} />
          </div>

          <div style={rowGrid}>
            <span>Add into BOM</span>
            <OpSelect label="Add into BOM" value={bomOp} onChange={setBomOp} />
            <select aria-label="Add into BOM value" value={bomVal} onChange={(e: { target: { value: string } }) => setBomVal(e.target.value)} style={opSelectStyle}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div style={rowGrid}>
            <span>Locked</span>
            <OpSelect label="Locked" value={lockedOp} onChange={setLockedOp} />
            <select aria-label="Locked value" value={lockedVal} onChange={(e: { target: { value: string } }) => setLockedVal(e.target.value)} style={opSelectStyle}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div style={rowGrid}>
            <span>ID</span>
            <OpSelect label="ID" value={idOp} onChange={setIdOp} />
            <input type="text" aria-label="ID value" value={idVal} onChange={(e: { target: { value: string } }) => setIdVal(e.target.value)} style={valInputStyle} />
          </div>

          <div style={{ fontSize: 15, fontWeight: 700, color: '#262626', marginTop: 6 }}>Custom Properties</div>

          <div style={rowGrid}>
            <span>Footprint</span>
            <OpSelect label="Footprint" value={fpOp} onChange={setFpOp} />
            <input type="text" aria-label="Footprint value" value={fpVal} onChange={(e: { target: { value: string } }) => setFpVal(e.target.value)} style={valInputStyle} />
          </div>
        </div>

        {/* Footer */}
        <div style={{
          display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8,
          padding: '8px 14px', background: '#f5f5f5', borderTop: '1px solid #e0e0e0', flexShrink: 0
        }}>
          <button type="button" onClick={handleFind} style={blueFooterBtn}>
            Find
          </button>
          <button type="button" onClick={cancel} style={blueFooterBtn}>
            Cancel
          </button>
          <button
            type="button"
            title="Find Similar Objects Help"
            aria-label="Find Similar Objects Help"
            onClick={handleFind}
            style={{
              width: 24, height: 24, borderRadius: '50%', border: '1.5px solid #2563eb',
              background: '#ffffff', color: '#2563eb', fontWeight: 700, fontSize: 13,
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            ?
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * CANVAS PROPERTIES MODAL
 * ========================================================================== */
export interface PcbCanvasPropertiesModalProps {
  open: boolean;
  grid: GamepadGridSettings;
  snapSizeMm: number;
  onClose: () => void;
  onUpdate: (nextGrid: GamepadGridSettings, nextSnapMm: number) => void;
}

export function PcbCanvasPropertiesModal({
  open,
  grid,
  snapSizeMm,
  onClose,
  onUpdate
}: PcbCanvasPropertiesModalProps) {
  interface CanvasDraft {
    units: LengthUnit;
    gridVisible: boolean;
    gridStyle: 'lines' | 'dots';
    gridSize: string;
    snapSize: string;
    routingAngle: string;
  }
  const initialDraft: CanvasDraft = {
    units: 'mm', gridVisible: true, gridStyle: grid.style,
    gridSize: String(grid.sizeMm), snapSize: String(snapSizeMm), routingAngle: '45°'
  };
  const draft = useDialogDraft<CanvasDraft>(open, initialDraft);
  const d = draft.value;
  const patch = (next: Partial<CanvasDraft>) => draft.update((current) => ({ ...current, ...next }));
  /* 0794: the unit selector converts the displayed grid/snap values, so mm and
     mil are the same physical setting in either notation. */
  const changeUnits = (next: LengthUnit) => {
    const gridMm = parseLength(d.gridSize, d.units) ?? grid.sizeMm;
    const snapMm = parseLength(d.snapSize, d.units) ?? snapSizeMm;
    const show = (mm: number) => String(Number(mmToUnit(mm, next).toFixed(4)));
    patch({ units: next, gridSize: show(gridMm), snapSize: show(snapMm) });
  };
  const stepFor = (unit: LengthUnit) => (unit === 'mm' ? 0.254 : unit === 'mil' ? 10 : 0.01);
  const cancel = () => { draft.discard(); onClose(); };

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open);
  useModalScrollLock(open);

  if (!open) return null;

  const ctrlStyle: CSSProperties = {
    height: 28, border: '1px solid #ccc', borderRadius: 3, padding: '0 6px',
    background: '#ffffff', color: '#1f2329', colorScheme: 'light'
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Canvas Properties"
      style={{
        position: 'fixed', inset: 0, zIndex: 1265, background: 'rgba(0,0,0,0.42)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        colorScheme: 'light'
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div style={{
        width: 390, background: '#ffffff', color: '#262626',
        border: '1px solid #b8b8b8', borderRadius: 4, boxShadow: '0 20px 56px rgba(0,0,0,0.42)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden', fontSize: 12.5
      }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '8px 14px', background: '#f2f2f2', borderBottom: '1px solid #dadada'
        }}>
          <span style={{ fontWeight: 500 }}>Canvas Properties</span>
          <button type="button" aria-label="Close Canvas Properties" onClick={cancel} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: '#666666' }}>✕</button>
        </div>

        <div style={{ padding: 14, display: 'grid', gap: 9 }}>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Units</span>
            <select value={d.units} onChange={(e: { target: { value: string } }) => changeUnits(e.target.value as LengthUnit)} style={ctrlStyle}>
              <option value="mm">mm</option>
              <option value="mil">mil</option>
              <option value="inch">inch</option>
            </select>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Grid Visible</span>
            <select value={d.gridVisible ? 'Yes' : 'No'} onChange={(e: { target: { value: string } }) => patch({ gridVisible: e.target.value === 'Yes' })} style={ctrlStyle}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Grid Style</span>
            <select value={d.gridStyle} onChange={(e: { target: { value: string } }) => patch({ gridStyle: e.target.value as 'lines' | 'dots' })} style={ctrlStyle}>
              <option value="lines">Line</option>
              <option value="dots">Dot</option>
            </select>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Grid Size ({d.units})</span>
            <input type="number" step={stepFor(d.units)} value={d.gridSize} onChange={(e: { target: { value: string } }) => patch({ gridSize: e.target.value })} style={{ ...ctrlStyle, padding: '0 8px' }} />
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Snap Size ({d.units})</span>
            <input type="number" step={stepFor(d.units)} value={d.snapSize} onChange={(e: { target: { value: string } }) => patch({ snapSize: e.target.value })} style={{ ...ctrlStyle, padding: '0 8px' }} />
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span>Routing Angle</span>
            <select value={d.routingAngle} onChange={(e: { target: { value: string } }) => patch({ routingAngle: e.target.value })} style={ctrlStyle}>
              <option value="45°">45°</option>
              <option value="90°">90°</option>
              <option value="Free Angle">Free Angle</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '8px 14px', borderTop: '1px solid #e0e0e0' }}>
          <button
            type="button"
            onClick={() => {
              const committed = draft.commit();
              const g = Math.max(0.1, parseLength(committed.gridSize, committed.units) ?? grid.sizeMm);
              const s = Math.max(0.01, parseLength(committed.snapSize, committed.units) ?? snapSizeMm);
              onUpdate({ ...grid, sizeMm: g, style: committed.gridStyle, brightness: committed.gridVisible ? Math.max(0.4, grid.brightness) : 0 }, s);
              onClose();
            }}
            style={blueFooterBtn}
          >
            ✓ Update
          </button>
          <button type="button" onClick={cancel} style={blueFooterBtn}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
