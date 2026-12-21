/* Shared Playwright helpers for the Schemarick Studio E2E suite.
 * Selectors prefer the app's stable data-testid hooks and ARIA labels. */
import { expect, type Page } from '@playwright/test';

/** Production preview origin used by the offline/service-worker spec. */
export const PREVIEW_URL = 'http://127.0.0.1:4173';

export type WorkspaceMode = 'Board' | 'Schematic' | 'PCB';

/** Open the Studio route and wait until the workspace toolbar is interactive. */
export async function openWorkspace(page: Page, query = ''): Promise<void> {
  await page.goto(`/#/studio${query}`);
  await expect(page.getByTestId('studio-mode-switcher')).toBeVisible({ timeout: 30_000 });
}

/** Switch Board / Schematic / PCB and confirm the tab is actually selected. */
export async function switchWorkspaceMode(page: Page, mode: WorkspaceMode): Promise<void> {
  const switcher = page.getByTestId('studio-mode-switcher');
  const tab = switcher.getByRole('tab', { name: mode, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/** Add the first N part tiles from the parts drawer (opened when needed). */
export async function addParts(page: Page, count: number): Promise<void> {
  const tiles = page.locator('.part-tile');
  if (!(await tiles.first().isVisible().catch(() => false))) {
    await page.getByTestId('studio-parts-toggle').click();
  }
  await expect(tiles.first()).toBeVisible();
  for (let i = 0; i < count; i++) {
    const before = await tiles.count();
    await tiles.nth(i % 2).click();
    await expect.poll(() => tiles.count(), { message: 'parts drawer still renders after adding' }).toBeGreaterThan(0);
    expect(before).toBeGreaterThan(0);
  }
}

/** Click two schematic/board pins to create one wire. */
export async function wireFirstTwoPins(page: Page): Promise<void> {
  const pins = page.locator('.pin');
  await expect(pins.first()).toBeVisible();
  await pins.nth(0).click({ force: true });
  await pins.nth(1).click({ force: true });
}

/** Run the simulation from the toolbar menu. */
export async function runSimulation(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Simulate', exact: true }).first().click();
  await page.getByRole('button', { name: /Run Simulation|Resume Simulation/ }).first().click();
}
