/* seating.js — RT2 of the Round Table (plan 24): parametric seating, sit/stand, exclusive seats.
 * Builds the seat ring, lets a dreamer SIT (snap to the seat facing the centre) and STAND, and makes
 * each seat EXCLUSIVE for free by riding the proven room-object-claim/release verbs — claim a seat and
 * every peer sees it taken (coloured + named); release on stand/leave. "Each seat a perspective on the
 * central podium," as asked.
 *
 *   var seating = Seating.mount(THREE, {
 *     scene, dolly, setYaw(y), name, color, selfId(),
 *     sendClaim(uuid,color,name), sendRelease(uuid), toast,
 *     n, radius, seatY, centerY        // ring params (match the scape)
 *   });
 *   seating.hitSeat(raycaster) -> index or -1   · seating.sit(i) · seating.stand() · seating.toggleAt(i)
 *   seating.onClaim({uuid,id,color,name}) · seating.onRelease({uuid,id}) · seating.update() · seating.mySeat()
 *
 * Pure helpers seatTransforms / seatUuid / seatIndexOf are node-testable: `node seating.js`.
 */
(function (root) {
  'use strict';

  // pure: N seat transforms evenly around a ring, each FACING the centre (yaw points inward)
  function seatTransforms(n, radius, seatY){
    n = n||8; radius = radius||5.2; seatY = (seatY==null?0.45:seatY);
    var out = [];
    for (var i=0;i<n;i++){
      var a = i/n*Math.PI*2, x = Math.cos(a)*radius, z = Math.sin(a)*radius;
      // yaw so -Z (camera forward) points to the centre: face inward = atan2(x, z)
      out.push({ pos:[+x.toFixed(3), seatY, +z.toFixed(3)], yaw:+Math.atan2(x, z).toFixed(4) });
    }
    return out;
  }
  function seatUuid(i){ return 'rt-seat-' + i; }
  function seatIndexOf(uuid){ var m = /^rt-seat-(\d+)$/.exec(uuid||''); return m ? +m[1] : -1; }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, dolly = opts.dolly;
    var setYaw = opts.setYaw || function(){};
    var myName = opts.name || 'a dreamer', myColor = opts.color || '#6fd8ff';
    var selfId = opts.selfId || function(){ return null; };
    var sendClaim = opts.sendClaim || function(){};
    var sendRelease = opts.sendRelease || function(){};
    var toast = opts.toast || function(m){ try { console.log('[seating]', m); } catch(e){} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var N = opts.n||8, R = opts.radius||5.2, SY = (opts.seatY==null?0.45:opts.seatY), EYE = opts.eyeY||1.5;
    var xforms = seatTransforms(N, R, SY);
    var occupied = {};   // index -> { id, color, name } (a peer or me)
    var mine = -1;

    // build the ring (cushion + back-ring + a name label per seat)
    var group = new THREE.Group(); group.name = 'seating'; scene.add(group);
    var seats = [];
    for (var i=0;i<N;i++){
      var t = xforms[i], g = new THREE.Group(); g.position.set(t.pos[0], t.pos[1], t.pos[2]);
      var cushion = new THREE.Mesh(new THREE.CylinderGeometry(.34,.38,.14,20), new THREE.MeshStandardMaterial({ color:0x1c2c3a, metalness:.2, roughness:.7 }));
      var back = new THREE.Mesh(new THREE.TorusGeometry(.32,.04,8,20), new THREE.MeshBasicMaterial({ color:0x6fd8ff, transparent:true, opacity:.5 })); back.position.y=.02; back.rotation.x=Math.PI/2;
      g.add(cushion); g.add(back);
      g.userData = { seat:true, index:i, cushion:cushion, back:back, label:null };
      group.add(g); seats.push(g);
    }

    function label(idx, name, color){
      var s = seats[idx]; if (!s) return;
      if (s.userData.label){ s.remove(s.userData.label); s.userData.label = null; }
      if (!name) return;
      var cv = document.createElement('canvas'); cv.width=256; cv.height=64; var x=cv.getContext('2d');
      x.fillStyle='rgba(8,14,26,.7)'; x.fillRect(0,0,256,64); x.fillStyle=color||'#9effa0'; x.font='bold 26px system-ui'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(String(name).slice(0,14),128,32);
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(cv), transparent:true, depthTest:false })); spr.scale.set(1.1,.28,1); spr.position.y=1.0;
      s.add(spr); s.userData.label = spr;
    }
    function paint(idx){
      var s = seats[idx]; if (!s) return; var o = occupied[idx];
      var c = o ? new THREE.Color(o.color||'#6fd8ff') : new THREE.Color(0x1c2c3a);
      s.userData.cushion.material.color.copy(c);
      s.userData.cushion.material.emissive = o ? c.clone().multiplyScalar(0.4) : new THREE.Color(0x000000);
      s.userData.back.material.opacity = o ? 0.9 : 0.5;
      label(idx, o ? o.name : null, o ? o.color : null);
    }

    function hitSeat(raycaster){
      if (!raycaster) return -1;
      // intersect ONLY the cushion meshes — never the label Sprites (Sprite.raycast needs
      // raycaster.camera, which the manual VR controller ray doesn't set -> would error).
      var cushions = []; for (var k=0;k<seats.length;k++) cushions.push(seats[k].userData.cushion);
      var hit = raycaster.intersectObjects(cushions, false);
      for (var j=0;j<hit.length;j++){ var ob=hit[j].object; while(ob){ if (ob.userData && ob.userData.seat) return ob.userData.index; ob=ob.parent; } }
      return -1;
    }

    function snap(idx){ var t = xforms[idx]; if (!t || !dolly) return;
      dolly.position.set(t.pos[0], EYE, t.pos[2]); setYaw(t.yaw); }   // sit: at the seat, eye height, facing centre

    function sit(i){
      if (i<0 || i>=N) return;
      var o = occupied[i]; var me = selfId();
      if (o && o.id !== me && o.id !== 'me'){ toast('🪑 that seat is taken by '+(o.name||'someone')); return; }
      if (mine >= 0 && mine !== i){ releaseMine(); }
      occupied[i] = { id: me || 'me', color: myColor, name: myName }; mine = i; paint(i);
      snap(i); try { sendClaim(seatUuid(i), myColor, myName); } catch(e){}
      if (root.Chime) root.Chime.ping(); toast('🪑 you took a seat at the table');
    }
    function releaseMine(){ if (mine<0) return; var i=mine; delete occupied[i]; mine=-1; paint(i); try { sendRelease(seatUuid(i)); } catch(e){} }
    function stand(){ if (mine<0){ toast('you are not seated'); return; } releaseMine(); toast('🪑 you stood up'); }
    function toggleAt(i){ if (i===mine) stand(); else sit(i); }

    function onClaim(m){ var i = seatIndexOf(m && m.uuid); if (i<0) return; if (m.id===selfId()) return;   // my own echo
      occupied[i] = { id:m.id, color:m.color||'#6fd8ff', name:m.name||'a dreamer' }; if (mine===i) mine=-1; paint(i); }
    function onRelease(m){ var i = seatIndexOf(m && m.uuid); if (i<0) return; if (occupied[i] && occupied[i].id===selfId() && mine===i) return; delete occupied[i]; paint(i); }
    // CA10: the server denied my claim — someone was already in that seat. Stand back up.
    function onDenied(m){ var i = seatIndexOf(m && m.uuid); if (i<0) return; if (mine===i){ delete occupied[i]; mine=-1; paint(i); try{ toast('🪑 that seat is taken — try another'); }catch(e){} } }

    return {
      hitSeat: hitSeat, sit: sit, stand: stand, toggleAt: toggleAt, onClaim: onClaim, onRelease: onRelease, onDenied: onDenied,
      mySeat: function(){ return mine; }, seats: seats, group: group,
      update: function(){}   // (reserved — labels are sprites, auto-billboard)
    };
  }

  var API = { mount: mount, seatTransforms: seatTransforms, seatUuid: seatUuid, seatIndexOf: seatIndexOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Seating = API;

  // ── self-test (node): `node seating.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var t = seatTransforms(8, 5.2, 0.45);
    assert.strictEqual(t.length, 8);
    assert.strictEqual(t[0].pos[1], 0.45);                                  // seatY
    assert.ok(Math.abs(Math.hypot(t[0].pos[0], t[0].pos[2]) - 5.2) < 0.01); // on the ring radius
    // seat 0 is at (R,0,0)-ish on +X; facing centre means yaw = atan2(x,z) = atan2(5.2,0) ≈ +π/2
    assert.ok(Math.abs(t[0].yaw - Math.PI/2) < 0.01);
    assert.notDeepStrictEqual(t[1].pos, t[2].pos);                          // distinct seats
    assert.strictEqual(seatUuid(3), 'rt-seat-3');
    assert.strictEqual(seatIndexOf('rt-seat-5'), 5);
    assert.strictEqual(seatIndexOf('nope'), -1);
    assert.strictEqual(seatTransforms(0).length, 8);                        // 0 is falsy -> default 8 (no crash)
    assert.strictEqual(seatTransforms(5, 3).length, 5);                     // honors explicit n
    console.log('seating self-test: 10/10 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
