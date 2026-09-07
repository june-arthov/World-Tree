#!/usr/bin/env node
/* poem-connectome/build.js — make the POEM memory palace WALKABLE.
 *
 * Aknarim-doc distilled to the real, grounded core: spatial memory (the loci method —
 * how mammalian brains recall best). Reads the actual memory graph
 * (~/.claude/projects/-root-dashboard-v3/memory/*.md): each memory = a soma (node),
 * each [[wikilink]] = a synapse (edge). Emits public/noda/poem-connectome-scape.json,
 * reachable in /egg via the 🏺 Palace of Memory portal. Regenerate when memory changes.
 *
 * Rejected from the source doc (honest): 4nm EM scans, FFN flood-fill, 1.8PB twins,
 * F1-99.2% proofreading — metaphor, not buildable for a notes system. Kept: palace =
 * spatial graph; [[links]] = synapses; short paths (Rent's rule) = link liberally.
 */
const fs = require('fs'), path = require('path');
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
const OUT = path.join(__dirname, '..', 'public', 'noda', 'poem-connectome-scape.json');

// type → colour/shape (the "neuropil regions")
const TYPE = {
  user:      { color:'#ffa64d', shape:'Ball'     },
  feedback:  { color:'#9be86a', shape:'Plus'     },
  project:   { color:'#5fb8c9', shape:'Box'      },
  reference: { color:'#b59cff', shape:'Diamond'  },
  memory:    { color:'#cfe9ff', shape:'Tetra'    },
};

function fm(text){
  var m = text.match(/^---\s*\n([\s\S]*?)\n---/), o = {};
  if (m) m[1].split('\n').forEach(function(l){ var i=l.indexOf(':'); if(i<1) return; var k=l.slice(0,i).trim(); var v=l.slice(i+1).trim().replace(/^["']|["']$/g,''); if(k==='name'||k==='description'||k==='type'||k==='node_type') o[k]=v; });
  return o;
}

// 🫧 memory poems — crystallized verse rides each soma's notes, so the palace
// can RECITE a memory, not just label it. Missing poem → label only.
function poemFor(name){
  try {
    var p = path.join(__dirname, '..', 'poem-vault', 'memory', name + '.poem.md');
    var raw = fs.readFileSync(p, 'utf8');
    var seen = 0, out = [];
    raw.split('\n').forEach(function(line){ if(/^---\s*$/.test(line)){ seen++; return; } if(seen >= 2) out.push(line); });
    var verse = out.join('\n').replace(/^#.*\n/, '').trim();
    return verse || null;
  } catch (e) { return null; }
}

var files = fs.readdirSync(MEM).filter(function(f){ return f.endsWith('.md') && f !== 'MEMORY.md'; });
var mem = [];
files.forEach(function(f){
  var raw = fs.readFileSync(path.join(MEM, f), 'utf8'), h = fm(raw);
  var name = h.name || f.replace(/\.md$/,'');
  var body = raw.replace(/^---[\s\S]*?---/, '');
  var links = (body.match(/\[\[([a-z0-9-]+)\]\]/g) || []).map(function(s){ return s.slice(2,-2); });
  mem.push({ name: name, type: (h.type||'memory'), desc: (h.description||'').slice(0,140), links: links });
});

var ids = {}; mem.forEach(function(m){ ids[m.name]=m; });
var nodes = [], links = [];
function node(id, title, type, size, x, y, z, notes){
  var t = TYPE[type] || TYPE.memory;
  nodes.push({ id, title, color:t.color, shape:t.shape, size, opacity:1, imageUrl:'', notes:notes||'',
    pageUrl:'https://xibudojo.com/', location:{x,y,z,relativeTo:'Origin'}, collapsed:false });
}
function L(from,to,color){ links.push({ from, to, title:'synapse', color:color||'#5b6b80', shape:'Solid', size:1, curve:'None', trail:'None' }); }

// the palace core
node('poem','🏺 Palace of Memory','reference',1.9,0,2.6,-3.8,'POEM — Persistent memory as a walkable connectome. Each soma is a memory; each synapse a [[link]]. Spatial recall = how mammalian brains hold the most. labuladong/loci: walk it, remember it.');

// somata, ringed and tiered by region
var R=2.9, cz=-3.8;
mem.forEach(function(m,i){
  var a=(i/mem.length)*Math.PI*2, tier=({user:0,feedback:1,project:2,reference:3,memory:2})[m.type]||2;
  var poem = poemFor(m.name);
  var notes = m.desc + (poem ? '\n\n' + poem : '');
  node(m.name, m.name.replace(/-/g,' '), m.type, 1.0, Math.cos(a)*R, 1.0+tier*0.55, cz+Math.sin(a)*R, notes);
  L('poem', m.name, (TYPE[m.type]||TYPE.memory).color);
});
// synapses (only between somata that exist — no dangling)
mem.forEach(function(m){ m.links.forEach(function(t){ if (ids[t] && t!==m.name) L(m.name, t, '#7fe0c0'); }); });

// consistency (Archimedes)
var seen={}, errs=[]; nodes.forEach(function(n){ if(seen[n.id])errs.push('dup '+n.id); seen[n.id]=1; });
links.forEach(function(l,k){ if(!seen[l.from])errs.push('link#'+k+' from '+l.from); if(!seen[l.to])errs.push('link#'+k+' to '+l.to); });
if(errs.length){ errs.forEach(function(e){console.error('  ✗ '+e);}); process.exit(1); }

fs.writeFileSync(OUT, JSON.stringify({ name:'POEM · Palace of Memory', generated:'connectome', nodes, links }, null, 2));
console.log('🏺 palace — '+nodes.length+' somata, '+links.length+' synapses → '+OUT);
