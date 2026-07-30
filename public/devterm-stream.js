/* devterm-stream.js — a tiny multi-user VIDEO mesh for the devterm compositor. Lets everyone in the
 * devterm see everyone's shared camera / screen in real time. The compositor already shares LAYER
 * STATE (the shared comp over HTTP); this adds the live PIXELS over WebRTC.
 *
 * WHY its own mesh: the devterm has none (devterm-voice = speech-to-text; voice.js lives in the
 * scapes). So this connects straight to the signaling relay (:3190 / nginx /webrtc/ws), joins one
 * shared room, and runs a full-mesh perfect-negotiation peer graph. Video-only, STUN-only.
 *
 *   DevtermStream.start();                    // connect + join the shared room (idempotent)
 *   DevtermStream.publish(mediaStream);       // broadcast MY cam/screen to every peer (one at a time)
 *   DevtermStream.unpublish();                // stop broadcasting
 *   DevtermStream.onStream = (peerId, stream) => {...}   // a peer's video arrived
 *   DevtermStream.onGone   = (peerId) => {...}           // a peer left / stopped
 *   DevtermStream.onPeers  = (n) => {...}                // presence count changed
 *
 * KNOWN LIMIT: STUN-only (no TURN yet — bd dashboard_v3-ix5), so symmetric-NAT peers may fail to
 * connect; one shared video source per peer at a time (publish replaces the previous).
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || !window.RTCPeerConnection) { root.DevtermStream = { start: function () {}, publish: function () {}, unpublish: function () {}, unsupported: true }; return; }

  var ROOM = 'devterm-comp';
  // STUN alone cannot punch through symmetric NAT, which is what every mobile
  // carrier does - so a phone could never join. The relay now mints time-limited
  // coturn creds and sends them in 'welcome'; applyIce installs them before any
  // peer connection exists. Falls back to plain STUN if none arrive.
  var ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  function applyIce(list) {
    if (Object.prototype.toString.call(list) === '[object Array]' && list.length) {
      ICE = { iceServers: list };
      var relay = list.some(function (e) { return /^turns?:/.test(String(e.urls)); });
      try { console.log('[devterm-stream] ICE set,', list.length, 'servers, TURN relay:', relay); } catch (e) {}
    }
  }
  var ws = null, myId = null, joined = false, wantPublish = null, retry = 0;
  var pcs = {};   // peerId → { pc, makingOffer, ignoreOffer, sender }

  function wsURL() {
    if (root.__DTSTREAM_WS) return root.__DTSTREAM_WS;   // test/override
    return (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host + '/webrtc/ws';
  }
  function send(o) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch (e) {} }
  function peerCount() { return Object.keys(pcs).length; }
  function firePeers() { try { API.onPeers && API.onPeers(peerCount()); } catch (e) {} }

  function start() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    try { ws = new WebSocket(wsURL()); } catch (e) { return; }
    ws.onmessage = function (ev) { var m; try { m = JSON.parse(ev.data); } catch (e) { return; } handle(m); };
    ws.onclose = function () { joined = false; myId = null; teardownAll(); if (retry++ < 20) setTimeout(start, 1500 + retry * 500); };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function handle(m) {
    switch (m.type) {
      case 'welcome': myId = m.peerId; retry = 0; applyIce(m.ice); send({ type: 'join-room', roomId: ROOM, metadata: { app: 'devterm-comp' } }); break;
      case 'error':
        if (m.code === 'ROOM_NOT_FOUND') send({ type: 'create-room', roomId: ROOM, metadata: { app: 'devterm-comp' } });
        break;
      case 'room-created': joined = true; break;   // I'm first — wait for others to join + offer to me
      case 'room-joined':   // I joined an existing room → I offer to each existing peer
        joined = true;
        (m.peers || []).forEach(function (p) { if (p.peerId && p.peerId !== myId) makePeer(p.peerId, true); });
        firePeers(); break;
      case 'peer-joined':   // a newcomer arrived → they will offer to me; just prepare a pc
        if (m.peerId && m.peerId !== myId) { makePeer(m.peerId, false); firePeers(); }
        break;
      case 'peer-left': dropPeer(m.peerId); firePeers(); break;
      case 'offer': onOffer(m.fromPeerId, m.sdp); break;
      case 'answer': { var e = pcs[m.fromPeerId]; if (e) e.pc.setRemoteDescription(m.sdp).catch(function () {}); break; }
      case 'ice-candidate': { var e2 = pcs[m.fromPeerId]; if (e2 && m.candidate) e2.pc.addIceCandidate(m.candidate).catch(function () {}); break; }
    }
  }

  // Attach EVERY track (audio + video). The old code took getVideoTracks()[0] only,
  // which is why the microphone never reached anyone. Idempotent: if senders are
  // already in place the tracks are replaced rather than added again, so toggling
  // the camera or mic mid-call does not renegotiate from scratch.
  function attachTracks(e, stream) {
    if (!e || !stream) return;
    var tracks = stream.getTracks ? stream.getTracks() : [];
    if (e.senders && e.senders.length) {
      tracks.forEach(function (t) {
        var match = null;
        e.senders.forEach(function (sn) { if (sn && sn.track && sn.track.kind === t.kind) match = sn; });
        if (match) { try { match.replaceTrack(t); } catch (x) {} }
        else { try { e.senders.push(e.pc.addTrack(t, stream)); } catch (x) {} }
      });
      return;
    }
    tracks.forEach(function (t) { try { e.senders.push(e.pc.addTrack(t, stream)); } catch (x) {} });
  }
  function detachTracks(e) {
    if (!e || !e.senders) return;
    e.senders.forEach(function (sn) { try { e.pc.removeTrack(sn); } catch (x) {} });
    e.senders = [];
  }

  function wireDC(pid, dc) {
    var e = pcs[pid]; if (!e) return; e.dc = dc;
    dc.onmessage = function (ev) { var o; try { o = JSON.parse(ev.data); } catch (x) { return; } try { API.onData && API.onData(pid, o); } catch (x) {} };
  }
  function makePeer(pid, initiate) {
    if (pcs[pid]) return pcs[pid];
    var pc = new RTCPeerConnection(ICE);
    var e = pcs[pid] = { pc: pc, makingOffer: false, ignoreOffer: false, senders: [], dc: null, polite: (myId < pid) };
    // a control data channel — the joiner opens it (establishes the pc on join, before any video);
    // the existing peer receives it. Carries realtime control events (e.g. synced music play/pause).
    if (initiate) { try { wireDC(pid, pc.createDataChannel('ctrl')); } catch (x) {} }
    pc.ondatachannel = function (ev) { wireDC(pid, ev.channel); };
    pc.onicecandidate = function (ev) { if (ev.candidate) send({ type: 'ice-candidate', targetPeerId: pid, candidate: ev.candidate }); };
    pc.ontrack = function (ev) { var s = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]); try { API.onStream && API.onStream(pid, s); } catch (x) {} };
    pc.onnegotiationneeded = function () {
      e.makingOffer = true;
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { send({ type: 'offer', targetPeerId: pid, sdp: pc.localDescription }); })
        .catch(function () {}).then(function () { e.makingOffer = false; });
    };
    pc.onconnectionstatechange = function () { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') dropPeer(pid); };
    if (wantPublish) attachTracks(e, wantPublish);   // fires onnegotiationneeded → offer
    firePeers();
    return e;
  }
  function onOffer(pid, sdp) {
    var e = pcs[pid] || makePeer(pid, false); var pc = e.pc;
    var collision = e.makingOffer || pc.signalingState !== 'stable';
    e.ignoreOffer = !e.polite && collision;
    if (e.ignoreOffer) return;
    var chain = collision ? pc.setLocalDescription({ type: 'rollback' }).catch(function () {}) : Promise.resolve();
    chain.then(function () { return pc.setRemoteDescription(sdp); })
      .then(function () { if (wantPublish && !(e.senders && e.senders.length)) attachTracks(e, wantPublish); return pc.createAnswer(); })
      .then(function (a) { return pc.setLocalDescription(a); })
      .then(function () { send({ type: 'answer', targetPeerId: pid, sdp: pc.localDescription }); })
      .catch(function () {});
  }
  function dropPeer(pid) { var e = pcs[pid]; if (!e) return; try { e.pc.close(); } catch (x) {} delete pcs[pid]; try { API.onGone && API.onGone(pid); } catch (x) {} }
  function teardownAll() { Object.keys(pcs).forEach(dropPeer); }

  var API = {
    start: start,
    // Accepts audio-only, video-only or both. The old version required a video
    // track and dropped audio entirely, so mic-only calls could not exist.
    publish: function (stream) {
      if (!stream || !stream.getTracks || !stream.getTracks().length) return;
      wantPublish = stream;
      Object.keys(pcs).forEach(function (pid) { attachTracks(pcs[pid], stream); });
    },
    unpublish: function () {
      wantPublish = null;
      Object.keys(pcs).forEach(function (pid) { detachTracks(pcs[pid]); });
    },
    sendData: function (obj) {   // broadcast a realtime control event to every peer (best-effort)
      var s; try { s = JSON.stringify(obj); } catch (x) { return; }
      Object.keys(pcs).forEach(function (pid) { var e = pcs[pid]; if (e.dc && e.dc.readyState === 'open') { try { e.dc.send(s); } catch (x) {} } });
    },
    peers: peerCount, id: function () { return myId; },
    onStream: null, onGone: null, onPeers: null, onData: null
  };
  root.DevtermStream = API;
  // auto-connect once the page is up (idempotent; publish is opt-in from the compositor)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : this);
