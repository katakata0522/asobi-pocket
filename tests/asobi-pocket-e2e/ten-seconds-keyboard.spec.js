import {test,expect} from '@playwright/test';
for(const target of [3,5,10,7.77]) {
  test('体内時計 キーボードで目標・開始・停止・再戦 '+target,async({page})=>{
    await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4174'?route.continue():route.abort());
    await page.goto('/?asobi_test=1#game/ten-seconds');
    const t=page.locator('#tool-mount-point');
    const now=new Date('2026-01-01T00:00:00Z');
    await page.clock.install({time:now});
    await page.clock.pauseAt(new Date(now.getTime()+60000));
    const choice=t.locator('[data-target="'+target+'"]');
    await choice.focus();
    await page.keyboard.press('Enter');
    await expect(choice).toBeFocused();
    await t.locator('#btn-sw-start').focus();
    await page.keyboard.down('Enter');
    await expect(t.locator('#btn-sw-stop')).toBeFocused();
    await expect(t.locator('#btn-sw-stop')).toBeInViewport();
    await expect(t.locator('#stopwatch-display')).toContainText('??.??');
    await page.keyboard.down('Enter');
    await expect(t.locator('#btn-sw-stop')).toBeVisible();
    await page.keyboard.up('Enter');
    await page.clock.runFor(target*1000);
    await page.keyboard.press('Space');
    await expect(t.locator('#btn-sw-start')).toBeFocused();
    await expect(t.locator('#btn-sw-start')).toBeInViewport();
    await expect(t.locator('#stopwatch-display')).toContainText(target.toFixed(2));
    await page.keyboard.press('Enter');
    await expect(t.locator('#btn-sw-stop')).toBeFocused();
    await expect(t.locator('#btn-sw-stop')).toBeInViewport();
    await expect(t.locator('#stopwatch-display')).toContainText('??.??');
  });
}

test('Ten seconds preserves natural keyboard tab order',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4174'?route.continue():route.abort());
  await page.goto('/?asobi_test=1#game/ten-seconds');
  await page.locator('[data-target="3"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-target="3"]')).toBeFocused();
  for(const next of ['5','10','7.77']){
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-target="'+next+'"]')).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(page.locator('#btn-sw-start')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#btn-sw-stop')).toBeFocused();
  await expect(page.locator('#btn-sw-stop')).toBeInViewport();
});
