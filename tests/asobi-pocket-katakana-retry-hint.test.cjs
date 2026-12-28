'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const site = path.join(__dirname, '../my-webservice/asobi-pocket/js');
const src = (name) => readFileSync(path.join(site, name), 'utf8');
const renderer = src('game-result.js') + '\n' + src('tools.js') + '\nthis.tools = GameTools; this.timerClass = GameTimer;';

function setup() {
  let html = '';
  let now = 1000;
  let seq = 0;
  const callbacks = new Map();
  const pending = new Map();
  const container = {
    set innerHTML(v) { html = v; callbacks.clear(); },
    querySelector(q) {
      return html.includes('id="' + q.slice(1) + '"')
        ? { addEventListener(type, cb) { assert.equal(type,'click'); callbacks.set(q,cb); } }
        : null;
    }
  };
  const ctx=vm.createContext({
    Date: {now:()=>now},
    Sound: new Proxy({}, {get:() => () => {}}), Toast: {warning() {}},
    window: { SafeTimer: {
      setTimeout(cb) { const id=++seq; pending.set(id,cb); return id; },
      clearTimeout(id) { pending.delete(id); },
    } }
  });
  vm.runInContext(renderer,ctx);
  ctx.tools.renderKatakanaBan(container, {presets:[{word:'カメラ',hint:'写真を撮る道具'},{word:'トマト',hint:'赤い野菜'}]});
  const click = (q) => { assert.ok(callbacks.has(q),q); callbacks.get(q)(); };
  const clueOpen = () => html.match(/id="btn-kata-hint"[^>]* aria-expanded="([^"]+)"/)?.[1] === 'true';
  const expiry=()=>{const tm=ctx.timerClass.activeTimer;assert.ok(tm);now=tm.deadline;tm.tick();};
  return { click, clueOpen, expiry, pending:()=>pending.size, read:()=>html };
}

test('timeout retry hides an open clue and does not alter initial score, time or clue control', () => {
  const p=setup();
  p.click('#btn-kata-timer');
  p.click('#btn-kata-correct');
  p.click('#btn-kata-fail');
  p.click('#btn-kata-hint'); assert.equal(p.clueOpen(),true);
  p.expiry(); assert.match(p.read(),/1 問正解/); assert.equal(p.pending(),0);
  p.click('#btn-katakana-retry');
  assert.equal(p.clueOpen(),false);
  assert.doesNotMatch(p.read(),/katakana-subhint/);
  assert.match(p.read(),/正解数:<\/span> <strong>0<\/strong>/);
  assert.match(p.read(),/残り 60秒/);
  assert.doesNotMatch(p.read(),/katakana-target-word/);
  p.click('#btn-kata-timer');
  p.click('#btn-kata-hint'); assert.equal(p.clueOpen(),true);
});

test('ordinary Pass and Reset continue to close hints', () => {
  const p=setup();
  p.click('#btn-kata-timer');
  p.click('#btn-kata-hint'); p.click('#btn-kata-pass'); assert.equal(p.clueOpen(),false);
  p.click('#btn-kata-hint'); p.click('#btn-kata-reset'); assert.equal(p.clueOpen(),false);
  assert.equal(p.pending(),0);
});
