import { test, expect } from '@playwright/test';
const open=(page,id)=>page.goto('./?asobi_test=1#game/'+id);
const base=locator=>locator.evaluate(el=>window.AsobiFurigana.baseText(el).trim());
async function toggle(page){
  await page.locator('#btn-detail-menu').click();
  await page.locator('label.toggle-switch').filter({has:page.locator('#setting-kids-toggle')}).click();
  await page.locator('#btn-close-settings').click();
}
test.beforeEach(async({page})=>page.route('https://**',route=>route.abort()));
test('連打中に固定ラベルのルビを作り直さずカウントと勝敗を保つ',async({page})=>{
  await page.clock.install();
  await open(page,'duel-mash');
  await toggle(page);
  await page.locator('#btn-mash-start').click();
  const counts=page.locator('.mash-count');
  await expect(counts.locator('rt')).toHaveCount(2);
  const out=await page.evaluate(async()=>{
    const a=document.querySelector('#mash-p1-btn'),b=document.querySelector('#mash-p2-btn');
    const prefixes=[...document.querySelectorAll('.mash-count [data-furigana-ui]')];
    const before=prefixes.map(el=>el.querySelector('ruby'));
    let mutations=0;
    const observer=new MutationObserver(records=>{mutations+=records.length});
    prefixes.forEach(el=>observer.observe(el,{subtree:true,childList:true,characterData:true}));
    for(let i=0;i<120;i++){
      (i%2===0?a:b).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,pointerType:'mouse'}));
      await Promise.resolve();
    }
    await Promise.resolve();
    observer.disconnect();
    return{mutations,unchanged:prefixes.every((el,i)=>el.querySelector('ruby')===before[i]),counts:[...document.querySelectorAll('.mash-count')].map(el=>window.AsobiFurigana.baseText(el))};
  });
  expect(out).toEqual({mutations:0,unchanged:true,counts:['連打数: 60','連打数: 60']});
  await page.clock.runFor(15000);
  expect(await base(page.locator('.result-headline'))).toBe('引き分け');
  const result=page.locator('.result-metric-value');
  expect(await result.evaluateAll(nodes=>nodes.map(n=>window.AsobiFurigana.baseText(n)))).toEqual(['60回','60回']);
});
test('ピンポンパンの手動進行は回数の数字だけを変更する',async({page})=>{
  await open(page,'ping-pong-pang');
  await toggle(page);
  await page.locator('#pingpong-options summary').click();
  const suffix=page.locator('.pingpong-combo [data-furigana-ui="回"]');
  await expect(suffix.locator('rt')).toHaveCount(1);
  const initial=await page.locator('.pingpong-combo-value').textContent();
  const original=await suffix.elementHandle();
  await page.locator('#btn-pingpong-next').click();
  await page.locator('#btn-pingpong-next').click();
  expect(await page.locator('.pingpong-combo-value').textContent()).toBe(String(Number(initial)+2));
  expect(await original.evaluate(el=>el.isConnected)).toBe(true);
  await expect(suffix.locator('rt')).toHaveCount(1);
});
