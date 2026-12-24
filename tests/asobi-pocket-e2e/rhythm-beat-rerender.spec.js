import { test, expect } from '@playwright/test';
import { acceptGameExits } from './game-navigation';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await acceptGameExits(page);
});

const modes = [
  {id:'rhythm-box', sub:'magical-banana', key:'banana', bpm:120, next:'#btn-next-banana-word'},
  {id:'magical-banana', sub:'magical-banana', key:'banana', bpm:120, next:'#btn-next-banana-word'},
  {id:'rhythm-box', sub:'doremi', key:'doremi', bpm:100, next:'#btn-next-doremi'},
  {id:'doremi-song', sub:'doremi', key:'doremi', bpm:100, next:'#btn-next-doremi'}
];

for (const {id, sub, key, bpm, next} of modes) {
  test('rhythm rerender retains beat: '+id+' '+key, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('./?asobi_test=1#game/'+id);
    if(id==='rhythm-box') await page.locator('[data-subtab="'+sub+'"]').click();
    await page.locator('[data-'+key+'-bpm="'+bpm+'"]').click();
    const indicator = page.locator('#'+key+'-beat-indicator');
    const toggle = page.locator('#btn-toggle-'+key);
    await expect(indicator).toBeVisible();
    const epoch = new Date('2026-12-23T00:00:00Z');
    await page.clock.install({time: epoch});
    await page.clock.pauseAt(new Date(epoch.getTime()+60000));
    const labels = key==='banana'
      ? ['1拍目（パン）','2拍目（パン）','3拍目（言う）','4拍目（言う）']
      : ['1拍目（パン）','2拍目','3拍目','4拍目（歌う）'];
    const classes = key==='banana'
      ? ['banana-beat-box active-clap','banana-beat-box active-clap','banana-beat-box active-voice','banana-beat-box active-voice']
      : ['doremi-beat-box active-beat','doremi-beat-box active-beat','doremi-beat-box active-beat','doremi-beat-box active-sing'];
    const assertBeat = async phase => {
      await expect(indicator).toHaveText(labels[phase]);
      await expect(indicator).toHaveClass(classes[phase]);
    };
    // Actual DOM event, precise controlled time. Manual elapsed-time and physical audio are separate.
    await toggle.dispatchEvent('click');
    for (let phase=0;phase<4;phase++) {
      if (phase === 0 && id === "rhythm-box") {
        await expect(indicator).toHaveText(key === "banana" ? "リズムに合わせて連想しよう" : "テンポを刻み中…");
      } else {
        await assertBeat(phase);
      }
      await page.locator(next).dispatchEvent('click');
      await assertBeat(phase);
      await page.clock.runFor(60000/bpm);
    }
    await assertBeat(0);
    await toggle.dispatchEvent('click');
    await expect(indicator).toHaveClass('rhythm-beat-indicator is-idle');
    await page.clock.runFor(2000);
    await expect(indicator).toHaveClass('rhythm-beat-indicator is-idle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}
