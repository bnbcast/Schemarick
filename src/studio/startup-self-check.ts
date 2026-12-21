/* Startup invariant self-check (hardening 0050).
 * Runs once after first paint and reports whether the critical runtime
 * invariants hold: catalog loaded, storage available, WASM core consistent
 * with the JS fallback, and saved projects not newer than the supported schema.
 * Pure and dependency-injected so every branch runs in Node tests. */

export type StartupCheckStatus = 'ok' | 'warn' | 'fail';

export interface StartupCheck {
  id: string;
  label: string;
  status: StartupCheckStatus;
  detail: string;
}

export interface StartupSelfCheckInput {
  catalogSize: number;
  storage: { localStorage: boolean; indexedDb: boolean };
  wasm: { loaded: boolean; faultCount?: number; disabledDueToFaults?: boolean };
  /** Newest saved project's circuit schema version, or null when none is saved. */
  latestProjectSchema: number | null;
  supportedProjectSchema: number;
}

export interface StartupSelfCheckReport {
  status: 'ok' | 'degraded' | 'fail';
  checks: StartupCheck[];
}

export function runStartupSelfCheck(input: StartupSelfCheckInput): StartupSelfCheckReport {
  const checks: StartupCheck[] = [];

  const catalogOk = Number.isFinite(input.catalogSize) && input.catalogSize > 0;
  checks.push({
    id: 'catalog',
    label: 'Component catalog loaded',
    status: catalogOk ? 'ok' : 'fail',
    detail: catalogOk ? `${input.catalogSize} parts` : 'catalog is empty or invalid'
  });

  checks.push({
    id: 'local-storage',
    label: 'localStorage available',
    status: input.storage.localStorage ? 'ok' : 'warn',
    detail: input.storage.localStorage ? 'enabled' : 'unavailable (private mode/policy) - in-memory fallback only'
  });
  checks.push({
    id: 'indexeddb',
    label: 'IndexedDB available',
    status: input.storage.indexedDb ? 'ok' : 'warn',
    detail: input.storage.indexedDb ? 'enabled' : 'unavailable - recovery snapshots disabled'
  });

  if (!input.wasm.loaded) {
    checks.push({
      id: 'wasm',
      label: 'WASM simulation core',
      status: 'warn',
      detail: input.wasm.disabledDueToFaults
        ? `disabled after ${input.wasm.faultCount ?? 0} fault(s) - JS solver fallback active`
        : 'not loaded - JS solver fallback active'
    });
  } else {
    checks.push({ id: 'wasm', label: 'WASM simulation core', status: 'ok', detail: 'loaded' });
  }

  const supported = Number.isFinite(input.supportedProjectSchema) ? input.supportedProjectSchema : 0;
  const latest = input.latestProjectSchema;
  if (latest != null && Number.isFinite(latest) && latest > supported) {
    checks.push({
      id: 'schema',
      label: 'Project schema',
      status: 'fail',
      detail: `saved project schema v${latest} is newer than this app (supports v${supported}) - update Schemarick before opening it`
    });
  } else {
    checks.push({
      id: 'schema',
      label: 'Project schema',
      status: 'ok',
      detail: latest == null ? `no saved projects (supports v${supported})` : `v${latest} supported (max v${supported})`
    });
  }

  const status = checks.some((c) => c.status === 'fail') ? 'fail' : checks.some((c) => c.status === 'warn') ? 'degraded' : 'ok';
  return { status, checks };
}

/** One-line summary for the diagnostics log. */
export function summarizeStartupReport(report: StartupSelfCheckReport): string {
  const bad = report.checks.filter((c) => c.status !== 'ok');
  if (!bad.length) return `startup self-check OK (${report.checks.length} checks)`;
  return `startup self-check ${report.status.toUpperCase()}: ` + bad.map((c) => `${c.id}=${c.status} (${c.detail})`).join('; ');
}
