/* Furigana uses only reviewed, explicit text; no remote requests or user-content reading. */
(function () {
  'use strict';
  const selector = '#pane-rules .rules-lead-block .section-title, #pane-rules .rules-lead-block .section-text, #pane-rules .rules-sub-heading, #pane-rules .step-title, #pane-rules .step-desc, #pane-rules .tips-list li, .detail-compact-catch, .classic-rule-title, .classic-rule-desc, .card-summary, [data-furigana-ui], [data-furigana-choices], [data-furigana-pattern]';
  const owned = new WeakMap();
  let root = null, enabled = false, observer = null;
  // Only explicit system-generated numeric templates are eligible.
  // No free-text input, hidden role, secret topic, answer, or player name is used here.
  const R = (text, reading) => ({ text, reading });
  const N = /\d{1,6}/u;
  const signed = /[+\-±]\d{1,5}\.\d{2}/u;
  const digitReadings = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
  // Only expand the irregular reading of system-owned short counts.
  // Longer/zero-padded labels keep the previous kanji-only ruby.
  const shortNumber = value => {
    const raw = value.slice(0, -1);
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 99 || String(n) !== raw) return null;
    const tens = Math.floor(n / 10);
    return { n, ending: n % 10, prefix: tens ? (tens === 1 ? "" : digitReadings[tens]) + "じゅう" : "" };
  };
  const irregularReading = (parts, suffix) => {
    if (!parts) return "";
    if (parts.ending === 0) return parts.prefix.replace(/じゅう$/u, "じゅっ") + suffix;
    const contracted = {1:"いっ",3:"さん",6:"ろっ",8:"はっ"}[parts.ending];
    return contracted ? parts.prefix + contracted + suffix : "";
  };
  const people = {
    source: /\d{1,6}人/u,
    spans(value) {
      if (value === "1人") return [[0, value, "ひとり"]];
      if (value === "2人") return [[0, value, "ふたり"]];
      const parts = shortNumber(value);
      if (parts?.ending === 4) return [[0, value, parts.prefix + "よにん"]];
      return [[value.length - 1, "人", "にん"]];
    }
  };
  const thumbs = {
    source: /\d{1,6}本/u,
    spans(value) {
      const n = Number(value.slice(0, -1));
      const ending = n % 10;
      const reading = ending === 3 ? "ぼん" : n !== 0 && [0, 1, 6, 8].includes(ending) ? "ぽん" : "ほん";
      const joined = irregularReading(shortNumber(value), reading);
      return joined ? [[0, value, joined]] : [[value.length - 1, "本", reading]];
    }
  };
  const votes = {
    source: /\d{1,6}票/u,
    spans(value) {
      const joined = irregularReading(shortNumber(value), "ぴょう");
      return joined ? [[0, value, joined]] : [[value.length - 1, "票", "ひょう"]];
    }
  };
  const numberPatterns = {
    seconds: [[N, R("秒", "びょう")]],
    "remaining-seconds": [[R("残", "のこ"), "り ", N, R("秒", "びょう")], [R("残", "のこ"), "り ", N, " ", R("秒", "びょう")]],
    "kata-timer": [["タイマースタート (", N, R("秒", "びょう"), ")"]],
    "night-confirm": [[R("夜", "よる"), "の", R("確認", "かくにん"), R("中", "ちゅう"), "... (", N, R("秒", "びょう"), ")"]],
    people: [[people]],
    // #103 prefixes its existing, reviewed action text with a system-owned people count.
    "deal-people": [
      [people, "に", R("数字", "すうじ"), "を", R("配", "くば"), "る"],
      [people, "に", R("役職", "やくしょく"), "とお", R("題", "だい"), "を", R("配", "くば"), "る"],
      [people, "に", R("夜", "よる"), "の", R("役職", "やくしょく"), "を", R("配", "くば"), "る"]
    ],
    "haiku-count": [["いま ", N, R("文字", "もじ"), " ／ ", R("目安", "めやす"), " ", N, R("文字", "もじ")]],
    participants: [[R("参加人数", "さんかにんずう"), "：", people]],
    "remaining-thumbs": [[R("残", "のこ"), "っている", R("親指", "おやゆび"), "：", thumbs]],
    "standup-range": [["「いっせーのーで、0〜", N, "」から", R("予想", "よそう"), "してコール"]],
    combo: [["コンボ: ", N, " ", R("回", "かい")]],
    "mash-count": [[R("連打数", "れんだすう"), ": ", N]],
    "vote-count": [[R("投票", "とうひょう"), " (", N, ")"]],
    "doremi-note": [[R("音階", "おんかい"), "を", R("鳴", "な"), "らす (", /(?:ド|レ|ミ|ファ|ソ|ラ|シ)/u, ")"]],
    "nyokki-record": [[N, "ニョッキを", R("記録", "きろく")]],
    "topic-count": [["お", R("題", "だい"), " (", N, ")"]],
    "hint-toggle": [["ヒント ", N, "（", R("公開", "こうかい"), R("中", "ちゅう"), "）"], ["ヒント ", N, "を", R("見", "み"), "る"]],
    "card-count": [["カード", R("枚数", "まいすう"), "：", N, R("枚", "まい")]],
    "seat-num": [[N, R("番", "ばん")]],
    "total-votes": [[R("多数決", "たすうけつ"), R("集計", "しゅうけい"), "（", R("合計", "ごうけい"), " ", votes, "）"]],
    "side-votes": [[/[AB]/u, ": ", votes]],
    "puzzle-num": [[R("問題", "もんだい"), " ", N, " / ", N]],
    "pass-player": [["プレイヤー ", N, " に", R("渡", "わた"), "してください", /[。]?/u]],
    "attempt-count": [[R("予想", "よそう"), R("回数", "かいすう"), ": ", N, R("回", "かい")]],
    "story-number": [[R("第", "だい"), N, R("話", "わ")]],
    "count-warning": [[N, " を", R("言", "い"), "わされたプレイヤーが", R("敗北", "はいぼく"), "です"]],
    "asa-letter": [["「", /[ぁ-ゖァ-ヺ]/u, "」で", R("始", "はじ"), "まる"]],
    "ten-pro": [[R("誤差", "ごさ"), " ", signed, R("秒", "びょう"), "。お", R("見事", "みごと"), "な", R("感覚", "かんかく"), "です。"]],
    "ten-diff": [[R("目標", "もくひょう"), "との", R("差", "さ"), "は ", signed, R("秒", "びょう"), " でした。"]],
    "mash-final": [[N, R("回", "かい"), " ", R("対", "たい"), " ", N, R("回", "かい"), "でタイムアップ", R("決着", "けっちゃく")], [R("両者", "りょうしゃ"), " ", N, R("回", "かい"), " の", R("互角", "ごかく"), R("勝負", "しょうぶ"), "でした"], ["P1 ", N, R("回", "かい"), " ", R("対", "たい"), " P2 ", N, R("回", "かい")]],
    "ito-error": [[R("逆転", "ぎゃくてん"), "していたカードが ", N, " ", R("枚", "まい"), "ありました。"]],
    "score-correct": [[N, " ", R("問", "もん"), R("正解", "せいかい")]],
    majority: [[/[AB]/u, R("派", "は"), "が", R("多数", "たすう"), "（", N, R("対", "たい"), N, "）"], [R("真", "ま"), "っ", R("二", "ふた"), "つに", R("割", "わ"), "れました（", N, R("対", "たい"), N, "）"]],
    "player-winner": [["PLAYER ", N, " の", R("勝利", "しょうり")]],
    "standup-finish": [[R("終了", "しゅうりょう"), "！ プレイヤー ", N, " の", R("負", "ま"), "けです"]],
    "combo-stop": [[N, R("回", "かい"), "コンボでストップ"]],
    "peak-bpm": [[R("最高", "さいこう"), "テンポ BPM ", N, " まで", R("到達", "とうたつ"), "しました"]],
    "highlow-title": [[R("正解", "せいかい"), "！ ", R("数字", "すうじ"), "は「", N, "」でした"]],
    "highlow-sub": [[N, R("回", "かい"), "で", R("正解", "せいかい"), "しました"]],
    "twenty-solved": [[N, R("問", "もん"), "で", R("正解", "せいかい"), "に", R("到達", "とうたつ"), "しました"]],
    "story-title": [[R("第", "だい"), N, R("話", "わ"), "で", R("物語", "ものがたり"), "が", R("完結", "かんけつ"), "しました"]],
    "count-reached": [[N, " に", R("到達", "とうたつ"), "しました"]],
    "count-lost": [[N, " を", R("言", "い"), "ったプレイヤーの", R("負", "ま"), "けです"]],
    "lie-title": [[R("見破", "みやぶ"), "り", R("成功", "せいこう"), "！ #", N, " が", R("嘘", "うそ"), "でした"], [R("騙", "だま"), "し", R("切", "き"), "り", R("成功", "せいこう"), "！ #", N, " が", R("嘘", "うそ"), "でした"], ["#", N, " が", R("嘘", "うそ"), "でした"]],
    "lie-metric": [["#", N, "（", R("嘘", "うそ"), "）"]],
    "count-times": [[N, R("回", "かい")]],
    "count-questions": [[N, R("問", "もん")]],
    "count-points": [[N, / ?/u, R("点", "てん")]],
    "count-items": [[N, R("個", "こ")]],
    "story-count": [[N, R("話", "わ")]],
    "count-words": [[N, R("語", "ご")]],
    "count-votes": [[votes]],
    "votes-percent": [[votes, " (", N, "%)"]],
    "decimal-seconds": [[/\d{1,5}\.\d{2}/u, R("秒", "びょう")]],
    "signed-seconds": [[signed, R("秒", "びょう")]],
    thumbs: [[thumbs]],
    "finger-result": [[people, "から", people, "を", R("決定", "けってい"), "しました"]],
    "confirmation-count": [[R("確認", "かくにん"), R("中", "ちゅう"), " (", N, "/", N, ")"]],
    "asa-history": [[R("今日", "きょう"), R("決", "き"), "まった「それ", R("正解", "せいかい"), "」リスト (", N, R("件", "けん"), ")"]],
    "stopwatch-score": [[/\d{1,5}\.\d{2}/u, R("秒", "びょう"), " (", signed, R("秒", "びょう"), ")"]],
    "pass-terminal": [["プレイヤー ", N, " に", R("端末", "たんまつ"), "を", R("渡", "わた"), "してください。"]],
    "poker-round": [[R("第", "だい"), N, R("局", "きょく"), "の", R("結果", "けっか")]],
    "poker-champion": [["3", R("局", "きょく"), "の", R("結果", "けっか"), "：PLAYER ", N, " の", R("優勝", "ゆうしょう")], ["3", R("局", "きょく"), "の", R("結果", "けっか"), "：", R("引", "ひ"), "き", R("分", "わ"), "け"]],
    "poker-opponent": [["プレイヤー ", N, " が", R("見", "み"), "る", R("相手", "あいて"), "のカード"]],
    "poker-game-title": [[R("対面", "たいめん"), "インディアンポーカー　", R("第", "だい"), N, R("局", "きょく"), " / 3"]],
    "pass-order": [[R("順番", "じゅんばん"), ": ", N, " / ", N, " ", R("人目", "にんめ")]],
    "ito-player-index": [["P", N, "・", N, R("枚目", "まいめ")]],
    "target-record": [[R("目標", "もくひょう"), /\d{1,5}(?:\.\d{1,2})?/u, R("秒", "びょう"), "の", R("記録", "きろく"), "（", R("新", "あたら"), "しい", R("順", "じゅん"), "・", R("直近", "ちょっきん"), R("10回", "じゅっかい"), "）"]],
    "peak-combo": [["これまでの", R("最高記録", "さいこうきろく"), ": ", N, R("回", "かい"), "コンボ"]],
    "vote-count-label": [[R("投票数", "とうひょうすう"), ": ", votes]],
    "word-chain-timeout": [[R("制限時間", "せいげんじかん"), "（", N, R("秒", "びょう"), "）オーバーでアウト"]]
  };
  const escapePattern = text => text.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
  const compile = parts => ({
    parts,
    regex: new RegExp("^" + parts.map(part => "(" + (typeof part === "string" ? escapePattern(part) : part instanceof RegExp ? part.source : part.source instanceof RegExp ? part.source.source : escapePattern(part.text)) + ")").join("") + "$", "u")
  });
  numberPatterns["ten-result"] = [...numberPatterns["ten-pro"], ...numberPatterns["ten-diff"]];
  const compiledPatterns = Object.fromEntries(Object.entries(numberPatterns).map(([key, variants]) => [key, variants.map(compile)]));
  function patternSpans(key, text) {
    if (key === "standup-status") {
      if (!/^P[1-9]\d?：(?:[0-2]本|勝ち抜け)(?: ／ P[1-9]\d?：(?:[0-2]本|勝ち抜け))*$/u.test(text)) return null;
      const out = [];
      for (const match of text.matchAll(/[0-2]本|勝ち抜け/gu)) {
        const offset = Array.from(text.slice(0, match.index)).length;
        if (match[0] === "勝ち抜け") out.push([offset, "勝", "か"], [offset + 2, "抜", "ぬ"]);
        else for (const [start, base, reading] of thumbs.spans(match[0])) out.push([offset + start, base, reading]);
      }
      return out;
    }
    if (!Object.prototype.hasOwnProperty.call(compiledPatterns, key)) return null;
    for (const { parts, regex } of compiledPatterns[key]) {
      const match = regex.exec(text);
      if (!match) continue;
      let offset = 0;
      const spans = [];
      parts.forEach((part, i) => {
        const value = match[i + 1];
        if (part?.reading) spans.push([offset, value, part.reading]);
        else if (typeof part?.spans === "function") {
          for (const [start, base, reading] of part.spans(value)) spans.push([offset + start, base, reading]);
        }
        offset += Array.from(value).length;
      });
      return spans;
    }
    return null;
  }
  function annotate(el) {
    if (!enabled || !el.isConnected || el.querySelector('ruby[data-furigana-owned]') || el.children.length) return;
    const base = el.textContent;
    const trimmed = base.trim();
    const choices = el.getAttribute("data-furigana-choices");
    const exact = el.getAttribute("data-furigana-ui");
    const pattern = el.getAttribute("data-furigana-pattern");
    let spans = pattern === null ? null : patternSpans(pattern, trimmed);
    if (!spans) {
      if (choices !== null) {
        if (!choices.split("|").includes(trimmed)) return;
      } else if (exact !== null) {
        if (exact !== trimmed) return;
      } else if (pattern !== null) return;
      const dict = window.ASOBI_FURIGANA_READINGS;
      spans = dict && Object.prototype.hasOwnProperty.call(dict, trimmed) ? dict[trimmed] : null;
    }
    // Keep the existing name reading for titles without Han characters only.
    // A Han-containing title must have a reviewed dictionary entry.
    if ((!spans || !spans.length) && exact === trimmed &&
        !/[\p{Script=Han}々]/u.test(trimmed)) {
      const fallback = el.getAttribute("data-furigana-title-reading");
      if (fallback && /^[ぁ-ゖー・ ]+$/u.test(fallback)) spans = [[0, trimmed, fallback]];
    }
    if (!spans || !spans.length) return;
    const chars = Array.from(trimmed);
    const fragment = document.createDocumentFragment();
    const leading = base.indexOf(trimmed);
    if (leading > 0) fragment.append(document.createTextNode(base.slice(0, leading)));
    let previous = 0;
    for (const [start, part, reading] of spans) {
      const count = Array.from(part).length;
      if (start < previous || chars.slice(start, start + count).join('') !== part) return;
      fragment.append(document.createTextNode(chars.slice(previous, start).join('')));
      const ruby = document.createElement('ruby');
      ruby.dataset.furiganaOwned = '';
      ruby.append(document.createTextNode(part));
      const rt = document.createElement('rt');
      rt.textContent = reading;
      ruby.append(rt);
      fragment.append(ruby);
      previous = start + count;
    }
    fragment.append(document.createTextNode(chars.slice(previous).join('') + base.slice(leading + trimmed.length)));
    const state = { labelled: false, base };
    if (el.matches('button,[role="button"]') && !el.hasAttribute('aria-label')) {
      el.setAttribute('aria-label', trimmed);
      state.labelled = true;
    }
    owned.set(el, state);
    el.classList.add('furigana-annotated');
    el.dataset.furiganaAnnotated = '';
    el.replaceChildren(fragment);
  }
  function revert(el) {
    const state = owned.get(el);
    if (!state) return;
    // Preserve updated control labels; remove only annotations still present.
    for (const ruby of el.querySelectorAll(':scope > ruby[data-furigana-owned]')) {
      const base = Array.from(ruby.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data).join('');
      ruby.replaceWith(document.createTextNode(base));
    }
    el.normalize();
    if (state.labelled && el.getAttribute('aria-label') === state.base.trim()) el.removeAttribute('aria-label');
    el.classList.remove('furigana-annotated');
    delete el.dataset.furiganaAnnotated;
    owned.delete(el);
  }
  function scan(container) {
    if (!enabled || !container) return;
    if (container.nodeType === Node.ELEMENT_NODE && container.matches(selector)) annotate(container);
    if (container.querySelectorAll) container.querySelectorAll(selector).forEach(annotate);
  }
  function setEnabled(value) {
    enabled = Boolean(value);
    if (!root) return;
    root.classList.toggle("furigana-mode-enabled", enabled);
    observer?.disconnect();
    if (!enabled) {
      root.querySelectorAll('[data-furigana-annotated]').forEach(revert);
      return;
    }
    scan(root);
    observer = new MutationObserver(records => {
      const pending = new Set();
      for (const entry of records) {
        const target = entry.target.nodeType === Node.ELEMENT_NODE ? entry.target : entry.target.parentElement;
        const candidate = target?.closest(selector);
        if (candidate && root.contains(candidate) && !candidate.querySelector('ruby[data-furigana-owned]')) {
          if (owned.has(candidate)) revert(candidate);
          pending.add(candidate);
        }
        if (entry.type === 'childList') for (const node of entry.addedNodes) if (node.nodeType === Node.ELEMENT_NODE && !node.matches('ruby[data-furigana-owned],rt')) pending.add(node);
      }
      pending.forEach(scan);
    });
    observer.observe(root, {childList: true, subtree: true, characterData: true});
  }
  function titleHtml(title) {
    const dict = window.ASOBI_FURIGANA_READINGS;
    const spans = dict && Object.prototype.hasOwnProperty.call(dict, title) ? dict[title] : null;
    if (!spans?.length) return null;
    const chars = Array.from(title);
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    let html = '', previous = 0;
    for (const [start, part, reading] of spans) {
      const count = Array.from(part).length;
      if (start < previous || chars.slice(start, start + count).join('') !== part) return null;
      html += esc(chars.slice(previous, start).join('')) + '<ruby class="game-title-ruby">' + esc(part) + '<rt>' + esc(reading) + '</rt></ruby>';
      previous = start + count;
    }
    return html + esc(chars.slice(previous).join(''));
  }
  function baseText(el) {
    if (!el.querySelector("ruby[data-furigana-owned]")) return el.textContent;
    const clone = el.cloneNode(true);
    clone.querySelectorAll("ruby[data-furigana-owned] > rt").forEach(rt => rt.remove());
    return clone.textContent;
  }
  // Call only for system-owned game metadata, never for topics or answers.
  function markFixedLabel(el, text, titleReading = "") {
    if (!el || typeof text !== "string" || baseText(el) !== text) return false;
    if (owned.has(el)) revert(el);
    el.setAttribute("data-furigana-ui", text);
    if (titleReading && !/[\p{Script=Han}々]/u.test(text) && /^[ぁ-ゖー・ ]+$/u.test(titleReading)) {
      el.setAttribute("data-furigana-title-reading", titleReading);
    } else {
      el.removeAttribute("data-furigana-title-reading");
    }
    annotate(el);
    return true;
  }
  function clearFixedLabel(el) {
    if (!el) return;
    if (owned.has(el)) revert(el);
    el.removeAttribute("data-furigana-ui");
    el.removeAttribute("data-furigana-title-reading");
  }
  window.AsobiFurigana = Object.freeze({
    baseText, titleHtml, markFixedLabel, clearFixedLabel,
    init(element, value) { root = element; setEnabled(value); },
    setEnabled
  });
})();
