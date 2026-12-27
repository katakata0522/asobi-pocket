import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

for (const action of ['correct', 'fail', 'pass']) {
  test('Katakana input cannot change the game after its deadline: ' + action, async ({ page }) => {
    await page.goto('./?asobi_test=1#game/katakana-ban');
    const time = new Date('2026-12-23T02:00:00Z');
    await page.clock.install({ time });
    await page.clock.pauseAt(new Date(time.getTime() + 1000));
    await page.evaluate(() => { window.__now = Date.now; window.__base = Date.now(); });
    await page.locator('#btn-kata-timer').click();
    await page.locator('#btn-kata-correct').click();
    await expect(page.locator('.score-badge strong')).toHaveText('1');
    await page.evaluate(() => { Date.now = () => window.__base + 59999; });
    await page.locator('#btn-kata-correct').click();
    await expect(page.locator('.score-badge strong')).toHaveText('2');
    await page.evaluate(() => { Date.now = () => window.__base + 60000; });
    await page.locator('#btn-kata-' + action).click();
    await expect(page.locator('#btn-katakana-retry')).toBeVisible();
    await expect(page.locator('.katakana-card')).toContainText('2 問正解');
    await expect(page.locator('.katakana-card')).toContainText('0回');
    await page.evaluate(() => { Date.now = window.__now; });
    await page.locator('#btn-katakana-retry').click();
    await expect(page.locator('.score-badge strong')).toHaveText('0');
  });
}
