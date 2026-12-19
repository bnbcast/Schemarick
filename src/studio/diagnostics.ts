/* One-click diagnostic bundle builder (strict TypeScript, zero deps).
   Captures runtime environment, service worker state, and circuit summary for bug reports. */
import type { CircuitInstance, CircuitWire } from '../types/schemarick.d.ts';

export interface DiagnosticBundle {
  timestamp: string;
  userAgent: string;
  online: boolean;
  viewport: { width: number; height: number; dpr: number };
  serviceWorker: string;
  circuit: { parts: number; wires: number; slugs: string[] };
  recentErrors: string[];
}

export function buildDiagnosticBundle(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  recentErrors: string[] = []
): DiagnosticBundle {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const win = typeof window !== 'undefined' ? window : null;
  const swState = nav && 'serviceWorker' in nav
    ? (nav.serviceWorker.controller ? 'active' : 'uncontrolled')
    : 'unsupported';

  return {
    timestamp: new Date().toISOString(),
    userAgent: nav?.userAgent || 'node',
    online: nav ? nav.onLine : true,
    viewport: {
      width: win?.innerWidth || 0,
      height: win?.innerHeight || 0,
      dpr: win?.devicePixelRatio || 1
    },
    serviceWorker: swState,
    circuit: {
      parts: instances.length,
      wires: wires.length,
      slugs: Array.from(new Set(instances.map((i) => i.slug))).sort()
    },
    recentErrors: recentErrors.slice(-20)
  };
}
