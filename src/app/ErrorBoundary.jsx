/* Route-level React error boundary for Schemarick views. */
import React from 'react';
import { BASE_NOSLASH } from './routing.ts';

export default class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.error('[schemarick]', err); } catch (e) {} }
  render() {
    if (this.state.err) return (
      <div className="view"><h2>Something went wrong</h2>
        <p className="muted">{String((this.state.err && this.state.err.message) || this.state.err)}</p>
        <button className="btn btn-primary" onClick={() => this.setState({ err: null })}>Try again</button>{' '}
        <a className="btn" href={BASE_NOSLASH + '/explore'}>Back to catalog</a>
      </div>);
    return this.props.children;
  }
}
