/* mindmap.js — RT3 of the Round Table (plan 24): collaborative 3D mind-maps in the air.
 * Noda/Obsidian-style floating note-nodes that PARENT to each other with lines, generalized from the
 * proven ballroomdevterm node/wire pattern into a mountable, reusable lib. Everyone at the table grows
 * the same graph: place a node, tap A then B to link them, grab a node to move it (edit.js) — all
 * synced over room-object-sync (kind:'node' / kind:'wire'). Lines follow nodes as they move.
 * Canon refs: vasturiano/3d-force-graph, chntnm/akasha (Obsidian->3D).
 *
 *   var mm = Mindmap.mount(THREE, { scene, camera(), scape, name, toast, send });
 *     send(action, objectData) -> Net.buildObjectSync sender
 *   mm.addNode(title, body, type)          // spawn near the table center + broadcast
 *   mm.onObject({action,objectData})       // feed inbound room-object-sync; true if it was node/wire
 *   mm.tapNDC(x, y, camera)                // flatscreen tap -> select/wire a node; true if a node hit
 *   mm.tapRay(raycaster)                   // VR controller ray -> select/wire; true if hit
 *   mm.update()                            // per-frame: keep wires glued to (possibly moved) nodes
 *   mm.idOf(obj) / mm.selectable(obj)      // wire edit.js to grab nodes
 *   mm.clearMine() / mm.count()
 *
 * Pure helpers nodeData/wireData/ringPos are node-testable: `node mindmap.js`.
 */
(function (root) {
  'use strict';

  var TYPES = { idea:0x6fd8ff, data:0x9effa0, media:0xffd86a, question:0xff8fd8, wish:0x9b6fff, link:0x36e6ff, note:0xcfe9ff };
  function typeColor(t){ return TYPES[t] || TYPES.note; }

  // ── pure helpers ──
  function nodeData(o){
    o = o || {};
    var p = o.pos || [0,0,0];
    return { id: o.id, kind:'node', scape: o.scape || '', pos:[+p[0]||0,+p[1]||0,+p[2]||0],
      title: (o.title==null?'note':String(o.title)).slice(0,48), body: (o.body==null?'':String(o.body)).slice(0,400),
      nodeType: o.nodeType || o.type || 'note', media: (o.media==null?'':String(o.media)).slice(0,2048) };
  }
  function wireData(o){ o = o || {}; return { id:o.id, kind:'wire', scape:o.scape||'', from:o.from, to:o.to }; }
  // deterministic golden-angle spread above the table (no Math.random -> reproducible in tests)
  function ringPos(i, baseY){
    var a = i * 2.399963, r = 0.9 + (i % 3) * 0.55;
    return [Math.cos(a) * r, (baseY||1.4) + (i % 4) * 0.34, Math.sin(a) * r];
  }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, scape = opts.scape || '';
    var camGet = opts.camera || function(){ return null; };
    var send = opts.send || function(){};
    var myName = opts.name || 'a dreamer';
    var toast = opts.toast || function(m){ try { console.log('[mindmap]', m); } catch(e){} };
    var baseY = opts.baseY || 1.4;
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var nodes = {}, wires = {}, n = 0, w = 0, selId = null, _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3(), _ray = new THREE.Raycaster();
    var group = new THREE.Group(); group.name = 'mindmap'; scene.add(group);
    var seed = Math.random().toString(36).slice(2, 6);
    function mine(){ return (opts.selfId && opts.selfId()) || seed; }

    function label(text, col){
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 72;
      var x = cv.getContext('2d');
      x.fillStyle = 'rgba(8,16,26,.82)'; x.fillRect(0,0,256,72);
      x.strokeStyle = '#'+(col>>>0).toString(16).padStart(6,'0').slice(-6); x.lineWidth = 4; x.strokeRect(2,2,252,68);
      x.fillStyle = '#eaf3ff'; x.font = 'bold 26px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(text).slice(0,18), 128, 36);
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(cv), transparent:true, depthTest:false }));
      s.scale.set(.85,.24,1); s.position.set(0,.30,0); return s;
    }
    function build(d){
      if (nodes[d.id]) return nodes[d.id];
      var col = typeColor(d.nodeType);
      var g = new THREE.Group(); g.position.set(d.pos[0], d.pos[1], d.pos[2]);
      var body = new THREE.Mesh(new THREE.BoxGeometry(.5,.32,.08),
        new THREE.MeshStandardMaterial({ color:0x1a2436, metalness:.5, roughness:.4, emissive:0x0a1426, emissiveIntensity:.5 }));
      g.add(body);
      g.add(label(d.title, col));
      // RT4: a media node carries an image on its face (CORS-clean via crossOrigin; falls back to the card)
      if (d.media){ var im = new THREE.Mesh(new THREE.PlaneGeometry(.46,.28), new THREE.MeshBasicMaterial({ color:0x223344, side:THREE.DoubleSide })); im.position.z = .05;
        var tl = new THREE.TextureLoader(); if (tl.setCrossOrigin) tl.setCrossOrigin('anonymous');
        tl.load(d.media, function(t){ im.material.map = t; im.material.color.setHex(0xffffff); im.material.needsUpdate = true; }, undefined, function(){});
        g.add(im); }
      [-0.27, 0.27].forEach(function(px){ var pin = new THREE.Mesh(new THREE.SphereGeometry(.04,10,10),
        new THREE.MeshStandardMaterial({ color:col, emissive:col, emissiveIntensity:.85 })); pin.position.x = px; g.add(pin); });
      g.userData = { node:true, id:d.id, body:body, data:d };
      group.add(g); nodes[d.id] = { g:g, body:body, data:d }; return nodes[d.id];
    }
    function drawWire(d){
      if (wires[d.id] || !nodes[d.from] || !nodes[d.to]) return;
      var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curvePts(d.from, d.to)),
        new THREE.LineBasicMaterial({ color:0x6fd8ff, transparent:true, opacity:.75 }));
      line.userData = { wire:true, id:d.id }; group.add(line);
      wires[d.id] = { line:line, from:d.from, to:d.to };
    }
    function curvePts(aId, bId){
      nodes[aId].g.getWorldPosition(_v0); nodes[bId].g.getWorldPosition(_v1);
      var c = new THREE.CubicBezierCurve3(_v0.clone(), _v0.clone().lerp(_v1, .35).add(new THREE.Vector3(0,.25,0)),
        _v0.clone().lerp(_v1, .65).add(new THREE.Vector3(0,.25,0)), _v1.clone());
      return c.getPoints(32);
    }
    function highlight(id, on){ var nd = nodes[id]; if (!nd) return;
      nd.body.material.emissive.setHex(on?0x36e6ff:0x0a1426); nd.body.material.emissiveIntensity = on?1.4:.5; }

    // ── authoring ──
    function addNode(title, body, type, media){
      var d = nodeData({ id:'nd-'+mine()+'-'+(++n), scape:scape, pos:ringPos(n, baseY), title:title||('note '+n), body:body, nodeType:type, media:media });
      build(d); try { send('add', d); } catch(e){}
      if (root.Chime) root.Chime.ping();
      toast((media?'🖼 ':'🧠 ')+'"'+d.title+'" — tap it, then another, to link');
      return d;
    }
    function addMediaNode(title, url){ return addNode(title||'media', '', 'media', url); }   // RT4: a media-carrying graph node
    function link(aId, bId){
      if (aId===bId || !nodes[aId] || !nodes[bId]) return;
      var d = wireData({ id:'wr-'+mine()+'-'+(++w), scape:scape, from:aId, to:bId });
      drawWire(d); try { send('add', d); } catch(e){} toast('🔗 linked');
    }
    function tap(id){
      if (!selId){ selId = id; highlight(id, true); }
      else if (selId === id){ highlight(id, false); selId = null; }
      else { highlight(selId, false); link(selId, id); selId = null; }
    }
    function pick(raycaster){
      // intersect ONLY node body meshes — never the label Sprites (Sprite.raycast needs
      // raycaster.camera, which the manually-built VR controller ray does not set -> errors).
      var bodies = []; for (var k in nodes) bodies.push(nodes[k].body);
      var hit = raycaster.intersectObjects(bodies, false);
      for (var i=0;i<hit.length;i++){ var o = hit[i].object; while (o){ if (o.userData && o.userData.node) return o.userData.id; o = o.parent; } }
      return null;
    }
    function tapRay(raycaster){ var id = pick(raycaster); if (id){ tap(id); return true; } return false; }
    function tapNDC(x, y, camera){ camera = camera || camGet(); if (!camera) return false; _ray.setFromCamera({x:x,y:y}, camera); return tapRay(_ray); }

    function clearMine(){ var pre = 'nd-'+mine()+'-'; for (var id in nodes){ if (id.indexOf(pre)===0){ group.remove(nodes[id].g); try { send('remove', {scape:scape, kind:'node', id:id}); } catch(e){} delete nodes[id]; } } toast('🗑 cleared my nodes'); }

    // ── inbound sync ──
    function applyTransform(id, od){ var g = nodes[id].g;
      if (od.pos) g.position.set(od.pos[0],od.pos[1],od.pos[2]);
      if (od.rot) g.rotation.set(od.rot[0],od.rot[1],od.rot[2]);
      if (typeof od.scale === 'number') g.scale.setScalar(od.scale); }
    function onObject(m){
      if (!m || !m.objectData) return false;
      var od = m.objectData, act = m.action;
      // edit.js broadcasts update/remove as {scape,id} with NO kind — route by id if it's ours.
      if ((act === 'update' || act === 'remove') && od.id && (nodes[od.id] || wires[od.id])){
        if (act === 'remove'){ if (nodes[od.id]){ group.remove(nodes[od.id].g); delete nodes[od.id]; } if (wires[od.id]){ group.remove(wires[od.id].line); delete wires[od.id]; } }
        else if (nodes[od.id]) applyTransform(od.id, od);
        return true;
      }
      if (od.scape && od.scape !== scape) return (od.kind==='node'||od.kind==='wire');   // another scape's node — swallow, don't render
      if (od.kind === 'node'){
        if (act === 'add') build(nodeData(od));
        else if (act === 'remove'){ if (nodes[od.id]){ group.remove(nodes[od.id].g); delete nodes[od.id]; } }
        else if (act === 'update' && nodes[od.id]) applyTransform(od.id, od);
        return true;
      }
      if (od.kind === 'wire'){ if (act==='add') drawWire(wireData(od)); else if (act==='remove' && wires[od.id]){ group.remove(wires[od.id].line); delete wires[od.id]; } return true; }
      return false;
    }

    // ── per-frame: keep each wire glued to its endpoints — but ONLY recompute the wires whose
    //    endpoints actually moved (no per-frame curve allocation when the graph is static) ──
    function update(){
      for (var id in wires){ var wr = wires[id], A = nodes[wr.from], B = nodes[wr.to]; if (!A || !B) continue;
        var fp = A.g.position, tp = B.g.position;
        if (wr._fx===fp.x && wr._fy===fp.y && wr._fz===fp.z && wr._tx===tp.x && wr._ty===tp.y && wr._tz===tp.z) continue;
        wr._fx=fp.x; wr._fy=fp.y; wr._fz=fp.z; wr._tx=tp.x; wr._ty=tp.y; wr._tz=tp.z;
        var pts = curvePts(wr.from, wr.to), attr = wr.line.geometry.attributes.position;
        if (!attr || attr.count !== pts.length){ wr.line.geometry.setFromPoints(pts); continue; }
        for (var i=0;i<pts.length;i++){ attr.setXYZ(i, pts[i].x, pts[i].y, pts[i].z); } attr.needsUpdate = true;
      }
    }

    return {
      addNode: addNode, addMediaNode: addMediaNode, link: link, onObject: onObject, tap: tap, tapRay: tapRay, tapNDC: tapNDC, update: update, clearMine: clearMine,
      idOf: function(o){ return o && o.userData && o.userData.id; },
      selectable: function(o){ return !!(o && o.userData && o.userData.node); },
      count: function(){ var c=0; for (var i in nodes) c++; return c; }, group: group
    };
  }

  var API = { mount: mount, nodeData: nodeData, wireData: wireData, ringPos: ringPos, typeColor: typeColor, TYPES: TYPES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Mindmap = API;

  // ── self-test (node): `node mindmap.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var d = nodeData({ id:'n1', scape:'roundtable', pos:[1,2,3], title:'Idea A', body:'long', nodeType:'idea' });
    assert.strictEqual(d.kind,'node'); assert.strictEqual(d.scape,'roundtable'); assert.deepStrictEqual(d.pos,[1,2,3]);
    assert.strictEqual(d.nodeType,'idea'); assert.strictEqual(d.title,'Idea A');
    assert.strictEqual(nodeData({}).title,'note');                       // default title
    assert.strictEqual(nodeData({title:'x'.repeat(99)}).title.length,48); // title clamp
    var wd = wireData({ id:'w1', scape:'roundtable', from:'n1', to:'n2' });
    assert.strictEqual(wd.kind,'wire'); assert.strictEqual(wd.from,'n1'); assert.strictEqual(wd.to,'n2');
    var p0 = ringPos(0, 1.4); assert.strictEqual(p0.length,3); assert.strictEqual(p0[1], 1.4);   // i=0 -> baseY
    assert.notDeepStrictEqual(ringPos(1,1.4), ringPos(2,1.4));           // spread differs
    assert.strictEqual(typeColor('idea'), 0x6fd8ff); assert.strictEqual(typeColor('???'), TYPES.note);
    console.log('mindmap self-test: 10/10 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
