const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = new vm.Script(readFileSync(join(
  process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket', 'js/tools.js'
), 'utf8'));

class Target {
  constructor(attrs = '') {
    this.attrs = attrs;
    this.dataset = Object.fromEntries(Array.from(attrs.matchAll(/data-([a-z-]+)="([^"]+)"/g), m => [
      m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase()), m[2]
    ]));
    this.classes = new Set(attrs.match(/class="([^"]+)"/)?.[1].split(/\s+/) || []);
    this.classList = { add: x => this.classes.add(x), remove: x => this.classes.delete(x) };
    this.isConnected = true;
    this.visible = true;
    this.textContent = attrs.includes('ito-card-masked-') ? '伏せカード' : '';
    this.listeners = new Map();
    this.captures = new Set();
    this.rect = { left: 0, top: 0, right: 90, bottom: 40 };
  }
  addEventListener(type, fn, options = {}) {
    const handlers = this.listeners.get(type) || [];
    handlers.push({ fn, options });
    this.listeners.set(type, handlers);
  }
  emit(type, event = {}) {
    for (const { fn, options } of Array.from(this.listeners.get(type) || [])) {
      if (!options.signal?.aborted) fn({ preventDefault() {}, ...event });
    }
  }
  activeListeners() {
    return Array.from(this.listeners.values()).flat().filter(({options}) => !options.signal?.aborted).length;
  }
  set innerHTML(v) { this.textContent = v.replace(/<[^>]+>/g, ''); }
  get innerHTML() { return this.textContent; }
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) { this.captures.delete(id); }
  getBoundingClientRect() { return this.rect; }
  getClientRects() { return this.visible && this.isConnected ? [this.rect] : []; }
  focus() {}
}
function board(configure = () => {}) {
  let now = 0, nextId = 1, haptics = 0;
  const timers = new Map();
  const window = new Target(), document = new Target();
  const math = Object.create(Math);
  let random = 0;
  math.random = () => (random++ % 100) / 100;
  const context = {
    window, document, AbortController, Math: math,
    Sound: new Proxy({}, { get: (_, k) => () => { if (k === 'hapticLight') haptics++; } }),
    setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, { fn, due: now + ms }); return id; },
    clearTimeout: id => timers.delete(id)
  };
  source.runInNewContext(context);
  const dom = {
    elements: [],
    set innerHTML(html) {
      this.elements.forEach(el => { el.isConnected = false; });
      this.elements = Array.from(html.matchAll(/<(?:button|div|h3|input|small|span)(\s[^>]*?)>/g), m => new Target(m[1]));
    },
    querySelectorAll(sel) {
      return this.elements.filter(el => (
        sel.startsWith('.') ? el.classes.has(sel.slice(1))
          : sel.startsWith('#') ? el.attrs.includes('id="' + sel.slice(1) + '"')
          : sel.startsWith('[data-') ? el.attrs.includes(sel.slice(1, -1) + '=')
          : false
      ));
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  };
  const cleanup = window.GameTools.renderIto(dom, { id:'ito', presets:['動物'] });
  const q = id => dom.querySelector('#' + id);
  configure(dom);
  q('btn-start-ito').emit('click');
  for (let i=0; i<4; i++) {
    assert.ok(q('ito-card-revealed').classes.has('hidden'), 'initial hand-off starts covered');
    q('secret-card-box').emit('click');
    assert.equal(q('ito-card-revealed').classes.has('hidden'), false, 'initial ordinary click is unchanged');
    q('btn-ito-next-person').emit('click');
  }
  const peek = i => dom.querySelectorAll('.btn-ito-peep')[i];
  const mask = i => q('ito-card-masked-' + i);
  const event = (cfg = {}) => ({ pointerId: 7, pointerType: 'mouse', isPrimary: true,
    button: 0, buttons: 1, clientX: 40, clientY: 20, ...cfg });
  const pointer = (i, kind, cfg) => {
    const data = event(cfg);
    window.emit(kind, data); // capture phase
    peek(i)?.emit(kind, data);
  };
  const advance = delta => {
    const until = now + delta;
    let next;
    while ((next = Array.from(timers.entries()).sort((a,b) => a[1].due-b[1].due)[0]) && next[1].due <= until) {
      now = next[1].due;
      timers.delete(next[0]);
      next[1].fn();
    }
    now = until;
  };
  const check = (i, visible) => {
    const value = mask(i).textContent;
    if (visible) assert.match(value, /^数字: [0-9]+$/);
    else assert.equal(value, '伏せカード');
    assert.equal(peek(i).classes.has('btn-warning'), visible);
  };
  return { window, document, dom, q, cleanup, peek, pointer, advance, mask, check,
    haptics: () => haptics, timerCount: () => timers.size };
}

for (const pointerType of ['mouse','touch','pen']) {
  test(pointerType + ' only reveals at 400 ms and hides on release', () => {
    const b = board();
    b.pointer(0,'pointerdown',{pointerType});
    assert.ok(b.peek(0).hasPointerCapture(7));
    b.advance(399);
    b.check(0,false);
    b.advance(1);
    b.check(0,true);
    assert.equal(b.haptics(),1);
    b.pointer(0,'pointerup',{pointerType});
    b.check(0,false);
    assert.equal(b.peek(0).hasPointerCapture(7),false);
    assert.equal(b.window.activeListeners(),0);
    assert.equal(b.document.activeListeners(),0);
  });
}

test('short tap, legacy compatibility and context menu never expose the card', () => {
  const b = board();
  b.pointer(0,'pointerdown');
  b.advance(399);
  b.check(0,false);
  b.pointer(0,'pointerup');
  let contextPrevented = false;
  b.peek(0).emit('contextmenu',{preventDefault(){contextPrevented=true;}});
  b.peek(0).emit('click');
  b.peek(0).emit('mousedown',{cancelable:true});
  b.peek(0).emit('touchstart',{cancelable:true});
  b.advance(500);
  b.check(0,false);
  assert.ok(contextPrevented);
  assert.equal(b.haptics(),0);
});
for (const cancelled of ['pointercancel','lostpointercapture','movement','exit','blur','pagehide','hidden','click','scroll','resize','second-touch','opening']) {
  for (const visible of [false,true]) {
    test(cancelled + ' conceals and cancels when ' + (visible ? 'open' : 'pending'), () => {
      const b = board();
      b.pointer(0,'pointerdown');
      b.advance(visible ? 400 : 200);
      b.check(0,visible);
      switch (cancelled) {
        case 'movement': b.pointer(0,'pointermove',{clientX:53}); break;
        case 'exit': b.pointer(0,'pointermove',{clientY:-1}); break;
        case 'hidden': b.document.hidden=true; b.document.emit('visibilitychange'); break;
        case 'second-touch': b.pointer(1,'pointerdown',{pointerType:'touch',isPrimary:false,pointerId:9}); break;
        case 'opening': b.q('btn-ito-open-cards').emit('click'); break;
        case 'lostpointercapture': b.peek(0).emit(cancelled,{pointerId:7}); break;
        default: cancelled.startsWith('pointer')
          ? b.pointer(0,cancelled)
          : b.window.emit(cancelled);
      }
      b.check(0,false);
      b.advance(800);
      b.check(0,false);
      b.check(1,false);
      assert.equal(b.window.activeListeners(),0);
      assert.equal(b.document.activeListeners(),0);
    });
  }
}

for (const key of [' ', 'Enter']) {
  test('keyboard hold and auto-repeat: ' + JSON.stringify(key), () => {
    const b = board();
    b.peek(0).emit('keydown',{key});
    b.advance(399);
    b.peek(0).emit('keydown',{key,repeat:true});
    b.check(0,false);
    b.advance(1);
    b.check(0,true);
    b.window.emit('keyup',{key:'Other'});
    b.check(0,true);
    b.window.emit('keyup',{key});
    b.check(0,false);
    b.peek(0).emit('keydown',{key,repeat:true});
    b.advance(500);
    b.check(0,false);
    b.peek(0).emit('keydown',{key});
    b.advance(400);
    b.check(0,true);
    b.peek(0).emit('blur');
    b.check(0,false);
  });
}

test('reordering and unmount conceal the old element, even before the DOM is removed', () => {
  const b = board();
  b.pointer(0,'pointerdown');
  b.advance(400);
  b.check(0,true);
  const oldEl = b.mask(0);
  b.dom.querySelectorAll('.btn-move-down')[0].emit('click');
  assert.equal(oldEl.textContent,'伏せカード');
  assert.equal(oldEl.isConnected,false);
  b.check(0,false);
  b.pointer(1,'pointerdown');
  b.advance(400);
  b.check(1,true);
  b.cleanup();
  b.check(1,false);
  assert.equal(b.window.activeListeners(),0);
  assert.equal(b.timerCount(),0);
});

test('capture failure falls back to window release; offscreen/detached or repeat can never open', () => {
  const b = board();
  b.peek(0).setPointerCapture = () => { throw new Error('pointer not capturable'); };
  b.pointer(0,'pointerdown');
  b.advance(400);
  b.check(0,true);
  b.window.emit('pointerup',{pointerId:7});
  b.check(0,false);
  b.pointer(0,'pointerdown');
  b.peek(0).visible = false;
  b.advance(400);
  b.check(0,false);
  b.peek(0).visible = true;
  b.peek(0).emit('keydown',{key:'Enter',repeat:true});
  b.advance(500);
  b.check(0,false);
  assert.equal(b.haptics(),1);
});
