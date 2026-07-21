// a60 mirror worker — Cloudflare Worker reverse-proxy for dreamballz.com (bd a60).
// Purpose: a friend on Surfshark VPN ("CleanWeb") cannot load dreamballz.com — the filter kills
// either the DNS name or the origin IP. A *.workers.dev URL resolves to Cloudflare edge only, so
// neither our hostname nor our origin IP is visible to the filter. This proxies EVERYTHING
// (HTML/JS/assets/API) and rewrites absolute self-references so the app stays on the mirror host.
// WS note: the room websocket connects same-origin (wss://<mirror>/) and Workers pass Upgrade
// requests through fetch() to the origin.
//
// Deploy (after Cloudflare MCP auth): name "dreamballz-mirror" → https://dreamballz-mirror.<acct>.workers.dev
const ORIGIN = 'https://dreamballz.com';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = ORIGIN + url.pathname + url.search;
    const init = {
      method: request.method,
      headers: new Headers(request.headers),
      body: (request.method === 'GET' || request.method === 'HEAD') ? undefined : request.body,
      redirect: 'manual',
    };
    init.headers.set('Host', 'dreamballz.com');
    init.headers.set('X-Forwarded-Host', url.hostname);   // let the origin know it's the mirror
    const resp = await fetch(target, init);

    // Rewrite absolute self-references in text bodies so navigation stays on the mirror.
    const ct = resp.headers.get('content-type') || '';
    const headers = new Headers(resp.headers);
    headers.delete('content-security-policy');            // CSP names dreamballz.com; drop on the mirror
    if (/text\/html|javascript|application\/json|text\/css/.test(ct)) {
      let body = await resp.text();
      body = body.split('https://dreamballz.com').join('https://' + url.hostname)
                 .split('wss://dreamballz.com').join('wss://' + url.hostname);
      return new Response(body, { status: resp.status, headers });
    }
    return new Response(resp.body, { status: resp.status, headers });
  },
};
