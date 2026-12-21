/* External CLI validation of generated fabrication outputs (0894).
 *
 * Generates Gerber layers, a paste stencil and an Excellon drill file, then
 * renders them with every third-party CLI available (gerbv for Gerber/drill;
 * kicad-cli is detected but only validates KiCad-format artifacts, which this
 * harness does not generate). Without any tool it prints SKIP and exits 0 so
 * local runs stay green; `--require=gerbv` makes the skip a failure in CI.
 *
 *   node --experimental-strip-types scripts/check-export-validators.ts [--require=gerbv]
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GerberLayerBuilder, buildPasteStencil } from '../src/studio/export-gerber.ts';

export interface ValidationResult {
  tool: string;
  artifact: string;
  ok: boolean;
  detail: string;
}

/** Deterministic fabrication artifacts used for external validation. */
export function buildValidationArtifacts(): Map<string, string> {
  const artifacts = new Map<string, string>();
  const copper = new GerberLayerBuilder({ title: 'Validator Copper', fileFunction: 'Copper,L1,Top' });
  copper.region([{ xMm: 0, yMm: 0 }, { xMm: 20, yMm: 0 }, { xMm: 20, yMm: 20 }, { xMm: 0, yMm: 20 }]);
  copper.flash({ xMm: 5, yMm: 5 }, { kind: 'circle', diameterMm: 1 });
  copper.drawLine({ xMm: 5, yMm: 5 }, { xMm: 15, yMm: 5 }, { kind: 'circle', diameterMm: 0.25 });
  artifacts.set('validator-F_Cu.gbr', copper.finish());

  const outline = new GerberLayerBuilder({ title: 'Validator Outline', fileFunction: 'Profile,NP' });
  outline.region([{ xMm: 0, yMm: 0 }, { xMm: 20, yMm: 0 }, { xMm: 20, yMm: 20 }, { xMm: 0, yMm: 20 }]);
  artifacts.set('validator-Edge_Cuts.gko', outline.finish());

  artifacts.set('validator-F_Paste.gtp', buildPasteStencil({
    side: 'top',
    pads: [{ shape: { kind: 'circle', diameterMm: 0.5 }, at: { xMm: 10, yMm: 10 } }],
    boardWidthMm: 20,
    boardHeightMm: 20
  }));

  artifacts.set('validator-PTH.drl', [
    'M48', 'METRIC,TZ', 'T1C0.800', '%', 'G90', 'G05', 'T1', 'X5.000Y5.000', 'X15.000Y15.000', 'M30', ''
  ].join('\n'));
  return artifacts;
}

/** Names of the external CLIs available on this machine. */
export function detectTools(probe: (cmd: string, args: string[]) => boolean): string[] {
  const tools: string[] = [];
  if (probe('gerbv', ['--version'])) tools.push('gerbv');
  if (probe('kicad-cli', ['version'])) tools.push('kicad-cli');
  return tools;
}

/** Fold per-artifact results into a pass/fail summary. */
export function summarizeValidation(results: readonly ValidationResult[]): { ok: boolean; passes: string[]; problems: string[] } {
  const passes: string[] = [];
  const problems: string[] = [];
  for (const result of results) {
    const line = `${result.tool} ${result.artifact}: ${result.detail}`;
    if (result.ok) passes.push(line);
    else problems.push(line);
  }
  return { ok: problems.length === 0, passes, problems };
}

function realProbe(cmd: string, args: string[]): boolean {
  return spawnSync(cmd, args, { stdio: 'ignore', timeout: 20_000 }).status === 0;
}

function main(): void {
  const required = process.argv.slice(2)
    .filter((arg) => arg.startsWith('--require='))
    .map((arg) => arg.slice('--require='.length))
    .flatMap((arg) => arg.split(','))
    .filter(Boolean);
  const artifacts = buildValidationArtifacts();
  const tools = detectTools(realProbe);
  const missingRequired = required.filter((name) => !tools.includes(name));
  if (tools.length === 0) {
    console.log('EXTERNAL VALIDATORS SKIP: neither gerbv nor kicad-cli is on PATH');
    process.exit(required.length ? 1 : 0);
  }
  if (missingRequired.length) {
    console.error(`EXTERNAL VALIDATORS FAIL: required tool(s) missing: ${missingRequired.join(', ')} (found: ${tools.join(', ')})`);
    process.exit(1);
  }

  const dir = mkdtempSync(join(tmpdir(), 'schemarick-validators-'));
  const results: ValidationResult[] = [];
  try {
    for (const [name, content] of artifacts) writeFileSync(join(dir, name), content, 'utf8');
    if (tools.includes('gerbv')) {
      for (const name of artifacts.keys()) {
        const out = join(dir, `${name}.svg`);
        const run = spawnSync('gerbv', ['-x', 'svg', '-o', out, join(dir, name)], { encoding: 'utf8', timeout: 60_000 });
        if (run.status !== 0) {
          results.push({ tool: 'gerbv', artifact: name, ok: false, detail: `exit ${String(run.status)}: ${(run.stderr || run.stdout).trim().slice(0, 300)}` });
          continue;
        }
        const svg = readFileSync(out, 'utf8');
        results.push({ tool: 'gerbv', artifact: name, ok: /<svg\b/i.test(svg) && svg.length > 100, detail: `<svg ${svg.length} bytes>` });
      }
    }
    if (tools.includes('kicad-cli')) {
      const version = spawnSync('kicad-cli', ['version'], { encoding: 'utf8', timeout: 20_000 });
      results.push({
        tool: 'kicad-cli',
        artifact: '(kicad artifacts)',
        ok: true,
        detail: `available (${(version.stdout || version.stderr).trim()}); no generated KiCad-format artifact to validate in this harness`
      });
    }
    const summary = summarizeValidation(results);
    for (const pass of summary.passes) console.log(`PASS ${pass}`);
    for (const problem of summary.problems) console.error(`FAIL ${problem}`);
    if (!summary.ok) {
      console.error(`EXTERNAL VALIDATORS FAIL (${summary.problems.length} problem(s))`);
      process.exit(1);
    }
    console.log(`EXTERNAL VALIDATORS PASS (${tools.join(', ')}; ${artifacts.size} artifacts)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
