import { test, expect } from '@playwright/test';

const games = [
  ['asa-sore','asa-sore_all','#btn-shuffle-topic','.asa-topic-main'],
  ['bomb-timer','bomb-timer_all','#btn-next-topic','#bomb-topic-text'],
  ['silent-gesture','gesture-fixed_silent-gesture','#btn-gesture-pass','.topic-box .topic-text']
];
const prefix = 'DOT SYNTHETIC DECK ';
for (const [id,deck,button,topic] of games) {
  test('deleted custom topic cannot leak from an in-use deck: '+id, async ({context,page,baseURL}) => {
    const origin = new URL(baseURL).origin;
    await context.route('**/*', r => new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
    await context.addInitScript(() => Math.random=()=>.97);
    const editor = await context.newPage();
    const url='./?asobi_test=1#game/'+id;
    await editor.goto(url);
    await editor.locator('[data-tab="presets"]').click();
    for (let n=1;n<=3;n++) {
      await editor.locator('#btn-open-topic-custom').click();
      await editor.locator('#custom-topic-text').fill(prefix+n);
      await editor.locator('#custom-topic-text').press('Enter');
      await expect(editor.locator('.custom-preset-card').filter({hasText:prefix+n})).toBeVisible();
    }
    await page.goto(url);
    if(id==='silent-gesture') await page.locator('#btn-gesture-start').click();
    await expect(page.locator(topic)).toBeVisible();
    const pending=()=>page.evaluate(d=>DeckManager.decks.get(d)?.at(-1),deck);
    let target=await pending();
    for(let i=0;i<60 && !(typeof target==='string'&&target.startsWith(prefix));i++){
      await page.locator(button).click();
      target=await pending();
    }
    expect(typeof target==='string'&&target.startsWith(prefix)).toBe(true);
    await editor.locator('.custom-preset-card').filter({hasText:target}).locator('[data-remove-topic]').click();
    await expect(editor.locator('.custom-preset-card').filter({hasText:target})).toHaveCount(0);
    expect(await page.evaluate(id=>TopicManager.getCustomTopics(id),id)).not.toContain(target);
    await page.locator(button).click();
    await expect(page.locator(topic)).not.toHaveText(target);
    if(id==='silent-gesture'){
      await expect(page.locator('.gesture-score-badge .badge-num')).toHaveText('0');
      await page.locator('#btn-gesture-correct').click();
      await expect(page.locator('.gesture-score-badge .badge-num')).toHaveText('1');
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await editor.close();
  });
}
test('active topic decks never draw removed or excluded items across scenes',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto('./?asobi_test=1');
  const out=await page.evaluate(()=>{
    const ids=['ito','asa-sore','bomb-timer','two-choices','ng-word','twenty-questions','good-and-bad-news','word-chain-limit','two-truths-one-lie','magical-banana','rhythm-yamanote'];
    const tk=t=>typeof t==='string'?t:t.text||t.title||t.question||t.q||t.word||t.citizen||t.common||JSON.stringify(t);
    const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    let invalid=0,checked=0,scenes=0;
    for(const id of ids){
      const game=GAMES_DATA.find(g=>g.id===id);
      if(!game||!game.presets?.length)continue;
      for(const scene of id==='ito'?['all','friends','family','party']:['all']){
        const dk=id+'_'+scene;
        let seed=123;Math.random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
        DeckManager.reset(dk);TopicManager.clearExcludedTopics(id);
        for(let i=0;i<5;i++)drawShuffledTopic(id,game.presets,scene);
        const target=DeckManager.decks.get(dk)?.at(-1);
        if(target===undefined)continue;
        TopicManager.excludeTopic(id,tk(target));
        const active=()=>getActiveTopicsForGame(id,game.presets,scene);
        if(active().some(t=>eq(t,target))){TopicManager.clearExcludedTopics(id);continue}
        scenes++;
        const check=()=>{for(let i=0;i<12;i++){const drawn=drawShuffledTopic(id,game.presets,scene);checked++;if(!active().some(t=>eq(t,drawn)))invalid++}};
        check();TopicManager.addCustomTopic(id,'DOT SYNTHETIC ACTIVE');check();
        const custom=TopicManager.getCustomTopics(id);
        TopicManager.removeCustomTopic(id,custom.indexOf('DOT SYNTHETIC ACTIVE'),'DOT SYNTHETIC ACTIVE');
        check();TopicManager.clearExcludedTopics(id);
      }
    }
    return{invalid,checked,scenes};
  });
  expect(out.scenes).toBeGreaterThanOrEqual(13);
  expect(out.checked).toBeGreaterThanOrEqual(468);
  expect(out.invalid).toBe(0);
});