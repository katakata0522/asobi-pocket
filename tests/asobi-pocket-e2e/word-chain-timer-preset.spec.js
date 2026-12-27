import { useSingleLink } from './game-navigation';
import { test, expect } from '@playwright/test';

test('しりとりの制限時間だけ変えても、記録と入力途中の言葉は残る', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto('./?asobi_test=1#game/word-chain-limit');
  await useSingleLink(page);
  await page.clock.install();
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(now + 60000));
  await page.locator('#chain-word-details summary').click();
  const field = page.locator('#chain-word');
  const history = page.locator('#chain-word-list');
  const timer = page.locator('#word-chain-timer');
  await field.fill('りす');
  await field.press('Enter');
  await field.fill('すいか');

  const preset = seconds => page.locator('[data-timer-sec="' + seconds + '"]');
  await preset(3).click();
  await expect(preset(3)).toHaveClass(/\bactive\b/);
  await expect(timer).toHaveText('3秒');
  await expect(page.locator('#btn-timer-toggle')).toHaveClass(/\bmt-2\b/);
  await expect(field).toHaveValue('すいか');
  await expect(history).toHaveText('りす');

  await page.locator('#btn-timer-toggle').click();
  await page.clock.runFor(2000);
  await expect(timer).toHaveText('1秒');
  await preset(10).click();
  await expect(preset(10)).toHaveClass(/\bactive\b/);
  await expect(preset(3)).not.toHaveClass(/\bactive\b/);
  await expect(timer).toHaveText('10秒');
  await expect(page.locator('#btn-timer-toggle')).toHaveClass(/\bmt-2\b/);
  await expect(page.locator('#btn-timer-stop')).toBeVisible();
  await page.clock.runFor(1000); // The original timer would have expired here.
  await expect(timer).toHaveText('9秒');
  await expect(page.locator('#word-chain-result')).toHaveCount(0);
  await expect(field).toHaveValue('すいか');

  await field.press('Enter');
  await expect(history).toHaveText('りす → すいか');
  await expect(field).toHaveValue('');
  await field.fill('かめ');
  await page.locator('#chain-clear').click();
  await expect(history).toHaveText('');
  await expect(field).toHaveValue('');
});
