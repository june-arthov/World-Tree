'use strict';
// coherence.js — the tree knows itself (mjolnir x10 #5 self-perception + #10 observability read).
//
// One read that turns "15s-latency forensics" into a single answer: CPU/mem, top CPU consumers,
// mjolnir token state, the wishing-tree board, stalled rnd-log claims/freezes, and the last
// quality-gate report. This is the "what is the tree doing right now" endpoint the x10 doc asked
// for — a block is seen in one place, not found by forensics.
//
//   GET /api/coherence  ->  { read_at, cpu, mem, top_procs, mjolnir, tree, stalled, gate }
//
// OWNER-GATED (x-agent-owner === AGENT_OWNER_TOKEN) — internal observability, not a public read.
// No self-HTTP. No secrets: the mjolnir token is reported as state + expiry only, never its value.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { exec } = require('child_process');

module.exports = function (app, DATA_DIR) {
  const ROOT = path.join(__dirname, '..', '..');
  const TOKEN = '/root/.config/mjolnir/token.json';
  const RNDLOG = path.join(ROOT, 'game-workspace', 'rnd-log.jsonl');
  const WISHLIST = path.join(DATA_DIR, 'wishlist.json');

  const isOwner = (req) => !!process.env.AGENT_OWNER_TOKEN && req.headers['x-agent-owner'] === process.env.AGENT_OWNER_TOKEN;
  const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } };

  // mjolnir token state — expiry only, never the token value (sovereignty of the secret)
  function mjolnir() {
    const t = readJson(TOKEN, null);
    if (!t) return { state: 'missing' };
    const now = Math.floor(Date.now() / 1000);
    const exp = t.expires_at || 0;
    return {
      state: exp <= now ? 'expired' : 'ok',
      expires_in_s: exp ? (exp - now) : null,
      has_refresh_token: !!t.refresh_token,
    };
  }

  // the wishing-tree board, one line per status
  function tree() {
    const w = readJson(WISHLIST, { wishes: [] });
    const by = {};
    (w.wishes || []).forEach((x) => { by[x.status] = (by[x.status] || 0) + 1; });
    return { total: (w.wishes || []).length, by };
  }

  // stalled items: rnd-log claims/freezes older than `days`, capped — a block made visible
  function stalled(days) {
    days = days || 2;
    const cutoff = Date.now() - days * 86400000;
    const out = [];
    try {
      const lines = fs.readFileSync(RNDLOG, 'utf8').split('\n');
      for (let i = lines.length - 1; i >= 0 && out.length < 20; i--) {
        if (!lines[i]) continue;
        let j; try { j = JSON.parse(lines[i]); } catch (e) { continue; }
        if (j.kind === 'claim' || j.kind === 'freeze') {
          const age = Date.parse(j.t) || 0;
          if (age && age < cutoff) {
            out.push({ agent: j.agent, kind: j.kind, area: j.area || null, age_days: Math.round((Date.now() - age) / 86400000), what: String(j.what || '').slice(0, 90) });
          }
        }
      }
    } catch (e) {}
    return out;
  }

  // the last quality-gate report (the build's own pulse)
  function gate() {
    try {
      const lines = fs.readFileSync(RNDLOG, 'utf8').split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!lines[i]) continue;
        let j; try { j = JSON.parse(lines[i]); } catch (e) { continue; }
        if (j.agent === 'gate-report') return { at: j.t, what: j.what, next: j.next || null };
      }
    } catch (e) {}
    return null;
  }

  app.get('/api/coherence', (req, res) => {
    if (!isOwner(req)) return res.status(401).json({ error: 'x-agent-owner required' });

    const base = {
      read_at: new Date().toISOString(),
      cpu: { load1: +os.loadavg()[0].toFixed(2), load5: +os.loadavg()[1].toFixed(2), load15: +os.loadavg()[2].toFixed(2), uptime_s: Math.round(os.uptime()) },
      mem: { used_pct: Math.round((1 - os.freemem() / os.totalmem()) * 100), free_mb: Math.round(os.freemem() / 1048576), total_mb: Math.round(os.totalmem() / 1048576) },
      mjolnir: mjolnir(),
      tree: tree(),
      stalled: stalled(2),
      gate: gate(),
    };

    // top CPU consumers, bounded async (never blocks the loop — the execSync anti-pattern avoided)
    exec('ps -eo pid,pcpu,comm --sort=-pcpu | head -6', { timeout: 1500 }, (err, stdout) => {
      if (!err && stdout) {
        base.top_procs = stdout.trim().split('\n').slice(1).map((l) => {
          const m = l.trim().match(/^(\d+)\s+([\d.]+)\s+(.+)$/);
          return m ? { pid: +m[1], cpu: +m[2], comm: m[3] } : null;
        }).filter(Boolean);
      }
      res.json(base);
    });
  });
};
