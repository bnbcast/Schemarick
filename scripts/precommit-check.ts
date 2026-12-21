/* Pre-commit guard: .editorconfig formatting rules + secret scanning.
 *
 * Usage:
 *   node --experimental-strip-types scripts/precommit-check.ts            # staged files
 *   node --experimental-strip-types scripts/precommit-check.ts a.ts b.md  # explicit files
 *   node --experimental-strip-types scripts/precommit-check.ts --self-test
 *
 * Exit code 0 = clean, 1 = problems found (commit should be blocked).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export interface Problem {
  file: string;
  line?: number;
  rule: string;
  message: string;
}

const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|css|html|yml|yaml|toml|rs|txt|sh|xml|svg)$/i;
const SKIP = [
  /^dist\//,
  /^node_modules\//,
  /package-lock\.json$/,
  /^public\/assets\//,
  /\.(png|jpe?g|gif|webp|ico|pdf|wasm|woff2?|ttf|zip|gz|mp4|webm)$/i
];

const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, label: 'private key block' },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: 'AWS access key id' },
  { re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, label: 'GitHub token' },
  { re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/, label: 'GitHub fine-grained token' },
  { re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, label: 'Slack token' },
  { re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/, label: 'API secret key' }
];

/** Check one text file's content against the repo .editorconfig rules and secret patterns. */
export function checkText(file: string, content: string): Problem[] {
  const problems: Problem[] = [];
  const isMarkdown = /\.md$/i.test(file);
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (!isMarkdown && /[ \t]+$/.test(line)) {
      problems.push({ file, line: i + 1, rule: 'trim_trailing_whitespace', message: 'trailing whitespace' });
    }
    if (/^\t+/.test(line) && !isMarkdown) {
      problems.push({ file, line: i + 1, rule: 'indent_style', message: 'tab indentation (editorconfig requires spaces)' });
    }
  }
  if (content.includes('\r')) {
    problems.push({ file, rule: 'end_of_line', message: 'CR/CRLF line endings (editorconfig requires LF)' });
  }
  if (content.length > 0 && !content.endsWith('\n')) {
    problems.push({ file, rule: 'insert_final_newline', message: 'missing final newline' });
  }
  for (const { re, label } of SECRET_PATTERNS) {
    const m = re.exec(content);
    if (m) {
      const line = content.slice(0, m.index).split('\n').length;
      problems.push({ file, line, rule: 'secret-scan', message: `possible ${label}` });
    }
  }
  return problems;
}

function shouldSkip(file: string): boolean {
  return !TEXT_EXT.test(file) || SKIP.some((re) => re.test(file));
}

function isUtf8(buf: Buffer): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
}

function selfTest(): number {
  const cases: Array<{ name: string; file: string; content: string; expect: string[] }> = [
    { name: 'clean', file: 'a.ts', content: 'const x = 1;\n', expect: [] },
    { name: 'trailing ws', file: 'a.ts', content: 'const x = 1;   \n', expect: ['trim_trailing_whitespace'] },
    { name: 'md trailing ws allowed', file: 'a.md', content: 'text   \n', expect: [] },
    { name: 'no final newline', file: 'a.ts', content: 'const x = 1;', expect: ['insert_final_newline'] },
    { name: 'crlf', file: 'a.ts', content: 'a\r\nb\r\n', expect: ['end_of_line'] },
    { name: 'tab indent', file: 'a.ts', content: '\tconst x = 1;\n', expect: ['indent_style'] },
    { name: 'private key', file: 'a.ts', content: '-----BEGIN ' + 'RSA PRIVATE KEY-----\n', expect: ['secret-scan'] },
    { name: 'aws key', file: 'a.ts', content: 'const k = "AKIA' + 'IOSFODNN4EXAMPLE";\n', expect: ['secret-scan'] },
    { name: 'github token', file: 'a.ts', content: 'const t = "ghp_' + 'a'.repeat(36) + '";\n', expect: ['secret-scan'] }
  ];
  let failed = 0;
  for (const c of cases) {
    const got = [...new Set(checkText(c.file, c.content).map((p) => p.rule))].sort();
    const want = [...new Set(c.expect)].sort();
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) { failed++; console.error(`FAIL ${c.name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); }
  }
  if (failed) { console.error(`SELF-TEST FAILED (${failed})`); return 1; }
  console.log(`SELF-TEST OK (${cases.length} cases)`);
  return 0;
}

function main(): number {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) return selfTest();

  const entries: Array<{ path: string; buf: Buffer }> = [];
  if (args.length) {
    for (const p of args) entries.push({ path: p, buf: readFileSync(p) });
  } else {
    const staged = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACM', '-z'], { encoding: 'utf8' })
      .split('\0')
      .filter(Boolean);
    for (const p of staged) {
      try {
        entries.push({ path: p, buf: execFileSync('git', ['show', ':' + p]) });
      } catch {
        /* deleted between staging and check */
      }
    }
  }

  const problems: Problem[] = [];
  for (const { path, buf } of entries) {
    if (shouldSkip(path)) continue;
    if (!isUtf8(buf)) problems.push({ file: path, rule: 'charset', message: 'not valid UTF-8' });
    else problems.push(...checkText(path, buf.toString('utf8')));
  }

  if (!problems.length) {
    console.log(`PRECOMMIT OK (${entries.length} file(s) checked)`);
    return 0;
  }
  for (const p of problems) console.error(`${p.file}${p.line ? ':' + p.line : ''}  [${p.rule}] ${p.message}`);
  console.error(`PRECOMMIT FAILED (${problems.length} problem(s))`);
  return 1;
}

process.exit(main());
