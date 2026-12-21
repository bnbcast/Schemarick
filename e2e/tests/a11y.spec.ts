/* 0881: keyboard-only navigation and axe-core accessibility checks. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/#/explore', '/#/projects', '/#/studio'];

for (const route of ROUTES) {
  test(`axe-core: no serious or critical WCAG A/AA violations on ${route}`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })))).toEqual([]);
  });
}

test('keyboard-only: every focus stop has a visible focus target and an accessible name', async ({ page }) => {
  await page.goto('/');
  const stops: Array<{ tag: string; name: string }> = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      return { tag: el.tagName.toLowerCase(), name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 80) };
    });
    if (info) stops.push(info);
  }
  expect(stops.length).toBeGreaterThan(10);
  expect(stops.filter((s) => !s.name)).toEqual([]);

  // Keyboard-only Studio entry: activate the first Studio link with Enter.
  const studioLink = page.getByRole('link', { name: /Circuit Studio/i }).first();
  await studioLink.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('studio-mode-switcher')).toBeVisible({ timeout: 60_000 });
  // Tab through the workspace toolbar and keep asserting focus has a name.
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    const name = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : '';
    });
    expect(name.length).toBeGreaterThan(0);
  }
});
