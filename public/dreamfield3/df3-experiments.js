/* df3-experiments.js — Plan 20: UX/UI experiments for dreamfield3
 *
 *   • Voice HUD — "show me flights" → /api/brain → parse actions → execute
 *   • Camera projection — textured quads at geo coords (stub for CCTV mesh)
 *   • Annotation layer — click-to-place labels with world-stable positions
 *
 *   DF3Experiments.init(scene, camera)   — boot voice + camera + annotations
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var scene, cam;
  var annotations = [];
  var cameraQuads = [];

  // ── Voice HUD ──
  var voiceActive = false;
  var voiceEl;

  function initVoiceHUD() {
    voiceEl = document.getElementById('voice-hud');
    // V key toggles voice prompt mode
    root.addEventListener('keydown', function(e) {
      var tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      if (e.key === 'v' && !e.repeat) {
        voiceActive = !voiceActive;
        if (voiceActive) {
          voiceEl.classList.add('listening');
          voiceEl.textContent = '🎙 listening… say "show me flights" or "track ISS"';
          startListening();
        } else {
          voiceEl.classList.remove('listening');
          voiceEl.textContent = '';
        }
      }
    });
  }

  // Stub for Web Speech API → text → /api/brain
  function startListening() {
    // In a full implementation, use Web Speech API or media capture
    // For now, simulate with keyboard-prompted brain queries
    console.log('[df3-experiments] voice HUD active — type in council chat bar');
  }

  // Exposed for council-bar-to-brain pipeline
  function executeVoiceCommand(text) {
    if (!voiceActive) return;
    voiceEl.classList.remove('listening');
    voiceEl.textContent = '🧠 routing: ' + text.slice(0, 40) + '…';
    voiceActive = false;

    // Route to /api/brain
    fetch('/api/brain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ persona: 'guardian', text: text, maxTokens: 150 })
    }).then(function(r) { return r.json(); })
    .then(function(data) {
      var reply = (data && (data.reply || data.text)) || '';
      voiceEl.textContent = reply.slice(0, 120);
      setTimeout(function() { voiceEl.textContent = ''; voiceEl.classList.remove('listening'); }, 4000);
      // Parse and execute voice-driven actions
      if (reply.toLowerCase().indexOf('flights') >= 0 || reply.toLowerCase().indexOf('aircraft') >= 0) {
        if (root.DF3Streams) {
          var markers = root.DF3Streams.getMarkers();
          if (markers.aircraft.length) {
            root.document.getElementById('stats').innerHTML = '<b>🛩️ ' + markers.aircraft.length + ' aircraft visible — click one for cockpit</b>';
          }
        }
      }
    }).catch(function() {
      voiceEl.textContent = '⚠️ brain unreachable';
      setTimeout(function() { voiceEl.textContent = ''; }, 2000);
    });
  }

  // ── Annotation layer ──
  function initAnnotations() {
    root.addEventListener('dblclick', function(e) {
      // Place annotation at click point on globe surface
      var raycaster = new T.Raycaster();
      var mouse = new T.Vector2();
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / innerHeight) * 2 + 1;
      raycaster.setFromCamera(mouse, cam);

      // Find the earth globe (first child of scene that is a large sphere)
      var earth = scene.children.find(function(c) {
        return c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry' && c.geometry.parameters && c.geometry.parameters.radius > 5000;
      });
      if (!earth) return;
      var intersects = raycaster.intersectObject(earth);
      if (!intersects.length) return;

      var pt = intersects[0].point;
      var label = prompt('Annotation label (or cancel):');
      if (!label) return;

      var sprite = new T.Sprite(new T.SpriteMaterial({
        map: makeLabelTexture(label),
        transparent: true,
        depthTest: false,
        depthWrite: false
      }));
      sprite.position.copy(pt);
      sprite.scale.set(2, 1, 1);
      scene.add(sprite);
      annotations.push({ label: label, pos: pt.clone(), sprite: sprite });
      document.getElementById('stats').innerHTML = '<b>📍 "' + label + '" placed — ' + annotations.length + ' annotations</b>';
    });
  }

  function makeLabelTexture(text) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,20,0.85)';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(88,230,255,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, c.width - 2, c.height - 2);
    ctx.fillStyle = '#58e6ff';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2);
    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // ── Camera projection (stub) ──
  var cameraGroup = new T.Group();

  function addCameraQuad(lat, lon, label, feedUrl) {
    var phi = (90 - lat) * Math.PI / 180;
    var theta = (lon + 90) * Math.PI / 180;
    var r = 6371;
    var x = r * Math.sin(phi) * Math.cos(theta);
    var y = r * Math.cos(phi);
    var z = r * Math.sin(phi) * Math.sin(theta);
    var geo = new T.PlaneGeometry(0.4, 0.3);
    var mat = new T.MeshBasicMaterial({ color: 0xff44ff, wireframe: true, transparent: true, opacity: 0.6 });
    var quad = new T.Mesh(geo, mat);
    quad.position.set(x, y, z);
    quad.lookAt(new T.Vector3(0, r * 1.02, 0));
    quad.userData = { label: label, feedUrl: feedUrl, lat: lat, lon: lon };
    cameraGroup.add(quad);
    cameraQuads.push(quad);
  }

  // ── Public API ──
  var API = root.DF3Experiments = {
    init: function(_scene, _cam) {
      scene = _scene; cam = _cam;
      initVoiceHUD();
      initAnnotations();
      scene.add(cameraGroup);
      // Expose voice command for council chat bar integration
      root.DF3Experiments.executeVoiceCommand = executeVoiceCommand;
      console.log('[df3-experiments] voice HUD + annotations + camera stubs ready');
    },

    // Place a camera quad at a known location
    addCamera: addCameraQuad,

    // Get all annotations
    getAnnotations: function() { return annotations; }
  };

})(window);
