import { test, expect } from '@playwright/test';

const viewports = [
  { width: 320, height: 480 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1363, height: 936 },
];

for (const viewport of viewports) {
  test(`カラー対決の両側から同じ問題を読める ${viewport.width}×${viewport.height}`, async ({ page, hasTouch }) => {
    await page.setViewportSize(viewport);
    await page.route('https://**', route => route.abort());
    await page.goto('/?asobi_test=1#game/duel-color');
    const press = locator => hasTouch ? locator.tap() : locator.click();
    const board = page.locator('.color-battle');
    const cue = board.locator('.color-center-card');
    await expect(cue).toHaveText('準備完了');
    await page.evaluate(() => { Math.random = () => 0.91; });
    await press(board.locator('#btn-color-start'));
    await expect(cue.locator('.color-target-word')).toHaveText(['むらさき','むらさき']);

    for (const [index, dark] of [false, true].entries()) {
      await page.evaluate(dark => document.documentElement.classList.toggle('dark-mode', dark), dark);
      const layout = await board.evaluate(board => {
        const prompt = board.querySelector('.color-center-card');
        const [first, second] = prompt.querySelectorAll('.color-target-word');
        const firstBox = first.getBoundingClientRect();
        const secondBox = second.getBoundingClientRect();
        const promptBox = prompt.getBoundingClientRect();
        const boardBox = board.getBoundingClientRect();
        const transform = el => new DOMMatrix(getComputedStyle(el).transform);
        const controls = Array.from(board.querySelectorAll('.color-btn-group button, .duel-score'));
        return {
          topRotated: transform(first.parentElement).a === -1 && transform(first.parentElement).d === -1,
          bottomUpright: transform(second.parentElement).a === 1 && transform(second.parentElement).d === 1,
          firstIsDecorative: first.parentElement.getAttribute('aria-hidden') === 'true',
          identicalStyle: getComputedStyle(first).color === getComputedStyle(second).color &&
            getComputedStyle(first).fontSize === getComputedStyle(second).fontSize,
          twoAreas: firstBox.bottom <= secondBox.top,
          withinBoard: promptBox.left >= boardBox.left && promptBox.right <= boardBox.right &&
            promptBox.top >= boardBox.top && promptBox.bottom <= boardBox.bottom,
          controlsUncovered: controls.length === 6 && controls.every(control => {
            const rect = control.getBoundingClientRect();
            return rect.top >= boardBox.top && rect.bottom <= boardBox.bottom &&
              (rect.bottom <= promptBox.top || rect.top >= promptBox.bottom);
          }),
        };
      });
      expect(Object.entries(layout).filter(([, good]) => !good)).toEqual([]);
      const player = index + 1;
      const control = board.locator(`#btn-p${player}-yes`);
      await press(control);
      await expect(board.locator(player === 1 ? '.duel-top .duel-score' : '.duel-bottom .duel-score')).toHaveText('スコア: 1 / 5');
    }
  });
}
