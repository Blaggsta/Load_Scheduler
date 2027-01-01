// Offline support for the live site. Online, people always get the newest version;
// the stored copy is used with no connection, or if the connection is very slow.
// App files only: plans live in localStorage, never here.
const CACHE = "loadscheduler-v1";
const WAIT = 5000;   // ms before a slow connection falls back to the stored copy
const FILES = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  const files = FILES.map(f => new Request(f, { cache: "reload" }));
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  // The other apps on blaggsta.github.io share this storage, so only clear out this app's old copies
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("loadscheduler-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url), home = new URL("./", location).href;
  if (e.request.method !== "GET" || !url.href.startsWith(home)) return;
  const path = url.origin + url.pathname;
  const key = path === home + "index.html" ? home : path;   // both addresses are the same page
  const fresh = fetch(key, { cache: "no-cache" }).then(async res => {
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const stored = await (await caches.open(CACHE)).match(key);
    if (!stored) return fresh;
    const slow = new Promise(done => setTimeout(done, WAIT, stored));
    return Promise.race([fresh.then(res => res.status >= 500 ? stored : res, () => stored), slow]);
  })());
});
