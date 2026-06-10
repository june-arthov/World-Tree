const path = require('path');
const fs   = require('fs');

// ── .env loader ────────────────────────────────────────────────────────────
try {
  const envFile = path.join(__dirname, '..', '.env');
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
    console.log('[config] .env loaded');
  }
} catch (e) { console.warn('[config] .env load failed:', e.message); }

// ── Constants ──────────────────────────────────────────────────────────────
exports.PORT          = process.env.PORT || 3000;

// Dir paths  (relative to repo root)
exports.WORKSPACE_DIR = path.join(__dirname, '..', 'game-workspace');
exports.SCENE_DIR     = path.join(exports.WORKSPACE_DIR, 'scenes');
exports.MODELS_DIR    = path.join(exports.WORKSPACE_DIR, 'models');
exports.ROOMS_DIR     = path.join(exports.WORKSPACE_DIR, 'rooms');
exports.ASSETS_DIR    = path.join(exports.WORKSPACE_DIR, 'assets');
exports.AVATARS_DIR   = path.join(exports.WORKSPACE_DIR, 'avatars');
exports.DATA_DIR      = path.join(__dirname, '..', 'data');

// Data files
exports.GAME_SERVERS_FILE   = path.join(exports.DATA_DIR, 'gameServers.json');
exports.STORE_SETTINGS_FILE = path.join(exports.DATA_DIR, 'storeSettings.json');
exports.SALES_LOGS_FILE     = path.join(exports.DATA_DIR, 'salesLogs.json');
exports.S3_CONFIG_FILE      = path.join(exports.DATA_DIR, 's3Config.json');
exports.KANBAN_FILE         = path.join(exports.DATA_DIR, 'kanban.json');
exports.CHAT_FILE           = path.join(exports.DATA_DIR, 'chat.json');

// TURN
exports.TURN_SECRET  = process.env.TURN_SECRET || '';
exports.TURN_HOST    = process.env.TURN_HOST   || 'xibudojo.com';
exports.TURN_TTL_SEC = 3600;

// Supabase
exports.SUPABASE_URL           = process.env.SUPABASE_URL      || 'https://ldefbwepuneaapazeqxp.supabase.co';
exports.SUPABASE_ANON_KEY      = process.env.SUPABASE_ANON_KEY || '';
exports.SUPABASE_JWT_SECRET    = process.env.SUPABASE_JWT_SECRET || '';
exports.AUTH_CACHE_TTL_MS      = 5 * 60 * 1000;

// HDRI
exports.HDRI_ALLOWED_HOSTS = new Set(['dl.polyhaven.org', 'polyhaven.com', 'cdn.jsdelivr.net']);

// Ensure dirs exist
const dirs = [exports.WORKSPACE_DIR, exports.SCENE_DIR, exports.MODELS_DIR,
              exports.ROOMS_DIR, exports.ASSETS_DIR, exports.AVATARS_DIR, exports.DATA_DIR];
dirs.forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

// ── JSON Helpers ───────────────────────────────────────────────────────────
exports.loadJsonOrSeed = function(filePath, seed) {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { console.error('Failed to load', filePath, '— using seed:', e.message); }
  try { fs.writeFileSync(filePath, JSON.stringify(seed, null, 2)); } catch {}
  return JSON.parse(JSON.stringify(seed));
};

exports.saveJsonAtomic = function(filePath, value) {
  try {
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
    fs.renameSync(tmp, filePath);
  } catch (e) { console.error('Failed to save', filePath, e.message); }
};

exports.loadObjOrSeed = function(filePath, seed) {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) { console.error('Failed to load', filePath, '— using seed:', e.message); }
  try { fs.writeFileSync(filePath, JSON.stringify(seed, null, 2)); } catch {}
  return JSON.parse(JSON.stringify(seed));
};

// ── Team Members ────────────────────────────────────────────────────────────
exports.TEAM_MEMBERS = {
  admin: { name: 'System Administrator & Lead Dev', role: 'System Administrator & Lead Dev', avatar: '👑', color: '#ff4b4b' },
  dev1: { name: 'Gameplay Programmer', role: 'Gameplay Programmer', avatar: '💻', color: '#00f2fe' },
  dev2: { name: 'Database & Core Backend Engineer', role: 'Database & Core Backend Engineer', avatar: '🌐', color: '#b92bff' },
  designer: { name: 'Asset Modder & Level Artist', role: 'Asset Modder & Level Artist', avatar: '🎨', color: '#39ff14' }
};

// ── Persistence Seeds ───────────────────────────────────────────────────────
exports.GAME_SERVERS_SEED = {
  minecraft: { name: 'Minecraft Server', port: 25565, status: 'stopped', uptime: 0, players: 0, maxPlayers: 20 },
  samp:      { name: 'GTA SA-MP Server', port: 7777,  status: 'stopped', uptime: 0, players: 0, maxPlayers: 32 },
  cs2:       { name: 'Counter-Strike 2 Dev', port: 27015, status: 'stopped', uptime: 0, players: 0, maxPlayers: 16 }
};

exports.STORE_SETTINGS_SEED = {
  online: true,
  webhookUrl: "https://discord.com/api/webhooks/PLACEHOLDER/webhook",
  packages: {
    'item-vip':   { name: "Player VIP Status", price: 4.99 },
    'item-coins': { name: "1000 Server Coins", price: 8.50 },
    'item-physics': { name: "Realistic Physics Plugin", price: 12.00 },
    'item-sql':   { name: "PostgreSQL Connector", price: 6.50 }
  }
};

exports.SALES_LOGS_SEED = [];

exports.S3_CONFIG_SEED = {
  endpoint: "s3.ap-southeast-1.amazonaws.com",
  bucketName: "worldtree-external-assets-bucket",
  accessKey: "",
  secretKey: "",
  syncInterval: "manual"
};

exports.KANBAN_SEED = [
  { id: 'task-1', title: 'Initialize Spawn Script', desc: 'Configure coordinates in init_game.lua.', status: 'todo', assignee: 'dev1' }
];

exports.CHAT_SEED = [
  { sender: 'admin', text: 'Welcome to the VPS Portal.', timestamp: new Date().toISOString() }
];
