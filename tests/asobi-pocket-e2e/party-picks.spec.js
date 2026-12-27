import { test, expect } from '@playwright/test';
import { acceptGameExits, favoritesFilter } from './game-navigation';

test.describe.configure({ timeout: 60000 });

const picks = ['ito','word-wolf','katakana-ban','bomb-timer','asa-sore','sea-turtle','silent-gesture'];
const duels = ['duel-reflex','duel-color','duel-mash'];
const all = [...picks, ...duels, 'ping-pong-pang'];
const home = './?asobi_test=1';
const tool = '#tool-mount-point';

async function press(locator, info) {
  if (info.project.use.hasTouch) await locator.tap();
  else await locator.click();
}

async function openWithSavedFavorites(page, baseURL, saved) {
  await page.context().setStorageState({
    cookies: [],
    origins: [{
      origin: new URL(baseURL).origin,
      localStorage: [{ name: 'asobi_favorites', value: saved }],
    }],
  });
  await page.goto(home);
}

async function play(page, id, info) {
  const button = sel => press(page.locator(sel), info);
  switch (id) {
    case 'ito':
      await button('#btn-start-ito'); await button('#secret-card-box');
      await expect(page.locator('.card-large-number').first()).toBeVisible(); break;
    case 'word-wolf':
      await button('#btn-start-wolf'); await button('#btn-reveal-word');
      await expect(page.locator('.the-word')).toBeVisible(); break;
    case 'katakana-ban':
      await page.locator('#btn-kata-timer').click();
      await button('#btn-kata-correct');
      await expect(page.locator(tool)).toContainText(/正解数:\s*1/); break;
    case 'bomb-timer':
      await button('#btn-start-bomb'); await button('#btn-pass-bomb');
      await expect(page.locator('#btn-stop-bomb')).toBeVisible(); break;
    case 'asa-sore':
      await button('#btn-toggle-asa-timer'); await expect(page.locator('#btn-toggle-asa-timer')).toContainText('一時停止'); break;
    case 'sea-turtle':
      await button('#btn-toggle-answer'); await expect(page.locator('#answer-box')).toBeVisible(); break;
    case 'silent-gesture':
      await button('#btn-gesture-start'); await button('#btn-gesture-correct');
      await expect(page.locator('.gesture-score-badge')).toContainText('1'); break;
    case 'duel-reflex':
      await button('#btn-duel-start'); await button('#duel-p1-area');
      await expect(page.locator('.duel-score').filter({hasText:'1 / 3'})).toBeVisible(); break;
    case 'duel-color': {
      await button('#btn-color-start');
      const cue = page.locator('.color-center-card .color-target-word');
      await expect(cue).toHaveCount(2);
      const prompts = await cue.evaluateAll(nodes => nodes.map(el => {
        const colors = {
          'あか': 'rgb(239, 68, 68)', 'あお': 'rgb(59, 130, 246)', 'みどり': 'rgb(34, 197, 94)',
          'きいろ': 'rgb(202, 138, 4)', 'むらさき': 'rgb(147, 51, 234)',
        };
        const ink = getComputedStyle(el).color;
        const word = el.textContent.trim();
        if (!(word in colors) || !Object.values(colors).includes(ink)) throw new Error('未定義の色です');
        return { word, ink, match: ink === colors[word] };
      }));
      expect(prompts[0]).toEqual(prompts[1]);
      await button(prompts[0].match?'#btn-p1-yes':'#btn-p1-no');
      await expect(page.locator('.duel-score').filter({hasText:'1 / 5'})).toBeVisible(); break;
    }
    case 'duel-mash':
      await button('#btn-mash-start'); await button('#mash-p1-btn');
      await expect(page.locator('#mash-p1-btn .mash-count')).toHaveText('連打数: 1'); break;
    case 'ping-pong-pang':
      await expect(page.locator('#btn-pingpong-next')).toBeHidden();
      await button('#pingpong-options summary'); await button('#btn-pingpong-next');
      await expect(page.locator('.pingpong-word')).toContainText('ポン'); break;
  }
}

test('主力7本と2人対決の入口から各ゲームで操作できる', async ({ page }, info) => {
  await acceptGameExits(page);
  for (const id of [...picks, ...duels]) {
    await page.goto(home);
    await expect(page.locator('.party-pick')).toHaveCount(7);
    expect(await page.locator('.party-pick').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))).toEqual(picks);
    await expect(page.locator('.duel-hub')).toHaveCount(1);
    await expect(page.locator('.duel-hub .duel-mode-link')).toHaveCount(3);
    await expect(page.locator('#games-grid > .game-card[data-id^="duel-"]')).toHaveCount(0);
    if (duels.includes(id)) {
      await press(page.locator('#jump-to-duels'),info);
      await expect(page.locator('#duel-hub-title')).toBeFocused();
    }
    await press(page.locator('#games-grid a[href="#game/'+id+'"]'),info);
    await expect(page).toHaveURL(new RegExp('#game/'+id+'$')); await play(page,id,info);
  }
});

test('以前のURLと記事の選択お題を直接開いて遊べる', async ({page},info)=>{
  await acceptGameExits(page);
  for(const [route,id] of [...all.map(x=>[x,x]),['gem-tap','duel-reflex'],['stroop-effect','duel-color'],['wordwolf','word-wolf']]){
    await page.goto(home+'#game/'+route); await play(page,id,info);
  }
  await page.goto('./seo/wordwolf-odai.html?asobi_test=1');
  await press(page.locator('a.article-topic-link[href$="word-wolf?topic=1"]'),info);
  await expect(page).toHaveURL(/#game\/word-wolf\?topic=1$/);
  await play(page,'word-wolf',info);
  await expect(page.locator('.the-word')).toHaveText(/^(うどん|そば)$/);
});

test('旧版のお気に入り全件から元のゲームを選べる',async ({page, baseURL},info)=>{
  await openWithSavedFavorites(page, baseURL, info.project.metadata.savedFavorites ?? JSON.stringify(all));
  const favorites = favoritesFilter(page);
  const resultCount = page.locator('#filter-result-count');
  const confirmExit = page.getByRole('button', { name: '終了して移動', exact: true });
  await expect(favorites.locator('.badge-counter')).toHaveText(String(all.length));
  await press(favorites, info);
  await expect(resultCount).toHaveText('お気に入り 11件');
  for (const id of all) {
    await test.step(id, async () => {
      await press(page.locator(`#games-grid a[href="#game/${id}"]`), info);
      await play(page, id, info);
      await press(page.getByRole('button', { name: 'ゲーム一覧に戻る' }), info);
      await expect(favorites.or(confirmExit)).toBeVisible();
      if (await confirmExit.isVisible()) await press(confirmExit, info);
      await expect(favorites).toHaveAttribute('aria-pressed', 'true');
      await expect(resultCount).toHaveText('お気に入り 11件');
    });
  }
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('asobi_favorites')));
  expect(saved).toEqual(all);
});

test('モード別の★、旧別名と統合済みURLのお気に入りを保持する',async ({page, baseURL},info)=>{
  await openWithSavedFavorites(page, baseURL, JSON.stringify(['gem-tap', 'duel-reflex', 'stroop-effect', 'two-choices']));
  const mash=page.locator('.duel-hub [data-action="fav"][data-id="duel-mash"]');
  await press(mash,info); await expect(mash).toHaveAttribute('aria-pressed','true');
  await press(favoritesFilter(page), info);
  await expect(page.locator('#filter-result-count')).toHaveText('お気に入り 4件');
  for(const id of [...duels,'two-choices'])await expect(page.locator('#games-grid a[href="#game/'+id+'"]')).toBeVisible();
  await press(page.locator('.btn-card-fav[data-id="duel-color"]'),info);
  await expect(page.locator('#filter-result-count')).toHaveText('お気に入り 3件');
  await expect(page.locator('.btn-card-fav[data-id="duel-reflex"]')).toBeVisible();
});

test('補助設定を閉じたまま自動進行でき、手動送りとリセットも使える',async({page},info)=>{
  await page.goto(home+'#game/ping-pong-pang');await page.clock.install();
  const summary=page.locator('#pingpong-options summary'), manual=page.locator('#btn-pingpong-next');
  await expect(manual).toBeHidden();await press(page.locator('#btn-pingpong-auto'),info);
  await page.clock.runFor(650);await expect(page.locator('.pingpong-combo')).not.toHaveText('コンボ: 0 回');
  await press(page.locator('#btn-pingpong-auto'),info);await press(summary,info);await press(manual,info);
  await press(page.locator('#btn-pingpong-reset'),info);await expect(manual).toBeVisible();
  await expect(page.locator('.pingpong-combo')).toHaveText('コンボ: 0 回');
  await press(summary,info);await expect(manual).toBeHidden();
});
