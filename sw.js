/* Heritage Family Worship: offline support.
   Pages and data load fresh when online and fall back to the saved copy offline.
   Images and fonts load from the saved copy. Raise VERSION when an image changes. */
const VERSION = "hfw-v4";
const SHELL = [
  "./", "index.html", "app.js", "weeks.json", "bulletins.json", "songs.json", "events.json", "config.json", "manifest.webmanifest",
  "olive.png", "cream.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon.png"
];
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const networkFirst = async (req, fallbackKey) => {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req, { cache: "no-store" });
    if (res.ok) cache.put(fallbackKey || req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(fallbackKey || req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
};

const cacheFirst = async req => {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
};

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (req.mode === "navigate" && url.origin === location.origin) {
    e.respondWith(networkFirst(req, new URL("index.html", self.registration.scope).href));
  } else if (url.origin === location.origin && /\.png$/.test(url.pathname)) {
    e.respondWith(cacheFirst(req));
  } else if (url.origin === location.origin && !url.pathname.includes("/push/")) {
    e.respondWith(networkFirst(req));
  } else if (FONTS.test(req.url)) {
    e.respondWith(cacheFirst(req));
  }
});
