import { test, expect } from '@playwright/test';

const home = './?asobi_test=1';
const search = async (page, text) => {
  const input = page.locator('#search-input');
  await input.fill(text);
  await input.press('Enter');
};

test.beforeEach(async ({page}) => {
  await page.route('https://**', route => route.abort());
});

test('カード名・正式名・統合前の名前から正しい遊びに進む', async ({page}) => {
  await page.goto(home);
  await page.locator('#discovery-filters summary').click();
  for (const [query, route] of [
    ['ito（価値観）', 'ito'],
    ['指置きルーレット', 'finger-roulette'],
    ['爆弾タイマー ＆ 古今東西', 'bomb-timer'],
    ['６人 爆弾タイマー&古今東西', 'bomb-timer'],
    ['古今東西', 'rhythm-box?mode=yamanote'],
    ['深掘りトークガチャ ＆ 究極の2択', 'talk-gacha'],
    ['究極の2択 ＆ 価値観トーク', 'talk-gacha?mode=choices']
  ]) {
    await search(page, query);
    await expect(page.locator('#games-grid .card-title-link').first()).toHaveAttribute('href', '#game/' + route);
  }
  await page.locator('#games-grid .card-title-link').first().click();
  await expect(page.locator('[data-talkmode="choices"].active')).toBeVisible();
});

test('定番7つは上から開け、もう一度押しても閉じない', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto(home);
  const jump = page.locator('#jump-to-classics');
  await expect(jump).toBeInViewport({ratio:1});
  for (let i=0; i<2; i++) {
    await jump.click();
    await expect(page.locator('#btn-toggle-classic-rules')).toBeFocused();
    await expect(page.locator('.classic-rule-card:visible')).toHaveCount(7);
    await expect(page.locator('.classic-rule-title').first()).toBeInViewport();
  }
  await page.locator('.classic-rule-card[data-id="stand-up-game"]').click();
  await page.locator('#btn-resume-game').click();
  await expect(page.locator('#stand-hit')).toBeVisible();
});

test('人数を外してもゲーム名と時間を維持する', async ({page}) => {
  await page.goto(home);
  await page.locator('#discovery-filters summary').click();
  await page.locator('#fit-players').selectOption('2');
  await search(page, 'ワードウルフ');
  await expect(page.locator('#empty-state')).toContainText('ワードウルフは3〜10人');
  const relax = page.locator('#empty-relax-players');
  await relax.click();
  await expect(page.locator('#fit-players')).toHaveValue('all');
  await expect(page.locator('#search-input')).toHaveValue('ワードウルフ');
  await search(page, 'ふたり ワードウルフ 10分');
  await relax.click();
  await expect(page.locator('#search-input')).toHaveValue('ワードウルフ 10分');
  await expect(page.locator('#games-grid .game-card')).toHaveCount(1);
  await search(page, '2人 3分 ワードウルフ');
  await expect(relax).toHaveText('人数と時間を外して探す');
  await relax.click();
  await expect(page.locator('#search-input')).toHaveValue('ワードウルフ');
  await search(page, '2人 存在しない遊び');
  await expect(relax).toBeHidden();
});

test('小さな画面でも長いお題の下にタイマーが収まり、ヒントは自分で開ける', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto(home + '#game/good-and-bad-news');
  await page.locator('.topic-box .topic-text').evaluate(el => {
    const topics = GAMES_DATA.find(g => g.id === 'good-and-bad-news').presets;
    el.textContent = topics.map(t => t.text).sort((a,b) => b.length-a.length)[0];
  });
  await expect(page.locator('#btn-start-timer')).toBeInViewport({ratio:1});
  await page.goto(home + '#game/sea-turtle');
  await page.locator('#jump-to-hints').click();
  const first = page.locator('.btn-phased-hint-toggle').first();
  await expect(first).toBeFocused();
  await expect(first).toBeInViewport();
  await expect(page.locator('.phased-hint-content')).toHaveCount(0);
  await first.click();
  await expect(page.locator('.phased-hint-content')).toBeVisible();
});

test('次の候補には統合前の遊びも現在の遊びも出さない', async ({page}) => {
  for (const [route, parent] of [['talk-gacha?mode=choices','talk-gacha'], ['doremi-song','rhythm-box']]) {
    await page.goto(home + '#game/' + route);
    const grid = page.locator('#recommend-grid');
    await expect(grid).toHaveAttribute('data-quality-game', parent);
    const titles = await grid.locator('.rec-title').allTextContents();
    const allowed = await page.evaluate(id => GAMES_DATA.filter(g => g.id !== id && g.section !== 'merged').map(g => g.title),parent);
    expect(new Set(titles).size).toBe(3);
    expect(titles.every(t => allowed.includes(t))).toBeTruthy();
  }
});
