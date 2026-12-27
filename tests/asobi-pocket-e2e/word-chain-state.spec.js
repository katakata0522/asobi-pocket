import { useSingleLink } from './game-navigation';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto('./?asobi_test=1#game/word-chain-limit');
  await useSingleLink(page);
  await page.locator('#chain-word-details summary').click();
});

test('縛りしりとりは判定と同じ次の文字を示し、取り消しても一致する', async ({ page }) => {
  const field = page.locator('#chain-word');
  const hint = page.locator('label[for="chain-word"]');
  await field.fill('かぼちゃ');
  await field.press('Enter');
  await expect(hint).toContainText('次は「や」');
  await field.fill('やさい');
  await field.press('Enter');
  await expect(page.locator('#chain-word-list')).toHaveText('かぼちゃ → やさい');
  await expect(hint).toContainText('次は「い」');
  await page.locator('#chain-undo').click();
  await expect(hint).toContainText('次は「や」');
  await page.locator('#chain-clear').click();
  await expect(hint).toHaveText('今の言葉');
  await field.fill('ｶﾎﾞﾁｬｰ！');
  await field.press('Enter');
  await expect(hint).toContainText('次は「や」');
});

test('アウト後に直接再開すると終了札だけが消え、入力中の言葉も履歴も残る', async ({ page }) => {
  const field = page.locator('#chain-word');
  const next = page.locator('#btn-chain-next-round');
  const timer = page.locator('#btn-timer-toggle');
  await field.fill('りす');
  await field.press('Enter');
  await page.locator('#btn-chain-foul').click();
  await expect(next).toBeVisible();
  await field.fill('すいか');
  await timer.press('Enter');
  await expect(timer).toBeFocused();
  await expect(timer).toContainText('次の人へ');
  await expect(next).toHaveCount(0);
  await expect(page.locator('#tool-mount-point .result-stage')).toHaveCount(0);
  await expect(field).toHaveValue('すいか');
  await expect(page.locator('#chain-word-list')).toHaveText('りす');
  await page.locator('#btn-timer-stop').click();
  await expect(next).toHaveCount(0);
});

test('時間切れから直接再開しても前の終了札が残らない', async ({ page }) => {
  const timer = page.locator('#btn-timer-toggle');
  const next = page.locator('#btn-chain-next-round');
  await page.locator('[data-timer-sec="3"]').click();
  await timer.click();
  await expect(next).toBeVisible({ timeout: 8000 });
  await timer.click();
  await expect(timer).toContainText('次の人へ');
  await expect(next).toHaveCount(0);
  await page.locator('#btn-timer-stop').click();
  await expect(page.locator('#word-chain-timer')).toHaveText('3秒');
});
