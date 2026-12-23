import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>{Math.random=()=>0.49;});
 await page.goto('./?asobi_test=1#game/two-truths-one-lie');
 await page.locator('#input-ep1').fill('True A');await page.locator('#input-ep2').fill('True B');await page.locator('#input-ep3').fill('False C');await page.locator('#btn-shuffle-truths').click();
});
test('approved truth voting labels and individual reveal',async({page})=>{
 const lie=page.locator('.topic-box').filter({hasText:'False C'}),truth=page.locator('.topic-box').filter({hasText:'True A'});
 const next=page.locator('#btn-restart-truths');
 await expect(next).toHaveText('\u6b21\u306e\u4eba\u306e\u8a71\u3092\u5165\u529b');
 await expect(lie.getByText('\u6295\u7968\u6570: 0\u7968',{exact:true})).toBeVisible();
 await lie.locator('.btn-vote-plus').click();await expect(lie.getByText('\u6295\u7968\u6570: 1\u7968',{exact:true})).toBeVisible();
 await lie.locator('.btn-vote-minus').click();await expect(lie.getByText('\u6295\u7968\u6570: 0\u7968',{exact:true})).toBeVisible();await expect(lie.locator('.btn-vote-minus')).toBeDisabled();
 await truth.getByRole('button',{name:'\u7b54\u3048\u3092\u898b\u308b',exact:true}).click();
 await expect(truth.getByText('\u3053\u3061\u3089\u306f\u672c\u5f53\u306e\u8a71\u3067\u3059',{exact:true})).toBeVisible();await expect(lie.locator('.btn-check-lie')).toBeVisible();
 await lie.getByRole('button',{name:'\u7b54\u3048\u3092\u898b\u308b',exact:true}).click();
 await expect(page.locator('#two-truths-result-slot')).toContainText('False C');
 await expect(page.locator('.btn-check-lie')).toHaveCount(0);
 await next.click();await expect(page.locator('#input-ep1')).toHaveValue('');await expect(page.locator('#input-ep2')).toHaveValue('');await expect(page.locator('#input-ep3')).toHaveValue('');
});
test('approved label preserves vote based final result',async({page})=>{
 const lie=page.locator('.topic-box').filter({hasText:'False C'});await lie.locator('.btn-vote-plus').click();await page.locator('#btn-reveal-all-truths').click();
 await expect(page.locator('#two-truths-result-slot')).toContainText('\u898b\u7834\u308a\u6210\u529f');await expect(page.locator('#two-truths-result-slot')).toContainText('False C');
 await expect(page.locator('#btn-restart-truths')).toHaveText('\u6b21\u306e\u4eba\u306e\u8a71\u3092\u5165\u529b');
});
