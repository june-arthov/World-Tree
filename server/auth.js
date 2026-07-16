const crypto = require('crypto');

// TURN (coturn) shared secret
const TURN_SECRET = process.env.TURN_SECRET || '';
const TURN_HOST = process.env.TURN_HOST || 'xibudojo.com';
const TURN_TTL_SEC = 3600;

// Supabase JWT verification
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ldefbwepuneaapazeqxp.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_JWT_SECRET = process.env.SUPABASE_JWT_SECRET || '';   // secretscan:allow (env read, no literal)
const AUTH_CACHE_TTL_MS = 5 * 60 * 1000;
const _authCache = new Map();

function _b64urlDecode(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
  return Buffer.from(b64, 'base64');
}

function verifyJwtLocally(token) {
  if (!SUPABASE_JWT_SECRET) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(_b64urlDecode(parts[0]).toString('utf8'));
    if (header.alg !== 'HS256') return null;
    const sigInput = parts[0] + '.' + parts[1];
    const expected = crypto.createHmac('sha256', SUPABASE_JWT_SECRET).update(sigInput).digest();
    const actual = _b64urlDecode(parts[2]);
    if (expected.length !== actual.length) return null;
    if (!crypto.timingSafeEqual(expected, actual)) return null;
    const payload = JSON.parse(_b64urlDecode(parts[1]).toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) return null;
    if (payload.nbf && payload.nbf > now) return null;
    if (!payload.sub) return null;
    return { id: payload.sub, email: payload.email, role: payload.role || 'authenticated', _local: true, _exp: payload.exp };
  } catch (e) {
    return null;
  }
}

async function verifySupabaseToken(token) {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  const cached = _authCache.get(token);
  if (cached && cached.expires > Date.now()) return cached.user;

  const local = verifyJwtLocally(token);
  if (local) {
    const ttl = Math.min(Date.now() + AUTH_CACHE_TTL_MS, (local._exp || 0) * 1000);
    _authCache.set(token, { user: local, expires: ttl });
    return local;
  }

  try {
    const resp = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { Authorization: 'Bearer ' + token, apikey: SUPABASE_ANON_KEY }
    });
    if (!resp.ok) return null;
    const user = await resp.json();
    if (!user || !user.id) return null;
    _authCache.set(token, { user, expires: Date.now() + AUTH_CACHE_TTL_MS });
    return user;
  } catch (e) {
    console.warn('[auth] Supabase verify error:', e.message);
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
