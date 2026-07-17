/* termconsole.js — a grabbable 3D terminal console on the table (mirrors dreamballz.com/terminal).
 * Per Juna: "a mirror of the /terminal tab in the 3D scene on the table that I can grab and interact."
 *
 * HONEST WebGL/security split (plan 25 HW5): a LIVE terminal is an iframe to /devterm (a ROOT shell
 * behind basic-auth) — it CANNOT be textured onto a WebGL plane, and we must never weaken/proxy that
 * shell. So this is the grabbable ANCHOR: a sci-fi 3D console screen you pinch-grab + position (and
 * peers see it on the table, synced), and tapping/pointing it OPENS the real live terminal on the
 * dom-overlay layer (the existing devpanel /devterm panel; type via vrkeys in VR). The 3D face shows
 * a terminal aesthetic + a LIVE/OFF lamp — never the shell's pixels (that stays on dom-overlay).
 *
 *   var term = TermConsole.mount(THREE, { scene, camera(), position:[x,y,z], onOpen, toast, send, scape, name });
 *   term.hitObject(raycaster)  // point/click -> onOpen(); true if hit
 *   term.setOpen(bool) · term.onObject({action,objectData}) · term.update() · term.idOf/selectable · term.object
 *
 * Pure helper termId(self,n) is node-testable: `node termconsole.js`.
 */
(function (root) {
  'use strict';

  function termId(self, n){ return 'tc-' + (self || 'me') + '-' + (n || 0); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, camGet = opts.camera || function(){ return null; };
    var onOpen = opts.onOpen || function(){};
    var toast = opts.toast || function(m){ try { console.log('[termconsole]', m); } catch(e){} };
    var send = opts.send || function(){};
    var scape = opts.scape || '';
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var open = false, blink = 0, _t = 0;
    var id = termId((opts.selfId && opts.selfId()) || 'me', 1);

    // sci-fi terminal face on a canvas (green-on-black, prompt lines, blinking cursor)
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; var x = cv.getContext('2d');
    function drawFace(){
      x.fillStyle = '#04100a'; x.fillRect(0,0,512,320);
      x.strokeStyle = 'rgba(54,255,160,.35)'; x.lineWidth = 4; x.strokeRect(3,3,506,314);
      // scanlines
      x.fillStyle = 'rgba(54,255,160,.05)'; for (var sy=0;sy<320;sy+=4) x.fillRect(0,sy,512,2);
      x.fillStyle = '#36ffa0'; x.font = 'bold 22px ui-monospace,Menlo,monospace';
      x.fillText('🖥 XIBUDOJO · DEVTERM', 18, 34);
      x.fillStyle = open ? '#9effa0' : '#6a8299'; x.font = '15px ui-monospace,Menlo,monospace';
      var lines = open
        ? ['● LIVE — console open on your HUD', 'type in the panel · ⌨ vrkeys in VR', '', 'root@world-tree:~$ _']
        : ['$ the live root console', '$ tap / point to open it here', '$ grab me to move me on the table', '', 'root@world-tree:~$ _'];
      for (var i=0;i<lines.length;i++){
        var line = lines[i];
        if (i===lines.length-1 && blink<0.5) line = line.slice(0,-1);   // cursor blink on the prompt line
        x.fillText(line, 18, 78 + i*30);
      }
      // status lamp
      x.fillStyle = open ? '#36ffa0' : '#7a2233'; x.beginPath(); x.arc(486,28,9,0,Math.PI*2); x.fill();
      tex.needsUpdate = true;
    }
    var tex = new THREE.CanvasTexture(cv);

    // the grabbable 3D console
    var object = new THREE.Group(); object.name = 'termconsole';
    (function build(){
      var pos = opts.position || [-3.2,1.2,-2.6];
      object.position.set(pos[0],pos[1],pos[2]);
      var frame = new THREE.Mesh(new THREE.BoxGeometry(1.06,0.72,0.06), new THREE.MeshStandardMaterial({ color:0x0a1a12, metalness:0.5, roughness:0.4, emissive:0x052012, emissiveIntensity:0.5 }));
      object.add(frame);
      var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.96,0.6), new THREE.MeshBasicMaterial({ map:tex, side:THREE.DoubleSide })); screen.position.z = 0.035; object.add(screen);
      var stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.07,0.22,12), new THREE.MeshStandardMaterial({ color:0x123022 })); stand.position.y = -0.47; object.add(stand);
      object.userData = { term:true, id:id };
      scene.add(object);
    })();
    drawFace();

    function setOpen(b){ open = !!b; drawFace(); }
    function hitObject(raycaster){ if (!raycaster) return false; var h = raycaster.intersectObject(object, true); if (h && h.length){ onOpen(); setOpen(true); return true; } return false; }

    // peers see the console anchor on the table (NOT the shell — the dom-overlay terminal is per-user)
    try { send('add', { scape:scape, kind:'termconsole', id:id, pos:[object.position.x,object.position.y,object.position.z] }); } catch(e){}
    function onObject(m){
      if (!m || !m.objectData || m.objectData.kind !== 'termconsole') return false;
      var od = m.objectData;
      if (m.action === 'update' && od.id === id && od.pos){ /* my own echo */ return true; }
      // (peers' consoles could render here; MVP shows only the local one — kept honest + simple)
      return true;
    }

    var lastFace = 0;
    function update(){
      _t += 0.05; var nb = (_t % 1) ; if ((nb<0.5) !== (blink<0.5)){ blink = nb; lastFace = 0; } else blink = nb;
      // redraw the face only ~4x/sec (cursor blink) — never per-frame
      lastFace += 1; if (lastFace >= 15){ lastFace = 0; drawFace(); }
    }

    return {
      hitObject: hitObject, setOpen: setOpen, onObject: onObject, update: update, object: object,
      idOf: function(o){ while(o){ if (o.userData && o.userData.term) return o.userData.id; o = o.parent; } return null; },
      selectable: function(o){ while(o){ if (o.userData && o.userData.term) return true; o = o.parent; } return false; }
    };
  }

  var API = { mount: mount, termId: termId };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TermConsole = API;

  // ── self-test (node): `node termconsole.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(termId('abc', 1), 'tc-abc-1');
    assert.strictEqual(termId(null, 0), 'tc-me-0');
    assert.ok(termId('x', 2).indexOf('tc-') === 0);
    console.log('termconsole self-test: 3/3 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
