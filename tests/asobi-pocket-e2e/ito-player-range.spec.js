import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
const origin=new URL(baseURL).origin;
await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
await page.goto('./?asobi_test=1#game/ito');
});
test('Ito player count handles continuous drag and keys',async({page})=>{
const range=page.locator('#range-ito-players');
await range.fill('4');
await page.locator('.player-custom-summary').click();
await page.locator('.input-player-name[data-idx="0"]').fill('Alice');
await page.locator('.input-player-name[data-idx="3"]').fill('Dora');
await range.scrollIntoViewIfNeeded();const b=await range.boundingBox(),x=v=>b.x+8+(b.width-16)*(v-2)/6;
await page.mouse.move(x(4),b.y+b.height/2);await page.mouse.down();await page.mouse.move(x(5),b.y+b.height/2,{steps:4});await page.mouse.move(x(8),b.y+b.height/2,{steps:8});await page.mouse.up();
await expect(range).toHaveValue('8');await expect(page.locator('#val-ito-players')).toHaveText('8\u4eba');
await expect(page.locator('.input-player-name')).toHaveCount(8);
await expect(page.locator('.input-player-name[data-idx="0"]')).toHaveValue('Alice');
await expect(page.locator('.input-player-name[data-idx="3"]')).toHaveValue('Dora');
await expect(page.locator('.player-custom-accordion')).toHaveAttribute('open','');
await range.focus();await page.keyboard.press('Home');await expect(range).toHaveValue('2');
await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await expect(range).toHaveValue('4');await expect(range).toBeFocused();
await expect(page.locator('.input-player-name')).toHaveCount(4);await expect(page.locator('.input-player-name[data-idx="3"]')).toHaveValue('Dora');
});
test('Ito name and selected topic survive slider and correct count of secret cards',async({page})=>{
const range=page.locator('#range-ito-players');
const topic=await page.locator('#ito-topic-display').innerText();
await page.locator('.player-custom-summary').click();await page.locator('.input-player-name[data-idx="0"]').fill('Alice');
await range.focus();await page.keyboard.press('End');await expect(range).toHaveValue('8');
await expect(page.locator('#ito-topic-display')).toHaveText(topic);await expect(page.locator('.player-custom-accordion')).toHaveAttribute('open','');
await page.locator('#btn-start-ito').click();
await expect(page.locator('.highlight-name')).toHaveText('Alice');
for(let i=0;i<8;i++){
 await expect(page.locator('#ito-card-revealed')).toBeHidden();await page.locator('#secret-card-box').click();
 await expect(page.locator('#ito-card-revealed')).toBeVisible();
 await page.locator('#btn-ito-next-person').click();
}
await expect(page.locator('.ito-card-item')).toHaveCount(8);
});
