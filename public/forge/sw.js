/* forge sw.js — LATCH L1 (rnd/LATCH-PORTAL-DOOR.md). Discipline: NEVER serve stale app code.
 * network-first for HTML/app; cache-first ONLY for versioned immutables (/vendor/three168, icons).
 * Offline = a graceful message, never an old editor (the SW-staleness trap is the nginx
 * split-brain class of bug — we refuse it by design). */
const IMMUTABLE = /^\/(vendor\/three168\/|forge\/icon-)/;
const CACHE = 'forge-v3';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;                    // never touch cross-origin
  if (e.request.method !== 'GET') return;                              // Cache API only supports GET (HEAD/POST would throw on put)
  if (IMMUTABLE.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  // network-first with a graceful offline fallback for navigations
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() =>
      new Response('<meta charset="utf-8"><body style="background:#05060a;color:#e6edf3;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column"><div style="font-size:52px">⚒️</div><h2>The Forge needs the network</h2><p style="color:#8b949e">Reconnect and reload — your dreamballs are safe in your catalogue.</p></body>',
        { headers: { 'content-type': 'text/html' } })));
  }
});
