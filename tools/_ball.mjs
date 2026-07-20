import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from '/root/dashboard_v3/tools/browser.mjs';
const b=await puppeteer.launch({executablePath:resolveChrome(),headless:true,args:HEADLESS_ARGS});
const errs=[];
const mk=async()=>{ const p=await b.newPage(); p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
  await p.goto('http://127.0.0.1:3000/forge/',{waitUntil:'networkidle2',timeout:45000}).catch(()=>{});
  await p.waitForFunction(()=>window.__forge&&window.__mp&&window.__mp.ready()&&window.__ball,{timeout:20000}).catch(()=>{});
  await p.evaluate(()=>{ window.prompt=()=>'Test Grove'; window.confirm=()=>false; });
  return p; };
const A=await mk(), B=await mk(); await new Promise(r=>setTimeout(r,1500));
// A builds a glowing composition + saves it
const saved=await A.evaluate(async ()=>{
  const F=window.__forge;
  F.addPrimitive('torus'); const t=F.editRoot.children.slice(-1)[0]; t.position.set(0,1.2,0);
  t.traverse(c=>{ if(c.isMesh){ c.material.emissive.set('#00ffcc'); c.material.emissiveIntensity=3; } });
  F.addPrimitive('cube'); const c2=F.editRoot.children.slice(-1)[0]; c2.position.set(1.5,0.5,0);
  window.__mp.update(t); window.__mp.update(c2);
  window.saveBall();
  await new Promise(r=>setTimeout(r,3000));
  return { objs:window.__ball.ballObjects().length };
});
// A's catalogue via API
const myName=await A.evaluate(async ()=>{ const me=await window.Identikey.mine(); return me&&me.name; });
const cat=await A.evaluate(async (n)=>{ const j=await fetch('/api/inventory/'+n).then(r=>r.json()); return { count:(j.balls||[]).length, first:j.balls&&j.balls[0]&&{name:j.balls[0].name,objects:j.balls[0].objects} }; }, myName);
// A clears the scene (broadcasts removes), then spawns the ball back from the catalogue
const spawn=await A.evaluate(async (n)=>{
  window.__forge.editRoot.children.slice().forEach(o=>{ window.__mp.remove(o); });
  window.__forge.editRoot.children.slice().forEach(o=>{ window.__forge.select(o); window.deleteSel&&window.deleteSel(); });
  const j=await fetch('/api/inventory/'+n).then(r=>r.json());
  window.__ball.spawnBall(j.balls[0].ball);
  await new Promise(r=>setTimeout(r,400));
  return { after:window.__forge.editRoot.children.length };
}, myName);
await new Promise(r=>setTimeout(r,1200));
// B sees the spawned composition, with the emissive torus intact
const bSees=await B.evaluate(()=>{
  const kids=window.__forge.editRoot.children;
  const torus=kids.find(o=>o.userData.kind==='torus'); let em=null;
  if(torus)torus.traverse(c=>{ if(em==null&&c.isMesh)em='#'+c.material.emissive.getHexString()+' @'+c.material.emissiveIntensity; });
  return { count:kids.length, torusEmissive:em };
});
console.log('BALL_SAVE objs='+saved.objs+' catalogue='+JSON.stringify(cat));
console.log('BALL_SPAWN A-after='+spawn.after+' | B sees: '+JSON.stringify(bSees));
console.log('BALL_ERRS '+JSON.stringify(errs.slice(0,4)));
console.log('TESTKEY='+myName);
await b.close();
