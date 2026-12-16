import { test, expect } from '@playwright/test';

test('詠み人知らずでは変換確定だけで手渡しや公開が起きない', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto('./?asobi_test=1#game/yomibito');
  const tool = page.locator('#tool-mount-point');
  const phrases = ['朝起きて', '列車に揺られ', '雲が飛ぶ'];
  const stages = ['kami', 'naka', 'shimo'];
  for (const [index, stage] of stages.entries()) {
    const field = tool.locator('#input-' + stage);
    await field.fill(phrases[index]);
    for (const prior of phrases.slice(0, index)) await expect(tool).not.toContainText(prior);
    for (const mode of [{ isComposing: true, keyCode: 13 }, { isComposing: false, keyCode: 229 }]) {
      const passesToIme = await field.evaluate((input, { isComposing, keyCode }) => {
        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing });
        // Historical event path: isComposing is false, but the IME still owns this Enter.
        Object.defineProperty(event, 'keyCode', { value: keyCode });
        return input.dispatchEvent(event);
      }, mode);
      expect(passesToIme).toBe(true);
      await expect(field).toHaveValue(phrases[index]);
      await expect(tool.locator('.haiku-reveal-card')).toHaveCount(0);
    }
    if (stage === 'naka') {
      await tool.locator('#btn-submit-' + stage).click();
    } else {
      await field.press('Enter');
    }
  }

  const lines = tool.locator('.haiku-line');
  await expect(lines).toHaveText(phrases.map(phrase => '「 ' + phrase + ' 」'));
  await tool.locator('#btn-restart-haiku').click();
  await expect(tool.locator('#input-kami')).toHaveValue('');
  await expect(tool.locator('.haiku-line')).toHaveCount(0);
});
