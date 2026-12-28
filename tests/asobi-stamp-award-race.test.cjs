'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const root=process.env.ASOBI_GAME_ROOT||'my-webservice/asobi-pocket';
const app=readFileSync(join(root,'js/app.js'),'utf8');
const section=(a,b)=>{const start=app.indexOf(a),end=app.indexOf(b,start+a.length);assert(start>=0&&end>start);return app.slice(start,end)};
const make=new Function('state','document','localStorage','renderGrid','Toast','window','navigator',
 section('  const Storage = {','\n  };')+'\n  };'+section('  const StampRally = {','  window.StampRally = StampRally;')+'\nreturn StampRally;');
const KEY='asobi_played_games',seed=['word-wolf'];
function setup(locks){
 let raw=JSON.stringify(seed),reads=0,writes=0,denied=false,armed=false,hook=null;
 const io={getItem(k){assert.equal(k,KEY);const prev=raw;if(armed){reads++;hook?.(reads);return prev}return raw},setItem(k,v){assert.equal(k,KEY);if(denied)throw Error('denied');raw=v;writes++}};
 const rally=make({games:[{id:'ito'},{id:'word-wolf'},{id:'bomb-timer'},{id:'sea-turtle'}]},{getElementById:()=>null},io,()=>{},{success(){}},{},{locks});
 return{rally,arm:fn=>{armed=true;hook=fn;reads=0},replace:v=>raw=v,deny:()=>denied=true,value:()=>raw,writes:()=>writes,reads:()=>reads};
}
test('new award in another tab between read and write survives',()=>{
 const t=setup();t.arm(n=>{if(n===1)t.replace('["word-wolf","bomb-timer"]')});t.rally.markPlayed('ito');
 assert.deepEqual(JSON.parse(t.value()),['word-wolf','bomb-timer','ito']);assert.deepEqual(t.rally.played,['word-wolf','bomb-timer','ito']);assert.equal(t.writes(),1);
});
test('reset seen before save does not resurrect old stamps',()=>{
 const t=setup();t.arm(n=>{if(n===1)t.replace(null)});t.rally.markPlayed('ito');
 assert.deepEqual(JSON.parse(t.value()),['ito']);assert.deepEqual(t.rally.played,['ito']);assert.equal(t.writes(),1);
});
test('new unreadable saved value after first read must not be replaced',()=>{
 const t=setup();t.arm(n=>{if(n===1)t.replace('{broken')});t.rally.markPlayed('ito');
 assert.equal(t.value(),'{broken');assert.equal(t.writes(),0);assert(t.rally.played.includes('ito'));
});
test('same award added by another tab is not written twice',()=>{
 const t=setup();t.arm(n=>{if(n===1)t.replace('["word-wolf","ito"]')});t.rally.markPlayed('ito');
 assert.deepEqual(t.rally.played,['word-wolf','ito']);assert.equal(t.writes(),0);
});
test('visible conflict twice never overwrites newer values; latest readable stamp stays visible',()=>{
 const t=setup();t.arm(n=>{if(n===1)t.replace('["word-wolf","bomb-timer"]');else if(n===3)t.replace('["word-wolf","bomb-timer","sea-turtle"]')});t.rally.markPlayed('ito');
 assert.deepEqual(JSON.parse(t.value()),['word-wolf','bomb-timer','sea-turtle']);assert.deepEqual(t.rally.played,['word-wolf','bomb-timer','sea-turtle','ito']);assert.equal(t.writes(),0);
 assert(t.reads()<=4);
});
test('normal repeated award stays exactly once and avoids unnecessary writes',()=>{
 const t=setup();t.arm();t.rally.markPlayed('ito');t.rally.markPlayed('ito');
 assert.deepEqual(JSON.parse(t.value()),['word-wolf','ito']);assert.equal(t.writes(),1);
});
test('write failure after observable reset does not return previously erased stamp even to temporary view',()=>{
 const t=setup();t.arm(n=>{if(n===1){t.replace(null);t.deny()}});t.rally.markPlayed('ito');
 assert.equal(t.value(),null);assert.equal(t.writes(),0);assert.deepEqual(t.rally.played,['ito']);
});

test('native lock interface queues stamp operations under the same name',async()=>{
  let chain=Promise.resolve(); const names=[], order=[];
  const locks={request(name,fn){names.push(name);const next=chain.then(fn);chain=next.catch(()=>{});return next}};
  const t=setup(locks);
  const a=t.rally.withStorageLock(async()=>{order.push('award');await Promise.resolve();order.push('award-end')});
  const b=t.rally.withStorageLock(()=>order.push('reset'));
  await Promise.all([a,b]);
  assert.deepEqual(names,['asobi-pocket:stamp-storage','asobi-pocket:stamp-storage']);
  assert.deepEqual(order,['award','award-end','reset']);
});
test('lock denial before entry falls back only once to storage comparison',async()=>{
  const t=setup({request(){return Promise.reject(Error('unavailable'))}});
  t.arm();await t.rally.markPlayed('ito');assert.equal(t.writes(),1);assert.deepEqual(JSON.parse(t.value()),['word-wolf','ito']);
});
test('an operation already entered is never run twice when the lock promise rejects',async()=>{
  const t=setup({request(name,fn){return Promise.resolve().then(fn)}});let calls=0;
  await assert.rejects(t.rally.withStorageLock(()=>{calls++;throw Error('operation error')}),/operation error/);
  assert.equal(calls,1);
});
test('synchronous lock request error still runs the fallback once',()=>{
  const t=setup({request(){throw Error('unavailable')}});t.arm();t.rally.markPlayed('ito');
  assert.equal(t.writes(),1);
});
