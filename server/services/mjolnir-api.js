// ═══════════════════════════════════════════════════════════════════════════
// mjolnir-api.js — HTTP API that proxies `mj` CLI commands for the devterm4 HUD
//
// Endpoints (all auth-bypassed via /api/mjolnir in index.js):
//   GET  /api/mjolnir/vms        — list running VMs (mj list --json)
//   POST /api/mjolnir/spawn      — spawn a new VM (mj spawn --json --memory N)
//   POST /api/mjolnir/connect    — get web URL for a VM (mj url <ID>)
//   POST /api/mjolnir/exec       — execute a command (mj exec <ID> <CMD>)
//   POST /api/mjolnir/reboot     — reboot a VM (mj reboot <ID>)
//   POST /api/mjolnir/kill       — kill a VM (mj kill <ID>)
//   POST /api/mjolnir/deploy     — deploy an app (mj deploy <PATH> --name <N>)
//   GET  /api/mjolnir/doctor     — health check (mj doctor)
//
// All commands shell out to /usr/local/bin/mj with a 15s timeout.
// ═══════════════════════════════════════════════════════════════════════════

const { execSync, exec } = require('child_process');
const https = require('https');
const MJ = '/usr/local/bin/mj';

function runMjSync(args, timeoutMs) {
  try {
    var out = execSync(MJ + ' ' + args, {
      encoding: 'utf-8', timeout: timeoutMs || 15000,
      env: Object.assign({}, process.env, { HOME: '/root' })
    });
    return { ok: true, output: out };
  } catch (e) {
    return { ok: false, error: e.message, stdout: e.stdout || '', stderr: e.stderr || '' };
  }
}

function runMjAsync(args, callback, timeoutMs) {
  exec(MJ + ' ' + args, {
    encoding: 'utf-8', timeout: timeoutMs || 30000,
    env: Object.assign({}, process.env, { HOME: '/root' })
  }, function (err, stdout, stderr) {
    if (err) callback({ ok: false, error: err.message, stdout: stdout, stderr: stderr });
    else callback({ ok: true, output: stdout, stderr: stderr });
  });
}

// Try to parse mj --json output; fall back to raw text
function tryJson(str) {
  try { return JSON.parse(str); } catch (e) { return null; }
}

// deployed apps (the "souls") — mj domain ls --json, cached 60s, keyed by service_vm_id.
// Each entry carries {name, url} so the tensor can both label a soul AND probe its /health.
let _deployedCache = { at: 0, map: {} };
function getDeployedApps() {
  const now = Date.now();
  if (now - _deployedCache.at < 60000) return _deployedCache.map;
  const map = {};
  try {
    const r = runMjSync('domain ls --json', 8000);
    if (r.ok) {
      const j = tryJson(r.output);
      const apps = (j && j.apps) || [];
      apps.forEach(function (a) { if (a.service_vm_id && a.app_name) map[a.service_vm_id] = { name: a.app_name, url: a.url || '' }; });
    }
  } catch (e) { /* non-fatal — bare if we can't read the domain list */ }
  _deployedCache = { at: now, map: map };
  return map;
}

// soul health — probe each deployed soul's /health (server-side, no CORS/re-deploy needed).
// Cached 60s; parallel probes with a short timeout so the tensor poll stays fast. Returns
// { vm_id: true | false } (true = the soul answered ok; false = silent/crashed).
let _healthCache = { at: 0, map: {} };
function getSoulHealth() {
  const now = Date.now();
  if (now - _healthCache.at < 60000) return Promise.resolve(_healthCache.map);
  const deployed = getDeployedApps();
  const ids = Object.keys(deployed).filter(function (id) { return deployed[id].url; });
  const map = {};
  return new Promise(function (resolve) {
    if (!ids.length) { _healthCache = { at: now, map: map }; resolve(map); return; }
    let pending = ids.length;
    const done = function () { if (--pending === 0) { _healthCache = { at: now, map: map }; resolve(map); } };
    ids.forEach(function (id) {
      const url = deployed[id].url + '/health';
      const req = https.get(url, { timeout: 2500 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; });
        r.on('end', function () { try { map[id] = !!(JSON.parse(b).ok); } catch (e) { map[id] = false; } done(); });
      });
      req.on('error', function () { map[id] = false; done(); });
      req.on('timeout', function () { req.destroy(); map[id] = false; done(); });
    });
  });
}

// ─── SECURITY (myscape.fun spray cleanup) ────────────────────────────────────
// A VM id/ticket is an alphanumeric token — anything else is a command-injection
// attempt (the id is interpolated into `mj <sub> <id> …`). Validate the SHAPE,
// never the intent: reject metacharacters before they reach a shell.
const safeId = (s) => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(s);
const safePath = (s) => typeof s === 'string' && /^[A-Za-z0-9_./-]{1,200}$/.test(s) && !/\.\./.test(s);
const safeName = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s);
const ipOf = (req) => (req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
// Mutations (spawn/kill/exec/reboot/deploy/…) are the spray vector — a VM is real cost and a shell
// is real power. Bound them per-IP. Reads (list/tensor/doctor/info) stay open (the scouts poll them).
const _mutRate = {};
function allowMutation(req, res) {
  const ip = ipOf(req), now = Date.now();
  const bucket = (_mutRate[ip] = (_mutRate[ip] || []).filter((t) => now - t < 60e3));
  if (bucket.length >= 30) { res.status(429).json({ ok: false, error: 'mjolnir rate limit: 30 mutations/min' }); return false; }
  bucket.push(now);
  return true;
}

module.exports = function(app) {

  // ── GET /api/mjolnir/vms — list VMs ──
  app.get('/api/mjolnir/vms', function (req, res) {
    var r = runMjSync('list --json', 10000);
    if (r.ok) {
      var parsed = tryJson(r.output);
      if (parsed) {
        var vmList = parsed.vms || parsed.list || (Array.isArray(parsed) ? parsed : []);
        return res.json({ ok: true, vms: vmList, count: vmList.length });
      }
      // Fallback: parse the text table
      var vms = [];
      var lines = r.output.split('\n').filter(function (l) { return l.trim() && !l.startsWith('TICKET') && !l.startsWith('──'); });
      lines.forEach(function (line) {
        var parts = line.trim().split(/\s+/);
        if (parts.length >= 4) {
          vms.push({
            ticket: parts[0], state: parts[1].toLowerCase(),
            ip: parts[2], shellReady: parts[3] === 'ready',
            id: parts[4] || parts[0]
          });
        }
      });
      res.json({ ok: true, vms: vms, count: vms.length, raw: r.output.slice(0, 500) });
    } else {
      res.status(503).json({ ok: false, error: r.error || 'mj list failed' });
    }
  });

  // ── POST /api/mjolnir/spawn — spawn a VM ──
  app.post('/api/mjolnir/spawn', function (req, res) {
    if (!allowMutation(req, res)) return;
    var body = req.body || {};
    var mem = parseInt(body.memory) || 1024;
    if (mem < 256 || mem > 16384) return res.status(400).json({ ok: false, error: 'memory must be 256..16384 MB' });
    var r = runMjSync('spawn --json --memory ' + mem, 30000);
    if (r.ok) {
      var parsed = tryJson(r.output);
      res.json({ ok: true, vm: parsed, raw: r.output.slice(0, 300) });
    } else {
      res.json({ ok: false, error: r.error || r.stderr || 'spawn failed' });
    }
  });

  // ── POST /api/mjolnir/connect — get web URL for a VM ──
  app.post('/api/mjolnir/connect', function (req, res) {
    if (!allowMutation(req, res)) return;
    var id = (req.body || {}).id;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('url ' + id, 10000);
    if (r.ok) {
      var url = r.output.trim().split('\n').find(function (l) { return l.startsWith('http'); });
      res.json({ ok: true, url: url || r.output.trim() });
    } else {
      res.json({ ok: false, error: r.error || 'connect failed' });
    }
  });

  // ── POST /api/mjolnir/exec — run a command in a VM ──
  app.post('/api/mjolnir/exec', function (req, res) {
    if (!allowMutation(req, res)) return;
    var body = req.body || {};
    var id = body.id, cmd = body.cmd;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    if (!cmd || !String(cmd).trim()) return res.status(400).json({ ok: false, error: 'cmd required' });
    // Sanitize cmd — no shell metacharacters (and no quotes, which would escape the wrapper)
    cmd = String(cmd).slice(0, 500).replace(/[;&|`$'"\\]/g, '');
    if (!cmd.trim()) return res.status(400).json({ ok: false, error: 'cmd invalid after sanitizing' });
    var r = runMjSync('exec ' + id + ' "' + cmd + '"', 15000);
    if (r.ok) {
      res.json({ ok: true, output: r.output.slice(0, 2000) });
    } else {
      res.json({ ok: false, error: r.error || r.stderr || 'exec failed', output: (r.stdout || '').slice(0, 500) });
    }
  });

  // ── POST /api/mjolnir/reboot — reboot a VM ──
  app.post('/api/mjolnir/reboot', function (req, res) {
    if (!allowMutation(req, res)) return;
    var id = (req.body || {}).id;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('reboot ' + id, 20000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── POST /api/mjolnir/kill — kill a VM ──
  app.post('/api/mjolnir/kill', function (req, res) {
    if (!allowMutation(req, res)) return;
    var id = (req.body || {}).id;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('kill ' + id, 15000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── POST /api/mjolnir/deploy — deploy an app ──
  app.post('/api/mjolnir/deploy', function (req, res) {
    if (!allowMutation(req, res)) return;
    var body = req.body || {};
    var pathVal = body.path, name = body.name;
    if (!pathVal || !safePath(pathVal)) return res.status(400).json({ ok: false, error: 'bad path' });
    if (name && !safeName(name)) return res.status(400).json({ ok: false, error: 'bad name' });
    var args = 'deploy "' + pathVal + '"';
    if (name) args += ' --name "' + name + '"';
    // Deploy is async — run in background
    runMjAsync(args, function (r) {
      // Already responded? This is fire-and-forget for now
    }, 60000);
    res.json({ ok: true, message: 'deploy started (async)', path: pathVal, name: name });
  });

  // ── GET /api/mjolnir/doctor — health check ──
  app.get('/api/mjolnir/doctor', function (req, res) {
    var r = runMjSync('doctor', 10000);
    if (r.ok) {
      res.json({ ok: true, output: r.output.slice(0, 1000) });
    } else {
      res.json({ ok: false, error: r.error });
    }
  });

  // ── GET /api/mjolnir/info/:id — detailed VM info ──
  app.get('/api/mjolnir/info/:id', function (req, res) {
    if (!safeId(req.params.id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('info ' + req.params.id, 10000);
    if (r.ok) {
      res.json({ ok: true, output: r.output.slice(0, 2000) });
    } else {
      res.json({ ok: false, error: r.error });
    }
  });

  // ── GET /api/mjolnir/snapshots — list all snapshots ──
  app.get('/api/mjolnir/snapshots', function (req, res) {
    var r = runMjSync('snapshot list', 10000);
    if (r.ok) {
      res.json({ ok: true, output: r.output.slice(0, 2000) });
    } else {
      res.json({ ok: false, error: r.error });
    }
  });

  // ── POST /api/mjolnir/snapshot/create — create a snapshot ──
  app.post('/api/mjolnir/snapshot/create', function (req, res) {
    if (!allowMutation(req, res)) return;
    var body = req.body || {};
    var id = body.id, name = body.name;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    if (!safeName(name)) return res.status(400).json({ ok: false, error: 'bad name' });
    var r = runMjSync('snapshot create ' + id + ' ' + name, 30000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error, output: r.output ? r.output.slice(0, 500) : '' });
  });

  // ── POST /api/mjolnir/snapshot/rm — delete a snapshot ──
  app.post('/api/mjolnir/snapshot/rm', function (req, res) {
    if (!allowMutation(req, res)) return;
    var name = (req.body || {}).name;
    if (!safeName(name)) return res.status(400).json({ ok: false, error: 'bad name' });
    var r = runMjSync('snapshot rm ' + name, 15000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── POST /api/mjolnir/retire — retire a stranded VM ──
  app.post('/api/mjolnir/retire', function (req, res) {
    if (!allowMutation(req, res)) return;
    var id = (req.body || {}).id;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('retire ' + id, 15000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── POST /api/mjolnir/revive — revive a failed VM ──
  app.post('/api/mjolnir/revive', function (req, res) {
    if (!allowMutation(req, res)) return;
    var id = (req.body || {}).id;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('revive ' + id, 15000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── POST /api/mjolnir/forget — permanently dispose of a failed VM ──
  app.post('/api/mjolnir/forget', function (req, res) {
    if (!allowMutation(req, res)) return;
    var id = (req.body || {}).id;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    var r = runMjSync('forget ' + id, 15000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── POST /api/mjolnir/message — send JSON payload to a VM ──
  app.post('/api/mjolnir/message', function (req, res) {
    if (!allowMutation(req, res)) return;
    var body = req.body || {};
    var id = body.id, payload = body.payload;
    if (!safeId(id)) return res.status(400).json({ ok: false, error: 'bad id' });
    if (!payload) return res.status(400).json({ ok: false, error: 'payload required' });
    var payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
    payloadStr = payloadStr.replace(/["']/g, function(c) { return '\\' + c; }).slice(0, 500);
    var r = runMjSync('message ' + id + ' "' + payloadStr + '"', 15000);
    res.json({ ok: r.ok, error: r.ok ? null : r.error });
  });

  // ── GET /api/mjolnir/tensor — the 27D tensor (all VM properties) ──
  app.get('/api/mjolnir/tensor', function (req, res) {
    var r = runMjSync('list --json', 10000);
    if (!r.ok) return res.status(503).json({ ok: false, error: 'mj list failed' });
    var parsed = tryJson(r.output);
    var vmList = (parsed && (parsed.vms || parsed.list)) || (Array.isArray(parsed) ? parsed : []);
    var deployed = getDeployedApps();   // { vm_id: {name,url} } — the real souls, from mj domain ls
    getSoulHealth().then(function (health) {   // { vm_id: true|false } — soul /health answered
    var tensor = vmList.map(function (vm) {
      return {
        // identity (4)
        vm_id: vm.id || '',
        iroh_node_id: vm.iroh_node_id || '',
        owner_id: vm.owner_id || '',
        ticket: vm.ticket || '',
        // state (5)
        state: vm.state || 'unknown',
        generation: vm.generation || 0,
        pty_ready: vm.pty_ready || false,
        shell_ready: vm.pty_ready || false,
        uptime: vm.boot_time ? Math.floor((Date.now() - vm.boot_time) / 1000) : 0,
        // network (4)
        guest_ip: vm.guest_ip || '',
        web_url: vm.web_url || '',
        hypervisor: vm.hypervisor || '',
        iroh_tunnel: !!(vm.iroh_node_id),
        // resources (5)
        memory_allocated: vm.memory || 0,
        memory_used: 0,
        vcpus: vm.vcpus || 0,
        disk_used: vm.disk_used || 0,
        base_image: vm.base_image || 'ubuntu-24.04',
        // mesh (3)
        mesh_services: 0,
        mesh_peers: 0,
        spatial_tensor: null,
        // lifecycle (4)
        snapshot_count: 0,
        has_snapshot: false,
        custom_domain: null,
        deployed_app: (deployed[vm.id] && deployed[vm.id].name) || null,   // real soul, from mj domain ls
        // identity layer (3)
        identikey_fp: '',
        hypersigil: null,
        poem_node: '',
        // soul health (the live /health probe)
        soul_ok: health[vm.id] === true
      };
    });
    res.json({ ok: true, tensor: tensor, dimensions: 28, count: tensor.length });
    }).catch(function () { res.status(503).json({ ok: false, error: 'soul health probe failed' }); });
  });

  console.log('[mjolnir-api] VM control endpoints ready — /api/mjolnir/*');
};