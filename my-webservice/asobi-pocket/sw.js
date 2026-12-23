const CACHE_NAME = "asobi-pocket-20261223-asa-draft-v37";

// 襍ｷ蜍輔↓蠢・ｦ√↑雉・肇繧剃ｸ諡ｬ縺ｧ菫晏ｭ倥＠縲∵ｬ縺代◆迚医ｒ譛牙柑蛹悶＠縺ｪ縺・・const CORE_ASSETS = [
  "./",
  "./index.html",
  "./terms.html",
  "./privacy.html",
  "./style.css",
  "./style.css?v=20261216-game-fixes",
  "./evolution.css?v=20261203-game-nav",
  "./js/evolution.js",
  "./assets/pocket-mark.svg",
  "./manifest.json",
  "./data/games.js",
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


// 閾ｪ蛻・・遽・峇縺縺代ｒ謇ｱ縺・√う繝ｳ繧ｹ繝医・繝ｫ貂医∩縺ｮ逕ｻ髱｢繧帝壻ｿ｡蠕・■縺ｧ豁｢繧√↑縺・・importScripts('./pwa-runtime.js');
self.PwaRuntime.configure({
  cacheName: CACHE_NAME,
  cachePrefix: 'asobi-pocket-',
  fallbackOnlyAtEntry: true,
  assets: [...CORE_ASSETS, ...QUALITY_ASSETS, "./pwa-runtime.js", "./assets/pocket-192.png", "./assets/pocket-512.png", "./seo/seo-guide.css", "./seo/analytics.js"]
});
