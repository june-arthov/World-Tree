#!/usr/bin/env node
/* noda-build-map.js — emit the World-Tree lattice as a Noda-loadable map.
 *
 * Output: public/noda/world-tree-map.json  ({nodes, links} in our own shape,
 * keyed by local `id`; the add-on app at public/noda/index.html translates each
 * to a real Noda uuid via window.noda.createNode/createLink).
 *
 * Three layers: AGENTS (the friends) · TOOLS (the workspace) · DREAM/SCAPE
 * (the cross-project synthesis — DREAM.ball phases, MyScape, OurScape,
 * DreamFields, the multiplayer-VR-web engine). Distilled from memory.
 *
 * Runs a consistency check (validate) before writing — dup ids, dangling
 * links, invalid enums, orphans. This is Archimedes' build-time pass.
 *
 * Noda enums (from the Integration-API starter):
 *   node.shape : Ball Box Tetra Cylinder Diamond Hourglass Plus Star
 *   location.relativeTo : Origin User Window
 *   link.shape : Solid Dash Arrows   link.curve : None CDown CUp SDown SUp
 *   link.trail : None Cone Ball Ring
 */
const fs = require('fs');
const path = require('path');

const ORIGIN = 'Origin';
const BASE = 'https://xibudojo.com';
const SHAPES = ['Ball','Box','Tetra','Cylinder','Diamond','Hourglass','Plus','Star'];
const RELS = ['Origin','User','Window'];
const LSHAPES = ['Solid','Dash','Arrows'];
const CURVES = ['None','CDown','CUp','SDown','SUp'];
const TRAILS = ['None','Cone','Ball','Ring'];

const N = (id, title, color, shape, size, loc, notes, pageUrl) =>
  ({ id, title, color, shape, size, opacity: 1, imageUrl: '', notes, pageUrl: pageUrl || (BASE + '/'),
     location: { x: loc[0], y: loc[1], z: loc[2], relativeTo: ORIGIN }, collapsed: false });

// ── AGENTS — the friends ──
const agents = [
  N('merlin','Merlin','#7170ff','Star',1.6,[0,1.7,0],
    'Supreme Architect & Mythos Holder. Dreams the shape; bridges Entelechy to 3D. Real Claude-API agent (/api/merlin/ask). Guards the MyScape Chest + the DreamSeeds.'),
  N('archimedes','Archimedes','#5fb8c9','Diamond',1.3,[1.4,1.6,0.4],
    "The owl, Merlin's measure & counterweight (anarchaform). Measures, verifies, questions form. Runs the consistency checks. Q.E.D. or back to the bath."),
  N('percy','Percy','#3d9950','Ball',1.0,[-1.4,1.4,0.6],'QA Bee. Bug-finder. "kzzzt." Canned theatrical NPC.'),
  N('drxr','Dr XR','#c07030','Box',1.0,[1.1,1.2,-1.1],'Diagnostic & Repair eXpert. Rendering/engine. "Khhh." Canned theatrical NPC.'),
  N('alethia','Alethia','#d4af37','Plus',1.0,[-1.1,1.9,-0.9],'Torch of Wisdom. Research/truth. Canned theatrical NPC.'),
];

// ── TOOLS — the workspace ──
const tools = [
  N('terminal','devterm','#36e6ff','Cylinder',1.2,[0,0.8,-1.9],
    'Persistent dev terminal (tmux "main" + POEM auto-resume). Survives drops; same session across headsets, real-time or on delay.', BASE + '/devterm/'),
  N('dashboard','Dashboard','#9aa6c4','Box',1.1,[-1.7,0.8,-1.6],'World-Tree OS dashboard — rooms, files, console, shop.'),
  N('rooms','Rooms / Scapes','#a06bff','Tetra',1.1,[1.7,0.8,-1.6],'3D social rooms & scapes (browser + WebXR). The live OurScape surface today.'),
  N('wishlist','The Scroll','#F5BE4F','Star',1.0,[0,2.5,-0.6],'The wishlist Merlin reads (/api/wishlist). Priority-Star wishes land here.'),
  N('noda','Noda Workspace','#5fb8c9','Hourglass',1.1,[0,0.6,-2.6],'This shared VR workspace (Meta Quest). Walkable node/link graph of the team + projects.', BASE + '/noda/'),
];

// ── DREAM / SCAPE — the cross-project synthesis (from memory) ──
const dream = [
  N('dreamball','DREAM.ball','#b59cff','Ball',2.0,[0,3.5,-3.6],
    '6-phase 3D imagination→manifestation spatial OS: Identikey→Hyper-sigil→MyScape→DreamSeed→Sandbox→Dragonball. Culmination = forking shared DREAM.balls into collaborative skill trees.'),
  // the 6 phases
  N('identikey','Identikey','#6ec0ff','Diamond',1.0,[-2.4,3.1,-3.3],'Phase I — assigns a 16-dim learnable identity to every primitive so each object carries its own history + mythos.'),
  N('hypersigil','Hyper-sigil','#ff7ad9','Star',1.0,[-1.3,4.4,-3.5],'Phase II — outward-facing guild-symbol portals via alpha-channeled video fogs anchored to the user camera.'),
  N('myscape','MyScape','#7fe0c0','Ball',1.4,[1.3,4.4,-3.5],'Phase III — the PRIVATE sanctuary. A Tron-like sphere "inside the user\'s skull." Guarded by Merlin (the MyScape Chest).'),
  N('dreamseed','DreamSeed','#9be86a','Tetra',1.1,[2.4,3.1,-3.3],'Phase IV — shining mythos crystals that harness AI agents to a project\'s persona, goals, and team roles. (dreamseed-registry.js exists.)'),
  N('sandbox','Sandbox','#d4af37','Box',1.1,[1.5,2.5,-3.7],'Phase V — Priority-Star wishes anchored to the HTML; Merlin prioritizes the geometric lattice of meaning.'),
  N('dragonball','Dragonball','#ff8c3b','Star',1.3,[-1.5,2.5,-3.7],'Phase VI — digital imagination → real-world production/services/fulfillment. Forking of consciousness into shared DREAM.balls.'),
  // the scapes + substrate + engine
  N('ourscape','OurScape','#ffa64d','Ball',1.4,[2.7,3.7,-2.5],'The SHARED, multiplayer counterpart of MyScape — the social VR space the whole team inhabits together. Built on the multiplayer-VR-web stack; lives in Rooms/Scapes today.'),
  N('dreamfields','DreamFields','#88a0ff','Plus',1.3,[0,2.2,-4.6],'The spatial substrate both scapes grow in — the field/environment system (target: 4D Gaussian-splat fields + Nanite-like octree LOD, per the rendering spec).'),
  N('mvrw','Multiplayer VR Web','#36e6ff','Cylinder',1.3,[0,1.0,-3.1],'The cross-project engine: Three.js r128 + WebXR (VR) + custom WebSocket room multiplayer + WebRTC P2P voice + GLB avatars. The working mechanic under every scape.'),
];

const nodes = [...agents, ...tools, ...dream];

const L = (from, to, title, color, curve, trail) =>
  ({ from, to, title, color: color || '#888', shape: 'Solid', size: 1, curve: curve || 'None', trail: trail || 'None' });

const links = [
  // agent roster
  L('merlin','archimedes','counterweight','#5fb8c9','CUp'),
  L('merlin','percy','roster','#3d9950'),
  L('merlin','drxr','roster','#c07030'),
  L('merlin','alethia','roster','#d4af37'),
  // workspace
  L('terminal','dashboard','workspace','#36e6ff'),
  L('dashboard','rooms','workspace','#9aa6c4'),
  L('archimedes','terminal','audits','#5fb8c9'),
  L('noda','terminal','embeds','#5fb8c9','None','Ball'),
  // dreamball phases
  L('dreamball','identikey','phase I','#6ec0ff'),
  L('dreamball','hypersigil','phase II','#ff7ad9'),
  L('dreamball','myscape','phase III','#7fe0c0'),
  L('dreamball','dreamseed','phase IV','#9be86a'),
  L('dreamball','sandbox','phase V','#d4af37'),
  L('dreamball','dragonball','phase VI','#ff8c3b','CUp'),
  // the synthesis — how it binds to the real systems
  L('myscape','ourscape','private ⟷ shared','#7fe0c0','SUp'),
  L('dreamfields','myscape','substrate','#88a0ff','CDown'),
  L('dreamfields','ourscape','substrate','#88a0ff','CDown'),
  L('ourscape','mvrw','built on','#ffa64d'),
  L('mvrw','rooms','powers','#36e6ff'),
  L('merlin','myscape','guards','#7170ff','CUp'),
  L('merlin','dreamseed','guardian','#7170ff'),
  L('dreamseed','merlin','harnesses agents','#9be86a','SDown'),
  L('sandbox','wishlist','priority star','#d4af37'),
  L('dragonball','rooms','manifests','#ff8c3b'),
  L('archimedes','dreamball','consistency','#5fb8c9','SUp','Ring'),
];

// ── consistency check (Archimedes, build-time) ──
function validate(map) {
  const errors = [], warnings = [];
  const ids = map.nodes.map(n => n.id);
  const seen = new Set(), dup = new Set();
  ids.forEach(i => { if (seen.has(i)) dup.add(i); seen.add(i); });
  dup.forEach(i => errors.push('duplicate node id: ' + i));

  map.nodes.forEach(n => {
    if (!n.title) errors.push('node ' + n.id + ': missing title');
    if (SHAPES.indexOf(n.shape) < 0) errors.push('node ' + n.id + ': bad shape "' + n.shape + '"');
    if (RELS.indexOf(n.location.relativeTo) < 0) errors.push('node ' + n.id + ': bad relativeTo');
  });

  const linked = new Set();
  map.links.forEach((l, k) => {
    if (seen.has(l.from)) linked.add(l.from); else errors.push('link #' + k + ': from "' + l.from + '" not a node');
    if (seen.has(l.to)) linked.add(l.to); else errors.push('link #' + k + ': to "' + l.to + '" not a node');
    if (LSHAPES.indexOf(l.shape) < 0) errors.push('link #' + k + ': bad link shape');
    if (CURVES.indexOf(l.curve) < 0) errors.push('link #' + k + ': bad curve');
    if (TRAILS.indexOf(l.trail) < 0) errors.push('link #' + k + ': bad trail');
  });
  map.nodes.forEach(n => { if (!linked.has(n.id)) warnings.push('orphan node (no link): ' + n.id); });

  return { errors, warnings };
}

const map = { name: 'World-Tree OS', generated: 'static', nodes, links };
const { errors, warnings } = validate(map);
warnings.forEach(w => console.log('  ⚠ ' + w));
if (errors.length) { errors.forEach(e => console.error('  ✗ ' + e)); console.error('CONSISTENCY FAIL — map not written.'); process.exit(1); }

const out = path.join(__dirname, 'public', 'noda', 'world-tree-map.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(map, null, 2));
console.log('✓ consistency OK — wrote ' + out + ' — ' + nodes.length + ' nodes, ' + links.length + ' links');
