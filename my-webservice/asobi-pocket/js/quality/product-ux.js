(() => {
  "use strict";

  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const storageGet = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  };

  const storageSet = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  };

  // Snapshot before app.js' DOMContentLoaded callback runs. This allows the
  // quality layer to undo the legacy "detail view = played" write on a direct
  // #game/* entry without touching previously earned stamps.
  const savedPlayed = storageGet("asobi_played_games", []);
  const playedBeforeInit = new Set(Array.isArray(savedPlayed) ? savedPlayed : []);

  const addQualityStylesheet = () => {
    if (document.querySelector('link[href*="quality-ui.css"], link[data-asobi-quality="true"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "quality-ui.css";
    link.dataset.asobiQuality = "true";
    document.head.appendChild(link);
  };

  const setupHomeIntent = () => {
    const controls = document.querySelector("#view-home .controls-wrapper");
    if (!controls || document.getElementById("quality-home-intro")) return;
    const section = document.createElement("section");
    section.id = "quality-home-intro";
    section.className = "quality-home-intro";
    section.innerHTML = `
      <p class="quality-home-kicker">スマホ1台ですぐ始める</p>
      <h2>いま、何して遊ぶ？</h2>
      <p>人数か気分で絞る。決めきれなければ「迷ったらコレ」で即決できます。</p>`;
    controls.parentNode.insertBefore(section, controls);
  };

  const setupStampRally = () => {
    const rally = globalThis.StampRally;
    if (!rally || rally.__qualityPatched) return;
    rally.__qualityPatched = true;

    const originalMarkPlayed = rally.markPlayed.bind(rally);
    const originalRender = rally.render.bind(rally);

    const initialMatch = location.hash.match(/^#game\/([^?]+)/);
    if (initialMatch && !playedBeforeInit.has(initialMatch[1]) && rally.played.includes(initialMatch[1])) {
      rally.played = rally.played.filter((gameId) => gameId !== initialMatch[1]);
      storageSet("asobi_played_games", rally.played);
    }

    // app.js calls this when merely opening a detail page. From here onward,
    // only a meaningful interaction in the actual game tool counts as played.
    rally.markPlayed = () => {};
    rally.render = function renderQualityRally() {
      originalRender();
      const title = document.querySelector(".stamp-rally-title");
      const count = document.getElementById("stamp-rally-count");
      if (title) title.textContent = "遊んだゲームコレクション";
      if (count) count.textContent = `プレイ済み: ${this.played.length} / ${typeof GAMES_DATA !== "undefined" ? GAMES_DATA.length : 31}`;
    };

    const awardCurrent = () => {
      const match = location.hash.match(/^#game\/([^?]+)/);
      if (match) globalThis.AsobiPlayLifecycle.start(match[1]);
    };

    // Explicit lifecycle event is the long-term contract. Legacy tools that do
    // not emit it yet continue through the guarded interaction fallback below.
    window.addEventListener("asobi:play-start", (event) => {
      const gameId = event.detail?.gameId;
      if (gameId) originalMarkPlayed(gameId);
      else awardCurrent();
    });

    globalThis.AsobiPlayLifecycle = Object.freeze({
      start(gameId) {
        window.dispatchEvent(new CustomEvent("asobi:play-start", {
          detail: { gameId: gameId || null }
        }));
      }
    });

    const detail = document.getElementById("view-detail");
    if (detail) {
      detail.addEventListener("click", (event) => {
        if (!event.target.closest("#tool-mount-point")) return;
        const button = event.target.closest("button");
        if (!button) return;
        if (button.matches(".choose-players button,.btn-scene,[data-cards],[data-wolf],[data-time],[data-range],[data-target],[data-mode],[data-filter],.btn-filter-tag,[data-enable-sound],[data-subtab],[data-banana-bpm],[data-doremi-bpm],[data-asa-sec],[data-timer-sec]")) return;
        if (/^btn-(?:ito-next-topic|shuffle-(?:both|kana|topic)|bpm-|next-(?:topic|situation|rule|q|choice|doremi|yamanote-topic)|toggle-accel|suggest-prompt)/.test(button.id || "")) return;
        if (/reset|close|back|hide/i.test(button.id || "")) return;
        awardCurrent();
      }, true);

      detail.addEventListener("pointerdown", (event) => {
        if (event.target.closest("#touch-area, #roulette-canvas")) awardCurrent();
      }, true);
    }

    rally.render();
  };

  const recommendationScore = (current, candidate) => {
    let score = Number(candidate.rating || 0);
    if (current.category && candidate.category === current.category) score += 6;
    if (current.genre && candidate.genre === current.genre) score += 4;
    if (Number(candidate.minPlayers) <= Number(current.maxPlayers)
      && Number(candidate.maxPlayers) >= Number(current.minPlayers)) score += 3;
    if (Math.abs(Number(current.durationMin || 999) - Number(candidate.durationMin || 999)) <= 3) score += 2;

    const currentTags = new Set(Array.isArray(current.tags) ? current.tags : []);
    const sharedTags = (Array.isArray(candidate.tags) ? candidate.tags : [])
      .filter((tag) => currentTags.has(tag)).length;
    score += Math.min(4, sharedTags * 0.8);
    if (candidate.hasTool) score += 0.5;
    return score;
  };

  const enhanceRecommendations = () => {
    const match = location.hash.match(/^#game\/([^?]+)/);
    const grid = document.getElementById("recommend-grid");
    if (!match || !grid || typeof GAMES_DATA === "undefined") return;
    const current = GAMES_DATA.find((game) => game.id === match[1]);
    if (!current || grid.dataset.qualityGame === current.id) return;

    const recs = GAMES_DATA
      .filter((game) => game.id !== current.id)
      .map((game) => ({ game, score: recommendationScore(current, game) }))
      .sort((a, b) => b.score - a.score || Number(b.game.rating || 0) - Number(a.game.rating || 0))
      .slice(0, 3)
      .map(({ game }) => game);

    grid.replaceChildren();
    recs.forEach((game) => {
      const card = document.createElement("div");
      card.className = "recommend-card quality-recommend-card";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `${game.title}を開く`);
      const playersLabel = typeof GameResult !== "undefined" && typeof GameResult.formatPlayersRange === "function"
        ? GameResult.formatPlayersRange(game.minPlayers, game.maxPlayers)
        : (Number(game.maxPlayers) >= 99 ? `${game.minPlayers}人〜` : (game.minPlayers === game.maxPlayers ? `${game.minPlayers}人` : `${game.minPlayers}〜${game.maxPlayers}人`));
      card.innerHTML = `
        <div class="rec-info">
          <strong class="rec-title">${esc(game.title)}</strong>
          <span class="rec-meta">${esc(playersLabel)} · ${esc(game.duration)}</span>
        </div>`;
      const open = () => { location.hash = `game/${game.id}`; };
      card.addEventListener("click", open);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
      grid.appendChild(card);
    });

    const title = grid.closest(".detail-recommend-section")?.querySelector(".recommend-title");
    if (title) title.textContent = "次に遊ぶなら";
    grid.dataset.qualityGame = current.id;
  };

  const decorateMonetization = () => {
    if (globalThis.AFFILIATE_CONFIG?.isAffiliateEnabled !== false) return;
    document.querySelectorAll(".product-badge-pr").forEach((badge) => {
      if (badge.textContent !== "関連商品") badge.textContent = "関連商品";
    });
    document.querySelectorAll(".product-disclaimer:not([hidden])").forEach((item) => { item.hidden = true; });
  };

  const setupDetailObserver = () => {
    const detail = document.getElementById("view-detail");
    if (!detail) return;
    let queued = false;
    const enhance = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        enhanceRecommendations();
        decorateMonetization();
      });
    };
    new MutationObserver(enhance).observe(detail, { childList: true, subtree: true });
    window.addEventListener("hashchange", enhance);
    enhance();
  };

  const setupContextAwareRoulette = () => {
    const spinButton = document.getElementById("btn-spin-roulette");
    const modal = document.getElementById("modal-roulette");
    const resultBox = document.getElementById("roulette-result-box");
    const resultTitle = document.getElementById("roulette-result-title");
    const resultIcon = document.getElementById("roulette-result-icon");
    const resultCatch = document.getElementById("roulette-result-catch");
    const goButton = document.getElementById("btn-roulette-go");
    if (!spinButton || !modal || !resultBox || !resultTitle || !resultIcon || !resultCatch || !goButton) return;

    let spinTimer = null;
    const clearSpin = () => {
      if (spinTimer) {
        clearInterval(spinTimer);
        spinTimer = null;
      }
      spinButton.disabled = false;
      resultBox.classList.remove("spinning");
    };

    spinButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      clearSpin();
      goButton.classList.add("hidden");
      goButton.onclick = null;

      const visibleIds = [...document.querySelectorAll("#games-grid > .game-card[data-id], #games-grid .duel-mode-link")]
        .map(card => card.dataset.id || card.dataset.gameId)
        .filter(Boolean);
      const byId = new Map((typeof GAMES_DATA !== "undefined" ? GAMES_DATA : []).map((game) => [game.id, game]));
      const candidates = visibleIds.map((id) => byId.get(id)).filter(Boolean);

      if (!candidates.length) {
        if (typeof Toast !== "undefined") Toast.warning("現在の条件に合うゲームがありません。条件を少し広げてみてください");
        return;
      }

      if (typeof Sound !== "undefined") Sound.playSelect();
      spinButton.disabled = true;
      resultBox.classList.add("spinning");

      let count = 0;
      const maxCount = 20;
      let selected = candidates[0];
      spinTimer = setInterval(() => {
        if (modal.classList.contains("hidden")) {
          clearSpin();
          return;
        }
        count += 1;
        selected = candidates[Math.floor(Math.random() * candidates.length)];
        resultIcon.textContent = "";
        resultTitle.textContent = selected.title;
        resultCatch.textContent = selected.catchphrase;
        if (typeof Sound !== "undefined") Sound.playTick(700 + count * 20);

        if (count >= maxCount) {
          clearSpin();
          if (modal.classList.contains("hidden")) return;
          if (typeof Sound !== "undefined") Sound.playFanfare();
          if (typeof Confetti !== "undefined" && typeof Confetti.burst === "function") Confetti.burst(80);
          goButton.classList.remove("hidden");
          goButton.onclick = () => {
            if (globalThis.ModalManager && typeof globalThis.ModalManager.close === "function") {
              globalThis.ModalManager.close(modal);
            } else {
              modal.classList.add("hidden");
            }
            const link = document.querySelector(`#games-grid .game-card[data-id="${selected.id}"] .card-title-link`);
            location.hash = link?.hash || `game/${selected.id}`;
          };
        }
      }, 80);
    }, true);

    document.getElementById("btn-close-roulette")?.addEventListener("click", clearSpin);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) clearSpin();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") clearSpin();
    });
    window.addEventListener("hashchange", clearSpin);
  };

  const setupModalAccessibility = () => {
    const returnFocus = new WeakMap();
    const focusableSelector = [
      'button:not([disabled])',
      '[href]',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',');

    const visibleDialog = () => [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
      .reverse()
      .find((dialog) => !dialog.classList.contains("hidden") && dialog.getClientRects().length > 0);

    const focusDialog = (dialog, previous) => {
      if (!dialog) return;
      if (previous instanceof HTMLElement) returnFocus.set(dialog, previous);
      const first = dialog.querySelector(focusableSelector);
      if (first instanceof HTMLElement) first.focus({ preventScroll: true });
      else {
        dialog.tabIndex = -1;
        dialog.focus({ preventScroll: true });
      }
    };

    const closeDialog = (dialog) => {
      if (!dialog) return;
      const close = dialog.querySelector('[data-confirm-choice="cancel"], [id^="btn-close-"], .modal-close-btn');
      if (close instanceof HTMLElement) close.click();
      else dialog.classList.add("hidden");
      const previous = returnFocus.get(dialog);
      if (previous instanceof HTMLElement && document.contains(previous)) {
        queueMicrotask(() => previous.focus({ preventScroll: true }));
      }
    };

    document.addEventListener("click", (event) => {
      const trigger = event.target.closest('#btn-hero-roulette,#btn-hero-concierge,#btn-menu-roulette,#btn-open-settings,#btn-open-topic-custom,#btn-toggle-scoreboard');
      if (!trigger) return;
      const previous = trigger;
      queueMicrotask(() => {
        const dialog = visibleDialog();
        if (dialog) focusDialog(dialog, previous);
      });
    }, true);

    document.addEventListener("keydown", (event) => {
      const dialog = visibleDialog();
      if (!dialog) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        closeDialog(dialog);
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll(focusableSelector)]
        .filter((element) => element instanceof HTMLElement && element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }, true);
  };

  const setupScoreboard = () => {
    const KEY = "asobi_scoreboard_players";
    const stableId = (id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);
    const boardRows = (saved) => {
      const old = Array.isArray(saved) ? saved.filter(row => row && typeof row === "object" && !Array.isArray(row)) : [];
      const counts = new Map();
      for (const row of old) {
        if (stableId(row.id)) counts.set(row.id, (counts.get(row.id) || 0) + 1);
      }
      return normalizeScorePlayers(old).map((player, index) => ({
        ...player,
        id: counts.get(old[index]?.id) === 1 ? old[index].id : null
      }));
    };

    const read = () => {
      try {
        const raw = localStorage.getItem(KEY);
        const parsed = raw === null ? [] : JSON.parse(raw);
        if (!Array.isArray(parsed)) return null;
        return { raw, rows: boardRows(parsed) };
      } catch {
        return null;
      }
    };

    let displayed = read() ?? { raw: null, rows: boardRows([]) };
    const drawer = document.getElementById("scoreboard-drawer");
    const backdrop = document.getElementById("scoreboard-backdrop");
    const list = document.getElementById("scoreboard-players-list");
    const toggleButton = document.getElementById("btn-toggle-scoreboard");

    const setDrawerOpen = (open) => {
      drawer?.classList.toggle("hidden", !open);
      drawer?.setAttribute("aria-hidden", String(!open));
      backdrop?.classList.toggle("hidden", !open);
      backdrop?.setAttribute("aria-hidden", String(!open));
      toggleButton?.setAttribute("aria-expanded", String(Boolean(open)));
    };

    let rendered = null;
    const render = (reuseLegacy = false) => {
      if (!list) return;
      const players = displayed.rows;
      const add = document.getElementById("btn-add-player");
      if (add) {
        add.disabled = players.length >= MAX_SCORE_PLAYERS;
        add.title = `最大${MAX_SCORE_PLAYERS}人`;
      }
      // 同じ行の入力と加減点ボタンを保持する。名前のchangeでクリック先を
      // 破棄せず、キーボードの連続加減点でもフォーカスが飛ばないようにする。
      const nodes = Array.from(list.children);
      const sameRows = rendered && rendered.rows.length === players.length && nodes.length === players.length
        && rendered.rows.every((row, index) => row.id
          ? row.id === players[index].id
          : rendered.raw === displayed.raw || reuseLegacy);
      if (sameRows) {
        const controls = nodes.map(node => ({ input: node.querySelector(".score-player-name"), value: node.querySelector(".score-value") }));
        if (controls.every(control => control.input && control.value)) {
          controls.forEach(({ input, value }, index) => {
            const player = players[index];
            if (input.value !== player.name) input.value = player.name;
            value.textContent = String(player.score);
            value.className = `score-value ${player.score > 0 ? "score-pos" : player.score < 0 ? "score-neg" : ""}`;
          });
          rendered = displayed;
          return;
        }
      }
      list.innerHTML = players.map((player, index) => `
        <div class="scoreboard-row">
          <input type="text" class="score-player-name" value="${esc(player.name)}" data-idx="${index}" placeholder="名前" maxlength="40">
          <div class="score-controls">
            <button class="btn-score-ctrl btn-score-minus" data-quality-score="minus" data-idx="${index}" aria-label="1点減点">−</button>
            <span class="score-value ${player.score > 0 ? "score-pos" : player.score < 0 ? "score-neg" : ""}">${player.score}</span>
            <button class="btn-score-ctrl btn-score-plus" data-quality-score="plus" data-idx="${index}" aria-label="1点加点">＋</button>
            ${players.length > 1 ? `<button class="btn-score-del" data-quality-score="del" data-idx="${index}" title="削除">✕</button>` : ""}
          </div>
        </div>`).join("");
      rendered = displayed;
    };

    const rowIndex = (rows, before, index, unchanged) => before?.id
      ? rows.findIndex(row => row.id === before.id)
      : unchanged && before ? index : -1;

    const change = (apply, expected = displayed) => {
      const saved = read();
      if (!saved) {
        render();
        return;
      }
      const newest = saved.rows.map(row => ({ ...row }));
      // 「全データの初期化」の前に開いた画面から、元の記録は書き戻さない。
      const resetElsewhere = expected.raw !== null && saved.raw === null;
      if (resetElsewhere || !apply(newest, saved.raw === expected.raw)) {
        displayed = saved;
        render();
        return;
      }
      let reuseLegacy = false;
      try {
        const ids = new Set(newest.map(row => row.id).filter(Boolean));
        for (const row of newest) {
          if (row.id) continue;
          const id = globalThis.crypto?.randomUUID?.();
          if (!stableId(id) || ids.has(id)) throw new Error("Scoreboard row identifier unavailable");
          ids.add(id);
          row.id = id;
        }
        // localStorageにはCASがないので、書く直前までに更新された値だけを検出する。
        if (localStorage.getItem(KEY) === saved.raw) {
          const raw = JSON.stringify(newest);
          localStorage.setItem(KEY, raw);
          displayed = { raw, rows: newest };
          // 同じ保存値への編集が成功した場合だけ、ID付与前の行も再利用する。
          reuseLegacy = rendered?.raw === expected.raw && saved.raw === expected.raw;
        } else {
          displayed = read() ?? saved;
        }
      } catch {
        displayed = saved;
      }
      render(reuseLegacy);
    };

    const interceptClick = (event) => {
      const targetEl = event.target instanceof Element ? event.target : null;
      const control = targetEl ? targetEl.closest("#btn-toggle-scoreboard, #btn-close-scoreboard, #scoreboard-backdrop, #btn-reset-scores, #btn-add-player") : null;
      const id = control ? control.id : "";
      const scoreAction = targetEl ? targetEl.closest("[data-quality-score]") : null;
      const managed = Boolean(id || (scoreAction && list?.contains(scoreAction)));
      if (!managed) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (id === "btn-toggle-scoreboard") {
        const willOpen = Boolean(drawer?.classList.contains("hidden"));
        if (willOpen) displayed = read() ?? displayed;
        setDrawerOpen(willOpen);
        render();
      } else if (id === "btn-close-scoreboard" || id === "scoreboard-backdrop") {
        setDrawerOpen(false);
      } else if (id === "btn-reset-scores") {
        const expected = displayed;
        const ask = typeof window.GameResult !== "undefined" && typeof window.GameResult.confirmAction === "function"
          ? window.GameResult.confirmAction({
              title: "スコアをリセットしますか？",
              message: "全員のスコアを0点に戻します。",
              confirmLabel: "リセットする",
              cancelLabel: "キャンセル",
              danger: true
            })
          : Promise.resolve(true);
        ask.then((ok) => {
          if (!ok) return;
          change((rows, unchanged) => {
            if (!unchanged) return false;
            rows.forEach(player => { player.score = 0; });
            return true;
          }, expected);
        });
      } else if (id === "btn-add-player") {
        change(rows => {
          if (rows.length >= MAX_SCORE_PLAYERS) return false;
          rows.push({ name: `プレイヤー${rows.length + 1}`, score: 0 });
          return true;
        });
      } else if (scoreAction) {
        const index = Number(scoreAction.dataset.idx);
        if (!Number.isInteger(index) || index < 0) return;
        const before = displayed.rows[index];
        const action = scoreAction.dataset.qualityScore;
        change((rows, unchanged) => {
          const target = rowIndex(rows, before, index, unchanged);
          const player = rows[target];
          if (!player) return false;
          if (action === "plus" || action === "minus") {
            player.score = scoreboardPoints(player.score + (action === "plus" ? 1 : -1));
            return true;
          }
          if (action !== "del" || rows.length <= 1 || before.name !== player.name || before.score !== player.score) return false;
          rows.splice(target, 1);
          return true;
        });
      }
    };

    document.addEventListener("click", interceptClick, true);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drawer && !drawer.classList.contains("hidden")) {
        setDrawerOpen(false);
      }
    });
    document.addEventListener("change", (event) => {
      const input = event.target.closest(".score-player-name");
      if (!input || !list?.contains(input)) return;
      event.stopPropagation();
      event.stopImmediatePropagation();
      const index = Number(input.dataset.idx);
      if (!Number.isInteger(index) || index < 0) return;
      const before = displayed.rows[index];
      change((rows, unchanged) => {
        const target = rowIndex(rows, before, index, unchanged);
        if (!rows[target] || rows[target].name !== before.name) return false;
        rows[target].name = input.value.trim() || `プレイヤー${target + 1}`;
        return true;
      });
    }, true);

    const updateVisibility = () => {
      const inGame = /^#game\//.test(location.hash);
      toggleButton?.classList.toggle("quality-utility-hidden", !inGame);
      if (!inGame) setDrawerOpen(false);
    };
    window.addEventListener("hashchange", updateVisibility);
    updateVisibility();
    render();
  };

  addQualityStylesheet();
  document.addEventListener("DOMContentLoaded", () => {
    setupHomeIntent();
    setupStampRally();
    setupScoreboard();
    setupContextAwareRoulette();
    if (!globalThis.ModalManager) setupModalAccessibility();
    setupDetailObserver();
    decorateMonetization();
  });
})();
