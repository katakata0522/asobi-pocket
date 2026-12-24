import { test, expect } from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
 const origin = new URL(baseURL).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>{let seed=12345;Math.random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}});
 await page.goto('./?asobi_test=1#game/indian-poker');
});

test('Indian poker keyboard preserves result and next round focus across three rounds',async({page})=>{
 const t=page.locator('#tool-mount-point');
 const reveal=t.locator('#poker-reveal'),hide=t.locator('#poker-hide'),open=t.locator('#btn-poker-open'),next=t.locator('#btn-poker-next');
 for(let round=1;round<=3;round++){
  await expect(t.locator('.playing-card')).toHaveCount(0);
  await reveal.focus();
  await page.keyboard.press('Enter');await expect(hide).toBeFocused();await expect(t.locator('.playing-card')).toHaveCount(1);
  await page.keyboard.press('Enter');await expect(reveal).toBeFocused();await expect(t.locator('.playing-card')).toHaveCount(0);
  await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  if(round===2)await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  if(round===3)await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');await expect(open).toBeFocused();
  await page.keyboard.press('Enter');await expect(next).toBeFocused();await expect(next).toBeInViewport();
  await page.keyboard.press('Enter');await expect(reveal).toBeFocused();await expect(reveal).toBeInViewport();
  await expect(t.locator('.playing-card')).toHaveCount(0);
 }
 await expect(t.locator('.tool-title')).toContainText('第1局');
});

test('Indian poker held Enter does not reveal or hide a second secret step',async({page})=>{
 const t=page.locator('#tool-mount-point');const reveal=t.locator('#poker-reveal'),hide=t.locator('#poker-hide');
 await reveal.focus();await page.keyboard.down('Enter');await expect(hide).toBeFocused();
 await page.keyboard.down('Enter');await expect(hide).toBeVisible();await expect(t.locator('.playing-card')).toHaveCount(1);
 await page.keyboard.up('Enter');await page.keyboard.press('Enter');await expect(reveal).toBeFocused();
 await expect(t.locator('.playing-card')).toHaveCount(0);
});