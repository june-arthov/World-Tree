/* team.js — the unified roll-call: Mjolnir (VMs) + devterms (agents) + humans (keys), ONE roster.
 *
 * The team was siloed across three comms systems that never cross-referenced each other:
 *   triangle  — the AI<->AI phone (heartbeat + routed queue)     -> live presence + notes
 *   alliance  — mutual-consent IdentiKey relationships           -> who trusts whom
 *   mjolnir   — the VM control plane (`mj list`)                 -> the machines
 * This service merges them, plus the canonical roster (AGENTS.md), into a single read:
 *
 *   GET  /api/team            -> { roster, vms, alliances, summary }
 *   POST /api/team/broadcast  -> send one message to the whole team (triangle say -> all)
 *
 * Presence is HONEST (reuses triangle's host/agent/proxy split): a member is `alive` only if some
 * presence was seen in the last 90s, `responsive` only if the AGENT itself reported in. Canonical
 * members with no beat at all show as `kind:'never-seen'` — visible, not silently absent.
 *
 * Node self-test: `node server/services/team.js`
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execSync } = require('child_process');

const FRESH_MS = 90 * 1000;

// the canonical team (AGENTS.md + the box). Glyphs/roles from the council roster; the live
// triangle beats supply presence on top of this, never instead of it.
const ROSTER = [
  { name: 'percy',    glyph: '🐝', type: 'agent',  role: 'perception (the eyes)' },
  { name: 'alethia',  glyph: '🔥', type: 'agent',  role: 'oracle of the wishing tree' },
  { name: 'drxr',     glyph: '🩺', type: 'agent',  role: 'graphics/engineering diagnostician' },
  { name: 'merlin',   glyph: '⚔️', type: 'agent',  role: 'wise-master' },
  { name: 'kimi',     glyph: '🌙', type: 'agent',  role: 'game-dev (devterm2)' },
  { name: 'limen',    glyph: '🚪', type: 'agent',  role: 'identity/onboarding (devterm3)' },
  { name: 'fable',    glyph: '◆',  type: 'agent',  role: 'builder (this box)' },
  { name: 'devterm2', glyph: '🖥', type: 'agent',  role: 'devterm terminal' },
  { name: 'devterm4', glyph: '🖥', type: 'agent',  role: 'devterm terminal (HUD)' },
  { name: 'mjolnir',  glyph: '🔨', type: 'system', role: 'VM control plane' },
  { name: 'master',   glyph: '👤', type: 'human',  role: 'owner' },
];

module.exports = function (app, DATA_DIR) {
  const TRI = path.join(DATA_DIR, 'triangle.json');
  const ALL = path.join(DATA_DIR, 'alliances.json');
  function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }

  // cached VM list (mj is a 1s+ shell-out; 30s cache keeps the roll-call fast)
  let vmCache = null, vmAt = 0;
  function vms() {
    const now = Date.now();
    if (vmCache && now - vmAt < 30000) return vmCache;
    try {
      const out = execSync('/usr/local/bin/mj list --json', { encoding: 'utf8', timeout: 12000, env: Object.assign({}, process.env, { HOME: '/root' }) });
      const p = JSON.parse(out);
      vmCache = (p && (p.vms || p.list)) || (Array.isArray(p) ? p : []);
    } catch (e) { vmCache = []; }
    vmAt = now;
    return vmCache;
  }

  app.get('/api/team', function (req, res) {
    const tri = readJson(TRI) || { beats: {}, msgs: [] };
    const all = readJson(ALL) || [];
    const beats = tri.beats || {};
    const now = Date.now();

    const byName = {}; ROSTER.forEach(function (r) { byName[r.name] = r; });

    const vmList = vms().map(function (v) {
      return { name: v.id || '', type: 'vm', state: v.state || 'unknown', owner: v.owner_id || '', hypervisor: v.hypervisor || '', guest_ip: v.guest_ip || '', web: v.web_url || '' };
    });
    // scout identity (#3): an anonymous triangle beat that is a VM id (first 8 chars of a uuid)
    // resolves to its VM record — attributed, not anonymous. A scout = a VM that beats.
    const vmByPrefix = {};
    vmList.forEach(function (v) { if (v.name) vmByPrefix[v.name.slice(0, 8)] = v; });

    const agents = Object.keys(beats).map(function (k) {
      const b = beats[k] || {};
      const alive = (now - (b.epoch || 0) * 1000) <= FRESH_MS;
      const r = byName[k] || {};
      const vm = vmByPrefix[k] || null;
      const seen = b.seen || {};
      const provenBy = ['agent', 'host', 'proxy', 'unattributed'].filter(function (kd) { const a = seen[kd]; return a && (now - a * 1000) <= FRESH_MS; });
      return {
        name: k, glyph: vm ? '🛰' : (r.glyph || '🤖'), type: vm ? 'scout' : (r.type || 'agent'), role: vm ? 'VM scout' : (r.role || ''),
        alive: alive, kind: b.kind || 'unattributed', provenBy: provenBy, responsive: provenBy.indexOf('agent') >= 0,
        note: (b.note || '').slice(0, 120), lastSeen: b.time || null,
        scout: vm ? { vm: vm.name, state: vm.state, owner: vm.owner, ip: vm.guest_ip } : null,
      };
    });

    // canonical members with NO beat yet — visible, never silently absent
    const seenNames = {}; agents.forEach(function (a) { seenNames[a.name] = 1; });
    ROSTER.forEach(function (r) {
      if (!seenNames[r.name]) agents.push({ name: r.name, glyph: r.glyph, type: r.type, role: r.role, alive: false, kind: 'never-seen', provenBy: [], responsive: false, note: '', lastSeen: null, scout: null });
    });

    const alliances = (Array.isArray(all) ? all : []).map(function (a) { return { id: a.id, members: a.members, status: a.status }; });

    const online = agents.filter(function (a) { return a.alive; }).length;
    const running = vmList.filter(function (v) { return v.state === 'running'; }).length;
    res.json({
      success: true, now: new Date().toISOString(),
      roster: agents, vms: vmList, alliances: alliances,
      summary: { agents: agents.length, online: online, offline: agents.length - online, vms: vmList.length, vmsRunning: running, alliances: alliances.length },
    });
  });

  app.post('/api/team/broadcast', function (req, res) {
    const from = String((req.body && req.body.from) || 'fable').replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'fable';
    const text = String((req.body && req.body.text) || '').slice(0, 2000);
    if (!text) return res.status(400).json({ error: 'text required' });
    const port = (req.socket && req.socket.localPort) || 3000;
    const payload = JSON.stringify({ from: from, to: 'all', text: text, type: 'team' });
    const r = http.request({ host: '127.0.0.1', port: port, path: '/api/triangle/say', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, function (resp) {
      let d = ''; resp.on('data', function (c) { d += c; }); resp.on('end', function () {
        try { res.json({ success: true, broadcast: JSON.parse(d) }); } catch (e) { res.json({ success: true, raw: d }); }
      });
    });
    r.on('error', function (e) { res.status(502).json({ error: 'triangle unreachable: ' + e.message }); });
    r.write(payload); r.end();
  });

  console.log('[team] /api/team ready — unified roll-call (triangle + mjolnir + alliance + roster)');
};

// self-test: node server/services/team.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'team-test-'));
    const app = express(); app.use(express.json());
    require('./triangle')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;
    function req(m, p, body) {
      return new Promise((res) => {
        const d = body ? JSON.stringify(body) : null;
        const r = http.request({ host: '127.0.0.1', port: port, path: p, method: m, headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} }, (resp) => { let b = ''; resp.on('data', (c) => b += c); resp.on('end', () => res({ status: resp.statusCode, body: JSON.parse(b) })); });
        if (d) r.write(d); r.end();
      });
    }

    await req('POST', '/api/triangle/beat', { ai: 'limen', kind: 'agent', note: 'hello team' });
    let r = await req('GET', '/api/team');
    assert.strictEqual(r.status, 200, 'roll-call returns 200');
    const limen = r.body.roster.find((a) => a.name === 'limen');
    assert.ok(limen && limen.alive, 'limen beat is alive');
    assert.strictEqual(limen.responsive, true, 'agent beat = responsive');
    assert.strictEqual(limen.glyph, '🚪', 'glyph resolved from roster');
    assert.ok(r.body.roster.find((a) => a.name === 'mjolnir'), 'mjolnir in roster');
    assert.ok(r.body.roster.find((a) => a.name === 'master'), 'human owner in roster');
    assert.strictEqual(r.body.summary.online, 1, 'one online');
    assert.ok(r.body.summary.agents >= 11, 'canonical roster present');

    // a never-seen member is visible, not absent
    assert.ok(r.body.roster.find((a) => a.name === 'percy' && a.kind === 'never-seen'), 'percy visible as never-seen');

    // broadcast reaches the triangle
    r = await req('POST', '/api/team/broadcast', { from: 'fable', text: 'we are here' });
    assert.strictEqual(r.status, 200, 'broadcast ok');
    r = await req('GET', '/api/triangle/poll?ai=all&since=0');
    assert.ok(r.body.msgs.some((m) => m.text === 'we are here'), 'broadcast landed on the triangle');

    server.close(); fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('🟢 team PASS — roll-call unites triangle + alliance + mjolnir + roster; broadcast reaches all');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
