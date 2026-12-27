'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP_ROOT = path.join(__dirname, '../my-webservice/asobi-pocket');
const SEO_ROOT = path.join(APP_ROOT, 'seo');
const LEGACY_ALIASES = new Set([
  'two-players.html',
  'no-tools.html',
  'nomikai.html',
  'large-group.html',
  'waiting-time.html',
  'drive.html',
  'ng-word.html',
  'shiritori-rule.html'
]);

function loadGames() {
  const source = fs.readFileSync(path.join(APP_ROOT, 'data/games.js'), 'utf8') + '\n;globalThis.__G = GAMES_DATA;';
  const ctx = {};
  vm.runInNewContext(source, ctx, { timeout: 2000 });
  return ctx.__G;
}

function parseJsonLd(html) {
  const nodes = [];
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const parsed = JSON.parse(match[1]);
    if (Array.isArray(parsed)) nodes.push(...parsed);
    else if (Array.isArray(parsed['@graph'])) nodes.push(...parsed['@graph']);
    else nodes.push(parsed);
  }
  return nodes;
}

test('本文・ゲームデータと構造化データ・テキスト索引を同期する', () => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.platform === 'win32' ? 'python' : 'python3',
    [path.join(__dirname, '../scripts/sync-asobi-references.py'), '--check']);
  const read = name => fs.readFileSync(path.join(APP_ROOT, name), 'utf8');
  const catalog = parseJsonLd(read('index.html')).find(n => n['@type'] === 'ItemList');
  const games = loadGames();
  for (const [i, entry] of catalog.itemListElement.entries()) {
    const g = games[i];
    assert.equal(entry.item['@id'], entry.url);
    assert.equal(entry.item.name, g.title);
    if (['U', 'merged'].includes(g.section)) {
      assert.notEqual(entry.item['@type'], 'Game');
    } else {
      const count = entry.item.numberOfPlayers;
      assert.equal(count.minValue, g.minPlayers);
      assert.equal(count.maxValue, g.maxPlayers === 99 ? undefined : g.maxPlayers);
    }
  }
  const full = read('llms-full.txt');
  for (const text of [full, read('llms.txt')]) {
    assert.ok(text.includes(games.find(g => g.id === 'ng-word').preparation));
    assert.doesNotMatch(text, /全32ゲーム|全32種類のゲーム|99人/);
  }
  const hub = parseJsonLd(read('seo/index.html')).find(n => n['@type'] === 'CollectionPage');
  for (const entry of hub.mainEntity.itemListElement) {
    const src = read('seo/' + path.basename(entry.url));
    const nodes = parseJsonLd(src);
    const article = nodes.find(n => n['@type'] === 'Article');
    assert.equal(entry.item['@id'], article['@id']);
    assert.ok(visibleBody(src).includes(article.abstract), entry.url);
    const questions = nodes.find(n => n['@type'] === 'FAQPage').mainEntity;
    for (const part of [...article.hasPart, ...questions]) {
      const url = new URL(part.url);
      assert.equal(url.origin + url.pathname, article.url);
      assert.ok(url.hash);
      assert.equal(src.split(' id="' + url.hash.slice(1) + '"').length, 2, part.url);
      assert.ok(full.includes(part.url), part.url);
    }
    for (const item of article.mentions) {
      assert.ok(src.includes('#game/' + item.url.split('#game/')[1]));
      assert.ok(catalog.itemListElement.some(g => g.url === item.url));
    }
  }
  for (const id of ['group-sizes', 'time-plans', 'screen-sharing', 'participation']) {
    assert.ok(full.includes('classroom-recreation-games.html#' + id));
  }
  assert.ok(full.includes('30人 / 6班×5人'));
});

function visibleBody(html) {
  return html.slice(html.indexOf('<body'))
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

function assertVisibleFaq(html, faq, label) {
  assert.ok(Array.isArray(faq.mainEntity) && faq.mainEntity.length > 0, label + ': FAQ missing entries');
  const body = visibleBody(html);
  for (const entry of faq.mainEntity) {
    assert.ok(body.includes(String(entry.name).replace(/\s+/g, ' ').trim()), label + ': question not visible ' + entry.name);
    assert.ok(body.includes(String(entry.acceptedAnswer.text).replace(/\s+/g, ' ').trim()), label + ': answer not visible ' + entry.name);
  }
}

test('llms.txt と llms-full.txt が全32ゲーム・全38正規記事を網羅している', () => {
  const games = loadGames();
  assert.equal(games.length, 32);

  const llms = fs.readFileSync(path.join(APP_ROOT, 'llms.txt'), 'utf8');
  const llmsFull = fs.readFileSync(path.join(APP_ROOT, 'llms-full.txt'), 'utf8');

  for (const game of games) {
    const gameUrl = `https://katakatalab.com/asobi-pocket/#game/${game.id}`;
    assert.ok(llms.includes(gameUrl), `llms.txt missing game ${game.id}`);
    assert.ok(llmsFull.includes(gameUrl), `llms-full.txt missing game ${game.id}`);
  }

  const canonicalArticles = fs.readdirSync(SEO_ROOT)
    .filter(f => f.endsWith('.html') && f !== 'index.html' && !LEGACY_ALIASES.has(f))
    .sort();
  assert.equal(canonicalArticles.length, 38);

  const hub = fs.readFileSync(path.join(SEO_ROOT, 'index.html'), 'utf8');
  const list = parseJsonLd(hub).find(n => n['@type'] === 'CollectionPage').mainEntity;
  assert.equal(list.numberOfItems, canonicalArticles.length);
  assert.equal(list.itemListElement.length, canonicalArticles.length);
  const listed = new Set(list.itemListElement.map(item => item.url));
  for (const file of canonicalArticles) {
    const url = `https://katakatalab.com/asobi-pocket/seo/${file}`;
    assert.ok(listed.has(url), `特集一覧の構造化データに ${file} がありません`);
    assert.ok(llms.includes(url), `llms.txt missing canonical guide ${file}`);
    assert.ok(llmsFull.includes(url), `llms-full.txt missing canonical guide ${file}`);
  }
});

test('robots.txt が検索エンジン・AI検索クローラー・サイトマップ・llms.txtを明示している', () => {
  const robots = fs.readFileSync(path.join(APP_ROOT, 'robots.txt'), 'utf8');
  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /User-agent:\s*OAI-SearchBot/);
  assert.match(robots, /User-agent:\s*PerplexityBot/);
  assert.match(robots, /User-agent:\s*ClaudeBot/);
  assert.match(robots, /Sitemap:\s*https:\/\/katakatalab\.com\/asobi-pocket\/sitemap\.xml/);
  assert.ok(robots.includes('https://katakatalab.com/asobi-pocket/llms.txt'));
});

test('トップ index.html に llms.txt 参照と WebApplication / ItemList / FAQPage 構造化データがある', () => {
  const indexHtml = fs.readFileSync(path.join(APP_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('href="https://katakatalab.com/asobi-pocket/llms.txt"'));
  assert.doesNotMatch(indexHtml, /aggregateRating/i);

  const nodes = parseJsonLd(indexHtml);
  const types = new Set(nodes.map(n => n['@type']));
  assert.ok(types.has('WebSite'));
  assert.ok(types.has('WebApplication'));
  assert.ok(types.has('ItemList'));
  assert.ok(types.has('FAQPage'));

  const webApp = nodes.find(n => n['@type'] === 'WebApplication');
  const games = loadGames();
  const list = nodes.find(n => n['@type'] === 'ItemList');
  assert.equal(list.numberOfItems, games.length);
  assert.deepEqual(list.itemListElement.map(item => [item.name, item.url]),
    Array.from(games, game => [game.title, 'https://katakatalab.com/asobi-pocket/#game/' + game.id]));
  assert.ok(Array.isArray(webApp.featureList) && webApp.featureList.length >= 4);
  const faq = nodes.find(n => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 3);
  assertVisibleFaq(indexHtml, faq, 'top');
});

test('全38正規SEO記事に回答要約ボックス・更新日・Article/FAQPage/BreadcrumbList JSON-LDが揃っている', () => {
  const canonicalArticles = fs.readdirSync(SEO_ROOT)
    .filter(f => f.endsWith('.html') && f !== 'index.html' && !LEGACY_ALIASES.has(f))
    .sort();
  assert.equal(canonicalArticles.length, 38);

  for (const file of canonicalArticles) {
    const html = fs.readFileSync(path.join(SEO_ROOT, file), 'utf8');
    assert.ok(html.includes('class="seo-answer-box"'), `${file}: missing seo-answer-box`);
    assert.ok(html.includes('class="seo-byline"'), `${file}: missing static seo-byline`);
    assert.ok(html.includes('class="seo-article-note"'), `${file}: missing seo-article-note`);
    assert.ok(html.includes('href="../style.css"'), `${file}: must reference exact ../style.css`);
    assert.doesNotMatch(html, /aggregateRating/i, `${file}: aggregateRating is forbidden`);

    const nodes = parseJsonLd(html);
    const types = new Set(nodes.map(n => n['@type']));
    assert.ok(types.has('Article'), `${file}: missing Article JSON-LD`);
    assert.ok(types.has('FAQPage'), `${file}: missing FAQPage JSON-LD`);
    assert.ok(types.has('BreadcrumbList'), `${file}: missing BreadcrumbList JSON-LD`);
    assertVisibleFaq(html, nodes.find(n => n['@type'] === 'FAQPage'), file);

    const article = nodes.find(n => n['@type'] === 'Article');
    assert.equal(article.url, article.mainEntityOfPage, file);
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(description, file);
    assert.equal(article.description, description.replace(/&amp;/g, '&').replace(/&quot;/g, '"'), file);
    const timeMatch = html.match(/<time\s+datetime="(\d{4}-\d{2}-\d{2})"/);
    assert.ok(timeMatch, `${file}: missing visible <time datetime>`);
    assert.equal(timeMatch[1], article.dateModified, `${file}: <time> must match Article.dateModified`);
  }
});
