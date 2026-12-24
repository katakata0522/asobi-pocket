import { test, expect } from '@playwright/test';
import { acceptGameExits } from './game-navigation';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await acceptGameExits(page);
});

async function enterDuel(page){
  await page.goto('./?asobi_test=1#game/ng-word');
  for(let i=0;i<2;i++){
    await expect(page.locator('.ng-p-word')).toHaveCount(0);
    await page.locator('#ng-reveal').click();
    await expect(page.locator('.ng-p-word')).toBeVisible();
    await page.locator('#ng-hide').click();
  }
  await expect(page.locator('.ng-p-word')).toHaveCount(0);
  const epoch=new Date('2026-12-23T00:00:00Z');
  await page.clock.install({time:epoch});
  await page.clock.pauseAt(new Date(epoch.getTime()+60000));
  await page.locator('#btn-duel-timer-toggle').dispatchEvent('click');
}

test('NG word timer follows elapsed milliseconds across pause and resume',async({page})=>{
  await enterDuel(page);
  const timer=page.locator('#duel-ng-timer');
  await page.clock.fastForward(75500);
  await expect(timer).toHaveText('1:45');
  await page.locator('#btn-duel-timer-toggle').dispatchEvent('click');
  await page.clock.fastForward(30000);
  await expect(timer).toHaveText('1:45');
  await page.locator('#btn-duel-timer-toggle').dispatchEvent('click');
  await page.clock.runFor(500);
  await expect(timer).toHaveText('1:44');
  await page.clock.fastForward(104000);
  await expect(page.getByText('時間切れ・引き分け',{exact:true})).toBeVisible();
  await expect(page.locator('#btn-p1-said')).toBeDisabled();
  await expect(page.locator('#btn-p2-said')).toBeDisabled();
  await page.locator('#btn-ng-duel-next').dispatchEvent('click');
  await expect(page.locator('#ng-reveal')).toBeVisible();
});

for(const action of ['#btn-p1-said','#btn-p2-said','#btn-duel-timer-toggle','#btn-duel-timer-reset','[data-ngmode="gacha"]']){
  test('NG word late action cannot hide draw '+action,async({page})=>{
    await enterDuel(page);
    // Only elapsed reading is offset for this DOM action, without running a timer callback.
    await page.evaluate(action=>{
      const original=Object.getOwnPropertyDescriptor(performance,'now');
      const native=performance.now.bind(performance);
      Object.defineProperty(performance,'now',{configurable:true,value:()=>native()+180000});
      try{document.querySelector(action).click();}
      finally{if(original)Object.defineProperty(performance,'now',original);else delete performance.now;}
    },action);
    if(action.includes('gacha')) await page.locator('[data-ngmode="duel"]').dispatchEvent('click');
    await expect(page.getByText('時間切れ・引き分け',{exact:true})).toBeVisible();
    await expect(page.locator('#btn-p1-said')).toBeDisabled();
    await expect(page.locator('#btn-p2-said')).toBeDisabled();
    await page.clock.fastForward(10000);
    await expect(page.getByText('時間切れ・引き分け',{exact:true})).toBeVisible();
  });
}
