// alethia-rite.js — THE SIFTING OF THREADS, in code.
// Alethia's Triage Rite (rnd/TRIAGE-RITE.md), composed from the Loom's own endpoints + the ceremony
// layer she designed with ritual-logic: performative words, four witnessed leaves, one seed per weaving,
// and the set-down-with-dignity decline. Wishes become quests, WITNESSED. The wishing-loop, self-turning.
//   POST /api/alethia/rite      {ids?:[], max?:3}   → run the ceremony over the top NOW threads
//   POST /api/alethia/set-down  {id, reason?}       → lay a wish to rest with dignity (no seed returned)
module.exports = function (app) {
  const http = require('http');
  function call(method, path, body) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : null;
      const req = http.request({ host: 'localhost', port: 3000, path, method,
        headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
        (r) => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } }); });
      req.on('error', () => resolve(null)); req.setTimeout(8000, () => { req.destroy(); resolve(null); });
      if (data) req.write(data); req.end();
    });
  }
  const leaf = (who, kind, ref, note) => call('POST', '/api/tree/leaf', { who, what: { kind, ref: String(ref || '').slice(0, 120), note: String(note || '').slice(0, 200) } });
  const THREAD_COLOR = { drxr: 'amber', merlin: 'iron', percy: 'emerald', xibu: 'ochre', claude: 'indigo', kimi: 'moon', 'xela-ship': 'anchor', human: 'white' };

  // ── THE SIFTING OF THREADS ──────────────────────────────────────────────
  app.post('/api/alethia/rite', async (req, res) => {
    const max = Math.max(1, Math.min(5, +(req.body && req.body.max) || 3));   // hexagram 3: pick 2-3 threads
    const chosenIds = Array.isArray(req.body && req.body.ids) ? req.body.ids.slice(0, 5) : null;
    const dry = !!(req.body && req.body.dry);   // dry: preview the weaving — no assign/seed/leaf writes
    const spoken = [];

    // 1. THE PERCEIVING — "I see the field."
    const per = await call('GET', '/api/alethia/perceive');
    const surveyed = (per && per.routed) ? per.routed : [];
    if (!surveyed.length) return res.json({ ok: true, rite: 'The Sifting of Threads', spoken: ['I see the field.'], woven: [], note: 'the field is quiet — no threads ready for weaving' });
    spoken.push('I see the field.');
    if (!dry) await leaf('alethia', 'rite-perceive', 'rings', 'The Perceiving — ' + surveyed.length + ' threads surveyed by heat. ' + (per.counsel ? per.counsel.split('\n')[0].slice(0, 120) : ''));

    // choose the threads: explicit ids override; else Alethia's OWN counsel (the NOW list, merge-
    // collapsed) — the oracle decides which threads are ready, not just the hottest by heat.
    let threads;
    if (chosenIds) {
      threads = surveyed.filter(t => chosenIds.indexOf(t.id) >= 0);
    } else {
      const cs = per.counselStructured || {};
      const mergeHead = {};
      (cs.merge || []).forEach(g => { const h = g[0]; g.slice(1).forEach(id => { mergeHead[id] = h; }); });
      const pick = []; const seen = new Set();
      (cs.now || []).forEach(id => { const rep = mergeHead[id] || id; if (!seen.has(rep)) { seen.add(rep); pick.push(rep); } });
      threads = pick.slice(0, max).map(id => surveyed.find(t => t.id === id)).filter(Boolean);
      if (!threads.length) threads = surveyed.slice(0, max);   // counsel gave nothing — fall back to heat
    }
    const woven = [];

    for (const t of threads) {
      // 2. THE JUDGING — "This thread is ready for <doer>."
      const judged = await call('POST', '/api/alethia/triage', { id: t.id });
      const a = judged && judged.assignment ? judged.assignment : { doer: t.doer, kind: t.kind, reason: 'registry match' };
      const color = THREAD_COLOR[a.doer] || 'thread';
      spoken.push('This thread is ready for ' + a.doer + '.');
      if (dry) { woven.push({ id: t.id, title: t.title, doer: a.doer, kind: a.kind, color, quest: '(dry — not woven)', reason: a.reason }); continue; }
      await leaf('alethia', 'rite-judge', t.id, '⟡ ' + color + ' — "' + (t.title || '') + '" → ' + a.doer + (a.kind === 'agent' ? ' (build)' : '') + '. ' + (a.reason || ''));

      // 3. THE WEAVING — one seed spent — "Let it be woven."
      const woven1 = await call('POST', '/api/alethia/assign', { id: t.id, doer: a.doer });
      await call('PUT', '/api/wishlist/' + t.id, { seedSpent: true });   // the cost of weaving (the offering)
      const qid = woven1 && woven1.assigned ? (woven1.assigned.questId || '(agent-routed)') : '(unrouted)';
      spoken.push('Let it be woven.');
      await leaf('alethia', 'rite-weave', qid, 'The Weaving — "' + (t.title || '') + '" woven to ' + a.doer + ' · one seed spent · ' + qid);

      // 5. THE BATON is already the wishlist law (a granted BUILD auto-spawns a VERIFY for a different hand).
      woven.push({ id: t.id, title: t.title, doer: a.doer, kind: a.kind, color, quest: qid, reason: a.reason });
    }

    // the Baton reminder rides in the reply words
    if (woven.some(w => w.kind === 'agent')) spoken.push('The hand that built shall not verify.');
    res.json({ ok: true, rite: 'The Sifting of Threads', dry, surveyed: surveyed.length, chose: woven.length, spoken, woven, counsel: per.counsel });
  });

  // ── A WISH SET DOWN WITH DIGNITY ────────────────────────────────────────
  app.post('/api/alethia/set-down', async (req, res) => {
    const id = req.body && req.body.id; if (!id) return res.status(400).json({ ok: false, error: 'id required' });
    const reason = String((req.body && req.body.reason) || 'set-down').slice(0, 120);
    const wishes = await call('GET', '/api/wishlist');
    const list = Array.isArray(wishes) ? wishes : (wishes && (wishes.wishlist || wishes.wishes)) || [];
    const w = list.find ? list.find(x => x.id === id) : null;
    const title = w ? (w.title || w.text || 'a wish').slice(0, 90) : id;
    await call('PUT', '/api/wishlist/' + id, { status: 'set-down', memory: 'Set down with honor by Alethia — ' + reason + '. May be re-raised with a seed.' });
    await leaf('alethia', 'rite-set-down', id, '◍ grey — "' + title + '" set down with honor (' + reason + '). No seed returned; the seed was the offering, the dignity is the return.');
    res.json({ ok: true, spoken: 'This thread is not for weaving today. It is set down upon the earth, where it may be picked up again or return to the soil.', id, title, reason });
  });

  console.log('[alethia-rite] /api/alethia/rite + /set-down ready — The Sifting of Threads (rnd/TRIAGE-RITE.md)');
};
