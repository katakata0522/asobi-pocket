import {test,expect} from '@playwright/test';
test('truths keyboard voting, reveal, and next person with repeat protection',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>{Math.random=()=>0.49;});
 await page.goto('./?asobi_test=1#game/two-truths-one-lie');
 const ep1=page.locator('#input-ep1');await ep1.fill('True A');await page.locator('#input-ep2').fill('True B');await page.locator('#input-ep3').fill('False C');
 const hint=page.locator('#btn-suggest-prompt');await hint.focus();await page.keyboard.press('Enter');await expect(hint).toBeFocused();await expect(ep1).toHaveValue('True A');
 const shuffle=page.locator('#btn-shuffle-truths');await shuffle.focus();await page.keyboard.down('Enter');
 const plus=page.locator('.btn-vote-plus[data-idx="0"]');await expect(plus).toBeFocused();
 await page.keyboard.down('Enter');await expect(page.locator('#truth-card-0')).toContainText('0\u7968');await page.keyboard.up('Enter');
 await page.keyboard.press('Enter');await expect(plus).toBeFocused();await expect(page.locator('#truth-card-0')).toContainText('1\u7968');
 await page.keyboard.press('Shift+Tab');const minus=page.locator('.btn-vote-minus[data-idx="0"]');await expect(minus).toBeFocused();
 await page.keyboard.press('Enter');await expect(minus).toBeDisabled();await expect(plus).toBeFocused();
 const truth=page.locator('.topic-box').filter({hasText:'True A'});const check=truth.locator('.btn-check-lie');await check.focus();await page.keyboard.press('Enter');await expect(page.locator('#btn-reveal-all-truths')).toBeFocused();await expect(page.locator('.btn-vote-plus')).toHaveCount(0);
 await expect(truth.locator('.btn-check-lie')).toHaveCount(0);
 const lie=page.locator('.topic-box').filter({hasText:'False C'});await lie.locator('.btn-check-lie').focus();await page.keyboard.down('Enter');const restart=page.locator('#btn-restart-truths');await expect(restart).toBeFocused();await expect(restart).toBeInViewport();
 await page.keyboard.down('Enter');await expect(restart).toBeVisible();await page.keyboard.up('Enter');
 await page.keyboard.press('Enter');await expect(ep1).toBeFocused();await expect(ep1).toHaveValue('');
});
test('truths global reveal keeps keyboard progress and correct vote result',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin;await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>{Math.random=()=>0.49;});await page.goto('./?asobi_test=1#game/two-truths-one-lie');
 await page.locator('#input-ep1').fill('True A');await page.locator('#input-ep2').fill('True B');await page.locator('#input-ep3').fill('False C');
 await page.locator('#btn-shuffle-truths').focus();await page.keyboard.press('Enter');
 const lie=page.locator('.topic-box').filter({hasText:'False C'});await lie.locator('.btn-vote-plus').focus();await page.keyboard.press('Enter');await expect(lie.locator('.btn-vote-plus')).toBeFocused();
 const all=page.locator('#btn-reveal-all-truths');await all.focus();await page.keyboard.down('Enter');
 const restart=page.locator('#btn-restart-truths');await expect(restart).toBeFocused();await expect(restart).toBeInViewport();await expect(page.locator('#two-truths-result-slot')).toContainText('False C');await expect(page.locator('#two-truths-result-slot')).toContainText('\u898b\u7834\u308a\u6210\u529f');
 await page.keyboard.down('Enter');await expect(restart).toBeVisible();await page.keyboard.up('Enter');await page.keyboard.press('Enter');await expect(page.locator('#input-ep1')).toBeFocused();
});
