#!/usr/bin/env node
/* Vite allowedHosts policy check (hardening 0594).
 *
 * The Vite dev/preview server trusts the Host header unless allowedHosts is
 * restricted; `allowedHosts: true` re-enables DNS-rebinding attacks. This
 * script audits vite.config.mjs text without importing it.
 *
 * Usage: node --experimental-strip-types scripts/check-host-allowlist.ts [--config vite.config.mjs] [--json]
 */
import { existsSync, readFileSync } from 'node:fs';

export interface HostPolicyFinding {
  severity: 'error' | 'warn';
  id: string;
  message: string;
}

export interface HostPolicyResult {
  ok: boolean;
  findings: HostPolicyFinding[];
}

const LOCAL_HOST_RE = /^(?:localhost|127\.0\.0\.1|\[::1\]|::1)$/i;

/** Audit the text of a Vite config for permissive Host-header trust. */
export function evaluateHostAllowlist(configText: string): HostPolicyResult {
  const text = String(configText ?? '');
  const findings: HostPolicyFinding[] = [];
  const matches = [...text.matchAll(/allowedHosts\s*:\s*(\[[^\]]*\]|true|false|[^,\n}]+)/g)];
  if (!matches.length) {
    findings.push({ severity: 'warn', id: 'allowed-hosts-missing', message: 'No allowedHosts configured; Vite falls back to its defaults.' });
  }
  for (const match of matches) {
    const value = (match[1] ?? '').trim();
    if (/^true$/i.test(value)) {
      findings.push({ severity: 'error', id: 'allowed-hosts-true', message: 'allowedHosts: true disables Host-header validation (DNS rebinding).' });
      continue;
    }
    if (/\*/.test(value)) {
      findings.push({ severity: 'error', id: 'allowed-hosts-wildcard', message: 'allowedHosts contains a wildcard.' });
      continue;
    }
    if (/^\[/.test(value)) {
      const hosts = [...value.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((h): h is string => typeof h === 'string');
      for (const host of hosts) {
        if (!LOCAL_HOST_RE.test(host) && !/\.(?:lan|local|internal|test)$/i.test(host)) {
          findings.push({ severity: 'warn', id: 'allowed-hosts-public', message: `allowedHosts permits non-local host "${host}".` });
        }
      }
    }
  }
  if (/(?:server|preview)\s*:\s*\{[^}]*host\s*:\s*['"]0\.0\.0\.0['"]/s.test(text)) {
    findings.push({ severity: 'warn', id: 'bind-all-interfaces', message: "Dev server binds 0.0.0.0; prefer 127.0.0.1 unless LAN hardware testing is needed." });
  }
  return { ok: findings.every((f) => f.severity !== 'error'), findings };
}

function main(): void {
  const args = process.argv.slice(2);
  const idx = args.indexOf('--config');
  const config = idx >= 0 ? (args[idx + 1] ?? 'vite.config.mjs') : 'vite.config.mjs';
  if (!existsSync(config)) {
    console.error(`[host-policy] config not found: ${config}`);
    process.exit(2);
  }
  const result = evaluateHostAllowlist(readFileSync(config, 'utf8'));
  if (args.includes('--json')) {
    console.log(JSON.stringify({ config, ...result }, null, 2));
  } else {
    console.log(`[host-policy] ${config}`);
    for (const f of result.findings) console.log(`  ${f.severity.toUpperCase()} ${f.id}: ${f.message}`);
    console.log(result.ok ? '[host-policy] PASS' : '[host-policy] FAIL');
  }
  if (!result.ok) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /check-host-allowlist\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();
