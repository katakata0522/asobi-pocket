import {test,expect} from '@playwright/test';
for(const target of [21,30]){
 test('進行中に同じモードを押してもリセットしない '+target,async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/counting-game-30');const t=page.locator('#tool-mount-point');
 await t.locator('[data-target="'+target+'"]').click();
 for(const n of [1,2,3])await t.locator('[data-add="'+n+'"]').click();
 await expect(t.locator('.current-number')).toHaveText('6 / '+target);
 await t.locator('[data-target="'+target+'"]').click();
 await expect(t.locator('.current-number')).toHaveText('6 / '+target);
 await t.locator('#btn-reset-count30').click();await expect(t.locator('.current-number')).toHaveText('0 / '+target);
 await t.locator('[data-add="1"]').click();const other=target===21?30:21;
 await t.locator('[data-target="'+other+'"]').click();await expect(t.locator('.current-number')).toHaveText('0 / '+other);
 for(let k=0;k<(other-3)/3;k++)await t.locator('[data-add="3"]').click();
 await t.locator('[data-add="2"]').click();await expect(t.locator('[data-add="3"]')).toBeDisabled();await expect(t.locator('[data-add="2"]')).toBeDisabled();
 await t.locator('[data-add="1"]').click();await expect(t.locator('.result-headline')).toContainText(other+' に到達');
 await t.locator('[data-target="'+other+'"]').click();await expect(t.locator('.current-number')).toHaveText('0 / '+other);
 });
}
