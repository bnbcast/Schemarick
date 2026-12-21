/* System Health / Diagnostics panel (hardening 0961) with one-click
 * "Copy Bug Report Info" (0962). Self-contained: no CSS classes, only theme
 * variables, so it can be mounted from Studio.tsx or a modal.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  buildSystemHealthSnapshot,
  formatBugReportInfo,
  getRecentLogs,
  type LogEntry,
  type SystemHealthSnapshot
} from './diagnostics.ts';
import {
  copyTextToClipboard,
  formatAnomalySummary,
  formatLatencySummary,
  formatStorageSummary,
  formatWorkerHealth,
  summarizeSystemHealth,
  type HealthTone
} from './observability-support.ts';

export interface SystemHealthPanelProps {
  /** Defaults to true; false renders nothing. */
  open?: boolean;
  onClose?: () => void;
  /** Inline section instead of a floating card. */
  embedded?: boolean;
}

const TONE_COLOR: Record<HealthTone, string> = {
  ok: '#16a34a',
  warn: '#d97706',
  bad: '#dc2626'
};

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

const labelStyle = { fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' as const, color: 'var(--ink-dim, #64748b)', margin: '10px 0 4px' };
const sectionStyle = { borderTop: '1px solid var(--stroke, rgba(15,23,42,.12))', paddingTop: 2 };
const buttonStyle = { padding: '4px 10px', borderRadius: 6, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'var(--bg-btn, rgba(148,163,184,.12))', color: 'inherit', cursor: 'pointer', fontSize: 11.5 };

export default function SystemHealthPanel({ open = true, onClose, embedded = false }: SystemHealthPanelProps) {
  const [snapshot, setSnapshot] = useState<SystemHealthSnapshot | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void buildSystemHealthSnapshot()
      .then((next) => {
        if (cancelled) return;
        setSnapshot(next);
        setLogs(getRecentLogs(20));
      })
      .catch(() => {
        if (!cancelled) setSnapshot(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, refreshToken]);

  const copyBugReport = useCallback(async () => {
    const clipboard = typeof navigator !== 'undefined' && navigator.clipboard ? navigator.clipboard : null;
    const ok = await copyTextToClipboard(formatBugReportInfo(), clipboard, legacyCopy);
    setCopyState(ok ? 'copied' : 'failed');
  }, []);

  if (!open) return null;

  const summary = snapshot ? summarizeSystemHealth(snapshot) : null;
  const containerStyle = embedded
    ? { padding: 8, fontSize: 11.5, color: 'var(--ink, #0f172a)', display: 'grid', gap: 6 }
    : {
        position: 'absolute' as const, top: 72, right: 12, zIndex: 30, width: 360, maxHeight: '78%',
        display: 'flex' as const, flexDirection: 'column' as const,
        background: 'var(--bg-window, #ffffff)', color: 'var(--ink, #0f172a)',
        border: '1px solid var(--stroke, rgba(15,23,42,.18))', borderRadius: 8,
        boxShadow: '0 10px 28px rgba(0,0,0,.2)', overflow: 'hidden', fontSize: 11.5
      };

  return (
    <div role="region" aria-label="System Health and Diagnostics" style={containerStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: embedded ? 'none' : '1px solid var(--stroke, rgba(15,23,42,.12))', fontWeight: 700 }}>
        <span>
          System Health
          {summary ? <span style={{ marginLeft: 8, color: TONE_COLOR[summary.overall] }}>● {summary.overall}</span> : null}
        </span>
        <span style={{ display: 'flex', gap: 6 }}>
          <button type="button" style={{ ...buttonStyle, padding: '2px 8px' }} onClick={() => setRefreshToken((n) => n + 1)} disabled={loading} aria-label="Refresh system health">
            {loading ? '…' : '↻'}
          </button>
          {onClose ? (
            <button type="button" style={{ ...buttonStyle, padding: '2px 8px' }} onClick={onClose} aria-label="Close system health">✕</button>
          ) : null}
        </span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 10px 10px', display: 'grid', gap: 2 }}>
        {!snapshot ? (
          <p style={{ margin: 8, color: 'var(--ink-dim, #64748b)' }}>{loading ? 'Collecting environment details…' : 'No snapshot available. Press refresh.'}</p>
        ) : (
          <>
            <div style={labelStyle}>Environment</div>
            <div>{snapshot.browser.browser} on {snapshot.browser.os} · {snapshot.browser.online ? 'online' : 'offline'} · {snapshot.browser.language}</div>
            <div>Build <strong>{snapshot.build.appVersion}</strong> @ <code>{snapshot.build.gitCommit}</code> · WASM mode: <strong>{snapshot.build.wasmMode}</strong></div>
            <div>Telemetry consent: <strong>{snapshot.telemetry.consent}</strong> · error tracking: <strong>{snapshot.telemetry.errorTrackingActive ? 'active' : 'inactive'}</strong></div>

            <div style={{ ...sectionStyle, ...labelStyle }}>Checks</div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
              {summary?.checks.map((check) => (
                <li key={check.id} style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                  <span style={{ color: TONE_COLOR[check.tone], flex: '0 0 auto' }} aria-label={check.tone}>●</span>
                  <span style={{ flex: '0 0 108px', fontWeight: 600 }}>{check.label}</span>
                  <span style={{ color: 'var(--ink-dim, #475569)' }}>{check.detail}</span>
                </li>
              ))}
            </ul>

            <div style={{ ...sectionStyle, ...labelStyle }}>Storage</div>
            <div>{formatStorageSummary(snapshot.storage)}</div>

            <div style={{ ...sectionStyle, ...labelStyle }}>Workers</div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{formatWorkerHealth(snapshot.workers)}</div>

            <div style={{ ...sectionStyle, ...labelStyle }}>Latency</div>
            {Object.keys(snapshot.latency).length === 0 ? (
              <div style={{ color: 'var(--ink-dim, #64748b)' }}>No latency samples yet.</div>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
                {Object.entries(snapshot.latency).map(([operation, summaryRow]) => (
                  <li key={operation}><strong>{operation}</strong>: {formatLatencySummary(summaryRow)}</li>
                ))}
              </ul>
            )}

            <div style={{ ...sectionStyle, ...labelStyle }}>Anomalies</div>
            <div>{formatAnomalySummary(snapshot.anomalies)}</div>

            <div style={{ ...sectionStyle, ...labelStyle }}>Recent logs ({snapshot.logs.entries}/{snapshot.logs.capacity})</div>
            {logs.length === 0 ? (
              <div style={{ color: 'var(--ink-dim, #64748b)' }}>No log entries.</div>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 120, overflowY: 'auto', display: 'grid', gap: 1, fontFamily: 'monospace', fontSize: 10.5 }}>
                {logs.map((entry, index) => (
                  <li key={`${entry.ts}-${index}`} title={entry.ts}>
                    <strong>{entry.level}</strong> [{entry.module}] {entry.message}{entry.count ? ` ×${entry.count}` : ''}
                  </li>
                ))}
              </ul>
            )}

            <div style={{ ...sectionStyle, marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" style={buttonStyle} onClick={() => void copyBugReport()}>Copy Bug Report Info</button>
              <span role="status" aria-live="polite" style={{ color: copyState === 'failed' ? TONE_COLOR.bad : TONE_COLOR.ok }}>
                {copyState === 'copied' ? 'Copied to clipboard.' : copyState === 'failed' ? 'Copy failed - select the text manually.' : ''}
              </span>
            </div>
            {copyState === 'failed' ? (
              <textarea readOnly value={formatBugReportInfo()} aria-label="Bug report info" style={{ width: '100%', height: 90, fontSize: 10.5, fontFamily: 'monospace' }} />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
