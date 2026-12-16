import { test, expect } from '@playwright/test';

test('NGワード：対面の再選択と複数人からの復帰で残り時間を保つ', async ({ page }) => {
  await page.goto('./?asobi_test=1#game/ng-word');
  for (let i = 0; i < 2; i++) {
    await page.locator('#ng-reveal').click();
    await page.locator('#ng-hide').click();
  }
  const clock = page.locator('#duel-ng-timer');
  const toggle = page.locator('#btn-duel-timer-toggle');
  const duel = page.locator('[data-ngmode="duel"]');
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));

  await toggle.click();
  await page.clock.runFor(19000);
  await toggle.click();
  await expect(clock).toHaveText('2:41');
  await duel.click();
  await expect(clock).toHaveText('2:41');

  await page.locator('[data-ngmode="gacha"]').click();
  await expect(clock).toHaveCount(0);
  await duel.click();
  await expect(page.locator('.ng-p-word, .ng-slip')).toHaveCount(0);
  await expect(toggle).toHaveText('スタート');
  await page.clock.runFor(2000);
  await expect(clock).toHaveText('2:41');
  await toggle.click();
  await page.clock.runFor(1000);
  await expect(clock).toHaveText('2:40');
  await page.locator('#btn-duel-timer-reset').click();
  await expect(clock).toHaveText('3:00');
});
