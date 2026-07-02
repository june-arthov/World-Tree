/* portals.js — PM1 of the Portal-Mask mythos (plan 23): PLAYER-AUTHORED PORTALS.
 * "A portal is a mask you step through to wear another's world. Make a portal to your friend —
 *  that is the dance." One dreamer places a portal (a glowing ring + a rendering-screen showing
 *  the destination); it broadcasts to EVERYONE via room-object-sync kind:'portal' so the whole
 *  room sees the same door; walk into it → travel (reuse Doors.go / the proven travel spine).
 *  Destinations: any WORLD, or "to a dreamer" (resolves to the scape that friend is in right now).
 *
 * Mount:  Portals.mount({ THREE, scene, current, worlds, peers, getPos, send, travel, name, toast })
 *   THREE   - the r128 global
 *   scene   - where portal meshes are added
 *   current - this scape's key (so we only render portals tagged for this scape)
 *   worlds  - [{key,url,label}]  (Doors.WORLDS)
 *   peers   - fn -> peers map (each peer .name + .scene) for "portal to a dreamer"
 *   getPos  - fn -> player world pos {x,y,z} (camera or dolly) for step-through detection
 *   send    - fn(action, objectData) -> Net.buildObjectSync sender
 *   travel  - fn(dest{url,key,label}) -> navigate (wire to Doors.go)
 *   name    - my display name
 * Feed inbound object-sync:  P.onObject({action, objectData})  (kind:'portal' for this scape)
 * Each frame:  P.update()   (spins rings + checks step-through)
 *
 * Pure helpers (portalData/reached/destLabel) are node-testable: `node portals.js`.
 */
(function (root) {
  'use strict';

  // ── pure helpers (no DOM/THREE) ──
  // Build a normalized, validated portal record. Returns null if it has no real destination.
  function portalData(o){
    o = o || {};
    var d = o.dest || {};
    if (!d.url && !d.key) return null;
    var pos = o.pos || [0,0,0];
    return {
      id: o.id || ('portal-' + (o.seed || '') + '-' + Math.floor((o.n||0))),
      kind: 'portal',
      scape: o.scape || '',
      dest: { type: d.type || 'world', key: d.key || '', url: d.url || '', label: d.label || (d.key || 'a world') },
      pos: [ +pos[0]||0, +pos[1]||0, +pos[2]||0 ],
      rot: +o.rot || 0,
      by: (o.by || 'a dreamer').slice(0, 40)
    };
  }
  // has the player reached the portal mouth? (full-3D distance, default radius 1.5m)
  function reached(playerPos, portalPos, r){
    if (!playerPos || !portalPos) return false;
    var dx = (playerPos.x||0) - portalPos[0], dy = (playerPos.y||0) - portalPos[1], dz = (playerPos.z||0) - portalPos[2];
    return (dx*dx + dy*dy + dz*dz) <= (r||1.5) * (r||1.5);
  }
  function destLabel(dest){ if (!dest) return 'a world'; return dest.type === 'peer' ? ('🫂 ' + dest.label) : dest.label; }
  // step-through debounce: given whether the player is inside the radius and whether this portal is
  // currently "blocked" (armed), decide {travel, blocked'}. A portal is born blocked, so standing in
  // it at birth never travels; you must leave (clears block) then re-enter (travels, re-blocks).
  function stepDecision(inside, blocked){
    if (!inside) return { travel: false, blocked: false };   // out of range -> disarm
    if (blocked)  return { travel: false, blocked: true  };   // inside but armed -> wait
    return { travel: true, blocked: true };                   // fresh entry -> travel + re-arm
  }

  // ── browser mount ──
  function mount(opts){
    opts = opts || {};
    var THREE = opts.THREE || root.THREE;
    var scene = opts.scene, current = opts.current || '';
    var worlds = opts.worlds || (root.Doors && root.Doors.WORLDS) || [];
    var peers = opts.peers || function(){ return {}; };
    var getPos = opts.getPos || function(){ return null; };
    var send = opts.send || function(){};
    var travel = opts.travel || function(){};
    var myName = opts.name || 'a dreamer';
    var toast = opts.toast || function(m){ try { console.log('[portals]', m); } catch(e){} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var byId = {};            // id -> {data, group}
    var cooldownUntilLeave = {};   // id -> bool: armed (true) until the player leaves the radius, so a
                                   // portal NEVER fires on the frame it appears (placer standing in it,
                                   // or a remote portal materializing on top of a peer). Fires only on
                                   // a real leave-then-re-enter.
    var seed = Math.random().toString(36).slice(2, 7);
    var n = 0;

    function worldByKey(k){ for (var i=0;i<worlds.length;i++){ if (worlds[i].key===k) return worlds[i]; } return null; }

    // ── the portal mesh: a glowing ring (the mask frame) + a rendering-screen plane ──
    function screenTexture(data){
      var c = document.createElement('canvas'); c.width = c.height = 256;
      var g = c.getContext('2d');
      var grd = g.createRadialGradient(128,128,10, 128,128,150);
      grd.addColorStop(0, data.dest.type==='peer' ? '#1b3a55' : '#241046');
      grd.addColorStop(1, '#05060c');
      g.fillStyle = grd; g.fillRect(0,0,256,256);
      g.font = '90px serif'; g.textAlign='center'; g.textBaseline='middle';
      var glyph = (data.dest.label.match(/^\s*(\p{Emoji}|.)/u) || [,'🌀'])[1] || '🌀';
      g.fillText(glyph, 128, 110);
      g.fillStyle = '#cfe9ff'; g.font = 'bold 20px system-ui,sans-serif';
      g.fillText(destLabel(data.dest).replace(/^\S+\s/,'').slice(0,16), 128, 186);
      g.fillStyle = '#8fb6d8'; g.font = '13px system-ui,sans-serif';
      g.fillText('by ' + data.by, 128, 214);
      var t = new THREE.Texture(c); t.needsUpdate = true; return t;
    }
    function build(data){
      var grp = new THREE.Group();
      grp.position.set(data.pos[0], data.pos[1], data.pos[2]);
      grp.rotation.y = data.rot;
      var ringMat = new THREE.MeshBasicMaterial({ color: data.dest.type==='peer'? 0x6fd8ff : 0xa06bff });
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 14, 40), ringMat);
      grp.add(ring);
      var screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 1.55),
        new THREE.MeshBasicMaterial({ map: screenTexture(data), transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
      screen.position.z = -0.02; grp.add(screen);
      grp.userData.portal = data; grp.userData.ring = ring;
      grp.userData.id = data.id; grp.userData.grab = true;   // grabbable: point + grip to REPOSITION the door
      scene.add(grp);
      return grp;
    }
    function add(data){
      if (!data || data.scape !== current) return;
      if (byId[data.id]) return;
      byId[data.id] = { data: data, group: build(data) };
      cooldownUntilLeave[data.id] = true;   // armed: must leave-then-re-enter to travel (no birth-frame trigger)
    }

    // ── place a portal at the player's feet, facing the destination question ──
    function place(dest){
      var p = getPos() || { x:0, y:0, z:0 };
      var data = portalData({ scape: current, dest: dest, pos: [p.x, (p.y||0), p.z], rot: 0, by: myName, seed: seed, n: ++n });
      if (!data) return;
      add(data);
      try { send('add', data); } catch(e){}
      if (root.Chime) root.Chime.ping();
      toast('🚪 portal to ' + destLabel(data.dest) + ' — anyone can step through');
      panel.classList.remove('show');
    }
    function onObject(m){
      if (!m || !m.objectData) return false;
      var od = m.objectData;
      // claim portal messages by kind OR by id-prefix (a grab 'update' carries {id,pos} but no kind)
      if (od.kind !== 'portal' && !(od.id && od.id.indexOf('portal-') === 0)) return false;
      if (m.action === 'remove'){ var e = byId[od.id]; if (e){ scene.remove(e.group); delete byId[od.id]; } return true; }
      if (m.action === 'update' && byId[od.id]){                       // a peer (or we) repositioned this door
        var g = byId[od.id]; if (od.pos && g.group.parent === scene){ g.group.position.set(+od.pos[0]||0, +od.pos[1]||0, +od.pos[2]||0); g.data.pos = [+od.pos[0]||0, +od.pos[1]||0, +od.pos[2]||0]; }
        return true;
      }
      add(od);
      return true;
    }

    // ── step-through detection + ring shimmer ──
    function update(){
      var pos = getPos();
      for (var id in byId){
        var e = byId[id]; if (!e) continue;
        if (e.group.userData.ring) e.group.userData.ring.rotation.z += 0.01;
        if (!pos) continue;
        if (e.group.parent !== scene) continue;   // held/being-moved (reparented to a hand) -> no travel
        var gp = e.group.position;                 // live ring position (== world; group is a scene child)
        var inside = reached(pos, [gp.x, gp.y, gp.z], 1.5);
        var dec = stepDecision(inside, !!cooldownUntilLeave[id]);
        cooldownUntilLeave[id] = dec.blocked;
        if (dec.travel){
          var dest = e.data.dest;
          if (dest.url && dest.key !== current){ travel(dest); }
          else toast('🚪 ' + destLabel(dest) + ' — you are already here');
        }
      }
    }

    // ── the place-a-portal UI ──
    var css = document.createElement('style');
    css.textContent = [
      '#wt-portal-b{position:fixed;right:150px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#ff8fd8,#a04fb0);',
        'color:#fff;border:2px solid #ffd0f0;border-radius:11px;font-size:14px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #5a1e4a;}',
      '#wt-portal-b:active{transform:translateY(3px);box-shadow:0 0 0 #5a1e4a;}',
      '#wt-portal-p{position:fixed;right:14px;top:54px;z-index:46;display:none;width:min(86vw,300px);max-height:70vh;overflow:auto;',
        'background:rgba(14,8,20,.96);border:1px solid rgba(255,143,216,.45);border-radius:13px;padding:11px;',
        'font-family:system-ui,sans-serif;color:#fde9f7;box-shadow:0 14px 44px rgba(0,0,0,.6);}',
      '#wt-portal-p.show{display:block;}',
      '#wt-portal-p h4{margin:0 0 4px;font-size:12px;color:#ffb0e6;letter-spacing:1px;}',
      '#wt-portal-p .sub{font-size:10px;color:#c98fb6;margin:0 0 8px;}',
      '#wt-portal-p .d{display:flex;align-items:center;gap:8px;padding:9px 8px;border-radius:9px;cursor:pointer;font-size:14px;border:1px solid transparent;}',
      '#wt-portal-p .d:active{background:rgba(255,143,216,.18);}',
      '#wt-portal-p .d .lbl{flex:1;}',
      '#wt-portal-p .d .pop{font-size:11px;color:#9effa0;}'
    ].join('');
    document.head.appendChild(css);
    var btn = document.createElement('div'); btn.id='wt-portal-b'; btn.textContent='🚪'; btn.title='place a portal others can step through';
    var panel = document.createElement('div'); panel.id='wt-portal-p';
    document.body.appendChild(btn); document.body.appendChild(panel);

    function render(){
      var ps = peers() || {};
      var html = '<h4>🚪 PLACE A PORTAL</h4><div class="sub">a door at your feet — anyone can step through. make one to your friend.</div>';
      // portals to dreamers present right now (the social heart)
      var names = {};
      for (var pid in ps){ var pe = ps[pid]; if (pe && pe.name && pe.scene){ names[pe.name] = pe.scene; } }
      var hasPeers = false;
      for (var nm in names){ hasPeers = true; break; }
      if (hasPeers){
        html += '<div class="sub" style="color:#9fe6ff">to a dreamer →</div>';
        for (var who in names){
          var sc = names[who]; var w = worldByKey(sc); if (!w || sc === current) continue;
          html += '<div class="d" data-type="peer" data-key="'+sc+'" data-url="'+w.url+'" data-label="'+who+'">' +
            '<span class="lbl">🫂 to <b>'+(''+who).replace(/[<>]/g,'')+'</b></span><span class="pop">'+w.label+'</span></div>';
        }
      }
      html += '<div class="sub" style="color:#9fe6ff;margin-top:6px">to a world →</div>';
      worlds.forEach(function(w){
        if (w.key === current) return;
        html += '<div class="d" data-type="world" data-key="'+w.key+'" data-url="'+w.url+'" data-label="'+w.label+'">' +
          '<span class="lbl">'+w.label+'</span></div>';
      });
      panel.innerHTML = html;
      Array.prototype.forEach.call(panel.querySelectorAll('.d'), function(el){
        el.addEventListener('click', function(){
          place({ type: el.dataset.type, key: el.dataset.key, url: el.dataset.url, label: el.dataset.label });
        });
      });
    }
    btn.addEventListener('click', function(){ var s=!panel.classList.contains('show'); panel.classList.toggle('show', s); if (s) render(); });

    // the ring groups, for the hand system to point at + grab (handbeam targets + grab grabbables)
    function groups(){ var a=[]; for (var id in byId){ if (byId[id]) a.push(byId[id].group); } return a; }
    // resolve a grabbed root back to its portal id (grab idOf seam)
    function idOf(o){ while (o){ if (o.userData && o.userData.portal) return o.userData.id; o = o.parent; } return null; }
    return { place: place, onObject: onObject, update: update, add: add, groups: groups, idOf: idOf, count: function(){ var k=0; for (var i in byId) k++; return k; }, btn: btn };
  }

  var API = { mount: mount, portalData: portalData, reached: reached, destLabel: destLabel, stepDecision: stepDecision };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Portals = API;

  // ── self-test (node): `node portals.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var d = portalData({ scape:'ballroom', dest:{type:'world',key:'dojo',url:'/dojo/',label:'🥋 Dojo'}, pos:[1,0,2], by:'June', seed:'ab', n:3 });
    assert.strictEqual(d.kind, 'portal'); assert.strictEqual(d.scape, 'ballroom');
    assert.strictEqual(d.dest.url, '/dojo/'); assert.deepStrictEqual(d.pos, [1,0,2]);
    assert.ok(d.id.indexOf('portal-') === 0);
    assert.strictEqual(portalData({ dest:{} }), null);                 // no destination -> null
    assert.ok(reached({x:1,y:0,z:2}, [1,0,2], 1.5));                   // standing in it
    assert.ok(reached({x:2,y:0,z:2}, [1,0,2], 1.5));                   // 1m away, within 1.5
    assert.ok(!reached({x:5,y:0,z:2}, [1,0,2], 1.5));                  // 4m away, outside
    assert.ok(!reached(null, [1,0,2]));
    assert.match(destLabel({type:'peer',label:'June'}), /🫂 June/);
    assert.strictEqual(destLabel({type:'world',label:'🥋 Dojo'}), '🥋 Dojo');
    // step-through debounce: born blocked -> no birth-frame travel; leave then re-enter -> one travel
    var blocked = true;                                                  // add() arms it
    var s1 = stepDecision(true, blocked);  blocked = s1.blocked;         // standing in it at birth
    assert.strictEqual(s1.travel, false);  assert.strictEqual(blocked, true);   // NO instant teleport
    var s2 = stepDecision(false, blocked); blocked = s2.blocked;         // walk out
    assert.strictEqual(s2.travel, false);  assert.strictEqual(blocked, false);  // disarmed
    var s3 = stepDecision(true, blocked);  blocked = s3.blocked;         // walk back in
    assert.strictEqual(s3.travel, true);   assert.strictEqual(blocked, true);   // fires once, re-armed
    var s4 = stepDecision(true, blocked);                                // still standing inside
    assert.strictEqual(s4.travel, false);                               // does NOT re-fire every frame
    console.log('portals self-test: 14/14 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
