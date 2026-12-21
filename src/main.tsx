import { reportCaughtError } from './studio/error-reporting.ts';
import React from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/styles.css';
import App from './App.tsx';
import { getSimCoreWorkerClient, initSimCoreWasm, setSimCoreWorkerCrashHook, warmUpSimCoreWorker } from './wasm/sim-core-loader.ts';
import { installGlobalErrorHandlers, reportWorkerHealth } from './studio/diagnostics.ts';
import { startWebVitalsMonitoring } from './studio/perf-vitals.ts';
import type { PerfEntryLike, PerformanceObserverLike, VitalsEventHost } from './studio/perf-vitals.ts';
import { sendTelemetry } from './studio/observability-telemetry.ts';
import { applyStartupRetention } from './studio/retention-storage.ts';

installGlobalErrorHandlers();
/* 0998: apply the user's retention policy to the diagnostic log ring and a stale autosave. */
try {
  applyStartupRetention(typeof localStorage === 'undefined' ? null : localStorage);
} catch (caught) {
  reportCaughtError('main', caught);
}

interface RootErrProps {
  children?: ReactNode;
}

interface RootErrState {
  err: Error | null;
}

class ErrorBoundary extends React.Component<RootErrProps, RootErrState> {
  constructor(props: RootErrProps) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err: Error): RootErrState {
    return { err };
  }
  componentDidCatch(err: Error, info: ErrorInfo): void {
    console.error('[schemarick] render error', err, info);
  }
  override render(): ReactNode {
    if (this.state.err) {
      return (
        <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20, fontFamily: 'system-ui,sans-serif', background: '#0C0F14', color: '#F5F7FA' }}>
          <div style={{ maxWidth: 420, width: '100%', background: '#171B23', border: '1px solid rgba(255,255,255,.14)', borderRadius: 18, padding: '22px 20px', boxShadow: '0 18px 48px rgba(0,0,0,.45)' }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>Something went wrong</h2>
            <p style={{ margin: '0 0 6px', color: '#A8B0BE', fontSize: 14, lineHeight: 1.5 }}>This page hit an unexpected error. Your saved circuits are stored in this browser and are safe.</p>
            <p style={{ margin: '0 0 16px', color: '#FF9F0A', fontSize: 12.5, wordBreak: 'break-word' }}>{String((this.state.err && this.state.err.message) || this.state.err)}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => location.reload()} style={{ background: '#0066CC', color: '#fff', border: 0, borderRadius: 10, padding: '10px 16px', fontWeight: 650, cursor: 'pointer' }}>Reload page</button>
              <button type="button" onClick={() => this.setState({ err: null })} style={{ background: 'transparent', color: '#C8CFD9', border: '1px solid rgba(255,255,255,.25)', borderRadius: 10, padding: '10px 16px', cursor: 'pointer' }}>Try again</button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

let bannerShown = false;
function showErrBanner(): void {
  if (bannerShown) return;
  bannerShown = true;
  try {
    const d = document.createElement('div');
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;background:#1F2430;color:#F5F7FA;border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.45);display:flex;gap:10px;align-items:center';
    const txt = document.createElement('span');
    txt.style.flex = '1';
    txt.textContent = 'Something went wrong while loading — your saved circuits are safe in this browser.';
    const b = document.createElement('button');
    b.textContent = 'Reload';
    b.style.cssText = 'background:#0066CC;color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:650;cursor:pointer';
    b.onclick = () => location.reload();
    const x = document.createElement('button');
    x.textContent = 'Dismiss';
    x.style.cssText = 'background:transparent;color:#C8CFD9;border:1px solid rgba(255,255,255,.25);border-radius:9px;padding:8px 12px;cursor:pointer';
    x.onclick = () => {
      d.remove();
      bannerShown = false;
    };
    d.appendChild(txt);
    d.appendChild(b);
    d.appendChild(x);
    document.body.appendChild(d);
  } catch (caught) { reportCaughtError('main', caught); /* never let the handler itself throw */ }
}

window.addEventListener('error', (e) => {
  console.error('[schemarick]', e.message);
  if (e.message) showErrBanner();
});
window.addEventListener('unhandledrejection', (e) => {
  console.error('[schemarick] unhandled rejection', e.reason);
  showErrBanner();
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}

/* 0750: collect LCP/INP/CLS/FCP/TTFB, report through the consent-gated telemetry
 * transport and keep the last snapshot for next-session regression alerts. */
if (typeof PerformanceObserver !== 'undefined') {
  startWebVitalsMonitoring({
    send: (event, metrics) => sendTelemetry('performance_metrics', event, { metrics }),
    observerFactory: (callback) => {
      const observer = new PerformanceObserver((list) => callback({ getEntries: () => list.getEntries() as unknown as PerfEntryLike[] }));
      return observer as unknown as PerformanceObserverLike;
    },
    storage: typeof localStorage !== 'undefined' ? localStorage : null,
    eventHost: window as unknown as VitalsEventHost
  });
}

if (import.meta.env.PROD) {
  initSimCoreWasm(import.meta.env.BASE_URL || '/');
  /* 0137/0138: run heavy solves in a dedicated worker with transferable buffers;
     crashes restart automatically and are surfaced in System Health diagnostics. */
  setSimCoreWorkerCrashHook(({ reason, restarts, willRestart }) => {
    reportWorkerHealth('sim-core', willRestart ? 'degraded' : 'failed', `${reason} (restarts=${restarts})`);
  });
  getSimCoreWorkerClient();
  void warmUpSimCoreWorker().then((status) => {
    reportWorkerHealth('sim-core', status.offThread ? 'ok' : 'degraded', status.detail);
  });
}

/* PWA update prompt (hardening 0911): the new service worker waits until the user
   accepts "Reload to update", so an update never force-reloads a page mid-edit. */
function showUpdateBanner(onReload: () => void): void {
  if (document.getElementById('sw-update-banner')) return;
  try {
    const d = document.createElement('div');
    d.id = 'sw-update-banner';
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9998;background:#1F2430;color:#F5F7FA;border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.45);display:flex;gap:10px;align-items:center';
    const txt = document.createElement('span');
    txt.style.flex = '1';
    txt.textContent = 'New version available';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Reload to update';
    b.style.cssText = 'background:#0066CC;color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:650;cursor:pointer';
    b.onclick = () => { d.remove(); onReload(); };
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = 'Later';
    x.setAttribute('aria-label', 'Dismiss update notification');
    x.style.cssText = 'background:transparent;color:#C8CFD9;border:1px solid rgba(255,255,255,.25);border-radius:9px;padding:8px 12px;cursor:pointer';
    x.onclick = () => d.remove();
    d.appendChild(txt);
    d.appendChild(b);
    d.appendChild(x);
    document.body.appendChild(d);
  } catch (caught) { reportCaughtError('main', caught); }
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL || '/';
  let accepted = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only reload after the user accepted the update; never mid-edit otherwise.
    if (accepted) location.reload();
  });
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(base + 'sw.js', { scope: base, updateViaCache: 'none' }).then((reg) => {
      const offer = (worker: ServiceWorker | null) => {
        if (!worker || !navigator.serviceWorker.controller) return; // first install: activates on next load
        showUpdateBanner(() => {
          accepted = true;
          worker.postMessage({ type: 'SKIP_WAITING' });
          // Safety net if controllerchange never arrives (e.g. worker already activated).
          setTimeout(() => { if (accepted) location.reload(); }, 5000);
        });
      };
      offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed') offer(installing);
        });
      });
      // Pick up deploys made while the app stays open, without ever reloading by itself.
      let lastCheck = Date.now();
      const check = () => {
        if (Date.now() - lastCheck < 5 * 60 * 1000) return;
        lastCheck = Date.now();
        void reg.update().catch(() => {});
      };
      setInterval(check, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    }).catch((err) => console.warn('[schemarick] SW registration failed', err));
  });
}
