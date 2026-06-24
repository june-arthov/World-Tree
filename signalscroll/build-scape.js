#!/usr/bin/env node
/* signalscroll/build-scape.js — Sifu Xibu's SignalScroll: the console in the secret
 * backroom of the Library. Walkable group SignalCode workbook. Emits
 * public/noda/signalscroll-scape.json; portal in /egg.
 *
 * TO PIN AN UPLOADED SCHEMATIC: add it to IMAGES below (file lives in
 * game-workspace/assets/ via /upload/), then `node signalscroll/build-scape.js`.
 * Nodes with imageUrl render as picture-planes in the egg (buildLattice supports it).
 */
const fs = require('fs'), path = require('path');

// ── uploaded schematics to pin (from /upload/ -> game-workspace/assets/) ──
const IMAGES = [
  // { id:'schematic-1', title:'Console Schematic', file:'console-schematic.png' },
];

const N = (id, title, color, shape, size, loc, notes, imageUrl) =>
  ({ id, title, color, shape, size, opacity:1, imageUrl: imageUrl||'', notes,
     pageUrl:'https://xibudojo.com/', location:{x:loc[0],y:loc[1],z:loc[2],relativeTo:'Origin'}, collapsed:false });

const G='#caa46a', S='#9fe8ff', cz=-3.8;
const nodes = [
  N('console','📜 SignalScroll Console',G,'Star',2.0,[0,2.4,cz],
    "Sifu's console in the secret backroom of the Library. The group's SignalCode workbook — doctrine, source vault, build-law, receipts. Intent starts in words; trust ends in tests, evidence, controls, telemetry."),
  // the 6 commitments (inner ring)
  N('c1-requirements','Requirements first',S,'Diamond',1.0,[-2.3,3.0,cz-0.2],'Define interfaces & constraints before prompting for code.'),
  N('c2-prompts-in-repo','Prompts in-repo',S,'Box',1.0,[2.3,3.0,cz-0.2],'Prompts/instructions are versioned, reviewed artifacts (PROMPTS.md).'),
  N('c3-test-first','Test-first oracles',S,'Tetra',1.0,[-3.0,2.0,cz],'Tests define "correct" before code is trusted.'),
  N('c4-execution','Execution-grounded',S,'Ball',1.1,[3.0,2.0,cz],'Run it; verify against execution, not vibes. (Archimedes: show me the bath.)'),
  N('c5-secure-pipeline','Secure pipelines',S,'Plus',1.0,[-1.4,1.4,cz+0.2],'Least privilege, scoped secrets, guard indirect prompt-injection.'),
  N('c6-operability','Operability by default',S,'Cylinder',1.0,[1.4,1.4,cz+0.2],'Metrics, traces, logs, runbooks from day one.'),
  // source vault layers
  N('vault-open','Open Standards',G,'Box',1.1,[-2.6,3.7,cz-0.4],'NASA SE · NIST 800-218/160/53 · DoD DevSecOps · OWASP · Google SRE · OTel/Prometheus/Grafana/Istio. Mirror-able.'),
  N('vault-paid','Paid Books (notes-only)',G,'Box',1.0,[0,3.9,cz-0.4],'Copyrighted = metadata + TOC + doctrine notes + legal link + citation. NEVER PDFs.'),
  N('vault-research','Research (verified only)',G,'Diamond',1.0,[2.6,3.7,cz-0.4],'Surveys/benchmarks/methods. ⚠ verify each arXiv ID is real before canon — some were future-dated.'),
  // build contract + garden
  N('build-contract','Build Contract',G,'Tetra',1.1,[0,0.9,cz-0.3],'Baseline-8: README·ARCHITECTURE·DATA_MODEL·PROMPTS·TEST_PLAN·THREAT_MODEL·RUNBOOK·.env.example + CI + observability per item.'),
  N('garden','🌿 The Garden',G,'Ball',1.3,[0,1.7,cz-1.0],'Where Sifu teaches the students. Guardian of the Gardens — holds the boundary without becoming the cage. The way clarifies as he teaches.'),
];

// pinned schematic images, in an arc above the console
IMAGES.forEach(function(im,i){
  var a=(i/Math.max(1,IMAGES.length))*Math.PI - Math.PI/2;
  nodes.push(N('img-'+im.id, im.title||im.id, S, 'Box', 1.2, [Math.cos(a)*1.6, 4.4, cz+Math.sin(a)*0.6], 'uploaded schematic — for Mark to build', '/workspace/assets/'+im.file));
});

const L=(from,to,title,color,curve)=>({from,to,title,color:color||G,shape:'Solid',size:1,curve:curve||'None',trail:'None'});
const links = [
  L('console','c1-requirements','law'), L('console','c2-prompts-in-repo','law'), L('console','c3-test-first','law'),
  L('console','c4-execution','law','CUp'), L('console','c5-secure-pipeline','law'), L('console','c6-operability','law'),
  L('console','vault-open','vault'), L('console','vault-paid','vault'), L('console','vault-research','vault'),
  L('console','build-contract','contract','SUp'), L('console','garden','teaches','CDown'),
];
IMAGES.forEach(function(im){ links.push(L('console','img-'+im.id,'schematic',S)); });

var ids={},errs=[]; nodes.forEach(n=>{if(ids[n.id])errs.push('dup '+n.id);ids[n.id]=1;});
links.forEach((l,k)=>{if(!ids[l.from])errs.push('link#'+k+' from '+l.from);if(!ids[l.to])errs.push('link#'+k+' to '+l.to);});
if(errs.length){errs.forEach(e=>console.error('  ✗ '+e));process.exit(1);}

const out=path.join(__dirname,'..','public','noda','signalscroll-scape.json');
fs.writeFileSync(out, JSON.stringify({name:'SignalScroll Console',generated:'signalscroll',nodes,links},null,2));
console.log('📜 SignalScroll scape — '+nodes.length+' nodes, '+links.length+' links, '+IMAGES.length+' images → '+out);
