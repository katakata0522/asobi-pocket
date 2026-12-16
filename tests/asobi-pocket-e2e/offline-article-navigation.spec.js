import { test, expect } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

test('通信が切れても未保存の記事にトップを誤表示せず、復旧後にその記事を開く', async ({ page, context }) => {
  const root = path.resolve(process.env.ASOBI_TEST_ROOT || 'my-webservice/asobi-pocket');
  const mount = '/asobi-pocket/';
  const cached = 'seo/ito-odai.html';
  const uncached = 'seo/twenty-questions-guide.html';
  const refused = [];
  let disconnected = false;

  // Chromium のオフライン設定が localhost やワーカーに効くかに依存しない。
  // 実ワーカーの通信をローカルサーバーで切り、復旧も同じ URL で検証する。
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (!pathname.startsWith(mount)) return res.writeHead(404).end();
    if (disconnected) {
      refused.push(pathname);
      req.socket.destroy();
      return;
    }
    const file = path.resolve(root, pathname.slice(mount.length) || 'index.html');
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const type = {
      '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
      '.html': 'text/html; charset=utf-8', '.json': 'application/json',
      '.svg': 'image/svg+xml', '.png': 'image/png'
    };
    res.setHeader('Content-Type', type[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.end(fs.readFileSync(file));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const url = 'http://127.0.0.1:' + server.address().port + mount;
  try {
    await context.route('https://**', route => route.abort());
    await page.goto(url + '?asobi_test=1');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    expect(await page.evaluate(async paths => {
      const cacheNames = (await caches.keys()).filter(name => name.startsWith('asobi-pocket-'));
      if (cacheNames.length !== 1) throw new Error('Expected exactly one active app cache');
      const cache = await caches.open(cacheNames[0]);
      return Promise.all(paths.map(async url => Boolean(await cache.match(url))));
    }, [url + cached, url + uncached])).toEqual([true, false]);

    disconnected = true;
    const home = await page.goto(url + 'index.html?asobi_test=1#game/ito');
    expect(home?.fromServiceWorker()).toBe(true);
    expect(home?.status()).toBe(200);
    await expect(page.locator('#btn-start-ito')).toBeVisible();

    const saved = await page.goto(url + cached);
    expect(saved?.fromServiceWorker()).toBe(true);
    expect(saved?.status()).toBe(200);
    await expect(page).toHaveTitle(/^ito（イト）お題60選/);

    const unavailable = await page.goto(url + uncached);
    expect(refused).toContain(mount + uncached);
    expect(refused).not.toContain(mount + 'index.html');
    expect(refused).not.toContain(mount + cached);
    expect(unavailable?.fromServiceWorker()).toBe(true);
    expect(unavailable?.status()).toBe(503);
    await expect(page).toHaveURL(url + uncached);
    await expect(page).toHaveTitle('接続を確認してください');
    await expect(page.locator('#games-grid')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-asobi-release', /.+/);

    disconnected = false;
    const [recovered] = await Promise.all([
      page.waitForResponse(response => response.url() === url + uncached && response.request().isNavigationRequest()),
      page.getByRole('button', { name: '再読み込み', exact: true }).click()
    ]);
    expect(recovered.fromServiceWorker()).toBe(true);
    expect(recovered.status()).toBe(200);
    await expect(page).toHaveURL(url + uncached);
    await expect(page).toHaveTitle(/^20の扉/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('20の扉');
  } finally {
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
});
