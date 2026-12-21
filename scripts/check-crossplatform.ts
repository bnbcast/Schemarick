/* Cross-platform npm script guard (hardening 0932).
   npm runs scripts through cmd.exe on Windows and sh on macOS/Linux, so the
   scripts must avoid POSIX-only commands, env prefixes, /dev/null and $()
   substitution. Run: node --experimental-strip-types scripts/check-crossplatform.ts */
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

const RULES: Array<{ re: RegExp; why: string }> = [
  { re: /(^|[\s&|;(])(cp|rm|mv|mkdir -p|chmod|chown|ln|touch|cat|sed|awk|grep|find|xargs|which|export|source)\s/, why: 'POSIX-only command' },
  { re: /\b[A-Z_][A-Z0-9_]*=\S+\s+\S/, why: 'env-var prefix (not supported by cmd.exe)' },
  { re: /\$\(/, why: '$() command substitution' },
  { re: /`[^`]+`/, why: 'backtick command substitution' },
  { re: /\/dev\/null/, why: '/dev/null (use 2>nul on Windows or redirect in Node)' },
  { re: /\s2>&1\s*$/, why: 'shell redirection' },
  { re: /'[^']*'/, why: "single-quoted argument (cmd.exe keeps the quotes)" }
];

let failures = 0;
for (const [name, cmd] of Object.entries(pkg.scripts || {})) {
  for (const rule of RULES) {
    const m = String(cmd).match(rule.re);
    if (m) {
      console.log(`FAIL script "${name}": ${rule.why} → ${m[0]}`);
      failures++;
      break;
    }
  }
}
if (failures) {
  console.error(`CROSSPLATFORM FAIL (${failures} script(s))`);
  process.exit(1);
}
console.log(`CROSSPLATFORM PASS (${Object.keys(pkg.scripts || {}).length} npm scripts are shell-agnostic)`);
