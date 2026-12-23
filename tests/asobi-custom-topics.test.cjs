'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {test}=require('node:test');
const path=resolve(process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket');
const read=f=>readFileSync(join(path,f),'utf8').replace(/\r\n/g,'\n');
const sources={app:read('js/app.js'),tools:read('js/tools.js'),contract:read('js/quality/data-contract.js'),games:read('data/games.js'),result:read('js/game-result.js'),fixes:read('js/quality/tool-fixes.js')};

function makeTopicsHarness(sources,{random=0}={}){
 function block(source, start, end) {
   const first=source.indexOf(start), last=source.indexOf(end,first+start.length);
   if(first<0||last<0)throw Error('Pinned fixture marker not found: '+start);
   return source.slice(first,last);
 }
 const games=new Function(sources.games+'\nreturn GAMES_DATA;')();
 const game=id=>{const g=games.find(g=>g.id===id);if(!g)throw Error('Unknown game '+id);return g;};
 const storage=new Map();
 const Storage={
   get(key,value){return storage.has(key)?JSON.parse(storage.get(key)):value;},
   set(key,value){storage.set(key,JSON.stringify(value));},
 };
 const window={addEventListener(){},removeEventListener(){}};
 new Function('Storage','window',block(sources.app,'  const sameCustomTopic = ','\n\n  // 万能ミニスコアボード'))(Storage,window);
 const sound=new Proxy({ isMuted:true },{get(o,key){return o[key]??(()=>{});}});
 const math=Object.create(Math);math.random=()=>random;
 const gameResult=new Function(block(sources.result,'  function splitRhythmBoxTopics(', '\n\n  /**')+'\nreturn {splitRhythmBoxTopics};')();
 new Function('window','GAMES_DATA','Sound','Math','GameResult',sources.tools)(window,games,sound,math,gameResult);
 new Function('GameTools',block(sources.fixes,'  GameTools.renderYamanote =','\n  };')+'\n  };')(window.GameTools);
 const normalizer=block(sources.contract,'  const presetText = (item) => {','\n  };')+'\n  };';
 new Function('GameTools',normalizer+'\n'+block(sources.contract,'    const originalTalkGacha =','\n\n    GameTools.renderBatsuRoulette'))(window.GameTools);

 function board(id){
   let html='', elements=[];
   function getElements(next){
     return [...next.matchAll(/<(?:button|input|div)(\s[^>]+)>/g)].map(([,attrs])=>{
       const dataset={};
       for(const m of attrs.matchAll(/data-([a-z-]+)(?:="([^"]*)")?/g))dataset[m[1].replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=m[2]??'';
       return { id:attrs.match(/\sid="([^"]+)"/)?.[1]??'', attrs, dataset, classList:{toggle(){}},
         addEventListener(name, cb){this['on'+name]=cb;} };
     });
   }
   const container={
     set innerHTML(next){html=next;elements=getElements(next);},
     querySelector(sel){return elements.find(e=>e.id===sel.slice(1))??null;},
     querySelectorAll(sel){
       if(sel==='.btn-filter-tag')return elements.filter(e=>e.attrs.includes('data-cat='));
       if(sel.startsWith('['))return elements.filter(e=>e.attrs.includes(sel.slice(1,-1)));
       return [];
     },
     addEventListener(){},removeEventListener(){},
   };
   const renderer={ 'talk-gacha':'renderTalkGacha', 'rhythm-box':'renderRhythmBox',
     'yamanote-game':'renderYamanote', 'magical-banana':'renderMagicalBanana' }[id];
   if(!renderer)throw Error('Unsupported test board '+id);
   const cleanup=window.GameTools[renderer](container,game(id));
   function next(type){
     let c;
     if (type==='talk') c=container.querySelector('#btn-spin-gacha');
     if (type==='yam') c=container.querySelector('#btn-next-yamanote-topic');
     if (type==='banana') c=container.querySelector('#btn-next-banana-word');
     if (!c?.onclick)throw Error('Missing authored action '+type);
     c.onclick();
   }
   const find=(pattern)=>html.match(pattern)?.[1]?.trim()??'';
   function shown(type){
     if(type==='talk')return find(/<div class="gacha-text">([\s\S]*?)<\/div>/);
     if(type==='yam')return find(/<div class="topic-text font-bold text-lg">([\s\S]*?)<\/div>/);
     if(type==='banana')return find(/<div class="font-black text-2xl text-warning my-1">([\s\S]*?)<\/div>/);
   }
   return {next,shown,click(el){const btn=container.querySelector('#'+el);if(!btn?.onclick)throw Error('Missing '+el);btn.onclick();},
     set(attr,value){const button=container.querySelectorAll(attr==='cat'?'.btn-filter-tag':'[data-'+attr+']').find(e=>e.dataset[attr]===value);if(!button?.onclick)throw Error(attr+' '+value);button.onclick();},
     html:()=>html, cleanup };
 }
 return {board,game,save(id,value,index=null,expected){return window.TopicManager.addCustomTopic(id,value,index,expected);},get(id){return window.TopicManager.getCustomTopics(id);},remove(id,index,expected){return window.TopicManager.removeCustomTopic(id,index,expected);},
  snapshot(){return JSON.parse(storage.get('asobi_custom_topics')||'{}');}};
}

const tests=[
  ["talk storage and full All cycle return the saved single question",(src, a)=>{
   const h=makeTopicsHarness(src);a.equal(h.save('talk-gacha','  検査用：次の休日に見たい景色は？  '),true);
   a.deepEqual(h.get('talk-gacha'),['検査用：次の休日に見たい景色は？']);
   const b=h.board('talk-gacha');const values=[b.shown('talk')];const n=h.game('talk-gacha').presets.length;
   for(let i=0;i<n;i++){b.next('talk');values.push(b.shown('talk'));}
   a.equal(values.filter(x=>x==='検査用：次の休日に見たい景色は？').length,1);
   a.ok(values.every(Boolean));
 }],
  ["custom free text never pollutes a named talk category or the choice ballots",(src,a)=>{
   const h=makeTopicsHarness(src);h.save('talk-gacha','検査用 質問だけ VS 選択肢ではない');
   const b=h.board('talk-gacha');b.set('cat','ライト');
   const authored=new Set(h.game('talk-gacha').presets.filter(p=>p.category==='ライト').map(p=>p.q));
   for(let i=0;i<10;i++){a.ok(authored.has(b.shown('talk')));b.next('talk');}
   b.set('talkmode','choices');a.ok(b.html().includes('btn-vote-a'));a.ok(b.html().includes('btn-vote-b'));
   for(let i=0;i<5;i++){a.ok(!b.html().includes('検査用 質問だけ'));b.click('btn-choice-next');}
 }],
  ["talk removes an unconsumed deleted custom question before the next draw",(src,a)=>{
   const h=makeTopicsHarness(src);h.save('talk-gacha','消した質問');
   const b=h.board('talk-gacha');a.ok(b.shown('talk')!=='消した質問');
   h.remove('talk-gacha',0);a.deepEqual(h.get('talk-gacha'),[]);
   for(let i=0;i<=h.game('talk-gacha').presets.length;i++){b.next('talk');a.ok(b.shown('talk')!=='消した質問');}
 }],
  ["talk addition after shuffling enters the next refreshed deck and masks HTML in visible card",(src,a)=>{
   const h=makeTopicsHarness(src);const b=h.board('talk-gacha');h.save('talk-gacha','<分類のない質問> & 検査');
   const values=[];for(let i=0;i<=h.game('talk-gacha').presets.length;i++){b.next('talk');values.push(b.shown('talk'));}
   a.equal(values.filter(x=>x==='&lt;分類のない質問&gt; &amp; 検査').length,1);
 }],
  ["standalone yamanote storage makes the saved topic appear exactly once in one cycle",(src,a)=>{
   const h=makeTopicsHarness(src);h.save('yamanote-game','検査用：研究室にある道具');
   a.deepEqual(h.get('yamanote-game'),['検査用：研究室にある道具']);
   const b=h.board('yamanote-game');const vals=[b.shown('yam')];
   for(let i=0;i<h.game('yamanote-game').presets.length;i++){b.next('yam');vals.push(b.shown('yam'));}
   a.equal(vals.filter(x=>x==='検査用：研究室にある道具').length,1);a.ok(vals.every(Boolean));
 }],
  ["same yamanote wording stays out of rhythm parent, banana and doremi",(src,a)=>{
   const h=makeTopicsHarness(src);h.save('yamanote-game','混ぜない旧山手線');h.save('rhythm-box','分類のない親リズム');
   const parent=h.board('rhythm-box'); const n=h.game('yamanote-game').presets.length+2;
   for(let i=0;i<n;i++){a.ok(!/混ぜない旧山手線|分類のない親リズム/.test(parent.shown('yam')));parent.next('yam');}
   const stand=h.board('yamanote-game');stand.set('subtab','magical-banana');
   for(let i=0;i<5;i++){a.ok(!/混ぜない旧山手線|分類のない親リズム/.test(stand.shown('banana')));stand.next('banana');}
   stand.set('subtab','doremi');a.ok(stand.html().includes('btn-play-doremi-tone'));a.ok(!stand.html().includes('混ぜない旧山手線'));
   a.deepEqual(h.snapshot(),{'yamanote-game':['混ぜない旧山手線'],'rhythm-box':['分類のない親リズム']});
 }],
  ["standalone yamanote deletion evicts the old dedicated deck without migrating storage keys",(src,a)=>{
   const h=makeTopicsHarness(src);h.save('yamanote-game','消した山手線');h.save('yamanote-game','残した山手線');const b=h.board('yamanote-game');
   h.remove('yamanote-game',0);
   const kept=[];
   for(let i=0;i<=h.game('yamanote-game').presets.length;i++){b.next('yam');a.ok(b.shown('yam')!=='消した山手線');kept.push(b.shown('yam'));}
   a.equal(kept.filter(x=>x==='残した山手線').length,1);
   a.deepEqual(h.snapshot(),{'yamanote-game':['残した山手線']});
 }],
  ["the already-existing legacy rhythm-yamanote topic still draws in the parent",(src,a)=>{
   const h=makeTopicsHarness(src);h.save('rhythm-yamanote','既存内部キーの題');const b=h.board('rhythm-box');
   const vals=[b.shown('yam')];for(let i=0;i<h.game('yamanote-game').presets.length;i++){b.next('yam');vals.push(b.shown('yam'));}
   a.equal(vals.filter(x=>x==='既存内部キーの題').length,1);
 }],
  ["with no saved texts, known questions and the built-in yamanote sequence stay available",(src,a)=>{
   const h=makeTopicsHarness(src);const b=h.board('talk-gacha');a.ok(h.game('talk-gacha').presets.some(p=>p.q===b.shown('talk')));
   const y=h.board('yamanote-game');const vals=[y.shown('yam')];
   for(let i=1;i<h.game('yamanote-game').presets.length;i++){y.next('yam');vals.push(y.shown('yam'));}
   a.ok(h.game('yamanote-game').presets.every(p=>vals.includes(p.text||p)));a.deepEqual(h.snapshot(),{});
 }],
  ["soft-mission renderer remains the existing safe built-in pool",(src,a)=>{
   const s=src.contract.match(/GameTools\.renderBatsuRoulette = function renderSafeBatsuRoulette[\s\S]+?^    \};$/m)?.[0] ?? '';
   a.ok(s.includes('SAFE_BATSU_MISSIONS'));a.ok(!s.includes('getCustomTopics'));a.ok(!s.includes('drawSavedTextTopic'));
 }],
];
for(const [name,fn] of tests)test(name,()=>fn(sources,assert));

test('stale topic indices follow unique expected topic without removing the neighbor', () => {
  const h = makeTopicsHarness(sources), id='katakana-ban';
  for(const s of ['A','B','C']) assert.equal(h.save(id,s),true);
  h.remove(id,0);
  h.remove(id,1,'B');
  assert.deepEqual(h.get(id),['C']);
});
test('stale deletion of an already deleted topic is a no-op', () => {
  const h = makeTopicsHarness(sources), id='katakana-ban';
  for(const s of ['A','B','C']) h.save(id,s);
  h.remove(id,1);
  h.remove(id,1,'B');
  assert.deepEqual(h.get(id),['A','C']);
});
test('stale quiz edit tracks the original question plus answer', () => {
  const h = makeTopicsHarness(sources), id='sea-turtle';
  const a={question:'A',answer:'a'}, b={question:'B',answer:'b'}, c={question:'B',answer:'c'}, edit={question:'B-2',answer:'b-2'};
  for(const s of [a,b,c]) h.save(id,s);
  h.remove(id,0);
  assert.equal(h.save(id,edit,1,b),true);
  assert.deepEqual(h.get(id),[edit,c]);
  assert.equal(h.save(id,a,0,b),false);
  assert.deepEqual(h.get(id),[edit,c]);
});
test('ambiguous moved duplicates never rewrite a different displayed item', () => {
  const h = makeTopicsHarness(sources), id='sea-turtle';
  const a={question:'A',answer:'a'}, b={question:'B',answer:'b'}, c={question:'C',answer:'c'}, edit={question:'B-2',answer:'b-2'};
  for(const s of [b,c,b,a]) h.save(id,s);
  assert.equal(h.save(id,edit,1,b),false);
  h.remove(id,1,b);
  assert.deepEqual(h.get(id),[b,c,b,a]);
});
