import { test, expect } from '@playwright/test';

// #103 changes the exact participant count and moves the first-play action.
// Test the original counts, button labels and six-player play, both with and without ruby.
for (const [id,buttonId,rangeId,action,suffixReadings] of [
  ['ito','btn-start-ito','range-ito-players','数字を配る',['すうじ','くば']],
  ['word-wolf','btn-start-wolf','range-player-count','役職とお題を配る',['やくしょく','だい','くば']],
  ['one-night-werewolf','btn-start-ww','range-ww-players','夜の役職を配る',['よる','やくしょく','くば']]
]) {
  test(id + '：検索人数・再設定・ふりがな切替後も配布人数と文言を維持する', async ({page}) => {
    await page.route('https://**',r=>r.abort());
    await page.goto('./?asobi_test=1');
    await page.locator('#discovery-filters summary').click();
    await page.locator('#fit-players').selectOption('6');
    await page.locator('.game-card[data-id="'+id+'"] .card-title-link').click();
    const btn=page.locator('#'+buttonId),range=page.locator('#'+rangeId);
    const flip=async()=>{await page.locator('#btn-detail-menu').click();await page.locator('label.toggle-switch').filter({has:page.locator('#setting-kids-toggle')}).click();await page.locator('#btn-close-settings').click()};
    const plain=()=>btn.evaluate(e=>window.AsobiFurigana.baseText(e).trim());
    await expect(btn).toHaveText('6人に'+action);
    await flip();
    await expect.poll(plain).toBe('6人に'+action);
    await expect.poll(()=>btn.locator('rt').allTextContents()).toEqual(['にん',...suffixReadings]);
    await range.evaluate(el=>{el.value='4';el.dispatchEvent(new Event('input',{bubbles:true}));});
    await expect.poll(plain).toBe('4人に'+action);
    await expect.poll(()=>btn.locator('rt').allTextContents()).toEqual(['よにん',...suffixReadings]);
    await range.evaluate(el=>{el.value='6';el.dispatchEvent(new Event('input',{bubbles:true}));});
    await expect.poll(plain).toBe('6人に'+action);
    await flip();
    await expect(btn.locator('rt')).toHaveCount(0);await expect(btn).toHaveText('6人に'+action);
    await btn.click();await expect(page.locator('#tool-mount-point')).toContainText(/1\s*\/\s*6/);
  });
}
