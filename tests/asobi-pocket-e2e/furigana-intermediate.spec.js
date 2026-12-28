import { test, expect } from '@playwright/test';
const open = (page,id) => page.goto('./?asobi_test=1#game/'+id);
const base=locator=>locator.evaluate(el=>window.AsobiFurigana.baseText(el).trim());
async function toggle(page) {
  const menu=page.locator('#btn-detail-menu');
  await menu.click();
  await page.locator('label.toggle-switch').filter({has:page.locator('#setting-kids-toggle')}).click();
  await page.locator('#btn-close-settings').click();
  await expect(menu).toBeFocused();
}
async function ruby(locator, expected) {
  await expect(locator.locator('rt').first()).toBeAttached();
  if(expected!==undefined) await expect.poll(()=>base(locator)).toBe(expected);
}
async function untouched(locator) {
  await expect(locator.locator('rt')).toHaveCount(0);
  expect(await locator.evaluate(el=>!el.hasAttribute('data-furigana-ui') && !el.hasAttribute('data-furigana-pattern') && !el.hasAttribute('data-furigana-choices'))).toBe(true);
}
test.beforeEach(async ({page})=>page.route('https://**',route=>route.abort()));

test('itoの手渡し中は固定案内だけを注釈し、プレイヤーの名前・秘密の数字を変えない',async({page})=>{
  await open(page,'ito');
  await toggle(page);
  await page.locator('.player-custom-accordion summary').click();
  await page.locator('#ito-player-inputs input[data-idx="0"]').fill('保存');
  await page.locator('#btn-start-ito').click();
  const heading=page.locator('.passing-name-call');
  await ruby(heading,'次は「保存」さんへ渡してください');
  await expect(heading.locator('.highlight-name')).toHaveText('保存');
  await untouched(heading.locator('.highlight-name'));
  await expect(page.locator('[data-furigana-pattern="confirmation-count"] rt').first()).toBeAttached();
  await ruby(page.locator('#secret-card-box'),'自分の数字をこっそり確認');
  await page.locator('#secret-card-box').click();
  const value=page.locator('#ito-card-revealed .card-large-number').first();
  const number=await value.textContent();
  await untouched(value);
  await toggle(page);
  await expect(value).toHaveText(number);
  await expect(page.locator('#ito-card-revealed')).toBeVisible();
  await toggle(page);
  await expect(value).toHaveText(number);
  await ruby(page.locator('#btn-ito-next-person'),'次の人へ渡す');
});

test('対面インディアンポーカーの三局で固定進行・勝敗・優勝を注釈する',async({page})=>{
  await open(page,'indian-poker');
  await toggle(page);
  for(let round=1;round<=3;round++){
    await ruby(page.locator('.tool-title'),'対面インディアンポーカー　第'+round+'局 / 3');
    for(let p=1;p<=2;p++){
      await ruby(page.locator('#poker-reveal'),'自分だけで確認する');
      await page.locator('#poker-reveal').click();
      await expect(page.locator('[data-furigana-pattern="poker-opponent"] rt').first()).toBeAttached();
      await expect(page.locator('.card-rank rt')).toHaveCount(0);
      await page.locator('#poker-hide').click();
    }
    await page.locator('#poker-begin-choices').click();
    await page.locator('#poker-reveal').click();
    await page.locator(round===1?'#btn-p1-fold':'#btn-p1-bet').click();
    await page.locator('#poker-reveal').click();
    await page.locator('#btn-p2-fold').click();
    await page.locator('#btn-poker-open').click();
    await ruby(page.locator('.result-eyebrow'),round===3?'3局決着':'第'+round+'局の結果');
    await ruby(page.locator('.result-headline'),round===1?'両者フォールド（引き分け）':'P2が降りたため、PLAYER 1の不戦勝');
    await untouched(page.locator('.result-subline'));
    if(round<3)await page.locator('#btn-poker-next').click();
  }
  await ruby(page.locator('#poker-champion'),'3局の結果：PLAYER 1 の優勝');
});

test('人狼の夜確認カウント・投票ルール・固定結果を注釈し、役職・交換結果は保つ',async({page})=>{
  await page.clock.install();
  await open(page,'one-night-werewolf');
  await toggle(page);
  await page.locator('#btn-start-ww').click();
  for(let player=0;player<4;player++){
    await page.locator('#btn-reveal-role').click();
    const secret=page.locator('#secret-role-card .the-word');
    await expect(secret).toBeVisible();
    await untouched(secret);
    const next=page.locator('#btn-next-ww-player');
    await expect(next.locator('rt').first()).toBeAttached();
    const seer=page.locator('#btn-seer-center');
    if(await seer.isVisible()){
      await seer.click();
      await untouched(page.locator('#seer-result-area'));
    }
    const robber=page.locator('.btn-rob').first();
    if(await robber.isVisible()){
      await robber.click();
      await untouched(page.locator('#robber-result-area'));
    }
    await page.clock.runFor(1700);
    await expect(next).toBeEnabled();
    await expect(next.locator('rt').first()).toBeAttached();
    await next.click();
  }
  await page.locator('#btn-ww-finish').click();
  await ruby(page.locator('.ww-votes legend'),'最多票の人を選択（同票は複数可）');
  const ruleLines=page.locator('.topic-box span[data-furigana-ui]').filter({hasText:/^・/});
  await expect(ruleLines).toHaveCount(4);
  for(const line of await ruleLines.all())await expect(line.locator('rt').first()).toBeAttached();
  await page.locator('#ww-peace').check();
  await page.locator('#btn-open-ww-result').click();
  await expect(page.locator('#ww-verdict rt').first()).toBeAttached();
  await ruby(page.locator('.result-subline'),'全員1票のため、処刑なし');
  await expect(page.locator('.roles-list .role-player rt, .roles-list .role-icon rt, .roles-list .role-word rt')).toHaveCount(0);
});

test('20の扉の確認ダイアログで固定文を読め、取消・確定と再移動を保つ',async({page})=>{
  await open(page,'twenty-questions');
  await toggle(page);
  await page.locator('#btn-draw-secret').click();
  await page.locator('#btn-log-yes').click();
  const remaining=page.locator('#twenty-count-number');
  await expect(remaining).toHaveText('19 / 20');
  const draw=page.locator('#btn-draw-secret');
  await draw.click();
  const modal=page.locator('#asobi-inline-confirm-modal');
  await expect(modal).toBeVisible();
  await ruby(modal.locator('#asobi-confirm-title'),'新しいお題に切り替えますか？');
  await ruby(modal.locator('.modal-body p'),'現在の回答履歴をリセットして、新しいお題を引きます。');
  await ruby(modal.locator('[data-confirm-choice="cancel"]'),'続ける');
  await ruby(modal.locator('[data-confirm-choice="ok"]'),'切り替える');
  await modal.locator('[data-confirm-choice="cancel"]').click();
  await expect(modal).toHaveCount(0);
  await expect(remaining).toHaveText('19 / 20');
  await expect(draw).toBeFocused();
  await draw.click();
  await modal.locator('[data-confirm-choice="ok"]').click();
  await expect(modal).toHaveCount(0);
  await expect(remaining).toHaveText('20 / 20');
});
