import { useSingleLink } from './game-navigation';
import { test, expect } from '@playwright/test';

const open = (page,id) => page.goto('./?asobi_test=1' + (id ? '#game/'+id : ''));
const base = locator => locator.evaluate(el => window.AsobiFurigana.baseText(el).trim());
async function toggle(page, home = false) {
  const menu = page.locator(home ? '#btn-open-settings' : '#btn-detail-menu');
  await menu.click();
  await page.locator('label.toggle-switch').filter({has: page.locator('#setting-kids-toggle')}).click();
  await page.locator('#btn-close-settings').click();
  await expect(menu).toBeFocused();
}
async function titleRuby(locator, expected) {
  await expect(locator.locator('rt').first()).toBeAttached();
  if (expected !== undefined) await expect.poll(()=>base(locator)).toBe(expected);
  expect(await locator.getAttribute('data-furigana-ui')).toBe(await base(locator));
}
test.beforeEach(async ({page}) => {
  await page.route('https://**', route=>route.abort());
});

test('今日のお題と定番7本の名称にふりがな、ランダムなお題本文は除外', async ({page}) => {
  await open(page);
  const label = page.locator('#spotlight-game');
  const prompt = page.locator('#spotlight-prompt');
  const oldLabel = await label.textContent();
  const oldPrompt = await prompt.textContent();
  await toggle(page,true);
  await titleRuby(label,oldLabel);
  await expect(prompt).toHaveText(oldPrompt);
  await expect(prompt.locator('rt')).toHaveCount(0);
  expect(await prompt.getAttribute('data-furigana-ui')).toBeNull();
  for(let i=0;i<6;i++) {
    await page.locator('#btn-spotlight-next').click();
    await titleRuby(label);
    await expect(prompt.locator('rt')).toHaveCount(0);
  }
  await page.locator('#btn-toggle-classic-rules').click();
  const names=page.locator('.classic-rule-title');
  await expect(names).toHaveCount(7);
  const before=await names.evaluateAll(nodes=>nodes.map(n=>window.AsobiFurigana.baseText(n)));
  for(const name of await names.all()) await titleRuby(name);
  await toggle(page,true);
  await expect(names.locator('rt')).toHaveCount(0);
  expect(await names.allTextContents()).toEqual(before);
});

test('おすすめ3ゲームの名前とカード操作を保つ', async ({page}) => {
  await open(page,'ito');
  await toggle(page);
  const cards=page.locator('#recommend-grid .recommend-card');
  await expect(cards).toHaveCount(3);
  const before=await cards.evaluateAll(nodes=>nodes.map(n=>({
    name:window.AsobiFurigana.baseText(n.querySelector('.rec-title')),
    aria:n.getAttribute('aria-label')
  })));
  for(const card of await cards.all()) await titleRuby(card.locator('.rec-title'));
  await toggle(page);
  await expect(cards.locator('.rec-title rt')).toHaveCount(0);
  expect(await cards.evaluateAll(nodes=>nodes.map(n=>({
    name:n.querySelector('.rec-title').textContent,
    aria:n.getAttribute('aria-label')
  })))).toEqual(before);
});

test('即決ルーレットは回転中には注釈せず、確定ゲームの名称と説明を注釈する', async ({page}) => {
  await page.clock.install();
  await open(page);
  await toggle(page,true);
  await page.locator('#btn-hero-roulette').click();
  const box=page.locator('#roulette-result-box');
  const title=page.locator('#roulette-result-title');
  const desc=page.locator('#roulette-result-catch');
  await page.locator('#btn-spin-roulette').click();
  await page.clock.runFor(240);
  await expect(box).toHaveClass(/\bspinning\b/);
  await expect(title.locator('rt')).toHaveCount(0);
  await expect(desc.locator('rt')).toHaveCount(0);
  await page.clock.runFor(1800);
  await expect(box).not.toHaveClass(/\bspinning\b/);
  await titleRuby(title);
  await titleRuby(desc);
  await expect(page.locator('#btn-roulette-go')).toBeVisible();
  await page.locator('#btn-spin-roulette').click();
  await page.clock.runFor(240);
  await expect(title.locator('rt')).toHaveCount(0);
  await expect(desc.locator('rt')).toHaveCount(0);
  await page.clock.runFor(1800);
  await titleRuby(title);
  await titleRuby(desc);
});

test('3秒診断の推薦タイトル・説明と再提案を注釈する', async ({page}) => {
  await open(page);
  await toggle(page,true);
  await page.locator('#btn-hero-concierge').click();
  await page.locator('#btn-concierge-submit').click();
  const title=page.locator('#concierge-res-title'),desc=page.locator('#concierge-res-catch');
  await titleRuby(title);
  await titleRuby(desc);
  const prior=await base(title);
  const reroll=page.locator('#btn-concierge-reroll');
  await expect(reroll).toBeEnabled();
  await reroll.click();
  await titleRuby(title);
  await titleRuby(desc);
  expect(await base(title)).not.toBe(prior);
});

test('通知の固定文だけを注釈し、ユーザー由来の文字列は変更しない', async ({page}) => {
  await page.clock.install();
  await open(page,'word-chain-limit');
  await toggle(page);
  await useSingleLink(page);
  await page.locator('#chain-word-details summary').click();
  const word=page.locator('#chain-word');
  await word.fill('りす');
  await word.press('Enter');
  await word.fill('かめ');
  await word.press('Enter');
  const message=page.locator('#toast-container .toast-bubble').last();
  await expect(message).toHaveText('前の言葉の最後「す」から始まる言葉を入れてください');
  await expect(message.locator('rt')).toHaveCount(0);
  expect(await message.getAttribute('data-furigana-ui')).toBeNull();
  await word.fill('りす');
  await word.press('Enter');
  const fixed=page.locator('#toast-container .toast-bubble[data-furigana-ui="もう使った言葉です（重複アウト）"]');
  await titleRuby(fixed,'もう使った言葉です（重複アウト）');
  const sub=page.locator('.result-subline');
  await expect(sub).toHaveText('「りす」：もう使った言葉です（重複アウト）');
  await expect(sub.locator('rt')).toHaveCount(0);
  expect(await sub.getAttribute('data-furigana-ui')).toBeNull();
  await page.clock.runFor(3200);
  await expect(fixed).toHaveCount(0);
});

test('指置きPCクリック抽選の内部数値通知だけを注釈する', async ({page}) => {
  await page.clock.install();
  await open(page,'finger-roulette');
  await toggle(page);
  const area=page.locator('#touch-area');
  await area.scrollIntoViewIfNeeded();
  const box=await area.boundingBox();
  if(!box) throw new Error('抽選エリアが見つかりません');
  // Desktop-equivalent pointer path; this is not physical multi-touch certification.
  await area.click({position:{x:30,y:30}});
  await area.click({position:{x:Math.floor(box.width)-30,y:30}});
  await page.clock.runFor(2400);
  const notice=page.locator('#toast-container .toast-bubble[data-furigana-pattern="finger-result"]');
  await expect(notice.locator('rt').first()).toBeAttached();
  await expect.poll(()=>base(notice)).toBe('2人から1人を決定しました');
  expect(await notice.getAttribute('data-furigana-ui')).toBeNull();
});

test('今日のお題は5種類を切り替えても名称・本文・リンクが同じ選択を指す', async ({page}) => {
  await open(page);
  await toggle(page,true);
  const expectedIds=['ito','asa-sore','talk-gacha','katakana-ban','sea-turtle'];
  // Select actual entries via the production picker, changing only its test RNG.
  await page.evaluate(() => {
    const original = window.GameResult.pickSpotlightTopic;
    window.GameResult.pickSpotlightTopic = (games, options={}) => {
      const pool = window.GameResult.collectSpotlightTopics(games);
      const candidates = options.excludeKey && pool.length > 1 ? pool.filter(x=>x.key!==options.excludeKey) : pool;
      const i = candidates.findIndex(x=>x.gameId===window.__dotFuriganaSpotlightId);
      if (i < 0) throw new Error('Missing expected spotlight game');
      const pick = original(games,{...options,rng:()=> (i+0.5)/candidates.length});
      window.__dotFuriganaSpotlightExpected = pick;
      return pick;
    };
  });
  const label=page.locator('#spotlight-game'),prompt=page.locator('#spotlight-prompt'),link=page.locator('#btn-spotlight-play');
  for (const id of [...expectedIds,...expectedIds.slice().reverse()]) {
    await page.evaluate(id=>{window.__dotFuriganaSpotlightId=id},id);
    await page.locator('#btn-spotlight-next').click();
    const pick=await page.evaluate(()=>window.__dotFuriganaSpotlightExpected);
    expect(pick.gameId).toBe(id);
    await titleRuby(label,pick.gameLabel);
    await expect(prompt).toHaveText(pick.prompt);
    await expect(prompt.locator('rt')).toHaveCount(0);
    await expect(link).toHaveAttribute('href','#game/'+id+'?spotlight='+pick.presetIndex);
    await expect(link).toHaveAttribute('aria-label',pick.gameLabel+'でこのお題を遊ぶ');
  }
  const final=await page.evaluate(()=>window.__dotFuriganaSpotlightExpected);
  await toggle(page,true);
  await expect(label.locator('rt')).toHaveCount(0);
  await expect(label).toHaveText(final.gameLabel);
  await expect(prompt).toHaveText(final.prompt);
});

test('読みの別名は名称全体の読みと混同しない', async ({page}) => {
  // Check the actual detail entry point in addition to dictionary fixture tests.
  await open(page,'word-wolf');
  await toggle(page);
  const title=page.locator('.detail-compact-title');
  const readings=async locator=>locator.evaluate(el=>[...el.querySelectorAll('ruby')].map(r=>({
    base:[...r.childNodes].filter(n=>!['RT','RP'].includes(n.nodeName)).map(n=>n.textContent).join(''),
    reading:r.querySelector('rt')?.textContent
  })));
  const titleBase=locator=>locator.evaluate(el=>{const copy=el.cloneNode(true);copy.querySelectorAll('ruby > rt, ruby > rp').forEach(node=>node.remove());return copy.textContent.trim();});
  await expect.poll(()=>titleBase(title)).toBe('ワードウルフ (Word Wolf)');
  await expect.poll(()=>readings(title)).toContainEqual({base:'ワードウルフ',reading:'わーどうるふ'});
  expect((await readings(title)).some(x=>x.base.includes('Word Wolf'))).toBe(false);
  await open(page,'ping-pong-pang');
  const pingTitle=page.locator('.detail-compact-title');
  await expect.poll(()=>titleBase(pingTitle)).toBe('ピンポンパンゲーム');
  await expect.poll(()=>readings(pingTitle)).toContainEqual({base:'ピンポンパンゲーム',reading:'ぴんぽんぱんげーむ'});
  await toggle(page);
  await expect(pingTitle.locator('rt')).toHaveCount(0);
  await expect(pingTitle).toHaveText('ピンポンパンゲーム');
});
