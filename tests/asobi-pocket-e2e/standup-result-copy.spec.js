import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('./?asobi_test=1#game/stand-up-game');
});
for(const count of [2,4,8])test('stand-up result clearly identifies the last player as losing '+count,async({page})=>{
 const range=page.locator('#range-standup-players');
 await range.fill(String(count));
 await expect(range).toHaveValue(String(count));
 const btn=page.locator('#stand-hit');
 for(let i=0;i<2*count-1;i++) await btn.click();
 const result=page.getByText('\u7d42\u4e86\uff01 \u30d7\u30ec\u30a4\u30e4\u30fc '+count+' \u306e\u8ca0\u3051\u3067\u3059',{exact:true});
 await expect(result).toBeVisible();
 await expect(page.getByText('\u4ed6\u306e\u5168\u54e1\u304c\u52dd\u3061\u629c\u3051\u307e\u3057\u305f',{exact:true})).toBeVisible();
 await expect(page.locator('#stand-restart')).toBeVisible();
 await page.locator('#stand-restart').click();
 await expect(result).toHaveCount(0);
 await expect(range).toBeEnabled();
 await expect(range).toHaveValue(String(count));
});
