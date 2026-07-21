/* voice.js — the ONE spatial-voice contract (the cure for voice triplication, like net.js for MP).
 * Six scapes each carried an identical ~30-line inline WebRTC + HRTF block; a fix or tuning in one
 * never reached the others (the exact rot net.js was built to end). This is the single source of truth:
 * mic capture, per-peer RTCPeerConnection, HRTF panners, the voice-* signaling state machine, and the
 * per-frame listener/panner spatialization. Every scape mounts it the same way -> consistent voice.
 *
 *   var voice = Voice.mount({
 *     send(obj),                 // send a signaling msg over the scape's ws (Voice builds {type:'voice-*'})
 *     caps,                      // { mic, rtc }
 *     listener(){ return { pos:{x,y,z}, dir:{x,y,z} }; },   // the local head (camera) — for the AudioListener
 *     peerPos(id){ return {x,y,z}|null; },                  // a peer's world position — for their panner
 *     toast, chime               // optional
 *   });
 *   voice.toggle(btn)   // mic on/off (adds .on class to btn)
 *   voice.handle(d)     // feed every inbound voice-* ws message; returns true if it consumed it
 *   voice.update()      // call each frame: moves the listener to the head + each panner to its peer
 *   voice.isOn() · voice.links() · voice.stop()
 *
 * Pure helper isVoiceMsg(type) is node-testable: `node voice.js`.
 */
(function (root) {
  'use strict';

  var VOICE_TYPES = { 'voice-peers':1, 'voice-peer-left':1, 'voice-offer':1, 'voice-answer':1, 'voice-ice':1 };
  function isVoiceMsg(type){ return !!VOICE_TYPES[type]; }

  function mount(opts){
    var _onLevel = null;
    opts = opts || {};
    if (typeof document === 'undefined' || !window.RTCPeerConnection) return null;
    var send = opts.send || function(){};
    var caps = opts.caps || { mic:true, rtc:true };
    var listener = opts.listener || function(){ return null; };
    var peerPos = opts.peerPos || function(){ return null; };
    var toast = opts.toast || function(m){ try { console.log('[voice]', m); } catch(e){} };
    var chime = opts.chime || root.Chime || null;

    var ICE = { iceServers: [{ urls:'stun:stun.l.google.com:19302' }] };
    // TURN upgrade: the scape calls setIce(list) with server-minted time-limited creds (WS init.ice).
    // STUN-only stays the fallback; existing peer connections keep their config, new ones use the list.
    function setIce(list){ if (Object.prototype.toString.call(list) === '[object Array]' && list.length) ICE = { iceServers: list }; }
    var pcs = {}, localStream = null, voiceOn = false, audioCtx = null, localVideoTrack = null;
    // Live Face (plan 62 stone 3): a video track rides the existing voice peer connections.
    // Reneg ONLY from 'stable' — two colliding offers (both peers toggle 📷 at once, or a reneg lands
    // during join negotiation) throw on setRemoteDescription and would wedge BOTH pcs in
    // have-local-offer forever with every error swallowed. Defer + retry instead, and log failures.
    function reneg(pid){
      var e = pcs[pid]; if (!e) return; var pc = e.pc;
      if (pc.signalingState !== 'stable'){ clearTimeout(e.renegT); e.renegT = setTimeout(function(){ reneg(pid); }, 800 + Math.random()*400); return; }
      pc.createOffer().then(function(o){ return pc.setLocalDescription(o); }).then(function(){ send({ type:'voice-offer', to:pid, sdp:pc.localDescription }); })
        .catch(function(err){ try { console.warn('[voice] reneg failed', pid, err && err.name); } catch(_){} });
    }
    // Face-off = removeTrack + reneg: the renegotiation flips the remote transceiver inactive, which
    // is the RELIABLE remote 'mute' (their clear-face signal) — replaceTrack(null) alone does NOT
    // dependably fire it (measured: facecheck clear-on-off fails without the reneg). Re-add reuses
    // the freed transceiver (addTrack spec), so m-lines don't stack across toggle cycles; if a sender
    // is still live (track swap while on) replaceTrack avoids the reneg entirely.
    function addVideoTrack(track){
      if (!track) return; localVideoTrack = track;
      for (var pid in pcs){ var e = pcs[pid];
        try {
          if (e.vsender && e.vsender.track) e.vsender.replaceTrack(track);
          else { e.vsender = e.pc.addTrack(track, localStream || new MediaStream([track])); reneg(pid); }
        } catch(err){ try { console.warn('[voice] addVideoTrack', pid, err && err.name); } catch(_){} }
      }
    }
    function removeVideoTrack(){
      localVideoTrack = null;
      for (var pid in pcs){ var e = pcs[pid]; if (e.vsender){ try { e.pc.removeTrack(e.vsender); } catch(_){} e.vsender = null; reneg(pid); } }
    }

    // 🎭 voice masks (plan 63 E6): a Voicemask chain between mic and the outgoing track; switching
    // masks mid-call is a sender replaceTrack (no renegotiation). Null-guarded — no Voicemask lib,
    // no masks, voice unchanged.
    var maskName = 'off', masked = null;
    function outStream(){ return (masked && masked.stream) || localStream; }
    function applyMask(){
      if (masked){ try { masked.dispose(); } catch(_){} masked = null; }
      if (localStream && root.Voicemask && root.Voicemask.isReal(maskName)){
        var mctx = (root.Audiobus && root.Audiobus.ctx()) || audioCtx;
        if (mctx) masked = root.Voicemask.apply(mctx, localStream, maskName);
      }
      var os = outStream(); var t = os && os.getAudioTracks()[0]; if (!t) return;
      for (var pid in pcs){ try { pcs[pid].pc.getSenders().forEach(function(sn){ if (sn.track && sn.track.kind === 'audio') sn.replaceTrack(t); }); } catch(_){} }
    }
    function setMask(name){
      maskName = (root.Voicemask && root.Voicemask.MASKS.indexOf(name) >= 0) ? name : 'off';
      if (voiceOn) applyMask();
      return maskName;
    }

    function pcFor(pid, init){
      if (pcs[pid]) return pcs[pid].pc;
      var pc = new RTCPeerConnection(ICE); pcs[pid] = { pc:pc, panner:null, audio:null };
      var _os = outStream();
      if (_os) _os.getAudioTracks().forEach(function(t){ pc.addTrack(t, _os); });
      if (localVideoTrack){ try { pcs[pid].vsender = pc.addTrack(localVideoTrack, localStream || new MediaStream([localVideoTrack])); } catch(_){} }
      pc.onicecandidate = function(e){ if (e.candidate) send({ type:'voice-ice', to:pid, candidate:e.candidate }); };
      pc.ontrack = function(e){
        if (e.track && e.track.kind === 'video'){  // Live Face (plan 62 stone 3)
          if (pcs[pid]) pcs[pid].vreceived = true;
          var vs = e.streams[0] || new MediaStream([e.track]);
          var faceOn = function(s){ try { if (opts.onRemoteVideo) opts.onRemoteVideo(pid, s); } catch(_){} };
          faceOn(vs);
          // peer's face-off is replaceTrack(null) -> our track fires 'mute' — without this the face
          // freezes on the last frame; face back on is replaceTrack(track) -> 'unmute', not ontrack.
          e.track.onmute = function(){ faceOn(null); }; e.track.onended = function(){ faceOn(null); };
          e.track.onunmute = function(){ faceOn(vs); };
          return;
        }
        var st = e.streams[0]; var a = pcs[pid].audio;
        if (!a){ a = document.createElement('audio'); a.autoplay = true; a.playsInline = true; a.muted = true; document.body.appendChild(a); pcs[pid].audio = a; }
        a.srcObject = st;
        try { if (!audioCtx) audioCtx = (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext || window.webkitAudioContext)();   // plan 63: share THE audio tree
          var src = audioCtx.createMediaStreamSource(st); var pan = audioCtx.createPanner();
          var an = audioCtx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = 0.55; src.connect(an); pcs[pid]._an = an; pcs[pid]._buf = new Uint8Array(an.fftSize); pcs[pid]._level = 0;   // voice-track → avatar: RMS drives the speak indicator
          pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2; pan.maxDistance = 80; pan.rolloffFactor = 1.4;
          var vol = audioCtx.createGain();   // K5: per-peer volume — the consent bubble's audio hand
          src.connect(pan);
          // optional page voice-FX seam (field-audio radio-ify): a page may define window.__voiceFX(ctx)
          // -> {input,output}; it's inserted per-peer between panner and volume. Pages that don't define
          // it (forge rooms) keep the untouched full-fidelity path.
          var tail = pan;
          try { if (typeof window.__voiceFX === 'function') { var fx = window.__voiceFX(audioCtx); if (fx && fx.input && fx.output) { pan.connect(fx.input); tail = fx.output; pcs[pid]._fx = fx; } } } catch(_){}
          tail.connect(vol); vol.connect((window.Audiobus && window.Audiobus.bus('voice')) || audioCtx.destination); pcs[pid].panner = pan; pcs[pid]._vol = vol;
        } catch(_){}
      };
      if (init) pc.createOffer().then(function(o){ return pc.setLocalDescription(o); }).then(function(){ send({ type:'voice-offer', to:pid, sdp:pc.localDescription }); }).catch(function(){});
      return pc;
    }
    function closePc(pid){ var e = pcs[pid]; if (!e) return; clearTimeout(e.renegT); try { e.pc.close(); } catch(_){}
      if (e.audio){ e.audio.srcObject = null; e.audio.remove(); }
      // pc.close() ends received tracks WITHOUT firing mute/ended — tell the scape to clear the face
      // or the leaver's avatar wears a frozen last frame forever.
      if (e.vreceived && opts.onRemoteVideo){ try { opts.onRemoteVideo(pid, null); } catch(_){} }
      delete pcs[pid]; }

    function toggle(btn){
      if (voiceOn){ voiceOn = false; if (btn) btn.classList.remove('on'); send({ type:'voice-leave' }); for (var id in pcs) closePc(id); if (masked){ try { masked.dispose(); } catch(_){} masked = null; } if (localStream){ localStream.getTracks().forEach(function(t){ t.stop(); }); localStream = null; } toast('🎙 off'); return; }
      if (!caps.mic || !caps.rtc){ toast('voice unsupported'); return; }
      navigator.mediaDevices.getUserMedia({ audio:true }).then(function(s){ localStream = s; voiceOn = true; if (maskName !== 'off') applyMask(); if (btn) btn.classList.add('on'); if (audioCtx && audioCtx.resume) audioCtx.resume(); send({ type:'voice-join' }); if (chime && chime.ping) chime.ping(); toast('🎙 voice on'); }).catch(function(){ toast('mic denied'); });
    }

    function handle(d){
      if (!d || !isVoiceMsg(d.type)) return false;
      if (d.type === 'voice-peers'){ (d.peers || []).forEach(function(pid){ pcFor(pid, true); }); }
      else if (d.type === 'voice-peer-left'){ closePc(d.uid); }
      else if (d.type === 'voice-offer' && d.from){ var pc = pcFor(d.from, false); pc.setRemoteDescription(new RTCSessionDescription(d.sdp)).then(function(){ return pc.createAnswer(); }).then(function(a){ return pc.setLocalDescription(a); }).then(function(){ send({ type:'voice-answer', to:d.from, sdp:pc.localDescription });
        // late-joiner face: an SDP ANSWER cannot introduce a new m-line, so if our face is already on
        // (video track queued by pcFor/addVideoTrack) the answer above carries no video — follow up
        // with our own offer once stable. If the offer already covered video this renegs to a no-op.
        if (localVideoTrack) reneg(d.from);
      }).catch(function(){}); }
      else if (d.type === 'voice-answer' && d.from && pcs[d.from]){ pcs[d.from].pc.setRemoteDescription(new RTCSessionDescription(d.sdp)).catch(function(){}); }
      else if (d.type === 'voice-ice' && d.from && pcs[d.from]){ pcs[d.from].pc.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(function(){}); }
      return true;
    }

    function update(){
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var me = listener(); var L = audioCtx.listener;
      if (me && me.pos){
        var p = me.pos, dir = me.dir || { x:0, y:0, z:-1 };
        if (L.positionX){ L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = dir.x; L.forwardY.value = dir.y; L.forwardZ.value = dir.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
        else if (L.setPosition){ L.setPosition(p.x, p.y, p.z); L.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0); }
      }
      for (var id in pcs){ var e = pcs[id]; if (e.panner){ var pp = peerPos(id); if (pp){
        if (e.panner.positionX){ e.panner.positionX.value = pp.x; e.panner.positionY.value = pp.y; e.panner.positionZ.value = pp.z; } else e.panner.setPosition(pp.x, pp.y, pp.z); } }
        // voice-track → avatar: normalized RMS (0..1) of the peer's incoming audio; smoothed; pushed to the avatar hook
        if (e._an){ e._an.getByteTimeDomainData(e._buf); var sum = 0; for (var k = 0; k < e._buf.length; k++){ var d = (e._buf[k] - 128) / 128; sum += d * d; }
          var rms = Math.sqrt(sum / e._buf.length); var lvl = Math.max(0, Math.min(1, (rms - 0.01) * 6));   // gate hiss + gain to a visible 0..1
          e._level = e._level * 0.5 + lvl * 0.5;
          if (_onLevel) try { _onLevel(id, e._level); } catch (ex) {} } }
    }

    function links(){ var n = 0; for (var k in pcs) n++; return n; }
    function stop(){ for (var id in pcs) closePc(id); if (masked){ try { masked.dispose(); } catch(_){} masked = null; } if (localStream){ localStream.getTracks().forEach(function(t){ t.stop(); }); localStream = null; } voiceOn = false; }

    return { toggle: toggle, handle: handle, update: update, setIce: setIce, isOn: function(){ return voiceOn; }, links: links, stop: stop, addVideoTrack: addVideoTrack, removeVideoTrack: removeVideoTrack, setMask: setMask, mask: function(){ return maskName; }, setPeerGain: function(pid, v){ var pc = pcs[pid]; if (pc && pc._vol) pc._vol.gain.value = Math.max(0, Math.min(1, +v)); },
      level: function(pid){ var pc = pcs[pid]; return pc ? (pc._level || 0) : 0; }, onLevel: function(fn){ _onLevel = fn; } };
  }

  var API = { mount: mount, isVoiceMsg: isVoiceMsg };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Voice = API;

  // ── self-test (node): `node voice.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(isVoiceMsg('voice-offer'), true);
    assert.strictEqual(isVoiceMsg('voice-answer'), true);
    assert.strictEqual(isVoiceMsg('voice-ice'), true);
    assert.strictEqual(isVoiceMsg('voice-peers'), true);
    assert.strictEqual(isVoiceMsg('voice-peer-left'), true);
    assert.strictEqual(isVoiceMsg('voice-join'), false);   // outbound-only, not handled inbound
    assert.strictEqual(isVoiceMsg('room-chat'), false);
    assert.strictEqual(isVoiceMsg(undefined), false);
    assert.strictEqual(mount({}), null);                   // headless -> null (no RTCPeerConnection)
    console.log('voice self-test: 9/9 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
