// 聖書のあゆみ（Web アプリ版）のサービスワーカー
// アプリのファイルを端末の中にしまっておき、ネットがないときもアプリを開けるようにする
// 記録は localStorage にあるので、ここでは扱わない（記録はこのファイルとは関係なく、いつも端末の中）
// ※ アプリのファイルを足したり名前を変えたりしたときは、VERSION の数字を1つ上げる

const VERSION = "bibleWalk-v11";
const FILES = [
  "./", "./index.html", "./style.css", "./data.js", "./logic.js", "./app.js", "./manifest.json",
  "./icon.png", "./icon-192.png", "./icon-512.png", "./deco-left.svg", "./deco-right.svg", "./bible.svg", "./privacy.html",
];

// 入れたとき：全部のファイルをしまう
self.addEventListener("install", event => {
  // cache: "reload"：iPhone がとっておいた古いファイルを使わず、必ず GitHub から新しく受け取る
  event.waitUntil(caches.open(VERSION)
    .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

// 新しい版になったとき：古い版でしまったファイルを片付ける
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("bibleWalk-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// ファイルを読むとき：しまってあるものをすぐ使い、ネットがあれば裏で新しいものに入れ替えておく
// （次に開いたときに新しい版になる）。アクセス解析など、ほかのサイトへの通信には手を出さない
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(VERSION).then(async cache => {
    // 「https://bible-walk.github.io/」のようにファイル名がないときは index.html を使う
    const key = req.mode === "navigate" && new URL(req.url).pathname.endsWith("/") ? "./index.html" : req;
    const saved = await cache.match(key, { ignoreSearch: true });
    // cache: "no-cache"：とっておいたファイルがあっても、GitHub に新しいものがないか必ず確かめる
    const fresh = fetch(req.url, { cache: "no-cache" }).then(res => {
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (saved) { event.waitUntil(fresh); return saved; }
    return (await fresh) || new Response("", { status: 503, statusText: "Offline" });
  }));
});
