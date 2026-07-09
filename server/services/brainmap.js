'use strict';
/* brainmap.js — 🧠 the ARMS projection (second-brain ingest, 2026-07-09): the whole agentic
 * operating system as FOUR LAYERS the graph can draw and a human can eyeball:
 *   A·PPLICATIONS — what the system is connected to (pm2 processes, bridges, brains). The trust/
 *                   risk view: every node here is a capability AND an exposure. Names only —
 *                   never env values, never keys.
 *   R·OUTINES     — what runs by itself (cron lines + event-driven wakes). The retire-what-you-
 *                   forgot view: a routine nobody remembers is a routine to question.
 *   M·EMORY       — what the system remembers (memory notes, rnd scrolls, plans, council
 *                   journals, rings, event logs) — counted live from disk.
 *   S·KILLS       — what the system can DO on demand (.claude skills + the castable K7 library
 *                   + council SOPs).
 *
 * GET /api/brainmap -> { layers: {applications, routines, memory, skills}, counts, builtAt }
 * Read-model only (like /api/world/scene): counts + names from disk/pm2, cached 60s, no secrets.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ROOT = '/root/dashboard_v3';
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';

function countFiles(dir, ext) {
  try { return fs.readdirSync(dir).filter((f) => !ext || f.endsWith(ext)).length; } catch (e) { return 0; }
}

// pure: shape a crontab into routine nodes (skip comments/empties; label = the command's basename)
function parseCron(text) {
  return String(text || '').split('\n')
    .map((l) => l.trim()).filter((l) => l && l[0] !== '#')
    .map((l) => {
      const m = /^((?:[\S]+\s+){5})(.+)$/.exec(l);
      if (!m) return null;
      const cmd = m[2];
      const base = (cmd.match(/([a-zA-Z0-9_.-]+\.sh|apt \w+|tmpreaper)/) || [])[1] || cmd.split(/\s+/).slice(0, 2).join(' ');
      return { id: 'cron-' + base.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 30), label: base.slice(0, 40), when: m[1].trim(), kind: 'cron' };
    }).filter(Boolean);
}

module.exports = function mount(app) {
  let cache = null, at = 0;

  function pm2Apps(cb) {
    execFile('pm2', ['jlist'], { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
      if (err) return cb([]);
      try { cb(JSON.parse(out).map((p) => ({ id: 'pm2-' + p.name, label: p.name, status: (p.pm2_env && p.pm2_env.status) || '?', kind: 'process' }))); } catch (e) { cb([]); }
    });
  }

  function build(cb) {
    pm2Apps((apps) => {
      // bridges/brains — the connectors we KNOW (names only; presence, not credentials)
      apps = apps.concat([
        { id: 'bridge-bleevr', label: 'BLEEVR relay :3181 (Blender)', kind: 'bridge' },
        { id: 'bridge-triangle', label: 'triangle (3-AI queue)', kind: 'bridge' },
        { id: 'brain-council', label: 'council brains (per-persona keys)', kind: 'brain' },
        { id: 'svc-supabase', label: 'Supabase auth', kind: 'connector' },
        { id: 'svc-nginx', label: 'nginx :443', kind: 'connector' },
      ]);
      let cron = '';
      execFile('crontab', ['-l'], { timeout: 5000 }, (err, out) => {
        cron = err ? '' : out;
        const routines = parseCron(cron).concat([
          { id: 'evt-percy-wake', label: 'Percy wakes on presence (capped 50/day)', when: 'event', kind: 'event' },
          { id: 'evt-wtfm', label: 'WT-FM programme rebuild (≤1/10min)', when: 'event', kind: 'event' },
          { id: 'evt-boop-expire', label: 'BOOP self-expires (8h)', when: 'event', kind: 'event' },
        ]);
        let skillsLib = {};
        try { skillsLib = JSON.parse(fs.readFileSync(path.join(ROOT, 'game-workspace', 'skills-library.json'), 'utf8')); } catch (e) {}
        const memory = [
          { id: 'mem-poem', label: 'POEM memory notes', count: countFiles(MEM, '.md'), path: 'memory/' },
          { id: 'mem-rnd', label: 'R&D scrolls', count: countFiles(path.join(ROOT, 'rnd'), '.md'), path: 'rnd/' },
          { id: 'mem-plans', label: 'plans', count: countFiles(path.join(ROOT, 'plans'), '.md'), path: 'plans/' },
          { id: 'mem-council', label: 'council souls (contracts+journals)', count: countFiles(path.join(ROOT, 'game-workspace', 'council')), path: 'game-workspace/council/' },
          { id: 'mem-rings', label: 'memory rings (granted wishes)', count: (function () { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'wishlist.json'), 'utf8')).filter((w) => w.status === 'done' || w.status === 'granted').length; } catch (e) { return 0; } })(), path: '/api/wishlist/well' },
          { id: 'mem-evlog', label: 'room event logs (K3)', count: (function () { try { return fs.readdirSync(path.join(ROOT, 'game-workspace', 'rooms')).filter((d) => { try { return fs.existsSync(path.join(ROOT, 'game-workspace', 'rooms', d, 'events.jsonl')); } catch (e) { return false; } }).length; } catch (e) { return 0; } })(), path: 'game-workspace/rooms/*/events.jsonl' },
        ];
        const skills = [
          { id: 'sk-claude', label: '.claude skills', count: countFiles(path.join(ROOT, '.claude', 'skills')), path: '.claude/skills/' },
          { id: 'sk-library', label: 'castable world-skills (K7)', count: Object.keys(skillsLib).length, path: '/api/world/skills' },
          { id: 'sk-sops', label: 'council SOPs', count: countFiles(path.join(ROOT, 'game-workspace', 'council', 'skills')), path: 'game-workspace/council/skills/' },
        ];
        cb({
          layers: { applications: apps, routines, memory, skills },
          counts: { applications: apps.length, routines: routines.length, memory: memory.reduce((n, m) => n + m.count, 0), skills: skills.reduce((n, m) => n + m.count, 0) },
          law: 'applications = power AND exposure; routines you forgot are routines to retire; memory counted live; skills are what compounds',
          builtAt: new Date().toISOString(),
        });
      });
    });
  }

  app.get('/api/brainmap', (req, res) => {
    if (cache && Date.now() - at < 60000) return res.json(cache);
    build((data) => { cache = data; at = Date.now(); res.json(data); });
  });

  return { parseCron };
};

module.exports.parseCron = parseCron;

// self-test: node server/services/brainmap.js
if (require.main === module) {
  const assert = require('assert');
  const r = parseCron('# comment\n*/20 * * * * bash tools/boop-cycle.sh >> log 2>&1\n0 3 * * * /root/dashboard_v3/backup.sh\n\nbadline');
  assert.strictEqual(r.length, 2, 'comments/empties/badlines skipped');
  assert.strictEqual(r[0].label, 'boop-cycle.sh');
  assert.strictEqual(r[0].when, '*/20 * * * *');
  assert.strictEqual(r[1].label, 'backup.sh');
  assert.ok(r[0].id.startsWith('cron-'), 'stable ids');
  console.log('brainmap self-test: 5/5 OK');
}
