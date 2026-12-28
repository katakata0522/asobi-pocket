/**
 * あそびポケット (Asobi Pocket)
 * ゲームマスター・実践アシストツール集（プロ仕様・エフェクト＆トースト完全統合版）
 */

// 安全タイマーラッパー（SafeTimer連携・ライフサイクル自動破棄）
const safeSetInterval = (fn, ms) => (window.SafeTimer ? window.SafeTimer.setInterval(fn, ms) : setInterval(fn, ms));
const safeClearInterval = (id) => (window.SafeTimer ? window.SafeTimer.clearInterval(id) : clearInterval(id));
const safeSetTimeout = (fn, ms) => (window.SafeTimer ? window.SafeTimer.setTimeout(fn, ms) : setTimeout(fn, ms));
const safeClearTimeout = (id) => (window.SafeTimer ? window.SafeTimer.clearTimeout(id) : clearTimeout(id));

function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderSoundHintMarkup() {
  const isMuted = typeof Sound !== "undefined" ? Boolean(Sound.isMuted) : false;
  return `<div class="tool-sound-hint${isMuted ? "" : " hidden"}" data-sound-hint>
    <span class="tool-sound-hint-text">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>
      <span data-furigana-ui="今は音なしです">今は音なしです</span>
    </span>
    <button type="button" class="btn-sound-hint-enable" data-enable-sound data-furigana-ui="音をONにする">音をONにする</button>
  </div>`;
}

function bindSoundHintInContainer(container) {
  const sync = () => {
    const isMuted = typeof Sound !== "undefined" ? Boolean(Sound.isMuted) : false;
    container.querySelectorAll("[data-sound-hint]").forEach((el) => {
      el.classList.toggle("hidden", !isMuted);
    });
  };
  const onClick = (e) => {
    const btn = e.target.closest("[data-enable-sound]");
    if (!btn) return;
    if (typeof window.enableAsobiSound === "function") {
      window.enableAsobiSound();
    } else if (typeof Sound !== "undefined") {
      Sound.isMuted = false;
      Sound.playClick?.();
    }
    sync();
  };
  container.addEventListener("click", onClick);
  window.addEventListener("asobi:sound-change", sync);
  return () => {
    container.removeEventListener("click", onClick);
    window.removeEventListener("asobi:sound-change", sync);
  };
}

const MAX_SCORE_PLAYERS = 20;

function scoreboardPoints(value) {
  const n = typeof value === "number" || typeof value === "string" ? Number(value) : 0;
  return Number.isFinite(n) ? Math.max(-999999, Math.min(999999, Math.trunc(n))) : 0;
}

function normalizeScorePlayers(saved) {
  const rows = Array.isArray(saved) ? saved.filter(row => row && typeof row === "object" && !Array.isArray(row)) : [];
  return (rows.length ? rows : [{}, {}]).map((row, index) => ({
    name: (typeof row.name === "string" && row.name.trim().slice(0, 40)) || `プレイヤー${index + 1}`,
    score: scoreboardPoints(row.score)
  }));
}

// 得点表に名前がある席はその名前で始める。ゲーム内の変更はその卓で保持する。
function tableRoster() {
  const edits = [];
  function scoreNames() {
    try {
      const saved = JSON.parse(localStorage.getItem("asobi_scoreboard_players") || "[]");
      return normalizeScorePlayers(saved).map(p => p.name);
    } catch { return []; }
  }
  function nameAt(index, scores) {
    const name = edits[index] ?? scores[index] ?? "";
    return name.replace(/\s/g, "") === "プレイヤー" + (index + 1) ? "" : name;
  }
  return {
    mount(container, count) {
      const holder = container.querySelector(".table-roster");
      const scores = scoreNames();
      holder.innerHTML = Array.from({length: count}, (_, i) =>
        `<label class="table-seat"><span data-furigana-pattern="seat-num">${i + 1}番</span> <input maxlength="24" type="text" data-seat="${i}" value="${escapeHTML(nameAt(i, scores))}" placeholder="名前（任意）"></label>`
      ).join("");
      holder.oninput = event => {
        if (event.target.matches("[data-seat]")) edits[Number(event.target.dataset.seat)] = event.target.value;
      };
    },
    labels(count) {
      const scores = scoreNames();
      return Array.from({length: count}, (_, i) => {
        const name = nameAt(i, scores).trim();
        return name ? `${name}（${i + 1}番）` : `プレイヤー ${i + 1}`;
      });
    }
  };
}

function toHiragana(str) {
  if (!str) return "";
  return String(str)
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, m => String.fromCharCode(m.charCodeAt(0) - 0x60));
}

// お題単位の別表記。分類名や部分一致から他のお題へは広げない。
const answerNames = [
  ["ビール", "麦酒"],
  ["シャンパン", "シャンペン", "シャンパーニュ"],
  ["トンボ", "蜻蛉"],
  ["うどん", "饂飩"],
  ["そば", "蕎麦"],
  ["コーヒー", "珈琲"],
  ["紅茶", "こうちゃ"],
  ["X (Twitter)", "X", "エックス", "Twitter", "ツイッター"],
  ["カッパ（レインコート）", "カッパ", "合羽", "レインコート"],
  ["LINE", "ライン"],
  ["YouTube", "ユーチューブ"],
  ["TikTok", "ティックトック"],
  ["Netflix", "ネットフリックス"],
  ["りんご", "林檎"],
  ["なし", "梨"],
  ["いちご", "苺"],
  ["さくらんぼ", "サクランボウ", "桜桃"],
  ["餃子", "ぎょうざ", "ギョーザ"],
  ["からあげ", "唐揚げ", "から揚げ", "唐揚"],
  ["焼肉", "焼き肉", "やきにく"],
  ["すき焼き", "すきやき", "鋤焼き"],
  ["おにぎり", "お握り", "おむすび"],
  ["牛乳", "ぎゅうにゅう"],
  ["豆乳", "とうにゅう"],
  ["お好み焼き", "おこのみやき"],
  ["犬", "いぬ"],
  ["猫", "ねこ"],
  ["雨", "あめ"],
  ["雪", "ゆき"],
  ["海", "うみ"],
  ["山", "やま"],
  ["朝", "あさ"],
  ["夜", "よる"],
  ["水族館", "すいぞくかん"],
  ["動物園", "どうぶつえん"],
  ["映画館", "えいがかん"],
  ["遊園地", "ゆうえんち"],
  ["電車", "でんしゃ"],
  ["鉛筆", "えんぴつ"],
  ["シャープペン", "シャープペンシル", "シャーペン"],
  ["リュック", "リュックサック"],
  ["ポテトチップス", "ポテチ"],
  ["会議", "かいぎ"],
  ["授業", "じゅぎょう"],
  ["昼休み", "ひるやすみ"],
  ["放課後", "ほうかご"],
  ["コピー機", "こぴーき", "複写機"],
  ["先輩", "せんぱい"],
  ["上司", "じょうし"],
  ["宿題", "しゅくだい"],
  ["在宅", "ざいたく"],
  ["出社", "しゅっしゃ"],
  ["温泉", "おんせん"],
  ["旅館", "りょかん"],
  ["高原", "こうげん"],
  ["新幹線", "しんかんせん"],
  ["飛行機", "ひこうき"],
  ["お土産", "おみやげ"],
  ["美術館", "びじゅつかん"],
  ["博物館", "はくぶつかん"],
  ["地図", "ちず"],
  ["海外旅行", "かいがいりょこう"],
  ["国内旅行", "こくないりょこう"],
  ["誕生日会", "たんじょうびかい"],
  ["忘年会", "ぼうねんかい"],
  ["写真", "しゃしん"],
  ["動画", "どうが"],
  ["電話", "でんわ"],
  ["ビデオ通話", "びでおつうわ"],
  ["朝食", "ちょうしょく", "朝ご飯", "朝ごはん", "あさごはん"],
  ["夜食", "やしょく"],
  ["推理小説", "すいりしょうせつ"],
  ["ホラー小説", "ほらーしょうせつ"],
  ["スポーツ観戦", "すぽーつかんせん"],
  ["早起き", "はやおき"],
  ["夜更かし", "夜ふかし", "よふかし"],
  ["手料理", "てりょうり"],
  ["外食", "がいしょく"],
  ["事前相談", "じぜんそうだん"],
  ["予約", "よやく"],
  ["約束", "やくそく"],
  ["趣味", "しゅみ"],
  ["特技", "とくぎ"],
  ["応援", "おうえん"],
  ["励まし", "はげまし"],
  ["休憩", "きゅうけい"],
  ["気分転換", "きぶんてんかん"],
  ["憧れ", "あこがれ"],
  ["尊敬", "そんけい"],
  ["予定", "よてい"],
  ["目標", "もくひょう"],
  ["相談", "そうだん"],
  ["報告", "ほうこく"],
  ["緊張", "きんちょう"],
  ["集中", "しゅうちゅう"],
  ["安心", "あんしん"],
  ["満足", "まんぞく"],
  ["経験", "けいけん"],
  ["思い出", "おもいで", "想い出"],
  ["居酒屋", "いざかや"],
  ["ファミレス", "ファミリーレストラン"],
  ["合コン", "ごうこん", "合同コンパ"],
  ["街コン", "まちこん"],
  ["スマホ", "スマートフォン"],
  ["ノートパソコン", "ノートPC", "ノートピーシー"],
  ["マクドナルド", "マック", "マクド"],
  ["初デート", "はつでーと"],
  ["記念日デート", "きねんびでーと"],
  ["告白", "こくはく"],
  ["カレーライス", "カレー"],
  ["歯ブラシ", "はぶらし"],
  ["電動歯ブラシ", "でんどうはぶらし"],
  ["革靴", "かわぐつ"],
  ["焼き鳥", "焼鳥", "やきとり"],
  ["串カツ", "串かつ", "くしかつ"],
  ["朝寝坊", "あさねぼう"],
  ["有給休暇", "ゆうきゅうきゅうか", "有休", "有給"],
  ["休日出勤", "きゅうじつしゅっきん"],
  ["昇給", "しょうきゅう"],
  ["別れ話", "わかればなし"],
  ["ケンカ", "喧嘩"],
  ["一目惚れ", "一目ぼれ", "ひとめぼれ"],
  ["運命の出会い", "うんめいのであい"],
  ["同棲", "どうせい"],
  ["お化け屋敷", "おばけやしき"],
  ["富士山", "ふじさん"],
  ["花火大会", "はなびたいかい"],
  ["夏祭り", "なつまつり"],
  ["お正月", "おしょうがつ", "正月", "しょうがつ"],
  ["大晦日", "おおみそか"],
  ["自転車", "じてんしゃ"],
  ["電動キックボード", "でんどうきっくぼーど"],
  ["小説", "しょうせつ"],
  ["漫画", "まんが"],
  ["傘", "かさ"],
];
const namesByTopic = new Map();
for (const variants of answerNames) {
  const names = variants.map(toHiragana);
  for (const name of names) namesByTopic.set(name, names);
}

function customWolfPair(value) {
  if (typeof value !== "string") return null;
  const pair = value.split(/\s*[／/＆&]\s*/).map(word => word.trim());
  if (pair.length !== 2 || !pair.every(Boolean) || matchesTopicAnswer(pair[0], pair[1]) || matchesTopicAnswer(pair[1], pair[0])) return null;
  return {citizen: pair[0], wolf: pair[1], category: "自作のお題"};
}

function matchesTopicAnswer(topic, answer) {
  const expected = toHiragana(topic);
  const input = toHiragana(answer);
  if (!input) return false;
  const names = namesByTopic.get(expected) || [expected];
  // このお題について認める呼び方。分類全体への相互置換にはしない。
  if (names.includes("とんぼ") && input === "やんま") return true;
  return names.includes(input);
}

function topicSearchText(value) {
  const text = toHiragana(value);
  const entries = text.split(/\s+(?:&|vs|\/)\s+/i);
  return [text, ...entries.flatMap(entry => namesByTopic.get(entry.trim()) || [])].join(" ");
}

// 山札（デッキ）マネージャー：同じお題の連続出現を100%防止（全件引ききったら再シャッフル＆境界重複防止）
const DeckManager = {
  decks: new Map(),
  lastItems: new Map(),
  getNext(gameId, items) {
    if (!items || items.length === 0) return null;
    if (items.length === 1) return items[0];

    let deck = this.decks.get(gameId);
    if (!deck || deck.length === 0) {
      // 新しい山札を作成してFisher-Yatesシャッフル
      deck = [...items];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      // リシャッフル直後に前回の最後のお題と同じものが先頭に来ないようにガード
      const last = this.lastItems.get(gameId);
      if (last && deck[deck.length - 1] === last && deck.length > 1) {
        [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
      }
      this.decks.set(gameId, deck);
    }
    const item = deck.pop();
    this.lastItems.set(gameId, item);
    return item;
  },
  reset(gameId) {
    this.decks.delete(gameId);
    this.lastItems.delete(gameId);
  }
};

function getActiveTopicsForGame(gameId, presets, selectedScene = "all") {
  let list = presets || [];
  if (typeof window !== "undefined" && window.TopicManager) {
    list = window.TopicManager.getActiveTopics(gameId, presets);
  }
  if (selectedScene && selectedScene !== "all") {
    const filtered = list.filter(item => {
      if (typeof item === "object" && item.scene) {
        return item.scene === selectedScene;
      }
      return true;
    });
    if (filtered.length > 0) return filtered;
  }
  return list;
}

const activeTopicDeckSignatures = new Map();
function drawFromActiveDeck(key, list) {
  const signature = JSON.stringify(list);
  if (activeTopicDeckSignatures.get(key) !== signature) {
    DeckManager.decks.delete(key);
    activeTopicDeckSignatures.set(key, signature);
  }
  return DeckManager.getNext(key, list);
}

function drawShuffledTopic(gameId, presets, selectedScene = "all") {
  const list = getActiveTopicsForGame(gameId, presets, selectedScene);
  if (list.length === 0) return null;
  return drawFromActiveDeck(`${gameId}_${selectedScene}`, list);
}

// 保存した文字列は対象の抽選だけに合流させ、追加・削除後は古い山札を使わない。
const savedTextDeckSignatures = new Map();
function drawSavedTextTopic(gameId, deckId, presets, fallbackDeckId = deckId) {
  const custom = (typeof window !== "undefined" && window.TopicManager?.getCustomTopics?.(gameId)) || [];
  const signature = JSON.stringify(custom);
  if ((savedTextDeckSignatures.get(deckId) ?? "[]") !== signature) {
    DeckManager.reset(deckId);
    savedTextDeckSignatures.set(deckId, signature);
  }
  return DeckManager.getNext(custom.length ? deckId : fallbackDeckId, custom.length ? [...presets, ...custom] : presets);
}

function extractTopicText(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  return item.text || item.title || item.question || JSON.stringify(item);
}

// ===================================================
// 統一ゲームタイマーエンジン（SafeTimer & Sound自動連携）
// ===================================================
class GameTimer {
  constructor({ totalSeconds = 60, onTick = null, onFinish = null, tickSoundInterval = null, title = null, gameId = null, isFloating = false }) {
    this.totalSeconds = totalSeconds;
    this.remainingMs = totalSeconds * 1000;
    this.deadline = 0;
    this.isRunning = false;
    this.timerId = null;
    this.onTick = onTick;
    this.onFinish = onFinish;
    this.tickSoundInterval = tickSoundInterval;
    this.title = title;
    this.gameId = gameId;
    this.isFloating = isFloating;
  }

  get remaining() {
    const ms = this.isRunning ? this.deadline - Date.now() : this.remainingMs;
    return Math.max(0, Math.ceil(ms / 1000));
  }

  start() {
    if (this.isRunning || this.remainingMs <= 0) return;
    this.deadline = Date.now() + this.remainingMs;
    this.isRunning = true;
    if (!this.isFloating) {
      GameTimer.activeTimer = this;
    }
    this.scheduleTick();
  }

  scheduleTick() {
    const ms = Math.max(0, this.deadline - Date.now());
    this.timerId = safeSetTimeout(() => this.tick(), ms ? ms % 1000 || 1000 : 0);
  }

  tick() {
    if (!this.isRunning) return;
    const seconds = this.remaining;
    if (!seconds) this.stop();
    else if (this.tickSoundInterval && seconds <= this.tickSoundInterval && typeof Sound !== "undefined") {
      Sound.playTick?.(900);
    }
    this.onTick?.(seconds, this.totalSeconds);
    if (!seconds) this.onFinish?.();
    else if (this.isRunning) this.scheduleTick();
  }

  stop() {
    if (!this.isRunning) return;
    this.remainingMs = Math.max(0, this.deadline - Date.now());
    this.isRunning = false;
    if (GameTimer.activeTimer === this) {
      GameTimer.activeTimer = null;
    }
    if (this.timerId) {
      safeClearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  pause() {
    if (this.isRunning && !this.remaining) this.tick();
    else this.stop();
  }

  toggle() {
    if (this.isRunning) {
      this.pause();
    } else {
      this.start();
    }
    return this.isRunning;
  }

  reset(newSeconds = this.totalSeconds) {
    this.stop();
    this.totalSeconds = newSeconds;
    this.remainingMs = newSeconds * 1000;
    if (typeof this.onTick === "function") {
      this.onTick(this.remaining, this.totalSeconds);
    }
  }

  destroy() {
    this.stop();
    if (GameTimer.activeTimer === this) {
      GameTimer.activeTimer = null;
    }
    this.onTick = null;
    this.onFinish = null;
  }
}
GameTimer.activeTimer = null;

// グローバル公開（アプリ全体・テスト・SEO連動で安全に共有）
if (typeof window !== "undefined") {
  window.escapeHTML = escapeHTML;
  window.DeckManager = DeckManager;
  window.drawShuffledTopic = drawShuffledTopic;
  window.extractTopicText = extractTopicText;
  window.GameTimer = GameTimer;
}

const GameTools = {
  // ===================================================
  // 0-A. ito（イト・価値観連想ゲーム）
  // ===================================================
  renderIto(container, game) {
    let state = {
      playerCount: game?.initialPlayers ?? 4,
      cardsPerPlayer: 1,
      step: "setup", // setup, passing, talk, result
      isOpening: false,
      selectedScene: "all",
      players: [],
      playerNames: ["プレイヤー1", "プレイヤー2", "プレイヤー3", "プレイヤー4"],
      currentPlayerIdx: 0,
      selectedTopic: "",
      placedOrder: []
    };

    const keyboardActivated = event => event.detail === 0 && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    const focusAfterKeyboard = selector => {
      const next = selector && container.querySelector(selector);
      if (!next || next.disabled) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    };

    function getRandomTopic() {
      const item = drawShuffledTopic(game.id, game.presets, state.selectedScene);
      return extractTopicText(item) || "人気の食べ物 (1: 不人気 〜 100: 国民的大人気)";
    }

    state.selectedTopic = game.articleTopic?.text || getRandomTopic();

    let activePeek = null;

    function stopPeek() {
      const hold = activePeek;
      if (!hold) return;
      activePeek = null;
      if (hold.timer !== null) safeClearTimeout(hold.timer);
      hold.listeners.abort();
      if (hold.pointerId !== undefined && hold.button.hasPointerCapture(hold.pointerId)) {
        hold.button.releasePointerCapture(hold.pointerId);
      }
      hold.mask.textContent = "伏せカード";
      hold.button.classList.remove("btn-warning");
      if (hold.anchorRoot) hold.anchorRoot.style.overflowAnchor = hold.previousOverflowAnchor;
    }

    function startPeek(button, mask, number, input) {
      if (activePeek || state.step !== "talk" || state.isOpening || document.hidden) return;
      const hold = { button, mask, timer: null, listeners: new AbortController(), ...input };
      const signal = hold.listeners.signal;
      activePeek = hold;
      hold.anchorRoot = document.scrollingElement;
      if (hold.anchorRoot) {
        hold.previousOverflowAnchor = hold.anchorRoot.style.overflowAnchor;
        hold.anchorRoot.style.overflowAnchor = "none";
      }

      button.addEventListener("blur", stopPeek, { signal });
      window.addEventListener("blur", stopPeek, { signal });
      window.addEventListener("pagehide", stopPeek, { signal });
      window.addEventListener("scroll", stopPeek, { capture: true, signal });
      window.addEventListener("resize", stopPeek, { signal });
      window.addEventListener("click", stopPeek, { capture: true, signal });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopPeek();
      }, { signal });

      if (hold.pointerId !== undefined) {
        const stopForPointer = (event) => {
          if (event.pointerId === hold.pointerId) stopPeek();
        };
        const eventOptions = { capture: true, signal };
        window.addEventListener("pointerup", stopForPointer, eventOptions);
        window.addEventListener("pointercancel", stopForPointer, eventOptions);
        button.addEventListener("lostpointercapture", stopForPointer, { signal });
        window.addEventListener("pointerdown", (event) => {
          if (event.pointerId !== hold.pointerId) stopPeek();
        }, eventOptions);
        window.addEventListener("pointermove", (event) => {
          if (event.pointerId !== hold.pointerId) return;
          const rect = button.getBoundingClientRect();
          const x = event.clientX, y = event.clientY;
          if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom ||
              Math.hypot(x - hold.x, y - hold.y) > 12 ||
              (event.pointerType === "mouse" && (event.buttons & 1) === 0)) stopPeek();
        }, eventOptions);
        try {
          button.setPointerCapture(hold.pointerId);
        } catch {
          // Window listeners still handle release if capture isn't available.
        }
      } else {
        window.addEventListener("keyup", (event) => {
          if (event.key !== hold.key) return;
          event.preventDefault();
          stopPeek();
        }, { capture: true, signal });
        window.addEventListener("pointerdown", stopPeek, { capture: true, signal });
      }

      hold.timer = safeSetTimeout(() => {
        if (activePeek !== hold) return;
        hold.timer = null;
        if (document.hidden || !button.isConnected || !button.getClientRects().length) {
          stopPeek();
          return;
        }
        mask.innerHTML = `<span class="badge badge-warning font-bold text-sm animate-scale">数字: ${number}</span>`;
        button.classList.add("btn-warning");
        if (typeof Sound !== "undefined") Sound.hapticLight?.();
      }, 400);
    }

    function renderPlayerNames() {
      return Array.from({ length: state.playerCount }, (_, i) => `
                  <input type="text" class="input-player-name" data-idx="${i}" value="${escapeHTML(state.playerNames[i] || 'プレイヤー' + (i + 1))}" placeholder="名前 ${i + 1}">
                `).join('');
    }

    function bindPlayerNames() {
      container.querySelectorAll(".input-player-name").forEach(inp => {
        inp.addEventListener("input", (e) => {
          const idx = parseInt(e.target.dataset.idx, 10);
          state.playerNames[idx] = e.target.value.trim() || `プレイヤー${idx + 1}`;
        });
      });
    }

    function update() {
      stopPeek();
      if (state.step === "setup") {
        container.innerHTML = `
          <div class="tool-card">
            <h3 class="tool-title" data-furigana-ui="ito（イト）設定">ito（イト）設定</h3>

            <div class="setting-group">
              <label class="setting-label"><span data-furigana-ui="参加人数:">参加人数:</span> <span id="val-ito-players" data-furigana-pattern="people" class="badge-num">${state.playerCount}人</span></label>
              <input type="range" class="range-slider" min="2" max="8" value="${state.playerCount}" id="range-ito-players" aria-label="参加人数">
            </div>

            <div class="topic-box mb-4">
              <span class="topic-tag" data-furigana-ui="今回のお題">今回のお題</span>
              <div class="topic-text" id="ito-topic-display">${escapeHTML(state.selectedTopic)}</div>
              <button class="btn btn-sm btn-outline mt-2" id="btn-ito-next-topic" data-furigana-ui="お題を変える">お題を変える</button>
            </div>

            <button class="btn btn-primary btn-block btn-lg" id="btn-start-ito" data-furigana-pattern="deal-people">
              ${state.playerCount}人に数字を配る
            </button>
            <details class="player-custom-accordion">
              <summary class="player-custom-summary" data-furigana-ui="プレイヤー名を個別設定する (任意)">プレイヤー名を個別設定する (任意)</summary>
              <div class="player-names-grid mt-2" id="ito-player-inputs">
                ${renderPlayerNames()}
              </div>
            </details>

            <details class="tool-optional-settings">
              <summary><span data-furigana-pattern="card-count">カード枚数：${state.cardsPerPlayer}枚</span><span aria-hidden="true">⌄</span></summary>
              <div class="setting-group">
                <label class="setting-label" data-furigana-ui="1人のカード枚数:">1人のカード枚数:</label>
                <div class="btn-toggle-group">
                  <button class="btn-toggle ${state.cardsPerPlayer === 1 ? 'active' : ''}" data-cards="1" data-furigana-ui="1枚 (通常)">1枚 (通常)</button>
                  <button class="btn-toggle ${state.cardsPerPlayer === 2 ? 'active' : ''}" data-cards="2" data-furigana-ui="2枚 (上級)">2枚 (上級)</button>
                </div>
              </div>
            </details>

            <details class="tool-optional-settings">
              <summary><span data-furigana-ui="お題の場面を変える">お題の場面を変える</span><span aria-hidden="true">⌄</span></summary>
              <div class="setting-group">
                <label class="setting-label" data-furigana-ui="シーン別お題フィルター:">シーン別お題フィルター:</label>
                <div class="scene-filter-tabs">
                  <button class="btn-scene ${state.selectedScene === 'all' ? 'active' : ''}" data-scene="all" data-furigana-ui="全て">全て</button>
                  <button class="btn-scene ${state.selectedScene === 'party' ? 'active' : ''}" data-scene="party">パーティー</button>
                  <button class="btn-scene ${state.selectedScene === 'friends' ? 'active' : ''}" data-scene="friends" data-furigana-ui="友達・ドライブ">友達・ドライブ</button>
                  <button class="btn-scene ${state.selectedScene === 'family' ? 'active' : ''}" data-scene="family" data-furigana-ui="家族・子供">家族・子供</button>
                  <button class="btn-scene ${state.selectedScene === 'work' ? 'active' : ''}" data-scene="work">初めて話す人と</button>
                </div>
              </div>
            </details>

          </div>
        `;

        container.querySelectorAll(".btn-scene").forEach(btn => {
          btn.addEventListener("click", () => {
            Sound.playClick();
            state.selectedScene = btn.dataset.scene;
            state.selectedTopic = getRandomTopic();
            update();
          });
        });

        const range = container.querySelector("#range-ito-players");
        range.addEventListener("input", (e) => {
          state.playerCount = parseInt(e.target.value, 10);
          while (state.playerNames.length < state.playerCount) {
            state.playerNames.push(`プレイヤー${state.playerNames.length + 1}`);
          }
          container.querySelector("#btn-start-ito").textContent = `${state.playerCount}人に数字を配る`;
          container.querySelector("#val-ito-players").textContent = `${state.playerCount}人`;
          container.querySelector("#ito-player-inputs").innerHTML = renderPlayerNames();
          bindPlayerNames();
        });

        bindPlayerNames();

        container.querySelectorAll("[data-cards]").forEach(btn => {
          btn.addEventListener("click", () => {
            Sound.playClick();
            state.cardsPerPlayer = parseInt(btn.dataset.cards, 10);
            update();
          });
        });

        container.querySelector("#btn-ito-next-topic").addEventListener("click", () => {
          Sound.playClick();
          state.selectedTopic = getRandomTopic();
          container.querySelector("#ito-topic-display").textContent = state.selectedTopic;
        });

        container.querySelector("#btn-start-ito").addEventListener("click", () => {
          Sound.playSelect();
          const totalCards = state.playerCount * state.cardsPerPlayer;
          const nums = [];
          while (nums.length < totalCards) {
            const rand = Math.floor(Math.random() * 100) + 1;
            if (!nums.includes(rand)) nums.push(rand);
          }

          state.players = [];
          let cardIdx = 0;
          for (let p = 0; p < state.playerCount; p++) {
            const pCards = [];
            for (let c = 0; c < state.cardsPerPlayer; c++) {
              pCards.push(nums[cardIdx++]);
            }
            pCards.sort((a, b) => a - b);
            state.players.push({
              id: p + 1,
              name: state.playerNames[p] || `プレイヤー${p + 1}`,
              numbers: pCards
            });
          }

          state.currentPlayerIdx = 0;
          state.isOpening = false;
          state.step = "passing";
          update();
          container.querySelector("#secret-card-box")?.focus();
        });
      } else if (state.step === "passing") {
        const curPlayer = state.players[state.currentPlayerIdx];
        const progress = Math.round(((state.currentPlayerIdx) / state.playerCount) * 100);

        container.innerHTML = `
          <div class="tool-card text-center">
            <div class="passing-progress-bar"><div class="passing-progress-fill" style="width: ${progress}%"></div></div>
            <div class="passing-header">
              <span class="badge badge-info" data-furigana-pattern="confirmation-count">確認中 (${state.currentPlayerIdx + 1}/${state.playerCount})</span>
              <h2 class="passing-name-call"><span data-furigana-ui="次は「">次は「</span><span class="highlight-name">${escapeHTML(curPlayer.name)}</span><span data-furigana-ui="」さんへ渡してください">」さんへ渡してください</span></h2>
            </div>

            <div class="topic-box-compact my-3">
              <small>お題: ${escapeHTML(state.selectedTopic)}</small>
            </div>

            <div class="secret-card-container">
              <button type="button" class="btn btn-outline btn-block btn-lg secret-card-box" id="secret-card-box" data-furigana-ui="自分の数字をこっそり確認" aria-controls="ito-card-revealed" aria-describedby="ito-card-secrecy-note">
                自分の数字をこっそり確認
              </button>
              <div class="secret-card-revealed hidden" id="ito-card-revealed" tabindex="-1">
                <div class="card-num-badge-group">
                  ${curPlayer.numbers.map(num => `<div class="card-large-number">${num}</div>`).join('')}
                </div>
                <p class="mt-2 text-warning font-bold" data-furigana-ui="数字そのものは言わずに、お題の例えで伝えましょう">数字そのものは言わずに、お題の例えで伝えましょう</p>
              </div>
              <small id="ito-card-secrecy-note" class="text-muted" data-furigana-ui="他の人に見えないように確認してください。">他の人に見えないように確認してください。</small>
            </div>

            <button class="btn btn-primary btn-block btn-lg mt-4 hidden" id="btn-ito-next-person" data-furigana-choices="次の人へ渡す|全員確認完了・話し合いへ">
              ${state.currentPlayerIdx + 1 < state.playerCount ? '次の人へ渡す' : '全員確認完了・話し合いへ'}
            </button>
          </div>
        `;

        const box = container.querySelector("#secret-card-box");
        const revealed = container.querySelector("#ito-card-revealed");
        const nextBtn = container.querySelector("#btn-ito-next-person");

        box.addEventListener("click", () => {
          Sound.playSelect();
          Sound.hapticMedium();
          box.classList.add("hidden");
          revealed.classList.remove("hidden");
          container.querySelector("#ito-card-secrecy-note").classList.add("hidden");
          nextBtn.classList.remove("hidden");
          revealed.focus();
        });

        nextBtn.addEventListener("click", () => {
          Sound.playClick();
          if (state.currentPlayerIdx + 1 < state.playerCount) {
            state.currentPlayerIdx++;
            update();
            container.querySelector("#secret-card-box")?.focus();
          } else {
            state.step = "talk";
            update();
            container.querySelector("#ito-talk-topic")?.focus();
          }
        });
      } else if (state.step === "talk") {
        const allCards = [];
        state.players.forEach(p => {
          p.numbers.forEach((num, idx) => {
            const cardLabel = state.cardsPerPlayer > 1 ? `${p.name} [${idx + 1}枚目]` : p.name;
            allCards.push({
              id: `${p.id}_${idx}`,
              playerId: p.id,
              playerName: cardLabel,
              rawPlayerName: p.name,
              cardIndex: idx + 1,
              number: num,
              placed: false
            });
          });
        });

        if (state.placedOrder.length === 0) {
          state.placedOrder = allCards.map(c => ({ ...c }));
        }

        container.innerHTML = `
          <div class="tool-card">
            <div class="text-center mb-3">
              <span class="badge badge-success" data-furigana-ui="話し合い・カード並べ替え">話し合い・カード並べ替え</span>
              <h3 class="topic-text mt-1" id="ito-talk-topic" tabindex="-1">${escapeHTML(state.selectedTopic)}</h3>
              <p class="text-sm text-muted" data-furigana-ui="Pは人の番号、#は並び順です。みんなの例えを聞き、数字が小さい順に▲▼で動かそう。">Pは人の番号、#は並び順です。みんなの例えを聞き、数字が小さい順に▲▼で動かそう。</p>
            </div>

            <div class="ito-card-list" id="ito-sortable-list">
              ${state.placedOrder.map((card, idx) => `
                <div class="ito-card-item" data-idx="${idx}">
                  <span class="ito-order-num">#${idx + 1}</span>
                  <div class="ito-card-holder">
                    <span class="ito-player-tag"><b data-furigana-pattern="ito-player-index">P${card.playerId}${state.cardsPerPlayer > 1 ? "・" + card.cardIndex + "枚目" : ""}</b><span>${escapeHTML(card.rawPlayerName)}</span></span>
                    <span class="ito-card-masked" id="ito-card-masked-${idx}" data-furigana-ui="伏せカード">伏せカード</span>
                  </div>
                  <div class="ito-card-moves flex items-center gap-1">
                    <button type="button" class="btn btn-xs btn-outline btn-ito-peep" data-peep-idx="${idx}" title="押している間だけこっそり数字を確認" data-furigana-ui="長押し確認">長押し確認</button>
                    <button class="btn btn-sm btn-icon btn-move-up" data-idx="${idx}" aria-label="${escapeHTML(card.playerName)}を1つ上へ" ${idx === 0 ? 'disabled' : ''}>▲</button>
                    <button class="btn btn-sm btn-icon btn-move-down" data-idx="${idx}" aria-label="${escapeHTML(card.playerName)}を1つ下へ" ${idx === state.placedOrder.length - 1 ? 'disabled' : ''}>▼</button>
                  </div>
                </div>
              `).join('')}
            </div>

            <div class="mt-4 flex flex-col gap-2">
              <button class="btn btn-outline btn-block" id="btn-ito-focus-mode" data-furigana-choices="大画面トーク集中モード">
                大画面トーク集中モード
              </button>
              <button class="btn btn-danger btn-block btn-lg" id="btn-ito-open-cards" data-furigana-choices="カードをオープン中…|この順番でオープンする" ${state.isOpening ? 'disabled' : ''}>
                ${state.isOpening ? 'カードをオープン中…' : 'この順番でオープンする'}
              </button>
            </div>
          </div>
        `;

        container.querySelectorAll(".btn-ito-peep").forEach(btn => {
          const idx = parseInt(btn.dataset.peepIdx, 10);
          const maskedEl = container.querySelector(`#ito-card-masked-${idx}`);
          if (!maskedEl) return;
          const number = state.placedOrder[idx].number;
          btn.addEventListener("pointerdown", (event) => {
            if (!event.isPrimary || event.button !== 0) return;
            startPeek(btn, maskedEl, number, {
              pointerId: event.pointerId, x: event.clientX, y: event.clientY
            });
          });
          btn.addEventListener("contextmenu", (event) => event.preventDefault());
          btn.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
              stopPeek();
              return;
            }
            if ((event.key !== " " && event.key !== "Enter") ||
                event.altKey || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            if (!event.repeat) startPeek(btn, maskedEl, number, { key: event.key });
          });
        });

        const focusBtn = container.querySelector("#btn-ito-focus-mode");
        if (focusBtn) {
          focusBtn.addEventListener("click", () => {
            if (typeof TalkFocus !== "undefined") {
              TalkFocus.open(state.selectedTopic, 180);
            }
          });
        }

        container.querySelectorAll(".btn-move-up").forEach(btn => {
          btn.addEventListener("click", event => {
            const keyboardFocus = keyboardActivated(event);
            if (state.isOpening) return;
            const idx = parseInt(btn.dataset.idx, 10);
            if (idx > 0) {
              Sound.playClick();
              Sound.hapticLight();
              const temp = state.placedOrder[idx];
              state.placedOrder[idx] = state.placedOrder[idx - 1];
              state.placedOrder[idx - 1] = temp;
              update();
              if (keyboardFocus) focusAfterKeyboard(`.${idx === 1 ? "btn-move-down" : "btn-move-up"}[data-idx="${idx - 1}"]`);
            }
          });
        });

        container.querySelectorAll(".btn-move-down").forEach(btn => {
          btn.addEventListener("click", event => {
            const keyboardFocus = keyboardActivated(event);
            if (state.isOpening) return;
            const idx = parseInt(btn.dataset.idx, 10);
            if (idx < state.placedOrder.length - 1) {
              Sound.playClick();
              Sound.hapticLight();
              const temp = state.placedOrder[idx];
              state.placedOrder[idx] = state.placedOrder[idx + 1];
              state.placedOrder[idx + 1] = temp;
              update();
              if (keyboardFocus) focusAfterKeyboard(`.${idx === state.placedOrder.length - 2 ? "btn-move-up" : "btn-move-down"}[data-idx="${idx + 1}"]`);
            }
          });
        });

        container.querySelectorAll(".btn-move-up, .btn-move-down").forEach(btn => btn.addEventListener("keydown", preventRepeat));
        const openBtn = container.querySelector("#btn-ito-open-cards");
        openBtn.addEventListener("keydown", preventRepeat);
        openBtn.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          if (state.isOpening) return;
          stopPeek();
          state.isOpening = true;
          openBtn.disabled = true;
          openBtn.textContent = "カードをオープン中…";
          openBtn.classList.add("pulse-scale");
          Sound.playDrumRoll(1.4);
          safeSetTimeout(() => {
            state.isOpening = false;
            state.step = "result";
            const restoreFocus = keyboardFocus && (document.activeElement === document.body || document.activeElement === openBtn);
            update();
            if (restoreFocus) focusAfterKeyboard("#btn-ito-retry");
          }, 1450);
        });
      } else if (state.step === "result") {
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("ito");
        }
        const judged = typeof GameResult !== "undefined"
          ? GameResult.judgeItoOrder(state.placedOrder.map((c) => ({ player: c.playerName, val: c.number })))
          : (() => {
            const errorIndexes = [];
            for (let i = 1; i < state.placedOrder.length; i++) {
              if (state.placedOrder[i].number < state.placedOrder[i - 1].number) errorIndexes.push(i);
            }
            return {
              isPerfect: errorIndexes.length === 0,
              errorIndexes,
              correctCount: state.placedOrder.length - errorIndexes.length,
              total: state.placedOrder.length
            };
          })();

        if (judged.isPerfect) {
          Sound.playFanfare();
          if (typeof Confetti !== "undefined") Confetti.launch(54);
        } else {
          Sound.playWrong();
        }

        const resultHeader = typeof GameResult !== "undefined"
          ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "fixed", subtitle: "fixed:ito-error", metrics: "fixed", metricValues: { "参加人数": "people" } },
            tone: judged.isPerfect ? "win" : "lose",
            eyebrow: judged.isPerfect ? "全員成功" : "順番ミス",
            title: judged.isPerfect ? "完全クリア！" : "惜しい！順番ミス",
            subtitle: judged.isPerfect
              ? "全員の価値観がきれいにシンクロしました。"
              : `逆転していたカードが ${judged.errorIndexes.length} 枚ありました。`,
            metrics: [
              { label: "成功ライン", value: `${judged.correctCount} / ${judged.total}` },
              { label: "参加人数", value: `${state.playerCount}人` }
            ]
          })
          : `<h2>${judged.isPerfect ? "完全クリア！" : "惜しい！順番ミス"}</h2>`;

        container.innerHTML = `
          <div class="tool-card text-center">
            ${resultHeader}

            <div class="topic-box-compact my-3">
              <small>お題: ${escapeHTML(state.selectedTopic)}</small>
            </div>

            <div class="ito-result-cards mt-3">
              ${state.placedOrder.map((card, idx) => {
                const isError = judged.errorIndexes.includes(idx);
                return `
                  <div class="ito-result-card-item ${isError ? 'card-error' : 'card-success'} animate-fade-in">
                    <span class="ito-order-num">#${idx + 1}</span>
                    <span class="ito-player-name">${escapeHTML(card.playerName)}</span>
                    <span class="ito-actual-num">${card.number}</span>
                    ${isError ? '<span class="badge-error" data-furigana-ui="逆転">逆転</span>' : ''}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="mt-4 flex gap-2">
              <button class="btn btn-primary btn-block btn-lg" id="btn-ito-retry" data-furigana-ui="もう一度遊ぶ">もう一度遊ぶ</button>
            </div>
          </div>
        `;

        if (typeof GameResult !== "undefined") {
          GameResult.scrollResultIntoView(container.querySelector(".tool-card"));
        }

        const retryBtn = container.querySelector("#btn-ito-retry");
        retryBtn.addEventListener("keydown", preventRepeat);
        retryBtn.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          state.step = "setup";
          state.isOpening = false;
          state.placedOrder = [];
          state.selectedTopic = getRandomTopic();
          update();
          if (keyboardFocus) focusAfterKeyboard("#btn-start-ito");
        });
      }
    }

    update();
    return stopPeek;
  },

  // ===================================================
  // 4. 2人対戦：⚡ 反射神経タップ対決 (Quick Reflex Duel)
  // ===================================================

  // ===================================================
  // 既存ツール群
  // ===================================================
  renderAsaSore(container, game) {
    const KANA_LIST = [
      "あ", "い", "う", "え", "お",
      "か", "き", "く", "け", "こ",
      "さ", "し", "す", "せ", "そ",
      "た", "ち", "つ", "て", "と",
      "な", "に", "ぬ", "ね", "の",
      "は", "ひ", "ふ", "へ", "ほ",
      "ま", "み", "む", "め", "も",
      "や", "ゆ", "よ",
      "ら", "り", "る", "れ", "ろ",
      "わ",
      "が", "ぎ", "ぐ", "げ", "ご",
      "ざ", "じ", "ず", "ぜ", "ぞ",
      "だ", "で", "ど",
      "ば", "び", "ぶ", "べ", "ぼ",
      "ぱ", "ぴ", "ぷ", "ぺ", "ぽ"
    ];

    function getRandomTopic() {
      const item = drawShuffledTopic(game.id, game.presets);
      return extractTopicText(item) || "コンビニで思わず買ってしまうもの";
    }

    let allKana = false;
    let timerPreset = 60;
    const commonKana = ["あ","い","う","お","か","き","く","こ","さ","し","す","た","ち","つ","て","と","な","は","ひ","ふ","ま","み","や","ゆ"];
    const drawKana = () => DeckManager.getNext(allKana ? "asa-kana-all" : "asa-kana-common", allKana ? KANA_LIST : commonKana);
    let currentKana = drawKana();
    let currentTopic = game.articleTopic?.text || getRandomTopic();
    let answersLog = [];
    let latestDecision = null;

    const asaTimer = new GameTimer({
      totalSeconds: timerPreset,
      tickSoundInterval: 10,
      title: "朝までそれ正解",
      gameId: "asa-sore",
      onTick: (rem) => {
        const numEl = container.querySelector(".asa-timer-num");
        if (numEl) {
          numEl.textContent = `${rem}秒`;
          numEl.className = `asa-timer-num ${rem <= 10 && asaTimer.isRunning ? 'pulse-red' : ''}`;
        }
      },
      onFinish: () => {
        if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
        Toast.warning("考える時間終了！一斉に回答を出しましょう");
        updateTimerBtns();
      }
    });

    function timerButtonText() {
      if (asaTimer.isRunning) return "一時停止";
      return `タイマースタート (${asaTimer.remaining || timerPreset}秒)`;
    }

    function updateTimerBtns() {
      const btn = container.querySelector("#btn-toggle-asa-timer");
      if (btn) {
        btn.textContent = timerButtonText();
        btn.className = `btn ${asaTimer.isRunning ? 'btn-secondary' : 'btn-primary'} btn-sm`;
      }
      const numEl = container.querySelector(".asa-timer-num");
      if (numEl) {
        numEl.textContent = `${asaTimer.remaining}秒`;
        numEl.className = `asa-timer-num ${asaTimer.remaining <= 10 && asaTimer.isRunning ? 'pulse-red' : ''}`;
      }
    }

    const keyboardActivated = event => event?.detail === 0 && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    const focusKeyboard = selector => {
      const next = container.querySelector(selector);
      if (!next) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    };

    function render() {
      const latestCardHtml = latestDecision && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
          furigana: { eyebrow: "fixed" },
          tone: "win",
          eyebrow: "満場一致",
          title: `「${latestDecision.answer}」に決定`,
          subtitle: `「${latestDecision.kana}」で始まる ${latestDecision.topic}`,
          compact: true,
          actionsHtml: '<button type="button" class="btn btn-primary btn-sm" id="btn-asa-next-round" data-furigana-ui="次のお題へ">次のお題へ</button>'
        })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center asa-sore-card">
          ${latestCardHtml ? `<div class="mb-3">${latestCardHtml}</div>` : ""}

          <!-- お題ディスプレイ -->
          <div class="asa-sore-display">
            <div class="asa-kana-badge" data-furigana-pattern="asa-letter">「${escapeHTML(currentKana)}」で始まる</div>
            <div class="asa-topic-main">${escapeHTML(currentTopic)}</div>
            <div class="asa-sore-suffix">…といえば？</div>
          </div>

          <!-- タイマー -->
          <div class="asa-timer-box">
            <div class="asa-timer-header">
              <span data-furigana-ui="考える時間">考える時間</span>
              <strong data-furigana-pattern="seconds" class="asa-timer-num ${asaTimer.remaining <= 10 && asaTimer.isRunning ? 'pulse-red' : ''}">${asaTimer.remaining}秒</strong>
            </div>
            <div class="btn-toggle-group mb-2">
              <button type="button" class="btn-toggle ${timerPreset === 30 ? 'active' : ''}" data-asa-sec="30" data-furigana-ui="30秒">30秒</button>
              <button type="button" class="btn-toggle ${timerPreset === 60 ? 'active' : ''}" data-asa-sec="60" data-furigana-ui="60秒">60秒</button>
            </div>
            <div class="asa-timer-btns">
              <button class="btn ${asaTimer.isRunning ? 'btn-secondary' : 'btn-primary'} btn-sm" id="btn-toggle-asa-timer" data-furigana-pattern="kata-timer" data-furigana-choices="一時停止">
                ${timerButtonText()}
              </button>
              <button class="btn btn-outline btn-sm" id="btn-reset-asa-timer">リセット</button>
            </div>
          </div>

          <label class="asa-all-kana-label text-xs text-sub"><input type="checkbox" id="asa-all-kana" ${allKana ? "checked" : ""}> <span data-furigana-ui="難しい頭文字も使う">難しい頭文字も使う</span></label>
          <div class="asa-controls-grid">
            <button class="btn btn-outline btn-sm" id="btn-shuffle-both" data-furigana-ui="全部シャッフル">全部シャッフル</button>
            <button class="btn btn-outline btn-sm" id="btn-shuffle-kana" data-furigana-ui="頭文字だけ変更">頭文字だけ変更</button>
            <button class="btn btn-outline btn-sm" id="btn-shuffle-topic" data-furigana-ui="テーマだけ変更">テーマだけ変更</button>
          </div>

          <!-- 正解決定メモ機能 -->
          <div class="asa-decision-box">
            <label class="decision-label" data-furigana-ui="全員で議論して決まった「今日のそれ正解」:">全員で議論して決まった「今日のそれ正解」:</label>
            <form class="decision-input-row" id="asa-answer-form">
              <input type="text" required class="decision-input" id="input-asa-answer" placeholder="例: 「${escapeHTML(currentKana)}」から始まる正解を入力...">
              <button class="btn btn-success" id="btn-save-asa-answer" data-furigana-ui="決定">決定</button>
            </form>
          </div>

          <!-- 履歴 ＆ シェア -->
          ${answersLog.length > 0 ? `
            <div class="asa-history-section">
              <h4 class="history-title" data-furigana-pattern="asa-history">今日決まった「それ正解」リスト (${answersLog.length}件)</h4>
              <div class="history-list">
                ${answersLog.map((item, idx) => `
                  <div class="history-item">
                    <div class="history-left">
                      <span class="history-q">「${escapeHTML(item.kana)}」で始まる${escapeHTML(item.topic)}</span>
                      <strong class="history-a">${escapeHTML(item.answer)}</strong>
                    </div>
                    <button class="btn btn-xs btn-outline btn-copy-sore" data-furigana-ui="結果をコピー" data-idx="${idx}">
                      結果をコピー
                    </button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;

      container.querySelector("#btn-asa-next-round")?.addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        latestDecision = null;
        currentKana = drawKana();
        currentTopic = getRandomTopic();
        asaTimer.reset(timerPreset);
        render();
        if (keyboardFocus) focusKeyboard("#input-asa-answer");
      });

      container.querySelectorAll("[data-asa-sec]").forEach(btn => {
        btn.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          const draft = container.querySelector("#input-asa-answer")?.value ?? "";
          timerPreset = parseInt(btn.dataset.asaSec, 10);
          asaTimer.reset(timerPreset);
          render();
          container.querySelector("#input-asa-answer").value = draft;
          if (keyboardFocus) focusKeyboard('[data-asa-sec="' + timerPreset + '"]');
        });
      });

      const kanaToggle = container.querySelector("#asa-all-kana");
      let kanaKeyboard = false;
      kanaToggle.addEventListener("pointerdown", () => { kanaKeyboard = false; });
      kanaToggle.addEventListener("keydown", event => {
        if (event.key !== " ") return;
        if (event.repeat) { event.preventDefault(); return; }
        kanaKeyboard = true;
      });
      kanaToggle.addEventListener("change", event => {
        allKana = event.target.checked;
        currentKana = drawKana();
        render();
        if (kanaKeyboard) focusKeyboard("#asa-all-kana");
      });
      container.querySelector("#btn-shuffle-both").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        latestDecision = null;
        currentKana = drawKana();
        currentTopic = getRandomTopic();
        asaTimer.reset(timerPreset);
        render();
        if (keyboardFocus) focusKeyboard("#btn-shuffle-both");
      });

      container.querySelector("#btn-shuffle-kana").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        latestDecision = null;
        currentKana = drawKana();
        render();
        if (keyboardFocus) focusKeyboard("#btn-shuffle-kana");
      });

      container.querySelector("#btn-shuffle-topic").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        latestDecision = null;
        currentTopic = getRandomTopic();
        render();
        if (keyboardFocus) focusKeyboard("#btn-shuffle-topic");
      });

      container.querySelector("#btn-toggle-asa-timer").addEventListener("click", () => {
        Sound.playClick();
        if (asaTimer.remaining === 0) asaTimer.reset(timerPreset);
        asaTimer.toggle();
        updateTimerBtns();
      });

      container.querySelector("#btn-reset-asa-timer").addEventListener("click", () => {
        Sound.playClick();
        asaTimer.reset(timerPreset);
        updateTimerBtns();
      });

      const inputAns = container.querySelector("#input-asa-answer");
      const answerForm = container.querySelector("#asa-answer-form");
      let keyboardSubmit = false;
      answerForm.addEventListener("pointerdown", () => { keyboardSubmit = false; });
      answerForm.addEventListener("keydown", event => {
        if (event.key !== "Enter" && !(event.key === " " && event.target.id === "btn-save-asa-answer")) return;
        if (event.repeat) { event.preventDefault(); return; }
        keyboardSubmit = true;
      });
      answerForm.addEventListener("submit", event => {
        event.preventDefault();
        const keyboardFocus = keyboardSubmit;
        keyboardSubmit = false;
        const val = inputAns.value.trim();
        if (val) {
          Sound.playFanfare();
          if (typeof Confetti !== "undefined") Confetti.burst(48);
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("asa-sore");
          }
          asaTimer.stop();
          const decided = {
            kana: currentKana,
            topic: currentTopic,
            answer: val
          };
          latestDecision = decided;
          answersLog.unshift(decided);
          inputAns.value = "";
          render();
          if (typeof GameResult !== "undefined") {
            GameResult.scrollResultIntoView(container.querySelector(".result-stage"));
          }
          if (keyboardFocus) focusKeyboard(container.querySelector("#btn-asa-next-round") ? "#btn-asa-next-round" : "#input-asa-answer");
        }
      });

      container.querySelectorAll("#btn-asa-next-round, [data-asa-sec], #btn-shuffle-both, #btn-shuffle-kana, #btn-shuffle-topic").forEach(btn => btn.addEventListener("keydown", preventRepeat));

      container.querySelectorAll(".btn-copy-sore").forEach(btn => {
        btn.addEventListener("click", async () => {
          Sound.playClick();
          const item = answersLog[parseInt(btn.dataset.idx, 10)];
          if (item) {
            const shareText = `【朝までそれ正解】\nお題：「${item.kana}」で始まる${item.topic}…といえば？\n満場一致の正解：『${item.answer}』！`;
            const copied = typeof GameResult !== "undefined" && typeof GameResult.copyText === "function"
              ? await GameResult.copyText(shareText)
              : false;
            if (copied) Toast.success("結果をコピーしました", { furigana: "fixed" });
            else Toast.warning("コピーできませんでした");
          }
        });
      });
    }

    render();
    return () => {
      asaTimer.destroy();
    };
  },

  // ===================================================
  // 1. ワードウルフ (Word Wolf)
  // ===================================================
  renderWordWolf(container, game) { /* Canonical implementation in js/quality/tool-fixes.js */ },

  // ===================================================
  // 2. 爆弾タイマー ＆ 古今東西
  // ===================================================
  renderBombTimer(container, game) {
    let tickId = null;
    let isRunning = false;
    let isExploded = false;
    let timeMode = "normal";
    let rallyCount = 0;
    let bombDeadline = 0;
    let currentTopic = "";

    function getRandomTopic() {
      const item = drawShuffledTopic(game.id, game.presets);
      return extractTopicText(item) || "赤いもの";
    }

    currentTopic = getRandomTopic();

    const bombSvg = `<svg class="bomb-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="29" cy="37" r="19" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="2.5"/>
      <path d="M38 20l5-5M43 15c3-3 8-2 9 2" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="52" cy="17" r="3" fill="var(--primary)"/>
      <path d="M22 31a9 9 0 0 1 7-4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.5"/>
    </svg>`;

    const keyboardActivated = event => event?.detail === 0 && typeof document !== "undefined" && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    function focusAfterExplosion() {
      if (typeof document === "undefined") return "";
      const active = document.activeElement;
      if (!active?.matches?.(":focus-visible") || !container.contains?.(active)) return "";
      if (active.id === "btn-next-topic") return "#btn-next-topic";
      if (["btn-pass-bomb", "btn-stop-bomb"].includes(active.id)) return "#btn-bomb-retry";
      return "";
    }
    function restoreFocus(selector) {
      if (!selector) return;
      const el = container.querySelector(selector);
      if (!el?.focus) return;
      el.focus({ preventScroll: true });
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }

    function render(focusSelector = "") {
      const explodedResultHtml = isExploded && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
          furigana: { eyebrow: "fixed", title: "fixed", subtitle: "fixed", metrics: "fixed", metricValues: { "ラリー記録": "count-times" } },
          tone: "danger",
          eyebrow: "タイムアップ",
          title: "爆発しました！",
          subtitle: "いまスマホを持っていた人の負けです。",
          metrics: [
            { label: "ラリー記録", value: `${rallyCount}回` },
            { label: "お題", value: currentTopic }
          ],
          actionsHtml: `
            <button class="btn btn-primary flex-1" id="btn-bomb-retry" data-furigana-ui="もう一度遊ぶ">もう一度遊ぶ</button>
            <button class="btn btn-outline flex-1" id="btn-bomb-batsu" data-furigana-ui="ソフトミッションを引く">ソフトミッションを引く</button>
          `
        })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center bomb-game-card">
          <div class="topic-box">
            <span class="topic-tag" data-furigana-ui="今回のお題">今回のお題</span>
            <div class="topic-text" id="bomb-topic-text">${escapeHTML(currentTopic)}</div>
            <button class="btn btn-sm btn-outline mt-2" id="btn-next-topic" data-furigana-ui="お題を変える">お題を変える</button>
          </div>

          ${isExploded ? `<div class="my-3">${explodedResultHtml}</div>` : `
            <div class="bomb-visual ${isRunning ? 'ticking' : ''}" id="bomb-visual">
              <div class="bomb-emoji">${bombSvg}</div>
              <div class="bomb-spark ${isRunning ? '' : 'hidden'}" id="bomb-spark" data-furigana-ui="作動中">作動中</div>
            </div>

            <div class="rally-counter-box mb-3 ${isRunning ? '' : 'hidden'}" id="rally-box">
              <span><span data-furigana-ui="ラリー回数:">ラリー回数:</span> <strong id="rally-count-num">${rallyCount}</strong> <span data-furigana-ui="回">回</span></span>
            </div>

            <div class="bomb-status" id="bomb-status" data-furigana-choices="時間モードを選んでスタートします|答えたらボタンを押して隣の人に渡してください">
              ${isRunning ? '答えたらボタンを押して隣の人に渡してください' : '時間モードを選んでスタートします'}
            </div>

            ${!isRunning ? `
              <div class="time-mode-selector mb-3">
                <span class="filter-label" data-furigana-ui="時間設定:">時間設定:</span>
                <div class="btn-toggle-group">
                  <button class="btn-toggle ${timeMode === 'short' ? 'active' : ''}" data-mode="short" data-furigana-ui="15〜30秒">15〜30秒</button>
                  <button class="btn-toggle ${timeMode === 'normal' ? 'active' : ''}" data-mode="normal" data-furigana-ui="30〜60秒">30〜60秒</button>
                  <button class="btn-toggle ${timeMode === 'long' ? 'active' : ''}" data-mode="long" data-furigana-ui="60〜100秒">60〜100秒</button>
                </div>
              </div>
            ` : ''}

            <div class="bomb-controls">
              ${!isRunning ? `
                <button class="btn btn-danger btn-lg btn-block" id="btn-start-bomb" data-furigana-choices="爆弾スタート">
                  爆弾スタート
                </button>
              ` : `
                <button class="btn btn-warning btn-lg btn-block pulse-scale" id="btn-pass-bomb" data-furigana-choices="答えた・次へパス">
                  答えた・次へパス
                </button>
                <button class="btn btn-secondary btn-sm btn-block mt-2" id="btn-stop-bomb" data-furigana-choices="強制停止（リセット）">
                  強制停止（リセット）
                </button>
              `}
            </div>
          `}
          ${renderSoundHintMarkup()}
        </div>
      `;

      container.querySelector("#btn-next-topic").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        currentTopic = getRandomTopic();
        isExploded = false;
        render(keyboardFocus ? "#btn-next-topic" : "");
      });

      if (isExploded) {
        container.querySelector("#btn-bomb-retry")?.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          isExploded = false;
          rallyCount = 0;
          currentTopic = getRandomTopic();
          render(keyboardFocus ? "#btn-start-bomb" : "");
        });
        container.querySelector("#btn-bomb-batsu")?.addEventListener("click", () => {
          Sound.playClick();
          if (typeof window.openBatsuModal === "function") window.openBatsuModal();
          else window.location.hash = "#game/batsu-roulette";
        });
      } else if (!isRunning) {
        container.querySelectorAll("[data-mode]").forEach(btn => {
          btn.addEventListener("click", event => {
            const keyboardFocus = keyboardActivated(event);
            Sound.playClick();
            timeMode = btn.dataset.mode;
            render(keyboardFocus ? `[data-mode="${timeMode}"]` : "");
          });
          btn.addEventListener?.("keydown", preventRepeat);
        });

        container.querySelector("#btn-start-bomb").addEventListener("click", startBomb);
      } else {
        container.querySelector("#btn-pass-bomb").addEventListener("click", () => {
          if (!isRunning) return;
          if (Date.now() >= bombDeadline) { explode(); return; }
          Sound.playClick();
          rallyCount++;
          const numEl = container.querySelector("#rally-count-num");
          if (numEl) numEl.textContent = rallyCount;
        });

        container.querySelector("#btn-stop-bomb").addEventListener("click", resetBomb);
      }
      ["#btn-next-topic", "#btn-start-bomb", "#btn-pass-bomb", "#btn-stop-bomb", "#btn-bomb-retry"].forEach(selector => container.querySelector(selector)?.addEventListener?.("keydown", preventRepeat));
      restoreFocus(focusSelector);
    }

    function startBomb(event) {
      const keyboardFocus = keyboardActivated(event);
      Sound.playSelect();
      isRunning = true;
      isExploded = false;
      rallyCount = 0;

      let minS = 30, maxS = 60;
      if (timeMode === "short") { minS = 15; maxS = 30; }
      else if (timeMode === "long") { minS = 60; maxS = 100; }

      const totalSeconds = Math.floor(Math.random() * (maxS - minS)) + minS;
      const endTime = Date.now() + totalSeconds * 1000;
      bombDeadline = endTime;

      render(keyboardFocus ? "#btn-pass-bomb" : "");

      let tickSpeed = 1000;

      function scheduleTick() {
        if (!isRunning) return;
        const left = endTime - Date.now();

        if (left <= 0) {
          explode();
          return;
        }

        const ratio = left / (totalSeconds * 1000);
        const isUrgent = ratio < 0.25;
        Sound.playBombTick(isUrgent);

        const bombVisual = container.querySelector("#bomb-visual");
        if (bombVisual) {
          if (isUrgent) {
            bombVisual.classList.remove("fast");
            bombVisual.classList.add("critical");
            tickSpeed = 250;
          } else if (ratio < 0.5) {
            bombVisual.classList.add("fast");
            tickSpeed = 500;
          } else {
            tickSpeed = 1000;
          }
        }

        tickId = safeSetTimeout(scheduleTick, tickSpeed);
      }

      GameTimer.activeTimer = {
        title: "爆弾タイマー",
        gameId: "bomb-timer",
        isRunning: true,
        get remaining() { return Math.max(0, Math.ceil((endTime - Date.now()) / 1000)); },
        onFinish: () => {
          explode();
        },
        destroy() {
          isRunning = false;
          if (tickId) safeClearTimeout(tickId);
        }
      };

      scheduleTick();
    }

    function explode() {
      const focus = focusAfterExplosion();
      isRunning = false;
      isExploded = true;
      if (GameTimer.activeTimer && GameTimer.activeTimer.gameId === "bomb-timer") {
        GameTimer.activeTimer = null;
      }
      if (tickId) safeClearTimeout(tickId);
      Sound.playExplosion();
      if (typeof window !== "undefined" && window.StampRally) {
        window.StampRally.markPlayed("bomb-timer");
      }
      render(focus);
      if (typeof GameResult !== "undefined") {
        GameResult.scrollResultIntoView(container.querySelector(".tool-card"));
      }
    }

    function resetBomb(event) {
      const keyboardFocus = keyboardActivated(event);
      isRunning = false;
      isExploded = false;
      if (GameTimer.activeTimer && GameTimer.activeTimer.gameId === "bomb-timer") {
        GameTimer.activeTimer = null;
      }
      if (tickId) safeClearTimeout(tickId);
      render(keyboardFocus ? "#btn-start-bomb" : "");
    }

    const unbindSoundHint = bindSoundHintInContainer(container);
    render();
    return () => {
      unbindSoundHint();
      if (GameTimer.activeTimer && GameTimer.activeTimer.gameId === "bomb-timer") {
        GameTimer.activeTimer = null;
      }
      if (tickId) safeClearTimeout(tickId);
    };
  },

  // ===================================================
  // 3. カタカナ禁止ゲーム（ボブジテン風）
  // ===================================================
  renderKatakanaBan(container, game) {
    const custom = window.TopicManager?.getCustomTopics?.("katakana-ban") || [];
    let presets = [...game.presets, ...custom.map(word => ({ word }))];
    let currentIndex = 0;
    let score = 0;
    let foulCount = 0;
    let isFinished = false;
    let showHint = false;

    function shuffle() {
      for (let i = presets.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [presets[i], presets[j]] = [presets[j], presets[i]];
      }
      currentIndex = 0;
    }

    shuffle();
    if (game && game.articleTopic) {
      const targetWord = typeof game.articleTopic === "string"
        ? game.articleTopic
        : (game.articleTopic.word || game.articleTopic.text || "");
      if (targetWord) {
        const hitIdx = presets.findIndex(p => (typeof p === "string" ? p : p.word) === targetWord);
        if (hitIdx > 0) {
          const [matched] = presets.splice(hitIdx, 1);
          presets.unshift(matched);
        } else if (hitIdx === -1 && typeof game.articleTopic === "object") {
          presets.unshift(game.articleTopic);
        }
        currentIndex = 0;
      }
    }

    const keyboardActivated = event => event?.detail === 0 && typeof document !== "undefined" && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    function focusAfterFinish() {
      if (typeof document === "undefined") return "";
      const active = document.activeElement;
      return active?.matches?.(":focus-visible") && container.contains?.(active) && ["btn-kata-hint", "btn-kata-correct", "btn-kata-fail", "btn-kata-pass", "btn-kata-timer", "btn-kata-reset"].includes(active.id) ? "#btn-katakana-retry" : "";
    }
    function restoreFocus(selector) {
      if (!selector) return;
      const el = container.querySelector(selector);
      if (!el?.focus) return;
      el.focus({ preventScroll: true });
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }

    const kataTimer = new GameTimer({
      totalSeconds: 60,
      tickSoundInterval: 10,
      title: "カタカナーシ",
      gameId: "katakana-ban",
      onTick: (rem) => {
        const badge = container.querySelector(".timer-badge-sm");
        if (badge) {
          badge.textContent = `残り ${rem}秒`;
          badge.className = `timer-badge-sm ${rem <= 10 && kataTimer.isRunning ? 'pulse-red' : ''}`;
        }
      },
      onFinish: () => {
        isFinished = true;
        if (score > 0) {
          Sound.playFanfare();
          if (typeof Confetti !== "undefined") Confetti.burst(48);
        } else if (typeof Sound.playTimeUp === "function") {
          Sound.playTimeUp();
        }
        render(focusAfterFinish());
        if (typeof GameResult !== "undefined") {
          GameResult.scrollResultIntoView(container.querySelector(".tool-card"));
        }
      }
    });

    let paused = false;

    function render(focusSelector = "") {
      const item = presets[currentIndex] || { word: "終了", hint: "すべてのお題が終わりました" };
      const displayWord = item.word || item.text || "お題";
      const displayHint = item.hint || "カタカナ語を使わずに特徴や用途を説明しましょう";

      if (isFinished) {
        const summaryHtml = typeof GameResult !== "undefined"
          ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "score-correct", subtitle: "fixed", metrics: "fixed", metricValues: { "正解数": "count-questions", "カタカナアウト": "count-times" } },
            tone: score > 0 ? "win" : "neutral",
            eyebrow: "タイムアップ",
            title: `${score} 問正解`,
            subtitle: score >= 5 ? "語彙力抜群の好記録です。" : score > 0 ? "ナイス説明でした。" : "次は日本語の言い換えで再挑戦してみましょう。",
            metrics: [
              { label: "正解数", value: `${score}問` },
              { label: "カタカナアウト", value: `${foulCount}回` }
            ],
            actionsHtml: '<button class="btn btn-primary btn-block" id="btn-katakana-retry" data-furigana-ui="もう一度遊ぶ">もう一度遊ぶ</button>'
          })
          : `<h3>終了！ ${score} 問正解</h3><button class="btn btn-primary mt-3" id="btn-katakana-retry" data-furigana-ui="もう一度遊ぶ">もう一度遊ぶ</button>`;

        container.innerHTML = `<div class="tool-card text-center katakana-card">${summaryHtml}</div>`;
        container.querySelector("#btn-katakana-retry").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          isFinished = false;
          showHint = false;
          score = 0;
          foulCount = 0;
          paused = false;
          kataTimer.reset(60);
          shuffle();
          render(keyboardFocus ? "#btn-kata-timer" : "");
        });
        if (typeof document !== "undefined") container.querySelector("#btn-katakana-retry")?.addEventListener?.("keydown", preventRepeat);
        restoreFocus(focusSelector);
        return;
      }

      container.innerHTML = `
        <div class="tool-card text-center katakana-card">
          <div class="card-header-flex">
            <span class="score-badge"><span data-furigana-ui="正解数:">正解数:</span> <strong>${score}</strong></span>
            <span data-furigana-pattern="remaining-seconds" class="timer-badge-sm ${kataTimer.remaining <= 10 && kataTimer.isRunning ? 'pulse-red' : ''}">残り ${kataTimer.remaining}秒</span>
          </div>

          ${kataTimer.isRunning ? `
          <div class="katakana-word-box">
            <div class="katakana-tag" data-furigana-ui="カタカナを使わずに説明">カタカナを使わずに説明</div>
            <div class="katakana-target-word">${escapeHTML(displayWord)}</div>
            <div class="mt-2">
              <button type="button" class="btn btn-xs btn-outline" id="btn-kata-hint" data-furigana-choices="言い換えヒントを隠す|困ったときの言い換えヒント" aria-expanded="${showHint}">
                ${showHint ? '言い換えヒントを隠す' : '困ったときの言い換えヒント'}
              </button>
            </div>
            ${showHint ? `<div class="katakana-subhint mt-2">ヒント例: 「${escapeHTML(displayHint)}」</div>` : ''}
          </div>

          <div class="tool-btn-grid">
            <button class="btn btn-success btn-lg" id="btn-kata-correct" data-furigana-ui="正解 (+1点)">正解 (+1点)</button>
            <button class="btn btn-danger btn-lg" id="btn-kata-fail" data-furigana-ui="カタカナを言った">カタカナを言った</button>
            <button class="btn btn-outline" id="btn-kata-pass">パス</button>
          </div>

          ` : `<p class="topic-box my-3" data-furigana-choices="一時停止中。再開すると同じお題に戻ります。|説明する人だけが画面を見て、スタートを押そう。60秒で何問いけるかな？">${paused ? "一時停止中。再開すると同じお題に戻ります。" : "説明する人だけが画面を見て、スタートを押そう。60秒で何問いけるかな？"}</p>`}
          <div class="timer-controls mt-3">
            <button class="btn ${kataTimer.isRunning ? 'btn-secondary' : 'btn-primary'} btn-sm" id="btn-kata-timer" data-furigana-pattern="kata-timer" data-furigana-choices="タイマー一時停止|再開する">
              ${kataTimer.isRunning ? 'タイマー一時停止' : paused ? '再開する' : 'タイマースタート (60秒)'}
            </button>
            <button class="btn btn-outline btn-sm" id="btn-kata-reset">リセット</button>
          </div>
        </div>
      `;

      const finishIfExpired = () => {
        if (!kataTimer.isRunning || kataTimer.remaining > 0) return false;
        kataTimer.tick();
        return true;
      };

      container.querySelector("#btn-kata-hint")?.addEventListener("click", event => {
        if (!kataTimer.isRunning || finishIfExpired()) return;
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        showHint = !showHint;
        render(keyboardFocus ? "#btn-kata-hint" : "");
      });

      container.querySelector("#btn-kata-correct")?.addEventListener("click", event => {
        if (!kataTimer.isRunning || finishIfExpired()) return;
        const keyboardFocus = keyboardActivated(event);
        Sound.playCorrect();
        score++;
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("katakana-ban");
        }
        nextWord(keyboardFocus ? "#btn-kata-correct" : "");
      });

      container.querySelector("#btn-kata-fail")?.addEventListener("click", event => {
        if (!kataTimer.isRunning || finishIfExpired()) return;
        const keyboardFocus = keyboardActivated(event);
        Sound.playWrong();
        foulCount++;
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("katakana-ban");
        }
        Toast.warning("この問題は0点。次のお題へ！", { furigana: "fixed" });
        nextWord(keyboardFocus ? "#btn-kata-fail" : "");
      });

      container.querySelector("#btn-kata-pass")?.addEventListener("click", event => {
        if (!kataTimer.isRunning || finishIfExpired()) return;
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        nextWord(keyboardFocus ? "#btn-kata-pass" : "");
      });

      container.querySelector("#btn-kata-timer").addEventListener("click", event => {
        if (finishIfExpired()) return;
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        paused = kataTimer.isRunning;
        kataTimer.toggle();
        if (isFinished) return;
        showHint = false;
        render(keyboardFocus ? "#btn-kata-timer" : "");
      });

      container.querySelector("#btn-kata-reset").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        isFinished = false;
        paused = false;
        showHint = false;
        kataTimer.reset(60);
        score = 0;
        foulCount = 0;
        shuffle();
        render(keyboardFocus ? "#btn-kata-reset" : "");
      });
      if (typeof document !== "undefined") ["#btn-kata-hint", "#btn-kata-correct", "#btn-kata-fail", "#btn-kata-pass", "#btn-kata-timer", "#btn-kata-reset"].forEach(selector => container.querySelector(selector)?.addEventListener?.("keydown", preventRepeat));
      restoreFocus(focusSelector);
    }

    function nextWord(focusSelector = "") {
      showHint = false;
      currentIndex++;
      if (currentIndex >= presets.length) {
        shuffle();
      }
      render(focusSelector);
    }

    render();
    return () => {
      kataTimer.destroy();
    };
  },

  // ===================================================
  // 4. 指置きロシアンルーレット (Chwazi風)
  // ===================================================
  renderFingerRoulette(container) { /* Canonical implementation in js/quality/tool-fixes.js */ },

  // ===================================================
  // 5. 究極の2択 ＆ トークガチャ
  // ===================================================
  renderTwoChoices(container, game) {
    const drawChoice = () => {
      const items = getActiveTopicsForGame(game.id, game.presets);
      const deckId = game.id + "_all";
      const signature = JSON.stringify(items);
      if (savedTextDeckSignatures.get(deckId) !== signature) {
        DeckManager.reset(deckId);
        savedTextDeckSignatures.set(deckId, signature);
      }
      return DeckManager.getNext(deckId, items);
    };
    let currentItem = drawChoice();
    let state = {
      votesA: 0,
      votesB: 0,
      selectedSide: null,
      decided: false,
      countingDown: false,
      countdownNum: 3,
      countdownInterval: null
    };

    function stopCountdown() {
      if (state.countdownInterval !== null) safeClearTimeout(state.countdownInterval);
      state.countdownInterval = null;
      state.countingDown = false;
    }

    function startCountdown() {
      if (state.countingDown) return;
      state.countingDown = true;
      state.countdownNum = 3;
      Sound.playTick(800);
      updateCountdownDisplay();

      const deadline = performance.now() + 3 * 800;
      function scheduleTick(delay) {
        const id = safeSetTimeout(() => {
          if (state.countdownInterval !== id || !state.countingDown) return;
          const remaining = Math.max(0, deadline - performance.now());
          const next = Math.ceil(remaining / 800);
          if (next > 0) {
            if (next !== state.countdownNum) {
              state.countdownNum = next;
              Sound.playTick(800 + (3 - next) * 200);
              updateCountdownDisplay();
            }
            scheduleTick(Math.max(1, remaining - (next - 1) * 800));
          } else {
            state.countdownNum = 0;
            stopCountdown();
            Sound.playJajan();
            Sound.hapticMedium();
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("two-choices");
            }
            updateCountdownDisplay("せーの、指差し！");
          }
        }, delay);
        state.countdownInterval = id;
      }
      scheduleTick(800);
    }

    function updateCountdownDisplay(finalText) {
      const el = container.querySelector("#choice-countdown-box");
      if (el) {
        if (finalText) {
          el.innerHTML = `<span class="font-black text-2xl text-danger animate-scale">${finalText}</span>`;
        } else {
          el.innerHTML = `<span class="font-black text-2xl text-primary animate-scale">${state.countdownNum}</span>`;
        }
      }
    }

    const keyboardActivated = event => event?.detail === 0 && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    const focusKeyboard = selector => {
      const next = container.querySelector(selector);
      if (!next) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    };

    function render(keyboardFocusSelector = "") {
      const raw = currentItem || { a: "選択肢A", b: "選択肢B" };
      const item = typeof raw === "string" ? { text: raw } : raw;
      let aText = item.a;
      let bText = item.b;
      if (!aText && item.text) {
        const parts = item.text.split(/ VS | vs | ＶＳ /i);
        aText = parts[0] ? parts[0].trim() : item.text;
        bText = parts[1] ? parts[1].trim() : "もう一方の選択肢";
      } else if (!aText) {
        aText = "選択肢A";
        bText = "選択肢B";
      }

      const totalVotes = state.votesA + state.votesB;
      const pctA = totalVotes > 0 ? Math.round((state.votesA / totalVotes) * 100) : 50;
      const pctB = totalVotes > 0 ? 100 - pctA : 50;

      const majorityTitle = state.votesA > state.votesB
        ? `A派が多数（${state.votesA}対${state.votesB}）`
        : state.votesB > state.votesA
          ? `B派が多数（${state.votesB}対${state.votesA}）`
          : `真っ二つに割れました（${state.votesA}対${state.votesB}）`;
      const majoritySub = state.votesA > state.votesB
        ? `多数派：「${aText}」 — 少数派の理由も聞いてみましょう`
        : state.votesB > state.votesA
          ? `多数派：「${bText}」 — 少数派の理由も聞いてみましょう`
          : "意見が完全同数！お互いのこだわりを語り合いましょう";

      const resultCardHtml = state.decided && totalVotes > 0 && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "majority", subtitle: state.votesA === state.votesB ? "fixed" : null, metrics: "fixed", metricValues: { "A派": "votes-percent", "B派": "votes-percent" } },
            tone: state.votesA === state.votesB ? "neutral" : "win",
            compact: true,
            eyebrow: "多数決の結果",
            title: majorityTitle,
            subtitle: majoritySub,
            metrics: [
              { label: "A派", value: `${state.votesA}票 (${pctA}%)` },
              { label: "B派", value: `${state.votesB}票 (${pctB}%)` }
            ]
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center two-choice-card">
          <div class="two-choice-header" data-furigana-ui="AとBを指差そう。投票は下の＋で数えます。">AとBを指差そう。投票は下の＋で数えます。</div>

          <div class="two-choice-options my-3">
            <button type="button" class="choice-box choice-a ${state.selectedSide === 'a' ? 'selected' : ''}" id="choice-a" aria-pressed="${state.selectedSide === 'a'}">
              <span class="choice-label">A</span>
              <div class="choice-content">${escapeHTML(aText)}</div>
            </button>
            <div class="vs-divider">VS</div>
            <button type="button" class="choice-box choice-b ${state.selectedSide === 'b' ? 'selected' : ''}" id="choice-b" aria-pressed="${state.selectedSide === 'b'}">
              <span class="choice-label">B</span>
              <div class="choice-content">${escapeHTML(bText)}</div>
            </button>
          </div>

          <div class="my-3 p-3 rounded border two-choice-panel">
            <div id="choice-countdown-box" style="min-height: 38px; display: flex; align-items: center; justify-content: center;">
              <span class="text-xs font-bold text-muted" data-furigana-ui="「せーの」で全員一斉に指差し">「せーの」で全員一斉に指差し</span>
            </div>
            <button class="btn btn-warning btn-block btn-lg font-bold mt-2" id="btn-choice-countdown" data-furigana-choices="せーので判定（3・2・1）">
              せーので判定（3・2・1）
            </button>
          </div>

          <div class="my-3 p-3 rounded border text-left two-choice-panel">
            <div class="flex justify-between items-center text-xs font-bold text-muted mb-2">
              <span data-furigana-pattern="total-votes">多数決集計（合計 ${totalVotes}票）</span>
              ${totalVotes > 0 ? `<span class="choice-ratio-label">${pctA}% vs ${pctB}%</span>` : ''}
            </div>

            <div class="choice-meter-track mb-3">
              <div class="choice-meter-a" style="width: ${totalVotes > 0 ? pctA : 50}%;"></div>
              <div class="choice-meter-b" style="width: ${totalVotes > 0 ? pctB : 50}%;"></div>
            </div>

            <div class="flex justify-between items-center text-xs gap-2">
              <div class="flex items-center gap-1">
                <span class="font-bold choice-text-a" data-furigana-pattern="side-votes">A: ${state.votesA}票</span>
                <button class="btn btn-xs btn-outline" id="btn-vote-a-minus" aria-label="Aから1票減らす">−</button>
                <button class="btn btn-xs btn-choice-a" id="btn-vote-a-plus" aria-label="Aに1票追加">＋</button>
              </div>
              <div class="flex items-center gap-1">
                <button class="btn btn-xs btn-outline" id="btn-vote-b-minus" aria-label="Bから1票減らす">−</button>
                <button class="btn btn-xs btn-choice-b" id="btn-vote-b-plus" aria-label="Bに1票追加">＋</button>
                <span class="font-bold choice-text-b" data-furigana-pattern="side-votes">B: ${state.votesB}票</span>
              </div>
            </div>

            ${totalVotes > 0 && !state.decided ? `
              <button class="btn btn-outline btn-sm btn-block mt-3" id="btn-choice-decide" data-furigana-ui="多数決の結果を確定する">多数決の結果を確定する</button>
            ` : ''}
          </div>

          ${resultCardHtml ? `<div class="my-3">${resultCardHtml}</div>` : ''}

          <button class="btn btn-primary btn-lg btn-block mt-3" id="btn-next-choice">
            <span data-furigana-ui="次の究極の2択を引く">次の究極の2択を引く</span>
          </button>
        </div>
      `;

      container.querySelector("#choice-a").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playSelect();
        state.selectedSide = state.selectedSide === "a" ? null : "a";
        render(keyboardFocus ? "#choice-a" : "");
      });
      container.querySelector("#choice-b").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playSelect();
        state.selectedSide = state.selectedSide === "b" ? null : "b";
        render(keyboardFocus ? "#choice-b" : "");
      });

      container.querySelector("#btn-choice-countdown").addEventListener("click", () => {
        startCountdown();
      });

      container.querySelector("#btn-vote-a-plus").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        state.votesA++;
        state.decided = false;
        render(keyboardFocus ? "#btn-vote-a-plus" : "");
      });
      container.querySelector("#btn-vote-a-minus").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        if (state.votesA > 0) {
          Sound.playClick();
          state.votesA--;
          state.decided = false;
          render(keyboardFocus ? "#btn-vote-a-minus" : "");
        }
      });
      container.querySelector("#btn-vote-b-plus").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        state.votesB++;
        state.decided = false;
        render(keyboardFocus ? "#btn-vote-b-plus" : "");
      });
      container.querySelector("#btn-vote-b-minus").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        if (state.votesB > 0) {
          Sound.playClick();
          state.votesB--;
          state.decided = false;
          render(keyboardFocus ? "#btn-vote-b-minus" : "");
        }
      });

      container.querySelector("#btn-choice-decide")?.addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playFanfare();
        state.decided = true;
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("two-choices");
        }
        render(keyboardFocus ? "#btn-next-choice" : "");
      });

      container.querySelector("#btn-next-choice").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        stopCountdown();
        Sound.playClick();
        currentItem = drawChoice();
        state.votesA = 0;
        state.votesB = 0;
        state.selectedSide = null;
        state.decided = false;
        render(keyboardFocus ? "#choice-a" : "");
      });
      ["#choice-a", "#choice-b", "#btn-choice-countdown", "#btn-vote-a-plus", "#btn-vote-a-minus", "#btn-vote-b-plus", "#btn-vote-b-minus", "#btn-choice-decide", "#btn-next-choice"].forEach(selector => container.querySelector(selector)?.addEventListener("keydown", preventRepeat));
      if (keyboardFocusSelector) focusKeyboard(keyboardFocusSelector);
      if (state.countingDown) updateCountdownDisplay();
    }

    render();

    return stopCountdown;
  },

  // ===================================================
  // 6. ウミガメのスープ (水平思考クイズ)
  // ===================================================
  renderSeaTurtle(container, game) {
    const builtInTopics = getActiveTopicsForGame(game.id, game.presets).filter(q => q?.question && q?.answer);
    const presets = game.articleTopic ? [game.articleTopic, ...builtInTopics] : builtInTopics;
    // 記事から選んだ問題と既存の問題番号は維持する。
    const firstPuzzle = game.articleTopic ? 0 : Math.max(0, presets.findIndex(q => q.title === "買えなかったパン"));
    let currentIndex = firstPuzzle;
    let sensitiveRevealed = false;
    let showAnswer = false;
    let solved = false;
    let openedHints = new Set();
    const usedHints = new Set();

    const keyboardActivated = event => event?.detail === 0 && typeof document !== "undefined" && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    function restoreFocus(selector) {
      if (!selector) return;
      const el = container.querySelector(selector);
      if (!el?.focus) return;
      el.focus({ preventScroll: true });
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }

    function render(focusSelector = "") {
      const q = presets[currentIndex] || { title: "お題なし", question: "お題がありません", hints: [], answer: "" };
      const hintsList = Array.isArray(q.hints) ? q.hints : (q.hint ? [q.hint] : []);

      const needsConsent = !sensitiveRevealed && q.title === "ウミガメのスープ" && q.question?.includes("命を絶");
      const solvedBanner = solved && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "fixed", metrics: "fixed", metricValues: { "使ったヒント": "count-items" } },
            tone: "win",
            eyebrow: "謎解きクリア",
            title: "真相に到達しました",
            subtitle: `問題「${q.title || "自作問題"}」をクリア`,
            metrics: [
              { label: "問題番号", value: `${currentIndex + 1} / ${presets.length}` },
              { label: "使ったヒント", value: `${usedHints.size}個` }
            ],
            actionsHtml: `<button class="btn btn-primary btn-block" id="btn-sea-next-solved" data-furigana-ui="次の問題へ進む">次の問題へ進む</button>`
          })
        : "";

      container.innerHTML = `
        <div class="tool-card sea-turtle-card">
          <div class="card-header-flex sea-turtle-head">
            <span class="puzzle-num" data-furigana-pattern="puzzle-num">問題 ${currentIndex + 1} / ${presets.length}</span>
            <div class="nav-btn-group">
              <button class="btn btn-sm btn-outline" id="btn-prev-q" data-furigana-ui="前へ">前へ</button>
              <button class="btn btn-sm btn-outline" id="btn-next-q" data-furigana-ui="次へ">次へ</button>
            </div>
          </div>

          ${!game.articleTopic && currentIndex === firstPuzzle ? '<p class="sea-beginner-link"><a href="seo/sea-turtle-quiz.html#quiz-beginner" data-furigana-ui="初めての方へ：身近な出来事から解く問題を選ぶ ↗">初めての方へ：身近な出来事から解く問題を選ぶ ↗</a></p>' : ''}
          <div class="puzzle-heading">
            <h3 class="puzzle-title">${escapeHTML(q.title || "自作問題")}</h3>
            ${!needsConsent && hintsList.length ? '<button type="button" class="btn btn-outline btn-sm" id="jump-to-hints" aria-controls="puzzle-hints">ヒントへ ↓</button>' : ""}
          </div>
          ${needsConsent ? `<div class="topic-box my-3">
            <p data-furigana-ui="この問題には自死に関する内容があります。「次へ」で別の問題を選べます。">この問題には自死に関する内容があります。「次へ」で別の問題を選べます。</p>
            <button class="btn btn-outline mt-2" id="sea-show-question" data-furigana-ui="この問題を読む">この問題を読む</button>
          </div><div hidden>` : ""}
          <div class="puzzle-question-box">
            <p>${escapeHTML(q.question)}</p>
          </div>

          ${solvedBanner}

          <div class="puzzle-action-box">
            <p class="puzzle-tip" data-furigana-ui="出題者に「YES」「NO」「関係ありません」で答えられる質問を投げかけましょう。">出題者に「YES」「NO」「関係ありません」で答えられる質問を投げかけましょう。</p>

            <div class="gm-sound-response-bar my-3">
              <span class="field-label" data-furigana-ui="出題者リアクション効果音">出題者リアクション効果音</span>
              <div class="gm-sound-btn-grid mt-2">
                <button class="btn btn-success btn-sm" id="btn-ans-yes">YES</button>
                <button class="btn btn-danger btn-sm" id="btn-ans-no">NO</button>
                <button class="btn btn-secondary btn-sm" id="btn-ans-na" data-furigana-ui="関係なし">関係なし</button>
                <button class="btn btn-warning btn-sm" id="btn-ans-good" data-furigana-ui="鋭い質問">鋭い質問</button>
              </div>
            </div>

            ${hintsList.length > 0 ? `
              <div class="phased-hints-section my-3" id="puzzle-hints">
                <span class="field-label" data-furigana-ui="段階的ヒント（詰まったら出題者が公開）">段階的ヒント（詰まったら出題者が公開）</span>
                <div class="phased-hints-list mt-2">
                  ${hintsList.map((h, hIdx) => {
                    const isOpen = openedHints.has(hIdx);
                    return `
                      <div class="phased-hint-item ${isOpen ? 'is-open' : ''}">
                        <button class="btn-phased-hint-toggle" data-hidx="${hIdx}">
                          <span data-furigana-pattern="hint-toggle">ヒント ${hIdx + 1}${isOpen ? '（公開中）' : 'を見る'}</span>
                          <span class="hint-arrow" data-furigana-choices="閉じる|開く">${isOpen ? '閉じる' : '開く'}</span>
                        </button>
                        ${isOpen ? `<div class="phased-hint-content"><p>${escapeHTML(h)}</p></div>` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}

            <div class="btn-group-row mt-3">
              <button class="btn btn-warning flex-1" id="btn-toggle-answer" data-furigana-choices="解答を隠す|真相（解答）を見る">
                ${showAnswer ? '解答を隠す' : '真相（解答）を見る'}
              </button>
              ${!solved ? '<button class="btn btn-success flex-1" id="btn-sea-solved" data-furigana-ui="正解・クリア">正解・クリア</button>' : ''}
            </div>
          </div>

          <div class="puzzle-answer-box ${showAnswer ? '' : 'hidden'}" id="answer-box">
            <span class="answer-label" data-furigana-ui="真相">真相</span>
            <p>${escapeHTML(q.answer)}</p>
            ${q.hostNote ? `<p class="text-sm text-sub mt-2">${escapeHTML(q.hostNote)}</p>` : ''}
          </div>
          ${needsConsent ? "</div>" : ""}
        </div>
      `;

      container.querySelector("#sea-show-question")?.addEventListener("click", event => {
        sensitiveRevealed = true;
        render(keyboardActivated(event) ? "#btn-ans-yes" : "");
      });
      const pulseHit = (el) => {
        if (!el) return;
        el.classList.remove("is-hit");
        void el.offsetWidth;
        el.classList.add("is-hit");
        safeSetTimeout(() => el.classList.remove("is-hit"), 260);
      };
      container.querySelector("#btn-ans-yes").addEventListener("click", (e) => {
        Sound.playCorrect();
        pulseHit(e.currentTarget);
      });
      container.querySelector("#btn-ans-no").addEventListener("click", (e) => {
        Sound.playWrong();
        pulseHit(e.currentTarget);
      });
      container.querySelector("#btn-ans-na").addEventListener("click", (e) => {
        Sound.playTick(500);
        pulseHit(e.currentTarget);
      });
      container.querySelector("#btn-ans-good").addEventListener("click", (e) => {
        Sound.playSelect();
        pulseHit(e.currentTarget);
      });

      container.querySelector("#jump-to-hints")?.addEventListener("click", () => {
        container.querySelector(".btn-phased-hint-toggle")?.focus({ preventScroll: true });
        container.querySelector("#puzzle-hints").scrollIntoView({ block: "center", behavior: "instant" });
      });
      container.querySelectorAll(".btn-phased-hint-toggle").forEach(btn => {
        btn.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          const hIdx = parseInt(btn.dataset.hidx, 10);
          if (openedHints.has(hIdx)) {
            openedHints.delete(hIdx);
          } else {
            openedHints.add(hIdx);
            usedHints.add(hIdx);
            Sound.playClick();
          }
          render(keyboardFocus ? `[data-hidx="${hIdx}"]` : "");
        });
        btn.addEventListener?.("keydown", preventRepeat);
      });

      container.querySelector("#btn-toggle-answer").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        showAnswer = !showAnswer;
        if (showAnswer && typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("sea-turtle");
        }
        render(keyboardFocus ? "#btn-toggle-answer" : "");
      });

      container.querySelector("#btn-sea-solved")?.addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        solved = true;
        showAnswer = true;
        Sound.playFanfare();
        if (typeof Confetti !== "undefined") Confetti.burst(46);
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("sea-turtle");
        }
        render(keyboardFocus ? "#btn-sea-next-solved" : "");
        if (typeof GameResult !== "undefined") GameResult.scrollResultIntoView(container.querySelector(".result-stage"));
      });

      const goNext = event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        sensitiveRevealed = false;
        currentIndex = (currentIndex + 1) % presets.length;
        showAnswer = false;
        solved = false;
        openedHints.clear();
        usedHints.clear();
        render(keyboardFocus ? "#btn-next-q" : "");
      };

      container.querySelector("#btn-prev-q").addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        Sound.playClick();
        sensitiveRevealed = false;
        currentIndex = (currentIndex - 1 + presets.length) % presets.length;
        showAnswer = false;
        solved = false;
        openedHints.clear();
        usedHints.clear();
        render(keyboardFocus ? "#btn-prev-q" : "");
      });

      container.querySelector("#btn-next-q").addEventListener("click", goNext);
      container.querySelector("#btn-sea-next-solved")?.addEventListener("click", goNext);
      ["#btn-toggle-answer", "#btn-sea-solved", "#btn-prev-q", "#btn-next-q", "#btn-sea-next-solved"].forEach(selector => container.querySelector(selector)?.addEventListener?.("keydown", preventRepeat));
      restoreFocus(focusSelector);
    }

    render();
    return () => {};
  },

  // ===================================================
  // 7. 体内時計ジャスト対決
  // ===================================================
  renderTenSeconds(container) {
    let state = "ready";
    let targetTime = 10.00;
    let startTime = 0;
    let stopTime = 0;
    let lastJudgment = null;
    const scoresByTarget = new Map();

    function render(keyboardFocusSelector = "") {
      const scores = scoresByTarget.get(targetTime) || [];
      let timeText = "00.00";
      if (state === "stopped" && lastJudgment) {
        timeText = lastJudgment.displaySec;
      }

      const resultMarkup = state === "stopped" && lastJudgment
        ? (typeof GameResult !== "undefined"
            ? GameResult.renderResultCard({
                furigana: { eyebrow: "fixed", title: "fixed", subtitle: "fixed:ten-result", metrics: "fixed", metricValues: { "目標": "decimal-seconds", "記録": "decimal-seconds", "誤差": "signed-seconds" } },
                tone: lastJudgment.tone,
                eyebrow: lastJudgment.eyebrow,
                title: lastJudgment.verdict,
                subtitle: lastJudgment.detail,
                metrics: [
                  { label: "目標", value: `${targetTime.toFixed(2)}秒` },
                  { label: "記録", value: `${timeText}秒` },
                  { label: "誤差", value: lastJudgment.signedDiff }
                ]
              })
            : `<div class="stopwatch-result-msg">${escapeHTML(lastJudgment.verdict)}</div>`)
        : "";

      container.innerHTML = `
        <div class="tool-card text-center ten-sec-card">
          <h3 class="tool-title" data-furigana-ui="ジャスト対決">ジャスト対決</h3>

          <div class="target-select-row mb-3">
            <span data-furigana-ui="目標:">目標: </span>
            <button class="btn-pill ${targetTime === 3.00 ? 'active' : ''}" data-target="3" data-furigana-ui="3秒" ${state === "running" ? "disabled" : ""}>3秒</button>
            <button class="btn-pill ${targetTime === 5.00 ? 'active' : ''}" data-target="5" data-furigana-ui="5秒" ${state === "running" ? "disabled" : ""}>5秒</button>
            <button class="btn-pill ${targetTime === 10.00 ? 'active' : ''}" data-target="10" data-furigana-ui="10秒" ${state === "running" ? "disabled" : ""}>10秒</button>
            <button class="btn-pill ${targetTime === 7.77 ? 'active' : ''}" data-target="7.77" data-furigana-ui="7.77秒" ${state === "running" ? "disabled" : ""}>7.77秒</button>
          </div>

          <div class="stopwatch-screen ${state === 'running' ? 'is-blind' : ''}" id="stopwatch-display">
            ${state === 'running' ? '??.??' : timeText}
            <span class="unit" data-furigana-ui="秒">秒</span>
          </div>

          ${resultMarkup}

          <div class="stopwatch-actions mt-3">
            ${state === 'ready' || state === 'stopped' ? `
              <button class="btn btn-primary btn-lg btn-block" id="btn-sw-start" data-furigana-choices="もう一度挑戦する">${state === 'stopped' ? 'もう一度挑戦する' : 'スタート'}</button>
            ` : `
              <button class="btn btn-danger btn-lg btn-block pulse-scale" id="btn-sw-stop">ストップ</button>
            `}
          </div>

          ${scores.length > 0 ? `
            <div class="scores-history-list mt-3">
              <span class="field-label" data-furigana-pattern="target-record">目標${targetTime}秒の記録（新しい順・直近10回）</span>
              <div class="score-chips">
                ${scores.map(s => `<span class="score-chip" data-furigana-pattern="stopwatch-score">${escapeHTML(s.time)}秒 (${escapeHTML(s.signedDiff)})</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;

      container.querySelectorAll("[data-target]").forEach(btn => {
        btn.addEventListener("click", (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === btn;
          Sound.playClick();
          if (state === "running") return;
          targetTime = parseFloat(btn.dataset.target);
          state = "ready";
          lastJudgment = null;
          render(keyboardFocus ? `[data-target="${targetTime}"]` : "");
        });
      });

      if (state === "ready" || state === "stopped") {
        container.querySelector("#btn-sw-start").addEventListener("click", (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
          Sound.playSelect();
          state = "running";
          lastJudgment = null;
          startTime = performance.now();
          render(keyboardFocus ? "#btn-sw-stop" : "");
        });
      } else {
        container.querySelector("#btn-sw-stop").addEventListener("click", (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
          stopTime = performance.now();
          state = "stopped";
          const elapsed = (stopTime - startTime) / 1000;
          lastJudgment = typeof GameResult !== "undefined"
            ? GameResult.judgeTenSeconds(elapsed, targetTime)
            : {
                displaySec: elapsed.toFixed(2),
                diffSec: Math.abs(elapsed - targetTime),
                signedDiff: `${elapsed - targetTime >= 0 ? "+" : "-"}${Math.abs(elapsed - targetTime).toFixed(2)}秒`,
                tier: Math.abs(elapsed - targetTime) <= 0.15 ? "pro" : "miss",
                tone: Math.abs(elapsed - targetTime) <= 0.15 ? "win" : "neutral",
                eyebrow: "計測結果",
                verdict: `${elapsed.toFixed(2)}秒`,
                detail: "",
                celebrate: Math.abs(elapsed - targetTime) <= 0.15
              };

          scores.unshift({
            time: lastJudgment.displaySec,
            signedDiff: lastJudgment.signedDiff
          });
          if (scores.length > 10) scores.pop();
          scoresByTarget.set(targetTime, scores);

          if (lastJudgment.tier === "just") {
            Sound.playFanfare();
            if (typeof Confetti !== "undefined") Confetti.burst(60);
          } else if (lastJudgment.tier === "pro") {
            Sound.playFanfare();
            if (typeof Confetti !== "undefined") Confetti.burst(38);
          } else if (lastJudgment.tier === "close") {
            Sound.playCorrect();
          } else {
            if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
            else Sound.playWrong();
          }

          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("ten-seconds");
          }
          render(keyboardFocus ? "#btn-sw-start" : "");
        });
      }
      container.querySelectorAll("#btn-sw-start, #btn-sw-stop, [data-target]").forEach(btn => {
        btn.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
      if (keyboardFocusSelector) {
        const next = container.querySelector(keyboardFocusSelector);
        if (next) {
          next.focus({ preventScroll: true });
          const rect = next.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) {
            next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
          }
        }
      }
    }

    render();
    return () => {};
  },

  // ===================================================
  // 8. 深掘りトークガチャ
  // ===================================================
  renderTalkGacha(container, game) {
    let mode = game?.subTab === "choices" ? "choices" : "gacha";
    let presets = game.presets || [];
    let selectedCat = "all";

    function parseChoiceItem(item) {
      if (!item) return { a: "選択肢A", b: "選択肢B" };
      let a = item.a;
      let b = item.b;
      if (!a && item.text) {
        const parts = item.text.split(/ VS | vs | ＶＳ /i);
        a = parts[0] ? parts[0].trim() : item.text;
        b = parts[1] ? parts[1].trim() : "もう一方";
      }
      return { a: a || "選択肢A", b: b || "選択肢B" };
    }

    let rawTwoChoices = [
      { a: "一生ネットが使えない", b: "一生お風呂に入れない" },
      { a: "宝くじ10億円当選", b: "理想のパートナーと結婚" },
      { a: "無人島で生き抜くなら", b: "猛吹雪の雪山で生き抜くなら" },
      { a: "過去に戻れるタイムマシン", b: "未来に行けるタイムマシン" },
      { a: "激辛しか食べられない", b: "激甘しか食べられない" },
      { a: "誰からも嫌われないが愛されない", b: "大勢に嫌われるが1人に熱愛される" },
      { a: "一生寝なくても元気", b: "一生働かなくても大金持ち" },
      { a: "他人の嘘が全部分かる", b: "自分の嘘が絶対にバレない" }
    ];
    if (typeof GAMES_DATA !== "undefined") {
      const tc = GAMES_DATA.find(g => g.id === "two-choices");
      if (tc && Array.isArray(tc.presets) && tc.presets.length > 0) {
        rawTwoChoices = tc.presets;
      }
    }
    const twoChoicesPresets = rawTwoChoices.map(parseChoiceItem);

    function drawGachaItem(cat = selectedCat) {
      let list = presets;
      if (cat !== "all") {
        const filtered = presets.filter(p => p.category === cat || p.scene === cat);
        if (filtered.length > 0) list = filtered;
      }
      const deckId = `talk-gacha_${cat}`;
      const item = cat === "all"
        ? drawSavedTextTopic("talk-gacha", deckId, list)
        : DeckManager.getNext(deckId, list);
      return typeof item === "string"
        ? { q: item }
        : item || presets[0] || { q: "人生で一番大笑いしたハプニングは？", category: "ライト" };
    }

    const initGachaText = game && game.articleTopic
      ? (typeof game.articleTopic === "string" ? game.articleTopic : (game.articleTopic.q || game.articleTopic.text || ""))
      : "";
    let currentItem = initGachaText
      ? (presets.find(p => p.q === initGachaText) || { q: initGachaText, category: (game.articleTopic && game.articleTopic.category) || "ライト" })
      : drawGachaItem("all");

    let choiceState = {
      item: twoChoicesPresets[0] || { a: "選択肢A", b: "選択肢B" },
      countdown: -1,
      countdownInterval: null,
      votesA: 0,
      votesB: 0
    };

    function stopChoiceCountdown() {
      if (choiceState.countdownInterval !== null) safeClearTimeout(choiceState.countdownInterval);
      choiceState.countdownInterval = null;
    }

    function drawChoiceItem() {
      stopChoiceCountdown();
      const next = DeckManager.getNext("talk-gacha_two-choices", twoChoicesPresets);
      choiceState.item = next || twoChoicesPresets[0] || { a: "選択肢A", b: "選択肢B" };
      choiceState.votesA = 0;
      choiceState.votesB = 0;
      choiceState.countdown = -1;
    }

    function focusIdentity(el) {
      if (!el || !container.contains?.(el)) return null;
      if (el.id && ["btn-spin-gacha", "btn-vote-a", "btn-vote-b", "btn-undo-a", "btn-undo-b", "btn-choice-countdown", "btn-choice-next"].includes(el.id)) return {id: el.id};
      if (el.dataset?.talkmode) return {mode: el.dataset.talkmode};
      if (el.dataset?.cat) return {category: el.dataset.cat};
      return null;
    }
    function keyboardFocus(event) {
      return event?.detail === 0 && typeof document !== "undefined" && document.activeElement === event.currentTarget
        ? focusIdentity(event.currentTarget) : null;
    }
    function currentKeyboardFocus() {
      if (typeof document === "undefined") return null;
      const active = document.activeElement;
      return active?.matches?.(":focus-visible") ? focusIdentity(active) : null;
    }
    function restoreFocus(identity) {
      if (!identity) return;
      const el = identity.id ? container.querySelector(`#${identity.id}`)
        : identity.mode ? [...container.querySelectorAll("[data-talkmode]")].find(btn => btn.dataset.talkmode === identity.mode)
        : [...container.querySelectorAll(".btn-filter-tag")].find(btn => btn.dataset.cat === identity.category);
      if (!el?.focus) return;
      el.focus({ preventScroll: true });
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };

    function startChoiceCountdown(event) {
      stopChoiceCountdown();
      choiceState.countdown = 3;
      Sound.playTick(800);
      render(keyboardFocus(event));

      const deadline = performance.now() + 3 * 800;
      function scheduleTick(delay) {
        const id = safeSetTimeout(() => {
          if (choiceState.countdownInterval !== id) return;
          const remaining = Math.max(0, deadline - performance.now());
          const next = Math.ceil(remaining / 800);
          if (next > 0) {
            if (next !== choiceState.countdown) {
              choiceState.countdown = next;
              Sound.playTick(800 + (3 - next) * 200);
              render(currentKeyboardFocus());
            }
            scheduleTick(Math.max(1, remaining - (next - 1) * 800));
          } else {
            choiceState.countdown = 0;
            stopChoiceCountdown();
            Sound.playJajan();
            Sound.hapticMedium();
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("talk-gacha");
              window.StampRally.markPlayed("two-choices");
            }
            render(currentKeyboardFocus());
          }
        }, delay);
        choiceState.countdownInterval = id;
      }
      scheduleTick(800);
    }

    function render(identity = null) {
      container.innerHTML = `
        <div class="tool-card text-center talk-gacha-card">
          <div class="flex justify-between items-center mb-3 flex-wrap gap-2">
            <h3 class="tool-title" style="margin:0;" data-furigana-ui="トークガチャ ＆ 究極の2択">トークガチャ ＆ 究極の2択</h3>
            <div class="btn-toggle-group">
              <button class="btn-toggle btn-sm ${mode === 'gacha' ? 'active' : ''}" data-talkmode="gacha" data-furigana-ui="質問ガチャ">質問ガチャ</button>
              <button class="btn-toggle btn-sm ${mode === 'choices' ? 'active' : ''}" data-talkmode="choices" data-furigana-ui="究極の2択">究極の2択</button>
            </div>
          </div>

          ${mode === 'gacha' ? `
            <div class="gacha-cat-filters mb-2">
              <button class="btn-filter-tag ${selectedCat === 'all' ? 'active' : ''}" data-cat="all">すべて</button>
              <button class="btn-filter-tag ${selectedCat === 'ライト' ? 'active' : ''}" data-cat="ライト">ライト</button>
              <button class="btn-filter-tag ${selectedCat === 'もしも' ? 'active' : ''}" data-cat="もしも">もしも</button>
              <button class="btn-filter-tag ${selectedCat === '本音' ? 'active' : ''}" data-cat="本音" data-furigana-ui="本音">本音</button>
              <button class="btn-filter-tag ${selectedCat === '恋愛' ? 'active' : ''}" data-cat="恋愛" data-furigana-ui="恋愛">恋愛</button>
              <button class="btn-filter-tag ${selectedCat === 'ディープ' ? 'active' : ''}" data-cat="ディープ">ディープ</button>
            </div>

            <div class="gacha-question-display my-3">
              <span class="gacha-badge" data-furigana-choices="本音|恋愛">${escapeHTML(currentItem.category || currentItem.scene || "トーク")}</span>
              <div class="gacha-text">${escapeHTML(currentItem.q || currentItem.text || "質問がここに表示されます")}</div>
            </div>

            <button class="btn btn-primary btn-lg btn-block font-bold" id="btn-spin-gacha">
              <span data-furigana-ui="質問ガチャを回す">質問ガチャを回す</span>
            </button>
          ` : `
            <div class="two-choices-box my-3">
              <span class="badge badge-warning text-xs font-black" data-furigana-ui="究極の2択">究極の2択</span>
              <div class="grid grid-cols-2 gap-2 my-3">
                <div class="p-3 border rounded text-center choice-opt-a">
                  <span class="font-black text-xs choice-text-a">A</span>
                  <div class="font-bold text-sm my-2">${escapeHTML(choiceState.item.a)}</div>
                  <div class="flex gap-1 flex-wrap justify-center">
                    <button class="btn btn-xs btn-outline" id="btn-undo-a" aria-label="Aから1票減らす" ${choiceState.votesA ? "" : "disabled"}>−</button>
                    <button class="btn btn-xs btn-choice-a" id="btn-vote-a" aria-label="Aに1票追加" data-furigana-pattern="vote-count">投票 (${choiceState.votesA})</button>
                  </div>
                </div>
                <div class="p-3 border rounded text-center choice-opt-b">
                  <span class="font-black text-xs choice-text-b">B</span>
                  <div class="font-bold text-sm my-2">${escapeHTML(choiceState.item.b)}</div>
                  <div class="flex gap-1 flex-wrap justify-center">
                    <button class="btn btn-xs btn-outline" id="btn-undo-b" aria-label="Bから1票減らす" ${choiceState.votesB ? "" : "disabled"}>−</button>
                    <button class="btn btn-xs btn-choice-b" id="btn-vote-b" aria-label="Bに1票追加" data-furigana-pattern="vote-count">投票 (${choiceState.votesB})</button>
                  </div>
                </div>
              </div>

              <div class="countdown-display my-2">
                ${choiceState.countdown > 0 ? `
                  <div class="font-black text-3xl text-primary animate-scale">${choiceState.countdown}</div>
                ` : choiceState.countdown === 0 ? `
                  <div class="font-black text-xl text-danger animate-scale" data-furigana-ui="せーの、指差し！">せーの、指差し！</div>
                ` : `
                  <div class="text-xs text-muted" data-furigana-ui="「せーの」で一斉に指差し。＋で1票、−で取り消せます。">「せーの」で一斉に指差し。＋で1票、−で取り消せます。</div>
                `}
              </div>

              <div class="flex gap-2 mt-3">
                <button class="btn btn-primary flex-1 font-bold" id="btn-choice-countdown" data-furigana-choices="せーので判定（3・2・1）">
                  せーのカウント
                </button>
                <button class="btn btn-outline" id="btn-choice-next" data-furigana-ui="次の2択">次の2択</button>
              </div>
            </div>
          `}
        </div>
      `;

      container.querySelectorAll("[data-talkmode]").forEach(btn => {
        btn.onclick = event => {
          const focus = keyboardFocus(event);
          Sound.playClick();
          const nextMode = btn.dataset.talkmode;
          if (nextMode !== mode && choiceState.countdownInterval !== null) {
            stopChoiceCountdown();
            choiceState.countdown = -1;
          }
          mode = nextMode;
          render(focus);
        };
      });

      if (mode === 'gacha') {
        container.querySelectorAll(".btn-filter-tag").forEach(b => {
          b.onclick = event => {
            const focus = keyboardFocus(event);
            Sound.playClick();
            selectedCat = b.dataset.cat;
            currentItem = drawGachaItem(selectedCat);
            render(focus);
          };
        });

        const spinBtn = container.querySelector("#btn-spin-gacha");
        if (spinBtn) {
          spinBtn.onclick = event => {
            const focus = keyboardFocus(event);
            Sound.playSelect();
            currentItem = drawGachaItem(selectedCat);
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("talk-gacha");
            }
            render(focus);
          };
        }
      }

      if (mode === 'choices') {
        const btnCount = container.querySelector("#btn-choice-countdown");
        if (btnCount) btnCount.onclick = startChoiceCountdown;

        const btnNextChoice = container.querySelector("#btn-choice-next");
        if (btnNextChoice) {
          btnNextChoice.onclick = event => {
            const focus = keyboardFocus(event);
            Sound.playClick();
            drawChoiceItem();
            render(focus);
          };
        }

        for (const side of ["a", "b"]) {
          const key = side === "a" ? "votesA" : "votesB";
          const undo = container.querySelector("#btn-undo-" + side);
          if (undo) undo.onclick = event => {
            if (!choiceState[key]) return;
            const focus = keyboardFocus(event);
            choiceState[key]--;
            render(focus && !choiceState[key] ? {id: "btn-vote-" + side} : focus);
          };
        }
        const btnVoteA = container.querySelector("#btn-vote-a");
        if (btnVoteA) btnVoteA.onclick = event => { const focus = keyboardFocus(event); Sound.playPop(); choiceState.votesA++; render(focus); };

        const btnVoteB = container.querySelector("#btn-vote-b");
        if (btnVoteB) btnVoteB.onclick = event => { const focus = keyboardFocus(event); Sound.playPop(); choiceState.votesB++; render(focus); };
      }
      container.querySelectorAll("[data-talkmode]").forEach(btn => btn.addEventListener?.("keydown", preventRepeat));
      if (mode === 'gacha') container.querySelectorAll(".btn-filter-tag").forEach(btn => btn.addEventListener?.("keydown", preventRepeat));
      ["#btn-spin-gacha", "#btn-vote-a", "#btn-vote-b", "#btn-undo-a", "#btn-undo-b", "#btn-choice-countdown", "#btn-choice-next"].forEach(selector => container.querySelector(selector)?.addEventListener?.("keydown", preventRepeat));
      restoreFocus(identity);
    }

    render();
    return stopChoiceCountdown;
  },

  // ===================================================
  // 9. NGワードゲームツール
  // ===================================================
  renderNgWord(container, game) {
    let presets = game.presets || [];
    let state = {
      mode: game?.initialPlayers > 2 ? "gacha" : "duel",
      reader: 1,
      showingWord: false,
      peekingFor: null,
      peekRevealed: false,
      p1Word: "",
      p2Word: "",
      duelTimerSec: 180,
      duelTimerRunning: false,
      duelTimerTimeout: null,
      duelRemainingMs: 180000,
      duelDeadline: 0,
      winner: null,
      gachaCount: game?.initialPlayers ?? 4,
      writer: 0,
      slipOpen: false,
      gachaWords: []
    };

    const keyboardActivated = event => event?.detail === 0 && typeof document !== "undefined" && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    function bindRepeat(el) {
      if (typeof document !== "undefined") el?.addEventListener?.("keydown", preventRepeat);
    }
    function focus(selector) {
      if (!selector) return;
      const el = container.querySelector(selector);
      if (!el?.focus) return;
      el.focus({ preventScroll: true });
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }
    function mayFocusResult() {
      if (typeof document === "undefined") return true;
      const active = document.activeElement;
      return !active || active === document.body || active === document.documentElement || container.contains(active);
    }

    function pickRandomWord() {
      const item = drawShuffledTopic(game.id, presets);
      return extractTopicText(item) || "マジで / やばい / それな";
    }

    function initDuel() {
      state.reader = 1;
      state.showingWord = false;
      state.peekingFor = null;
      state.peekRevealed = false;
      state.p1Word = pickRandomWord();
      state.p2Word = pickRandomWord();
      if (state.p2Word === state.p1Word) {
        const others = getActiveTopicsForGame(game.id, presets).map(extractTopicText).filter(word => word && word !== state.p1Word);
        if (others.length) state.p2Word = others[Math.floor(Math.random() * others.length)];
      }
      state.duelTimerSec = 180;
      state.duelRemainingMs = 180000;
      state.winner = null;
    }
    initDuel();

    function initGacha() {
      state.writer = 0;
      state.slipOpen = false;
      state.gachaWords = [];
      DeckManager.reset(game.id);
      for (let i = 0; i < state.gachaCount; i++) {
        state.gachaWords.push({
          player: `プレイヤー ${i + 1}`,
          word: pickRandomWord()
        });
      }
    }
    initGacha();

    function clearDuelTimer() {
      if (state.duelTimerTimeout !== null) {
        safeClearTimeout(state.duelTimerTimeout);
        state.duelTimerTimeout = null;
      }
    }

    function syncDuelTime() {
      if (!state.duelTimerRunning) return false;
      state.duelRemainingMs = Math.max(0, state.duelDeadline - performance.now());
      state.duelTimerSec = Math.ceil(state.duelRemainingMs / 1000);
      if (state.duelRemainingMs > 0) {
        updateDuelTimerDisplay();
        return false;
      }
      clearDuelTimer();
      state.duelTimerRunning = false;
      if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
      else Sound.playSelect();
      state.winner = "draw";
      const mayFocus = mayFocusResult();
      render();
      if (mayFocus) container.querySelector("#btn-ng-duel-next")?.focus();
      if (typeof window !== "undefined" && window.StampRally) {
        window.StampRally.markPlayed("ng-word");
      }
      return true;
    }

    function scheduleDuelTick() {
      if (!state.duelTimerRunning) return;
      const remaining = Math.max(0, state.duelDeadline - performance.now());
      const delay = remaining > 0 ? remaining - (Math.ceil(remaining / 1000) - 1) * 1000 : 1;
      state.duelTimerTimeout = safeSetTimeout(() => {
        state.duelTimerTimeout = null;
        if (!state.duelTimerRunning) return;
        const previous = state.duelTimerSec;
        if (syncDuelTime()) return;
        if (state.duelTimerSec !== previous && state.duelTimerSec <= 10) Sound.playTick(900);
        scheduleDuelTick();
      }, Math.max(1, Math.min(1000, delay)));
    }

    function startDuelTimer() {
      if (state.duelTimerRunning || state.winner !== null || state.duelRemainingMs <= 0) return;
      clearDuelTimer();
      state.duelDeadline = performance.now() + state.duelRemainingMs;
      state.duelTimerRunning = true;
      updateDuelTimerDisplay();
      scheduleDuelTick();
    }

    function stopDuelTimer() {
      if (state.duelTimerRunning) {
        state.duelRemainingMs = Math.max(0, state.duelDeadline - performance.now());
        state.duelTimerSec = Math.ceil(state.duelRemainingMs / 1000);
      }
      clearDuelTimer();
      state.duelTimerRunning = false;
      updateDuelTimerDisplay();
    }

    function updateDuelTimerDisplay() {
      const el = container.querySelector("#duel-ng-timer");
      const btn = container.querySelector("#btn-duel-timer-toggle");
      if (el) {
        const m = Math.floor(state.duelTimerSec / 60);
        const s = state.duelTimerSec % 60;
        el.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
        el.className = "font-black font-mono text-xl " + (state.duelTimerSec <= 10 ? "text-danger animate-pulse" : "text-primary");
      }
      if (btn) {
        btn.textContent = state.duelTimerRunning ? "一時停止" : "スタート";
        btn.className = state.duelTimerRunning ? "btn btn-xs btn-warning" : "btn btn-xs btn-primary";
      }
    }

    function renderGachaSlip() {
      return state.writer < state.gachaCount ? `
                <div class="topic-box text-center">
                  <p data-furigana-pattern="pass-terminal">プレイヤー ${state.writer + 1} に端末を渡してください。</p>
                  ${state.slipOpen ? `<p>${state.gachaWords[(state.writer + 1) % state.gachaCount].player} <span data-furigana-ui="用の札">用の札</span></p>
                    <strong class="ng-slip">${escapeHTML(state.gachaWords[(state.writer + 1) % state.gachaCount].word)}</strong>
                    <p class="text-xs text-sub mt-2" data-furigana-ui="書いた紙を本人に見せずに置いてください。">書いた紙を本人に見せずに置いてください。</p>
                    <button class="btn btn-primary mt-2" id="ng-slip-next" data-furigana-ui="書いたので伏せる">書いたので伏せる</button>` :
                    '<button class="btn btn-primary mt-2" id="ng-slip-open" data-furigana-ui="自分が書く札だけを見る">自分が書く札だけを見る</button>'}
                </div>` : '<div class="topic-box text-center" data-furigana-ui="全員の札ができました。自分の札だけが見えないように持ち、会話を始めましょう。">全員の札ができました。自分の札だけが見えないように持ち、会話を始めましょう。</div>';
    }

    function bindGachaSlip() {
      container.querySelector("#ng-slip-open")?.addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        state.slipOpen = true;
        render();
        if (keyboardFocus) focus("#ng-slip-next");
      });
      container.querySelector("#ng-slip-next")?.addEventListener("click", event => {
        const keyboardFocus = keyboardActivated(event);
        state.slipOpen = false;
        state.writer++;
        render();
        if (keyboardFocus) focus(state.writer < state.gachaCount ? "#ng-slip-open" : "#btn-gacha-reroll");
      });
      bindRepeat(container.querySelector("#ng-slip-open"));
      bindRepeat(container.querySelector("#ng-slip-next"));
    }

    function render() {
      const winnerCard = state.winner
        ? (typeof GameResult !== "undefined"
            ? GameResult.renderResultCard({
                furigana: { eyebrow: "fixed", title: "fixed:player-winner", subtitle: "fixed", metrics: "fixed" },
                tone: state.winner === "draw" ? "neutral" : "win",
                eyebrow: state.winner === "draw" ? "タイムアップ" : "NGワード発動",
                title: state.winner === "draw" ? "時間切れ・引き分け" : `PLAYER ${state.winner} の勝利`,
                subtitle: state.winner === "draw"
                  ? "どちらもNGワードを言わずに耐え抜きました"
                  : `相手にNGワードを言わせて勝負が決まりました`,
                metrics: [
                  { label: "P1のNGワード", value: state.p1Word },
                  { label: "P2のNGワード", value: state.p2Word }
                ],
                actionsHtml: `
                  <button class="btn btn-primary btn-sm flex-1 font-bold" id="btn-ng-duel-next" data-furigana-ui="次の対戦">次の対戦</button>
                  ${state.winner === "draw" ? "" : '<button class="btn btn-outline btn-sm flex-1 font-bold" id="btn-ng-batsu">ソフトミッション</button>'}
                `
              })
            : `<div class="animate-scale my-1">
                <div class="font-black text-lg text-danger">${state.winner === "draw" ? "時間切れ・引き分け" : `PLAYER ${state.winner} の勝利`}</div>
                <div class="text-xs text-muted mt-1">P1のNG: [${escapeHTML(state.p1Word)}] / P2のNG: [${escapeHTML(state.p2Word)}]</div>
                <div class="flex gap-2 mt-2">
                  <button class="btn btn-primary btn-sm flex-1 font-bold" id="btn-ng-duel-next" data-furigana-ui="次の対戦">次の対戦</button>
                  ${state.winner === "draw" ? "" : '<button class="btn btn-outline btn-sm flex-1 font-bold" id="btn-ng-batsu">ソフトミッション</button>'}
                </div>
              </div>`)
        : "";

      container.innerHTML = `
        <div class="tool-card text-center p-2">
          <div class="flex justify-between items-center mb-2 flex-wrap gap-2">
            <h3 class="tool-title text-base" style="margin:0;">NGワードゲーム</h3>
            <div class="btn-toggle-group">
              <button class="btn-toggle btn-sm ${state.mode === 'duel' ? 'active' : ''}" data-ngmode="duel" data-furigana-ui="2人対面">2人対面</button>
              <button class="btn-toggle btn-sm ${state.mode === 'gacha' ? 'active' : ''}" data-ngmode="gacha" data-furigana-ui="複数人（お題）">複数人（お題）</button>
            </div>
          </div>

          ${state.mode === 'duel' && state.reader <= 2 ? `
            <div class="topic-box my-3 text-center">
              <h4 data-furigana-pattern="pass-player">プレイヤー ${state.reader} に渡してください</h4>
              ${state.showingWord ? `<p data-furigana-ui="相手に言わせる言葉（札のどれか1語でアウト）">相手に言わせる言葉（札のどれか1語でアウト）</p><p class="ng-p-word font-bold">${escapeHTML(state.reader === 1 ? state.p2Word : state.p1Word)}</p>
                <button class="btn btn-primary" id="ng-hide" data-furigana-choices="伏せて次の人へ|伏せて会話を始める">伏せて${state.reader === 1 ? "次の人へ" : "会話を始める"}</button>` :
                '<button class="btn btn-primary" id="ng-reveal" data-furigana-ui="自分だけで確認する">自分だけで確認する</button>'}
            </div>` : state.mode === 'duel' ? `
            <div class="ng-duel-wrapper border rounded p-2" style="background: rgba(0,0,0,0.02); min-height: 400px; display: flex; flex-direction: column; justify-content: space-between;">
              <div class="border rounded p-3 text-center" style="background: rgba(239,68,68,0.06); border-color: rgba(239,68,68,0.3);">
                <div class="text-xs font-bold text-danger mb-1" data-furigana-ui="PLAYER 2（相手）">PLAYER 2（相手）</div>
                <button class="btn btn-sm btn-danger btn-block mt-2 font-bold" id="btn-p1-said" data-furigana-choices="P1が言った（P2の勝利）" ${state.winner ? 'disabled' : ''}>
                  P1が言った（P2の勝利）
                </button>
              </div>

              <div class="my-2 py-2 border-y text-center">
                ${state.winner ? winnerCard : `
                  <div class="flex justify-between items-center px-2">
                    <span class="text-xs font-bold text-muted" data-furigana-ui="時間切れは引き分け">時間切れは引き分け</span>
                    <span id="duel-ng-timer" class="font-black font-mono text-xl text-primary">3:00</span>
                    <div class="flex gap-1">
                      <button class="btn btn-xs btn-primary" id="btn-duel-timer-toggle" data-furigana-choices="一時停止">スタート</button>
                      <button class="btn btn-xs btn-outline" id="btn-duel-timer-reset">リセット</button>
                    </div>
                  </div>
                  <p class="text-xs text-muted mt-1" data-furigana-ui="相手にだけ見えるNGワードを会話で自然に誘導しましょう">相手にだけ見えるNGワードを会話で自然に誘導しましょう</p>
                `}
              </div>

              <div class="border rounded p-3 text-center" style="background: rgba(59,130,246,0.06); border-color: rgba(59,130,246,0.3);">
                <div class="text-xs font-bold text-primary mb-1">PLAYER 1（あなた）</div>
                <button class="btn btn-sm btn-primary btn-block mt-2 font-bold" id="btn-p2-said" data-furigana-choices="P2が言った（P1の勝利）" ${state.winner ? 'disabled' : ''}>
                  P2が言った（P1の勝利）
                </button>
              </div>
            </div>
          ` : `
            <div class="ng-gacha-wrapper text-left p-2">
              <div class="flex justify-between items-center mb-2">
                <label class="text-xs font-bold"><span data-furigana-ui="参加人数:">参加人数:</span> <span data-furigana-pattern="people" class="badge-num">${state.gachaCount}人</span></label>
                <button class="btn btn-sm btn-primary" id="btn-gacha-reroll" data-furigana-ui="全員分再抽選">全員分再抽選</button>
              </div>
              <input type="range" class="range-slider mb-3" min="2" max="8" value="${state.gachaCount}" id="range-ng-gacha-count" aria-label="参加人数">

              <p class="text-sm text-sub mb-3" data-furigana-ui="紙とペンを使う遊び方です（2〜8人）。隣の人の札を書き、本人には見せません。札のどれか1語を言ったらアウト！">紙とペンを使う遊び方です（2〜8人）。隣の人の札を書き、本人には見せません。札のどれか1語を言ったらアウト！</p>
              ${renderGachaSlip()}

              <div class="flex gap-2 mt-4">
                <button class="btn btn-secondary flex-1" id="btn-gacha-batsu" data-furigana-ui="ソフトミッションを引く">ソフトミッションを引く</button>
              </div>
            </div>
          `}
        </div>
      `;

      container.querySelector("#ng-reveal")?.addEventListener("click", () => {
        state.showingWord = true;
        render();
        container.querySelector("#ng-hide")?.focus();
      });
      container.querySelector("#ng-hide")?.addEventListener("click", () => {
        state.showingWord = false;
        state.reader++;
        render();
        container.querySelector("#ng-reveal, #btn-duel-timer-toggle")?.focus();
      });
      bindRepeat(container.querySelector("#ng-reveal"));
      bindRepeat(container.querySelector("#ng-hide"));
      container.querySelectorAll("[data-ngmode]").forEach(btn => {
        bindRepeat(btn);
        btn.onclick = event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          syncDuelTime();
          stopDuelTimer();
          state.mode = btn.dataset.ngmode;
          state.slipOpen = false;
          state.showingWord = false;
          render();
          if (keyboardFocus) focus(`[data-ngmode="${state.mode}"]`);
        };
      });

      if (state.mode === 'duel') {
        const btnToggleTimer = container.querySelector("#btn-duel-timer-toggle");
        if (btnToggleTimer) {
          bindRepeat(btnToggleTimer);
          updateDuelTimerDisplay();
          btnToggleTimer.onclick = () => {
            if (state.duelTimerRunning) {
              if (syncDuelTime()) return;
              stopDuelTimer();
              Sound.playClick();
            } else {
              startDuelTimer();
              Sound.playSelect();
            }
          };
        }

        const btnResetTimer = container.querySelector("#btn-duel-timer-reset");
        if (btnResetTimer) {
          bindRepeat(btnResetTimer);
          btnResetTimer.onclick = () => {
            if (syncDuelTime()) return;
            Sound.playClick();
            stopDuelTimer();
            state.duelTimerSec = 180;
            state.duelRemainingMs = 180000;
            updateDuelTimerDisplay();
          };
        }

        const finishDuel = (winnerNum, event) => {
          const keyboardFocus = keyboardActivated(event);
          if (state.winner !== null || syncDuelTime()) return;
          stopDuelTimer();
          Sound.playFanfare();
          Sound.hapticMedium();
          if (typeof Confetti !== "undefined") Confetti.burst(46);
          state.winner = winnerNum;
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("ng-word");
          }
          render();
          if (keyboardFocus) focus("#btn-ng-duel-next");
        };

        const btnP1Said = container.querySelector("#btn-p1-said");
        if (btnP1Said) btnP1Said.onclick = event => finishDuel(2, event);
        bindRepeat(btnP1Said);

        const btnP2Said = container.querySelector("#btn-p2-said");
        if (btnP2Said) btnP2Said.onclick = event => finishDuel(1, event);
        bindRepeat(btnP2Said);

        container.querySelector("#btn-peek-for-p1")?.addEventListener("click", () => {
          Sound.playClick();
          state.peekingFor = 1;
          state.peekRevealed = false;
          render();
        });
        container.querySelector("#btn-peek-for-p2")?.addEventListener("click", () => {
          Sound.playClick();
          state.peekingFor = 2;
          state.peekRevealed = false;
          render();
        });
        container.querySelector("#btn-ng-peek-open")?.addEventListener("click", () => {
          Sound.playClick();
          state.peekRevealed = true;
          render();
        });
        container.querySelector("#btn-ng-peek-close")?.addEventListener("click", () => {
          Sound.playClick();
          state.peekingFor = null;
          state.peekRevealed = false;
          render();
        });

        const btnNext = container.querySelector("#btn-ng-duel-next");
        if (btnNext) {
          bindRepeat(btnNext);
          btnNext.onclick = event => {
            const keyboardFocus = keyboardActivated(event);
            Sound.playSelect();
            initDuel();
            render();
            if (keyboardFocus) focus("#ng-reveal");
          };
        }

        const btnBatsu = container.querySelector("#btn-ng-batsu");
        if (btnBatsu) {
          btnBatsu.onclick = () => {
            Sound.playSelect();
            if (typeof window.openBatsuModal === "function") window.openBatsuModal();
          };
        }
      }

      if (state.mode === 'gacha') {
        bindGachaSlip();
        const range = container.querySelector("#range-ng-gacha-count");
        if (range) {
          range.oninput = (e) => {
            state.gachaCount = parseInt(e.target.value, 10);
            initGacha();
            container.querySelector(".ng-gacha-wrapper .badge-num").textContent = `${state.gachaCount}人`;
            container.querySelector(".ng-gacha-wrapper .topic-box").outerHTML = renderGachaSlip();
            bindGachaSlip();
          };
        }

        const btnReroll = container.querySelector("#btn-gacha-reroll");
        if (btnReroll) {
          bindRepeat(btnReroll);
          btnReroll.onclick = event => {
            const keyboardFocus = keyboardActivated(event);
            Sound.playSelect();
            initGacha();
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("ng-word");
            }
            render();
            if (keyboardFocus) focus("#btn-gacha-reroll");
          };
        }

        const btnBatsu = container.querySelector("#btn-gacha-batsu");
        if (btnBatsu) {
          btnBatsu.onclick = () => {
            Sound.playSelect();
            if (typeof window.openBatsuModal === "function") window.openBatsuModal();
          };
        }
      }
    }

    render();
    return () => {
      stopDuelTimer();
    };
  },

  // ===================================================
  // 10. スマホ額当てインディアンポーカー
  // ===================================================
  renderIndianPoker(container, game) {
    const SUITS = ["♠", "♥", "♦", "♣"];
    function drawDistinctPair() {
      if (typeof GameResult !== "undefined" && typeof GameResult.dealIndianPokerPair === "function") {
        return GameResult.dealIndianPokerPair();
      }
      const p1Card = Math.floor(Math.random() * 13) + 1;
      const p1Suit = SUITS[Math.floor(Math.random() * 4)];
      let p2Card = Math.floor(Math.random() * 13) + 1;
      let p2Suit = SUITS[Math.floor(Math.random() * 4)];
      while (p2Card === p1Card && p2Suit === p1Suit) {
        p2Card = Math.floor(Math.random() * 13) + 1;
        p2Suit = SUITS[Math.floor(Math.random() * 4)];
      }
      return { p1Card, p1Suit, p2Card, p2Suit };
    }

    const initialPair = drawDistinctPair();
    let state = {
      round: 1,
      balance: 0,
      p1Card: initialPair.p1Card,
      p2Card: initialPair.p2Card,
      p1Suit: initialPair.p1Suit,
      p2Suit: initialPair.p2Suit,
      reader: 1,
      revealing: false,
      choosing: false,
      p1Action: null,
      p2Action: null,
      isDuelRevealed: false
    };

    function resetDuel() {
      const pair = drawDistinctPair();
      state.p1Card = pair.p1Card;
      state.p2Card = pair.p2Card;
      state.p1Suit = pair.p1Suit;
      state.p2Suit = pair.p2Suit;
      state.reader = 1;
      state.revealing = false;
      state.choosing = false;
      state.p1Action = null;
      state.p2Action = null;
      state.isDuelRevealed = false;
    }

    function getRank(num) {
      if (num === 1) return "A";
      if (num === 11) return "J";
      if (num === 12) return "Q";
      if (num === 13) return "K";
      return String(num);
    }

    const getCardScore = (num) => (num === 1 ? 14 : num);

    function renderCard(suit, num) {
      const isRed = suit === "♥" || suit === "♦";
      const rank = getRank(num);
      return `
        <div class="playing-card ${isRed ? 'suit-red' : 'suit-black'} animate-scale">
          <div class="card-corner-top">
            <span class="card-rank">${rank}</span>
            <span class="card-suit-mini">${suit}</span>
          </div>
          <div class="card-suit-center">${suit}</div>
          <div class="card-corner-bottom">
            <span class="card-rank">${rank}</span>
            <span class="card-suit-mini">${suit}</span>
          </div>
        </div>
      `;
    }

    function computeOutcome() {
      const p1Score = getCardScore(state.p1Card);
      const p2Score = getCardScore(state.p2Card);
      let resultText = "";
      let winner = 0;

      if (state.p1Action === "fold" && state.p2Action === "fold") {
        resultText = "両者フォールド（引き分け）";
      } else if (state.p1Action === "fold") {
        resultText = "P1が降りたため、PLAYER 2の不戦勝";
        winner = 2;
      } else if (state.p2Action === "fold") {
        resultText = "P2が降りたため、PLAYER 1の不戦勝";
        winner = 1;
      } else if (p1Score > p2Score) {
        resultText = "PLAYER 1の勝利（A最強）";
        winner = 1;
      } else if (p2Score > p1Score) {
        resultText = "PLAYER 2の勝利（A最強）";
        winner = 2;
      } else {
        resultText = "同じ数字のため引き分け";
      }

      const stake = state.p1Action === "bet" && state.p2Action === "bet" ? 2 : 1;
      const delta = winner === 1 ? stake : winner === 2 ? -stake : 0;
      const total = state.balance + delta;
      return { resultText, winner, delta, total };
    }

    function focusKeyboardControl(selector) {
      const next = container.querySelector(selector);
      if (!next) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }

    function render() {
      const { resultText, delta, total } = computeOutcome();
      const matchOver = state.round === 3;
      const champion = total === 0 ? "引き分け" : (total > 0 ? "PLAYER 1" : "PLAYER 2") + " の優勝";
      const player = state.reader;
      const opponentCard = () => player === 1
        ? renderCard(state.p2Suit, state.p2Card)
        : renderCard(state.p1Suit, state.p1Card);

      let panel;
      if (state.isDuelRevealed) {
        const tone = matchOver ? (total === 0 ? "neutral" : "win") : "neutral";
        const crestHtml = typeof GameResult !== "undefined" ? GameResult.renderCrestSvg(tone) : "";
        panel = `
          <div class="result-stage result-tone-${tone}">
            <div class="result-stage-head">
              ${crestHtml ? `<div class="result-crest">${crestHtml}</div>` : ""}
              <div class="result-stage-copy">
                <span class="result-eyebrow" data-furigana-choices="3局決着" data-furigana-pattern="poker-round">${matchOver ? "3局決着" : `第${state.round}局の結果`}</span>
                <h4 class="result-headline" data-furigana-choices="両者フォールド（引き分け）|P1が降りたため、PLAYER 2の不戦勝|P2が降りたため、PLAYER 1の不戦勝|PLAYER 1の勝利（A最強）|PLAYER 2の勝利（A最強）|同じ数字のため引き分け">${escapeHTML(resultText)}</h4>
                <p class="result-subline">P1: ${state.p1Suit}${getRank(state.p1Card)} ／ P2: ${state.p2Suit}${getRank(state.p2Card)}</p>
              </div>
            </div>
            <div class="result-metrics">
              <div class="result-metric-cell">
                <span class="result-metric-label" data-furigana-ui="この局（点）">この局（点）</span>
                <strong class="result-metric-value">P1 ${delta >= 0 ? `+${delta}` : delta} / P2 ${-delta >= 0 ? `+${-delta}` : -delta}</strong>
              </div>
              <div class="result-metric-cell">
                <span class="result-metric-label" data-furigana-ui="3局合計（点）">3局合計（点）</span>
                <strong class="result-metric-value">P1 ${total >= 0 ? `+${total}` : total} / P2 ${-total >= 0 ? `+${-total}` : -total}</strong>
              </div>
            </div>
            ${matchOver ? `<div class="result-details text-center"><strong id="poker-champion" data-furigana-pattern="poker-champion">3局の結果：${escapeHTML(champion)}</strong></div>` : ""}
            <div class="result-actions">
              <button class="btn btn-primary flex-1" id="btn-poker-next" data-furigana-choices="新しい3局を始める|次のディール">${matchOver ? "新しい3局を始める" : "次のディール"}</button>
              ${matchOver && total !== 0 ? '<button class="btn btn-outline flex-1" id="btn-poker-batsu">ソフトミッション</button>' : ''}
            </div>
          </div>`;
      } else if (state.p1Action && state.p2Action) {
        panel = '<p class="mb-3" data-furigana-ui="2人の選択が決まりました。画面を一緒に見てください。">2人の選択が決まりました。画面を一緒に見てください。</p><button class="btn btn-primary btn-block" id="btn-poker-open" data-furigana-ui="カードオープン判定">カードオープン判定</button>';
      } else if (player > 2) {
        panel = '<p class="mb-3" data-furigana-ui="数字を伏せて話し合いましょう。相談が終わったら順番に手を決めます。">数字を伏せて話し合いましょう。相談が終わったら順番に手を決めます。</p><button class="btn btn-primary btn-block" id="poker-begin-choices" data-furigana-ui="手を決める">手を決める</button>';
      } else if (!state.revealing) {
        panel = `<p class="mb-3" data-furigana-pattern="pass-player">プレイヤー ${player} に渡してください。</p><button class="btn btn-primary btn-block" id="poker-reveal" data-furigana-ui="自分だけで確認する">自分だけで確認する</button>`;
      } else {
        panel = `<p class="mb-2" data-furigana-pattern="poker-opponent">プレイヤー ${player} が見る相手のカード</p>${opponentCard()}
          <div class="btn-group-row mt-3">
            ${state.choosing ? `<button class="btn btn-primary flex-1" id="btn-p${player}-bet" data-furigana-ui="勝負する">勝負する</button>
              <button class="btn btn-outline flex-1" id="btn-p${player}-fold" data-furigana-ui="降りる">降りる</button>` :
              '<button class="btn btn-primary btn-block" id="poker-hide" data-furigana-ui="伏せて進む">伏せて進む</button>'}
          </div>`;
      }
      container.innerHTML = `<div class="tool-card text-center"><h3 class="tool-title" data-furigana-pattern="poker-game-title">対面インディアンポーカー　第${state.round}局 / 3</h3><p class="text-sm text-sub mb-3" data-furigana-ui="両者が勝負なら勝者＋2点・敗者−2点。片方が降りれば±1点。引き分けは0点です。">両者が勝負なら勝者＋2点・敗者−2点。片方が降りれば±1点。引き分けは0点です。</p>${panel}</div>`;

      function advance(action) {
        if (action) state[player === 1 ? "p1Action" : "p2Action"] = action;
        state.reader++;
        state.revealing = false;
        render();
        container.querySelector("button")?.focus();
      }
      container.querySelector("#poker-reveal")?.addEventListener("click", () => {
        Sound.playClick();
        state.revealing = true;
        render();
        container.querySelector("button")?.focus();
      });
      container.querySelector("#poker-hide")?.addEventListener("click", () => {
        Sound.playClick();
        advance();
      });
      container.querySelector("#poker-begin-choices")?.addEventListener("click", () => {
        Sound.playSelect();
        state.reader = 1;
        state.choosing = true;
        render();
        container.querySelector("button")?.focus();
      });
      container.querySelector(`#btn-p${player}-bet`)?.addEventListener("click", () => {
        Sound.playSelect();
        advance("bet");
      });
      container.querySelector(`#btn-p${player}-fold`)?.addEventListener("click", () => {
        Sound.playClick();
        advance("fold");
      });

      const btnOpen = container.querySelector("#btn-poker-open");
      if (btnOpen) {
        btnOpen.onclick = event => {
          if (!state.p1Action || !state.p2Action) return;
          const keyboardFocus = event.detail === 0 && document.activeElement === btnOpen;
          const outcome = computeOutcome();
          const isFinal = state.round === 3;
          if (isFinal && outcome.total !== 0) {
            Sound.playFanfare();
            if (typeof Confetti !== "undefined") Confetti.burst(54);
          } else if (isFinal) {
            if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
            else Sound.playSelect();
          } else if (outcome.winner !== 0) {
            Sound.playCorrect();
          } else {
            Sound.playClick();
          }
          state.isDuelRevealed = true;
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("indian-poker");
          }
          render();
          if (keyboardFocus) focusKeyboardControl("#btn-poker-next");
        };
      }

      const btnNext = container.querySelector("#btn-poker-next");
      if (btnNext) {
        btnNext.onclick = event => {
          const keyboardFocus = event.detail === 0 && document.activeElement === btnNext;
          Sound.playSelect();
          state.balance = matchOver ? 0 : total;
          state.round = matchOver ? 1 : state.round + 1;
          resetDuel();
          render();
          if (keyboardFocus) focusKeyboardControl("#poker-reveal");
        };
      }

      const btnBatsu = container.querySelector("#btn-poker-batsu");
      if (btnBatsu) {
        btnBatsu.onclick = () => {
          Sound.playSelect();
          if (typeof window.openBatsuModal === "function") window.openBatsuModal();
        };
      }
      container.querySelectorAll("button").forEach(button => {
        button.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
    }

    render();
    return () => {};
  },

  // ===================================================
  // 11. ワンナイト人狼 (One Night Werewolf)
  // ===================================================
  renderOneNightWerewolf(container, game) {
    const roster = tableRoster();
    let state = {
      playerCount: game?.initialPlayers ?? 4,
      step: "setup",
      players: [],
      centerCards: [],
      currentPlayerIdx: 0,
      seerAction: null,
      robberAction: null,
      ballots: [],
      timerSec: 180,
      timerInterval: null
    };

    const ROLE_DEFS = {
      villager: { name: "村人", team: "villager", desc: "特殊能力はありません。昼の議論で人狼を見破りましょう。" },
      werewolf: { name: "人狼", team: "werewolf", desc: "村人を欺きましょう。仲間がいれば夜にお互いを確認できます。" },
      seer: { name: "占い師", team: "villager", desc: "夜に他のプレイヤー1人、または墓地のカード2枚を確認できます。" },
      robber: { name: "怪盗", team: "villager", desc: "夜に他のプレイヤー1人と自分の役職をこっそり交換できます。" }
    };

    function update() {
      if (state.step === "setup") {
        container.innerHTML = `
          <div class="tool-card">
            <h3 class="tool-title" data-furigana-ui="ワンナイト人狼 設定">ワンナイト人狼 設定</h3>
            <div class="setting-group">
              <label class="setting-label"><span data-furigana-ui="参加人数:">参加人数:</span> <span id="val-ww-players" data-furigana-pattern="people" class="badge-num">${state.playerCount}人</span></label>
              <input type="range" class="range-slider" min="3" max="${game.maxPlayers}" value="${state.playerCount}" id="range-ww-players" aria-label="参加人数">
            </div>

            <div class="topic-box mb-3 text-left">
              <span class="topic-tag"><span data-furigana-ui="使用される役職カード（">使用される役職カード（</span><span id="ww-deck-count">${state.playerCount + 2}</span><span data-furigana-ui="枚）">枚）</span></span>
              <div class="mt-2 text-sm">
                <span data-furigana-ui="人狼 2枚 ／ 占い師 1枚 ／ 怪盗 1枚 ／ 村人">人狼 2枚 ／ 占い師 1枚 ／ 怪盗 1枚 ／ 村人</span> <span id="ww-villagers">${state.playerCount - 2}</span><span data-furigana-ui="枚">枚</span><br>
                <span class="text-sub" data-furigana-ui="※2枚は墓地（中央）に伏せられます。誰も人狼にならない平和村の可能性もあります。">※2枚は墓地（中央）に伏せられます。誰も人狼にならない平和村の可能性もあります。</span>
              </div>
            </div>

            <details class="player-custom-accordion"><summary data-furigana-ui="席順と名前を設定（任意）">席順と名前を設定（任意）</summary><div class="table-roster"></div></details>
            <button class="btn btn-primary btn-block btn-lg" id="btn-start-ww" data-furigana-pattern="deal-people">
              <span data-furigana-pattern="deal-people">${state.playerCount}人に夜の役職を配る</span>
            </button>
          </div>
        `;

        roster.mount(container, state.playerCount);
        const range = container.querySelector("#range-ww-players");
        range.addEventListener("input", (e) => {
          state.playerCount = parseInt(e.target.value, 10);
          roster.mount(container, state.playerCount);
          container.querySelector("#btn-start-ww").textContent = `${state.playerCount}人に夜の役職を配る`;
          container.querySelector("#val-ww-players").textContent = `${state.playerCount}人`;
          container.querySelector("#ww-deck-count").textContent = state.playerCount + 2;
          container.querySelector("#ww-villagers").textContent = state.playerCount - 2;
        });

        container.querySelector("#btn-start-ww").addEventListener("click", () => {
          Sound.playSelect();
          const deck = ["werewolf", "werewolf", "seer", "robber"];
          for (let i = 0; i < state.playerCount - 2; i++) {
            deck.push("villager");
          }
          for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
          }

          state.players = [];
          state.executed = [];
          state.peaceVote = false;
          state.ballots = [];
          const names = roster.labels(state.playerCount);
          for (let i = 0; i < state.playerCount; i++) {
            state.players.push({
              id: i + 1,
              name: names[i],
              initialRole: deck[i],
              currentRole: deck[i]
            });
          }
          state.centerCards = [deck[state.playerCount], deck[state.playerCount + 1]];
          state.currentPlayerIdx = 0;
          state.seerAction = null;
          state.robberAction = null;
          state.step = "confirm";
          update();
        });

      } else if (state.step === "confirm") {
        const p = state.players[state.currentPlayerIdx];
        const role = ROLE_DEFS[p.initialRole];

        container.innerHTML = `
          <div class="tool-card text-center">
            <div class="pass-indicator" data-furigana-pattern="pass-order">順番: ${state.currentPlayerIdx + 1} / ${state.playerCount} 人目</div>
            <h3 class="player-turn-title">${escapeHTML(p.name)} さん</h3>
            <p class="pass-desc" data-furigana-ui="端末を受け取ったら、下のボタンをタップして自分の役職を確認してください。">端末を受け取ったら、下のボタンをタップして自分の役職を確認してください。</p>

            <div class="secret-box-wrapper">
              <button class="btn btn-secret" id="btn-reveal-role">
                <span class="secret-text" data-furigana-ui="タップして役職を見る">タップして役職を見る</span>
              </button>
              <div class="secret-word-card hidden" id="secret-role-card">
                <span class="word-category" data-furigana-ui="あなたの役職">あなたの役職</span>
                <div class="the-word">${role.name}</div>
                <p class="word-caution">${role.desc}</p>
                ${p.initialRole === 'werewolf' ? `
                  <div class="mt-2 text-sm font-bold">
                    ${state.players.filter(x => x.id !== p.id && x.initialRole === 'werewolf').length > 0
                      ? `仲間の人狼: ${state.players.filter(x => x.id !== p.id && x.initialRole === 'werewolf').map(x => escapeHTML(x.name)).join('、')}`
                      : 'あなたは孤独な人狼です（他に人狼はいません）'}
                  </div>
                ` : ''}
              </div>
            </div>

            <div class="role-action-section hidden mt-3" id="role-action-section">
              ${p.initialRole === 'seer' ? `
                <div class="seer-action-box">
                  <span class="field-label" data-furigana-ui="占いのアクション（どちらか1つを選択）">占いのアクション（どちらか1つを選択）</span>
                  <div class="mt-2 text-left">
                    <p class="text-xs text-sub mb-1" data-furigana-ui="1. 他のプレイヤー1人を占う">1. 他のプレイヤー1人を占う</p>
                    <div class="btn-group-row flex-wrap mb-2">
                      ${state.players.filter(x => x.id !== p.id).map(x => `
                        <button class="btn btn-outline btn-xs btn-seer-target" data-target="${x.id}">${escapeHTML(x.name)}</button>
                      `).join('')}
                    </div>
                    <p class="text-xs text-sub mb-1" data-furigana-ui="2. 墓地（中央の2枚）を占う">2. 墓地（中央の2枚）を占う</p>
                    <button class="btn btn-outline btn-xs btn-block" id="btn-seer-center" data-furigana-ui="中央の2枚を見る">中央の2枚を見る</button>
                  </div>
                  <div id="seer-result-area" class="mt-2 font-bold text-primary"></div>
                </div>
              ` : ''}

              ${p.initialRole === 'robber' ? `
                <div class="robber-action-box">
                  <span class="field-label" data-furigana-ui="怪盗のアクション（誰かと役職を交換）">怪盗のアクション（誰かと役職を交換）</span>
                  <div class="btn-group-row mt-2 flex-wrap">
                    ${state.players.filter(x => x.id !== p.id).map(x => `
                      <button class="btn btn-outline btn-sm btn-rob" data-target="${x.id}">${escapeHTML(x.name)}</button>
                    `).join('')}
                  </div>
                  <div id="robber-result-area" class="mt-2 font-bold text-primary"></div>
                </div>
              ` : ''}
            </div>

            <button class="btn btn-primary btn-block mt-4 hidden" id="btn-next-ww-player" data-furigana-pattern="night-confirm" data-furigana-choices="確認完了・次の人へ|全員完了・朝の議論を始める">
              ${state.currentPlayerIdx + 1 < state.playerCount ? '確認完了・次の人へ' : '全員完了・朝の議論を始める'}
            </button>
          </div>
        `;

        const btnReveal = container.querySelector("#btn-reveal-role");
        const cardRole = container.querySelector("#secret-role-card");
        const actionSec = container.querySelector("#role-action-section");
        const btnNext = container.querySelector("#btn-next-ww-player");

        btnReveal.addEventListener("click", () => {
          if (typeof Sound !== "undefined" && typeof Sound.hapticLight === "function") {
            Sound.hapticLight();
          }
          btnReveal.classList.add("hidden");
          cardRole.classList.remove("hidden");
          if (actionSec) actionSec.classList.remove("hidden");
          btnNext.classList.remove("hidden");

          const originalText = state.currentPlayerIdx + 1 < state.playerCount ? '確認完了・次の人へ' : '全員完了・朝の議論を始める';
          btnNext.disabled = true;
          btnNext.textContent = "夜の確認中... (2秒)";
          let waitSec = 2;
          if (state.waitInterval) safeClearInterval(state.waitInterval);
          state.waitInterval = safeSetInterval(() => {
            waitSec--;
            if (waitSec > 0) {
              btnNext.textContent = `夜の確認中... (${waitSec}秒)`;
            } else {
              safeClearInterval(state.waitInterval);
              state.waitInterval = null;
              btnNext.disabled = false;
              btnNext.textContent = originalText;
            }
          }, 800);
        });

        let nightActionDone = !(p.initialRole === "seer" || p.initialRole === "robber");
        const seerResult = container.querySelector("#seer-result-area");
        container.querySelectorAll(".btn-seer-target").forEach(btn => {
          btn.addEventListener("click", () => {
            if (typeof Sound !== "undefined" && typeof Sound.hapticLight === "function") {
              Sound.hapticLight();
            }
            const targetId = parseInt(btn.dataset.target, 10);
            const chosen = state.players.find(x => x.id === targetId);
            if (chosen) {
              nightActionDone = true;
              seerResult.textContent = `${chosen.name} の交換前の役職は【${ROLE_DEFS[chosen.initialRole].name}】でした`;
              container.querySelectorAll(".btn-seer-target").forEach(b => { b.disabled = true; });
              const btnC = container.querySelector("#btn-seer-center");
              if (btnC) btnC.disabled = true;
            }
          });
        });

        const btnSeerC = container.querySelector("#btn-seer-center");
        if (btnSeerC) {
          btnSeerC.addEventListener("click", () => {
            if (typeof Sound !== "undefined" && typeof Sound.hapticLight === "function") {
              Sound.hapticLight();
            }
            nightActionDone = true;
            seerResult.textContent = `墓地の2枚は【${ROLE_DEFS[state.centerCards[0]].name}】と【${ROLE_DEFS[state.centerCards[1]].name}】でした`;
            btnSeerC.disabled = true;
            container.querySelectorAll(".btn-seer-target").forEach(b => { b.disabled = true; });
          });
        }

        container.querySelectorAll(".btn-rob").forEach(btn => {
          btn.addEventListener("click", () => {
            if (typeof Sound !== "undefined" && typeof Sound.hapticLight === "function") {
              Sound.hapticLight();
            }
            const targetId = parseInt(btn.dataset.target, 10);
            const targetPlayer = state.players.find(x => x.id === targetId);
            if (targetPlayer) {
              nightActionDone = true;
              const oldRole = targetPlayer.currentRole;
              targetPlayer.currentRole = p.currentRole;
              p.currentRole = oldRole;
              container.querySelector("#robber-result-area").textContent = `${targetPlayer.name} と役職を交換しました。新しい役職：【${ROLE_DEFS[oldRole].name}】`;
              container.querySelectorAll(".btn-rob").forEach(b => { b.disabled = true; });
            }
          });
        });

        btnNext.addEventListener("click", async () => {
          if (!nightActionDone) {
            const roleLabel = p.initialRole === "seer" ? "占い" : "交換";
            const ok = typeof GameResult !== "undefined" && typeof GameResult.confirmAction === "function"
              ? await GameResult.confirmAction({
                  title: "夜のアクションが未実行です",
                  furigana: { title: true, message: false, confirm: true, cancel: true },
                  message: `${role.name}の「${roleLabel}」をまだ実行していません。能力を使わずに次の人へ進みますか？`,
                  confirmLabel: "そのまま進む",
                  cancelLabel: "戻って選ぶ"
                })
              : true;
            if (!ok) return;
          }
          if (typeof Sound !== "undefined" && typeof Sound.hapticLight === "function") {
            Sound.hapticLight();
          }
          if (state.currentPlayerIdx + 1 < state.playerCount) {
            state.currentPlayerIdx++;
            update();
          } else {
            Sound.playSelect();
            state.step = "talk";
            update();
          }
        });

      } else if (state.step === "talk") {
        let remaining = state.timerSec;

        container.innerHTML = `
          <div class="tool-card text-center">
            <div class="timer-badge" data-furigana-ui="朝の議論タイム">朝の議論タイム</div>
            <div class="timer-display-lg" id="ww-talk-timer">${Math.floor(remaining / 60)}:00</div>
            <p class="timer-guide" data-furigana-ui="夜に誰のカードが入れ替わった？ 今、人狼だと思う人を話し合おう。">夜に誰のカードが入れ替わった？ 今、人狼だと思う人を話し合おう。</p>

            <div class="btn-group-row">
              <button class="btn btn-secondary" id="btn-ww-toggle" data-furigana-choices="一時停止|再開" data-furigana-ui="一時停止">一時停止</button>
              <button class="btn btn-danger" id="btn-ww-finish" data-furigana-ui="議論終了・投票へ">議論終了・投票へ</button>
            </div>
          </div>
        `;

        const display = container.querySelector("#ww-talk-timer");
        const btnToggle = container.querySelector("#btn-ww-toggle");
        const btnFinish = container.querySelector("#btn-ww-finish");

        if (state.timer) state.timer.destroy();
        state.timer = new GameTimer({
          totalSeconds: state.timerSec,
          tickSoundInterval: 10,
          title: "ワンナイト人狼",
          gameId: "one-night-werewolf",
          onTick: (rem) => {
            const m = Math.floor(rem / 60);
            const s = rem % 60;
            display.textContent = `${m}:${s.toString().padStart(2, '0')}`;
            if (rem <= 10 && rem > 0) {
              display.classList.add("pulse-red");
            }
          },
          onFinish: () => {
            if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
            else Sound.playSelect();
            Toast.info("朝の議論タイム終了。投票に移ります", { furigana: "fixed" });
            state.step = "vote";
            update();
          }
        });
        state.timer.start();

        btnToggle.addEventListener("click", () => {
          Sound.playClick();
          const running = state.timer.toggle();
          btnToggle.textContent = running ? "一時停止" : "再開";
        });

        btnFinish.addEventListener("click", () => {
          Sound.playSelect();
          if (state.timer) state.timer.destroy();
          state.step = "vote";
          update();
        });

      } else if (state.step === "vote") {
        container.innerHTML = `
          <div class="tool-card text-center">
            <h3 class="tool-title" data-furigana-ui="投票フェーズ">投票フェーズ</h3>
            <p class="vote-instruction" data-furigana-ui="最後に人狼だった人を1人でも選べば村の勝ち。指差すか、1人ずつ秘密投票をしよう。">最後に人狼だった人を1人でも選べば村の勝ち。指差すか、1人ずつ秘密投票をしよう。</p>

            <div class="topic-box mb-3 text-left">
              <span class="topic-tag" data-furigana-ui="投票ルール">投票ルール</span>
              <div class="text-sm mt-1">
                <span data-furigana-ui="・最多票が並んだら該当者を全員選びます。全員が1票ずつなら誰も処刑しません。">・最多票が並んだら該当者を全員選びます。全員が1票ずつなら誰も処刑しません。</span><br>
                <span data-furigana-ui="・人狼を1人でも処刑できれば【村人チームの勝利】。">・人狼を1人でも処刑できれば【村人チームの勝利】。</span><br>
                <span data-furigana-ui="・人狼がいて1人も処刑できなければ【人狼チームの勝利】。平和村で誰かを処刑すると【全員敗北】。">・人狼がいて1人も処刑できなければ【人狼チームの勝利】。平和村で誰かを処刑すると【全員敗北】。</span><br>
                <span data-furigana-ui="・誰も人狼がいない平和村で「処刑なし」を選べれば【全員の勝利】。">・誰も人狼がいない平和村で「処刑なし」を選べれば【全員の勝利】。</span>
              </div>
            </div>

            <fieldset class="ww-votes"><legend data-furigana-ui="最多票の人を選択（同票は複数可）">最多票の人を選択（同票は複数可）</legend>
              ${state.players.map(p => `<label><input type="checkbox" data-voted="${p.id}"> ${escapeHTML(p.name)}</label>`).join("")}
              <label><input type="checkbox" id="ww-peace"> <span data-furigana-ui="全員が1票ずつ（処刑なし）">全員が1票ずつ（処刑なし）</span></label>
            </fieldset>
            <button class="btn btn-warning btn-lg btn-block" id="btn-open-ww-result" disabled>
              <span data-furigana-ui="投票完了・結果発表">投票完了・結果発表</span>
            </button>
            <button class="btn btn-outline btn-block mt-2" id="btn-ww-secret-vote" data-furigana-ui="1台で順番に秘密投票">1台で順番に秘密投票</button>
          </div>
        `;

        const open = container.querySelector("#btn-open-ww-result");
        const candidates = [...container.querySelectorAll("[data-voted]")];
        const peace = container.querySelector("#ww-peace");
        container.querySelector(".ww-votes").addEventListener("change", event => {
          if (event.target === peace && peace.checked) candidates.forEach(box => { box.checked = false; });
          if (event.target !== peace) peace.checked = false;
          if (candidates.every(box => box.checked)) {
            candidates.forEach(box => { box.checked = false; });
            peace.checked = true;
          }
          state.peaceVote = peace.checked;
          state.executed = candidates.filter(box => box.checked).map(box => Number(box.dataset.voted));
          open.disabled = !state.peaceVote && !state.executed.length;
        });
        open.addEventListener("click", () => {
          state.step = "result";
          update();
        });
        container.querySelector("#btn-ww-secret-vote").addEventListener("click", () => {
          state.step = "secret-vote";
          update();
        });

      } else if (state.step === "secret-vote") {
        const voter = state.players[state.ballots.length];
        container.innerHTML = `<div class="tool-card">
          <h3 class="tool-title">${escapeHTML(voter.name)}<span data-furigana-ui="の投票">の投票</span></h3>
          <fieldset class="ww-votes"><legend data-furigana-ui="本人だけが画面を見て、怪しい人を1人選んでください。">本人だけが画面を見て、怪しい人を1人選んでください。</legend>
            ${state.players.filter(p => p.id !== voter.id).map(p =>
              `<label><input type="radio" name="ww-secret-choice" value="${p.id}"> ${escapeHTML(p.name)}</label>`
            ).join("")}
          </fieldset>
          <button class="btn btn-primary btn-block" id="btn-ww-cast" disabled data-furigana-ui="投票を確定する">投票を確定する</button>
        </div>`;
        const choices = container.querySelector(".ww-votes");
        const cast = container.querySelector("#btn-ww-cast");
        choices.addEventListener("change", () => { cast.disabled = false; });
        cast.addEventListener("click", () => {
          const selected = choices.querySelector("input:checked");
          if (!selected) return;
          state.ballots.push(Number(selected.value));
          if (state.ballots.length === state.players.length) {
            const counts = state.players.map(p => state.ballots.filter(id => id === p.id).length);
            const most = Math.max(...counts);
            state.peaceVote = most === 1;
            state.executed = state.players.filter((p, index) => most > 1 && counts[index] === most).map(p => p.id);
            state.ballots = [];
            state.step = "votes-ready";
          }
          update();
        });
      } else if (state.step === "votes-ready") {
        container.innerHTML = `<div class="tool-card text-center">
          <h3 class="tool-title" data-furigana-ui="全員の投票が終わりました">全員の投票が終わりました</h3>
          <button class="btn btn-warning btn-block" id="btn-open-ww-result" data-furigana-ui="みんなで結果を見る">みんなで結果を見る</button>
        </div>`;
        container.querySelector("#btn-open-ww-result").addEventListener("click", () => {
          state.step = "result";
          update();
        });
      } else if (state.step === "result") {
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("one-night-werewolf");
        }
        const werewolves = state.players.filter(p => p.currentRole === "werewolf");
        const hasWerewolf = werewolves.length > 0;
        const executed = state.players.filter(p => state.executed.includes(p.id));
        const caught = executed.some(p => p.currentRole === "werewolf");
        const judgment = typeof GameResult !== "undefined"
          ? GameResult.judgeOneNightOutcome({ hasWerewolf, peaceVote: state.peaceVote, caughtWerewolf: caught })
          : {
              tone: !hasWerewolf && !state.peaceVote ? "lose" : (caught || (!hasWerewolf && state.peaceVote) ? "win" : "wolf"),
              eyebrow: "ゲーム終了",
              verdict: !hasWerewolf
                ? (state.peaceVote ? "全員の勝利（平和村）" : "全員敗北（引き分け）")
                : (caught ? "村人チームの勝利" : "人狼チームの勝利")
            };
        if (judgment.shouldCelebrate ?? (hasWerewolf || state.peaceVote)) {
          Sound.playFanfare();
          if (typeof Confetti !== "undefined") Confetti.burst(54);
        } else {
          Sound.playWrong();
        }
        const outcome = state.peaceVote
          ? "全員1票のため、処刑なし"
          : "最多票で処刑：" + executed.map(p => p.name + "（" + ROLE_DEFS[p.currentRole].name + "）").join("、");
        const crestHtml = typeof GameResult !== "undefined" ? GameResult.renderCrestSvg(judgment.tone) : "";

        container.innerHTML = `
          <div class="tool-card text-center">
            <div class="result-stage result-tone-${judgment.tone}">
              <div class="result-stage-head">
                ${crestHtml ? `<div class="result-crest">${crestHtml}</div>` : ""}
                <div class="result-stage-copy">
                  <span class="result-eyebrow" data-furigana-ui="${escapeHTML(judgment.eyebrow)}">${escapeHTML(judgment.eyebrow)}</span>
                  <h3 id="ww-verdict" class="result-headline" data-furigana-ui="${escapeHTML(judgment.verdict || judgment.title || "")}">${escapeHTML(judgment.verdict || judgment.title || "")}</h3><p class="result-subline"${state.peaceVote ? ' data-furigana-ui="全員1票のため、処刑なし"' : ""}>${escapeHTML(outcome)}</p>
                </div>
              </div>
            </div>

            <div class="roles-list my-3">
              ${state.players.map(p => `
                <div class="role-item ${p.currentRole === 'werewolf' ? 'is-wolf' : 'is-citizen'}">
                  <span class="role-icon">${ROLE_DEFS[p.currentRole].name}</span>
                  <span class="role-player">${escapeHTML(p.name)}</span>
                  <span class="role-word">${p.initialRole !== p.currentRole ? `(元: ${ROLE_DEFS[p.initialRole].name})` : ''}</span>
                </div>
              `).join('')}
            </div>

            <div class="topic-box mt-3 text-left">
              <span class="topic-tag" data-furigana-ui="墓地（使われなかったカード）">墓地（使われなかったカード）</span>
              <div class="font-bold mt-1">
                ${ROLE_DEFS[state.centerCards[0]].name} ／ ${ROLE_DEFS[state.centerCards[1]].name}
              </div>
              ${!hasWerewolf ? '<div class="text-success font-bold mt-1" data-furigana-ui="この村には人狼がいませんでした（平和村）">この村には人狼がいませんでした（平和村）</div>' : ''}
            </div>

            <button class="btn btn-primary btn-block mt-4" id="btn-restart-ww" data-furigana-ui="もう一度遊ぶ">もう一度遊ぶ</button>
          </div>
        `;

        container.querySelector("#btn-restart-ww").addEventListener("click", () => {
          Sound.playClick();
          state.step = "setup";
          update();
        });
      }
    }

    update();
    return () => {
      if (state.timer) state.timer.destroy();
      if (state.timerInterval) safeClearInterval(state.timerInterval);
      if (state.waitInterval) safeClearInterval(state.waitInterval);
    };
  },

  // ===================================================
  // 12. 詠み人知らず (リレー五七五)
  // ===================================================
  renderYomibito(container) {
    let state = {
      step: "input-kami",
      kami: "",
      naka: "",
      shimo: ""
    };

    function bindHaikuStep({ inputId, submitId, targetCount, nextStep, emptyMsg, onComplete }) {
      const inp = container.querySelector(`#${inputId}`);
      const counter = container.querySelector("#haiku-char-count");
      const updateCount = () => {
        if (!inp || !counter) return;
        const len = [...inp.value.trim()].length;
        counter.textContent = `いま ${len}文字 ／ 目安 ${targetCount}文字`;
        counter.className = "text-xs font-bold mt-2 " + (len === targetCount ? "text-success" : "text-sub");
      };
      if (inp) {
        inp.addEventListener("input", updateCount);
        inp.addEventListener("keydown", (e) => {
          // IMEの変換確定は手渡しではない。229は変換中を示す互換値。
          if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          container.querySelector(`#${submitId}`)?.click();
        });
        updateCount();
      }
      container.querySelector(`#${submitId}`)?.addEventListener("click", () => {
        const val = inp ? inp.value.trim() : "";
        if (!val) {
          Toast.warning(emptyMsg, { furigana: "fixed" });
          inp?.focus();
          return;
        }
        onComplete(val);
        state.step = nextStep;
        render();
      });
    }

    function render() {
      if (state.step === "input-kami") {
        container.innerHTML = `
          <div class="tool-card text-center">
            <span class="card-badge badge-talk" data-furigana-ui="詠み人知らず（1人目）">詠み人知らず（1人目）</span>
            <h3 class="tool-title mt-2" data-furigana-ui="上の句（5文字）を入力">上の句（5文字）を入力</h3>
            <p class="text-sm" data-furigana-ui="一句を3人で作ります。4人以上なら、次の句はまだ書いていない人から時計回りに。">一句を3人で作ります。4人以上なら、次の句はまだ書いていない人から時計回りに。</p>
            <p class="text-sub text-sm mb-3" data-furigana-ui="例: 「あさおきて」「すきなひと」「ねむれない」">例: 「あさおきて」「すきなひと」「ねむれない」</p>

            <div class="haiku-input-box mb-3">
              <input type="text" class="decision-input" id="input-kami" placeholder="5文字程度のフレーズを入力..." maxlength="12" aria-label="上の句（5文字）">
              <div id="haiku-char-count" data-furigana-pattern="haiku-count" class="text-xs font-bold text-sub mt-2" aria-live="polite" data-furigana-ui="いま 0文字 ／ 目安 5文字">いま 0文字 ／ 目安 5文字</div>
            </div>

            <button class="btn btn-primary btn-block btn-lg" id="btn-submit-kami">
              <span data-furigana-ui="伏せて次の人へ渡す">伏せて次の人へ渡す</span>
            </button>
          </div>
        `;

        bindHaikuStep({
          inputId: "input-kami",
          submitId: "btn-submit-kami",
          targetCount: 5,
          nextStep: "input-naka",
          emptyMsg: "上の句を入力してください",
          onComplete: (val) => { Sound.playSelect(); state.kami = val; }
        });

      } else if (state.step === "input-naka") {
        container.innerHTML = `
          <div class="tool-card text-center">
            <span class="card-badge badge-talk" data-furigana-ui="詠み人知らず（2人目）">詠み人知らず（2人目）</span>
            <h3 class="tool-title mt-2" data-furigana-ui="中の句（7文字）を入力">中の句（7文字）を入力</h3>
            <p class="text-sub text-sm mb-3"><span data-furigana-ui="前の人が書いた上の句は秘密です。直感で7文字を入れましょう。">前の人が書いた上の句は秘密です。直感で7文字を入れましょう。</span><br><span data-furigana-ui="例: 「カレーをたべて」「電車にゆられ」「全力疾走」">例: 「カレーをたべて」「電車にゆられ」「全力疾走」</span></p>

            <div class="haiku-input-box mb-3">
              <input type="text" class="decision-input" id="input-naka" placeholder="7文字程度のフレーズを入力..." maxlength="15" aria-label="中の句（7文字）">
              <div id="haiku-char-count" data-furigana-pattern="haiku-count" class="text-xs font-bold text-sub mt-2" aria-live="polite" data-furigana-ui="いま 0文字 ／ 目安 7文字">いま 0文字 ／ 目安 7文字</div>
            </div>

            <button class="btn btn-primary btn-block btn-lg" id="btn-submit-naka">
              <span data-furigana-ui="伏せて次の人へ渡す">伏せて次の人へ渡す</span>
            </button>
          </div>
        `;

        bindHaikuStep({
          inputId: "input-naka",
          submitId: "btn-submit-naka",
          targetCount: 7,
          nextStep: "input-shimo",
          emptyMsg: "中の句を入力してください",
          onComplete: (val) => { Sound.playSelect(); state.naka = val; }
        });

      } else if (state.step === "input-shimo") {
        container.innerHTML = `
          <div class="tool-card text-center">
            <span class="card-badge badge-talk" data-furigana-ui="詠み人知らず（3人目）">詠み人知らず（3人目）</span>
            <h3 class="tool-title mt-2" data-furigana-ui="下の句（5文字・締め）を入力">下の句（5文字・締め）を入力</h3>
            <p class="text-sub text-sm mb-3"><span data-furigana-ui="上の句・中の句は秘密です。締めとなる5文字を入れましょう。">上の句・中の句は秘密です。締めとなる5文字を入れましょう。</span><br><span data-furigana-ui="例: 「ふっとんだ」「ゆめでした」「ありがたや」">例: 「ふっとんだ」「ゆめでした」「ありがたや」</span></p>

            <div class="haiku-input-box mb-3">
              <input type="text" class="decision-input" id="input-shimo" placeholder="5文字程度のフレーズを入力..." maxlength="12" aria-label="下の句（5文字）">
              <div id="haiku-char-count" data-furigana-pattern="haiku-count" class="text-xs font-bold text-sub mt-2" aria-live="polite" data-furigana-ui="いま 0文字 ／ 目安 5文字">いま 0文字 ／ 目安 5文字</div>
            </div>

            <button class="btn btn-success btn-block btn-lg pulse-scale" id="btn-submit-shimo">
              <span data-furigana-ui="完成・全員でオープン">完成・全員でオープン</span>
            </button>
          </div>
        `;

        bindHaikuStep({
          inputId: "input-shimo",
          submitId: "btn-submit-shimo",
          targetCount: 5,
          nextStep: "reveal",
          emptyMsg: "下の句を入力してください",
          onComplete: (val) => {
            Sound.playFanfare();
            if (typeof Confetti !== "undefined") Confetti.burst(42);
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("yomibito");
            }
            state.shimo = val;
          }
        });

      } else if (state.step === "reveal") {
        const haikuBody = `
          <div class="haiku-scroll-display my-3">
            <div class="haiku-line kami">「 ${escapeHTML(state.kami)} 」</div>
            <div class="haiku-line naka">「 ${escapeHTML(state.naka)} 」</div>
            <div class="haiku-line shimo">「 ${escapeHTML(state.shimo)} 」</div>
          </div>
        `;
        const revealCard = typeof GameResult !== "undefined"
          ? GameResult.renderResultCard({
              furigana: { eyebrow: "fixed", title: "fixed", subtitle: "fixed" },
              tone: "win",
              eyebrow: "一句完成",
              title: "合作の一句が完成しました",
              subtitle: "全員で声に出して読み上げましょう。次の句は、下の句を書いた人の隣から。",
              bodyHtml: haikuBody,
              actionsHtml: `
                <button class="btn btn-outline flex-1" id="btn-copy-haiku" data-furigana-ui="一句をコピー">一句をコピー</button>
                <button class="btn btn-primary flex-1" id="btn-restart-haiku" data-furigana-ui="もう1句詠む">もう1句詠む</button>
              `
            })
          : `<div class="asa-sore-banner" data-furigana-ui="合作の一句が完成">合作の一句が完成</div>${haikuBody}`;

        container.innerHTML = `<div class="tool-card text-center haiku-reveal-card">${revealCard}</div>`;

        container.querySelector("#btn-copy-haiku")?.addEventListener("click", async () => {
          Sound.playClick();
          const haikuText = `【詠み人知らず】合作の一句\n${state.kami}\n${state.naka}\n${state.shimo}`;
          const copied = typeof GameResult !== "undefined" && typeof GameResult.copyText === "function"
            ? await GameResult.copyText(haikuText)
            : false;
          if (copied) Toast.success("一句をコピーしました", { furigana: "fixed" });
          else Toast.warning("コピーできませんでした");
        });

        container.querySelector("#btn-restart-haiku")?.addEventListener("click", () => {
          Sound.playClick();
          state.step = "input-kami";
          state.kami = "";
          state.naka = "";
          state.shimo = "";
          render();
        });
      }
    }

    render();
    return () => {};
  },

  // ===================================================
  // 13. 罰ゲームルーレット
  // ===================================================
  renderBatsuRoulette(container, game) { /* Canonical implementation in js/quality/data-contract.js */ },

  // ===================================================
  // 新規追加ツール ＆ 2人対戦 ＆ ガイド完全ツール化
  // ===================================================
  renderDuelReflex(container, game) { /* Canonical implementation in js/quality/tool-fixes.js */ },

  // ===================================================
  // 5. 2人対戦：💥 連打パワーバトル (Tug of War Mash)
  // ===================================================
  renderDuelMash(container, game) { /* Canonical implementation in js/quality/tool-fixes.js */ },

  // ===================================================
  // 6. 2人対戦：🎨 カラー早見分けバトル (Color Matcher)
  // ===================================================
  renderDuelColor(container, game) {
    let state = {
      scoreP1: 0,
      scoreP2: 0,
      currentProblem: null,
      phase: "ready"
    };

    const colorDefs = [
      { text: "あか", name: "赤", color: "#ef4444" },
      { text: "あお", name: "青", color: "#3b82f6" },
      { text: "みどり", name: "緑", color: "#22c55e" },
      { text: "きいろ", name: "黄", color: "#ca8a04" },
      { text: "むらさき", name: "紫", color: "#9333ea" }
    ];

    function nextProblem() {
      const textObj = colorDefs[Math.floor(Math.random() * colorDefs.length)];
      const isMatch = Math.random() > 0.5;
      let colorObj = textObj;
      if (!isMatch) {
        const others = colorDefs.filter(c => c.text !== textObj.text);
        colorObj = others[Math.floor(Math.random() * others.length)];
      }
      state.currentProblem = {
        word: textObj.text,
        colorHex: colorObj.color,
        isMatch: isMatch
      };
    }

    function update() {
      const problemHtml = state.currentProblem ? `
        <div class="color-target-word" style="color: ${state.currentProblem.colorHex}">
          ${state.currentProblem.word}
        </div>
        <small class="text-muted" data-furigana-ui="文字の意味と色は一致している？">文字の意味と色は一致している？</small>
      ` : "";
      const winnerNum = state.scoreP1 >= 5 ? 1 : 2;
      const resultOverlayHtml = state.phase === "result"
        ? (typeof GameResult !== "undefined"
            ? GameResult.renderResultCard({
                furigana: { eyebrow: "fixed", title: "player-winner", subtitle: "fixed", metrics: "fixed", metricValues: { "PLAYER 1": "count-points", "PLAYER 2": "count-points" } },
                tone: "win",
                compact: true,
                className: "duel-result-card",
                eyebrow: "勝負決着",
                title: `PLAYER ${winnerNum} の勝利`,
                subtitle: "5点先取で決着がつきました",
                metrics: [
                  { label: "PLAYER 1", value: `${state.scoreP1} 点` },
                  { label: "PLAYER 2", value: `${state.scoreP2} 点` }
                ],
                actionsHtml: `
                  <button class="btn btn-primary btn-block" id="btn-color-retry" data-furigana-ui="もう一度対決">もう一度対決</button>
                  <button class="btn btn-outline btn-block" id="btn-color-batsu" data-furigana-ui="ソフトミッションを引く">ソフトミッションを引く</button>
                `
              })
            : `<div class="tool-card text-center">
                <h2>PLAYER ${winnerNum} の勝利</h2>
                <button class="btn btn-primary btn-block mt-3" id="btn-color-retry" data-furigana-ui="もう一度対決">もう一度対決</button>
                <button class="btn btn-outline btn-block mt-2" id="btn-color-batsu" data-furigana-ui="ソフトミッションを引く">ソフトミッションを引く</button>
              </div>`)
        : "";

      container.innerHTML = `
        <div class="duel-container color-battle ${state.phase}">
          <div class="duel-half duel-top">
            <div class="duel-content rotate-180">
              <div class="duel-score">スコア: ${state.scoreP1} / 5</div>
              <div class="color-btn-group">
                <button class="btn btn-success btn-lg" id="btn-p1-yes" data-furigana-ui="一致">一致</button>
                <button class="btn btn-danger btn-lg" id="btn-p1-no" data-furigana-ui="不一致">不一致</button>
              </div>
            </div>
          </div>

          <div class="color-center-card">
            ${state.phase === "playing" ? `<div class="rotate-180" aria-hidden="true">${problemHtml}</div>` : ""}
            ${problemHtml || '<span data-furigana-ui="準備完了">準備完了</span>'}
          </div>

          <div class="duel-half duel-bottom">
            <div class="duel-content">
              <div class="color-btn-group">
                <button class="btn btn-success btn-lg" id="btn-p2-yes" data-furigana-ui="一致">一致</button>
                <button class="btn btn-danger btn-lg" id="btn-p2-no" data-furigana-ui="不一致">不一致</button>
              </div>
              <div class="duel-score">スコア: ${state.scoreP2} / 5</div>
            </div>
          </div>

          ${state.phase === 'ready' ? `
            <div class="duel-overlay">
              <div class="tool-card text-center duel-result-card">
                <h3 class="tool-title" data-furigana-ui="色・文字・反射バトル">色・文字・反射バトル</h3>
                <p class="text-sm text-sub" data-furigana-ui="文字の意味と文字の色が一致しているかを即座にジャッジ。先に5点取った人が勝ちです。">文字の意味と文字の色が一致しているかを即座にジャッジ。先に5点取った人が勝ちです。</p>
                <button class="btn btn-primary btn-lg btn-block mt-3" id="btn-color-start" data-furigana-ui="勝負スタート">勝負スタート</button>
              </div>
            </div>
          ` : ''}

          ${state.phase === 'result' ? `
            <div class="duel-overlay">
              ${resultOverlayHtml}
            </div>
          ` : ''}
        </div>
      `;

      const startBtn = container.querySelector("#btn-color-start");
      if (startBtn) {
        startBtn.addEventListener("click", () => {
          Sound.playSelect();
          state.scoreP1 = 0;
          state.scoreP2 = 0;
          state.phase = "playing";
          nextProblem();
          update();
        });
      }

      const btnColorBatsu = container.querySelector("#btn-color-batsu");
      if (btnColorBatsu) btnColorBatsu.onclick = () => { Sound.playSelect(); if (typeof window.openBatsuModal === "function") window.openBatsuModal(); };
      const retryBtn = container.querySelector("#btn-color-retry");
      if (retryBtn) {
        retryBtn.addEventListener("click", () => {
          Sound.playClick();
          state.phase = "ready";
          state.scoreP1 = 0;
          state.scoreP2 = 0;
          state.currentProblem = null;
          update();
        });
      }

      if (state.phase === "playing") {
        container.querySelector("#btn-p1-yes").addEventListener("click", () => handleAnswer(1, true));
        container.querySelector("#btn-p1-no").addEventListener("click", () => handleAnswer(1, false));
        container.querySelector("#btn-p2-yes").addEventListener("click", () => handleAnswer(2, true));
        container.querySelector("#btn-p2-no").addEventListener("click", () => handleAnswer(2, false));
      }
    }

    function handleAnswer(player, choice) {
      if (state.phase !== "playing") return;
      const isCorrect = choice === state.currentProblem.isMatch;
      if (isCorrect) {
        Sound.playCorrect();
        Sound.hapticSuccess();
        if (player === 1) state.scoreP1++;
        else state.scoreP2++;
      } else {
        Sound.playWrong();
        Sound.hapticMedium();
        if (player === 1) state.scoreP1 = Math.max(0, state.scoreP1 - 1);
        else state.scoreP2 = Math.max(0, state.scoreP2 - 1);
      }

      if (state.scoreP1 >= 5 || state.scoreP2 >= 5) {
        state.phase = "result";
        Sound.playFanfare();
        if (typeof Confetti !== "undefined") Confetti.burst(54);
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("duel-color");
        }
        update();
        if (typeof GameResult !== "undefined") {
          GameResult.scrollResultIntoView(container.querySelector(".duel-container"));
        }
      } else {
        nextProblem();
        update();
      }
    }

    update();
  },

  // ===================================================
  // 19. 山手線ゲーム (古今東西) / リズムボックス
  // ===================================================
  renderRhythmBox(container, game) {
    let currentSubTab = (game && game.subTab) ? game.subTab : "yamanote";
    if (game && game.id === "magical-banana") currentSubTab = "magical-banana";
    if (game && game.id === "doremi-song") currentSubTab = "doremi";

    let yamanoteState = { bpm: 80, isPlaying: false, intervalId: null, currentTopic: "", foulMessage: "" };
    let bananaState = { bpm: 90, isPlaying: false, beatInterval: null, beatStep: 0, currentWord: "バナナ", foulMessage: "" };

    const noteDefs = [
      { name: "ド（ドーナツ）", key: "ド", freq: 261.63 },
      { name: "レ（レモン）", key: "レ", freq: 293.66 },
      { name: "ミ（ミカン）", key: "ミ", freq: 329.63 },
      { name: "ファ（ファイト）", key: "ファ", freq: 349.23 },
      { name: "ソ（青い空）", key: "ソ", freq: 392.00 },
      { name: "ラ（ラッパ）", key: "ラ", freq: 440.00 },
      { name: "シ（幸せ）", key: "シ", freq: 493.88 }
    ];
    let doremiIndex = 0;
    let doremiState = { bpm: 100, isPlaying: false, beatInterval: null, beatStep: 0, foulMessage: "" };

    function stopAllRhythms() {
      if (yamanoteState.intervalId) { safeClearInterval(yamanoteState.intervalId); yamanoteState.intervalId = null; yamanoteState.isPlaying = false; }
      if (bananaState.beatInterval) { safeClearInterval(bananaState.beatInterval); bananaState.beatInterval = null; bananaState.isPlaying = false; }
      if (doremiState.beatInterval) { safeClearInterval(doremiState.beatInterval); doremiState.beatInterval = null; doremiState.isPlaying = false; }
    }

    function playTone(freq) {
      if (typeof Sound !== "undefined" && !Sound.isMuted && window.AudioContext) {
        try {
          Sound.init();
          if (Sound.ctx) {
            const osc = Sound.ctx.createOscillator();
            const gain = Sound.ctx.createGain();
            const now = Sound.ctx.currentTime;
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.28, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
            osc.connect(gain);
            gain.connect(Sound.ctx.destination);
            osc.start(now);
            osc.stop(now + 0.35);
          }
        } catch (e) {}
      }
    }

    const splitTopics = typeof GameResult !== "undefined" && typeof GameResult.splitRhythmBoxTopics === "function"
      ? GameResult.splitRhythmBoxTopics(game && game.presets, typeof GAMES_DATA !== "undefined" ? GAMES_DATA : [])
      : {
          yamanote: (game && game.presets && game.presets.length > 0) ? game.presets.slice(0, 30) : [],
          banana: (game && game.presets && game.presets.length > 30) ? game.presets.slice(30) : []
        };

    const yamanoteSource = splitTopics.yamanote.length > 0 ? splitTopics.yamanote : [
      "日本の都道府県", "電化製品", "コンビニで買えるもの", "緑色の食べ物", "動物園にいる動物"
    ];
    const bananaSource = splitTopics.banana.length > 0 ? splitTopics.banana : [
      "バナナ", "りんご", "ゴリラ", "くるま", "アイス", "ねこ", "海", "カレー", "すいか", "テレビ"
    ];

    function getYamanoteTopic() {
      const item = game?.id === "yamanote-game"
        ? drawSavedTextTopic("yamanote-game", "yamanote-game_local_all",
            getActiveTopicsForGame("rhythm-yamanote", yamanoteSource), "rhythm-yamanote_all")
        : drawShuffledTopic("rhythm-yamanote", yamanoteSource);
      return extractTopicText(item) || "日本の都道府県";
    }
    yamanoteState.currentTopic = getYamanoteTopic();

    function startYamanoteBeat() {
      if (yamanoteState.isPlaying) return;
      yamanoteState.isPlaying = true;
      yamanoteState.foulMessage = "";
      const intervalMs = (60 / yamanoteState.bpm) * 1000;
      yamanoteState.intervalId = safeSetInterval(() => {
        Sound.playTick(1000);
        const beatEl = container.querySelector(".rhythm-display-box");
        const dotEl = container.querySelector(".rhythm-pulse-dot");
        if (beatEl) {
          beatEl.classList.add("beating");
          safeSetTimeout(() => beatEl.classList.remove("beating"), 110);
        }
        if (dotEl) {
          dotEl.classList.add("beat-hit");
          safeSetTimeout(() => dotEl.classList.remove("beat-hit"), 110);
        }
      }, intervalMs);
    }

    function getNextBananaWord() {
      const item = drawShuffledTopic("magical-banana", bananaSource);
      return extractTopicText(item) || "バナナ";
    }
    bananaState.currentWord = getNextBananaWord();

    const bananaBeatLabels = ["1拍目（パン）", "2拍目（パン）", "3拍目（言う）", "4拍目（言う）"];
    const bananaBeatClass = () => "banana-beat-box " + (bananaState.beatStep < 2 ? "active-clap" : "active-voice");

    function playBananaStep() {
      bananaState.beatStep = (bananaState.beatStep + 1) % 4;
      const beatEl = container.querySelector("#banana-beat-indicator");
      if (beatEl) {
        beatEl.textContent = bananaBeatLabels[bananaState.beatStep];
        beatEl.className = bananaBeatClass();
      }
      if (bananaState.beatStep < 2) Sound.playTick(1000); else Sound.playTick(600);
    }

    function startBananaBeat() {
      if (bananaState.isPlaying) return;
      bananaState.isPlaying = true;
      bananaState.foulMessage = "";
      bananaState.beatStep = -1;
      const intervalMs = (60 / bananaState.bpm) * 1000;
      playBananaStep();
      bananaState.beatInterval = safeSetInterval(() => { playBananaStep(); }, intervalMs);
    }

    const doremiBeatLabels = ["1拍目（パン）", "2拍目", "3拍目", "4拍目（歌う）"];
    const doremiBeatClass = () => "doremi-beat-box " + (doremiState.beatStep === 3 ? "active-sing" : "active-beat");

    function playDoremiStep() {
      doremiState.beatStep = (doremiState.beatStep + 1) % 4;
      const beatEl = container.querySelector("#doremi-beat-indicator");
      if (beatEl) {
        beatEl.textContent = doremiBeatLabels[doremiState.beatStep];
        beatEl.className = doremiBeatClass();
      }
      if (doremiState.beatStep === 0) Sound.playTick(1200); else Sound.playTick(800);
    }

    function startDoremiBeat() {
      if (doremiState.isPlaying) return;
      doremiState.isPlaying = true;
      doremiState.foulMessage = "";
      doremiState.beatStep = -1;
      const intervalMs = (60 / doremiState.bpm) * 1000;
      playDoremiStep();
      doremiState.beatInterval = safeSetInterval(() => { playDoremiStep(); }, intervalMs);
    }

    function renderFoulBanner(message, retryId, batsuId) {
      if (!message) return "";
      if (typeof GameResult !== "undefined") {
        return GameResult.renderResultCard({
          furigana: { eyebrow: "fixed", title: "fixed", subtitle: message === "リズムに乗れず連想が途切れました" ? "fixed" : null },
          tone: "danger",
          compact: true,
          eyebrow: "ラウンド終了",
          title: "アウト判定",
          subtitle: message,
          actionsHtml: `
            <button class="btn btn-primary btn-sm flex-1" id="${retryId}" data-furigana-ui="次のラウンドへ">次のラウンドへ</button>
            <button class="btn btn-outline btn-sm flex-1" id="${batsuId}">ソフトミッション</button>
          `
        });
      }
      return `<div class="topic-box mt-2"><p class="font-bold text-danger">${escapeHTML(message)}</p></div>`;
    }

    const keyboardActivated = event => event?.detail === 0 && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    const focusKeyboard = selector => {
      const next = container.querySelector(selector);
      if (!next) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    };

    function render(preserveBeat = false, keyboardFocusSelector = "") {
      let subMarkup = "";

      if (currentSubTab === "yamanote") {
        subMarkup = `
          <div class="topic-box my-3">
            <span class="topic-tag" data-furigana-ui="山手線・古今東西 お題">山手線・古今東西 お題</span>
            <div class="topic-text font-bold text-lg">${escapeHTML(yamanoteState.currentTopic)}</div>
            <button class="btn btn-sm btn-outline mt-2" id="btn-next-yamanote-topic" data-furigana-ui="お題を変える">お題を変える</button>
          </div>

          <div class="flex gap-2 justify-center my-2">
            <button class="btn ${yamanoteState.isPlaying ? 'btn-danger' : 'btn-success'} btn-lg flex-1 font-bold" id="btn-toggle-yamanote" data-furigana-choices="リズム停止|リズムスタート（手拍子）">
              ${yamanoteState.isPlaying ? 'リズム停止' : 'リズムスタート（手拍子）'}
            </button>
          </div>

          <div class="rhythm-display-box my-3 ${yamanoteState.isPlaying ? 'beating' : ''}">
            <div class="rhythm-pulse-dot" aria-hidden="true"></div>
            <div class="rhythm-bpm-display font-mono">BPM: ${yamanoteState.bpm}</div>
          </div>

          ${renderFoulBanner(yamanoteState.foulMessage, "btn-yamanote-continue", "btn-yamanote-foul-batsu")}

          <div class="setting-group mt-2">
            <label class="setting-label text-xs">テンポ (BPM)</label>
            <div class="flex gap-2 justify-center items-center">
              <button class="btn btn-sm btn-outline" id="btn-bpm-down">-10</button>
              <input type="range" class="range-slider" min="60" max="160" value="${yamanoteState.bpm}" id="range-yamanote-bpm" aria-label="テンポ (BPM)">
              <button class="btn btn-sm btn-outline" id="btn-bpm-up">+10</button>
            </div>
          </div>

          <div class="flex gap-2 mt-3">
            <button class="btn btn-danger flex-1 font-bold" id="btn-yamanote-foul" data-furigana-ui="アウト判定">アウト判定</button>
            <button class="btn btn-secondary flex-1 font-bold" id="btn-yamanote-batsu">ソフトミッション</button>
          </div>
        `;
      } else if (currentSubTab === "magical-banana") {
        const showCurrentBeat = bananaState.isPlaying && (preserveBeat || (game?.id === "magical-banana" && bananaState.beatStep === 0));
        subMarkup = `
          <div class="p-3 my-3 border rounded text-center rhythm-accent-panel rhythm-accent-amber">
            <span class="topic-tag" data-furigana-ui="最初のお題ワード">最初のお題ワード</span>
            <div class="font-black text-2xl text-warning my-1">${escapeHTML(bananaState.currentWord)}</div>
            <p class="text-xs text-muted">「${escapeHTML(bananaState.currentWord)}<span data-furigana-ui="と言ったら〇〇！」と連想を繋ぎましょう。">と言ったら〇〇！」と連想を繋ぎましょう。</span></p>
            <button class="btn btn-xs btn-outline mt-1" id="btn-next-banana-word" data-furigana-ui="お題を変える">お題を変える</button>
          </div>

          <div class="flex gap-2 my-3">
            <button class="btn ${bananaState.isPlaying ? 'btn-danger' : 'btn-primary'} btn-lg flex-1 font-bold" id="btn-toggle-banana" data-furigana-choices="リズム停止">
              ${bananaState.isPlaying ? 'リズム停止' : 'リズムスタート'}
            </button>
          </div>

          <div class="setting-group my-2">
            <label class="setting-label text-xs">テンポ (BPM)</label>
            <div class="btn-toggle-group">
              <button class="btn-toggle ${bananaState.bpm === 90 ? 'active' : ''}" data-banana-bpm="90">ゆっくり 90</button>
              <button class="btn-toggle ${bananaState.bpm === 120 ? 'active' : ''}" data-banana-bpm="120" data-furigana-ui="普通 120">普通 120</button>
              <button class="btn-toggle ${bananaState.bpm === 150 ? 'active' : ''}" data-banana-bpm="150" data-furigana-ui="高速 150">高速 150</button>
            </div>
          </div>

          <div class="my-2">
            <div id="banana-beat-indicator" data-furigana-choices="「リズムスタート」で開始|リズムに合わせて連想しよう|1拍目（パン）|2拍目（パン）|3拍目（言う）|4拍目（言う）" class="${showCurrentBeat ? bananaBeatClass() : `rhythm-beat-indicator ${bananaState.isPlaying ? 'is-playing' : 'is-idle'}`}">
              ${showCurrentBeat ? bananaBeatLabels[bananaState.beatStep] : bananaState.isPlaying ? 'リズムに合わせて連想しよう' : '「リズムスタート」で開始'}
            </div>
          </div>

          ${renderFoulBanner(bananaState.foulMessage, "btn-banana-continue", "btn-banana-foul-batsu")}

          <div class="flex gap-2">
            <button class="btn btn-danger flex-1 font-bold" id="btn-banana-foul" data-furigana-ui="アウト判定">アウト判定</button>
            <button class="btn btn-secondary flex-1 font-bold" id="btn-banana-batsu">ソフトミッション</button>
          </div>
        `;
      } else if (currentSubTab === "doremi") {
        const note = noteDefs[doremiIndex];
        const showCurrentBeat = doremiState.isPlaying && (preserveBeat || (game?.id === "doremi-song" && doremiState.beatStep === 0));
        subMarkup = `
          <div class="my-3 p-3 rounded border text-center rhythm-accent-panel rhythm-accent-blue">
            <span class="topic-tag" data-furigana-ui="指定された音階">指定された音階</span>
            <div class="font-black text-3xl text-primary my-1">${note.name}</div>
            <button class="btn btn-xs btn-outline mt-1" id="btn-play-doremi-tone" data-furigana-pattern="doremi-note">音階を鳴らす (${note.key})</button>
          </div>

          <button class="btn btn-primary btn-lg btn-block" id="btn-toggle-doremi" data-furigana-choices="リズム停止|リズム開始">
            ${doremiState.isPlaying ? 'リズム停止' : 'リズム開始'}
          </button>

          <div class="setting-group my-2">
            <label class="setting-label text-xs">テンポ (BPM)</label>
            <div class="btn-toggle-group">
              <button class="btn-toggle ${doremiState.bpm === 100 ? 'active' : ''}" data-doremi-bpm="100" data-furigana-ui="通常 100">通常 100</button>
              <button class="btn-toggle ${doremiState.bpm === 130 ? 'active' : ''}" data-doremi-bpm="130" data-furigana-ui="高速 130">高速 130</button>
              <button class="btn-toggle ${doremiState.bpm === 160 ? 'active' : ''}" data-doremi-bpm="160" data-furigana-ui="上級 160">上級 160</button>
            </div>
          </div>

          <div class="my-2">
            <div id="doremi-beat-indicator" data-furigana-choices="「リズム開始」でスタート|テンポを刻み中…|1拍目（パン）|2拍目|3拍目|4拍目（歌う）" class="${showCurrentBeat ? doremiBeatClass() : `rhythm-beat-indicator ${doremiState.isPlaying ? 'is-playing' : 'is-idle'}`}">
              ${showCurrentBeat ? doremiBeatLabels[doremiState.beatStep] : doremiState.isPlaying ? 'テンポを刻み中…' : '「リズム開始」でスタート'}
            </div>
          </div>

          ${renderFoulBanner(doremiState.foulMessage, "btn-doremi-continue", "btn-doremi-foul-batsu")}

          <div class="flex flex-col gap-2 my-2">
            <button class="btn btn-primary btn-block btn-lg py-3 font-bold" id="btn-next-doremi" data-furigana-choices="次の音階をランダム指定">
              次の音階をランダム指定
            </button>
            <div class="flex gap-2">
              <button class="btn btn-danger flex-1 font-bold" id="btn-doremi-foul" data-furigana-ui="歌詞・音程ミス">歌詞・音程ミス</button>
            </div>
            <button class="btn btn-secondary btn-block font-bold" id="btn-doremi-batsu">ソフトミッション</button>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="tool-card text-center rhythm-box-card">
          <div class="btn-toggle-group rhythm-subtab-group mb-3">
            <button class="btn-toggle flex-1 ${currentSubTab === 'yamanote' ? 'active' : ''}" data-subtab="yamanote" data-furigana-ui="古今東西">古今東西</button>
            <button class="btn-toggle flex-1 ${currentSubTab === 'magical-banana' ? 'active' : ''}" data-subtab="magical-banana">マジカルバナナ</button>
            <button class="btn-toggle flex-1 ${currentSubTab === 'doremi' ? 'active' : ''}" data-subtab="doremi" data-furigana-ui="ドレミの歌">ドレミの歌</button>
          </div>

          <p class="text-sm text-sub mb-2" data-furigana-choices="手を2回たたき、1人ずつお題に合う言葉を言おう。例は「果物」なら、パンパン → りんご → パンパン → みかん。|手を2回たたいてから「海といったら青」。次の人も2回たたいて「青といったら空」。|「ド」なら「ドーナツ」、「レ」なら「レモン」。その音で始まる言葉を歌い、次の人を指して音を変えよう。迷ったら音を聴いてOK！">${currentSubTab === "yamanote"
            ? "手を2回たたき、1人ずつお題に合う言葉を言おう。例は「果物」なら、パンパン → りんご → パンパン → みかん。"
            : currentSubTab === "magical-banana"
              ? "手を2回たたいてから「海といったら青」。次の人も2回たたいて「青といったら空」。"
              : "「ド」なら「ドーナツ」、「レ」なら「レモン」。その音で始まる言葉を歌い、次の人を指して音を変えよう。迷ったら音を聴いてOK！"}</p>
          ${subMarkup}
          ${renderSoundHintMarkup()}
        </div>
      `;

      container.querySelectorAll("[data-subtab]").forEach(btn => {
        btn.addEventListener("click", () => {
          Sound.playClick();
          stopAllRhythms();
          currentSubTab = btn.dataset.subtab;
          render();
        });
      });

      const triggerBatsu = () => {
        Sound.playSelect();
        if (typeof window.openBatsuModal === "function") {
          window.openBatsuModal();
        }
      };

      if (currentSubTab === "yamanote") {
        container.querySelector("#btn-next-yamanote-topic").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          yamanoteState.currentTopic = getYamanoteTopic();
          yamanoteState.foulMessage = "";
          render(false, keyboardFocus ? "#btn-next-yamanote-topic" : "");
        });

        container.querySelector("#btn-toggle-yamanote").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          if (yamanoteState.isPlaying) {
            stopAllRhythms();
            Sound.playClick();
          } else {
            Sound.playSelect();
            startYamanoteBeat();
          }
          render(false, keyboardFocus ? "#btn-toggle-yamanote" : "");
        });

        container.querySelector("#btn-bpm-down").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          yamanoteState.bpm = Math.max(60, yamanoteState.bpm - 10);
          if (yamanoteState.isPlaying) { stopAllRhythms(); startYamanoteBeat(); }
          render(false, keyboardFocus ? "#btn-bpm-down" : "");
        });

        container.querySelector("#btn-bpm-up").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          yamanoteState.bpm = Math.min(160, yamanoteState.bpm + 10);
          if (yamanoteState.isPlaying) { stopAllRhythms(); startYamanoteBeat(); }
          render(false, keyboardFocus ? "#btn-bpm-up" : "");
        });

        container.querySelector("#range-yamanote-bpm").addEventListener("input", (e) => {
          yamanoteState.bpm = parseInt(e.target.value, 10);
          if (yamanoteState.isPlaying) { stopAllRhythms(); startYamanoteBeat(); }
          const display = container.querySelector(".rhythm-bpm-display");
          if (display) display.textContent = `BPM: ${yamanoteState.bpm}`;
        });

        container.querySelector("#btn-yamanote-foul").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          stopAllRhythms();
          Sound.playWrong();
          Sound.hapticMedium();
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("rhythm-box");
          }
          yamanoteState.foulMessage = `お題「${yamanoteState.currentTopic}」で詰まり・重複が発生しました`;
          render(false, keyboardFocus ? "#btn-yamanote-continue" : "");
        });

        container.querySelector("#btn-yamanote-continue")?.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playSelect();
          yamanoteState.currentTopic = getYamanoteTopic();
          yamanoteState.foulMessage = "";
          render(false, keyboardFocus ? "#btn-next-yamanote-topic" : "");
        });
        container.querySelector("#btn-yamanote-foul-batsu")?.addEventListener("click", triggerBatsu);
        container.querySelector("#btn-yamanote-batsu").addEventListener("click", triggerBatsu);
        ["#btn-next-yamanote-topic", "#btn-toggle-yamanote", "#btn-bpm-down", "#btn-bpm-up", "#btn-yamanote-foul", "#btn-yamanote-continue"].forEach(selector => container.querySelector(selector)?.addEventListener("keydown", preventRepeat));
        if (keyboardFocusSelector) focusKeyboard(keyboardFocusSelector);
      }

      if (currentSubTab === "magical-banana") {
        container.querySelector("#btn-next-banana-word").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          bananaState.currentWord = getNextBananaWord();
          bananaState.foulMessage = "";
          render(true, keyboardFocus ? "#btn-next-banana-word" : "");
        });

        container.querySelectorAll("[data-banana-bpm]").forEach(btn => {
          btn.addEventListener("click", event => {
            const keyboardFocus = keyboardActivated(event);
            Sound.playClick();
            bananaState.bpm = parseInt(btn.dataset.bananaBpm, 10);
            if (bananaState.isPlaying) { stopAllRhythms(); startBananaBeat(); }
            render(false, keyboardFocus ? `[data-banana-bpm="${btn.dataset.bananaBpm}"]` : "");
          });
        });

        container.querySelector("#btn-toggle-banana").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          if (bananaState.isPlaying) {
            Sound.playClick();
            stopAllRhythms();
          } else {
            Sound.playSelect();
            startBananaBeat();
          }
          render(false, keyboardFocus ? "#btn-toggle-banana" : "");
        });

        container.querySelector("#btn-banana-foul").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          stopAllRhythms();
          Sound.playWrong();
          Sound.hapticMedium();
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("rhythm-box");
          }
          bananaState.foulMessage = "リズムに乗れず連想が途切れました";
          render(false, keyboardFocus ? "#btn-banana-continue" : "");
        });

        container.querySelector("#btn-banana-continue")?.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playSelect();
          bananaState.currentWord = getNextBananaWord();
          bananaState.foulMessage = "";
          render(false, keyboardFocus ? "#btn-next-banana-word" : "");
        });
        container.querySelector("#btn-banana-foul-batsu")?.addEventListener("click", triggerBatsu);
        container.querySelector("#btn-banana-batsu").addEventListener("click", triggerBatsu);
        ["#btn-next-banana-word", "#btn-toggle-banana", "#btn-banana-foul", "#btn-banana-continue"].forEach(selector => container.querySelector(selector)?.addEventListener("keydown", preventRepeat));
        container.querySelectorAll("[data-banana-bpm]").forEach(btn => btn.addEventListener("keydown", preventRepeat));
        if (keyboardFocusSelector) focusKeyboard(keyboardFocusSelector);
      }

      if (currentSubTab === "doremi") {
        container.querySelector("#btn-play-doremi-tone").addEventListener("click", () => {
          playTone(noteDefs[doremiIndex].freq);
        });

        container.querySelector("#btn-next-doremi").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          doremiIndex = (doremiIndex + Math.floor(Math.random() * (noteDefs.length - 1)) + 1) % noteDefs.length;
          doremiState.foulMessage = "";
          playTone(noteDefs[doremiIndex].freq);
          render(true, keyboardFocus ? "#btn-next-doremi" : "");
        });

        container.querySelectorAll("[data-doremi-bpm]").forEach(btn => {
          btn.addEventListener("click", event => {
            const keyboardFocus = keyboardActivated(event);
            Sound.playClick();
            doremiState.bpm = parseInt(btn.dataset.doremiBpm, 10);
            if (doremiState.isPlaying) { stopAllRhythms(); startDoremiBeat(); }
            render(false, keyboardFocus ? `[data-doremi-bpm="${btn.dataset.doremiBpm}"]` : "");
          });
        });

        container.querySelector("#btn-toggle-doremi").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          if (doremiState.isPlaying) {
            Sound.playClick();
            stopAllRhythms();
          } else {
            Sound.playSelect();
            startDoremiBeat();
          }
          render(false, keyboardFocus ? "#btn-toggle-doremi" : "");
        });

        container.querySelector("#btn-doremi-foul").addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          stopAllRhythms();
          Sound.playWrong();
          Sound.hapticMedium();
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("rhythm-box");
          }
          doremiState.foulMessage = `指定音階「${noteDefs[doremiIndex].name}」で歌詞・音程ミス`;
          render(false, keyboardFocus ? "#btn-doremi-continue" : "");
        });

        container.querySelector("#btn-doremi-continue")?.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playSelect();
          doremiIndex = (doremiIndex + 1) % noteDefs.length;
          doremiState.foulMessage = "";
          render(false, keyboardFocus ? "#btn-next-doremi" : "");
        });
        container.querySelector("#btn-doremi-foul-batsu")?.addEventListener("click", triggerBatsu);
        container.querySelector("#btn-doremi-batsu").addEventListener("click", triggerBatsu);
        ["#btn-next-doremi", "#btn-toggle-doremi", "#btn-doremi-foul", "#btn-doremi-continue"].forEach(selector => container.querySelector(selector)?.addEventListener("keydown", preventRepeat));
        container.querySelectorAll("[data-doremi-bpm]").forEach(btn => btn.addEventListener("keydown", preventRepeat));
        if (keyboardFocusSelector) focusKeyboard(keyboardFocusSelector);
      }
    }

    const unbindSoundHint = bindSoundHintInContainer(container);
    render();

    return () => {
      unbindSoundHint();
      stopAllRhythms();
    };
  },

  renderYamanote(container, game) {
    return this.renderRhythmBox(container, Object.assign({}, game, { subTab: "yamanote" }));
  },

  // ===================================================
  // 20. 指スマ / いっせーのせ (親番＆コールアシスト)
  // ===================================================
  renderStandUp(container, game) {
    let hands = Array(game?.initialPlayers ?? 4).fill(2);
    let parent = 0;
    let started = false;

    function render(keyboardFocusSelector = "") {
      const available = hands.map((n, i) => n > 0 ? i : -1).filter(i => i >= 0);
      const max = hands.reduce((a, b) => a + b, 0);
      const finished = available.length <= 1;
      const lastPlayer = (available[0] ?? 0) + 1;

      const finishCard = finished
        ? (typeof GameResult !== "undefined"
            ? GameResult.renderResultCard({
                furigana: { eyebrow: "fixed", title: "standup-finish", subtitle: "fixed", metrics: "fixed", metricValues: { "参加人数": "people", "残り親指": "thumbs" } },
                tone: "win",
                eyebrow: "ゲーム終了",
                title: `終了！ プレイヤー ${lastPlayer} の負けです`,
                subtitle: "他の全員が勝ち抜けました",
                metrics: [
                  { label: "参加人数", value: `${hands.length}人` },
                  { label: "残り親指", value: `${max}本` }
                ],
                actionsHtml: `
                  <button class="btn btn-primary flex-1" id="stand-restart" data-furigana-ui="新しい対戦">新しい対戦</button>
                  <button class="btn btn-outline flex-1" id="stand-batsu">ソフトミッション</button>
                `
              })
            : `<h3>終了！ プレイヤー ${lastPlayer} の負けです</h3>`)
        : "";

      container.innerHTML = `<div class="tool-card text-center">
        <div class="setting-group">
          <label class="setting-label" id="standup-participants-label" data-furigana-pattern="participants">参加人数：${hands.length}人</label>
          <input class="range-slider" id="range-standup-players" aria-label="参加人数" type="range" min="2" max="8" value="${hands.length}" ${started ? "disabled" : ""}>
        </div>
        <p class="text-sm text-sub" id="standup-total-thumbs" data-furigana-pattern="remaining-thumbs">残っている親指：${max}本</p>
        ${finished ? finishCard : `
          <div class="topic-box my-3">
            <span class="topic-tag" data-furigana-ui="今の親番">今の親番</span>
            <div class="mt-1"><strong class="parent-name-display text-xl">プレイヤー ${parent + 1}</strong></div>
            <p class="text-sm mt-2" id="standup-call-range" data-furigana-pattern="standup-range">「いっせーのーで、0〜${max}」から予想してコール</p>
          </div>
          <div class="btn-group-row flex-wrap my-2">
            <button class="btn btn-success flex-1" id="stand-hit" data-furigana-ui="的中・片手を抜く">的中・片手を抜く</button>
            <button class="btn btn-primary flex-1" id="btn-next-parent" data-furigana-ui="外れ・次の親へ">外れ・次の親へ</button>
            <button class="btn btn-outline btn-block mt-1" id="btn-random-parent" data-furigana-ui="ランダム親指名">ランダム親指名</button>
          </div>`}
        <p class="text-sm text-sub mt-3" id="standup-player-status" data-furigana-pattern="standup-status">${hands.map((n, i) => `P${i + 1}：${n ? n + "本" : "勝ち抜け"}`).join(" ／ ")}</p>
        ${started && !finished ? '<button class="btn btn-outline btn-block mt-3" id="stand-restart" data-furigana-ui="新しい対戦">新しい対戦</button>' : ''}
      </div>`;

      container.querySelector("#range-standup-players").oninput = event => {
        if (started) return;
        hands = Array(Number(event.target.value)).fill(2);
        parent = 0;
        const total = hands.length * 2;
        container.querySelector("#standup-participants-label").textContent = `参加人数：${hands.length}人`;
        container.querySelector("#standup-total-thumbs").textContent = `残っている親指：${total}本`;
        container.querySelector(".parent-name-display").textContent = "プレイヤー 1";
        container.querySelector("#standup-call-range").textContent = `「いっせーのーで、0〜${total}」から予想してコール`;
        container.querySelector("#standup-player-status").textContent = hands.map((n, i) => `P${i + 1}：${n}本`).join(" ／ ");
      };
      function next(hit, event) {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        started = true;
        if (hit) hands[parent]--;
        const remainingPlayers = hands.filter(n => n > 0).length;
        if (remainingPlayers <= 1) {
          Sound.playFanfare();
          if (typeof Confetti !== "undefined") Confetti.burst(46);
        } else {
          do { parent = (parent + 1) % hands.length; } while (!hands[parent]);
          if (hit) Sound.playCorrect();
          else Sound.playSelect();
        }
        window.StampRally?.markPlayed("stand-up-game");
        const focusSelector = remainingPlayers <= 1 ? "#stand-restart" : (hit ? "#stand-hit" : "#btn-next-parent");
        render(keyboardFocus ? focusSelector : "");
      }
      container.querySelector("#stand-hit")?.addEventListener("click", event => next(true, event));
      container.querySelector("#btn-next-parent")?.addEventListener("click", event => next(false, event));
      container.querySelector("#btn-random-parent")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        const remaining = hands.map((n, i) => n > 0 ? i : -1).filter(i => i >= 0);
        parent = remaining[Math.floor(Math.random() * remaining.length)];
        Sound.playSelect();
        render(keyboardFocus ? "#btn-random-parent" : "");
      });
      container.querySelector("#stand-restart")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playClick();
        hands.fill(2);
        parent = 0;
        started = false;
        render(keyboardFocus ? "#range-standup-players" : "");
      });
      container.querySelector("#stand-batsu")?.addEventListener("click", () => {
        Sound.playSelect();
        if (typeof window.openBatsuModal === "function") window.openBatsuModal();
      });
      container.querySelectorAll("#stand-hit, #btn-next-parent, #btn-random-parent, #stand-restart").forEach(btn => {
        btn.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
      if (keyboardFocusSelector) {
        const next = container.querySelector(keyboardFocusSelector);
        if (next) {
          next.focus({ preventScroll: true });
          const rect = next.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
      }
    }
    render();
  },

  // ===================================================
  // 21. ピンポンパンゲーム (テンポアップマシン)
  // ===================================================
  renderPingPong(container, game) {
    let state = {
      step: 0,
      combo: 0,
      lastPeakCombo: 0,
      lastSummary: null,
      isPlaying: false,
      bpm: 100,
      autoAccelerate: true,
      beatInterval: null
    };

    const words = ["ピン", "ポン", "パン（誰かを指名）"];

    function nextStep(advance = true) {
      const hadSummary = Boolean(state.lastSummary);
      state.lastSummary = null;
      if (advance) state.step = (state.step + 1) % words.length;
      state.combo++;
      if (state.step === 2) {
        Sound.playJajan();
        if (state.autoAccelerate && state.bpm < 200) {
          state.bpm += 4;
          if (state.isPlaying) {
            restartInterval();
          }
        }
      } else {
        Sound.playTick(800 + state.step * 200);
      }
      if (hadSummary) render();
      else updateDisplay();
    }

    function startAutoPlay() {
      if (state.isPlaying) return;
      state.lastSummary = null;
      state.isPlaying = true;
      restartInterval();
      render();
    }

    function stopAutoPlay() {
      if (!state.isPlaying) return;
      state.isPlaying = false;
      if (state.beatInterval) {
        safeClearInterval(state.beatInterval);
        state.beatInterval = null;
      }
      updateControls();
    }

    function restartInterval() {
      if (state.beatInterval) safeClearInterval(state.beatInterval);
      const intervalMs = (60 / state.bpm) * 1000;
      state.beatInterval = safeSetInterval(() => {
        // まだ一度も合図していないときは、表示済みの「ピン」から鳴らす。
        nextStep(state.combo > 0);
      }, intervalMs);
    }

    function updateControls() {
      const btn = container.querySelector("#btn-pingpong-auto");
      if (btn) {
        btn.className = state.isPlaying ? "btn btn-danger btn-block btn-lg" : "btn btn-primary btn-block btn-lg";
        btn.textContent = state.isPlaying ? "ストップ" : "スタート";
      }
    }

    function updateDisplay() {
      const wordEl = container.querySelector(".pingpong-word");
      const comboEl = container.querySelector(".pingpong-combo-value");
      const bpmEl = container.querySelector("#pingpong-bpm-val");
      if (wordEl) wordEl.textContent = words[state.step];
      if (comboEl && comboEl.textContent !== String(state.combo)) comboEl.textContent = String(state.combo);
      if (bpmEl) bpmEl.textContent = `${state.bpm}`;
    }

    function render() {
      const optionsOpen = container.querySelector("#pingpong-options")?.open;
      const summaryCard = state.lastSummary && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "combo-stop", subtitle: "peak-bpm", metrics: "fixed", metricValues: { "到達コンボ": "count-times" } },
            tone: state.lastSummary.combo >= 9 ? "win" : "danger",
            compact: true,
            eyebrow: "ラウンド終了",
            title: `${state.lastSummary.combo}回コンボでストップ`,
            subtitle: `最高テンポ BPM ${state.lastSummary.peakBpm} まで到達しました`,
            metrics: [
              { label: "到達コンボ", value: `${state.lastSummary.combo}回` },
              { label: "最高BPM", value: `${state.lastSummary.peakBpm}` }
            ],
            actionsHtml: `
              <button class="btn btn-primary btn-sm flex-1" id="btn-pingpong-retry" data-furigana-ui="次のラウンドへ">次のラウンドへ</button>
              <button class="btn btn-outline btn-sm flex-1" id="btn-pingpong-batsu">ソフトミッション</button>
            `
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          ${renderSoundHintMarkup()}
          <div class="flex justify-end items-center mb-1">
            <span class="badge badge-info font-mono text-xs">BPM <span id="pingpong-bpm-val">${state.bpm}</span></span>
          </div>

          <div class="pingpong-display my-3 p-4 rounded border animate-scale" style="background: rgba(59,130,246,0.06); border-color: rgba(59,130,246,0.3);">
            <div class="pingpong-word font-black text-3xl text-primary">${words[state.step]}</div>
            <div class="pingpong-combo badge badge-success mt-2">コンボ: <span class="pingpong-combo-value">${state.combo}</span> <span data-furigana-ui="回">回</span></div>
            <p class="text-xs mt-1" data-furigana-ui="流れた合図の数です。ミスしたら係がリセットを押そう。">流れた合図の数です。ミスしたら係がリセットを押そう。</p>
            ${state.lastPeakCombo > 0 ? `<div class="text-xs text-sub mt-2" data-furigana-pattern="peak-combo">これまでの最高記録: ${state.lastPeakCombo}回コンボ</div>` : ""}
          </div>

          ${summaryCard ? `<div class="my-3">${summaryCard}</div>` : ""}

          <div class="setting-group my-2 flex justify-between items-center px-2">
            <label class="setting-label text-xs mb-0" data-furigana-ui="合図が続くと自動加速">合図が続くと自動加速</label>
            <button class="btn btn-xs ${state.autoAccelerate ? 'btn-secondary' : 'btn-outline'}" id="btn-toggle-accel" data-furigana-choices="ON（徐々に加速）|OFF（一定速）" aria-pressed="${state.autoAccelerate}">
              ${state.autoAccelerate ? 'ON（徐々に加速）' : 'OFF（一定速）'}
            </button>
          </div>

          <div class="flex flex-col gap-2 mt-3">
            <button class="btn ${state.isPlaying ? 'btn-danger' : 'btn-primary'} btn-block btn-lg py-3 font-bold" id="btn-pingpong-auto">
              ${state.isPlaying ? 'ストップ' : 'スタート'}
            </button>
            <button class="btn btn-danger btn-sm btn-block mt-1" id="btn-pingpong-reset">
              リセット
            </button>
          </div>
          <details class="tool-optional-settings" id="pingpong-options" ${optionsOpen ? "open" : ""}>
            <summary data-furigana-ui="補助設定">補助設定</summary>
            <button class="btn btn-outline btn-block" id="btn-pingpong-next" data-furigana-ui="手動で次の合図へ">手動で次の合図へ</button>
          </details>
        </div>
      `;

      container.querySelector("#btn-pingpong-auto").addEventListener("click", () => {
        if (state.isPlaying) {
          Sound.playClick();
          stopAutoPlay();
        } else {
          Sound.playSelect();
          startAutoPlay();
        }
      });

      container.querySelector("#btn-toggle-accel").addEventListener("click", () => {
        Sound.playClick();
        state.autoAccelerate = !state.autoAccelerate;
        render();
      });

      container.querySelector("#btn-pingpong-next").addEventListener("click", () => {
        nextStep();
      });

      container.querySelector("#btn-pingpong-reset").addEventListener("click", () => {
        Sound.playWrong();
        Sound.hapticMedium();
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("ping-pong-pang");
        }
        const reachedCombo = state.combo;
        const peakBpm = state.bpm;
        if (reachedCombo > state.lastPeakCombo) state.lastPeakCombo = reachedCombo;
        state.lastSummary = reachedCombo > 0 ? { combo: reachedCombo, peakBpm } : null;
        stopAutoPlay();
        state.step = 0;
        state.combo = 0;
        state.bpm = 100;
        render();
      });

      container.querySelector("#btn-pingpong-retry")?.addEventListener("click", () => {
        Sound.playSelect();
        state.lastSummary = null;
        render();
      });
      container.querySelector("#btn-pingpong-batsu")?.addEventListener("click", () => {
        Sound.playSelect();
        if (typeof window.openBatsuModal === "function") window.openBatsuModal();
      });
    }

    const unbindSoundHint = bindSoundHintInContainer(container);
    render();

    return () => {
      unbindSoundHint();
      stopAutoPlay();
    };
  },

  // ===================================================
  // 22. たけのこニョッキ
  // ===================================================
  renderTakenoko(container, game) {
    let state = {
      currentCount: 0,
      result: "",
      resultTone: "neutral",
      playerCount: game?.initialPlayers ?? 5,
      calloutText: ""
    };
    let calloutTimers = [];
    const clearCallout = () => {
      calloutTimers.forEach(id => safeClearTimeout(id));
      calloutTimers = [];
    };

    function update(keyboardFocusSelector = "") {
      const resultBanner = state.result && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "fixed", subtitle: "fixed", metrics: "fixed", metricValues: { "参加人数": "people" } },
            tone: state.resultTone,
            compact: true,
            eyebrow: "ラウンド終了",
            title: state.resultTone === "win" ? "ラウンド終了" : "被りアウト",
            subtitle: state.result,
            metrics: [
              { label: "参加人数", value: `${state.playerCount}人` },
              { label: "成功回数", value: `${state.currentCount}ニョッキ` }
            ],
            actionsHtml: `
              <button class="btn btn-primary btn-sm flex-1" id="btn-takenoko-retry" data-furigana-ui="もう1回遊ぶ">もう1回遊ぶ</button>
              <button class="btn btn-outline btn-sm flex-1" id="btn-takenoko-batsu">ソフトミッション</button>
            `
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          <h3 class="tool-title">たけのこニョッキ カウンター</h3>

          <div class="setting-group my-3">
            <label class="setting-label"><span data-furigana-ui="参加人数:">参加人数:</span> <span data-furigana-pattern="people" class="badge-num">${state.playerCount}人</span></label>
            <input type="range" class="range-slider" min="3" max="${game.maxPlayers}" value="${state.playerCount}" id="range-takenoko" aria-label="参加人数" ${state.currentCount || state.result ? "disabled" : ""}>
          </div>

          <div class="takenoko-display-box my-4">
            <div class="takenoko-count font-black font-mono" data-furigana-choices="準備中">${state.currentCount === 0 ? '準備中' : `${state.currentCount} ニョッキ`}</div>
            <p id="takenoko-status-line" aria-live="polite">${escapeHTML(state.calloutText || state.result || "「たけのこたけのこニョッキッキ」でスタート")}</p>
          </div>

          ${!state.result && state.currentCount === 0 ? `
            <button class="btn btn-outline btn-sm btn-block mb-3" id="btn-takenoko-call" data-furigana-ui="開始の掛け声ガイド（リズム合図）">開始の掛け声ガイド（リズム合図）</button>
          ` : ''}

          ${resultBanner}

          <div class="flex gap-2 justify-center mt-3">
            <button class="btn btn-success btn-lg flex-1" id="btn-takenoko-next" data-furigana-pattern="nyokki-record" ${state.result ? "disabled" : ""}>
              ${state.currentCount + 1}ニョッキを記録
            </button>
            <button class="btn btn-danger btn-lg" id="btn-takenoko-foul" ${state.result ? "disabled" : ""} data-furigana-ui="被った">被った</button>
          </div>

          <button class="btn btn-outline btn-block mt-3" id="btn-takenoko-reset" data-furigana-ui="ゲームやり直し">ゲームやり直し</button>
        </div>
      `;

      const resetTakenoko = (focusSelector = "") => {
        clearCallout();
        state.currentCount = 0;
        state.result = "";
        state.resultTone = "neutral";
        state.calloutText = "";
        update(focusSelector);
      };

      container.querySelector("#range-takenoko").addEventListener("input", (e) => {
        if (state.currentCount || state.result) return;
        state.playerCount = parseInt(e.target.value, 10);
        container.querySelector(".setting-label .badge-num").textContent = `${state.playerCount}人`;
      });

      container.querySelector("#btn-takenoko-call")?.addEventListener("click", () => {
        clearCallout();
        const phrases = ["たけのこ…", "たけのこ…", "ニョッキッキ！"];
        phrases.forEach((phrase, idx) => {
          const id = safeSetTimeout(() => {
            state.calloutText = phrase;
            if (idx < 2) Sound.playTick(750 + idx * 150);
            else Sound.playJajan();
            const status = container.querySelector("#takenoko-status-line");
            if (status) status.textContent = phrase;
          }, idx * 550);
          calloutTimers.push(id);
        });
      });

      container.querySelector("#btn-takenoko-next").addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        clearCallout();
        state.calloutText = "";
        state.currentCount++;
        if (state.currentCount === state.playerCount - 1) {
          state.result = "残り1人！ 最後まで残った人の負けです。";
          state.resultTone = "win";
          Sound.playFanfare();
          if (typeof Confetti !== "undefined") Confetti.burst(42);
          window.StampRally?.markPlayed("takenoko-nyokki");
        } else {
          Sound.playCountBeep(false);
        }
        update(keyboardFocus ? (state.result ? "#btn-takenoko-retry" : "#btn-takenoko-next") : "");
      });

      container.querySelector("#btn-takenoko-foul").addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        clearCallout();
        state.calloutText = "";
        Sound.playWrong();
        Sound.hapticMedium();
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("takenoko-nyokki");
        }
        state.result = "同時に声を出した人がアウト！ この回は終了です。";
        state.resultTone = "danger";
        update(keyboardFocus ? "#btn-takenoko-retry" : "");
      });

      container.querySelector("#btn-takenoko-reset").addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playClick();
        resetTakenoko(keyboardFocus ? "#range-takenoko" : "");
      });
      container.querySelector("#btn-takenoko-retry")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playSelect();
        resetTakenoko(keyboardFocus ? "#range-takenoko" : "");
      });
      container.querySelector("#btn-takenoko-batsu")?.addEventListener("click", () => {
        Sound.playSelect();
        if (typeof window.openBatsuModal === "function") window.openBatsuModal();
      });
      container.querySelectorAll("#btn-takenoko-next, #btn-takenoko-foul, #btn-takenoko-reset, #btn-takenoko-retry, #btn-takenoko-call").forEach(btn => {
        btn.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
      if (keyboardFocusSelector) {
        const next = container.querySelector(keyboardFocusSelector);
        if (next) {
          next.focus({ preventScroll: true });
          const rect = next.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
      }
    }

    update();
    return () => {
      clearCallout();
    };
  },

  // ===================================================
  // 23. 数当てゲーム (High & Low / 1〜1000)
  // ===================================================
  renderHighLow(container, game) {
    let state = {
      maxRange: 100,
      target: 0,
      min: 1,
      max: 100,
      attempts: 0,
      history: [],
      isWon: false
    };

    function resetGame() {
      state.target = Math.floor(Math.random() * state.maxRange) + 1;
      state.min = 1;
      state.max = state.maxRange;
      state.attempts = 0;
      state.history = [];
      state.isWon = false;
    }

    resetGame();

    const keyboardActivated = event => event?.detail === 0 && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    const focusKeyboard = selector => {
      const next = container.querySelector(selector);
      if (!next) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    };

    function update() {
      const wonMarkup = state.isWon
        ? (typeof GameResult !== "undefined"
            ? GameResult.renderResultCard({
                furigana: { eyebrow: "fixed", title: "highlow-title", subtitle: "highlow-sub", metrics: "fixed", metricValues: { "予想回数": "count-times" } },
                tone: "win",
                eyebrow: "ジャスト一致",
                title: `正解！ 数字は「${state.target}」でした`,
                subtitle: `${state.attempts}回で正解しました`,
                metrics: [
                  { label: "範囲", value: `1〜${state.maxRange}` },
                  { label: "予想回数", value: `${state.attempts}回` }
                ],
                actionsHtml: `<button class="btn btn-primary btn-block" id="btn-highlow-restart" data-furigana-ui="次の問題へ">次の問題へ</button>`
              })
            : `<div class="won-box my-3">
                <h2 class="text-success">正解！数字は【${state.target}】でした</h2>
                <button class="btn btn-primary mt-2" id="btn-highlow-restart" data-furigana-ui="次の問題へ">次の問題へ</button>
              </div>`)
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          <h3 class="tool-title" data-furigana-ui="数当てゲーム (High &amp; Low)">数当てゲーム (High & Low)</h3>

          <div class="btn-toggle-group my-3">
            <button class="btn-toggle ${state.maxRange === 100 ? 'active' : ''}" data-range="100">1〜100</button>
            <button class="btn-toggle ${state.maxRange === 1000 ? 'active' : ''}" data-range="1000" data-furigana-ui="1〜1000（上級）">1〜1000（上級）</button>
          </div>

          <div class="highlow-range-box my-3">
            <div class="range-text"><span data-furigana-ui="絞り込み範囲:">絞り込み範囲:</span> <strong class="text-primary font-mono">${state.min} 〜 ${state.max}</strong></div>
            <div class="attempt-badge mt-1" data-furigana-pattern="attempt-count">予想回数: ${state.attempts}回</div>
          </div>

          ${!state.isWon ? `
            <form id="highlow-form" class="input-group my-3 flex gap-2 justify-center">
              <input type="number" inputmode="numeric" min="${state.min}" max="${state.max}" step="1" required class="input-num" id="input-highlow-guess" aria-label="予想する整数" placeholder="数字を入力">
              <button class="btn btn-primary" id="btn-highlow-submit" data-furigana-ui="判定">判定</button>
            </form>
          ` : wonMarkup}

          <div class="history-list mt-3">
            ${state.history.map(h => `
              <div class="history-item ${h.result === 'HIGH' ? 'text-danger' : h.result === 'LOW' ? 'text-primary' : 'text-success'}">
                ${h.guess} → ${h.result === 'HIGH' ? '高すぎます（もっと小さい数）' : h.result === 'LOW' ? '低すぎます（もっと大きい数）' : 'ジャスト正解！'}
              </div>
            `).reverse().join('')}
          </div>
        </div>
      `;

      container.querySelectorAll("[data-range]").forEach(btn => {
        btn.addEventListener("keydown", preventRepeat);
        btn.addEventListener("click", event => {
          const keyboardFocus = keyboardActivated(event);
          const maxRange = parseInt(btn.dataset.range, 10);
          if (maxRange === state.maxRange) return;
          Sound.playClick();
          state.maxRange = maxRange;
          resetGame();
          update();
          if (keyboardFocus) focusKeyboard('[data-range="' + maxRange + '"]');
        });
      });

      const form = container.querySelector("#highlow-form");
      let keyboardSubmit = false;
      form?.addEventListener("pointerdown", () => { keyboardSubmit = false; });
      form?.addEventListener("keydown", event => {
        const triggersSubmit = event.key === "Enter" || (event.key === " " && event.target.id === "btn-highlow-submit");
        if (!triggersSubmit) return;
        if (event.repeat) { event.preventDefault(); return; }
        keyboardSubmit = true;
      });
      form?.addEventListener("submit", event => {
        event.preventDefault();
        const keyboardFocus = keyboardSubmit;
        keyboardSubmit = false;
        doGuess(keyboardFocus);
      });

      const restartBtn = container.querySelector("#btn-highlow-restart");
      if (restartBtn) {
        restartBtn.addEventListener("keydown", preventRepeat);
        restartBtn.addEventListener("click", () => {
          Sound.playClick();
          resetGame();
          update();
          container.querySelector("#input-highlow-guess")?.focus();
        });
      }
    }

    function doGuess(keyboardFocus = false) {
      const inp = container.querySelector("#input-highlow-guess");
      const val = inp.valueAsNumber;
      if (!Number.isInteger(val) || val < state.min || val > state.max) return;
      state.attempts++;

      if (val === state.target) {
        state.isWon = true;
        Sound.playFanfare();
        if (typeof Confetti !== "undefined") Confetti.burst(50);
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("high-and-low-guess");
        }
        state.history.push({ guess: val, result: "BINGO" });
      } else if (val > state.target) {
        Sound.playTick(500);
        state.max = Math.min(state.max, val - 1);
        state.history.push({ guess: val, result: "HIGH" });
      } else {
        Sound.playTick(900);
        state.min = Math.max(state.min, val + 1);
        state.history.push({ guess: val, result: "LOW" });
      }
      update();
      if (!state.isWon) {
        container.querySelector("#input-highlow-guess")?.focus();
      } else if (keyboardFocus) {
        focusKeyboard("#btn-highlow-restart");
      }
    }

    update();
  },

  // ===================================================
  // 24. マジカルバナナ (連想リズムマシン)
  // ===================================================
  renderMagicalBanana(container, game) {
    return this.renderRhythmBox(container, Object.assign({}, game, { subTab: "magical-banana" }));
  },

  // ===================================================
  // 25. 20の扉 (20 Questions ログボード)
  // ===================================================
  renderTwentyQuestions(container, game) {
    const topicList = (game && game.presets && game.presets.length > 0) ? game.presets : [];
    let state = {
      remaining: 20,
      logs: [],
      questionDraft: "",
      secretTopic: null,
      showSecret: false,
      outcome: null // null | "solved" | "giveup"
    };

    function update(keyboardFocusSelector = "") {
      const usedCount = 20 - state.remaining;
      const awaitingGuess = state.remaining === 0 && !state.outcome;
      const secretText = state.secretTopic ? extractTopicText(state.secretTopic) : "";
      const finishCard = state.outcome && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "fixed:twenty-solved", subtitle: secretText ? null : "fixed", metrics: "fixed", metricValues: { "YESの数": "count-times" } },
            tone: state.outcome === "solved" ? "win" : "neutral",
            eyebrow: state.outcome === "solved" ? "正解クリア" : "ラウンド終了",
            title: state.outcome === "solved"
              ? `${usedCount}問で正解に到達しました`
              : (state.remaining === 0 ? "20回の質問を使い切りました" : "答えを公開して終了"),
            subtitle: secretText ? `秘密のお題：「${secretText}」` : "次の問題に切り替えられます",
            metrics: [
              { label: "使った質問", value: `${usedCount} / 20` },
              { label: "YESの数", value: `${state.logs.filter(l => l.type === "YES").length}回` }
            ],
            actionsHtml: `<button class="btn btn-primary btn-block" id="btn-twenty-next-round" data-furigana-ui="次の局を始める">次の局を始める</button>`
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          <div class="remaining-badge-box my-3">
            <span class="badge badge-info" id="twenty-count-label" data-furigana-ui="残り質問可能数">残り質問可能数</span>
            <div id="twenty-count-number" class="remaining-count ${state.remaining <= 5 ? 'text-danger' : 'text-primary'} font-black font-mono">
              ${state.remaining} / 20
            </div>
          </div>

          ${topicList.length > 0 ? `
            <div class="secret-topic-drawer my-3 p-3 bg-light border rounded">
              <div class="flex gap-2 justify-center flex-wrap">
                <button class="btn btn-sm btn-outline" id="btn-draw-secret" data-furigana-choices="別のお題で新しい局を始める|出題者用：お題を引く">${state.secretTopic || state.logs.length ? "別のお題で新しい局を始める" : "出題者用：お題を引く"}</button>
                ${state.secretTopic ? `
                  <button class="btn btn-sm btn-secondary" id="btn-toggle-secret" data-furigana-choices="お題を隠す|お題を見る" ${awaitingGuess ? "disabled" : ""}>
                    ${state.showSecret ? 'お題を隠す' : 'お題を見る'}
                  </button>
                ` : ''}
              </div>
              ${state.secretTopic && state.showSecret ? `
                <div class="secret-topic-display mt-2 font-bold text-primary animate-fade-in">
                  【秘密のお題】 ${escapeHTML(secretText)}
                </div>
              ` : ''}
            </div>
          ` : ''}

          ${finishCard}

          ${awaitingGuess ? '<p class="topic-box my-2" role="status" data-furigana-ui="質問はここまで。最後に1回、答えを言おう。出題者が正解かどうかを判定します。">質問はここまで。最後に1回、答えを言おう。出題者が正解かどうかを判定します。</p>' : ""}
          ${!state.outcome ? `<div class="setting-group text-left">
            <label for="input-twenty-question" data-furigana-ui="質問メモ（任意）">質問メモ（任意）</label>
            <input type="text" id="input-twenty-question" ${awaitingGuess ? "disabled" : ""} maxlength="120" value="${escapeHTML(state.questionDraft)}">
          </div>` : ""}
          <div class="flex gap-2 justify-center my-3">
            <button class="btn btn-success flex-1" id="btn-log-yes" aria-label="はい (YES)" ${state.remaining === 0 || state.outcome ? "disabled" : ""}>はい</button>
            <button class="btn btn-danger flex-1" id="btn-log-no" aria-label="いいえ (NO)" ${state.remaining === 0 || state.outcome ? "disabled" : ""}>いいえ</button>
            <button class="btn btn-outline flex-1" id="btn-log-irrelevant" ${state.remaining === 0 || state.outcome ? "disabled" : ""} data-furigana-ui="関係ない">関係ない</button>
          </div>

          ${!state.outcome ? `
            <div class="flex gap-2 my-2" id="twenty-verdict" role="group" tabindex="-1" aria-labelledby="twenty-count-label twenty-count-number">
              <button class="btn btn-primary btn-sm flex-1" id="btn-twenty-solved" data-furigana-ui="正解した！">正解した！</button>
              <button class="btn btn-outline btn-sm flex-1" id="btn-twenty-giveup" data-furigana-ui="答えを見て終了">答えを見て終了</button>
            </div>
          ` : ''}

          <div class="history-list mt-4">
            <h4 class="text-sm font-bold text-muted" data-furigana-ui="回答履歴:">回答履歴:</h4>
            ${state.logs.map((l, i) => `
              <div class="log-item">
                Q${i + 1}: ${l.question ? escapeHTML(l.question) + " — " : ""}${l.type === 'YES' ? '<span class="text-success font-bold">YES</span>' : l.type === 'NO' ? '<span class="text-danger font-bold">NO</span>' : '<span class="text-muted" data-furigana-ui="関係なし">関係なし</span>'}
              </div>
            `).reverse().join('')}
          </div>

          <button class="btn btn-outline btn-block mt-3" id="btn-reset-twenty">リセット</button>
        </div>
      `;

      const resetBoard = (drawNew, focusSelector = "") => {
        state.remaining = 20;
        state.logs = [];
        state.questionDraft = "";
        state.outcome = null;
        state.showSecret = false;
        if (drawNew && topicList.length > 0) {
          state.secretTopic = drawShuffledTopic(game.id || "twenty-questions", topicList);
        } else if (!drawNew) {
          state.secretTopic = null;
        }
        update(focusSelector);
      };

      if (container.querySelector("#btn-draw-secret")) {
        container.querySelector("#btn-draw-secret").addEventListener("click", async (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
          Sound.playSelect();
          if (state.logs.length && !state.outcome) {
            const ok = typeof GameResult !== "undefined" && typeof GameResult.confirmAction === "function"
              ? await GameResult.confirmAction({
                  title: "新しいお題に切り替えますか？",
                  furigana: { title: true, message: true, confirm: true, cancel: true },
                  message: "現在の回答履歴をリセットして、新しいお題を引きます。",
                  confirmLabel: "切り替える",
                  cancelLabel: "続ける"
                })
              : true;
            if (!ok) return;
          }
          resetBoard(true, keyboardFocus ? "#btn-toggle-secret" : "");
        });
      }

      if (container.querySelector("#btn-toggle-secret")) {
        container.querySelector("#btn-toggle-secret").addEventListener("click", (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
          if (state.remaining === 0 && !state.outcome) return;
          Sound.playClick();
          state.showSecret = !state.showSecret;
          update(keyboardFocus ? "#btn-toggle-secret" : "");
        });
      }

      container.querySelector("#input-twenty-question")?.addEventListener("input", event => {
        state.questionDraft = event.target.value;
      });
      container.querySelector("#btn-log-yes").addEventListener("click", event => addLog("YES", event));
      container.querySelector("#btn-log-no").addEventListener("click", event => addLog("NO", event));
      container.querySelector("#btn-log-irrelevant").addEventListener("click", event => addLog("IRRELEVANT", event));

      container.querySelector("#btn-twenty-solved")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        if (state.outcome) return;
        state.outcome = "solved";
        if (state.secretTopic) state.showSecret = true;
        Sound.playFanfare();
        if (typeof Confetti !== "undefined") Confetti.burst(48);
        window.StampRally?.markPlayed("twenty-questions");
        update(keyboardFocus ? "#btn-twenty-next-round" : "");
      });

      container.querySelector("#btn-twenty-giveup")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        if (state.outcome) return;
        state.outcome = "giveup";
        if (state.secretTopic) state.showSecret = true;
        Sound.playClick();
        window.StampRally?.markPlayed("twenty-questions");
        update(keyboardFocus ? "#btn-twenty-next-round" : "");
      });

      container.querySelector("#btn-twenty-next-round")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playSelect();
        resetBoard(Boolean(state.secretTopic), keyboardFocus ? "#input-twenty-question" : "");
      });

      container.querySelector("#btn-reset-twenty").addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playClick();
        resetBoard(false, keyboardFocus ? "#input-twenty-question" : "");
      });
      container.querySelectorAll("#btn-draw-secret, #btn-toggle-secret, #btn-log-yes, #btn-log-no, #btn-log-irrelevant, #btn-twenty-solved, #btn-twenty-giveup, #btn-twenty-next-round, #btn-reset-twenty").forEach(btn => {
        btn.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
      if (keyboardFocusSelector) {
        const next = container.querySelector(keyboardFocusSelector);
        if (next) {
          next.focus({ preventScroll: true });
          const rect = next.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
      }
    }

    function addLog(type, event) {
      const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
      const focusSelector = "#"+event.currentTarget.id;
      if (state.remaining <= 0 || state.outcome) return;
      state.remaining--;
      state.logs.push({ type, question: state.questionDraft.trim().slice(0, 120) });
      state.questionDraft = "";
      if (typeof window !== "undefined" && window.StampRally) {
        window.StampRally.markPlayed("twenty-questions");
      }
      // Only questions are exhausted. The host still judges the final spoken guess.
      if (state.remaining === 0) state.showSecret = false;
      if (type === "YES") {
        Sound.playCorrect();
      } else if (type === "NO") {
        Sound.playWrong();
      } else {
        Sound.playClick();
      }
      update(keyboardFocus && state.remaining > 0 ? focusSelector : "");
      // A repeated Enter must not reveal the answer by activating a verdict button.
      if (state.remaining === 0) container.querySelector("#twenty-verdict")?.focus();
    }

    update();
  },

  // ===================================================
  // 26. 良いニュースと悪いニュース
  // ===================================================
  renderGoodBadNews(container, game) {
    const sitList = (game && game.presets && game.presets.length > 0) ? game.presets : [
      "無人島に漂着した", "宝くじで1億円が当たった", "異世界に転生した",
      "ゾンビが街に溢れ出した", "明日から会社の社長になった", "宇宙人に遭遇した",
      "朝起きたら透明人間になっていた", "タイムマシンが完成した", "動物と会話ができるようになった"
    ];
    let state = {
      situations: sitList,
      current: extractTopicText(drawShuffledTopic(game.id || "good-bad-news", sitList)) || "無人島に漂着した",
      turnType: "good",
      storyCount: 1,
      finished: false,
      timerSec: 30,
      timerRunning: false,
      timerInterval: null
    };

    function startTimer() {
      if (state.timerInterval) {
        safeClearInterval(state.timerInterval);
        state.timerInterval = null;
      }
      state.timerSec = 30;
      state.timerRunning = true;
      updateTimerDisplay();

      const deadline = performance.now() + state.timerSec * 1000;
      state.timerInterval = safeSetInterval(() => {
        state.timerSec = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
        if (state.timerSec <= 5 && state.timerSec > 0) {
          Sound.playTick(900);
        } else if (state.timerSec <= 0) {
          safeClearInterval(state.timerInterval);
          state.timerInterval = null;
          state.timerRunning = false;
          if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
          else Sound.playWrong();
          Toast.warning("30秒経過。そろそろニュースを繋げましょう", { furigana: "fixed" });
        }
        updateTimerDisplay();
      }, 1000);
    }

    function stopTimer() {
      if (state.timerInterval) {
        safeClearInterval(state.timerInterval);
        state.timerInterval = null;
      }
      state.timerRunning = false;
      state.timerSec = 30;
      updateTimerDisplay();
    }

    function updateTimerDisplay() {
      const el = container.querySelector("#goodbad-timer");
      if (el) {
        el.textContent = `${state.timerSec}秒`;
        el.className = "font-mono font-bold text-sm " + (state.timerSec <= 5 ? "text-danger animate-pulse" : "text-sub");
      }
    }

    function render(keyboardFocusSelector = "") {
      const isGood = state.turnType === "good";
      const finishedCard = state.finished && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "story-title", metrics: "fixed", metricValues: { "繋いだターン": "story-count" } },
            tone: "win",
            eyebrow: "お話完成",
            title: `第${state.storyCount}話で物語が完結しました`,
            subtitle: `導入：「${state.current}」`,
            metrics: [
              { label: "繋いだターン", value: `${state.storyCount}話` }
            ],
            actionsHtml: `<button class="btn btn-primary btn-block" id="btn-goodbad-new" data-furigana-ui="新しい導入で始める">新しい導入で始める</button>`
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          <div class="flex justify-between items-center mb-1">
            <h3 class="tool-title" style="margin:0;" data-furigana-ui="良いニュースと悪いニュース">良いニュースと悪いニュース</h3>
          </div>

          <div class="topic-box my-3">
            <div class="story-label">
              <span class="badge badge-info text-xs" data-furigana-pattern="story-number">第${state.storyCount}話</span>
              <span class="topic-tag" data-furigana-ui="お話のはじまり">お話のはじまり</span>
            </div>
            <div class="topic-text font-bold">${escapeHTML(state.current)}</div>
            <button class="btn btn-sm btn-outline mt-2" id="btn-next-situation" data-furigana-ui="お題を変える">お題を変える</button>
          </div>

          ${state.finished ? finishedCard : `
            <div class="story-prompt p-3 my-3 rounded" style="background: ${isGood ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)'}; border: 2px solid ${isGood ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'};">
              <div class="text-xs font-bold ${isGood ? 'text-success' : 'text-danger'} mb-1" data-furigana-choices="良いことを話す番|悪いことを話す番">
                ${isGood ? '良いことを話す番' : '悪いことを話す番'}
              </div>
              <div class="font-black text-xl ${isGood ? 'text-success' : 'text-danger'} animate-scale" data-furigana-choices="「良いニュースは、〇〇です！」|「しかし悪いニュースは、〇〇です！」">
                ${isGood ? '「良いニュースは、〇〇です！」' : '「しかし悪いニュースは、〇〇です！」'}
              </div>
              <div class="mt-2 flex justify-between items-center px-2">
                <span class="text-xs text-muted" data-furigana-ui="考える時間">考える時間</span>
                <span id="goodbad-timer" data-furigana-pattern="seconds" class="font-mono font-bold text-sm text-sub">${state.timerSec}秒</span>
              </div>
            </div>

            <div class="flex flex-col gap-2 mt-3">
              <button class="btn btn-primary btn-block btn-lg py-3 font-bold" id="btn-next-turn" data-furigana-choices="語り終わった・交代（悪いニュースへ）|語り終わった・交代（良いニュースへ）">
                語り終わった・交代（${isGood ? '悪いニュースへ' : '良いニュースへ'}）
              </button>
              <div class="flex gap-2">
                <button class="btn btn-outline flex-1 btn-sm" id="btn-start-timer" data-furigana-ui="30秒タイマー">30秒タイマー</button>
                <button class="btn btn-success flex-1 btn-sm" id="btn-story-finish" data-furigana-ui="物語を締めくくる">物語を締めくくる</button>
              </div>
            </div>
          `}
        </div>
      `;

      const resetStory = (event) => {
        const keyboardFocus = event?.detail === 0 && document.activeElement === event.currentTarget;
        const focusSelector = event?.currentTarget?.id === "btn-goodbad-new" ? "#btn-next-turn" : "#btn-next-situation";
        Sound.playClick();
        state.current = extractTopicText(drawShuffledTopic(game.id || "good-bad-news", state.situations)) || "無人島に漂着した";
        state.turnType = "good";
        state.storyCount = 1;
        state.finished = false;
        stopTimer();
        render(keyboardFocus ? focusSelector : "");
      };

      container.querySelector("#btn-next-situation").addEventListener("click", resetStory);
      container.querySelector("#btn-goodbad-new")?.addEventListener("click", resetStory);

      container.querySelector("#btn-next-turn")?.addEventListener("click", (event) => {
        const keyboardFocus = event?.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playSelect();
        state.turnType = state.turnType === "good" ? "bad" : "good";
        state.storyCount++;
        startTimer();
        render(keyboardFocus ? "#btn-next-turn" : "");
      });

      container.querySelector("#btn-start-timer")?.addEventListener("click", () => {
        Sound.playClick();
        startTimer();
      });

      container.querySelector("#btn-story-finish")?.addEventListener("click", (event) => {
        const keyboardFocus = event?.detail === 0 && document.activeElement === event.currentTarget;
        stopTimer();
        state.finished = true;
        Sound.playFanfare();
        if (typeof Confetti !== "undefined") Confetti.burst(42);
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("good-and-bad-news");
        }
        render(keyboardFocus ? "#btn-goodbad-new" : "");
      });
      ["#btn-next-situation", "#btn-next-turn", "#btn-start-timer", "#btn-story-finish", "#btn-goodbad-new"].forEach(selector => {
        container.querySelector(selector)?.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
      if (keyboardFocusSelector) {
        const next = container.querySelector(keyboardFocusSelector);
        if (next) {
          next.focus({ preventScroll: true });
          const rect = next.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
      }
    }

    render();

    return () => {
      stopTimer();
    };
  },

  // ===================================================
  // 27. 30言ったら負け (21カウント対戦ボード)
  // ===================================================
  renderCount30(container, game) {
    let state = {
      current: 0,
      target: 30,
      turns: 0,
      finished: false
    };

    function update(keyboardFocusSelector = "") {
      const finishCard = state.finished && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "count-reached", subtitle: "count-lost", metrics: "fixed" },
            tone: "danger",
            eyebrow: "ゲーム終了",
            title: `${state.target} に到達しました`,
            subtitle: `${state.target} を言ったプレイヤーの負けです`,
            metrics: [
              { label: "最終カウント", value: `${state.current} / ${state.target}` },
              { label: "経過ターン", value: `${state.turns}ターン` }
            ],
            actionsHtml: `
              <button class="btn btn-primary flex-1" id="btn-count30-retry" data-furigana-ui="もう一度遊ぶ">もう一度遊ぶ</button>
              <button class="btn btn-outline flex-1" id="btn-count30-batsu">ソフトミッション</button>
            `
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          <h3 class="tool-title" data-furigana-ui="30言ったら負け（21ゲーム）">30言ったら負け（21ゲーム）</h3>

          <div class="btn-toggle-group my-3">
            <button class="btn-toggle ${state.target === 21 ? 'active' : ''}" data-target="21">21ゲーム</button>
            <button class="btn-toggle ${state.target === 30 ? 'active' : ''}" data-target="30">30ゲーム</button>
          </div>

          <div class="count-display-box my-4">
            <span class="badge badge-warning" data-furigana-ui="現在のカウント">現在のカウント</span>
            <div class="current-number font-black font-mono ${state.current >= state.target - 3 ? 'text-danger' : 'text-primary'}">
              ${state.current} / ${state.target}
            </div>
            <small class="text-muted" data-furigana-pattern="count-warning">${state.target} を言わされたプレイヤーが敗北です</small>
          </div>

          ${state.finished ? finishCard : `
            <div class="flex gap-2 justify-center my-3">
              ${[1, 2, 3].map(add => `<button class="btn btn-primary btn-lg flex-1 font-mono" data-add="${add}" aria-label="${add}進める" ${state.current + add > state.target ? "disabled" : ""}>+${add}</button>`).join("")}
            </div>
            <button class="btn btn-outline btn-block mt-3" id="btn-reset-count30" data-furigana-ui="ゲームやり直し">ゲームやり直し</button>
          `}
        </div>
      `;

      const resetCount = (newTarget = state.target, focusSelector = "") => {
        state.target = newTarget;
        state.current = 0;
        state.turns = 0;
        state.finished = false;
        update(focusSelector);
      };

      container.querySelectorAll("[data-target]").forEach(btn => {
        btn.addEventListener("click", (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === btn;
          const nextTarget = parseInt(btn.dataset.target, 10);
          if (!state.finished && state.current > 0 && nextTarget === state.target) return;
          Sound.playClick();
          resetCount(nextTarget, keyboardFocus ? `[data-target="${nextTarget}"]` : "");
        });
      });

      container.querySelectorAll("[data-add]").forEach(btn => {
        btn.addEventListener("click", (event) => {
          const keyboardFocus = event.detail === 0 && document.activeElement === btn;
          if (state.finished) return;
          const add = parseInt(btn.dataset.add, 10);
          if (state.current + add > state.target) return;
          state.current += add;
          state.turns++;
          if (state.current >= state.target) {
            state.finished = true;
            Sound.playWrong();
            Sound.hapticMedium();
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("counting-game-30");
            }
          } else {
            Sound.playClick();
            Sound.hapticLight?.();
          }
          const focusSelector = state.finished ? "#btn-count30-retry" : `[data-add="${Math.min(add, state.target - state.current)}"]`;
          update(keyboardFocus ? focusSelector : "");
        });
      });

      container.querySelector("#btn-reset-count30")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playClick();
        resetCount(state.target, keyboardFocus ? '[data-add="1"]' : "");
      });
      container.querySelector("#btn-count30-retry")?.addEventListener("click", (event) => {
        const keyboardFocus = event.detail === 0 && document.activeElement === event.currentTarget;
        Sound.playSelect();
        resetCount(state.target, keyboardFocus ? '[data-add="1"]' : "");
      });
      container.querySelector("#btn-count30-batsu")?.addEventListener("click", () => {
        Sound.playSelect();
        if (typeof window.openBatsuModal === "function") window.openBatsuModal();
      });
      container.querySelectorAll("[data-add], [data-target], #btn-reset-count30, #btn-count30-retry").forEach(btn => {
        btn.addEventListener("keydown", event => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        });
      });
      if (keyboardFocusSelector) {
        const next = container.querySelector(keyboardFocusSelector);
        if (next) {
          next.focus({ preventScroll: true });
          const rect = next.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > window.innerHeight) {
            next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
          }
        }
      }
    }

    update();
  },

  // ===================================================
  // 28. 縛りしりとり (縛りルーレット＆履歴メモ)
  // ===================================================
  renderWordChain(container, game) {
    const ruleList = (game && game.presets && game.presets.length > 0) ? game.presets : [
      "3文字固定", "4文字固定", "5文字以上", "食べ物限定", "生き物限定", "カタカナ語限定",
      "最後の2文字を繋ぐ", "濁音・半濁音スタート", "地名・国名限定", "有名人・キャラクター限定"
    ];
    let state = {
      rules: ruleList,
      currentRule: extractTopicText(drawShuffledTopic(game.id || "word-chain", ruleList)) || "3文字固定",
      timerSec: 5,
      timerMax: 5,
      words: [],
      foulMessage: "",
      timerRunning: false,
      timerInterval: null,
      timerDeadline: 0,
      resultRevision: 0
    };

    function expireIfDue() {
      if (!state.timerRunning || Date.now() < state.timerDeadline) return false;
      state.timerSec = 0;
      safeClearInterval(state.timerInterval);
      state.timerInterval = null;
      state.timerRunning = false;
      state.resultRevision++;
      if (typeof Sound.playTimeUp === "function") Sound.playTimeUp();
      else Sound.playWrong();
      Sound.hapticMedium();
      if (typeof window !== "undefined" && window.StampRally) {
        window.StampRally.markPlayed("word-chain-limit");
      }
      state.foulMessage = `制限時間（${state.timerMax}秒）オーバーでアウト`;
      render();
      return true;
    }

    function startTimer() {
      if (expireIfDue()) return;
      if (state.timerInterval) {
        safeClearInterval(state.timerInterval);
        state.timerInterval = null;
      }
      state.foulMessage = "";
      container.querySelector("#word-chain-result")?.remove();
      state.timerSec = state.timerMax;
      state.timerRunning = true;
      Sound.playTick(1000);
      updateTimerDisplay();

      state.timerDeadline = Date.now() + state.timerMax * 1000;
      state.timerInterval = safeSetInterval(() => {
        if (expireIfDue()) return;
        state.timerSec = Math.max(0, Math.ceil((state.timerDeadline - Date.now()) / 1000));
        Sound.playTick(800 + (state.timerMax - state.timerSec) * 50);
        updateTimerDisplay();
      }, 1000);
    }

    function stopTimer() {
      if (state.timerInterval) {
        safeClearInterval(state.timerInterval);
        state.timerInterval = null;
      }
      state.timerRunning = false;
      state.timerSec = state.timerMax;
      updateTimerDisplay();
    }

    function updateTimerDisplay() {
      const el = container.querySelector("#word-chain-timer");
      const btn = container.querySelector("#btn-timer-toggle");
      const stopBtn = container.querySelector("#btn-timer-stop");
      if (el) {
        el.textContent = `${state.timerSec}秒`;
        el.className = "font-black font-mono text-4xl my-2 " + (state.timerSec <= 2 ? "text-danger animate-pulse" : "text-primary");
      }
      if (btn) {
        btn.textContent = state.timerRunning ? "次の人へ（タイマーリセット）" : "タイマースタート";
        btn.className = state.timerRunning ? "btn btn-warning btn-block btn-lg font-black py-4 pulse-scale" : "btn btn-primary btn-block btn-lg font-black py-4";
      }
      if (stopBtn) {
        stopBtn.classList.toggle("hidden", !state.timerRunning);
      }
    }

    const linkLength = () => state.currentRule.startsWith("最後の2文字を繋ぐ") ? 2 : 1;

    function render() {
      const logOpen = container.querySelector("#chain-word-details")?.open;
      const lastNextKana = state.words.length > 0 && typeof GameResult !== "undefined" && typeof GameResult.validateWordChainEntry === "function"
        ? GameResult.validateWordChainEntry(state.words[state.words.length - 1], [], toHiragana, linkLength()).nextKana
        : "";
      const foulCard = state.foulMessage && typeof GameResult !== "undefined"
        ? GameResult.renderResultCard({
            furigana: { eyebrow: "fixed", title: "fixed", subtitle: state.foulMessage === "言葉が出ない・重複でアウトになりました" ? "fixed" : /^制限時間（\d{1,6}秒）オーバーでアウト$/u.test(state.foulMessage) ? "word-chain-timeout" : null, metrics: "fixed", metricValues: { "記録した言葉": "count-words" } },
            id: "word-chain-result",
            tone: "danger",
            compact: true,
            eyebrow: "ラウンド終了",
            title: "アウト判定",
            subtitle: state.foulMessage,
            metrics: [
              { label: "縛りルール", value: state.currentRule },
              { label: "記録した言葉", value: `${state.words.length}語` }
            ],
            actionsHtml: `
              <button class="btn btn-primary btn-sm flex-1" id="btn-chain-next-round" data-furigana-ui="次のラウンドへ">次のラウンドへ</button>
              <button class="btn btn-outline btn-sm flex-1" id="btn-chain-foul-batsu">ソフトミッション</button>
            `
          })
        : "";

      container.innerHTML = `
        <div class="tool-card text-center">
          <h3 class="tool-title" data-furigana-ui="縛りしりとり（スピードタイマー）">縛りしりとり（スピードタイマー）</h3>

          <div class="topic-box my-3">
            <span class="topic-tag" data-furigana-ui="発動中の縛りルール">発動中の縛りルール</span>
            <div class="topic-text font-black text-xl text-danger my-1">${escapeHTML(state.currentRule)}</div>
            <button class="btn btn-sm btn-outline mt-1" id="btn-next-rule" data-furigana-ui="ルールを変える">ルールを変える</button>
          </div>

          <div class="setting-group my-2">
            <label class="setting-label text-xs" data-furigana-ui="制限時間">制限時間</label>
            <div class="btn-toggle-group">
              <button class="btn-toggle ${state.timerMax === 3 ? 'active' : ''}" data-timer-sec="3" data-furigana-ui="3秒">3秒</button>
              <button class="btn-toggle ${state.timerMax === 5 ? 'active' : ''}" data-timer-sec="5" data-furigana-ui="5秒">5秒</button>
              <button class="btn-toggle ${state.timerMax === 10 ? 'active' : ''}" data-timer-sec="10" data-furigana-ui="10秒">10秒</button>
            </div>
          </div>

          ${foulCard}

          <div class="p-4 my-3 border rounded text-center two-choice-panel">
            <div id="word-chain-timer" data-furigana-pattern="seconds" class="font-black font-mono text-4xl text-primary my-2">${state.timerSec}秒</div>
            <button class="btn ${state.timerRunning ? 'btn-warning pulse-scale' : 'btn-primary'} btn-block btn-lg font-black py-4 mt-2" id="btn-timer-toggle" data-furigana-choices="次の人へ（タイマーリセット）">
              ${state.timerRunning ? '次の人へ（タイマーリセット）' : 'タイマースタート'}
            </button>
            <button class="btn btn-outline btn-sm btn-block mt-2 ${state.timerRunning ? '' : 'hidden'}" id="btn-timer-stop" data-furigana-choices="タイマーを止める">
              タイマーを止める
            </button>
          </div>

          <details class="tool-optional-settings" id="chain-word-details" ${logOpen ? "open" : ""}>
            <summary data-furigana-ui="使った言葉を記録（重複・しりとりチェック）">使った言葉を記録（重複・しりとりチェック）</summary>
            <form id="chain-word-form">
              <label for="chain-word"><span data-furigana-ui="今の言葉">今の言葉</span>${lastNextKana ? `（次は「${escapeHTML(lastNextKana)}」から）` : ""}</label>
              <input id="chain-word" maxlength="100" required placeholder="ひらがな・カタカナで入力">
              <button class="btn btn-sm btn-outline" data-furigana-ui="記録">記録</button>
            </form>
            <p id="chain-word-list" aria-live="polite">${escapeHTML(state.words.join(" → "))}</p>
            <button class="btn btn-sm btn-outline" id="chain-undo" ${state.words.length ? "" : "disabled"} data-furigana-ui="直前の言葉を取り消す">直前の言葉を取り消す</button>
            <button class="btn btn-sm btn-outline" id="chain-clear" data-furigana-ui="履歴を消す">履歴を消す</button>
          </details>
          <div class="flex gap-2 mt-3">
            <button class="btn btn-danger flex-1 font-bold" id="btn-chain-foul" data-furigana-ui="アウト判定">アウト判定</button>
            <button class="btn btn-secondary flex-1 font-bold" id="btn-chain-batsu">ソフトミッション</button>
          </div>
        </div>
      `;

      container.querySelector("#btn-next-rule").addEventListener("click", () => {
        if (expireIfDue()) return;
        const resultRevision = state.resultRevision;
        Sound.playDrumRoll(0.6);
        safeSetTimeout(() => {
          if (expireIfDue() || state.resultRevision !== resultRevision) return;
          Sound.playJajan();
          state.currentRule = extractTopicText(drawShuffledTopic(game.id || "word-chain", state.rules)) || "3文字固定";
          state.foulMessage = "";
          render();
        }, 600);
      });

      const timerPresets = container.querySelectorAll("[data-timer-sec]");
      timerPresets.forEach(btn => {
        btn.addEventListener("click", () => {
          if (expireIfDue()) return;
          Sound.playClick();
          state.timerMax = parseInt(btn.dataset.timerSec, 10);
          state.timerSec = state.timerMax;
          if (state.timerRunning) startTimer();
          else updateTimerDisplay();
          // 制限時間の変更だけでは、入力中の言葉や記録欄を作り直さない。
          timerPresets.forEach(preset => preset.classList.toggle("active", preset === btn));
          container.querySelector("#btn-timer-toggle")?.classList.add("mt-2");
        });
      });

      container.querySelector("#btn-timer-toggle").addEventListener("click", () => {
        startTimer();
      });

      container.querySelector("#btn-timer-stop").addEventListener("click", () => {
        if (expireIfDue()) return;
        Sound.playClick();
        stopTimer();
      });

      const history = container.querySelector("#chain-word-list");
      container.querySelector("#chain-word-form").addEventListener("submit", event => {
        event.preventDefault();
        if (expireIfDue()) return;
        const field = container.querySelector("#chain-word");
        const word = field.value.trim();
        if (!word) return;
        const check = typeof GameResult !== "undefined" && typeof GameResult.validateWordChainEntry === "function"
          ? GameResult.validateWordChainEntry(word, state.words, toHiragana, linkLength())
          : { ok: !state.words.some(used => toHiragana(used) === toHiragana(word)), reason: "duplicate", message: "もう使った言葉です" };
        if (!check.ok) {
          Sound.playWrong();
          const fixedWarning = (check.reason === "duplicate" || check.reason === "ends_with_n") &&
            ["もう使った言葉です（重複アウト）", "「ん」で終わる言葉です（アウト）", "もう使った言葉です"].includes(check.message);
          Toast.warning(check.message, fixedWarning ? { furigana: "fixed" } : undefined);
          if (check.reason === "ends_with_n" || check.reason === "duplicate") {
            stopTimer();
            state.resultRevision++;
            state.foulMessage = `「${word}」：${check.message}`;
            render();
          }
          return;
        }
        Sound.playClick();
        state.words.push(word);
        history.textContent = state.words.join(" → ");
        field.value = "";
        render();
        container.querySelector("#chain-word")?.focus();
      });
      container.querySelector("#chain-undo").addEventListener("click", () => {
        if (!state.words.length) return;
        state.words.pop();
        Sound.playClick();
        render();
        container.querySelector("#chain-word").focus();
      });
      container.querySelector("#chain-clear").addEventListener("click", () => {
        Sound.playClick();
        state.words = [];
        history.textContent = "";
        render();
      });
      container.querySelector("#btn-chain-foul").addEventListener("click", () => {
        if (expireIfDue()) return;
        stopTimer();
        state.resultRevision++;
        Sound.playWrong();
        Sound.hapticMedium();
        if (typeof window !== "undefined" && window.StampRally) {
          window.StampRally.markPlayed("word-chain-limit");
        }
        state.foulMessage = "言葉が出ない・重複でアウトになりました";
        render();
      });

      container.querySelector("#btn-chain-next-round")?.addEventListener("click", () => {
        Sound.playSelect();
        state.foulMessage = "";
        state.timerSec = state.timerMax;
        render();
      });

      const openBatsu = () => {
        Sound.playSelect();
        if (typeof window.openBatsuModal === "function") window.openBatsuModal();
      };
      container.querySelector("#btn-chain-foul-batsu")?.addEventListener("click", openBatsu);
      container.querySelector("#btn-chain-batsu").addEventListener("click", openBatsu);
    }

    render();
    return () => {
      stopTimer();
    };
  },

  // ===================================================
  // 29. 嘘つき自己紹介 (2真1偽 投票ボード)
  // ===================================================
  renderTwoTruths(container, game) {
    const promptList = (game && game.presets && game.presets.length > 0) ? game.presets : [];
    let state = {
      ep1: "",
      ep2: "",
      ep3: "",
      shuffled: [],
      suggestedPrompt: null
    };

    const keyboardActivated = event => event?.detail === 0 && document.activeElement === event.currentTarget;
    const preventRepeat = event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
    const focusKeyboard = selector => {
      const next = selector && container.querySelector(selector);
      if (!next) return;
      next.focus({ preventScroll: true });
      const rect = next.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    };

    function update(keyboardFocusSelector = "") {
      container.innerHTML = `
        <div class="tool-card">
          <p class="text-sm text-muted text-center mb-3" data-furigana-ui="本当の出来事2つと、嘘の出来事1つを入力してシャッフルします。">本当の出来事2つと、嘘の出来事1つを入力してシャッフルします。</p>

          ${promptList.length > 0 ? `
            <div class="mb-3 text-center">
              <button class="btn btn-sm btn-outline" id="btn-suggest-prompt" data-furigana-ui="ネタのヒントを引く">ネタのヒントを引く</button>
              ${state.suggestedPrompt ? `
                <div class="mt-2 text-xs font-bold text-primary animate-fade-in p-2 bg-light rounded border">
                  テーマ例: ${escapeHTML(extractTopicText(state.suggestedPrompt))}
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="setting-group">
            <input type="text" class="input-player-name mb-2" required id="input-ep1" placeholder="本当のエピソード 1" value="${escapeHTML(state.ep1)}">
            <input type="text" class="input-player-name mb-2" required id="input-ep2" placeholder="本当のエピソード 2" value="${escapeHTML(state.ep2)}">
            <input type="text" class="input-player-name mb-2" required id="input-ep3" placeholder="嘘のエピソード（1つ）" value="${escapeHTML(state.ep3)}">
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="btn-shuffle-truths" data-furigana-choices="シャッフルしてお披露目">
            シャッフルしてお披露目
          </button>
        </div>
      `;

      if (container.querySelector("#btn-suggest-prompt")) {
        container.querySelector("#btn-suggest-prompt").addEventListener("click", (event) => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playSelect();
          state.ep1 = container.querySelector("#input-ep1").value;
          state.ep2 = container.querySelector("#input-ep2").value;
          state.ep3 = container.querySelector("#input-ep3").value;
          state.suggestedPrompt = drawShuffledTopic(game.id || "two-truths", promptList);
          update(keyboardFocus ? "#btn-suggest-prompt" : "");
        });
      }

      container.querySelector("#btn-shuffle-truths").addEventListener("click", (event) => {
        const keyboardFocus = keyboardActivated(event);
        state.ep1 = container.querySelector("#input-ep1").value.trim();
        state.ep2 = container.querySelector("#input-ep2").value.trim();
        state.ep3 = container.querySelector("#input-ep3").value.trim();

        const missing = [state.ep1, state.ep2, state.ep3].findIndex(value => !value);
        if (missing >= 0) {
          const field = container.querySelector(`#input-ep${missing + 1}`);
          field.focus();
          Toast.warning("本当の話を2つ、嘘の話を1つ入力してください", { furigana: "fixed" });
          return;
        }
        const arr = [
          { text: state.ep1, isLie: false, votes: 0, opened: false },
          { text: state.ep2, isLie: false, votes: 0, opened: false },
          { text: state.ep3, isLie: true, votes: 0, opened: false }
        ];
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }

        Sound.playSelect();
        showRevealed(arr, keyboardFocus ? '.btn-vote-plus[data-idx="0"]' : "");
      });
      ["#btn-suggest-prompt", "#btn-shuffle-truths"].forEach(selector => container.querySelector(selector)?.addEventListener("keydown", preventRepeat));
      focusKeyboard(keyboardFocusSelector);
    }

    function showRevealed(items, initialFocus = "") {
      let revealedAll = false;
      let guessedRight = null;

      // どの順で札を開いても同じ投票結果で判定する。
      function voteResult(noVotes) {
        const max = Math.max(...items.map(it => it.votes));
        if (!max) return noVotes;
        const top = items.filter(it => it.votes === max);
        return top.length === 1 && top[0].isLie;
      }

      function renderBoard(keyboardFocusSelector = "") {
        const totalVotes = items.reduce((sum, item) => sum + item.votes, 0);
        const lieIdx = items.findIndex(item => item.isLie);
        const resultSlotHtml = revealedAll && typeof GameResult !== "undefined"
          ? GameResult.renderResultCard({
              furigana: { eyebrow: "fixed", title: "lie-title", metrics: "lie-metric" },
              tone: guessedRight === true ? "win" : guessedRight === false ? "wolf" : "neutral",
              compact: true,
              eyebrow: "結果発表",
              title: guessedRight === true
                ? `見破り成功！ #${lieIdx + 1} が嘘でした`
                : guessedRight === false
                  ? `騙し切り成功！ #${lieIdx + 1} が嘘でした`
                  : `#${lieIdx + 1} が嘘でした`,
              subtitle: `「${items[lieIdx].text}」`,
              metrics: totalVotes > 0
                ? items.map((item, i) => ({ label: `#${i + 1}${item.isLie ? "（嘘）" : ""}`, value: `${item.votes}票` }))
                : []
            })
          : "";

        container.innerHTML = `
          <div class="tool-card text-center">
            <h3 class="tool-title" data-furigana-ui="どれが嘘？">どれが嘘？</h3>
            <p class="text-sm text-muted" data-furigana-ui="1人1票。嘘が単独で最多ならみんなの勝ち。同票なら出題者の勝ちです。">1人1票。嘘が単独で最多ならみんなの勝ち。同票なら出題者の勝ちです。</p>

            ${resultSlotHtml ? `<div id="two-truths-result-slot" class="my-3">${resultSlotHtml}</div>` : '<div id="two-truths-result-slot"></div>'}

            <div class="my-4">
              ${items.map((item, idx) => `
                <div class="topic-box mb-2 ${item.opened ? (item.isLie ? 'card-error' : 'card-success') : ''}" id="truth-card-${idx}">
                  <div class="font-bold">#${idx + 1}: ${escapeHTML(item.text)}</div>
                  ${!revealedAll ? `
                    <div class="flex gap-2 justify-center items-center mt-2 flex-wrap">
                      ${items.some(it => it.opened) ? '<span class="text-xs font-bold" data-furigana-pattern="vote-count-label">投票数: ' + item.votes + '票</span>' : `
                      <button class="btn btn-xs btn-outline btn-vote-minus" data-idx="${idx}" ${item.votes === 0 ? "disabled" : ""}>-</button>
                      <span class="text-xs font-bold" data-furigana-pattern="vote-count-label">投票数: ${item.votes}票</span>
                      <button class="btn btn-xs btn-secondary btn-vote-plus" data-idx="${idx}" data-furigana-ui="怪しい (+1)">怪しい (+1)</button>`}
                      ${!item.opened ? `<button class="btn btn-xs btn-outline btn-check-lie" data-idx="${idx}" data-furigana-ui="答えを見る">答えを見る</button>` : ''}
                    </div>
                  ` : ''}
                  ${item.opened ? `
                    <div class="${item.isLie ? 'text-danger font-black' : 'text-success font-bold'} mt-2">
                      ${item.isLie ? 'こちらが嘘のエピソードでした' : 'こちらは本当の話です'}
                    </div>
                  ` : ''}
                </div>
              `).join('')}
            </div>

            ${!revealedAll ? `
              <button class="btn btn-primary btn-block btn-lg mb-2" id="btn-reveal-all-truths" data-furigana-choices="投票終了・正解を発表する">
                投票終了・正解を発表する
              </button>
            ` : ''}

            <button class="btn btn-outline btn-block" id="btn-restart-truths" data-furigana-ui="次の人の話を入力">次の人の話を入力</button>
          </div>
        `;

        container.querySelectorAll(".btn-vote-plus").forEach(btn => {
          btn.addEventListener("click", (event) => {
            const keyboardFocus = keyboardActivated(event);
            Sound.playClick();
            const idx = parseInt(btn.dataset.idx, 10);
            items[idx].votes++;
            renderBoard(keyboardFocus ? `.btn-vote-plus[data-idx="${idx}"]` : "");
          });
        });

        container.querySelectorAll(".btn-vote-minus").forEach(btn => {
          btn.addEventListener("click", (event) => {
            const keyboardFocus = keyboardActivated(event);
            const idx = parseInt(btn.dataset.idx, 10);
            if (items[idx].votes > 0) {
              Sound.playClick();
              items[idx].votes--;
              const selector = items[idx].votes ? ".btn-vote-minus" : ".btn-vote-plus";
              renderBoard(keyboardFocus ? `${selector}[data-idx="${idx}"]` : "");
            }
          });
        });

        container.querySelectorAll(".btn-check-lie").forEach(btn => {
          btn.addEventListener("click", (event) => {
            const keyboardFocus = keyboardActivated(event);
            const idx = parseInt(btn.dataset.idx, 10);
            const previouslyOpenedTruths = items.filter(it => it.opened && !it.isLie).length;
            items[idx].opened = true;
            if (typeof window !== "undefined" && window.StampRally) {
              window.StampRally.markPlayed("two-truths-one-lie");
            }
            if (items[idx].isLie) {
              revealedAll = true;
              items.forEach(it => { it.opened = true; });
              guessedRight = voteResult(previouslyOpenedTruths === 0);
              if (guessedRight) {
                Sound.playFanfare();
                if (typeof Confetti !== "undefined") Confetti.burst(42);
              } else {
                Sound.playSelect();
              }
            } else {
              Sound.playCorrect();
            }
            const nextFocus = revealedAll ? "#btn-restart-truths"
              : "#btn-reveal-all-truths";
            renderBoard(keyboardFocus ? nextFocus : "");
          });
        });

        container.querySelector("#btn-reveal-all-truths")?.addEventListener("click", (event) => {
          const keyboardFocus = keyboardActivated(event);
          revealedAll = true;
          items.forEach(it => { it.opened = true; });
          guessedRight = voteResult(null);
          if (typeof window !== "undefined" && window.StampRally) {
            window.StampRally.markPlayed("two-truths-one-lie");
          }
          if (guessedRight === true) {
            Sound.playFanfare();
            if (typeof Confetti !== "undefined") Confetti.burst(42);
          } else {
            Sound.playSelect();
          }
          renderBoard(keyboardFocus ? "#btn-restart-truths" : "");
        });

        container.querySelector("#btn-restart-truths").addEventListener("click", (event) => {
          const keyboardFocus = keyboardActivated(event);
          Sound.playClick();
          state.ep1 = "";
          state.ep2 = "";
          state.ep3 = "";
          state.suggestedPrompt = null;
          update(keyboardFocus ? "#input-ep1" : "");
        });
        container.querySelectorAll(".btn-vote-plus, .btn-vote-minus, .btn-check-lie, #btn-reveal-all-truths, #btn-restart-truths").forEach(btn => btn.addEventListener("keydown", preventRepeat));
        focusKeyboard(keyboardFocusSelector);
      }

      renderBoard(initialFocus);
    }

    update();
  },

  // ===================================================
  // 30. ドレミの歌ゲーム (ランダム音階ルーレット)
  // ===================================================
  renderDoremi(container, game) {
    return this.renderRhythmBox(container, Object.assign({}, game, { subTab: "doremi" }));
  },

  // ===================================================
  // 31. サイレント・ジェスチャーゲーム (お題＆タイマー)
  // ===================================================
  renderGesture(container, game) { /* Canonical implementation in js/quality/tool-fixes.js */ }
};

window.DeckManager = DeckManager;
GameTools.toHiragana = toHiragana;
window.GameTools = GameTools;
