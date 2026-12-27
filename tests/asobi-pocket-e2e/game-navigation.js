// Multi-game journeys may leave either a completed round or a game in progress.
export async function acceptGameExits(page) {
  const dialog = page.getByRole('dialog', { name: '進行中のゲームを終了しますか？' });
  await page.addLocatorHandler(dialog, async () => {
    await dialog.getByRole('button', { name: '終了して移動' }).click();
  });
}

export async function openDetailScores(page) {
  await page.locator('#btn-detail-menu').click();
  await page.getByRole('button', { name: /スコアボード/ }).click();
}

export function favoritesFilter(page) {
  return page.locator('#btm-nav-fav, #btn-toggle-fav-filter').filter({ visible: true });
}

// 通常のつなぎ方を検査するケースだけ、2文字ルールなら引き直す。
export async function useSingleLink(page) {
  const rule = page.locator('#tool-mount-point .topic-text').first();
  if ((await rule.innerText()).includes('最後の2文字')) {
    await page.locator('#btn-next-rule').click();
    await page.waitForFunction(() => !document.querySelector('#tool-mount-point .topic-text').textContent.includes('最後の2文字'));
  }
}
