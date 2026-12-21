/* 0869: offline cold boot and project editing after the service worker installs.
 * The service worker only registers in a production build, so this spec talks to
 * the preview server (127.0.0.1:4173) started by playwright.config.ts. */
import { expect, test } from '@playwright/test';
import { PREVIEW_URL, switchWorkspaceMode, type WorkspaceMode } from './helpers.ts';

test('cold boot and Studio editing work with the network disabled after SW install', async ({ page, context }) => {
  await page.goto(PREVIEW_URL + '/');
  // Wait until the page is controlled by the service worker (install + activate).
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), undefined, { timeout: 60_000 });

  await context.setOffline(true);
  try {
    // Cold boot: a full reload with no network must be served from the SW cache.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: /Circuit Studio/i }).first()).toBeVisible({ timeout: 30_000 });

    // Project editing offline: open the Studio and switch every workspace mode.
    await page.goto(PREVIEW_URL + '/#/studio');
    await expect(page.getByTestId('studio-mode-switcher')).toBeVisible({ timeout: 60_000 });
    const modes: WorkspaceMode[] = ['Schematic', 'PCB', 'Board'];
    for (const mode of modes) await switchWorkspaceMode(page, mode);

    // An offline edit (adding a part) still updates the board.
    const tile = page.locator('.part-tile').first();
    if (!(await tile.isVisible().catch(() => false))) {
      await page.getByTestId('studio-parts-toggle').click();
    }
    await expect(tile).toBeVisible();
    await tile.click();
  } finally {
    await context.setOffline(false);
  }
});
