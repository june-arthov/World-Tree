/* mediapanel.js — HW4 of the Living Hand (plan 25): media & screen-share panels in the air.
 * Floating planes you place at the table, fully IN-WORLD (textured on WebGL, not dom-overlay):
 *   • image  — paste/enter an image URL → a textured plane. URL panels broadcast (kind:'panel') so
 *              every peer sees the same image (the URL is shareable).
 *   • screen — navigator.mediaDevices.getDisplayMedia() → a live VideoTexture plane (share your
 *              screen into the room). HONEST: the live stream is LOCAL to you — peers see a
 *              placeholder "📺 <name> is sharing" panel, not your pixels (true stream relay needs a
 *              WebRTC renegotiation pass; flagged, not faked). The panel POSITION is synced.
 *   • upload — a local image file → object-URL plane (local-only: a blob URL can't load on peers; a
 *              shared upload needs a real /api/upload — noted, not faked).
 *
 *   var mp = MediaPanel.mount(THREE, { scene, camera(), scape, name, toast, send });
 *   mp.imageURL(url) · mp.shareScreen() · mp.uploadImage() · mp.onObject({action,objectData}) · mp.update()
 *
 * Pure helpers panelData / aspectScale are node-testable: `node mediapanel.js`.
 */
(function (root) {
  'use strict';

  // pure: a normalized panel record (image/share placeholder). Returns null if no real source.
  function panelData(o){
    o = o || {};
    if (o.kind !== 'panel') return null;
    if (o.media !== 'share' && !o.src) return null;          // image needs a src; share is placeholder
    var p = o.pos || [0,1.6,-1.5];
    return { id:o.id, kind:'panel', scape:o.scape||'', media:o.media||'image',
      src:(o.src||'').slice(0,2048), by:(o.by||'a dreamer').slice(0,40),
      pos:[+p[0]||0,+p[1]||0,+p[2]||0], w:+o.w||1.2, h:+o.h||0.74,
      billboard: o.billboard==null ? (o.media==='share') : !!o.billboard };   // share screens face each viewer by default
  }
  // pure: fit a plane to an image aspect within a max width/height (returns [w,h])
  function aspectScale(iw, ih, maxW, maxH){
    maxW = maxW||1.6; maxH = maxH||1.2;
    if (!iw || !ih) return [maxW, maxH*0.62];
    var a = iw/ih, w = maxW, h = w/a;
    if (h > maxH){ h = maxH; w = h*a; }
    return [+w.toFixed(3), +h.toFixed(3)];
  }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, scape = opts.scape || '';
    var camGet = opts.camera || function(){ return null; };
    var send = opts.send || function(){};
    var myName = opts.name || 'a dreamer';
    var toast = opts.toast || function(m){ try { console.log('[mediapanel]', m); } catch(e){} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var byId = {}, n = 0, seed = Math.random().toString(36).slice(2,6);
    var group = new THREE.Group(); group.name = 'mediapanels'; scene.add(group);
    function mine(){ return (opts.selfId && opts.selfId()) || seed; }

    // place a plane ~1.6m in front of the viewer, facing them
    function frontPos(){ var c = camGet(); if (!c){ return [0,1.6,-1.5]; }
      var p = c.getWorldPosition(new THREE.Vector3()), d = c.getWorldDirection(new THREE.Vector3());
      p.add(d.multiplyScalar(1.6)); return [ +p.x.toFixed(2), +Math.max(0.6,p.y).toFixed(2), +p.z.toFixed(2) ]; }

    // dispose a panel group's GPU resources (geometry/material/texture) before dropping it
    function disposeGroup(g){ if (!g) return; g.traverse(function(o){ if (o.geometry) o.geometry.dispose(); var m = o.material; if (m){ if (m.map && m.map.dispose) m.map.dispose(); if (m.dispose) m.dispose(); } }); }
    function dropPanel(id){ var e = byId[id]; if (!e) return; group.remove(e.group); disposeGroup(e.group); delete byId[id]; }
    // shared loader: crossOrigin so remote (peer-shared) image URLs aren't CORS-tainted; one place to fix
    var TL = new THREE.TextureLoader(); if (TL.setCrossOrigin) TL.setCrossOrigin('anonymous');
    function loadTex(url, ok, err){ TL.load(url, ok, undefined, err || function(){}); }
    function frame(w, h, mat){
      var g = new THREE.Group();
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); g.add(plane);
      var border = new THREE.Mesh(new THREE.PlaneGeometry(w+0.05, h+0.05), new THREE.MeshBasicMaterial({ color:0x6fd8ff, transparent:true, opacity:0.5, side:THREE.DoubleSide }));
      border.position.z = -0.01; g.add(border);
      g.userData.plane = plane; return g;
    }
    function place(d, mat){
      if (byId[d.id]) return byId[d.id];
      var g = frame(d.w, d.h, mat); g.position.set(d.pos[0], d.pos[1], d.pos[2]);
      var c = camGet(); if (c) g.lookAt(c.getWorldPosition(new THREE.Vector3()));
      g.userData.panel = d; group.add(g); byId[d.id] = { data:d, group:g, mat:mat }; return byId[d.id];
    }

    // ── image by URL (shareable → broadcast) ──
    function imageURL(url){
      if (!url) return;
      var d = panelData({ id:'pn-'+mine()+'-'+(++n), scape:scape, media:'image', src:url, by:myName, pos:frontPos() });
      if (!d){ toast('need an image URL'); return; }
      var mat = new THREE.MeshBasicMaterial({ color:0x223344, side:THREE.DoubleSide });
      var entry = place(d, mat);
      loadTex(url, function(t){ mat.map = t; mat.color.setHex(0xffffff); mat.needsUpdate = true;
        var s = aspectScale(t.image && t.image.width, t.image && t.image.height); entry.group.userData.plane.geometry.dispose(); entry.group.userData.plane.geometry = new THREE.PlaneGeometry(s[0], s[1]); },
        function(){ toast('image failed to load'); });
      try { send('add', d); } catch(e){}
      if (root.Chime) root.Chime.ping();
      toast('🖼 image panel placed — peers see it too');
    }
    function uploadImage(){
      var inp = document.createElement('input'); inp.type='file'; inp.accept='image/*';
      inp.onchange = function(e){ var f = e.target.files && e.target.files[0]; if (!f) return;
        // object-URL is LOCAL to this client; peers can't load a blob: URL. Honest: local-only.
        var u = URL.createObjectURL(f);
        var d = panelData({ id:'pn-'+mine()+'-'+(++n), scape:scape, media:'image', src:u, by:myName, pos:frontPos() });
        var mat = new THREE.MeshBasicMaterial({ color:0xffffff, side:THREE.DoubleSide });
        var entry = place(d, mat);
        new THREE.TextureLoader().load(u, function(t){ mat.map=t; mat.needsUpdate=true; var s=aspectScale(t.image&&t.image.width,t.image&&t.image.height); entry.group.userData.plane.geometry.dispose(); entry.group.userData.plane.geometry=new THREE.PlaneGeometry(s[0],s[1]); try{URL.revokeObjectURL(u);}catch(_){}}, undefined, function(){ try{URL.revokeObjectURL(u);}catch(_){} });
        toast('🖼 image placed (local — share a URL for peers to see it)');
      };
      inp.click();
    }

    // ── screen-share → live VideoTexture (in-world, LOCAL stream) ──
    var shareEl = null, shareTex = null, shareId = null;
    function shareScreen(){
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia){ toast('screen-share unsupported here'); return; }
      if (shareId) stopShare(shareId);   // tear down any prior share first (no orphaned texture/leaked stream)
      navigator.mediaDevices.getDisplayMedia({ video:true }).then(function(stream){
        var v = document.createElement('video'); v.srcObject = stream; v.muted = true; v.playsInline = true; v.play();
        shareEl = v; shareTex = new THREE.VideoTexture(v);
        var d = panelData({ id:'pn-'+mine()+'-share', scape:scape, media:'share', src:'', by:myName, pos:frontPos(), w:1.6, h:0.9 });
        shareId = d.id;
        var mat = new THREE.MeshBasicMaterial({ map:shareTex, side:THREE.DoubleSide });
        place(d, mat);
        // tell peers a share is happening + WHERE (placeholder panel) — NOT the pixels (honest).
        try { send('add', panelData({ id:d.id, scape:scape, media:'share', src:'', by:myName, pos:d.pos, w:1.6, h:0.9 })); } catch(e){}
        stream.getVideoTracks()[0].addEventListener('ended', function(){ stopShare(d.id); });   // browser 'Stop sharing' chrome
        if (root.Chime) root.Chime.ping(); toast('🖥️ sharing your screen into the room (peers see a marker)');
      }).catch(function(){ toast('screen-share cancelled'); });
    }
    function stopShare(id){
      if (shareEl){ try { shareEl.srcObject.getTracks().forEach(function(t){t.stop();}); } catch(e){} shareEl=null; }
      if (shareTex){ try { shareTex.dispose(); } catch(e){} shareTex=null; }   // <- stop update() flagging a dead texture
      shareId = null;
      if (byId[id]){ dropPanel(id); try{ send('remove',{scape:scape,kind:'panel',id:id}); }catch(e){} }
      toast('🖥️ stopped sharing');
    }

    // ── inbound sync ──
    function placeholderMat(d){ // what a PEER sees for someone's screen-share (we don't have their pixels)
      var cv=document.createElement('canvas');cv.width=512;cv.height=288;var x=cv.getContext('2d');
      x.fillStyle='#0e1a26';x.fillRect(0,0,512,288);x.fillStyle='#6fd8ff';x.font='bold 30px system-ui';x.textAlign='center';x.fillText('📺 '+(d.by||'a dreamer'),256,130);x.fillStyle='#9fb0c8';x.font='18px system-ui';x.fillText('is sharing a screen',256,168);
      return new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(cv), side:THREE.DoubleSide }); }
    function onObject(m){
      if (!m || !m.objectData) return false;
      var od = m.objectData;
      if ((m.action==='update'||m.action==='remove') && od.id && byId[od.id]){
        if (m.action==='remove'){ dropPanel(od.id); }
        else { var g=byId[od.id].group; if (od.pos) g.position.set(od.pos[0],od.pos[1],od.pos[2]); }
        return true;
      }
      if (od.kind !== 'panel') return false;
      if (od.scape && od.scape !== scape) return true;
      if (m.action === 'add' && !byId[od.id]){
        var d = panelData(od); if (!d) return true;
        if (d.media === 'share'){ place(d, placeholderMat(d)); }
        else { var mat = new THREE.MeshBasicMaterial({ color:0xffffff, side:THREE.DoubleSide }); var entry = place(d, mat);
          loadTex(d.src, function(t){ mat.map=t; mat.needsUpdate=true; var s=aspectScale(t.image&&t.image.width,t.image&&t.image.height); entry.group.userData.plane.geometry.dispose(); entry.group.userData.plane.geometry=new THREE.PlaneGeometry(s[0],s[1]); }, function(){ toast('🖼 a peer\'s image couldn\'t load (CORS?)'); }); }
      }
      return true;
    }
    var _bv = new THREE.Vector3();
    function update(){
      if (shareTex) shareTex.needsUpdate = true;
      var c = camGet(); if (!c) return;
      c.getWorldPosition(_bv);   // billboard: share/flagged panels face each viewer so any seat can read them
      for (var id in byId){ var e = byId[id]; if (e.data && e.data.billboard) e.group.lookAt(_bv); }
    }

    // clear panels authored by a departed peer (mitigates the sharer-closed-tab orphan placeholder)
    function clearByOwner(name){ if (!name) return; for (var id in byId){ var d = byId[id].data; if (d && d.by === name) dropPanel(id); } }
    return { imageURL: imageURL, uploadImage: uploadImage, shareScreen: shareScreen, stopShare: stopShare, onObject: onObject, update: update, clearByOwner: clearByOwner,
      idOf:function(o){ while(o){ if (o.userData && o.userData.panel) return o.userData.panel.id; o = o.parent; } return null; },
      selectable:function(o){ while(o){ if (o.userData && o.userData.panel) return true; o = o.parent; } return false; },
      count:function(){var c=0;for(var i in byId)c++;return c;}, group: group };
  }

  var API = { mount: mount, panelData: panelData, aspectScale: aspectScale };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MediaPanel = API;

  // ── self-test (node): `node mediapanel.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var d = panelData({ id:'p1', scape:'roundtable', kind:'panel', media:'image', src:'http://x/y.png', pos:[1,2,3], by:'June' });
    assert.strictEqual(d.kind,'panel'); assert.strictEqual(d.media,'image'); assert.strictEqual(d.src,'http://x/y.png'); assert.deepStrictEqual(d.pos,[1,2,3]);
    assert.strictEqual(panelData({kind:'panel',media:'image'}), null);          // image w/o src -> null
    assert.ok(panelData({id:'s',kind:'panel',media:'share'}));                  // share needs no src
    assert.strictEqual(panelData({kind:'notpanel',src:'x'}), null);            // wrong kind -> null
    var s = aspectScale(1920,1080,1.6,1.2); assert.ok(Math.abs(s[0]/s[1]-1920/1080)<0.01);   // keeps aspect
    var tall = aspectScale(500,1000,1.6,1.2); assert.ok(tall[1]<=1.2);          // clamps to maxH
    assert.deepStrictEqual(aspectScale(0,0), [1.6, 1.2*0.62]);                  // unknown -> [maxW, maxH*0.62]
    console.log('mediapanel self-test: 8/8 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
