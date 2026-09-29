#!/usr/bin/env node
// learn-loop.js — the trace-driven learning loop (OpenJarvis's one genuinely-new idea, ported to
// a pure-Node slice). Reads the wishlist + brain ledger and emits CONCRETE tuning deltas for the
// two oracles:
//
//   PERCY   (perception) — which defect classes actually get resolved (granted/done/quest) vs
//             stuck (pending/dropped). Weight his attention toward the classes that pay off.
//   ALETHIA (wish triage) — which traits predict a wish being promoted to a QUEST (the "NOW" call).
//             Bias her triage toward those traits.
//
// Run:  node tools/learn-loop.js           # one pass — prints the delta + writes data/mdr-learn.json
//       node tools/learn-loop.js --self-test
//
// Pure + testable; data-only (reads wishlist + brain-usage, never mutates the tree).
'use strict';
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const OUT = path.join(DATA, 'mdr-learn.json');
const PERCEPTION_AGENTS = new Set(['percy', 'honeypot']);
const RESOLVED = new Set(['done', 'granted', 'quest']);
const STUCK = new Set(['pending', 'dropped', 'set-down']);

const CLASSES = [
  { name: 'lighting/shader', re: /shader|light|glow|bright|dark|illuminat|gamma|bloom|exposure|tone/i },
  { name: 'geometry', re: /geometr|mesh|float|anchor|vert|tether|trajectory|clipp|polygon/i },
  { name: 'texture/material', re: /texture|material|missing|skin|albedo|normal map|map\b/i },
  { name: 'scene/emptiness', re: /empty|near-black|barren|void|no ground|horizon|scale reference|sparse/i },
  { name: 'ui/label', re: /label|marker|readout|\bui\b|\bhud\b|panel|button|distance field|sign|tag|indicator/i },
  { name: 'performance', re: /fps|frame|lag|slow|stutter|performance|dropped frame|draw call/i },
];

function classify(text) {
  const t = String(text || '');
  for (const c of CLASSES) if (c.re.test(t)) return c.name;
  return 'other';
}

// a PHANTOM report is the harness seeing its own reflection (SwiftShader software-WebGL can't render
// the Earth's custom sRGB ShaderMaterial, so the capture comes back near-black/starfield/"0 objects"),
// NOT a real field defect. The phantom-filter in percy-inspect.js already suppresses these going
// forward; this excludes the ones already planted so the resolution-rate stays honest.
const PHANTOM_RE = /software render|swiftshader|unaccelerated|0 objects|objects 0|meshes 0|tris 0|not rendered|near-black|flat black|near-empty|nearly empty|starfield/i;
function isPhantom(text) { return PHANTOM_RE.test(String(text || '')); }

// pure: per-class resolution stats for the perception bots (phantom reports excluded + counted apart)
function percyStats(wishes) {
  const m = {};
  let phantom = 0;
  wishes.filter((w) => PERCEPTION_AGENTS.has(w.agent)).forEach((w) => {
    if (isPhantom(w.text)) { phantom++; return; }
    const cls = classify(w.text);
    m[cls] = m[cls] || { total: 0, resolved: 0, stuck: 0 };
    m[cls].total++;
    if (RESOLVED.has(w.status)) m[cls].resolved++;
    else if (STUCK.has(w.status)) m[cls].stuck++;
  });
  const rows = Object.keys(m).map((cls) => ({
    cls, total: m[cls].total, resolved: m[cls].resolved, stuck: m[cls].stuck,
    rate: m[cls].total ? (m[cls].resolved / m[cls].total) : 0,
  })).sort((a, b) => b.rate - a.rate);
  return { rows, phantom };
}

// pure: which traits predict quest-promotion (Alethia's triage signal)
function questTraits(wishes) {
  const inScope = wishes.filter((w) => w.status && w.priority != null);
  const buckets = { low: [0, 3], mid: [4, 6], high: [7, 10] };
  const byPriority = {};
  Object.keys(buckets).forEach((b) => {
    const [lo, hi] = buckets[b];
    const ws = inScope.filter((w) => w.priority >= lo && w.priority <= hi);
    const q = ws.filter((w) => w.status === 'quest').length;
    byPriority[b] = { n: ws.length, quests: q, rate: ws.length ? q / ws.length : 0 };
  });
  // top agents by quest-promotion rate (min 5 wishes)
  const byAgent = {};
  inScope.forEach((w) => { byAgent[w.agent] = byAgent[w.agent] || { n: 0, q: 0 }; byAgent[w.agent].n++; if (w.status === 'quest') byAgent[w.agent].q++; });
  const agents = Object.keys(byAgent).map((a) => ({ agent: a, n: byAgent[a].n, q: byAgent[a].q, rate: byAgent[a].n ? byAgent[a].q / byAgent[a].n : 0 }))
    .filter((a) => a.n >= 5).sort((a, b) => b.rate - a.rate).slice(0, 5);
  return { byPriority, agents };
}

function delta(wishes) {
  const ps = percyStats(wishes);
  const top = ps.rows.filter((r) => r.total >= 3 && r.rate >= 0.5).slice(0, 3);
  const bottom = ps.rows.filter((r) => r.total >= 3 && r.rate < 0.3).slice(-3);
  const qt = questTraits(wishes);
  return { percy: { top, bottom, all: ps.rows, phantom: ps.phantom }, alethia: qt, generated: new Date().toISOString() };
}

function readJSON(file, fb) { try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); } catch (e) { return fb; } }

function main() {
  const wl = readJSON('wishlist.json', { wishes: [] });
  const wishes = wl.wishes || wl || [];
  const d = delta(wishes);

  console.log('[learn] ' + wishes.length + ' wishes · ' + wishes.filter((w) => PERCEPTION_AGENTS.has(w.agent)).length + ' perception · ' + d.percy.phantom + ' phantom (excluded)');
  console.log('\nPERCY — defect classes by resolution rate (phantom reports excluded):');
  d.percy.all.forEach((r) => {
    console.log('  ' + (r.rate * 100).toFixed(0).padStart(3) + '% ' + r.cls.padEnd(18) + r.resolved + '/' + r.total + ' resolved');
  });
  if (d.percy.top.length) console.log('  → bias attention toward: ' + d.percy.top.map((r) => r.cls).join(', '));
  if (d.percy.bottom.length) console.log('  → deprioritize: ' + d.percy.bottom.map((r) => r.cls).join(', '));

  console.log('\nALETHIA — quest-promotion traits:');
  const bp = d.alethia.byPriority;
  console.log('  priority → quest rate: low ' + (bp.low.rate * 100).toFixed(0) + '% · mid ' + (bp.mid.rate * 100).toFixed(0) + '% · high ' + (bp.high.rate * 100).toFixed(0) + '%');
  if (d.alethia.agents.length) console.log('  → bias triage toward agents: ' + d.alethia.agents.map((a) => a.agent + ' (' + (a.rate * 100).toFixed(0) + '%)').join(', '));

  try { fs.writeFileSync(OUT, JSON.stringify(d, null, 2)); console.log('\n[learn] delta written → data/mdr-learn.json'); } catch (e) {}
}

if (require.main === module) {
  if (process.argv.includes('--self-test')) {
    const assert = require('assert');
    assert.strictEqual(classify('floating geometry with no anchor'), 'geometry');
    assert.strictEqual(classify('shader lighting reads cold'), 'lighting/shader');
    assert.strictEqual(classify('the scene is near-black and empty'), 'scene/emptiness');
    assert.strictEqual(classify('unlabeled body needs a marker tag'), 'ui/label');
    assert.ok(isPhantom('software renderer — 74% near-black scene'), 'software-render phantom detected');
    assert.ok(isPhantom('scene nearly empty — starfield dominates'), 'near-empty phantom detected');
    assert.ok(!isPhantom('floating geometry with no anchor'), 'real defect not phantom');
    const wishes = [
      { agent: 'percy', text: 'floating geometry', status: 'done' },
      { agent: 'percy', text: 'floating geometry again', status: 'granted' },
      { agent: 'percy', text: 'near-black scene', status: 'pending' },
      { agent: 'percy', text: 'software renderer 74% near-black', status: 'dropped' },
      { agent: 'honeypot', text: 'shader light cold', status: 'quest' },
      { agent: 'honeypot', text: 'no ground or horizon for scale', status: 'pending' },
      { agent: 'honeypot', text: 'no ground plane again', status: 'dropped' },
    ];
    const ps = percyStats(wishes);
    assert.strictEqual(ps.phantom, 2, 'two near-black wishes counted as phantom');
    const geo = ps.rows.find((r) => r.cls === 'geometry');
    assert.strictEqual(geo.resolved, 2, 'geometry resolves 2/2');
    assert.strictEqual(geo.rate, 1, 'geometry rate 100%');
    const scene = ps.rows.find((r) => r.cls === 'scene/emptiness');
    assert.strictEqual(scene.resolved, 0, 'scene resolves 0/2');
    assert.strictEqual(scene.stuck, 2, 'scene stuck 2');
    const d = delta(wishes);
    assert.ok(Array.isArray(d.percy.all) && d.alethia, 'delta shape');
    console.log('🟢 learn-loop PASS — defect classification + resolution-rate + quest-trait analysis');
  } else {
    main();
  }
}
