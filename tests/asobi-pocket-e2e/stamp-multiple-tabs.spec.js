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
  // ロック取得の非同期性は許容するが、別タブで1秒以内に同じ保存結果を確認する。
  await expect.poll(() => stored(b), {message: '2タブは同じ保存領域を使う', timeout: 1000, intervals: [10, 30, 80]}).toEqual([ito.id]);
  await start(b, rhythm).click();

  // Bの現在の画面が即座に持つ一覧と、その後の表示・永続化を区別する。
  await expect.soft(badge(b, ito), 'Bの一覧DOMも直ちに更新される').toHaveText(played);
  await expect.poll(() => stored(a), {message: 'Bの開始がAの記録を消さない', timeout: 1000, intervals: [10, 30, 80]}).toEqual([ito.id, rhythm.id]);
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

const stampLockName = 'asobi-pocket:stamp-storage';
async function holdStampLock(page) {
  await page.evaluate(name => {
    window.__qaReleaseStampLock = null;
    navigator.locks.request(name, () => new Promise(resolve => { window.__qaReleaseStampLock = resolve; }));
  }, stampLockName);
  await page.waitForFunction(() => typeof window.__qaReleaseStampLock === 'function');
}
async function releaseStampLock(page) {
  await page.evaluate(() => window.__qaReleaseStampLock?.());
}
async function pendingStampLocks(page, count) {
  await expect.poll(() => page.evaluate(async name => (await navigator.locks.query()).pending.filter(lock => lock.name === name).length, stampLockName),
    {timeout: 3000, intervals: [10, 30, 80]}).toBe(count);
}

test('2タブの同時獲得は同じロックで待機し、両方の記録を保持する', async ({page: a, context}) => {
  const b = await context.newPage();
  await Promise.all([openGame(a, ito), openGame(b, rhythm)]);
  await holdStampLock(a);
  try {
    await Promise.all([start(a, ito).click(), start(b, rhythm).click()]);
    await pendingStampLocks(a, 2);
    expect(await stored(a)).toEqual([]);
  } finally { await releaseStampLock(a); }
  await expect.poll(async () => (await stored(a)).slice().sort(), {timeout: 1000, intervals: [10, 30, 80]}).toEqual([ito.id, rhythm.id].sort());
  await expect.poll(async () => (await stored(b)).slice().sort(), {timeout: 1000, intervals: [10, 30, 80]}).toEqual([ito.id, rhythm.id].sort());
  await showHome(b);
  // もう一方のタブの後から加わった記録は再読込で反映される。
  await b.reload();
  await expectBadges(b, [ito.id, rhythm.id]);
});

for (const order of ['reset-first', 'award-first']) {
  test('初期化と獲得をロックの順序どおり保存する '+order, async ({page: a, context}) => {
    const b = await context.newPage(), reset = await context.newPage();
    await Promise.all([openGame(a, ito),openGame(b, rhythm),reset.goto('/?asobi_test=1')]);
    await start(a, ito).click();
    await expect.poll(() => stored(a), {timeout: 1000, intervals: [10, 30, 80]}).toEqual([ito.id]);
    await reset.locator('#btn-open-settings').click();
    await reset.locator('#btn-reset-app-data').click();
    const button = reset.getByRole('dialog', {name:'保存データを初期化しますか？'}).getByRole('button', {name:'初期化する', exact:true});
    await holdStampLock(a);
    const beforeReload = await reset.evaluate(() => performance.timeOrigin);
    try {
      if (order === 'reset-first') {
        await button.click(); await pendingStampLocks(a, 1);
        await start(b, rhythm).click(); await pendingStampLocks(a, 2);
      } else {
        await start(b, rhythm).click(); await pendingStampLocks(a, 1);
        await button.click(); await pendingStampLocks(a, 2);
      }
      expect(await stored(a)).toEqual([ito.id]);
    } finally { await releaseStampLock(a); }
    await reset.waitForFunction(t => performance.timeOrigin !== t, beforeReload);
    await expect.poll(() => stored(a), {timeout: 1000, intervals: [10, 30, 80]}).toEqual(order === 'reset-first' ? [rhythm.id] : []);
    await expect.poll(() => stored(b), {timeout: 1000, intervals: [10, 30, 80]}).toEqual(order === 'reset-first' ? [rhythm.id] : []);
  });
}
