/* field-crew.js — the dev-layer bridge on the Bali dreamfield (rnd/DEV-LAYER-BRIDGE.md): live
 * presence + cosmic beacons + spatial voice, in the SAME room ('world-tree-field') and the SAME
 * coordinate scale (Earth at origin, R=100) as /field/ — so voyagers on either page meet each other.
 * Additive classic script: reaches the page's global lexical bindings (scene, cam, R), mounts the
 * shared libs (avatar.js + forge-presence.js + field-beacons.js + voice.js), zero core edits.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  function boot() {
    var T = window.THREE, sc, camera, RR;
    try { sc = (window.__earthRoot || scene); camera = cam; RR = R; } catch (e) { return; }
    if (!T || !sc || !camera || !window.ForgePresence || !window.Avatar) return;

    var names = {}, myId = null, pres = null, voice = null;
    var pws;
    try { pws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { return; }
    function send(o) { try { if (pws.readyState === 1) pws.send(JSON.stringify(o)); } catch (e) {} }
    window.__crewSend = send;   // 📻 MDR human comms reuse THIS socket (no duplicate presence in the room)

    pres = ForgePresence.mount(T, { scene: sc, getCamera: function () { return camera; }, renderer: (typeof ren !== 'undefined' ? ren : null), send: send });
    window.__pres = pres;

    // 🚪 THE SCALE-RELAY DOOR (field side): forge components → persistent shrines
    try { if (window.FieldShrines) window.FieldShrines.mount(T, { scene: sc, R: RR }); } catch (e) {}

    // spatial voice with cosmic comms compression (direction true, range clamped)
    var _vp = new T.Vector3(), _vd = new T.Vector3(), _pp = new T.Vector3();
    if (window.Voice) voice = Voice.mount({
      caps: { mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), rtc: !!window.RTCPeerConnection },
      send: send,
      listener: function () { camera.getWorldPosition(_vp); camera.getWorldDirection(_vd); return { pos: { x: _vp.x, y: _vp.y, z: _vp.z }, dir: { x: _vd.x, y: _vd.y, z: _vd.z } }; },
      peerPos: function (id) { try { var r = pres.rigs()[id]; if (!r || !r.tp) return null;
        camera.getWorldPosition(_vp); _pp.copy(r.tp).sub(_vp); var d = _pp.length() || 1;
        var cm = window.__commsRange || 18; if (d > cm) _pp.multiplyScalar(cm / d); _pp.add(_vp); return { x: _pp.x, y: _pp.y, z: _pp.z }; } catch (e) { return null; } },
      toast: function (m) { try { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>🎙 ' + m + '</b>'; } catch (e) {} }
    });
    window.__voice = voice;
    try { var vb = document.createElement('div'); vb.id = 'fld-mic'; vb.textContent = '🎙 voice';
      vb.style.cssText = 'position:fixed;top:14px;right:14px;z-index:8;cursor:pointer;background:rgba(0,0,20,.8);border:1px solid #58e6ff44;border-radius:10px;padding:8px 14px;font-size:11px;color:#8fd7e8;user-select:none';
      vb.onclick = function () { if (voice) { voice.toggle(vb); var on = voice.isOn(); vb.style.borderColor = on ? '#3fb950' : '#58e6ff44'; vb.classList.toggle('on', on); } };   // 'on' class → the firstrun mic-consent pill
      vb.className = 'scape-ui hudl-panel'; document.body.appendChild(vb); } catch (e) {}

    // 📻 THE AETHERWAVE P0 — the dial + wavecast verb (finding each other by signal)
    try { if (window.FieldSignal) window.FieldSignal.mount(T, { getCamera: function () { return window.__dfCam || camera; }, send: send }); } catch (e) {}

    // 📻🎙 AETHERWAVE P1 — the broadcast voice layer (veils + crest chimes on the SAME voice mesh)
    try {
      if (window.AetherBroadcast) {
        window.__aetherCtx = function () { try { var vc = window.__voice && window.__voice._ctx; return vc || (window.AudioContext ? new AudioContext() : null); } catch (e) { return null; } };
        window.AetherBroadcast.mount({ getCamera: function () { return window.__dfCam || camera; }, rigs: function () { return pres.rigs(); }, alwaysListen: true, tunedBand: (window.FieldSignal && window.FieldSignal.band) || 3 });
      }
    } catch (e) {}

    // ⚱ AETHERWAVE P2 — the salvage lane (media caches: bury/dig, single-owner via dream-transfer)
    try { if (window.FieldCache) window.FieldCache.mount(T, { scene: sc, getCamera: function () { return window.__dfCam || camera; }, send: send }); } catch (e) {}

    // 🤖 THE CO-PILOT (canon: Merlin may embody) — bind MY mote (the local rider) + an idle lore breath
    try {
      if (window.Copilot) {
        setTimeout(function () {   // the helmet dress loop creates motes; bind mine on first sight of a rig w/ a copilot
          var rigs = pres.rigs(); for (var id in rigs) { var r = rigs[id]; if (r && r.g && r.g.userData && r.g.userData.copilot) { window.Copilot.bind(r.g.userData.copilot); break; } }
        }, 5000);
      }
    } catch (e) {}

    // ⚱ the VAULT + DIG UI — bury media, G to dig (rides FieldCache + the dial)
    try { if (window.SalvageUI) window.SalvageUI.mount(); } catch (e) {}

    // 💍 THE RING LADDER — sequential tool exposure (usage unlocks, fogged depths)
    try {
      if (window.FieldRings) {
        window.FieldRings.mount();
        setTimeout(function () { try { window.FieldRings.mount(); } catch (e) {} }, 6000);   // re-apply after dress loops fire
      }
    } catch (e) {}

    // 🧢 THE AMEBA HELMET — dress every presence rig (canon: the miniship is what others SEE)
    try { if (window.__dfHelmet) { window.__dfHelmet.apply(pres, T); setInterval(function () { window.__dfHelmet.apply(pres, T); }, 4000); var _hl = Date.now(); (function _hlT() { requestAnimationFrame(_hlT); var dt = Math.min(0.05, (Date.now() - _hl) / 1000); _hl = Date.now(); var rigs = pres.rigs(); for (var id in rigs) { var r = rigs[id]; if (r && r.g) window.__dfHelmet.tick(dt, r.g); } })(); } } catch (e) {}

    // 🌱 onboarding — the field explains itself (reused firstrun.js whisper) + an invite affordance.
    // Both are dismissible/one-time; no engine access, gated .scape-ui. This is the "how do I use it /
    // how do I bring a friend" gap master hit.
    try {
      if (window.Firstrun) Firstrun.mount({ voiceBtn: '#fld-mic', lines: [
        '🕹 drag to look · thrust pad (bottom-right) or WASD to fly',
        '🎙 tap Voice (top-right) to talk — crew hear you in 3D',
        '🧭 the roster (left) lists crew — click a name to gaze to them',
        '❔ tap Guide (top) to invite a friend into this field'
      ] });
      if (window.FieldInvite) FieldInvite.mount({ toast: function (m) { try { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>' + m + '</b>'; } catch (e) {} } });
    } catch (e) {}

    // 🌌 pulse-drive — space streaks + whoosh when flying fast (Tier-1 space-game upgrade)
    try { if (window.FieldWarp) FieldWarp.mount(T, { getCamera: function () { return window.__dfCam || camera; } }); } catch (e) {}

    // 🧠 Plan 19 P2 — council everywhere: a floating chat bar that routes in-room questions
    // through /api/brain with any council persona (xibu / merlin / guardian / alethia / percy).
    try { if (window.FieldCouncil) FieldCouncil.mount({ send: send, persona: 'xibu', toast: function (m) { try { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>🧠 ' + m + '</b>'; } catch (e) {} } }); } catch (e) {}

    // ∞ sky — camera-locked self-lit NASA dome + sun-direction HDRI (PMREM IBL from window.__sunDir,
    // the same astronomical az/alt vector that drives the DirectionalLight + Sun disc)
    try { if (window.FieldSkyEnv && window.__ren) FieldSkyEnv.mount(T, { renderer: window.__ren, scene: sc,
      getCamera: function () { return window.__dfCam || camera; },
      getSunDir: function () { return window.__sunDir; },
      getDomes: function () { return window.__skyDomes || []; }, earthR: RR,
      getBloom: function () { return window.__bloom; },
      getSunPos: function () { return window.__sun; }, heatDist: RR * 8 }); } catch (e) {}

    // 🔊 space audio (bd j50) — engine hum ∝ speed, thruster burns, UI blips, radio-ified comms
    try { if (window.FieldAudio) FieldAudio.mount(T, { getCamera: function () { return window.__dfCam || camera; } }); } catch (e) {}

    // 🌗 living orrery (bd 2nt) — timewarp the real sky: sun arcs, moon cycles phases, eclipses land
    try { if (window.FieldOrrery && window.__orreryRefs && window.__skyDir) FieldOrrery.mount(T, {
      refs: window.__orreryRefs, skyDir: window.__skyDir, bali: window.__bali,
      getSkyGroup: function () { return sc.getObjectByName('real-sky'); },
      onEclipse: function (e) { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>🌑 ECLIPSE — Sun & Moon align (' + e.sep.toFixed(2) + '°). Gather the crew.</b>'; }
    }); } catch (e) {}

    // shared peer list (was duplicated across the beacons + roster mounts)
    function getPeers() { var out = []; try { var rigs = pres.rigs(); for (var id in rigs) { var r = rigs[id]; if (r && r.tp) out.push({ id: id, name: names[id] || 'voyager', x: r.tp.x, y: r.tp.y, z: r.tp.z }); } } catch (e) {} return out; }
    function gaze(peer) { try { target.look.set(peer.x, peer.y, peer.z); } catch (e) {} }

    // beacons — find crew across the void; click = swing the view target (this page has no OrbitControls)
    if (window.FieldBeacons) FieldBeacons.mount(T, {
      getCamera: function () { return camera; }, getPeers: getPeers,
      onRally: function (peer) { gaze(peer); var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>🧭 gazing to ' + (peer.name || 'voyager') + '…</b>'; },
      unitsPerKm: 100 / 6371
    });

    // 🧭 crew roster — the tangible who's-here list (name · distance · 🎙 speaking · click to gaze)
    if (window.FieldRoster) FieldRoster.mount(T, {
      getCamera: function () { return camera; }, getPeers: getPeers,
      getLevel: function (id) { return (voice && voice.level) ? voice.level(id) : 0; },
      onRally: gaze, unitsPerKm: 100 / 6371
    });

    function roster(n) { try { var el = document.getElementById('dfd-souls'); if (!el) { el = document.createElement('div'); el.id = 'dfd-souls'; el.style.cssText = 'position:fixed;top:44px;left:16px;z-index:8;color:#8fd7e8;font-size:10px;pointer-events:none'; document.body.appendChild(el); } el.textContent = '🧭 ' + n + ' voyager' + (n === 1 ? '' : 's') + ' in the field'; } catch (e) {} }

    pws.onopen = function () { send({ type: 'auth', guest: true, password: 'worldtree' }); };
    pws.onmessage = function (e) { var d; try { d = JSON.parse(e.data); } catch (x) { return; }
      if (d.type === 'init') { myId = d.userId;
        var nm = 'dreamer'; try { var av = JSON.parse(localStorage.getItem('worldtree_avatar') || '{}'); if (av.displayName && av.displayName.trim()) nm = av.displayName.trim().slice(0, 24); } catch (x) {}
        send({ type: 'join-room', slug: 'world-tree-field', playerName: nm, avatarConfig: {} }); }   // your Studio name rides with you
      else if (d.type === 'room-joined') { (d.players || []).forEach(function (p) { names[p.id] = p.name; pres.onMove(p.id, p.name, p.position, p.rotation); }); roster((d.players || []).length + 1); }
      else if (d.type === 'player-join') { var pl = d.player; if (pl && pl.id !== myId) { names[pl.id] = pl.name; pres.onMove(pl.id, pl.name, pl.position, pl.rotation, pl.avatar && pl.avatar.face, pl.xr); roster(pres.count() + 1); } }
      else if (d.type === 'player-move' && d.playerId !== myId) { pres.onMove(d.playerId, names[d.playerId] || 'voyager', d.position, d.rotation, d.face, d.xr); }
      else if (d.type === 'player-leave') { pres.remove(d.playerId); roster(pres.count() + 1); }
      else if (voice && d.type && d.type.indexOf('voice-') === 0) { voice.handle(d); }
      // 🛳 shared vessel: a remote pilot's XELA pose — lerp the ship there (the idle bob yields for 3s)
      else if (d.type === 'ship-pose' && d.ship === 'xela' && window.__xelaShip && Array.isArray(d.p)) {
        window.__xelaRemote = Date.now();
        window.__xelaTarget = { p: d.p, q: d.q };
      }
      // 📻 MDR — forward human room chat to the comms terminal (if open)
      else if (d.type === 'room-chat' && window.__mdrHumanHook) { try { window.__mdrHumanHook(d); } catch (e) {} }
      // 🚪 THE SCALE-RELAY DOOR: forge-planted components → shrines (consume before generic routing)
      else if (window.FieldShrines && window.FieldShrines.handle(d)) { /* shrine matter consumed */ }
      // 📻 THE AETHERWAVE: wavecasts on the bands → the dial (consume; ephemeral, no persistence)
      else if (d.type === 'wavecast') { if (window.FieldSignal) window.FieldSignal.handle(d); }
      // ⚱ AETHERWAVE P2: cache sync + the finder's horn (consume; kinded store replays on join)
      else if (window.FieldCache && window.FieldCache.handle(d)) { /* cache matter consumed */ }
      // 📻 MDR — forward latency pongs for the PING readout
      else if (d.type === 'pong' && window.__mdrPongHook) { try { window.__mdrPongHook(d); } catch (e) {} }
    };

    // ⚙ THE FIELD CONSOLE — player parameters (comms + visuals + identity), persisted
    window.__commsRange = window.__commsRange || 18;
    if (window.FieldConsole) FieldConsole.mount({ title: '⚙ Field Console', storageKey: 'dreamfield_prefs', sections: [
      { label: '🎙 Communication', controls: [
        { id: 'mic', type: 'toggle', label: 'Microphone', get: function () { return !!(voice && voice.isOn && voice.isOn()); }, set: function (on) { if (!voice) return; var cur = voice.isOn && voice.isOn(); if (on !== cur) voice.toggle(); } },
        { id: 'comms', type: 'slider', label: 'Comms range', min: 6, max: 60, step: 2, get: function () { return window.__commsRange; }, set: function (v) { window.__commsRange = v; }, fmt: function (v) { return Math.round(v / (100 / 6371)) + 'k km'; } },
      ]},
      { label: '🎨 Visuals', controls: [
        { id: 'exposure', type: 'slider', label: 'Exposure', min: 0.4, max: 2.0, step: 0.05, get: function () { return window.__ren?window.__ren.toneMappingExposure:1.15; }, set: function (v) { if(window.__ren) window.__ren.toneMappingExposure = v; }, fmt: function (v) { return (+v).toFixed(2); } },
        { id: 'bloom', type: 'slider', label: 'Bloom', min: 0, max: 1.5, step: 0.05, get: function () { return (window.__bloom ? window.__bloom.strength : 0.7); }, set: function (v) { try { if (window.__bloom) window.__bloom.strength = v; } catch (e) {} }, fmt: function (v) { return (+v).toFixed(2); } },
        { id: 'stars', type: 'toggle', label: 'Constellations', get: function () { return false; }, set: function (on) { try { var b = document.getElementById('fd-const'); var vis = !!(b && b.dataset.on === '1'); if (on !== vis && b) b.click(); } catch (e) {} } },
      ]},
      { label: '🧑 You', controls: [
        { id: 'name', type: 'text', label: 'Name', placeholder: 'your name', maxlen: 24,
          get: function () { try { return (JSON.parse(localStorage.getItem('worldtree_avatar') || '{}').displayName) || ''; } catch (e) { return ''; } },
          set: function (v) { try { var a = JSON.parse(localStorage.getItem('worldtree_avatar') || '{}'); a.displayName = String(v).slice(0, 24); localStorage.setItem('worldtree_avatar', JSON.stringify(a)); var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>🧑 name saved — reload to rejoin as ' + String(v).slice(0, 24) + '</b>'; } catch (e) {} } },
      ]},
    ]});

    var lt = Date.now(), lastShip = 0, _shipP = new T.Vector3(), _shipQ = new T.Quaternion();
    (function tick() { requestAnimationFrame(tick);
      var dt = Math.min(0.05, (Date.now() - lt) / 1000); lt = Date.now();
      try { pres.tick(dt); } catch (e) {}
      if (voice) try { voice.update(); } catch (e) {}
      try {
        // pilot → broadcast XELA's pose at ~5Hz while flying her (window.__piloting is the reliable flag —
        // the inline script's top-level `let piloting` isn't guaranteed visible from this external script)
        var amPilot = !!window.__piloting;
        if (amPilot && window.__xelaShip && Date.now() - lastShip > 200) {
          lastShip = Date.now(); var s = window.__xelaShip;
          send({ type: 'ship-pose', ship: 'xela', p: [+s.position.x.toFixed(2), +s.position.y.toFixed(2), +s.position.z.toFixed(2)], q: [+s.quaternion.x.toFixed(4), +s.quaternion.y.toFixed(4), +s.quaternion.z.toFixed(4), +s.quaternion.w.toFixed(4)] });
          window.__shipSent = (window.__shipSent || 0) + 1;
        }
        // crew → lerp the ship toward the remote pilot's pose (scratch objects — no per-frame alloc)
        if (window.__xelaTarget && window.__xelaShip && !amPilot) {
          var tg = window.__xelaTarget, sh = window.__xelaShip, k = Math.min(1, dt * 5);
          sh.position.lerp(_shipP.set(tg.p[0], tg.p[1], tg.p[2]), k);
          if (tg.q) sh.quaternion.slerp(_shipQ.set(tg.q[0], tg.q[1], tg.q[2], tg.q[3]), k);
        }
      } catch (e) {}
    })();
  }

  // 🚪 THE LIMEN: the crew bridge boots AFTER the cinematic (the bloom hides the world boot;
  // ghost/dev lane (?as=name&ghost=1) skips the wait and crosses immediately).
  function bootAfterLimen() {
    var forcedGhost = false; try { var qs = new URLSearchParams(location.search); forcedGhost = qs.get('ghost') === '1' || !!qs.get('as'); } catch (e) {}
    if (forcedGhost) { try { localStorage.setItem('limen_ghost', '1'); } catch (e) {} }
    var once = function () { boot(); };
    if (window.LimenCinema) {
      root_limen: {
        var crossed = null;
        var h = function (e) { crossed = e; window.removeEventListener('limen-crossed', h); clearTimeout(fallback); setTimeout(once, 800); };
        window.addEventListener('limen-crossed', h);
        var fallback = setTimeout(function () { window.removeEventListener('limen-crossed', h); once(); }, 16000);   // never soft-lock onboarding
        try { window.LimenCinema.play(); } catch (e) { clearTimeout(fallback); once(); }
        return;
      }
    } else setTimeout(once, 600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(bootAfterLimen, 600); });
  else setTimeout(bootAfterLimen, 600);
})();
