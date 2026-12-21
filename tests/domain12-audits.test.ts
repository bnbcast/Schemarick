/* Domain 12: repository-level security audits.
 * Covers the banned-API scan (0566), datasheet-verifier command-injection audit
 * (0584), third-party asset audit (0580/0581), and air-gapped operation (0598). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './domain18-helpers.ts';
import { findExternalSubresources } from '../scripts/audit-external-assets.ts';
import { buildZip } from '../src/studio/zip.ts';
import { decodeShareCode, encodeShareCode } from '../src/studio/share.ts';
import { sanitizeSvgArtwork } from '../src/studio/svg-art.ts';
import Sketch from '../src/sketch.ts';

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) out.push(full);
  }
  return out;
}

test('0566: src/ contains no eval, new Function, or string-bodied timers', () => {
  const rules: Array<{ id: string; re: RegExp }> = [
    { id: 'eval', re: /(?<![\w.$])eval\s*\(/ },
    { id: 'new-function', re: /\bnew\s+Function\s*\(/ },
    { id: 'timer-string', re: /\b(?:setTimeout|setInterval)\s*\(\s*['"`]/ }
  ];
  const offenders: string[] = [];
  for (const file of sourceFiles(join(REPO_ROOT, 'src'))) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    let inBlockComment = false;
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      const startsBlock = trimmed.startsWith('/*');
      const endsBlock = trimmed.includes('*/');
      const isComment = inBlockComment || trimmed.startsWith('//') || startsBlock || trimmed.startsWith('*');
      if (startsBlock && !endsBlock) inBlockComment = true;
      else if (inBlockComment && endsBlock) inBlockComment = false;
      if (isComment) return;
      for (const rule of rules) {
        if (rule.re.test(line)) offenders.push(`${file.replace(REPO_ROOT, '').replace(/\\/g, '/')}:${index + 1} [${rule.id}] ${trimmed.slice(0, 100)}`);
      }
    });
  }
  assert.deepEqual(offenders, []);
});

test('0584: datasheet verifier has no shell execution and its workflow interpolates no untrusted context', () => {
  const verifier = readFileSync(join(REPO_ROOT, 'scripts', 'verify-datasheets.ts'), 'utf8');
  assert.equal(/child_process/.test(verifier), false, 'verifier must not import child_process');
  assert.equal(/\b(?:exec|execSync|execFile|execFileSync|spawn|spawnSync|fork)\s*\(/.test(verifier), false, 'verifier must not spawn processes');
  assert.equal(/shell\s*:\s*true/.test(verifier), false);
  // Paths are only written after being supplied as literal CLI arguments (datasheet-audit.json / .md in the workflow).
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'verify-datasheets.yml'), 'utf8');
  assert.equal(/\$\{\{\s*(?:github\.event|github\.head_ref|github\.ref_name|inputs\.)/.test(workflow), false, 'workflow must not interpolate untrusted context');
  assert.equal(/shell\s*:\s*true/.test(workflow), false);
});

test('0580/0581: shipped HTML loads no third-party scripts, styles, or fonts', () => {
  const html = readFileSync(join(REPO_ROOT, 'index.html'), 'utf8');
  const findings = findExternalSubresources({ 'index.html': html }, { appOrigin: 'https://bnbcast.github.io' });
  assert.deepEqual(findings.filter((f) => f.severity === 'error'), []);
  assert.deepEqual(findings.filter((f) => f.kind === 'font' || f.kind === 'script' || f.kind === 'style'), []);
  // The only remaining third-party hints preconnect to Wikimedia for catalog photos (not fonts/scripts).
  for (const finding of findings) {
    assert.match(finding.origin, /^https:\/\/(?:commons|upload)\.wikimedia\.org$/, finding.url);
  }
});

test('0598: core Studio flows run with every external network call blocked', async () => {
  const originalFetch = globalThis.fetch;
  let externalAttempts = 0;
  globalThis.fetch = (async (input: unknown) => {
    const url = String(typeof input === 'string' ? input : (input as { url?: string })?.url ?? input);
    if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/|$)/.test(url)) return originalFetch(input as RequestInfo);
    externalAttempts++;
    throw new TypeError('air-gapped: external network blocked: ' + url);
  }) as typeof fetch;
  try {
    const code = await encodeShareCode({ v: 1, title: 'air gap', parts: [{ slug: 'resistor-10k' }] });
    assert.deepEqual(await decodeShareCode(code), { v: 1, title: 'air gap', parts: [{ slug: 'resistor-10k' }] });

    const zipped = buildZip([{ name: '../escape/main.ino', content: 'void setup(){}' }, { name: 'gerber/top.gtl', content: 'G04*' }]);
    assert.ok(zipped.byteLength > 0);

    const svg = sanitizeSvgArtwork('<svg viewBox="0 0 2 2"><script>alert(1)</script><rect width="2" height="2"/></svg>');
    assert.equal(/script/i.test(svg), false);

    const ast = Sketch.parse('void setup() { pinMode(13, OUTPUT); }\nvoid loop() { digitalWrite(13, HIGH); delay(500); }');
    assert.ok(ast);
    assert.ok(Array.isArray(Sketch.lint('void setup() {}\nvoid loop() { delay(10); }')));

    const html = readFileSync(join(REPO_ROOT, 'index.html'), 'utf8');
    const findings = findExternalSubresources({ 'index.html': html }, { appOrigin: 'https://bnbcast.github.io' });
    assert.equal(findings.some((f) => f.severity === 'error'), false);
    assert.equal(externalAttempts, 0, 'core flows must not attempt external network calls');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
