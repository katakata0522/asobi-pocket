import {test,expect} from '@playwright/test';
import {acceptGameExits} from './game-navigation';
test.beforeEach(async({page,baseURL})=>{const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await acceptGameExits(page)});
for(const mode of ['detail','modal']){
 test('ミッション達成後は抽選結果を保持する '+mode,async({page})=>{
  await page.goto('./?asobi_test=1#game/'+(mode==='detail'?'batsu-roulette':'ten-seconds'));
  if(mode==='modal'){await page.locator('#btn-detail-menu').click();await page.locator('#btn-menu-batsu').click()}
  const t=page.locator(mode==='detail'?'#tool-mount-point':'#batsu-modal-mount');
  const mission=t.locator('#batsu-text');await expect(mission).toBeVisible();
  const now=new Date('2026-12-23T00:00:00Z');await page.clock.install({time:now});await page.clock.pauseAt(new Date(now.getTime()+60000));
  for(const cat of ['all','演技','ミニチャレンジ']){
   await t.locator('[data-batsu-category="'+cat+'"]').dispatchEvent('click');
   await page.evaluate(()=>{Math.random=()=>0.025});await t.locator('#btn-spin-batsu').dispatchEvent('click');await page.clock.runFor(80);
   const chosen=await mission.innerText();
   await t.locator('#btn-batsu-done').dispatchEvent('click');
   await page.evaluate(()=>{Math.random=()=>0.825});await page.clock.runFor(1600);
   await expect(mission).toHaveText(chosen);
   await expect(t.locator('#batsu-box')).not.toHaveClass(/spinning/);
   await t.locator('#btn-batsu-pass').dispatchEvent('click');await expect(mission).toBeVisible();
   await t.locator('#btn-spin-batsu').dispatchEvent('click');await page.clock.runFor(1280);await expect(t.locator('#batsu-box')).not.toHaveClass(/spinning/);
  }
  if(mode==='modal'){await t.locator('#btn-spin-batsu').dispatchEvent('click');await page.locator('#btn-close-batsu-modal').dispatchEvent('click');await page.clock.runFor(1600);await expect(page.locator('#modal-batsu-roulette')).toBeHidden()}
 });
}
