import { test, expect } from '@playwright/test';

test('Sea Turtle counts distinct hints used even when hidden again', async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto('./?asobi_test=1#game/sea-turtle');
  const hint = page.locator('.btn-phased-hint-toggle').first();
  const title = await page.locator('.puzzle-title').innerText();
  for (let i = 0; i < 2; i++) {
    await hint.click();
    await expect(page.locator('.phased-hint-content').first()).toBeVisible();
    await hint.click();
    await expect(page.locator('.phased-hint-content')).toHaveCount(0);
  }
  await page.locator('#btn-sea-solved').click();
  await expect(page.locator('.result-stage')).toContainText('1個');
  await expect(page.locator('#answer-box')).toBeVisible();
  await page.locator('#btn-sea-next-solved').click();
  await expect(page.locator('#answer-box')).toBeHidden();
  await expect(page.locator('.puzzle-title')).not.toHaveText(title);
  await page.locator('#btn-sea-solved').click();
  await expect(page.locator('.result-stage')).toContainText('0個');
  await page.locator('#btn-prev-q').click();
  await expect(page.locator('.puzzle-title')).toHaveText(title);
  await page.locator('#btn-sea-solved').click();
  await expect(page.locator('.result-stage')).toContainText('0個');
});
