import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.fulfill({ body: '' }));
  await page.goto('/?asobi_test=1');
  await page.locator('#discovery-filters summary').tap();
});

const search = async (page, term) => {
  const field = page.locator('#search-input');
  await field.fill(term);
  await field.press('Enter');
};
const card = (page, id) => page.locator('.game-card[data-id="' + id + '"] .card-title-link');
const ids = page => page.locator('#games-grid .game-card, #games-grid .duel-mode-link')
  .evaluateAll(items => items.map(el => el.dataset.id || el.dataset.gameId).sort());

for (const [id, start] of [['word-wolf', 'btn-start-wolf'], ['ito', 'btn-start-ito'], ['one-night-werewolf', 'btn-start-ww']]) {
  test(id + 'は6人で絞ると6人に配る', async ({ page }) => {
    await page.locator('#fit-players').selectOption('6');
    await card(page, id).tap();
    const button = page.locator('#' + start);
    await expect(button).toContainText('6人に');
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.tap();
    await expect(page.locator('#tool-mount-point')).toContainText(/1\s*\/\s*6/);
  });
}

test('5人以上のときは先に人数を確認し、設定だけでプレイ済みにしない', async ({ page }) => {
  await page.locator('[data-quick-players="5+"]').tap();
  await card(page, 'word-wolf').tap();
  await expect(page.locator('#btn-start-wolf')).toHaveCount(0);
  await page.locator('.choose-players').getByText('7人', { exact: true }).tap();
  await expect(page.locator('#range-player-count')).toHaveValue('7');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('asobi_played_games') || '[]'))).toEqual([]);
  await page.locator('#range-player-count').fill('8');
  await expect(page.locator('#btn-start-wolf')).toContainText('8人に');
});

test('人数と時間に合う診断だけを表示し、時間だけ外せる', async ({ page }) => {
  await page.locator('#fit-players').selectOption('12');
  await page.locator('#fit-duration').selectOption('3');
  await expect(page.locator('#empty-relax-time')).toBeVisible();
  await page.locator('#btn-hero-concierge').tap();
  await expect(page.locator('#concierge-exact.active')).toHaveText('12人');
  await page.locator('#btn-concierge-submit').tap();
  await expect(page.locator('#concierge-empty')).toBeVisible();
  await expect(page.locator('#concierge-result-area')).toBeHidden();
  await page.locator('#concierge-retry').tap();
  await expect(page.locator('#concierge-tag-players')).toHaveText('12人');
  await page.locator('#btn-close-concierge').tap();
  await page.locator('#empty-relax-time').tap();
  await expect(page.locator('#fit-players')).toHaveValue('12');
  await expect(page.locator('#fit-duration')).toHaveValue('all');
  await expect(card(page, 'takenoko-nyokki')).toBeVisible();
});

test('人数の4つの入口は定番を含めて同じ候補になり、日替わりは混ざらない', async ({ page }) => {
  await page.locator('[data-quick-players="2"]').tap();
  const expected = await ids(page);
  expect(expected).toContain('stand-up-game');
  await expect(page.locator('#topic-spotlight')).toBeHidden();
  await page.locator('#btn-clear-filters').tap();
  await page.locator('[data-filter-tag=couple]').tap();
  expect(await ids(page)).toEqual(expected);
  await page.locator('#btn-clear-filters').tap();
  await page.locator('#fit-players').selectOption('2');
  expect(await ids(page)).toEqual(expected);
  await page.locator('#btn-clear-filters').tap();
  for (const term of ['2人', 'ふたり', '二人', '２人']) {
    await search(page, term);
    expect(await ids(page)).toEqual(expected);
  }
});

test('上限時間で絞り、検索も同じ結果になる', async ({ page }) => {
  await page.locator('#fit-duration').selectOption('3');
  const expected = await ids(page);
  expect(expected).toContain('duel-mash');
  expect(expected).not.toContain('silent-gesture');
  await page.locator('#btn-clear-filters').tap();
  await search(page, '3分');
  expect(await ids(page)).toEqual(expected);
});

for (const [term, game, mode] of [['ドレミ', 'rhythm-box', '[data-subtab=doremi]'], ['マジカルバナナ','rhythm-box','[data-subtab=magical-banana]'], ['究極の二択','talk-gacha','[data-talkmode=choices]']]) {
  test(term + 'の検索後に結果が見え、目当ての遊びが直接開く', async ({ page }) => {
    await page.locator('#btm-nav-search').tap();
    await search(page, term);
    await expect(card(page, game)).toBeInViewport({ ratio: 1 });
    await card(page, game).tap();
    await expect(page.locator(mode + '.active')).toBeVisible();
  });
}

test('320pxで抽選候補がないときは条件を外して復帰できる', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await search(page, '見つからない入力');
  await page.locator('#btn-hero-roulette').tap();
  await expect(page.locator('#roulette-result-title')).toContainText('0件');
  await expect(page.locator('#btn-spin-roulette')).toBeHidden();
  await expect(page.locator('#roulette-clear')).toBeInViewport({ ratio: 1 });
  await page.locator('#roulette-clear').tap();
  await expect(page.locator('#modal-roulette')).toBeHidden();
  await expect(page.locator('#filter-result-count')).toContainText('19件');
});
