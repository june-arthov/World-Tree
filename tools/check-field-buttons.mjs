/* Clicks EVERY button in the dreamfield and reports which ones throw, are unreachable (covered by
   another element at their own centre), or are dead (no handler and no listener attribute).
   Bar: 0 throwing, 0 unreachable, 0 touch failures. Run: node tools/check-field-buttons.mjs

   ── WHAT THIS GATE DOES NOT COVER (rnd/FOUNDATIONS-BUILD-PHASES.md P6.1 rule 4) ────────────────────
   It does NOT verify what a control DOES — only that clicking it neither throws nor is intercepted.
   It does NOT check colour contrast, keyboard order, or screen-reader labelling.
   It does NOT judge desktop controls against the 44 px touch floor: 44 px is a FINGER requirement and a
     desktop pointer with hover is a different instrument. The touch pass below is phone-only, on purpose.

   ── WHY THE TOUCH PASS EXISTS ──────────────────────────────────────────────────────────────────────
   This gate printed BUTTONS-OK while 51 of 52 controls in a new panel were untappable — range sliders at
   SIXTEEN pixels — because it enumerated `button` and the panel was built from divs, labels and inputs.
   It printed OK again while a chat input sat at y 352-396 in a 390 px viewport: the panel's rectangle fitted
   and the primary action did not. Both were truthful assertions and wrong conclusions, which is worse than a
   failure because a red gate stops you and a green one sends you on.
   So the pass below asks the two questions the old gate could not: is everything a FINGER must hit at least
   44 px, and is each panel's PRIMARY ACTION actually on screen. */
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
  // enumerate by WHAT A POINTER HITS, not by one tag the check happened to be written around
  const els=[...document.querySelectorAll('button, [role="button"], .vact, .hudl-minbtn, .hudl-wishbtn, .ck-btns button, input[type="button"], select, .df-row[data-url], .rng button')];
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

// ══ TOUCH PASS — phone only, both orientations. The questions the old gate could not ask. ══════════
const MIN_TAP = 44;                       // Apple HIG · WCAG 2.5.5 Target Size (Minimum)
const PANELS = [
  { name: 'cockpit', api: '__fieldCockpit', sel: '#df-ckpt',  primary: null },
  { name: 'comms',   api: '__fieldComms',   sel: '#df-comms', primary: '#df-say' },
  { name: 'hdri',    api: '__fieldHdri',    sel: '#df-hdri',  primary: '#df-hdri-drop' }
];
const touchFails = [];
for (const [w, h, orient] of [[390, 844, 'portrait'], [844, 390, 'landscape']]) {
  const t = await b.newPage();
  await t.setViewport({ width: w, height: h, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await t.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1');
  t.on('pageerror', e => touchFails.push(`${orient} PAGE ERROR: ${e.message.split('\n')[0]}`));
  await t.goto('http://127.0.0.1:3000/dreamfield/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await new Promise(r => setTimeout(r, 16000));

  // the LAYOUT viewport, not innerWidth — they differ exactly when the browser has silently rescaled
  const vp = await t.evaluate(() => ({ layout: document.documentElement.clientWidth, visual: innerWidth }));
  if (vp.layout !== vp.visual) {
    touchFails.push(`${orient} ZOOMED OUT: layout ${vp.layout} but visual ${vp.visual} — something is wider `
      + 'than the viewport and the page has been rescaled to fit');
  }

  for (const P of PANELS) {
    const r = await t.evaluate((cfg, MIN) => {
      const api = window[cfg.api];
      if (!api || !api.open) return { skip: 'module absent' };
      api.open(true);
      const el = document.querySelector(cfg.sel);
      if (!el) return { skip: 'panel absent' };
      const vis = e => { const c = getComputedStyle(e);
        if (c.display === 'none' || c.visibility === 'hidden') return false;
        const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
      if (!vis(el)) return { skip: 'did not open' };
      // WHAT A FINGER HITS — not one tag name
      const all = [...el.querySelectorAll(
        'button, input, select, textarea, label, [role="button"], .df-row, .fac, .df-drop')].filter(vis);
      // a checkbox inside a >=44px label is covered by the LABEL's target area
      const judged = all.filter(e => { if (e.type !== 'checkbox') return true;
        const l = e.closest('label'); return !(l && l.getBoundingClientRect().height >= MIN); });
      const small = judged.filter(e => e.getBoundingClientRect().height < MIN)
        .map(e => `${e.className || e.type || e.tagName}:${Math.round(e.getBoundingClientRect().height)}`);
      // THE PRIMARY ACTION must be on screen, not merely inside a container that fits
      let primary = null;
      if (cfg.primary) {
        const pe = el.querySelector(cfg.primary);
        if (!pe) primary = { missing: true };
        else { const pr = pe.getBoundingClientRect();
          primary = { onScreen: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0
            && pr.right <= innerWidth, top: Math.round(pr.top), bottom: Math.round(pr.bottom) }; }
      }
      const pr2 = el.getBoundingClientRect();
      return { controls: judged.length, small,
        panelFits: pr2.top >= -1 && pr2.bottom <= innerHeight + 1 && pr2.left >= -1
          && pr2.right <= innerWidth + 1,
        primary };
    }, P, MIN_TAP);
    await new Promise(r => setTimeout(r, 400));
    if (r.skip) { console.log(`   – ${orient}/${P.name}: ${r.skip}`); continue; }
    if (r.small.length) {
      touchFails.push(`${orient}/${P.name}: ${r.small.length} control(s) under ${MIN_TAP}px — ${r.small.slice(0, 5).join(', ')}`);
    }
    if (!r.panelFits) touchFails.push(`${orient}/${P.name}: panel does not fit the viewport`);
    if (r.primary && r.primary.missing) touchFails.push(`${orient}/${P.name}: primary action not found`);
    if (r.primary && r.primary.onScreen === false) {
      touchFails.push(`${orient}/${P.name}: PRIMARY ACTION OFF SCREEN at y ${r.primary.top}-${r.primary.bottom}`
        + ' — the panel fitted but the thing you must touch did not');
    }
    console.log(`   ✓ ${orient}/${P.name}: ${r.controls} controls, ${r.small.length} under ${MIN_TAP}px`
      + (r.primary ? `, primary onScreen=${r.primary.onScreen}` : ''));
  }
  await t.close();
}
console.log('\n── TOUCH FAILURES ──', touchFails.length);
touchFails.forEach(f => console.log('   ✗ ' + f));

console.log('\ntotal page errors during audit:', errs.length);
console.log(throwing.length === 0 && covered.length === 0 && touchFails.length === 0
  ? 'BUTTONS-OK' : 'BUTTONS-BROKEN');
await b.close();
