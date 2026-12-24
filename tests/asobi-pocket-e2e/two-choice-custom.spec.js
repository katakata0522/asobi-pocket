import { test, expect } from '@playwright/test';

test('Two Choices uses a saved custom pair immediately without losing built-in topics', async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto('./?asobi_test=1#game/two-choices');
  const builtin = await page.evaluate(() => GAMES_DATA.find(g => g.id === 'two-choices').presets.map(x => [x.a, x.b]));
  const deck = async n => page.evaluate(count => {
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push([...document.querySelectorAll('.choice-content')].map(x => x.textContent));
      if (i < count - 1) document.querySelector('#btn-next-choice').click();
    }
    return out;
  }, n);
  const sortPairs = pairs => pairs.map(x => JSON.stringify(x)).sort();
  const edit = async () => {
    await page.locator('[data-tab="presets"]').click();
    await page.locator('#btn-open-topic-custom').click();
  };
  const target = '海 VS 山';
  await edit();
  await page.locator('#custom-topic-text').fill(target);
  await page.locator('#custom-topic-text').press('Enter');
  const card = page.locator('.custom-preset-card').filter({ hasText: target });
  await expect(card).toBeVisible();
  await page.locator('[data-tab="tool"]').click();
  await expect(page.locator('#choice-a')).toBeVisible();
  const all = sortPairs([...builtin, ['海', '山']]);
  expect(sortPairs(await deck(builtin.length + 1))).toEqual(all);
  await page.reload();
  await expect(page.locator('#choice-a')).toBeVisible();
  expect(sortPairs(await deck(builtin.length + 1))).toEqual(all);
  await edit();
  await card.locator('[data-remove-topic]').click();
  await page.locator('[data-tab="tool"]').click();
  await expect(page.locator('#choice-a')).toBeVisible();
  expect(sortPairs(await deck(builtin.length))).toEqual(sortPairs(builtin));
});
