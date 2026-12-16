const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const file = process.env.HIGHLOW_SOURCE || 'my-webservice/asobi-pocket/js/tools.js';
const source = readFileSync(file, 'utf8');

function setup() {
  let rolls = 0;
  const sounds = [];
  const math = Object.create(Math);
  math.random = () => { rolls++; return 0.74; };
  const ctx = { Math: math, Sound: new Proxy({}, { get: (_, key) => () => sounds.push(key) }) };
  ctx.window = ctx;
  runInNewContext(source, ctx);
  const element = (dataset = {}) => ({
    dataset,
    valueAsNumber: NaN,
    addEventListener(kind, callback) { this[kind] = callback; },
    focus() {},
  });
  const board = {
    set innerHTML(markup) {
      this.markup = markup;
      this.elements = new Map([...markup.matchAll(/\bid="([^"]+)"/g)].map(([,id]) => ['#' + id, element()]));
      this.ranges = [...markup.matchAll(/data-range="(1000?)"/g)].map(([,range]) => element({ range }));
    },
    querySelector(selector) { return this.elements.get(selector) || null; },
    querySelectorAll(selector) { assert.equal(selector, '[data-range]'); return this.ranges; },
  };
  ctx.GameTools.renderHighLow(board, {});
  const guess = value => { board.querySelector('#input-highlow-guess').valueAsNumber = value; board.querySelector('#highlow-form').submit({ preventDefault() {} }); };
  const pick = range => board.ranges.find(b => Number(b.dataset.range) === range).click();
  return { board, guess, pick, rolls: () => rolls, sounds };
}

test('アクティブの難易度を押しても、進行・入力途中の数字・乱数を保持する', () => {
  const { board, guess, pick, rolls, sounds } = setup();
  guess(50);
  assert.match(board.markup, /51 〜 100/);
  const before = board.querySelector('#input-highlow-guess');
  before.valueAsNumber=68;
  const count=sounds.length;
  pick(100);
  assert.equal(board.querySelector('#input-highlow-guess'),before);
  assert.equal(before.valueAsNumber,68);
  assert.match(board.markup, /コール回数: 1回/);
  assert.equal(rolls(),1);
  assert.equal(sounds.length,count);
  guess(75);
  assert.match(board.markup, /正解！/);
});

test('別の難易度だけ新しい問題を引き、同じ範囲の再押下では結果を保持する', () => {
  const { board, guess, pick, rolls } = setup();
  pick(1000);
  assert.equal(rolls(),2);
  assert.match(board.markup, /1 〜 1000/);
  guess(741);
  assert.match(board.markup, /正解！/);
  pick(1000);
  assert.match(board.markup, /正解！/);
  assert.equal(rolls(),2);
  board.querySelector('#btn-highlow-restart').click();
  assert.equal(rolls(),3);
  assert.match(board.markup, /コール回数: 0回/);
});
