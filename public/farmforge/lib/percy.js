/* percy.js — Percy perception targeting (roadmap #5; wires the Council into the scapes).
 * Tap 🐝, then tap an object: Percy (the perception scout) NAMES what he sees (kind + id +
 * where) and offers to log an upgrade wish into the REAL wishlist (-> BOOP). Honest: Percy is
 * a canned theatrical NPC (CLAUDE.md), so it's real object metadata + a canned insight + the
 * real /api/wishlist. Default-on for scapes with objects.
 *   Percy.mount(THREE, { scene, camera, domElement, scape, toast })
 */
(function (root) {
  'use strict';
  var INSIGHTS = [
    'this one carries weight — worth an upgrade?',
    'freshly placed. it could grow.',
    'I see structure here others missed.',
    'a good anchor for the next layer.',
    'this wants a companion beside it.',
    'the field bends around this — sharpen it?'
  ];
  // pure: pick a deterministic insight (no per-frame randomness)
  function insightFor(n){ return INSIGHTS[((n % INSIGHTS.length) + INSIGHTS.length) % INSIGHTS.length]; }

  // pure (perception upgrade #5): a GROUNDED insight from real telemetry — retires the canned line
  // whenever data exists. Inputs: the object's own tri count, PerfScope's top offenders
  // [{name,tris,pct}], the live fps, and how many users share the space. Returns null when there is
  // no telemetry at all (caller falls back to the canned voice — honesty, not silence).
  function groundedInsight(name, tris, offenders, fps, userCount){
    var parts = [];
    if (tris > 0) parts.push(tris >= 1000 ? (Math.round(tris/100)/10 + 'k tris') : (tris + ' tris'));
    var off = null;
    for (var i = 0; i < (offenders || []).length; i++) if (offenders[i].name === name) { off = { rank: i+1, pct: offenders[i].pct }; break; }
    if (off) parts.push('#' + off.rank + ' heaviest in frame (' + off.pct.toFixed(0) + '% of the scene)' + (fps && fps < 45 ? ' — and we are at ' + Math.round(fps) + 'fps' : ''));
    else if (fps && fps < 30) parts.push('frame is struggling (' + Math.round(fps) + 'fps) but this one is not the cause');
    if (userCount > 1) parts.push(userCount + ' builders can see it');
    if (!parts.length) return null;
    var verdict = off ? (off.pct > 40 ? 'this is the object to simplify first.' : 'worth an LOD pass.')
      : (tris > 0 && tris < 500 ? 'light — decorate freely.' : 'carrying its weight fine.');
    return parts.join(' · ') + ' — ' + verdict;
  }
  // pure: describe an object from its userData (what Percy "names")
  function describe(ud, name){
    ud = ud || {};
    if (ud.dreamball) return { kind: 'dreamball', id: ud.id || '?' };
    if (ud.skyMedia) return { kind: 'sky-media (layer ' + ((ud.layer|0)+1) + ')', id: ud.id || 'media' };
    if (ud.oracle)   return { kind: 'the Oracle (Alethia)', id: 'alethia' };
    if (ud.type)     return { kind: ud.type + ' block', id: ud.id || ud.netId || '?' };
    if (ud.id)       return { kind: 'object', id: ud.id };
    return { kind: (name || 'something'), id: '?' };
  }

  function mount(THREE, opts){
    opts = opts || {};
    if (typeof document === 'undefined' || !THREE) return null;
    var scene = opts.scene, camera = opts.camera, dom = opts.domElement;
    var scape = opts.scape || 'scape', toast = opts.toast || function(){};
    if (!scene || !camera) return null;
    var seen = 0;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-percy-b{position:fixed;right:158px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#ffe08a,#e0a81f);',
        'color:#2a1d04;border:2px solid #fff0bf;border-radius:11px;font-size:14px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #7a5510;}',
      '#wt-percy-b.arm{background:linear-gradient(#9effa0,#2bd04f);color:#053316;box-shadow:0 3px 0 #14702a;}',
      '#wt-percy-b:active{transform:translateY(3px);box-shadow:0 0 0 #7a5510;}',
      '#wt-percy-p{position:fixed;right:14px;top:54px;z-index:46;display:none;width:min(86vw,300px);',
        'background:rgba(22,18,6,.95);border:1px solid rgba(255,216,106,.5);border-radius:13px;padding:12px;',
        'font-family:system-ui,sans-serif;color:#f3ead2;box-shadow:0 14px 44px rgba(0,0,0,.6);}',
      '#wt-percy-p.show{display:block;}',
      '#wt-percy-p b{color:#ffe9a6;} #wt-percy-p .ins{font-style:italic;color:#ffd86a;margin:8px 0;}',
      '#wt-percy-p .acts{display:flex;gap:6px;margin-top:6px;}',
      '#wt-percy-p button{flex:1;border-radius:9px;padding:9px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #5a4a22;background:#241f12;color:#ffe9a6;}',
      '#wt-percy-p #wt-percy-wish{background:linear-gradient(#ffe08a,#e0a81f);color:#2a1d04;border:none;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-percy-b'; btn.textContent = '🐝'; btn.title = 'Percy: tap, then tap an object to perceive it';
    var panel = document.createElement('div'); panel.id = 'wt-percy-p';
    document.body.appendChild(btn); document.body.appendChild(panel);

    var armed = false, ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), last = null;
    function setArm(on){ armed = on; btn.classList.toggle('arm', on); if (on) toast('🐝 Percy is looking — tap an object'); }
    btn.addEventListener('click', function(){ setArm(!armed); });

    dom && dom.addEventListener('pointerdown', function(e){
      if (!armed) return;
      var rect = dom.getBoundingClientRect();
      v2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      v2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(v2, camera);
      var hits = ray.intersectObjects(scene.children, true);
      var obj = null;
      for (var i = 0; i < hits.length; i++){ var o = hits[i].object; // walk up to a meaningful owner
        while (o && o.parent && !(o.userData && (o.userData.id || o.userData.dreamball || o.userData.skyMedia || o.userData.type || o.userData.oracle))) o = o.parent;
        if (o && o.userData && (o.userData.id || o.userData.dreamball || o.userData.skyMedia || o.userData.type || o.userData.oracle)) { obj = o; break; }
      }
      setArm(false);
      if (!obj){ toast('🐝 Percy sees only open space there'); return; }
      var d = describe(obj.userData, obj.name), p = obj.getWorldPosition(new THREE.Vector3());
      // GROUNDED insight when telemetry exists (perception #5): the object's real tri count +
      // PerfScope offender rank + fps + who's here — canned voice only as the no-data fallback.
      var tris = 0; try { obj.traverse(function(c){ if (c.isMesh && c.geometry){ var g=c.geometry; var t=g.index?g.index.count/3:(g.attributes&&g.attributes.position?g.attributes.position.count/3:0); tris += (c.isInstancedMesh&&c.count)?t*c.count:t; } }); } catch(_){ }
      var sc = root.__perfscope || null, ctx = root.__percyCtx && root.__percyCtx.last ? root.__percyCtx.last() : null;
      var ins = groundedInsight(obj.name || (obj.geometry && obj.geometry.type) || 'unnamed', Math.round(tris),
        (sc && sc.offenders) || [], (sc && sc.fps) || 0, (ctx && ctx.users) ? ctx.users.length + 1 : 1) || insightFor(seen++);
      last = { kind: d.kind, id: d.id, pos: [p.x, p.y, p.z], insight: ins };
      panel.innerHTML = '<div>🐝 <b>Percy perceives</b></div>' +
        '<div style="margin-top:6px">' + d.kind + ' · <span style="opacity:.7">' + d.id + '</span></div>' +
        '<div style="font-size:11px;color:#9c906f">at ' + p.x.toFixed(1) + ', ' + p.y.toFixed(1) + ', ' + p.z.toFixed(1) + '</div>' +
        '<div class="ins">"' + ins + '"</div>' +
        '<div class="acts"><button id="wt-percy-wish">📌 wish this upgrade</button><button id="wt-percy-x">close</button></div>';
      panel.classList.add('show');
      panel.querySelector('#wt-percy-x').addEventListener('click', function(){ panel.classList.remove('show'); });
      panel.querySelector('#wt-percy-wish').addEventListener('click', wish);
    });

    function wish(){
      if (!last) return;
      var text = '[percy·' + scape + '] perceived ' + last.kind + ' (' + last.id + ') — ' + last.insight;
      fetch('/api/wishlist', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ agent:'percy', source:'percy-target-'+scape, text:text, priority:3 }) })
        .then(function(r){ return r.json(); }).then(function(j){ toast(j && j.deduped ? '🐝 already on the board — raised it' : '🐝 Percy logged a wish'); panel.classList.remove('show'); })
        .catch(function(){ toast('could not reach the board'); });
    }
    return { setArm: setArm, describe: describe };
  }

  var API = { mount: mount, insightFor: insightFor, describe: describe, groundedInsight: groundedInsight };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Percy = API;

  // self-test (node): `node percy.js`
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(describe({dreamball:true,id:'b1'}).kind, 'dreamball');
    assert.strictEqual(describe({type:'cube',id:'x'}).kind, 'cube block');
    assert.strictEqual(describe({skyMedia:true,layer:2}).kind, 'sky-media (layer 3)');
    assert.strictEqual(describe({}).kind, 'something');
    assert.strictEqual(typeof insightFor(0), 'string');
    assert.strictEqual(insightFor(0), insightFor(6));   // wraps deterministically
    // grounded insights (#5): real telemetry beats the canned line; no data → null (canned fallback)
    var g1 = groundedInsight('tower', 52000, [{name:'tower',tris:52000,pct:61}], 24, 3);
    assert.ok(/52k tris/.test(g1) && /#1 heaviest/.test(g1) && /61%/.test(g1) && /24fps/.test(g1) && /3 builders/.test(g1) && /simplify first/.test(g1), 'offender insight: ' + g1);
    var g2 = groundedInsight('pebble', 120, [{name:'tower',tris:52000,pct:61}], 60, 1);
    assert.ok(/120 tris/.test(g2) && /decorate freely/.test(g2), 'light-object insight: ' + g2);
    assert.strictEqual(groundedInsight('x', 0, [], 0, 1), null, 'no telemetry → null → canned fallback');
    console.log('percy self-test: 9/9 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
