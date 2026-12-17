const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const app = process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket';
const source = new vm.Script(fs.readFileSync(path.join(app, 'js/tools.js'), 'utf8'), { filename: 'js/tools.js' });
const results = new vm.Script(fs.readFileSync(path.join(app, 'js/game-result.js'), 'utf8'), { filename: 'js/game-result.js' });

function play() {
  let elements = new Map(), presets, now = 0, nextId = 0, active = new Map(), stamps = 0;
  function element(attrs = '') {
    const classes = new Set((attrs.match(/\bclass="([^"]+)"/)?.[1] || '').split(/\s+/));
    return {
      value: '', textContent: '', open: /\sopen(?:\s|$)/.test(attrs), dataset: { timerSec: attrs.match(/\bdata-timer-sec="(\d+)"/)?.[1] },
      classList: {
        contains: value => classes.has(value),
        add: value => classes.add(value),
        toggle(value, force) { if (force) classes.add(value); else classes.delete(value); },
      },
      addEventListener(name, handler) { this[name] = handler; },
      focus() {},
    };
  }
  const container = {
    set innerHTML(html) {
      elements = new Map([...html.matchAll(/<[\w-]+(\s[^>]*\bid="([^"]+)"[^>]*)>/g)].map(([, attrs, id]) => ['#' + id, element(attrs)]));
      for (const id of ['word-chain-timer', 'chain-word-list', 'btn-timer-toggle']) {
        elements.get('#' + id).textContent = html.match(new RegExp('id="' + id + '"[^>]*>([^<]*)<'))?.[1].trim() || '';
      }
      const result = elements.get('#word-chain-result');
      if (result) result.remove = () => elements.delete('#word-chain-result');
      presets = [...html.matchAll(/<button(\s[^>]*\bdata-timer-sec="\d+"[^>]*)>/g)].map(([, attrs]) => element(attrs));
    },
    querySelector: selector => elements.get(selector) ?? null,
    querySelectorAll: selector => selector === '[data-timer-sec]' ? presets : [],
  };
  const window = { StampRally: { markPlayed() { stamps++; } } };
  const ctx = vm.createContext({
    window, Date: { now: () => now },
    Sound: new Proxy({}, { get: () => () => {} }),
    Toast: { warning() {} },
    setInterval(callback, delay) { active.set(++nextId, { callback, delay, at: now + delay }); return nextId; },
    clearInterval(id) { active.delete(id); },
  });
  results.runInContext(ctx);
  source.runInContext(ctx);
  const clean = window.GameTools.renderWordChain(container, { id: 'word-chain-limit', presets: ['3文字固定'] });
  const get = id => container.querySelector('#' + id);
  return {
    get, clean,
    preset(seconds) { presets.find(el => Number(el.dataset.timerSec) === seconds).click(); },
    presetClasses: () => presets.filter(el => el.classList.contains('active')).map(el => Number(el.dataset.timerSec)),
    tick(ms) {
      const target = now + ms;
      for (;;) {
        const next = [...active.values()].sort((a,b) => a.at-b.at)[0];
        if (!next || next.at > target) break;
        now = next.at;
        next.at += next.delay;
        next.callback();
      }
      now = target;
    },
    count: () => active.size,
    timesUp: () => stamps,
    record(word) { get('chain-word').value = word; get('chain-word-form').submit({ preventDefault() {} }); },
  };
}

test('Selecting any inactive preset retains the existing field, unsubmitted text and remembered words', () => {
  const b = play();
  b.record('りす');
  const field = b.get('chain-word');
  const log = b.get('chain-word-details');
  field.value = 'すいか';
  log.open = true;
  for (const time of [10, 3, 5, 5]) {
    b.preset(time);
    assert.equal(b.get('chain-word'), field);
    assert.equal(b.get('chain-word-details'), log);
    assert.equal(field.value, 'すいか');
    assert.equal(b.get('chain-word-list').textContent, 'りす');
    assert.equal(b.get('word-chain-timer').textContent, time + '秒');
    assert.deepEqual(b.presetClasses(), [time]);
    assert.equal(b.count(), 0);
  }
});

test('Switching a running timer resets its deadline, not the typed text, and leaves only one timeout', () => {
  const b = play();
  const field = b.get('chain-word');
  field.value = '保留';
  b.get('btn-timer-toggle').click();
  b.tick(4000);
  assert.equal(b.get('word-chain-timer').textContent, '1秒');
  b.preset(10);
  assert.equal(b.get('chain-word'), field);
  assert.equal(field.value, '保留');
  assert.equal(b.get('word-chain-timer').textContent, '10秒');
  assert.equal(b.count(), 1);
  b.tick(1000); // Would have hit the earlier 5s deadline.
  assert.equal(b.get('word-chain-timer').textContent, '9秒');
  assert.equal(b.get('word-chain-result'), null);
  b.tick(8999);
  assert.equal(b.timesUp(), 0);
  b.tick(1);
  assert.ok(b.get('word-chain-result'));
  assert.equal(b.timesUp(), 1);
  assert.equal(b.count(), 0);
  b.tick(10000);
  assert.equal(b.timesUp(), 1);
});

test('Submitting a new word or clearing history keeps its existing intentional reset behavior', () => {
  const b = play();
  b.record('りす');
  b.get('chain-word').value = 'すいか';
  b.preset(10);
  b.get('chain-word-form').submit({ preventDefault() {} });
  assert.equal(b.get('chain-word').value, '');
  assert.equal(b.get('chain-word-list').textContent, 'りす → すいか');
  b.get('chain-word').value = 'かめ';
  b.get('chain-clear').click();
  assert.equal(b.get('chain-word').value, '');
  assert.equal(b.get('chain-word-list').textContent, '');
});
