const {test,expect}=require('@playwright/test');
const KEY='asobi_scoreboard_players';
const IDS=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002'];
const VIEWS=[{width:320,height:568},{width:390,height:844},{width:667,height:375},{width:768,height:1024},{width:1024,height:768},{width:1180,height:820},{width:1440,height:900}];
function records(stable=false){return [{name:'A',score:0,...(stable?{id:IDS[0]}:{})},{name:'B',score:2,...(stable?{id:IDS[1]}:{})}];}
async function open(page,viewport,stable){
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize(viewport);
  await page.addInitScript(({key,players})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(players));},{key:KEY,players:records(stable)});
  await page.goto('/#game/ito');
  const menu=page.locator('#btn-detail-menu');
  await expect(menu).toBeVisible();await menu.click();
  const toggle=page.locator('#btn-menu-scoreboard');
  await expect(toggle).toBeVisible();await toggle.click();
  await expect(page.locator('#scoreboard-drawer')).toBeVisible();
  const rows=page.locator('#scoreboard-players-list .scoreboard-row');
  await expect(rows).toHaveCount(2);
  return {rows,errors};
}
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
const plus=row=>row.locator('[data-quality-score="plus"]');
const minus=row=>row.locator('[data-quality-score="minus"]');
async function noOverflow(page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);}
for(const viewport of VIEWS){
  const label=viewport.width+'x'+viewport.height;
  test('scoreboard continuous keyboard legacy row '+label,async({page})=>{
    const {rows,errors}=await open(page,viewport,false);
    const button=plus(rows.nth(0)),original=await button.elementHandle();
    await button.focus();
    for(let i=1;i<=3;i++){
      await page.keyboard.press('Enter');
      await expect(button).toBeFocused();
      await expect(rows.nth(0).locator('.score-value')).toHaveText(String(i));
      expect(await original.evaluate(el=>el.isConnected&&document.activeElement===el)).toBe(true);
    }
    expect((await saved(page)).map(r=>r.score)).toEqual([3,2]);
    await minus(rows.nth(0)).focus();await page.keyboard.press('Space');
    await expect(minus(rows.nth(0))).toBeFocused();
    expect((await saved(page)).map(r=>r.score)).toEqual([2,2]);
    await noOverflow(page);expect(errors).toEqual([]);
  });
  test('scoreboard native name blur then click stable row '+label,async({page})=>{
    const {rows,errors}=await open(page,viewport,true);
    const input=rows.nth(0).locator('.score-player-name'),button=plus(rows.nth(1));
    const before=await button.elementHandle();
    await input.fill('Alpha');
    // A native pointer action, not dispatchEvent: blur/change precedes mouseup/click.
    await button.click();
    const after=await saved(page);
    expect(after.map(r=>[r.name,r.score])).toEqual([['Alpha',0],['B',3]]);
    expect(await before.evaluate(el=>el.isConnected)).toBe(true);
    await expect(rows.nth(0).locator('.score-player-name')).toHaveValue('Alpha');
    await expect(rows.nth(1).locator('.score-value')).toHaveText('3');
    await noOverflow(page);expect(errors).toEqual([]);
  });
  test('scoreboard external reorder keeps existing stable identity '+label,async({page})=>{
    const {rows,errors}=await open(page,viewport,true);
    const original=await plus(rows.nth(0)).elementHandle();
    await page.evaluate(key=>{
      const existing=JSON.parse(localStorage.getItem(key));localStorage.setItem(key,JSON.stringify([existing[1],existing[0]]));
    },KEY);
    await plus(rows.nth(0)).click();
    const after=await saved(page);
    expect(after.map(r=>[r.id,r.score])).toEqual([[IDS[1],2],[IDS[0],1]]);
    expect(await original.evaluate(el=>el.isConnected)).toBe(false);
    await expect(rows.nth(0).locator('.score-player-name')).toHaveValue('B');
    await expect(rows.nth(1).locator('.score-value')).toHaveText('1');
    await noOverflow(page);expect(errors).toEqual([]);
  });
}
