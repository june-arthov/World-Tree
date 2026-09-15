/* wishdance.js — PM3 of the Portal-Mask mythos (plan 23): the wishing-tree-as-dance.
 * "Make a wish, and it becomes a portal someone can answer. That is the dance." A dreamer PLANTS a
 * wish in-world -> it blooms as a glowing wish-SEED everyone sees (room-object-sync kind:'wish') AND
 * lands in the wishing tree (/api/wishlist). Another dreamer ANSWERS it (points/clicks the seed) ->
 * the seed blooms green, both are announced as PAIRED to co-create, and the answer is recorded. Wishes
 * <-> portals <-> quests, one fabric — the uniting-players north-star made playable.
 *
 *   var wd = Wishdance.mount(THREE, { scene, camera(), scape, name, selfId(), send, toast });
 *   wd.plant(text) · wd.onObject({action,objectData}) · wd.tapRay(raycaster) · wd.tapNDC(x,y,cam) · wd.update()
 *
 * Pure helpers wishData / pairMsg / seedColor are node-testable: `node wishdance.js`.
 */
(function (root) {
  'use strict';

  function wishData(o){ o = o || {}; var p = o.pos || [0,1.4,0];
    return { id:o.id, kind:'wish', scape:o.scape||'', pos:[+p[0]||0,+p[1]||0,+p[2]||0],
      text:(o.text==null?'a wish':String(o.text)).slice(0,140), by:(o.by||'a dreamer').slice(0,40),
      answeredBy:(o.answeredBy==null?'':String(o.answeredBy)).slice(0,40) }; }
  function pairMsg(by, answeredBy, text){ return '🤝 ' + by + ' & ' + answeredBy + ' paired on: ' + String(text||'a wish').slice(0,48); }
  function seedColor(answered){ return answered ? 0x9effa0 : 0x9b6fff; }   // violet seed -> green when answered
  // PM6 — the Council narrates the dance: map a wish event to a [personaKey, line] (canned voices).
  function narrateLine(event, info){ info = info || {}; var t = String(info.text||'a wish').slice(0,40);
    if (event==='planted')  return ['alethia', '🔥 '+(info.by||'a dreamer')+' planted a wish — "'+t+'". Who will answer it?'];
    if (event==='answered')  return ['percy',  '🐝 '+(info.answeredBy||'a dreamer')+' answered your wish — build it together.'];
    return ['xibu', '🐕 '+(info.by||'a dreamer')+' & '+(info.answeredBy||'a dreamer')+' are paired — the dance begins.']; }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, scape = opts.scape || '';
    var camGet = opts.camera || function(){ return null; };
    var send = opts.send || function(){};
    var myName = opts.name || 'a dreamer';
    var selfId = opts.selfId || function(){ return null; };
    var toast = opts.toast || function(m){ try { console.log('[wishdance]', m); } catch(e){} };
    var narrate = opts.narrate || null;   // PM6: function(event, info) -> the Council speaks
    function speak(ev, info){ if (narrate){ try { narrate(ev, info); } catch(e){} } }
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var byId = {}, n = 0, seed = Math.random().toString(36).slice(2,6), _ray = new THREE.Raycaster();
    var group = new THREE.Group(); group.name = 'wishdance'; scene.add(group);
    function mine(){ return selfId() || seed; }

    function build(d){
      if (byId[d.id]) return byId[d.id];
      var col = seedColor(!!d.answeredBy);
      var g = new THREE.Group(); g.position.set(d.pos[0], d.pos[1], d.pos[2]);
      var core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.9, blending:THREE.AdditiveBlending }));
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 28), new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.6 }));
      g.add(core); g.add(ring);
      // label (Sprite — never raycast it; we pick the core mesh only)
      var cv = document.createElement('canvas'); cv.width=256; cv.height=64; var x=cv.getContext('2d');
      x.fillStyle='rgba(8,12,20,.6)'; x.fillRect(0,0,256,64); x.fillStyle='#e9ddff'; x.font='20px system-ui'; x.textAlign='center'; x.textBaseline='middle';
      x.fillText('🌱 '+String(d.text).slice(0,16), 128, 32);
      var spr=new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(cv), transparent:true, depthTest:false })); spr.scale.set(1.1,.28,1); spr.position.y=.42;
      g.add(spr);
      g.userData = { wish:true, id:d.id, core:core, ring:ring, label:spr, data:d };
      group.add(g); byId[d.id] = { g:g, data:d }; return byId[d.id];
    }
    function recolor(id){ var e=byId[id]; if(!e)return; var col=seedColor(!!e.data.answeredBy);
      e.g.userData.core.material.color.setHex(col); e.g.userData.ring.material.color.setHex(col);
      e.g.userData.ring.scale.setScalar(e.data.answeredBy?1.5:1); }

    function frontPos(){ var c=camGet(); if(!c) return [0,1.4,-1.5]; var p=c.getWorldPosition(new THREE.Vector3()), d=c.getWorldDirection(new THREE.Vector3()); p.add(d.multiplyScalar(1.4)); return [+p.x.toFixed(2),+Math.max(0.8,p.y).toFixed(2),+p.z.toFixed(2)]; }

    function plant(text){
      if (!text || !String(text).trim()) return;
      var d = wishData({ id:'wd-'+mine()+'-'+(++n), scape:scape, pos:frontPos(), text:text, by:myName });
      build(d); try { send('add', d); } catch(e){}
      // also into the real wishing tree (BOOP)
      try { fetch('/api/wishlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent:'dreamer',source:'wishdance',text:String(text).slice(0,140),priority:3})}); } catch(e){}
      if (root.Chime) root.Chime.ping();
      toast('🌱 wish planted — a dreamer can answer it');
      speak('planted', { by:myName, text:text });
    }
    function answer(id){
      var e = byId[id]; if (!e) return; var d = e.data;
      if (d.answeredBy){ toast('🤝 already answered by '+d.answeredBy); return; }
      if (d.by === myName){ toast('🌱 your wish — await another dreamer to answer'); return; }
      d.answeredBy = myName; recolor(id);
      try { send('update', { scape:scape, kind:'wish', id:id, answeredBy:myName }); } catch(e2){}
      if (root.Chime) root.Chime.summon();
      toast(pairMsg(d.by, myName, d.text));
      speak('paired', { by:d.by, answeredBy:myName, text:d.text });
    }

    function pick(raycaster){ var cores=[]; for (var k in byId) cores.push(byId[k].g.userData.core);
      var hit = raycaster.intersectObjects(cores, false);
      for (var i=0;i<hit.length;i++){ var o=hit[i].object; while(o){ if(o.userData&&o.userData.wish) return o.userData.id; o=o.parent; } } return null; }
    function tapRay(raycaster){ var id=pick(raycaster); if(id){ answer(id); return true; } return false; }
    function tapNDC(xv,yv,cam){ cam=cam||camGet(); if(!cam) return false; _ray.setFromCamera({x:xv,y:yv}, cam); return tapRay(_ray); }

    function onObject(m){
      if (!m || !m.objectData) return false; var od=m.objectData;
      if ((m.action==='update'||m.action==='remove') && od.id && byId[od.id]){
        if (m.action==='remove'){ group.remove(byId[od.id].g); delete byId[od.id]; return true; }
        var e=byId[od.id]; if (od.answeredBy && !e.data.answeredBy){ e.data.answeredBy=od.answeredBy; recolor(od.id);
          if (e.data.by===myName) { if(root.Chime)root.Chime.summon(); toast('🤝 '+od.answeredBy+' answered YOUR wish: '+String(e.data.text).slice(0,40)+' — paired!'); speak('answered', { by:e.data.by, answeredBy:od.answeredBy, text:e.data.text }); }
          else { toast(pairMsg(e.data.by, od.answeredBy, e.data.text)); speak('paired', { by:e.data.by, answeredBy:od.answeredBy, text:e.data.text }); } }
        return true;
      }
      if (od.kind!=='wish') return false;
      if (od.scape && od.scape!==scape) return true;
      if (m.action==='add') build(wishData(od));
      return true;
    }

    var t = 0;
    function update(){ t+=0.03; for (var id in byId){ var u=byId[id].g.userData; if(u.core){ u.core.rotation.y+=0.02; u.core.scale.setScalar(1+0.12*Math.sin(t*2)); } if(u.ring) u.ring.rotation.z+=0.01; } }

    return { plant: plant, answer: answer, onObject: onObject, tapRay: tapRay, tapNDC: tapNDC, update: update,
      count:function(){var c=0;for(var i in byId)c++;return c;}, group: group };
  }

  var API = { mount: mount, wishData: wishData, pairMsg: pairMsg, seedColor: seedColor, narrateLine: narrateLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Wishdance = API;

  // ── self-test (node): `node wishdance.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var d = wishData({ id:'w1', scape:'roundtable', pos:[1,1.4,2], text:'a clearer map', by:'June' });
    assert.strictEqual(d.kind,'wish'); assert.strictEqual(d.answeredBy,''); assert.deepStrictEqual(d.pos,[1,1.4,2]);
    assert.strictEqual(wishData({}).text,'a wish');
    assert.strictEqual(wishData({text:'x'.repeat(200)}).text.length,140);
    assert.strictEqual(seedColor(false), 0x9b6fff); assert.strictEqual(seedColor(true), 0x9effa0);
    assert.match(pairMsg('June','Mark','build the dojo'), /June & Mark paired on: build the dojo/);
    assert.strictEqual(narrateLine('planted',{by:'June',text:'a map'})[0],'alethia');
    assert.match(narrateLine('planted',{by:'June',text:'a map'})[1], /June planted a wish/);
    assert.strictEqual(narrateLine('answered',{answeredBy:'Mark'})[0],'percy');
    assert.strictEqual(narrateLine('paired',{by:'June',answeredBy:'Mark'})[0],'xibu');
    console.log('wishdance self-test: 11/11 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
