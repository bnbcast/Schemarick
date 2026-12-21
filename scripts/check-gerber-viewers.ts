/* External Gerber viewer cross-check (hardening 0404/0426).
   Renders the exported Gerber package with every third-party viewer available
   (gerbv, PyGerber, gerbonara), requires at least two of them, and for the
   viewers with a semantic probe verifies that `%LPC*%` thermal-relief and
   cutout geometry resolves to the same physical holes.

   Run: node --experimental-strip-types scripts/check-gerber-viewers.ts
   Optional: GERBER_VIEWER_PYTHON=<python with pygerber/gerbonara installed> */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GerberLayerBuilder, buildPasteStencil } from '../src/studio/export-gerber.ts';

const BOARD_MM = 20;
const EPS_MM = 0.01;

interface ViewerHole {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

interface ViewerAdapter {
  name: string;
  command: string[];
  renderArgs: (file: string, out: string) => string[];
  /** Whether the viewer's SVG declares the drawing extent in millimeters. */
  expectMmExtent: boolean;
  /** Whether the viewer's SVG is required to carry a viewBox. */
  requireViewBox: boolean;
  /** Normalized clear-polarity holes; empty when the viewer has no probe. */
  polarityHoles: (svg: string) => ViewerHole[];
}

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(cmd: string[], timeoutMs = 120_000): RunResult {
  const [bin, ...args] = cmd;
  if (!bin) throw new Error('Cannot run an empty command.');
  const res = spawnSync(bin, args, { encoding: 'utf8', timeout: timeoutMs, windowsHide: true });
  return { status: res.status, stdout: res.stdout ?? '', stderr: (res.stderr ?? '') + (res.error ? `\n${res.error.message}` : '') };
}

/* ----------------------------- fixtures ----------------------------- */

function boardRect(): Array<{ xMm: number; yMm: number }> {
  return [{ xMm: 0, yMm: 0 }, { xMm: BOARD_MM, yMm: 0 }, { xMm: BOARD_MM, yMm: BOARD_MM }, { xMm: 0, yMm: BOARD_MM }];
}

function buildCopperLayer(): string {
  const b = new GerberLayerBuilder({ title: 'Viewer Copper', fileFunction: 'Copper,L1,Top' });
  b.region(boardRect());
  b.setPolarity('clear');
  /* Thermal relief clearance ring around the pad at (5,5). */
  b.flash({ xMm: 5, yMm: 5 }, { kind: 'circle', diameterMm: 2 });
  /* Copper cutout region. */
  b.region([{ xMm: 12, yMm: 4 }, { xMm: 16, yMm: 4 }, { xMm: 16, yMm: 8 }, { xMm: 12, yMm: 8 }]);
  b.setPolarity('dark');
  b.flash({ xMm: 5, yMm: 5 }, { kind: 'circle', diameterMm: 0.5 });
  return b.finish();
}

function buildFixtures(): Map<string, string> {
  const fixtures = new Map<string, string>();
  fixtures.set('viewer-F_Cu.gbr', buildCopperLayer());
  const outline = new GerberLayerBuilder({ title: 'Viewer Edge', fileFunction: 'Profile,NP' });
  outline.region(boardRect());
  fixtures.set('viewer-Edge_Cuts.gko', outline.finish());
  fixtures.set('viewer-F_Paste.gtp', buildPasteStencil({
    side: 'top',
    pads: [{ shape: { kind: 'circle', diameterMm: 0.5 }, at: { xMm: 10, yMm: 10 } }],
    boardWidthMm: BOARD_MM,
    boardHeightMm: BOARD_MM
  }));
  return fixtures;
}

/* ----------------------------- viewer detection ----------------------------- */

function pythonCandidates(): string[] {
  const configured = process.env.GERBER_VIEWER_PYTHON;
  if (configured) return [configured];
  return process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];
}

function findPythonModule(moduleName: string): string | null {
  for (const python of pythonCandidates()) {
    if (run([python, '-m', moduleName, '--help'], 30_000).status === 0) return python;
  }
  return null;
}

function detectViewers(): ViewerAdapter[] {
  const viewers: ViewerAdapter[] = [];
  const pygerber = findPythonModule('pygerber');
  if (pygerber) {
    viewers.push({
      name: 'pygerber',
      command: [pygerber],
      renderArgs: (file, out) => ['-m', 'pygerber', 'render', 'vector', '-o', out, file],
      expectMmExtent: true,
      requireViewBox: true,
      polarityHoles: pygerberPolarityHoles
    });
  }
  const gerbonara = findPythonModule('gerbonara');
  if (gerbonara) {
    viewers.push({
      name: 'gerbonara',
      command: [gerbonara],
      renderArgs: (file, out) => ['-m', 'gerbonara', 'render', '--foreground', '#000000', '--background', '#ffffff', file, out],
      expectMmExtent: true,
      requireViewBox: true,
      polarityHoles: gerbonaraPolarityHoles
    });
  }
  if (run(['gerbv', '--version'], 30_000).status === 0) {
    viewers.push({
      name: 'gerbv',
      command: ['gerbv'],
      renderArgs: (file, out) => ['-x', 'svg', '-o', out, file],
      expectMmExtent: false,
      requireViewBox: false,
      polarityHoles: () => []
    });
  }
  return viewers;
}

/* ----------------------------- polarity probes ----------------------------- */

const NUMBER_RE = /-?\d+(?:\.\d+)?/g;

function numbersIn(text: string): number[] {
  return [...text.matchAll(NUMBER_RE)].map((m) => Number(m[0]));
}

function compareHoles(a: readonly ViewerHole[], b: readonly ViewerHole[]): string[] {
  if (a.length !== b.length) return [`hole count ${a.length} != ${b.length}`];
  const errors: string[] = [];
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = b[i];
    if (!p || !q) continue;
    for (const key of ['xMm', 'yMm', 'widthMm', 'heightMm'] as const) {
      if (Math.abs(p[key] - q[key]) > EPS_MM) errors.push(`hole ${i} ${key}: ${p[key]} != ${q[key]}`);
    }
  }
  return errors;
}

function sortHoles(holes: ViewerHole[]): ViewerHole[] {
  return holes.sort((a, b) => a.xMm - b.xMm || a.yMm - b.yMm);
}

/** gerbonara paints clear geometry with the background colour. */
function gerbonaraPolarityHoles(svg: string): ViewerHole[] {
  const holes: ViewerHole[] = [];
  for (const m of svg.matchAll(/<circle\b[^>]*\bcx="([-\d.]+)"[^>]*\bcy="([-\d.]+)"[^>]*\br="([-\d.]+)"[^>]*\bfill="#ffffff"/g)) {
    const diameter = Number(m[3]) * 2;
    holes.push({ xMm: Number(m[1]), yMm: Number(m[2]), widthMm: diameter, heightMm: diameter });
  }
  for (const m of svg.matchAll(/<path\b[^>]*\bd="([^"]+)"[^>]*\bfill="#ffffff"/g)) {
    const nums = numbersIn(m[1] ?? '');
    const xs = nums.filter((_, i) => i % 2 === 0);
    const ys = nums.filter((_, i) => i % 2 === 1);
    if (xs.length < 3 || ys.length < 3) continue;
    holes.push({ xMm: Math.min(...xs), yMm: Math.min(...ys), widthMm: Math.max(...xs) - Math.min(...xs), heightMm: Math.max(...ys) - Math.min(...ys) });
  }
  return sortHoles(holes);
}

/** PyGerber renders clear geometry as black shapes inside an SVG mask. */
function pygerberPolarityHoles(svg: string): ViewerHole[] {
  const holes: ViewerHole[] = [];
  const extent = /viewBox="[^"]*?\s([-\d.]+)\s+([-\d.]+)"/.exec(svg);
  const heightMm = extent ? Number(extent[2]) : BOARD_MM;
  const radiusByGroup = new Map<string, number>();
  for (const m of svg.matchAll(/<g id="(d\d+)">\s*<circle[^>]*\br="([-\d.]+)"/g)) {
    radiusByGroup.set(m[1] ?? '', Number(m[2]));
  }
  /* Only masked geometry is "clear": the mask knocks it out of the dark artwork. */
  const maskBodies = [...svg.matchAll(/<mask\b[^>]*>([\s\S]*?)<\/mask>/g)].map((m) => m[1] ?? '');
  for (const body of maskBodies) {
    for (const m of body.matchAll(/<use\b[^>]*\bxlink:href="#(d\d+)"[^>]*\bx="([-\d.]+)"[^>]*\by="([-\d.]+)"/g)) {
      const diameter = (radiusByGroup.get(m[1] ?? '') ?? 0) * 2;
      if (diameter <= 0) continue;
      holes.push({ xMm: Number(m[2]), yMm: heightMm - Number(m[3]), widthMm: diameter, heightMm: diameter });
    }
    for (const m of body.matchAll(/<path\b[^>]*\bd="([^"]+)"[^>]*\bfill="black"/g)) {
      const nums = numbersIn(m[1] ?? '');
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        xs.push(nums[i] ?? 0);
        ys.push(heightMm - (nums[i + 1] ?? 0));
      }
      if (xs.length < 3) continue;
      holes.push({ xMm: Math.min(...xs), yMm: Math.min(...ys), widthMm: Math.max(...xs) - Math.min(...xs), heightMm: Math.max(...ys) - Math.min(...ys) });
    }
  }
  return sortHoles(holes);
}

/* ----------------------------- rendering checks ----------------------------- */

function checkRender(viewer: ViewerAdapter, result: RunResult, out: string, fixture: string): { errors: string[]; widthMm: number | null } {
  const errors: string[] = [];
  if (result.status !== 0) {
    return { errors: [`${viewer.name} failed on ${fixture} (exit ${String(result.status)}): ${result.stderr.trim().slice(0, 400)}`], widthMm: null };
  }
  if (!existsSync(out)) return { errors: [`${viewer.name} produced no output for ${fixture}.`], widthMm: null };
  const svg = readFileSync(out, 'utf8');
  if (svg.trim().length < 100) errors.push(`${viewer.name} output for ${fixture} is suspiciously short (${svg.length} bytes).`);
  if (!/<svg\b/i.test(svg)) errors.push(`${viewer.name} output for ${fixture} is not SVG.`);
  if (viewer.requireViewBox && !/\bviewBox="[^"]+"/.test(svg)) errors.push(`${viewer.name} output for ${fixture} has no viewBox.`);
  let widthMm: number | null = null;
  if (viewer.expectMmExtent) {
    const width = /\bwidth="([\d.]+)(?:mm)?"/.exec(svg);
    if (!width) errors.push(`${viewer.name} output for ${fixture} has no width.`);
    else {
      widthMm = Number(width[1]);
      if (!Number.isFinite(widthMm) || widthMm <= 0 || widthMm > BOARD_MM + 1) errors.push(`${viewer.name} output for ${fixture} has an implausible width ${width[1]}.`);
    }
  }
  return { errors, widthMm };
}

/* ----------------------------- main ----------------------------- */

const viewers = detectViewers();
if (viewers.length < 2) {
  console.error(`GERBER VIEWERS FAIL: need at least 2 external viewers, found ${viewers.length} (${viewers.map((v) => v.name).join(', ') || 'none'}).`);
  console.error('Install gerbv, or a Python with `pygerber[svg]` and/or `gerbonara` (optionally set GERBER_VIEWER_PYTHON).');
  process.exit(1);
}

const expectedHoles: ViewerHole[] = [
  { xMm: 5, yMm: 5, widthMm: 2, heightMm: 2 },
  { xMm: 12, yMm: 4, widthMm: 4, heightMm: 4 }
];

const workDir = mkdtempSync(join(tmpdir(), 'schemarick-gerber-viewers-'));
let failures = 0;
try {
  const fixtures = buildFixtures();
  for (const [name, content] of fixtures) writeFileSync(join(workDir, name), content, 'utf8');
  const holesByViewer = new Map<string, ViewerHole[]>();
  const widthsByFixture = new Map<string, Map<string, number>>();
  for (const viewer of viewers) {
    const errors: string[] = [];
    for (const name of fixtures.keys()) {
      const out = join(workDir, `${viewer.name}-${name}.svg`);
      const result = run([...viewer.command, ...viewer.renderArgs(join(workDir, name), out)]);
      const checked = checkRender(viewer, result, out, name);
      errors.push(...checked.errors);
      if (checked.widthMm !== null) {
        const widths = widthsByFixture.get(name) ?? new Map<string, number>();
        widths.set(viewer.name, checked.widthMm);
        widthsByFixture.set(name, widths);
      }
      if (name === 'viewer-F_Cu.gbr' && checked.errors.length === 0) {
        const holes = viewer.polarityHoles(readFileSync(out, 'utf8'));
        if (holes.length > 0) {
          holesByViewer.set(viewer.name, holes);
          errors.push(...compareHoles(holes, expectedHoles).map((e) => `${viewer.name} clear-polarity ${e}`));
        }
      }
    }
    if (errors.length > 0) {
      failures += errors.length;
      for (const error of errors) console.error(`FAIL ${error}`);
    } else {
      const holes = holesByViewer.get(viewer.name);
      console.log(`PASS ${viewer.name}: ${fixtures.size} Gerber layers rendered${holes ? `, ${holes.length} clear-polarity holes matched` : ''}`);
    }
  }
  for (const [fixture, widths] of widthsByFixture) {
    const entries = [...widths.entries()];
    const [, reference] = entries[0] ?? ['', 0];
    for (const [name, width] of entries.slice(1)) {
      if (Math.abs(width - reference) > 0.05) {
        failures++;
        console.error(`FAIL ${fixture} extent mismatch: ${entries[0]?.[0]} ${reference} mm vs ${name} ${width} mm`);
      }
    }
  }
  const probed = [...holesByViewer.entries()];
  for (let i = 1; i < probed.length; i++) {
    const [nameA, holesA] = probed[i - 1] ?? ['', []];
    const [nameB, holesB] = probed[i] ?? ['', []];
    const mismatch = compareHoles(holesA, holesB);
    if (mismatch.length > 0) {
      failures += mismatch.length;
      for (const error of mismatch) console.error(`FAIL ${nameA} vs ${nameB} render mismatch: ${error}`);
    } else {
      console.log(`PASS ${nameA} and ${nameB} render the same clear-polarity geometry.`);
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`GERBER VIEWERS FAIL (${failures} problem(s))`);
  process.exit(1);
}
console.log(`GERBER VIEWERS PASS (${viewers.length} external viewers: ${viewers.map((v) => v.name).join(', ')})`);
