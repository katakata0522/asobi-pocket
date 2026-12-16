import { test, expect } from '@playwright/test';

for (const [last, verdict, open] of [
  ['yes', 'solved', false],
  ['no', 'giveup', true],
  ['irrelevant', 'solved', true],
]) {
  test('20の扉：20問目が ' + last + ' でも口頭の最終回答まで伏せる', async ({ page }) => {
    await page.goto('./?asobi_test=1#game/twenty-questions');
    const board = page.locator('#tool-mount-point');
    const log = page.locator('.log-item');
    const memo = page.locator('#input-twenty-question');
    const toggle = page.locator('#btn-toggle-secret');
    const secret = page.locator('.secret-topic-display');
    const next = page.locator('#btn-twenty-next-round');
    await expect(page.locator('#pane-rules')).toContainText('20問まで質問して、最後の答えを言う');
    await page.locator('#btn-draw-secret').click();
    await toggle.click();
    const word = (await secret.innerText()).replace('【秘密のお題】', '').trim();
    expect(word).not.toBe('');
    await toggle.click();
    for (let i = 0; i < 19; i++) await page.locator('#btn-log-yes').click();
    await expect(page.locator('.remaining-count')).toHaveText('1 / 20');
    await expect(log).toHaveCount(19);
    await memo.fill('最後の手がかり？');
    if (open) await toggle.click();
    await page.locator('#btn-log-' + last).press('Enter');
    await expect(page.locator('.remaining-count')).toHaveText('0 / 20');
    await expect(log).toHaveCount(20);
    await expect(log.first()).toContainText('Q20: 最後の手がかり？');
    await expect(memo).toBeDisabled();
    await expect(toggle).toBeDisabled();
    for (const id of ['yes', 'no', 'irrelevant']) {
      await expect(page.locator('#btn-log-' + id)).toBeDisabled();
    }
    await expect(page.locator('#twenty-verdict')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(secret).toHaveCount(0);
    await expect(next).toHaveCount(0);
    await expect(board).not.toContainText(word);
    await page.keyboard.press('Tab');
    await expect(page.locator('#btn-twenty-solved')).toBeFocused();
    await page.locator('#btn-twenty-' + verdict).click();
    await expect(next).toBeVisible();
    await expect(page.locator('.result-subline')).toContainText(word);
    await expect(page.locator('.result-headline')).toContainText(
      verdict === 'solved' ? '20問で正解に到達しました' : '20回の質問を使い切りました'
    );
    await expect(log).toHaveCount(20);
    await next.click();
    await expect(log).toHaveCount(0);
    await expect(page.locator('.remaining-count')).toHaveText('20 / 20');
    await expect(memo).toBeEnabled();
    await expect(toggle).toBeEnabled();
    await expect(secret).toHaveCount(0);
  });
}
