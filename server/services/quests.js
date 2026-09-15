// quests.js — the tester quest board (turns the owed eyes-pass into a game Mark + June play).
// Each quest = where to go + what to do + a reward; per-user seen/doing/done is shared so players see
// each other's progress. Data-only, public (a low-stakes test board, like /api/wishlist). data/quests.json.
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');   // Alliance→quests: verify a wt1-shaped `user`, never trust it bare

// The verification quest-line (the human/2-client/VR proofs, as quests). Reorder/extend freely.
const QUESTS = [
  { id: 'folder-tree', realm: 'cartograph', title: 'Enter the Folder Tree', where: '/skygraph/', do: 'Hit 🌳 folders, then double-click a realm to descend into it.', reward: '🗺 Cartographer' },
  { id: 'grow-seed', realm: 'forge', title: 'Grow a Seed into a Folder', where: '/skygraph/', do: 'Click a wish (seed), hit 🌱 promote, fill the who/what/why/when/how-much lens.', reward: '🌱 Gardener' },
  { id: 'ask-graph', realm: 'sifu', title: 'Ask the Graph', where: '/skygraph/', do: 'Type a question in 🧠 ask — watch nodes spotlight + the brain answer.', reward: '🧠 Seeker' },
  { id: 'walk-3d', realm: 'dreamfield', title: 'Walk the Tree in 3D', where: '/skygraph3d/', do: 'Drag to orbit, wheel to zoom, click a folder to descend.', reward: '◈ Voyager' },
  { id: 'meet-field', realm: 'fellowship', title: 'Meet in the Field (2 players)', where: '/skygraph3d/', do: 'Both of you open it + enter the SAME folder — you should see each other move.', reward: '🤝 Fellowship' },
  { id: 'no-clobber', realm: 'foundation', title: 'No Clobber (2 players)', where: '/skygraph/', do: 'Both drag the SAME node — it should converge, not fight (the CRDT).', reward: '⚡ Weaver' },
  { id: 'new-scape', realm: 'cartograph', title: 'Enter a New-Born Scape', where: '/atrium/', do: 'Open the scape born from the generator — it is MP+VR from birth.', reward: '⭐ Pioneer' },
  { id: 'wish-context', realm: 'wayfare', title: 'Wish with Context', where: '/ballroomdevterm/', do: 'Use 🌱 Wish — it now carries where it was made (run npm run wishscan to see).', reward: '🌿 Threadweaver' },
  // ⚒️ FORGE TEST QUESTS (2026-07-10) — the team proves the new engine: Copilot, dreamballs, look-dev, co-edit
  { id: 'forge-copilot', realm: 'forge', title: 'Command the Copilot', where: '/forge/', do: 'Open 🧞 Copilot and ask it to build something ("a ring of 8 glowing pillars"). Watch it appear. Undo it with Ctrl+Z.', reward: '🧞 Wordsmith' },
  { id: 'forge-dreamball', realm: 'forge', title: 'Seal + Open a Dreamball', where: '/forge/', do: 'Build a small composition, 🔮 Save Ball to your catalogue, clear the scene, then 📦 Inventory → spawn it back. It should return intact (materials too).', reward: '🔮 Keeper' },
  { id: 'forge-lookdev', realm: 'forge', title: 'Light the World', where: '/forge/', do: 'In 🌍 World: switch environment to HDRI, turn on the ☀️ sky, slide the sun low, add Bloom ~1.2 on an emissive object. Screenshot the mood.', reward: '🌄 Lightbender' },
  { id: 'forge-together', realm: 'fellowship', title: 'Forge Together (2 players)', where: '/forge/', do: 'Use 🔗 Invite to bring a second builder. Both add + move objects — you should see each other\'s grabs (coloured outline + ✋ name) and edits live.', reward: '⚒️ Forgemates' },

  // 🧭 GOLDEN-THREAD TEST QUESTS (2026-09-08) — the meet/relate/share/become stack, game-testable by humans
  { id: 'gt-mirror', realm: 'sifu', title: 'Open the Black Mirror', where: '(the mirror — openTheMirror)', do: 'Open the mirror: browse the 9 domains, read a past reflection (decrypted client-side with YOUR key), add a new one. It is yours alone — there is no public read path.', reward: '🪞 Mirror-reader', test: true },
  { id: 'gt-hero', realm: 'wayfare', title: 'Read your Hero Arc', where: '/api/card/<your-wt1>', do: 'Fetch your card — it now carries heroArc: your stage (Seeker..Sovereign), your level, your LEAD virtue, and the NEXT threshold (the lowest score) with its growth action. That line is your arc.', reward: '🦸 Ascendant', test: true },
  { id: 'gt-atlas-plant', realm: 'cartograph', title: 'Plant your Scape at GPS', where: '/api/places/plant', do: 'Sign a plant (label + lat/lon + kind) with your IdentiKey. Your scape joins the atlas at a real GPS point. Re-planting moves it; a bad lat/lon is rejected.', reward: '🗺 Planter', test: true },
  { id: 'gt-atlas-near', realm: 'cartograph', title: 'See who is near', where: '/api/places/near?lat=&lon=&radiusKm=', do: 'Query near your GPS: the atlas returns who is within reach (sorted by km, each with a computed field position) plus the class mixture (scape/landmark/vm/gps).', reward: '🧭 Pathfinder', test: true },
  { id: 'gt-invite', realm: 'fellowship', title: 'Invite a friend by key', where: '/scape/', do: 'Mint a scope:scape delegation to a friend (signed by your key). They open the invite URL and walk in; a stranger is turned away with "Invite required — this scape is invite-only".', reward: '🗝 Keymaster', test: true },
  { id: 'gt-dreamball', realm: 'dreamball', title: 'Your profile is a Dreamball', where: '/forge/', do: 'Seal a dreamball as your profile: the Scene Capsule carries scene + world + time + interact + provenance (mixture shares) + presence (roster) + lineage (parent hashes). Open it — all nine layers intact.', reward: '🧬 Sovereign', test: true },
  { id: 'gt-thread', realm: 'foundation', title: 'Run the Golden Thread', where: '(npm run golden-thread)', do: 'Run the composition proof: GPS → field → reach → mycelia → survey → hero → invite, one PASS. Every seam holds — the whole meet/relate/share/become flow in one call.', reward: '✨ Weaver', test: true },
  { id: 'gt-mycelia', realm: 'dreamfield', title: 'See the Mycelia', where: '/dreamfield1/', do: 'Toggle the mycelia view (when the toggle lands): relationships render as typed strands — friend/quest/crisis/door/sos — each carrying direction, distance and angle. Raycast one to read it.', reward: '🍄 Mycelial', test: true },
];

module.exports = function (app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'quests.json');
  const EXTRA = path.join(DATA_DIR, 'quests-extra.json');   // dynamically-created verification quests
  const PRESSES = path.join(DATA_DIR, 'quest-presses.jsonl');   // the DATA LAYER: every press, forever (who/what/when)
  const ALLIANCES = path.join(DATA_DIR, 'alliances.json');   // read-only here — alliance.js owns writes; this board only reads active pairs
  function load() { try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return (j && j.statuses) ? j : { statuses: {} }; } catch (e) { return { statuses: {} }; } }
  function save(s) { try { fs.writeFileSync(FILE, JSON.stringify(s, null, 2)); } catch (e) {} }
  function extra() { try { const j = JSON.parse(fs.readFileSync(EXTRA, 'utf8')); return Array.isArray(j) ? j : []; } catch (e) { return []; } }
  function allQuests() { const seen = {}; return QUESTS.concat(extra()).filter((q) => q && q.id && !seen[q.id] && (seen[q.id] = 1)); }
  const STATES = ['seen', 'doing', 'done'];

  // CW3 — rank gate. A Cadet may SEE (and attempt) a Captain's Quest, but only a Captain may mark it
  // DONE. Rank is earned by completed-quest count, computed SERVER-SIDE (mirror of the client ladder
  // public/lib/ranks.js — kept in sync; small + stable).
  const LADDER = [['Cadet', 0], ['Scout', 1], ['Guardian', 3], ['Captain', 5], ['Sifu', 8]];
  const rankIndexOf = (name) => { const i = LADDER.findIndex((r) => r[0] === name); return i < 0 ? 0 : i; };
  function userRankIndex(s, user) {
    let done = 0;
    for (const qid in s.statuses) { const v = s.statuses[qid][user]; const st = (typeof v === 'string') ? v : (v && v.state); if (st === 'done') done++; }
    let idx = 0; for (let i = 0; i < LADDER.length; i++) if (done >= LADDER[i][1]) idx = i;
    return idx;
  }

  // statuses carry {state, ts} per user (migrate-on-read: legacy plain strings become {state, ts:null})
  function normStatuses(statuses) {
    const out = {};
    for (const qid in statuses) { out[qid] = {}; for (const u in statuses[qid]) { const v = statuses[qid][u]; out[qid][u] = (typeof v === 'string') ? { state: v, ts: null } : v; } }
    return out;
  }
  // Alliance→quests (bd dashboard_v3-cijd follow-up, master's pick 2026-08-12): "do it together,
  // credit split." This board's `user` is normally a free-text tester nickname (mark/june/fred/
  // guest, never signature-checked — see the file-header note); anyone using one sees zero change.
  // But the moment `user` is WT1-SHAPED, it is a claim to a real, cryptographically-identified
  // player whose alliance membership and passport rank/medallions ARE otherwise signature-backed
  // (alliance.js, passport.js) — so THAT claim, and only that claim, must be proven with a signed
  // presence the same way every other wt1-touching endpoint proves it (identikey.verifySig). A
  // code-review pass caught the gap first: without this, any unauthenticated POST here could
  // impersonate a real player, forge their quest completions, walk their rank up, and cascade
  // fake credit onto their real, consenting alliance partners. The plain-nickname path below is
  // completely unaffected — this only gates identities that look like wt1 names.
  const WT1_RE = /^wt1[a-z2-7]+$/;
  async function verifiedWt1Press(user, identity) {
    if (!WT1_RE.test(String(user || ''))) return { ok: true };   // not a wt1 claim — the old, unauthenticated nickname path
    if (!identity || typeof identity.pub !== 'string' || typeof identity.statement !== 'string' || typeof identity.ts !== 'number' || typeof identity.sig !== 'string') {
      return { ok: false, status: 401, why: 'this name is a wt1 IdentiKey — a signed presence (identity) is required to press as it' };
    }
    if (Math.abs(Date.now() - identity.ts) > 5 * 60000) return { ok: false, status: 401, why: 'stale presence (ts skew > 5m)' };
    const v = await identikey.verifySig(identity.pub, identity.statement, identity.ts, identity.sig);
    if (!v.ok || v.name !== user) return { ok: false, status: 401, why: 'signature does not prove ownership of ' + user };
    return { ok: true };
  }

  // Only ACTIVE (accepted) alliances count — a pending request isn't a partnership yet.
  function activeAlliesOf(name) {
    if (!WT1_RE.test(String(name || ''))) return [];
    let alliances = [];
    try { alliances = JSON.parse(fs.readFileSync(ALLIANCES, 'utf8')); } catch (e) { return []; }
    if (!Array.isArray(alliances)) return [];
    const out = [];
    alliances.forEach((a) => {
      if (a && a.status === 'active' && Array.isArray(a.members) && a.members.indexOf(name) !== -1) {
        const other = a.members.find((m) => m !== name);
        if (other) out.push(other);
      }
    });
    return out;
  }

  function recentPresses(n) {
    try {
      const lines = fs.readFileSync(PRESSES, 'utf8').trim().split('\n');
      return lines.slice(-n).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean).reverse();
    } catch (e) { return []; }
  }

  app.get('/api/quests', (req, res) => {
    const st = load();
    const statuses = normStatuses(st.statuses);
    res.json({ quests: allQuests(), statuses, presses: recentPresses(20), users: Object.keys((function () { const u = {}; Object.values(statuses).forEach((m) => Object.keys(m).forEach((k) => { u[k] = 1; })); return u; })()) });
  });

  // create a verification/interaction-test quest (data-only, public — like the board). Appends to quests-extra.json.
  app.post('/api/quests/add', (req, res) => {
    const b = req.body || {};
    const id = String(b.id || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
    const title = String(b.title || '').trim().slice(0, 100);
    if (!id || !title) return res.status(400).json({ error: 'id + title required' });
    const list = extra();
    if (list.find((q) => q.id === id) || QUESTS.find((q) => q.id === id)) return res.json({ ok: true, existed: true, id });
    const q = { id, realm: String(b.realm || 'foundation').slice(0, 24), title, where: String(b.where || '').slice(0, 120), do: String(b.do || '').slice(0, 300), reward: String(b.reward || '✅ Verified').slice(0, 40), test: true };
    if (b.target) q.target = String(b.target).slice(0, 40);       // who this quest CALLS (e.g. 'duke') — the gamified summons
    if (b.minRank) q.minRank = String(b.minRank).slice(0, 24);    // rank gate (Cadet/Scout/Guardian/Captain/Sifu) — high-access quests
    if (b.wishId) q.wishId = String(b.wishId).slice(0, 40);       // SL5 provenance — the wish this quest was woven from (Alethia's Loom)
    list.push(q);
    try { fs.writeFileSync(EXTRA, JSON.stringify(list, null, 2)); } catch (e) {}
    res.json({ ok: true, id, count: list.length });
  });

  app.post('/api/quests/:id', async (req, res) => {
    const id = String(req.params.id);
    const quest = allQuests().find((q) => q.id === id);
    if (!quest) return res.status(404).json({ error: 'no such quest' });
    // 64, not 24: a wt1 IdentiKey name (~55 chars) must survive intact for alliance linkage below —
    // a truncated name can never match a real alliance member and silently breaks the feature.
    const user = String((req.body && req.body.user) || '').trim().slice(0, 64) || 'player';
    const state = String((req.body && req.body.state) || '');
    if (STATES.indexOf(state) < 0 && state !== 'clear') return res.status(400).json({ error: 'state = seen|doing|done|clear' });
    const authCheck = await verifiedWt1Press(user, req.body && req.body.identity);
    if (!authCheck.ok) return res.status(authCheck.status).json({ error: authCheck.why });
    const s = load();
    // CW3 rank gate: completing (done) a minRank quest requires the earned rank. Seeing/attempting is free.
    if (state === 'done' && quest.minRank) {
      const need = rankIndexOf(quest.minRank), have = userRankIndex(s, user);
      if (have < need) return res.status(403).json({ error: 'rank_gate', need: quest.minRank, have: LADDER[have][0],
        message: 'This is a ' + quest.minRank + "'s Quest — you are " + LADDER[have][0] + '. Complete ' + (LADDER[need][1] - 0) + '+ quests to rise and claim it.' });
    }
    s.statuses[id] = s.statuses[id] || {};
    const ts = new Date().toISOString();
    if (state === 'clear') delete s.statuses[id][user]; else s.statuses[id][user] = { state, ts };
    // Alliance→quests: "do it together, credit split" — an ally who hasn't done this quest yet
    // gets it too, LABELED as shared (never presented as if they personally walked it — same
    // honesty rule as everywhere else here, achievement data never fabricated, only provenanced).
    // Still subject to the SAME rank gate: an ally below minRank doesn't get to skip earning it.
    const sharedWithAllies = [];
    if (state === 'done') {
      activeAlliesOf(user).forEach((ally) => {
        const cur = s.statuses[id][ally];
        const curState = (cur && typeof cur === 'object') ? cur.state : cur;
        if (curState === 'done') return;
        if (quest.minRank && userRankIndex(s, ally) < rankIndexOf(quest.minRank)) return;
        s.statuses[id][ally] = { state: 'done', ts, via: 'alliance', with: user };
        sharedWithAllies.push(ally);
      });
    }
    save(s);
    // the press journal — who pressed what, when (append-only, 1MB rotate keeps one generation)
    try {
      fs.appendFileSync(PRESSES, JSON.stringify({ ts, id, user, state }) + '\n');
      sharedWithAllies.forEach((ally) => { try { fs.appendFileSync(PRESSES, JSON.stringify({ ts, id, user: ally, state: 'done', via: 'alliance', with: user }) + '\n'); } catch (e) {} });
      // 🌳 tributary: a quest press is a leaf — the ladder's climbs live on the trunk
      try { require('./tree-trunk').record({ who: user || null, what: { kind: state === 'done' ? 'quest-done' : 'quest-pressed', ref: id, note: String(state || '') } }, 'quests'); } catch (e) {}
      const sz = fs.statSync(PRESSES).size;
      if (sz > 1024 * 1024) fs.renameSync(PRESSES, PRESSES.replace('.jsonl', '.1.jsonl'));
    } catch (e) { /* the journal never blocks a press */ }
    res.json({ ok: true, id, statuses: normStatuses({ [id]: s.statuses[id] })[id], sharedWithAllies });
  });

  console.log('[quests] /api/quests ready (' + QUESTS.length + ' quests)');
};

// the static realm catalog, exposed for passport.js's medallionsFor(quests, doneIds) — mirrors
// identikey.js's pattern of attaching named exports to the mount function. Dynamically-added
// "extra" test quests are deliberately excluded (medallions are earned from the mainline realm
// catalog, not ad-hoc test quests).
module.exports.QUESTS = QUESTS;
