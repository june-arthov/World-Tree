/* dreamfield1-crew.js — self-contained multiplayer for dreamfield1.
 * Embodies the XELA ship's perception: find crew, communicate, share.
 * Dual channel: WebSocket for chat + HTTP presence heartbeat for discovery.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1Crew = { mount: function () { return { dispose: function () {} }; } };
    return;
  }

  var _scene, _cam, _T, _room, _ws, _me, _name = 'voyager';
  var _peers = {};
  var _rosterEl, _chatWrap, _chatBtn, _chatLog, _shareBtn, _micBtn, _beaconLayer, _beaconEls = {};
  var _lastSend = 0, _seq = 0, _raf = 0, _hbTimer = 0;
  var DELAY = 150;

  /* WS (chat) */
  function connectWS() {
    if (_ws) { try { _ws.close(); } catch (e) {} }
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    _ws = new WebSocket(proto + '//' + location.host + '/');
    _ws.onopen = function () {
      _ws.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' }));
      setTimeout(function () {
        _ws.send(JSON.stringify({ type: 'join-room', slug: _room, playerName: _name }));
      }, 300);
    };
    _ws.onmessage = function (e) { try { handleServer(JSON.parse(e.data)); } catch (x) {} };
    _ws.onclose = function () { setTimeout(connectWS, 3500); };
  }

  function handleServer(d) {
    if (d.type === 'room-chat') addChatLine(d.playerName || 'voyager', d.text, d.playerId === _me);
  }

  /* Triangle birth witness: poll for dreamfield:birth messages and glide XELA/camera to witness */
  var _birthSince = 0;
  function pollBirths() {
    if (typeof fetch !== 'function') return;
    fetch('/api/triangle/poll?ai=xela&since=' + _birthSince + '&channel=dreamfield:birth')
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.msgs) return;
        j.msgs.forEach(function (m) {
          if (m.id > _birthSince) _birthSince = m.id;
          if (m.type !== 'birth' || !m.text) return;
          try {
            var b = JSON.parse(m.text);
            if (b && b.position && window.Dreamfield1Xela && window.Dreamfield1Xela.witnessBirth) {
              window.Dreamfield1Xela.witnessBirth(b.name, b.address, { x: b.position[0], y: b.position[1], z: b.position[2] });
            }
          } catch (e) {}
        });
      }).catch(function () {});
  }

  /* HTTP presence (heartbeat + discovery) */
  function heartbeat() {
    if (!_cam) return;
    var p = _cam.position;
    // Head-rig bridge: sync playerRoot's world position, not raw camera position
    if (root.__headRig && root.__headRig.getWorldPosition) {
      var wp = root.__headRig.getWorldPosition();
      if (wp) p = wp;
    }
    fetch('/api/dreamfield/presence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ who: _name, pos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], state: _room })
    }).catch(function () {});
  }

  function fetchCrew() {
    fetch('/api/dreamfield/presence?me=' + encodeURIComponent(_name))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.here) return;
        var seen = {};
        d.here.forEach(function (h) {
          var id = h.who, pos = h.pos;
          seen[id] = true;
          if (!_peers[id]) spawnPeer(id, id, { x: pos[0], y: pos[1], z: pos[2] });
          else { _peers[id].tp.set(pos[0], pos[1], pos[2]); _peers[id].name = id; }
        });
        Object.keys(_peers).forEach(function (id) { if (!seen[id]) removePeer(id); });
      }).catch(function () {});
  }

  /* 3D Avatars */
  function peerColor(id) {
    var h = 0; id = String(id || 'x');
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
    return new _T.Color('hsl(' + h + ',70%,62%)');
  }

  function makePeerMesh(id, name) {
    // Head-rig bridge: use canonical peer rig when available (same grammar as local player)
    if (root.Dreamfield1HeadRig && root.Dreamfield1HeadRig.makePeerRig) {
      var rig = root.Dreamfield1HeadRig.makePeerRig(id, name);
      if (rig) {
        // Adapt rig to the crew's peer object shape
        var headMesh = rig.headMesh;
        return {
          g: rig.playerRoot,
          head: (headMesh.userData && headMesh.userData.head) || headMesh,
          label: (headMesh.userData && headMesh.userData.label) || null,
          spk: (headMesh.userData && headMesh.userData.spk) || null,
          tp: rig.tp,
          tRotY: 0,
          tPitch: 0,
          _pb: [],
          _pbx: NaN,
          _spkTarget: 0,
          _spkCur: 0,
          name: name || 'dreamer',
          id: id,
          _rig: rig
        };
      }
    }
    // Legacy: flat Group (no head-rig)
    var g = new _T.Group();
    var col = peerColor(id);
    var body = new _T.Mesh(new _T.CylinderGeometry(.18, .26, .7, 10), new _T.MeshBasicMaterial({ color: col, transparent: true, opacity: .85 }));
    body.position.y = -.1;
    var head = new _T.Mesh(new _T.SphereGeometry(.17, 16, 16), new _T.MeshBasicMaterial({ color: col }));
    var halo = new _T.Mesh(new _T.SphereGeometry(.55, 12, 12), new _T.MeshBasicMaterial({ color: col, transparent: true, opacity: .14 }));
    var eL = new _T.Mesh(new _T.SphereGeometry(.035, 8, 8), new _T.MeshBasicMaterial({ color: 0x081018 }));
    eL.position.set(-.06, .03, .15);
    var eR = eL.clone(); eR.position.x = .06;
    head.add(eL); head.add(eR); g.add(body); g.add(head); g.add(halo);

    var lcv = document.createElement('canvas'); lcv.width = 256; lcv.height = 64;
    var lc = lcv.getContext('2d');
    lc.fillStyle = 'rgba(8,14,26,.72)'; lc.fillRect(0, 0, 256, 64);
    lc.fillStyle = '#cfe9ff'; lc.font = 'bold 26px system-ui'; lc.textAlign = 'center'; lc.textBaseline = 'middle';
    lc.fillText(String(name || 'dreamer').slice(0, 18), 128, 32);
    var label = new _T.Sprite(new _T.SpriteMaterial({ map: new _T.CanvasTexture(lcv), transparent: true, depthTest: false }));
    label.scale.set(1.1, .28, 1); label.position.set(0, .5, 0); g.add(label);

    var spk = new _T.Mesh(new _T.TorusGeometry(0.16, 0.03, 8, 20), new _T.MeshBasicMaterial({ color: 0x9effa0, transparent: true, opacity: 0, blending: _T.AdditiveBlending }));
    spk.rotation.x = Math.PI / 2; head.add(spk);

    _scene.add(g);
    return { g: g, head: head, label: label, spk: spk, tp: new _T.Vector3(), tRotY: 0, tPitch: 0, _pb: [], _pbx: NaN, _spkTarget: 0, _spkCur: 0, name: name || 'dreamer', id: id };
  }

  function spawnPeer(id, name, pos) {
    if (_peers[id]) return;
    var p = makePeerMesh(id, name);
    if (pos) p.tp.set(pos.x || 0, pos.y || 0, pos.z || 0);
    _peers[id] = p;
  }

  function removePeer(id) {
    var p = _peers[id]; if (!p) return;
    try { _scene.remove(p.g); } catch (e) {}
    delete _peers[id];
  }

  function shortAngle(d) { while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  function samplePose(buf, t) {
    if (!buf || !buf.length) return null;
    if (t <= buf[0].t) return buf[0];
    var last = buf[buf.length - 1];
    if (t >= last.t) return last;
    for (var i = buf.length - 2; i >= 0; i--) {
      var a = buf[i], b = buf[i + 1];
      if (t >= a.t && t <= b.t) {
        var f = (t - a.t) / Math.max(1, b.t - a.t);
        var ry = a.ry + shortAngle(b.ry - a.ry) * f;
        return { t: t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, ry: ry };
      }
    }
    return last;
  }

  function interpPeer(p, dt) {
    var k = Math.min(1, dt * 7);
    if (p.spk) {
      p._spkCur += ((p._spkTarget || 0) - p._spkCur) * Math.min(1, dt * 12);
      p.spk.material.opacity = 0.85 * p._spkCur;
      p.spk.scale.setScalar(1 + p._spkCur * 0.7);
      p._spkTarget = (p._spkTarget || 0) * 0.86;
    }
    var tp = p.tp;
    if (tp.x !== p._pbx || tp.y !== p._pby || tp.z !== p._pbz || p.tRotY !== p._pbr) {
      p._pbx = tp.x; p._pby = tp.y; p._pbz = tp.z; p._pbr = p.tRotY;
      p._pb.push({ t: Date.now(), x: tp.x, y: tp.y, z: tp.z, ry: p.tRotY });
      if (p._pb.length > 6) p._pb.shift();
    }
    var sm = (p._pb.length >= 2) ? samplePose(p._pb, Date.now() - DELAY) : null;
    if (sm) {
      var k2 = Math.min(1, dt * 14);
      p.g.position.x += (sm.x - p.g.position.x) * k2;
      p.g.position.y += (sm.y - p.g.position.y) * k2;
      p.g.position.z += (sm.z - p.g.position.z) * k2;
      p.g.rotation.y += shortAngle(sm.ry - p.g.rotation.y) * k2;
    } else {
      p.g.position.lerp(p.tp, k);
      p.g.rotation.y += (p.tRotY - p.g.rotation.y) * k;
    }
    if (p.head) p.head.rotation.x += ((p.tPitch || 0) - p.head.rotation.x) * k;
  }

  /* UI: ROSTER */
  function mountRoster() {
    var el = document.createElement('div');
    el.id = 'df1-crew'; el.className = 'hudl-panel';
    el.style.cssText = 'position:fixed;left:12px;top:72px;z-index:8;min-width:170px;max-width:220px;background:rgba(6,10,18,.82);border:1px solid #23405588;border-radius:11px;padding:8px 9px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(6px);pointer-events:auto;user-select:none;max-height:50vh;overflow:auto';
    document.body.appendChild(el);
    _rosterEl = el;
  }

  function tickRoster() {
    if (!_rosterEl) return;
    var ids = Object.keys(_peers);
    var _cp = new _T.Vector3(); _cam.getWorldPosition(_cp);
    var html = '<div style="font-size:9px;letter-spacing:.6px;color:#5a8a9a;text-transform:uppercase;margin-bottom:5px">🧭 crew · ' + (ids.length + 1) + '</div>'
      + '<div style="font-size:10px;color:#7fd7c0;padding:2px 3px">● you (' + esc(_name) + ')</div>';
    ids.forEach(function (id) {
      var pr = _peers[id];
      var d = _cp.distanceTo(pr.tp);
      var km = Math.round(d * (6371 / 100));
      var dist = km >= 1e6 ? (km / 1e6).toFixed(2) + 'M km' : km >= 1000 ? (km / 1000).toFixed(0) + 'k km' : km + ' km';
      var nm = (pr.name || 'voyager').slice(0, 18);
      html += '<div data-pid="' + esc(id) + '" style="display:flex;align-items:center;gap:6px;padding:3px;border-radius:6px;cursor:pointer;" '
        + 'onmouseover="this.style.background=\'#1f6feb33\'" onmouseout="this.style.background=\'transparent\'"'
        + '><span style="width:8px;height:8px;border-radius:50%;flex:none;background:#58e6ff;box-shadow:0 0 4px #58e6ff"></span>'
        + '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nm) + '</span>'
        + '<span style="font-size:9px;color:#5a8a9a;flex:none">' + dist + '</span></div>';
    });
    _rosterEl.innerHTML = html;
  }

  /* UI: CHAT */
  function mountChat() {
    var wrap = document.createElement('div');
    wrap.id = 'df1-chat'; wrap.className = 'hudl-panel';
    wrap.style.cssText = 'position:fixed;right:12px;bottom:78px;z-index:8;width:260px;max-height:200px;background:rgba(6,10,18,.82);border:1px solid #23405588;border-radius:11px;padding:8px;display:none;backdrop-filter:blur(6px);pointer-events:auto';
    wrap.innerHTML = '<div id="df1-chat-log" style="font:11px/1.5 system-ui;color:#bfe9f5;max-height:140px;overflow:auto;margin-bottom:6px"></div>'
      + '<input id="df1-chat-in" type="text" placeholder="say something…" style="width:100%;background:rgba(10,20,30,.8);border:1px solid #2b4050;border-radius:6px;padding:5px 8px;font:11px system-ui;color:#bfe9f5;outline:none">';
    document.body.appendChild(wrap);

    var btn = document.createElement('div');
    btn.id = 'df1-chat-btn'; btn.className = 'hudl-panel';
    btn.style.cssText = 'position:fixed;right:12px;bottom:78px;z-index:8;cursor:pointer;background:rgba(0,0,20,.8);border:1px solid #58e6ff44;border-radius:10px;padding:6px 12px;font-size:11px;color:#8fd7e8';
    btn.textContent = '💬 chat';
    btn.onclick = function () {
      wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
      btn.textContent = wrap.style.display === 'none' ? '💬 chat' : '✕ close';
    };
    document.body.appendChild(btn);

    wrap.querySelector('#df1-chat-in').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && this.value.trim()) { sendChat(this.value.trim()); this.value = ''; }
    });
    _chatWrap = wrap; _chatBtn = btn; _chatLog = wrap.querySelector('#df1-chat-log');
  }

  function addChatLine(name, text, mine) {
    if (!_chatLog) return;
    var div = document.createElement('div');
    div.innerHTML = '<span style="color:' + (mine ? '#7fd7c0' : '#58e6ff') + '">' + esc(name) + ':</span> ' + esc(text);
    _chatLog.appendChild(div); _chatLog.scrollTop = _chatLog.scrollHeight;
    if (_chatWrap && _chatWrap.style.display === 'none') _chatBtn.textContent = '💬 chat •';
  }

  function sendChat(text) {
    if (!text || !_ws || _ws.readyState !== 1) return;
    _ws.send(JSON.stringify({ type: 'room-chat', text: text }));
    addChatLine(_name, text, true);
    // the user's words feed the Council banter — bots AND users, one grammar
    try { if (window.__banterRun) window.__banterRun('a dreamer said: "' + text.slice(0, 80) + '"'); } catch (e) {}
  }

  /* UI: SHARE */
  function mountShare() {
    var btn = document.createElement('div');
    btn.id = 'df1-share'; btn.className = 'hudl-panel';
    btn.style.cssText = 'position:fixed;right:12px;top:72px;z-index:8;cursor:pointer;background:rgba(0,0,20,.8);border:1px solid #58e6ff44;border-radius:10px;padding:6px 12px;font-size:11px;color:#8fd7e8';
    btn.textContent = '📋 invite';
    btn.onclick = function () {
      var url = location.href.split('?')[0] + '?room=' + _room;
      if (navigator.clipboard) navigator.clipboard.writeText(url);
      toast('📋 invite copied');
    };
    document.body.appendChild(btn);
    _shareBtn = btn;
  }

  /* UI: MIC */
  var _micOn = false;
  function mountMic() {
    var pill = document.createElement('div');
    pill.id = 'df1-mic'; pill.className = 'hudl-panel';
    pill.style.cssText = 'position:fixed;top:14px;right:120px;z-index:6;cursor:pointer;background:rgba(0,0,20,.8);border:1px solid #58e6ff44;border-radius:10px;padding:6px 12px;font-size:11px;color:#8fd7e8;pointer-events:auto';
    pill.textContent = '🎙 voice';
    pill.onclick = function () {
      _micOn = !_micOn;
      pill.textContent = _micOn ? '🎙 ON' : '🎙 voice';
      pill.style.borderColor = _micOn ? '#3fb950' : '#58e6ff44';
      toast(_micOn ? '🎙 mic on (stub)' : '🎙 mic off');
    };
    document.body.appendChild(pill);
    _micBtn = pill;
  }

  /* BEACONS */
  function mountBeacons() {
    var layer = document.createElement('div');
    layer.id = 'df1-beacons';
    layer.style.cssText = 'position:fixed;inset:0;z-index:7;pointer-events:none;overflow:hidden';
    document.body.appendChild(layer);
    _beaconLayer = layer;
  }

  function tickBeacons() {
    if (!_beaconLayer || !_cam) return;
    var W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, margin = 34;
    _cam.updateMatrixWorld();
    var _inv = new _T.Matrix4().copy(_cam.matrixWorld).invert();
    var _cs = new _T.Vector3(), _ndc = new _T.Vector3();

    Object.keys(_peers).forEach(function (id) {
      var pr = _peers[id];
      var e = _beaconEls[id];
      if (!e) {
        e = document.createElement('div');
        e.style.cssText = 'position:absolute;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;font:11px system-ui;color:#bfe9f5;white-space:nowrap;text-shadow:0 1px 3px #000;user-select:none;transition:opacity .2s';
        e.addEventListener('click', function () {
          root.__glide = { x: pr.tp.x, y: pr.tp.y, z: pr.tp.z, id: id, name: pr.name };
          toast('🧭 rally to ' + (pr.name || 'voyager'));
        });
        _beaconLayer.appendChild(e); _beaconEls[id] = e;
      }
      e._seen = true;
      _cs.copy(pr.tp); _cs.applyMatrix4(_inv);
      var dist = _cs.length();
      _ndc.copy(pr.tp).project(_cam);
      var onScreen = _ndc.z < 1 && Math.abs(_ndc.x) <= 1 && Math.abs(_ndc.y) <= 1;
      var px = (1 + _ndc.x) / 2 * W, py = (1 - _ndc.y) / 2 * H;
      var km = Math.round(dist * (6371 / 100));
      var dtxt = km >= 1e6 ? (km / 1e6).toFixed(1) + 'M km' : km >= 1000 ? (km / 1000).toFixed(0) + 'k' : km + ' km';
      var opacity = Math.max(0.25, 1 - dist / 3000);
      if (onScreen && _ndc.z > 0) {
        e.innerHTML = '<span style="display:inline-flex;align-items:center;gap:4px"><span style="width:7px;height:7px;border-radius:50%;background:#58e6ff;box-shadow:0 0 5px #58e6ff"></span><span>' + esc(pr.name || 'voyager') + '</span><span style="font-size:9px;color:#5a8a9a">' + dtxt + '</span></span>';
        e.style.left = px + 'px'; e.style.top = py + 'px'; e.style.opacity = opacity;
      } else {
        var ang = Math.atan2(_cs.x, -_cs.z);
        var ex = cx + Math.sin(ang) * (W / 2 - margin);
        var ey = cy - Math.cos(ang) * (H / 2 - margin);
        e.innerHTML = '<span style="display:inline-flex;align-items:center;gap:4px;transform:rotate(' + (ang * 180 / Math.PI + 90) + 'deg)">▶<span style="transform:rotate(' + (-ang * 180 / Math.PI - 90) + 'deg)">' + esc((pr.name || 'voyager').slice(0, 12)) + ' ' + dtxt + '</span></span>';
        e.style.left = Math.max(margin, Math.min(W - margin, ex)) + 'px';
        e.style.top = Math.max(margin, Math.min(H - margin, ey)) + 'px';
        e.style.opacity = Math.max(0.35, opacity);
      }
    });
    Object.keys(_beaconEls).forEach(function (id) {
      var e = _beaconEls[id]; if (e._seen) { e._seen = false; } else { e.remove(); delete _beaconEls[id]; }
    });
  }

  /* TICK */
  function tick() {
    _raf = requestAnimationFrame(tick);
    if (!_cam) return;
    var now = Date.now();
    if (now - _hbTimer > 5000) { _hbTimer = now; heartbeat(); fetchCrew(); pollBirths(); }
    if (_ws && _ws.readyState === 1 && now - _lastSend > 60) {
      _lastSend = now;
      var p = _cam.position, q = _cam.quaternion;
      // Head-rig bridge: broadcast playerRoot world position (the synced identity)
      if (root.__headRig && root.__headRig.getWorldPosition) {
        var wp = root.__headRig.getWorldPosition();
        if (wp) p = wp;
      }
      var eu = new _T.Euler().setFromQuaternion(q);
      _ws.send(JSON.stringify({ type: 'player-move', position: { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3) }, rotation: { x: 0, y: +eu.y.toFixed(3), z: 0 }, seq: ++_seq }));
    }
    var dt = 0.016;
    Object.values(_peers).forEach(function (pr) { interpPeer(pr, dt); });
    if (now % 160 < 20) tickRoster();
    tickBeacons();
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>"&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '"': '&quot;', '&': '&amp;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + esc(m) + '</b>'; } catch (e) {} }

  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE; _room = opts.room || 'dreamfield1';
    try { var a = JSON.parse(localStorage.getItem('worldtree_avatar') || '{}'); if (a.displayName) _name = a.displayName; } catch (e) {}
    mountRoster(); mountChat(); mountShare(); mountMic(); mountBeacons();
    connectWS(); tick();
    return {
      dispose: function () { cancelAnimationFrame(_raf); if (_ws) try { _ws.close(); } catch (e) {}; if (_rosterEl) _rosterEl.remove(); if (_chatWrap) _chatWrap.remove(); if (_chatBtn) _chatBtn.remove(); if (_shareBtn) _shareBtn.remove(); if (_micBtn) _micBtn.remove(); if (_beaconLayer) _beaconLayer.remove(); Object.keys(_peers).forEach(removePeer); },
      sendChat: sendChat, shareCoords: function () { var p = _cam.position; sendChat('📍 at [' + p.x.toFixed(1) + ', ' + p.y.toFixed(1) + ', ' + p.z.toFixed(1) + ']'); toast('📍 shared'); }
    };
  }

  root.Dreamfield1Crew = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
