'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const root = process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket';
const ux = readFileSync(join(root, 'js/quality/product-ux.js'), 'utf8');
const tools = readFileSync(join(root, 'js/tools.js'), 'utf8');
const section = (source, first, next) => {
  const i = source.indexOf(first), j = source.indexOf(next, i + first.length);
  assert.ok(i >= 0 && j >= 0, first);
  return source.slice(i, j);
};
const setup = new Function('window', 'document', 'location', 'localStorage', 'Element',
  section(tools, 'const MAX_SCORE_PLAYERS =', '// 得点表に名前がある席') +
  section(ux, '  const esc =', '  const addQualityStylesheet') +
  section(ux, '  const setupScoreboard =', '  addQualityStylesheet();') +
  ';setupScoreboard();');

const key = 'asobi_scoreboard_players';
const id = n => `e7f892da-9f11-4f0e-a193-${String(n).padStart(12, '0')}`;
const row = (n, name, score = 0) => ({ ...(n ? { id: id(n) } : {}), name, score });
const seed = (a = 0, b = 0) => [row(1, 'あき', a), row(2, 'ゆい', b)];
const nameScore = rows => rows?.map(({ name, score }) => ({ name, score })) ?? null;
class Element {
  constructor(attrs = {}, id = '') {
    this.dataset = attrs;
    this.id = id;
    this.hidden = true;
    this.children = [];
    this.classList = { toggle: (_, hidden) => { this.hidden = hidden; },
      contains: () => this.hidden };
  }
  closest(selector) {
    if (this.id && selector.includes('#' + this.id)) return this;
    if (selector === '[data-quality-score]' && this.dataset.qualityScore) return this;
    if (selector === '.score-player-name' && this.role === 'player') return this;
    return null;
  }
  contains(el) { return !el.detached; }
  // The real DOM exposes children and live form/text properties. Rebuilding
  // innerHTML replaces rows, while assigning input.value preserves the row.
  set innerHTML(html) {
    for (const row of this.children) row.detached = true;
    this.children = [...html.matchAll(/<div class="scoreboard-row">\s*<input[^>]*value="([^"]*)"[^>]*>\s*<div class="score-controls">[\s\S]*?<span class="(score-value[^"]*)">(-?\d+)<\/span>[\s\S]*?<\/div>\s*<\/div>/g)].map(match => {
      const decode = v => v.replace(/&(?:amp|lt|gt|quot|#39);/g, entity =>
        ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[entity]);
      const row = new Element();
      row.input = Object.assign(new Element(), { value: decode(match[1]) });
      row.score = Object.assign(new Element(), { className: match[2], textContent: match[3] });
      return row;
    });
    assert.equal(this.children.length, (html.match(/<div class="scoreboard-row">/g) || []).length);
  }
  querySelector(selector) {
    if (selector === '.score-player-name') return this.input ?? null;
    if (selector === '.score-value') return this.score ?? null;
    return null;
  }
  setAttribute() {}
}
function session(initial = seed()) {
  const mem = new Map(initial === null ? [] : [[key, JSON.stringify(initial)]]);
  let writes = 0;
  const io = {
    readError: false, writeError: false, gets: 0, afterRead: null,
    getItem(k) {
      if (this.readError) throw Error('unavailable');
      const value = mem.get(k) ?? null;
      this.afterRead?.(++this.gets);
      return value;
    },
    setItem(k, v) {
      if (this.writeError) throw Error('full');
      writes++;
      mem.set(k, v);
    },
  };
  function tab() {
    const hooks = {};
    const els = new Map();
    const node = id => {
      if (!els.has(id)) els.set(id, new Element({}, id));
      return els.get(id);
    };
    let confirm;
    const document = { getElementById: node, addEventListener: (kind, handler) => { hooks[kind] = handler; } };
    const window = { addEventListener() {}, GameResult: { confirmAction() { return new Promise(resolve => { confirm = resolve; }); } } };
    setup(window, document, { hash: '#game/ito' }, io, Element);
    const event = target => ({ target, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
    const button = id => hooks.click(event(new Element({}, id)));
    return {
      action: (op, idx, detached = false) => hooks.click(event(Object.assign(new Element({ qualityScore: op, idx }), { detached }))),
      rename: (idx, value) => hooks.change(event(Object.assign(new Element({ idx }), { role: 'player', value }))),
      add: () => button('btn-add-player'),
      toggle: () => button('btn-toggle-scoreboard'),
      offerReset: () => button('btn-reset-scores'),
      async answer(yes = true) { confirm(yes); await Promise.resolve(); },
      visibleNames: () => node('scoreboard-players-list').children.map(row => row.input.value),
      visibleScores: () => node('scoreboard-players-list').children.map(row => Number(row.score.textContent)),
    };
  }
  return {
    io, tab, a: tab(), b: tab(),
    removeAll: () => mem.delete(key),
    writeRaw: raw => mem.set(key, raw),
    read: () => JSON.parse(mem.get(key) || 'null'),
    writes: () => writes,
  };
}
const equalRows = (s, expected) => assert.deepEqual(nameScore(s.read()), nameScore(expected));

test('same row in two tabs: both deltas survive', () => {
  const s = session();
  s.a.action('plus', 0);
  s.b.action('plus', 0);
  equalRows(s, seed(2, 0));
});
test('two different rows: second score does not revert the first', () => {
  const s = session();
  s.a.action('plus', 0);
  s.b.action('minus', 1);
  equalRows(s, seed(1, -1));
});
test('known ID moves after preceding deletion, not mistaken for a new index', () => {
  const s = session([row(1, 'あき'), row(2, 'ゆい'), row(3, 'みお')]);
  s.a.action('del', 0);
  s.b.action('plus', 1);
  equalRows(s, [row(2, 'ゆい', 1), row(3, 'みお')]);
});
test('repeating a delete from another tab does not touch a neighbor', () => {
  const s = session([row(1, 'あき'), row(2, 'ゆい'), row(3, 'みお')]);
  s.a.action('del', 0);
  s.b.action('del', 0);
  equalRows(s, [row(2, 'ゆい'), row(3, 'みお')]);
  assert.equal(s.writes(), 1);
});
test('two identical displayed names still follow different stable IDs', () => {
  const s = session([row(1, 'あき'), row(2, 'あき'), row(3, 'あき')]);
  s.a.action('del', 0);
  s.b.action('plus', 2);
  assert.deepEqual(s.read().map(p => [p.id, p.score]), [[id(2), 0], [id(3), 1]]);
});
test('renaming a row does not prevent legitimate scoring on the known ID', () => {
  const s = session();
  s.a.rename(0, 'あかり');
  s.b.action('plus', 0);
  equalRows(s, [row(1, 'あかり', 1), row(2, 'ゆい')]);
});
test('a second rename does not undo the first rename from another tab', () => {
  const s = session();
  s.a.rename(0, 'あかり');
  s.b.rename(0, 'みお');
  equalRows(s, [row(1, 'あかり'), row(2, 'ゆい')]);
  assert.equal(s.b.visibleNames()[0], 'あかり');
});
test('delete refused when the selected row was changed by another tab', () => {
  const s = session();
  s.a.action('plus', 0);
  s.b.action('del', 0);
  equalRows(s, seed(1, 0));
  assert.equal(s.writes(), 1);
});
test('stale legacy row refuses identity guessing; next deliberate click works', () => {
  const s = session([row(0, 'あき'), row(0, 'あき'), row(0, 'あき')]);
  s.a.action('del', 0);
  s.b.action('plus', 1);
  assert.deepEqual(s.b.visibleScores(), [0, 0]);
  assert.equal(s.writes(), 1);
  assert.equal(new Set(s.read().map(p => p.id)).size, 2);
  assert.ok(s.read().every(p => typeof p.id === 'string'));
  s.b.action('plus', 1);
  assert.deepEqual(s.read().map(p => p.score), [0, 1]);
});
test('malformed duplicate IDs are not accepted as stable row identity', () => {
  const s = session([row(1, 'あき'), row(1, 'ゆい'), row(3, 'みお')]);
  s.a.action('del', 0);
  s.b.action('plus', 1);
  equalRows(s, [row(1, 'ゆい'), row(3, 'みお')]);
  assert.equal(s.writes(), 1);
});
test('deliberate score reset persists; later addition starts from zero', async () => {
  const s = session(seed(6, 3));
  s.a.offerReset(); await s.a.answer();
  s.b.action('plus', 1);
  equalRows(s, seed(0, 1));
});
test('stale dialog cannot reset new scores saved while confirm is open', async () => {
  const s = session(seed(6, 3));
  s.a.offerReset();
  s.b.action('plus', 1);
  await s.a.answer();
  equalRows(s, seed(6, 4));
  assert.deepEqual(s.a.visibleScores(), [6, 4]);
});
test('declining score reset still cancels without mutation', async () => {
  const s = session(seed(6, 3));
  s.a.offerReset(); await s.a.answer(false);
  equalRows(s, seed(6, 3));
  assert.equal(s.writes(), 0);
});
test('whole app reset stays cleared despite stale score or rename', () => {
  const s = session(seed(6, 3));
  s.removeAll();
  s.b.action('plus', 1);
  assert.equal(s.read(), null);
  assert.equal(s.writes(), 0);
  s.a.rename(0, 'みお');
  assert.equal(s.read(), null);
  assert.equal(s.writes(), 0);
});
test('after fresh board is created, stale ID cannot alter the new rows', () => {
  const s = session(seed(6, 3));
  s.removeAll();
  s.tab().action('plus', 0);
  s.b.action('plus', 1);
  equalRows(s, [row(0, 'プレイヤー1', 1), row(0, 'プレイヤー2')]);
  assert.equal(s.writes(), 1);
});
test('ordinary sequential adds append to newest board', () => {
  const s = session();
  s.a.add();
  s.b.add();
  equalRows(s, [...seed(), row(0, 'プレイヤー3'), row(0, 'プレイヤー4')]);
  assert.equal(new Set(s.read().map(p => p.id)).size, 4);
});
test('a tab opening the drawer sees scores already saved by its peer', () => {
  const s = session(seed(6, 3));
  s.a.action('plus', 0);
  s.b.toggle();
  assert.deepEqual(s.b.visibleScores(), [7, 3]);
});
test('invalid storage is not overwritten by default rows', () => {
  const s = session();
  s.writeRaw('{"broken":true}');
  s.b.add();
  assert.deepEqual(s.read(), { broken: true });
  assert.equal(s.writes(), 0);
});
test('write errors do not display false scores or retry a stale write', () => {
  const s = session(seed(6, 3));
  s.io.writeError = true; s.a.action('plus', 0); s.io.writeError = false;
  equalRows(s, seed(6, 3));
  assert.deepEqual(s.a.visibleScores(), [6, 3]);
});
test('read errors do not overwrite existing data', () => {
  const s = session();
  s.io.readError = true; s.a.action('plus', 0); s.io.readError = false;
  equalRows(s, seed());
  assert.equal(s.writes(), 0);
});
test('score changes on detached old controls are ignored', () => {
  const s = session();
  s.a.action('plus', 0, true);
  equalRows(s, seed());
  assert.equal(s.writes(), 0);
});
test('fresh board uses normal defaults, and preserves legacy name and score normalization', () => {
  const fresh = session(null);
  fresh.a.action('plus', 0);
  equalRows(fresh, [row(0, 'プレイヤー1', 1), row(0, 'プレイヤー2')]);
  const legacy = session([null, {name:'  あき  ', score:'7'}, false]);
  legacy.a.action('plus', 0);
  equalRows(legacy, [row(0, 'あき', 8)]);
});
test('near-simultaneous update observed before write is not overwritten', () => {
  const s = session();
  s.io.gets = 0;
  s.io.afterRead = n => { if (n === 1) s.writeRaw(JSON.stringify(seed(5, 0))); };
  s.a.action('plus', 0);
  equalRows(s, seed(5, 0));
  assert.equal(s.writes(), 0);
});
