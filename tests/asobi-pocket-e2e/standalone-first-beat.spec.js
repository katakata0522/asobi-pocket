import { test, expect } from '@playwright/test';
for (const [route, mode, freq] of [
  ['magical-banana', 'banana', 1000],
  ['doremi-song', 'doremi', 1200],
]) {
  test(`単独${route}は最初の合図直後に1拍目を描画する`, async ({ page }) => {
    await page.goto(`./?asobi_test=1#game/${route}`);
    await page.evaluate((mode) => {
      const original = Sound.playTick.bind(Sound);
      const tones = [];
      Sound.playTick = (...args) => { tones.push(args[0]); return original(...args); };
      document.addEventListener('click', event => {
        if (event.target.closest('#btn-toggle-' + mode)) {
          window.__firstBeatSnapshot = {
            tones: tones.slice(),
            shown: document.querySelector('#' + mode + '-beat-indicator').textContent.trim(),
          };
        }
      }, {capture:false});
    }, mode);
    await page.locator('#btn-toggle-' + mode).click();
    expect(await page.evaluate(() => window.__firstBeatSnapshot)).toEqual({
      tones: [freq],
      shown: '1拍目（パン）',
    });
  });
}
