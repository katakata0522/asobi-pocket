import { test, expect } from '@playwright/test';

const rules = '[data-tab="rules"]';
const tool = '[data-tab="tool"]';
const targets = ['#btn-back-home','#btn-resume-game','#detail-share-btn','#btn-detail-menu'];
const gameUrl = id => './?asobi_test=1#game/' + id;

async function navFits(page) {
  const geometry = await page.locator('.detail-nav-bar').evaluate((nav, selectors) => {
    const tray = nav.getBoundingClientRect();
    const controls = selectors.map(selector => {
      const el = nav.querySelector(selector);
      const r = el.getBoundingClientRect();
      return { name:selector, left:r.left, right:r.right, top:r.top, bottom:r.bottom,
        visible:r.width > 0 && r.left >= tray.left && r.right <= tray.right &&
          r.right <= document.documentElement.clientWidth && r.top >= tray.top && r.bottom <= tray.bottom,
        hittable:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)) };
    });
    return {controls, client:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth};
  }, targets);
  expect(geometry.scroll, JSON.stringify(geometry)).toBe(geometry.client);
  for(const control of geometry.controls) {
    expect(control.visible,JSON.stringify(control)).toBe(true);
    expect(control.hittable,JSON.stringify(control)).toBe(true);
  }
}

test.beforeEach(async ({page}) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.route('https://www.googletagmanager.com/**', route => route.abort());
});

for (const id of ['word-chain-limit','sea-turtle','talk-gacha','silent-gesture']) {
  test(id+' controls fit and work on the 320 px rules page', async ({page,hasTouch}) => {
    await page.setViewportSize({width:320,height:568});
    const activate = selector => hasTouch? page.locator(selector).tap() : page.locator(selector).click();
    await page.goto(gameUrl(id));
    await activate(rules);
    await expect(page.locator(rules)).toHaveClass(/active/);
    await expect(page.locator('.detail-compact-title')).toBeVisible();
    await navFits(page);
    if(!hasTouch) {
      await page.locator(targets[0]).focus();
      for(const selector of targets.slice(1)) {
        await page.keyboard.press('Tab');
        await expect(page.locator(selector)).toBeFocused();
      }
    }
    await activate('#btn-detail-menu');
    await expect(page.locator('#modal-settings')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-settings')).toBeHidden();
    await activate('#btn-resume-game');
    await expect(page.locator(tool)).toHaveClass(/active/);
    await expect(page.locator('#btn-resume-game')).toBeHidden();
    await activate('#btn-back-home');
    await expect(page.locator('#view-home')).toBeVisible();
  });
}

test('controls already fitting at 390 and 1280 remain on one row',async ({page}) => {
  for(const width of [390,1280]) {
    await page.setViewportSize({width,height:860});
    await page.goto(gameUrl('talk-gacha'));
    await page.locator(rules).click();
    await navFits(page);
    const pairs = await page.locator('.detail-nav-bar').evaluate(el => [
      el.querySelector('#btn-resume-game').getBoundingClientRect().top,
      el.querySelector('#btn-detail-menu').getBoundingClientRect().top
    ]);
    expect(Math.abs(pairs[0]-pairs[1])).toBeLessThan(2);
  }
});
test('the same controls remain reachable on the topics tab at 320 px', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  for(const id of ['word-chain-limit','sea-turtle','talk-gacha','silent-gesture']) {
    await page.goto(gameUrl(id));
    const tab=page.locator('[data-tab="presets"]');
    await tab.click();
    await expect(tab).toHaveClass(/active/);
    await navFits(page);
    await page.locator('#btn-resume-game').click();
    await expect(page.locator(tool)).toHaveClass(/active/);
  }
});
