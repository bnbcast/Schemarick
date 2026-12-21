/* Domain 18: Playwright harness wiring for 0855/0856/0857/0869/0881/0888.
 * Browsers are not installed in this checkout, so the specs are verified
 * statically here and executed by .github/workflows/e2e.yml. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './domain18-helpers.ts';

const E2E = join(REPO_ROOT, 'e2e');

function read(rel: string): string {
  return readFileSync(join(E2E, rel), 'utf8');
}

test('0855: the Studio journey spec covers create, place, wire, simulate, route, DRC and Gerber ZIP', () => {
  const spec = read('tests/studio-flow.spec.ts');
  assert.match(spec, /openWorkspace/);
  assert.match(spec, /addParts\(page, 2\)/);
  assert.match(spec, /wireFirstTwoPins/);
  assert.match(spec, /runSimulation/);
  assert.match(spec, /switchWorkspaceMode\(page, 'PCB'\)/);
  assert.match(spec, /name: 'Route Track'/);
  assert.match(spec, /name: 'DRC'/);
  assert.match(spec, /name: 'Generate Gerber'/);
  assert.match(spec, /waitForEvent\('download'\)/);
  assert.match(spec, /suggestedFilename\(\)\)\.toMatch\(\/\\\.zip\$\/i\)/);
});

test('0856: CI runs Chromium, Firefox and WebKit and release branches are included', () => {
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'e2e.yml'), 'utf8');
  assert.match(workflow, /matrix:\s*\n\s*browser: \[chromium, firefox, webkit\]/);
  assert.match(workflow, /branches: \['release\/\*\*', master, main\]/);
  assert.match(workflow, /playwright install --with-deps \$\{\{ matrix\.browser \}\}/);
  assert.match(workflow, /playwright test --project=\$\{\{ matrix\.browser \}\}/);
  const config = read('playwright.config.ts');
  for (const browser of ['Desktop Chrome', 'Desktop Firefox', 'Desktop Safari']) assert.match(config, new RegExp(browser));
});

test('0857: visual regression snapshots cover breadboard, schematic, PCB, 3D viewer and key modals', () => {
  const spec = read('tests/visual.spec.ts');
  for (const snapshot of ['workspace-breadboard.png', 'workspace-schematic.png', 'workspace-pcb.png', 'viewer-3d.png', 'modal-shortcuts.png', 'modal-design-manager.png']) {
    assert.match(spec, new RegExp(snapshot.replace('.', '\\.')), `missing snapshot ${snapshot}`);
  }
  assert.match(spec, /toHaveScreenshot/);
  assert.match(spec, /mask: dynamicMasks\(page\)/);
});

test('0869: offline spec cuts the network after SW install and still boots/edits the Studio', () => {
  const spec = read('tests/offline.spec.ts');
  assert.match(spec, /navigator\.serviceWorker\?\.controller/);
  assert.match(spec, /context\.setOffline\(true\)/);
  assert.match(spec, /context\.setOffline\(false\)/);
  assert.match(spec, /page\.reload/);
  assert.match(spec, /#\/studio/);
  assert.match(spec, /part-tile/);
  const config = read('playwright.config.ts');
  assert.match(config, /npm run build && npm run preview/);
  assert.match(config, /127\.0\.0\.1:4173/);
});

test('0881: accessibility spec runs axe-core on every route plus keyboard-only navigation', () => {
  const spec = read('tests/a11y.spec.ts');
  assert.match(spec, /import AxeBuilder from '@axe-core\/playwright'/);
  assert.match(spec, /withTags\(\['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'\]\)/);
  assert.match(spec, /page\.keyboard\.press\('Tab'\)/);
  assert.match(spec, /page\.keyboard\.press\('Enter'\)/);
  assert.match(spec, /serious/);
  assert.match(spec, /critical/);
  const pkg = JSON.parse(read('package.json')) as { devDependencies: Record<string, string> };
  assert.ok(pkg.devDependencies['@axe-core/playwright']);
});

test('0888: traces, screenshots and video are retained on failure and uploaded by CI', () => {
  const config = read('playwright.config.ts');
  assert.match(config, /trace: 'retain-on-failure'/);
  assert.match(config, /screenshot: 'only-on-failure'/);
  assert.match(config, /video: 'retain-on-failure'/);
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'e2e.yml'), 'utf8');
  assert.match(workflow, /if: failure\(\)/);
  assert.match(workflow, /e2e\/test-results\//);
  assert.match(workflow, /e2e\/playwright-report\//);
  assert.match(workflow, /retention-days: 14/);
  assert.ok(existsSync(join(E2E, 'package-lock.json')), 'E2E dependencies are lockfile-pinned');
});
