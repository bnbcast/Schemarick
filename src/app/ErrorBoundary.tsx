/* Route-level React error boundary for Schemarick views. */
import React from 'react';
import type { ReactNode } from 'react';
import { BASE_NOSLASH } from './routing.ts';
import { exportLocalErrorReport } from '../studio/perf-utils.ts';

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  err: Error | null;
}

export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(p: ErrorBoundaryProps) {
    super(p);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { err };
  }
  componentDidCatch(err: Error): void {
    try {
      console.error('[schemarick]', err);
    } catch {
      /* ignore console failures */
    }
  }
  render(): ReactNode {
    if (this.state.err) {
      return (
        <div className="view">
          <h2>Something went wrong</h2>
          <p className="muted">{String((this.state.err && this.state.err.message) || this.state.err)}</p>
          <button className="btn btn-primary" onClick={() => this.setState({ err: null })}>Try again</button>{' '}
          <button className="btn" onClick={() => {
            try {
              const report = exportLocalErrorReport(this.state.err, { route: location.pathname + location.hash, ua: navigator.userAgent });
              const blob = new Blob([report], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'schemarick-error-report.json';
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            } catch { /* ignore */ }
          }}>Download error report</button>{' '}
          <a className="btn" href={BASE_NOSLASH + '/explore'}>Back to catalog</a>
        </div>
      );
    }
    return this.props.children;
  }
}
