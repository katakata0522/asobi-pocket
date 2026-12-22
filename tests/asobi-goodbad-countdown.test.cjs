
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const file=path.join(process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket','js/tools.js');
test('good/bad story timer uses elapsed time and resets each turn',()=>{
  const timers=new Map();let now=0,seq=0,els=new Map(),warnings=0;
  const container={set innerHTML(html){els=new Map([...html.matchAll(/id="([^"]+)"/g)].map(([,id])=>[id,{textContent:id==='goodbad-timer'?html.match(/id="goodbad-timer"[^>]*>([^<]*)/)[1]:'',addEventListener(type,fn){this[type]=fn}}]))},querySelector(q){return els.get(q.slice(1))||null}};
  const ctx={window:{},Sound:new Proxy({},{get:()=>()=>{}}),Toast:{warning(){warnings++}},GAMES_DATA:[],performance:{now:()=>now},setInterval(fn){timers.set(++seq,fn);return seq},clearInterval(id){timers.delete(id)},setTimeout(){return ++seq},clearTimeout(){}};
  vm.runInNewContext(fs.readFileSync(file,'utf8'),ctx);const cleanup=ctx.window.GameTools.renderGoodBadNews(container,{id:'good-and-bad-news',presets:['sample']});
  const click=id=>els.get(id).click();const tick=ms=>{now+=ms;for(const [id,fn]of [...timers])if(timers.has(id))fn()};const value=()=>parseInt(els.get('goodbad-timer').textContent,10);
  click('btn-start-timer');tick(3000);assert.equal(value(),27);tick(12000);assert.equal(value(),15);tick(16000);assert.equal(value(),0);assert.equal(warnings,1);assert.equal(timers.size,0);
  click('btn-next-turn');assert.equal(value(),30);tick(2000);assert.equal(value(),28);click('btn-next-situation');tick(50000);assert.equal(value(),30);assert.equal(warnings,1);cleanup();assert.equal(timers.size,0);
});
