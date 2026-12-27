import { test, expect } from '@playwright/test';
import { acceptGameExits } from './game-navigation';

const expected = {
  "duel-reflex": [
    {
      "field": "overview",
      "expected": "スマホを机に置き、2人で画面の上と下に分かれます。待つ合図から「GO!」に変わったら、自分の場所を先にタップした人に1点。合図より早く押したら相手に1点が入ります。先に3点取った人が勝ちです。"
    }
  ],
  "duel-mash": [
    {
      "field": "r3d",
      "expected": "メーターを相手側の端まで押せば勝ちです。15秒たったら、メーターが相手側に寄っている人が勝ちます。 真ん中のままなら引き分けです。"
    }
  ],
  "duel-color": [
    {
      "field": "r3t",
      "expected": "先に5点取った人が勝ち"
    },
    {
      "field": "r3d",
      "expected": "正解すると1点増え、間違えると1点減ります（0点より下にはなりません）。先に5点取った人が勝ちです。"
    }
  ],
  "bomb-timer": [
    {
      "field": "overview",
      "expected": "時間モード（15〜30秒・30〜60秒・60〜100秒）を選べる時限爆弾タイマー！お題（例: 「赤いもの」「日本の駅名」）に答えたらスマホを隣の人へパス！手元で爆発した人が負けです。"
    },
    {
      "field": "r1d",
      "expected": "お題と時間モード（15〜30秒、30〜60秒、60〜100秒のいずれか）を選び、スタートします。"
    },
    {
      "field": "r2d",
      "expected": "お題に合う言葉を1つ言ったら「答えた・次へパス」を押し、時計回りにスマホを隣の人へ渡してください。"
    }
  ],
  "katakana-ban": [
    {
      "field": "r3d",
      "expected": "ほかの人は分かったら声に出します。当たったら「正解 (+1点)」、出題者がカタカナの言葉を使ったら「カタカナを言った」、難しいお題は「パス」を押します。時間内に次のお題へ進みます。"
    }
  ],
  "sea-turtle": [
    {
      "field": "tip1",
      "expected": "「その人はお店で働いていますか？」「雨が降っていましたか？」のように、はい・いいえで答えられる質問で少しずつ確かめましょう。"
    }
  ],
  "ten-seconds": [
    {
      "field": "overview",
      "expected": "目標の秒数を選び、スタートを押します。時間の数字は見えなくなるので、自分の感覚で秒数を数えましょう。ストップを押して、目標に一番近い人が勝ちです。"
    }
  ],
  "one-night-werewolf": [
    {
      "field": "r3d",
      "expected": "いちばん票が多い人を選びます。最多票が2人以上ならその人たち全員を選びます。全員が1票ずつなら「処刑なし」を選びます。"
    },
    {
      "field": "r4d",
      "expected": "最後の役職で判定します。人狼を1人でも選べば村の勝ち。選べなければ人狼の勝ちです。人狼がいなければ「処刑なし」で全員の勝ち、誰かを選ぶと全員の負けです。"
    }
  ],
  "yomibito": [
    {
      "field": "catchphrase",
      "expected": "1人ずつ5・7・5を作ろう！みんなの言葉をつなげるとどんな句になる？"
    },
    {
      "field": "r2d",
      "expected": "例：「おなかがすいた」と入力します。前の人の言葉は見ないでください。"
    }
  ],
  "rhythm-box": [
    {
      "field": "r2d",
      "expected": "ゆっくりか速いリズムを選んで「リズムスタート」を押します。BPMは1分間の拍の数で、大きい数字ほど速くなります。"
    }
  ],
  "stand-up-game": [
    {
      "field": "overview",
      "expected": "みんなが立てた親指の合計を、親の番の人が当てる遊びです。当たった親は片手を抜き、両手が抜けたら勝ち抜けです。画面には今の親と、残っている親指の数が表示されます。"
    },
    {
      "field": "r2d",
      "expected": "掛け声と同時に、残っている手から0本、1本、2本の好きな本数を立てます。片手しか残っていない人は0本か1本です。"
    },
    {
      "field": "r3d",
      "expected": "親が言った数字と全員が立てた親指の合計が同じなら、「的中・片手を抜く」を押し、親だけ片手を抜きます。外れたら「外れ・次の親へ」を押します。両手が抜けた人は勝ち抜け、最後に残った1人が負けです。"
    },
    {
      "field": "tip0",
      "expected": "親の数字と全員の親指の合計が同じなら片手を抜けます。最初から両手が抜けるわけではありません。"
    }
  ],
  "ping-pong-pang": [
    {
      "field": "r3d",
      "expected": "指された人が次のリズムで「ピン！」と言い、そこから「ポン」「パン」を繰り返します。言葉や順番を間違えたらアウトです。"
    },
    {
      "field": "r4d",
      "expected": "自動加速がONなら、続けるほどリズムが速くなります。ミスしたときはリセットして、どこまで続けられたかを確認しましょう。"
    }
  ],
  "takenoko-nyokki": [
    {
      "field": "overview",
      "expected": "「たけのこたけのこニョッキッキ！」の合図の後、誰からでも「1ニョッキ！」「2ニョッキ！」と言って立ち上がります。誰かと同時に言った人、または最後まで残った1人が負けです。"
    },
    {
      "field": "r2d",
      "expected": "順番は決めません。誰も言っていないタイミングで、まだ言っていない人が次の数字を声に出します。1人だけ言えたら画面の記録ボタンを押しましょう。"
    }
  ],
  "high-and-low-guess": [
    {
      "field": "overview",
      "expected": "スマホが1〜100か1〜1000の中から秘密の数字を1つ決めます。予想を入力すると「高すぎます」「低すぎます」と教えてくれます。ヒントをもとに、少ない回数で数字を当てる遊びです。"
    },
    {
      "field": "r2d",
      "expected": "予想する数字を1つ入力し、判定を押します。「高すぎます」ならもっと小さい数字、「低すぎます」ならもっと大きい数字を考えます。"
    },
    {
      "field": "r3d",
      "expected": "正解したら当てるまでに何回かかったかが表示されます。順番に別の問題を解いて、その回数を比べても楽しめます。"
    }
  ],
  "counting-game-30": [
    {
      "field": "r3d",
      "expected": "21ゲームなら21、30ゲームなら30を言ってしまった人が負けです。"
    },
    {
      "field": "tip1",
      "expected": "2人で遊ぶときは、相手と自分が言った数の個数を合わせて4個にする作戦があります。21ゲームでは20、16、12…、30ゲームでは29、25、21…の数字を自分の番の最後に言うことがポイントです。"
    }
  ],
  "word-chain-limit": [
    {
      "field": "r3d",
      "expected": "「ん」で終わったり、特別なルールを守れなかったり、選んだ制限時間（3秒・5秒・10秒）を過ぎたりしたらアウトです。条件に合うかはみんなで確認してください。"
    },
    {
      "field": "r4d",
      "expected": "次のラウンドでは別のルールを引いて遊べます。慣れたら途中でルールを変える遊び方も、みんなで決めて試せます。"
    },
    {
      "field": "tip2",
      "expected": "ルールを途中で変える遊び方にする場合は、変えるタイミングを先に決めておきましょう。"
    }
  ],
  "silent-gesture": [
    {
      "field": "r1t",
      "expected": "演じる人だけが画面を見てスタート"
    },
    {
      "field": "r1d",
      "expected": "演じる人にスマホを渡します。答える人には画面が見えないようにして「スタート (60秒)」を押します。最初のお題が表示されます。"
    },
    {
      "field": "r3d",
      "expected": "答えが合っていたら演じる人が「正解・次へ」を押します。難しいお題は「パス」で飛ばせます。"
    },
    {
      "field": "r4d",
      "expected": "60秒が終わったら正解数が表示されます。チームで順番に遊び、正解数を比べましょう。"
    }
  ]
};

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await acceptGameExits(page);
});

function ruleLocator(page, field) {
  if (field === 'overview') return page.locator('#pane-rules .rules-lead-block .section-text');
  if (field === 'catchphrase') return page.locator('.detail-compact-catch');
  if (field.startsWith('tip')) return page.locator('#pane-rules .tips-list li').nth(Number(field.slice(3)));
  const match = field.match(/^r(\d+)(t|d)$/);
  if (!match) throw new Error('Unexpected changed field: ' + field);
  return page.locator('#pane-rules .rules-step-list .rule-step-item').nth(Number(match[1])-1)
    .locator(match[2] === 't' ? '.step-title' : '.step-desc');
}

for (const [id, fields] of Object.entries(expected)) {
  test('corrected rule copy is actually visible: ' + id, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('./?asobi_test=1#game/' + id);
    await page.locator('[data-tab="rules"]').click();
    await expect(page.locator('#pane-rules')).toBeVisible();
    for (const {field, expected} of fields) {
      const locator = ruleLocator(page, field);
      await expect(locator).toBeVisible();
      await expect(locator).toHaveText(expected);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}
