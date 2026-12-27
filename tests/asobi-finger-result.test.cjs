const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const file = path.join(process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket', 'js/quality/tool-fixes.js');
const script = new vm.Script(fs.readFileSync(file, 'utf8'));
const p = (identifier, clientX = 80 + identifier * 70, clientY = 180) => ({ identifier, clientX, clientY });
const chosen = (n, count) => n + '人から ' + count + '人 を決定';

function createBoard(pickCount = 1) {
  const handlers = new Map();
  const timerMap = new Map();
  const shots = [];
  const toasts = [];
  const math = Object.create(Math);
  let frame, ticks = 0, now = 1000, timerId = 0, frameId = 0;
  const rect = { left: 0, top: 0, width: 460, height: 400 };
  const GameTools = {};
  const area = {
    getBoundingClientRect: () => rect,
    addEventListener: (kind, fn) => handlers.set(kind, fn)
  };
  const stage = {
    classList: { add: () => { stage.hidden = true; }, remove: () => { stage.hidden = false; } },
    hidden: false
  };
  const ctx = new Proxy({}, {
    get(_, key) {
      if (key === 'measureText') return text => ({ width: text.length * 8 });
      if (key === 'fillText') return (text, x, y) => shots.push({ text, x, y });
      return () => {};
    },
  });
  const canvas = { getContext: () => ctx, getBoundingClientRect: () => rect };
  const buttons = [1,2].map(n => ({
    setAttribute(key, value) { this[key] = value; }, dataset: { pick:n }, classList: { toggle() {} },
    addEventListener(kind, fn) { this[kind] = fn; },
  }));
  const container = {
    querySelector: sel => ({ '#touch-area': area, '#roulette-canvas': canvas, '#roulette-overlay': stage }[sel]),
    querySelectorAll: () => buttons,
  };
  math.random = () => [0.02,0.63][ticks++ % 2];
  script.runInNewContext({
    GameTools, Math: math, Date: { now: () => now },
    Sound: { playClick(){},playTick(){}, playFanfare(){} },
    Toast: { success: value => toasts.push(value) },
    window: { addEventListener(){},removeEventListener(){} },
    setTimeout(fn, ms) { timerMap.set(++timerId, { fn, at: now + ms }); return timerId; },
    clearTimeout: id => timerMap.delete(id),
    requestAnimationFrame: fn => { frame = fn; return ++frameId; },
    cancelAnimationFrame: () => { frame = null; },
  });
  const cleanup = GameTools.renderFingerRoulette(container);
  buttons[pickCount - 1].click({ stopPropagation(){} });
  assert.equal(buttons[pickCount - 1]['aria-pressed'], 'true');
  return {
    cleanup, toasts,
    touch(kind, ...touches) { handlers.get(kind)({ target: {closest: () => null}, touches, preventDefault(){} }); },
    click(x,y) { handlers.get('click')({target:{closest:()=>null},detail:1,clientX:x,clientY:y}); },
    step(ms = 0) {
      const end = now + ms;
      let next;
      while ((next = [...timerMap].sort((a,b) => a[1].at - b[1].at)[0]) && next[1].at <= end) {
        timerMap.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
      shots.length = 0;
      frame?.();
      return shots.map(x => ({...x}));
    },
    hidden: () => stage.hidden,
  };
}
for (const pick of [1,2]) {
  test('keeps ' + pick + ' selected positions and the final count when the first winner lifts', () => {
    const b = createBoard(pick);
    b.touch('touchstart', p(1), p(2), p(3));
    const before = b.step(2200);
    assert.equal(before.at(-1).text, chosen(3,pick));
    assert.equal(before.filter(r=>r.text==='決定').length,pick);
    b.touch('touchend', p(2), p(3));
    assert.deepEqual(b.step(), before);
    b.touch('touchmove', p(2), p(3, 260, 240));
    assert.deepEqual(b.step(), before);
    b.touch('touchstart', p(2), p(3), p(4));
    assert.deepEqual(b.step(2200), before);
    assert.equal(b.toasts.length,1);
    b.touch('touchcancel');
    assert.deepEqual(b.step(), []);
    assert.equal(b.hidden(),false);
    b.touch('touchstart', p(4), p(5));
    assert.equal(b.step(2200).at(-1).text, chosen(2,pick));
    assert.equal(b.toasts.length,2);
  });
}

test('lifting before the draw still cancels and never retains a finished result', () => {
  const b = createBoard();
  b.touch('touchstart', p(1),p(2));
  b.step(2199);
  b.touch('touchend', p(2));
  assert.match(b.step(2200).at(-1).text, /^1人配置中/);
  assert.equal(b.toasts.length, 0);
  b.touch('touchstart', p(2),p(3));
  assert.equal(b.step(2200).at(-1).text, chosen(2,1));
});

test('desktop click starts and resets the same result as before', () => {
  const b = createBoard();
  b.click(100,180);
  b.click(230,180);
  assert.equal(b.step(2200).at(-1).text, chosen(2,1));
  b.click(230,180);
  assert.deepEqual(b.step(), []);
  assert.equal(b.hidden(),false);
  assert.equal(b.toasts.length,1);
});
