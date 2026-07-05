// quests.js — the tester quest board (turns the owed eyes-pass into a game Mark + June play).
// Each quest = where to go + what to do + a reward; per-user seen/doing/done is shared so players see
// each other's progress. Data-only, public (a low-stakes test board, like /api/wishlist). data/quests.json.
const fs = require('fs');
const path = require('path');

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
];

module.exports = function (app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'quests.json');
  function load() { try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return (j && j.statuses) ? j : { statuses: {} }; } catch (e) { return { statuses: {} }; } }
  function save(s) { try { fs.writeFileSync(FILE, JSON.stringify(s, null, 2)); } catch (e) {} }
  const STATES = ['seen', 'doing', 'done'];

  app.get('/api/quests', (req, res) => {
    const st = load();
    res.json({ quests: QUESTS, statuses: st.statuses, users: Object.keys((function () { const u = {}; Object.values(st.statuses).forEach((m) => Object.keys(m).forEach((k) => { u[k] = 1; })); return u; })()) });
  });

  app.post('/api/quests/:id', (req, res) => {
    const id = String(req.params.id);
    if (!QUESTS.find((q) => q.id === id)) return res.status(404).json({ error: 'no such quest' });
    const user = String((req.body && req.body.user) || '').trim().slice(0, 24) || 'player';
    const state = String((req.body && req.body.state) || '');
    if (STATES.indexOf(state) < 0 && state !== 'clear') return res.status(400).json({ error: 'state = seen|doing|done|clear' });
    const s = load();
    s.statuses[id] = s.statuses[id] || {};
    if (state === 'clear') delete s.statuses[id][user]; else s.statuses[id][user] = state;
    save(s);
    res.json({ ok: true, id, statuses: s.statuses[id] });
  });

  console.log('[quests] /api/quests ready (' + QUESTS.length + ' quests)');
};
