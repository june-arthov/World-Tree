/* Measures the dreamfield HUD layout: every visible fixed panel/button, how many pairs OVERLAP,
   and how many spill outside the viewport. This is the objective bar for "neat": overlaps 0,
   offscreen 0. Run: node tools/check-field-layout.mjs [width height] */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from '../tools/browser.mjs';
const W = +(process.argv[2]||1280), H = +(process.argv[3]||820);
const b = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const p = await b.newPage(); await p.setViewport({width:W,height:H});
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
await p.goto('http://127.0.0.1:3000/dreamfield/',{waitUntil:'networkidle0',timeout:60000});
await new Promise(r=>setTimeout(r,23000));
// The field has an IDLE mode (body.fui-idle) that fades and collapses the HUD when the pointer is
// still. Headless never moves the mouse, so measuring without waking it measures the COLLAPSED
// layout — panels reported 2px tall and 0.05 opacity. Wake it, then measure the real thing.
await p.mouse.move(640, 400); await p.mouse.move(660, 420);
await new Promise(r=>setTimeout(r,1200));
const res = await p.evaluate(() => {
  const vis = e => { const s=getComputedStyle(e); return s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0.05&&e.offsetParent!==null||s.position==='fixed'&&s.display!=='none'&&s.visibility!=='hidden'; };
  const items=[];
  document.querySelectorAll('body > *').forEach(e=>{
    if(!(e instanceof HTMLElement)) return;
    const s=getComputedStyle(e);
    if(s.position!=='fixed'&&s.position!=='absolute') return;
    if(s.display==='none'||s.visibility==='hidden'||+s.opacity<0.05) return;
    const r=e.getBoundingClientRect();
    if(r.width<24||r.height<18) return;
    if(r.width>innerWidth*0.92&&r.height>innerHeight*0.92) return;      // full-screen host, not a panel
    items.push({id:e.id||('.'+(e.className||'').toString().trim().split(/\s+/)[0]),
      x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),
      panel:e.classList.contains('hudl-panel')});
  });
  const ov=(a,b)=>!(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
  const pairs=[];
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)
    if(ov(items[i],items[j])) pairs.push(items[i].id+' ✕ '+items[j].id);
  const off=items.filter(i=>i.x<-2||i.y<-2||i.x+i.w>innerWidth+2||i.y+i.h>innerHeight+2).map(i=>i.id);
  return {count:items.length, overlaps:pairs, offscreen:off, items:items.sort((a,b)=>a.y-b.y||a.x-b.x)};
});
console.log('panels/buttons visible:', res.count);
console.log('OVERLAPPING pairs:', res.overlaps.length);
res.overlaps.forEach(o=>console.log('   ✕', o));
console.log('OFFSCREEN:', res.offscreen.length, res.offscreen.join(', '));
console.log('page errors:', errs.length?errs.slice(0,3):'none');
console.log('--- layout ---');
res.items.forEach(i=>console.log(`  ${String(i.id).padEnd(22)} ${String(i.x).padStart(5)},${String(i.y).padStart(4)}  ${i.w}×${i.h}${i.panel?'  [panel]':''}`));
console.log(res.overlaps.length===0&&res.offscreen.length===0 ? 'LAYOUT-OK' : 'LAYOUT-MESSY');
await b.close();
