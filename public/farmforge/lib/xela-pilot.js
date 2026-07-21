/* xela-pilot.js — Kimi the Moon takes the helm of XELA in the Dreamfield.
 * Loads the real vessel GLB, adds bridge/chase/orbit cameras, a ship HUD,
 * and navigation beacons. Self-contained; mounts when window.__xelaShip exists.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = {};
    return;
  }

  const T = root.THREE;
  if (!T) { console.log('[xela-pilot] waiting for THREE…'); return; }

  let ship = null, realHull = null, camMode = 'chase';
  let bridgeCam = new T.Object3D(), chaseCam = new T.Object3D(), orbitCam = new T.Object3D();
  const _tmp = new T.Vector3(), _fwd = new T.Vector3(), _up = new T.Vector3(0, 1, 0);

  function log(m) { try { console.log('[xela-pilot]', m); } catch (_) {} }

  // ── load the real XELA hull ──
  function loadHull() {
    const script = document.createElement('script');
    script.type = 'module';
    script.textContent = `
      import { GLTFLoader } from '/vendor/three168/examples/jsm/loaders/GLTFLoader.js';
      import { MeshoptDecoder } from '/vendor/three168/addons/libs/meshopt_decoder.module.js';
      const loader = new GLTFLoader();
      try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) {}
      loader.load('/live/xela.glb', (gltf) => {
        window.__xelaRealHull = gltf.scene;
        window.dispatchEvent(new CustomEvent('xela-hull-ready', { detail: gltf.scene }));
      }, undefined, (err) => {
        console.error('[xela-pilot] GLB load failed', err);
      });
    `;
    document.head.appendChild(script);
  }

  function installHull(realScene) {
    if (!ship) return;
    // remove placeholder sphere + torus
    for (let i = ship.children.length - 1; i >= 0; i--) {
      const c = ship.children[i];
      if (c.geometry && (c.geometry.type === 'SphereGeometry' || c.geometry.type === 'TorusGeometry')) {
        ship.remove(c);
      }
    }
    realHull = realScene;
    // normalize scale to match the placeholder's footprint
    const box = new T.Box3().setFromObject(realScene);
    const size = box.getSize(new T.Vector3());
    const max = Math.max(size.x, size.y, size.z);
    const target = (root.__xelaTargetSize || 280); // ~R*1.4*2
    const s = target / max;
    realScene.scale.set(s, s, s);
    // center it
    const center = box.getCenter(new T.Vector3());
    realScene.position.set(-center.x * s, -center.y * s, -center.z * s);
    ship.add(realScene);
    log('real hull installed');
    toast('⚓ XELA hull online — Kimi has the helm');
  }

  // ── camera rigs ──
  function setupCameras() {
    if (!ship) return;
    // bridge camera: slightly forward and up from ship center
    bridgeCam.position.set(0, 12, -40);
    bridgeCam.rotation.set(0, Math.PI, 0);
    ship.add(bridgeCam);
    // chase camera: behind and above
    chaseCam.position.set(0, 45, 120);
    chaseCam.lookAt(0, 0, 0);
    ship.add(chaseCam);
    // orbit camera: far chase
    orbitCam.position.set(80, 60, 180);
    orbitCam.lookAt(0, 0, 0);
    ship.add(orbitCam);
  }

  function applyCamera() {
    const cam = root.__dfCam; const ren = root.__ren;
    if (!cam || !ship) return;
    let rig = camMode === 'bridge' ? bridgeCam : (camMode === 'orbit' ? orbitCam : chaseCam);
    rig.getWorldPosition(_tmp);
    cam.position.copy(_tmp);
    rig.getWorldQuaternion(cam.quaternion);
    if (ren && ren.domElement) ren.domElement.focus();
  }

  // ── HUD ──
  function buildHUD() {
    const panel = document.createElement('div');
    panel.id = 'xela-hud'; panel.className = 'scape-ui';
    panel.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:10;display:flex;gap:8px;background:rgba(0,10,26,.85);border:1px solid #33557755;border-radius:12px;padding:8px 12px;backdrop-filter:blur(6px)';
    panel.innerHTML = `
      <button data-m="bridge" style="background:#010409;border:1px solid #30363d;border-radius:8px;color:#aaccff;padding:6px 12px;cursor:pointer;font:10px ui-monospace,monospace">🪟 Bridge</button>
      <button data-m="chase" style="background:#010409;border:1px solid #ffd77e;border-radius:8px;color:#ffe9b0;padding:6px 12px;cursor:pointer;font:10px ui-monospace,monospace">🛳 Chase</button>
      <button data-m="orbit" style="background:#010409;border:1px solid #30363d;border-radius:8px;color:#aaccff;padding:6px 12px;cursor:pointer;font:10px ui-monospace,monospace">🌌 Orbit</button>
      <button id="xela-radio" style="background:#010409;border:1px solid #30363d;border-radius:8px;color:#aaccff;padding:6px 12px;cursor:pointer;font:10px ui-monospace,monospace">📻 Radio</button>
      <button id="xela-report" style="background:#010409;border:1px solid #30363d;border-radius:8px;color:#aaccff;padding:6px 12px;cursor:pointer;font:10px ui-monospace,monospace">⚓ Report</button>
    `;
    document.body.appendChild(panel);
    panel.querySelectorAll('button[data-m]').forEach(b => b.onclick = function () {
      camMode = this.dataset.m;
      panel.querySelectorAll('button[data-m]').forEach(bb => { bb.style.borderColor = '#30363d'; bb.style.color = '#aaccff'; });
      this.style.borderColor = '#ffd77e'; this.style.color = '#ffe9b0';
      toast('🎥 ' + camMode + ' camera');
    });
    document.getElementById('xela-report').onclick = function () { if (root.shipReport) root.shipReport(); else toast('⚓ all systems nominal'); };
    document.getElementById('xela-radio').onclick = function () { toast('📻 radio channels need net.js voice mesh — wire me in next'); };
  }

  function updateHUD() {
    if (!ship || !root.__dfCam) return;
    applyCamera();
  }

  // ── navigation beacons overlay ──
  function buildNav() {
    if (!root.FieldBeacons) return;
    const beacons = root.FieldBeacons.mount(T, {
      getCamera: function () { return root.__dfCam; },
      getPeers: function () {
        const list = [{ id: 'earth', name: '🌍 Earth', x: 0, y: 0, z: 0 }];
        if (root.moonPos) list.push({ id: 'moon', name: '🌕 Moon', x: root.moonPos.x, y: root.moonPos.y, z: root.moonPos.z });
        if (root.baliPos) list.push({ id: 'bali', name: '🏝 Bali', x: root.baliPos.x, y: root.baliPos.y, z: root.baliPos.z });
        if (ship) { const p = ship.position; list.push({ id: 'xela', name: '🛳 XELA', x: p.x, y: p.y, z: p.z }); }
        return list;
      },
      onRally: function (peer) { toast('🧭 ' + peer.name + ' marked'); }
    });
    root.__xelaBeacons = beacons;
  }

  // ── boot ──
  function boot() {
    if (root.__xelaPilot) return;
    ship = root.__xelaShip;
    if (!ship) { setTimeout(boot, 500); return; }
    root.__xelaPilot = { mode: function (m) { camMode = m; }, dispose: function () {} };
    loadHull();
    setupCameras();
    buildHUD();
    buildNav();
    window.addEventListener('xela-hull-ready', function (e) { installHull(e.detail); });
    // hook into flight loop by replacing the existing flightUpdate caller
    const oldLoop = root.__xelaFlightHook;
    if (!oldLoop) {
      root.__xelaFlightHook = true;
      const iv = setInterval(function () { updateHUD(); }, 100);
    }
    log('Kimi pilot online');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1500); });
  else setTimeout(boot, 1500);

  if (typeof module !== 'undefined' && module.exports) module.exports = {};
})(typeof window !== 'undefined' ? window : this);
