import { test, expect } from '@playwright/test';

async function enterTalk(page, prepare) {
  await page.route('https://**', route => route.abort());
  await page.goto('/?asobi_test=1#game/ito');
  await page.locator('#btn-start-ito').click();
  for (let i = 0; i < 4; i++) {
    await expect(page.locator('#ito-card-revealed')).toBeHidden();
    await page.locator('#secret-card-box').click();
    await expect(page.locator('#ito-card-revealed')).toBeVisible();
    await page.locator('#btn-ito-next-person').click();
  }
  const peeks = page.locator('.btn-ito-peep');
  const masks = page.locator('.ito-card-masked');
  await expect(masks).toHaveText(Array(4).fill('伏せカード'));
  await prepare?.(peeks);
  const now = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 60000));
  return { peeks, masks };
}

test('itoの短いクリックでは数字を出さず、400ms経ってから離すまでだけ見せる', async ({ page }) => {
  const { peeks, masks } = await enterTalk(page);
  const first = peeks.first();
  await first.click();
  await expect(masks.first()).toHaveText('伏せカード');
  await first.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await first.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.clock.runFor(399);
  await expect(masks.first()).toHaveText('伏せカード');
  await page.clock.runFor(1);
  await expect(masks.first()).toHaveText(/^数字: [0-9]+$/);
  await expect(masks.nth(1)).toHaveText('伏せカード');
  await page.mouse.move(x + width + 2, y + height / 2);
  await expect(masks.first()).toHaveText('伏せカード');
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.clock.runFor(500);
  await expect(masks.first()).toHaveText('伏せカード');
  await page.mouse.up();
});

test('itoはキーボード長押しを解除し、画面切替後に開示を持ち越さない', async ({ page }) => {
  const { peeks, masks } = await enterTalk(page, async peeks => {
    const first = peeks.first();
    await first.evaluate(async button => {
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
      button.focus({ preventScroll: true });
      // Flush pending native scroll/focus events before the hold starts.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await expect(first).toBeFocused();
  });
  await page.keyboard.down('Space');
  await page.clock.runFor(399);
  await expect(masks.first()).toHaveText('伏せカード');
  await page.keyboard.down('Space');
  await page.clock.runFor(1);
  await expect(masks.first()).toHaveText(/^数字: [0-9]+$/);
  await page.keyboard.up('Space');
  await expect(masks.first()).toHaveText('伏せカード');

  await page.keyboard.down('Enter');
  await page.clock.runFor(400);
  await expect(masks.first()).toHaveText(/^数字: [0-9]+$/);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(masks.first()).toHaveText('伏せカード');
  await page.keyboard.up('Enter');
  await peeks.nth(1).focus();
  await page.keyboard.down('Space');
  await page.locator('.btn-move-up').nth(1).click();
  await page.clock.runFor(400);
  await expect(masks).toHaveText(Array(4).fill('伏せカード'));
  await page.keyboard.up('Space');
});

test.describe('itoのタッチ操作', () => {
  test.use({ hasTouch: true });
  test('長押し後のタッチ取消と持ち替えでカードを伏せる', async ({ page, context }) => {
    const { peeks, masks } = await enterTalk(page);
    const second = peeks.nth(1);
    await second.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await second.boundingBox();
    const touchPoints = [{ x: x + width / 2, y: y + height / 2, id: 1 }];
    const cdp = await context.newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
      await page.clock.runFor(399);
      await expect(masks.nth(1)).toHaveText('伏せカード');
      await page.clock.runFor(1);
      await expect(masks.nth(1)).toHaveText(/^数字: [0-9]+$/);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect(masks).toHaveText(Array(4).fill('伏せカード'));
    } finally {
      await cdp.detach();
    }
  });
});


test('Ito reveals at scrolled tablet width without layout-triggered cancellation', async ({ page }) => {
  await page.setViewportSize({width:1024,height:768});
  const { peeks, masks } = await enterTalk(page, async buttons => {
    await buttons.first().evaluate(async button => {
      button.focus({preventScroll:true});
      // Keep the first card's button below the fixed page header at a scrolled width.
      const rect = button.getBoundingClientRect();
      window.scrollTo({top:Math.max(1,window.scrollY+rect.top+rect.height/2-180),behavior:'instant'});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
  });
  const btn = peeks.first();
  const box = await btn.boundingBox();
  expect(await page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
  expect(await btn.evaluate((button,point)=>document.elementFromPoint(point.x,point.y)?.closest('button')===button,{x:box.x+box.width/2,y:box.y+box.height/2})).toBe(true);
  const prior = await page.evaluate(()=>document.scrollingElement.style.overflowAnchor);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.clock.runFor(399);
  await expect(masks.first()).toHaveText('伏せカード');
  await page.clock.runFor(101);
  await page.waitForTimeout(120);
  await expect(masks.first()).toHaveText(/^数字: [0-9]+$/);
  await page.evaluate(()=>window.scrollBy({top:80,behavior:'instant'}));
  await expect(masks.first()).toHaveText('伏せカード');
  await page.mouse.up();
  expect(await page.evaluate(()=>document.scrollingElement.style.overflowAnchor)).toBe(prior);
});
