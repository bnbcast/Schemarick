#!/usr/bin/env node
/* Container/static-server hardening check (hardening 0595).
 *
 * Audits the Dockerfile (non-root runtime user, no remote ADD, no 777 perms)
 * and optional `docker run` commands (read-only rootfs, dropped capabilities,
 * no-new-privileges, pid/memory limits). The Dockerfile itself is owned by the
 * deployment maintainers; this script only verifies it.
 *
 * Usage: node --experimental-strip-types scripts/check-container-hardening.ts
 *          [--dockerfile Dockerfile] [--run "docker run ..."] [--json]
 */
import { existsSync, readFileSync } from 'node:fs';

export interface ContainerAudit {
  ok: boolean;
  errors: string[];
  warnings: string[];
  finalStageUser: string | null;
}

interface Stage {
  from: string;
  lines: string[];
}

/** Audit Dockerfile text for non-root runtime and unsafe image-build patterns. */
export function auditDockerfile(text: string): ContainerAudit {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stages: Stage[] = [];
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (/^FROM\s+/i.test(line)) stages.push({ from: line, lines: [] });
    else if (stages.length) stages[stages.length - 1]?.lines.push(line);
    else errors.push(`Instruction before first FROM: ${line.slice(0, 80)}`);
  }
  if (!stages.length) {
    return { ok: false, errors: ['Dockerfile has no FROM stage.'], warnings, finalStageUser: null };
  }
  const runtime = stages[stages.length - 1];
  if (!runtime) {
    return { ok: false, errors: ['Dockerfile has no runtime stage.'], warnings, finalStageUser: null };
  }
  // 0929: multi-stage keeps build toolchains out of the shipped image; every base
  // image should be pinned by digest for reproducible pulls.
  if (stages.length < 2) warnings.push('Single-stage build: use a multi-stage build so the runtime image excludes build toolchains.');
  for (const stage of stages) {
    const image = stage.from.replace(/^FROM\s+/i, '').trim().split(/\s+/).filter((t) => !t.startsWith('--'))[0] ?? '';
    if (!/@sha256:[0-9a-f]{64}$/i.test(image)) warnings.push(`Base image is not pinned by digest: ${image || '(empty FROM)'}`);
  }
  const users = runtime.lines.filter((l) => /^USER\s+/i.test(l));
  const lastUser = users.length ? (users[users.length - 1] ?? '').replace(/^USER\s+/i, '').trim() : null;
  if (!lastUser) errors.push('Runtime stage has no USER directive (runs as root by default).');
  else if (/^(?:root|0)(?::0)?$/.test(lastUser)) errors.push(`Runtime stage runs as root (USER ${lastUser}).`);
  if (/\bADD\s+https?:\/\//i.test(text)) errors.push('Remote ADD URL is not allowed; fetch during build from a pinned source.');
  if (/chmod\s+(?:-R\s+)?777\b/.test(text)) errors.push('World-writable chmod 777 found.');
  if (!/HEALTHCHECK/i.test(text)) warnings.push('No HEALTHCHECK directive.');
  if (!/--read-only/.test(text)) warnings.push('Container should be run with --read-only --tmpfs /tmp (read-only root filesystem).');
  if (!/no-new-privileges/.test(text)) warnings.push('Run with --security-opt=no-new-privileges.');
  if (/\bUSER\s+root\b/i.test(text)) errors.push('Dockerfile switches to USER root at least once.');
  return { ok: errors.length === 0, errors, warnings, finalStageUser: lastUser };
}

/** Audit a `docker run` invocation for isolation flags. */
export function auditDockerRunCommand(command: string): ContainerAudit {
  const text = String(command ?? '').trim();
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!/^docker\s+(?:container\s+)?run\b/.test(text)) {
    return { ok: false, errors: ['Not a docker run command.'], warnings, finalStageUser: null };
  }
  if (/--privileged\b/.test(text)) errors.push('--privileged must not be used.');
  if (!/--read-only\b/.test(text)) errors.push('Missing --read-only (read-only root filesystem).');
  if (!/--cap-drop[= ]ALL\b/.test(text)) warnings.push('Prefer --cap-drop=ALL.');
  if (!/--security-opt[= ]no-new-privileges\b/.test(text)) warnings.push('Prefer --security-opt=no-new-privileges.');
  if (!/--pids-limit[= ]\d+/.test(text)) warnings.push('Set --pids-limit to bound process creation.');
  if (!/--memory[= ]\d+[mg]\b/i.test(text)) warnings.push('Set --memory to bound memory use.');
  if (/--user[= ](?:root|0)\b/.test(text)) errors.push('--user root overrides the image user.');
  return { ok: errors.length === 0, errors, warnings, finalStageUser: null };
}

function main(): void {
  const args = process.argv.slice(2);
  const dfIdx = args.indexOf('--dockerfile');
  const dockerfile = dfIdx >= 0 ? (args[dfIdx + 1] ?? 'Dockerfile') : 'Dockerfile';
  const runIdx = args.indexOf('--run');
  const report = existsSync(dockerfile)
    ? auditDockerfile(readFileSync(dockerfile, 'utf8'))
    : { ok: false, errors: [`Dockerfile not found: ${dockerfile}`], warnings: [], finalStageUser: null };
  const runReport = runIdx >= 0 ? auditDockerRunCommand(args[runIdx + 1] ?? '') : null;
  const combined = {
    dockerfile: { path: dockerfile, ...report },
    ...(runReport ? { runCommand: runReport } : {})
  };
  if (args.includes('--json')) {
    console.log(JSON.stringify(combined, null, 2));
  } else {
    console.log(`[container] ${dockerfile}: runtime user=${report.finalStageUser ?? '(none)'}`);
    for (const e of report.errors) console.log(`  ERROR ${e}`);
    for (const w of report.warnings) console.log(`  WARN ${w}`);
    if (runReport) {
      for (const e of runReport.errors) console.log(`  RUN ERROR ${e}`);
      for (const w of runReport.warnings) console.log(`  RUN WARN ${w}`);
    }
    console.log(report.ok && (!runReport || runReport.ok) ? '[container] PASS' : '[container] FAIL');
  }
  if (!report.ok || (runReport && !runReport.ok)) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /check-container-hardening\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();
