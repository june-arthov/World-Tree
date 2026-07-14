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

// ── P2: distance culling ──
console.log('— distance cull —');
const V3 = class { constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  distanceTo(p) { const dx = this.x - p.x, dy = this.y - p.y, dz = this.z - p.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); } };
const THREE = { Vector3: V3 };
const cmesh = (name, x, radius) => ({ isMesh: true, visible: true, name, scale: { x: 1, y: 1, z: 1 }, userData: {},
  geometry: { boundingSphere: { radius }, computeBoundingSphere() {} }, getWorldPosition(v) { v.set(x, 0, 0); return v; } });
const near = cmesh('near', 10, 1), far = cmesh('far', 300, 1), sky = cmesh('skydome', 0, 500);
const cscene = { traverse: (cb) => [near, far, sky].forEach(cb) };
const cam = { position: { x: 0, y: 0, z: 0 } };
const cu = PS.attach(THREE, { renderer: rr, scene: cscene, getCamera: () => cam, label: 'cull', cull: true });
cu.stop();
ck(cu.cull.base === 160, 'tier1 cull distance = 160m', cu.cull.base + 'm');
cu.cullPass();
ck(far.visible === false && near.visible === true, 'far mesh (300m) culled, near mesh (10m) kept');
ck(sky.visible === true && cu.cull.total === 2, 'big environ mesh (skydome r500) protected from culling', 'total=' + cu.cull.total + ' hidden=' + cu.cull.hidden);
ck(far.userData.__culledByScope === true, 'culled mesh is tagged as scope-owned (won\'t fight app .visible)');
cu.setCull(false);
ck(far.visible === true && !far.userData.__culledByScope, 'setCull(false) restores everything scope hid');
// adaptive integration: draw distance tightens with the rung (brief\'s degrade order)
cu.setCull(true); cu.setAdaptive(true); cu.applyRung(4, 0);
ck(Math.abs(cu.cull.cur - 80) < 1e-6, 'adaptive rung 4 tightens draw distance to 50% (160→80m)', cu.cull.cur + 'm');
cu.stop();

// ── P4: chronic-offender escalation to Dr XR (a wish the gated engineer loop reads) ──
console.log('— chronic-offender escalation —');
const posts = [];
globalThis.fetch = (url, opts) => { posts.push({ url, body: JSON.parse(opts.body) }); return Promise.resolve({ json: () => Promise.resolve({ ok: true }) }); };
const e = PS.attach({}, { renderer, scene, label: 'esc', escalate: true });
e.stop();
e.metrics.tris = 1200000;                                        // over the 750k budget
e.offenders = [{ name: 'TreeMesh', tris: 800000, pct: 84 }];     // one object owns 84%
for (let i = 0; i < 19; i++) e.maybeEscalate();
ck(posts.length === 0, 'no escalation before the chronic streak (needs 20 samples)', 'streak=' + e.esc.streak);
e.maybeEscalate();  // 20th → fires
const wq = posts.filter(p => p.url === '/api/wishlist');
ck(wq.length === 1, 'chronic offender escalated exactly ONCE at streak 20', 'wishes=' + wq.length);
ck(wq[0] && wq[0].body.tags.includes('drxr') && wq[0].body.tags.includes('engineer'), 'wish tagged drxr/engineer → engineer loop picks it up', wq[0] && JSON.stringify(wq[0].body.tags));
ck(wq[0] && /TreeMesh/.test(wq[0].body.text) && /84%/.test(wq[0].body.text), 'wish text grounded (names object + measured %)');
for (let i = 0; i < 25; i++) e.maybeEscalate();
ck(posts.filter(p => p.url === '/api/wishlist').length === 1, 'never re-escalates the same object (dedup + cap)');
posts.length = 0; e.metrics.tris = 100000;                       // now under budget → not severe
for (let i = 0; i < 25; i++) e.maybeEscalate();
ck(posts.length === 0, 'no escalation when under budget (not severe)', 'streak=' + e.esc.streak);
e.stop();

console.log(fails === 0 ? '\n🟢 perfscope logic + adaptive + cull + escalate PASS' : '\n🔴 perfscope FAIL (' + fails + ')');
process.exit(fails ? 1 : 0);
