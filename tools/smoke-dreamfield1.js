/* smoke-dreamfield1.js — headless runtime smoke test for the dreamfield1 browser modules.
 *
 * Loads the new modules (camera-rig, spatial-compass, xela-copilot) in Node with a
 * minimal THREE + DOM stub, then drives mount / tick / panel-render / API paths to catch
 * runtime errors (undefined refs, bad call signatures) that `node --check` and eslint
 * cannot see. NOT a correctness test — the maths are node-tested in each module's own
 * self-test; this only proves the browser halves RUN without throwing.
 *
 *   node tools/smoke-dreamfield1.js
 */
'use strict';

// ═══════════════════════════════════════════════════════════════════════════
//  STUBS
// ═══════════════════════════════════════════════════════════════════════════

function Vec3(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
Vec3.prototype = {
  set: function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
  copy: function (v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
  clone: function () { return new Vec3(this.x, this.y, this.z); },
  add: function (v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; },
  sub: function (v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; },
  subVectors: function (a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; },
  multiplyScalar: function (s) { this.x *= s; this.y *= s; this.z *= s; return this; },
  addScaledVector: function (v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; },
  divideScalar: function (s) { this.x /= s; this.y /= s; this.z /= s; return this; },
  normalize: function () { return this; },
  length: function () { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z) || 1; },
  lengthSq: function () { return this.x * this.x + this.y * this.y + this.z * this.z; },
  distanceTo: function (v) { var d = this.x - v.x, e = this.y - v.y, f = this.z - v.z; return Math.sqrt(d * d + e * e + f * f); },
  lerp: function (v, t) { return this; },
  lerpVectors: function (a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; },
  applyQuaternion: function (q) { return this; },
  crossVectors: function (a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; },
  dot: function (v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
};

function Quat(x, y, z, w) { this.x = x || 0; this.y = y || 0; this.z = z || 0; this.w = (w === undefined ? 1 : w); }
Quat.prototype = {
  set: function (x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; },
  copy: function (q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; },
  clone: function () { return new Quat(this.x, this.y, this.z, this.w); },
  invert: function () { return this; },
  slerp: function (q, t) { return this; },
  premultiply: function (q) { return this; },
  setFromUnitVectors: function (a, b) { return this; },
  setFromAxisAngle: function (a, ang) { return this; }
};

function Euler() { this.x = 0; this.y = 0; this.z = 0; this.set = function () { return this; }; }

function Object3D() {
  this.position = new Vec3(); this.quaternion = new Quat(); this.rotation = new Euler();
  this.scale = new Vec3(1, 1, 1); this.children = []; this.parent = null;
  this.visible = true; this.name = ''; this.userData = {}; this.isObject3D = true;
}
Object3D.prototype = {
  add: function (o) { this.children.push(o); o.parent = this; return this; },
  remove: function (o) { var i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); return this; },
  attach: function (o) { this.add(o); return this; },
  lookAt: function () { return this; },
  getWorldPosition: function (v) { return v.copy(this.position); },
  getWorldQuaternion: function (q) { return q.copy(this.quaternion); },
  getWorldDirection: function (v) { return v.set(0, 0, -1); },
  getWorldScale: function (v) { return v.copy(this.scale); },
  updateWorldMatrix: function () {},
  updateMatrixWorld: function () {},
  traverse: function (fn) { fn(this); for (var i = 0; i < this.children.length; i++) this.children[i].traverse(fn); },
  worldToLocal: function (v) { return v; },
  localToWorld: function (v) { return v; }
};

function Group() { Object3D.call(this); this.isGroup = true; }
Group.prototype = Object.create(Object3D.prototype);

function Mesh(geo, mat) { Object3D.call(this); this.geometry = geo || {}; this.material = mat || {}; this.isMesh = true; }
Mesh.prototype = Object.create(Object3D.prototype);

function Line(geo, mat) { Object3D.call(this); this.geometry = geo || {}; this.material = mat || {}; this.isLine = true; }
Line.prototype = Object.create(Object3D.prototype);

function Camera() { Object3D.call(this); this.isCamera = true; this.aspect = 1; }
Camera.prototype = Object.create(Object3D.prototype);

function PerspectiveCamera(fov, aspect, near, far) {
  Camera.call(this); this.fov = fov || 50; this.aspect = aspect || 1; this.near = near || 0.1; this.far = far || 1000;
  this.isPerspectiveCamera = true;
  this.updateProjectionMatrix = function () {};
}
PerspectiveCamera.prototype = Object.create(Camera.prototype);

function Color() { this.r = 1; this.g = 1; this.b = 1; }
Color.prototype = { set: function () { return this; }, setHex: function () { return this; }, getHexString: function () { return 'ffffff'; }, copy: function () { return this; } };

function makeMaterial() {
  return { color: new Color(), opacity: 1, transparent: false, blending: 0, side: 0, depthWrite: true, map: null, emissive: null, dispose: function () {} };
}
function makeGeometry() {
  return { dispose: function () {}, attributes: { position: { needsUpdate: false } }, setFromPoints: function () { return this; }, boundingSphere: null };
}
function makeCurve() { return { getPoints: function () { return [new Vec3(), new Vec3(), new Vec3()]; } }; }

var THREE = {
  Vector3: Vec3, Quaternion: Quat, Euler: Euler,
  Object3D: Object3D, Group: Group, Mesh: Mesh, Line: Line,
  Camera: Camera, PerspectiveCamera: PerspectiveCamera, Color: Color,
  MeshBasicMaterial: makeMaterial, LineBasicMaterial: makeMaterial,
  MeshStandardMaterial: makeMaterial, MeshPhysicalMaterial: makeMaterial, SpriteMaterial: makeMaterial,
  SphereGeometry: makeGeometry, BoxGeometry: makeGeometry, RingGeometry: makeGeometry,
  CylinderGeometry: makeGeometry, ConeGeometry: makeGeometry, TorusGeometry: makeGeometry,
  OctahedronGeometry: makeGeometry, PlaneGeometry: makeGeometry, ExtrudeGeometry: makeGeometry,
  BufferGeometry: makeGeometry, Shape: function () {},
  QuadraticBezierCurve3: makeCurve,
  WebGLRenderTarget: function () { this.dispose = function () {}; this.texture = {}; },
  AdditiveBlending: 1, NormalBlending: 0, MultiplyBlending: 2, SubtractiveBlending: 3, DoubleSide: 2, BackSide: 1, FrontSide: 0
};

var ctxStub = {
  createImageData: function (w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
  putImageData: function () {}, fillRect: function () {}, beginPath: function () {}, arc: function () {}, fill: function () {}, clearRect: function () {},
  fillStyle: '', strokeStyle: '', globalAlpha: 1
};

function makeElement(tag) {
  var el = {
    tagName: (tag || 'div').toUpperCase(), style: {}, innerHTML: '', textContent: '', className: '', id: '', title: '', value: '', width: 0, height: 0,
    dataset: {}, children: [], parentNode: null,
    setAttribute: function () {}, getAttribute: function () { return null; }, hasAttribute: function () { return false; },
    appendChild: function (c) { this.children.push(c); c.parentNode = this; return c; },
    remove: function () {}, removeChild: function () {},
    addEventListener: function () {}, removeEventListener: function () {},
    querySelector: function () { return makeElement('span'); }, querySelectorAll: function () { return []; },
    getContext: function () { return ctxStub; },
    toDataURL: function () { return 'data:image/png;base64,x'; },
    getBoundingClientRect: function () { return { width: 0, height: 0, left: 0, top: 0 }; },
    closest: function () { return null; },
    classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } }
  };
  return el;
}

var document = {
  createElement: makeElement,
  getElementById: function () { return null; },
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  body: makeElement('body'),
  readyState: 'complete'
};

// ═══════════════════════════════════════════════════════════════════════════
//  ENVIRONMENT
// ═══════════════════════════════════════════════════════════════════════════

global.window = globalThis;
global.THREE = THREE;
global.document = document;
global.addEventListener = function () {};
global.removeEventListener = function () {};
global.requestAnimationFrame = function () { return 0; };   // do not auto-loop
global.cancelAnimationFrame = function () {};
global.setInterval = function () { return { _id: 1 }; };
global.clearInterval = function () {};
global.setTimeout = function (fn) { return 1; };            // do not auto-fire
global.clearTimeout = function () {};
// navigator + performance are provided by Node (read-only globals); modules only read them.
global.fetch = function () { return Promise.resolve({ ok: true, json: function () { return Promise.resolve({}); } }); };

// runtime globals the modules read (set before load)
global.__xelaShip = new Group(); global.__xelaShip.name = 'xelaShip';
global.__earthRoot = new Group(); global.__earthRoot.name = 'earthRoot';
global.__ren = { getRenderTarget: function () { return null; }, setRenderTarget: function () {}, render: function () {}, readRenderTargetPixels: function (rt, x, y, w, h, buf) { for (var i = 0; i < buf.length; i++) buf[i] = 0; }, setPixelRatio: function () {}, getPixelRatio: function () { return 1; }, domElement: {}, xr: { setFoveation: function () {}, isPresenting: false, enabled: false, addEventListener: function (ev, fn) { this['_' + ev] = fn; } } };
global.__dfCam = new PerspectiveCamera(50, 1, 0.1, 100000);
global.__sunDir = new Vec3(1, 0, 0);
global.__xelaPilot = { getState: function () { return 'idle'; }, isLockedToPlayer: function () { return false; } };
global.__orreryRefs = { moonMesh: new Group() };
global.__xelaCtl = { board: function () {}, disembark: function () {}, isAboard: function () { return false; } };
global.__xelaBoarding = { getState: function () { return 'searching'; } };

// ═══════════════════════════════════════════════════════════════════════════
//  LOAD + DRIVE
// ═══════════════════════════════════════════════════════════════════════════

var results = [];
function check(name, fn) {
  try { fn(); results.push('  PASS  ' + name); }
  catch (e) { results.push('  FAIL  ' + name + '  →  ' + e.message); }
}

var path = '/root/dashboard_v3/public/dreamfield1/';

// 1. camera-rig
var CameraRig = require(path + 'dreamfield1-camera-rig.js');
check('camera-rig loads + HUD mounts', function () {
  if (global.__camOwner.name !== 'follow') throw new Error('owner not "follow"');
  global.__aboardXela = true;
  if (global.__camOwner.name !== 'aboard') throw new Error('aboard claim failed');
  global.__onionCamOverride = true;
  if (global.__camOwner.name !== 'camOverride') throw new Error('override claim failed');
  global.__aboardXela = false; global.__onionCamOverride = false;
});

// 2. spatial-compass
require(path + 'dreamfield1-spatial-compass.js');
var compassApi = null;
check('spatial-compass mount + tick + scan + zeroPull + toggleViz + audio toggle', function () {
  compassApi = global.Dreamfield1SpatialCompass.mount({ scene: global.__earthRoot, camera: global.__dfCam, renderer: global.__ren, THREE: THREE, xelaShip: global.__xelaShip });
  for (var i = 0; i < 10; i++) compassApi.tick(0.016);
  compassApi.scan();
  compassApi.zeroPull();
  compassApi.toggleViz();
  compassApi.toggleViz();
  compassApi.impulse({ x: 0, y: 0, z: -8 });
  compassApi.repel({ x: 0, y: 0, z: 0 }, 20);
  compassApi.engageAudible(false);   // audio ctx is absent → must no-op safely
  compassApi.engageGravity(false);
  compassApi.reparentBlend(global.__xelaShip, global.__earthRoot, { x: 0, y: 0, z: 0 }, 1);
});

// 3. xela-copilot
require(path + 'xela/dreamfield1-xela-copilot.js');
check('xela-copilot mount + aiExplore + showView + forge/walk/disembark', function () {
  var api = global.Dreamfield1XelaCopilot.mount({ scene: global.__earthRoot, camera: global.__dfCam, renderer: global.__ren, THREE: THREE, xelaShip: global.__xelaShip });
  api.aiExplore(true);
  api.cycleTarget();
  api.showView();
  api.hideView();
  api.setOrbit(60, 20);
  api.lookAtWorld(0, 0, 0);
  api.forge();
  api.walk();
  api.disembark();
  api.dispose();
});

// 4. headset (OpenXR)
require(path + 'dreamfield1-headset.js');
check('headset mount + render (flat → false, presenting → true)', function () {
  var hs = global.Dreamfield1Headset.mount({ renderer: global.__ren, camera: global.__dfCam, scene: global.__earthRoot, dolly: new THREE.Group(), THREE: THREE });
  if (global.__ren.xr.enabled !== true) throw new Error('xr not enabled');
  if (hs.render(0.016) !== false) throw new Error('flat render should return false');
  global.__ren.xr.isPresenting = true;
  if (hs.render(0.016) !== true) throw new Error('presenting render should return true');
  global.__ren.xr.isPresenting = false;
});

// 5. face (webcam → head)
global.Facecam = { mount: function (THREE, opts) { return { start: function (q) { return Promise.resolve(true); }, stop: function () {}, update: function () {}, texture: function () { return { needsUpdate: true }; } }; } };
require(path + 'dreamfield1-face.js');
check('face mount + plane + consent-gated api', function () {
  var face = global.Dreamfield1Face.mount({ scene: global.__earthRoot, THREE: THREE });
  if (!face || typeof face.start !== 'function' || typeof face.toggle !== 'function' || typeof face.step !== 'function') throw new Error('face api missing');
  if (face.texture() !== null) throw new Error('face texture should be null before consent');
  if (face.isOn() !== false) throw new Error('face should start off');
  face.step();  // refresh when off — must not throw
  var p = face.toggle();  // off → start (consent)
  if (!p || typeof p.then !== 'function') throw new Error('toggle should return a Promise');
});

// 6. camera clip (auto near/far + Earth-view geometry)
require(path + 'dreamfield1-camera-clip.js');
check('camera-clip mount + earthViewDistance + clipPlanes', function () {
  var cc = global.Dreamfield1CameraClip;
  if (!cc) throw new Error('Dreamfield1CameraClip missing');
  var v60 = cc.earthViewDistance(60);
  if (Math.abs(v60.distFromCenterUnits - 200) > 1e-6) throw new Error('60° should be 2R = 200 units');
  var p = cc.clipPlanes(200);
  if (!(p.near > 0 && p.far > p.near)) throw new Error('clip planes malformed');
  var m = cc.mount({ camera: global.__dfCam, THREE: THREE, getEarthCenter: function () { return { x: 0, y: 0, z: 0 }; } });
  if (!m || !m.update) throw new Error('mount missing update');
  var up = m.update();
  if (!up || !(up.near > 0)) throw new Error('update returned bad planes');
});

// 7. graticule (altitude bands → tone)
require(path + 'dreamfield1-graticule.js');
check('graticule mount + bandFor + toneFor + readout', function () {
  var g = global.Dreamfield1Graticule;
  if (!g) throw new Error('Dreamfield1Graticule missing');
  if (g.bandFor(6371).key !== 'marble') throw new Error('6371 km should be the marble band');
  if (Math.abs(g.toneFor(6371) - 196) > 0.01) throw new Error('marble tone should be G3 = 196 Hz');
  var m = g.mount({ getAltKm: function () { return 6371; }, onSpawn: function () {} });
  if (!m || !m.update) throw new Error('graticule mount missing update');
  m.update();
  m.update();
});

// 8. hands (verbs + mirror + grapple physics)
require(path + 'dreamfield1-hands.js');
check('hands verbs + mirror + grapple + catapult', function () {
  var h = global.Dreamfield1Hands;
  if (!h) throw new Error('Dreamfield1Hands missing');
  if (h.verbFor('grapple').prim !== 'reparent-blend') throw new Error('grapple should be a re-parent');
  if (h.mirrorName('elbow') !== 'elbow_L') throw new Error('mirrorName should suffix _L');
  var mm = h.mirrorManifest({ name: 'claw1', hand: 'R', mesh: { root: 'elbow', head: 'lights_ball_hand' }, verb: { kind: 'grapple', pivot: 'elbow' } });
  if (mm.hand !== 'L' || mm.verb.kind !== 'grapple') throw new Error('mirror should keep the verb');
  if (mm.mesh.root !== 'elbow_L') throw new Error('mirror should mirror the pivot part name');
  if (h.grapple({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 50 }, {}).reachable !== true) throw new Error('grapple should reach');
  var c = h.catapult({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }, {});
  if (c.z <= 0) throw new Error('catapult should pull toward the anchor');
});

// 9. hand rig (wear a hand, drive the grapple loop)
require(path + 'dreamfield1-hand-rig.js');
check('hand-rig mount + fire/grab/catapult loop', function () {
  var rig = global.Dreamfield1HandRig;
  if (!rig) throw new Error('Dreamfield1HandRig missing');
  var effects = [];
  var r = rig.mount({
    THREE: THREE, scene: global.__earthRoot,
    addon: global.Dreamfield1Hands.buildHandAddon({ name: 'claw1', verb: { kind: 'grapple' } }),
    getAnchor: function () { return { x: 0, y: 0, z: 0 }; },
    hitTest: function () { return { x: 0, y: 0, z: 50 }; },
    onEffect: function (kind) { effects.push(kind); }
  });
  if (!r || !r.fire) throw new Error('rig mount missing');
  r.fire();
  r.tick();
  if (r.state() !== 'grabbed') throw new Error('should grab a reachable target, got ' + r.state());
  r.release();
  if (effects.indexOf('grab') < 0 || effects.indexOf('catapult') < 0) throw new Error('missing grab/catapult effects');
  if (r.state() !== 'idle') throw new Error('release → idle');
});

// 11. claw-hand: the grounded claw1 manifest (real GLB node names) + mirror keeps the grapple
require(path + 'dreamfield1-claw-hand.js');
check('claw-hand manifest + mirror', function () {
  var ch = global.Dreamfield1ClawHand;
  if (!ch) throw new Error('Dreamfield1ClawHand missing');
  var a = ch.clawAddon('R');
  if (a.mesh.root !== 'elbow' || a.mesh.head !== 'lights_ball_hand') throw new Error('wrong pivot/beacon');
  if (a.mesh.claws.indexOf('laser_pointer') < 0) throw new Error('laser_pointer missing from claws');
  var m = global.Dreamfield1Hands.mirrorManifest(a);
  if (m.verb.kind !== 'grapple' || m.mesh.root !== 'elbow_L') throw new Error('mirror broke the grapple');
});

// 12. ava bot v1 assembly: head + claw + graticule, one bot, one Earth anchor
require(path + 'dreamfield1-ava-bot.js');
check('ava-bot assembly manifest + anchor', function () {
  var ab = global.Dreamfield1AvaBot;
  if (!ab) throw new Error('Dreamfield1AvaBot missing');
  var m = ab.botManifest();
  if (m.name !== 'ava-bot-v1' || m.anchor.kind !== 'earth') throw new Error('manifest wrong');
  var h = ab.handOffset();
  if (h.x !== -0.35 || h.y !== -0.1) throw new Error('wear-point wrong');
  var sweet = global.Dreamfield1Graticule.spawnAt('marble');
  if (!sweet || Math.abs(sweet.altUnits - 100) > 0.01) throw new Error('sweet spot not 1R');
});

// 13. percy: the miniship eyes + see/scan/perceive (sight cone, sphere scan, honest report)
require(path + 'dreamfield1-percy.js');
check('percy perception verbs', function () {
  var P = global.Dreamfield1Percy;
  if (!P) throw new Error('Dreamfield1Percy missing');
  var t = [{ name: 'earth', pos: { x: 0, y: 0, z: -200 } }, { name: 'scout', pos: { x: 0, y: 0, z: -40 } }];
  var s = P.see({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, t, 300);
  if (!s || s.label !== 'scout') throw new Error('sight should see the nearest (scout)');
  var p = P.perceive({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, t, 300, '5 pages healthy');
  if (p.sight !== 'scout' || p.summary.indexOf('web: 5 pages healthy') < 0) throw new Error('perceive fold broken');
  var fleet = P.perceiveFleet([{ name: 's1', pos: { x: 0, y: 0, z: 0 } }, { name: 's2', pos: { x: 0, y: 0, z: 50 } }], t, 300, null);
  if (fleet.rows.length !== 2 || fleet.seeing !== 2) throw new Error('fleet perception broken');
});

// 14. percy hud: the readout + fleet list formatting (the eye's face in the UX)
require(path + 'dreamfield1-percy-hud.js');
check('percy hud readout + fleet list', function () {
  var H = global.Dreamfield1PercyHud;
  if (!H) throw new Error('Dreamfield1PercyHud missing');
  if (H.readout(null) !== '👁 no perception yet') throw new Error('readout null');
  if (H.readout({ sight: 'earth' }) !== '👁 earth') throw new Error('readout sight');
  var rows = H.fleetList({ rows: [{ scout: 's1', sight: 'scout', sightDist: 40 }, { scout: 's2', sight: null }] });
  if (rows[0] !== 's1 — sees scout at 40u' || rows[1] !== 's2 — nothing in sight') throw new Error('fleet list broken');
  require(path + 'field-camera.js');   // the situation readout needs the camera model (loaded later in the smoke)
  var FC = global.FieldCamera, G = global.Dreamfield1Graticule;
  var sit = H.situation(G.readout(6371), FC.angularSize);
  if (sit.indexOf('Earth fills 53.1°') < 0 || sit.indexOf('marble') < 0) throw new Error('situation readout broken');
});

// 15. banter: the persona expertise layers reflect off each other (R2D2/C3PO dynamics)
require(path + 'dreamfield1-banter.js');
check('council banter dynamics', function () {
  var B = global.Dreamfield1Banter;
  if (!B) throw new Error('Dreamfield1Banter missing');
  if (B.ORDER.join(',') !== 'percy,drxr,kimi,alethia,limen,merlin') throw new Error('order wrong');
  var r = B.roundScript('a scout is silent');
  if (r.steps.length !== 6) throw new Error('6 steps expected');
  if (r.steps[1].prompt.indexOf('percy') < 0) throw new Error('drxr should reflect off percy');
  if (r.steps[5].prompt.indexOf('limen') < 0) throw new Error('merlin should reflect off limen');
  var b = B.bubble('percy', 'I see a scout');
  if (b.glyph !== '🐝' || b.role !== 'perception') throw new Error('bubble persona wrong');
});

// dispose compass cleanly too
check('spatial-compass dispose', function () { if (compassApi) compassApi.dispose(); });

// 10. spectral-hand bridge: the living blue hand wears the verb (pinch = fire/release, wrist = anchor)
require(path + 'dreamfield1-spectral-hands.js');
check('spectral-hand bridge: pinch drives fire/grab/catapult', function () {
  var bridge = global.Dreamfield1SpectralHands;
  if (!bridge) throw new Error('Dreamfield1SpectralHands missing');
  var hand = { joints: {
    'thumb-tip': { x: 0, y: 0, z: 0 },
    'index-finger-tip': { x: 0.05, y: 0, z: 0 },   // open hand
    'wrist': { x: 0, y: -0.1, z: 0 }
  } };
  var effects = [];
  var b = bridge.mount(THREE, {
    hand: hand,
    addon: global.Dreamfield1Hands.buildHandAddon({ name: 'claw1', verb: { kind: 'grapple' } }),
    scene: global.__earthRoot,
    hitTest: function () { return { x: 0, y: 0, z: 50 }; },
    onEffect: function (kind) { effects.push(kind); },
    pinchThreshold: 0.02
  });
  if (!b || !b.update) throw new Error('bridge mount missing');
  hand.joints['index-finger-tip'] = { x: 0.01, y: 0, z: 0 };   // pinch
  b.update();
  if (b.rig.state() !== 'grabbed') throw new Error('pinch should fire then grab, got ' + b.rig.state());
  hand.joints['index-finger-tip'] = { x: 0.05, y: 0, z: 0 };   // open
  b.update();
  if (effects.indexOf('catapult') < 0) throw new Error('open hand should release → catapult');
  if (b.rig.state() !== 'idle') throw new Error('release → idle');
});

// 16. earth skin: the living, dated GIBS skin (daily true-color + city lights)
require(path + 'dreamfield1-earth-skin.js');
check('earth skin: GIBS daily + night URLs + date math', function () {
  var S = global.Dreamfield1EarthSkin;
  if (!S) throw new Error('Dreamfield1EarthSkin missing');
  if (S.skinUrl('day', '2026-09-04').indexOf('MODIS_Terra_CorrectedReflectance_TrueColor') < 0) throw new Error('day layer wrong');
  if (S.skinUrl('night').indexOf('VIIRS_CityLights_2012') < 0) throw new Error('night layer wrong');
  if (!S.isDate(S.latestDay())) throw new Error('latestDay invalid');
  if (S.skinUrl('day', 'garbage').indexOf('TIME=' + S.latestDay()) < 0) throw new Error('bad date should fall back');
});

// 17. jellyforge: the plasmatic amoeba essentials (growth, absorption, union, frequencies)
require('/root/dashboard_v3/public/jellyforge/jellyforge-core.js');
check('jellyforge core: growth + absorption + union 60/40', function () {
  var J = global.JellyforgeCore;
  if (!J) throw new Error('JellyforgeCore missing');
  if (J.stageName(0.02) !== 'Spark') throw new Error('stage wrong');
  var j = J.makeJelly({ radius: 0.02 });
  J.absorb(j, J.makeWisp('gold', 0.01));
  if (j.intelligence !== 1) throw new Error('gold absorption wrong');
  var a = J.makeJelly({ radius: 0.5, frequency: 'azure', unionCharge: 100 });
  var b = J.makeJelly({ radius: 0.4, frequency: 'green', unionCharge: 100 });
  var u = J.tryUnion(a, b);
  if (!u || !u.mass) throw new Error('union failed');
  var s = J.resolveUnion(u);
  if (Math.abs(s.a.mass - s.total * 0.6) > 1e-9) throw new Error('60/40 split wrong');
});

// 18. jellyforge controls: steer + gestures + hud + audio
require('/root/dashboard_v3/public/jellyforge/jellyforge-steer.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-gestures.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-hud.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-audio.js');
check('jellyforge controls: steer + gestures + hud + audio', function () {
  var S = global.JellyforgeSteer, G = global.JellyforgeGestures, H = global.JellyforgeHud, A = global.JellyforgeAudio;
  if (!S || !G || !H || !A) throw new Error('a jellyforge control module missing');
  var st = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  S.steerTick(st, { x: 5, y: 0, z: 0 }, 0.1);
  if (st.vel.x <= 0) throw new Error('steer failed');
  if (G.classify({ points: [{ x: 0, y: 0, t: 0 }, { x: 5, y: 5, t: 100 }] }) !== 'tap') throw new Error('gesture classify failed');
  if (H.growMeter(0.02).stage.name !== 'Spark') throw new Error('hud growMeter failed');
  if (!(A.freqForRadius(0.02) > A.freqForRadius(1))) throw new Error('audio pitch mapping failed');
});

// 19. jellyforge sim: the headless play-test (grows, eats, survives)
require('/root/dashboard_v3/public/jellyforge/jellyforge-sim.js');
check('jellyforge sim: playable', function () {
  var SIM = global.JellyforgeSim;
  if (!SIM) throw new Error('JellyforgeSim missing');
  var r = SIM.play({ seconds: 60, seed: 7 });
  if (r.absorbed <= 0) throw new Error('the jelly ate nothing');
  if (r.finalRadius <= 0.01) throw new Error('the jelly died');
});

// 20. jellyforge counter-forces + the Moon endgame
require('/root/dashboard_v3/public/jellyforge/jellyforge-hazards.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-moon.js');
check('jellyforge hazards + moon', function () {
  var HZ = global.JellyforgeHazards, M = global.JellyforgeMoon;
  if (!HZ || !M) throw new Error('a jellyforge hazard/moon module missing');
  var t = HZ.makeThorn({ x: 10, z: 0 }, 0.03, 0.6);
  HZ.thornTick(t, { x: 0, z: 0 }, 1);
  if (t.pos.x >= 10) throw new Error('thorn did not pursue');
  if (HZ.slowFactor({ x: 0, y: 0, z: 0 }, [HZ.makePocket({ x: 0, z: 0 }, 5)]) !== 0.3) throw new Error('pocket did not slow');
  if (M.progressToMoon(M.MOON_EAT_RADIUS) !== 1) throw new Error('moon progress wrong');
  if (M.eatMoon({ radius: M.MOON_EAT_RADIUS }).type !== 'sanctuary') throw new Error('moon eat wrong');
});

// 21. jellyforge friends + weave + whispers
require('/root/dashboard_v3/public/jellyforge/jellyforge-friends.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-weave.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-whispers.js');
check('jellyforge friends + weave + whispers', function () {
  var FR = global.JellyforgeFriends, WV = global.JellyforgeWeave, WH = global.JellyforgeWhispers;
  if (!FR || !WV || !WH) throw new Error('a friends/weave/whispers module missing');
  if (FR.makeFriend('crimson').eats !== 'silver') throw new Error('crimson wrong');
  if (WV.weaveState(100).state !== 'awake') throw new Error('weave state wrong');
  if (WH.whisperFor('Shaper').indexOf('leverage') < 0) throw new Error('whisper wrong');
});

// 22. jellyforge spawn (anti-stall) + quests
require('/root/dashboard_v3/public/jellyforge/jellyforge-spawn.js');
require('/root/dashboard_v3/public/jellyforge/jellyforge-quests.js');
check('jellyforge spawn + quests', function () {
  var SP = global.JellyforgeSpawn, Q = global.JellyforgeQuests;
  if (!SP || !Q) throw new Error('a spawn/quests module missing');
  var r = SP.wispRange('gold', 10);
  if (r[1] >= 10) throw new Error('food must stay a fraction of you');
  if (Q.currentQuest({ radius: 0.02, unionCount: 0 }).id !== 'reach-flicker') throw new Error('first quest wrong');
});

// 23. jellyforge cinematics: the fade-to-black story transitions
require('/root/dashboard_v3/public/jellyforge/jellyforge-cinematics.js');
check('jellyforge cinematics', function () {
  var CM = global.JellyforgeCinematics;
  if (!CM) throw new Error('JellyforgeCinematics missing');
  var s = CM.script('Spark');
  if (s.beats.length !== 4) throw new Error('a cinematic is 4 beats');
  if (s.beats[0].type !== 'fade' || s.beats[1].type !== 'text' || s.beats[2].type !== 'hint' || s.beats[3].type !== 'fade') throw new Error('beat order wrong');
  if (!CM.hintFor('Shaper').length) throw new Error('Shaper hint missing');
});

// 24. jellyforge levels: each stage a distinct, escalating level
require('/root/dashboard_v3/public/jellyforge/jellyforge-levels.js');
check('jellyforge levels', function () {
  var LV = global.JellyforgeLevels;
  if (!LV) throw new Error('JellyforgeLevels missing');
  if (LV.foodDensity('World-Jelly') <= LV.foodDensity('Spark')) throw new Error('food must escalate');
  if (LV.hazardDensity('World-Jelly') <= LV.hazardDensity('Spark')) throw new Error('hazard must escalate');
  if (LV.speedFactor('World-Jelly') <= LV.speedFactor('Spark')) throw new Error('speed must escalate');
});

// 25. jellyforge oasis: the win loops (shrink by choice, teach a newborn)
require('/root/dashboard_v3/public/jellyforge/jellyforge-oasis.js');
check('jellyforge oasis', function () {
  var OA = global.JellyforgeOasis, C = global.JellyforgeCore;
  if (!OA) throw new Error('JellyforgeOasis missing');
  var j = C.makeJelly({ radius: 100000, intelligence: 400, unionCount: 8 });
  var r = OA.shrinkByChoice(j);
  if (Math.abs(j.radius - 0.02) > 1e-12) throw new Error('did not shrink to Spark');
  if (r.kept.wisdom !== 400) throw new Error('wisdom not kept');
  if (OA.teach(OA.newborn()).message.indexOf('eat a star') < 0) throw new Error('teaching wrong');
});

// 26. jellyforge wisdom: intelligence unlocks perception + transmutation
require('/root/dashboard_v3/public/jellyforge/jellyforge-wisdom.js');
check('jellyforge wisdom', function () {
  var WD = global.JellyforgeWisdom;
  if (!WD) throw new Error('JellyforgeWisdom missing');
  if (WD.canSee(0, 'silver')) throw new Error('a baby must not see silver');
  if (!WD.canSee(100, 'anything')) throw new Error('an elder sees everything');
  if (!WD.canTransmute({ mass: 100 }, { frequency: 'black', mass: 20 })) throw new Error('3x mass should transmute');
  if (WD.transmute({ mass: 1 }, { frequency: 'black', mass: 20 }).error !== 'not-ready') throw new Error('unprepared cannot transmute');
});

// 27. dreamfield1 cinematics: seven fade-to-black story beats
require('/root/dashboard_v3/public/dreamfield1/dreamfield1-cinematics.js');
check('dreamfield1 cinematics', function () {
  var CM = global.Dreamfield1Cinematics;
  if (!CM) throw new Error('Dreamfield1Cinematics missing');
  if (CM.BEATS.length !== 8) throw new Error('expected 8 beats');
  if (!CM.whisperFor('arrival').length || !CM.hintFor('arrival').length) throw new Error('arrival needs whisper + hint');
  var s = CM.script('gate');
  if (s.beats[0].type !== 'fade' || s.beats[0].opacity !== 1 || s.beats[3].type !== 'fade' || s.beats[3].opacity !== 0) throw new Error('gate must fade out and back');
  if (CM.duration('arrival') <= 7000) throw new Error('a cinematic must be a breath, not a blink');
});

// 28. dreamfield1 story tool: the mythos as seven replayable beats
require('/root/dashboard_v3/public/dreamfield1/dreamfield1-story.js');
check('dreamfield1 story', function () {
  var ST = global.Dreamfield1Story;
  if (!ST) throw new Error('Dreamfield1Story missing');
  var beats = ST.list(global.Dreamfield1Cinematics);
  if (beats.length !== 8) throw new Error('expected 8 beats');
  if (beats[0].id !== 'arrival' || beats[6].id !== 'moon' || beats[7].id !== 'jellyforge') throw new Error('arrival opens, moon then the seed close');
  if (!beats.every(function (b) { return b.id && b.name && b.whisper && b.hint; })) throw new Error('each beat must carry id+name+whisper+hint');
});

// 29. dreamfield1 jellyforge beacon: the seed world's spec + proximity
require('/root/dashboard_v3/public/dreamfield1/dreamfield1-jellyforge-beacon.js');
check('dreamfield1 jellyforge beacon', function () {
  var JB = global.Dreamfield1JellyforgeBeacon;
  if (!JB) throw new Error('Dreamfield1JellyforgeBeacon missing');
  var s = JB.spec();
  if (s.name !== 'Jellyforge' || s.href !== '/jellyforge/' || s.beat !== 'jellyforge') throw new Error('seed spec wrong');
  if (!JB.isNear(5, 7) || JB.isNear(20, 7)) throw new Error('proximity law wrong');
});

// 27. jellyforge save: the jelly persists (serialize/restore)
require('/root/dashboard_v3/public/jellyforge/jellyforge-save.js');
check('jellyforge save', function () {
  var SV = global.JellyforgeSave, C = global.JellyforgeCore;
  if (!SV) throw new Error('JellyforgeSave missing');
  var j = C.makeJelly({ radius: 0.02 }); j.intelligence = 7; j.unionCount = 2;
  var s = SV.serialize(j);
  if (!(s.radius > 0 && s.intelligence === 7 && s.unionCount === 2)) throw new Error('serialize drops state');
  var j2 = C.makeJelly({ radius: 0.02 });
  if (SV.restore(j2, s) !== j2 || j2.intelligence !== 7) throw new Error('restore fails');
  if (SV.restore(j2, { radius: -1 }) !== false) throw new Error('junk state must be refused');
});

// 28. jellyforge forge bridge: outliner + composition
require('/root/dashboard_v3/public/jellyforge/jellyforge-forge.js');
check('jellyforge forge', function () {
  var FF = global.JellyforgeForge;
  if (!FF) throw new Error('JellyforgeForge missing');
  var world = {
    player: { frequency: 'violet', radius: 0.5, pos: { x: 0, y: 0, z: 0 } },
    ally: { radius: 0.08, pos: { x: 6, y: 0.5, z: 3 } },
    friends: [{ kind: 'crimson', radius: 0.06, pos: { x: -6, z: 3 } }],
    thorns: [{ radius: 0.1, pos: { x: 2, z: 2 } }],
    wisps: [{ frequency: 'gold', radius: 0.01, pos: { x: 1, z: 1 } }]
  };
  var c = FF.compose(world);
  if (!FF.validate(c) || c.items.length !== 5) throw new Error('composition wrong');
  if (FF.validate({}) || FF.validate({ version: 9, items: [] })) throw new Error('junk must be refused');
  var s = FF.summary(c);
  if (s.player !== 1 || s.friend !== 1 || s.thorn !== 1 || s.wisp !== 1) throw new Error('outliner counts wrong');
});

// 29. dreamfield1 bot classes: the swarm taxonomy (7 classes + Percy)
require('/root/dashboard_v3/public/dreamfield1/dreamfield1-bot-classes.js');
check('dreamfield1 bot classes', function () {
  var BC = global.Dreamfield1BotClasses;
  if (!BC) throw new Error('Dreamfield1BotClasses missing');
  if (BC.CLASSES.length !== 7) throw new Error('expected 7 classes');
  if (BC.classFor('percy').icon !== '🐝') throw new Error('Percy is the bee');
  if (BC.bodyFor('honeypot') !== 'honeypot11' || BC.fnFor('ava') !== 'grab') throw new Error('honeypot wears honeypot11, ava grabs');
  if (BC.assignClass('10.0.3.7') !== BC.assignClass('10.0.3.7')) throw new Error('assignClass must be deterministic');
});

// 30. field-spatial: the WHERE math (geo+field bridge, haversine, shapes, geohash, nearest)
require('/root/dashboard_v3/public/dreamfield1/field-spatial.js');
check('field-spatial', function () {
  var FS = global.FieldSpatial;
  if (!FS) throw new Error('FieldSpatial missing');
  if (Math.abs(FS.unitsToKm(1) - 63.71) > 0.01) throw new Error('field-unit bridge wrong');
  if (Math.abs(FS.haversineKm(51.5074, -0.1278, 48.8566, 2.3522) - 344) > 10) throw new Error('haversine wrong');
  if (!FS.contains(FS.circle(0, 0, 5), FS.point(3, 4))) throw new Error('circle containment wrong');
  if (FS.nearest([{ id: 'a', lat: 51.5, lon: -0.1 }, { id: 'b', lat: 40, lon: -3 }], 51.5, -0.1, 50)[0].place.id !== 'a') throw new Error('nearest wrong');
  var mix = FS.mixture([{ id: 's1', lat: 51.5, lon: -0.1, kind: 'sentinel' }, { id: 'w1', lat: 51.4, lon: 0.0, kind: 'warden' }], 51.5074, -0.1278, 100);
  if (mix.classes.sentinel.count !== 1 || mix.classes.warden.count !== 1) throw new Error('mixture wrong');
  if (Math.abs(mix.classes.sentinel.share - 0.5) > 0.001) throw new Error('mixture share wrong');
});

// 31. field-camera: the camera geometry (intrinsics, project/unproject, depth, stereo)
require('/root/dashboard_v3/public/dreamfield1/field-camera.js');
check('field-camera', function () {
  var FC = global.FieldCamera;
  if (!FC) throw new Error('FieldCamera missing');
  var c = FC.intrinsics(90, 1);
  if (Math.abs(c.f - 0.5) > 1e-9) throw new Error('90° vfov -> focal 0.5');
  var uv = FC.projectCam({ x: 0, y: 0, z: 1 }, c.K);
  if (Math.abs(uv[0] - 0.5) > 1e-9 || Math.abs(uv[1] - 0.5) > 1e-9) throw new Error('principal axis -> centre');
  if (Math.abs(FC.depthFromDisparity(0.05, 0.1, 0.5) - 1.0) > 1e-9) throw new Error('depth-from-disparity wrong');
  if (Math.abs(FC.angularSize(1, 1).deg - 53.13) > 0.05) throw new Error('angular size wrong');
});

// 32. field-perceive: Percy answers WHERE (spatial Q&A — depth/size/distance/bearing/containment)
require('/root/dashboard_v3/public/dreamfield1/field-perceive.js');
check('field-perceive', function () {
  var FP = global.FieldPerceive;
  if (!FP) throw new Error('FieldPerceive missing');
  var FC = global.FieldCamera, FS = global.FieldSpatial;
  var d = FP.query({ op: 'depth', u: 0.5, v: 0.5, depth: 2, K: FC.intrinsics(90, 1).K });
  if (d.value !== 2) throw new Error('depth op wrong');
  var dist = FP.query({ op: 'distance', lat: 51.5074, lon: -0.1278, lat2: 48.8566, lon2: 2.3522 });
  if (Math.abs(dist.value - 344) > 10) throw new Error('geo distance wrong');
  var fd = FP.query({ op: 'distance', x: 0, y: 0, x2: 3, y2: 4 });
  if (fd.value !== 5) throw new Error('field distance wrong');
  var c = FP.query({ op: 'contains', shape: FS.circle(0, 0, 5), point: FS.point(3, 4) });
  if (c.value !== true) throw new Error('contains wrong');
});

// 33. dreamfield1-presence: the swarm's differential presence (class mixture per altitude band)
require('/root/dashboard_v3/public/dreamfield1/dreamfield1-presence.js');
check('presence (differential presence by band)', function () {
  var P = global.Dreamfield1Presence;
  if (!P) throw new Error('Dreamfield1Presence missing');
  var p = P.presenceByBand([{ class: 'sentinel', altKm: 500 }, { class: 'warden', altKm: 8000 }]);
  if (p.bands.orbit.classes.sentinel.share !== 1) throw new Error('orbit mix wrong');
  if (p.bands.marble.classes.warden.share !== 1) throw new Error('marble mix wrong');
  var d = P.differential(p, 'sentinel');
  if (d.filter(function (r) { return r.band === 'orbit'; })[0].share !== 1) throw new Error('differential wrong');
});

// 34. percy-stereo depth: the stereo disparity reads a depth via the one camera model (f·B/d)
var PercyStereoMod = require('/root/dashboard_v3/public/lib/percy-stereo.js');
check('percy stereo depth (camera model)', function () {
  var S = PercyStereoMod;
  if (!S) throw new Error('PercyStereo missing');
  var d = S.depthFromDisparityPx(6, 0.064, 500);
  if (Math.abs(d - 5.33) > 0.05) throw new Error('depth = f·B/d wrong: ' + d);
});

// 35. field-seed: deterministic randomness (seeded RNG + string→seed)
require('/root/dashboard_v3/public/dreamfield1/field-seed.js');
check('field-seed (deterministic gameplay)', function () {
  var FS2 = global.FieldSeed;
  if (!FS2) throw new Error('FieldSeed missing');
  if (FS2.seedFrom('vm-3') !== FS2.seedFrom('vm-3')) throw new Error('seedFrom not deterministic');
  var a = FS2.rng(42), b = FS2.rng(42);
  if (a.next() !== b.next() || a.next() !== b.next()) throw new Error('same seed -> same stream');
  if (FS2.rng(1).int(0, 9) < 0 || FS2.rng(1).int(0, 9) > 9) throw new Error('int out of bounds');
});

// 36. field-asset-resolve: the generalised bridge (pool:name → URL, ?ship= override)
require('/root/dashboard_v3/public/dreamfield1/field-asset-resolve.js');
check('field-asset-resolve (the bridge)', function () {
  var AR = global.FieldAssetResolve;
  if (!AR) throw new Error('FieldAssetResolve missing');
  if (AR.urlForPoolName('library', 'foo.glb') !== '/library-files/foo.glb') throw new Error('pool:name wrong');
  if (AR.resolveOverride('library:other.glb') !== '/library-files/other.glb') throw new Error('override wrong');
  if (AR.resolveOverride('a'.repeat(64)) !== null) throw new Error('hash should be null (async)');
});

// 37. field-mycelia: the mycelium view (typed spline strands with direction/distance/angle)
require('/root/dashboard_v3/public/dreamfield1/field-mycelia.js');
check('field-mycelia (the mycelium)', function () {
  var MY = global.FieldMycelia;
  if (!MY) throw new Error('FieldMycelia missing');
  var m = MY.strandMetrics({ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 4 });
  if (m.distance !== 5 || Math.abs(m.angleFromUp - 90) > 0.001) throw new Error('metrics wrong');
  var g = MY.myceliaGraph([{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 5, y: 0, z: 0 }], [{ from: 'a', to: 'b', type: 'sos' }]);
  if (g.strands.length !== 1 || g.strands[0].glyph !== '📡') throw new Error('mycelia graph wrong');
});

// 38. field-mycelia-render: the mycelium renderer (strands into a THREE group + toggle + filter)
require('/root/dashboard_v3/public/dreamfield1/field-mycelia-render.js');
check('field-mycelia-render (the visible mycelium)', function () {
  var MR = global.FieldMyceliaRender;
  if (!MR) throw new Error('FieldMyceliaRender missing');
  var G = global.THREE.Group, V = global.THREE.Vector3;
  var scene = new G();
  var m = MR.mount(global.THREE, scene);
  if (!m) throw new Error('mount failed');
  var n = m.draw({ nodes: [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 5, y: 0, z: 0 }], edges: [{ from: 'a', to: 'b', type: 'friend' }, { from: 'a', to: 'b', type: 'crisis' }] });
  if (n !== 2) throw new Error('two strands expected, got ' + n);
  m.setVisible(['crisis']);
  if (m.draw({ nodes: [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 5, y: 0, z: 0 }], edges: [{ from: 'a', to: 'b', type: 'friend' }, { from: 'a', to: 'b', type: 'crisis' }] }) !== 1) throw new Error('filter failed');
});

// 39. field-resolve: the spatial resolver (GPS / scout-IP / anchor / positional → a field position)
require('/root/dashboard_v3/public/dreamfield1/field-resolve.js');
check('field-resolve (the spatial resolver)', function () {
  var FR = global.FieldResolve;
  if (!FR) throw new Error('FieldResolve missing');
  var ctx = {
    gpsToField: function (lat, lon, altKm) { return { x: 100, y: lat, z: lon }; },
    meshIpToSphere: function (ip) { return ip === '10.0.0.7' ? { x: 42, y: 13, z: 0 } : null; },
    places: { 'scape:home': { x: 5, y: 0, z: 5 } }
  };
  var p = FR.resolvePosition({ lat: 51.5, lon: -0.13 }, ctx);
  if (!p || p.y !== 51.5) throw new Error('GPS resolve failed');
  var s = FR.resolvePosition({ id: 'vm7', ip: '10.0.0.7' }, ctx);
  if (!s || s.x !== 42) throw new Error('scout-IP resolve failed');
  if (FR.resolvePosition({ id: 'ghost' }, ctx) !== null) throw new Error('unresolvable should be null');
  var rg = FR.resolveGraph({ nodes: [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', lat: 0, lon: 0 }], edges: [] }, ctx);
  if (typeof rg.nodes[1].x !== 'number') throw new Error('resolveGraph failed to resolve GPS node');
});

// 40. field-scape-invite: the invite key (scoped scape grant -> shareable URL + grant check)
require('/root/dashboard_v3/public/dreamfield1/field-scape-invite.js');
check('field-scape-invite (the invite key)', function () {
  var FI = global.FieldScapeInvite;
  if (!FI) throw new Error('FieldScapeInvite missing');
  if (FI.buildStatement('f').scope !== 'scape') throw new Error('statement scope wrong');
  var d = [
    { principal: 'owner', agent: 'friend', scope: 'scape', status: 'active' },
    { principal: 'owner', agent: 'friend', scope: 'scape', status: 'revoked' }
  ];
  if (FI.granted(d, 'friend', 'owner') !== true) throw new Error('active grant should pass');
  if (FI.granted(d, 'stranger', 'owner') !== false) throw new Error('stranger should fail');
  if (FI.inviteUrl('https://dreamballz.com', 'home', 't') !== 'https://dreamballz.com/scape/home?invite=t') throw new Error('invite URL wrong');
});

// 41. field-survey: the golden thread in one call (who am I + who's near + what's next)
require('/root/dashboard_v3/public/dreamfield1/field-survey.js');
check('field-survey (the buddy bot greeting)', function () {
  var FS = global.FieldSurvey;
  if (!FS) throw new Error('FieldSurvey missing');
  var s = FS.survey({ lat: 51.5, lon: -0.13, altKm: 0 },
    [{ id: 'a', label: 'A Scape', kind: 'scape', km: 2, field: { x: 1, y: 2, z: 3 } }],
    { heroArc: { stage: 'Guardian', level: 27, lead: 'Will', next: { virtue: 'Cohesion', action: 'x' } } });
  if (s.hero.stage !== 'Guardian') throw new Error('hero missing');
  if (s.reach.length !== 1 || s.mycelia.length !== 1) throw new Error('reach/mycelia wrong');
  if (s.mycelia[0].type !== 'door') throw new Error('a scape is a door');
  if (s.line.indexOf('level 27') < 0) throw new Error('line missing');
});

// 42. dreamfield1-mycelia-controller: the mycelia view wired (atlas reach -> strands -> toggle -> greeting)
require('/root/dashboard_v3/public/dreamfield1/dreamfield1-mycelia-controller.js');
check('dreamfield1-mycelia-controller (the mycelia view wired)', function () {
  var MC = global.Dreamfield1Mycelia;
  if (!MC) throw new Error('Dreamfield1Mycelia missing');
  var g = MC.graphFromReach({ lat: 51.5, lon: -0.13 }, [{ id: 'a', label: 'A', kind: 'scape', lat: 48.8, lon: 2.3 }]);
  if (g.edges.length !== 1 || g.edges[0].type !== 'door') throw new Error('graph wrong');
  var m = MC.mount(global.THREE, new global.THREE.Group());
  if (!m) throw new Error('mount failed');
  var survey = m.load({ lat: 51.5, lon: -0.13 }, [{ id: 'a', label: 'A', kind: 'scape', km: 1, field: { x: 1, y: 2, z: 3 } }]);
  if (m.count() !== 1 || !survey || survey.line.indexOf('1 place(s)') < 0) throw new Error('load wrong');
  if (m.toggle() !== false) throw new Error('toggle wrong');
});

console.log('\n── smoke-dreamfield1 ──');
var fails = 0;
results.forEach(function (r) { console.log(r); if (r.indexOf('FAIL') >= 0) fails++; });
console.log('\n' + (fails === 0 ? 'ALL PASS — modules run without throwing' : fails + ' FAILURE(S)'));
process.exit(fails === 0 ? 0 : 1);
