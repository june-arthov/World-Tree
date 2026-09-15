/* protocol.js — BDF real-time protocol codec (scroll §11).
 * 7-byte header + 32-byte state packet, little-endian. Quantized for 1cm precision.
 * Dual-mode: browser global `BDFProtocol` or CommonJS require. Pure, no deps.
 */
(function (root) {
  'use strict';

  var MessageType = {
    HEARTBEAT: 0x00, STATE_UPDATE: 0x01,
    PIN_CREATE: 0x10, PIN_UPDATE: 0x11, PIN_DELETE: 0x12, PIN_SYNC_REQUEST: 0x13, PIN_SYNC_RESPONSE: 0x14,
    QUEST_CREATE: 0x20, QUEST_PROGRESS: 0x21, QUEST_COMPLETE: 0x22, QUEST_SYNC: 0x23,
    OBJECT_PLACE: 0x30, OBJECT_TRANSFORM: 0x31, OBJECT_REMOVE: 0x32, OBJECT_SYNC: 0x33,
    MEDIA_LOAD: 0x40, MEDIA_PLAYBACK: 0x41, MEDIA_TAU: 0x42, MEDIA_FRAGMENT: 0x43,
    FIELD_BREATHE: 0x50, FIELD_AWARENESS: 0x51, FIELD_PORTAL: 0x52,
    PEER_JOIN: 0x60, PEER_LEAVE: 0x61, CHAT_MESSAGE: 0x62, EMOTE: 0x63
  };

  var HEADER_BYTES = 7, STATE_BYTES = 32;
  var clamp16 = function (v) { return Math.max(-32768, Math.min(32767, Math.round(v))); };

  // header: type uint8 | payloadSize uint16 LE | lamport uint32 LE
  function encodeHeader(type, payloadSize, lamport) {
    var b = new ArrayBuffer(HEADER_BYTES), v = new DataView(b);
    v.setUint8(0, type); v.setUint16(1, payloadSize, true); v.setUint32(3, lamport >>> 0, true);
    return b;
  }
  function decodeHeader(buf) {
    var v = new DataView(buf);
    return { type: v.getUint8(0), payloadSize: v.getUint16(1, true), lamport: v.getUint32(3, true) };
  }

  // 32-byte state packet (scroll byte map). s = {lat,lng,alt,quat:[x,y,z,w],vel:[x,y,z],timestamp,seq}
  function encodeState(s) {
    var b = new ArrayBuffer(STATE_BYTES), v = new DataView(b), q = s.quat || [0, 0, 0, 1], vel = s.vel || [0, 0, 0];
    v.setInt32(0, Math.round(s.lat * 1e7), true);
    v.setInt32(4, Math.round(s.lng * 1e7), true);
    v.setFloat32(8, s.alt || 0, true);
    v.setInt16(12, clamp16(q[0] * 32767), true);
    v.setInt16(14, clamp16(q[1] * 32767), true);
    v.setInt16(16, clamp16(q[2] * 32767), true);
    v.setInt16(18, clamp16(q[3] * 32767), true);
    v.setInt16(20, clamp16(vel[0] * 100), true);   // cm/s
    v.setInt16(22, clamp16(vel[1] * 100), true);
    v.setInt16(24, clamp16(vel[2] * 100), true);
    v.setUint32(26, (s.timestamp || 0) >>> 0, true);
    v.setUint16(30, (s.seq || 0) & 0xffff, true);
    return b;
  }
  function decodeState(buf) {
    var v = new DataView(buf);
    return {
      lat: v.getInt32(0, true) / 1e7,
      lng: v.getInt32(4, true) / 1e7,
      alt: v.getFloat32(8, true),
      quat: [v.getInt16(12, true) / 32767, v.getInt16(14, true) / 32767, v.getInt16(16, true) / 32767, v.getInt16(18, true) / 32767],
      vel: [v.getInt16(20, true) / 100, v.getInt16(22, true) / 100, v.getInt16(24, true) / 100],
      timestamp: v.getUint32(26, true),
      seq: v.getUint16(30, true)
    };
  }

  // delta gate (scroll §11): send only if moved >10cm or rotated >~1°
  function haversine(a, b) {
    var R = 6371000, d2r = Math.PI / 180;
    var dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(a.lat * d2r) * Math.cos(b.lat * d2r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function quatAngle(a, b) {
    var dot = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
    return 2 * Math.acos(Math.min(1, dot));
  }
  function shouldSend(cur, last) {
    if (!last) return true;
    return haversine(cur, last) > 0.1 || quatAngle(cur.quat || [0,0,0,1], last.quat || [0,0,0,1]) > 0.017;
  }

  var API = { MessageType: MessageType, HEADER_BYTES: HEADER_BYTES, STATE_BYTES: STATE_BYTES,
    encodeHeader: encodeHeader, decodeHeader: decodeHeader,
    encodeState: encodeState, decodeState: decodeState, shouldSend: shouldSend };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BDFProtocol = API;
})(typeof window !== 'undefined' ? window : globalThis);
