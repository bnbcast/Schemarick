import { reportCaughtError } from '../studio/error-reporting.ts';
/* SPA path/query routing helpers for Schemarick (TypeScript). */
export const BASE_URL: string = import.meta.env.BASE_URL || '/';
export const BASE_NOSLASH: string = BASE_URL.replace(/\/$/, '');

interface ParsedRoute {
  parts: string[];
  params: Record<string, string>;
}

export function go(h?: string): void {
  let p = String(h || '/');
  if (p.startsWith('#')) p = p.slice(1);
  if (!p.startsWith('/')) p = '/' + p;
  try {
    history.pushState(null, '', BASE_NOSLASH + p);
  } catch {
    location.hash = p;
    return;
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export const reducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function parseLocation(): ParsedRoute {
  // Legacy hash bridge (CI §5): #/c/x?y → /c/x?y via replaceState before parsing.
  try {
    if (location.hash && location.hash.startsWith('#/')) {
      history.replaceState(null, '', BASE_NOSLASH + location.hash.slice(1));
    }
  } catch (caught) { reportCaughtError('app-routing', caught); /* ignore restricted history contexts */ }
  let p = location.pathname || '/';
  if (BASE_NOSLASH && (p === BASE_NOSLASH || p.startsWith(BASE_NOSLASH + '/'))) {
    p = p.slice(BASE_NOSLASH.length) || '/';
  }
  const params: Record<string, string> = {};
  (location.search || '').slice(1).split('&').forEach((kv) => {
    if (!kv) return;
    const eq = kv.indexOf('=');
    params[safeDecode(eq < 0 ? kv : kv.slice(0, eq))] = safeDecode(eq < 0 ? '' : kv.slice(eq + 1));
  });
  return { parts: p.split('/').filter(Boolean).map(safeDecode), params };
}

export const parseHash = parseLocation;
