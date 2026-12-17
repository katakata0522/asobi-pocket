import { test, expect } from '@playwright/test';
import { acceptGameExits, openDetailScores } from './game-navigation';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ context }) => {
  // Match the existing non-production fixture. Don't send analytics or fetch fonts.
  await context.route('https://**', route => route.abort());
});

const GAME = '/?asobi_test=1#game/ito';
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('asobi_scoreboard_players') || 'null'));
const scores = page => page.locator('#scoreboard-players-list .score-value');
const names = page => page.locator('#scoreboard-players-list .score-player-name');
const control = (page, index, action) =>
  page.locator(`#scoreboard-players-list .scoreboard-row:nth-child(${index + 1}) [data-quality-score="${action}"]`);

async function startPair(a, context) {
  const b = await context.newPage();
  await Promise.all([a.goto(GAME), b.goto(GAME)]);
  for (const page of [a, b]) {
    await expect(page.locator('#btn-start-ito')).toBeVisible();
    await openDetailScores(page);
    await expect(page.locator('#scoreboard-drawer')).toBeVisible();
  }
  expect(await stored(a), 'opening the drawer does not rewrite existing storage').toBeNull();
  return b;
}

async function rename(page, index, newName) {
  const name = names(page).nth(index);
  await name.fill(newName);
  await name.blur();
  await expect(name).toHaveValue(newName);
}

async function refreshBoard(page) {
  await page.reload();
  await openDetailScores(page);
  await expect(page.locator('#scoreboard-drawer')).toBeVisible();
}

async function warmIds(a, b, labels, firstScore = 0) {
  // A migrates the normal two default rows via actual save/score controls, not seeded localStorage.
  if (labels.length > 2) await a.locator('#btn-add-player').click();
  for (const [index, label] of labels.entries()) await rename(a, index, label);
  for (let n = 0; n < firstScore; n++) await control(a, 0, 'plus').click();
  const saved = await stored(a);
  expect(saved.map(row => row.name)).toEqual(labels);
  expect.soft(new Set(saved.map(row => row.id)).size, 'the migrated rows have distinct identities').toBe(labels.length);
  expect.soft(saved.every(row => typeof row.id === 'string'), 'each saved row has an identity').toBe(true);
  // B was already open; reload only before the actions under test so it shares the migrated roster.
  await refreshBoard(b);
  for (const [index, label] of labels.entries()) await expect(names(b).nth(index)).toHaveValue(label);
  return saved;
}

test('得点表：先に開いた2つのタブの加点をどちらも残す', async ({ page: a, context }) => {
  const b = await startPair(a, context);
  await warmIds(a, b, ['あき', 'ゆい']);
  await expect(scores(a)).toHaveText(['0', '0']);
  await expect(scores(b)).toHaveText(['0', '0']);
  await control(a, 0, 'plus').click();
  await expect(scores(a)).toHaveText(['1', '0']);
  await control(b, 0, 'plus').click();
  await expect.soft(scores(b), '同じ人の+1を最新得点に加算する').toHaveText(['2', '0']);
  expect.soft((await stored(a)).map(row => row.score)).toEqual([2, 0]);
  await refreshBoard(a);
  await expect(scores(a)).toHaveText(['2', '0']);
});

test('得点表：同名の先頭行を削除しても、別タブは選んだ行だけを加点する', async ({ page: a, context }) => {
  const b = await startPair(a, context);
  const before = await warmIds(a, b, ['あき', 'あき', 'あき']);
  await control(a, 0, 'del').click();
  await expect(scores(a)).toHaveText(['0', '0']);
  await control(b, 2, 'plus').click();
  await expect.soft(scores(b), '削除行を復活させず元の3行目に加点').toHaveText(['0', '1']);
  const after = await stored(b);
  expect.soft(after.map(row => row.id)).toEqual(before.slice(1).map(row => row.id));
  expect.soft(after.map(row => row.score)).toEqual([0, 1]);
  await refreshBoard(b);
  await expect(scores(b)).toHaveText(['0', '1']);
});

test('得点表：得点リセット後の別タブ加点は0点から始まる', async ({ page: a, context }) => {
  const b = await startPair(a, context);
  const before = await warmIds(a, b, ['あき', 'ゆい'], 2);
  await expect(scores(b)).toHaveText(['2', '0']);

  await a.locator('#btn-reset-scores').click();
  const reset = a.getByRole('dialog', { name: 'スコアをリセットしますか？' });
  await reset.getByRole('button', { name: 'リセットする', exact: true }).click();
  await expect(scores(a)).toHaveText(['0', '0']);

  await control(b, 1, 'plus').click();
  await expect.soft(scores(b), 'ゼロに戻した別の人の点を復活させない').toHaveText(['0', '1']);
  expect.soft((await stored(a)).map(row => row.id)).toEqual(before.map(row => row.id));
  await refreshBoard(b);
  await expect(scores(b)).toHaveText(['0', '1']);
});

test('得点表：全データ初期化後、古いタブが元の名前と点を復活させない', async ({ page: a, context }) => {
  const b = await startPair(a, context);
  const before = await warmIds(a, b, ['あき', 'ゆい'], 2);
  await expect(scores(b)).toHaveText(['2', '0']);

  await a.locator('#btn-close-scoreboard').click();
  await acceptGameExits(a);
  await a.locator('#btn-back-home').click();
  await expect(a.locator('#view-home')).toBeVisible();
  await a.locator('#btn-open-settings').click();
  await a.locator('#btn-reset-app-data').click();
  const reset = a.getByRole('dialog', { name: '保存データを初期化しますか？' });
  await Promise.all([
    a.waitForEvent('domcontentloaded'),
    reset.getByRole('button', { name: '初期化する', exact: true }).click(),
  ]);
  expect(await stored(b)).toBeNull();

  await control(b, 1, 'plus').click();
  expect.soft(await stored(b), '古い行のクリックは初期化済みの保存領域に書かない').toBeNull();
  await expect(scores(b)).toHaveText(['0', '0']);
  await expect(names(b).nth(0)).toHaveValue('プレイヤー1');
  await expect(names(b).nth(1)).toHaveValue('プレイヤー2');
  // The next deliberate click, on the current roster, still works.
  await control(b, 1, 'plus').click();
  await expect(scores(b)).toHaveText(['0', '1']);
  const after = await stored(b);
  expect(after.every(row => !before.some(old => old.id === row.id))).toBe(true);
  await refreshBoard(b);
  await expect(scores(b)).toHaveText(['0', '1']);
  await expect(names(b).nth(0)).toHaveValue('プレイヤー1');
});
