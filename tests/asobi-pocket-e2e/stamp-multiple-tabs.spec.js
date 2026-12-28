import { test, expect } from '@playwright/test';
import { acceptGameExits } from './game-navigation';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ context }) => {
  await context.route('https://**', route => route.abort());
});

const ito = { id: 'ito', start: '4人に数字を配る' };
const rhythm = { id: 'rhythm-box', start: 'リズムスタート（手拍子）' };
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('asobi_played_games') || '[]'));
const start = (page, game) => page.locator('#tool-mount-point').getByRole('button', { name: game.start, exact: true });
const badge = (page, game) => page.locator(`.game-card[data-id="${game.id}"] .card-meta`);
const played = /(?:^|·)\s*プレイ済\s*(?:·|$)/;

async function openGame(page, game) {
  await page.goto('/?asobi_test=1#game/' + game.id);
  await expect(start(page, game)).toBeVisible();
}

async function showHome(page) {
  await acceptGameExits(page);
  await page.locator('#btn-back-home').click();
  await expect(page.locator('#view-home')).toBeVisible();
}

async function expectBadges(page, earned) {
  for (const game of [ito, rhythm]) {
    await expect(badge(page, game)).toBeVisible();
    if (earned.includes(game.id)) await expect(badge(page, game)).toHaveText(played);
    else await expect(badge(page, game)).not.toHaveText(played);
  }
}

test('2タブで順に遊ぶと、両方のプレイ済みが再読み込み後も残る', async ({ page: a, context }) => {
  const b = await context.newPage();
  // Bも、Aが遊ぶ前に詳細の初期化まで終わらせる。
  await Promise.all([openGame(a, ito), openGame(b, rhythm)]);
  expect(await stored(a), '詳細を開くだけでは獲得しない').toEqual([]);
  expect(await stored(b)).toEqual([]);

  await start(a, ito).click();
  expect(await stored(b), '2タブは同じ保存領域を使う').toEqual([ito.id]);
  await start(b, rhythm).click();

  // Bの現在の画面が即座に持つ一覧と、その後の表示・永続化を区別する。
  await expect.soft(badge(b, ito), 'Bの一覧DOMも直ちに更新される').toHaveText(played);
  expect.soft(await stored(a), 'Bの開始がAの記録を消さない').toEqual([ito.id, rhythm.id]);
  await showHome(b);
  await expectBadges(b, [ito.id, rhythm.id]);
  await b.reload();
  await expectBadges(b, [ito.id, rhythm.id]);
  expect(await stored(b)).toEqual([ito.id, rhythm.id]);
});

test('保存データを初期化した後、開いたままのタブから古いプレイ済みが復活しない', async ({ page: a, context }) => {
  const b = await context.newPage();
  await openGame(b, ito);
  await start(b, ito).click();
  await showHome(b);
  await expectBadges(b, [ito.id]);

  await a.goto('/?asobi_test=1');
  await a.locator('#btn-open-settings').click();
  await a.locator('#btn-reset-app-data').click();
  const reset = a.getByRole('dialog', { name: '保存データを初期化しますか？' });
  await Promise.all([
    a.waitForEvent('domcontentloaded'),
    reset.getByRole('button', { name: '初期化する', exact: true }).click(),
  ]);
  expect(await stored(b), '初期化は別タブにも保存状態として反映される').toEqual([]);

  await b.locator('.game-card[data-id="rhythm-box"] .card-title-link').click();
  await start(b, rhythm).click();
  await showHome(b);
  await expectBadges(b, [rhythm.id]);
  await b.reload();
  await expectBadges(b, [rhythm.id]);
  expect(await stored(b)).toEqual([rhythm.id]);
});
