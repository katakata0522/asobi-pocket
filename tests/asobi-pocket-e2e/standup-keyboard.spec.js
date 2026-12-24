import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/stand-up-game');
});
for(const count of [2,4,8])test('stand-up keyboard focus round and restart '+count,async({page})=>{
 const range=page.locator('#range-standup-players');
 await range.fill(String(count));await range.focus();await page.keyboard.press('Tab');
 const hit=page.locator('#stand-hit');await expect(hit).toBeFocused();
 await page.keyboard.press('Tab');const miss=page.locator('#btn-next-parent');await expect(miss).toBeFocused();
 await page.keyboard.down('Enter');await expect(miss).toBeFocused();
 const parent=await page.locator('.parent-name-display').innerText();
 await page.keyboard.down('Enter');await expect(page.locator('.parent-name-display')).toHaveText(parent);await page.keyboard.up('Enter');
 await page.keyboard.press('Tab');const rand=page.locator('#btn-random-parent');await expect(rand).toBeFocused();await page.keyboard.press('Space');await expect(rand).toBeFocused();
 await page.keyboard.press('Shift+Tab');await page.keyboard.press('Shift+Tab');await expect(hit).toBeFocused();
 await page.keyboard.press('Space');await expect(hit).toBeFocused();
 for(let i=1;i<2*count-1;i++) await page.keyboard.press('Enter');
 const retry=page.locator('#stand-restart');await expect(retry).toBeFocused();await expect(retry).toBeInViewport();
 await page.keyboard.press('Enter');await expect(range).toBeFocused();await expect(range).toBeInViewport();await expect(range).toBeEnabled();
 await expect(range).toHaveValue(String(count));await expect(hit).toBeVisible();
});
