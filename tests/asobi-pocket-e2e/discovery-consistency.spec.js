import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.fulfill({ body: '' }));
  await page.goto('./?asobi_test=1');
  await page.locator('#discovery-filters summary').tap();
});

const ids = page => page.locator('#games-grid .game-card, #games-grid .duel-mode-link')
  .evaluateAll(nodes => nodes.map(node => node.dataset.id || node.dataset.gameId).sort());

async function search(page, text) {
  const input = page.locator('#search-input');
  await input.fill(text);
  await input.press('Enter');
  return ids(page);
}

const wolf = '[data-id="word-wolf"] .card-title-link';
const choices = '.choose-players button';

test('入力例・読点・全角数字を使っても同じ候補から6人に配布できる', async ({ page }) => {
  const example = await page.locator('#search-input').getAttribute('placeholder');
  const expected = await search(page, '6人 人狼');
  expect(expected).toContain('word-wolf');
  for (const text of [example.replace(/^例[：:]\s*/, ''), '人狼、6人', '人狼,6人', '人狼，６人']) {
    expect(await search(page, text)).toEqual(expected);
  }
  await page.locator(wolf).tap();
  await page.locator('#btn-start-wolf').tap();
  await expect(page.locator('#tool-mount-point')).toContainText(/1\s*\/\s*6 人目/);
});

test('画面に書かれた人数・タグの文字を検索してもタップと同じ遊びが出る', async ({ page }) => {
  const chips = page.locator('[data-quick-players], [data-filter-tag]:not([data-filter-tag="all"])');
  const labels = await chips.allTextContents();
  expect(labels.length).toBeGreaterThanOrEqual(8);
  for (const [i, text] of labels.entries()) {
    await chips.nth(i).tap();
    const expected = await ids(page);
    expect(expected.length).toBeGreaterThan(0);
    await page.locator('#btn-clear-filters').tap();
    expect(await search(page, text), text).toEqual(expected);
    await page.locator('#btn-clear-filters').tap();
  }
  const name = await page.locator('#btn-menu-finger strong').textContent();
  expect(await search(page, name)).toEqual(['finger-roulette']);
  await page.locator('#games-grid .card-title-link').tap();
  await page.locator('[data-pick="2"]').tap();
  await expect(page.locator('[data-pick="2"]')).toHaveAttribute('aria-pressed', 'true');
});

test('時間や場面を文章で入力しても同じ候補。時間を外すと名前と人数が残る', async ({ page }) => {
  for (const [short, phrase] of [
    ['3分', '3分でできるゲーム'], ['5分', '５分で遊べる'], ['静か', '静かなゲーム'],
    ['休み時間', '休み時間にできるゲーム'], ['3〜4人', '３～４人'], ['3〜4人', '3人か4人']
  ]) {
    const expected = await search(page, short);
    expect(expected.length).toBeGreaterThan(0);
    expect(await search(page, phrase)).toEqual(expected);
  }
  await search(page, '6人、3分でできるワードウルフ');
  await page.locator('#empty-relax-time').tap();
  await expect(page.locator('#search-input')).toHaveValue('6人 ワードウルフ');
  await page.locator(wolf).tap();
  await expect(page.locator('#range-player-count')).toHaveValue('6');
});

test('ゲームと検索条件の両方に合う人数だけを選べる', async ({ page }) => {
  await search(page, '8人以上 人狼');
  await page.locator(wolf).tap();
  await expect(page.locator(choices)).toHaveText(['8人', '9人', '10人']);
  await page.locator(choices).first().tap();
  await page.locator('#btn-start-wolf').tap();
  await expect(page.locator('#tool-mount-point')).toContainText(/1\s*\/\s*8 人目/);
});

test('人数を変更しても上限を守り、候補が1人分だけならその人数で始める', async ({ page }) => {
  await page.locator('#fit-players').selectOption('2');
  await search(page, '3〜4人 人狼');
  await page.locator('#btn-hero-concierge').tap();
  await expect(page.locator('#empty-relax-players')).toBeFocused();
  await page.getByRole('button', { name: '3〜4人に変更' }).tap();
  await page.locator(wolf).tap();
  await expect(page.locator(choices)).toHaveText(['3人', '4人']);
  await page.locator('#btn-back-home').tap();
  await search(page, '10人以上 人狼');
  await page.locator(wolf).tap();
  await expect(page.locator('#range-player-count')).toHaveValue('10');
});

test('診断で人数を選び直しても8人以上が残り、提案先でもその範囲で遊べる', async ({ page }) => {
  await search(page, '8人以上');
  await page.locator('#btn-hero-concierge').tap();
  const exact = page.locator('#concierge-exact');
  await expect(exact).toHaveText('8人以上');
  await page.locator('[data-players="2"]').tap();
  await exact.tap();
  await page.locator('[data-mood="mind"]').tap();
  await page.locator('#btn-concierge-submit').tap();
  await expect(page.locator('#concierge-tag-players')).toHaveText('8人以上');
  await expect(page.locator('#concierge-res-title')).toContainText('ワードウルフ');
  await page.locator('#btn-concierge-play').tap();
  await expect(page.locator(choices)).toHaveText(['8人', '9人', '10人']);
});

test('おまかせから開いても8人未満や上限を超えた人数を選べない', async ({ page }) => {
  expect(await search(page, '8〜9人 人狼')).toEqual(['word-wolf']);
  await page.locator('#btn-hero-roulette').tap();
  await page.locator('#btn-spin-roulette').tap();
  await page.locator('#btn-roulette-go').tap();
  await expect(page.locator(choices)).toHaveText(['8人', '9人']);
});

test('トップの見出しと機能名でも同じ遊びや操作に進める', async ({ page }) => {
  const picks = await page.locator('.game-card.party-pick').evaluateAll(nodes => nodes.map(n => n.dataset.id).sort());
  const classics = await page.locator('.classic-rule-card').evaluateAll(nodes => nodes.map(n => n.dataset.id).sort());
  expect(await search(page, 'おすすめ7選')).toEqual(picks);
  expect(await search(page, '定番7つ')).toEqual(classics);
  expect(await search(page, '大人数')).toEqual(await search(page, '5人以上'));
  await search(page, '8人以上 3秒で診断');
  const action = page.locator('#search-action');
  await action.tap();
  await expect(page.locator('#concierge-exact')).toHaveText('8人以上');
  await page.keyboard.press('Escape');
  await expect(action).toBeFocused();
  await search(page, 'おまかせ');
  await action.tap();
  await expect(page.locator('#btn-spin-roulette')).toBeVisible();
  await page.keyboard.press('Escape');
  await search(page, 'ワードウルフ');
  await expect(action).toBeHidden();
});

test('最小画面でリズムの各タブを選んでも文字が枠を越えない', async ({ page }) => {
  await search(page, 'マジカルバナナ');
  await page.locator('#games-grid .card-title-link').tap();
  for (const key of ['magical-banana', 'doremi', 'yamanote']) {
    const tab = page.locator('[data-subtab="' + key + '"]');
    await tab.tap();
    await expect(tab).toHaveClass(/active/);
    const clipped = await page.locator('[data-subtab]').evaluateAll(buttons => buttons.filter(btn => {
      const range = document.createRange();
      range.selectNodeContents(btn);
      const text = range.getBoundingClientRect();
      const rect = btn.getBoundingClientRect();
      return rect.height < 44 || text.left < rect.left || text.right > rect.right ||
        text.top < rect.top || text.bottom > rect.bottom;
    }).map(btn => btn.textContent));
    expect(clipped).toEqual([]);
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  for (const selector of ['#btn-back-home', '#detail-share-btn', '#btn-detail-menu']) {
    await expect(page.locator(selector)).toBeInViewport({ ratio: 1 });
  }
  await page.locator('#btn-detail-menu').tap();
  await expect(page.locator('#modal-settings')).toBeVisible();
});
