'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const fullSource = readFileSync(path.resolve(__dirname, '../my-webservice/asobi-pocket/js/tools.js'), 'utf8');
const entry = fullSource.indexOf('  renderPingPong(container, game) {');
const next = fullSource.indexOf('  renderTakenoko(container, game) {', entry);
assert.ok(entry >= 0 && next > entry);
const method = fullSource.slice(entry, next);

function fixture() {
  const timers = new Map();
  const sound = [];
  let handle = 0;
  let marks = 0;
  let nodes = {};
  const resettable = class {
    constructor(textContent = '') { this.textContent = textContent; }
    addEventListener(name, handler) { this[name] = handler; }
  };
  const container = {
    set innerHTML(markup) {
      const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => '#' + id);
      nodes = Object.fromEntries(ids.map(id => [id, new resettable()]));
      nodes['.pingpong-word'] = new resettable(markup.match(/class="pingpong-word[^"]*">([^<]*)</)[1]);
      const combo = markup.match(new RegExp("class=\"pingpong-combo[^\"]*\">([^<]*)<span class=\"pingpong-combo-value\">([^<]*)</span>([^<]*)<span[^>]*>([^<]*)</span></div>"));
      assert.ok(combo, 'combo keeps its fixed text and separately updated number');
      nodes['.pingpong-combo-value'] = new resettable(combo[2]);
      nodes['.pingpong-combo'] = { get textContent() { return combo[1] + nodes['.pingpong-combo-value'].textContent + combo[3] + combo[4]; } };
      nodes['#pingpong-bpm-val'] = new resettable(markup.match(/id="pingpong-bpm-val">([^<]*)</)[1]);
    },
    querySelector(selector) { return nodes[selector]; }
  };
  const ctx = {
    Sound: {
      playSelect() { sound.push('select'); },
      playTick(hz) { sound.push(hz); },
      playJajan() { sound.push('pan'); },
      playClick() { sound.push('click'); },
      playWrong() { sound.push('wrong'); },
      hapticMedium() {}
    },
    GameResult: { renderResultCard() { return ''; } },
    renderSoundHintMarkup: () => '',
    bindSoundHintInContainer: () => () => {},
    window: { StampRally: { markPlayed(game) { assert.equal(game, 'ping-pong-pang'); marks++; } } },
    safeSetInterval(callback, ms) {
      const id = ++handle;
      timers.set(id, { callback, ms });
      return id;
    },
    safeClearInterval(id) { timers.delete(id); }
  };
  const cleanup = vm.runInNewContext('({' + method + '})', ctx).renderPingPong(container, {});
  return {
    click: id => nodes['#btn-' + id].click(),
    tick() {
      assert.equal(timers.size, 1, 'expected exactly one active beat timer');
      timers.values().next().value.callback();
      return [nodes['.pingpong-word'].textContent, sound.at(-1), nodes['.pingpong-combo'].textContent];
    },
    delay: () => timers.values().next().value?.ms,
    peak: () => nodes['#pingpong-bpm-val'].textContent,
    word: () => nodes['.pingpong-word'].textContent,
    sound: () => [...sound],
    played: () => marks,
    cleanup
  };
}

const pin = (n) => ['ピン', 800, 'コンボ: ' + n + ' 回'];
const pon = (n) => ['ポン', 1000, 'コンボ: ' + n + ' 回'];
const pan = (n) => ['パン（誰かを指名）', 'pan', 'コンボ: ' + n + ' 回'];

test('the first timed cue is pin, then pon, pan, and pin, with unchanged acceleration', () => {
  const f = fixture();
  assert.equal(f.word(), 'ピン');
  assert.deepEqual(f.sound(), []);
  f.click('pingpong-auto');
  assert.equal(f.delay(), 600);
  assert.deepEqual(f.sound(), ['select']);
  assert.deepEqual(f.tick(), pin(1));
  assert.deepEqual(f.tick(), pon(2));
  assert.equal(f.delay(), 600);
  assert.deepEqual(f.tick(), pan(3));
  assert.equal(f.peak(), '104');
  assert.equal(f.delay(), 60_000 / 104);
  assert.deepEqual(f.tick(), pin(4));
  f.cleanup();
  assert.equal(f.delay(), undefined);
});

test('pause and resume continue after the last played cue instead of repeating it', () => {
  const f = fixture();
  f.click('pingpong-auto');
  assert.deepEqual(f.tick(), pin(1));
  f.click('pingpong-auto');
  assert.equal(f.word(), 'ピン');
  assert.equal(f.delay(), undefined);
  f.click('pingpong-auto');
  assert.deepEqual(f.tick(), pon(2));
});

test('manual next still advances the displayed cue and auto then resumes the series', () => {
  const f = fixture();
  f.click('pingpong-next');
  assert.equal(f.word(), 'ポン');
  assert.deepEqual(f.sound(), [1000]);
  f.click('pingpong-auto');
  assert.deepEqual(f.tick(), pan(2));
  assert.deepEqual(f.tick(), pin(3));
});

test('a stopped-before-first-cue round and a reset both start cleanly with pin', () => {
  const f = fixture();
  f.click('pingpong-auto');
  f.click('pingpong-auto');
  f.click('pingpong-auto');
  assert.deepEqual(f.tick(), pin(1));
  f.click('pingpong-next');
  f.click('pingpong-reset');
  assert.equal(f.delay(), undefined);
  assert.equal(f.played(), 1);
  f.click('pingpong-auto');
  assert.equal(f.delay(), 600);
  assert.deepEqual(f.tick(), pin(1));
});

test('fixed tempo and the normal acceleration cap do not change', () => {
  const f = fixture();
  f.click('toggle-accel');
  f.click('pingpong-auto');
  for (let i = 0; i < 12; i++) f.tick();
  assert.equal(f.peak(), '100');
  assert.equal(f.delay(), 600);
  f.click('toggle-accel');
  for (let i = 0; i < 100; i++) f.tick();
  assert.equal(f.peak(), '200');
  assert.equal(f.delay(), 300);
});
