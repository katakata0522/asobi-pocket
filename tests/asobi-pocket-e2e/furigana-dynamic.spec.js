import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const cases = JSON.parse(fs.readFileSync(new URL('./furigana-pattern-cases.json', import.meta.url), 'utf8'));

const open = (page, id) => page.goto('./?asobi_test=1#game/' + id);
const base = (locator) => locator.evaluate(el => window.AsobiFurigana.baseText(el).trim());
async function toggle(page) {
  const menu = page.locator('#btn-detail-menu');
  await menu.click();
  await page.locator('label.toggle-switch').filter({has: page.locator('#setting-kids-toggle')}).click();
  await page.locator('#btn-close-settings').click();
  await expect(menu).toBeFocused();
}
async function assertRuby(locator, text) {
  await expect(locator.locator('rt').first()).toBeAttached();
  await expect.poll(() => base(locator)).toBe(text);
}
async function assertUserText(locator, text) {
  await expect(locator).toHaveText(text);
  await expect(locator.locator('rt')).toHaveCount(0);
  expect(await locator.evaluate(el => !el.hasAttribute('data-furigana-ui') && !el.hasAttribute('data-furigana-pattern') && !el.hasAttribute('data-furigana-choices'))).toBe(true);
}
test.beforeEach(async ({page}) => {
  await page.route('https://**', route => route.abort());
});

test('固定テンプレートの正常例とユーザー入力等の拒否例を実DOMで検査する', async ({page}) => {
  await open(page, 'ito');
  await toggle(page);
  const expected = await page.evaluate(cases => {
    const fixture = document.createElement('div');
    fixture.id = 'furigana-test-fixture';
    fixture.hidden = true;
    const values = [];
    const add = (key, text, valid) => {
      const el = document.createElement('div');
      if (key !== null) el.dataset.furiganaPattern = key;
      el.textContent = text;
      fixture.append(el);
      values.push({text, valid});
    };
    for (const [key, inputs] of Object.entries(cases)) {
      for (const text of inputs) {
        add(key, text, true);
        for (const bad of [text + '秘密', '入力:' + text, text.replace(/\d/, '<script>'), text + '\n任意']) {
          if (bad !== text) add(key, bad, false);
        }
      }
    }
    for (const key of ['__proto__','constructor','anything']) add(key,'30秒',false);
    add(null, '保存', false);
    add(null, 'お題を変える', false);
    document.body.append(fixture);
    return values;
  }, cases);
  await expect.poll(() => page.locator('#furigana-test-fixture > div').evaluateAll(nodes =>
    nodes.map(el => ({text: window.AsobiFurigana.baseText(el), valid: el.querySelectorAll('rt').length > 0}))
  )).toEqual(expected);
  await toggle(page);
  await expect(page.locator('#furigana-test-fixture rt')).toHaveCount(0);
  expect(await page.locator('#furigana-test-fixture > div').allTextContents()).toEqual(expected.map(x=>x.text));
});

test('朝それ・カタカナ禁止の動的タイマー表示は操作中に切り替えても期限を延長しない', async ({page}) => {
  await page.clock.install();
  await open(page, 'katakana-ban');
  const timer = page.locator('#btn-kata-timer');
  const originalRaw = await timer.textContent();
  await toggle(page);
  await expect.poll(() => timer.evaluate(el => window.AsobiFurigana.baseText(el))).toBe(originalRaw);
  await assertRuby(timer, 'タイマースタート (60秒)');
  await timer.click();
  await assertRuby(timer, 'タイマー一時停止');
  await page.clock.runFor(2000);
  const badge = page.locator('.timer-badge-sm');
  const remaining = async () => Number((await base(badge)).match(/\d+/)?.[0]);
  await expect(badge.locator('rt').first()).toBeAttached();
  const before = await remaining();
  expect(before).toBeGreaterThan(0);
  expect(before).toBeLessThanOrEqual(58);
  await toggle(page);
  await expect(badge.locator('rt')).toHaveCount(0);
  expect(await remaining()).toBeLessThanOrEqual(before);
  await toggle(page);
  await expect(badge.locator('rt').first()).toBeAttached();
  const after = await remaining();
  expect(after).toBeLessThanOrEqual(before);
  expect(after).toBeGreaterThan(0);
  await timer.click();
  const stopped = await remaining();
  await assertRuby(timer, '再開する');
  await page.clock.runFor(3000);
  expect(await remaining()).toBe(stopped);
  // Start a separate document, since the Katakana round still has exit protection.
  await page.goto('./?asobi_test=1&furigana_asa_check=1#game/asa-sore');
  const asa = page.locator('#btn-toggle-asa-timer');
  await expect(asa.locator('rt').first()).toBeAttached();
  await asa.click();
  await assertRuby(asa, '一時停止');
});

test('ソフトミッションの固定案内・パスを読めるが、お題本文は編集しない', async ({page}) => {
  await open(page, 'batsu-roulette');
  await toggle(page);
  await assertRuby(page.locator('#btn-batsu-pass'), 'これはパス・引き直す');
  await assertRuby(page.locator('#btn-batsu-done'), 'ミッション達成');
  const mission = page.locator('#batsu-text');
  const initial = await mission.textContent();
  await assertUserText(mission, initial);
  await page.locator('#btn-batsu-pass').click();
  await expect(mission).not.toHaveText(initial);
  await assertRuby(page.locator('#btn-batsu-pass'), 'これはパス・引き直す');
  await expect(mission.locator('rt')).toHaveCount(0);
});

test('俳句の入力カウンターだけを注釈し、入力した句・手渡し・結果の本文を保つ', async ({page}) => {
  await open(page, 'yomibito');
  await toggle(page);
  const phrases = ['保存','正解','参加人数'];
  await page.locator('#input-kami').fill(phrases[0]);
  await assertRuby(page.locator('#haiku-char-count'), 'いま 2文字 ／ 目安 5文字');
  await toggle(page);
  await expect(page.locator('#input-kami')).toHaveValue(phrases[0]);
  await toggle(page);
  await page.locator('#btn-submit-kami').click();
  await expect(page.locator('#input-naka')).toBeVisible();
  await page.locator('#input-naka').fill(phrases[1]);
  await assertRuby(page.locator('#haiku-char-count'), 'いま 2文字 ／ 目安 7文字');
  await page.locator('#btn-submit-naka').click();
  await page.locator('#input-shimo').fill(phrases[2]);
  await assertRuby(page.locator('#haiku-char-count'), 'いま 4文字 ／ 目安 5文字');
  await page.locator('#btn-submit-shimo').click();
  await assertRuby(page.locator('.result-headline'), '合作の一句が完成しました');
  const lines = page.locator('.haiku-line');
  await expect(lines).toHaveText(phrases.map(x=>'「 ' + x + ' 」'));
  await expect(lines.locator('rt')).toHaveCount(0);
});

test('ワードウルフの操作ラベルを読めるが、プレイヤー名・秘密のお題は注釈しない', async ({page}) => {
  await open(page, 'word-wolf');
  await toggle(page);
  await page.locator('.player-custom-accordion summary').click();
  await page.locator('input[data-seat="0"]').fill('保存');
  await page.locator('#btn-start-wolf').click();
  await expect(page.locator('.player-turn-title')).toContainText('保存');
  await expect(page.locator('.player-turn-title rt')).toHaveCount(0);
  await expect(page.locator('#btn-reveal-word rt').first()).toBeAttached();
  const card = page.locator('#secret-word-card');
  await expect(card).toBeHidden();
  await page.locator('#btn-reveal-word').click();
  await expect(card).toBeVisible();
  const word = card.locator('.the-word'), value = await word.textContent();
  await assertUserText(word, value);
  await expect(page.locator('#btn-next-player rt').first()).toBeAttached();
  await toggle(page);
  await expect(card).toBeVisible();
  await assertUserText(word, value);
  await toggle(page);
  await page.locator('#btn-hide-word').click();
  await expect(card).toBeHidden();
});

test('しりとりの重複判定で入力語そのものをルビ・属性へ複製しない', async ({page}) => {
  await open(page, 'word-chain-limit');
  await toggle(page);
  await page.locator('#chain-word-details summary').click();
  const field = page.locator('#chain-word');
  await field.fill('保存');
  await field.press('Enter');
  await assertUserText(page.locator('#chain-word-list'), '保存');
  await field.fill('保存');
  await field.press('Enter');
  await assertRuby(page.locator('.result-headline'), 'アウト判定');
  await assertUserText(page.locator('.result-subline'), '「保存」：もう使った言葉です（重複アウト）');
});

test('嘘の回答が固定辞書と完全一致しても結果本文はユーザー入力として保持する', async ({page}) => {
  await open(page, 'two-truths-one-lie');
  await toggle(page);
  await page.locator('#input-ep1').fill('保存');
  await page.locator('#input-ep2').fill('正解');
  await page.locator('#input-ep3').fill('お題を変える');
  await page.locator('#btn-shuffle-truths').click();
  await page.locator('#btn-reveal-all-truths').click();
  await expect(page.locator('.result-headline rt').first()).toBeAttached();
  await assertUserText(page.locator('.result-subline'), '「お題を変える」');
});

test('PWAはオフラインでもルビ辞書と動的UIを読める', async ({page,context}) => {
  await open(page,'ito');
  await toggle(page);
  await page.waitForFunction(async () => {
    if(!navigator.serviceWorker.controller) return false;
    const names = await caches.keys();
    for (const name of names) {
      const cache = await caches.open(name);
      const paths = (await cache.keys()).map(req=>new URL(req.url).pathname);
      if(paths.some(p=>p.endsWith('/data/furigana.js')) && paths.some(p=>p.endsWith('/js/furigana.js'))) return true;
    }
    return false;
  }, null, {timeout:20000});
  await page.waitForTimeout(1800);
  await context.setOffline(true);
  try {
    await page.reload();
    expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
    await assertRuby(page.locator('#btn-start-ito'),'4人に数字を配る');
    await page.locator('[data-tab="rules"]').click();
    await expect(page.locator('#pane-rules .step-title rt').first()).toBeVisible();
  } finally { await context.setOffline(false); }
});

test('数詞の読みと既存の名称読みを原文を変えずに検査する', async ({page}) => {
  await open(page, 'ito');
  await toggle(page);
  const cases = [
  {
    "key": "people",
    "text": "1人",
    "base": "1人",
    "reading": "ひとり"
  },
  {
    "key": "people",
    "text": "2人",
    "base": "2人",
    "reading": "ふたり"
  },
  {
    "key": "people",
    "text": "4人",
    "base": "4人",
    "reading": "よにん"
  },
  {
    "key": "people",
    "text": "14人",
    "base": "14人",
    "reading": "じゅうよにん"
  },
  {
    "key": "people",
    "text": "24人",
    "base": "24人",
    "reading": "にじゅうよにん"
  },
  {
    "key": "people",
    "text": "94人",
    "base": "94人",
    "reading": "きゅうじゅうよにん"
  },
  {
    "key": "thumbs",
    "text": "1本",
    "base": "1本",
    "reading": "いっぽん"
  },
  {
    "key": "thumbs",
    "text": "3本",
    "base": "3本",
    "reading": "さんぼん"
  },
  {
    "key": "thumbs",
    "text": "6本",
    "base": "6本",
    "reading": "ろっぽん"
  },
  {
    "key": "thumbs",
    "text": "8本",
    "base": "8本",
    "reading": "はっぽん"
  },
  {
    "key": "thumbs",
    "text": "10本",
    "base": "10本",
    "reading": "じゅっぽん"
  },
  {
    "key": "thumbs",
    "text": "11本",
    "base": "11本",
    "reading": "じゅういっぽん"
  },
  {
    "key": "thumbs",
    "text": "13本",
    "base": "13本",
    "reading": "じゅうさんぼん"
  },
  {
    "key": "thumbs",
    "text": "16本",
    "base": "16本",
    "reading": "じゅうろっぽん"
  },
  {
    "key": "thumbs",
    "text": "20本",
    "base": "20本",
    "reading": "にじゅっぽん"
  },
  {
    "key": "count-votes",
    "text": "1票",
    "base": "1票",
    "reading": "いっぴょう"
  },
  {
    "key": "count-votes",
    "text": "3票",
    "base": "3票",
    "reading": "さんぴょう"
  },
  {
    "key": "count-votes",
    "text": "6票",
    "base": "6票",
    "reading": "ろっぴょう"
  },
  {
    "key": "count-votes",
    "text": "8票",
    "base": "8票",
    "reading": "はっぴょう"
  },
  {
    "key": "count-votes",
    "text": "10票",
    "base": "10票",
    "reading": "じゅっぴょう"
  },
  {
    "key": "count-votes",
    "text": "11票",
    "base": "11票",
    "reading": "じゅういっぴょう"
  },
  {
    "key": "count-votes",
    "text": "13票",
    "base": "13票",
    "reading": "じゅうさんぴょう"
  },
  {
    "key": "count-votes",
    "text": "16票",
    "base": "16票",
    "reading": "じゅうろっぴょう"
  },
  {
    "key": "count-votes",
    "text": "20票",
    "base": "20票",
    "reading": "にじゅっぴょう"
  },
  {
    "key": "count-votes",
    "text": "98票",
    "base": "98票",
    "reading": "きゅうじゅうはっぴょう"
  },
  {
    "key": "participants",
    "text": "参加人数：4人",
    "base": "4人",
    "reading": "よにん"
  },
  {
    "key": "remaining-thumbs",
    "text": "残っている親指：13本",
    "base": "13本",
    "reading": "じゅうさんぼん"
  },
  {
    "key": "standup-status",
    "text": "P1：1本 ／ P2：2本",
    "base": "1本",
    "reading": "いっぽん"
  },
  {
    "key": "finger-result",
    "text": "4人から1人を決定しました",
    "base": "4人",
    "reading": "よにん"
  },
  {
    "key": "total-votes",
    "text": "多数決集計（合計 3票）",
    "base": "3票",
    "reading": "さんぴょう"
  },
  {
    "key": "side-votes",
    "text": "A: 6票",
    "base": "6票",
    "reading": "ろっぴょう"
  },
  {
    "key": "votes-percent",
    "text": "8票 (50%)",
    "base": "8票",
    "reading": "はっぴょう"
  },
  {
    "key": "vote-count-label",
    "text": "投票数: 10票",
    "base": "10票",
    "reading": "じゅっぴょう"
  },
  {
    "key": null,
    "text": "数当てゲーム (High & Low / 1〜1000)",
    "base": "数",
    "reading": "すう"
  },
  {
    "key": null,
    "text": "数当てゲーム",
    "base": "数",
    "reading": "すう"
  },
  {
    "key": null,
    "text": "ワードウルフ (Word Wolf)",
    "base": "ワードウルフ",
    "reading": "わーどうるふ"
  },
  {
    "key": null,
    "text": "ピンポンパンゲーム",
    "base": "ピンポンパンゲーム",
    "reading": "ぴんぽんぱんげーむ"
  }
];
  await page.evaluate(cases => {
    const fixture = document.createElement('div');
    fixture.id = 'furigana-reading-fixture';
    fixture.hidden = true;
    for (const row of cases) {
      const el = document.createElement('div');
      if (row.key === null) el.dataset.furiganaUi = row.text;
      else el.dataset.furiganaPattern = row.key;
      el.textContent = row.text;
      fixture.append(el);
    }
    document.body.append(fixture);
  }, cases);
  const values = page.locator('#furigana-reading-fixture > div');
  await expect.poll(() => values.evaluateAll((nodes, cases) => nodes.map((el,i) => ({
    text: window.AsobiFurigana.baseText(el),
    exact: [...el.querySelectorAll('ruby')].some(r => {
      const base = [...r.childNodes].filter(n => !['RT','RP'].includes(n.nodeName)).map(n=>n.textContent).join('');
      return base === cases[i].base && r.querySelector('rt')?.textContent === cases[i].reading;
    })
  })), cases)).toEqual(cases.map(x=>({text:x.text,exact:true})));
  await toggle(page);
  await expect(page.locator('#furigana-reading-fixture rt')).toHaveCount(0);
  expect(await values.allTextContents()).toEqual(cases.map(x=>x.text));
});

test('最新版の準備物表示もふりがなON/OFFで原文を保つ', async ({ page }) => {
  await open(page, 'ng-word');
  const label = page.locator('.detail-compact-meta .meta-item:last-child [data-furigana-ui]');
  const text = '対面はスマホ1台。紙の札は紙とペンも必要';
  await expect(label).toHaveText(text);
  await toggle(page);
  await assertRuby(label, text);
  await toggle(page);
  await expect(label).toHaveText(text);
  await expect(label.locator('rt')).toHaveCount(0);
});

test('最新版のワードウルフはお題ロックとふりがなを両立する', async ({ page }) => {
  await open(page, 'word-wolf');
  const tab = page.locator('[data-tab="presets"]');
  const original = await tab.textContent();
  await toggle(page);
  await page.locator('#btn-start-wolf').click();
  const words = [];
  for (let i = 0; i < 4; i++) {
    await page.locator('#btn-reveal-word').click();
    await expect(tab).toBeDisabled();
    await assertRuby(tab, 'お題は終了後');
    const word = page.locator('.the-word');
    await expect(word.locator('rt')).toHaveCount(0);
    words.push(await word.innerText());
    await page.locator('#btn-next-player').click();
  }
  await page.locator('#btn-finish-talk').click();
  const wolf = words.findIndex(w => words.filter(x => x === w).length === 1);
  expect(wolf).toBeGreaterThanOrEqual(0);
  await page.locator('.btn-vote-target').nth(wolf).click();
  await page.locator('#btn-open-roles').click();
  await expect(tab).toBeDisabled();
  await page.locator('#btn-skip-wolf-guess').click();
  await expect(tab).toBeEnabled();
  await assertRuby(tab, original.trim());
});
