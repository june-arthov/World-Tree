const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { exec, execSync } = require('child_process');

// Lightweight .env loader — reads /root/dashboard_v3/.env if present so
// secrets (SUPABASE_JWT_SECRET, TURN_SECRET) live outside git/ecosystem.
// File format: KEY=value (one per line), # comments allowed.
try {
  const envFile = path.join(__dirname, '.env');
  if (fs.existsSync(envFile)) {
    fs.readFileSync(envFile, 'utf8').split('\n').forEach(line => {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/i);
      if (m) {
        const key = m[1];
        let val = m[2].trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) process.env[key] = val;
      }
    });
    console.log('[env] loaded .env');
  }
} catch (e) { console.warn('[env] load failed:', e.message); }

// TURN (coturn) shared secret — must match static-auth-secret in /etc/turnserver.conf
const TURN_SECRET = process.env.TURN_SECRET || '';
const TURN_HOST = process.env.TURN_HOST || 'xibudojo.com';
const TURN_TTL_SEC = 3600;

// ──────────────────────────────────────────────────────────────────────────
// Supabase JWT verification (hard auth mode: every /api/* mutate + every WS
// connection must present a valid Supabase access token).
// Tokens are verified by calling Supabase's REST /auth/v1/user endpoint and
// caching the result for 5 minutes per token to avoid hammering Supabase.
// ──────────────────────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ldefbwepuneaapazeqxp.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_Cpu4LGdmAZcA6HR9ysDPpw_MzuH4brB';
// If set, JWTs are verified locally via HMAC-SHA256 instead of round-tripping
// to Supabase REST. Find in Supabase dashboard → Project Settings → API → JWT Secret.
const SUPABASE_JWT_SECRET = process.env.SUPABASE_JWT_SECRET || '';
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

  // 1) Local HMAC verify (no network) — preferred when JWT secret is configured
  const local = verifyJwtLocally(token);
  if (local) {
    const ttl = Math.min(Date.now() + AUTH_CACHE_TTL_MS, (local._exp || 0) * 1000);
    _authCache.set(token, { user: local, expires: ttl });
    return local;
  }

  // 2) Fallback: REST verify against Supabase /auth/v1/user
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

// Periodic cache cleanup so memory doesn't grow unbounded with churned tokens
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

// Per-user (or per-IP fallback) rate limiter — sliding window, in-memory.
// Buckets keyed by `req.userId || req.ip`. Each entry stores recent request
// timestamps; we drop timestamps older than `windowMs` and reject if the
// remaining count exceeds `max`.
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

const uploadLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });
const mutationLimiter = rateLimit({ windowMs: 60 * 1000, max: 120 });

// Reject body before parsing if Content-Length exceeds per-route cap. The
// global express.json limit is 500MB for big editor scene saves, but
// per-route smaller caps are enforced via Content-Length pre-check.
function maxBodySize(maxBytes) {
  return (req, res, next) => {
    const len = parseInt(req.headers['content-length'] || '0', 10);
    if (len && len > maxBytes) {
      return res.status(413).json({ error: 'Payload too large', limit: maxBytes });
    }
    next();
  };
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

function getDiskSpaceLinux() {
  try {
    const stdout = execSync('df -BG /').toString();
    const lines = stdout.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].replace(/\s+/g, ' ').split(' ');
      const total = parseInt(parts[1]);
      const used = parseInt(parts[2]);
      return { total, used, percentage: Math.round((used / total) * 100) };
    }
  } catch (e) {
    console.error('Error reading disk space Linux:', e);
  }
  return null;
}

function getOSLinux() {
  try {
    if (fs.existsSync('/etc/os-release')) {
      const content = fs.readFileSync('/etc/os-release', 'utf8');
      const match = content.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
      if (match) return match[1];
    }
  } catch (e) {
    console.error('Error reading OS release Linux:', e);
  }
  return null;
}

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;

// Enable JSON parser for body with increased limit for large 3D scene payloads
app.use(express.json({ limit: '500mb' }));
app.use(express.urlencoded({ limit: '500mb', extended: true }));

// Health endpoint — no auth, used by uptime checks and the client to verify backend reachability.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptimeSec: Math.round(process.uptime()),
    pid: process.pid,
    nodeVersion: process.version,
    wsClients: wss.clients.size,
    roomCount: Object.keys(rooms || {}).length,
    cacheSize: _authCache.size,
    time: new Date().toISOString()
  });
});

// Hard-auth gate: every /api/* endpoint except /api/health and /api/auth/*
// must present a valid Supabase Bearer token. Static files (HTML/JS/CSS) are
// served openly so the login page can load before the user authenticates.
app.use(async (req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();
  if (req.path === '/api/health') return next();
  if (req.path.startsWith('/api/auth/')) return next();
  if (req.path === '/api/turn-credentials') return requireAuth(req, res, () => mutationLimiter(req, res, next));
  return requireAuth(req, res, () => mutationLimiter(req, res, next));
});

// Serve static files from the public directory.
// HTML files: no-cache so cache-bust query strings on app.js/style.css trigger re-fetch.
// Static assets (js/css/img/glb/hdr/wasm): long-lived cache; cache-bust handles invalidation.
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  lastModified: true,
  setHeaders(res, filePath) {
    if (/\.html$/.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    } else if (/\.(js|css|woff2?|ttf|otf|png|jpe?g|webp|svg|gif|ico|glb|gltf|hdr|exr|ktx2|basis|bin|wasm|mp3|ogg|mp4|webm)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    }
  }
}));

// Sandboxed game workspace directory
const WORKSPACE_DIR = path.join(__dirname, 'game-workspace');

// Sandbox scene directory
const SCENE_DIR = path.join(WORKSPACE_DIR, 'scenes');
if (!fs.existsSync(SCENE_DIR)) {
  fs.mkdirSync(SCENE_DIR, { recursive: true });
}

// Sandbox models directory
const MODELS_DIR = path.join(WORKSPACE_DIR, 'models');
if (!fs.existsSync(MODELS_DIR)) {
  fs.mkdirSync(MODELS_DIR, { recursive: true });
}

// Room storage directory
const ROOMS_DIR = path.join(WORKSPACE_DIR, 'rooms');
if (!fs.existsSync(ROOMS_DIR)) {
  fs.mkdirSync(ROOMS_DIR, { recursive: true });
}

// Map game-workspace and models directories statically so client can load media URLs directly
app.use('/workspace', express.static(WORKSPACE_DIR));
app.use('/models', express.static(MODELS_DIR));

// Persist active terminal directory state across requests
let currentTerminalDir = WORKSPACE_DIR;

// Ensure workspace directory and sample files exist
if (!fs.existsSync(WORKSPACE_DIR)) {
  fs.mkdirSync(WORKSPACE_DIR);
}

// Helper to create sample game files if the workspace is empty
const populateSampleWorkspace = () => {
  const samples = [
    {
      name: 'server.properties',
      content: `# Minecraft server properties\n# (World-Tree OS Game Portal Generated)\ngenerate-structures=true\nmax-players=20\nserver-port=25565\nlevel-name=world_tree_server\nmotd=Welcome to our Team Dev Server!\\nWorld-Tree OS inside VPS\npvp=true\ndifficulty=normal\nspawn-protection=16\nview-distance=10`
    },
    {
      name: 'server.cfg',
      content: `// GTA SA-MP or CS server configuration\necho Executing Server Config...\nhostname "World-Tree OS Team VPS"\nrcon_password "gamedev_admin_secure123"\nmaxplayers 32\nport 7777\nmapname "Los Santos Dev"\nweburl "www.world-treeos.net"\nplugins crashdetect mysql sscanf streamer`
    },
    {
      name: 'scripts',
      isDir: true
    },
    {
      name: 'scripts/init_game.lua',
      content: `-- Lua Engine - Game Logic Initialization\nprint("Loading Game Engine Components...")\n\nlocal PlayerSystem = {}\nPlayerSystem.players = {}\n\nfunction PlayerSystem.onPlayerJoin(player)\n    print("Player joined: " .. player.name .. " (ID: " .. player.id .. ")")\n    table.insert(PlayerSystem.players, player)\n    -- Trigger initial inventory loading\n    player.inventory = { "wooden_sword", "health_potion" }\nend\n\nreturn PlayerSystem`
    },
    {
      name: 'scripts/config.json',
      content: `{\n  "gameName": "World-Tree Survival",\n  "version": "1.0.0-alpha",\n  "environment": "development",\n  "autoBackup": true,\n  "backupIntervalHours": 6,\n  "allowedModules": ["physics", "networking", "ui", "audio"]\n}`
    }
  ];

  samples.forEach(sample => {
    const targetPath = path.join(WORKSPACE_DIR, sample.name);
    if (sample.isDir) {
      if (!fs.existsSync(targetPath)) {
        fs.mkdirSync(targetPath, { recursive: true });
      }
    } else {
      const parentDir = path.dirname(targetPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      if (!fs.existsSync(targetPath)) {
        fs.writeFileSync(targetPath, sample.content, 'utf8');
      }
    }
  });
};
populateSampleWorkspace();

// ──────────────────────────────────────────────────────────────────────────
// Persistent dashboard state — load from disk so PM2 restarts don't wipe data
// ──────────────────────────────────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadJsonOrSeed(filePath, seed) {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Failed to load', filePath, '— using seed:', e.message);
  }
  try { fs.writeFileSync(filePath, JSON.stringify(seed, null, 2)); } catch {}
  return JSON.parse(JSON.stringify(seed));
}

function saveJsonAtomic(filePath, value) {
  try {
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
    fs.renameSync(tmp, filePath);
  } catch (e) {
    console.error('Failed to save', filePath, e.message);
  }
}

// Mapped Game Server status states — persisted across PM2 restarts
const GAME_SERVERS_FILE = path.join(DATA_DIR, 'gameServers.json');
const GAME_SERVERS_SEED = {
  minecraft: { name: 'Minecraft Server', port: 25565, status: 'stopped', uptime: 0, players: 0, maxPlayers: 20 },
  samp: { name: 'GTA SA-MP Server', port: 7777, status: 'stopped', uptime: 0, players: 0, maxPlayers: 32 },
  cs2: { name: 'Counter-Strike 2 Dev', port: 27015, status: 'stopped', uptime: 0, players: 0, maxPlayers: 16 }
};
function loadObjOrSeed(filePath, seed) {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) { console.error('Failed to load', filePath, '— using seed:', e.message); }
  try { fs.writeFileSync(filePath, JSON.stringify(seed, null, 2)); } catch {}
  return JSON.parse(JSON.stringify(seed));
}
let gameServers = loadObjOrSeed(GAME_SERVERS_FILE, GAME_SERVERS_SEED);

// Authorized user database accounts
const TEAM_MEMBERS = {
  admin: { name: 'System Administrator & Lead Dev', role: 'System Administrator & Lead Dev', avatar: '👑', color: '#ff4b4b' },
  dev1: { name: 'Gameplay Programmer', role: 'Gameplay Programmer', avatar: '💻', color: '#00f2fe' },
  dev2: { name: 'Database & Core Backend Engineer', role: 'Database & Core Backend Engineer', avatar: '🌐', color: '#b92bff' },
  designer: { name: 'Asset Modder & Level Artist', role: 'Asset Modder & Level Artist', avatar: '🎨', color: '#39ff14' }
};

// Webshop Configurations & Sales Logs Database — persisted
const STORE_SETTINGS_FILE = path.join(DATA_DIR, 'storeSettings.json');
const STORE_SETTINGS_SEED = {
  online: true,
  webhookUrl: "https://discord.com/api/webhooks/987654321/worldtree-sales",
  packages: {
    'item-vip': { name: "Player VIP Status", price: 4.99 },
    'item-coins': { name: "1000 Server Coins", price: 8.50 },
    'item-physics': { name: "Realistic Physics Plugin", price: 12.00 },
    'item-sql': { name: "PostgreSQL Connector", price: 6.50 }
  }
};
let storeSettings = loadObjOrSeed(STORE_SETTINGS_FILE, STORE_SETTINGS_SEED);

const SALES_LOGS_FILE = path.join(DATA_DIR, 'salesLogs.json');
const SALES_LOGS_SEED = [
  { id: "tx-1", playerName: "AlphaWarrior", items: [{ id: "item-vip", name: "Player VIP Status", price: 4.99 }], total: 4.99, timestamp: new Date(Date.now() - 3600000 * 2).toISOString() },
  { id: "tx-2", playerName: "VoxelBuilder", items: [{ id: "item-physics", name: "Realistic Physics Plugin", price: 12.00 }], total: 12.00, timestamp: new Date(Date.now() - 3600000).toISOString() }
];
let salesLogs = loadJsonOrSeed(SALES_LOGS_FILE, SALES_LOGS_SEED);

// Cloud External S3 Object Storage config — persisted
const S3_CONFIG_FILE = path.join(DATA_DIR, 's3Config.json');
const S3_CONFIG_SEED = {
  endpoint: "s3.ap-southeast-1.amazonaws.com",
  bucketName: "worldtree-external-assets-bucket",
  accessKey: "AKIAIOSFODNN7EXAMPLE",
  secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
  syncInterval: "manual"
};
let s3Config = loadObjOrSeed(S3_CONFIG_FILE, S3_CONFIG_SEED);

const s3Files = {
  'cinematic_trailer.mp4': { size: '24.5 MB', desc: 'Video Clip Asset', content: '=== Simulated S3 Video Binary Stream ===' },
  'background_music.ogg': { size: '3.2 MB', desc: 'Audio Sound Track', content: '=== Simulated S3 Audio Binary Stream ===' },
  'highres_textures.zip': { size: '18.0 MB', desc: 'Compressed Texture Map', content: '=== Simulated S3 Compressed Textures ===' },
  'backup_db_dump.sql': { size: '8.5 MB', desc: 'PostgreSQL DB Backup SQL', content: '=== Simulated S3 DB Snapshot SQL ===' }
};

// Multiplayer Room State Manager
let rooms = {}; // { slug: { name, slug, description, environment, maxPlayers, password, ownerId, createdAt } }
let roomPlayers = {}; // { slug: [{ id, name, avatar, position, rotation, animState }] }
// Lamport timestamp per object per room — used by room-object-sync to drop
// out-of-order moves so concurrent drags converge without jitter loops.
const roomObjSeq = Object.create(null); // { slug: { uuid: lastSeqMs } }
// Whiteboard ownership per room — first spawner wins until they (or anyone)
// removes it. Prevents two clients fighting to spawn duplicate boards.
const roomWhiteboardOwner = Object.create(null); // { slug: { playerId, position, quaternion } }

// Load existing rooms from filesystem on startup
try {
  if (fs.existsSync(ROOMS_DIR)) {
    const roomDirs = fs.readdirSync(ROOMS_DIR);
    roomDirs.forEach(slug => {
      const metaPath = path.join(ROOMS_DIR, slug, 'meta.json');
      if (fs.existsSync(metaPath)) {
        try {
          rooms[slug] = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          roomPlayers[slug] = [];
        } catch(e) { console.error(`Failed to load room ${slug}:`, e); }
      }
    });
  }
} catch(e) { console.error('Failed to scan rooms directory:', e); }


// Kanban + chat persisted state (helpers + DATA_DIR declared earlier)
const KANBAN_FILE = path.join(DATA_DIR, 'kanban.json');
const CHAT_FILE = path.join(DATA_DIR, 'chat.json');

const KANBAN_SEED = [
  { id: 'task-1', title: 'Initialize Spawn Script', desc: 'Configure coordinates in init_game.lua to drop players near World-Tree biome.', status: 'todo', assignee: 'dev1' },
  { id: 'task-2', title: 'Modify MOTD Message', desc: 'Edit MOTD lines inside server.properties to match alpha release title.', status: 'in-progress', assignee: 'designer' },
  { id: 'task-3', title: 'Open VPS Firewall ports', desc: 'Run UFW commands to permit TCP/UDP traffic on ports 25565, 7777, and 27015.', status: 'done', assignee: 'admin' },
  { id: 'task-4', title: 'Integrate PostgreSQL DB', desc: 'Add mysql streamer dependency configurations in SAMP server.cfg.', status: 'todo', assignee: 'dev2' }
];

const CHAT_SEED = [
  { sender: 'admin', text: 'Hey team! The VPS portal is fully operational. Please configure the ports in Settings and verify files in the File Manager.', timestamp: new Date(Date.now() - 3600000).toISOString() },
  { sender: 'dev1', text: 'Awesome, I can edit the server properties and Lua code directly from here. No need to login with SSH console anymore!', timestamp: new Date(Date.now() - 3000000).toISOString() },
  { sender: 'designer', text: 'Thanks! The Kanban board is very useful for tracking who does what. I am updating the MOTD settings now.', timestamp: new Date(Date.now() - 2400000).toISOString() }
];

let kanbanTasks = loadJsonOrSeed(KANBAN_FILE, KANBAN_SEED);
let chatMessages = loadJsonOrSeed(CHAT_FILE, CHAT_SEED);

// CPU metric tracking states
let lastCpuMetrics = getCpuMetrics();

function getCpuMetrics() {
  const cpus = os.cpus();
  let totalIdle = 0;
  let totalTick = 0;
  
  cpus.forEach(cpu => {
    for (let type in cpu.times) {
      totalTick += cpu.times[type];
    }
    totalIdle += cpu.times.idle;
  });

  return { totalIdle, totalTick };
}

// REST APIs
// 1. User authentication login endpoint
app.get('/api/turn-credentials', (req, res) => {
  res.json(generateTurnCredentials());
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  
  if (TEAM_MEMBERS[username] && password === 'gamedev2026') {
    return res.json({
      success: true,
      token: `token-${username}-${Date.now()}`,
      user: {
        username: username,
        name: TEAM_MEMBERS[username].name,
        role: TEAM_MEMBERS[username].role,
        avatar: TEAM_MEMBERS[username].avatar,
        color: TEAM_MEMBERS[username].color
      }
    });
  }
  
  return res.status(401).json({ success: false, message: 'Invalid username or secure password (hint: pass is gamedev2026)' });
});

// 2. Fetch system resources specs
app.get('/api/system/stats', (req, res) => {
  const currentCpuMetrics = getCpuMetrics();
  const idleDifference = currentCpuMetrics.totalIdle - lastCpuMetrics.totalIdle;
  const totalDifference = currentCpuMetrics.totalTick - lastCpuMetrics.totalTick;
  lastCpuMetrics = currentCpuMetrics;

  let cpuPercentage = 0;
  if (totalDifference > 0) {
    cpuPercentage = 100 * (1 - idleDifference / totalDifference);
  }
  cpuPercentage = Math.min(100, Math.max(0, Math.round(cpuPercentage)));

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const ramPercentage = Math.round((usedMem / totalMem) * 100);

  const networkTx = Math.floor(Math.random() * 50) + 10; // KB/s
  const networkRx = Math.floor(Math.random() * 300) + 50; // KB/s

  let diskTotal = 10; // GB (Small Local SSD)
  let diskUsed = 9.15; // GB Baseline
  let diskPercentage = 92;

  if (os.platform() !== 'win32') {
    const diskInfo = getDiskSpaceLinux();
    if (diskInfo) {
      diskTotal = diskInfo.total;
      diskUsed = diskInfo.used;
      diskPercentage = diskInfo.percentage;
    }
  } else {
    if (fs.existsSync(path.join(WORKSPACE_DIR, 'cinematic_trailer.mp4'))) diskUsed += 0.45;
    if (fs.existsSync(path.join(WORKSPACE_DIR, 'background_music.ogg'))) diskUsed += 0.12;
    if (fs.existsSync(path.join(WORKSPACE_DIR, 'highres_textures.zip'))) diskUsed += 0.35;
    if (fs.existsSync(path.join(WORKSPACE_DIR, 'backup_db_dump.sql'))) diskUsed += 0.18;
    
    diskUsed = parseFloat(diskUsed.toFixed(2));
    diskPercentage = Math.round((diskUsed / diskTotal) * 100);
  }

  let platformName = os.platform() === 'win32' ? 'Windows Server Host' : 'Linux Ubuntu LTS Host';
  if (os.platform() !== 'win32') {
    const realOS = getOSLinux();
    if (realOS) platformName = realOS;
  }

  res.json({
    cpu: cpuPercentage,
    ram: {
      used: (usedMem / (1024 * 1024 * 1024)).toFixed(2),
      total: (totalMem / (1024 * 1024 * 1024)).toFixed(2),
      percentage: ramPercentage
    },
    disk: {
      used: diskUsed,
      total: diskTotal,
      percentage: diskPercentage
    },
    network: { tx: networkTx, rx: networkRx },
    loadAverage: os.loadavg(),
    platform: platformName,
    uptime: Math.round(os.uptime())
  });
});

// 3. File Manager: Read file names tree
app.get('/api/files', (req, res) => {
  const relativePath = req.query.path || '';
  const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));

  if (!safePath.startsWith(WORKSPACE_DIR)) {
    return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
  }

  try {
    const items = fs.readdirSync(safePath);
    const result = items.map(item => {
      const itemPath = path.join(safePath, item);
      const stat = fs.statSync(itemPath);
      return {
        name: item,
        relativePath: path.relative(WORKSPACE_DIR, itemPath).replace(/\\/g, '/'),
        isDir: stat.isDirectory(),
        size: stat.size,
        modifiedAt: stat.mtime
      };
    });
    res.json({ success: true, files: result });
  } catch (error) {
    res.status(500).json({ error: 'Failed to read workspace: ' + error.message });
  }
});

// 4. File Manager: Get file text
app.get('/api/files/content', (req, res) => {
  const relativePath = req.query.path;
  if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });

  const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));

  if (!safePath.startsWith(WORKSPACE_DIR)) {
    return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
  }

  try {
    if (!fs.existsSync(safePath)) {
      return res.status(404).json({ error: 'Target file not found' });
    }
    const content = fs.readFileSync(safePath, 'utf8');
    res.json({ success: true, content });
  } catch (error) {
    res.status(500).json({ error: 'Failed to read file: ' + error.message });
  }
});

// 5. File Manager: Write text content
app.post('/api/files/save', (req, res) => {
  const { path: relativePath, content } = req.body;
  if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });

  const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));

  if (!safePath.startsWith(WORKSPACE_DIR)) {
    return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
  }

  try {
    fs.writeFileSync(safePath, content, 'utf8');
    res.json({ success: true, message: 'File written successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to save file: ' + error.message });
  }
});

// 5b. File Manager: Upload file content
app.post('/api/files/upload', (req, res) => {
  const { path: relativePath, content, isBinary } = req.body;
  if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });

  const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));

  if (!safePath.startsWith(WORKSPACE_DIR)) {
    return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
  }

  try {
    // Ensure parent directory exists
    const parentDir = path.dirname(safePath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    
    const buffer = isBinary ? Buffer.from(content, 'base64') : content;
    fs.writeFileSync(safePath, buffer, isBinary ? null : 'utf8');
    res.json({ success: true, message: 'File uploaded successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to upload file: ' + error.message });
  }
});

// 5c. File Manager: Delete file or directory
app.post('/api/files/delete', (req, res) => {
  const { path: relativePath } = req.body;
  if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });

  const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));

  if (!safePath.startsWith(WORKSPACE_DIR)) {
    return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
  }

  try {
    if (!fs.existsSync(safePath)) {
      return res.status(404).json({ error: 'Target file/folder not found' });
    }
    const stat = fs.statSync(safePath);
    if (stat.isDirectory()) {
      fs.rmSync(safePath, { recursive: true });
    } else {
      fs.unlinkSync(safePath);
    }
    res.json({ success: true, message: 'Deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete file/folder: ' + error.message });
  }
});

// 5d. Builder API: GET scene layout configuration
app.get('/api/builder/scene', (req, res) => {
  const scenePath = path.join(SCENE_DIR, 'main_scene.json');
  try {
    if (fs.existsSync(scenePath)) {
      const data = fs.readFileSync(scenePath, 'utf8');
      return res.json(JSON.parse(data));
    } else {
      return res.status(404).json({ error: 'No main scene layout stored on VPS yet.' });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to read scene file: ' + err.message });
  }
});

// 5e. Builder API: POST scene layout configuration
app.post('/api/builder/scene', (req, res) => {
  const scenePath = path.join(SCENE_DIR, 'main_scene.json');
  try {
    fs.writeFileSync(scenePath, JSON.stringify(req.body, null, 2), 'utf8');
    return res.json({ success: true, message: 'Scene saved successfully on VPS.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to write scene file: ' + err.message });
  }
});

// 5f. Builder API: GET available custom models
app.get('/api/builder/models', (req, res) => {
  try {
    const items = fs.readdirSync(MODELS_DIR);
    const result = items
      .filter(item => {
        const ext = path.extname(item).toLowerCase();
        return ext === '.gltf' || ext === '.glb' || ext === '.obj';
      })
      .map(item => {
        const itemPath = path.join(MODELS_DIR, item);
        const stat = fs.statSync(itemPath);
        return {
          name: item,
          url: `/models/${item}`,
          size: stat.size,
          modifiedAt: stat.mtime
        };
      });
    res.json({ success: true, models: result });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list models: ' + err.message });
  }
});

// 5g. Builder API: POST upload a model to workspace
app.post('/api/builder/upload-model', (req, res) => {
  const { name, content, isBinary } = req.body;
  if (!name || !content) {
    return res.status(400).json({ error: 'Name and content fields are required' });
  }
  const safeName = path.basename(name);
  const targetPath = path.join(MODELS_DIR, safeName);
  try {
    const buffer = isBinary ? Buffer.from(content, 'base64') : content;
    fs.writeFileSync(targetPath, buffer, isBinary ? null : 'utf8');
    res.json({ success: true, message: 'Model uploaded successfully.', url: `/models/${safeName}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save model: ' + err.message });
  }
});

// ============================================================
// ROOM MANAGEMENT APIs
// ============================================================

// Create a new room
app.post('/api/rooms/create', (req, res) => {
  const { name, slug, description, environment, maxPlayers, password, ownerId } = req.body;
  if (!name || !slug) return res.status(400).json({ error: 'Room name and slug are required' });
  
  // Validate slug format
  const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').substring(0, 50);
  if (rooms[cleanSlug]) return res.status(409).json({ error: 'Room slug already exists' });
  
  const roomMeta = {
    name,
    slug: cleanSlug,
    description: description || '',
    environment: environment || 'default',
    maxPlayers: Math.min(Math.max(parseInt(maxPlayers) || 20, 2), 50),
    password: password || null,
    ownerId: ownerId || 'admin',
    createdAt: new Date().toISOString(),
    playerCount: 0
  };
  
  // Create room directory and save metadata
  const roomDir = path.join(ROOMS_DIR, cleanSlug);
  if (!fs.existsSync(roomDir)) fs.mkdirSync(roomDir, { recursive: true });
  fs.writeFileSync(path.join(roomDir, 'meta.json'), JSON.stringify(roomMeta, null, 2), 'utf8');
  
  // Create empty scene file
  const emptyScene = { entities: [], environment: roomMeta.environment, createdAt: roomMeta.createdAt };
  fs.writeFileSync(path.join(roomDir, 'scene.json'), JSON.stringify(emptyScene, null, 2), 'utf8');
  
  rooms[cleanSlug] = roomMeta;
  roomPlayers[cleanSlug] = [];
  
  res.json({ success: true, room: roomMeta });
});

// List all public rooms
app.get('/api/rooms', (req, res) => {
  const roomList = Object.values(rooms).map(r => ({
    ...r,
    password: r.password ? true : false, // Don't expose actual password
    playerCount: (roomPlayers[r.slug] || []).length
  }));
  res.json({ success: true, rooms: roomList });
});

// Get specific room details
app.get('/api/rooms/:slug', (req, res) => {
  const room = rooms[req.params.slug];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  
  const scenePath = path.join(ROOMS_DIR, req.params.slug, 'scene.json');
  let scene = { entities: [], environment: room.environment };
  if (fs.existsSync(scenePath)) {
    try { scene = JSON.parse(fs.readFileSync(scenePath, 'utf8')); } catch(e) {}
  }
  
  res.json({
    success: true,
    room: { ...room, password: room.password ? true : false },
    scene,
    players: (roomPlayers[req.params.slug] || []).map(p => ({ id: p.id, name: p.name, avatar: p.avatar }))
  });
});

// Update room settings (owner only)
app.put('/api/rooms/:slug', (req, res) => {
  const room = rooms[req.params.slug];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  
  const { name, description, environment, maxPlayers, password } = req.body;
  if (name) room.name = name;
  if (description !== undefined) room.description = description;
  if (environment) room.environment = environment;
  if (maxPlayers) room.maxPlayers = Math.min(Math.max(parseInt(maxPlayers) || 20, 2), 50);
  if (password !== undefined) room.password = password || null;
  
  const roomDir = path.join(ROOMS_DIR, req.params.slug);
  fs.writeFileSync(path.join(roomDir, 'meta.json'), JSON.stringify(room, null, 2), 'utf8');
  
  res.json({ success: true, room: { ...room, password: room.password ? true : false } });
});

// Persist room HDRI in meta.json
// HDRI URL allowlist — Poly Haven CDN + same-origin uploaded assets + null (clear)
const HDRI_ALLOWED_HOSTS = new Set([
  'dl.polyhaven.org',
  'polyhaven.com',
  'cdn.jsdelivr.net'
]);
function validateHdriUrl(input) {
  if (input === null || input === undefined || input === '') return { url: null };
  if (typeof input !== 'string' || input.length > 2000) return { error: 'url must be string under 2000 chars' };
  // Same-origin relative path to uploaded HDR
  if (input.startsWith('/workspace/assets/') || input.startsWith('/workspace/avatars/')) {
    if (!/\.(hdr|exr)$/i.test(input)) return { error: 'HDRI files must end in .hdr or .exr' };
    return { url: input };
  }
  let parsed;
  try { parsed = new URL(input); } catch { return { error: 'invalid URL' }; }
  if (parsed.protocol !== 'https:') return { error: 'HDRI URL must be https' };
  if (!HDRI_ALLOWED_HOSTS.has(parsed.hostname)) {
    return { error: 'host not allowed: ' + parsed.hostname + ' (only Poly Haven / same-origin)' };
  }
  if (!/\.(hdr|exr)$/i.test(parsed.pathname)) return { error: 'HDRI files must end in .hdr or .exr' };
  return { url: input };
}

app.post('/api/rooms/:slug/hdri', (req, res) => {
  const room = rooms[req.params.slug];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const v = validateHdriUrl(req.body.url);
  if (v.error) return res.status(400).json({ error: v.error });
  const intensity = (typeof req.body.intensity === 'number') ? Math.max(0.05, Math.min(4, req.body.intensity)) : 1.0;
  room.hdri = { url: v.url, intensity };
  try {
    const roomDir = path.join(ROOMS_DIR, req.params.slug);
    fs.writeFileSync(path.join(roomDir, 'meta.json'), JSON.stringify(room, null, 2), 'utf8');
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  res.json({ success: true, hdri: room.hdri });
});

// Delete a room
app.delete('/api/rooms/:slug', (req, res) => {
  const room = rooms[req.params.slug];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  
  const roomDir = path.join(ROOMS_DIR, req.params.slug);
  if (fs.existsSync(roomDir)) fs.rmSync(roomDir, { recursive: true });
  
  delete rooms[req.params.slug];
  delete roomPlayers[req.params.slug];
  
  res.json({ success: true, message: 'Room deleted successfully' });
});

// Load room scene data (consumed by clients on join + by editor preview)
app.get('/api/rooms/:slug/scene', (req, res) => {
  const room = rooms[req.params.slug];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const sceneFile = path.join(ROOMS_DIR, req.params.slug, 'scene.json');
  if (!fs.existsSync(sceneFile)) {
    return res.json({ entities: [], environment: room.environment || 'default' });
  }
  try {
    res.json(JSON.parse(fs.readFileSync(sceneFile, 'utf8')));
  } catch (e) {
    res.status(500).json({ error: 'Failed to read scene: ' + e.message });
  }
});

// Save room scene data
app.post('/api/rooms/:slug/scene', (req, res) => {
  const room = rooms[req.params.slug];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  
  const roomDir = path.join(ROOMS_DIR, req.params.slug);
  if (!fs.existsSync(roomDir)) fs.mkdirSync(roomDir, { recursive: true });
  fs.writeFileSync(path.join(roomDir, 'scene.json'), JSON.stringify(req.body, null, 2), 'utf8');
  
  // Broadcast scene update to all players in the room
  broadcastToRoom(req.params.slug, { type: 'room-scene-update', scene: req.body });
  
  res.json({ success: true, message: 'Room scene saved.' });
});

// ============================================================
// ASSET LIBRARY — central GLB/OBJ/PNG/etc repo, shared across
// editor iframe and multiplayer rooms (for avatar models too).
// ============================================================
const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');
if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR, { recursive: true });
app.use('/workspace/assets', express.static(ASSETS_DIR));

const AVATARS_DIR = path.join(WORKSPACE_DIR, 'avatars');
if (!fs.existsSync(AVATARS_DIR)) fs.mkdirSync(AVATARS_DIR, { recursive: true });
app.use('/workspace/avatars', express.static(AVATARS_DIR));

// POST /api/assets — accepts {name, mime, dataBase64}; stores under /game-workspace/assets/
// Per-route guard: 100MB content-length cap + 10/min/user upload limit.
// (base64-in-JSON inflates ~33%, so real-file limit ≈ 75MB. Kept well under the
// 500MB express.json + nginx client_max_body_size ceilings.)
app.post('/api/assets', maxBodySize(100 * 1024 * 1024), uploadLimiter, (req, res) => {
  const { name, mime, dataBase64, category } = req.body || {};
  if (!name || !dataBase64) return res.status(400).json({ error: 'name and dataBase64 are required' });
  const safe = name.toLowerCase().replace(/[^a-z0-9._-]/g, '_').slice(0, 100);
  const dir  = category === 'avatar' ? AVATARS_DIR : ASSETS_DIR;
  const file = path.join(dir, safe);
  try {
    const buf = Buffer.from(dataBase64, 'base64');
    fs.writeFileSync(file, buf);
    res.json({
      success: true,
      filename: safe,
      url: (category === 'avatar' ? '/workspace/avatars/' : '/workspace/assets/') + safe,
      size: buf.length,
      mime: mime || 'application/octet-stream',
    });
  } catch (e) {
    res.status(500).json({ error: 'Write failed: ' + e.message });
  }
});

// GET /api/assets — list all
app.get('/api/assets', (req, res) => {
  const category = req.query.category === 'avatar' ? 'avatar' : 'asset';
  const dir = category === 'avatar' ? AVATARS_DIR : ASSETS_DIR;
  try {
    const files = fs.readdirSync(dir).map(f => {
      const s = fs.statSync(path.join(dir, f));
      return {
        filename: f,
        size: s.size,
        modifiedAt: s.mtime.toISOString(),
        url: (category === 'avatar' ? '/workspace/avatars/' : '/workspace/assets/') + f,
      };
    });
    res.json({ category, files });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/assets/:filename
app.delete('/api/assets/:filename', (req, res) => {
  const category = req.query.category === 'avatar' ? 'avatar' : 'asset';
  const dir = category === 'avatar' ? AVATARS_DIR : ASSETS_DIR;
  const safe = req.params.filename.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  const file = path.join(dir, safe);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Not found' });
  fs.unlinkSync(file);
  res.json({ success: true });
});


// 6. Mapped game servers list status
app.get('/api/servers', (req, res) => {
  res.json(gameServers);
});

app.post('/api/servers/control', (req, res) => {
  const { serverId, action } = req.body;
  const server = gameServers[serverId];
  
  if (!server) return res.status(404).json({ error: 'Game server target not found' });

  if (action === 'start') {
    server.status = 'running';
    server.uptime = 1;
    server.players = Math.floor(Math.random() * 5) + 1;
  } else if (action === 'stop') {
    server.status = 'stopped';
    server.uptime = 0;
    server.players = 0;
  } else if (action === 'restart') {
    server.status = 'restarting';
    setTimeout(() => {
      server.status = 'running';
      server.uptime = 1;
      server.players = Math.floor(Math.random() * 5) + 1;
      saveJsonAtomic(GAME_SERVERS_FILE, gameServers);
      broadcast({ type: 'server-state-update', gameServers });
    }, 1500);
  }

  saveJsonAtomic(GAME_SERVERS_FILE, gameServers);
  broadcast({
    type: 'server-state-update',
    gameServers
  });

  res.json({ success: true, server });
});

// Periodic snapshot of gameServers (uptime/players ticks happen every second
// in the simulation loop — we don't write every tick; flush once a minute so
// short crashes still recover near-correct state without disk churn).
setInterval(() => {
  try { saveJsonAtomic(GAME_SERVERS_FILE, gameServers); } catch {}
}, 60 * 1000).unref?.();

// Web Terminal Command Executor (Runs actual commands on host system inside WORKSPACE_DIR)
app.post('/api/terminal/execute', (req, res) => {
  const { command } = req.body;
  if (!command) return res.json({ output: '' });
  
  const cleanCmd = command.trim();

  if (cleanCmd === '') {
    return res.json({ output: '' });
  }

  if (cleanCmd === 'clear') {
    return res.json({ output: 'CLEAR_SCREEN' });
  }

  // Pre-formatted local test helpers to keep things clean
  if (cleanCmd === 'help') {
    const output = `World-Tree OS Game Portal Shell Terminal - Available Actions:
  help                     Show this command instructions overview
  clear                    Wipe screen lines
  cd [directory]           Change active working directory on the host VPS
  [any bash command]       Runs real command on the remote VPS shell environment! (e.g. ls -la, pm2 list, node -v)`;
    return res.json({ output, currentDirName: getPromptDirName() });
  }

  // Intercept "cd" commands to maintain directory state
  if (cleanCmd === 'cd' || cleanCmd.startsWith('cd ')) {
    let target = cleanCmd === 'cd' ? WORKSPACE_DIR : cleanCmd.substring(3).trim();
    if (!target) target = WORKSPACE_DIR;
    
    let targetResolved = path.resolve(currentTerminalDir, target);
    if (fs.existsSync(targetResolved) && fs.statSync(targetResolved).isDirectory()) {
      currentTerminalDir = targetResolved;
      return res.json({
        output: '',
        currentDirName: getPromptDirName()
      });
    } else {
      return res.json({
        output: `cd: no such file or directory: ${target}`,
        currentDirName: getPromptDirName()
      });
    }
  }

  function getPromptDirName() {
    if (currentTerminalDir === WORKSPACE_DIR) {
      return '~/game-workspace';
    } else if (currentTerminalDir.startsWith(WORKSPACE_DIR)) {
      const rel = path.relative(WORKSPACE_DIR, currentTerminalDir).replace(/\\/g, '/');
      return `~/game-workspace/${rel}`;
    } else {
      return currentTerminalDir.replace(/\\/g, '/');
    }
  }

  // Run child_process exec inside currentTerminalDir using OS shell
  const shellOption = os.platform() === 'win32' ? 'powershell.exe' : '/bin/bash';
  exec(cleanCmd, { cwd: currentTerminalDir, timeout: 10000, shell: shellOption }, (error, stdout, stderr) => {
    let output = '';
    if (error) {
      output = stderr || stdout || `Execution Error: ${error.message}`;
    } else {
      output = stdout || stderr || 'Command executed with no output.';
    }
    res.json({
      output,
      currentDirName: getPromptDirName()
    });
  });
});

// 8. Cloud Backup Creation endpoint
app.post('/api/cloud/backup', (req, res) => {
  const backupDir = path.join(WORKSPACE_DIR, 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(backupDir, `backup-${timestamp}.json`);
  
  try {
    // Collect all workspace files content
    const files = fs.readdirSync(WORKSPACE_DIR);
    const backupData = {
      timestamp: new Date().toISOString(),
      files: {}
    };
    files.forEach(file => {
      const filePath = path.join(WORKSPACE_DIR, file);
      const stat = fs.statSync(filePath);
      if (stat.isFile()) {
        backupData.files[file] = fs.readFileSync(filePath, 'utf8');
      }
    });
    fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
    res.json({ success: true, filename: `backups/backup-${timestamp}.json` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Webshop Checkout endpoint (legacy dashboard redirect, fallback)
app.post('/api/shop/checkout', (req, res) => {
  res.json({ success: true, files: [] });
});

// 9b. Public Storefront Checkout endpoint (invoked by public/shop.html)
app.post('/api/shop/public-checkout', (req, res) => {
  const { playerName, items } = req.body;
  if (!playerName || !items || !Array.isArray(items)) {
    return res.status(400).json({ error: 'Player name and items are required' });
  }

  if (!storeSettings.online) {
    return res.status(503).json({ error: 'Store is currently offline for maintenance.' });
  }

  try {
    const createdFiles = [];
    
    // Process items purchased and write corresponding scripts to sandbox
    items.forEach(item => {
      let fileContent = '';
      let filePath = '';

      if (item.id === 'item-physics') {
        filePath = path.join(WORKSPACE_DIR, 'scripts', 'physics_module.lua');
        fileContent = `-- Purchased: Realistic 3D Gravity Physics Module\n-- Configured for player: ${playerName}\nlocal Physics = {}\nPhysics.gravity = -9.81\nPhysics.airResistance = 0.05\n\nfunction Physics.applyForce(velocity, force, mass)\n    return velocity + (force / mass)\nend\n\nreturn Physics`;
      } else if (item.id === 'item-sql') {
        filePath = path.join(WORKSPACE_DIR, 'scripts', 'db_connector.lua');
        fileContent = `-- Purchased: PostgreSQL Core Connection Manager\n-- Configured for player: ${playerName}\nlocal Database = {}\nDatabase.connectionString = "postgresql://gamedev_db_admin@vps:5432/main_world"\n\nfunction Database.query(sql)\n    print("Executing query on VPS PostgreSQL: " .. sql)\n    return { success = true, rows = {} }\nend\n\nreturn Database`;
      } else if (item.id === 'item-vip') {
        // Log VIP player credentials
        filePath = path.join(WORKSPACE_DIR, 'scripts', 'vip_players.json');
        let currentVips = [];
        if (fs.existsSync(filePath)) {
          try { currentVips = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch(e) {}
        }
        if (!currentVips.includes(playerName)) {
          currentVips.push(playerName);
        }
        fileContent = JSON.stringify(currentVips, null, 2);
      } else if (item.id === 'item-coins') {
        // Credit Coins to in-game account
        filePath = path.join(WORKSPACE_DIR, 'scripts', 'player_coins.json');
        let currentCoins = {};
        if (fs.existsSync(filePath)) {
          try { currentCoins = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch(e) {}
        }
        currentCoins[playerName] = (currentCoins[playerName] || 0) + 1000;
        fileContent = JSON.stringify(currentCoins, null, 2);
      }

      if (filePath) {
        const parentDir = path.dirname(filePath);
        if (!fs.existsSync(parentDir)) {
          fs.mkdirSync(parentDir, { recursive: true });
        }
        fs.writeFileSync(filePath, fileContent, 'utf8');
        createdFiles.push(path.relative(WORKSPACE_DIR, filePath).replace(/\\/g, '/'));
      }
    });

    // Record transaction
    const totalCost = items.reduce((sum, i) => sum + i.price, 0);
    const newTx = {
      id: `tx-${Date.now()}`,
      playerName,
      items,
      total: parseFloat(totalCost.toFixed(2)),
      timestamp: new Date().toISOString()
    };
    
    salesLogs.unshift(newTx);
    if (salesLogs.length > 100) salesLogs.pop();
    saveJsonAtomic(SALES_LOGS_FILE, salesLogs);

    // Broadcast WebSocket event
    broadcast({
      type: 'shop-purchase-broadcast',
      sale: newTx,
      salesLogs
    });

    // Simulate discord webhook log
    if (storeSettings.webhookUrl) {
      console.log(`[Webhook Message dispatched to URL: ${storeSettings.webhookUrl}]`);
      console.log(`ALERT: Player "${playerName}" completed checkout of $${newTx.total}!`);
    }

    res.json({ success: true, files: createdFiles });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9c. Store Settings endpoints
app.get('/api/shop/settings', (req, res) => {
  res.json(storeSettings);
});

app.post('/api/shop/settings', (req, res) => {
  storeSettings = req.body;
  saveJsonAtomic(STORE_SETTINGS_FILE, storeSettings);
  broadcast({
    type: 'shop-settings-update',
    storeSettings
  });
  res.json({ success: true });
});

// 9d. S3 Configurations endpoints
app.get('/api/cloud/s3-config', (req, res) => {
  res.json(s3Config);
});

app.post('/api/cloud/s3-config', (req, res) => {
  s3Config = req.body;
  saveJsonAtomic(S3_CONFIG_FILE, s3Config);
  res.json({ success: true });
});

// 9e. Sync file locally to save disk space
app.post('/api/cloud/sync-file', (req, res) => {
  const { filename, action } = req.body;
  if (!filename || !action) {
    return res.status(400).json({ error: 'Filename and action are required' });
  }

  const targetPath = path.join(WORKSPACE_DIR, filename);
  
  try {
    if (action === 'download') {
      const fileData = s3Files[filename];
      if (!fileData) return res.status(404).json({ error: 'File not found in S3 bucket index' });
      fs.writeFileSync(targetPath, fileData.content, 'utf8');
      res.json({ success: true, message: `Synced ${filename} locally.` });
    } else if (action === 'delete') {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      res.json({ success: true, message: `Cleared local space by deleting ${filename}.` });
    } else {
      res.status(400).json({ error: 'Invalid action' });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


// Update game servers uptime timer in background
setInterval(() => {
  let updated = false;
  for (let sId in gameServers) {
    if (gameServers[sId].status === 'running') {
      gameServers[sId].uptime += 1;
      if (Math.random() > 0.85) {
        const delta = Math.random() > 0.5 ? 1 : -1;
        gameServers[sId].players = Math.max(0, Math.min(gameServers[sId].maxPlayers, gameServers[sId].players + delta));
      }
      updated = true;
    }
  }
  if (updated) {
    broadcast({
      type: 'server-state-update',
      gameServers
    });
  }
}, 1000);

// WebSocket Broadcast helper
function broadcast(data) {
  const jsonStr = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(jsonStr);
    }
  });
}

// Room-scoped WebSocket broadcast
function broadcastToRoom(slug, data, excludeWs = null) {
  const jsonStr = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN && client._roomSlug === slug && client !== excludeWs) {
      client.send(jsonStr);
    }
  });
}

// WebSocket Event Handler
let wsIdCounter = 0;
// Temp ban: IP+UA combos that fail auth N times in a row get blocked for BAN_MS.
// Tightened to 3 fails / 30min after observing a persistent reconnect loop that
// kept entering 5min ban → recover → loop again.
const WS_AUTH_FAIL_MAX = 3;
const WS_AUTH_BAN_MS = 30 * 60 * 1000;
const _wsAuthFails = new Map(); // key: ip+ua → { count, lastFail, bannedUntil }

wss.on('connection', (ws, req) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const ua = (req.headers['user-agent'] || 'unknown').slice(0, 80);
  const banKey = ip + '|' + ua;
  const banEntry = _wsAuthFails.get(banKey);
  if (banEntry && banEntry.bannedUntil > Date.now()) {
    // Reject quietly without logging spam
    try { ws.close(4429, 'too many auth failures'); } catch {}
    return;
  }

  ws._id = `player-${++wsIdCounter}-${Date.now()}`;
  ws._roomSlug = null;
  ws._playerData = null;
  ws._authenticated = false;
  ws._userId = null;
  ws._banKey = banKey;
  console.log(`Client connected: ${ws._id} (awaiting auth) ip=${ip} ua=${ua}`);

  ws.on('close', () => {
    if (!ws._authenticated) {
      const e = _wsAuthFails.get(banKey) || { count: 0, lastFail: 0, bannedUntil: 0 };
      e.count = (Date.now() - e.lastFail > 60000) ? 1 : e.count + 1;
      e.lastFail = Date.now();
      if (e.count >= WS_AUTH_FAIL_MAX) {
        e.bannedUntil = Date.now() + WS_AUTH_BAN_MS;
        e.count = 0;
        console.warn('[WS] banning ' + banKey + ' for ' + (WS_AUTH_BAN_MS/1000) + 's after ' + WS_AUTH_FAIL_MAX + ' auth failures');
      }
      _wsAuthFails.set(banKey, e);
    } else {
      _wsAuthFails.delete(banKey);
    }
  });

  // Hard-auth: no init payload until the client sends a valid 'auth' message
  // containing a Supabase access token. Drop the connection if no auth in 5s.
  const authTimer = setTimeout(() => {
    if (!ws._authenticated) {
      try { ws.send(JSON.stringify({ type: 'auth-failed', reason: 'timeout' })); } catch {}
      try { ws.close(4401, 'auth required'); } catch {}
    }
  }, 5000);

  // Per-connection WS message rate limiter (broadcast-heavy actions like
  // whiteboard strokes and player-move fire ~12 Hz; cap generously at 1200/min
  // so abuse is bounded but normal use is unaffected).
  const wsBucket = [];
  const wsMaxPerMin = 1200;

  ws.on('message', async (messageStr) => {
    try {
      // Per-message size cap — reject anything over 256KB. Object sync /
      // whiteboard strokes / player-move are all small; scene saves go via
      // REST not WS.
      if (messageStr && messageStr.length > 256 * 1024) {
        try { ws.send(JSON.stringify({ type: 'error', code: 'message-too-large', limit: 256 * 1024 })); } catch {}
        return;
      }

      // Rate limit
      const now = Date.now();
      while (wsBucket.length && wsBucket[0] < now - 60000) wsBucket.shift();
      if (wsBucket.length >= wsMaxPerMin) return;
      wsBucket.push(now);

      const data = JSON.parse(messageStr);

      // Validate message shape: must be object with string `type` field of
      // reasonable length. Drop anything else silently to limit log spam.
      if (!data || typeof data !== 'object' || typeof data.type !== 'string' || data.type.length > 64) {
        return;
      }

      // Whitelist of accepted message types. Unknown types are dropped after
      // auth (before auth, only 'auth' is processed elsewhere).
      const ALLOWED_WS_TYPES = new Set([
        'auth', 'room-rejoin',
        'chat-message', 'update-tasks', 'server-action',
        'join-room', 'leave-room',
        'player-move', 'player-emote', 'room-chat',
        'room-object-sync', 'room-object-claim', 'room-object-release',
        'whiteboard-spawn', 'whiteboard-stroke', 'whiteboard-clear', 'whiteboard-remove',
        'room-hdri-set',
        'avatar-update',
        'voice-join', 'voice-leave',
        'voice-offer', 'voice-answer', 'voice-ice'
      ]);
      if (!ALLOWED_WS_TYPES.has(data.type)) {
        return;
      }

      // === AUTH HANDSHAKE — must arrive first ===
      if (data.type === 'auth') {
        // Idempotent: if already authed on this connection, just re-confirm init
        // without hitting Supabase again (clients sometimes resend on auth-required).
        if (ws._authenticated) {
          ws.send(JSON.stringify({
            type: 'init',
            userId: ws._userId,
            chatMessages, kanbanTasks, gameServers, salesLogs, storeSettings, s3Config
          }));
          return;
        }
        const user = await verifySupabaseToken(data.token);
        if (!user) {
          try { ws.send(JSON.stringify({ type: 'auth-failed', reason: 'invalid-token' })); } catch {}
          try { ws.close(4401, 'invalid token'); } catch {}
          clearTimeout(authTimer);
          return;
        }
        ws._authenticated = true;
        ws._userId = user.id;
        ws._userEmail = user.email;
        clearTimeout(authTimer);
        console.log('[WS] authed', ws._id, 'as', user.email || user.id);
        ws.send(JSON.stringify({
          type: 'init',
          userId: user.id,
          chatMessages,
          kanbanTasks,
          gameServers,
          salesLogs,
          storeSettings,
          s3Config
        }));
        return;
      }

      // Reject all other messages until authenticated
      if (!ws._authenticated) {
        try { ws.send(JSON.stringify({ type: 'auth-required' })); } catch {}
        return;
      }

      // === ROOM REJOIN — client resync after WS reconnect ===
      // Client posts the slug it thinks it's in; server replies with a
      // snapshot so the client can re-render state without a full page reload.
      if (data.type === 'room-rejoin' && data.slug) {
        const slug = data.slug;
        const room = rooms[slug];
        if (!room) {
          ws.send(JSON.stringify({ type: 'room-rejoin-failed', slug, reason: 'not-found' }));
          return;
        }
        ws._roomSlug = slug;
        ws._playerData = ws._playerData || { id: ws._id };
        // Make sure roster includes us
        roomPlayers[slug] = roomPlayers[slug] || [];
        if (!roomPlayers[slug].find(p => p.id === ws._id)) {
          roomPlayers[slug].push({ id: ws._id, name: data.name || 'Explorer', avatar: data.avatar || null });
        }
        const peers = (roomPlayers[slug] || []).filter(p => p.id !== ws._id);
        ws.send(JSON.stringify({
          type: 'room-rejoined',
          slug,
          room,
          players: peers,
          yourId: ws._id
        }));
        // Notify others we're back
        broadcastToRoom(slug, { type: 'player-rejoin', playerId: ws._id }, ws);
        return;
      }

      // === DASHBOARD MESSAGES (existing) ===
      if (data.type === 'chat-message') {
        const newMsg = {
          sender: data.sender,
          text: data.text,
          timestamp: new Date().toISOString()
        };
        chatMessages.push(newMsg);
        if (chatMessages.length > 50) chatMessages.shift();
        saveJsonAtomic(CHAT_FILE, chatMessages);
        broadcast({ type: 'chat-message', message: newMsg });
      }

      if (data.type === 'update-tasks') {
        if (Array.isArray(data.tasks)) {
          kanbanTasks = data.tasks;
          saveJsonAtomic(KANBAN_FILE, kanbanTasks);
          broadcast({ type: 'update-tasks', tasks: kanbanTasks });
        }
      }

      if (data.type === 'server-action') {
        const { serverId, action } = data;
        const server = gameServers[serverId];
        if (server) {
          if (action === 'start') {
            server.status = 'running';
            server.uptime = 1;
            server.players = Math.floor(Math.random() * 5) + 1;
          } else if (action === 'stop') {
            server.status = 'stopped';
            server.uptime = 0;
            server.players = 0;
          }
          saveJsonAtomic(GAME_SERVERS_FILE, gameServers);
          broadcast({ type: 'server-state-update', gameServers });
        }
      }

      // === ROOM MULTIPLAYER MESSAGES (new) ===

      // Join a room
      if (data.type === 'join-room') {
        const { slug, playerName, avatarConfig, password } = data;
        const room = rooms[slug];
        if (!room) {
          ws.send(JSON.stringify({ type: 'room-error', message: 'Room not found' }));
          return;
        }

        // Check password
        if (room.password && room.password !== password) {
          ws.send(JSON.stringify({ type: 'room-error', message: 'Invalid room password' }));
          return;
        }

        // Check capacity
        if ((roomPlayers[slug] || []).length >= room.maxPlayers) {
          ws.send(JSON.stringify({ type: 'room-error', message: 'Room is full' }));
          return;
        }

        // Leave previous room if any
        if (ws._roomSlug && roomPlayers[ws._roomSlug]) {
          roomPlayers[ws._roomSlug] = roomPlayers[ws._roomSlug].filter(p => p.id !== ws._id);
          broadcastToRoom(ws._roomSlug, { type: 'player-leave', playerId: ws._id });
        }

        // Set room association
        ws._roomSlug = slug;
        ws._playerData = {
          id: ws._id,
          name: playerName || 'Guest',
          avatar: avatarConfig || {},
          position: { x: 0, y: 1, z: 5 },
          rotation: { x: 0, y: 0, z: 0 },
          animState: 'idle'
        };

        if (!roomPlayers[slug]) roomPlayers[slug] = [];
        roomPlayers[slug].push(ws._playerData);

        // Load room scene
        const scenePath = path.join(ROOMS_DIR, slug, 'scene.json');
        let scene = { entities: [], environment: room.environment };
        if (fs.existsSync(scenePath)) {
          try { scene = JSON.parse(fs.readFileSync(scenePath, 'utf8')); } catch(e) {}
        }

        // Send room state to joining player
        ws.send(JSON.stringify({
          type: 'room-joined',
          room: { ...room, password: undefined },
          scene,
          players: roomPlayers[slug].filter(p => p.id !== ws._id),
          yourId: ws._id
        }));

        // Notify all other players in the room
        broadcastToRoom(slug, {
          type: 'player-join',
          player: ws._playerData
        }, ws);
      }

      // Leave a room
      if (data.type === 'leave-room') {
        if (ws._roomSlug && roomPlayers[ws._roomSlug]) {
          roomPlayers[ws._roomSlug] = roomPlayers[ws._roomSlug].filter(p => p.id !== ws._id);
          broadcastToRoom(ws._roomSlug, { type: 'player-leave', playerId: ws._id });
          ws._roomSlug = null;
          ws._playerData = null;
        }
      }

      // Player movement update (high frequency, ~30fps)
      if (data.type === 'player-move') {
        if (ws._roomSlug && ws._playerData) {
          ws._playerData.position = data.position;
          ws._playerData.rotation = data.rotation;
          ws._playerData.animState = data.animState || 'idle';
          broadcastToRoom(ws._roomSlug, {
            type: 'player-move',
            playerId: ws._id,
            position: data.position,
            rotation: data.rotation,
            animState: data.animState || 'idle'
          }, ws);
        }
      }

      // Room text chat
      if (data.type === 'room-chat') {
        if (ws._roomSlug && ws._playerData) {
          broadcastToRoom(ws._roomSlug, {
            type: 'room-chat',
            playerId: ws._id,
            playerName: ws._playerData.name,
            text: data.text,
            timestamp: new Date().toISOString()
          });
        }
      }

      // Player emote
      if (data.type === 'player-emote') {
        if (ws._roomSlug) {
          broadcastToRoom(ws._roomSlug, {
            type: 'player-emote',
            playerId: ws._id,
            emoteId: data.emoteId
          }, ws);
        }
      }

      // Object sync (spawn, move, delete in room) — Lamport timestamp ordering
      // prevents stale moves from overwriting newer state during concurrent edits.
      if (data.type === 'room-object-sync') {
        if (!ws._roomSlug) return;
        const od = data.objectData || {};
        const uuid = od.uuid;
        const seq = (typeof data.seq === 'number') ? data.seq : Date.now();
        if (data.action === 'move' && uuid) {
          roomObjSeq[ws._roomSlug] = roomObjSeq[ws._roomSlug] || Object.create(null);
          const lastSeq = roomObjSeq[ws._roomSlug][uuid] || 0;
          if (seq <= lastSeq) return; // stale, drop
          roomObjSeq[ws._roomSlug][uuid] = seq;
        }
        if (data.action === 'delete' && uuid && roomObjSeq[ws._roomSlug]) {
          delete roomObjSeq[ws._roomSlug][uuid];
        }
        broadcastToRoom(ws._roomSlug, {
          type: 'room-object-sync',
          action: data.action,
          objectData: od,
          seq,
          playerId: ws._id
        }, ws);
      }

      // Edit-claim signalling (who is currently grabbing an object). Used by
      // clients to show colored outlines + name labels so collaborators see
      // who's manipulating what in real time.
      if (data.type === 'room-object-claim' && ws._roomSlug && data.uuid) {
        broadcastToRoom(ws._roomSlug, {
          type: 'room-object-claim',
          uuid: String(data.uuid),
          playerId: ws._id,
          color: typeof data.color === 'string' ? data.color.slice(0, 24) : '#fbbf24',
          name: typeof data.name === 'string' ? data.name.slice(0, 40) : 'Editor'
        }, ws);
      }
      if (data.type === 'room-object-release' && ws._roomSlug && data.uuid) {
        broadcastToRoom(ws._roomSlug, {
          type: 'room-object-release',
          uuid: String(data.uuid),
          playerId: ws._id
        }, ws);
      }

      // Whiteboard sync (spawn / stroke / clear / remove) — server-side
      // arbitration: only ONE active whiteboard per room. First spawner becomes
      // the owner; subsequent spawn requests get a hint to load existing state
      // instead of stomping it. Strokes from non-owners still get forwarded so
      // collaborative drawing works.
      if (data.type === 'whiteboard-spawn' && ws._roomSlug) {
        const slug = ws._roomSlug;
        if (roomWhiteboardOwner[slug]) {
          // Already owned — tell requester to use existing board
          try {
            ws.send(JSON.stringify({
              type: 'whiteboard-already-active',
              position: roomWhiteboardOwner[slug].position,
              quaternion: roomWhiteboardOwner[slug].quaternion,
              ownerId: roomWhiteboardOwner[slug].playerId
            }));
          } catch {}
          return;
        }
        roomWhiteboardOwner[slug] = {
          playerId: ws._id,
          position: data.position,
          quaternion: data.quaternion
        };
        broadcastToRoom(slug, {
          type: 'whiteboard-spawn',
          position: data.position,
          quaternion: data.quaternion,
          playerId: ws._id
        }, ws);
      }
      if (data.type === 'whiteboard-stroke' && ws._roomSlug) {
        if (!roomWhiteboardOwner[ws._roomSlug]) return; // no active board → drop
        // Validate numeric coords + clamp width
        const x0 = +data.x0, y0 = +data.y0, x1 = +data.x1, y1 = +data.y1;
        if (![x0, y0, x1, y1].every(Number.isFinite)) return;
        const width = Math.max(1, Math.min(30, +data.width || 4));
        const color = (typeof data.color === 'string') ? data.color.slice(0, 24) : '#ffffff';
        broadcastToRoom(ws._roomSlug, {
          type: 'whiteboard-stroke',
          x0, y0, x1, y1, color, width,
          playerId: ws._id
        }, ws);
      }
      if (data.type === 'whiteboard-clear' && ws._roomSlug) {
        if (!roomWhiteboardOwner[ws._roomSlug]) return;
        broadcastToRoom(ws._roomSlug, { type: 'whiteboard-clear', playerId: ws._id }, ws);
      }
      if (data.type === 'whiteboard-remove' && ws._roomSlug) {
        delete roomWhiteboardOwner[ws._roomSlug];
        broadcastToRoom(ws._roomSlug, { type: 'whiteboard-remove', playerId: ws._id }, ws);
      }

      // Room HDRI / environment map sync (forwarded; persistence handled via REST POST)
      if (data.type === 'room-hdri-set' && ws._roomSlug) {
        const v = validateHdriUrl(data.url || null);
        if (v.error) {
          try { ws.send(JSON.stringify({ type: 'room-error', message: 'HDRI rejected: ' + v.error })); } catch {}
          return;
        }
        broadcastToRoom(ws._roomSlug, {
          type: 'room-hdri-set',
          url: v.url,
          intensity: (typeof data.intensity === 'number') ? Math.max(0.05, Math.min(4, data.intensity)) : 1.0,
          playerId: ws._id
        }, ws);
      }


      // Live avatar update — forwarded so peers re-render the player's model.
      if (data.type === 'avatar-update') {
        if (!ws._roomSlug) return;
        ws._playerData = ws._playerData || {};
        ws._playerData.avatar = data.avatar;
        // Update roster too so subsequent join events carry the latest avatar
        const roster = roomPlayers[ws._roomSlug];
        if (roster) {
          const me = roster.find(p => p.id === ws._id);
          if (me) me.avatar = data.avatar;
        }
        broadcastToRoom(ws._roomSlug, { type: 'remote-avatar-changed', playerId: ws._id, avatar: data.avatar }, ws);
      }

      // ──────────────────────────────────────────────────────────────────
      // WebRTC voice-chat signaling (peer-to-peer mesh per room)
      // ──────────────────────────────────────────────────────────────────
      if (data.type === 'voice-join') {
        if (!ws._roomSlug) return;
        ws._voiceActive = true;
        // Send the list of existing voice peers in this room (so the new joiner
        // initiates offers to each)
        const existingPeers = [];
        (roomPlayers[ws._roomSlug] || []).forEach(p => {
          if (p.id !== ws._id) {
            const peerWs = [...wss.clients].find(c => c._id === p.id);
            if (peerWs && peerWs._voiceActive) existingPeers.push(p.id);
          }
        });
        ws.send(JSON.stringify({ type: 'voice-peers', peers: existingPeers }));
        // Announce to others in the room that a new voice peer joined
        broadcastToRoom(ws._roomSlug, { type: 'voice-peer-joined', uid: ws._id }, ws);
      }

      if (data.type === 'voice-leave') {
        if (!ws._roomSlug) return;
        ws._voiceActive = false;
        broadcastToRoom(ws._roomSlug, { type: 'voice-peer-left', uid: ws._id }, ws);
      }

      // Signaling proxy: forward offer/answer/ice to the target peer only
      if (data.type === 'voice-offer' || data.type === 'voice-answer' || data.type === 'voice-ice') {
        if (!ws._roomSlug || !data.to) return;
        const targetWs = [...wss.clients].find(c => c._id === data.to && c._roomSlug === ws._roomSlug);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          targetWs.send(JSON.stringify({
            type: data.type,
            from: ws._id,
            sdp: data.sdp,
            candidate: data.candidate,
          }));
        }
      }


    } catch (e) {
      console.error('Failed to parse WebSocket message:', e);
    }
  });

  ws.on('close', () => {
    console.log(`Client disconnected: ${ws._id}`);
    // Clean up room presence
    if (ws._roomSlug && roomPlayers[ws._roomSlug]) {
      // Notify voice peers that this client is gone (if it was active in voice)
      if (ws._voiceActive) {
        broadcastToRoom(ws._roomSlug, { type: 'voice-peer-left', uid: ws._id }, ws);
      }
      roomPlayers[ws._roomSlug] = roomPlayers[ws._roomSlug].filter(p => p.id !== ws._id);
      broadcastToRoom(ws._roomSlug, { type: 'player-leave', playerId: ws._id });
    }
  });
});

// Start listening
server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`World-Tree OS Game Portal runs on http://localhost:${PORT}`);
  console.log(`Press Ctrl+C to stop.`);
  console.log(`====================================================`);
});
