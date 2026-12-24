import {test,expect} from '@playwright/test';
test('Asa Sore keyboard timer, topic, answer and next round retain focus',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('./?asobi_test=1#game/asa-sore');
 const input=page.locator('#input-asa-answer'),preset=page.locator('[data-asa-sec="30"]');await input.fill('draft');
 await preset.focus();await page.keyboard.down('Enter');await expect(preset).toBeFocused();await expect(input).toHaveValue('draft');await page.keyboard.down('Enter');await expect(preset).toBeFocused();await expect(input).toHaveValue('draft');await page.keyboard.up('Enter');
 for(const id of ['btn-shuffle-both','btn-shuffle-kana','btn-shuffle-topic']){const btn=page.locator('#'+id);await btn.focus();await page.keyboard.press('Enter');await expect(btn).toBeFocused();}
 const toggle=page.locator('#asa-all-kana');await toggle.focus();await page.keyboard.press('Space');await expect(toggle).toBeFocused();await expect(toggle).toBeChecked();
 await input.fill('test answer');await page.keyboard.down('Enter');const next=page.locator('#btn-asa-next-round');await expect(next).toBeFocused();await expect(next).toBeInViewport();await page.keyboard.down('Enter');await expect(next).toBeVisible();await page.keyboard.up('Enter');await page.keyboard.press('Enter');await expect(input).toBeFocused();await expect(input).toHaveValue('');await expect(next).toHaveCount(0);
 expect(errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('Asa Sore pointer controls keep ordinary result and draft behavior',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await page.goto('./?asobi_test=1#game/asa-sore');
 const input=page.locator('#input-asa-answer'),preset=page.locator('[data-asa-sec="30"]');await input.fill('draft');await preset.click();await expect(input).toHaveValue('draft');await expect(preset).not.toBeFocused();
 await page.locator('#btn-shuffle-both').click();await input.fill('test answer');await page.locator('#btn-save-asa-answer').click();const next=page.locator('#btn-asa-next-round');await expect(next).toBeVisible();await expect(next).not.toBeFocused();await next.click();await expect(next).toHaveCount(0);
});