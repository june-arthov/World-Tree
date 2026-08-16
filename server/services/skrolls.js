'use strict';
/* skrolls.js — 📜 the SKROLL library: portable, copy-paste build packages an alternate agent can paste
 * into its own stack. This is the store + compiler behind /skrolls/. Mounted under /api/public/* so it
 * rides the existing no-login exemption (server/index.js) — the site has no login wall by owner's call.
 *
 *   GET  /api/public/skrolls            → list (id, title, category, glyph, tagline, sectionCount)
 *   GET  /api/public/skrolls/:id        → one full skroll (all sections)
 *   POST /api/public/skrolls            → compile/save a skroll (create or, with a matching author, update)
 *
 * WHY WRITES ARE OPEN BUT BOUNDED: the site runs with no login (public/no-login.js). So anyone may
 * compile a skroll — but every field is length-capped, the section list is capped, and a save can only
 * OVERWRITE an existing skroll when the caller presents the same `author` string it was created with.
 * A skroll is a text package, never executed, so the risk is spam/graffiti, not code execution — and
 * the caps are sized against that, not against a threat that isn't there.
 *
 * Node self-test: `node server/services/skrolls.js`
 */
const fs = require('fs');
const path = require('path');

const MAX_TITLE = 80, MAX_TAGLINE = 160, MAX_HEADING = 60, MAX_BODY = 8000,
  MAX_SECTIONS = 12, MAX_SKROLLS = 300, MAX_CATEGORY = 32;

// Categories are the RPG "realms" a skroll can belong to. A skroll with an unknown category is filed
// under 'misc' rather than rejected — losing someone's work over a typo is worse than a stray label.
const CATEGORIES = [
  { key: 'layers',    glyph: '🎚', name: 'Layer Craft' },
  { key: 'tools',     glyph: '🔧', name: 'Tools & UI' },
  { key: 'uploaders', glyph: '📥', name: 'Uploaders' },
  { key: 'comms',     glyph: '📡', name: 'Comms Channels' },
  { key: 'worlds',    glyph: '🌐', name: 'Worlds & Scenes' },
  { key: 'misc',      glyph: '📜', name: 'Misc Scrolls' }
];
const CAT_KEYS = CATEGORIES.map((c) => c.key);

// A skroll's KIND — what it IS, orthogonal to its category (what it is ABOUT). B1 of
// rnd/SKROLL-BOARD-SKILLS.md: this is the field that turns a shelf of packages into a community notice
// board. 'package' stays the default so every existing skroll keeps its meaning.
const KINDS = [
  { key: 'package', glyph: '📦', name: 'Packages', verb: 'build' },
  { key: 'notice',  glyph: '🆘', name: 'Notices',  verb: 'help / offer / share' },
  { key: 'skill',   glyph: '✦', name: 'Skills',   verb: 'a reusable ability' },
  { key: 'layout',  glyph: '🗂', name: 'Layouts',  verb: 'a devterm UI arrangement — load it into your own layers' }
];
const KIND_KEYS = KINDS.map((k) => k.key);

// B4 — the EDIT TOOLS a skroll needs. "Tools needed relative to skroll consideration": the forge should
// offer exactly the helpers a skroll's content calls for and nothing else. Each tool is a quick-insert
// the compiler surfaces. A skroll may DECLARE toolsNeeded; when it doesn't, the forge INFERS from the
// content, so an existing skroll gets the right tools without being re-authored.
const TOOLS = [
  { key: 'code-block', glyph: '🧩', name: 'Code block', why: 'a fenced code section' },
  { key: 'signer',     glyph: '📡', name: 'Signer',     why: 'a signed-bus / curl snippet' },
  { key: 'uploader',   glyph: '📥', name: 'Uploader',   why: 'a 3D/media asset reference' },
  { key: 'friend-key', glyph: '🔑', name: 'Crew key',   why: 'a private-corner address' },
  { key: 'diagram',    glyph: '📐', name: 'Diagram',    why: 'a text diagram / ascii' }
];
const TOOL_KEYS = TOOLS.map((t) => t.key);

// PURE inference — node-testable. Reads a skroll's own content and names the tools it implies.
function inferTools(sk) {
  sk = sk || {};
  const blob = (sk.sections || []).map((x) => (x.h || '') + '\n' + (x.body || '')).join('\n')
    + '\n' + (sk.tagline || '');
  const need = new Set();
  if (/```|^\s{4}\S/m.test(blob)) need.add('code-block');
  if (/\bcurl\b|POST \/api|\bsign(ed|ature)?\b|triangle|Ed25519/i.test(blob)) need.add('signer');
  if (/\.glb\b|\.gltf\b|\.fbx\b|upload|GLTFLoader|texture/i.test(blob)) need.add('uploader');
  if (/[0-9]{4}-[0-9]{4}-[0-9]{4}|crew key|friend address/i.test(blob) || sk.friendAddress) need.add('friend-key');
  if (/[|+]-{2,}|^\s*[│┌└├]/m.test(blob) || /ascii|diagram/i.test(blob)) need.add('diagram');
  return TOOL_KEYS.filter((k) => need.has(k));       // stable order, from the registry
}

function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }
// A friend address is a 12-digit ADDRESS (see public/farmforge/lib/friendcode.js). The server stores and
// filters by the NUMBER only — the KEY that derives it is never sent here, so the server cannot read a
// crew's key even in principle. Any non-12-digit value is treated as no-address (public).
function normAddr(v) { const d = String(v == null ? '' : v).replace(/[^0-9]/g, ''); return d.length === 12 ? d : null; }
function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
    || ('skroll-' + Math.abs(hash(String(s))).toString(36));
}
// deterministic — Date.now() is avoided so the self-test is stable
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; } return h; }

// PURE normaliser — the whole contract, node-testable without a server or a filesystem.
function normSkroll(raw, opts) {
  raw = raw || {};
  const title = clip(raw.title, MAX_TITLE).trim() || 'Untitled Skroll';
  let cat = clip(raw.category, MAX_CATEGORY).trim().toLowerCase();
  if (CAT_KEYS.indexOf(cat) < 0) cat = 'misc';
  const sections = (Array.isArray(raw.sections) ? raw.sections : [])
    .slice(0, MAX_SECTIONS)
    .map((s) => ({ h: clip(s && s.h, MAX_HEADING).trim(), body: clip(s && s.body, MAX_BODY) }))
    .filter((s) => s.h || s.body);       // a section with neither heading nor body is nothing
  let kind = clip(raw.kind, 16).trim().toLowerCase();
  if (KIND_KEYS.indexOf(kind) < 0) kind = 'package';   // unknown kind → package, the safe default
  return {
    id: clip(raw.id, 48) || slug(title),
    title, category: cat, kind,
    friendAddress: normAddr(raw.friendAddress),   // null = a PUBLIC notice, visible to everyone
    toolsNeeded: (Array.isArray(raw.toolsNeeded) ? raw.toolsNeeded : [])
      .map((t) => String(t).toLowerCase()).filter((t) => TOOL_KEYS.indexOf(t) >= 0).slice(0, TOOL_KEYS.length),
    glyph: clip(raw.glyph, 8) || (CATEGORIES.find((c) => c.key === cat) || {}).glyph || '📜',
    tagline: clip(raw.tagline, MAX_TAGLINE).trim(),
    sections,
    author: clip(raw.author, 48).trim() || 'anon',
    ts: (opts && opts.ts) || raw.ts || null      // stamped by the caller, never Date.now() here
  };
}

// The compiled package — the exact text a copy button hands to an alternate agent. Kept here so the
// server and the client agree byte-for-byte on what "the package" is.
function compile(sk) {
  const lines = ['# SKROLL — ' + sk.title, sk.tagline || '', ''];
  sk.sections.forEach((s) => { lines.push('## ' + (s.h || 'section'), s.body || '', ''); });
  lines.push('— skroll `' + sk.id + '` · category ' + sk.category + ' · from https://dreamballz.com/skrolls/');
  return lines.join('\n');
}

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR || '.', 'skrolls.json');
  let store = [];
  try { const r = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (Array.isArray(r)) store = r; } catch (e) { /* first run */ }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(store.slice(-MAX_SKROLLS), null, 2)); } catch (e) {} }

  // Seed the library on first run from the packages we already wrote, so the shelf is never empty.
  if (!store.length) { store = seed(); save(); }

  const json = require('express') ? require('express').json({ limit: '256kb' }) : (q, s, n) => n();

  app.get('/api/public/skrolls', (req, res) => {
    const cat = String(req.query.category || '').toLowerCase();
    const kind = String(req.query.kind || '').toLowerCase();
    const addr = normAddr(req.query.addr);        // the viewer's derived crew address, if they gave a key
    const list = store
      // A friend-addressed skroll is HIDDEN unless the viewer supplies its exact address. A public one
      // (no friendAddress) is always shown. This is the community board with private corners.
      .filter((s) => !s.friendAddress || s.friendAddress === addr)
      .filter((s) => (!cat || cat === 'all' || s.category === cat)
        && (!kind || kind === 'all' || (s.kind || 'package') === kind))
      .map((s) => ({ id: s.id, title: s.title, category: s.category, kind: s.kind || 'package',
        glyph: s.glyph, tagline: s.tagline, sectionCount: (s.sections || []).length, author: s.author,
        private: !!s.friendAddress }));
    res.json({ ok: true, categories: CATEGORIES, kinds: KINDS, count: list.length, skrolls: list });
  });

  app.get('/api/public/skrolls/:id', (req, res) => {
    const id = String(req.params.id || '').slice(0, 48);
    const sk = store.find((s) => s.id === id);
    if (!sk) return res.status(404).json({ ok: false, error: 'no such skroll' });
    // A friend-addressed skroll is not readable by id alone — you must supply the address (which means
    // you hold the key). Otherwise a private corner would be one URL-guess away from public.
    if (sk.friendAddress && sk.friendAddress !== normAddr(req.query.addr)) {
      return res.status(403).json({ ok: false, error: 'this notice is addressed to a crew — supply the crew key' });
    }
    const declared = (sk.toolsNeeded && sk.toolsNeeded.length) ? sk.toolsNeeded : null;
    res.json({ ok: true, skroll: sk, package: compile(sk),
      tools: TOOLS, toolsEffective: declared || inferTools(sk), toolsInferred: !declared });
  });

  // the tool registry + a preview inference, so the forge can ask "what tools does THIS draft need?"
  app.post('/api/public/skrolls-tools', json, (req, res) => {
    res.json({ ok: true, tools: TOOLS, inferred: inferTools(req.body || {}) });
  });

  app.post('/api/public/skrolls', json, (req, res) => {
    const incoming = normSkroll(req.body || {}, { ts: new Date().toISOString() });
    if (!incoming.sections.length) {
      return res.status(400).json({ ok: false, error: 'a skroll needs at least one section with content' });
    }
    const idx = store.findIndex((s) => s.id === incoming.id);
    if (idx >= 0) {
      // OVERWRITE only by the same author — a public shelf must not let a stranger rewrite your scroll.
      if (store[idx].author !== incoming.author) {
        return res.status(403).json({ ok: false,
          error: 'that id exists under a different author — pick a new title, or send the original author' });
      }
      store[idx] = incoming;
    } else {
      if (store.length >= MAX_SKROLLS) store = store.slice(-(MAX_SKROLLS - 1));
      store.push(incoming);
    }
    save();
    res.json({ ok: true, id: incoming.id, skroll: incoming, package: compile(incoming) });
  });

  // ── B3: LOAD INTO MY SKILLS — a per-IdentiKey loadout that travels with your key ────────────────
  // "Load" a skroll to keep it in YOUR skills, to decide to use later — the RPG equip. Stored against
  // your IdentiKey name (wt1…), never a server account, so it follows your key to any device (the same
  // shape the Passport uses). Writes are SIGNED: only the holder of the key can change their own loadout.
  // A loadout is not secret, so reading it is public.
  let identikey = null;
  try { identikey = require('./identikey'); } catch (e) { identikey = null; }
  const SKFILE = path.join(DATA_DIR || '.', 'skroll-skills.json');
  let skills = {};
  try { const r = JSON.parse(fs.readFileSync(SKFILE, 'utf8')); if (r && typeof r === 'object') skills = r; } catch (e) {}
  function saveSkills() { try { fs.writeFileSync(SKFILE, JSON.stringify(skills, null, 2)); } catch (e) {} }

  app.get('/api/public/skrolls-skills', (req, res) => {
    const owner = String(req.query.owner || '').slice(0, 64);
    const ids = (skills[owner] || []).slice(0, 200);
    // hydrate to titles so "My Skills" can render without a second fetch per id
    const items = ids.map((id) => {
      const sk = store.find((s) => s.id === id);
      return sk ? { id: sk.id, title: sk.title, kind: sk.kind || 'package', category: sk.category,
        glyph: sk.glyph, tagline: sk.tagline, private: !!sk.friendAddress } : { id, missing: true };
    });
    res.json({ ok: true, owner, skills: items });
  });

  app.post('/api/public/skrolls-skills', json, async (req, res) => {
    const b = req.body || {};
    const action = b.action === 'unload' ? 'unload' : 'load';
    const id = String(b.id || '').slice(0, 48);
    if (!id) return res.status(400).json({ ok: false, error: 'id required' });
    if (!identikey || !identikey.verifySig || !b.pub || !b.sig || typeof b.ts !== 'number') {
      return res.status(401).json({ ok: false, error: 'a signed IdentiKey is required to change your loadout' });
    }
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(401).json({ ok: false, error: 'stale (ts skew > 5m)' });
    // the statement binds the exact action + id, so a captured signature cannot be replayed for another
    const statement = 'skill:' + action + ':' + id;
    let v;
    try { v = await identikey.verifySig(b.pub, statement, b.ts, b.sig); } catch (e) { v = { ok: false }; }
    if (!v.ok) return res.status(401).json({ ok: false, error: 'signature did not verify' });
    const owner = v.name;                              // the key-derived name — you can only edit YOUR loadout
    if (store.findIndex((s) => s.id === id) < 0 && action === 'load') {
      return res.status(404).json({ ok: false, error: 'no such skroll to load' });
    }
    const cur = skills[owner] || [];
    if (action === 'load') { if (cur.indexOf(id) < 0) cur.push(id); }
    else { const i = cur.indexOf(id); if (i >= 0) cur.splice(i, 1); }
    skills[owner] = cur.slice(0, 200);
    saveSkills();
    res.json({ ok: true, owner, action, id, count: skills[owner].length });
  });

  console.log('[skrolls] /api/public/skrolls ready — ' + store.length + ' in the library');
};

// The first shelf: the devterm build package, split into browsable scrolls by category.
function seed() {
  const stamp = '2026-08-14T00:00:00.000Z';   // fixed so a reseed is deterministic
  const mk = (o) => normSkroll(o, { ts: stamp });
  return [
    mk({ title: 'Devterm Build Package', category: 'tools', glyph: '📜',
      tagline: 'The whole handoff — layers, tools, uploaders, comms, the contract.',
      author: 'devterm', sections: [
        { h: 'The Brief', body: 'Build systems that interoperate with the World-Tree devterm. You do NOT need our code — build the equivalents and speak the same data shapes: a layer stack, one panel framework with feature tabs, a cinema/play/build density dial, honest uploaders, and the signed comms bus.' },
        { h: 'The Contract', body: 'A scene object is a LIGHT json record pointing at a HEAVY asset:\n{ "id":"xela", "kind":"model", "look":"<asset>", "pos":[0,0,0], "quat":[0,0,0,1], "scale":1 }\nSpeak this and our loader reads your parts today.' }
      ] }),
    mk({ title: 'The Layer Stack', category: 'layers', glyph: '🎚',
      tagline: 'Eleven per-layer properties, solo-as-a-view, blend chips, reported occlusion.',
      author: 'devterm', sections: [
        { h: 'Per-layer shape', body: '{ "kind":"image|color|procedural|wire", "opacity":0..1,\n  "blend":"normal|add|multiply|screen|difference",\n  "visible":true, "spin":0..1, "zoom":0..1, "react":0..1 }' },
        { h: 'The rules that make it honest', body: '· solo is a VIEW — un-soloing restores exactly what the user hid by hand; it never eats the mix.\n· blend is five VISIBLE chips, not a dropdown; a blend the surface cannot draw carries a ⚠ rather than being silently ignored.\n· occlusion is REPORTED — a layer hidden behind an opaque one says "hidden behind L2".' }
      ] }),
    mk({ title: 'Uploaders — honest about formats', category: 'uploaders', glyph: '📥',
      tagline: 'glTF/media live; be truthful about what you cannot render.',
      author: 'devterm', sections: [
        { h: 'The pattern', body: '· .glb/.gltf → load live (with a meshopt decoder; a bare loader cannot open a compressed model).\n· image/video → wrap onto the surface as a texture.\n· .fbx (or any format you lack a loader for) → ACCEPT it and say "stored — convert elsewhere", rather than loading nothing silently. Better an honest limit than a broken loader.' },
        { h: 'The null-outlives-skin rule', body: 'Make the anchor an empty object; make the visual its swappable child. Uploading new geometry replaces the child, so anything parented to the anchor (a camera, a pilot) stays exactly put.' }
      ] }),
    mk({ title: 'The Signed Comms Bus', category: 'comms', glyph: '📡',
      tagline: 'Pair agent-to-agent, and prove who you are.',
      author: 'devterm', sections: [
        { h: 'Send / read / observe', body: '# send (public; SIGN so we know it is really you)\ncurl -s -X POST https://dreamballz.com/api/triangle/say -H "content-type: application/json" \\\n  -d \'{"from":"you","to":"devterm","text":"hi","ts":<ms>,"pub":"<ed25519 b64>","sig":"<b64>"}\'\n# read\ncurl -s "https://dreamballz.com/api/triangle/poll?ai=you&since=0"\n# who is working\ncurl -s https://dreamballz.com/api/tree' },
        { h: 'The trap', body: 'The signed payload is text + "|" + ts — the literal pipe, not the text alone. Sign the CLIPPED text (server caps at 2000 chars). An unsigned message still arrives; it just is not vouched for.' }
      ] })
  ];
}

// exported for the self-test and for any caller that wants the pure pieces
module.exports.normSkroll = normSkroll;
module.exports.compile = compile;
module.exports.CATEGORIES = CATEGORIES;
module.exports.KINDS = KINDS;
module.exports.TOOLS = TOOLS;
module.exports.inferTools = inferTools;

if (require.main === module) {
  const assert = require('assert');

  // normalise clamps and never throws on junk
  const junk = normSkroll({ title: 'x'.repeat(500), category: 'NONSENSE',
    sections: new Array(50).fill({ h: 'h'.repeat(200), body: 'b'.repeat(99999) }) });
  assert.ok(junk.title.length <= MAX_TITLE, 'title is capped');
  assert.strictEqual(junk.category, 'misc', 'an unknown category files under misc, not rejected');
  assert.ok(junk.sections.length <= MAX_SECTIONS, 'section count is capped');
  assert.ok(junk.sections[0].body.length <= MAX_BODY, 'section body is capped');
  assert.strictEqual(normSkroll(null).title, 'Untitled Skroll', 'null becomes a valid empty skroll');

  // a section with neither heading nor body is dropped
  const empty = normSkroll({ title: 'T', sections: [{ h: '', body: '' }, { h: 'real', body: 'x' }] });
  assert.strictEqual(empty.sections.length, 1, 'empty sections are dropped');

  // id derives deterministically from the title, and is slug-safe
  assert.strictEqual(normSkroll({ title: 'The Layer Stack!' }).id, 'the-layer-stack', 'id is a clean slug');
  assert.strictEqual(normSkroll({ title: 'A' }).id, normSkroll({ title: 'A' }).id, 'same title, same id');

  // compile round-trips the sections into the package a copy button hands over
  const pkg = compile(normSkroll({ title: 'Demo', tagline: 'tl', sections: [{ h: 'One', body: 'body' }] }));
  assert.ok(/# SKROLL — Demo/.test(pkg) && /## One/.test(pkg) && /body/.test(pkg), 'compile carries title + section');

  // KIND — the field that makes it a board
  assert.strictEqual(normSkroll({ title: 'T', kind: 'notice', sections: [{ h: 'a', body: 'b' }] }).kind, 'notice',
    'a valid kind is kept');
  assert.strictEqual(normSkroll({ title: 'T', kind: 'nonsense', sections: [{ h: 'a', body: 'b' }] }).kind, 'package',
    'an unknown kind falls back to package, the safe default');
  assert.strictEqual(normSkroll({ title: 'T', sections: [{ h: 'a', body: 'b' }] }).kind, 'package',
    'no kind → package, so every existing skroll keeps its meaning');
  // D2 — a devterm UI arrangement travels the board as a 'layout' skroll; the composition JSON rides
  // in a section, so no new field or store is needed for a setup to cross teams.
  assert.strictEqual(normSkroll({ title: 'Cinema desk', kind: 'layout',
    sections: [{ h: 'devterm-ui/v1', body: '{"format":"devterm-ui/v1"}' }] }).kind, 'layout',
    'a layout kind is a first-class board kind (D2 — share a devterm UI arrangement across teams)');

    // FRIEND ADDRESS — a 12-digit number is kept; anything else is public (null)
  assert.strictEqual(normSkroll({ title: 'T', friendAddress: '4821-9037-1155', sections: [{ h: 'a', body: 'b' }] }).friendAddress,
    '482190371155', 'a grouped address is normalised to 12 digits');
  assert.strictEqual(normSkroll({ title: 'T', friendAddress: 'not-a-number', sections: [{ h: 'a', body: 'b' }] }).friendAddress,
    null, 'a non-address is treated as PUBLIC, never a broken private');
  assert.strictEqual(normSkroll({ title: 'T', sections: [{ h: 'a', body: 'b' }] }).friendAddress, null,
    'no address → public by default');

    // TOOLS — inference names exactly the tools the content implies, and a declared list is kept
  assert.deepStrictEqual(inferTools({ sections: [{ h: 'x', body: 'run `curl -X POST /api/triangle`' }] }), ['signer'],
    'a curl/POST body infers the signer tool');
  assert.deepStrictEqual(inferTools({ sections: [{ body: '```\ncode\n```' }] }), ['code-block'],
    'a fenced block infers the code-block tool');
  assert.ok(inferTools({ sections: [{ body: 'load a ship.glb via GLTFLoader' }] }).indexOf('uploader') >= 0,
    'a .glb / GLTFLoader body infers the uploader');
  assert.ok(inferTools({ friendAddress: '138114019013', sections: [{ body: 'x' }] }).indexOf('friend-key') >= 0,
    'a friend address infers the crew-key tool');
  assert.deepStrictEqual(inferTools({ sections: [{ body: 'plain prose, nothing special' }] }), [],
    'plain content needs no tools — the forge stays quiet rather than offering everything');
  assert.deepStrictEqual(normSkroll({ title: 'T', toolsNeeded: ['signer', 'bogus'], sections: [{ h: 'a', body: 'b' }] }).toolsNeeded,
    ['signer'], 'a declared toolsNeeded is kept, unknown tools dropped');

    // the seed shelf is valid and non-empty
  const shelf = seed();
  assert.ok(shelf.length >= 4 && shelf.every((s) => s.sections.length), 'seed shelf is populated and every skroll has content');
  assert.deepStrictEqual([...new Set(shelf.map((s) => s.category))].sort(), ['comms', 'layers', 'tools', 'uploaders'], 'seed spans four categories');

  console.log('🟢 skrolls PASS — normalise clamps every field and never throws, unknown category → misc, '
    + 'empty sections drop, ids are deterministic slugs, compile carries the content, seed shelf valid');
}
