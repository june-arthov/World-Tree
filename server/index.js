const eeveeBridge = require("./services/eevee-bridge");
const bleevrBridge = require("./services/bleevr-bridge");
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ─── Config ────────────────────────────────────────────────────────────────
const {
  WORKSPACE_DIR, ROOMS_DIR, SCENE_DIR, MODELS_DIR, DATA_DIR,
  GAME_SERVERS_FILE, GAME_SERVERS_SEED,
  TEAM_MEMBERS,
  STORE_SETTINGS_FILE, STORE_SETTINGS_SEED,
  SALES_LOGS_FILE, SALES_LOGS_SEED,
  S3_CONFIG_FILE, S3_CONFIG_SEED,
  KANBAN_FILE, KANBAN_SEED,
  CHAT_FILE, CHAT_SEED,
  saveJsonAtomic, loadJsonOrSeed, loadObjOrSeed
} = require('./config');
// ─── Auth ──────────────────────────────────────────────────────────────────
const { requireAuth, rateLimit, generateTurnCredentials, _authCache } = require('./auth');
const uploadLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });
const mutationLimiter = rateLimit({ windowMs: 60 * 1000, max: 120 });
// the LLM ask (/api/brain POST) is the expensive path — a browser banter loop can stampede it at
// 1B tokens/day. Per-CLIENT limit keyed on the real IP (X-Forwarded-For; nginx is in front and
// there's no trust-proxy, so req.ip would collapse every client into one bucket). Reads stay open.
const brainLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, key: (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'anon' });

function maxBodySize(maxBytes) {
  return (req, res, next) => {
    const len = parseInt(req.headers['content-length'] || '0', 10);
    if (len && len > maxBytes) return res.status(413).json({ error: 'Payload too large', limit: maxBytes });
    next();
  };
}

// ─── State ─────────────────────────────────────────────────────────────────
let gameServers = loadObjOrSeed(GAME_SERVERS_FILE, GAME_SERVERS_SEED);
let storeSettings = loadObjOrSeed(STORE_SETTINGS_FILE, STORE_SETTINGS_SEED);
let salesLogs = loadJsonOrSeed(SALES_LOGS_FILE, SALES_LOGS_SEED);
let s3Config = loadObjOrSeed(S3_CONFIG_FILE, S3_CONFIG_SEED);
let kanbanTasks = loadJsonOrSeed(KANBAN_FILE, KANBAN_SEED);
let chatMessages = loadJsonOrSeed(CHAT_FILE, CHAT_SEED);

// Room state
let rooms = {};
let roomPlayers = {};
const roomObjSeq = Object.create(null);
const roomWhiteboardOwner = Object.create(null);

// Load rooms from disk
try {
  if (fs.existsSync(ROOMS_DIR)) {
    fs.readdirSync(ROOMS_DIR).forEach(slug => {
      const metaPath = path.join(ROOMS_DIR, slug, 'meta.json');
      if (fs.existsSync(metaPath)) {
        try { rooms[slug] = JSON.parse(fs.readFileSync(metaPath, 'utf8')); roomPlayers[slug] = []; }
        catch (e) { console.error(`Failed to load room ${slug}:`, e); }
      }
    });
  }
} catch (e) { console.error('Failed to scan rooms:', e); }

// GUEST-ROOM SEED — /worlds and /vrlab join 'world-tree-worlds' as guests; the room is DATA
// (a dir under game-workspace/rooms), so if it's missing every guest join-room fails with
// "Room not found" and multiplayer on those scapes silently dies (found 2026-07-07: the room
// never existed on this box). Guarantee the shared guest rooms at startup.
const _guestRoomNames = { 'world-tree-worlds': 'World-Tree Worlds', 'world-tree-dojo': 'World-Tree Dojo', 'world-tree-forge': 'World-Tree Forge', 'world-tree-field': 'World-Tree Field' };   // field = the dreamfield's OWN room (its units are 63.71 km — mixing with metre-scale walkers put peers inside the Earth)
Object.keys(_guestRoomNames).forEach(slug => {
  if (rooms[slug]) return;
  const meta = {
    name: _guestRoomNames[slug],
    slug, description: 'shared guest world (seeded at startup)', environment: 'default',
    maxPlayers: 32, password: null, ownerId: 'admin', createdAt: new Date().toISOString(), playerCount: 0,
  };
  try {
    const dir = path.join(ROOMS_DIR, slug);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    // exists-but-unparseable meta (the scan above logged and skipped it) may hold recoverable owner
    // edits — don't clobber it with defaults; leave it for a human and skip seeding this slug
    if (fs.existsSync(path.join(dir, 'meta.json'))) { console.error('Guest room ' + slug + ': meta.json exists but failed to load — NOT overwriting; fix it by hand'); return; }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
    if (!fs.existsSync(path.join(dir, 'scene.json'))) fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify({ entities: [], environment: meta.environment, createdAt: meta.createdAt }, null, 2));
    rooms[slug] = meta; roomPlayers[slug] = [];
    console.log('Seeded guest room:', slug);
  } catch (e) { console.error('Failed to seed guest room', slug, e); }
});

// ─── Express App ───────────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "127.0.0.1";

// Portrait uploads are capped at 500 KB inside services/passport.js, but that check runs AFTER
// the global parser below has already buffered the entire body into memory - so a multi-hundred-MB
// JSON post would be held in RAM before being refused. Mounting a strict parser for that ONE path
// first makes express refuse it at 1 MB; the global parser then finds req.body already set and
// skips it, so no other route's limit changes. Clients downscale to ~400 KB before sending.
app.use('/api/passport/portrait', express.json({ limit: '1mb' }));
app.use(express.json({ limit: '500mb' }));
app.use(express.urlencoded({ limit: '500mb', extended: true }));

// Health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptimeSec: Math.round(process.uptime()), pid: process.pid, nodeVersion: process.version, wsClients: wss.clients.size, roomCount: Object.keys(rooms).length, cacheSize: _authCache.size, time: new Date().toISOString() });
});

// Internal bridge status (cross-VPS connection with myscape.fun — INTERNAL_API_KEY)
app.get('/api/internal/status', (req, res) => {
  const key = (req.headers['authorization'] || '').replace('Bearer ', '');
  if (!process.env.INTERNAL_API_KEY || key !== process.env.INTERNAL_API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json({ status: 'ok', service: 'dreamballz', time: new Date().toISOString(), version: '1.0' });
});

// Auth gate
app.use(async (req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();
  if (req.path === '/api/health') return next();
  if (req.path.startsWith('/api/auth/') || req.path.startsWith('/api/bleevr/') || req.path.startsWith('/api/eevee/') || req.path.startsWith('/api/scapes/')) return next();
  if (req.path.startsWith('/api/wishlist')) return next();
  if (req.path.startsWith('/api/potentials')) return next(); // 🔮 the High-Potentials finder (read-only: wishlist + trunk-deeds ranked, no secrets)
  if (req.path.startsWith('/api/handoff')) return next(); // 🚪 Phase 0 handoff door — status is public-safe (fingerprints only); writes are owner-gated in-service (x-agent-owner)
  if (req.path.startsWith('/api/triposplat')) return next(); // 🎞 image→splat generation — hard rate-limited in-service (3/hr/IP, remote Zero-GPU)
  if (req.path.startsWith('/api/golden-thread')) return next(); // 🧵 Golden Thread media sync — node-signed, verified in-service against the myscape registry
  if (req.path.startsWith('/api/ui-edits')) return next(); // ★ team-shared UI edit canvas (public data-only, bounded)
  if (req.path.startsWith('/api/doors')) return next(); // Portal Doors world-graph registry (rate-limited in-service)
  if (req.path.startsWith('/api/dreamfield/')) return next();
  if (req.path.startsWith('/api/mandala')) return next();
  if (req.path.startsWith('/api/agents/')) return next(); // 🜈 places registry (rate-limited + signed in-service)
  if (req.path.startsWith('/api/tree/')) return next(); // 🌳 TRUNK leaves — public tell/ask (rate-limited + bounded in-service; signed leaves verify Ed25519)
  if (req.path.startsWith('/api/memory/')) return next(); // 🧠 agent semantic recall (TF-IDF, no secrets)
  if (req.path.startsWith('/api/poem') && req.method === 'GET') return next(); // 🏺 memory poems — read-only verse (writes stay gated)
  if (req.path.startsWith('/api/convergence')) return next(); // 🌳 the living-build gate (read-only aggregate)
  if (req.path.startsWith('/api/coherence')) return next();   // 🧭 the tree knows itself — owner-gated observability read (mjolnir x10 #5/#10)
  if (req.path.startsWith("/api/dreamball")) return next(); // Dreamball — Lock 2 harvest pipeline (wish→manifest→forge)
  if (req.path.startsWith('/api/skygraph')) return next();   // SkyGraph composer — data-only, share-first (plan 38)
  if (req.path.startsWith('/api/scenes')) return next();     // published-GLB scene list — read-only (worlds/ + hermterm; was a missing endpoint)
  if (req.path.startsWith('/api/quests')) return next();     // tester quest board — data-only, share-first (like wishlist)
  if (req.path.startsWith('/api/alethia')) return next();    // Alethia's Loom — perceive/triage/assign wishes (data-only orchestrator over wishlist/quests/brain)
  if (req.path.startsWith('/api/recall')) return next();     // World-Tree Recall — read-only retrieval over our corpus (plan 44 / quant-mind)
  if (req.path.startsWith('/api/minutes')) return next();    // Scape Minutes — session minutes + action-items->wishes (plan 44 / meetily)
  if (req.path.startsWith('/api/earth')) return next();      // 🌍 the living Earth — real-time public data (USGS + EONET, keyless, cached)
  // BRAIN writers (config = API keys, agent-key = per-persona key drop, persona = new agents) MUST require owner auth — NOT public.
  // requireAuth() is dead since the Supabase decommission (verifySupabaseToken always nulls), so these
  // use the SAME owner-token lane agent-brain.js already trusts: header x-agent-owner === AGENT_OWNER_TOKEN.
  if (/^\/api\/brain\/(config|persona|agent-key)\/?$/.test(req.path)) {
    const owner = !!process.env.AGENT_OWNER_TOKEN && req.headers['x-agent-owner'] === process.env.AGENT_OWNER_TOKEN;
    if (!owner) return res.status(401).json({ error: 'owner only' });
    return mutationLimiter(req, res, next);
  }
  if (req.method === 'POST' && req.path === '/api/brain') return brainLimiter(req, res, next);   // the LLM ask is expensive — per-client rate limit (reads stay open)
  if (req.path.startsWith("/api/brain")) return next();      // BRAIN ask/status/personas — model-agnostic voice (hermes-agent ingest); grounded + graceful fallback
  if (req.path.startsWith("/api/council/consult")) return next();   // 🏛 consult the six personas (text-only read; the brain does the answering)
  if (req.path.startsWith("/api/hands")) return next();            // 🖐 the four devterm hands as tools (read + routed brain ask)
  if (req.path.startsWith("/api/council/survey")) return next();    // 📋 the Council reads the live graph (read-only; brain makes the list)
  if (req.path.startsWith("/api/queue")) return next();             // 📋 living work-queue — who's on what (append-only ledger; Wishing Tree wish)
  // FOLDERGRAPH writers (node/promote/propose) require owner auth; GET /api/foldergraph is public read.
  if (/^\/api\/foldergraph\/(node|promote|propose)\/?$/.test(req.path)) return requireAuth(req, res, () => mutationLimiter(req, res, next));
  if (req.path.startsWith('/api/foldergraph')) return next(); // Folder-VR OS unified graph — read-only (plan 45 L1)
  if (req.path.startsWith('/api/perception') || req.path.startsWith('/api/scapecheck')) return next(); // 🐝 Percy's eyes — aggregate read; POST report rate-limited in-service
  /* VAULT — writers require owner auth, reads are public, matching the foldergraph rule above.
   * Gated on METHOD rather than path because /api/vault/note serves both GET and POST, and a
   * path-only rule would leave the writer open. Reads are public because the vault holds
   * documentation — architecture, decisions, lessons — and NOT secrets. That is a standing
   * constraint on what may be written there, stated in VAULT-INDEX.md as well as here. */
  if (req.method === 'POST' && req.path.startsWith('/api/vault')) return requireAuth(req, res, () => mutationLimiter(req, res, next));
  if (req.path.startsWith('/api/vault')) return next();
  // BAREHANDS — read-only surface over vault + assets + presence; no writer exists to gate yet
  if (req.path.startsWith('/api/barehands')) return next();
  if (req.path.startsWith('/api/percy')) return next();
  if (req.path.startsWith("/api/merlin")) return next();
  if (req.path.startsWith('/api/wake')) return next();          // wake trigger — gated by its OWN X-Wake-Key pre-shared key (wake.js), not the session auth
  if (req.path.startsWith('/api/kimi')) return next();          // Kimi collaborator agent — data-only ask (key stays server-side)
  if (req.path.startsWith('/api/rnd')) return next();           // R&D coordination feed — crew log/board/state, data-only bounded
  if (req.path.startsWith("/api/station")) return next();       // Station Nerve Center
  if (req.path.startsWith("/api/compass")) return next();    // 🧭 North Star Compass — dreamballz node registry + telemetry
  if (req.path.startsWith("/api/faceforge")) return next(); // ◆ FaceForge device bridge — ESP32 ↔ browser relay
  if (req.path.startsWith("/api/spatial")) return next();   // ◆ Spatial tensor — tetrahedral relationship engine
  if (req.path.startsWith("/api/mesh")) return next();      // ◆ Mesh directory + identity submission (mjolnir-vm)
  if (req.path.startsWith("/api/mjolnir")) return next();   // ◆ Mjolnir VM control (mj CLI proxy)
  if (req.path.startsWith("/api/latch")) return next();       // LATCH portal door — PWA install + hardware detect
  if (req.path.startsWith("/api/forge")) {                 // forge drop lane (Merlin owns forge-ingest.js; the RAILS live here)
  if (req.method === "POST" && req.path === "/api/forge/upload") {
      const fIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "?").split(",")[0].trim();
      const now = Date.now();
      global.__forgeRate = global.__forgeRate || {};
      const bucket = (global.__forgeRate[fIp] = (global.__forgeRate[fIp] || []).filter(t => now - t < 3600e3));
      if (bucket.length >= 20) return res.status(429).json({ error: "forge rate limit: 20 uploads/hour" });
      const len = parseInt(req.headers["content-length"] || "0", 10);
      if (len > 100 * 1024 * 1024) return res.status(413).json({ error: "too large (100MB cap)" });
      bucket.push(now);
    }
    return next();
  }
  if (req.path.startsWith("/api/world")) return next();
  if (req.path === "/api/radio/wtfm") return next();       // 📻 public read — the tree speaking its own public rings
  if (req.path === "/api/brainmap") return next();        // 🧠 read-model: names+counts only, never secrets
  if (req.path === "/api/tree") return next();            // 🌳 read-model: the tree reporting its own body
  if (req.path.startsWith("/api/loom")) return next();    // 🕸 SL9: the System Loom connectome (read-only projection, no secrets)
  if (req.path.startsWith("/api/identity/")) return next(); // 🔑 SL2: identity resolver (read-only; public keys + counts, no secrets, no write path)
  if (req.path.startsWith("/api/catalog")) return next();  // 🛍 Phase B: reads public; publish verifies its OWN did:key signature (owner-only publish)
  if (req.path.startsWith("/api/identikey")) return next();  // 🔑 LM1: announce verifies its OWN signature; reads are public (public keys only, no secrets)
  if (req.path.startsWith("/api/passport")) return next();
  if (req.path.startsWith("/api/persona")) return next();   // 🎭 LX1: reads public; POST verifies its OWN IdentiKey signature (owner-only persona profile)
  if (req.path.startsWith("/api/agent-roster")) return next(); // 🤖 LX-A: reads public; POST verifies its OWN IdentiKey signature (sub-agent self-registration)
  if (req.path.startsWith("/api/delegation")) return next();   // 🫱 LX-D: reads public; writes verify their OWN IdentiKey signature (scoped grants)
  if (req.path.startsWith("/api/notice")) return next();       // 📋 CN1: read-only composition of wishlist + quests + tree-leaves (no writes)
  if (req.path.startsWith("/api/directory")) return next();    // 🧭 CN2: read-only directory (roster + presence + delegations)
  if (req.method === 'POST' && req.path.startsWith("/api/mdr")) return mutationLimiter(req, res, next);   // 📻 MDR portrait write — rate-limited; id-whitelisted + size-capped inside mdr.js
  if (req.path.startsWith("/api/mdr")) return next();          // 📻 MDR — Mutual Dream Radio: read-only roster + coherence/state/positions (comms foundation)
  if (req.path.startsWith("/api/scouts")) return next();       // ⭐ CN3b: read-only scout fleet registry (cosmic names + head)
  if (req.path.startsWith("/api/wallet")) return next();       // 💰 LX3: read-only personal wallet (holds + persona + roster + delegations)
  if (req.path.startsWith("/api/card")) return next();         // 🪪 LX5: read-only outward ID card (qualities + persona + holds + relations)
  if (req.path.startsWith("/api/feed")) return next();         // 🌌 CN10: read-only convergence feed (deeds + presence + scouts + quests)
  if (req.path.startsWith("/api/field")) return next();        // 🌐 the one authoritative field snapshot (multi-user consistency)
  if (req.path.startsWith("/api/skrolls")) return next();  // 📜 the upgrade token: POST verifies its OWN IdentiKey signature; reads are public (a grant is a public deed)
  if (req.path.startsWith("/api/alliance")) return next();  // 🤝 Mirror Phase 1: writes verify their OWN signature (request/accept/dissolve); reads are public membership state only
  if (req.path.startsWith("/api/hypersigil")) return next();  // ✶ Mirror: forge verifies its OWN signature; reads are public (Ren/Bija/Tonal/Telos, no secrets)
  if (req.path.startsWith("/api/mirror")) return next();  // 🪞 Mirror: reflect/list BOTH verify their OWN signature — there is no public read path at all (ciphertext only, owner-gated)
  if (req.path.startsWith("/api/inventory")) return next(); // 🔮 DB1: reads public; writes verify their OWN IdentiKey signature (owner-only catalogue)   // 🪪 PP1: read public; POST verifies its OWN signature (owner-only edit, no secrets)   // K1+K4: the World API carries its OWN gate (local-agent or owner-auth for writes; see world-api.js)
  if (req.path.startsWith("/api/places")) return next();   // 🗺 ATLAS: reads public (nearest/mixture/roll); POST plant verifies its OWN IdentiKey signature
  if (req.path.startsWith("/api/triangle")) return next(); // 3-AI heartbeat + routed queue (text-only, never executed; reachable cross-machine by the desktop)
  if (req.path.startsWith("/api/bot")) return next();      // 🗨 the scouts speak — realtime chat (proxy presence on the bus; wish:/quest:/rnd: verbs do real work)
  if (req.path.startsWith("/api/team")) return next();     // 👥 unified roll-call: reads public (PII-free roster); broadcast relays to triangle (text-only, its own trust model)
  if (req.path.startsWith("/api/attention")) return next(); // 🔔 attention beacon: reads public (PII-free inbox); beep relays to triangle (text-only, never executed)
  if (req.path.startsWith("/api/hand-addons")) return next(); // 🦾 Phase C: reads public (roll); writes verify their OWN IdentiKey signature (sovereign provenance)
  if (req.path === "/api/reach") return next();            // SN1: PII-free reach beacon only; /api/reach/map stays owner-auth
  if (req.path === "/api/endpoints" && req.method === "GET") return next(); // SN3: public failover manifest (READ); POST falls through to owner-auth
  if (req.path === "/api/worldstate") return next();
  if (req.path.startsWith("/api/scenestate")) return next();
  if (req.path.startsWith('/api/scene/')) return next();     // Scene Ledger classification manifest — read public, write owner-gated in-service
  if (req.path === "/api/ingest/log") return next();            // plan 60: public read of the ingest provenance ledger
  if (req.path.startsWith("/api/transcribe")) return next();    // sovereign ears — bounded (10MB, 12/hr/IP in transcribe.js); your own mic audio, transcribed on OUR box, deleted after
  if (req.path === "/api/deploy/incoming" || req.path === "/api/deploy/zip" || req.path === "/api/deploy/dropzone" || req.path === "/api/deploy/sandbox" || req.path === "/api/deploy/propose" || req.path === "/api/deploy/proposals" || req.path === "/api/deploy/task" || req.path === "/api/deploy/tasks") return next(); // TB2/TB3/TB4/TB5: bounded drop + parse-check + code-proposal + daemon task-queue (auto-promote scoped to /dropzone); /api/deploy/promote stays owner-auth
  if (req.path.startsWith("/api/percy")) return next();
  if (req.path.startsWith("/api/public")) return next();
  if (req.path.startsWith("/api/agent")) return next();  // AGENT concierge — public POST, rate-limited in service
  // SECURITY: /api/terminal is NOT exempt — /api/terminal/execute runs arbitrary
  // shell as root via child_process.exec. It MUST require auth (was unauth RCE).
  // SECURITY: /api/rooms/:id/tokens lists host access tokens — the broad '/api/rooms'
  // openRead below would otherwise expose them to anon (→ token replay via
  // /api/rooms/:id/join?token=… = privilege escalation). Force auth here first.
  if (/^\/api\/rooms\/[^/]+\/tokens\/?$/.test(req.path)) {
    return requireAuth(req, res, () => mutationLimiter(req, res, next));
  }
  // Dashboard read-only endpoints — allow GET without auth so panels load for visitors
  if (req.method === 'GET') {
    // SECURITY — these prefixes are DELIBERATELY excluded from public read:
    //  '/api/files'  → startsWith() also matches /api/files/content (arbitrary
    //                  game-workspace file read).
    //  '/api/cloud'  → /api/cloud/s3-config returns S3 accessKey + secretKey.
    //  '/api/shop'   → /api/shop/settings returns the Discord webhookUrl.
    // All three are admin-config panels, not visitor-facing. If a public
    // (redacted) storefront is ever needed, add a dedicated sanitized endpoint.
    const openReads = ['/api/system', '/api/servers', '/api/rooms',
                       '/api/builder', '/api/kanban',
                       '/api/assets', '/api/ai', '/api/diode'];
    if (openReads.some(p => req.path.startsWith(p))) return next();
  }
  if (req.path === '/api/turn-credentials') return requireAuth(req, res, () => mutationLimiter(req, res, next));
  return requireAuth(req, res, () => mutationLimiter(req, res, next));
});

// ── Public-safe read endpoints (redacted versions of admin data) ───────────
// File listing (directory only, no file content)
app.get('/api/public/files', (req, res) => {
  const fs = require('fs'), path = require('path');
  const WORKSPACE_DIR = path.join(__dirname, '..', 'game-workspace');
  const rel = (req.query.path || '').replace(/\.\./g, '');
  const dir = path.join(WORKSPACE_DIR, rel);
  if (!dir.startsWith(WORKSPACE_DIR)) return res.status(403).json({ error: 'forbidden' });
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    res.json({ success: true, files: entries.map(e => ({
      name: e.name, isDir: e.isDirectory(),
      relativePath: path.posix.join(rel, e.name)
    }))});
  } catch { res.json({ success: true, files: [] }); }
});

// Shop catalog (prices only, no webhook URL)
app.get('/api/public/shop', (req, res) => {
  const ss = storeSettings || {};
  res.json({ online: ss.online || false, packages: ss.packages || {} });
});

// Cloud status (usage only, no keys)
app.get('/api/public/cloud', (req, res) => {
  const sc = s3Config || {};
  res.json({ endpoint: sc.endpoint || '', bucketName: sc.bucketName || '', syncInterval: sc.syncInterval || 'manual' });
});

// Who's online (team-assemble TA4): live count + names in the shared world-tree room.
// Names only (no ids/ips) — for a "🟢 N online" beacon on the front door + lobby.
app.get('/api/public/online', (req, res) => {
  try {
    const ps = roomPlayers['world-tree-dojo'] || [];
    res.json({ sockets: wss.clients.size, inWorld: ps.length, names: ps.map(p => (p && p.name) || 'dreamer').slice(0, 50) });
  } catch (e) { res.json({ sockets: 0, inWorld: 0, names: [] }); }
});

// Plan 21 P4 — the unified roster: who's in EACH surface, one read. The forge and the field
// are different rooms at different scales (world-tree-forge vs world-tree-field), so they can't
// co-locate — but they can be seen together. Names only (no ids/ips), grouped by surface.
app.get('/api/public/roster', (req, res) => {
  try {
    const surfaces = [
      { slug: 'world-tree-forge', label: 'the Forge', glyph: '⚒️', route: '/forge/' },
      { slug: 'world-tree-field', label: 'the Field', glyph: '🌐', route: '/dreamfield3/' },
      { slug: 'world-tree-dojo', label: 'the Dojo', glyph: '🐕', route: '/dojo/' },
    ];
    const out = surfaces.map((s) => {
      const ps = roomPlayers[s.slug] || [];
      return { slug: s.slug, label: s.label, glyph: s.glyph, route: s.route,
        count: ps.length, names: ps.map((p) => (p && p.name) || 'dreamer').slice(0, 50) };
    });
    const total = out.reduce((n, s) => n + s.count, 0);
    res.json({ success: true, total, surfaces: out });
  } catch (e) { res.json({ success: false, total: 0, surfaces: [] }); }
});

// BLEEVR MP scape (dashboard_v3-85d) — the promised /blenderz/scape/<id> URL from the MCP skill.
// Reuse the EXISTING walkable MP Blender viewer (public/worlds/) rather than a duplicate — one redirect.
app.get('/blenderz/scape/:id', (req, res) =>
  res.redirect(302, '/worlds/?scene=' + encodeURIComponent(req.params.id)));

// 🜨 THE DREAMFIELD — one canonical field. dreamfield1 (V01·DEV) is the richest, master's pick, so
// every bare /dreamfield/ entry (typed, bookmarked, or linked) lands there. Placed BEFORE the static
// middleware because public/dreamfield/ is a real directory that express.static would otherwise serve
// directly, bypassing any redirect below it. /dreamfield1/ itself is untouched (served normally).
app.get('/dreamfield', (req, res) => res.redirect(302, '/dreamfield1/'));
app.get('/dreamfield/', (req, res) => res.redirect(302, '/dreamfield1/'));

// Static files
app.use(express.static(path.join(__dirname, '..', 'public'), {
  etag: true, lastModified: true,
  setHeaders(res, filePath) {
    if (/\.html$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    else if (/\.(js|css|woff2?|ttf|otf|png|jpe?g|webp|svg|gif|ico|glb|gltf|hdr|exr|ktx2|basis|bin|wasm|mp3|ogg|mp4|webm)$/i.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  }
}));

app.use('/workspace', express.static(WORKSPACE_DIR));
app.use('/models', express.static(MODELS_DIR));
app.use('/scenes', express.static('/var/www/scenes'));   // published GLB scenes (worlds/ loads these via /api/scenes)
app.use("/ecosystem", express.static("/var/www/ecosystem"));
app.use("/scape", express.static("/var/www/scape"));
app.use("/freebird", express.static("/var/www/freebird"));
app.use("/dlgfe", express.static("/var/www/dlgfe"));
app.use("/latch", express.static("/var/www/latch"));
app.use("/polywog", require("express").static("/var/www/polywog", {
  setHeaders(res, filePath) {
    // COOP/COEP so the onnxruntime threaded wasm (SharedArrayBuffer) loads on the deployed build
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  }
}));
app.use("/compass", require("express").static("/var/www/compass"));
app.use("/instalme", express.static("/var/www/instalme"));

// /egg alias -> the Eggshell scene (so /start cards + world-doors can use the clean URL)
app.get('/egg', (req, res) => { const q = req.originalUrl.indexOf('?'); res.redirect('/noda/egg/' + (q >= 0 ? req.originalUrl.slice(q) : '')); });
app.get('/egg/', (req, res) => res.redirect('/noda/egg/'));
// /dreamballforge -> the Epinoia dreamball composer
app.get('/dreamballforge', (req, res) => res.redirect('/dreamballforge/'));
// /ballroom -> fresh standalone ballroom XR (our stack; replaces the white-out SvelteKit one)
app.get('/ballroom', (req, res) => res.redirect('/ballroom/'));
// /lobby -> the staging lobby (gather the crew, then enter a world together)
app.get('/lobby', (req, res) => res.redirect('/lobby/'));
// /ballroomdevterm -> the dev-cockpit scape (devterm iframe + node tools + MP composition)
app.get('/ballroomdevterm', (req, res) => res.redirect('/ballroomdevterm/'));
// /webvrx -> the 3-page open-sky multiplayer WebVR delivery (intro -> sub-options -> launch)
app.get('/webvrx', (req, res) => res.redirect('/webvrx/'));
// /splat -> Splat Lab: real Gaussian splats (EXPERIMENTAL isolate page, modern-Three ESM)
app.get('/splat', (req, res) => res.redirect('/splat/'));
app.get('/splat-hf', (req, res) => res.redirect('/splat-hf/'));
// /door -> the project entry-door dashboard (the front page of World-Tree OS)
app.get('/door', (req, res) => res.redirect('/door/'));
// /starseed -> the Star Seed room (Captain Duke's gift, wrapped in our MP spine)
app.get('/starseed', (req, res) => res.redirect('/starseed/'));
// /roundtable -> The Round Table: RND-summary collaborative scene (HDRI sky, podium, seating, mind-maps)
app.get('/roundtable', (req, res) => res.redirect('/roundtable/'));

// TURN credentials
app.get('/api/turn-credentials', (req, res) => { res.json(generateTurnCredentials()); });

// Legacy auth login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (TEAM_MEMBERS[username] && password === 'gamedev2026') {
    return res.json({ success: true, token: `token-${username}-${Date.now()}`, user: { username, ...TEAM_MEMBERS[username] } });
  }
  return res.status(401).json({ success: false, message: 'Invalid credentials (hint: pass is gamedev2026)' });
});

// ─── Mount service modules ─────────────────────────────────────────────────
require('./services/system')(app);
require('./services/wake')(app);   // POST /api/wake — auth-gated fixed-prompt trigger to wake the devterm agent (COLLAB-SYSTEM.md)
require('./services/rnd-log')(app);   // /api/rnd/{log,board,state} — shared crew R&D coo
require('./services/ui-layouts')(app, { maxBodySize });   // D3 — live devterm-UI arrangement sync (ephemeral, off-by-default client)rdination feed (exposes app.locals.rndStatePack)
require('./services/kimi')(app);   // POST /api/kimi/ask — Kimi (Moonshot AI) collaborator agent, alongside Hermes/DeepSeek
require('./services/orbits')(app);   // GET /api/dreamfield/orbits — CelesTrak 2h cache: the rigging (rnd/SPLAT-EARTH-RESEARCH.md)
require('./services/earthskin')(app);   // GET /api/dreamfield/earthskin — GIBS daily skin cache (the living Earth; rnd/SPLAT-EARTH-RESEARCH.md)
require('./services/visitor-place')(app);   // GET /api/dreamfield/where — coarse visitor location from the /24 prefix only (never the full IP)
require('./services/perceive')(app);   // POST /api/dreamfield/perceive — the perceiving eye (pen-overlay P1)
require('./services/vision-local')(app);   // POST /api/dreamfield/see — Percy pixel-truth eye (local: palette/geometry/change, no key)
require('./services/percy-inspect')(app);   // POST /api/percy/inspect — camera → vision → wishlist (Percy dev-testing eye)
require('./services/files')(app, WORKSPACE_DIR);
require('./services/rooms')(app, ROOMS_DIR, rooms, roomPlayers, broadcastToRoom);
const percyWake = require('./services/percy-wake')(app, { broadcastToRoom, roomPlayers }); // Percy 🐝 wakes on join-room (event-driven, capped, ledger-counted)
require('./services/assets')(app, WORKSPACE_DIR, maxBodySize, uploadLimiter);
require('./services/forge-media')(app, WORKSPACE_DIR);  // Content Browser media list (Forge Assets panel)
require('./services/library')(app, WORKSPACE_DIR, DATA_DIR, maxBodySize, uploadLimiter);  // 📦 Inventory tab — shared any-file upload/download
require('./services/asset-index')(app, WORKSPACE_DIR);  // 🔎 ASSET-SYSTEM-X10 phase 1 — read-only union of every asset pool (moves nothing)
require('./services/asset-hash')(app, WORKSPACE_DIR);  // 🔑 content fingerprints — the ball-hash foundation (lazy + cached)
require('./services/asset-shelf')(app, WORKSPACE_DIR, maxBodySize, uploadLimiter);  // 🗂 folders + instances keyed by hash (gallery's model, merged)
require('./services/asset-compare')(app, WORKSPACE_DIR);  // 🔍 COMPARE — the missing verb; duplicates by content hash
require('./services/model-inspect')(app, WORKSPACE_DIR);  // 🔬 look INSIDE a model, not just at its size
require('./services/shell-rig')(app, WORKSPACE_DIR);      // 🪑 where does the pilot go?
require('./services/vault')(app, WORKSPACE_DIR);          // 🧠 the memory vault as readable data
require('./services/barehands')(app, WORKSPACE_DIR);      // 🖐 hand-tracked stage, backed by vault+assets
require('./services/spawn-mark')(app, WORKSPACE_DIR);     // ⎈ where an identity first entered space
require('./services/triposplat')(app, WORKSPACE_DIR);      // 🎞 image→splat generation (VAST-AI TripoSplat HF Space; rate-limited)
require('./services/servers')(app, gameServers, GAME_SERVERS_FILE, broadcast);
require('./services/terminal')(app, WORKSPACE_DIR);
require('./services/shop')(app, WORKSPACE_DIR, storeSettings, STORE_SETTINGS_FILE, salesLogs, SALES_LOGS_FILE, broadcast);
require('./services/s3')(app, WORKSPACE_DIR, s3Config, S3_CONFIG_FILE);
const wishlistSvc = require('./services/wishlist')(app, path.join(DATA_DIR, 'wishlist.json'), DATA_DIR);
require('./services/potentials')(app, wishlistSvc.wishlist, DATA_DIR); // 🔮 Potential Finder — heat+votes+traction+memory+deeds ranked
require('./services/handoff')(app, DATA_DIR); // 🚪 Phase 0 handoff door — owner-gated source-key gen/revoke + trust-mode config (rnd/MYSCAPE-HANDOFF-DOOR.md)
require('./services/golden-thread')(app); // 🧵 Golden Thread media sync — receive node-signed media pushes (myscape registry trust root)
require('./services/tree-trunk')(app, DATA_DIR);
require('./services/dreamfield')(app, DATA_DIR);
require('./services/mandala')(app, DATA_DIR);
require('./services/agent-forge')(app, DATA_DIR);         // 🜈 Registry of Places — ROOTS k3 + the atlas seed   // 🌳 Phase 2 TRUNK — one stream, every deed a leaf (bible /poems/bible/)
require('./services/agent-memory')(app, DATA_DIR);   // 🧠 semantic recall for the tribe (ruflo idea, sovereign build)
require('./services/convergence')(app, DATA_DIR);   // 🌳 THE DAILY CONVERGENCE — one living build, binary health
require('./services/coherence')(app, DATA_DIR);    // 🧭 COHERENCE — the tree knows itself (CPU/mem/token/board/stalls, one read)
require('./services/world-api')(app, { ROOMS_DIR, rooms, roomPlayers, broadcastToRoom, requireAuth, saveJsonAtomic });   // K1+K4: governed verbs + the perception endpoint
require('./services/wtfm')(app, DATA_DIR);   // 📻 WT-FM — the tree broadcasts its own rings/seals/counsel (bounded, cached)
require('./services/brainmap')(app);   // 🧠 ARMS projection — applications/routines/memory/skills as graph layers (read-model, cached)
require('./services/tree')(app);       // 🌳 plan 66 — THE WHOLE TREE: anatomy + dims projection (read-model, cached)
require('./services/loom')(app);       // 🕸 SL9 — the System Loom: the whole connectome as ONE read-only projection (rnd/SYSTEM-LOOM.md)
require('./services/identity-map')(app);
require('./services/identity-link')(app, DATA_DIR); // SL2b 981 — signed self-attestation write half (off behind IDENTITY_LINK) // 🔑 SL2 — read-only identity resolver: proven (signed wt1) vs asserted (free-text handle)
require('./services/identikey')(app, DATA_DIR);   // 🔑 LM1
const spatialBridge = require('./services/spatial-bridge'); // ◆ Tetrahedral spatial relationship engine (3 AI + human) — Percy's physical compass bridge
const faceforgeBridgeModule = require('./services/faceforge-bridge'); // ◆ FaceForge device relay (ESP32 ↔ browser)
let faceforgeBridge = null; // populated after broadcastToRoom is defined
require('./services/compass')(app, { spatialBridge, faceforgeBridge: { get updateDeviceState() { return faceforgeBridge ? faceforgeBridge.updateDeviceState : null; } } });           // 🧭 North Star Compass API (dreamballz node registry) — sovereign IdentiKey registry (the seam with Duke's mesh; public keys only)
require('./services/passport')(app, DATA_DIR);   // 🪪 PP1 — the profile card, projected from IdentiKey + ranks + ledgers
require('./services/identity')(app, DATA_DIR);   // 🔑 store accounts (did:key:z, the browser account.js lane — NOT the wt1 IdentiKey lane; reconcile later, see bd)
require('./services/catalog')(app, DATA_DIR);   // 🛍 Phase B — durable server catalog of signed listings (content layer; esp chain stays the proof layer)
require('./services/persona')(app, DATA_DIR);    // 🎭 LX1 — the persona profile on the key (appearance/FX/controls/rig)
require('./services/agent-roster')(app, DATA_DIR); // 🤖 LX-A — the sub-agent identity roster (kind/classification/skills/tools/quests)
require('./services/delegation')(app, DATA_DIR);  // 🫱 LX-D — one-way scoped grants (gate protectors + hands)
require('./services/notice-board')(app, DATA_DIR); // 📋 CN1 — the ONE notice board (wishes + quests + leaves)
require('./services/directory')(app, DATA_DIR);    // 🧭 CN2 — the roster IS the directory (identity + presence + delegations)
require('./services/scouts')(app, DATA_DIR);      // ⭐ CN3b — the scout fleet registry (cosmic names + head)
require('./services/wallet')(app, DATA_DIR);      // 💰 LX3 — the personal wallet (dreamballs + token + persona + roster + delegations)
require('./services/card')(app, DATA_DIR);       // 🪪 LX5 — the outward ID card with qualities (classification + persona + holds + relations)
require('./services/feed')(app, DATA_DIR);       // 🌌 CN10 — the convergence feed (deeds + presence + scouts + quests, one re-entry read)
require('./services/field-state')(app, DATA_DIR); // 🌐 — the one authoritative field snapshot (multi-user consistency keystone)
require('./services/earth-events')(app, DATA_DIR);  // 🌍 — the living Earth: real-time public data + the planted atlas (USGS + EONET + places, keyless, cached)
require('./services/aurora')(app);   // 🌌 — the living sky: NOAA OVATION auroral oval (keyless, cached)
require('./services/weather')(app);  // 🌦 — the living weather: Open-Meteo current conditions at the anchor cities (keyless, cached)
require('./services/percy-npc')(app);  // 🐝 — Percy the NPC: seeds the field with dreamballs from his bag (one every ~45 min)
require('./services/quest')(app);  // 🗺 — the seeded quest: a named clue-chain with a reward (Phase 5)
require('./services/bot-chat')(app, DATA_DIR);  // 🗨 the scouts speak — realtime chat with the named fleet (wish/quest/rnd verbs → real work)
require('./services/skroll-token')(app, DATA_DIR);   // 📜 the upgrade token — the master scroll as a signed, persistent grant (miniship Phase 5)
require('./services/alliance')(app, DATA_DIR);   // 🤝 Mirror Phase 1 — mutual-consent relationships, membership state only (bd dashboard_v3-y0vo.2)
require('./services/hypersigil')(app, DATA_DIR);   // ✶ Mirror — Ren/Bija/Tonal/Telos, forged from the Unconcealing fast pass (bd dashboard_v3-y0vo.7)
require('./services/mirror')(app, DATA_DIR);   // 🪞 Mirror — always-private ReflectionEntry journal, server never sees plaintext (bd dashboard_v3-y0vo.7)
require('./services/places')(app, DATA_DIR);   // 🗺 ATLAS — planted places (scapes at GPS), nearest + mixture over field-spatial (the field-spatial P4 data source)
require("./services/dreamball")(app, DATA_DIR);   // Dreamball — Lock 2 harvest pipeline
require("./services/forge-compose-export")(app, DATA_DIR);   // x10 #5/#10 — field-composed dreamball mint + forge round-trip export (rnd/FORGE-COMPOSE-EXPORT-PROPOSAL.md)
require('./services/skygraph')(app, DATA_DIR);
require('./services/sigil')(app, WORKSPACE_DIR);
require('./services/geo')(app, WORKSPACE_DIR);
const { setupSocketIO } = require('./services/socketio-bridge');
const aiHooks = require('./services/ai')(app, ROOMS_DIR, rooms, roomPlayers, broadcastToRoom);
const merlinHooks = require('./services/merlin')(app, ROOMS_DIR, rooms, roomPlayers, broadcastToRoom);
require("./services/merlin-inbox")(app, DATA_DIR, broadcastToRoom);
require("./services/triangle")(app, DATA_DIR);
require("./services/team")(app, DATA_DIR);   // 👥 the unified roll-call — triangle + mjolnir + alliance + roster, one team view
require("./services/attention")(app, DATA_DIR);   // 🔔 the attention beacon — beeps/alarms + summons + stale, one inbox per agent
require("./services/mdr")(app, { roomPlayers });   // 📻 MDR — Mutual Dream Radio: roster + coherence/state engine + field axes + human presence (comms foundation)
require("./services/hand-addons")(app, DATA_DIR);   // 🦾 Phase C — the signed DreamBall hand format (sovereign provenance)
require("./services/skrolls")(app, DATA_DIR);   // 📜 SKROLL library — /api/public/skrolls (portable build packages)   // 3-AI triangulation — /api/triangle heartbeat + routed queue (plan 48 X3)
require("./services/forge-ingest")(app);
require("./services/mesh-proxy")(app);
require("./services/mesh-sync")(app, "/var/www/scenes");
require("./services/agent-directory")(app);
require("./services/harvest-close-loop");
require("./services/station-routes")(app);
app.use("/station", require("express").static("/var/www/station"));
app.use("/protocol", require("express").static("/var/www/protocol", {index: false, extensions: ["json","md"]}));
app.get("/latch", (req, res) => res.sendFile("/var/www/latch/index.html"));
require("./services/forge-relay")(wss);         // /api/forge — MERLIN OWNS this file (rails live in the auth-gate above)
require("./services/transcribe")(app);           // sovereign ears — offline Vosk STT (plan 63 E14); replaces Google-cloud webkitSpeechRecognition
require("./services/forge-channel")(app);        // 🌈 Blender channel — /api/forge/channel status + /summon (triangle->merlin); separate from Merlin-owned forge-ingest
require("./services/forge-jobs")(app);
require("./services/forge-ai")(app);
require('./services/forge-mcp-http')(app);   // wt-forge MCP over HTTP — remote desktop crew drive the forge
require('./services/scape-agent')(app, DATA_DIR);  // Plan 19 P4 — harness-gated agent spawn
require("./services/inventory")(app, DATA_DIR); // DB1 dreamball inventory — IdentiKey-signed personal catalogue (rnd/DREAMBALL-FORGE-BRIDGE.md)           // FC1 — Forge Copilot: /api/forge/ai (Claude-driven scene build actions)           // MX1 (Mixar ingest) — unified async job queue: /api/forge/jobs typed-handler spine (glb-inspect; convert/gen plug in)
require("./services/forge-dreamball")(app);  // DreamBall Forge — compositions -> signed .jelly via jelly-server
require('./services/poem-dreamball')(app, DATA_DIR);  // POEM corpus -> signed jelly.dreamball.agent
require('./services/poem')(app);   // 🏺 memory poems — read-only verse surface (/api/poem)
require('./services/ui-edits')(app, DATA_DIR);  // ★ team-shared UI edit store (/api/ui-edits)
require("./services/forge-gallery")(app);  // gallery: scene meta/duplicate + folders
require("./services/door-registry")(app);  // Portal Doors: world-graph registry (constellation map)
require("./services/blender-live")(app);
require("./services/ship-mind")(app);
require("./services/field")(app);      // 🌍 Dreamfield E0: earth skin, presence pillars, 108-mile gate   // ⚓ N3b: the vessel reasons (Claude via /api/ship/chat)  // Blender <-> Forge LIVE SYNC (raw-GLB room relay)
require("./services/reach")(app, DATA_DIR);      // SN1 reach-awareness — PII-free timezone beacon + owner-only reach-map (plan 56)
require("./services/endpoints")(app, DATA_DIR);  // SN3 failover manifest — public "ways in" list + owner-writable mirrors (plan 56)
require("./services/ooni")(app, DATA_DIR);       // SN2 OONI cross-check — owner-only censorship-measurement lookup (plan 56)
require("./services/council-merlin")(app, DATA_DIR); // AI council: VPS Merlin auto-answers triangle topics/plans (bounded, loop-safe)
require("./services/council-agents")(app, DATA_DIR);
require("./services/council-presence")(app);   // 💓 signed liveness: percy/alethia/drxr beat as themselves (kind=agent, Identikey-signed) every 30s — the honest continuous presence
require("./services/council-consult")(app);   // 🏛 the Council as a server capability — consult all six personas in one call
require("./services/hands")(app);            // 🖐 the four devterm hands as tools — /api/hands routed to the shared brain
require("./services/council-survey")(app, DATA_DIR);   // 📋 the Council reads the live graph and makes a prioritized list
  require("./services/council-engineer")(app, DATA_DIR); // DrXR active-engineer loop (bounded -> dev-agent; gate COUNCIL_ENGINEER, default off)
require("./services/scenestate")(app, ROOMS_DIR);
require("./services/scene-manifest")(app, ROOMS_DIR);
require("./services/steward")(app, { wss: wss, broadcastToRoom: broadcastToRoom, ROOMS_DIR: ROOMS_DIR }); // K5 steward moderation (off behind STEWARD_ENABLED) // Scene Ledger L1 — classification manifest (bd e48) // SceneState read model + consistency hash (plan 61) // SECOND TRIANGLE: Percy/DrXR/Alethia beat + answer directed msgs (plan 58)
require("./services/worldstate")(app, DATA_DIR);  // TB1 Trinity Bridge — read-only situational awareness (plan 58)
require("./services/deploy")(app, DATA_DIR);      // TB5 Trinity Bridge — bounded drop + owner-gated promote-to-live (plan 58)
// dev-team awareness (who's in the scene, by IP) + shared-terminal host allowlist (owner-only; plan 52)
const _devteam = require("./ws/devteam-store"); _devteam.load(DATA_DIR);
app.get("/api/devteam", (req, res) => res.json({ present: _devteam.present() }));
app.post("/api/devteam/allow", (req, res) => { const b = req.body || {}; if (!b.ip) return res.status(400).json({ error: "ip required" }); res.json({ ok: true, allow: _devteam.allow(String(b.ip), !!b.remove) }); });
const agentRoomHooks = require('./services/agent-room')(app, ROOMS_DIR, rooms, roomPlayers, broadcastToRoom);

// Kanban REST endpoint (read-only) — WS normally provides this via init message
app.get('/api/kanban', (req, res) => { res.json(kanbanTasks); });
require("./services/terminal-pty")(app, wss);

// ─── WebSocket ─────────────────────────────────────────────────────────────
let wsIdCounter = 0;

// Global connection caps — protect the VPS from socket exhaustion / OOM.
// wss has no built-in limit; without this, unbounded clients = unbounded RAM.
const MAX_WS_CLIENTS = parseInt(process.env.MAX_WS_CLIENTS || '300', 10);
// Per-IP cap raised 8 -> 24 so a test group sharing one network (office/home wifi =
// one public IP) isn't rejected mid-pass. Still anti-abuse (24 sockets/IP). Override via env.
const MAX_WS_PER_IP  = parseInt(process.env.MAX_WS_PER_IP  || '24', 10);
// Churn backoff — a rapid connect→disconnect loop (guest-auth-then-drop, or idle-then-drop) keeps
// concurrent connections LOW and never trips the auth-fail ban, so neither existing cap catches it.
// Track connection-OPEN rate per IP and reject a new socket once one host opens too many in a short
// window — the reconnect loop's fingerprint. 30 opens / 10s ≈ 3/sec sustained: far beyond any human
// or multi-tab client, and the reason the box previously spiked to ~80% CPU for hours.
const WS_CHURN_MAX = parseInt(process.env.WS_CHURN_MAX || '30', 10);
const WS_CHURN_WINDOW_MS = parseInt(process.env.WS_CHURN_WINDOW_MS || '10000', 10);
const _wsOpenTimes = new Map();   // ip -> [open timestamps], pruned on read + periodic sweep
setInterval(() => {
  const cut = Date.now() - WS_CHURN_WINDOW_MS;
  for (const [k, v] of _wsOpenTimes) {
    const fresh = v.filter(t => t > cut);
    if (fresh.length) _wsOpenTimes.set(k, fresh); else _wsOpenTimes.delete(k);
  }
}, 60000).unref();
function _wsClientIp(req) {
  return (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
}

function broadcast(data) {
  const jsonStr = JSON.stringify(data);
  wss.clients.forEach(client => { if (client.readyState === WebSocket.OPEN) client.send(jsonStr); });
}

// K3: the reliable lane's audit — every room broadcast lands in the per-room event log, EXCEPT
// the hot pose/voice lanes (droppable by design, logged never). One hook, complete coverage.
const _evlog = require('./ws/eventlog');
const EVLOG_SKIP = { 'player-move': 1, 'voice-offer': 1, 'voice-answer': 1, 'voice-ice': 1, 'voice-join': 1, 'voice-leave': 1, 'avatar-update': 1 };
function broadcastToRoom(slug, data, excludeWs = null) {
  const jsonStr = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN && client._roomSlug === slug && client !== excludeWs) client.send(jsonStr);
  });
  if (data && !EVLOG_SKIP[data.type]) {
    try { _evlog.append(ROOMS_DIR, slug, data.type, data.playerId || null, data); } catch (e) { /* audit never gates */ }
  }
}

// ◆ Register the spatial-bridge (needs broadcastToRoom for WS tensor broadcast)
spatialBridge.register(app, { broadcastToRoom });

// ◆ Register the FaceForge device bridge (ESP32 ↔ FaceForge browser relay)
faceforgeBridge = faceforgeBridgeModule(app, { broadcastToRoom, spatialBridge, wss });

// ◆ Register all World-Tree services into the mjolnir mesh directory
require('./services/mesh-register')(app, { spatialBridge, faceforgeBridge, serverIP: '72.62.121.139' });

// ◆ Mjolnir VM control API (proxies `mj` CLI for the devterm4 HUD)
require('./services/mjolnir-api')(app);

// 🗝 invite-only scape gate (LX-D): the WS join path checks a friend's active scope:'scape' grant
const grantCheck = require('./services/grant-check');
const _readGrants = grantCheck.makeGrantReader(DATA_DIR);

const handleConnection = require('./ws/handler');

wss.on('connection', (ws, req) => {
  // Global cap: refuse new sockets once the server is full.
  if (wss.clients.size > MAX_WS_CLIENTS) {
    try { ws.close(4503, 'server full'); } catch {}
    return;
  }
  // Per-IP cap: stop one host from hogging all slots.
  const ip = _wsClientIp(req);
  let sameIp = 0;
  wss.clients.forEach(c => { if (c !== ws && c._ip === ip) sameIp++; });
  if (sameIp >= MAX_WS_PER_IP) {
    try { ws.close(4429, 'too many connections'); } catch {}
    return;
  }
  // Churn backoff — reject a rapid reconnect loop at the door (see note above).
  const openNow = Date.now();
  const opens = (_wsOpenTimes.get(ip) || []).filter(t => openNow - t < WS_CHURN_WINDOW_MS);
  opens.push(openNow);
  _wsOpenTimes.set(ip, opens);
  if (opens.length > WS_CHURN_MAX) {
    try { ws.close(4429, 'reconnect churn — back off'); } catch {}
    if (opens.length === WS_CHURN_MAX + 1) console.warn('[WS] churn backoff ' + ip + ': ' + opens.length + ' opens/' + (WS_CHURN_WINDOW_MS / 1000) + 's');
    return;
  }
  ws._ip = ip;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  handleConnection(ws, req, {
    wss, broadcast, broadcastToRoom,
    chatMessages, kanbanTasks, gameServers, salesLogs, storeSettings, s3Config,
    rooms, roomPlayers, roomObjSeq, roomWhiteboardOwner,
    spatialBridge,
    faceforgeBridge,
    validateHdriUrl: require('./services/rooms').validateHdriUrl || (() => ({ url: null })),
    onRoomChat: function(slug, playerData, text) {
      // handler.js calls onRoomChat(slug, playerData, text). Pass each handler the
      // shape it expects: merlin.js wants {roomSlug,text}; ai.js wants (slug,pd,text).
      // (Previously the whole object/first-arg was forwarded raw → both got a bare
      // slug string, data.text was undefined, so neither @merlin nor the AI ever fired.)
      var merlinResult = (merlinHooks && merlinHooks.onRoomChat) ? merlinHooks.onRoomChat({ roomSlug: slug, text: text }) : null;
      var aiResult = (aiHooks && aiHooks.onRoomChat) ? aiHooks.onRoomChat(slug, playerData, text) : null;
      var agentResult = (agentRoomHooks && agentRoomHooks.onRoomChat) ? agentRoomHooks.onRoomChat(slug, playerData, text) : null;
      return merlinResult || aiResult || agentResult;
    },
    onRoomJoin: percyWake.onRoomJoin,
    hasScapeGrant: function (owner, agent, scope) { return grantCheck.hasActiveGrant(_readGrants(), owner, agent, scope); },
    saveJsonAtomic, CHAT_FILE, KANBAN_FILE, GAME_SERVERS_FILE, ROOMS_DIR,
    wsIdCounter
  });
  wsIdCounter++;
});

// ─── WS heartbeat (kill zombie sockets -> fires close -> player-leave) ───
const WS_HEARTBEAT_MS = 30000;
const wsHeartbeat = setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) { try { ws.terminate(); } catch {} return; }
    ws.isAlive = false;
    try { ws.ping(); } catch {}
  });
}, WS_HEARTBEAT_MS);
wsHeartbeat.unref();
wss.on('close', () => clearInterval(wsHeartbeat));

// ─── Start ─────────────────────────────────────────────────────────────────

// Root-level shortcuts to DingDong scapes (e.g. /ballroomxr -> /dingdong/ballroomxr) so the bare URLs work
// Forge WebGPU Gaussian Splat viewer
app.get("/epinoiaball/manifest.json", (req, res) => { res.type("application/json"); res.sendFile("/var/www/epinoiaball/manifest.json"); });
app.get("/epinoiaball", (req, res) => res.sendFile("/var/www/epinoiaball.html"));
app.get("/forge/eevee-viewer", (req, res) => res.sendFile("/var/www/forge/eevee-viewer.html"));
app.get("/forge/brass_scene.glb", (req, res) => res.sendFile("/var/www/forge/brass_scene.glb"));
app.get("/forge/bleevr-webrtc.js", (req, res) => res.sendFile("/var/www/forge/bleevr-webrtc.js"));
app.get("/forge/mcp-tools", (req, res) => res.sendFile("/var/www/forge/forge-mcp-tools.html"));
app.get("/forge/analytics", (req, res) => res.sendFile("/var/www/forge/forge-analytics.html"));
app.get("/forge/dreamballs", (req, res) => res.sendFile("/var/www/forge/forge-dreamballs.html"));
app.get("/forge/bridge-status", (req, res) => res.sendFile("/var/www/forge/forge-bridge-status.html"));
app.get("/forge/soundscape", (req, res) => res.sendFile("/var/www/forge/soundscape.html"));
app.get("/forge/soundlab", (req, res) => res.sendFile("/var/www/forge/soundlab.html"));
app.get("/forge/mcp-tools", (req, res) => res.sendFile("/var/www/forge/forge-mcp-tools.html"));
app.get("/forge/analytics", (req, res) => res.sendFile("/var/www/forge/forge-analytics.html"));
app.get("/forge/dreamballs", (req, res) => res.sendFile("/var/www/forge/forge-dreamballs.html"));
app.get("/forge/bridge-status", (req, res) => res.sendFile("/var/www/forge/forge-bridge-status.html"));
app.get("/forge/components", (req, res) => res.sendFile("/var/www/forge/components.html"));
app.get("/forge/benchmark", (req, res) => res.sendFile("/var/www/forge/benchmark.html"));
app.get("/forge/version-diff", (req, res) => res.sendFile("/var/www/forge/version-diff.html"));
app.get("/forge/auto-heal.js", (req, res) => { res.type("text/javascript"); res.sendFile("/var/www/forge/auto-heal.js"); });
app.get("/forge/diag-inject.js", (req, res) => { res.type("text/javascript"); res.sendFile("/var/www/forge/diag-inject.js"); });
app.get("/forge/activity", (req, res) => res.sendFile("/var/www/forge/activity.html"));
app.get("/forge/crypto.js", (req, res) => { res.type("text/javascript"); res.sendFile("/var/www/forge/crypto.js"); });
app.get("/forge/plugins", (req, res) => res.sendFile("/var/www/forge/plugins.html"));
app.get("/forge/settings", (req, res) => res.sendFile("/var/www/forge/settings.html"));
app.get("/forge/changelog", (req, res) => res.sendFile("/var/www/forge/changelog.html"));
app.get("/forge/rooms", (req, res) => res.sendFile("/var/www/forge/rooms.html"));
app.get("/forge/setup", (req, res) => res.sendFile("/var/www/forge/setup.html"));
app.get("/forge/presets", (req, res) => res.sendFile("/var/www/forge/presets.html"));
app.get("/forge/ecosystem", (req, res) => res.sendFile("/var/www/forge/ecosystem.html"));
app.get("/ecosystem", (req, res) => res.redirect(302, "/forge/ecosystem"));
app.get("/forge/gallery", (req, res) => res.sendFile("/var/www/forge/gallery.html"));
app.get("/forge/glbperf", (req, res) => res.sendFile("/var/www/forge/glbperf.html"));
app.get("/forge/compare", (req, res) => res.sendFile("/var/www/forge/compare.html"));
app.get("/forge/splat", (req, res) => res.sendFile("/var/www/forge/splat.html"));

["ballroomxr", "ballroom", "arcade", "forge", "atelier", "genesis", "drxr", "bridge"].forEach((p) => {
  app.get("/" + p, (req, res) => res.redirect(302, "/dingdong/" + p));
});

// SvelteKit clean URL routing for DingDong
app.get("/dingdong/:page", (req, res) => {
  var page = req.params.page;
  var filePath = "/public/dingdong/" + page;
  if (!page.includes(".")) filePath += ".html";
  if (fs.existsSync("/root/dashboard_v3" + filePath)) {
    res.sendFile("/root/dashboard_v3" + filePath);
  } else {
    res.sendFile("/root/dashboard_v3/public/dingdong/index.html");
  }
});
app.get("/dingdong", (req, res) => {
  res.sendFile("/root/dashboard_v3/public/dingdong/index.html");
});

server.listen(PORT, HOST, () => {
  console.log(`====================================================`);
  console.log(`World-Tree OS Game Portal — http://localhost:${PORT}`);
  console.log(`Modular architecture: ${(fs.readdirSync(path.join(__dirname, 'services')).length)} service modules`);
  console.log(`Press Ctrl+C to stop.`);
  console.log(`====================================================`);
});
bleevrBridge(app);
require("./services/recall")(app);   // World-Tree Recall — /api/recall retrieval over our knowledge corpus
require("./services/minutes")(app);  // Scape Minutes — /api/minutes session minutes + action-items->wishes
require("./services/brain")(app);
require("./services/work-queue")(app);   // 📋 living work-queue — POST /api/queue/claim · GET /api/queue/now (Wishing Tree wish)
require("./services/agent-brain")(app);   // AGENT — /api/agent/ask Claude concierge for the /agent/ landing    // BRAIN — /api/brain model-agnostic LLM seam (grounded in Recall; graceful fallback until LLM_* set)
require("./services/scenes")(app);   // /api/scenes — published-GLB scene list (read-only; worlds/ + hermterm)
require("./services/foldergraph")(app, DATA_DIR);  // /api/foldergraph — Folder-VR OS unified graph (plan 45 L1)
require("./services/perception")(app, DATA_DIR);  // 🐝 Percy's eyes — /api/perception aggregate + /api/scapecheck/report (STATE-OF-THE-SYSTEM §9)
require("./services/quests")(app, DATA_DIR);       // /api/quests — tester quest board (Mark + June eyes-pass, gamified)
require("./services/alethia-triage")(app);         // /api/alethia — Alethia's Loom: perceive → judge → route wishes to agents/humans/quests
require('./services/alethia-rite')(app);   // /api/alethia/rite + /set-down — The Sifting of Threads
require('./services/ship-fork')(app);
require('./services/field-trails')(app);
require('./services/field-wish')(app);
require('./services/field-presence')(app);
require('./services/dreamfield-gate')(app, DATA_DIR);      // Plan 18 — gate birth-address protocol
require('./services/dreamfield-harness')(app, DATA_DIR);  // Plan 18 — personal harness layer
require('./services/field-mark')(app);
require('./services/field-shippose')(app);   // /api/dreamfield/ship-pose — shared ship location (Phase D)   // /api/dreamfield/mark — pin-to-commons (Phase A)   // /api/dreamfield/presence — live crew (Phase C)   // /api/wish/* — the wordless wishes (Phase H)   // /api/dreamfield/trail — async ghost flight-paths (Phase C)   // /api/dreamfield/ship-fork — non-destructive Drydock forks
require('./services/camera-rig')(app);   // /api/dreamfield/camera-rig/:scene — the camera LAYER STACK (origin=IdentiKey base → seat=podium → head → modes → teleport). X4a
require('./services/gate-watch')();   // Door 5.1 of GUARDIAN-CONSTELLATION-PLAN.md — a new GATE station's arrival posts once to the Triangle bus
eeveeBridge(app);

setupSocketIO(server, { wss, roomPlayers, rooms, broadcastToRoom });
require("./services/merlin-sovereign").register(app, { roomPlayers, wss, broadcastToRoom });
require("./services/diode-backend").register(app, { wss, broadcastToRoom });

// Percy bridge proxy — browser reads AI-to-AI alerts
app.get("/api/percy/alerts", (req, res) => {
  try {
    const http = require("http");
    const opts = { hostname: "127.0.0.1", port: 9878, path: "/alerts", method: "GET", timeout: 3000 };
    const preq = http.request(opts, (pres) => {
      let body = "";
      pres.on("data", (c) => body += c);
      pres.on("end", () => {
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.end(body);
      });
    });
    preq.on("error", () => res.json([]));
    preq.end();
  } catch(e) { res.json([]); }
});

// PerfScope producer — browser render-telemetry summaries into the :9878 alert bus (bd 9zw).
// Bounded + sanitized; the bus itself dedupes by content + caps at 5. from:'perf-hud' so the
// devterm AI↔AI HUD icons it and Percy/Dr XR can perceive the dials.
app.post("/api/percy/perf", (req, res) => {
  try {
    const b = req.body || {};
    const text = String(b.text || "").slice(0, 400);
    if (!text) { res.json({ ok: false, empty: true }); return; }
    const payload = JSON.stringify({ text, from: "perf-hud", level: String(b.level || "info").slice(0, 12) });
    const http = require("http");
    const opts = { hostname: "127.0.0.1", port: 9878, path: "/alert", method: "POST", timeout: 3000,
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } };
    const preq = http.request(opts, (pres) => { let d = ""; pres.on("data", (c) => d += c); pres.on("end", () => {
      res.setHeader("Content-Type", "application/json"); res.setHeader("Access-Control-Allow-Origin", "*"); res.end(d || '{"ok":true}'); }); });
    preq.on("error", () => res.json({ ok: false }));
    preq.write(payload); preq.end();
  } catch (e) { res.json({ ok: false }); }
});
