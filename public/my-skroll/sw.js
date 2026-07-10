/* my-skroll sw.js — LATCH L2 (rnd/LATCH-PORTAL-DOOR.md). Discipline: NEVER serve stale app code.
 * network-first for HTML/app; cache-first ONLY for versioned immutables (?v= libs, icons). */
const IMMUTABLE = /(\?v=\d|\/icon-\d+\.png$)/;
const CACHE = 'my-skroll-v1';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (IMMUTABLE.test(url.pathname + url.search)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() =>
      new Response('<meta charset="utf-8"><body style="background:#05060a;color:#e6edf3;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column"><div style="font-size:52px">🚪</div><h2>This door needs the network</h2><p style="color:#8b949e">Reconnect and reload.</p></body>',
        { headers: { 'content-type': 'text/html' } })));
  }
});
