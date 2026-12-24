import {test,expect} from '@playwright/test';
test('high-low keyboard difficulty, guesses, win and replay retain focus without Enter repeat',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{Math.random=()=>0.49});
 await page.goto('./?asobi_test=1#game/high-and-low-guess');
 const advanced=page.locator('[data-range="1000"]'),basic=page.locator('[data-range="100"]'),input=page.locator('#input-highlow-guess'),retry=page.locator('#btn-highlow-restart');
 await advanced.focus();await page.keyboard.down('Enter');await expect(advanced).toBeFocused();await expect(advanced).toHaveClass(/active/);
 await page.keyboard.down('Enter');await expect(advanced).toBeFocused();await page.keyboard.up('Enter');
 await input.fill('490');await page.keyboard.press('Enter');await expect(input).toBeFocused();await expect(page.locator('.history-item')).toHaveCount(1);
 await input.fill('491');await page.keyboard.down('Enter');await expect(retry).toBeFocused();await expect(retry).toBeInViewport();await expect(page.locator('.history-item')).toHaveCount(2);
 await page.keyboard.down('Enter');await expect(retry).toBeVisible();await page.keyboard.up('Enter');
 await page.keyboard.press('Enter');await expect(input).toBeFocused();await expect(input).toHaveValue('');await expect(page.locator('.history-item')).toHaveCount(0);
 await basic.focus();await page.keyboard.press('Space');await expect(basic).toBeFocused();await expect(basic).toHaveClass(/active/);
 await input.fill('50');const submit=page.locator('#btn-highlow-submit');await submit.focus();await page.keyboard.press('Space');await expect(retry).toBeFocused();await expect(page.locator('.history-item')).toHaveCount(1);
 expect(errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('high-low pointer result and restart preserve ordinary behavior',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await page.addInitScript(()=>{Math.random=()=>0.49});
 await page.goto('./?asobi_test=1#game/high-and-low-guess');const input=page.locator('#input-highlow-guess');
 await page.locator('[data-range="1000"]').click();await input.fill('490');await page.locator('#btn-highlow-submit').click();await expect(input).toBeFocused();await expect(page.locator('.history-item')).toHaveCount(1);
 await input.fill('491');await page.locator('#btn-highlow-submit').click();const retry=page.locator('#btn-highlow-restart');await expect(retry).toBeVisible();await expect(retry).not.toBeFocused();
 await retry.click();await expect(input).toBeFocused();await expect(page.locator('.history-item')).toHaveCount(0);
});