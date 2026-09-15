// ─── .env loader (added 2026-07-30) ─────────────────────────────────────────
// TURN_SECRET used to come from `process.env` alone, i.e. from whichever shell
// happened to launch pm2. After the 2026-07-29 reboot pm2 resurrected without it,
// TURN_SECRET silently became '' and turnIceServers() degraded to STUN-only for
// the whole platform - so every cross-NAT call (all mobile) had no relay.
// dotenv is NOT installed here, so this parses .env directly. Values win from the
// real environment first, then .env, so an explicit export still overrides.
const __fsEnv = require('fs');
const __pathEnv = require('path');
function __readDotEnv(p) {
  const out = {};
  try {
    __fsEnv.readFileSync(p, 'utf8').split('\n').forEach(function (line) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (m && !/^\s*#/.test(line)) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    });
  } catch (e) { /* no .env is survivable - callers fall back to '' */ }
  return out;
}
const __ENV = __readDotEnv(__pathEnv.join(__dirname, '.env'));

module.exports = {
  apps: [
    {
      name: 'dashboard',
      script: 'server.js',
      cwd: '/root/dashboard_v3',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      nice: -5,               // out-prioritize the headless-capture agents (cornerstones 🔴 root cause)
      watch: false,
      max_memory_restart: '2G',
      restart_delay: 5000,
      exp_backoff_restart_delay: 200,
      max_restarts: 30,
      kill_timeout: 5000,
      listen_timeout: 8000,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        SUPABASE_URL: 'https://ldefbwepuneaapazeqxp.supabase.co',
        SUPABASE_ANON_KEY: 'sb_publishable_Cpu4LGdmAZcA6HR9ysDPpw_MzuH4brB',
        TURN_HOST: 'xibudojo.com',
        TURN_SECRET: process.env.TURN_SECRET || __ENV.TURN_SECRET || ''
      },
      out_file: '/root/.pm2/logs/dashboard-out.log',
      error_file: '/root/.pm2/logs/dashboard-error.log',
      merge_logs: true,
      time: true
    },
    {
      // SvelteKit "World-Tree OS next" app, adapter-node prod build.
      // Was `bun run dev` (vite dev server, ~220MB, wrong runtime) until 2026-07-23.
      // Rebuilt on every web/** commit by web/rebuild-web.sh (see its header for the
      // dev-server fallback invocation if this ever needs to be reverted).
      name: 'web',
      script: '/root/.bun/bin/bun',
      args: 'build/index.js',
      cwd: '/root/dashboard_v3/web',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      restart_delay: 5000,
      exp_backoff_restart_delay: 200,
      max_restarts: 30,
      kill_timeout: 5000,
      listen_timeout: 8000,
      env: {
        NODE_ENV: 'production',
        PORT: 5180,
        HOST: '127.0.0.1',
        ORIGIN: 'https://dreamballz.com'
        // DATABASE_URL intentionally NOT here — Bun auto-loads web/.env from cwd.
      },
      out_file: '/root/.pm2/logs/web-out.log',
      error_file: '/root/.pm2/logs/web-error.log',
      merge_logs: true,
      time: true
    }
  ]
};
