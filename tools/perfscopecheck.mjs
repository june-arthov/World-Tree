import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const PS = require('/root/dashboard_v3/public/farmforge/lib/perfscope.js');
let fails=0; const ck=(ok,l,x)=>{console.log((ok?'✅':'❌')+' '+l+(x?'  '+x:''));if(!ok)fails++;};

// fake WebGLRenderer.info — frame counter increments; a WARN-level scene (calls>300, tris>750k)
let frame=0;
const renderer={ info:{ render:{ get frame(){return frame;}, calls:412, triangles:1200000, points:0, lines:0 },
  memory:{ geometries:120, textures:64 }, programs:{length:130} }, xr:{isPresenting:false} };
// fake scene: a heavy TreeMesh (800k), a Floor (100k), a Rock (50k) + a huge texture on Tree
const bigTex={uuid:'t1', image:{width:4096,height:4096}};
const mk=(name,tris,tex)=>({isMesh:true,visible:true,name,
  geometry:{attributes:{position:{count:tris*3}}, index:null, type:'BufferGeometry'},
  material:{type:'MeshStandardMaterial', map:tex||null}});
const meshes=[mk('TreeMesh',800000,bigTex), mk('Floor',100000), mk('Rock',50000,{uuid:'t2',image:{width:512,height:512}})];
const scene={ traverse:(cb)=>{cb(scene); meshes.forEach(cb);} };

const s = PS.attach({}, { renderer, scene, label:'test' });
ck(!!s, 'attach() returns a Scope');

// two ticks with the render frame advancing 60 over ~1s → ~60fps
s._lastFrame=-1; s._lastT=0;
s.tick();                          // seed
frame=60; s._lastT = s._lastT - 1000;  // pretend 1s elapsed, 60 frames rendered
s.tick();
ck(s.metrics.fps>=55 && s.metrics.fps<=61, 'fps from renderer.info.render.frame delta (~60)', Math.round(s.metrics.fps)+'fps');
ck(s.metrics.calls===412 && s.metrics.tris===1200000 && s.metrics.programs===130, 'reads calls/tris/programs from renderer.info');

s.attribute();
ck(s.offenders.length===3 && s.offenders[0].name==='TreeMesh', 'attribution ranks worst object first', s.offenders[0].name+' '+Math.round(s.offenders[0].pct)+'%');
ck(Math.round(s.offenders[0].pct)===84, 'worst object pct = 800k/950k ≈ 84%', Math.round(s.offenders[0].pct)+'%');
ck(s.maxTex && s.maxTex.w===4096 && s.maxTex.name==='TreeMesh', 'largest texture attributed to its object', s.maxTex&&(s.maxTex.w+'×'+s.maxTex.h+' '+s.maxTex.name));

s.evaluate();
const w = s.warnings.join(' | ');
ck(s.warnings.some(x=>x.startsWith('draws>')), 'WARN draws>300 raised', w);
ck(s.warnings.some(x=>x.startsWith('tris>')), 'WARN tris>750k raised');
ck(s.warnings.some(x=>x.includes('4096×4096')), 'WARN oversized texture raised');
ck(s.level==='amber', 'level amber (warnings, fps ok)', s.level);

// fps floor: drop to 20fps flat → red
frame=frame+20; s._lastT=s._lastT-1000; s.tick(); s.evaluate();
ck(s.level==='red' && s.warnings.some(x=>x.includes('fps<30')), 'sub-floor fps → red + fps<30 warning', Math.round(s.metrics.fps)+'fps '+s.level);

const line = s.summaryLine();
ck(line.startsWith('PERFSCOPE test:') && line.includes('worst: TreeMesh'), 'summaryLine is one attributed line', line.slice(0,90)+'…');

s.stop();
console.log(fails===0?'\n🟢 perfscope logic PASS':'\n🔴 perfscope FAIL ('+fails+')');
process.exit(fails?1:0);
