import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from '/root/dashboard_v3/tools/browser.mjs';
const b=await puppeteer.launch({executablePath:resolveChrome(),headless:true,args:HEADLESS_ARGS});
const errs=[];
const mk=async()=>{ const p=await b.newPage(); p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
  await p.goto('http://127.0.0.1:3000/worlds/',{waitUntil:'networkidle2',timeout:60000}).catch(()=>{});
  await new Promise(r=>setTimeout(r,1200));
  await p.evaluate(()=>{ const b=document.getElementById('start'); if(b)b.click(); });
  await p.waitForFunction(()=>window.__bs,{timeout:25000}).catch(()=>{});
  return p; };
const A=await mk(), B=await mk(); await new Promise(r=>setTimeout(r,2500));
// A: mint key, save a test ball via the real signed flow, then spawn it from the catalogue UI
const saved=await A.evaluate(async ()=>{
  await new Promise(res=>{ if(window.Identikey)return res(); const t=document.createElement('script'); t.src='/farmforge/lib/identikey.js?v=1'; t.onload=res; document.head.appendChild(t); });
  const me=await Identikey.mine(); if(!me)return {err:'no key'};
  const ball={format:'dreamball/v1',name:'World Test Ball',layers:{scene:{objects:[
    {prim:'torus',p:[0,1.5,0],emis:'#ff00aa',emisI:2.5},{prim:'cube',p:[1.5,0.5,0],color:'#00ccff',metal:1,rough:0.2}]},world:{},time:{clips:[]},interact:{blueprints:[]}}};
  const sg=await Identikey.sign('inventory-save');
  const j=await fetch('/api/inventory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pub:sg.pub,name:sg.name,ts:sg.ts,sig:sg.sig,ball})}).then(r=>r.json());
  return { saved:j&&j.success, name:me.name };
});
// A opens the panel + clicks spawn (the real UI path)
await A.evaluate(()=>document.getElementById('ballbtn').click());
await A.waitForFunction(()=>{ const p=[...document.querySelectorAll('button')].find(x=>x.textContent==='spawn'); return !!p; },{timeout:10000}).catch(()=>{});
await A.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(x=>x.textContent==='spawn'); if(btn)btn.click(); });
await new Promise(r=>setTimeout(r,1500));
const aCount=await A.evaluate(()=>window.__bs.count());
const bCount=await B.evaluate(()=>window.__bs.count());
// late-joiner C — kinded replay should rebuild the ball
const C=await mk(); await new Promise(r=>setTimeout(r,2500));
const cCount=await C.evaluate(()=>window.__bs.count());
console.log('DB3 save:', JSON.stringify(saved));
console.log('DB3 spawn counts — A:', aCount, '| B (live peer):', bCount, '| C (late-join):', cCount);
console.log('DB3 errs:', JSON.stringify(errs.slice(0,4)));
console.log('TESTKEY='+saved.name);
await b.close();
