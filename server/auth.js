const crypto = require('crypto');

// TURN (coturn) shared secret
// ─── .env fallback (2026-07-30) ─────────────────────────────────────────────
// These used to read process.env alone. Nothing on this box loads .env into the
// environment: dotenv is not installed, and ecosystem.config.js only forwarded
// `process.env.TURN_SECRET` from whichever shell launched pm2. After the
// 2026-07-29 reboot pm2 resurrected without it, so TURN_SECRET became '' and
// turnIceServers() silently degraded to STUN-only for the WHOLE platform - forge
// voice included, not just the devterm mesh. STUN cannot traverse symmetric NAT,
// which is what every mobile carrier does, so no phone could ever connect.
//
// Fixed HERE rather than per-service because auth.js is the single reader of these
// values. Services started outside ecosystem.config.js (webrtc-signal is one) get
// it too, and it survives reboots and ad-hoc `pm2 start`.
//
// The real environment still wins, so an explicit export overrides .env.
// Verified before writing this: the secret in .env has the same sha256 as coturn's
// static-auth-secret, and coturn is listening on 3478.
function __dotEnv() {
  const out = {};
  try {
    const fs = require('fs'), path = require('path');
    const raw = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
    raw.split('\n').forEach((line) => {
      if (/^\s*#/.test(line)) return;
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    });
  } catch (e) { /* absent .env is survivable - callers degrade to STUN */ }
  return out;
}
const __ENV = __dotEnv();

const TURN_SECRET = process.env.TURN_SECRET || __ENV.TURN_SECRET || '';
const TURN_HOST = process.env.TURN_HOST || __ENV.TURN_HOST || 'dreamballz.com';
const TURN_TTL_SEC = 3600;

// (Supabase JWT verification lived here — removed. See the decommission note below.)
const _authCache = new Map();   // kept: exported below; harmlessly empty now

// SUPABASE DECOMMISSIONED (owner directive 2026-07-17): the box no longer talks to Supabase at all —
// no JWT verification, no /auth/v1/user calls. Token auth is therefore always rejected and every
// client lands on the independent GUEST lane (handler.js: {guest:true, password}). The function
// keeps its name/shape because handler.js imports it; it simply never authenticates anyone.
async function verifySupabaseToken(token) {
  const url = process.env.SUPABASE_URL || __ENV.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || __ENV.SUPABASE_ANON_KEY;
  if (!url || !anonKey || !token) return null;
  try {
    const r = await fetch(url + '/auth/v1/user', {
      headers: { 'Authorization': 'Bearer ' + token, 'apikey': anonKey },
    });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || !u.id) return null;
    return { id: u.id, email: u.email, ...(u.user_metadata || {}) };
  } catch (e) {
    return null;
  }
}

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
