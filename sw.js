// Offline support. Every request checks GitHub for a newer copy first ("no-cache"
// skips the browser's 10-minute cache), so updates show up on the next open.
// When there is no connection, the last saved copy is used instead.
const CACHE = 'ff-v4';
const ASSETS = ['./', 'index.html', 'styles.css', 'config.js', 'avatars.js', 'app.js', 'modes.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'no-cache' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // Only this app's old caches: the stock game shares this web address and its caches start with "sg-".
    .then(keys => Promise.all(keys.filter(k => k.startsWith('ff-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Page loads can't be copied with new options, so fetch them by URL.
  const fresh = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(req, { cache: 'no-cache' });
  e.respondWith(
    fresh.then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(r => r || caches.match('index.html')))
  );
});
