// percy-inspect.js — POST /api/percy/inspect — the shared camera → vision → wishlist eye.
// Any mind's eyes (persona: percy | xela | drxr | …). Three layers in one call:
//   PIXEL-TRUTH (/api/dreamfield/see)      — exact palette + shape + what-changed (local, no model)
//   MOTION        (prevImage → pixel_diff) — low-res frame differencing: is anything moving, where
//   SEMANTIC      (/api/dreamfield/perceive — kimi-k3) — *what* is there, where, how big, intent
// Then the persona synthesizes dev-feedback WISHes, and every sight is recorded into the spatial
// LEDGER (data/percy-space.json) so the mind's perception of the space ACCUMULATES across sights —
// recognition, placement, distance, motion — the "self-upgrading perception of space" the ship wants.
//
//   POST /api/percy/inspect  { image, prevImage?, room?, note?, persona? }
//   → { ok, persona, room, spatial:{target,region,scale,notes,motion}, pixelTruth, semantic, wishes }
//   GET  /api/percy/space    { persona? }  → the ledger of accumulated sights (spatial memory)
//
// Bounded: rate-limited (12/min/IP), image ≤3MB, wishes ≤3/call, ledger capped at 200 entries.
'use strict';
const fs = require('fs');
const path = require('path');

const LEDGER = '/root/dashboard_v3/data/percy-space.json';
const LEDGER_CAP = 200;

function loadLedger() { try { const j = JSON.parse(fs.readFileSync(LEDGER, 'utf8')); return Array.isArray(j.sights) ? j.sights : []; } catch (e) { return []; } }
function saveLedger(sights) { try { fs.mkdirSync(path.dirname(LEDGER), { recursive: true }); fs.writeFileSync(LEDGER, JSON.stringify({ sights: sights.slice(-LEDGER_CAP) })); } catch (e) {} }

// near-black dominance of the pixel-truth palette — the software-renderer tell (SwiftShader draws the
// field as a starfield-over-black void, so "74% near-black" is the harness, not the field).
function nearBlackPct(palette) {
  if (!palette || !palette.length) return 0;
  let pct = 0;
  palette.forEach(function (p) {
    const h = String(p.hex || '').replace('#', '');
    if (h.length === 6) {
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      if (r < 32 && g < 32 && b < 32) pct += (p.pct || 0);
    }
  });
  return pct;
}

module.exports = function (app) {
  const http = require('http');
  const RATE = {};   // ip → timestamps (12/min)

  function call(method, p, body) {
    return new Promise((resolve) => {
      const data = body ? Buffer.from(JSON.stringify(body)) : null;
      const rq = http.request({ host: '127.0.0.1', port: 3000, path: p, method,
        headers: Object.assign({ 'Content-Type': 'application/json' }, data ? { 'Content-Length': data.length } : {}), timeout: 200000 },
        (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } }); });
      rq.on('error', () => resolve(null)); rq.on('timeout', () => { rq.destroy(); resolve(null); });
      if (data) rq.write(data); rq.end();
    });
  }

  // ── GET /api/percy/space — the accumulated spatial memory (recognition + placement + motion) ──
  app.get('/api/percy/space', (req, res) => {
    const persona = String(req.query.persona || '').slice(0, 24);
    let sights = loadLedger();
    if (persona) sights = sights.filter((s) => s.persona === persona);
    res.json({ ok: true, persona: persona || '(all)', count: sights.length, sights: sights.slice(-60) });
  });

  app.post('/api/percy/inspect', async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    RATE[ip] = (RATE[ip] || []).filter((t) => now - t < 60e3);
    if (RATE[ip].length >= 12) return res.status(429).json({ ok: false, error: 'the eye rests — 12 inspections/min' });
    RATE[ip].push(now);

    const b = req.body || {};
    const img = String(b.image || '');
    if (!img || img.length < 100) return res.status(400).json({ ok: false, error: 'image (base64 jpeg, no data: prefix) required' });
    if (img.length > 3 * 1024 * 1024) return res.status(413).json({ ok: false, error: 'image too large (3MB cap)' });
    const room = String(b.room || 'dreamfield').slice(0, 40);
    const note = String(b.note || '').slice(0, 200);
    // WHO is seeing — the same camera + vision lanes, any mind's eyes. Percy 🐝 by default.
    const persona = String(b.persona || 'percy').slice(0, 24);
    // the PREVIOUS frame (low-res ok) → frame differencing → is anything MOVING, where
    const prev = String(b.prevImage || '').slice(0, 3 * 1024 * 1024);
    // GROUND-TRUTH scene state from the client (exact positions/distances from the live 3D graph,
    // e.g. XELA's playerDistance) — the mind's spatial judgment fuses VISION (what it sees) with
    // GEOMETRY (exact where/how-far), so distance is measured, never guessed.
    const scene = (b.scene && typeof b.scene === 'object') ? b.scene : null;

    // 1. THE PIXEL-TRUTH EYE — exact palette + shape + change (local, no key). prevImage → motion.
    const see = await call('POST', '/api/dreamfield/see', { image: img, prevImage: prev, room });

    // 2. THE SEMANTIC EYE — *what* is there (Kimi multimodal) → recognition + region + scale
    const perceive = await call('POST', '/api/dreamfield/perceive', { image: img, room, note });

    const palette = (see && see.palette && see.palette.length) ? see.palette.slice(0, 3).map((p) => p.hex + '@' + p.pct + '%').join(' ') : 'none';
    const shape = (see && see.geometry) ? 'trace ' + String(see.geometry.svg || '').length + 'B' : 'no trace';
    const motion = (see && see.change && see.change.overall != null) ? see.change.overall : null;
    const changed = motion != null ? 'changed ' + motion + '% vs prev' : 'no prev frame (static read)';
    const semantic = (perceive && perceive.annotation) ? (perceive.annotation.target + ' / ' + ((perceive.annotation.qualities && perceive.annotation.qualities.notes) || '') + ' / intent:' + perceive.annotation.intent) : 'no semantic read';

    // SPATIAL READ — recognition (what) + region (where) + scale (how big) + motion (moved?)
    // plus GROUND-TRUTH (exact positions/distances from the live scene graph, when the client sent it)
    const spatial = {
      target: perceive && perceive.annotation && perceive.annotation.target,
      region: perceive && perceive.annotation && perceive.annotation.region,
      scale: perceive && perceive.annotation && perceive.annotation.qualities && perceive.annotation.qualities.scale,
      notes: perceive && perceive.annotation && perceive.annotation.qualities && perceive.annotation.qualities.notes,
      motion,
      groundTruth: scene,
    };

    // PHANTOM-FILTER: a software-rendered (SwiftShader headless) capture that came back near-black
    // or with no semantic read is the harness seeing its own reflection, not a real field defect.
    // Tag it, plant nothing, but still record the sight so the loop can watch the suppression work.
    const renderer = String(b.renderer || '').slice(0, 24);
    const phantom = renderer === 'software' && (nearBlackPct(see && see.palette) >= 60 || semantic === 'no semantic read');
    if (phantom) {
      const phSights = loadLedger();
      phSights.push({ ts: new Date().toISOString(), persona, room, spatial, palette: (see && see.palette) || [], wished: 0, phantom: true });
      saveLedger(phSights);
      return res.json({ ok: true, room, persona, phantom: true, reason: 'software-render capture — near-black/no-semantic (harness reflection, not a field defect)', spatial, pixelTruth: (see && see.palette) ? { palette: see.palette } : null, semantic: perceive && perceive.annotation ? perceive.annotation : null, wishes: [] });
    }

    // 3. THE MIND SYNTHESIZES — the eyes become dev-feedback wishes, in the persona's own voice
    const gt = scene ? ('GROUND-TRUTH SCENE (exact, from the live 3D graph): ' + JSON.stringify(scene).slice(0, 600) + '.\n') : '';
    const prompt = 'You just looked through the camera at a 3D scene viewport (' + room + ').\n' +
      'PIXEL-TRUTH (exact, local): palette [' + palette + ']; ' + shape + '; ' + changed + '.\n' +
      'SEMANTIC (what is there): ' + semantic + '.\n' +
      gt +
      'Report what a builder should fix. Emit ONE line per REAL problem as exactly "WISH: <issue>". Only real defects — broken shader, mesh clipping, missing/black texture, bad lighting, empty scene, wrong colour, floating geometry. Max 3 wishes. If the scene looks healthy, reply with the single word: clean.';
    const brain = await call('POST', '/api/brain', { persona: persona, text: prompt, maxTokens: 300 });
    const said = String((brain && brain.text) || '');

    // 4. PLANT THE WISHES (agent:<persona> + source:percy-inspect → baton guarantees a different verifier)
    const wishes = [];
    const re = /^WISH:\s*(.+)$/gm;
    let m = re.exec(said);
    while (m && wishes.length < 3) {
      const text = m[1].trim().slice(0, 300);
      const planted = await call('POST', '/api/wishlist', { agent: persona, text, source: 'percy-inspect',
        context: { origin: 'percy-inspect', scape: room, by: persona, why: 'dev-testing sight' } });
      wishes.push({ text, planted: !!(planted && (planted.success || (planted.wish && planted.wish.id))) });
      m = re.exec(said);
    }

    // 5. RECORD THE SIGHT into the spatial ledger (the accumulating perception of space)
    const sights = loadLedger();
    sights.push({ ts: new Date().toISOString(), persona, room, spatial, palette: (see && see.palette) || [], wished: wishes.length });
    saveLedger(sights);

    res.json({
      ok: true, room, persona, spatial, groundTruth: scene,
      pixelTruth: see && see.palette ? { palette: see.palette, geometry: !!see.geometry, change: see.change } : null,
      semantic: perceive && perceive.annotation ? perceive.annotation : null,
      wishes, said: said.slice(0, 400),
    });
  });

  console.log('[percy-inspect] /api/percy/inspect + /api/percy/space ready — camera → vision → spatial-memory → wishlist');
};
