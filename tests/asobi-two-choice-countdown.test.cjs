const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = path.join(process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket', 'js/tools.js');
const source = new vm.Script(fs.readFileSync(file, 'utf8'), { filename: 'js/tools.js' });
function play(kind) {
  const callbacks = new Map();
  const stamps = [];
  const effects = [];
  let now = 0, seq = 0, renders = 0, html = '', elements;
  const window = { StampRally: { markPlayed(id) { stamps.push(id); } } };
  const container = {
    set innerHTML(next) {
      html = next;
      renders++;
      elements = Array.from(html.matchAll(/<(?:button|div)(\s[^>]+)>/g), ([_, attrs]) => ({
        attrs, dataset: { talkmode: attrs.match(/data-talkmode="([^"]+)"/)?.[1] },
        addEventListener(name, cb) { this['on' + name] = cb; },
        innerHTML: attrs.includes('id="choice-countdown-box"') ? '「せーの」で全員一斉に指差し' : '',
      }));
    },
    querySelectorAll(sel) { return elements.filter(el => el.attrs.includes(sel.slice(1, -1) + '=')); },
    querySelector(sel) { return elements.find(el => el.attrs.includes('id="' + sel.slice(1) + '"')) || null; },
  };
  function tick(ms) {
    const end = now + ms;
    for (;;) {
      const next = Array.from(callbacks.values()).sort((a, b) => a.time - b.time)[0];
      if (!next || next.time > end) break;
      now = next.time;
      next.time += next.period;
      next.fn();
    }
    now = end;
  }
  const games = [
    { id: 'two-choices', presets: [{ a: '山', b: '海' }, { a: '冬', b: '夏' }] },
    { id: 'talk-gacha', presets: [{ q: '空は何色？', category: 'ライト' }] },
  ];
  source.runInNewContext({
    window, GAMES_DATA: games,
    Sound: new Proxy({}, { get: (_, method) => (...args) => effects.push([method, args]) }),
    setInterval(fn, period) { callbacks.set(++seq, { fn, period, time: now + period }); return seq; },
    clearInterval(id) { callbacks.delete(id); },
  });
  const isTalk = kind === 'talk-gacha';
  const cleanup = isTalk
    ? window.GameTools.renderTalkGacha(container, games[1])
    : window.GameTools.renderTwoChoices(container, games[0]);
  function mode(value) { container.querySelectorAll('[data-talkmode]').find(el => el.dataset.talkmode === value).onclick(); }
  if (isTalk) mode('choices');
  return {
    mode, tick, cleanup, stamps,
    terminalEffects: () => effects.map(e => e[0]).filter(method => ['playJajan', 'hapticMedium'].includes(method)),
    renderCount: () => renders, activeTimers: () => callbacks.size,
    click(id) { container.querySelector('#' + id).onclick(); },
    start() { this.click('btn-choice-countdown'); },
    next() { this.click(isTalk ? 'btn-choice-next' : 'btn-next-choice'); },
    text() {
      const display = isTalk
        ? html.split('class="countdown-display my-2">')[1].split('<div class="flex gap-2 mt-3"')[0]
        : container.querySelector('#choice-countdown-box').innerHTML;
      return display.replace(/<[^>]+>/g, '').trim();
    },
    html: () => html,
  };
}
const final = 'せーの、指差し！';
for (const kind of ['two-choices', 'talk-gacha']) {
  for (const elapsed of [0, 799, 2399]) {
    test(kind + ': redraw after ' + elapsed + 'ms cancels old cue and can start a fresh countdown', () => {
      const board = play(kind);
      board.start();
      board.tick(elapsed);
      assert.equal(board.activeTimers(), 1);
      board.next();
      assert.equal(board.activeTimers(), 0);
      assert.match(board.text(), /一斉に指差し/);
      const count = board.renderCount();
      board.tick(3000);
      assert.deepEqual(board.stamps, []);
      assert.deepEqual(board.terminalEffects(), []);
      assert.equal(board.renderCount(), count);
      assert.match(board.text(), /一斉に指差し/);
      board.start();
      assert.equal(board.text(), '3');
      board.tick(2399);
      assert.equal(board.text(), '1');
      assert.deepEqual(board.terminalEffects(), []);
      board.tick(1);
      assert.equal(board.text(), final);
      board.tick(2400);
      assert.deepEqual(board.terminalEffects(), ['playJajan', 'hapticMedium']);
      assert.deepEqual(board.stamps, kind === 'two-choices' ? [kind] : [kind,'two-choices']);
    });
  }

  test(kind + ': an unmounted tool never finishes its old countdown', () => {
    const board = play(kind);
    board.start();
    board.tick(799);
    board.cleanup();
    board.tick(2000);
    assert.deepEqual(board.stamps, []);
    assert.equal(board.activeTimers(), 0);
  });
}

test('talk gacha: same mode retains timer; actual switch stops it while preserving the question and votes', () => {
  const board = play('talk-gacha');
  board.click('btn-vote-a');
  board.start();
  board.tick(800);
  board.mode('choices');
  assert.equal(board.text(), '2');
  assert.equal(board.activeTimers(), 1);
  board.mode('gacha');
  assert.match(board.html(), /空は何色？/);
  assert.equal(board.activeTimers(), 0);
  const count = board.renderCount();
  board.tick(2400);
  assert.equal(board.renderCount(), count, 'no background rerender replaces active gacha controls');
  assert.deepEqual(board.stamps, []);
  board.mode('choices');
  assert.match(board.html(), /投票 \(1\)/);
  assert.match(board.html(), /山/);
  assert.match(board.html(), /海/);
  assert.match(board.text(), /一斉に指差し/);
  board.start();
  board.tick(2400);
  assert.equal(board.text(), final);
  board.mode('gacha');
  board.mode('choices');
  assert.equal(board.text(), final, 'switching does not erase a completed result');
});

test('standalone keeps repeat-countdown taps from double-triggering as before', () => {
  const b = play('two-choices');
  b.start();
  b.tick(799);
  b.start();
  b.tick(1601);
  assert.deepEqual(b.stamps, ['two-choices']);
  b.tick(800);
  assert.deepEqual(b.terminalEffects(), ['playJajan','hapticMedium']);
});

test('talk gacha keeps deliberate countdown restart as before', () => {
  const b = play('talk-gacha');
  b.start();
  b.tick(799);
  b.start();
  assert.equal(b.activeTimers(), 1);
  b.tick(2399);
  assert.deepEqual(b.stamps, []);
  b.tick(1);
  assert.deepEqual(b.stamps, ['talk-gacha','two-choices']);
});
