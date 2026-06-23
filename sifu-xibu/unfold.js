#!/usr/bin/env node
/* sifu-xibu/unfold.js — unfurl Sifu Xibu's soul into a walkable environment.
 *
 * Reads SOUL.md + every room .md under the floor-N dirs, stacks floors as Y-layers, rings
 * the rooms within each floor, and emits a Noda-shaped scape:
 *     public/noda/sifu-xibu-scape.json
 * Walk it at:  xibudojo.com/egg?map=sifu-xibu-scape
 *
 * "Floors of layers you unfold to generate your environment" — literally: each
 * floor's `floor:` number becomes its height; the soul seed connects them.
 */
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const SHAPES = ['Ball','Box','Tetra','Cylinder','Diamond','Hourglass','Plus','Star'];

function fm(text){
  var m = text.match(/^---\s*\n([\s\S]*?)\n---/); var o = {};
  if (m) m[1].split('\n').forEach(function(l){
    var i = l.indexOf(':'); if (i < 1) return;
    o[l.slice(0,i).trim()] = l.slice(i+1).trim().replace(/^["']|["']$/g, '');
  });
  return o;
}

// gather rooms from floor dirs
var floors = {};
fs.readdirSync(ROOT).filter(function(d){ return /^floor-/.test(d) && fs.statSync(path.join(ROOT,d)).isDirectory(); }).sort()
  .forEach(function(dir){
    fs.readdirSync(path.join(ROOT,dir)).filter(function(f){ return f.endsWith('.md'); }).sort().forEach(function(f){
      var o = fm(fs.readFileSync(path.join(ROOT,dir,f),'utf8'));
      o.floor = parseInt(o.floor, 10); if (isNaN(o.floor)) return;
      (floors[o.floor] = floors[o.floor] || []).push(o);
    });
  });
var soul = fm(fs.readFileSync(path.join(ROOT,'SOUL.md'),'utf8'));

var nodes = [], links = [];
function node(id, r, size, x, y, z){
  nodes.push({ id: id, title: r.title || id, color: r.color || '#caa46a', shape: SHAPES.indexOf(r.shape)>=0 ? r.shape : 'Ball',
    size: size, opacity: 1, imageUrl: '', notes: r.notes || '', pageUrl: 'https://xibudojo.com/',
    location: { x: x, y: y, z: z, relativeTo: 'Origin' }, collapsed: false });
}
function L(from, to, title, color, curve){ links.push({ from: from, to: to, title: title, color: color||'#8a6f4e', shape: 'Solid', size: 1, curve: curve||'None', trail: 'None' }); }
function hubOf(fl){ var list = floors[fl]; var h = list.filter(function(r){ return String(r.hub)==='true'; })[0]; return (h || list[0]).name; }

// the seed, centered
node('soul', soul, 1.8, 0, 2.6, -3.6);

var keys = Object.keys(floors).map(Number).sort(function(a,b){ return a-b; });
keys.forEach(function(fl){
  var list = floors[fl], y = 1 + fl * 1.6, R = 1.4;
  list.forEach(function(r, i){
    var a = (i / list.length) * Math.PI * 2;
    node(r.name, r, 1.0, Math.cos(a)*R, y, -3.6 + Math.sin(a)*R);
    if (i > 0) L(list[i-1].name, r.name, 'floor ' + fl, r.color);
  });
  if (list.length > 2) L(list[list.length-1].name, list[0].name, 'floor ' + fl, list[0].color);
  L('soul', hubOf(fl), 'unfolds', '#caa46a', 'CUp');
});
for (var i = 0; i < keys.length - 1; i++) L(hubOf(keys[i]), hubOf(keys[i+1]), 'stairs', '#b5835a', 'SUp');

// consistency (Archimedes' pass)
var ids = {}, errs = [];
nodes.forEach(function(n){ if (ids[n.id]) errs.push('dup id ' + n.id); ids[n.id] = 1; });
links.forEach(function(l, k){ if (!ids[l.from]) errs.push('link#'+k+' from '+l.from); if (!ids[l.to]) errs.push('link#'+k+' to '+l.to); });
if (errs.length){ errs.forEach(function(e){ console.error('  ✗ ' + e); }); console.error('UNFOLD FAIL'); process.exit(1); }

var out = path.join(ROOT, '..', 'public', 'noda', 'sifu-xibu-scape.json');
fs.writeFileSync(out, JSON.stringify({ name: 'Sifu Xibu — the dojo', generated: 'unfold', nodes: nodes, links: links }, null, 2));
console.log('🐕 unfolded — ' + nodes.length + ' rooms across ' + keys.length + ' floors, ' + links.length + ' links → ' + out);
