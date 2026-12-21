/* Telemetry opt-in/opt-out settings panel (hardening 0956) with a transparent
 * field catalog, plus the emergency kill-switch controls for experimental
 * features (0966). Self-contained: theme variables only, no CSS classes.
 */
import { useMemo, useState } from 'react';
import { getTelemetryConsent, isErrorTrackingActive } from './diagnostics.ts';
import {
  TELEMETRY_CATEGORY_INFO,
  TELEMETRY_FIELD_CATALOG,
  TELEMETRY_NEVER_COLLECTED,
  isTelemetryCategoryEnabled,
  loadTelemetryPreferences,
  updateTelemetryPreferences,
  type TelemetryCategory,
  type TelemetryPreferences,
  type TelemetryStorage
} from './observability-telemetry.ts';
import {
  KILL_SWITCH_STORAGE_KEY,
  defaultKillSwitchRegistry,
  setFeatureKilled,
  type FeatureResolution,
  type KillSwitchSources
} from './observability-kill-switch.ts';
import RetentionSettingsPanel from './RetentionSettingsPanel.tsx';

export interface TelemetrySettingsPanelProps {
  open?: boolean;
  onClose?: () => void;
  embedded?: boolean;
  /** Injectable for tests/hosts; defaults to localStorage when available. */
  storage?: TelemetryStorage | null;
}

const CATEGORY_ORDER: readonly TelemetryCategory[] = ['crash_reports', 'performance_metrics', 'usage_events'];

const labelStyle = { fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' as const, color: 'var(--ink-dim, #64748b)', margin: '10px 0 4px' };
const sectionStyle = { borderTop: '1px solid var(--stroke, rgba(15,23,42,.12))', paddingTop: 2 };
const buttonStyle = { padding: '4px 10px', borderRadius: 6, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'var(--bg-btn, rgba(148,163,184,.12))', color: 'inherit', cursor: 'pointer', fontSize: 11.5 };

function browserStorage(): TelemetryStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function currentKillSources(storage: TelemetryStorage | null): KillSwitchSources {
  let search = '';
  try {
    search = typeof location === 'undefined' ? '' : location.search;
  } catch {
    search = '';
  }
  let stored: string | null = null;
  try {
    stored = storage ? storage.getItem(KILL_SWITCH_STORAGE_KEY) : null;
  } catch {
    stored = null;
  }
  return { search, stored };
}

export default function TelemetrySettingsPanel({ open = true, onClose, embedded = false, storage: storageProp }: TelemetrySettingsPanelProps) {
  const storage = useMemo(() => (storageProp !== undefined ? storageProp : browserStorage()), [storageProp]);
  const [preferences, setPreferences] = useState<TelemetryPreferences>(() => loadTelemetryPreferences(storage));
  const [runtime, setRuntime] = useState(() => ({ consent: getTelemetryConsent(), active: isErrorTrackingActive() }));
  const [features, setFeatures] = useState<FeatureResolution[]>(() => defaultKillSwitchRegistry.snapshot(currentKillSources(storage)));

  if (!open) return null;

  const refreshRuntime = (): void => {
    setRuntime({ consent: getTelemetryConsent(), active: isErrorTrackingActive() });
  };

  const update = (patch: Partial<Omit<TelemetryPreferences, 'schemaVersion'>>): void => {
    setPreferences(updateTelemetryPreferences(patch, storage));
    refreshRuntime();
  };

  const toggleKill = (id: string, disabled: boolean): void => {
    if (!storage) return;
    setFeatureKilled(storage, id, disabled);
    setFeatures(defaultKillSwitchRegistry.snapshot(currentKillSources(storage)));
    refreshRuntime();
  };

  const containerStyle = embedded
    ? { padding: 8, fontSize: 11.5, color: 'var(--ink, #0f172a)', display: 'grid', gap: 4 }
    : {
        position: 'absolute' as const, top: 72, right: 12, zIndex: 30, width: 400, maxHeight: '78%',
        display: 'flex' as const, flexDirection: 'column' as const,
        background: 'var(--bg-window, #ffffff)', color: 'var(--ink, #0f172a)',
        border: '1px solid var(--stroke, rgba(15,23,42,.18))', borderRadius: 8,
        boxShadow: '0 10px 28px rgba(0,0,0,.2)', overflow: 'hidden', fontSize: 11.5
      };

  return (
    <div role="region" aria-label="Telemetry settings" style={containerStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: embedded ? 'none' : '1px solid var(--stroke, rgba(15,23,42,.12))', fontWeight: 700 }}>
        <span>Telemetry &amp; Privacy</span>
        {onClose ? (
          <button type="button" style={{ ...buttonStyle, padding: '2px 8px' }} onClick={onClose} aria-label="Close telemetry settings">✕</button>
        ) : null}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 10px 10px', display: 'grid', gap: 2 }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '6px 0', fontWeight: 700 }}>
          <input type="checkbox" checked={preferences.enabled} onChange={(event: { target: { checked: boolean } }) => update({ enabled: event.target.checked })} />
          <span>
            Send optional telemetry
            <span style={{ display: 'block', fontWeight: 400, color: 'var(--ink-dim, #64748b)' }}>
              Off by default. Turning this off stops all reporting immediately. Nothing is queued while off or offline.
            </span>
          </span>
        </label>

        <div style={{ ...sectionStyle, ...labelStyle }}>What may be sent</div>
        {CATEGORY_ORDER.map((category) => {
          const info = TELEMETRY_CATEGORY_INFO[category];
          const allowed = isTelemetryCategoryEnabled(category, preferences);
          return (
            <label key={category} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '3px 0', opacity: preferences.enabled ? 1 : 0.55 }}>
              <input
                type="checkbox"
                checked={category === 'crash_reports' ? preferences.crashReports : category === 'performance_metrics' ? preferences.performanceMetrics : preferences.usageEvents}
                disabled={!preferences.enabled}
                onChange={(event: { target: { checked: boolean } }) =>
                  update(
                    category === 'crash_reports'
                      ? { crashReports: event.target.checked }
                      : category === 'performance_metrics'
                        ? { performanceMetrics: event.target.checked }
                        : { usageEvents: event.target.checked }
                  )
                }
              />
              <span>
                {info.label}
                <span style={{ display: 'block', color: 'var(--ink-dim, #64748b)' }}>{info.description}</span>
                <span style={{ display: 'block', color: allowed ? '#16a34a' : 'var(--ink-dim, #64748b)', fontSize: 10.5 }}>
                  {allowed ? 'may be sent when consented, online, and not killed' : 'not sent'}
                </span>
              </span>
            </label>
          );
        })}

        <div style={{ ...sectionStyle, ...labelStyle }}>Exact fields</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10.5 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--ink-dim, #64748b)' }}>
              <th style={{ padding: '2px 4px' }}>Field</th>
              <th style={{ padding: '2px 4px' }}>Sent with</th>
              <th style={{ padding: '2px 4px' }}>Purpose</th>
            </tr>
          </thead>
          <tbody>
            {TELEMETRY_FIELD_CATALOG.map((field) => (
              <tr key={field.field}>
                <td style={{ padding: '2px 4px', fontFamily: 'monospace' }}>{field.field}</td>
                <td style={{ padding: '2px 4px' }}>{field.category === 'always' ? 'All events' : TELEMETRY_CATEGORY_INFO[field.category].label}</td>
                <td style={{ padding: '2px 4px' }}>{field.purpose}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ ...sectionStyle, ...labelStyle }}>Never collected</div>
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-dim, #475569)' }}>
          {TELEMETRY_NEVER_COLLECTED.map((line) => <li key={line}>{line}</li>)}
        </ul>

        <div style={{ ...sectionStyle, ...labelStyle }}>Current state</div>
        <div>
          Consent: <strong>{runtime.consent}</strong> · Error tracking: <strong>{runtime.active ? 'active' : 'inactive'}</strong>
        </div>
        <div style={{ color: 'var(--ink-dim, #64748b)' }}>
          Active requires opt-in, a configured transport, connectivity, and the kill switch not disabling it.
        </div>

        <div style={{ ...sectionStyle, ...labelStyle }}>Local data retention</div>
        <RetentionSettingsPanel embedded storage={storage} />

        <div style={{ ...sectionStyle, ...labelStyle }}>Experimental features (kill switch)</div>
        <div style={{ color: 'var(--ink-dim, #64748b)', marginBottom: 4 }}>
          Force-disable an experimental feature immediately. Overrides are stored locally and need no redeploy.
        </div>
        {features.map((feature) => (
          <label key={feature.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '2px 0' }}>
            <input
              type="checkbox"
              checked={!feature.enabled}
              disabled={!storage || feature.source === 'url-disable' || feature.source === 'url-enable'}
              onChange={(event: { target: { checked: boolean } }) => toggleKill(feature.id, event.target.checked)}
              aria-label={`Force-disable ${feature.id}`}
            />
            <span>
              <code>{feature.id}</code>{feature.enabled ? ' enabled' : ' disabled'}
              <span style={{ display: 'block', color: 'var(--ink-dim, #64748b)', fontSize: 10.5 }}>{feature.reason}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
