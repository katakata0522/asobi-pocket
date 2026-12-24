import {test,expect} from '@playwright/test';
test('色対決の勝利条件を5点と明記する',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.goto('./?asobi_test=1#game/duel-color');
 const t=page.locator('#tool-mount-point');
 await expect(t).toContainText('文字の意味と文字の色が一致しているかを即座にジャッジ。先に5点取った人が勝ちです。');
 await page.evaluate(()=>{Math.random=()=>0.91});
 await t.locator('#btn-color-start').click();
 await t.locator('#btn-p1-no').click();
 await expect(t.locator('.duel-score').first()).toContainText('0 / 5');
 for(let i=1;i<=5;i++){
   await t.locator('#btn-p1-yes').click();
   await expect(t.locator('.duel-score').first()).toContainText(i+' / 5');
 }
 await expect(t).toContainText('5点先取で決着がつきました');
 await expect(t).not.toContainText('5問先取');
 await expect(t.locator('#btn-color-retry')).toBeVisible();
});
