'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scope = 'https://example.test/asobi-pocket/';
const read = file => fs.readFileSync(path.resolve(__dirname, '../my-webservice/asobi-pocket', file), 'utf8');
const article = 'seo/two-player-games.html';
const homepage = '<html lang="ja"><script src="data/games.js"></script></html>';
const offline = () => Promise.reject(new Error('offline'));

function html(body, status = 200) {
  const response = new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  // Same-origin fetches are "basic" in the browser; Node's synthetic responses are "default".
  return Object.defineProperty(response, 'type', { value: 'basic' });
}

// Execute the actual worker and its imported runtime with isolated network and cache.
function worker({ fetch = offline, storage = true, defaults = false } = {}) {
  const handlers = {};
  const data = new Map([[scope + 'index.html', html(homepage)]]);
  const cache = {
    match: async key => data.get(key)?.clone(),
    put: async (key, response) => data.set(key, response),
    keys: async () => Array.from(data.keys(), url => ({ url }))
  };
  const self = {
    location: new URL('sw.js', scope), registration: { scope },
    addEventListener: (name, fn) => { handlers[name] = fn; }
  };
  const context = vm.createContext({
    self, URL, Headers, Response, fetch, AbortController, setTimeout, clearTimeout,
    caches: { open: async () => { if (!storage) throw new Error('unavailable'); return cache; } },
    importScripts: file => vm.runInContext(read(file), context)
  });
  if (defaults) {
    vm.runInContext(read('pwa-runtime.js'), context);
    self.PwaRuntime.configure({ cacheName: 'other', cachePrefix: 'other-', assets: ['./index.html'] });
  } else {
    vm.runInContext(read('sw.js'), context);
  }
  return async (target, overrides = {}) => {
    const waits = [];
    let result;
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', url: new URL(target, scope).href, ...overrides },
      waitUntil: promise => waits.push(promise),
      respondWith: response => { result = response; }
    });
    const response = await result;
    await Promise.all(waits);
    return response;
  };
}

async function checkFailure(response) {
  assert.equal(response.status, 503);
  assert.match(response.headers.get('Content-Type'), /^text\/html/i);
  const body = await response.text();
  assert.match(body, /location\.reload\(\)/);
  assert.doesNotMatch(body, /\b(?:src|href)=|data-asobi-release/);
}

test('uncached offline article never runs home scripts under /seo/', async () => {
  await checkFailure(await worker()(article + '?asobi_test=1#quick'));
});
test('uncached nested index is not the app entry', async () => {
  await checkFailure(await worker()('seo/index.html'));
});
test('a server failure on an article still gives a standalone retry, not the home page', async () => {
  await checkFailure(await worker({ fetch: async () => html('down', 502) })(article));
});
test('a real 404 is not replaced', async () => {
  const response = await worker({ fetch: async () => html('missing', 404) })('seo/missing.html');
  assert.equal(response.status, 404);
  assert.equal(await response.text(), 'missing');
});
test('successful retry saves the article for offline use without a query', async () => {
  let requests = 0;
  const visit = worker({ fetch: async () => ++requests === 2 ? html('article content') : offline() });
  await checkFailure(await visit(article));
  assert.equal(await (await visit(article + '?asobi_test=1')).text(), 'article content');
  assert.equal(await (await visit(article)).text(), 'article content');
  assert.equal(requests, 2);
});
test('root without its own entry uses the cached index; both entry URLs keep the release marker', async () => {
  const visit = worker();
  for (const entry of ['?asobi_test=1#game/ito', 'index.html#game/katakana-ban']) {
    const response = await visit(entry);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /data-asobi-release="asobi-pocket-[^"]+"[^>]*><script src="data\/games.js"/);
  }
});
test('no cache and no network keeps the existing retry page', async () => {
  const visit = worker({ storage: false });
  await checkFailure(await visit(article));
  await checkFailure(await visit('./'));
});
test('asset failures and requests outside the app keep their existing handling', async () => {
  const visit = worker();
  assert.equal((await visit('seo/missing.js', { mode: 'no-cors', destination: 'script' })).type, 'error');
  assert.equal(await visit('../other/'), undefined);
  assert.equal(await visit(article, { method: 'POST' }), undefined);
});
test('runtime still allows SPA fallback for consumers that have not opted in', async () => {
  const response = await worker({ defaults: true })('spa/deep-link');
  assert.equal(await response.text(), homepage);
});
