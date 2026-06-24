module.exports = {
  apps: [{
    name: "web",
    script: "/root/.bun/bin/bun",
    args: "run dev",
    cwd: "/root/dashboard_v3/web",
    autorestart: true,
    max_restarts: 10,
    restart_delay: 3000,
    max_memory_restart: "1G",
  }]
};
