#!/usr/bin/env node
/* vps-map-gen.mjs — measure this box and bake public/vps-map/data.json for the
 * clickable content-structure diagram.
 *
 * WHY A GENERATOR AND NOT A LIVE ENDPOINT: the diagram drills into directory
 * contents. A live "list me any path" API on a public page is an obvious
 * information-disclosure hole. Instead we measure ONCE here, apply the DENY
 * rules below, and ship a static JSON. Nothing on the request path can walk the
 * filesystem, and what ships is auditable by reading the committed file.
 *
 * Re-measure after any deploy:   node tools/vps-map-gen.mjs
 *
 * DENY is deliberately paranoid — secrets never enter the artifact at all
 * (not redacted client-side, simply never read). Verify with:
 *   grep -iE 'env|secret|credential|\.pem|\.key' public/vps-map/data.json
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/root/dashboard_v3';
const OUT = path.join(ROOT, 'public/vps-map/data.json');

// ── never traverse, never name ──────────────────────────────────────────────
const DENY_NAME = [
  /^\.env/i, /^\.git$/, /^node_modules$/, /^\.ssh$/, /^\.cache$/,
  /^\.credentials/i, /\.pem$/i, /\.key$/i, /\.crt$/i, /^id_rsa/i,
  /secret/i, /credential/i, /password/i, /\.bak-/i, /^\.claude/,
  /token/i,   // a token FILENAME still advertises where a token lives (.bleevr-token)
];
// dirs we describe but never enumerate (state that may carry key material)
const OPAQUE = new Set([`${ROOT}/data`, `${ROOT}/web`, '/root/.claude-devterm2']);
const denied = (name) => DENY_NAME.some((re) => re.test(name));

const sh = (cmd) => { try { return execSync(cmd, { encoding: 'utf8', timeout: 30000 }); } catch { return ''; } };
const human = (b) => b > 1073741824 ? (b / 1073741824).toFixed(1) + 'G'
  : b > 1048576 ? Math.round(b / 1048576) + 'M'
  : b > 1024 ? Math.round(b / 1024) + 'K' : b + 'B';

function duBytes(p) {
  const out = sh(`du -sb --exclude=node_modules --exclude=.git ${JSON.stringify(p)} 2>/dev/null`);
  return parseInt((out.split(/\s+/)[0] || '0'), 10) || 0;
}

/* Walk a directory into a tree, depth-limited and entry-capped so one huge dir
 * can't bloat the artifact. Returns null for denied/unreadable paths. */
function walk(abs, depth = 0, maxDepth = 2, cap = 40) {
  const name = path.basename(abs);
  if (denied(name)) return null;
  let st;
  try { st = fs.statSync(abs); } catch { return null; }

  if (!st.isDirectory()) return { n: name, kind: 'file', size: st.size, sz: human(st.size) };

  const node = { n: name, kind: 'dir', sz: human(duBytes(abs)) };
  if (OPAQUE.has(abs)) {
    let count = 0;
    try { count = fs.readdirSync(abs).filter((f) => !denied(f)).length; } catch {}
    node.opaque = true;
    node.note = `${count} entries — contents withheld (may carry key material)`;
    return node;
  }
  if (depth >= maxDepth) {
    let count = 0;
    try { count = fs.readdirSync(abs).filter((f) => !denied(f)).length; } catch {}
    node.truncated = count;
    return node;
  }

  let entries = [];
  try { entries = fs.readdirSync(abs, { withFileTypes: true }); } catch { return node; }
  entries = entries.filter((e) => !denied(e.name));
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const files = entries.filter((e) => e.isFile()).map((e) => e.name).sort();
  const total = dirs.length + files.length;

  const kids = [];
  for (const d of dirs.slice(0, cap)) {
    const c = walk(path.join(abs, d), depth + 1, maxDepth, cap);
    if (c) kids.push(c);
  }
  for (const f of files.slice(0, Math.max(0, cap - kids.length))) {
    const c = walk(path.join(abs, f), depth + 1, maxDepth, cap);
    if (c) kids.push(c);
  }
  node.kids = kids;
  if (total > kids.length) node.more = total - kids.length;
  return node;
}

// ── pm2 ─────────────────────────────────────────────────────────────────────
let pm2 = [];
try {
  pm2 = JSON.parse(sh('pm2 jlist 2>/dev/null') || '[]').map((p) => {
    const e = p.pm2_env || {};
    return {
      name: p.name,
      pid: p.pid,
      mem: Math.round(((p.monit || {}).memory || 0) / 1048576),
      cpu: (p.monit || {}).cpu ?? 0,
      restarts: e.restart_time ?? 0,
      uptimeH: e.pm_uptime ? +((Date.now() - e.pm_uptime) / 3.6e6).toFixed(1) : null,
      status: e.status,
      cwd: e.pm_cwd || '',
      script: (e.pm_exec_path || '').replace(/^\/root\//, ''),
      args: (e.args || []).join(' '),
    };
  });
} catch {}

// ── listening sockets → pid → app ───────────────────────────────────────────
const ports = [];
for (const line of sh('ss -ltnpH 2>/dev/null').trim().split('\n')) {
  if (!line.trim()) continue;
  const local = (line.trim().split(/\s+/)[3] || '');
  const m = local.match(/^(.*):(\d+)$/);
  if (!m) continue;
  const pid = (line.match(/pid=(\d+)/) || [])[1];
  const proc = (line.match(/"([^"]+)"/) || [])[1] || '';
  const owner = pm2.find((a) => String(a.pid) === String(pid));
  // Loopback is the WHOLE 127.0.0.0/8 range plus ::1 — not just 127.0.0.1. systemd-resolve
  // binds 127.0.0.53/.54, and calling those "internet-reachable" would cry wolf in the
  // exposure finding below.
  const bind = m[1];
  const loopback = /^127\./.test(bind) || bind === '::1' || bind === '[::1]';
  ports.push({
    bind, port: +m[2], pid: pid ? +pid : null, proc,
    app: owner ? owner.name : null,
    public: !loopback && (bind === '0.0.0.0' || bind === '[::]' || /^\d+\.\d+\.\d+\.\d+$/.test(bind)),
  });
}
ports.sort((a, b) => a.port - b.port);

// ── docker ──────────────────────────────────────────────────────────────────
const docker = sh(`docker ps --format '{{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}' 2>/dev/null`)
  .trim().split('\n').filter(Boolean)
  .map((l) => { const [name, image, portstr, status] = l.split('\t'); return { name, image, ports: portstr || '(none published)', status }; });

// ── nginx routes ────────────────────────────────────────────────────────────
const NGINX_CONF = '/etc/nginx/sites-enabled/xibudojo.com';
const routes = [];
try {
  const conf = fs.readFileSync(NGINX_CONF, 'utf8').split('\n');
  let cur = null;
  for (const raw of conf) {
    const line = raw.trim();
    const loc = line.match(/^location\s+(.+?)\s*\{/);
    if (loc) { cur = { path: loc[1], target: null }; }
    if (cur && !cur.target) {
      const pp = line.match(/proxy_pass\s+([^;]+);/);
      const al = line.match(/alias\s+([^;]+);/);
      const rt = line.match(/return\s+(\d{3})\s*([^;]*);/);
      const rw = line.match(/rewrite\s+\S+\s+(\S+)/);
      if (pp) cur.target = pp[1];
      else if (al) cur.target = 'alias ' + al[1];
      else if (rt) cur.target = rt[1] + ' → ' + (rt[2] || '').trim();
      else if (rw) cur.target = 'rewrite → ' + rw[1];
      if (cur.target) { routes.push(cur); cur = null; }
    }
    if (line === '}') cur = null;
  }
} catch {}

// ── probe every distinct public path over HTTPS ──────────────────────────────
const probePaths = [...new Set(routes.map((r) => r.path)
  .filter((p) => /^\/[^~]/.test(p))
  .map((p) => p.replace(/^=\s*/, '').trim())
  .filter((p) => p.startsWith('/') && !p.includes('*')))];
const probes = {};
for (const p of probePaths) {
  const code = sh(`curl -s -o /dev/null -w '%{http_code}' --max-time 6 https://dreamballz.com${p} 2>/dev/null`).trim();
  if (code) probes[p] = +code;
}

// ── content roots: walk the ones that matter ────────────────────────────────
const ROOTS = [
  [`${ROOT}/public`,          'Client code + vendored three.js + all served assets. ~100 JS feature modules.'],
  [`${ROOT}/server`,          'Express services — the /api surface, WS handler, and every mounted module.'],
  [`${ROOT}/game-workspace`,  'Mutable heart: room data, uploads, council/agent state, percy patrols.'],
  [`${ROOT}/rnd`,             'The research scrolls — specs, grimoires and plans that drive the build.'],
  [`${ROOT}/tools`,           'Operational scripts: checks, generators, patrols, this map generator.'],
  [`${ROOT}/data`,            'JSON state: wishlist, identikeys, passports, personas. Production data lives here, not Postgres.'],
  [`${ROOT}/web`,             'The "next" stack (SvelteKit + Elysia). Human-owned — agents must not touch it.'],
  ['/var/www/scenes',         'Published GLB scenes + thumbnails + manifest. Served at /scenes/, watched by scene-watcher.'],
  ['/var/www/supersplat',     'Static Gaussian-splat editor build.'],
  ['/var/www/instalme',       'Static install / onboarding surface.'],
  ['/root/blenderz',          'Blender bridge app (pm2 blenderz).'],
  ['/root/Dreamball',         'DreamBall envelope store + jelly.wasm (pm2 jelly-server).'],
  ['/root/metacoding-viz',    'Code-graph viewer served at /codegraph/.'],
  ['/root/atlas',             'Self-documentation of this box — the docs this page cross-checks against.'],
];
const stores = [];
for (const [p, what] of ROOTS) {
  if (!fs.existsSync(p)) continue;
  const tree = walk(p, 0, 2, 40);
  stores.push({ path: p, bytes: duBytes(p), sz: human(duBytes(p)), what, tree });
}
stores.sort((a, b) => b.bytes - a.bytes);

// ── host ────────────────────────────────────────────────────────────────────
const dfLine = (sh('df -B1 / | tail -1') || '').split(/\s+/);
const host = {
  name: sh('hostname').trim(),
  os: (sh('. /etc/os-release 2>/dev/null && echo $PRETTY_NAME') || '').trim(),
  ip: (sh("hostname -I 2>/dev/null") || '').trim().split(/\s+/)[0] || '',
  kernel: sh('uname -r').trim(),
  uptime: sh('uptime -p').trim(),
  disk: { total: human(+dfLine[1] || 0), used: human(+dfLine[2] || 0), pct: (dfLine[4] || '').trim() },
  measuredAt: new Date().toISOString(),
};

const payload = { host, pm2, ports, docker, routes, probes, stores };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload, null, 1));

console.log(`vps-map: wrote ${OUT}`);
console.log(`  host ${host.name} · ${host.os} · disk ${host.disk.used}/${host.disk.total} (${host.disk.pct})`);
console.log(`  ${pm2.length} pm2 apps · ${ports.length} listening sockets · ${docker.length} containers`);
console.log(`  ${routes.length} nginx routes · ${Object.keys(probes).length} probed · ${stores.length} content roots walked`);
console.log(`  ${(fs.statSync(OUT).size / 1024).toFixed(0)}KB artifact`);
