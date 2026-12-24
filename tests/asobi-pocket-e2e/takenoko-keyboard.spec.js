import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/takenoko-nyokki');
});
for(const count of [3,5,12])test('takenoko keyboard record, end, retry and foul '+count,async({page})=>{
 const range=page.locator('#range-takenoko');await range.fill(String(count));await range.focus();await page.keyboard.press('Tab');
 const call=page.locator('#btn-takenoko-call');await expect(call).toBeFocused();await page.keyboard.press('Tab');
 const next=page.locator('#btn-takenoko-next');await expect(next).toBeFocused();
 await page.keyboard.down('Enter');await expect(next).toBeFocused();
 await expect(page.locator('.takenoko-count')).toHaveText('1 \u30cb\u30e7\u30c3\u30ad');
 await page.keyboard.down('Enter');await expect(page.locator('.takenoko-count')).toHaveText('1 \u30cb\u30e7\u30c3\u30ad');await page.keyboard.up('Enter');
 for(let i=1;i<count-1;i++)await page.keyboard.press('Space');
 const retry=page.locator('#btn-takenoko-retry');await expect(retry).toBeFocused();await expect(retry).toBeInViewport();await expect(next).toBeDisabled();
 await page.keyboard.press('Enter');await expect(range).toBeFocused();await expect(range).toBeEnabled();await expect(range).toHaveValue(String(count));
 await page.keyboard.press('Tab');await page.keyboard.press('Tab');await expect(next).toBeFocused();await page.keyboard.press('Tab');
 const foul=page.locator('#btn-takenoko-foul');await expect(foul).toBeFocused();await page.keyboard.press('Enter');
 await expect(retry).toBeFocused();await expect(retry).toBeInViewport();await expect(foul).toBeDisabled();
 await page.keyboard.press('Enter');await expect(range).toBeFocused();await expect(range).toBeEnabled();
});
