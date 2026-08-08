/* the-threshold.js — Page 1 of the Mirror/Hypersigil interface: a landing scape shown BEFORE
 * the-unconcealing.js's wizard. Not a form — a map. Shows the nine Mirror domains
 * (server/services/mirror.js DOMAINS, mirrored in the-mirror.js) as a constellation of nodes so a
 * new traveler sees the shape of the whole system before answering anything, per the standing UX
 * rule for this feature: lead with explanation, never open on a bare input field.
 * No 3D/engine dependency. Self-contained IIFE, own overlay, removed on close.
 * Entry point: openTheThreshold(). Start button hands off to window.openTheUnconcealing().
 */
(function () {
  'use strict';

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }

  // Same nine domains as server/services/mirror.js + the-mirror.js's DOMAINS — do not drift from
  // that list. Blurbs paraphrase rnd/PHASE0-CONTENT-FOUNDATIONS.md's own domain headers.
  var ASPECTS = [
    { key: 'origin', label: 'Origin', glyph: '🌱', blurb: 'The birth, culture, and formative stories that shaped you.' },
    { key: 'shadow', label: 'Shadow', glyph: '🌑', blurb: 'Fears, repeating patterns, the parts kept hidden from yourself.' },
    { key: 'polarities', label: 'Polarities', glyph: '⚖️', blurb: 'How you balance drive and receptivity, structure and flow.' },
    { key: 'vessel', label: 'Vessel', glyph: '🫀', blurb: 'The body’s own signals — vitality, embodiment, what it’s telling you.' },
    { key: 'flow', label: 'Flow', glyph: '🌊', blurb: 'Your real patterns and beliefs around money and worth.' },
    { key: 'fire', label: 'Fire', glyph: '🔥', blurb: 'What ignites your motivation and discipline — and what stalls it.' },
    { key: 'values', label: 'Values', glyph: '🧭', blurb: 'The gap between what you say matters and what you actually live.' },
    { key: 'capabilities', label: 'Capabilities', glyph: '🛠', blurb: 'Skills you have, skills you’re drawn to, what others notice in you.' },
    { key: 'telos', label: 'Telos', glyph: '✶', blurb: 'The unspoken dream underneath everything — your project’s scope, made personal.' }
  ];

  var MAP_SIZE = 280;

  function nodePositions() {
    var cx = MAP_SIZE / 2, cy = MAP_SIZE / 2, r = MAP_SIZE * 0.38;
    return ASPECTS.map(function (a, i) {
      var angle = (i / ASPECTS.length) * Math.PI * 2 - Math.PI / 2;
      return { key: a.key, x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
    });
  }

  function drawLattice(canvas, positions, activeKey) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var cx = MAP_SIZE / 2, cy = MAP_SIZE / 2;
    ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
    ctx.strokeStyle = 'rgba(167,139,250,0.22)';
    ctx.lineWidth = 1;
    positions.forEach(function (p) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(167,139,250,0.35)';
    ctx.beginPath();
    positions.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245,190,79,0.7)'; ctx.fill();
    positions.forEach(function (p) {
      var isActive = p.key === activeKey;
      ctx.beginPath(); ctx.arc(p.x, p.y, isActive ? 10 : 7, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? 'rgba(245,190,79,0.9)' : 'rgba(167,139,250,0.55)';
      ctx.fill();
      ctx.strokeStyle = isActive ? '#F5BE4F' : 'rgba(236,230,255,0.4)';
      ctx.lineWidth = 1.5; ctx.stroke();
    });
  }

  function openTheThreshold() {
    var prior = document.getElementById('the-threshold-veil');
    if (prior) prior.remove();

    var state = { active: null };
    var positions = nodePositions();

    var veil = document.createElement('div');
    veil.id = 'the-threshold-veil';
    veil.style.cssText = 'position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; padding:16px; ' +
      'background:radial-gradient(120% 90% at 50% 0%, rgba(36,26,85,0.96), rgba(18,12,42,0.98)); backdrop-filter:blur(8px);';
    veil.innerHTML =
      '<div class="glass-panel" style="width:460px; max-width:100%; max-height:92vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden;">' +
        '<div style="padding:20px 24px 8px; text-align:center;">' +
          '<p style="font-family:ui-monospace,Menlo,Consolas,monospace; font-size:0.62rem; letter-spacing:0.3em; text-transform:uppercase; color:#57E2CE; margin:0 0 10px;">Page 1 &middot; The Threshold</p>' +
          '<h2 style="margin:0 0 8px; font-size:1.3rem;">One system, nine aspects</h2>' +
          '<p style="margin:0; font-size:0.8rem; color:var(--text-muted); line-height:1.5;">This is the shape of what’s ahead — not a test, a map. Tap any aspect below to see what it holds before you cross.</p>' +
        '</div>' +
        '<div style="position:relative; width:' + MAP_SIZE + 'px; height:' + MAP_SIZE + 'px; margin:8px auto;">' +
          '<canvas id="tt-canvas" width="' + MAP_SIZE + '" height="' + MAP_SIZE + '"></canvas>' +
          '<div id="tt-nodes" style="position:absolute; inset:0;"></div>' +
        '</div>' +
        '<div id="tt-blurb" style="min-height:52px; padding:0 24px; text-align:center; font-size:0.78rem; color:var(--text-muted); line-height:1.5;">Tap an aspect to see what it holds.</div>' +
        '<div style="display:flex; gap:8px; justify-content:center; padding:18px 24px 22px;">' +
          '<button class="btn btn-secondary btn-sm" id="tt-skip">Not yet</button>' +
          '<button class="btn btn-primary glow-btn btn-sm" id="tt-start">Cross the Threshold →</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(veil);
    veil.addEventListener('click', function (e) { if (e.target === veil) veil.remove(); });

    var canvas = veil.querySelector('#tt-canvas');
    var nodesLayer = veil.querySelector('#tt-nodes');
    var blurb = veil.querySelector('#tt-blurb');

    positions.forEach(function (p) {
      var a = ASPECTS.filter(function (x) { return x.key === p.key; })[0];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', a.label);
      btn.title = a.label;
      btn.textContent = a.glyph;
      btn.style.cssText = 'position:absolute; left:' + (p.x - 15) + 'px; top:' + (p.y - 15) + 'px; width:30px; height:30px; ' +
        'border-radius:50%; border:none; background:transparent; cursor:pointer; font-size:0.95rem; ' +
        'display:flex; align-items:center; justify-content:center; line-height:1;';
      btn.addEventListener('click', function () {
        state.active = a.key;
        blurb.innerHTML = '<b style="color:var(--text-primary);">' + a.glyph + ' ' + esc(a.label) + '</b> — ' + esc(a.blurb) +
          '<br><button type="button" id="tt-guide" style="margin-top:8px; background:none; border:1px solid var(--border-color); border-radius:999px; padding:4px 12px; font-size:0.68rem; color:#57E2CE; cursor:pointer;">🔮 Ask the Guide</button>' +
          '<div id="tt-guide-reply" style="margin-top:8px; font-style:italic; color:var(--text-primary); display:none;"></div>';
        drawLattice(canvas, positions, state.active);
        var guideBtn = blurb.querySelector('#tt-guide');
        var guideReply = blurb.querySelector('#tt-guide-reply');
        guideBtn.addEventListener('click', function () {
          guideBtn.disabled = true; guideBtn.textContent = 'listening…';
          var prompt = 'A traveler is standing before the "' + a.label + '" aspect of their own Mirror, described as: "' + a.blurb + '". ' +
            'As the Threshold\'s guide, offer ONE short, warm invitation or reflective question (max 2 sentences) to help them enter this aspect. Do not diagnose or lecture.';
          fetch('/api/merlin/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: prompt }) })
            .then(function (r) { return r.json(); })
            .then(function (j) {
              guideReply.textContent = '🔮 ' + ((j && j.text) || 'The guide is quiet for now — try again shortly.');
              guideReply.style.display = 'block';
              guideBtn.style.display = 'none';
            })
            .catch(function () {
              guideReply.textContent = '🔮 The guide is quiet for now — try again shortly.';
              guideReply.style.display = 'block';
              guideBtn.style.display = 'none';
            });
        });
      });
      nodesLayer.appendChild(btn);
    });

    drawLattice(canvas, positions, null);

    veil.querySelector('#tt-skip').addEventListener('click', function () { veil.remove(); });
    veil.querySelector('#tt-start').addEventListener('click', function () {
      veil.remove();
      if (typeof window.openTheUnconcealing === 'function') window.openTheUnconcealing();
    });
  }

  window.openTheThreshold = openTheThreshold;

  // Direct link support: #the-threshold (registered in index.html's Router as an alias for the
  // dashboard view) auto-opens this landing scape once the dashboard settles.
  function maybeAutoOpen() {
    try {
      if (window.location.hash.replace('#', '') !== 'the-threshold') return;
      setTimeout(function () { try { openTheThreshold(); } catch (e) {} }, 400);
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybeAutoOpen);
  else maybeAutoOpen();
  window.addEventListener('hashchange', maybeAutoOpen);
})();
