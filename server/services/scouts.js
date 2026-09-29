'use strict';
/* scouts.js — ⭐ CN3b (rnd/COMMS-UNIFY-X10.md #3): the scout fleet registry as a readable surface.
 *
 * data/scout-roster.json is the editable memory format — one record per Mjolnir scout (cosmic
 * name, class, role, glyph, head flag, vm_id, ticket, ip), singly addressable and editable by
 * hand or by tools/name-scouts.mjs. This serves it read-only so the swarm is visible and each
 * scout can be singled out.
 *
 *   GET /api/scouts         -> the fleet (count + head + every scout)
 *   GET /api/scouts/:id     -> one scout, singled out by id OR name
 */
const fs = require('fs');
const path = require('path');

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'scout-roster.json');
  const read = () => { try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); return Array.isArray(d) ? d : []; } catch (e) { return []; } };

  app.get('/api/scouts/:id', (req, res) => {
    const q = String(req.params.id).toLowerCase();
    const s = read().find((x) => (x.id || '').toLowerCase() === q || (x.name || '').toLowerCase() === q);
    if (!s) return res.status(404).json({ error: 'no such scout' });
    res.json({ success: true, scout: s });
  });

  app.get('/api/scouts', (req, res) => {
    const fleet = read();
    res.json({ success: true, count: fleet.length, head: fleet.find((s) => s.head) || null, scouts: fleet });
  });

  console.log('[scouts] /api/scouts ready — ' + read().length + ' named scout(s)');
};

// self-test: node server/services/scouts.js  (read-only over a temp registry)
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const fs = require('fs');
  const express = require('express');
  const http = require('http');
  const DATA = fs.mkdtempSync(require('path').join(os.tmpdir(), 'scouts-test-'));
  fs.writeFileSync(require('path').join(DATA, 'scout-roster.json'), JSON.stringify([
    { id: '7c6fc5be', name: 'Ava', glyph: '👑', class: 'warden', role: 'swarm-head', head: true },
    { id: 'c8e1517d', name: 'Vega', glyph: '⭐', class: 'scout', role: 'scout', head: false },
  ]));
  const app = express();
  module.exports(app, DATA);
  const server = app.listen(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  (async () => {
    const all = await (await fetch(base + '/api/scouts')).json();
    assert.strictEqual(all.count, 2, 'two scouts');
    assert.strictEqual(all.head.name, 'Ava', 'head resolved');
    const one = await (await fetch(base + '/api/scouts/vega')).json();
    assert.strictEqual(one.scout.class, 'scout', 'singled out by name');
    const one2 = await (await fetch(base + '/api/scouts/7c6fc5be')).json();
    assert.strictEqual(one2.scout.name, 'Ava', 'singled out by id');
    server.close();
    fs.rmSync(DATA, { recursive: true, force: true });
    console.log('scouts self-test: 4/4 OK');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
