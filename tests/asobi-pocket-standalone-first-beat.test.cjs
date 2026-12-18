'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const site = path.join(__dirname, '../my-webservice/asobi-pocket/js');
const src = (name) => readFileSync(path.join(site, name), 'utf8');
const renderer = src('game-result.js') + '\n' + src('tools.js') + '\nthis.tools = GameTools;';

function setup(id, mode) {
  let html = '';
  let seq = 0;
  const calls = new Map();
  const intervals = new Map();
  const cue = [];
  const updated = new Map();
  const elem = (id, dataset = {}) => ({
    dataset, addEventListener(type,cb) {
      if(type!=='click') return;
      calls.set(id,cb);
    },
    set textContent(text) { updated.set(id,text); },
    set className(_) {}
  });
  const container = {
    addEventListener() {}, removeEventListener() {},
    set innerHTML(v) { html=v;calls.clear();updated.clear(); },
    querySelector(q) { return html.includes('id="'+q.slice(1)+'"')?elem(q):null; },
    querySelectorAll(q) {
      if (q==='[data-sound-hint]') return [];
      const attr=q.slice(1,-1);
      return [...html.matchAll(new RegExp(attr+'="([^"]+)"','g'))].map(m=>elem(
        attr+'='+m[1],{
          subtab:m[1],bananaBpm:m[1],doremiBpm:m[1]
        }
      ));
    }
  };
  const ctx=vm.createContext({
    Sound: new Proxy({}, {get:(_s,key) => (...args) => { if(key==='playTick')cue.push(args[0]); }}),
    window: { addEventListener() {}, removeEventListener() {}, SafeTimer: {
      setInterval(cb,ms) { const id=++seq; intervals.set(id,{cb,ms}); return id; },
      clearInterval(id) { intervals.delete(id); },
    } }
  });
  vm.runInContext(renderer,ctx);
  ctx.tools.renderRhythmBox(container,{id,subTab:mode,presets:[]});
  const click = (select) => { assert.ok(calls.has(select), select);calls.get(select)(); };
  const text = (select) => updated.get(select)??html.match(new RegExp('id="'+select.slice(1)+'"[^>]*>\\s*([^<]+)<'))?.[1]?.trim();
  const tick=()=>{assert.equal(intervals.size,1);[...intervals.values()][0].cb();};
  return {click,text,tick,cue,duration:()=>[...intervals.values()].map(t=>t.ms),read:()=>html};
}

for (const [id, mode, control, cue, second, bpm, css] of [
  ['magical-banana','magical-banana','banana',1000,1000,90,'banana-beat-box active-clap'],
  ['doremi-song','doremi','doremi',1200,800,100,'doremi-beat-box active-beat'],
]) {
  test('standalone first cue is not replaced by generic text: ' + id, () => {
    const p=setup(id,mode);
    const toggle='#btn-toggle-'+control, indicator='#'+control+'-beat-indicator';
    assert.match(p.text(indicator),/スタート/);
    p.click(toggle);
    assert.deepEqual(p.cue,[cue]);
    assert.deepEqual(p.duration(),[60/bpm*1000]);
    assert.equal(p.text(indicator),'1拍目（パン）');
    assert.ok(p.read().includes('class="'+css+'"'));
    p.tick();
    assert.deepEqual(p.cue,[cue,second]);
    assert.match(p.text(indicator),/^2拍目/);
    p.click(toggle);
    assert.match(p.text(indicator),/スタート/);
    assert.deepEqual(p.duration(),[]);
  });
}

test('hub and different submode on standalone retain their previous rendering', () => {
  for(const [id,first,second,prompt] of [
    ['rhythm-box','yamanote','magical-banana',/リズムに合わせて連想/],
    ['rhythm-box','yamanote','doremi',/テンポを刻み中/],
    ['magical-banana','magical-banana','doremi',/テンポを刻み中/],
    ['doremi-song','doremi','magical-banana',/リズムに合わせて連想/],
  ]){
    const p=setup(id,first);
    const mode=second==='doremi'?'doremi':'banana';
    p.click('data-subtab='+second);
    p.click('#btn-toggle-'+mode);
    assert.match(p.text('#'+mode+'-beat-indicator'),prompt);
    assert.equal(p.cue.length,1);
  }
});
