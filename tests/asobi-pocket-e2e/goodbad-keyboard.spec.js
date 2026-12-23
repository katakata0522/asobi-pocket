import {test,expect} from '@playwright/test';
test('good bad news keyboard turn, timer, finish and new story',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/good-and-bad-news');
 const now=new Date('2026-12-23T00:00:00Z');await page.clock.install({time:now});await page.clock.pauseAt(new Date(now.getTime()+60000));
 const topic=page.locator('#btn-next-situation'),next=page.locator('#btn-next-turn'),timer=page.locator('#btn-start-timer'),finish=page.locator('#btn-story-finish');
 await topic.focus();await page.keyboard.press('Enter');await expect(topic).toBeFocused();
 await page.keyboard.press('Tab');await expect(next).toBeFocused();
 await page.keyboard.down('Enter');await expect(next).toBeFocused();await expect(page.locator('.badge-info')).toHaveText('\u7b2c2\u8a71');
 await page.keyboard.down('Enter');await expect(page.locator('.badge-info')).toHaveText('\u7b2c2\u8a71');await page.keyboard.up('Enter');
 await page.clock.fastForward(30000);await expect(page.locator('#goodbad-timer')).toHaveText('0\u79d2');
 await page.keyboard.press('Space');await expect(next).toBeFocused();await expect(page.locator('.badge-info')).toHaveText('\u7b2c3\u8a71');
 await page.keyboard.press('Tab');await expect(timer).toBeFocused();await page.keyboard.down('Enter');
 await page.clock.runFor(1000);await expect(page.locator('#goodbad-timer')).toHaveText('29\u79d2');await page.keyboard.down('Enter');await expect(page.locator('#goodbad-timer')).toHaveText('29\u79d2');await page.keyboard.up('Enter');
 await page.keyboard.press('Tab');await expect(finish).toBeFocused();await page.keyboard.press('Enter');
 const fresh=page.locator('#btn-goodbad-new');await expect(fresh).toBeFocused();await expect(fresh).toBeInViewport();
 await page.keyboard.press('Enter');await expect(next).toBeFocused();await expect(next).toBeInViewport();await expect(page.locator('.badge-info')).toHaveText('\u7b2c1\u8a71');
});
