/* The rebuilt dreamfield, verified in the browser: the ladder, the galaxy's structure, the Sun's
   physics. Run: node tools/check-dreamfield-live.mjs  →  DREAMFIELD-OK */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from '../tools/browser.mjs';
const b = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const p = await b.newPage(); await p.setViewport({width:1280,height:820});
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
await p.goto('http://127.0.0.1:3000/dreamfield/',{waitUntil:'domcontentloaded',timeout:45000});
await new Promise(r=>setTimeout(r,9000));
const r = await p.evaluate(()=>{
  const C=window.FieldGalaxyCore, S=window.__fieldSun, G=window.__fieldGalaxy;
  const o={ core:!!C, sun:!!S, galaxy:!!G, rung:window.__dfRung };
  if (S) { const st=S.status();
    o.sunRadiusUnits=+st.radiusUnits.toFixed(1); o.sunTextured=st.textured;
    o.sunEquatorDays=+st.equatorPeriodDays.toFixed(2);
    o.fromEarth=S.apparentFrom(C.AU_KM); }
  if (G) { const gs=G.status();
    o.stars=gs.stars; o.sunUnitsFromCentre=gs.sunUnits; o.discRadiusUnits=gs.discRadiusUnits;
    // the sampled galaxy must reproduce the structure: measure it back out of the geometry
    const pos=G.disc.geometry.attributes.position.array;
    let n=0, sumR=0, maxR=0, inThin=0, above=0;
    const PCU = C.PC_LY/100;                          // parsecs → units
    for (let i=0;i<pos.length;i+=3){ const x=pos[i],y=pos[i+1],z=pos[i+2];
      const rad=Math.hypot(x,z); sumR+=rad; maxR=Math.max(maxR,rad); n++;
      if (Math.abs(y) < 300*PCU) inThin++;
      if (y>0) above++; }
    o.measured={ meanRadiusPc:Math.round(sumR/n/PCU), maxRadiusPc:Math.round(maxR/PCU),
      withinThinDiscPct:+(100*inThin/n).toFixed(1), abovePlanePct:+(100*above/n).toFixed(1) };
  }
  return o;
});
console.log(JSON.stringify(r,null,1));
// walk the ladder and confirm each rung reframes
for (const rung of ['galaxy','system','body']) {
  await p.evaluate(k=>{ [...document.querySelectorAll('#ladder button')].find(b=>b.dataset.rung===k).click(); }, rung);
  await new Promise(r=>setTimeout(r,900));
  const s = await p.evaluate(()=>({rung:window.__dfRung, near:window.__dfCam.near, far:window.__dfCam.far,
    readout:document.getElementById('scale').textContent.slice(0,64)}));
  console.log('  ' + s.rung.padEnd(7) + ' near ' + s.near + ' far ' + s.far + '  | ' + s.readout);
}
await p.screenshot({path:'/tmp/df-sun.png'});

// ── THE LIMB-DARKENING LAW, isolated and measured on real pixels ───────────────────────────────
// Switch off the texture, the granulation and the tone curve, and the rendered profile must follow
// I(μ)/I(1) = 1 − 0.93(1−μ) + 0.23(1−μ)². This is the only honest way to check it: with the texture on,
// its own bright faculae swamp the profile, and with the tone curve on the disc centre saturates — which
// is correct for a star and useless as a reference.
await p.evaluate(()=>{ [...document.querySelectorAll('#ladder button')].find(b=>b.dataset.rung==='body').click(); });
await new Promise(r=>setTimeout(r,700));
const ld = await p.evaluate(()=>{
  const m=window.__fieldSun.photosphere.material, ren=window.__dfRen;
  const hadMap=m.uniforms.uHasMap.value, tm=ren.toneMapping, enc=ren.outputEncoding;
  const hadExp=m.uniforms.uExposure.value;
  // 0.5 keeps the whole disc inside the 8-bit buffer. At the display exposure of 2.2 every sample read
  // 1.000 — a saturated reference measures nothing, which is precisely the trap that made me dim the Sun
  // to a grey rock earlier.
  m.uniforms.uExposure.value=0.5;
  const hadGran=m.uniforms.uGranAmp.value;
  m.uniforms.uGranAmp.value=0;      // convection is real structure, but it is ±7% noise on this profile
  // ISOLATE THE SUN. The catalogued sky and the planets are additive and now share this rung, so they
  // brighten the very pixels the profile is read from — the deviation jumped from 0.013 to 0.087 the
  // moment the stars were added. Hide them, measure, put them back.
  const hidden=[];
  [window.__fieldStars && window.__fieldStars.points(), window.__fieldPlanets && window.__fieldPlanets.group,
   window.__fieldSun.corona].forEach(o=>{ if(o && o.visible){ o.visible=false; hidden.push(o); } });
  m.uniforms.uHasMap.value=0; ren.toneMapping=THREE.NoToneMapping; ren.outputEncoding=THREE.LinearEncoding;
  ren.render(window.__dfScene, window.__dfCam);
  const gl=ren.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
  const buf=new Uint8Array(w*h*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);
  hidden.forEach(o=>{ o.visible=true; });
  m.uniforms.uHasMap.value=hadMap; m.uniforms.uExposure.value=hadExp; m.uniforms.uGranAmp.value=hadGran;
  ren.toneMapping=tm; ren.outputEncoding=enc;
  const lum=(x,y)=>{ const i=(( (h-1-y)*w + x)*4); return 0.2126*buf[i]+0.7152*buf[i+1]+0.0722*buf[i+2]; };
  const cx=(w/2)|0, cy=(h/2)|0;
  let R=0; for(let x=cx;x<w;x++){ if(lum(x,cy)<12){ R=x-cx; break; } }
  if(!R) return {ok:false};
  const centre=lum(cx,cy), out=[];
  [0.3,0.5,0.7,0.85,0.93].forEach(f=>{
    const mu=Math.sqrt(1-f*f), law=1-0.93*(1-mu)+0.23*(1-mu)*(1-mu);
    out.push({frac:f, measured:+(lum(cx+Math.round(R*f),cy)/centre).toFixed(3), law:+law.toFixed(3)});
  });
  return {ok:true, radiusPx:R, samples:out, worst:Math.max(...out.map(o=>Math.abs(o.measured-o.law)))};
});
if (ld.ok) { console.log('limb darkening, isolated linear pass (disc radius ' + ld.radiusPx + 'px):');
  ld.samples.forEach(o=>console.log('   ' + (o.frac*100).toFixed(0) + '% radius  measured ' + o.measured + '  law ' + o.law));
  console.log('   worst deviation ' + ld.worst.toFixed(3)); }
else console.log('limb darkening: could not find the disc');
await p.evaluate(()=>{ [...document.querySelectorAll('#ladder button')].find(b=>b.dataset.rung==='galaxy').click(); });
await new Promise(r=>setTimeout(r,1400));
await p.screenshot({path:'/tmp/df-galaxy.png'});
// ══ THE PLANETS: position, axis, tilt, and the spin actually turning ═══════════════════════════
await p.evaluate(()=>{ [...document.querySelectorAll('#ladder button')].find(b=>b.dataset.rung==='system').click(); });
await new Promise(r=>setTimeout(r,900));
const pl = await p.evaluate(()=>{
  const C=window.FieldPlanetsCore, P=window.__fieldPlanets;
  if (!P) return {ok:false};
  const out={ok:true, rows:[]};
  C.ORDER.forEach(k=>{
    const b=P.body(k), holder=P.group.getObjectByName('planet-'+k);
    holder.updateMatrixWorld(true);
    const pos=holder.position;
    // Compare at the SCENE's own clock. Comparing against wall time reported Mercury 0.023 AU adrift —
    // which was simply the warp: the page had been open 15 s at 1 h/s, so the scene was 15 hours ahead of
    // Date.now() and Mercury had genuinely moved. A check must ask the question the scene is answering.
    const want=C.systemPositionAU(k, P.simTime());
    // the AXIS as rendered: the pivot's local +Y carried into the frame
    const pivot=holder.getObjectByName('pivot-'+k);
    pivot.updateMatrixWorld(true);
    const axis=new THREE.Vector3(0,1,0).applyMatrix4(new THREE.Matrix4().extractRotation(pivot.matrixWorld)).normalize();
    // The rendered pivot is oriented by the IAU NORTH POLE (the specification's axis). For a retrograde
    // body the right-hand rotation axis is its negation, so checking against the wrong one of the two
    // reports −1 and looks like a bug: Venus and Uranus did exactly that. Check both, explicitly.
    const spec=C.poleSystem(k), rh=C.spinAxisSystem(k);
    out.rows.push({ key:k, tilt:b.obliquityDeg, spinHours:b.rotationHours, retro:b.retrograde,
      axisDot:+(axis.x*spec.x+axis.y*spec.y+axis.z*spec.z).toFixed(5),
      rightHandDot:+(axis.x*rh.x+axis.y*rh.y+axis.z*rh.z).toFixed(2),
      posErrAU:+Math.hypot(pos.x-want.x,pos.y-want.y,pos.z-want.z).toFixed(4),
      hasAxisLine: !!holder.getObjectByName('axis-'+k),
      hasRings: k==='saturn' ? !!holder.getObjectByName('saturn-rings') : null });
  });
  // sample every pivot's orientation so the SPIN can be measured over real time
  window.__spin0={}; C.ORDER.forEach(k=>{
    const pv=window.__fieldPlanets.group.getObjectByName('planet-'+k).getObjectByName('pivot-'+k);
    window.__spin0[k]=pv.quaternion.clone(); });
  // Record the SCENE's clock beside the orientations. Timing the turn against the wall clock instead
  // left a sampling-phase error of one frame — at 7 fps and 3600x warp that is 8 minutes of simulated
  // time, i.e. 5° of Jupiter, which read as a physics error and was a measurement error.
  window.__spinSim0=window.__fieldPlanets.placedTime().getTime();   // the instant the pivots hold
  return out;
});
if (pl.ok) {
  console.log('\nplanet          tilt      spin        axis·spec   pos Δ(AU)  axis drawn');
  pl.rows.forEach(r=>console.log('  '+r.key.padEnd(9)+String(r.tilt).padStart(8)+'°'
    +(r.spinHours<100?String(r.spinHours).padStart(9)+' h':String((r.spinHours/24).toFixed(1)).padStart(8)+' d')
    +(r.retro?' R':'  ')+String(r.axisDot).padStart(10)+String(r.posErrAU).padStart(11)+'   '+(r.hasAxisLine?'yes':'NO')
    +'   right-hand·pole '+(r.rightHandDot>0?'+1':'-1')));
}
// let time pass, then measure how far each body actually turned
await new Promise(r=>setTimeout(r,3000));
const spun = await p.evaluate(()=>{
  const C=window.FieldPlanetsCore, P=window.__fieldPlanets;
  const simDays=(P.placedTime().getTime()-window.__spinSim0)/86400000;
  const out=[];
  C.ORDER.forEach(k=>{
    const pv=P.group.getObjectByName('planet-'+k).getObjectByName('pivot-'+k);
    const q0=window.__spin0[k], q1=pv.quaternion;
    // angle between the two orientations, about the spin axis
    const rel=q0.clone().invert().multiply(q1);
    let ang=2*Math.acos(Math.min(1,Math.abs(rel.w)))*180/Math.PI;
    // the SPIN runs on its own divisor (master: "the rotation is too fast"), so the expectation is the
    // published rate divided by it. The RATIOS between planets stay exact, which is the part that carries
    // physical meaning, and that is asserted separately below.
    const expected=Math.abs(C.BODIES[k].wDot)*simDays/P.spinSlowdown();
    const wrapped=((expected%360)+360)%360, exp2=wrapped>180?360-wrapped:wrapped;
    out.push({key:k, measuredDeg:+ang.toFixed(2), expectedDeg:+exp2.toFixed(2), simHours:+(simDays*24).toFixed(2)});
  });
  return out;
});
console.log('\nspin measured over ' + spun[0].simHours + ' simulated hours:');
spun.forEach(r=>console.log('  '+r.key.padEnd(9)+' turned '+String(r.measuredDeg).padStart(7)+'°   expected '+String(r.expectedDeg).padStart(7)+'°'));
const spinWorst = Math.max(...spun.map(r=>Math.abs(r.measuredDeg-r.expectedDeg)));
// THE RATIOS must survive the slowdown: Jupiter's day really is 2.41x shorter than Earth's.
const ratio = await p.evaluate(()=>{
  const P=window.__fieldPlanets, C=window.FieldPlanetsCore;
  return { screenEarth:P.screenTurnSecondsFor('earth'), screenJupiter:P.screenTurnSecondsFor('jupiter'),
    screenRatio:+(P.screenTurnSecondsFor('earth')/P.screenTurnSecondsFor('jupiter')).toFixed(3),
    trueRatio:+(C.rotationPeriodHours('earth')/C.rotationPeriodHours('jupiter')).toFixed(3),
    slowdown:P.spinSlowdown() };
});
console.log('  spin ÷' + ratio.slowdown + ': Earth turns in ' + ratio.screenEarth + ' s, Jupiter in '
  + ratio.screenJupiter + ' s → ratio ' + ratio.screenRatio + ' against the true ' + ratio.trueRatio);
console.log('  worst spin deviation ' + spinWorst.toFixed(2) + '°');

// ══ THE STARS: the catalogue's own frame, read back out of the scene ════════════════════════════
const st = await p.evaluate(()=>{
  const S=window.__fieldStars; if (!S) return {ok:false};
  const s=S.status();
  return {ok:true, stars:s.stars, brightest:s.brightest};
});
if (st.ok) console.log('\nstars: ' + st.stars.toLocaleString() + ' catalogued · brightest RA '
  + st.brightest.raDeg + '° Dec ' + st.brightest.decDeg + '° V ' + st.brightest.magnitude
  + '  (Sirius: 101.287, −16.716, −1.46)');

// ══ THE SIZE AUDIT — master's question, answered by the scene itself ═══════════════════════════
const audit = await p.evaluate(()=>window.__fieldPlanets.sizeAudit());
console.log('\nsize audit at ×' + audit.magnify + ' (floor ' + audit.radiusFloorAU + ' AU):');
audit.rows.forEach(r=>console.log('  '+r.body.padEnd(9)+String(r.radiusKm).padStart(10)+' km   proportional '
  +r.proportionalAU.toFixed(5)+'   drawn '+r.drawnAU.toFixed(5)+'   ×'+r.ratio.toFixed(3)));
console.log('  worst departure ' + (audit.worstDeparture*100).toFixed(3) + '% — ' + audit.note);

// ══ THE MOONS: true scale, Kepler-consistent, and a locked face that really faces ══════════════
await p.evaluate(()=>{ [...document.querySelectorAll('#ladder button')].find(b=>b.dataset.rung==='local').click(); });
await new Promise(r=>setTimeout(r,1200));
const mo = await p.evaluate(()=>{
  const M=window.__fieldMoons; if(!M) return {ok:false};
  const a=M.audit();
  // the locked face must POINT at the parent, not merely keep a constant angle
  const g=window.__dfFrames.local.getObjectByName('moonsystem-'+M.focus());
  const rows=[];
  (a.rows.filter(r=>r.parent===M.focus())).forEach(r=>{
    const h=g.getObjectByName('moon-'+r.name); if(!h) return;
    h.updateMatrixWorld(true);
    const body=h.getObjectByName('body-'+r.name);
    const toParent=h.position.clone().negate().normalize();
    const face=new THREE.Vector3(1,0,0).applyQuaternion(body.quaternion).normalize();
    const off=Math.acos(Math.max(-1,Math.min(1,face.dot(toParent))))*180/Math.PI;
    // drawn radius must be the published radius in 1000-km units — no magnification on this rung
    const drawn=body.geometry.parameters.radius;
    rows.push({name:r.name, faceOffsetDeg:+off.toFixed(2), locked:r.locked,
      drawnUnits:+drawn.toFixed(4), trueUnits:+(r.radiusKm/1000).toFixed(4),
      sizeExact: Math.abs(drawn-r.radiusKm/1000) < 0.021});
  });
  return {ok:true, focus:M.focus(), total:a.moons, worstKepler:a.worstKeplerResidualPct, rows:rows};
});
if (mo.ok) {
  console.log('\nmoons: ' + mo.total + ' total · worst Kepler residual ' + mo.worstKepler + '% · focus ' + mo.focus);
  mo.rows.forEach(r=>console.log('  '+r.name.padEnd(10)+'drawn '+r.drawnUnits+' vs true '+r.trueUnits
    +' (1000 km)   '+(r.sizeExact?'exact':'MISMATCH')+'   sub-planet face off by '+r.faceOffsetDeg+'°'));
}
// ══ THE CHROME MUST NOT OVERLAP ITSELF ═════════════════════════════════════════════════════════
// Master reported the buttons covering the readout, and it was measurable: the line spanned 984 px across
// the bottom with the ladder sitting in the middle of it. The legacy field learned this lesson with a
// layout charter and a checker; the rebuilt page gets the same bar.
const chrome = await p.evaluate(()=>{
  const ids=['wordmark','scale','ladder','focus','extras','time','credit'];
  const els=ids.map(id=>({id,el:document.getElementById(id)})).filter(o=>o.el && getComputedStyle(o.el).display!=='none')
    .map(o=>({id:o.id,r:o.el.getBoundingClientRect()})).filter(o=>o.r.width>4&&o.r.height>4);
  const pairs=[];
  for(let i=0;i<els.length;i++) for(let j=i+1;j<els.length;j++){
    const a=els[i].r,b=els[j].r;
    if(!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)) pairs.push(els[i].id+' ✕ '+els[j].id);
  }
  const off=els.filter(o=>o.r.left<-2||o.r.top<-2||o.r.right>innerWidth+2||o.r.bottom>innerHeight+2).map(o=>o.id);
  return {overlaps:pairs, offscreen:off, count:els.length};
});
console.log('\nchrome: ' + chrome.count + ' elements · overlaps ' + chrome.overlaps.length
  + (chrome.overlaps.length?' → '+chrome.overlaps.join(', '):'') + ' · offscreen ' + chrome.offscreen.length);
console.log('errors:', errs.length?errs.slice(0,4):'none');
// the measured galaxy must match the law it was sampled from, and the Sun its published numbers
const m=r.measured||{};
const pass = r.core && r.sun && r.galaxy && errs.length===0
  && Math.abs(r.sunRadiusUnits-695.7)<0.2
  && Math.abs(r.sunEquatorDays-24.47)<0.05
  && Math.abs(r.fromEarth.angularDiameterDeg-0.5327)<0.002
  && Math.abs(m.meanRadiusPc-5200)<700 && Math.abs(m.abovePlanePct-50)<2
  && Math.abs(r.sunUnitsFromCentre-266.7)<1
  && ld.ok && ld.worst < 0.03
  && pl.ok && pl.rows.every(r=>r.axisDot > 0.9999 && r.posErrAU < 0.001 && r.hasAxisLine)
  && spinWorst < 0.5
  && st.ok && st.stars > 9000
  && Math.abs(st.brightest.raDeg-101.287) < 0.02 && Math.abs(st.brightest.decDeg+16.716) < 0.02
  && audit.consistent && audit.worstDeparture < 0.001
  && mo.ok && mo.total === 22 && mo.worstKepler < 0.5
  && mo.rows.every(r=>r.sizeExact && (!r.locked || r.faceOffsetDeg < 13))
  && chrome.overlaps.length === 0 && chrome.offscreen.length === 0
  && Math.abs(ratio.screenRatio - ratio.trueRatio) < 0.01
  && ratio.screenEarth > 4;
console.log(pass?'DREAMFIELD-OK':'DREAMFIELD-MISMATCH');
await b.close();
