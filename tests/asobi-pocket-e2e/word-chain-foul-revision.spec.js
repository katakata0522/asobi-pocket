import {test,expect} from '@playwright/test';
import {acceptGameExits} from './game-navigation';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await acceptGameExits(page);await page.goto('./?asobi_test=1#game/word-chain-limit');
});
for(const sec of [3,5,10])for(const foulType of ['manual','duplicate','ends-n']){
test('word chain pending rule draw does not erase a pre-deadline foul '+sec+' '+foulType,async({page})=>{
 await page.locator('[data-timer-sec="'+sec+'"]').click();await page.locator('#chain-word-details summary').click();
 const input=async(word)=>{await page.locator('#chain-word').fill(word);await page.locator('#chain-word-form').dispatchEvent('submit',{bubbles:true,cancelable:true});};
 if(foulType==='duplicate')await input('\u308a\u3059');
 const now=new Date('2026-12-23T00:00:00Z');await page.clock.install({time:now});await page.clock.pauseAt(new Date(now.getTime()+60000));await page.locator('#btn-timer-toggle').dispatchEvent('click');
 await page.locator('#btn-next-rule').dispatchEvent('click');await page.clock.runFor(200);
 if(foulType==='manual')await page.locator('#btn-chain-foul').dispatchEvent('click');
 else await input(foulType==='duplicate'?'\u308a\u3059':'\u308a\u3093\u3054\u3051\u3093');
 const card=page.locator('#word-chain-result');await expect(card).toBeVisible();const before=await card.innerText();
 await page.clock.runFor(700);await expect(card).toBeVisible();await expect(card).toHaveText(before);
 await page.locator('#btn-chain-next-round').dispatchEvent('click');await expect(card).toHaveCount(0);
 await expect(page.locator('#word-chain-timer')).toHaveText(sec+'\u79d2');
});
}
test('word chain explicit rule draw after a finished round still clears it',async({page})=>{
 const now=new Date('2026-12-23T00:00:00Z');await page.clock.install({time:now});await page.clock.pauseAt(new Date(now.getTime()+60000));
 await page.locator('#btn-chain-foul').dispatchEvent('click');await expect(page.locator('#word-chain-result')).toBeVisible();
 await page.locator('#btn-next-rule').dispatchEvent('click');await page.clock.runFor(650);await expect(page.locator('#word-chain-result')).toHaveCount(0);
});
