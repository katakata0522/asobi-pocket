import { test, expect } from '@playwright/test';

test.use({viewport: {width: 320, height: 568}, hasTouch: true});

test.beforeEach(async ({page}) => {
  await page.route('https://**', route => route.abort());
  await page.goto('./?asobi_test=1');
});

async function search(page, text) {
  const input = page.locator('#search-input');
  await input.fill(text);
  await input.press('Enter');
}

for (const back of ['一覧', 'ブラウザ']) {
  test('定番から' + back + 'で戻っても同じ位置に指スマがある', async ({page}) => {
    await page.locator('#jump-to-classics').tap();
    const card = page.locator('.classic-rule-card[data-id="stand-up-game"]');
    await expect(card).toBeInViewport({ratio: 1});
    await card.scrollIntoViewIfNeeded();
    const before = (await card.boundingBox()).y;
    await card.tap();
    const resume = page.locator('#btn-resume-game');
    await expect(resume).toBeVisible();
    if (back === '一覧') {
      await resume.tap();
      await page.locator('#btn-back-home').tap();
    } else {
      await page.goBack();
    }
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport({ratio: 1});
    await expect.poll(async () => Math.abs((await card.boundingBox()).y - before)).toBeLessThanOrEqual(2);
  });
}

test('人数の重複を解消すると検索した6人で配布でき、時間も残る', async ({page}) => {
  await page.locator('#discovery-filters summary').tap();
  await page.locator('#fit-players').selectOption('2');
  await page.locator('#fit-duration').selectOption('10');
  await search(page, '6人 人狼');
  await page.getByRole('button', {name: '6人に変更'}).tap();
  await expect(page.locator('#fit-duration')).toHaveValue('10');
  await expect(page.locator('#search-input')).toHaveValue('6人 人狼');
  await page.locator('[data-id="word-wolf"] .card-title-link').tap();
  await expect(page.locator('#range-player-count')).toHaveValue('6');
  await page.locator('#btn-start-wolf').tap();
  await expect(page.locator('#tool-mount-point')).toContainText(/1\s*\/\s*6 人目/);
});

test('会話に近い言い方でも同じ遊びが並ぶ', async ({page}) => {
  await page.locator('#discovery-filters summary').tap();
  const ids = async text => {
    await search(page, text);
    return page.locator('#games-grid .game-card').evaluateAll(cards => cards.map(card => card.dataset.id));
  };
  for (const [phrase, short] of [
    ['2人でできるゲーム', '2人'], ['４人で遊びたい', '4人'],
    ['静かに遊べる', '静か'], ['すぐできるゲーム', '3分']
  ]) {
    const matches = await ids(short);
    expect(matches.length).toBeGreaterThan(0);
    expect(await ids(phrase)).toEqual(matches);
  }
});

test('旧表記や別の呼び方で目的の遊びとモードが見つかる', async ({page}) => {
  await page.locator('#discovery-filters summary').tap();
  for (const [alias, route] of [
    ['30数えたら負け', 'counting-game-30'],
    ['指おきルーレット', 'finger-roulette'],
    ['価値観トーク', 'talk-gacha?mode=choices']
  ]) {
    await search(page, alias);
    await expect(page.locator('#games-grid .card-title-link').first()).toHaveAttribute('href', '#game/' + route);
  }
  await page.locator('#games-grid .card-title-link').first().tap();
  await expect(page.locator('[data-talkmode="choices"].active')).toBeVisible();
});

test('診断のボタンが両方とも画面に収まり文字が切れない', async ({page}) => {
  for (const selector of ['#btn-hero-concierge', '[data-players="3-4"]', '[data-mood="icebreak"]', '#btn-concierge-submit']) {
    await page.locator(selector).first().tap();
  }
  // 表示途中の translateY で44pxが43.99997pxと測定されるため、移動完了後に実寸を確認する。
  const result = page.locator('#concierge-result-area');
  await expect(result).toBeVisible();
  await result.evaluate(async el => {
    await Promise.all(el.getAnimations().map(animation => animation.finished));
  });
  for (const id of ['#btn-concierge-play', '#btn-concierge-reroll']) {
    const button = page.locator(id);
    await expect(button).toBeInViewport({ratio: 1});
    const fits = await button.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return text.left >= box.left && text.right <= box.right && box.height >= 44;
    });
    expect(fits).toBe(true);
  }
});
