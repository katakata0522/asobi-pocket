import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

for (const [mode, duration] of [['short', 15000], ['normal', 30000], ['long', 60000]]) {
  test('Bomb pass is accepted before but not at the deadline: ' + mode, async ({ page }) => {
    await page.goto('./?asobi_test=1#game/bomb-timer');
    await page.clock.install({ time: new Date('2026-12-23T02:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-23T02:00:01Z'));
    await page.evaluate(() => {
      Math.random = () => 0;
      window.__originalNow = Date.now;
      window.__baseTime = Date.now();
    });
    const button = page.locator('#btn-pass-bomb');
    await page.locator('[data-mode="' + mode + '"]').click();
    await page.locator('#btn-start-bomb').click();
    await page.evaluate(d => { Date.now = () => window.__baseTime + d - 1; }, duration);
    await button.click();
    await expect(page.locator('#rally-count-num')).toHaveText('1');
    await page.evaluate(d => { Date.now = () => window.__baseTime + d; }, duration);
    await button.click();
    await expect(page.locator('#btn-bomb-retry')).toBeVisible();
    await expect(page.locator('.result-stage')).toContainText('1');
    await page.evaluate(() => { Date.now = window.__originalNow; });
    await page.locator('#btn-bomb-retry').click();
    await page.locator('#btn-start-bomb').click();
    await expect(page.locator('#rally-count-num')).toHaveText('0');
    await page.locator('#btn-stop-bomb').click();
    await expect(page.locator('#btn-start-bomb')).toBeVisible();
  });
}
