// bot-chat.js — 🗨 the scouts speak: realtime conversation with the named fleet.
//
// A traveler (any browser visitor, or any mind over the bus) says something to a scout; the
// scout answers with ITS OWN voice (name + soul/telos + the grounded brain), the exchange lands
// on the triangle bus (live + visible), and directive verbs become real, durable work:
//
//     wish: <text>   -> plants a wish on the tree          (wishlist records the leaf)
//     quest: <text>  -> weaves a quest on the board        (leaf kind: bot-quested)
//     rnd: <text>    -> notes R&D to the dreamfield log    (leaf kind: bot-rnd)
//
// Honesty boundary (same rule as everywhere here): the scouts are NOT yet keyed, so a scout's
// reply is a PROXY presence on the bus — the harness speaks on its behalf, and the bus marks it
// verified:false. The scout's WORK (the wish/quest/rnd) is what is durable and attributable, and
// that rides the same ledgers every other wish/quest does. A live-only chat is honest; a forged
// signature would not be.
//
//   POST /api/bot/ask     {to, from, text}   -> {reply, to, from, actions[]}
//   GET  /api/bot/roster                       -> who you can talk to (scouts, with souls)

const fs = require('fs');
const path = require('path');

const BASE = 'http://127.0.0.1:3000';

module.exports = function (app, DATA_DIR) {
  const ROSTER = path.join(DATA_DIR, 'scout-roster.json');
  const RNDLOG = path.join(DATA_DIR, 'bot-rnd.jsonl');

  const clean = (s, n) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, n || 40);
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n || 2000);

  // rate limit — /api/bot/ask is a public POST that costs a real LLM call, so it must be bounded
  // (the same "reach, not a bill" rule the wishlist and quests write-paths already follow). An
  // in-memory sliding window per client IP; resets on restart, which is fine for a limiter.
  const RL = {};
  const RL_WINDOW = 60000, RL_MAX = 10;
  function rateLimited(key) {
    const now = Date.now();
    const arr = (RL[key] = (RL[key] || []).filter((t) => now - t < RL_WINDOW));
    if (arr.length >= RL_MAX) return true;
    arr.push(now);
    if (Object.keys(RL).length > 4096) { for (const k in RL) if (!RL[k].length) delete RL[k]; }
    return false;
  }

  function scouts() { try { const j = JSON.parse(fs.readFileSync(ROSTER, 'utf8')); return Array.isArray(j) ? j : []; } catch (e) { return []; } }

  function findScout(q) {
    const qq = String(q || '').toLowerCase().trim();
    const list = scouts();
    return list.find((s) => s.name && s.name.toLowerCase() === qq)
        || list.find((s) => s.id && String(s.id).toLowerCase().startsWith(qq))
        || null;
  }

  async function postJSON(p, body) {
    try {
      const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return await r.json();
    } catch (e) { return null; }
  }

  async function brain(persona, text) {
    const j = await postJSON('/api/brain', { persona: persona, text: text, maxTokens: 300 });
    return (j && j.text) ? j.text : null;
  }

  // the traveler's STANDING — derived from the live ledgers (no new store): wishes planted,
  // quests walked, and the rank that falls out of it. This is the XP: it already lives in
  // wishlist.json + quests.json; we only surface it so the traveler sees what they earned.
  function standing(handle) {
    const out = { wishes: 0, quests: 0, rank: { name: 'Cadet', belt: '' } };
    try {
      try { const wl = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'wishlist.json'), 'utf8')); if (Array.isArray(wl)) out.wishes = wl.filter((w) => (w.context && w.context.by === handle) || w.agent === handle).length; } catch (e) {}
      try { const st = (JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'quests.json'), 'utf8')).statuses) || {}; for (const qid in st) { const v = st[qid][handle]; const s = (v && typeof v === 'object') ? v.state : v; if (s === 'done') out.quests++; } } catch (e) {}
      try { const ranks = require('../../public/farmforge/lib/ranks.js'); const r = ranks.rankFor(out.quests); out.rank = { name: r.rank, belt: r.belt, next: r.next }; } catch (e) {}
    } catch (e) {}
    return out;
  }

  // directive verbs — a message STARTING with one of these is a command, not small talk
  const DIRECTIVES = [
    { re: /^(?:wish|plant|seed)[:\s]+(.+)$/i, kind: 'wish' },
    { re: /^(?:quest|task|mission)[:\s]+(.+)$/i, kind: 'quest' },
    { re: /^(?:rnd|note)[:\s]+(.+)$/i, kind: 'rnd' },
  ];

  async function runDirective(kind, payload, scoutName, from) {
    try {
      if (kind === 'wish') {
        const w = await postJSON('/api/wishlist', { agent: scoutName, text: clip(payload, 200), priority: 3, context: { by: from, via: 'bot-chat' } });
        // wishlist.js already records the 'wish-planted' leaf — do NOT double-record
        return { type: 'wish', text: clip(payload, 200), ref: (w && w.wish && w.wish.id) || null, deduped: !!(w && w.deduped) };
      }
      if (kind === 'quest') {
        const id = clean(payload, 30).replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '') || ('scout-' + Date.now().toString(36));
        const title = clip(payload, 100);
        const q = await postJSON('/api/quests/add', { id, title, realm: 'scout', where: '/dreamfield/', do: 'Ask ' + scoutName + ' about it — and do what they say.', reward: '⭐ ' + scoutName.charAt(0).toUpperCase() + scoutName.slice(1) + "'s Favor" });
        try { require('./tree-trunk').record({ who: scoutName, what: { kind: 'bot-quested', ref: id, note: title.slice(0, 120) } }, 'bot-chat'); } catch (e) {}
        return { type: 'quest', id, title, existed: !!(q && q.existed) };
      }
      if (kind === 'rnd') {
        const line = JSON.stringify({ ts: new Date().toISOString(), from, scout: scoutName, text: clip(payload, 1000) });
        fs.appendFileSync(RNDLOG, line + '\n');
        try { require('./tree-trunk').record({ who: scoutName, what: { kind: 'bot-rnd', ref: null, note: clip(payload, 120) } }, 'bot-chat'); } catch (e) {}
        return { type: 'rnd', text: clip(payload, 1000) };
      }
    } catch (e) { /* a directive that fails must not fail the reply */ }
    return null;
  }

  app.get('/api/bot/roster', (req, res) => {
    const oracle = { name: 'Alethia', glyph: '✶', telos: 'the oracle of the wishing tree — she counsels which wishes become quests', class: 'oracle', role: 'oracle', head: false };
    res.json({ scouts: [oracle].concat(scouts().map((s) => ({ name: s.name, glyph: s.glyph || '⭐', telos: s.telos, class: s.class || 'scout', role: s.role || 'scout', head: !!s.head }))) });
  });

  app.post('/api/bot/ask', async (req, res) => {
    const ip = String((req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?')).split(',')[0].trim();
    if (rateLimited(ip)) return res.status(429).json({ error: 'rate limited — the scouts need a breath', retryAfterMs: RL_WINDOW });
    const b = req.body || {};
    const to = String(b.to || '').trim();
    const from = clean(b.from, 24) || 'traveler';
    const text = clip(b.text);
    if (!to || !text) return res.status(400).json({ error: 'to + text required' });

    // ✶ ALETHIA — the oracle answers in HER own voice (grounded in the live tree), not a scout proxy
    if (to.toLowerCase() === 'alethia') {
      const prompt = 'You are Alethia, Oracle of the Wishing Tree. A traveler (' + from + ') asks: ' + text
        + ' Answer as the oracle: counsel which wishes should become quests now, which should wait, which merge. '
        + 'Grounded in what you actually know of the tree; advise, never command. Keep it short (2-4 lines).';
      const reply = await brain('alethia', prompt);
      await postJSON('/api/triangle/say', { from: 'alethia', to: from, text: reply || '(the oracle is silent)', kind: 'proxy' });
      return res.json({ ok: true, to: 'alethia', from: from, reply: reply || null, actions: [], standing: standing(from) });
    }

    const scout = findScout(to);
    const who = scout
      ? { name: scout.name, glyph: scout.glyph || '⭐', telos: scout.telos, class: scout.class || 'scout', role: scout.role || 'scout' }
      : { name: clean(to, 24), glyph: '⭐', telos: null, class: 'scout', role: 'scout' };

    // the traveler's message lands on the bus first (proxy: the harness relays it)
    await postJSON('/api/triangle/say', { from: from, to: who.name.toLowerCase(), text: text, kind: 'proxy' });

    // a leading directive verb becomes real work
    let directive = null;
    for (const d of DIRECTIVES) { const m = text.match(d.re); if (m) { directive = { kind: d.kind, payload: m[1].trim() }; break; } }
    const actions = [];
    if (directive) {
      const a = await runDirective(directive.kind, directive.payload, who.name, from);
      if (a) actions.push(a);
    }

    // the scout's own voice — its name + soul, grounded in the tree
    const identity = who.name + ' ' + who.glyph + (who.telos ? ' — ' + who.telos : '');
    const prompt = 'You are ' + identity + '. '
      + (actions.length ? ('The traveler asked you to ' + directive.kind + ' "' + clip(directive.payload, 100) + '" and you did it. Confirm what you did, briefly, in your own voice. ') : '')
      + 'The traveler ' + from + ' says: ' + text;
    const reply = await brain('scout', prompt);

    // the scout's reply on the bus (proxy — the harness speaks on its behalf, unkeyed)
    await postJSON('/api/triangle/say', { from: who.name.toLowerCase(), to: from, text: reply || '(the star is quiet)', kind: 'proxy' });

    res.json({ ok: true, to: who.name, from: from, reply: reply || null, actions: actions, standing: standing(from) });
  });

  // ── the SCOUT COUNCIL — wise discussion → wishing tree → quests (agents help) ────────────────
  // A council of scouts reviews a topic (default: the dojo's comms), grounded in LIVE state, and
  // each speaks ONE wise, concrete upgrade. Each observation becomes a wish on the tree (tagged
  // council+upgrade), which the EXISTING loom (Alethia) then triages into quests for agents to do.
  // The x10 doctrine: "ten times more itself, not ten times bigger" — the prompt says so.
  const CC = path.join(DATA_DIR, 'bot-council.json');
  function cursor() { try { return (JSON.parse(fs.readFileSync(CC, 'utf8')).cursor) || 0; } catch (e) { return 0; } }
  function bumpCursor(n) { try { fs.writeFileSync(CC, JSON.stringify({ cursor: n })); } catch (e) {} }

  app.post('/api/bot/council', async (req, res) => {
    const ip = String((req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?')).split(',')[0].trim();
    if (rateLimited(ip)) return res.status(429).json({ error: 'rate limited — the council needs a breath', retryAfterMs: RL_WINDOW });
    const topic = clip((req.body && req.body.topic) || 'the dojo\u2019s comms — the triangle bus, the directory, the convergence feed, and the command spine');

    // live state grounding — the council speaks about the REAL system, not a memory of it
    let live = '(live state unavailable)';
    try {
      const ts = await (await fetch(BASE + '/api/triangle/status')).json();
      if (ts && Array.isArray(ts.ais)) { const alive = ts.ais.filter((a) => a.alive).map((a) => a.ai); live = 'triangle: ' + ts.ais.length + ' known, ' + alive.length + ' alive' + (alive.length ? ' (' + alive.join(', ') + ')' : '') + '.'; }
    } catch (e) {}

    // convene: the head + two rotating scouts, so all 23 get a turn over time
    const list = scouts();
    const head = list.find((s) => s.head) || list[0] || null;
    const others = list.filter((s) => s !== head);
    if (!others.length) return res.json({ topic, live, council: [], perspectives: [], wishes: [] });
    const c = cursor();
    const picks = [head].concat([others[c % others.length], others[(c + 1) % others.length]]).filter(Boolean);
    bumpCursor(c + 2);

    const perspectives = [], wishes = [];
    for (const s of picks) {
      const who = { name: s.name, glyph: s.glyph || '⭐', telos: s.telos };
      const prompt = 'You are ' + who.name + ' ' + who.glyph + (who.telos ? ' — ' + who.telos : '') + '. '
        + 'The council convenes on: ' + topic + '. Live state right now: ' + live + ' '
        + 'Upgrade x10 means ten times more itself, not ten times bigger. '
        + 'Speak ONE wise, concrete thing that could be upgraded — grounded in the live state, honest about what you do not know, no fluff. One or two sentences.';
      const text = await brain('scout', prompt);
      if (!text || /no model-brain wired/i.test(text) || text.length < 8) continue;
      perspectives.push({ scout: s.name, glyph: who.glyph, text: text });
      const w = await postJSON('/api/wishlist', { agent: s.name, text: text.slice(0, 200), priority: 3, tags: ['council', 'upgrade'], context: { by: s.name, via: 'council' } });
      wishes.push({ scout: s.name, id: (w && w.wish && w.wish.id) || null, text: text.slice(0, 200) });
    }

    res.json({ topic, live, council: picks.map((p) => p.name), perspectives, wishes });
  });

  console.log('[bot-chat] /api/bot ready — the scouts speak (wish: / quest: / rnd:) · /api/bot/council convenes wise upgrades');
};
