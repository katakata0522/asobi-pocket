import { test, expect } from '@playwright/test';

async function open(page, id) {
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(test.info().project.use.baseURL).origin ? route.continue() : route.abort());
  await page.goto('./?asobi_test=1#game/' + id);
  await expect(page.locator('#tool-mount-point button').first()).toBeAttached();
}

test.describe('初回点検', () => {
  test('タッチで人数を変更し、参加者の指には数えない', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } });
    try {
      await open(page, 'finger-roulette');
      for (const n of [2, 1, 2]) {
        const btn = page.locator('[data-pick="' + n + '"]');
        await btn.tap();
        await expect(btn).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('[data-pick].active')).toHaveCount(1);
      }
    } finally {
      await page.close();
    }
  });

  test('例と同じ2文字でつなぎ、1文字だけの一致を拒否', async ({ page }) => {
    await open(page, 'word-chain-limit');
    await page.evaluate(() => {
      const draw = window.drawShuffledTopic;
      window.drawShuffledTopic = (id, topics, ...args) => id === 'word-chain-limit'
        ? topics.find(t => t.text?.includes('最後の2文字')) : draw(id, topics, ...args);
    });
    await page.locator('#btn-next-rule').click();
    await expect(page.locator('#tool-mount-point .topic-text')).toContainText('最後の2文字');
    await page.locator('#chain-word-details summary').click();
    const input = page.locator('#chain-word');
    for (const [word, next] of [['しろくま', 'くま'], ['まくら', 'くま'], ['くまのみ', 'のみ'], ['のみもの', 'もの']]) {
      await input.fill(word);
      await input.press('Enter');
      await expect(page.locator('label[for="chain-word"]')).toContainText('次は「' + next + '」');
    }
    await expect(page.locator('#chain-word-details')).toContainText('しろくま → くまのみ → のみもの');
  });

  test('itoの2枚配りで順位を入れ替えても人物と何枚目かが残る', async ({ page }) => {
    await open(page, 'ito');
    await page.locator('#range-ito-players').press('Home');
    await page.locator('summary:has-text("カード枚数")').click();
    await page.locator('[data-cards="2"]').click();
    await page.locator('#btn-start-ito').click();
    for (let i = 0; i < 2; i++) {
      await page.locator('#secret-card-box').click();
      await page.locator('#btn-ito-next-person').click();
    }
    const labels = page.locator('.ito-player-tag b');
    await expect(labels).toHaveText(['P1・1枚目', 'P1・2枚目', 'P2・1枚目', 'P2・2枚目']);
    await page.locator('.btn-move-down').nth(1).click();
    await expect(labels).toHaveText(['P1・1枚目', 'P2・1枚目', 'P1・2枚目', 'P2・2枚目']);
    expect(await labels.evaluateAll(els => els.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
  });

  test('ワードウルフの逆転判定が終わるまでお題を閉じる', async ({ page }) => {
    await open(page, 'word-wolf');
    const tab = page.locator('[data-tab="presets"]');
    await expect(tab).toBeEnabled();
    await page.locator('#btn-start-wolf').click();
    const words = [];
    for (let i = 0; i < 4; i++) {
      await page.locator('#btn-reveal-word').click();
      await expect(tab).toBeDisabled();
      words.push(await page.locator('.the-word').innerText());
      await page.locator('#btn-next-player').click();
    }
    await page.locator('[data-tab="rules"]').click();
    await page.locator('[data-tab="tool"]').click();
    await expect(tab).toBeDisabled();
    await page.locator('#btn-finish-talk').click();
    const wolf = words.findIndex(w => words.filter(x => x === w).length === 1);
    expect(wolf).toBeGreaterThanOrEqual(0);
    await page.locator('.btn-vote-target').nth(wolf).click();
    await page.locator('#btn-open-roles').click();
    await expect(tab).toBeDisabled();
    await page.locator('#btn-skip-wolf-guess').click();
    await expect(tab).toBeEnabled();
    await tab.click();
    await expect(page.locator('#pane-presets')).toBeVisible();
  });

  for (const mode of ['一括', '個別', '同票']) {
    test('嘘つき自己紹介の判定 ' + mode, async ({ page }) => {
      await open(page, 'two-truths-one-lie');
      for (const i of [1, 2, 3]) await page.locator('#input-ep' + i).fill('話' + i);
      await page.locator('#btn-shuffle-truths').click();
      const card = n => page.locator('[id^="truth-card-"]').filter({ hasText: '話' + n });
      await card(3).locator('.btn-vote-plus').click();
      if (mode === '同票') await card(1).locator('.btn-vote-plus').click();
      if (mode === '一括') await page.locator('#btn-reveal-all-truths').click();
      else {
        await card(1).locator('.btn-check-lie').click();
        await expect(page.locator('.btn-vote-plus')).toHaveCount(0);
        await card(3).locator('.btn-check-lie').click();
      }
      await expect(page.locator('#two-truths-result-slot')).toContainText(mode === '同票' ? '騙し切り成功' : '見破り成功');
    });
  }

  test('朝それは決定後に残り時間が減らない', async ({ page }) => {
    await open(page, 'asa-sore');
    await page.locator('#btn-toggle-asa-timer').click();
    await page.locator('#input-asa-answer').fill('海');
    await page.locator('#btn-save-asa-answer').click();
    const time = page.locator('.asa-timer-num');
    const value = await time.innerText();
    await page.waitForTimeout(1150);
    await expect(time).toHaveText(value);
  });

  test('カタカナ禁止の開始前と休止中はお題と得点操作を隠す', async ({ page }) => {
    await open(page, 'katakana-ban');
    const toggle = page.locator('#btn-kata-timer');
    const controls = page.locator('.katakana-target-word,#btn-kata-correct,#btn-kata-pass,#btn-kata-fail');
    await expect(controls).toHaveCount(0);
    await toggle.click();
    await expect(controls).toHaveCount(4);
    const word = await page.locator('.katakana-target-word').innerText();
    await toggle.click();
    await expect(controls).toHaveCount(0);
    await toggle.click();
    await expect(page.locator('.katakana-target-word')).toHaveText(word);
    await page.locator('#btn-kata-fail').click();
    await expect(page.locator('#tool-mount-point')).toContainText('正解数: 0');
  });

  test('ウミガメの最初の問題と注意表示を確認', async ({ page }) => {
    await open(page, 'sea-turtle');
    await expect(page.locator('.puzzle-title')).toHaveText('買えなかったパン');
    for (let i = 0; i < 3; i++) await page.locator('#btn-next-q').click();
    await expect(page.locator('.puzzle-question-box')).toBeHidden();
    await page.locator('#sea-show-question').click();
    await expect(page.locator('.puzzle-question-box')).toBeVisible();
    await page.locator('#btn-prev-q').click();
    await page.locator('#btn-next-q').click();
    await expect(page.locator('.puzzle-question-box')).toBeHidden();
    await page.locator('[data-tab="presets"]').click();
    const panel = page.locator('#pane-presets details').filter({ hasText: '自死に関する' });
    await expect(panel.locator('p')).toBeHidden();
    await panel.locator('summary').click();
    await expect(panel.locator('p')).toBeVisible();
  });

  test('体内時計の履歴を目標別に保持する', async ({ page }) => {
    await open(page, 'ten-seconds');
    await page.locator('[data-target="3"]').click();
    await page.locator('#btn-sw-start').click();
    await expect(page.locator('[data-target="10"]')).toBeDisabled();
    await page.locator('#btn-sw-stop').click();
    await expect(page.locator('.scores-history-list')).toContainText('目標3秒');
    await page.locator('[data-target="10"]').click();
    await expect(page.locator('.score-chip')).toHaveCount(0);
    await page.locator('[data-target="3"]').click();
    await expect(page.locator('.score-chip')).toHaveCount(1);
  });

  test('トークの2択ではAとBの投票を別々に戻せる', async ({ page }) => {
    await open(page, 'talk-gacha');
    await page.locator('[data-talkmode="choices"]').click();
    for (const key of ['a', 'b']) await page.locator('#btn-vote-' + key).click();
    await page.locator('#btn-undo-a').click();
    await expect(page.locator('#btn-vote-a')).toContainText('(0)');
    await expect(page.locator('#btn-vote-b')).toContainText('(1)');
    await expect(page.locator('#btn-undo-a')).toBeDisabled();
  });

  test('20問目のあとは秘密を隠し、最後の答えを促す', async ({ page }) => {
    await open(page, 'twenty-questions');
    await page.locator('#btn-draw-secret').click();
    for (let i = 0; i < 20; i++) await page.locator('#btn-log-no').click();
    await expect(page.locator('#tool-mount-point')).toContainText('最後に1回、答えを言おう');
    await expect(page.locator('#btn-toggle-secret')).toBeDisabled();
    await expect(page.locator('#btn-log-no')).toBeDisabled();
    await page.locator('#btn-twenty-giveup').click();
    await expect(page.locator('.result-stage')).toBeVisible();
  });
});
