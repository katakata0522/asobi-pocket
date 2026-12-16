import { test, expect } from '@playwright/test';

test('オフラインで未保存の記事にトップを誤表示せず、再接続後はその記事を開く', async ({ page, context }) => {
  await context.route('https://**', route => route.abort());
  await page.goto('/?asobi_test=1');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  const cached = '/seo/ito-odai.html';
  const uncached = '/seo/twenty-questions-guide.html';
  expect(await page.evaluate(async paths => {
    const cacheNames = (await caches.keys()).filter(name => name.startsWith('asobi-pocket-'));
    if (cacheNames.length !== 1) throw new Error('Expected exactly one active app cache');
    const cache = await caches.open(cacheNames[0]);
    return Promise.all(paths.map(async path => Boolean(await cache.match(new URL(path, location.origin)))));
  }, [cached, uncached])).toEqual([true, false]);

  await context.setOffline(true);
  try {
    expect((await page.goto('/index.html?asobi_test=1#game/ito')).status()).toBe(200);
    await expect(page.locator('#btn-start-ito')).toBeVisible();
    expect((await page.goto(cached)).status()).toBe(200);
    await expect(page).toHaveTitle(/^ito（イト）お題60選/);

    expect((await page.goto(uncached)).status()).toBe(503);
    await expect(page).toHaveURL(/\/seo\/twenty-questions-guide\.html$/);
    await expect(page).toHaveTitle('接続を確認してください');
    await expect(page.locator('#games-grid')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-asobi-release', /.+/);
  } finally {
    await context.setOffline(false);
  }
  await page.getByRole('button', { name: '再読み込み', exact: true }).click();
  await expect(page).toHaveURL(/\/seo\/twenty-questions-guide\.html$/);
  await expect(page).toHaveTitle(/20の扉/);
});
