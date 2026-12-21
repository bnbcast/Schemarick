/* Route-level React error boundary for Schemarick views. */
import { reportCaughtError } from '../studio/error-reporting.ts';
import React from 'react';
import type { ReactNode } from 'react';
import { BASE_NOSLASH } from './routing.ts';
import { exportLocalErrorReport } from '../studio/perf-utils.ts';
import { logEvent, redactSensitiveText } from '../studio/diagnostics.ts';

interface ErrorBoundaryProps {
  children?: ReactNode;
  /** Optional pane/view label shown in recovery UI & logs. */
  label?: string;
  /** Optional custom reset callback invoked alongside clearing error state. */
  onReset?: () => void;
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
    const scope = this.props.label ? `ErrorBoundary:${this.props.label}` : 'ErrorBoundary';
    logEvent('FATAL', scope, err?.message || String(err));
    try {
      console.error(`[schemarick:${scope}]`, err);
    } catch (caught) { reportCaughtError('app-ErrorBoundary', caught); /* ignore console failures */ }
  }
  override render(): ReactNode {
    if (this.state.err) {
      const heading = this.props.label ? `${this.props.label} encountered an error` : 'Something went wrong';
      const safeMsg = redactSensitiveText(String((this.state.err && this.state.err.message) || this.state.err));
      return (
        <div className="view" role="alert">
          <h2>{heading}</h2>
          <p className="muted">{safeMsg}</p>
          <button className="btn btn-primary" onClick={() => {
            this.props.onReset?.();
            this.setState({ err: null });
          }}>Recover pane</button>{' '}
          <button className="btn" onClick={() => {
            try {
              const report = redactSensitiveText(
                exportLocalErrorReport(this.state.err, { route: location.pathname + location.hash, ua: navigator.userAgent })
              );
              const blob = new Blob([report], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'schemarick-error-report.json';
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            } catch (caught) { reportCaughtError('app-ErrorBoundary', caught); /* ignore */ }
          }}>Download error report</button>{' '}
          <a className="btn" href={BASE_NOSLASH + '/explore'}>Back to catalog</a>
        </div>
      );
    }
    return this.props.children;
  }
}
