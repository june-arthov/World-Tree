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
    opts = opts || {};
    if (typeof document === 'undefined' || !window.RTCPeerConnection) return null;
    var send = opts.send || function(){};
    var caps = opts.caps || { mic:true, rtc:true };
    var listener = opts.listener || function(){ return null; };
    var peerPos = opts.peerPos || function(){ return null; };
    var toast = opts.toast || function(m){ try { console.log('[voice]', m); } catch(e){} };
    var chime = opts.chime || root.Chime || null;

    var ICE = { iceServers: [{ urls:'stun:stun.l.google.com:19302' }] };
    var pcs = {}, localStream = null, voiceOn = false, audioCtx = null;

    function pcFor(pid, init){
      if (pcs[pid]) return pcs[pid].pc;
      var pc = new RTCPeerConnection(ICE); pcs[pid] = { pc:pc, panner:null, audio:null };
      if (localStream) localStream.getTracks().forEach(function(t){ pc.addTrack(t, localStream); });
      pc.onicecandidate = function(e){ if (e.candidate) send({ type:'voice-ice', to:pid, candidate:e.candidate }); };
      pc.ontrack = function(e){
        var st = e.streams[0]; var a = pcs[pid].audio;
        if (!a){ a = document.createElement('audio'); a.autoplay = true; a.playsInline = true; a.muted = true; document.body.appendChild(a); pcs[pid].audio = a; }
        a.srcObject = st;
        try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          var src = audioCtx.createMediaStreamSource(st); var pan = audioCtx.createPanner();
          pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2; pan.maxDistance = 80; pan.rolloffFactor = 1.4;
          src.connect(pan); pan.connect(audioCtx.destination); pcs[pid].panner = pan;
        } catch(_){}
      };
      if (init) pc.createOffer().then(function(o){ return pc.setLocalDescription(o); }).then(function(){ send({ type:'voice-offer', to:pid, sdp:pc.localDescription }); }).catch(function(){});
      return pc;
    }
    function closePc(pid){ var e = pcs[pid]; if (!e) return; try { e.pc.close(); } catch(_){} if (e.audio){ e.audio.srcObject = null; e.audio.remove(); } delete pcs[pid]; }

    function toggle(btn){
      if (voiceOn){ voiceOn = false; if (btn) btn.classList.remove('on'); send({ type:'voice-leave' }); for (var id in pcs) closePc(id); if (localStream){ localStream.getTracks().forEach(function(t){ t.stop(); }); localStream = null; } toast('🎙 off'); return; }
      if (!caps.mic || !caps.rtc){ toast('voice unsupported'); return; }
      navigator.mediaDevices.getUserMedia({ audio:true }).then(function(s){ localStream = s; voiceOn = true; if (btn) btn.classList.add('on'); if (audioCtx && audioCtx.resume) audioCtx.resume(); send({ type:'voice-join' }); if (chime && chime.ping) chime.ping(); toast('🎙 voice on'); }).catch(function(){ toast('mic denied'); });
    }

    function handle(d){
      if (!d || !isVoiceMsg(d.type)) return false;
      if (d.type === 'voice-peers'){ (d.peers || []).forEach(function(pid){ pcFor(pid, true); }); }
      else if (d.type === 'voice-peer-left'){ closePc(d.uid); }
      else if (d.type === 'voice-offer' && d.from){ var pc = pcFor(d.from, false); pc.setRemoteDescription(new RTCSessionDescription(d.sdp)).then(function(){ return pc.createAnswer(); }).then(function(a){ return pc.setLocalDescription(a); }).then(function(){ send({ type:'voice-answer', to:d.from, sdp:pc.localDescription }); }).catch(function(){}); }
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
      for (var id in pcs){ var e = pcs[id]; if (!e.panner) continue; var pp = peerPos(id); if (!pp) continue;
        if (e.panner.positionX){ e.panner.positionX.value = pp.x; e.panner.positionY.value = pp.y; e.panner.positionZ.value = pp.z; } else e.panner.setPosition(pp.x, pp.y, pp.z); }
    }

    function links(){ var n = 0; for (var k in pcs) n++; return n; }
    function stop(){ for (var id in pcs) closePc(id); if (localStream){ localStream.getTracks().forEach(function(t){ t.stop(); }); localStream = null; } voiceOn = false; }

    return { toggle: toggle, handle: handle, update: update, isOn: function(){ return voiceOn; }, links: links, stop: stop };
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
