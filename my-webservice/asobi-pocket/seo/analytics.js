(() => {
  const gamePage = document.currentScript?.hasAttribute('data-game-analytics') === true;
  try {
    if (!gamePage && window.localStorage && window.localStorage.getItem('asobi_theme_dark') === 'true') {
      document.documentElement?.classList?.add('dark-mode');
    }
  } catch { /* ローカル保存不可でも記事表示を継続する。 */ }
  const measurementId = 'G-FYFPS7L9X9';
  const testMode = new URLSearchParams(window.location.search).get('asobi_test');
  let analyticsTest = testMode === '1';
  try {
    if (testMode === '1') window.sessionStorage.setItem('asobi-pocket:analytics-test', '1');
    if (testMode === '0') window.sessionStorage.removeItem('asobi-pocket:analytics-test');
    if (testMode !== '0') analyticsTest = analyticsTest || window.sessionStorage.getItem('asobi-pocket:analytics-test') === '1';
  } catch { /* 保存不可でも明示したテスト指定は適用する。 */ }
  analyticsTest = analyticsTest || window.location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  // 記事からゲームへ移動しても、同じタブのテスト操作は送信しない。
  if (analyticsTest) window['ga-disable-' + measurementId] = true;
  const campaignKeys = new Set([
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term',
    'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic', 'gclid', 'dclid', 'gbraid', 'wbraid'
  ]);
  const gameIds = new Set(gamePage && typeof GAMES_DATA !== 'undefined' ? GAMES_DATA.map(game => game.id) : []);
  function safeReferrer() {
    try {
      const url = new URL(document.referrer);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      return url.origin === window.location.origin ? url.origin + url.pathname : url.origin + '/';
    } catch { return ''; }
  }
  function pageFields(rawUrl = window.location.href) {
    const source = new URL(rawUrl, window.location.href);
    const url = new URL(window.location.href);
    url.username = ''; url.password = ''; url.search = ''; url.hash = '';
    for (const [key, value] of source.searchParams) {
      if (campaignKeys.has(key)) url.searchParams.append(key, value);
    }
    if (gamePage) {
      const gameId = /^#game\/([a-z0-9-]+)(?:\?|$)/.exec(source.hash)?.[1];
      url.hash = gameIds.has(gameId) ? 'game/' + gameId : 'home';
    }
    return { page_location: url.href, page_path: url.pathname + url.search + url.hash, page_referrer: safeReferrer() };
  }
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag(){ window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  // 最初の自動イベントにも、自作のお題や未知のURLパラメータを含めない。
  window.gtag('set', pageFields());
  window.gtag('config', measurementId, { anonymize_ip: true, content_group: 'Asobi Pocket', send_page_view: !gamePage });

  let loaded = false;
  const loadAnalytics = () => {
    if (loaded || analyticsTest || window['ga-disable-' + measurementId]) return;
    loaded = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.appendChild(script);
  };
  ['pointerdown','keydown','scroll'].forEach((eventName) => {
    window.addEventListener(eventName, loadAnalytics, { once: true, passive: true });
  });
  window.addEventListener('load', () => window.setTimeout(loadAnalytics, 2500), { once: true });

  if (gamePage) {
    const trackPageView = (path, title = document.title) => {
      const fields = pageFields(path);
      window.gtag('set', fields);
      window.gtag('event', 'page_view', { ...fields, page_title: title });
      const gameId = new URL(fields.page_location).hash.slice('#game/'.length);
      if (gameIds.has(gameId)) window.gtag('event', 'asobi_game_view', { game_id: gameId });
    };
    window.Analytics = {
      track(eventName, params = {}) {
        if (Object.hasOwn(params, 'game_id') && !gameIds.has(params.game_id)) return;
        window.gtag('event', eventName, { ...params, ...pageFields() });
      },
      trackPageView
    };
    window.addEventListener('load', () => trackPageView(), { once: true });
    window.addEventListener('hashchange', () => trackPageView());
    return;
  }

  const articleSlug = window.location.pathname.split('/').filter(Boolean).pop() || 'seo-index';
  const seoHubUrl = 'https://katakatalab.com/asobi-pocket/seo/';
  const analyticsOnly = document.currentScript?.hasAttribute('data-analytics-only') === true;

  const isSeoHub =
    window.location.pathname.endsWith('/seo/') ||
    window.location.pathname.endsWith('/seo/index.html');

  const findArticleJsonLd = () => {
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const parsed = JSON.parse(script.textContent || '{}');
        const nodes = Array.isArray(parsed) ? parsed : [parsed];
        for (const node of nodes) {
          if (node && node['@type'] === 'Article') return node;
          if (node && Array.isArray(node['@graph'])) {
            const article = node['@graph'].find(item => item && item['@type'] === 'Article');
            if (article) return article;
          }
        }
      } catch {
        // A malformed unrelated JSON-LD block must not break navigation or analytics.
      }
    }
    return null;
  };

  const formatJpDate = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return '';
    return `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日`;
  };

  const ensureVisibleArticleMetadata = () => {
    if (isSeoHub || document.querySelector('.seo-byline')) return;
    const hero = document.querySelector('.seo-hero');
    if (!hero) return;

    const article = findArticleJsonLd();
    const modified = article && article.dateModified;
    const displayDate = formatJpDate(modified);
    const byline = document.createElement('div');
    byline.className = 'seo-byline';
    byline.setAttribute('aria-label', '記事情報');

    const editor = document.createElement('span');
    editor.textContent = '編集: KatakataLab';
    byline.appendChild(editor);

    if (modified && displayDate) {
      const time = document.createElement('time');
      time.dateTime = String(modified).slice(0, 10);
      time.textContent = `更新: ${displayDate}`;
      byline.appendChild(time);
    }

    hero.appendChild(byline);
  };

  if (!isSeoHub && !analyticsOnly) {
    const breadcrumb = document.querySelector('.seo-breadcrumbs');
    const rootLink = breadcrumb && breadcrumb.querySelector('a[href="../"]');
    const heading = document.querySelector('h1');

    if (breadcrumb && rootLink && heading) {
      const hubLink = document.createElement('a');
      hubLink.href = './';
      hubLink.textContent = 'ゲーム特集';
      breadcrumb.replaceChildren(
        rootLink,
        document.createTextNode(' / '),
        hubLink,
        document.createTextNode(` / ${heading.textContent.trim()}`)
      );
    }

    const hasBreadcrumbJsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
      .some((script) => script.textContent.includes('BreadcrumbList'));

    if (!hasBreadcrumbJsonLd && heading) {
      const breadcrumbJsonLd = document.createElement('script');
      breadcrumbJsonLd.type = 'application/ld+json';
      breadcrumbJsonLd.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'あそびポケット',
            item: 'https://katakatalab.com/asobi-pocket/'
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'ゲーム特集',
            item: seoHubUrl
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: heading.textContent.trim()
          }
        ]
      });
      document.head.appendChild(breadcrumbJsonLd);
    }
  }

  if (!analyticsOnly) ensureVisibleArticleMetadata();

  // Analytics must never sit on the critical path from an SEO article to a
  // playable game. Queue the event with beacon transport and let the browser
  // follow the link immediately.
  const trackNavigation = (link, eventName, params) => {
    loadAnalytics();
    window.gtag('event', eventName, {
      ...params,
      transport_type: 'beacon'
    });
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    const linkText = (link.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);

    if (href.startsWith('../#game/')) {
      trackNavigation(link, 'asobi_seo_game_click', {
        article_slug: articleSlug,
        game_id: href.slice('../#game/'.length).split('?')[0],
        link_text: linkText
      });
      return;
    }

    if (href === './' || href === 'index.html' || /^[^#?]+\.html(?:[?#].*)?$/.test(href)) {
      trackNavigation(link, 'asobi_seo_related_click', {
        article_slug: articleSlug,
        target_slug: href === './' ? 'seo-index' : href.split(/[?#]/)[0],
        link_text: linkText
      });
    }
  });
})();
