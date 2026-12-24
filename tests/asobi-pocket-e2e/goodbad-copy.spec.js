import {test,expect} from '@playwright/test';
test('good bad news approved four labels and alternating story timer',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await page.goto('./?asobi_test=1#game/good-and-bad-news');
 const now=new Date('2026-12-23T00:00:00Z');await page.clock.install({time:now});await page.clock.pauseAt(new Date(now.getTime()+60000));
 const heading=page.getByText('\u304a\u8a71\u306e\u306f\u3058\u307e\u308a',{exact:true}),good=page.getByText('\u826f\u3044\u3053\u3068\u3092\u8a71\u3059\u756a',{exact:true}),bad=page.getByText('\u60aa\u3044\u3053\u3068\u3092\u8a71\u3059\u756a',{exact:true}),thinking=page.getByText('\u8003\u3048\u308b\u6642\u9593',{exact:true});
 await expect(heading).toBeVisible();await expect(good).toBeVisible();await expect(thinking).toBeVisible();await expect(bad).toHaveCount(0);
 await page.locator('#btn-next-turn').dispatchEvent('click');await expect(bad).toBeVisible();await expect(good).toHaveCount(0);await expect(page.locator('.badge-info')).toHaveText('\u7b2c2\u8a71');
 await page.clock.fastForward(30000);await expect(page.locator('#goodbad-timer')).toHaveText('0\u79d2');
 await page.locator('#btn-next-turn').dispatchEvent('click');await expect(good).toBeVisible();await expect(page.locator('.badge-info')).toHaveText('\u7b2c3\u8a71');await expect(page.locator('#goodbad-timer')).toHaveText('30\u79d2');
 await page.locator('#btn-story-finish').dispatchEvent('click');await expect(page.getByText('\u7b2c3\u8a71\u3067\u7269\u8a9e\u304c\u5b8c\u7d50\u3057\u307e\u3057\u305f',{exact:true})).toBeVisible();
 await page.locator('#btn-goodbad-new').dispatchEvent('click');await expect(good).toBeVisible();await expect(heading).toBeVisible();await expect(thinking).toBeVisible();await expect(page.locator('.badge-info')).toHaveText('\u7b2c1\u8a71');
});
