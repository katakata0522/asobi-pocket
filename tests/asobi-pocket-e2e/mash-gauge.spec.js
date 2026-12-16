import { test, expect } from '@playwright/test';

// A colored element may be present with the right size but covered by a player panel.
// Sample the painted strip, not just getComputedStyle() or the DOM hit-test order.
async function paintedGauge(page) {
  const png = await page.locator('.mash-gauge-track').screenshot({ scale: 'css', animations: 'disabled' });
  return page.evaluate(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const samples = [0.25, 0.75].map(fraction => {
      const pixel = ctx.getImageData(Math.floor(image.width / 2), Math.floor(image.height * fraction), 1, 1).data;
      return Array.from(pixel.slice(0, 3));
    });
    return samples;
  }, png.toString('base64'));
}

test('連打対決では上下のゲージが見え、ゲージ上の入力が各プレイヤーに届く', async ({ page, hasTouch }) => {
  await page.goto('./?asobi_test=1#game/duel-mash');
  await page.clock.install();
  await page.locator('#btn-mash-start').click();
  await expect(page.locator('.mash-battle.playing')).toBeVisible();
  await expect(page.locator('.mash-battle .duel-overlay')).toHaveCount(0);
  expect(await paintedGauge(page)).toEqual([[56, 189, 248], [244, 63, 94]]);

  for (const player of [1, 2]) {
    const half = page.locator('#mash-p' + player + '-btn');
    const options = { position: { x: 7, y: 60 } };
    if (hasTouch) await half.tap(options);
    else await half.click(options);
    await expect(half.locator('.mash-count')).toHaveText('連打数: 1');
  }
  await page.clock.fastForward(18000);
  await expect(page.locator('.mash-battle.result .duel-overlay')).toHaveCount(1);
  await page.locator('#btn-mash-retry').click();
  await expect(page.locator('#btn-mash-start')).toBeVisible();
});
