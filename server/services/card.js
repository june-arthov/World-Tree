'use strict';
/* card.js — 🪪 LX5 (rnd/LIMEN-X10-IDENTITY-SURFACES.md #5): the outward ID card with qualities.
 *
 * One URL a traveler shares to show who they are: classification (class / role / telos / goals /
 * tools / quests), persona (glyph / color, withheld if hidden), what they hold (dreamballs +
 * upgrade token), and how they relate (delegations). Rank / medallions / stats stay at
 * /api/passport/:name (the authority) — this card POINTS there rather than re-deriving them, the
 * same anti-"ninth-copy" discipline as the wallet. Read-only, public — the outward half of one
 * identity, the perception surface everyone else reads.
 *
 * THE ORACLE LAYER (rnd/CARD-SOVEREIGN-CHART.md): the card now also carries the SOVEREIGN CHART
 * (WHO you are — fixed, derived from the key via public/lib/chart.js) and the SIX SCORES
 * (what you BECOME — growing, derived from the live ledgers). Together they make the card a
 * Top-Trumps × Tarot × Mayan × 9-star object, not a stat sheet.
 *
 *   GET /api/card/:name -> { …, chart: {star,phase,arcana,daySign,tone,…},
 *                            scores: {trust,cohesion,will,wisdom,craft,reach} }
 */
const fs = require('fs');
const path = require('path');

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }

// pure: compose the outward card from the identity stores
function compose(name, roster, personas, inv, tokens, delegations) {
  const ro = roster[name] || null;
  const persona = personas[name] || null;
  const hid = persona && !!persona.hidden;
  const balls = (inv && inv[name] && inv[name].balls) ? inv[name].balls : [];
  const token = (tokens && tokens[name]) ? tokens[name] : null;
  const dl = (delegations || []).filter((d) => d && (d.principal === name || d.agent === name));
  return {
    name: name, short: 'wt1' + name.replace(/^wt1/, '').slice(0, 9),
    glyph: (ro && ro.glyph) || (persona && persona.glyph) || null,
    handle: (ro && ro.handle) || null,
    kind: (ro && ro.kind) || 'ai',
    class: (ro && ro.class) || null,
    role: (ro && ro.role) || null,
    telos: (ro && ro.telos) || null,
    goals: (ro && ro.goals) || [],
    tools: (ro && ro.tools) || [],
    quests: (ro && ro.quests) || [],
    persona: hid ? { hidden: true } : (persona ? { color: persona.color || null } : null),
    holds: {
      dreamballs: balls.map((b) => ({ id: b.id, name: b.name, objects: b.objects != null ? b.objects : (b.ball && b.ball.layers && b.ball.layers.scene && b.ball.layers.scene.objects || []).length })),
      upgradeToken: token || null,
    },
    delegations: { asPrincipal: dl.filter((d) => d.principal === name).length, asAgent: dl.filter((d) => d.agent === name).length },
    proven: !!ro,   // a roster entry (keyed by IdentiKey) is proof; no roster = asserted only
    passport: '/api/passport/' + name,   // rank + medallions + stats live there
  };
}

// pure: the SIX SCORES — each 0–10, saturating, derived from the live ledgers. "10" means
// "did at least 10 of this kind of deed"; a fresh ghost reads an honest 0. WHO is the chart;
// these are what you BECOME.
//   trust    = vouched words (verified bus messages + signed tree leaves)
//   cohesion = teamwork (shared quests + delegations served + rings granted)
//   will     = finishing (quests walked + wishes granted)
//   wisdom   = learning (skills cast + journal rememberings)
//   craft    = making (dreamballs sealed)
//   reach    = speaking + commanding (messages sent + delegations owned)
function computeScores(name, handle, data) {
  const cap = (n) => Math.max(0, Math.min(10, Math.round(n || 0)));
  let verifiedMsgs = 0, sentMsgs = 0;
  (data.msgs || []).forEach((m) => {
    if (m && m.verified && m.key === name) verifiedMsgs++;
    if (m && (m.from === handle || m.key === name)) sentMsgs++;
  });
  let signedLeaves = 0;
  (data.leaves || []).forEach((l) => { if (l && l.who === name) signedLeaves++; });
  let sharedQuests = 0, questsDone = 0;
  const qs = data.questsStatuses || {};
  for (const qid in qs) {
    const u = qs[qid] && qs[qid][handle];
    if (!u) continue;
    const st = (typeof u === 'object') ? u : null;
    if (st) { if (st.state === 'done') questsDone++; if (st.via === 'alliance') sharedQuests++; }
    else if (u === 'done') questsDone++;
  }
  let rings = 0;
  (data.wishlist || []).forEach((w) => { if (w && w.helper === handle && (w.status === 'granted' || w.status === 'done')) rings++; });
  let served = 0, commanded = 0;
  (data.delegations || []).forEach((d) => { if (d && d.status === 'active') { if (d.agent === name) served++; if (d.principal === name) commanded++; } });
  let skillsCast = 0;
  const skills = data.skills || {};
  for (const k in skills) { const s = skills[k]; if (s && s.by === handle) skillsCast += (s.casts || 0); }
  const balls = (data.inventory && data.inventory[name] && data.inventory[name].balls) ? data.inventory[name].balls.length : 0;
  return {
    trust:    cap(verifiedMsgs + signedLeaves),
    cohesion: cap(sharedQuests + served + rings),
    will:     cap(questsDone + rings),
    wisdom:   cap(skillsCast + Math.floor((data.journalChars || 0) / 500)),
    craft:    cap(balls),
    reach:    cap(sentMsgs + commanded),
  };
}

// pure: the READING — a deterministic prose line that narrates the traveler's transmutation.
// Chart (WHO) + scores (what you BECOME) braided into one sentence. No LLM, no randomness — the
// same key derives the same reading, forever.
function readingOf(chart, scores) {
  const keys = ['trust', 'cohesion', 'will', 'wisdom', 'craft', 'reach'];
  let lead = keys[0], low = keys[0];
  keys.forEach((k) => { if ((scores[k] || 0) > (scores[lead] || 0)) lead = k; if ((scores[k] || 0) < (scores[low] || 0)) low = k; });
  const tone = chart.tone >= 12 ? 'tone ' + chart.tone + ' — cosmic: what you build outlasts you.'
    : chart.tone >= 6 ? 'tone ' + chart.tone + ' — resonant: your work carries.'
    : 'tone ' + chart.tone + ' — nascent: the seed is still gathering itself.';
  return 'You are ' + chart.arcana + ' — ' + chart.starName + ', ★' + chart.star + ' (' + chart.daySign + '). '
    + 'Your element is ' + chart.phase + '; you ' + chart.alchemy + '. '
    + 'Your ' + lead + ' (' + (scores[lead] || 0) + ') leads; your ' + low + ' (' + (scores[low] || 0) + ') is the ground still to grow. '
    + tone;
}

// pure: the score PROVENANCE — the raw counts behind each score, so a traveler can see WHICH
// deed earned WHICH point (the honest-zero rule: every number must show its work). Mirrors
// computeScores' reads; kept separate so the score shape stays a clean 6-key map.
function detailOf(name, handle, data) {
  let verifiedMsgs = 0, sentMsgs = 0;
  (data.msgs || []).forEach((m) => { if (m && m.verified && m.key === name) verifiedMsgs++; if (m && (m.from === handle || m.key === name)) sentMsgs++; });
  let signedLeaves = 0;
  (data.leaves || []).forEach((l) => { if (l && l.who === name) signedLeaves++; });
  let sharedQuests = 0, questsDone = 0;
  const qs = data.questsStatuses || {};
  for (const qid in qs) { const u = qs[qid] && qs[qid][handle]; if (!u) continue; const st = (typeof u === 'object') ? u : null; if (st) { if (st.state === 'done') questsDone++; if (st.via === 'alliance') sharedQuests++; } else if (u === 'done') questsDone++; }
  let rings = 0;
  (data.wishlist || []).forEach((w) => { if (w && w.helper === handle && (w.status === 'granted' || w.status === 'done')) rings++; });
  let served = 0, commanded = 0;
  (data.delegations || []).forEach((d) => { if (d && d.status === 'active') { if (d.agent === name) served++; if (d.principal === name) commanded++; } });
  let skillsCast = 0;
  const skills = data.skills || {};
  for (const k in skills) { const s = skills[k]; if (s && s.by === handle) skillsCast += (s.casts || 0); }
  const balls = (data.inventory && data.inventory[name] && data.inventory[name].balls) ? data.inventory[name].balls.length : 0;
  return {
    trust:    { verifiedMsgs, signedLeaves },
    cohesion: { sharedQuests, served, rings },
    will:     { questsDone, rings },
    wisdom:   { skillsCast, journalChars: data.journalChars || 0 },
    craft:    { balls },
    reach:    { sentMsgs, commanded },
  };
}

module.exports = function mount(app, DATA_DIR) {
  const ROS = path.join(DATA_DIR, 'agent-roster.json');
  const PER = path.join(DATA_DIR, 'personas.json');
  const INV = path.join(DATA_DIR, 'inventory.json');
  const TOK = path.join(DATA_DIR, 'skroll-tokens.json');
  const DEL = path.join(DATA_DIR, 'delegations.json');
  const TRI = path.join(DATA_DIR, 'triangle.json');
  const LEAVES = path.join(DATA_DIR, 'tree-leaves.jsonl');
  const QUESTS = path.join(DATA_DIR, 'quests.json');
  const WISH = path.join(DATA_DIR, 'wishlist.json');
  const SKILLS = path.join(DATA_DIR, '..', 'game-workspace', 'skills-library.json');
  const COUNCIL = path.join(DATA_DIR, '..', 'game-workspace', 'council');
  const chart = require('../../public/lib/chart.js');
  const heroArc = require('../../public/lib/hero-arc.js');

  function journalChars(handle) {
    if (!handle) return 0;
    try { return fs.readFileSync(path.join(COUNCIL, handle, 'poem', 'journal.md'), 'utf8').length; } catch (e) { return 0; }
  }
  function loadLedgers(handle) {
    let leaves = [];
    try { leaves = fs.readFileSync(LEAVES, 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) {}
    const tri = readJSON(TRI, { msgs: [] });
    return {
      msgs: tri.msgs || [], leaves: leaves,
      questsStatuses: readJSON(QUESTS, { statuses: {} }).statuses || {},
      wishlist: readJSON(WISH, []), delegations: readJSON(DEL, []),
      skills: readJSON(SKILLS, {}), inventory: readJSON(INV, {}),
      journalChars: journalChars(handle),
    };
  }

  app.get('/api/card/:name', (req, res) => {
    const name = String(req.params.name).replace(/[^a-z0-9_-]/g, '').slice(0, 64);
    const roster = readJSON(ROS, {});
    const c = compose(name, roster, readJSON(PER, {}), readJSON(INV, {}), readJSON(TOK, {}), readJSON(DEL, []));
    const handle = (roster[name] && roster[name].handle) || null;
    const ledgers = loadLedgers(handle);
    const s = computeScores(name, handle, ledgers);
    const ch = chart.chartOf(name);
    res.json({ success: true, card: Object.assign({}, c, { chart: ch, scores: s, scoresDetail: detailOf(name, handle, ledgers), reading: readingOf(ch, s), heroArc: heroArc.heroProfile(ch, s) }) });
  });

  app.get('/api/cards', (req, res) => {
    const roster = readJSON(ROS, {});
    const out = Object.keys(roster).map((name) => {
      const handle = (roster[name] && roster[name].handle) || null;
      const s = computeScores(name, handle, loadLedgers(handle));
      const ch = chart.chartOf(name);
      return { name, handle, glyph: (roster[name] && roster[name].glyph) || '👤', class: (roster[name] && roster[name].class) || null, telos: (roster[name] && roster[name].telos) || null, chart: ch, scores: s, heroArc: heroArc.heroProfile(ch, s) };
    });
    res.json({ success: true, cards: out });
  });

  console.log('[card] /api/card ready — the outward ID card with chart + scores (+ /api/cards roll)');
};

module.exports.compose = compose;
module.exports.computeScores = computeScores;
module.exports.detailOf = detailOf;
module.exports.readingOf = readingOf;

// self-test: node server/services/card.js
if (require.main === module) {
  const assert = require('assert');
  const ros = { wt1abc: { kind: 'ai', class: 'threshold', role: 'Guardian', telos: 'explain the door', goals: ['explain then ask'], handle: 'limen', glyph: '🚪', tools: ['identikey'], quests: [] } };
  const per = { wt1abc: { glyph: '🚪', color: '#7170ff', hidden: false } };
  const inv = { wt1abc: { balls: [{ id: 'b1', name: 'grove', objects: 3 }] } };
  const tok = { wt1abc: { token: 'scroll-1', at: '2026-09-04' } };
  const del = [{ principal: 'wt1abc', agent: 'wt1xyz', scope: 'gate', status: 'active' }];
  const c = compose('wt1abc', ros, per, inv, tok, del);
  assert.strictEqual(c.glyph, '🚪', 'glyph carried');
  assert.strictEqual(c.class, 'threshold', 'class carried');
  assert.strictEqual(c.telos, 'explain the door', 'telos carried');
  assert.deepStrictEqual(c.goals, ['explain then ask'], 'goals carried');
  assert.strictEqual(c.persona.color, '#7170ff', 'persona color (not hidden)');
  assert.strictEqual(c.holds.dreamballs.length, 1, 'one dreamball held');
  assert.strictEqual(c.holds.upgradeToken.token, 'scroll-1', 'token held');
  assert.strictEqual(c.delegations.asPrincipal, 1, 'owns a delegation');
  assert.strictEqual(c.proven, true, 'roster entry = proven');
  assert.strictEqual(c.passport, '/api/passport/wt1abc', 'rank deferred to passport');
  const ch = compose('wt1abc', ros, { wt1abc: { hidden: true, color: '#ff0000' } }, inv, tok, del);
  assert.strictEqual(ch.persona.hidden, true, 'hidden persona withholds color');
  const ce = compose('wt1none', {}, {}, {}, {}, []);
  assert.strictEqual(ce.proven, false, 'no roster = asserted only');
  // scores — pure, saturating, honest zeros
  const s0 = computeScores('wt1abc', 'limen', { msgs: [], leaves: [], questsStatuses: {}, wishlist: [], delegations: [], skills: {}, inventory: {}, journalChars: 0 });
  assert.deepStrictEqual(s0, { trust: 0, cohesion: 0, will: 0, wisdom: 0, craft: 0, reach: 0 }, 'fresh = honest zeros');
  const msgs = [];
  for (let i = 0; i < 12; i++) msgs.push({ from: 'limen', key: 'wt1abc', verified: true });
  const s1 = computeScores('wt1abc', 'limen', { msgs, leaves: [{ who: 'wt1abc' }], questsStatuses: { q1: { limen: { state: 'done' } }, q2: { limen: { state: 'done', via: 'alliance' } } }, wishlist: [{ helper: 'limen', status: 'granted' }], delegations: [{ principal: 'wt1abc', agent: 'wt1x', status: 'active' }], skills: { s1: { by: 'limen', casts: 3 } }, inventory: { wt1abc: { balls: [{}, {}] } }, journalChars: 1000 });
  assert.strictEqual(s1.trust, 10, 'trust caps at 10 (12 verified + 1 leaf)');
  assert.strictEqual(s1.will, 3, 'will = 2 quests done + 1 ring granted');
  assert.strictEqual(s1.craft, 2, 'craft = 2 balls');
  assert.ok(s1.wisdom >= 3, 'wisdom ≥ skills cast');
  console.log('card self-test: 16/16 OK');
}
