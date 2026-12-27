import { useSingleLink } from './game-navigation';
import { test, expect } from '@playwright/test';

const openGame = (page) => page.goto('./?asobi_test=1#game/word-chain-limit');
const rubies = (page) => page.locator('.detail-nav-title .nav-name rt, .detail-compact-title rt');

async function toggleFurigana(page) {
  const menu = page.locator('#btn-detail-menu');
  await menu.click();
  await page.locator('label.toggle-switch').filter({ has: page.locator('#setting-kids-toggle') }).click();
  await page.locator('#btn-close-settings').click();
  await expect(menu).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

test('ふりがな切替は記録と入力途中の言葉を保持する', async ({ page }) => {
  await openGame(page);
  await useSingleLink(page);
  const field = page.locator('#chain-word');
  await page.locator('#chain-word-details summary').click();
  await field.fill('りす');
  await field.press('Enter');
  await field.fill('すいか');
  await expect(rubies(page)).toHaveCount(0);
  await toggleFurigana(page);
  await expect(rubies(page)).toHaveText(['しばりしりとり', 'しばりしりとり']);
  await expect(page.locator('#chain-word-list')).toHaveText('りす');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('すいか');
  await toggleFurigana(page);
  await expect(rubies(page)).toHaveCount(0);
  await expect(field).toHaveValue('すいか');
  await field.press('Enter');
  await expect(page.locator('#chain-word-list')).toHaveText('りす → すいか');
});

test('ふりがな切替は選択中のタブを保持し、切替は再訪時にも反映する', async ({ page }) => {
  await openGame(page);
  const rules = page.locator('.detail-tab-btn[data-tab="rules"]');
  await rules.click();
  await toggleFurigana(page);
  await expect(rules).toHaveClass(/\bactive\b/);
  await expect(page.locator('#pane-rules')).toBeVisible();
  await expect(rubies(page)).toHaveCount(2);
  await page.reload();
  await expect(rubies(page)).toHaveCount(2);
});

test('ふりがな切替は稼働中の時計を初期化せず、時間切れは一度だけ', async ({ page }) => {
  await page.clock.install();
  await openGame(page);
  await page.locator('[data-timer-sec="10"]').click();
  await page.locator('#btn-timer-toggle').click();
  await toggleFurigana(page);
  await expect(page.locator('#btn-timer-stop')).toBeVisible();
  await expect(page.locator('[data-timer-sec="10"]')).toHaveClass(/\bactive\b/);
  await page.clock.runFor(10000);
  await expect(page.locator('#tool-mount-point .result-stage')).toHaveCount(1);
  await expect(page.locator('#tool-mount-point .result-subline')).toHaveText('制限時間（10秒）オーバーでアウト');
});
