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
      max_memory_restart: '500M',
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
    }
  ]
};
