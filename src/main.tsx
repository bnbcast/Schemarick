import { reportCaughtError } from './studio/error-reporting.ts';
import React from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/styles.css';
import App from './App.tsx';
import { initSimCoreWasm } from './wasm/sim-core-loader.ts';
import { installGlobalErrorHandlers } from './studio/diagnostics.ts';

installGlobalErrorHandlers();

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
              <button type="button" onClick={() => location.reload()} style={{ background: '#0A84FF', color: '#fff', border: 0, borderRadius: 10, padding: '10px 16px', fontWeight: 650, cursor: 'pointer' }}>Reload page</button>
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
    b.style.cssText = 'background:#0A84FF;color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:650;cursor:pointer';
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

if (import.meta.env.PROD) {
  initSimCoreWasm(import.meta.env.BASE_URL || '/');
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL || '/';
  window.addEventListener('load', () =>
    navigator.serviceWorker.register(base + 'sw.js', { scope: base, updateViaCache: 'none' })
      .catch((err) => console.warn('[schemarick] SW registration failed', err))
  );
}
