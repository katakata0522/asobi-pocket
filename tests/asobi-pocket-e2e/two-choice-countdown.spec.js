import { test, expect } from '@playwright/test';

async function openCountdown(page, game) {
  await page.route('https://**', route => route.abort());
  await page.goto('/?asobi_test=1#game/' + game);
  const internal = game === 'talk-gacha';
  if (internal) await page.locator('[data-talkmode="choices"]').click();
  const start = page.locator('#btn-choice-countdown');
  const next = page.locator(internal ? '#btn-choice-next' : '#btn-next-choice');
  await expect(start).toBeVisible();
  await page.evaluate(() => {
    const marks = [];
    window.__choiceCountdownMarks = marks;
    window.StampRally.markPlayed = id => marks.push(id);
  });
  const now = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 60000));
  return { start, next, label: page.locator(internal ? '.countdown-display' : '#choice-countdown-box') };
}

const stamps = page => page.evaluate(() => window.__choiceCountdownMarks);

for (const game of ['two-choices', 'talk-gacha']) {
  test(game + '：次の2択に旧カウントも完了通知も持ち越さない', async ({ page }) => {
    const { start, next, label } = await openCountdown(page, game);
    await start.click();
    await page.clock.runFor(800);
    await expect(label).toHaveText('2');
    await next.click();
    await expect(label).toContainText(/一斉に指差し/);
    await page.clock.runFor(3200);
    expect(await stamps(page)).toEqual([]);
    await expect(label).toContainText(/一斉に指差し/);
    await start.click();
    await expect(label).toHaveText('3');
    await page.clock.runFor(2399);
    await expect(label).toHaveText('1');
    expect(await stamps(page)).toEqual([]);
    await page.clock.runFor(1);
    await expect(label).toHaveText('せーの、指差し！');
    expect(await stamps(page)).toEqual(game === 'talk-gacha' ? ['talk-gacha', 'two-choices'] : ['two-choices']);
  });
}

test('深掘りトークガチャ：進行中に質問ガチャへ戻っても旧タイマーが入力を遮らない', async ({ page }) => {
  const { start, label } = await openCountdown(page, 'talk-gacha');
  await page.locator('#btn-vote-a').click();
  await start.click();
  await page.clock.runFor(800);
  await expect(label).toHaveText('2');
  await page.locator('[data-talkmode="gacha"]').click();
  await page.clock.runFor(2400);
  await expect(page.locator('#btn-spin-gacha')).toBeVisible();
  expect(await stamps(page)).toEqual([]);
  await page.locator('[data-talkmode="choices"]').click();
  await expect(label).toContainText('一斉に指差し');
  await expect(page.locator('#btn-vote-a')).toHaveText('投票 (1)');
});
