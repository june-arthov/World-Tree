/* perfscopecheck.mjs — headless logic proof for public/farmforge/lib/perfscope.js.
 * (1) sampling math + per-object/material attribution + budget eval + summary (P0, bd 9zw)
 * (2) the P1 adaptive ladder: degrade-in-order under floor, recover under headroom, hysteresis.
 * Pure Node (no browser) — the DOM HUD + real-renderer integration are proven by the puppeteer smoke.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const PS = require('/root/dashboard_v3/public/farmforge/lib/perfscope.js');
let fails = 0; const ck = (ok, l, x) => { console.log((ok ? '✅' : '❌') + ' ' + l + (x ? '  ' + x : '')); if (!ok) fails++; };

// ── P0: fake WebGLRenderer.info + scene ──
let frame = 0;
const renderer = { info: { render: { get frame() { return frame; }, calls: 412, triangles: 1200000, points: 0, lines: 0 },
  memory: { geometries: 120, textures: 64 }, programs: { length: 130 } }, xr: { isPresenting: false } };
const bigTex = { uuid: 't1', image: { width: 4096, height: 4096 } };
const mk = (name, tris, tex) => ({ isMesh: true, visible: true, name,
  geometry: { attributes: { position: { count: tris * 3 } }, index: null, type: 'BufferGeometry' },
  material: { type: 'MeshStandardMaterial', map: tex || null } });
const meshes = [mk('TreeMesh', 800000, bigTex), mk('Floor', 100000), mk('Rock', 50000, { uuid: 't2', image: { width: 512, height: 512 } })];
const scene = { traverse: (cb) => { cb(scene); meshes.forEach(cb); } };

const s = PS.attach({}, { renderer, scene, label: 'test' });
ck(!!s, 'attach() returns a Scope');
s._lastFrame = -1; s._lastT = 0;
s.tick();
frame = 60; s._lastT = s._lastT - 1000;
s.tick();
ck(s.metrics.fps >= 55 && s.metrics.fps <= 61, 'fps from renderer.info.render.frame delta (~60)', Math.round(s.metrics.fps) + 'fps');
ck(s.metrics.calls === 412 && s.metrics.tris === 1200000 && s.metrics.programs === 130, 'reads calls/tris/programs from renderer.info');
s.attribute();
ck(s.offenders.length === 3 && s.offenders[0].name === 'TreeMesh', 'attribution ranks worst object first', s.offenders[0].name);
ck(Math.round(s.offenders[0].pct) === 84, 'worst object pct = 800k/950k ≈ 84%', Math.round(s.offenders[0].pct) + '%');
ck(s.maxTex && s.maxTex.w === 4096 && s.maxTex.name === 'TreeMesh', 'largest texture attributed to its object');
s.evaluate();
ck(s.warnings.some(x => x.startsWith('draws>')) && s.warnings.some(x => x.startsWith('tris>')) && s.warnings.some(x => x.includes('4096×4096')), 'WARN draws/tris/oversized-texture raised', s.warnings.join(' | '));
ck(s.level === 'amber', 'level amber (warnings, fps ok)', s.level);
frame = frame + 20; s._lastT = s._lastT - 1000; s.tick(); s.evaluate();
ck(s.level === 'red' && s.warnings.some(x => x.includes('fps<30')), 'sub-floor fps → red + fps<30', Math.round(s.metrics.fps) + 'fps ' + s.level);
ck(s.summaryLine().startsWith('PERFSCOPE test:') && s.summaryLine().includes('worst: TreeMesh'), 'summaryLine is one attributed line');
s.stop();

// ── P1: adaptive ladder on a fake renderer with the quality levers ──
console.log('— adaptive ladder —');
let pr = 1; const rr = { info: renderer.info, xr: { isPresenting: false },
  getPixelRatio: () => pr, setPixelRatio: (v) => { pr = v; }, shadowMap: { enabled: true } };
const a = PS.attach({}, { renderer: rr, scene, label: 'adapt', adaptive: true });
a.stop();  // drive manually
ck(a.tier && a.tier.tier === 1, 'tier detected (desktop tier1 in node)', 'tier' + (a.tier && a.tier.tier));
ck(a.fpsFloor() === 30, 'flat floor = 30fps (tier1)');
// starve fps below floor → step DOWN, honoring downAfter(3) + debounce(2500ms)
a.metrics.fps = 18; let t = 3000;
for (let i = 0; i < 3; i++) { a.stepAdaptive(t); t += 3000; }
ck(a.adapt.rung === 1 && Math.abs(pr - 0.85) < 1e-6, 'after 3 sub-floor samples → rung 1, pixelRatio 0.85', 'rung' + a.adapt.rung + ' pr=' + pr);
for (let i = 0; i < 6; i++) { a.stepAdaptive(t); t += 3000; }   // keep starving → climbs rungs
ck(a.adapt.rung >= 3 && pr <= 0.6 + 1e-6, 'sustained starvation → rung ≥3, resolution ≤60%', 'rung' + a.adapt.rung + ' pr=' + pr.toFixed(2));
ck(rr.shadowMap.enabled === false, 'shadows turned OFF at rung ≥ shadowsOffAt(3)');
// now give headroom → recover SLOWLY (upAfter 8), one rung, shadows restored when back under 3
const startRung = a.adapt.rung; a.metrics.fps = 60;
for (let i = 0; i < 8; i++) { a.stepAdaptive(t); t += 3000; }
ck(a.adapt.rung === startRung - 1, 'after 8 comfortable samples → recover exactly one rung', 'rung' + a.adapt.rung);
// VR guard: setPixelRatio is a no-op on the XR framebuffer → adaptive must NOT step in VR (that's P3)
a.setAdaptive(true); a.applyRung(0, 0); a.metrics.xr = true; a.metrics.fps = 10;
const prVR = pr; for (let i = 0; i < 4; i++) { a.stepAdaptive(t); t += 3000; }
ck(a.adapt.rung === 0 && pr === prVR, 'adaptive does NOT touch pixelRatio in VR (P3 owns foveation)', 'rung' + a.adapt.rung);
a.metrics.xr = false;
// toggling adaptive OFF restores full quality immediately
a.setAdaptive(false);
ck(a.adapt.rung === 0 && Math.abs(pr - 1) < 1e-6 && rr.shadowMap.enabled === true, 'setAdaptive(false) restores full quality + shadows', 'rung' + a.adapt.rung + ' pr=' + pr);
a.stop();

console.log(fails === 0 ? '\n🟢 perfscope logic + adaptive PASS' : '\n🔴 perfscope FAIL (' + fails + ')');
process.exit(fails ? 1 : 0);
