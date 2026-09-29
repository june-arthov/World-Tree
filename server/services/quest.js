// quest.js — PHASE 5: the seeded quest. A named chain of dreamball drops — each gift is a clue
// that points (via drop.next + the gold trail) to the next, and the last drop holds the reward.
// The clue-chain promoted from a loose trail to a named objective a finder can follow.
//
// Seeded once, re-seedable: POST /api/dreamfield/quest/seed  → plants the chain.
// Read:               GET  /api/dreamfield/quest        → the quest + its steps.
const http = require('http');

const QUESTS = {
  'the-firefly-trail': {
    name: 'The Firefly Trail',
    lore: 'Three fireflies drifted apart when the field dimmed. Follow the gold trail — bring them home.',
    steps: [
      { gift: 'a firefly\u2019s memory — seek the north star\u2019s whisper', at: [-8.5, 115.2] },
      { gift: 'the north star\u2019s whisper — seek the mycelium\u2019s seed', at: [-6.2, 106.8] },
      { gift: 'the seed of the mycelium — the reward is yours', at: [88.5, 0.0], reward: true }
    ]
  }
};

function postJSON(opts, body) {
  return new Promise(function (resolve) {
    const data = JSON.stringify(body);
    const rq = http.request(Object.assign({ method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, opts), function (r) {
      let d = ''; r.on('data', (c) => d += c); r.on('end', function () { try { resolve(JSON.parse(d)); } catch (e) { resolve({ success: false }); } });
    });
    rq.on('error', function () { resolve({ success: false }); });
    rq.write(data); rq.end();
  });
}

function seedQuest(name) {
  const q = QUESTS[name];
  if (!q) return Promise.resolve({ error: 'no such quest' });
  const ids = q.steps.map((_, i) => name + '-' + (i + 1));
  return q.steps.reduce(function (p, step, i) {
    return p.then(function () {
      return postJSON({ host: '127.0.0.1', port: 3000, path: '/api/dreamfield/place' }, {
        id: ids[i],
        address: { dfa: 1, anchor: 'earth', pose: { position: { lat: step.at[0], lon: step.at[1], h: 0 } } },
        what: { kind: 'dreamball', ref: null },
        note: q.name + (step.reward ? ' · the reward' : ' · step ' + (i + 1)),
        drop: { gift: step.gift, radius: 350, next: i < q.steps.length - 1 ? ids[i + 1] : undefined },
        who: 'the-field'
      });
    });
  }, Promise.resolve()).then(function () {
    return { success: true, quest: q.name, steps: q.steps.length };
  });
}

module.exports = function (app) {
  app.get('/api/dreamfield/quest', function (req, res) {
    res.json({ ok: true, quests: Object.keys(QUESTS).map(function (k) { return { id: k, name: QUESTS[k].name, lore: QUESTS[k].lore, steps: QUESTS[k].steps.length }; }) });
  });
  app.post('/api/dreamfield/quest/seed', function (req, res) {
    const name = (req.body && req.body.name) || 'the-firefly-trail';
    seedQuest(name).then(function (j) { res.json(j); });
  });
};

module.exports.QUESTS = QUESTS;
module.exports.seedQuest = seedQuest;

// self-test (pure: quest shape sanity)
if (require.main === module) {
  const assert = require('assert');
  assert.ok(Object.keys(QUESTS).length >= 1, 'at least one quest');
  const q = QUESTS['the-firefly-trail'];
  assert.ok(q.steps.length >= 3, 'a multi-step chain');
  assert.ok(q.steps.every((s) => s.gift && s.at.length === 2), 'every step has a clue + a spot');
  assert.ok(q.steps[q.steps.length - 1].reward, 'the last step is the reward');
  console.log('quest self-test: 4/4 OK — ' + q.name + ' (' + q.steps.length + ' steps)');
}
