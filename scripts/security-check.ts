/* Static security sink check for Schemarick src/ (zero dependencies).
 * Exits non-zero if unsafe dynamic code execution, raw innerHTML assignment,
 * document.write, or likely hardcoded API secrets are found.
 *
 * innerHTML writes are reported as tracked warnings by default (matching CI's
 * historical --warn-inner-html invocation); pass --strict-inner-html to make
 * them blocking once the legacy renderer is migrated.
 */
import fs from 'node:fs';
import path from 'node:path';

interface Finding {
  file: string;
  line: number;
  rule: string;
  snippet: string;
}

const RULES: Array<{ id: string; re: RegExp; skipComments?: boolean }> = [
  { id: 'no-eval', re: /(?<![\w.$])eval\s*\(/, skipComments: true },
  { id: 'no-new-function', re: /\bnew\s+Function\s*\(/, skipComments: true },
  { id: 'no-document-write', re: /\bdocument\.write\s*\(/, skipComments: true },
  { id: 'no-inner-html-write', re: /\.innerHTML\s*=/, skipComments: true },
  { id: 'no-outer-html-write', re: /\.outerHTML\s*=/, skipComments: true },
  { id: 'no-hardcoded-secret', re: /(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{24,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abprs]-[A-Za-z0-9-]{10,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/ }
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const root = path.resolve(process.cwd(), 'src');
const files = walk(root);
const warnInnerHtml = !process.argv.includes('--strict-inner-html');
const findings: Finding[] = [];
const warnings: Finding[] = [];

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    const startsBlock = trimmed.startsWith('/*');
    const endsBlock = trimmed.includes('*/');
    const isComment = inBlockComment || trimmed.startsWith('//') || startsBlock || trimmed.startsWith('*');
    if (startsBlock && !endsBlock) inBlockComment = true;
    else if (inBlockComment && endsBlock) inBlockComment = false;
    for (const rule of RULES) {
      if (rule.skipComments && isComment) continue;
      if (rule.re.test(line)) {
        const hit = {
          file: path.relative(process.cwd(), file).replace(/\\/g, '/'),
          line: i + 1,
          rule: rule.id,
          snippet: trimmed.slice(0, 120)
        };
        if (warnInnerHtml && rule.id === 'no-inner-html-write') warnings.push(hit);
        else findings.push(hit);
      }
    }
  }
}

if (warnings.length > 0) {
  console.warn(`SECURITY CHECK WARN: ${warnings.length} tracked innerHTML write(s)`);
}
if (findings.length > 0) {
  console.error(`SECURITY CHECK FAILED: ${findings.length} finding(s)`);
  for (const f of findings) {
    console.error(`  [${f.rule}] ${f.file}:${f.line} — ${f.snippet}`);
  }
  process.exit(1);
}
console.log(`SECURITY CHECK OK (${files.length} files scanned, 0 blocking findings, ${warnings.length} tracked innerHTML warnings)`);
