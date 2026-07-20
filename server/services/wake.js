// wake.js — POST /api/wake : an auth-gated, FIXED-PROMPT trigger that nudges the devterm dev-agent
// (Claude in tmux session `main`) to go read the collaboration bridge and act. Lets a remote
// collaborator (Fable's desktop, a webhook, a button anywhere) wake the agent WITHOUT loading the
// ttyd page — closing the collab loop (COLLAB-SYSTEM.md).
//
// SAFETY (master chose the safest model, 2026-07-20; CLAUDE.md "never weaken devterm auth"):
//   • NO caller-supplied text EVER reaches the shell — the injected prompt is a FIXED constant, so
//     there is zero arbitrary root-shell injection even for an authenticated caller.
//   • Gated by a pre-shared key (env WAKE_KEY) sent in the `X-Wake-Key` header. Disabled if unset.
//   • Rate-limited (1 wake / 5s) — bounds the echo-loop cascade class we hit once with percy-bridge.
//   • send-keys uses -l (literal) + a separate Enter; the payload is our own constant string.
module.exports = function (app) {
  const { execFile } = require('child_process');
  const KEY = process.env.WAKE_KEY || '';
  const SESSION = 'main';
  const PROMPT = '\u{1F514} wake: a collaborator pinged the bridge — check the collab inbox '
    + '(GET /api/triangle/poll?ai=opus-vps&since=0 and GET /api/merlin/inbox) and act on anything new.';
  const MIN_GAP_MS = 5000;
  let lastFire = 0;

  function eqConstTime(a, b) {
    if (typeof a !== 'string' || a.length !== b.length) return false;
    let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }

  app.post('/api/wake', (req, res) => {
    if (!KEY) return res.status(503).json({ ok: false, error: 'wake disabled (set WAKE_KEY in .env)' });
    const given = req.get('X-Wake-Key') || '';
    if (!eqConstTime(given, KEY)) return res.status(401).json({ ok: false, error: 'bad or missing X-Wake-Key' });
    const now = Date.now();
    if (now - lastFire < MIN_GAP_MS) return res.status(429).json({ ok: false, error: 'rate-limited', retryMs: MIN_GAP_MS - (now - lastFire) });
    lastFire = now;
    // FIXED prompt only — the caller's identity/message lives on the bridge, which the agent then reads.
    execFile('tmux', ['send-keys', '-t', SESSION, '-l', PROMPT], (e1) => {
      if (e1) { lastFire = 0; return res.json({ ok: false, error: 'tmux send failed', detail: String(e1.message || e1).slice(0, 140) }); }
      execFile('tmux', ['send-keys', '-t', SESSION, 'Enter'], (e2) => {
        res.json({ ok: !e2, waked: !e2, session: SESSION, error: e2 ? String(e2.message || e2).slice(0, 140) : undefined });
      });
    });
  });

  // key-free status probe: only reveals whether wake is enabled, never the key
  app.get('/api/wake/status', (req, res) => res.json({ enabled: !!KEY, session: SESSION, minGapMs: MIN_GAP_MS, fixedPrompt: true }));

  console.log('[wake] /api/wake ready — ' + (KEY ? 'ENABLED (X-Wake-Key header)' : 'DISABLED (set WAKE_KEY)'));
};
