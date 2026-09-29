/* dreamfield1-head-rig.js — the canonical head-camera root node.
 *
 * Council spec (drxr/merlin/percy/alethia/xibu, 2026-08-31):
 *   One root, two children, one synced transform.
 *
 * HIERARCHY (per local player):
 *   playerRoot  (Object3D — IDENTITY: position+quaternion, synced over WS)
 *   ├── bodyRig (Group — visible avatar: helmet mesh, what OTHERS see)
 *   │   └── headJoint (Object3D — neck pivot, where camera + augs mount)
 *   │       ├── headCamera (the PerspectiveCamera — SELF view, local-only, never synced)
 *   │       ├── headMesh (Mesh — avatar head, visible to others, hidden for self in 1st person)
 *   │       └── augSlots (Group — augmentations: visor, antenna, hands, etc.)
 *   └── harnessNode (Group — profile bindings, data-only, never rendered)
 *
 * RULES:
 *   1. Only playerRoot.position + playerRoot.quaternion are synced over the wire.
 *   2. The camera is a PASSENGER — it is a child of headJoint, never the rig.
 *   3. headMesh.visible = false for the local player in first person; true otherwise.
 *   4. The mirror renders headMesh from an external camera, not the self-camera.
 *   5. Public data (name, colors) rides the mesh; private (augs, HUDL) rides the camera.
 *
 * This module is a LAYER — it does not replace dreamfield1-avatar.js. It wraps the
 * existing avatar into the canonical hierarchy, and provides makePeerRig() so
 * crew peers use the same grammar. The existing modules keep working.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1HeadRig = { mount: function () { return null; }, makePeerRig: function () { return null; } };
    return;
  }

  var _T, _scene, _cam;
  var _localRig = null;       // the local player's HeadRig
  var _mirrorCam = null;      // secondary camera for mirror render passes
  var _mirrorTarget = null;   // Object3D the mirror faces
  var _mode = 'first';        // 'first' | 'third' | 'orbit'
  var _profile = null;        // harness profile data (name, colors, augs)

  // ── CAMERA LAYERS MANIFEST ──────────────────────────────────────────────────
  // Every scape declares this; the harness reads it on load. One onion, three layers.
  var CAMERA_LAYERS = {
    root:   { name: 'playerRoot',  sync: true,  role: 'identity' },
    camera: { name: 'headCamera',  sync: false, role: 'self-view' },
    mesh:   { name: 'headMesh',    sync: false, role: 'other-view' }
  };

  // ── EYE OFFSET (neck → eye) ─────────────────────────────────────────────────
  // Local offset of the camera relative to headJoint. Adjust for rig type.
  var EYE_OFFSET = { x: 0, y: 0.08, z: 0.04 };

  // ── INTERIOR AWARENESS POINT (helmet A) ─────────────────────────────────────
  // Slide back inside the helmet from the eyes to a free-look point that shows the
  // cockpit controls — the "I am here, and here is my cockpit" read. Local offset
  // from the eye (headCamera), so it stays correct however the rig moves.
  var INTERIOR_OFFSET = { x: 0, y: -0.02, z: -0.16 };

  // ═══════════════════════════════════════════════════════════════════════════
  //  LOCAL PLAYER HEAD RIG
  // ═══════════════════════════════════════════════════════════════════════════

  function buildLocalRig(opts) {
    opts = opts || {};
    var T = _T;

    // playerRoot — the synced identity transform
    var playerRoot = new T.Object3D();
    playerRoot.name = 'HeadRig.playerRoot';

    // bodyRig — the visible avatar group (what others see)
    var bodyRig = new T.Group();
    bodyRig.name = 'HeadRig.bodyRig';
    playerRoot.add(bodyRig);

    // headJoint — neck pivot
    var headJoint = new T.Object3D();
    headJoint.name = 'HeadRig.headJoint';
    headJoint.position.set(0, 0.12, 0); // neck height above bodyRig origin
    bodyRig.add(headJoint);

    // headCamera — mount point for the real camera (SELF view)
    // We don't create a new camera — we reparent the existing scene camera here.
    var headCamera = new T.Object3D();
    headCamera.name = 'HeadRig.headCamera';
    headCamera.position.set(EYE_OFFSET.x, EYE_OFFSET.y, EYE_OFFSET.z);
    headJoint.add(headCamera);

    // headMesh — placeholder; the real avatar mesh (from dreamfield1-avatar.js)
    // gets mounted under bodyRig by the bridge. This is the "what others see" node.
    var headMesh = new T.Group();
    headMesh.name = 'HeadRig.headMesh';
    headMesh.visible = false; // hidden in first person for self
    headJoint.add(headMesh);

    // augSlots — augmentations attach here (children of head, not camera)
    var augSlots = new T.Group();
    augSlots.name = 'HeadRig.augSlots';
    headJoint.add(augSlots);

    // harnessNode — data-only, profile bindings
    var harnessNode = new T.Group();
    harnessNode.name = 'HeadRig.harnessNode';
    harnessNode.visible = false;
    playerRoot.add(harnessNode);

    _scene.add(playerRoot);

    var rig = {
      playerRoot: playerRoot,
      bodyRig: bodyRig,
      headJoint: headJoint,
      headCamera: headCamera,
      headMesh: headMesh,
      augSlots: augSlots,
      harnessNode: harnessNode,
      isLocal: true,
      mode: 'first'
    };

    _localRig = rig;
    return rig;
  }

  // Mount the existing scene camera as a child of headCamera.
  // This is the core reparent: cam goes from dfDolly → headCamera.
  function mountCamera(cam) {
    if (!_localRig) return;
    var T = _T;
    // Preserve world transform during reparent
    var worldPos = new T.Vector3();
    var worldQuat = new T.Quaternion();
    cam.getWorldPosition(worldPos);
    cam.getWorldQuaternion(worldQuat);
    _localRig.headCamera.attach(cam);
    cam.position.set(0, 0, 0);
    cam.quaternion.set(0, 0, 0, 1);
    _cam = cam;
  }

  // Restore the camera to its original parent (dfDolly or scene) — for cleanup.
  function unmountCamera(cam, parent) {
    if (!_localRig || !cam) return;
    var T = _T;
    var worldPos = new T.Vector3();
    var worldQuat = new T.Quaternion();
    cam.getWorldPosition(worldPos);
    cam.getWorldQuaternion(worldQuat);
    (parent || _scene).attach(cam);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  CAMERA MODES (first / third / orbit)
  // ═══════════════════════════════════════════════════════════════════════════

  function setMode(mode) {
    if (!_localRig || !_cam) return;
    var T = _T;
    _mode = mode;
    _localRig.mode = mode;

    if (mode === 'first') {
      // Camera is a passenger: child of headCamera, local offset zeroed
      if (_cam.parent !== _localRig.headCamera) {
        _localRig.headCamera.attach(_cam);
      }
      _cam.position.set(0, 0, 0);
      _cam.quaternion.set(0, 0, 0, 1);
      _localRig.headMesh.visible = false;
      // Notify onion-layer that we own the camera
      if (root.__onionCamOverride !== undefined) root.__onionCamOverride = false;
    } else if (mode === 'interior') {
      // Interior awareness point: still a passenger, but slid back inside so the
      // cockpit controls are in view. You see your own helmet interior.
      if (_cam.parent !== _localRig.headCamera) {
        _localRig.headCamera.attach(_cam);
      }
      _cam.position.set(INTERIOR_OFFSET.x, INTERIOR_OFFSET.y, INTERIOR_OFFSET.z);
      _cam.quaternion.set(0, 0, 0, 1);
      _localRig.headMesh.visible = true;
      if (root.__onionCamOverride !== undefined) root.__onionCamOverride = false;
    } else if (mode === 'third' || mode === 'orbit') {
      // Detach camera to scene for external view
      if (_cam.parent !== _scene) {
        _scene.attach(_cam);
      }
      _localRig.headMesh.visible = true;
      root.__onionCamOverride = true;
    }

    return _mode;
  }

  function getMode() { return _mode; }

  // ═══════════════════════════════════════════════════════════════════════════
  //  TICK — position playerRoot from the camera's world transform
  // ═══════════════════════════════════════════════════════════════════════════
  // In first person: playerRoot follows where the camera looks (via headJoint).
  // The camera drives the rig because user input moves the camera (orbit controls,
  // WASD, VR). The rig is DERIVED from the camera in first person.
  // In third/orbit: the rig stays put; the camera orbits externally.

  var _wp = new (function(){})(); // placeholder, replaced below
  var _worldPos = null, _worldQuat = null;

  function tick(dt) {
    if (!_localRig || !_cam) return;
    // 🛳 ABOARD XELA — the ship owns the rig now. Deriving playerRoot from the camera
    // here would write world-frame values into a ship-local parent (and slerp toward a
    // quaternion that already includes the ship's own) — the fast spin. Yield.
    if (root.__aboardXela) return;
    var T = _T;
    dt = dt || 0.016;
    var k = Math.min(1, dt * 6);

    if (_mode === 'first' || _mode === 'interior') {
      // The camera is a CHILD of this rig (headCamera), so reading its world position and feeding
      // it back into playerRoot is self-referential — it drifted the rig outward without bound
      // (~95,000 units: "zoom out way past the solar system"). The follow-cam's WORLD target
      // (window.__dfTarget.pos) is the honest source: drive playerRoot from it, and take the
      // orientation from the camera's world quaternion (which the follow-cam sets via lookAt).
      var tgt = root.__dfTarget && root.__dfTarget.pos;
      if (tgt) _localRig.playerRoot.position.lerp(tgt, k);
      // Pin the eye (or interior) offset. The camera is a passenger at the eye (headCamera already
      // carries the EYE_OFFSET), so its LOCAL position must be the mode's offset. Any world-coord
      // write that leaks in here (follow-cam lerp during a transient, a boarding detach/attach) is
      // corrected every frame — otherwise the rig carries a stray ~220-unit local offset and the
      // view sits ~128 units off.
      if (_mode === 'interior') {
        _cam.position.set(INTERIOR_OFFSET.x, INTERIOR_OFFSET.y, INTERIOR_OFFSET.z);
      } else {
        _cam.position.set(0, 0, 0);
      }
      if (!_worldQuat) _worldQuat = new T.Quaternion();
      _cam.getWorldQuaternion(_worldQuat);
      _localRig.playerRoot.quaternion.slerp(_worldQuat, k);
    } else if (_mode === 'third') {
      // In third person, the avatar stays near where the camera looks
      if (!_worldPos) { _worldPos = new T.Vector3(); _worldQuat = new T.Quaternion(); }
      _cam.getWorldPosition(_worldPos);
      _cam.getWorldQuaternion(_worldQuat);
      _localRig.playerRoot.position.lerp(_worldPos, k * 0.4);
      _localRig.playerRoot.quaternion.slerp(_worldQuat, k * 0.35);
    }
    // orbit mode: rig stays still, camera orbits — no update needed
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  MIRROR — second render pass of headMesh from a virtual mirror camera
  // ═══════════════════════════════════════════════════════════════════════════
  // The mirror shows what OTHERS see: headMesh rendered from an external camera.
  // The self-camera never renders itself. This is the "Shadow and Surface" split.

  function enableMirror(renderer, mirrorScene) {
    if (!_localRig) return false;
    var T = _T;
    if (!_mirrorCam) {
      _mirrorCam = new T.PerspectiveCamera(_cam ? _cam.fov : 50, 1, 0.01, 50000);
    }
    _mirrorTarget = mirrorScene || _scene;
    return true;
  }

  function renderMirror(renderer, mirrorPos, lookAt) {
    if (!_mirrorCam || !_localRig || !renderer) return;
    var T = _T;
    // Position the mirror camera at the mirror surface, looking at the player
    _mirrorCam.position.copy(mirrorPos || _localRig.playerRoot.position);
    _mirrorCam.lookAt(lookAt || _localRig.headMesh.getWorldPosition(new T.Vector3()));
    _mirrorCam.aspect = (_cam ? _cam.aspect : 1);
    _mirrorCam.updateProjectionMatrix();
    // Ensure headMesh is visible for the mirror pass
    var wasVisible = _localRig.headMesh.visible;
    _localRig.headMesh.visible = true;
    renderer.render(_mirrorTarget, _mirrorCam);
    _localRig.headMesh.visible = wasVisible;
  }

  // ── GAZE RETICLE (helmet F — self-presence) ────────────────────────────────
  // A faint dot pinned to the viewport centre: the "where am I looking" read on the
  // visor. Pure DOM overlay, no camera work, always on — you see yourself gazing.
  function mountReticle() {
    if (typeof document === 'undefined' || document.getElementById('df1-reticle')) return;
    var r = document.createElement('div');
    r.id = 'df1-reticle';
    r.innerHTML = '<span style="display:block;width:4px;height:4px;border-radius:50%;background:#58e6ff;box-shadow:0 0 8px #58e6ff"></span>';
    r.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;pointer-events:none;opacity:.5;';
    document.body.appendChild(r);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PEER RIG — same hierarchy for remote players
  // ═══════════════════════════════════════════════════════════════════════════
  // Used by dreamfield1-crew.js instead of makePeerMesh(). Same grammar.

  function makePeerRig(id, name, profile) {
    if (!_T || !_scene) return null;
    var T = _T;
    profile = profile || {};

    // playerRoot — synced identity transform
    var playerRoot = new T.Object3D();
    playerRoot.name = 'HeadRig.peer.' + (id || 'unknown');

    // bodyRig — visible avatar
    var bodyRig = new T.Group();
    bodyRig.name = 'HeadRig.peerBody';
    playerRoot.add(bodyRig);

    // headJoint
    var headJoint = new T.Object3D();
    headJoint.name = 'HeadRig.peerHead';
    headJoint.position.set(0, 0.12, 0);
    bodyRig.add(headJoint);

    // headMesh — the peer's visible head/body
    var headMesh = makePeerHeadMesh(T, id, name);
    headJoint.add(headMesh);

    // augSlots — peer augmentations (if profile has them)
    var augSlots = new T.Group();
    augSlots.name = 'HeadRig.peerAugs';
    headJoint.add(augSlots);

    // harnessNode — data-only
    var harnessNode = new T.Group();
    harnessNode.visible = false;
    playerRoot.add(harnessNode);

    var col = peerColor(id);

    _scene.add(playerRoot);

    return {
      playerRoot: playerRoot,
      bodyRig: bodyRig,
      headJoint: headJoint,
      headMesh: headMesh,
      augSlots: augSlots,
      harnessNode: harnessNode,
      isLocal: false,
      id: id,
      name: name || 'voyager',
      tp: new T.Vector3(),
      tRotY: 0,
      tPitch: 0,
      _pb: [],
      _pbx: NaN,
      col: col
    };
  }

  function makePeerHeadMesh(T, id, name) {
    var g = new T.Group();
    var col = peerColor(id);

    // Body — cylinder
    var body = new T.Mesh(
      new T.CylinderGeometry(.18, .26, .7, 10),
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .85 })
    );
    body.position.y = -.1;
    g.add(body);

    // Head — sphere
    var head = new T.Mesh(
      new T.SphereGeometry(.17, 16, 16),
      new T.MeshBasicMaterial({ color: col })
    );
    g.add(head);

    // Halo
    var halo = new T.Mesh(
      new T.SphereGeometry(.55, 12, 12),
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .14 })
    );
    g.add(halo);

    // Eyes
    var eL = new T.Mesh(
      new T.SphereGeometry(.035, 8, 8),
      new T.MeshBasicMaterial({ color: 0x081018 })
    );
    eL.position.set(-.06, .03, .15);
    head.add(eL);
    var eR = eL.clone(); eR.position.x = .06;
    head.add(eR);

    // Speaker ring (for chat pulse)
    var spk = new T.Mesh(
      new T.TorusGeometry(0.16, 0.03, 8, 20),
      new T.MeshBasicMaterial({ color: 0x9effa0, transparent: true, opacity: 0, blending: T.AdditiveBlending })
    );
    spk.rotation.x = Math.PI / 2;
    head.add(spk);
    g._spk = spk;

    // Label sprite
    var lcv = document.createElement('canvas');
    lcv.width = 256; lcv.height = 64;
    var lc = lcv.getContext('2d');
    lc.fillStyle = 'rgba(8,14,26,.72)'; lc.fillRect(0, 0, 256, 64);
    lc.fillStyle = '#cfe9ff'; lc.font = 'bold 26px system-ui';
    lc.textAlign = 'center'; lc.textBaseline = 'middle';
    lc.fillText(String(name || 'dreamer').slice(0, 18), 128, 32);
    var label = new T.Sprite(new T.SpriteMaterial({
      map: new T.CanvasTexture(lcv), transparent: true, depthTest: false
    }));
    label.scale.set(1.1, .28, 1);
    label.position.set(0, .5, 0);
    g.add(label);

    g.userData = { body: body, head: head, halo: halo, spk: spk, label: label };
    return g;
  }

  function peerColor(id) {
    var h = 0; id = String(id || 'x');
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
    return new _T.Color('hsl(' + h + ',70%,62%)');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SPAWN — position playerRoot at a gate address
  // ═══════════════════════════════════════════════════════════════════════════
  // The spawn address resolves to playerRoot's world position.
  // The camera follows because it's a child of headCamera → headJoint → bodyRig → playerRoot.

  function spawnAt(position, quaternion) {
    if (!_localRig) return false;
    var T = _T;
    if (position) _localRig.playerRoot.position.copy(position);
    if (quaternion) _localRig.playerRoot.quaternion.copy(quaternion);
    return true;
  }

  // Get the local player's world position (for crew heartbeat, gate anchor, etc.)
  function getWorldPosition() {
    if (!_localRig || !_cam) return null;
    var T = _T;
    var v = new T.Vector3();
    _cam.getWorldPosition(v);
    return v;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  MOUNT
  // ═══════════════════════════════════════════════════════════════════════════

  function mount(opts) {
    opts = opts || {};
    _T = opts.THREE;
    _scene = opts.scene;
    _cam = opts.camera;
    if (!_T || !_scene || !_cam) { console.warn('[HeadRig] THREE, scene, camera required'); return null; }

    _profile = opts.profile || null;

    var rig = buildLocalRig(opts);
    if (opts.mountCamera !== false) mountCamera(_cam);

    if (opts.mode) setMode(opts.mode);
    else setMode('first');

    // interior toggle: 'i' flips eyes ⇄ cockpit awareness point
    function toggleInterior() {
      setMode(_mode === 'interior' ? 'first' : 'interior');
      return _mode;
    }
    // self-presence (helmet F): 's' flips to the external self-view (you see your own helmet)
    function toggleSelf() {
      setMode(_mode === 'third' ? 'first' : 'third');
      return _mode;
    }
    mountReticle();
    function onKey(e) {
      if (e && (e.key === 'i' || e.key === 'I')) {
        if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;  // typing, not piloting
        toggleInterior();
      }
      if (e && (e.key === 's' || e.key === 'S')) {
        if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
        toggleSelf();
      }
    }
    document.addEventListener('keydown', onKey);

    return {
      rig: rig,
      setMode: setMode,
      getMode: getMode,
      toggleInterior: toggleInterior,
      toggleSelf: toggleSelf,
      tick: tick,
      spawnAt: spawnAt,
      getWorldPosition: getWorldPosition,
      enableMirror: function (renderer, s) { return enableMirror(renderer, s); },
      renderMirror: renderMirror,
      getRig: function () { return _localRig; },
      getCameraLayers: function () { return CAMERA_LAYERS; },
      dispose: function () {
        if (_localRig) {
          unmountCamera(_cam, root.__dfDolly || _scene);
          if (_localRig.playerRoot.parent) _localRig.playerRoot.parent.remove(_localRig.playerRoot);
          _localRig = null;
        }
      }
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════════════════════════════════════

  root.Dreamfield1HeadRig = {
    mount: mount,
    makePeerRig: makePeerRig,
    CAMERA_LAYERS: CAMERA_LAYERS
  };

})(typeof window !== 'undefined' ? window : globalThis);