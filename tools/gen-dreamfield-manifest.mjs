#!/usr/bin/env node
// gen-dreamfield-manifest.mjs — regenerate dreamfield1/modules.json from index.html's script tags.
// Reads the CURRENT synchronous <script src> order (the load contract), classifies each into a
// domain (best-effort keyword match), and writes a registry. Never reorders index.html — this is
// the MAP, not the mover. Run after adding/removing a module:  node tools/gen-dreamfield-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(process.cwd(), 'public', 'dreamfield1');
const HTML = path.join(ROOT, 'index.html');
const OUT = path.join(ROOT, 'modules.json');

// ordered: most-specific first, broad catch-alls last. Best-effort — the PRIMARY value of the
// manifest is the exact ordered list; the domain label is a hint, not a build contract.
const DOMAINS = [
  ['vendor',        /three\.min|bloom|GLTFLoader|meshopt|satellite|gauss-splat|three\.js/],
  ['pure-math',     /field-lexicon|field-seed|field-seeker|field-spatial|field-perceive|field-orbit-formation|field-scale-probe|field-scale-lever|field-scale-card|graticule|field-trinocular|field-xela-math/],
  ['xela',          /xela/],
  ['crew-comms',    /crew|council|dialogue|banter|roster|mdr|comm|radio/],
  ['npc-bot',       /percy|honeypot|ava-bot|bot-classes|scout-body|vm-scouts|avatar|face|head-rig|body/],
  ['wish-quest',    /wish|beacon|quest|skroll|seed/],
  ['build-forge',   /build|forge|compose|gizmo|asset-resolve|inventory|scale|gate|drydock|board|designtree|shells|draft/],
  ['mycelia-graph', /mycelia|survey|resolve|scenegraph|graph/],
  ['interaction',   /hand|claw|spectral|xrmode|flymode|controller|pointer/],
  ['camera-view',   /camera|rig|clip|trinocular|lens|dolly|view|headset|pilot|compass|spatial|helm/],
  ['cockpit-ui',    /cockpit|seat|ui|hudl|hud|board|mobile|mode|guide|fx|layer-stack|panel|toolbar|context-menu|disengage|arrival|ovation/],
  ['presence-net',  /presence|identikey|identity|sovereign|invite|status|hold|pulse|marker|beacons|roster|room/],
  ['audio',         /audio|voice|sound|audiobus|ambient/],
  ['dream-game',    /dream|perceive|seeker|voyage|story|cinematic|collect|avoid|field-hold|world-status|iss-camera|gallery|scene-picker/],
  ['render-world',  /earth|planet|orbit|moon|nebula|shell|volumetric|sun|graticule|forcefield|onion|splat|trail|realism|sky|celestial|stars|galaxy|weather|great-circle|layer-stack|suntrack|orbs|dreams/],
  ['input-mobile',  /input|mobile|keyboard|firstrun|gpucheck|error-logger|ambient-sound|viewcam|inkline/],
];

function classify(src) {
  const base = src.split('/').pop().replace(/\?.*$/, '');
  for (const [dom, re] of DOMAINS) if (re.test(base)) return dom;
  return 'other';
}

function main() {
  const html = fs.readFileSync(HTML, 'utf8');
  // capture the FULL tag so we can tell executing scripts from non-executing placeholders
  const tags = [...html.matchAll(/<script([^>]*)src="([^"]+)"([^>]*)>/g)].map((m) => ({
    src: m[2].replace(/\?v=\d+$/, ''),
    executing: !/type=["']text\/plain["']/.test(m[1] + ' ' + m[3]),
    missing: /data-missing-module/.test(m[1] + ' ' + m[3]),
  }));
  const order = tags.map((t) => ({ src: t.src, domain: classify(t.src), executing: t.executing, missing: t.missing }));
  const domains = {};
  order.forEach((o) => { (domains[o.domain] = domains[o.domain] || []).push(o.src); });
  const executing = order.filter((o) => o.executing).length;

  fs.writeFileSync(OUT, JSON.stringify({
    generated: new Date().toISOString(),
    total: order.length,
    executing,
    placeholder: order.length - executing,
    note: 'Registry of public/dreamfield1/index.html script tags, in EXACT load order (synchronous — order is the contract, never reorder by hand). "executing:false" = type="text/plain" placeholder (missing/disabled module, NOT run). Domain labels are best-effort hints.',
    domains,
    order,
  }, null, 2));

  console.log('🟢 dreamfield-manifest PASS — ' + order.length + ' scripts (' + executing + ' executing, ' + (order.length - executing) + ' placeholder) → ' + Object.keys(domains).length + ' domains');
  Object.entries(domains).sort((a, b) => b[1].length - a[1].length).forEach(([d, files]) => console.log('  ' + d.padEnd(16) + files.length));
}

main();
