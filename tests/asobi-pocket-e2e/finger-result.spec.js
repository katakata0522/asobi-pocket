import { test, expect } from '@playwright/test';

test('指置き抽選は当選者が先に離しても結果を固定し、全員が離すと次へ進める', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto('/?asobi_test=1#game/finger-roulette');
  const overlay = page.locator('#roulette-overlay');
  await expect(overlay).toBeVisible();
  const clockStart = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: clockStart });
  await page.clock.pauseAt(new Date(clockStart.getTime() + 60000));
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    window.__seenRouletteFrame = [];
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.id === 'roulette-canvas') window.__seenRouletteFrame = [];
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...args) {
      if (this.canvas.id === 'roulette-canvas') window.__seenRouletteFrame.push([text, x, y]);
      return original.call(this, text, x, y, ...args);
    };
    Math.random = () => 0;
  });
  const touch = (type, ids) => page.locator('#touch-area').evaluate((target, { type, ids }) => {
    const box = target.getBoundingClientRect();
    const touches = ids.map(identifier => new Touch({
      identifier, target, clientX: box.left + 45 + (identifier - 1) * 80,
      clientY: box.top + 170
    }));
    target.dispatchEvent(new TouchEvent(type, { touches, bubbles: true, cancelable: true }));
  }, { type, ids });
  const frame = () => page.evaluate(() => window.__seenRouletteFrame);
  await touch('touchstart', [1, 2, 3]);
  await page.clock.runFor(2250);
  const decided = await frame();
  expect(decided.map(line => line[0])).toEqual(['決定','3人から 1人 を決定']);
  await touch('touchend', [2,3]);
  await page.clock.runFor(50);
  expect(await frame()).toEqual(decided);
  await touch('touchend', []);
  await page.clock.runFor(50);
  expect(await frame()).toEqual([]);
  await expect(overlay).toBeVisible();
});
