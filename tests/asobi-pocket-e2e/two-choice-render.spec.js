import { test, expect } from '@playwright/test';

test('Two Choices keeps an active countdown visible when voting', async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto('./?asobi_test=1#game/two-choices');
  const time = new Date('2026-12-23T02:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  const label = page.locator('#choice-countdown-box');
  await page.locator('#btn-choice-countdown').click();
  await page.clock.runFor(800);
  await expect(label).toHaveText('2');
  for (const selector of ['#choice-a','#btn-vote-a-plus','#btn-vote-b-plus','#btn-vote-a-minus','#btn-choice-decide']) {
    await page.locator(selector).click();
    await expect(label).toHaveText('2');
  }
  await page.clock.runFor(800);
  await expect(label).toHaveText('1');
  await page.clock.runFor(800);
  await expect(label).toContainText('指差し');
  await page.locator('#btn-next-choice').click();
  await expect(label).toContainText('一斉に指差し');
  await page.locator('#btn-choice-countdown').click();
  await expect(label).toHaveText('3');
  await page.locator('#btn-next-choice').click();
  await page.clock.runFor(4000);
  await expect(label).toContainText('一斉に指差し');
});
