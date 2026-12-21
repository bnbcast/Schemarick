/* 0857: visual regression screenshots for the Breadboard, Schematic, PCB,
 * 3D viewer and key modals. Baselines are committed under tests/__screenshots__;
 * regenerate them on a consistent runner with `npm run update:snapshots`.
 * Dynamic overlays (toasts, perf HUDs, route halo) are masked so only the
 * deterministic surface is compared. */
import { expect, test, type Page } from '@playwright/test';
import { openWorkspace, switchWorkspaceMode } from './helpers.ts';

function dynamicMasks(page: Page): ReturnType<Page['locator']>[] {
  return [
    page.getByTestId('toast-stack'),
    page.getByTestId('pcb-perf-overlay'),
    page.getByTestId('perf-overlay'),
    page.getByTestId('route-halo'),
    page.getByTestId('route-hud'),
    page.locator('[aria-live="polite"]')
  ];
}

test.describe('visual regression', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'screenshot baselines are generated on Chromium only');

  test('Breadboard workspace', async ({ page }) => {
    await openWorkspace(page);
    await switchWorkspaceMode(page, 'Board');
    await expect(page).toHaveScreenshot('workspace-breadboard.png', { mask: dynamicMasks(page), maxDiffPixelRatio: 0.02 });
  });

  test('Schematic workspace', async ({ page }) => {
    await openWorkspace(page);
    await switchWorkspaceMode(page, 'Schematic');
    await expect(page.getByTestId('schematic-cad-canvas')).toBeVisible();
    await expect(page.getByTestId('schematic-cad-canvas')).toHaveScreenshot('workspace-schematic.png', { maxDiffPixelRatio: 0.02 });
  });

  test('PCB workspace', async ({ page }) => {
    await openWorkspace(page);
    await switchWorkspaceMode(page, 'PCB');
    await expect(page.getByTestId('pcb-infinite-canvas')).toBeVisible();
    await expect(page.getByTestId('pcb-infinite-canvas')).toHaveScreenshot('workspace-pcb.png', { mask: dynamicMasks(page), maxDiffPixelRatio: 0.02 });
  });

  test('3D viewer', async ({ page }) => {
    await openWorkspace(page);
    await switchWorkspaceMode(page, 'PCB');
    await page.getByRole('button', { name: '3D View' }).click();
    await expect(page.getByTestId('pcb-3d-view')).toBeVisible();
    await expect(page.getByTestId('pcb-3d-view')).toHaveScreenshot('viewer-3d.png', { mask: dynamicMasks(page), maxDiffPixelRatio: 0.03 });
  });

  test('key modals: keyboard shortcuts and design manager', async ({ page }) => {
    await openWorkspace(page);
    await switchWorkspaceMode(page, 'PCB');
    await page.getByRole('button', { name: 'Keyboard Shortcuts', exact: true }).click();
    const shortcuts = page.getByRole('dialog', { name: 'Keyboard Shortcuts' });
    await expect(shortcuts).toBeVisible();
    await expect(shortcuts).toHaveScreenshot('modal-shortcuts.png', { maxDiffPixelRatio: 0.02 });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Design Manager' }).first().click();
    const manager = page.getByTestId('pcb-left-drawer');
    await expect(manager).toBeVisible();
    await expect(manager).toHaveScreenshot('modal-design-manager.png', { maxDiffPixelRatio: 0.02 });
  });
});
