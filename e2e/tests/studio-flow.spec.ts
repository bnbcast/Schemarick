/* 0855: the full Studio journey -
 * open/create a workspace -> place parts -> wire -> simulate ->
 * switch to PCB and route -> run DRC -> export the Gerber ZIP. */
import { expect, test } from '@playwright/test';
import { addParts, openWorkspace, runSimulation, switchWorkspaceMode, wireFirstTwoPins } from './helpers.ts';

test('create project -> place parts -> wire -> simulate -> route PCB -> DRC -> export Gerber ZIP', async ({ page }) => {
  // 1. Create/open the workspace (a fresh Studio route boots an empty project).
  await openWorkspace(page);

  // 2. Place two parts from the parts drawer.
  await addParts(page, 2);
  await expect(page.locator('.part-tile').first()).toBeVisible();

  // 3. Wire two pins together.
  await wireFirstTwoPins(page);

  // 4. Simulate.
  await runSimulation(page);

  // 5. Route on the PCB.
  await switchWorkspaceMode(page, 'PCB');
  const routeTrack = page.getByRole('button', { name: 'Route Track' });
  await routeTrack.click();
  const canvas = page.getByTestId('pcb-infinite-canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error('PCB canvas has no bounding box');
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
  await page.keyboard.press('Escape');

  // 6. DRC.
  await page.getByRole('button', { name: 'DRC', exact: true }).click();
  await expect(page.getByText(/DRC|Design Rule/i).first()).toBeVisible();
  await page.keyboard.press('Escape');

  // 7. Export the Gerber fabrication ZIP.
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Generate Gerber' }).click();
  const exportAnyway = page.getByRole('button', { name: 'Export anyway' });
  if (await exportAnyway.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await exportAnyway.click();
  }
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.zip$/i);
});
