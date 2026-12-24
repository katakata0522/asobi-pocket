import { test, expect } from '@playwright/test';
const ids = ['stand-up-game','ping-pong-pang','takenoko-nyokki','high-and-low-guess','twenty-questions','counting-game-30','two-truths-one-lie'];
const activeTab = (page, tab) => page.locator('.detail-tab-btn[data-tab="'+tab+'"].active');
test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});
for (const id of ids) {
  test('classic rule entry and unchanged play route: '+id, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const openCard = async () => {
      await page.goto('./?asobi_test=1');
      await page.reload();
      const card = page.locator('.classic-rule-card[data-id="'+id+'"]');
      if (!await card.isVisible()) await page.locator('#btn-toggle-classic-rules').click();
      await expect(card).toBeVisible();
      return card;
    };
    const rules = async () => {
      await expect(activeTab(page,'rules')).toBeVisible();
      await expect(page.locator('#pane-rules')).toBeVisible();
      await expect(page.locator('#pane-tool')).not.toBeVisible();
      await expect(page).toHaveURL(new RegExp('#game/'+id+'\\?tab=rules$'));
    };
    await (await openCard()).click();
    await rules();
    await page.reload();
    await rules();
    for (const key of ['Enter','Space']) {
      const card = await openCard();
      await card.focus();
      await card.press(key);
      await rules();
    }
    await page.locator('.detail-tab-btn[data-tab="tool"]').click();
    await expect(activeTab(page,'tool')).toBeVisible();
    await expect(page.locator('#tool-mount-point')).not.toBeEmpty();
    for (const option of ['', '?tab=invalid']) {
      await page.goto('./?asobi_test=1#game/'+id+option);
      await page.reload();
      await expect(activeTab(page,'tool')).toBeVisible();
      await expect(page.locator('#pane-tool')).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}
test('non-classic explicit tab and article topic do not change the play entry', async ({page}) => {
  for (const route of ['ito?tab=rules','asa-sore?topic=1&tab=rules','word-wolf?tab=invalid']) {
    await page.goto('./?asobi_test=1#game/'+route);
    await page.reload();
    await expect(activeTab(page,'tool')).toBeVisible();
    if(route.startsWith('asa-sore')) await expect(page.locator('.asa-topic-main')).toHaveText('食べ物');
  }
});
