/* Proves the RENDERED planets match the published ephemeris — not the maths (that is
   tools/check-planets.node.js) but the actual scene: where each body sits on the sky and which meridian
   faces us, recovered from three.js's own world matrices.
   Run: node tools/check-planets-live.mjs   →  LIVE-PLANETS-OK */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from '../tools/browser.mjs';
const b = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const p = await b.newPage(); await p.setViewport({width:1000,height:800});
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
await p.goto('http://127.0.0.1:3000/dreamfield/',{waitUntil:'domcontentloaded',timeout:45000});
await new Promise(r=>setTimeout(r,30000));
const r = await p.evaluate(()=>{
  const C=window.FieldPlanetsCore, P=window.__fieldPlanets, O=window.FieldOrbitsCore;
  const when=new Date(), out={bodies:{}};
  ['mercury','venus','mars','jupiter','saturn','uranus','neptune','sun'].forEach(k=>{
    const holder=P.group.getObjectByName('planet-'+k); if(!holder) return;
    holder.updateMatrixWorld(true);
    const pos=holder.getWorldPosition(new THREE.Vector3()).normalize();
    // WHERE: compare the drawn direction with the core's Earth-fixed direction for this instant
    const g=C.geocentric(k,when), want=C.sceneFromRaDec(g.raDeg,g.decDeg,when);
    const dot=pos.x*want.x+pos.y*want.y+pos.z*want.z;
    const sepArcmin=Math.acos(Math.min(1,dot))*180/Math.PI*60;
    const row={placementArcmin:+sepArcmin.toFixed(2)};
    // WHICH FACE: recover the sub-observer point from the pivot's world matrix
    const pivot=holder.children[0]; pivot.updateMatrixWorld(true);
    const m=new THREE.Matrix4().extractRotation(pivot.matrixWorld).transpose();
    const bf=pos.clone().negate().applyMatrix4(m);         // toward the observer, body-fixed
    const lat=Math.asin(Math.max(-1,Math.min(1,bf.y)))*180/Math.PI;
    const east=Math.atan2(bf.z,bf.x)*180/Math.PI;
    const lon=((C.isRetrograde(k)? -east : east)%360+360)%360;
    const ref=k==='sun'?null:C.subObserver(k,when);
    if(ref){ row.subObsLonErr=+Math.abs(((lon-ref.lonDeg)%360+540)%360-180).toFixed(2);
             row.subObsLatErr=+Math.abs(lat-ref.latDeg).toFixed(2); }
    out.bodies[k]=row;
  });
  // the Sun's disc must lie on the terminator axis the globe shader uses
  const sun=P.group.getObjectByName('planet-sun').getWorldPosition(new THREE.Vector3()).normalize();
  const sd=O.subsolarDir(when);
  out.sunDiscDotTerminator=+(sun.x*sd.x+sun.y*sd.y+sun.z*sd.z).toFixed(5);
  return out;
});
console.log('body       placement Δ(arcmin)   sub-observer lon Δ(°)   lat Δ(°)');
let worstPlace=0, worstLon=0;
for (const [k,v] of Object.entries(r.bodies)) {
  worstPlace=Math.max(worstPlace,v.placementArcmin);
  if(v.subObsLonErr!=null) worstLon=Math.max(worstLon,v.subObsLonErr);
  console.log(`  ${k.padEnd(9)} ${String(v.placementArcmin).padStart(10)}        ${String(v.subObsLonErr??'-').padStart(12)}   ${String(v.subObsLatErr??'-').padStart(8)}`);
}
console.log(`\nsun disc · terminator axis: ${r.sunDiscDotTerminator}`);
console.log(`worst placement ${worstPlace.toFixed(2)}'   worst sub-observer longitude ${worstLon.toFixed(2)}°`);
console.log('page errors:', errs.length?errs.slice(0,3):'none');
const pass = worstPlace < 1 && worstLon < 0.5 && r.sunDiscDotTerminator > 0.9999 && errs.length===0;
console.log(pass ? 'LIVE-PLANETS-OK' : 'LIVE-PLANETS-MISMATCH');
await b.close();
