/* compass.js — the MUTUAL COMPASS: a radar that points the finder at every living thing, and lets
   them fly to it. Each target (Earth, XELA, Percy, the head scout, the quest) is a blip on a
   circular radar with a bearing + distance; clicking a blip glides the camera to it. This is the
   "find each other" system — the finder is no longer lost, and every NPC is one click away.
*/
(function () {
  'use strict';
  var T = null, canvas = null, panel = null, ctx = null;
  var RADAR_R = 70;
  var targets = [];
  var flyTimer = null;

  function cam() { return window.__dfCam; }
  function target() { return window.__dfTarget; }

  function resolveTargets() {
    targets = [];
    // Earth — the surface point under the camera (fly close to it)
    var S = window.SCALE;
    var t = target();
    if (t && t.pos) { var r = t.pos.length() || 1; targets.push({ id: 'earth', name: '🜨 Earth', size: S ? S.real.earth : null, pos: t.pos.clone().multiplyScalar(100 / r) }); }
    // XELA — the ship
    if (window.__xelaShip) targets.push({ id: 'xela', name: '🚀 XELA', size: S ? S.real.xela : null, pos: window.__xelaShip.position.clone() });
    // Percy — the splat head-ship
    if (window.DreamfieldSplats && window.DreamfieldSplats.get('percy')) targets.push({ id: 'percy', name: '🐝 Percy', size: S ? S.real.percy : null, pos: window.DreamfieldSplats.get('percy').group.position.clone() });
    // the head scout
    if (window.__dfScene) { var g = window.__dfScene.getObjectByName('fleet-avatars'); if (g && g.children[0]) targets.push({ id: 'scout', name: '⭐ ' + (g.children[0].name.slice(6) || 'scout'), size: S ? S.real.scout : null, pos: g.children[0].position.clone() }); }
    // the quest — the first drop
    if (window.__spatialMarkers && window.__spatialMarkers.get) { /* resolved via marker pos below */ }
  }

  function bearing(dist, angle) {
    // angle in radians from +X (right), convert to a compass point
    var deg = (angle * 180 / Math.PI + 360) % 360;
    var pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return pts[Math.round(deg / 45) % 8] + ' ' + Math.round(deg) + '°';
  }

  function draw() {
    if (!canvas || !ctx) return;
    var c = cam();
    if (!c) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // the radar ring
    ctx.strokeStyle = 'rgba(88,230,255,.35)'; ctx.beginPath(); ctx.arc(RADAR_R, RADAR_R, RADAR_R - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(88,230,255,.15)'; ctx.beginPath(); ctx.arc(RADAR_R, RADAR_R, (RADAR_R - 2) * 0.5, 0, Math.PI * 2); ctx.stroke();
    // the user (centre)
    ctx.fillStyle = '#9effa0'; ctx.beginPath(); ctx.arc(RADAR_R, RADAR_R, 3, 0, Math.PI * 2); ctx.fill();

    var fwd = new T.Vector3(); c.getWorldDirection(fwd);
    var right = new T.Vector3().crossVectors(fwd, c.up).normalize();
    var upv = new T.Vector3().crossVectors(right, fwd).normalize();
    var cpos = c.getWorldPosition(new T.Vector3());
    var maxDist = 0;
    targets.forEach(function (tg) { var d = tg.pos.distanceTo(cpos); if (d > maxDist) maxDist = d; });
    maxDist = Math.max(maxDist, 1);

    targets.forEach(function (tg) {
      var rel = tg.pos.clone().sub(cpos);
      var dx = rel.dot(right), dy = rel.dot(upv);
      var d = rel.length();
      var scale = Math.min(1, d / maxDist) * (RADAR_R - 12);
      var px = RADAR_R + (dx / (d || 1)) * scale;
      var py = RADAR_R - (dy / (d || 1)) * scale;
      // colour by kind
      ctx.fillStyle = tg.id === 'earth' ? '#9effa0' : (tg.id === 'xela' ? '#ffd700' : (tg.id === 'percy' ? '#58e6ff' : (tg.id === 'scout' ? '#b388ff' : '#ff8fb0')));
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(234,243,255,.85)'; ctx.font = '9px ui-monospace,monospace'; ctx.textAlign = 'center';
      ctx.fillText(tg.name, px, py - 7);
      ctx.fillStyle = 'rgba(159,176,200,.7)'; ctx.font = '8px ui-monospace,monospace';
      var km = window.SCALE ? window.SCALE.unitsToKm(d) : (d / 100 * 6371);
      var sizeTxt = (tg.size != null && window.SCALE) ? window.SCALE.formatSize(tg.size) : '';
      ctx.fillText((sizeTxt ? sizeTxt + ' · ' : '') + Math.round(km) + ' km', px, py + 15);
    });

    // clickable blips — store the hit areas for the click handler
    canvas._hits = targets.map(function (tg) {
      var rel = tg.pos.clone().sub(cpos);
      var dx = rel.dot(right), dy = rel.dot(upv);
      var d = rel.length();
      var scale = Math.min(1, d / maxDist) * (RADAR_R - 12);
      return { id: tg.id, px: RADAR_R + (dx / (d || 1)) * scale, py: RADAR_R - (dy / (d || 1)) * scale };
    });

    // the scale ladder readout — altitude above the surface + how big a unit is
    var altEl = document.getElementById('cm-alt');
    if (altEl && window.SCALE) {
      var altKm = window.SCALE.altitudeKm(cpos);
      var ladder = '1 unit = ' + Math.round(window.SCALE.KM_PER_UNIT) + ' km';
      altEl.textContent = (altKm >= 0 ? '▲ ' + Math.round(altKm).toLocaleString() + ' km up' : '● at surface') + '  ·  ' + ladder;
    }
  }

  function flyTo(tg) {
    var c = cam();
    if (!c || !tg || !tg.pos) return;
    var dir = tg.pos.clone().sub(c.getWorldPosition(new T.Vector3())).normalize();
    // arrive a little outside the target so it stays in view
    var arrive = tg.pos.clone().add(dir.multiplyScalar(-8));
    var look = tg.pos.clone();
    window.__glideTarget = { pos: arrive, look: look, until: Date.now() + 6000 };
    var btn = document.getElementById('cm-fly');
    if (btn) { btn.textContent = 'gliding to ' + tg.name + '…'; setTimeout(function () { if (btn) btn.textContent = '📡 find'; }, 1500); }
  }

  function click(e) {
    if (!canvas || !canvas._hits) return;
    var rect = canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * (canvas.width / rect.width);
    var y = (e.clientY - rect.top) * (canvas.height / rect.height);
    for (var i = 0; i < canvas._hits.length; i++) {
      var h = canvas._hits[i];
      if (Math.hypot(x - h.px, y - h.py) < 10) { var tg = targets[i]; if (tg) flyTo(tg); return; }
    }
  }

  function build() {
    if (panel) return;
    panel = document.createElement('div');
    panel.id = 'df-compass';
    panel.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483490;background:rgba(6,10,18,.88);border:1px solid #24405c;border-radius:12px;padding:8px;';
    var title = document.createElement('div');
    title.style.cssText = 'color:#e8c77e;font:700 10px ui-monospace,monospace;margin-bottom:4px;letter-spacing:.4px;text-align:center;';
    title.textContent = '📡 compass';
    panel.appendChild(title);
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = RADAR_R * 2;
    canvas.style.cssText = 'display:block;cursor:pointer;';
    canvas.addEventListener('click', click);
    panel.appendChild(canvas);
    var alt = document.createElement('div');
    alt.id = 'cm-alt';
    alt.style.cssText = 'margin-top:4px;text-align:center;color:#9fd0e8;font:9px ui-monospace,monospace;letter-spacing:.2px;';
    alt.textContent = '—';
    panel.appendChild(alt);
    var btn = document.createElement('button');
    btn.id = 'cm-fly';
    btn.textContent = '📡 find';
    btn.title = 'click a blip to fly to it';
    btn.style.cssText = 'margin-top:4px;width:100%;background:#16304a;border:1px solid #2a4a68;border-radius:6px;color:#9fd0e8;cursor:pointer;padding:4px;font:10px ui-monospace,monospace;';
    btn.addEventListener('click', function () { build(); });
    panel.appendChild(btn);
    document.body.appendChild(panel);
    ctx = canvas.getContext('2d');
    setInterval(function () { resolveTargets(); draw(); }, 1000);
  }

  function poll() {
    if (!window.__dfCam || !window.THREE) { setTimeout(poll, 800); return; }
    T = window.THREE;
    build();
    resolveTargets();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poll);
  else poll();
})();
