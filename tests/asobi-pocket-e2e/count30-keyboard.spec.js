import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/counting-game-30');
});
for(const target of [21,30])test('count game keyboard focus and repeat protection '+target,async({page})=>{
 const mode=page.locator('[data-target="'+target+'"]');
 await mode.focus();await page.keyboard.press('Enter');await expect(mode).toBeFocused();
 await page.keyboard.press('Tab');if(target===21)await page.keyboard.press('Tab');
 const one=page.locator('[data-add="1"]');await expect(one).toBeFocused();
 await page.keyboard.press('ArrowRight'); // Ordinary button keyboard arrows do not add.
 await expect(page.locator('.current-number')).toContainText('0 / '+target);
 const two=page.locator('[data-add="2"]');await page.keyboard.press('Tab');await expect(two).toBeFocused();
 await page.keyboard.down('Enter');await expect(page.locator('.current-number')).toContainText('2 / '+target);await expect(two).toBeFocused();
 await page.keyboard.down('Enter');await expect(page.locator('.current-number')).toContainText('2 / '+target);await page.keyboard.up('Enter');
 await page.keyboard.press('Tab');const three=page.locator('[data-add="3"]');await expect(three).toBeFocused();
 let current=2;
 while(current+3<=target){await page.keyboard.press('Space');current+=3;await expect(page.locator('.current-number')).toContainText(current+' / '+target);}
 if(current<target){const remain=target-current;await expect(page.locator('[data-add="'+remain+'"]')).toBeFocused();await page.keyboard.press('Enter');}
 const retry=page.locator('#btn-count30-retry');await expect(retry).toBeFocused();await expect(retry).toBeInViewport();
 await page.keyboard.press('Enter');await expect(one).toBeFocused();await expect(one).toBeInViewport();
 await expect(page.locator('.current-number')).toContainText('0 / '+target);
});
