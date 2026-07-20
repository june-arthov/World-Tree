'use strict';
// ═══ 🪷 MANDALA — the score that is not a score (FOREST · Hidden Masters) ═══
//
// The mandala law (Mark's vision): qualities are WITNESSED, not counted. There is no
// leaderboard, no rank, nothing to grind. Your mandala is a bloom of seven qualities,
// each petal lit by the ACTUAL DEEDS that witnessed it — read straight off the trunk
// (tree-leaves.jsonl). Two people RESONATE when the shape of their blooms is in tune
// (cosine similarity of quality vectors) — "who moves as you move", never "who is above you".
//
// Seven qualities, each fed by the deed-kinds that reveal it:
//   PP Perceptive  — seeing what could be         (wish-planted)
//   MP Manifest    — bringing wishes to ground     (wish-granted)
//   CP Creative    — making sealed things          (ball-minted, scene-published, moment-sealed, canon-crystallized)
//   FP Fellowship  — kindness given                (bud-planted, bud-tended, drop-found)
//   UP Unity       — connecting places & doors     (door-hung, place-anchored)
//   AP Ardent      — climbing, questing            (quest-done, quest-pressed)
//   EXP Presence   — simply being witnessed        (every leaf)
//
// Routes:  GET /api/mandala/:who     — one soul's bloom (qualities + the witnessing deeds)
//          GET /api/mandala          — all souls' blooms + the resonance web (who's in tune)

const fs = require('fs');
const path = require('path');

let LEAVES = path.join(__dirname, '..', '..', 'data', 'tree-leaves.jsonl');

const QUALITIES = [
  { key: 'PP', name: 'Perceptive', glyph: '✦', color: '#7ee787', of: ['wish-planted'] },
  { key: 'MP', name: 'Manifest',   glyph: '💍', color: '#ffd86a', of: ['wish-granted'] },
  { key: 'CP', name: 'Creative',   glyph: '🔮', color: '#bc8cff', of: ['ball-minted', 'scene-published', 'moment-sealed', 'canon-crystallized'] },
  { key: 'FP', name: 'Fellowship', glyph: '🌸', color: '#f5a2c2', of: ['bud-planted', 'bud-tended', 'drop-found'] },
  { key: 'UP', name: 'Unity',      glyph: '🚪', color: '#8ab4d8', of: ['door-hung', 'place-anchored'] },
  { key: 'AP', name: 'Ardent',     glyph: '🔥', color: '#ff8a5a', of: ['quest-done', 'quest-pressed'] },
];
const KIND2Q = {}; QUALITIES.forEach((q) => q.of.forEach((k) => { KIND2Q[k] = q.key; }));

function readLeaves() {
  try {
    const raw = fs.readFileSync(LEAVES, 'utf8').trim().split('\n');
    const out = [];
    for (let i = 0; i < raw.length; i++) { try { const l = JSON.parse(raw[i]); if (l && l.who) out.push(l); } catch (e) {} }
    return out;
  } catch (e) { return []; }
}

// one soul's bloom: for each quality, the witnessing deeds (kept, not just counted)
function bloomOf(leaves, who) {
  const petals = {}; QUALITIES.forEach((q) => { petals[q.key] = { key: q.key, name: q.name, glyph: q.glyph, color: q.color, witnessed: [] }; });
  let exp = 0;
  const mine = leaves.filter((l) => l.who === who);
  mine.forEach((l) => {
    exp++;
    const qk = KIND2Q[l.what && l.what.kind];
    if (qk) petals[qk].witnessed.push({ kind: l.what.kind, note: l.what.note || null, when: l.when, where: l.where && l.where.scape || null });
  });
  // the petal's LENGTH is diminishing-returns on witness count (grinding earns almost nothing —
  // the point is that the quality was witnessed AT ALL, and in variety, not in volume)
  const vec = {};
  QUALITIES.forEach((q) => { const n = petals[q.key].witnessed.length; petals[q.key].count = n; vec[q.key] = n > 0 ? 1 + Math.log2(n) : 0; });
  return { who, exp, deeds: mine.length, petals: QUALITIES.map((q) => petals[q.key]), vec };
}

// resonance: cosine of two quality vectors (0..1) — shape, not size; in-tune, not above
function resonance(a, b) {
  let dot = 0, na = 0, nb = 0;
  QUALITIES.forEach((q) => { const x = a.vec[q.key] || 0, y = b.vec[q.key] || 0; dot += x * y; na += x * x; nb += y * y; });
  if (na === 0 || nb === 0) return 0;
  return +(dot / (Math.sqrt(na) * Math.sqrt(nb))).toFixed(3);
}

module.exports = function (app, DATA_DIR) {
  if (DATA_DIR) LEAVES = path.join(DATA_DIR, 'tree-leaves.jsonl');

  app.get('/api/mandala/:who', (req, res) => {
    const who = String(req.params.who).slice(0, 80);
    const leaves = readLeaves();
    const b = bloomOf(leaves, who);
    // this soul's resonances (in-tune others, strongest first) — never a ranking of worth
    const souls = {}; leaves.forEach((l) => { souls[l.who] = 1; });
    const kin = Object.keys(souls).filter((s) => s !== who).map((s) => ({ who: s, resonance: resonance(b, bloomOf(leaves, s)) }))
      .filter((r) => r.resonance > 0).sort((x, y) => y.resonance - x.resonance).slice(0, 8);
    res.json({ success: true, mandala: { who: b.who, exp: b.exp, deeds: b.deeds, petals: b.petals }, resonates: kin });
  });

  app.get('/api/mandala', (req, res) => {
    const leaves = readLeaves();
    const souls = {}; leaves.forEach((l) => { souls[l.who] = 1; });
    const blooms = Object.keys(souls).map((s) => bloomOf(leaves, s));
    // the resonance WEB: edges where two souls move in tune (>= 0.6) — a constellation, not a ladder
    const web = [];
    for (let i = 0; i < blooms.length; i++) for (let j = i + 1; j < blooms.length; j++) {
      const r = resonance(blooms[i], blooms[j]);
      if (r >= 0.6) web.push({ a: blooms[i].who, b: blooms[j].who, resonance: r });
    }
    res.json({ success: true, souls: blooms.map((b) => ({ who: b.who, exp: b.exp, petals: b.petals.map((p) => ({ key: p.key, glyph: p.glyph, color: p.color, count: p.count })) })), web: web.sort((x, y) => y.resonance - x.resonance) });
  });

  console.log('[mandala] 🪷 the score that is not a score — GET /api/mandala|/:who');
};
module.exports.bloomOf = bloomOf;
module.exports.resonance = resonance;
module.exports.QUALITIES = QUALITIES;

// self-test: node mandala.js
if (require.main === module) {
  const assert = require('assert');
  const L = [
    { who: 'a', what: { kind: 'wish-planted' }, when: '1' },
    { who: 'a', what: { kind: 'ball-minted' }, when: '2' },
    { who: 'a', what: { kind: 'ball-minted' }, when: '3' },
    { who: 'b', what: { kind: 'wish-planted' }, when: '4' },
    { who: 'b', what: { kind: 'ball-minted' }, when: '5' },
    { who: 'c', what: { kind: 'bud-tended' }, when: '6' },
  ];
  const a = module.exports.bloomOf(L, 'a');
  assert.strictEqual(a.exp, 3, 'a witnessed 3 deeds');
  assert.strictEqual(a.petals.find((p) => p.key === 'CP').count, 2, 'a made 2 things');
  assert.strictEqual(a.petals.find((p) => p.key === 'PP').count, 1, 'a wished once');
  const b = module.exports.bloomOf(L, 'b'), c = module.exports.bloomOf(L, 'c');
  assert.ok(module.exports.resonance(a, b) > 0.9, 'a & b move in tune (both wish+make)');
  assert.strictEqual(module.exports.resonance(a, c), 0, 'a & c share no quality — no false resonance');
  // grinding check: 2 makes gives 1+log2(2)=2, not 2x a single make (1) — diminishing returns
  assert.strictEqual(a.vec.CP, 2, 'log-scaled: volume barely moves the petal');
  console.log('mandala self-test: 6/6 OK — witnessed, not counted');
}
