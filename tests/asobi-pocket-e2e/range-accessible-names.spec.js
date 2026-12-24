import {test,expect} from '@playwright/test';
const routes=[['ito','range-ito-players'],['word-wolf','range-player-count'],['one-night-werewolf','range-ww-players'],['ng-word','range-ng-gacha-count'],['stand-up-game','range-standup-players'],['takenoko-nyokki','range-takenoko'],['rhythm-box','range-yamanote-bpm'],['yamanote-game','range-yamanote-bpm']];
for(const [id,sliderId] of routes)test('range has the existing visible label as accessible name '+id,async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/'+id);
 if(id==='ng-word')await page.locator('[data-ngmode="gacha"]').click();
 const name=sliderId==='range-yamanote-bpm'?'\u30c6\u30f3\u30dd (BPM)':'\u53c2\u52a0\u4eba\u6570';
 const slider=page.getByRole('slider',{name,exact:true});
 await expect(slider).toHaveAttribute('id',sliderId);
 await expect(slider).toBeVisible();
 const value=Number(await slider.inputValue()),max=Number(await slider.getAttribute('max'));
 await slider.focus();await page.keyboard.press(value<max?'ArrowRight':'ArrowLeft');
 await expect(slider).toHaveValue(String(value+(value<max?1:-1)));
 await expect(slider).toHaveAccessibleName(name);
});
