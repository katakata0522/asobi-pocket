import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
const origin=new URL(baseURL).origin;
await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
await page.goto('./?asobi_test=1#game/ng-word');
await page.locator('[data-ngmode="gacha"]').click();
});
test('NG word gacha slider keeps drag and keyboard input',async({page})=>{
const range=page.locator('#range-ng-gacha-count');
await range.scrollIntoViewIfNeeded();
const b=await range.boundingBox();
const x=v=>b.x+8+(b.width-16)*(v-2)/6;
await page.mouse.move(x(4),b.y+b.height/2);await page.mouse.down();await page.mouse.move(x(5),b.y+b.height/2,{steps:4});await page.mouse.move(x(8),b.y+b.height/2,{steps:8});await page.mouse.up();
await expect(range).toHaveValue('8');await expect(page.locator('.ng-gacha-wrapper .badge-num')).toHaveText('8\u4eba');
await range.focus();await page.keyboard.press('Home');await expect(range).toHaveValue('2');await expect(range).toBeFocused();
await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
await expect(range).toHaveValue('4');await expect(range).toBeFocused();
await expect(page.locator('.ng-gacha-wrapper .badge-num')).toHaveText('4\u4eba');
});
test('NG word gacha size change hides open slip and resets dealing',async({page})=>{
const range=page.locator('#range-ng-gacha-count');
await page.locator('#ng-slip-open').click();
await expect(page.locator('.ng-slip')).toBeVisible();
await range.focus();await page.keyboard.press('End');
await expect(range).toHaveValue('8');await expect(page.locator('.ng-slip')).toHaveCount(0);
await expect(page.locator('.ng-gacha-wrapper .topic-box')).toContainText('1');
for(let i=0;i<8;i++){
 await expect(page.locator('.ng-slip')).toHaveCount(0);
 await page.locator('#ng-slip-open').click();await expect(page.locator('.ng-slip')).toBeVisible();
 await page.locator('#ng-slip-next').click();
}
await expect(page.locator('#ng-slip-open')).toHaveCount(0);
await range.focus();await page.keyboard.press('Home');
await expect(range).toHaveValue('2');await expect(page.locator('#ng-slip-open')).toBeVisible();
await page.locator('#ng-slip-open').click();await expect(page.locator('.ng-slip')).toBeVisible();
await page.locator('#ng-slip-next').click();await expect(page.locator('.ng-slip')).toHaveCount(0);
await page.locator('#ng-slip-open').click();await page.locator('#ng-slip-next').click();
await expect(page.locator('#ng-slip-open')).toHaveCount(0);
});
