import { test, expect } from '@playwright/test';

test('カタカナ禁止のタイムアップ後、再戦はヒントを閉じた状態で始まる', async ({ page }) => {
  await page.goto('./?asobi_test=1#game/katakana-ban');
  const hint = page.locator('#btn-kata-hint');
  await page.locator('#btn-kata-timer').click();
  await page.locator('#btn-kata-correct').click();
  await hint.click();
  await expect(hint).toHaveAttribute('aria-expanded', 'true');
  await page.evaluate(() => { GameTimer.activeTimer.deadline = Date.now(); });
  await expect(page.locator('.katakana-card .result-headline')).toContainText('1 問正解');
  await page.locator('#btn-katakana-retry').click();
  await expect(hint).toHaveCount(0);
  await expect(page.locator('.katakana-subhint')).toHaveCount(0);
  await expect(page.locator('.score-badge')).toContainText('正解数: 0');
  await expect(page.locator('.timer-badge-sm')).toContainText('60秒');
  await page.locator('#btn-kata-timer').click();
  await expect(hint).toHaveAttribute('aria-expanded', 'false');
  await hint.click();
  await expect(hint).toHaveAttribute('aria-expanded', 'true');
});
