'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read=path=>readFileSync(join(process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket',path),'utf8').replace(/\r\n/g,'\n');
const get=(s,a,b)=>{let start=s.indexOf(a),end=s.indexOf(b,start+a.length);if(start<0||end<0)throw Error('Marker not found '+a); return s.slice(start,end)};
const app=read('js/app.js'),ux=read('js/quality/product-ux.js'), games=new Function(read('data/games.js')+'; return GAMES_DATA;')();
function store(data){
 const m=new Map(Object.entries(data).map(([k,v])=>[k,JSON.stringify(v)]));
 return {read:false,readOnce:false,interleave:false,write:false,calls:0,removeItem(k){m.delete(k)},getItem(k){if(this.read||this.readOnce){this.readOnce=false;throw Error('read');}const value=m.get(k)??null;if(this.interleave&&k==='asobi_played_games'){this.interleave=false;m.set(k,JSON.stringify(['bomb-timer','ito']));}return value;},setItem(k,v){if(this.write)throw Error('quota');this.calls++;m.set(k,v)},show:k=>JSON.parse(m.get(k)??'null')};
}
function buildStamp(src,s,hash){
 const legacySnapshot=ux.includes('  const storageGet =')?get(ux,'  const storageGet =','  const addQualityStylesheet'):'';
 // 実画面と同じく旧版のdefer時スナップショット→DOMContentLoaded初期化の順に読む。
 const body=legacySnapshot+get(src,'  const Storage = {','\n  };')+'\n  };'+get(src,'  const StampRally = {','  window.StampRally = StampRally;')+'  window.StampRally = StampRally;\n'+get(ux,'  const setupStampRally =','  const recommendationScore')+'\n setupStampRally();return {start: globalThis.AsobiPlayLifecycle.start,count:()=>StampRally.getActivePlayedCount()};';
 const listeners={},global={addEventListener(k,fn){listeners[k]=fn},dispatchEvent(event){listeners[event.type](event)}};
 class CustomEvent{constructor(type,{detail}){this.type=type;this.detail=detail}}
 return new Function('window','globalThis','state','document','localStorage','location','renderGrid','CustomEvent','Toast',body)(global,global,{games},{getElementById:()=>null,querySelector:()=>null},s,{hash},()=>{},CustomEvent,{success(){}});
}
function smoke(src){
 const ok=(k,fn)=>test(k,()=>{assert.ok(fn())});
 ok('singleTab',()=>{const s=store({}),a=buildStamp(src,s,'');a.start('ito');a.start('bomb-timer');a.start('ito');return a.count()===2 && s.calls===2;});
 ok('otherTab',()=>{const s=store({}),a=buildStamp(src,s,''),b=buildStamp(src,s,'');a.start('ito');b.start('bomb-timer');return b.count()===2 && buildStamp(src,s,'').count()===2});
 ok('sameOther',()=>{const s=store({}),a=buildStamp(src,s,''),b=buildStamp(src,s,'');a.start('ito');b.start('ito');return b.count()===1 && s.calls===1});
 ok('clear',()=>{const s=store({}),a=buildStamp(src,s,'');a.start('ito');s.setItem('asobi_played_games','[]');a.start('bomb-timer');return a.count()===1&&buildStamp(src,s,'').count()===1});
 ok('readonly',()=>{const s=store({}),a=buildStamp(src,s,'');s.write=true;a.start('ito');a.start('bomb-timer');return a.count()===2 && buildStamp(src,s,'').count()===0});
 ok('readError',()=>{const s=store({}),a=buildStamp(src,s,''),b=buildStamp(src,s,'');a.start('ito');s.read=true;b.start('bomb-timer');s.read=false;return s.show('asobi_played_games')[0]==='ito'&&b.count()===1});
 ok('badShape',()=>{const s=store({'asobi_played_games':{old:true}}),a=buildStamp(src,s,'');a.start('ito');return a.count()===1 && s.calls===0});
 ok('unchangedOld',()=>{const s=store({'asobi_played_games':['ito','bomb-timer']}),a=buildStamp(src,s,'#game/ito');a.start('ito');return a.count()===2 && s.calls===0});
 ok('readErrorRecovery',()=>{const s=store({}),a=buildStamp(src,s,''),b=buildStamp(src,s,'');a.start('ito');s.read=true;b.start('bomb-timer');s.read=false;b.start('asa-sore');return s.show('asobi_played_games')[0]==='ito'&&s.show('asobi_played_games').includes('asa-sore')});
 ok('clearAfterQuota',()=>{const s=store({}),a=buildStamp(src,s,'');a.start('ito');s.write=true;a.start('bomb-timer');s.write=false;s.removeItem('asobi_played_games');a.start('asa-sore');return JSON.stringify(s.show('asobi_played_games'))==='["asa-sore"]'&&a.count()===1;});
 ok('clearAfterReadError',()=>{const s=store({}),a=buildStamp(src,s,'');a.start('ito');s.read=true;a.start('bomb-timer');s.read=false;s.removeItem('asobi_played_games');a.start('asa-sore');return JSON.stringify(s.show('asobi_played_games'))==='["asa-sore"]'&&a.count()===1;});
 ok('resetThenNewPlay',()=>{const s=store({}),a=buildStamp(src,s,''),b=buildStamp(src,s,'');a.start('ito');s.removeItem('asobi_played_games');b.start('bomb-timer');a.start('asa-sore');return JSON.stringify(s.show('asobi_played_games'))==='["bomb-timer","asa-sore"]'&&a.count()===2;});
 ok('sameAfterReset',()=>{const s=store({}),a=buildStamp(src,s,'');a.start('ito');s.removeItem('asobi_played_games');a.start('ito');return JSON.stringify(s.show('asobi_played_games'))==='["ito"]'&&a.count()===1;});
 ok('noPrematureAward',()=>{const s=store({}),a=buildStamp(src,s,'#game/ito'),b=buildStamp(src,s,'#game/bomb-timer');return a.count()===0&&b.count()===0&&s.calls===0;});
}
smoke(app);
test('ordered pairs of distinct IDs retain both play stamps in fresh storage',()=>{
const ids=games.map(g=>g.id);
for(const a of ids)for(const b of ids){
 if(a===b)continue;
 const s=store({}),x=buildStamp(app,s,'#game/'+a),y=buildStamp(app,s,'#game/'+b);
 x.start(a);y.start(b);
 assert.deepEqual(s.show('asobi_played_games'),[a,b]);
}
});

test('初回読み取り拒否が回復した直リンクで獲得済みスタンプを消去しない',()=>{
 const s=store({asobi_played_games:['ito','bomb-timer']});s.readOnce=true;
 const a=buildStamp(app,s,'#game/ito');
 assert.deepEqual(s.show('asobi_played_games'),['ito','bomb-timer']);
 assert.equal(a.count(),2);assert.equal(s.calls,0);
});
test('初期化の読み取り間に別タブ相当の獲得が発生してもそのスタンプを削除しない',()=>{
 const s=store({asobi_played_games:['bomb-timer']});s.interleave=true;
 const a=buildStamp(app,s,'#game/ito');
 assert.deepEqual(s.show('asobi_played_games'),['bomb-timer','ito']);
 assert.equal(a.count(),2);assert.equal(s.calls,0);
});
