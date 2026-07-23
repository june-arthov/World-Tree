module.exports = {
  apps: [
    {
      name: 'dashboard',
      script: 'server.js',
      cwd: '/root/dashboard_v3',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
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
        TURN_SECRET: process.env.TURN_SECRET || ''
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
