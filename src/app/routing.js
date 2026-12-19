/* SPA path/query routing helpers for Schemarick. */
export const BASE_URL = import.meta.env.BASE_URL || '/';
export const BASE_NOSLASH = BASE_URL.replace(/\/$/, '');

export function go(h) {
  let p = String(h || '/');
  if (p.startsWith('#')) p = p.slice(1);
  if (!p.startsWith('/')) p = '/' + p;
  try { history.pushState(null, '', BASE_NOSLASH + p); } catch (e) { location.hash = p; return; }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function safeDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }

export function parseLocation() {
  // Legacy hash bridge (CI §5): #/c/x?y → /c/x?y via replaceState before parsing.
  try {
    if (location.hash && location.hash.startsWith('#/')) {
      history.replaceState(null, '', BASE_NOSLASH + location.hash.slice(1));
    }
  } catch (e) {}
  let p = location.pathname || '/';
  if (BASE_NOSLASH && (p === BASE_NOSLASH || p.startsWith(BASE_NOSLASH + '/'))) p = p.slice(BASE_NOSLASH.length) || '/';
  const params = {};
  (location.search || '').slice(1).split('&').forEach((kv) => {
    if (!kv) return;
    const eq = kv.indexOf('=');
    params[safeDecode(eq < 0 ? kv : kv.slice(0, eq))] = safeDecode(eq < 0 ? '' : kv.slice(eq + 1));
  });
  return { parts: p.split('/').filter(Boolean).map(safeDecode), params };
}

export const parseHash = parseLocation;
