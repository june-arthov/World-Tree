/* dreamfield1-xela-copilot.js — secondary anchor + AI exploration companion.
 *
 * A "copilot perch" parented to XELA: a second viewpoint that inherits her orbit
 * around Earth, steerable independently — by the player (via the panel) or by the
 * AI (an autonomous explore loop). This is the "secondary anchor to the ship while
 * she orbits" — a second pair of eyes that rides the hull so the AI and the player
 * can explore together, in relation to the Earth.
 *
 * Also hosts an "aboard strip": walk the deck, open the forge inside XELA, disembark
 * — the three things a passenger wants once she's stable.
 *
 * Exposes window.__xelaCopilot.
 *   copilot.aiExplore(on)  copilot.showView()/hideView()  copilot.cycleTarget()
 *   copilot.orbit(radius, height)  copilot.setSpeed(degPerSec)
 *   copilot.lookAtWorld(x,y,z)     copilot.forge()  copilot.walk()  copilot.disembark()
 *
 * Pure maths node-tested: `node public/dreamfield1/dreamfield1-xela-copilot.js`
 */
(function (root) {
  'use strict';

  // ── pure: a point on a circular orbit around a centre (in the XZ plane, at height) ──
  function orbitPoint(center, radius, height, angleDeg) {
    center = center || { x: 0, y: 0, z: 0 };
    var a = (angleDeg || 0) * Math.PI / 180;
    return {
      x: center.x + Math.cos(a) * (radius || 0),
      y: center.y + (height || 0),
      z: center.z + Math.sin(a) * (radius || 0)
    };
  }

  var API = { orbitPoint: orbitPoint };

  // ═══════════════════════════════════════════════════════════════════════════
  //  BROWSER
  // ═══════════════════════════════════════════════════════════════════════════
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var T = root.THREE;
    var _scene = null, _xelaShip = null, _renderer = null;
    var _perch = null, _copilotCam = null;
    var _panel = null;
    var _viewOn = false, _viewOverlay = null, _viewCanvas = null, _viewRt = null, _viewRaf = 0;
    var _aiOn = false, _aiTimer = null, _aiAngle = 0, _aiTarget = 0; // 0 earth, 1 moon, 2 zero-pull
    var _orbitRadius = 40, _orbitHeight = 12, _orbitSpeed = 14; // deg/sec

    function toast(m) {
      try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m) + '</b>'; } catch (e) {}
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

    function buildPerch() {
      if (_perch || !_xelaShip || !T) return;
      _perch = new T.Group();
      _perch.name = 'xela-copilot-perch';
      _xelaShip.add(_perch);
      _perch.position.set(_orbitRadius, _orbitHeight, 0);
      _copilotCam = new T.PerspectiveCamera(60, 16 / 9, 0.1, 100000);
      _copilotCam.name = 'xela-copilot-cam';
      _perch.add(_copilotCam);
    }

    function worldPosOf(obj) {
      var v = new T.Vector3();
      if (obj && obj.getWorldPosition) obj.getWorldPosition(v);
      return v;
    }

    function currentLookTarget() {
      if (_aiTarget === 1 && root.__orreryRefs && root.__orreryRefs.moonMesh) return worldPosOf(root.__orreryRefs.moonMesh);
      if (_aiTarget === 2 && root.__spatialCompass && root.__spatialCompass.zeroPull) {
        var z = root.__spatialCompass.zeroPull();
        if (z) return new T.Vector3(z.x, z.y, z.z);
      }
      if (root.__earthRoot) return worldPosOf(root.__earthRoot);
      return new T.Vector3(0, 0, 0);
    }

    function aiTick() {
      if (!_perch || !_copilotCam) return;
      _aiAngle = (_aiAngle + _orbitSpeed * 0.5) % 360;
      var p = orbitPoint({ x: 0, y: 0, z: 0 }, _orbitRadius, _orbitHeight, _aiAngle);
      _perch.position.set(p.x, p.y, p.z);
      _copilotCam.lookAt(currentLookTarget());
    }

    function aiExplore(on) {
      _aiOn = !!on;
      buildPerch();
      if (_aiOn) {
        if (!_aiTimer) _aiTimer = setInterval(aiTick, 500);
        toast('🛰 copilot exploring — orbiting XELA');
      } else {
        if (_aiTimer) { clearInterval(_aiTimer); _aiTimer = null; }
        toast('🛰 copilot at rest');
      }
      refreshPanel();
    }

    function cycleTarget() {
      _aiTarget = (_aiTarget + 1) % 3;
      toast('🛰 copilot watching: ' + ['Earth', 'Moon', 'zero-pull'][_aiTarget]);
      refreshPanel();
    }

    function setOrbit(radius, height) {
      _orbitRadius = radius || _orbitRadius;
      _orbitHeight = (height === undefined ? _orbitHeight : height);
      buildPerch();
      refreshPanel();
    }
    function setSpeed(v) { _orbitSpeed = v; }

    function lookAtWorld(x, y, z) {
      buildPerch();
      if (_copilotCam) _copilotCam.lookAt(new T.Vector3(x, y, z));
    }

    // ── picture-in-picture copilot view ──
    function showView() {
      if (_viewOn || !_renderer || !T) return;
      buildPerch();
      if (!_copilotCam) return;
      _viewOn = true;

      _viewOverlay = document.createElement('div');
      _viewOverlay.id = 'xela-copilot-view';
      _viewOverlay.style.cssText =
        'position:fixed;right:10px;bottom:70px;z-index:9400;background:rgba(6,10,18,.9);' +
        'border:1px solid #58e6ff33;border-radius:10px;padding:4px;cursor:pointer;';
      _viewOverlay.title = 'copilot view — tap to close';
      _viewCanvas = document.createElement('canvas');
      _viewCanvas.width = 320; _viewCanvas.height = 180;
      _viewCanvas.style.cssText = 'max-width:46vw;border-radius:6px;display:block';
      _viewOverlay.appendChild(_viewCanvas);
      document.body.appendChild(_viewOverlay);
      _viewOverlay.addEventListener('click', hideView);

      _viewRt = new T.WebGLRenderTarget(320, 180);
      var ctx = _viewCanvas.getContext('2d');
      var img = ctx.createImageData(320, 180);
      var last = 0;
      function renderLoop() {
        if (!_viewOn) return;
        _viewRaf = requestAnimationFrame(renderLoop);
        if (Date.now() - last < 80) return; // ~12fps
        last = Date.now();
        var prev = _renderer.getRenderTarget();
        try {
          _xelaShip.updateMatrixWorld();
          _renderer.setRenderTarget(_viewRt);
          _renderer.render(_scene, _copilotCam);
          var buf = new Uint8Array(320 * 180 * 4);
          _renderer.readRenderTargetPixels(_viewRt, 0, 0, 320, 180, buf);
          for (var y = 0; y < 180; y++) {
            for (var x = 0; x < 320; x++) {
              var s = ((179 - y) * 320 + x) * 4, d = (y * 320 + x) * 4;
              img.data[d] = buf[s]; img.data[d + 1] = buf[s + 1]; img.data[d + 2] = buf[s + 2]; img.data[d + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        } catch (e) { /* ignore */ } finally { _renderer.setRenderTarget(prev); }
      }
      renderLoop();
      refreshPanel();
    }

    function hideView() {
      _viewOn = false;
      if (_viewRaf) cancelAnimationFrame(_viewRaf);
      _viewRaf = 0;
      if (_viewRt) { try { _viewRt.dispose(); } catch (e) {} _viewRt = null; }
      if (_viewOverlay) { try { _viewOverlay.remove(); } catch (e) {} _viewOverlay = null; _viewCanvas = null; }
      refreshPanel();
    }

    // ── aboard strip: forge + walk + disembark ──
    var _forgeFrame = null;
    function forge() {
      if (_forgeFrame) { _forgeFrame.remove(); _forgeFrame = null; return; }
      var w = document.createElement('div'); _forgeFrame = w;
      w.style.cssText = 'position:fixed;inset:4vh 4vw;z-index:9401;background:rgba(5,7,14,.97);border:1px solid #58e6ff55;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.7)';
      w.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(10,16,32,.9);border-bottom:1px solid #58e6ff33;font:10px ui-monospace,monospace;color:#66e0ff;letter-spacing:.14em">⚒ THE FORGE — inside XELA<span style="flex:1"></span><span id="cop-forge-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div><iframe src="/forge/?embed=1" style="width:100%;height:calc(100% - 30px);border:none"></iframe>';
      w.querySelector('#cop-forge-x').onclick = function () { w.remove(); _forgeFrame = null; };
      document.body.appendChild(w);
    }
    function walk() {
      if (root.__xelaCtl && root.__xelaCtl.board) root.__xelaCtl.board();
      else if (root.Dreamfield1Xela && root.Dreamfield1Xela.board) root.Dreamfield1Xela.board();
      toast('🚶 walk the deck — WASD to move, E to disembark');
    }
    function disembark() {
      if (root.__xelaCtl && root.__xelaCtl.disembark) root.__xelaCtl.disembark();
      else if (root.Dreamfield1Xela && root.Dreamfield1Xela.disembark) root.Dreamfield1Xela.disembark();
    }

    // ── the copilot panel (build mode) ──
    function buildPanel() {
      if (_panel) return;
      _panel = document.createElement('div');
      _panel.id = 'df1-xela-copilot';
      _panel.className = 'hudl-panel';
      _panel.setAttribute('data-tier', 'play');
      _panel.style.cssText =
        'position:fixed;right:10px;bottom:230px;z-index:46;width:min(220px,86vw);max-height:56vh;overflow:auto;' +
        'background:rgba(6,10,18,.92);border:1px solid #58e6ff33;border-radius:12px;padding:10px;' +
        'color:#bfe9f5;font:10px system-ui;backdrop-filter:blur(10px)';
      document.body.appendChild(_panel);
      refreshPanel();
    }

    function btn(label, fn, color) {
      return '<button onclick="window.__xelaCopilot.' + fn + '" style="width:100%;padding:5px;margin-top:3px;border:1px solid ' + (color || '#24405c') + ';border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer;text-align:left">' + label + '</button>';
    }

    function refreshPanel() {
      if (!_panel) return;
      var h = '<div style="font-size:9px;color:#58e6ff;letter-spacing:.2em;text-transform:uppercase;font-weight:700;margin-bottom:6px">🛰 Co-Pilot</div>';

      h += '<div style="font-size:8px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:6px 0 2px">Secondary Anchor</div>';
      h += btn((_aiOn ? '⏸ pause explore' : '▶ AI explore'), 'aiExplore(' + (!_aiOn) + ')', _aiOn ? '#f5a050' : '#3ddc5c');
      h += btn('👁 view: ' + (_aiTarget === 0 ? 'Earth' : _aiTarget === 1 ? 'Moon' : 'zero-pull'), 'cycleTarget()', '#b388ff');
      h += '<div style="display:flex;gap:4px;margin-top:6px">';
      h += '<button onclick="window.__xelaCopilot.' + (_viewOn ? 'hideView' : 'showView') + '()" style="flex:1;padding:5px;border:1px solid #58e6ff33;border-radius:6px;background:rgba(88,230,255,.1);color:#58e6ff;font:600 9px system-ui;cursor:pointer">' + (_viewOn ? '✕ close view' : '📺 view') + '</button>';
      h += '<button onclick="window.__xelaCopilot.setOrbit(40,12)" style="flex:1;padding:5px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">◎ reset orbit</button>';
      h += '</div>';
      h += '<div style="margin-top:6px"><div style="font-size:8px;color:#5a8a9a;margin-bottom:2px">orbit radius <span style="color:#bfe9f5">' + _orbitRadius + 'u</span></div>';
      h += '<input type="range" min="15" max="120" step="1" value="' + _orbitRadius + '" style="width:100%;accent-color:#00d4ff" onchange="window.__xelaCopilot.setOrbit(+this.value)"></div>';

      h += '<div style="font-size:8px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:8px 0 2px">Aboard</div>';
      h += btn('🚶 walk the deck', 'walk()', '#9effa0');
      h += btn('⚒ forge (inside XELA)', 'forge()', '#f5a050');
      h += btn('🚪 disembark', 'disembark()', '#e5484d');

      _panel.innerHTML = h;
    }

    function mount(opts) {
      opts = opts || {};
      _scene = opts.scene || root.__earthRoot || root.__dfScene;
      _xelaShip = opts.xelaShip || root.__xelaShip || root.__xelaShell;
      _renderer = opts.renderer || root.__ren || null;

      var waitShip = setInterval(function () {
        if (!_xelaShip) _xelaShip = root.__xelaShip || root.__xelaShell;
        if (_xelaShip) { buildPerch(); clearInterval(waitShip); }
      }, 800);
      setTimeout(function () { clearInterval(waitShip); }, 30000);

      buildPanel();

      return {
        aiExplore: aiExplore,
        showView: showView,
        hideView: hideView,
        cycleTarget: cycleTarget,
        setOrbit: setOrbit,
        setSpeed: setSpeed,
        lookAtWorld: lookAtWorld,
        forge: forge,
        walk: walk,
        disembark: disembark,
        isViewing: function () { return _viewOn; },
        getPerch: function () { return _perch; },
        dispose: function () {
          if (_aiTimer) clearInterval(_aiTimer);
          hideView();
          if (_forgeFrame) { try { _forgeFrame.remove(); } catch (e) {} _forgeFrame = null; }
          if (_panel) { try { _panel.remove(); } catch (e) {} _panel = null; }
          if (_perch && _xelaShip) { try { _xelaShip.remove(_perch); } catch (e) {} _perch = null; _copilotCam = null; }
        }
      };
    }

    root.Dreamfield1XelaCopilot = { mount: mount, orbitPoint: orbitPoint };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  NODE SELF-TEST
  // ═══════════════════════════════════════════════════════════════════════════
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      var p0 = orbitPoint({ x: 0, y: 0, z: 0 }, 10, 5, 0);
      assert.ok(Math.abs(p0.x - 10) < 1e-9 && Math.abs(p0.z) < 1e-9 && p0.y === 5, '0° sits at +X, at height');
      var p90 = orbitPoint({ x: 0, y: 0, z: 0 }, 10, 5, 90);
      assert.ok(Math.abs(p90.x) < 1e-9 && Math.abs(p90.z - 10) < 1e-9, '90° sits at +Z');
      var p360 = orbitPoint({ x: 0, y: 0, z: 0 }, 10, 5, 360);
      assert.ok(Math.abs(p360.x - p0.x) < 1e-9 && Math.abs(p360.z - p0.z) < 1e-9, '360° wraps to 0°');
      var pc = orbitPoint({ x: 5, y: 0, z: 5 }, 0, 0, 0);
      assert.ok(pc.x === 5 && pc.z === 5, 'zero radius = the centre');

      console.log('🟢 dreamfield1-xela-copilot PASS — 4/4');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
