import { test, expect } from '@playwright/test';
import { acceptGameExits } from './game-navigation';

test('saved katakana topics join the normal deck; removed topics are not drawn', async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await acceptGameExits(page);
  await page.goto('./?asobi_test=1#game/katakana-ban');
  const target = page.locator('.katakana-target-word');
  const custom = ['DOT-test-<one> & safe', 'DOT-test-two'];
  const presets = await page.evaluate(() => GAMES_DATA.find(g => g.id === 'katakana-ban').presets.map(p => p.word));
  const openEditor = async () => {
    await page.locator('[data-tab="presets"]').click();
    await page.locator('#btn-open-topic-custom').click();
  };
  for (const word of custom) {
    await openEditor();
    await page.locator('#custom-topic-text').fill(word);
    await page.locator('#custom-topic-text').press('Enter');
    await expect(page.locator('.custom-preset-card').filter({ hasText: word })).toBeVisible();
  }
  const assertDeck = async expected => {
    await page.locator('[data-tab="tool"]').click();
    await expect(target).toHaveCount(0);
    await page.locator('#btn-kata-timer').click();
    await expect(target).toBeVisible();
    const drawn = await page.evaluate(count => {
      const words = [];
      for (let i = 0; i < count; i++) {
        words.push(document.querySelector('.katakana-target-word').textContent);
        if (i < count - 1) document.querySelector('#btn-kata-pass').click();
      }
      return words;
    }, expected.length);
    expect(drawn.sort()).toEqual([...expected].sort());
    await expect(page.locator('#btn-kata-hint')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#btn-kata-fail')).toBeVisible();
    await page.locator('#btn-kata-reset').click();
  };
  await assertDeck([...presets, ...custom]);
  await openEditor();
  await page.locator('.custom-preset-card').filter({hasText: custom[0]}).locator('[data-remove-topic]').click();
  await expect(page.locator('.custom-preset-card').filter({hasText:custom[0]})).toHaveCount(0);
  await assertDeck([...presets, custom[1]]);
  await openEditor();
  await page.locator('.custom-preset-card').filter({hasText:custom[1]}).locator('[data-remove-topic]').click();
  await assertDeck(presets);
});
