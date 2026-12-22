/* A complete version is cached before activation. Existing tabs keep their version. */
const CACHE_PREFIX = 'grammarlab-offline-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE_NAME = CACHE_PREFIX + 'fc4e68463daed9b83ca7';
const ASSET_HASHES = {"apple-touch-icon.png": "26111fe8044cbb41ce79d0078de51c5ee04a0294a01613664cfe930ef7d32db8", "icon-192.png": "7a0501f8dcbce6b4bd9b5caa69b8dbd3e369c73f6b65aa272b6babb3eea963c1", "icon-512.png": "3e8a7a50e62e2aceee2479ed33cf8bb56a6109366deb7a614f3d5e1455be7acc", "index.html": "92ff40ed34909c4864f83fdf33f14f236111df798345754746291ae96e36f6de", "manifest.webmanifest": "bb061cb91f581a1fe5bfe5687da0c52491180f4266a01a6ccf3e00a7ce83eb3c"};

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // A static host may briefly serve old files, or an HTML fallback with HTTP 200.
    // Verify the entire download before touching the new cache.
    const verified = await Promise.all(Object.entries(ASSET_HASHES).map(async ([name, expected]) => {
      const url = new URL(name, self.registration.scope);
      const response = await fetch(url, {cache: 'reload'});
      if (!response.ok) throw new Error('Unavailable offline file: ' + name);
      const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
      const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (actual !== expected) throw new Error('Incomplete release: ' + name);
      return [url, response];
    }));
    const cache = await caches.open(CACHE_NAME);
    try {
      for (const [url, response] of verified) await cache.put(url, response);
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (event.request.mode === 'navigate') {
      return await cache.match(new URL('index.html', self.registration.scope)) || fetch(event.request);
    }
    return await cache.match(event.request, {ignoreSearch: true}) || fetch(event.request);
  })());
});
