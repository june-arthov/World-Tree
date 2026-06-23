#!/usr/bin/env node
/* noda-build-map.js — emit the World-Tree lattice as a Noda-loadable map.
 *
 * Output: public/noda/world-tree-map.json  ({nodes, links} in our own shape,
 * keyed by local `id`; the add-on app at public/noda/index.html translates each
 * to a real Noda uuid via window.noda.createNode/createLink).
 *
 * v1 content: the agent roster + the team's real tools (devterm, dashboard,
 * rooms, the wishlist scroll). CanonCraft / memory-graph nodes come later (b).
 *
 * Noda enums (from the Integration-API starter):
 *   node.shape : Ball Box Tetra Cylinder Diamond Hourglass Plus Star
 *   location.relativeTo : Origin User Window
 *   link.shape : Solid Dash Arrows   link.curve : None CDown CUp SDown SUp
 */
const fs = require('fs');
const path = require('path');

const ORIGIN = 'Origin';
const BASE = 'https://xibudojo.com';

// ── agents (the "friends") ──
const agents = [
  { id: 'merlin', title: 'Merlin', color: '#7170ff', shape: 'Star', size: 1.6,
    notes: 'Supreme Architect & Mythos Holder. Dreams the shape; bridges Entelechy to 3D. Real Claude-API agent (/api/merlin/ask).',
    pageUrl: BASE + '/', loc: [0, 1.7, 0] },
  { id: 'archimedes', title: 'Archimedes', color: '#5fb8c9', shape: 'Diamond', size: 1.3,
    notes: "The owl, Merlin's measure & counterweight (anarchaform). Measures, verifies, questions the form. Q.E.D. or back to the bath.",
    pageUrl: BASE + '/', loc: [1.4, 1.6, 0.4] },
  { id: 'percy', title: 'Percy', color: '#3d9950', shape: 'Ball', size: 1.0,
    notes: 'QA Bee. Bug-finder. "kzzzt." Canned theatrical NPC.', pageUrl: BASE + '/', loc: [-1.4, 1.4, 0.6] },
  { id: 'drxr', title: 'Dr XR', color: '#c07030', shape: 'Box', size: 1.0,
    notes: 'Diagnostic & Repair eXpert. Rendering/engine. "Khhh." Canned theatrical NPC.', pageUrl: BASE + '/', loc: [1.1, 1.2, -1.1] },
  { id: 'alethia', title: 'Alethia', color: '#d4af37', shape: 'Plus', size: 1.0,
    notes: 'Torch of Wisdom. Research/truth. Canned theatrical NPC.', pageUrl: BASE + '/', loc: [-1.1, 1.9, -0.9] },
];

// ── tools / in-room assets (the workspace) ──
const tools = [
  { id: 'terminal', title: 'devterm', color: '#36e6ff', shape: 'Cylinder', size: 1.2,
    notes: 'Persistent dev terminal (tmux session "main" + POEM). Survives drops; same session across headsets, real-time or on delay.',
    pageUrl: BASE + '/devterm/', loc: [0, 0.8, -1.9] },
  { id: 'dashboard', title: 'Dashboard', color: '#9aa6c4', shape: 'Box', size: 1.1,
    notes: 'World-Tree OS dashboard — rooms, files, console, shop.', pageUrl: BASE + '/', loc: [-1.7, 0.8, -1.6] },
  { id: 'rooms', title: 'Rooms / Scapes', color: '#a06bff', shape: 'Tetra', size: 1.1,
    notes: '3D social rooms & scapes (browser + VR). The spatial layer CiviCraft will map onto.', pageUrl: BASE + '/', loc: [1.7, 0.8, -1.6] },
  { id: 'wishlist', title: 'The Scroll', color: '#F5BE4F', shape: 'Star', size: 1.0,
    notes: 'The wishlist Merlin reads (/api/wishlist). Priority Star wishes land here.', pageUrl: BASE + '/', loc: [0, 2.5, -0.6] },
];

const nodes = [...agents, ...tools].map(n => ({
  id: n.id, title: n.title, color: n.color, shape: n.shape, size: n.size,
  opacity: 1, imageUrl: '', notes: n.notes, pageUrl: n.pageUrl,
  location: { x: n.loc[0], y: n.loc[1], z: n.loc[2], relativeTo: ORIGIN },
  collapsed: false,
}));

const L = (from, to, title, color, curve) =>
  ({ from, to, title, color: color || '#888', shape: 'Solid', size: 1, curve: curve || 'None', trail: 'None' });

const links = [
  L('merlin', 'archimedes', 'counterweight', '#5fb8c9', 'CUp'),
  L('merlin', 'percy', 'roster', '#3d9950'),
  L('merlin', 'drxr', 'roster', '#c07030'),
  L('merlin', 'alethia', 'roster', '#d4af37'),
  L('merlin', 'wishlist', 'reads', '#F5BE4F', 'CUp'),
  L('archimedes', 'terminal', 'audits', '#5fb8c9'),
  L('percy', 'rooms', 'watches', '#3d9950'),
  L('drxr', 'rooms', 'renders', '#c07030'),
  L('terminal', 'dashboard', 'workspace', '#36e6ff'),
  L('dashboard', 'rooms', 'workspace', '#9aa6c4'),
];

const map = { name: 'World-Tree OS', generated: 'static', nodes, links };
const out = path.join(__dirname, 'public', 'noda', 'world-tree-map.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(map, null, 2));
console.log('wrote ' + out + ' — ' + nodes.length + ' nodes, ' + links.length + ' links');
