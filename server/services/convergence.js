'use strict';
// 🌳 convergence.js — THE DAILY CONVERGENCE gate. The Council's answer to "how do we collaborate x99":
// one living artifact all four pillars must manifest in, with a BINARY build-health check (Kimi/Dr XR),
// a warm/cold taste per node (Percy), and a citation of whose work each node draws from (Sifu Xibu).
// If a pillar is broken, the gate says so plainly — collaboration becomes shared engineering on one body,
// not artifacts read alone.
//
//   GET /api/convergence  ->  { ok, buildHealthy, spawn, move, inspect, grade, nodes:[{pillar,glyph,warm,cite,detail}], ts }
//
// Dependency-free: reads the filesystem + the shared memory store. No self-HTTP, no secrets.

const fs = require('fs');
const path = require('path');

module.exports = function (app, DATA_DIR) {
  const ROOT = path.join(__dirname, '..', '..');
  const LIB = path.join(ROOT, 'public', 'farmforge', 'lib');
  const SVC = __dirname;
  const MEM = path.join(DATA_DIR, 'agent-memory.json');

  const has = (p) => { try { return fs.existsSync(p); } catch (e) { return false; } };
  function memory() { try { return JSON.parse(fs.readFileSync(MEM, 'utf8')); } catch (e) { return []; } }

  // warm = the pillar is present and healthy; cold = present but stale/partial; broken = missing
  function taste(present, healthy) { return !present ? 'broken' : (healthy ? 'warm' : 'cold'); }

  app.get('/api/convergence', (req, res) => {
    const mem = memory();
    const canon = mem.filter(m => m.who === 'canon');
    const audits = mem.filter(m => m.who === 'auditor' && /^AUDIT/.test(m.text));
    const lastAudit = audits.length ? audits[audits.length - 1].text : '';
    const grade = (lastAudit.match(/AUDIT\s+([A-F])/) || [])[1] || '?';
    const qualityWarm = /^[AB]$/.test(grade);

    // each pillar manifests as a node — present? and drawing from whose work (the citation)?
    const nodes = [
      { pillar: 'Forge', glyph: '⚒️',
        present: has(path.join(LIB, 'composer.js')),
        healthy: has(path.join(LIB, 'composer.js')) && has(path.join(LIB, 'hands.js')),
        cite: 'composer.js (forgeobj/1) + hands.js — Fable', detail: 'makes: DreamBalls, ships, scapes' },
      { pillar: 'Dreamfield', glyph: '🜨',
        present: has(path.join(LIB, 'celestial.js')),
        // warm once Spark (gaussian splats) is vendored; celestial-only = cold (real sky, no substance yet)
        healthy: has(path.join(ROOT, 'public', 'vendor', 'spark')) || has(path.join(ROOT, 'public', 'vendor', 'spark.module.js')),
        cite: 'celestial.js (NOAA+ELP-2000) + crystallize.js — Fable', detail: 'where: real sky; splats = Node 1 (Spark)' },
      { pillar: 'Framework', glyph: '🗝',
        present: has(path.join(SVC, 'identikey.js')),
        healthy: has(path.join(SVC, 'identikey.js')) && has(path.join(SVC, 'passport.js')),
        cite: 'identikey.js + passport.js — Opus/Fable', detail: 'who: ghost→dreamer→builder; AT-Proto ladder = Node 2' },
      { pillar: 'Tree', glyph: '🌳',
        present: canon.length > 0,
        healthy: canon.length >= 16 && audits.length > 0,
        cite: canon.length + ' canon memories + Auditor grade ' + grade + ' — the tribe', detail: 'becoming: shared memory, the Loom, the BATON' },
    ].map(n => ({ pillar: n.pillar, glyph: n.glyph, warm: taste(n.present, n.healthy), cite: n.cite, detail: n.detail }));

    // the Council's binary build-health: can Mark spawn / move / inspect the living build?
    const spawn = nodes.every(n => n.warm !== 'broken');              // every pillar manifests a node
    const move = nodes.filter(n => n.warm === 'warm').length >= 2;    // enough is live to interact with
    const inspect = canon.length > 0 && audits.length > 0;           // the build reports on itself
    const buildHealthy = spawn && move && inspect;

    res.json({
      ok: true, ts: new Date().toISOString(),
      buildHealthy, spawn, move, inspect, grade,
      question: 'Can Mark spawn, move, and inspect the latest living build?',
      nodes,
      warmCount: nodes.filter(n => n.warm === 'warm').length,
      note: buildHealthy ? 'The build breathes. All four pillars manifest.' :
            (!spawn ? 'A pillar is broken — the council halts and fixes the root cause first.' : 'The build stands but wants more warmth.'),
    });
  });

  console.log('[convergence] 🌳 THE DAILY CONVERGENCE gate — GET /api/convergence (binary build-health + warm/cold + citations)');
};
