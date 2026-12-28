const CACHE_NAME = "asobi-pocket-20261228-furigana-v92";

// 起動に必要な資産を一括で保存し、欠けた版を有効化しない。
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./terms.html",
  "./privacy.html",
  "./style.css",
  "./style.css?v=20261228-furigana-v92",
  "./evolution.css?v=20261227-discovery",
  "./js/evolution.js",
  "./assets/pocket-mark.svg",
  "./manifest.json",
  "./data/games.js",
  "./data/furigana.js",
  "./js/furigana.js",
  "./data/article-topics.js",
  "./js/audio.js",
  "./js/confetti.js",
  "./js/game-result.js",
  "./js/toast.js",
  "./js/tools.js",
  "./js/app.js",
  "./seo/ito-odai.html",
  "./seo/wordwolf-odai.html",
  "./seo/asa-sore-odai.html",
  "./seo/sea-turtle-quiz.html",
  "./seo/article-navigation.css?v=20261118-play"
];

const QUALITY_ASSETS = [
  "./quality-ui.css",
  "./js/quality/data-contract.js",
  "./js/quality/tool-fixes.js",
  "./js/quality/product-ux.js"
];


// 自分の範囲だけを扱い、インストール済みの画面を通信待ちで止めない。
importScripts('./pwa-runtime.js');
self.PwaRuntime.configure({
  cacheName: CACHE_NAME,
  cachePrefix: 'asobi-pocket-',
  fallbackOnlyAtEntry: true,
  assets: [...CORE_ASSETS, ...QUALITY_ASSETS, "./pwa-runtime.js", "./assets/pocket-192.png", "./assets/pocket-512.png", "./seo/seo-guide.css", "./seo/analytics.js"]
});
