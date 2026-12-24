import {test,expect} from '@playwright/test';
for(const id of ['stand-up-game','takenoko-nyokki']){
 test('人数スライダーは連続ドラッグとキー操作で調整できる '+id,async({page,context,baseURL})=>{
  const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto('./?asobi_test=1#game/'+id);
  const t=page.locator('#tool-mount-point'),range=t.locator(id==='stand-up-game'?'#range-standup-players':'#range-takenoko');
  await range.scrollIntoViewIfNeeded();await range.evaluate(el=>{el.scrollIntoView({block:'center'});window.__rangeRef=el});
  await page.waitForTimeout(350);
  const attrs=await range.evaluate(el=>({min:+el.min,max:+el.max}));
  const coords=async()=>{const bb=await range.boundingBox(),value=+(await range.inputValue());return {x:bb.x+10+(bb.width-20)*(value-attrs.min)/(attrs.max-attrs.min),end:bb.x+bb.width-10,y:bb.y+bb.height/2}};
  let pos=await coords();await page.mouse.move(pos.x,pos.y);await page.mouse.down();await page.mouse.move(pos.end,pos.y,{steps:20});await page.mouse.up();
  await expect(range).toHaveValue(String(attrs.max));expect(await range.evaluate(el=>el===window.__rangeRef)).toBe(true);
  await range.focus();await page.keyboard.press('ArrowLeft');await expect(range).toBeFocused();await page.keyboard.press('ArrowLeft');await expect(range).toHaveValue(String(attrs.max-2));
  if(await page.evaluate(()=>navigator.maxTouchPoints>0)){
   pos=await coords();const cdp=await context.newCDPSession(page);try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x,y:pos.y,id:1}]});
    for(let k=1;k<=20;k++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pos.x+(pos.end-pos.x)*k/20,y:pos.y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }finally{await cdp.detach()}
   await expect(range).toHaveValue(String(attrs.max));
  }
  const n=+(await range.inputValue());
  if(id==='stand-up-game'){
    await expect(t.locator('#standup-participants-label')).toHaveText('参加人数：'+n+'人');
    await expect(t.locator('#standup-total-thumbs')).toHaveText('残っている親指：'+2*n+'本');
    await expect(t.locator('#standup-call-range')).toContainText('0〜'+2*n);
    await expect(t.locator('#standup-player-status')).toContainText('P'+n+'：2本');
    await page.evaluate(()=>{Math.random=()=>0.999});await t.locator('#btn-random-parent').click();
    await expect(t.locator('.parent-name-display')).toHaveText('プレイヤー '+n);
    await t.locator('#stand-hit').click();
    await expect(t.locator('#standup-total-thumbs')).toHaveText('残っている親指：'+(2*n-1)+'本');
   }else{
    await expect(t.locator('.setting-label .badge-num')).toHaveText(n+'人');
    for(let i=1;i<n;i++){await t.locator('#btn-takenoko-next').click();await expect(t.locator('.takenoko-count')).toHaveText(i+' ニョッキ')}
    await expect(t.locator('#takenoko-status-line')).toContainText('最後まで残った人の負け');
   }
   await expect(range).toBeDisabled();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 });
}
