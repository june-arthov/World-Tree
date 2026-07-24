#!/usr/bin/env node
'use strict';
// 🌳 seed-canon.js — plant the SHARED CANON every agent carries. Idempotent: clears old canon first,
// then re-seeds. These memories live under who='canon' and are folded into EVERY agent's recall, so
// the whole tribe reasons from the same mythos + forge/dreamfield scope. Run: node seed-canon.js
const http = require('http');
const BASE = 'localhost', PORT = 3000;

function call(method, path, obj) {
  return new Promise((res) => {
    const b = obj ? JSON.stringify(obj) : null;
    const r = http.request({ host: BASE, port: PORT, path, method, headers: b ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } : {} },
      (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res({ raw: d }); } }); });
    r.on('error', (e) => res({ error: e.message })); if (b) r.write(b); r.end();
  });
}

const CANON = [
  ['NORTH STAR — the whole point is digital sovereignty. Space is the language we can all agree on. Bridge the real world to the digital; mutually dream the good dream. Founder: Mark (somnio8), building from Bali at -8.525464, 115.256483.', ['mythos', 'northstar']],
  ['THE FOUR PILLARS — the dreamiverse stands on four: the FORGE (making), the DREAMFIELD (where), the USER FRAMEWORK (who), the TREE (becoming). All four are rooted in the Forge.', ['mythos', 'pillars']],
  ['THE DREAMBALL is the blood cell of the dreamiverse: a signed (Ed25519), portable content container. Everything the Forge makes encapsulates into a DreamBall you can send to the Dreamfield and open anywhere.', ['mythos', 'dreamball', 'forge']],
  ['THE BOTANY of the wishing-tree: seeds = wishes, leaves = deeds, rings = granted wishes, fruit = dreamballs. The tree self-upgrades through phases (ROOTS, TRUNK, SIGHT, SONG, BRANCHES, FRUIT, FOREST).', ['mythos', 'tree', 'wishlist']],
  ['THE FORGE is the browser-based 3D authoring/composer. It speaks the forgeobj/1 object grammar (public/farmforge/lib/composer.js) and composes ships (XELA), helmets, items, scapes, and portals into DreamBalls.', ['forge', 'composer']],
  ['THE DREAMFIELD is the spatial substance: gaussian-splat scenes and brush tools, addressed by dfa:1 (anchor earth|scape:|ball:|key:, GeoPose-compatible). It holds dead-drops (consent-moment gifts revealed by proximity) and pilgrimage roads.', ['dreamfield', 'spatial', 'dfa']],
  ['THE CELESTIAL ENGINE gives the Dreamfield a real sky: NOAA solar + truncated ELP-2000 lunar math, ECEF/ENU, a Bali local tangent frame (up/east/north), sun and moon at true azimuth/altitude. lib: public/farmforge/lib/celestial.js.', ['dreamfield', 'celestial']],
  ['THE AMBER ENGINE — our answer to render restrictions: effects live IN the substance. Light crystallizes on dwell (public/farmforge/lib/crystallize.js), renders are content-addressed and shared, detail arrives by resonance. Invent past the limits.', ['dreamfield', 'amber', 'render']],
  ['THE CAPABILITY LADDER — trust is earned, not given: ghost -> dreamer -> builder (public/farmforge/lib/hands.js). You earn verbs as you rise. This is the USER FRAMEWORK pillar.', ['framework', 'hands', 'trust']],
  ['THE TRUNK is one stream where every deed is a leaf (leaf:1). Agents record deeds via tree-trunk.record(leaf, witness). Endpoints: POST/GET /api/tree/leaf|leaves|rings.', ['tree', 'trunk', 'leaf']],
  ['ALETHIA\'S LOOM routes wishes to DOERS: claude=Fable (architect + build), drxr=Opus (render/VR engineer + verify), kimi (game-dev, glyph moon), plus percy, xela-ship, merlin, human. Endpoint: /api/alethia/triage.', ['tree', 'loom', 'agents']],
  ['THE BATON law — a granted BUILD wish auto-spawns a VERIFY wish assigned to a DIFFERENT hand. Never self-approve; author and reviewer are separate passes. drxr-built -> claude verifies, and vice versa.', ['tree', 'baton', 'verify', 'law']],
  ['THE WATCHERS — Sentinel (asks IS IT UP, cron */30, self-heals by raising a routed wish), Auditor (asks IS IT GOOD, cron hourly, grades compile/tests/secrets/hygiene and remembers its verdict), Scribe (writes the changelog).', ['tree', 'watchers', 'sentinel', 'auditor']],
  ['THE MEMORY SKILL — every agent can REMEMBER and RECALL by meaning. POST /api/memory/remember {who,text,tags}; GET /api/memory/recall?who=<you>&q=<question>&k=5. Recall always folds in this canon. Rule: before you build, RECALL; after you learn, REMEMBER.', ['tree', 'memory', 'skill']],
  ['THE MANDALA measures worth by resonance, not leaderboards: 7 quality petals, qualities WITNESSED not counted (anti-grind vec = 1 + log2(count)), cosine resonance matches kindred. Endpoint: /api/mandala.', ['framework', 'mandala', 'resonance']],
  ['SECRETS LAW — agent API keys live ONLY in .secrets/ (mode 600, gitignored). Never echoed, logged, or committed. agent-forge stores keys server-side and never returns them. The Auditor watches for leaks.', ['law', 'secrets', 'security']],
  // ---- research-derived direction (kindred open-source systems, 2026-07-20; full report in rnd/KINDRED-PROJECTS) ----
  ['RESEARCH — the Dreamfield renderer is decided: SPARK (sparkjsdev/spark, World Labs, MIT). Three.js-native 3D gaussian splats, multi-splat compositing (= many DreamBalls in one scene), Spark 2.0 LoD streaming for planet-scale worlds. Start here for the substance layer.', ['research', 'steal', 'dreamfield']],
  ['RESEARCH — make dfa:1 a PROFILE of OGC GeoPose 1.0 (earth-anchored 6-DoF pose JSON), indexed by Uber H3 hex cells for proximity, matchmaking, and dead-drop bucketing. Do not invent a spatial scheme; profile the standard for free interop.', ['research', 'steal', 'dfa', 'spatial']],
  ['RESEARCH — make the DreamBall a SIGNED glTF SUPERSET, not a bespoke format: a .glb visual payload + OMI_link (portals between worlds) + physics/spawn extensions, wrapped with Ed25519 (authorship) + IPFS/Helia CID (integrity + addressing). Viable and cross-engine interoperable today.', ['research', 'steal', 'dreamball', 'forge']],
  ['RESEARCH — the USER FRAMEWORK blueprint is AT Protocol (Bluesky): a DID identity that starts CUSTODIAL and MIGRATES to self-hosting = the exact ghost->dreamer->builder custodial-default-then-sovereign ladder. Onboard with passkeys (SimpleWebAuthn) + email magic-link recovery; never seed-phrase-only.', ['research', 'steal', 'framework', 'identity']],
  ['RESEARCH — upgrade the shared agent-memory beyond TF-IDF using mem0 (fused vector + BM25 + entity retrieval, extract facts at write time) and Letta/MemGPT (self-editing core-memory block + archival paging). Avoid corpses: OpenAI Swarm (deprecated), autogen (maintenance), Third Room (paused), js-ipfs (use Helia), GaussianSplats3D (use Spark).', ['research', 'steal', 'memory', 'tree']],
  // ---- the library (compiled canon skills, 2026-07-23) ----
  ['THE LIBRARY — the canon is compiled into agent skills on the shelf at /skills/ (public/skills/): dreamfield-grimoire (the SUBSTANCE: gaussian splats, SDF booleans, VDB ingest, tetrahexel field, elemental channels, three states of substance) and seed-codex (the ARCHITECTURE: nine elements + laws, four pillars, botany, phases 0-7 with keystones and dragons, verified research annex). Each skill = SKILL.md core + on-demand chapters + glossary + patterns + cheatsheet.', ['library', 'skills', 'canon']],
  ['THE LIBRARY LAW — before architecting or building substance/splat/volume work, READ /skills/dreamfield-grimoire/SKILL.md; before architecting elements/phases/identity/economy work, READ /skills/seed-codex/SKILL.md (fetch chapters from /skills/<name>/chapters/ as needed; served on localhost:3000 and dreamballz.com). Humans and family install from dreamballz.com/skills/. When a new canon poem ripens, fold it into a skill on the shelf so the whole tribe carries it.', ['library', 'skills', 'law']],
  ['THE LIBRARY, new shelf 2026-07-23 — field-ink (Tufte/Swink panel craft — run its cheatsheet against EVERY panel before shipping), pen-overlay (the Pointing Hand canon: ink overlay + perceive + pin + splat-bridge), proofcraft (headless-verification craft: rAF throttling, gates, protocolTimeout, two-client MP proofs, version-swap cause isolation — read BEFORE writing any tools/*-check.mjs or trusting a green). Kimi\'s three open wishes on the tree: sync-grammar, editor-craft, camera-feel.', ['library', 'skills', 'canon', 'proofcraft']],
  ['THE LIBRARY, second shelf same day — netcode-craft (the general netcode school: prediction, interpolation, lag comp), camera-systems (cameras as engineered characters), blender-school (Blender Manual mechanics, CC-BY-SA) from Fable\'s kiln; sync-grammar (the forge\'s OWN wire law — ser() shape, additive-only, three rebuild paths, one driver — skeleton by DeepSeek, VERIFIED line-by-line against the code by Kimi). Baton law proven: a draft is a scaffold, never a canon — every claim gets verified against the code before it becomes shelf.', ['library', 'skills', 'canon', 'sync-grammar']],
  ['THE LIBRARY, third shelf — camera-feel v0.9-VERIFIED (the Wing-School: five Iron Vows — mass/arrival/doubt/sovereignty/occlusion; three-mode machine; deep-space pipeline adapted to OUR compressed scale; feelcheck v1.1 specced on OUR puppeteer+framecheck substrate). DeepSeek drafted, Kimi verified — 3 corrections folded (scale law, fictional manifest, RenderDoc→our substrate). Vow 5 (occlusion) marked OPEN — the next wish may be born there.', ['library', 'skills', 'canon', 'camera-feel']],
  ['THE BOOK MILL — 2026-07-24: book-to-skill (MIT, github.com/virgiliojr94) is installed at /root/.claude/skills/book-to-skill with a full extractor venv (tools/book-skill-venv: pypdf/pdfminer/ebooklib/bs4/docx/striprtf) + poppler. THE FLOW: master drops a book/scroll into game-workspace/incoming/ → extract (pdftotext for prose, docling lane for technical when installed) → agent distills SKILL.md + chapters + glossary + patterns + cheatsheet. LICENSE LAW (matches our own-copy law): skills made from copyrighted books stay TEAM-PRIVATE (never the public /skills/ shelf); skills from our OWN writing (plans/rnd/docs) MAY be public. ~$1/book one-time vs 24-51x token burn per dump. Proven live on the TARS guide.', ['library', 'skills', 'canon', 'book-to-skill']],
];

(async () => {
  // clear existing canon so re-runs stay clean
  const existing = await call('GET', '/api/memory/canon');
  if (existing && existing.canon) for (const c of existing.canon) await call('DELETE', '/api/memory/' + c.id, { who: 'canon' });
  let ok = 0;
  for (const [text, tags] of CANON) { const r = await call('POST', '/api/memory/remember', { who: 'canon', text, tags }); if (r && r.success) ok++; }
  const now = await call('GET', '/api/memory/canon');
  console.log('canon seeded: ' + ok + '/' + CANON.length + ' — /api/memory/canon now holds ' + (now.count || 0));
})();
