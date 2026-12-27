import { test, expect } from '@playwright/test';
import { acceptGameExits } from './game-navigation';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await acceptGameExits(page);
});
const open = (page, id = '') => page.goto('./?asobi_test=1' + (id ? '#game/' + id : ''));

for (const [topic, pairs] of [
  ['シャンパン', [['しゃんぱん',true],['ｼｬﾝﾊﾟﾝ',true],['ビール',false],['麦酒',false],['シャン',false],['ワイン',false]]],
  ['ビール', [['麦酒',true],['びーる',true],['シャンパン',false],['発泡酒',false]]],
  ['トンボ', [['ヤンマ',true],['やんま',true],['鬼ヤンマ',false],['オニヤンマ',false],['チョウ',false]]],
]) {
  test(topic + 'を配ったラウンドでのみ別表記を認める', async ({ page }) => {
    await open(page, 'word-wolf');
    if (topic === 'トンボ') {
      await page.locator('[data-tab="presets"]').click();
      await page.locator('#btn-open-topic-custom').click();
      await page.locator('#custom-topic-text').fill('トンボ / チョウ');
      await page.locator('#custom-topic-text').press('Enter');
      await expect(page.locator('.custom-preset-card')).toContainText('トンボ');
      await page.locator('[data-tab="tool"]').click();
    }
    for (const [answer, win] of pairs) {
      await page.locator('#range-player-count').press('Home');
      // 抽選だけを固定。以降は通常の配布、投票、入力、採点を通る。
      await page.evaluate(target => {
        const game = GAMES_DATA.find(g => g.id === 'word-wolf');
        const pool = getActiveTopicsForGame(game.id, game.presets).map(p => typeof p === 'string' ? customWolfPair(p) : p);
        const idx = pool.findIndex(p => p.citizen === target || p.wolf === target);
        if (idx < 0) throw Error(target);
        const draws = [(idx + 0.25) / pool.length, pool[idx].citizen === target ? 0.1 : 0.9, 0.1];
        const random = Math.random;
        Math.random = () => new Error().stack.split('\n')[2]?.includes('tool-fixes.js') && draws.length ? draws.shift() : random();
        try { document.querySelector('#btn-start-wolf').click(); } finally { Math.random = random; }
      }, topic);
      const words = [];
      for (let i=0; i<3; i++) {
        await page.locator('#btn-reveal-word').click();
        words.push(await page.locator('.the-word').innerText());
        await page.locator('#btn-next-player').click();
      }
      expect(words.filter(w => w === topic)).toHaveLength(2);
      await page.locator('#btn-finish-talk').click();
      await page.locator('.btn-vote-target').nth(words.findIndex(w => w !== topic)).click();
      await page.locator('#btn-open-roles').click();
      await page.locator('#input-wolf-guess').fill(answer);
      await page.locator('#input-wolf-guess').press('Enter');
      await expect(page.locator('#wolf-guess-result-msg')).toContainText(win ? '逆転勝利' : '市民側の勝利');
      await page.locator('#btn-restart-wolf').click();
    }
  });
}

test('同じ読みの検索、人数と場面の組み合わせ、クリア', async ({ page }) => {
  await open(page);
  await page.locator('#discovery-filters summary').click();
  const input = page.locator('#search-input');
  async function ids(q) {
    await input.fill(q);
    await expect(page.locator('#active-filter-summary .condition-chip').filter({hasText:'検索：'+q})).toBeVisible();
    return page.locator('.game-card').evaluateAll(cards => cards.map(c => c.dataset.id));
  }
  const beer = await ids('ビール');
  expect(beer).toContain('word-wolf');
  expect(await ids('麦酒')).toEqual(beer);
  expect(await ids('びーる')).toEqual(beer);
  for (const q of ['しゃんぱん','ｼｬﾝﾊﾟﾝ','ﾜｰﾄﾞｳﾙﾌ']) expect(await ids(q)).toContain('word-wolf');
  expect(await ids('ｉｔｏ')).toContain('ito');
  expect(await ids('あさまでそれせいかい')).toContain('asa-sore');
  const group = await ids('飲み会 2人');
  expect(group.length).toBeGreaterThan(0);
  expect(await ids('２人 飲み会')).toEqual(group);
  await page.locator('#btn-clear-search').click();
  await expect(input).toHaveValue('');
});

test('ポーカーは1人ずつ確認し、選択がそろうまで伏せる',async ({page})=>{
  await open(page,'indian-poker');
  const cards=page.locator('.playing-card');
  for (let i=0;i<2;i++) {
    await expect(cards).toHaveCount(0);
    await expect(page.locator('#btn-poker-open')).toHaveCount(0);
    await page.locator('#poker-reveal').click();
    await expect(cards).toHaveCount(1);
    await page.locator('#poker-hide').click();
  }
  await page.locator('#poker-begin-choices').click();
  await page.locator('#poker-reveal').click();
  await page.locator('#btn-p1-fold').click();
  await expect(cards).toHaveCount(0);
  await expect(page.locator('#tool-mount-point')).not.toContainText('降りた');
  await expect(page.locator('#btn-poker-open')).toHaveCount(0);
  await page.locator('#poker-reveal').click();
  await page.locator('#btn-p2-bet').click();
  await page.locator('#btn-poker-open').click();
  await expect(page.locator('#tool-mount-point')).toContainText('PLAYER 2の不戦勝');
  await page.locator('#btn-poker-next').click();
  await expect(cards).toHaveCount(0);
});

test('数当て、自己紹介、合意回答の入力',async ({page})=>{
  await open(page,'high-and-low-guess');
  for(const value of ['101','2.8','0']) {
    await page.locator('#input-highlow-guess').fill(value);
    await page.locator('#input-highlow-guess').press('Enter');
    await expect(page.locator('.attempt-badge')).toContainText('0回');
  }
  await page.locator('#input-highlow-guess').fill('50');
  await page.locator('#input-highlow-guess').press('Enter');
  await expect(page.locator('.attempt-badge')).toContainText('1回');
  await open(page,'two-truths-one-lie');
  await page.locator('#input-ep1').fill('旅に出た');
  await page.locator('#btn-shuffle-truths').click();
  await expect(page.locator('#input-ep2')).toBeFocused();
  await expect(page.locator('#input-ep1')).toHaveValue('旅に出た');
  await page.locator('#input-ep2').fill('料理した');
  await page.locator('#input-ep3').fill('泳いだ');
  await page.locator('#btn-shuffle-truths').click();
  await expect(page.locator('.btn-check-lie')).toHaveCount(3);
  await open(page,'asa-sore?topic=8');
  await expect(page.locator('#asa-all-kana')).not.toBeChecked();
  await page.locator('#asa-all-kana').check();
  await expect(page.locator('.asa-topic-main')).toHaveText('職業');
  await page.locator('#input-asa-answer').fill('塗師');
  await page.locator('#input-asa-answer').press('Enter');
  await expect(page.locator('.history-a')).toContainText('塗師');
});

test('旧自作問題を補完して保存、再読み込み後に問題と真相を個別に表示',async ({page})=>{
  await open(page,'sea-turtle');
  await page.evaluate(()=>TopicManager.addCustomTopic('sea-turtle','扉を開けたのはなぜ？'));
  await page.reload();
  for (let i = 0; i < 2; i++) await page.locator('#btn-next-q').click();
  await expect(page.locator('.puzzle-num')).toContainText('22 / 22');
  await page.locator('[data-tab="presets"]').click();
  await page.locator('[data-edit-quiz]').click();
  await expect(page.locator('#custom-topic-text')).toHaveValue('扉を開けたのはなぜ？');
  await page.locator('#custom-topic-answer').fill('友達を迎えるため。');
  await page.locator('#custom-topic-form button').click();
  await expect(page.locator('[data-edit-quiz]')).toHaveText('問題を編集');
  await page.reload();
  for (let i = 0; i < 3; i++) await page.locator('#btn-next-q').click();
  await expect(page.locator('.puzzle-num')).toContainText('23 / 23');
  await expect(page.locator('.puzzle-question-box')).toContainText('扉を開けたのはなぜ？');
  await expect(page.locator('#answer-box')).toBeHidden();
  await page.locator('#btn-toggle-answer').click();
  await expect(page.locator('#answer-box')).toContainText('友達を迎えるため。');
});

async function selectMaxWerewolfPlayers(page) {
  const slider = page.locator('#range-ww-players');
  const probe = await slider.evaluateHandle(range => {
    const events = { endOnRange: false, inputOnRange: false };
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    range.addEventListener('keydown', event => { if (event.key === 'End') events.endOnRange = true; }, options);
    range.addEventListener('input', () => { events.inputOnRange = true; }, options);
    return {
      stop: () => controller.abort(),
      read: () => {
        const current = document.getElementById('range-ww-players');
        return { ...events, sameRange: current === range, focused: document.activeElement === current,
          players: current?.valueAsNumber ?? null, max: current?.max ?? null,
          cards: document.getElementById('ww-deck-count')?.textContent ?? null };
      },
    };
  });
  try {
    await slider.press('End');
    await expect(page.locator('#ww-deck-count')).toHaveText('9');
    await expect(slider).toHaveValue('7');
  } catch (error) {
    const state = await probe.evaluate(probe => probe.read()).catch(() => ({ contextLost: true }));
    console.error('人狼の上限人数操作', JSON.stringify(state));
    throw error;
  } finally {
    await probe.evaluate(probe => probe.stop()).catch(() => {});
    await probe.dispose();
  }
}

test('紹介された上限人数で全員に配る',async ({page})=>{
  await open(page,'word-wolf');
  await page.locator('#range-player-count').press('End');
  await page.locator('#btn-start-wolf').click();
  for (let i=1;i<=10;i++) {
    await expect(page.locator('.pass-indicator')).toContainText(i+' / 10');
    await page.locator('#btn-reveal-word').click();
    await page.locator('#btn-next-player').click();
  }
  await expect(page.locator('#btn-finish-talk')).toBeVisible();
  await open(page,'one-night-werewolf');
  await page.clock.install();
  await selectMaxWerewolfPlayers(page);
  await page.locator('#btn-start-ww').click();
  for (let i=1;i<=7;i++) {
    await expect(page.locator('.pass-indicator')).toContainText(i+' / 7');
    await page.locator('#btn-reveal-role').click();
    await page.clock.runFor(2100);
    await page.locator('#btn-next-ww-player').click();
    const skipAbility = page.getByRole('button', { name: 'そのまま進む' });
    if (await skipAbility.isVisible()) await skipAbility.click();
  }
  await expect(page.locator('#btn-ww-finish')).toBeVisible();
});

test('問題文・真相・ヒントと記事のお題を照合する',async ({page})=>{
  await open(page,'sea-turtle');
  for (const [i, clue, answer] of [
    [2,'ザック','仲間が自分で脱いだ'],[4,'野原','パラシュート'],
    [11,'沖','浅瀬'],[12,'手紙','郵便配達員'],[14,'ガラス','金魚'],
  ]) {
    while (!(await page.locator('.puzzle-num').innerText()).includes('問題 '+(i+1)+' /')) {
      await page.locator('#btn-next-q').click();
    }
    await expect(page.locator('.puzzle-title, .puzzle-question-box').filter({hasText:clue}).first()).toBeVisible();
    await expect(page.locator('.puzzle-title')).not.toContainText(/パラシュート|水槽/);
    await page.locator('#btn-toggle-answer').click();
    await expect(page.locator('#answer-box')).toContainText(answer);
  }
  await open(page,'sea-turtle?topic=5');
  await expect(page.locator('.puzzle-question-box')).toContainText('端末');
  await open(page,'ito?topic=14');
  await expect(page.locator('#ito-topic-display')).toContainText('旅行先で使えたら便利な能力');
  await open(page,'word-chain-limit');
  await page.locator('[data-tab="presets"]').click();
  await expect(page.locator('#pane-presets')).toContainText('しろくま ➔ くまのみ ➔ のみもの');
  await open(page,'talk-gacha');
  const light=await page.evaluate(()=>GAMES_DATA.find(g=>g.id==='talk-gacha').presets.filter(p=>p.category==='ライト').map(p=>p.text));
  await page.locator('[data-cat="ライト"]').click();
  for(let i=0;i<=light.length;i++){
    expect(light).toContain((await page.locator('.gacha-text').innerText()).trim());
    await page.locator('#btn-spin-gacha').click();
  }
  await open(page,'katakana-ban');
  await page.locator('[data-tab="rules"]').click();
  await expect(page.locator('#pane-rules')).toContainText('「お肉」は使えます');
  const hints=await page.evaluate(()=>GAMES_DATA.find(g=>g.id==='katakana-ban').presets.map(p=>p.hint));
  expect(new Set(hints).size).toBe(60);
  expect(hints.join('')).not.toMatch(/[ァ-ヶー]/);
});


test('Reflex ignores secondary buttons while preserving primary input', async ({ page, hasTouch }) => {
  await open(page, 'duel-reflex');
  const time = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime()+1000));
  const score = p => page.locator('#duel-p'+p+'-area .duel-score');
  const input = page.locator('#duel-p1-area');
  const press = loc => hasTouch ? loc.tap() : loc.click();
  await press(page.locator('#btn-duel-start'));
  await expect(page.locator('.duel-container')).toHaveClass(/waiting/);
  await input.click({button:'right'});
  await expect(score(2)).toContainText('0 / 3');
  await press(input);
  await expect(score(2)).toContainText('1 / 3');
  await page.clock.fastForward(1100);
  await page.clock.fastForward(4000);
  await expect(page.locator('.duel-container')).toHaveClass(/go/);
  await input.click({button:'middle'});
  await expect(score(1)).toContainText('0 / 3');
  await press(input);
  await expect(score(1)).toContainText('1 / 3');
});


test('Mash duel ignores secondary clicks and preserves normal input', async ({ page, hasTouch }) => {
  await open(page, 'duel-mash');
  const time = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time});
  await page.clock.pauseAt(new Date(time.getTime()+1000));
  const press = loc => hasTouch ? loc.tap() : loc.click();
  await press(page.locator('#btn-mash-start'));
  for (const player of [1, 2]) {
    const input = page.locator('#mash-p'+player+'-btn');
    const count = input.locator('.mash-count');
    await input.click({button:'right'});
    await input.click({button:'middle'});
    await expect(count).toContainText('0');
    await press(input);
    await expect(count).toContainText('1');
  }
});


test('Asa-sore preserves an unsaved answer when changing timer duration', async ({ page }) => {
  await open(page, 'asa-sore');
  const field = page.locator('#input-asa-answer');
  const topic = await page.locator('.asa-topic-main').innerText();
  await field.fill('テストの回答');
  await page.locator('[data-asa-sec="30"]').click();
  await expect(field).toHaveValue('テストの回答');
  await expect(page.locator('.asa-topic-main')).toHaveText(topic);
  await expect(page.locator('.asa-timer-num')).toContainText('30');
  await page.locator('[data-asa-sec="60"]').click();
  await expect(field).toHaveValue('テストの回答');
  await page.locator('#btn-save-asa-answer').click();
  await expect(page.locator('.history-a').first()).toHaveText('テストの回答');
  await page.locator('#btn-asa-next-round').click();
  await expect(field).toHaveValue('');
  await expect(page.locator('.history-a').first()).toHaveText('テストの回答');
});


test('Word Wolf deadline follows elapsed time through pause and resume', async ({ page }) => {
  await open(page, 'word-wolf');
  const now = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:now});
  await page.clock.pauseAt(new Date(now.getTime()+1000));
  await page.locator('[data-time="120"]').click();
  await page.locator('#btn-start-wolf').click();
  for (let i=0;i<4;i++) {
    await expect(page.locator('.the-word')).toBeHidden();
    await page.locator('#btn-reveal-word').click();
    await expect(page.locator('.the-word')).toBeVisible();
    await page.locator('#btn-next-player').click();
  }
  const timer=page.locator('#wolf-timer-display');
  const seconds=async()=> (await timer.innerText()).split(':').reduce((a,b)=>a*60+Number(b),0);
  expect(await seconds()).toBe(120);
  await page.clock.fastForward(75000);
  expect(await seconds()).toBe(45);
  await page.locator('#btn-toggle-timer').click();
  await page.clock.fastForward(20000);
  expect(await seconds()).toBe(45);
  await page.locator('#btn-toggle-timer').click();
  await page.clock.fastForward(45000);
  await expect(page.locator('.vote-instruction')).toBeVisible();
  await expect(page.locator('.btn-vote-target')).toHaveCount(4);
  await page.locator('.btn-vote-target').first().click();
  await page.locator('#btn-open-roles').click();
  const skip=page.locator('#btn-skip-wolf-guess');
  if(await skip.isVisible()) await skip.click();
  await expect(page.locator('.roles-list .role-item')).toHaveCount(4);
  await page.locator('#btn-restart-wolf').click();
  await expect(page.locator('#btn-start-wolf')).toBeVisible();
});


test('Mash replay ready screen clears the previous counts', async ({ page, hasTouch }) => {
  await open(page, 'duel-mash');
  const now = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:now});
  await page.clock.pauseAt(new Date(now.getTime()+1000));
  const press = l => hasTouch ? l.tap() : l.click();
  await press(page.locator('#btn-mash-start'));
  await press(page.locator('#mash-p1-btn'));
  await press(page.locator('#mash-p1-btn'));
  await press(page.locator('#mash-p2-btn'));
  await page.clock.fastForward(16000);
  await press(page.locator('#btn-mash-retry'));
  await expect(page.locator('#btn-mash-start')).toBeVisible();
  await expect(page.locator('#mash-p1-btn .mash-count')).toContainText('0');
  await expect(page.locator('#mash-p2-btn .mash-count')).toContainText('0');
});


test('Color duel replay resets both scores and the prior question', async ({ page }) => {
  await open(page, 'duel-color');
  await page.evaluate(()=> {Math.random=()=>0.91;});
  await page.locator('#btn-color-start').click();
  for(let i=0;i<5;i++) await page.locator('#btn-p1-yes').click();
  await expect(page.locator('#btn-color-retry')).toBeVisible();
  await page.locator('#btn-color-retry').click();
  await expect(page.locator('#btn-color-start')).toBeVisible();
  await expect(page.locator('.duel-score')).toHaveText(['スコア: 0 / 5','スコア: 0 / 5']);
  await expect(page.locator('.color-target-word')).toHaveCount(0);
  await page.locator('#btn-color-start').click();
  await expect(page.locator('.color-target-word')).toHaveCount(2);
});
