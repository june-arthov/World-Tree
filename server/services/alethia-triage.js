// alethia-triage.js — ALETHIA'S LOOM: perceive wishes → judge → ROUTE each to its doer.
// Makes her CONTRACT real (game-workspace/council/alethia/CONTRACT.md): until now she only sealed
// already-granted wishes; classification was algorithmic (classify.js) and routing was manual/absent
// (only DrXR auto-picked up hand-tagged 'drxr' wishes). This gives her genuine perception + a
// judgment→assignment brain that connects wishes to AI agents, humans, and the quest board.
//
//   GET  /api/alethia/perceive            → she reads the pending board, counsels promote-NOW/wait/merge
//   POST /api/alethia/triage   {id|text}  → one wish → a structured ASSIGNMENT (doer, kind, reason, quest?)
//   POST /api/alethia/assign   {id, doer?}→ APPLY it: tag for an agent's pickup, OR mint a quest (human/quest)
//
// Design: a deterministic SKILLS REGISTRY is the backbone (works keyless, instant); Alethia's LLM
// adds nuance + the human-readable reason (and may override). Pure HTTP orchestrator — it reads and
// writes ONLY through the existing wishlist/quests/brain routes, so there is no shared-state clobber.
'use strict';
const http = require('http');
const classify = require('../lib/classify');
const { defineSignature } = require('../lib/signature');
const { breaker } = require('../lib/self-call');
// circuit-broken self-HTTP: alethia's loom calls /api/wishlist, /api/brain, /api/triangle —
// under event-loop load these pile up and amplify the congestion. Fail fast instead.
const _selfCall = breaker({ timeout: 8000, cooldown: 30000, threshold: 3 });

// The declared contract for the routing call below — was a hand-rolled "DOER: ...\nWHY: ..."
// prompt string parsed by two one-off regexes (server/lib/signature.js's own header explains why
// that's worth formalizing once instead of leaving every future LLM call to reinvent it).
const ROUTE_SIG = defineSignature({
  name: 'route-wish',
  inputs: [{ name: 'roster', desc: 'the skills roster, one doer per line' }, { name: 'wish', desc: 'the wish text plus its auto-classified realm and registry suggestion' }],
  outputs: [{ name: 'doer', desc: 'one id from the roster' }, { name: 'why', desc: 'one short sentence' }],
  instructions: 'Route this wish to exactly ONE doer.',
});

// Additive, not a replacement: perceive()'s free-prose counsel stays exactly as it was (humans
// read it as-is). This just also asks for a machine-readable trailer so a future tool (a
// quest-auto-promoter, a dashboard) can act on her judgment without an LLM re-parsing prose.
// If she drops the trailer, PERCEIVE_SIG.parse() reports it missing and the caller gets null,
// not a guess.
const PERCEIVE_SIG = defineSignature({
  name: 'perceive-counsel',
  outputs: [
    { name: 'now', desc: 'comma-separated wish numbers to promote to quests now, or none' },
    { name: 'wait', desc: 'comma-separated wish numbers to leave pending, or none' },
    { name: 'merge', desc: 'wish numbers that are the same thread, groups separated by ; e.g. 4+13+14, or none' },
  ],
});

// ── THE SKILLS REGISTRY — who does what. The "how to assign" knowledge, as data. ──
// Ordered most-specific → general; scoring picks the strongest match, ties break by order.
const DOERS = [
  { id: 'drxr', kind: 'agent', glyph: '🩺', skill: 'render / performance / XR / engine / shaders / geometry / LOD',
    rx: /\b(render|perf(ormance)?|fps|gpu|webgpu|shader|nanite|lod|occlus\w*|cull\w*|\bxr\b|\bvr\b|geometr\w+|optimiz\w+|framerate|draw ?calls?|shadow|post-?process\w*|camera ?fx|foveat\w+)\b/i,
    tags: ['drxr', 'engineer'] },   // council-engineer.js auto-picks these up
  { id: 'merlin', kind: 'agent', glyph: '🧙', skill: 'Blender / DCC / 3D asset pipeline / import-export / rigging / desktop',
    rx: /\b(blender|\bdcc\b|fbx|iclone|cc4|cc5|bleevr|desktop|bake\w*|texture|\buv\b|mesh import|pipeline|glb export|rig(ging)?|armature|live ?link)\b/i, tags: ['merlin'] },
  { id: 'xela-ship', kind: 'agent', glyph: '⚓', skill: 'dreamfield / navigation / GPS / stations / wiring / missions / field commons',
    rx: /(dreamfield|dreamball|field|gps|triangulat|compass|navigat|station|wiring|canvas|beacon|helm|108|anchor.?earth|orbit)/i,
    tags: ['xela-ship', 'navigator'] },   // ⚓ the first vessel — ship-wishes route home to her
  { id: 'percy', kind: 'agent', glyph: '🐝', skill: 'perception / QA / taste / UX-feel / vision / diagnosis',
    rx: /\b(perceiv\w+|percy|taste|\bux\b|\bqa\b|vision|diagnos\w+|\bscan\b|inspect|review|health|feel|watch)\b/i, tags: ['percy'] },
  { id: 'xibu', kind: 'agent', glyph: '🐕', skill: 'teaching / onboarding / lore / soul / community / quest design',
    rx: /\b(teach\w*|onboard\w*|guide|tutorial|first-?build|lore|mythos|story|soul|communit\w+|kindness|welcome|quest ?design|academy|cadet)\b/i, tags: ['xibu'] },
  // 🚪 Limen — the identity/onboarding TECHNICAL layer specifically (IdentiKey/Hypersigil/Mirror/
  // Passport), distinct from Xibu's teaching/lore/community sense of "onboarding" above.
  { id: 'limen', kind: 'agent', glyph: '🚪', skill: 'IdentiKey / Hypersigil / the Mirror / the Threshold / Passport / sign-up-sign-in flow',
    rx: /\b(identikey|hypersigil|the ?threshold|unconceal\w*|the ?mirror|passport|sign-?up|sign-?in|forg(e|ing) (a |my |your )?(identity|hypersigil)|wt1[a-z2-7]+)\b/i,
    tags: ['limen'] },
  // HUMAN — genuinely can't/shouldn't be an AI: real-world art calls, decisions, on-device VR testing.
  { id: 'human', kind: 'human', glyph: '🧑', skill: 'art direction / taste calls / real-world decisions / on-headset VR testing',
    rx: /\b(art ?direction|aesthetic|which look|design decision|decide|choose between|headset|on ?device|real hardware|hardware test|record (a )?video|take a photo|money|payment|legal|policy)\b/i, tags: [] },
  { id: 'claude', kind: 'agent', glyph: '🌳', skill: 'general dev / infra / security / server / refactor / bugfix',
    rx: /\b(server|infra\w*|deploy|auth|secur\w+|\bapi\b|endpoint|refactor|cleanup|\bbug\b|\bfix\b|classif\w+|consolidat\w+|module|script|migrat\w+)\b/i, tags: ['claude', 'engineer'] },
  { id: 'kimi', kind: 'agent', glyph: '🌙', skill: 'game dev / gameplay systems / mechanics / prototyping / player-feel / juice / level design',
    rx: /(game(play)?|mechanic\w*|level ?design|player|entity|npc|physics|movement|controls|prototyp\w+|game ?loop|throwable|puzzle|combat|score|reward|quest ?mechanic|juice|feel|progression|spawn\w*|pickup|power-?up)/i, tags: ['kimi', 'gamedev'] },
  { id: 'alethia', kind: 'agent', glyph: '✶', skill: 'judging / merging / prioritizing wishes (meta-curation)',
    rx: /\b(prioritiz\w+|\bmerge\b|dedup\w*|curat\w+|adjudicat\w+|quest board|triage|which wishes)\b/i, tags: ['alethia'] },
];
const DEFAULT_DOER = DOERS.find(d => d.id === 'claude');
const byId = (id) => DOERS.find(d => d.id === id) || null;

// a8r — bound the public LLM surface: cache perceive (it's a whole-board LLM call) + per-IP throttle
// the LLM endpoints, so a hammered public route can't drain tokens. (Date.now is available in Node.)
const PERCEIVE_TTL = 60000;   // 60s — the board doesn't change faster than that meaningfully
const LLM_MIN_GAP = 8000;     // 8s per IP between LLM-firing calls
let _perceiveCache = { at: 0, body: null };
const _lastLLM = new Map();
function ipOf(req) { return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'local'; }
function throttled(req) { const ip = ipOf(req), now = Date.now(), last = _lastLLM.get(ip) || 0; if (now - last < LLM_MIN_GAP) return true; _lastLLM.set(ip, now);
  if (_lastLLM.size > 500) { for (const [k, t] of _lastLLM) if (now - t > 60000) _lastLLM.delete(k); } return false; }

function scoreDoers(blob) {
  const b = String(blob || '');
  return DOERS
    .map(d => ({ d, n: (b.match(new RegExp(d.rx.source, 'gi')) || []).length }))
    .filter(x => x.n > 0)
    .sort((a, b2) => b2.n - a.n);
}
function bestDoer(blob) { const s = scoreDoers(blob); return s.length ? s[0].d : DEFAULT_DOER; }

// realm → a sensible reward glyph line for a minted quest
function rewardFor(realm) {
  const R = { cartograph: '🗺 Cartographer', wayfare: '🚂 Wayfarer', fellowship: '🤝 Fellow', forge: '🎨 Maker',
    dreamfield: '🔮 Dreamer', sifu: '🐕 Storykeeper', foundation: '🔧 Keeper' };
  return R[realm] || '✅ Verified';
}

// ── tiny localhost HTTP helpers (single source of truth stays wishlist.js in-memory) ──
function call(method, path, body) {
  return _selfCall(path, method, body);
}
const getWishes = async () => ((await call('GET', '/api/wishlist')) || {}).wishes || [];
async function askAlethia(text, maxTokens) {
  const r = await call('POST', '/api/brain', { persona: 'alethia', text, maxTokens: maxTokens || 200 });
  return (r && r.text) || null;
}

// ── the judgment: registry backbone + Alethia's nuance ──
function registryAssignment(wish) {
  const blob = ((wish.title || '') + ' ' + (wish.text || '') + ' ' + (wish.tags || []).join(' ')).trim();
  const realm = wish.realm || (classify.enrich(Object.assign({}, wish), Date.now()).realm) || 'foundation';
  const doer = bestDoer(blob);
  const a = { wishId: wish.id, doer: doer.id, kind: doer.kind, glyph: doer.glyph, skill: doer.skill,
    tags: doer.tags.slice(), realm, source: 'registry' };
  if (doer.kind === 'human' || doer.kind === 'quest') {
    a.quest = { realm, title: (wish.title || wish.text || 'a wish').slice(0, 90),
      where: (wish.context && wish.context.scape) ? ('/' + wish.context.scape + '/') : '',
      do: (wish.text || '').slice(0, 280), reward: rewardFor(realm),
      target: doer.kind === 'human' ? 'tribe' : undefined, minRank: doer.kind === 'human' ? 'Scout' : undefined };
  }
  return a;
}

// Map Alethia's trailer numbers (positions in `top`, 1-indexed) back to real wish ids, so a
// caller never renumbers anything. Splits on comma AND "+" (a merged thread "8+9+10" inside
// NOW/WAIT), dedupes, and bounds to the list length.
function idsFor(numStr, top) {
  if (!numStr || /^none$/i.test(numStr.trim())) return [];
  const ids = [];
  numStr.split(/[,+]/).forEach((s) => { const n = parseInt(s.trim(), 10); if (n >= 1 && n <= top.length) ids.push(top[n - 1].id); });
  return Array.from(new Set(ids));
}

// The perceive core — shared by the read-only GET route and the promote (write) route so both
// act on the SAME judgment, not two different LLM calls.
async function perceiveNow() {
  const wishes = (await getWishes()).filter(w => w.status === 'pending' && !w.seed);
  const top = wishes.sort((a, b) => (b.heat || 0) - (a.heat || 0)).slice(0, 14);
  const routed = top.map(w => { const a = registryAssignment(w); return { id: w.id, title: (w.title || w.text || '').slice(0, 70), realm: a.realm, heat: w.heat || 0, doer: a.doer, kind: a.kind }; });
  const list = top.map((w, i) => (i + 1) + '. [' + registryAssignment(w).realm + '] ' + (w.title || w.text || '').slice(0, 80)).join('\n');
  const counsel = await askAlethia(
    'You are perceiving the wishing tree. Here are the top pending wishes by heat:\n' + list +
    '\n\nCounsel the field in 4-6 short lines: which 2-3 should become quests NOW, which should WAIT, and any that should MERGE (name the numbers). Advise, do not command.' +
    '\n\nThen, on new lines at the very end, ALSO give a machine-readable summary in exactly this shape:\n' +
    'NOW: <comma-separated numbers, or none>\nWAIT: <comma-separated numbers, or none>\nMERGE: <numbers, groups joined with +, groups separated by ;, or none>', 320);
  let counselStructured = null;
  if (counsel) {
    const parsed = PERCEIVE_SIG.parse(counsel);
    // Tolerate a missing field: Alethia omits MERGE entirely when there's nothing to merge, and
    // the strict `ok` flag (all outputs present) would otherwise drop the WHOLE structured read.
    if (parsed.fields.now !== undefined || parsed.fields.wait !== undefined || parsed.fields.merge !== undefined) {
      const nowIds = idsFor(parsed.fields.now, top);
      const waitIds = idsFor(parsed.fields.wait, top).filter((id) => nowIds.indexOf(id) < 0);   // never both NOW and WAIT
      counselStructured = {
        now: nowIds,
        wait: waitIds,
        merge: String(parsed.fields.merge || '').split(';').map((g) => idsFor(g, top)).filter((g) => g.length > 1),
      };
    }
  }
  return { counsel, counselStructured, pending: wishes.length, routed };
}

module.exports = function (app) {
  // ── GET /api/alethia/perceive — she reads the board and counsels (her real contract duty) ──
  app.get('/api/alethia/perceive', async (req, res) => {
    const now = Date.now();
    if (_perceiveCache.body && now - _perceiveCache.at < PERCEIVE_TTL) return res.json(Object.assign({}, _perceiveCache.body, { cached: true }));
    const p = await perceiveNow();
    const body = { ok: true, counsel: p.counsel || '(no brain wired — showing registry routing only)', counselStructured: p.counselStructured, pending: p.pending, routed: p.routed };
    res.json(body);
    _perceiveCache = { at: now, body };
  });

  // ── POST /api/alethia/promote {dry?} — THE AUTO-PROMOTER ──
  // Turns Alethia's counsel into action: takes the perceive now-list (merge groups collapsed to
  // one representative per thread) and APPLIES each via assign — mint a quest for human/quest
  // doers, tag for agent pickup. Merged-away members get a provenance note + status quest so a
  // broken-thread merge becomes ONE quest, not N. {dry:true} reports what WOULD happen, no writes.
  // Bounded by design: a triggered endpoint, not a cron — the field decides when to act on her word.
  app.post('/api/alethia/promote', async (req, res) => {
    const dry = !!(req.body && req.body.dry);
    const p = await perceiveNow();   // fresh judgment (same call the read-only route shares)
    const s = p.counselStructured;
    if (!s || !(s.now && s.now.length)) return res.json({ ok: false, error: 'no structured NOW counsel — nothing to promote (Alethia may have dropped her trailer)' });

    const mergeHead = {};   // member id → representative (first of its group)
    (s.merge || []).forEach((group) => { const head = group[0]; group.slice(1).forEach((id) => { mergeHead[id] = head; }); });
    // A merged thread promotes its HEAD once. Alethia may name a member (not the head) in NOW —
    // e.g. "NOW: 4, 6, 10" with "MERGE: 8+9+10" means promote 4, 6 and the 8-9-10 thread as one —
    // so map each now-id to its head and dedupe, rather than silently dropping the thread.
    const toPromote = [];
    const seen = new Set();
    (s.now || []).forEach((id) => { const rep = mergeHead[id] || id; if (!seen.has(rep)) { seen.add(rep); toPromote.push(rep); } });
    const mergedAway = Object.keys(mergeHead);

    const promoted = [];
    const skipped = [];
    for (const id of toPromote) {
      const wish = (await getWishes()).find(w => w.id === id);
      if (!wish || wish.status !== 'pending') { skipped.push({ id, reason: !wish ? 'gone' : 'not pending (' + wish.status + ')' }); continue; }
      const a = registryAssignment(wish);
      if (dry) { promoted.push({ id, doer: a.doer, kind: a.kind, title: (wish.title || wish.text || '').slice(0, 60) }); continue; }
      const r = await call('POST', '/api/alethia/assign', { id });
      promoted.push({ id, doer: a.doer, kind: a.kind, assigned: !!(r && r.assigned), questId: r && r.assigned && r.assigned.questId });
    }
    const merged = mergedAway.map((id) => ({ id, into: mergeHead[id] }));
    if (!dry) {
      for (const id of mergedAway) {
        await call('PUT', '/api/wishlist/' + id, { status: 'quest', memory: 'Alethia merged this thread into ' + mergeHead[id] + ' — one quest, not two.' });
      }
    }
    res.json({ ok: true, dry, promoted, merged, skipped, counselTail: (p.counsel || '').split('\n').slice(-3) });
  });

  // ── POST /api/alethia/triage {id} | {text} — one wish → a structured assignment ──
  app.post('/api/alethia/triage', async (req, res) => {
    let wish;
    if (req.body && req.body.id) { wish = (await getWishes()).find(w => w.id === req.body.id); if (!wish) return res.status(404).json({ error: 'no such wish' }); }
    else if (req.body && req.body.text) { wish = classify.enrich({ id: 'adhoc', text: String(req.body.text).slice(0, 400), title: '', tags: [] }, Date.now()); }
    else return res.status(400).json({ error: 'id or text required' });

    const assignment = registryAssignment(wish);
    // Alethia may confirm or override the doer + gives the reason (parsed leniently; registry is the floor)
    const roster = DOERS.map(d => d.id + ' — ' + d.skill).join('\n');
    const reply = throttled(req) ? null : await askAlethia(   // a8r — per-IP LLM throttle; falls back to registry
      ROUTE_SIG.prompt({
        roster,
        wish: (wish.text || wish.title || '').slice(0, 300) + ' (auto-classified realm: ' + assignment.realm + '; registry suggests: ' + assignment.doer + ')',
      }), 120);
    if (reply) {
      const parsed = ROUTE_SIG.parse(reply);
      const picked = parsed.fields.doer && byId(String(parsed.fields.doer).toLowerCase());
      if (picked) { assignment.doer = picked.id; assignment.kind = picked.kind; assignment.glyph = picked.glyph; assignment.skill = picked.skill; assignment.tags = picked.tags.slice(); assignment.source = 'alethia';
        if ((picked.kind === 'human' || picked.kind === 'quest') && !assignment.quest) {
          assignment.quest = { realm: assignment.realm, title: (wish.title || wish.text || 'a wish').slice(0, 90),
            where: (wish.context && wish.context.scape) ? ('/' + wish.context.scape + '/') : '',
            do: (wish.text || '').slice(0, 280), reward: rewardFor(assignment.realm),
            target: picked.kind === 'human' ? 'tribe' : undefined, minRank: picked.kind === 'human' ? 'Scout' : undefined };
        }
      }
      // a field the model dropped is reported, not silently swallowed — visible on the wire for
      // whoever's debugging a bad route, instead of disappearing into a "why: <the whole reply>" guess.
      assignment.reason = parsed.fields.why || (parsed.missing.length ? '(alethia omitted: ' + parsed.missing.join(', ') + ') ' + reply.slice(0, 160) : reply.slice(0, 200));
    } else assignment.reason = 'registry match on: ' + assignment.skill;
    res.json({ ok: true, assignment });
  });

  // ── POST /api/alethia/assign {id, doer?} — APPLY: tag for an agent, or MINT a quest (human/quest) ──
  app.post('/api/alethia/assign', async (req, res) => {
    const id = req.body && req.body.id; if (!id) return res.status(400).json({ error: 'id required' });
    const wish = (await getWishes()).find(w => w.id === id); if (!wish) return res.status(404).json({ error: 'no such wish' });
    const doer = byId((req.body && req.body.doer)) || bestDoer(((wish.title || '') + ' ' + (wish.text || '') + ' ' + (wish.tags || []).join(' ')));
    const realm = wish.realm || 'foundation';

    if (doer.kind === 'agent') {
      // route to an AI agent: merge its pickup tags so the existing loops (council-engineer for drxr) act
      const tags = Array.from(new Set([].concat(wish.tags || [], doer.tags))).slice(0, 12);
      const put = await call('PUT', '/api/wishlist/' + id, { tags, assignedTo: doer.id, status: 'pending' });
      // announce on the triangle so the agent (and the tribe) sees the hand-off
      await call('POST', '/api/triangle/say', { from: 'alethia', to: doer.id, type: 'task', text: '✶ Routed a wish to you (' + doer.glyph + ' ' + doer.id + '): "' + (wish.text || wish.title || '').slice(0, 140) + '"' });
      return res.json({ ok: !!put, assigned: { wishId: id, doer: doer.id, kind: 'agent', tags } });
    }
    // human / quest → MINT a quest on the real board + link provenance both ways (the wish→quest lane, CW1/SL5)
    const qid = ('wq-' + id.replace(/[^a-z0-9]/gi, '').slice(-10) + '-' + realm).toLowerCase().slice(0, 40);
    const quest = { id: qid, realm, title: (wish.title || wish.text || 'a wish').slice(0, 90),
      where: (wish.context && wish.context.scape) ? ('/' + wish.context.scape + '/') : '', do: (wish.text || '').slice(0, 280),
      reward: rewardFor(realm), wishId: id };
    if (doer.kind === 'human') { quest.target = 'tribe'; quest.minRank = (req.body && req.body.minRank) || 'Scout'; }
    const added = await call('POST', '/api/quests/add', quest);
    // link back on the wish + a memory line (provenance)
    await call('PUT', '/api/wishlist/' + id, { status: 'quest', memory: 'Alethia wove this into a ' + (doer.kind === 'human' ? 'rank-gated ' : '') + 'quest (' + qid + ') for the ' + realm + ' realm.' });
    res.json({ ok: !!(added && added.ok), assigned: { wishId: id, doer: doer.id, kind: doer.kind, questId: qid, minRank: quest.minRank } });
  });

  // introspection: the skills registry (so the tribe/UI can see who does what)
  app.get('/api/alethia/doers', (req, res) => res.json({ ok: true, doers: DOERS.map(d => ({ id: d.id, kind: d.kind, glyph: d.glyph, skill: d.skill })) }));

  console.log('[alethia-triage] Loom ready — /api/alethia/{perceive,triage,assign,doers}');
};
module.exports.DOERS = DOERS;
module.exports.bestDoer = bestDoer;
module.exports.registryAssignment = registryAssignment;
