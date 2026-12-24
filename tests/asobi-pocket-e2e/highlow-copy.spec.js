import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>{Math.random=()=>0.49;});
 await page.goto('./?asobi_test=1#game/high-and-low-guess');
});
for(const max of [100,1000]) test('number guessing approved copy tracks valid guesses '+max,async({page})=>{
 await page.locator('[data-range="'+max+'"]').click();
 const target=Math.floor(0.49*max)+1;
 const input=page.locator('#input-highlow-guess'),badge=page.locator('.attempt-badge');
 await expect(input).toHaveAttribute('placeholder','\u6570\u5b57\u3092\u5165\u529b');
 await expect(badge).toHaveText('\u4e88\u60f3\u56de\u6570: 0\u56de');
 const guess=async(n)=>{await input.fill(String(n));await input.press('Enter');};
 await guess(target-1);await expect(badge).toHaveText('\u4e88\u60f3\u56de\u6570: 1\u56de');
 await guess(target+1);await expect(badge).toHaveText('\u4e88\u60f3\u56de\u6570: 2\u56de');
 await input.fill(String(target+2));await page.locator('#highlow-form').dispatchEvent('submit',{bubbles:true,cancelable:true});
 await expect(badge).toHaveText('\u4e88\u60f3\u56de\u6570: 2\u56de');
 await guess(target);await expect(badge).toHaveText('\u4e88\u60f3\u56de\u6570: 3\u56de');
 await expect(page.getByText('3\u56de\u3067\u6b63\u89e3\u3057\u307e\u3057\u305f',{exact:true})).toBeVisible();
 await expect(page.getByText('\u4e88\u60f3\u56de\u6570',{exact:true})).toBeVisible();
 await expect(page.locator('#btn-highlow-restart')).toBeVisible();await page.locator('#btn-highlow-restart').click();
 await expect(badge).toHaveText('\u4e88\u60f3\u56de\u6570: 0\u56de');await expect(input).toBeFocused();
});
