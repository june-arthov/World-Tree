/* Clicks EVERY button in the dreamfield and reports which ones throw, are unreachable (covered by
   another element at their own centre), or are dead (no handler and no listener attribute).
   Bar: 0 throwing, 0 unreachable. Run: node tools/check-field-buttons.mjs */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from '../tools/browser.mjs';
const b = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const p = await b.newPage(); await p.setViewport({width:1440,height:900});
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
await p.goto('http://127.0.0.1:3000/dreamfield/',{waitUntil:'domcontentloaded',timeout:45000});
await new Promise(r=>setTimeout(r,28000));
await p.mouse.move(700,450); await new Promise(r=>setTimeout(r,1000));   // wake the idle fade

// tag every button so we can address them after the DOM shifts
const list = await p.evaluate(()=>{
  const els=[...document.querySelectorAll('button, [role="button"], .vact, .hudl-minbtn, .hudl-wishbtn, .ck-btns button, input[type="button"]')];
  const seen=new Set();
  const out=[];
  els.forEach((e,i)=>{
    const r=e.getBoundingClientRect();
    if(r.width<4||r.height<4) return;
    const cs=getComputedStyle(e);
    if(cs.display==='none'||cs.visibility==='hidden') return;
    e.dataset.auditId='b'+i;
    // who is actually on top at this button's centre?
    const cx=r.left+r.width/2, cy=r.top+r.height/2;
    const top=document.elementFromPoint(cx,cy);
    const covered = !(top===e || e.contains(top) || (top&&top.contains(e)));
    let owner=e, chain=[];
    while(owner&&chain.length<4){ if(owner.id) chain.push('#'+owner.id); owner=owner.parentElement; }
    const label=(e.textContent||e.title||e.getAttribute('aria-label')||'').trim().slice(0,26)||'(icon)';
    const key=chain[0]+'|'+label;
    if(seen.has(key)) return; seen.add(key);
    out.push({id:'b'+i, label, panel:chain[0]||'(body)', covered,
      coveredBy: covered&&top ? (top.id?'#'+top.id:top.className&&String(top.className).slice(0,24)||top.tagName) : null,
      hasOnclick: !!e.onclick, disabled: !!e.disabled});
  });
  return out;
});
console.log('buttons found:', list.length);
const throwing=[], dead=[];
for (const btn of list) {
  const before = errs.length;
  const clicked = await p.evaluate(id=>{
    const e=document.querySelector(`[data-audit-id="${id}"]`); if(!e) return 'gone';
    try { e.click(); return 'ok'; } catch(err){ return 'threw:'+err.message; }
  }, btn.id);
  await new Promise(r=>setTimeout(r,260));
  const newErrs = errs.slice(before);
  if (clicked.startsWith('threw') || newErrs.length) throwing.push({...btn, clicked, err:newErrs[0]||clicked});
  if (!btn.hasOnclick) dead.push(btn);
}
const covered = list.filter(b=>b.covered);
console.log('\n── THROWING ON CLICK ──', throwing.length);
throwing.forEach(t=>console.log(`   ✗ ${t.panel} "${t.label}" → ${t.err}`));
console.log('\n── UNREACHABLE (something else is on top at their centre) ──', covered.length);
covered.forEach(c=>console.log(`   ▧ ${c.panel} "${c.label}" covered by ${c.coveredBy}`));
console.log('\n── no inline onclick (may still use addEventListener — informational) ──', dead.length);
console.log(dead.slice(0,14).map(d=>d.panel+' "'+d.label+'"').join(' · '));
console.log('\ntotal page errors during audit:', errs.length);
console.log(throwing.length===0 && covered.length===0 ? 'BUTTONS-OK' : 'BUTTONS-BROKEN');
await b.close();
