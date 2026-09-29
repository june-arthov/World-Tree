import puppeteer from 'puppeteer-core';
import { readFileSync } from 'fs';
const beacon = readFileSync('public/dreamfield1/dreamfield1-jellyforge-beacon.js', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.goto('file:///dev/null');
await p.setContent('<!doctype html><html><body></body></html>');
// inject three.js (r128 UMD exposes window.THREE)
await p.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js' });
await p.evaluate(beacon);
const r = await p.evaluate(() => {
  const T = window.THREE;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(75, 1, 0.1, 1000);
  camera.position.set(0, 0, 200);   // far from the seed (seed at z=112)
  const api = window.Dreamfield1JellyforgeBeacon.mount({ THREE: T, scene: scene, camera: camera });
  // tick once: far → prompt hidden
  api.tick();
  const farHidden = api.prompt.style.display === 'none';
  // move camera near the seed (z=112) → prompt shown
  camera.position.set(0, 0, 112);
  api.tick();
  const nearShown = api.prompt.style.display === 'block';
  return { mounted: !!api, groupChildren: api.group.children.length, farHidden: farHidden, nearShown: nearShown, spec: api.spec.name };
});
console.log('RESULT', JSON.stringify(r), 'errors:', JSON.stringify(errors));
await b.close();
