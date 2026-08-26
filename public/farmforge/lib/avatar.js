/* avatar.js — the ONE peer avatar rig (spectral-blue hands + head + voice-ready).
 * Cures the avatar half of the triplication (the rig was hand-copied across egg/dojo/farmforge).
 * Browser module using the global THREE (passed in so it stays test-loadable in node).
 * makePeer builds the rig; interpPeer lerps pose + hands each frame. Behavior-identical to the
 * verified FarmForge rig (2026-06-26). New surfaces adopt from birth; proven ones migrate with a
 * 2-client re-verify (the diagnosis discipline).
 */
(function (root) {
  'use strict';
  function peerColor(THREE, id){ var h=0; id=String(id||'x'); for(var i=0;i<id.length;i++) h=(h*31+id.charCodeAt(i))%360; return new THREE.Color('hsl('+h+',70%,62%)'); }

  // build a peer: glowing body + head + 2 eyes + halo + 2 spectral-blue hand pools (6 joints each)
  function makePeer(THREE, group, id, name){
    var g = new THREE.Group(), col = peerColor(THREE, id);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(.18,.26,.7,10), new THREE.MeshBasicMaterial({color:col, transparent:true, opacity:.85})); body.position.y=-.1;
    var head = new THREE.Mesh(new THREE.SphereGeometry(.17,16,16), new THREE.MeshBasicMaterial({color:col}));
    var halo = new THREE.Mesh(new THREE.SphereGeometry(.55,12,12), new THREE.MeshBasicMaterial({color:col, transparent:true, opacity:.14}));
    var eL = new THREE.Mesh(new THREE.SphereGeometry(.035,8,8), new THREE.MeshBasicMaterial({color:0x081018})); eL.position.set(-.06,.03,.15);
    var eR = eL.clone(); eR.position.x=.06;
    head.add(eL); head.add(eR); g.add(body); g.add(head); g.add(halo);
    var hMat = new THREE.MeshBasicMaterial({ color:0x6fd8ff, transparent:true, opacity:.9 });   // spectral blue
    var handPools=[[],[]];
    for(var hp=0;hp<2;hp++){ for(var pj=0;pj<6;pj++){ var ps=new THREE.Mesh(new THREE.SphereGeometry(.05,8,8), hMat); ps.visible=false; g.add(ps); handPools[hp].push(ps); } }
    // floating name label above the head — so you see WHO each dreamer is
    var lcv=document.createElement('canvas'); lcv.width=256; lcv.height=64; var lc=lcv.getContext('2d');
    lc.fillStyle='rgba(8,14,26,.72)'; lc.fillRect(0,0,256,64); lc.fillStyle='#cfe9ff'; lc.font='bold 26px system-ui'; lc.textAlign='center'; lc.textBaseline='middle'; lc.fillText(String(name||'dreamer').slice(0,18), 128, 32);
    var label=new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(lcv), transparent:true, depthTest:false })); label.scale.set(1.1,.28,1); label.position.set(0,.5,0); g.add(label);
    // voice-track → avatar: a speak-ring that lives around the head, invisible at rest, brightening
    // + swelling with the peer's voice RMS (the Dr XR "voice-driven jaw", done as a presence glow)
    var spk = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 20), new THREE.MeshBasicMaterial({ color:0x9effa0, transparent:true, opacity:0, blending:THREE.AdditiveBlending }));
    spk.rotation.x = Math.PI/2; spk.position.y = 0; head.add(spk);
    if(group) group.add(g);
    return { g:g, head:head, handPools:handPools, label:label, scene:null, name:name||'dreamer', tp:new THREE.Vector3(), tRotY:0, tPitch:0, th:null, spk:spk, _spkTarget:0, _spkCur:0, _body:body, _halo:halo };
  }

  // K2 replication contract, receiver half: SNAPSHOT INTERPOLATION (Gaffer/DIS lineage).
  // We render remote peers ~150ms in the PAST, lerping between BUFFERED observed poses instead of
  // exponentially chasing the newest one — this is what kills the jitter/snapping class for good.
  // Observation-based: interpPeer watches p.tp for changes and buffers them itself, so every scape
  // gets the upgrade with ZERO scape edits (movePeer keeps writing tp exactly as before).
  var DELAY = 150;   // ms in the past — 2-3 packets of headroom at our 60ms cadence
  // pure: sample a pose buffer at time t (lerp between straddling states; clamp at the edges)
  function samplePose(buf, t){
    if (!buf || !buf.length) return null;
    if (t <= buf[0].t) return buf[0];
    var last = buf[buf.length - 1];
    if (t >= last.t) return last;
    for (var i = buf.length - 2; i >= 0; i--){
      var a = buf[i], b = buf[i + 1];
      if (t >= a.t && t <= b.t){
        var f = (t - a.t) / Math.max(1, b.t - a.t);
        var ry = a.ry + shortAngle(b.ry - a.ry) * f;
        return { t: t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, ry: ry };
      }
    }
    return last;
  }
  function shortAngle(d){ while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  // interpolate one peer's pose + hands toward targets (call each frame for visible peers)
  function interpPeer(p, dt){
    var k = Math.min(1, dt*7);
    if(p.spk){ // voice-driven: ease toward the pushed level, decay if none arrives
      p._spkCur += ((p._spkTarget||0) - p._spkCur) * Math.min(1, dt*12);
      var m = p._spkCur;
      p.spk.material.opacity = 0.85 * m;
      p.spk.scale.setScalar(1 + m * 0.7);
      p._spkTarget = (p._spkTarget||0) * 0.86;   // decay — a fresh Avatar.speak() re-arms it each frame
    }
    // buffer any NEW observed target (change-detected — no scape needs to call anything)
    var tp = p.tp;
    if (!p._pb) { p._pb = []; p._pbx = NaN; }
    if (tp.x !== p._pbx || tp.y !== p._pby || tp.z !== p._pbz || p.tRotY !== p._pbr){
      p._pbx = tp.x; p._pby = tp.y; p._pbz = tp.z; p._pbr = p.tRotY;
      p._pb.push({ t: Date.now(), x: tp.x, y: tp.y, z: tp.z, ry: p.tRotY });
      if (p._pb.length > 6) p._pb.shift();
    }
    var sm = (p._pb.length >= 2) ? samplePose(p._pb, Date.now() - DELAY) : null;
    if (sm){
      // buffered path: glide through history (still slightly eased to absorb sample steps)
      var k2 = Math.min(1, dt*14);
      p.g.position.x += (sm.x - p.g.position.x)*k2; p.g.position.y += (sm.y - p.g.position.y)*k2; p.g.position.z += (sm.z - p.g.position.z)*k2;
      p.g.rotation.y += shortAngle(sm.ry - p.g.rotation.y)*k2;
    } else {
      p.g.position.lerp(p.tp, k); p.g.rotation.y += (p.tRotY - p.g.rotation.y)*k;
    }
    if(p.head) p.head.rotation.x += ((p.tPitch||0) - p.head.rotation.x)*k;
    if(p.handPools && p.th){ for(var hh=0;hh<2;hh++){ var pts=p.th[hh], pool=p.handPools[hh]; if(!pool) continue;
      for(var j=0;j<pool.length;j++){ var pt=pts&&pts[j]; if(pt){ pool[j].visible=true; pool[j].position.set(pt[0], pt[1]+(p.head?0.1:0), pt[2]); } else pool[j].visible=false; } } }
  }

  // Live Face (plan 62 stone 2): show a peer's webcam face on a Sprite (auto-billboards, alpha-aware so the
  // soft-frame / bg-cutout shows through). The face replaces the head-orb; label lifts above it. Additive —
  // existing peers are untouched until setFace is called.
  function setFace(THREE, p, texture, aspect){
    if(!p || !texture) return;
    aspect = aspect || 1; if(!(aspect>0)) aspect = 1;
    if(!p.face){ p.face = new THREE.Sprite(new THREE.SpriteMaterial({ map:texture, transparent:true, depthTest:true })); p.g.add(p.face); }
    else if(p.face.material.map !== texture){
      // material.dispose() does NOT free the texture (r128) — dispose the old map or every re-set
      // leaks a GPU-resident video texture
      try{ if(p.face.material.map && p.face.material.map.dispose) p.face.material.map.dispose(); }catch(e){}
      p.face.material.map = texture; p.face.material.needsUpdate = true;
    }
    p.face.scale.set(0.42*aspect, 0.42, 1); p.face.position.set(0, 0.02, 0);
    if(p.head) p.head.visible = false; if(p.label) p.label.position.set(0, 0.42, 0);
  }
  function clearFace(p){
    if(!p) return;
    if(p.face){ try{ p.g.remove(p.face); if(p.face.material){ if(p.face.material.map && p.face.material.map.dispose) p.face.material.map.dispose(); p.face.material.dispose(); } }catch(e){} p.face = null; }
    if(p.head) p.head.visible = true; if(p.label) p.label.position.set(0, .5, 0);
  }

  function speak(p, level){ if(p) p._spkTarget = Math.max(0, Math.min(1, +level || 0)); }

  // ── the avatar IS the miniship (Phase 2) ────────────────────────────────────────────────────
  // Swap the light-orb body (cylinder + head sphere + halo) for a loaded miniship GLB scene, so a
  // peer's presence in the field is their ship, not a floating orb. ADDITIVE and null-guarded: the
  // peer object keeps its exact shape (g/head/handPools/label/spk/tp/tRotY/tPitch/th), so interpPeer
  // and every existing scape keep working unchanged — a peer without a ship is still the orb.
  //   Avatar.setShip(THREE, peer, gltfScene)   → the ship becomes the body; label lifts above it
  //   Avatar.clearShip(peer)                    → back to the orb
  function setShip(THREE, p, shipScene){
    if(!p || !shipScene || !p.g) return;              // no peer, no ship, or no group -> no-op
    if(p._ship === shipScene) return;                 // already wearing it
    clearShip(p);
    // hide the orb body/head/halo (kept, not removed, so clearShip restores them exactly)
    if(p._body) p._body.visible = false;
    if(p.head) p.head.visible = false;
    if(p._halo) p._halo.visible = false;
    p._ship = shipScene;
    p.g.add(shipScene);
    // lift the name label above the ship (the ship is taller than the orb); the voice ring stays
    // at the head so speech still reads as coming from the pilot.
    if(p.label) p.label.position.set(0, 0.9, 0);
  }
  function clearShip(p){
    if(!p || !p._ship) return;
    try{ p.g.remove(p._ship); }catch(e){}
    p._ship = null;
    if(p._body) p._body.visible = true;
    if(p.head) p.head.visible = true;
    if(p._halo) p._halo.visible = true;
    if(p.label) p.label.position.set(0, 0.5, 0);
  }

  var API = { peerColor:peerColor, makePeer:makePeer, interpPeer:interpPeer, samplePose:samplePose, speak:speak, setFace:setFace, clearFace:clearFace, setShip:setShip, clearShip:clearShip };
  if(typeof module!=='undefined' && module.exports) module.exports = API; else root.Avatar = API;
})(typeof window!=='undefined' ? window : globalThis);
