/* Retention settings UI (hardening 0998).
 *
 * One row per data class (autosaves, diagnostic logs, captures, collaborative
 * session history). Values are clamped by the policy model, persisted through
 * saveRetentionSettings(), and the diagnostic log ring is applied immediately.
 * Other stores resolve their policy on their next write/startup.
 */
import { useState } from 'react';
import {
  DEFAULT_RETENTION_SETTINGS,
  RETENTION_DATA_CLASSES,
  RETENTION_LIMITS,
  applyRetentionSettings,
  describeRetentionSettings,
  loadRetentionSettings,
  sanitizeRetentionSettings,
  saveRetentionSettings,
  type RetentionDataClass,
  type RetentionSettings
} from './observability-retention.ts';

export interface RetentionSettingsPanelProps {
  open?: boolean;
  embedded?: boolean;
  /** Injectable for tests/hosts; defaults to localStorage when available. */
  storage?: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } | null;
}

const LABELS: Readonly<Record<RetentionDataClass, string>> = Object.freeze({
  autosave: 'Autosave snapshot',
  diagnostic_logs: 'Diagnostic logs',
  captures: 'Oscilloscope captures',
  collab_history: 'Collaborative history'
});

const rowStyle = { display: 'grid', gridTemplateColumns: '1.3fr 90px 90px', gap: 6, alignItems: 'center', padding: '3px 0' };
const inputStyle = { width: '100%', padding: '3px 6px', borderRadius: 5, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'transparent', color: 'inherit', fontSize: 11 };
const labelStyle = { fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' as const, color: 'var(--ink-dim, #64748b)', margin: '10px 0 4px' };
const buttonStyle = { padding: '4px 10px', borderRadius: 6, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'var(--bg-btn, rgba(148,163,184,.12))', color: 'inherit', cursor: 'pointer', fontSize: 11.5 };

function browserStorage(): RetentionSettingsPanelProps['storage'] {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Blank means unlimited; anything else is parsed and later clamped by the model. */
function parseValue(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function displayValue(value: number | null): string {
  return value === null ? '' : String(value);
}

export default function RetentionSettingsPanel({ open = true, embedded = false, storage: storageProp }: RetentionSettingsPanelProps) {
  const storage = storageProp !== undefined ? storageProp : browserStorage();
  const [settings, setSettings] = useState<RetentionSettings>(() => loadRetentionSettings(storage));
  const [status, setStatus] = useState('');

  if (!open) return null;

  const update = (dataClass: RetentionDataClass, patch: { maxAgeDays?: number | null; maxEntries?: number | null }): void => {
    setSettings((current) => sanitizeRetentionSettings({
      ...current,
      policies: { ...current.policies, [dataClass]: { ...current.policies[dataClass], ...patch } }
    }));
    setStatus('');
  };

  const save = (): void => {
    const clean = sanitizeRetentionSettings(settings);
    setSettings(clean);
    const persisted = saveRetentionSettings(storage, clean);
    const applied = applyRetentionSettings(clean);
    setStatus(
      persisted
        ? `Saved. Log ring: ${applied.logEntries} entries${applied.prunedLogs ? `, ${applied.prunedLogs} expired removed` : ''}. Other stores apply on their next write.`
        : 'Not saved: local storage is unavailable, so this session keeps the values only.'
    );
  };

  const reset = (): void => {
    const defaults = sanitizeRetentionSettings(DEFAULT_RETENTION_SETTINGS);
    setSettings(defaults);
    saveRetentionSettings(storage, defaults);
    applyRetentionSettings(defaults);
    setStatus('Reset to defaults.');
  };

  return (
    <div role="region" aria-label="Local data retention" style={embedded ? { display: 'grid', gap: 2 } : { padding: 8, display: 'grid', gap: 2, border: '1px solid var(--stroke, rgba(15,23,42,.18))', borderRadius: 8 }}>
      <div style={labelStyle}>Local data retention</div>
      <div style={{ color: 'var(--ink-dim, #64748b)' }}>
        Older entries are removed when a store next writes. Blank days means keep until deleted; blank entries means no entry cap.
      </div>
      <div style={{ ...rowStyle, color: 'var(--ink-dim, #64748b)', fontSize: 10 }}>
        <span>Data class</span><span>Max age (days)</span><span>Max entries</span>
      </div>
      {RETENTION_DATA_CLASSES.map((dataClass) => {
        const policy = settings.policies[dataClass];
        const limits = RETENTION_LIMITS[dataClass];
        return (
          <div key={dataClass} style={rowStyle}>
            <span>{LABELS[dataClass]}</span>
            <input
              type="number"
              min={limits.minAgeDays}
              max={limits.maxAgeDays}
              value={displayValue(policy.maxAgeDays)}
              placeholder={limits.allowUnlimitedAge ? 'unlimited' : String(limits.maxAgeDays)}
              onChange={(event: { target: { value: string } }) => update(dataClass, { maxAgeDays: parseValue(event.target.value) })}
              aria-label={`${LABELS[dataClass]} max age in days`}
              style={inputStyle}
            />
            <input
              type="number"
              min={limits.minEntries}
              max={limits.maxEntries}
              value={displayValue(policy.maxEntries)}
              placeholder={limits.allowUnlimitedEntries ? 'no cap' : String(limits.maxEntries)}
              onChange={(event: { target: { value: string } }) => update(dataClass, { maxEntries: parseValue(event.target.value) })}
              aria-label={`${LABELS[dataClass]} max entries`}
              style={inputStyle}
            />
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingTop: 6 }}>
        <button type="button" style={buttonStyle} onClick={save}>Save retention</button>
        <button type="button" style={buttonStyle} onClick={reset}>Reset to defaults</button>
      </div>
      {status ? <div role="status" style={{ color: 'var(--ink-dim, #475569)' }}>{status}</div> : null}
      <details style={{ color: 'var(--ink-dim, #64748b)' }}>
        <summary style={{ cursor: 'pointer' }}>Effective policy</summary>
        <pre style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap', fontSize: 10.5 }}>{describeRetentionSettings(settings)}</pre>
      </details>
    </div>
  );
}
