import { useSingleLink } from './game-navigation';
import {test,expect} from '@playwright/test';
import {acceptGameExits} from './game-navigation';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await acceptGameExits(page);
});
const open=page=>page.goto('./?asobi_test=1#game/word-chain-limit');
async function prepare(page,secs){
 await open(page);
 await page.locator('[data-timer-sec="'+secs+'"]').click();
 const now=new Date('2026-12-23T00:00:00Z');
 await page.clock.install({time:now});
 await page.clock.pauseAt(new Date(now.getTime()+60000));
 await page.locator('#btn-timer-toggle').dispatchEvent('click');
}
for(const secs of [3,5,10]){
 test('word chain delayed rule-change cannot erase expiry '+secs,async({page})=>{
  await prepare(page,secs);
  await page.clock.runFor(secs*1000-300);
  await page.locator('#btn-next-rule').dispatchEvent('click');
  await page.clock.fastForward(650);
  await expect(page.locator('#word-chain-result')).toContainText('制限時間（'+secs+'秒）オーバーでアウト');
  await expect(page.locator('#word-chain-timer')).toHaveText('0秒');
  await page.clock.runFor(2000);
  await expect(page.locator('#word-chain-result')).toBeVisible();
  await page.locator('#btn-chain-next-round').dispatchEvent('click');
  await expect(page.locator('#word-chain-timer')).toHaveText(secs+'秒');
  await page.locator('#btn-timer-toggle').dispatchEvent('click');
  await page.clock.runFor(1000);
  await expect(page.locator('#word-chain-timer')).toHaveText((secs-1)+'秒');
 });
 test('word chain deadline guards in real DOM '+secs,async({page})=>{
  for(const selector of ['#btn-timer-toggle','[data-timer-sec="10"]','#btn-timer-stop','#chain-word-form','#btn-chain-foul']){
   await prepare(page,secs);
   await page.evaluate(({selector,secs})=>{
    const original=Date.now;
    Date.now=()=>original()+secs*1000;
    try{
      const target=document.querySelector(selector);
      if(selector==='#chain-word-form'){
        document.querySelector('#chain-word').value='りんご';
        target.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
      }else target.click();
    }finally{Date.now=original;}
   },{selector,secs});
   await expect(page.locator('#word-chain-result')).toContainText('制限時間（'+secs+'秒）オーバーでアウト');
   if(selector==='#chain-word-form')await expect(page.locator('#chain-word-list')).toHaveText('');
  }
 });
}
test('word chain preserves native word validation and log tools',async({page})=>{
 await open(page);
  await useSingleLink(page);
 await page.locator('#chain-word-details summary').click();
 const record=async(word)=>{
   const field=page.locator('#chain-word');
   await field.fill(word);
   await field.press('Enter');
 };
 const list=page.locator('#chain-word-list');
 await record('りんご');
 await expect(list).toHaveText('りんご');
 await record('バナナ');await expect(list).toHaveText('りんご');
 await record('ゴリラ');await expect(list).toHaveText('りんご → ゴリラ');
 await record('らっぱ');await expect(list).toHaveText('りんご → ゴリラ → らっぱ');
 await page.locator('#chain-undo').click();await expect(list).toHaveText('りんご → ゴリラ');
 await record('らいおん');await expect(page.locator('#word-chain-result')).toContainText('「ん」で終わる言葉');
 await page.locator('#btn-chain-next-round').click();
 await page.locator('#chain-clear').click();await expect(list).toHaveText('');
 await record('コーヒー');await record('ひまわり');
 await expect(list).toHaveText('コーヒー → ひまわり');
});
