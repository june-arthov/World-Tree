const crypto = require('crypto');

// TURN (coturn) shared secret
const TURN_SECRET = process.env.TURN_SECRET || '';
const TURN_HOST = process.env.TURN_HOST || 'dreamballz.com';
const TURN_TTL_SEC = 3600;

// (Supabase JWT verification lived here — removed. See the decommission note below.)
const _authCache = new Map();   // kept: exported below; harmlessly empty now

// SUPABASE DECOMMISSIONED (owner directive 2026-07-17): the box no longer talks to Supabase at all —
// no JWT verification, no /auth/v1/user calls. Token auth is therefore always rejected and every
// client lands on the independent GUEST lane (handler.js: {guest:true, password}). The function
// keeps its name/shape because handler.js imports it; it simply never authenticates anyone.
async function verifySupabaseToken() { return null; }

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of _authCache) if (v.expires <= now) _authCache.delete(k);
}, 60 * 1000).unref?.();

function extractToken(req) {
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (m) return m[1];
  if (req.query && req.query.token) return String(req.query.token);
  return null;
}

async function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  const user = await verifySupabaseToken(token);
  if (!user) return res.status(401).json({ error: 'Invalid or expired token' });
  req.user = user;
  req.userId = user.id;
  next();
}

function rateLimit({ windowMs, max, key }) {
  const buckets = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, ts] of buckets) {
      const trimmed = ts.filter(t => t > cutoff);
      if (!trimmed.length) buckets.delete(k); else buckets.set(k, trimmed);
    }
  }, windowMs).unref?.();
  return (req, res, next) => {
    const k = (typeof key === 'function' ? key(req) : null) || req.userId || req.ip || 'anon';
    const now = Date.now();
    const cutoff = now - windowMs;
    const arr = (buckets.get(k) || []).filter(t => t > cutoff);
    if (arr.length >= max) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      return res.status(429).json({ error: 'Rate limit exceeded', max, windowMs });
    }
    arr.push(now);
    buckets.set(k, arr);
    next();
  };
}

// RTCPeerConnection-shaped iceServers (STUN + time-limited TURN creds) for the WS `init`
// payload — guests need TURN too, and the /api/turn-credentials endpoint requires a Supabase
// login. Without TURN, peers behind symmetric NAT / carrier CGNAT (common on mobile) complete
// signaling but never hear audio.
function turnIceServers() {
  const stun = { urls: 'stun:stun.l.google.com:19302' };
  if (!TURN_SECRET) return [stun];
  const t = generateTurnCredentials();
  const turnUrls = t.urls.filter(u => u.startsWith('turn:') || u.startsWith('turns:'));
  return [stun, { urls: turnUrls, username: t.username, credential: t.credential }];
}

function generateTurnCredentials() {
  const expiry = Math.floor(Date.now() / 1000) + TURN_TTL_SEC;
  const username = expiry + ':worldtree';
  const hmac = crypto.createHmac('sha1', TURN_SECRET);
  hmac.update(username);
  const credential = hmac.digest('base64');
  return {
    username,
    credential,
    ttl: TURN_TTL_SEC,
    urls: [
      `stun:${TURN_HOST}:3478`,
      `turn:${TURN_HOST}:3478?transport=udp`,
      `turn:${TURN_HOST}:3478?transport=tcp`,
      `turns:${TURN_HOST}:5349?transport=tcp`
    ]
  };
}

module.exports = {
  verifySupabaseToken,
  requireAuth,
  rateLimit,
  generateTurnCredentials,
  turnIceServers,
  _authCache
};
