/* 0732/0733: lazy pane boundary with an explicit retry prompt.
 * Heavy Studio panes are code-split with `lazyWithRetry`; if the chunk request
 * fails (offline, stale deploy) the boundary shows a readable message and a
 * Retry button instead of a blank screen. Retrying creates a fresh lazy
 * component so React's permanently cached rejection is bypassed. */
import React, { Component, Suspense, lazy, useMemo, useState } from 'react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { reportCaughtError } from './error-reporting.ts';
import { RetryableImport, describeChunkLoadError } from './lazy-load.ts';

interface ChunkErrorBoundaryProps {
  children?: ReactNode;
  label: string;
  onRetry: () => void;
}

interface ChunkErrorBoundaryState {
  error: unknown;
}

class ChunkErrorBoundary extends Component<ChunkErrorBoundaryProps, ChunkErrorBoundaryState> {
  constructor(props: ChunkErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: unknown): ChunkErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: unknown): void {
    reportCaughtError('lazy-chunk', error, { pane: this.props.label });
  }

  override render(): ReactNode {
    if (this.state.error !== null) {
      const info = describeChunkLoadError(this.state.error);
      return (
        <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start', padding: '14px 16px', margin: 8, borderRadius: 10, border: '1px solid rgba(220,38,38,.35)', background: 'rgba(220,38,38,.08)', color: 'inherit', fontSize: 12.5 }}>
          <strong>{this.props.label} unavailable</strong>
          <span>{info.message}</span>
          <button type="button" onClick={this.props.onRetry} style={{ padding: '5px 12px', borderRadius: 7, border: '1px solid currentColor', background: 'transparent', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}>
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface LazyWithRetryOptions {
  /** Human-readable pane name shown in the retry prompt. */
  label?: string;
  /** Shown while the chunk is downloading. */
  fallback?: ReactNode;
}

/** Component shape accepted by `lazyWithRetry` (plain functions, memo and class components). */
export type LazyPaneComponent<P extends object> = ComponentType<P>;

/** Neutral placeholder used while a code-split pane downloads. */
export function LazyPaneFallback({ label }: { label: string }): ReactElement {
  return (
    <div role="status" aria-live="polite" style={{ display: 'grid', placeItems: 'center', padding: 24, minHeight: 60, opacity: 0.7, fontSize: 12 }}>
      Loading {label}…
    </div>
  );
}

/**
 * Code-split `importer` and wrap it in Suspense plus a retry boundary.
 * The importer is expected to be a module-scope function so the identity is
 * stable across renders.
 */
export function lazyWithRetry<P extends object>(
  importer: () => Promise<{ default: LazyPaneComponent<P> }>,
  options: LazyWithRetryOptions = {}
): LazyPaneComponent<P> {
  function RetryableLazy(props: P): ReactElement {
    const [attempt, setAttempt] = useState(0);
    /* `attempt` is read so a retry rebuilds the import controller; `importer`
     * is documented as module-scope stable, so it is not a reactive dependency. */
    const controller = useMemo(() => {
      void attempt;
      return new RetryableImport(importer);
    }, [attempt]);
    const LazyPane = useMemo(() => lazy(() => controller.load()), [controller]);
    return React.createElement(
      ChunkErrorBoundary,
      { key: attempt, label: options.label ?? 'Panel', onRetry: () => setAttempt((value) => value + 1) },
      React.createElement(Suspense, { fallback: options.fallback ?? null }, React.createElement(LazyPane, props))
    ) as ReactElement;
  }
  return RetryableLazy;
}
