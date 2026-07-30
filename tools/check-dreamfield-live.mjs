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
  m.uniforms.uHasMap.value=0; ren.toneMapping=THREE.NoToneMapping; ren.outputEncoding=THREE.LinearEncoding;
  ren.render(window.__dfScene, window.__dfCam);
  const gl=ren.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
  const buf=new Uint8Array(w*h*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);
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
console.log('errors:', errs.length?errs.slice(0,4):'none');
// the measured galaxy must match the law it was sampled from, and the Sun its published numbers
const m=r.measured||{};
const pass = r.core && r.sun && r.galaxy && errs.length===0
  && Math.abs(r.sunRadiusUnits-695.7)<0.2
  && Math.abs(r.sunEquatorDays-24.47)<0.05
  && Math.abs(r.fromEarth.angularDiameterDeg-0.5327)<0.002
  && Math.abs(m.meanRadiusPc-5200)<700 && Math.abs(m.abovePlanePct-50)<2
  && Math.abs(r.sunUnitsFromCentre-266.7)<1
  && ld.ok && ld.worst < 0.03;
console.log(pass?'DREAMFIELD-OK':'DREAMFIELD-MISMATCH');
await b.close();
