/* the-threshold.js — Page 1 of the Mirror/Hypersigil interface: a landing scape shown BEFORE
 * the-unconcealing.js's wizard. Not a form — a map. Shows the nine Mirror domains
 * (server/services/mirror.js DOMAINS, mirrored in the-mirror.js) as a constellation of nodes so a
 * new traveler sees the shape of the whole system before answering anything, per the standing UX
 * rule for this feature: lead with explanation, never open on a bare input field.
 *
 * Indicators are REAL, never invented (same ethos as dreamfield1's Compass — an honest "unforged"
 * beats a faked score): the ● / ○ ring per node and the header readout both come from the
 * traveler's own signed /api/mirror/list call (metadata only — domain + count, never ciphertext
 * content). No identity yet -> shown as UNSYNCED, not guessed.
 *
 * No 3D/engine dependency. Self-contained IIFE, own overlay, removed on close.
 * Entry point: openTheThreshold(). Start button hands off to window.openTheUnconcealing().
 */
(function () {
  'use strict';

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  var REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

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

  // progress 0..1 animates the constellation drawing itself in; reflectedSet marks which domains
  // already hold at least one real reflection (undefined = unknown/unsynced, drawn neutral).
  function drawLattice(canvas, positions, activeKey, progress, reflectedSet) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var cx = MAP_SIZE / 2, cy = MAP_SIZE / 2;
    var p = progress == null ? 1 : progress;
    ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
    ctx.strokeStyle = 'rgba(167,139,250,0.22)';
    ctx.lineWidth = 1;
    positions.forEach(function (pt) {
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + (pt.x - cx) * p, cy + (pt.y - cy) * p);
      ctx.stroke();
    });
    if (p > 0.35) {
      var ringP = Math.min(1, (p - 0.35) / 0.65);
      ctx.strokeStyle = 'rgba(167,139,250,0.35)';
      ctx.beginPath();
      var n = Math.max(1, Math.round(positions.length * ringP));
      for (var i = 0; i <= n && i < positions.length; i++) {
        var pt2 = positions[i % positions.length];
        if (i === 0) ctx.moveTo(pt2.x, pt2.y); else ctx.lineTo(pt2.x, pt2.y);
      }
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245,190,79,0.7)'; ctx.fill();
    positions.forEach(function (pt) {
      var x = cx + (pt.x - cx) * p, y = cy + (pt.y - cy) * p;
      var isActive = pt.key === activeKey;
      var reflected = reflectedSet && reflectedSet[pt.key];
      ctx.beginPath(); ctx.arc(x, y, isActive ? 10 : 7, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? 'rgba(245,190,79,0.9)' : (reflected ? 'rgba(87,226,206,0.5)' : 'rgba(167,139,250,0.45)');
      ctx.fill();
      ctx.strokeStyle = isActive ? '#F5BE4F' : (reflected ? '#57E2CE' : 'rgba(236,230,255,0.4)');
      ctx.lineWidth = reflected && !isActive ? 2 : 1.5;
      ctx.stroke();
    });
  }

  function drawStarfield(canvas, stars, t) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    stars.forEach(function (s) {
      var tw = REDUCE_MOTION ? s.base : s.base + Math.sin(t / 1000 * s.speed + s.phase) * 0.35;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(236,230,255,' + Math.max(0.05, tw) + ')';
      ctx.fill();
    });
  }

  // A returning traveler already crossed once — the page shouldn't greet them as brand new.
  // Public read only (GET /api/hypersigil/:name needs no signature), best-effort, silent on any miss.
  async function fetchExistingHypersigil() {
    try {
      if (!window.Identikey || !window.Identikey.mine) return null;
      var mine = await window.Identikey.mine();
      if (!mine || !mine.name) return null;
      var r = await fetch('/api/hypersigil/' + encodeURIComponent(mine.name));
      if (!r.ok) return null;
      var j = await r.json();
      return (j && j.success) ? j.hypersigil : null;
    } catch (e) { return null; }
  }

  // Best-effort, silent: no identity yet, or list fails -> undefined (drawn neutral, never guessed).
  async function fetchReflectedSet() {
    try {
      if (!window.Identikey || !window.Identikey.sign) return undefined;
      var signed = await window.Identikey.sign('list-mirror');
      if (!signed) return undefined;
      var r = await fetch('/api/mirror/list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) });
      var j = await r.json();
      if (!j || !j.success) return undefined;
      var set = {};
      (j.entries || []).forEach(function (e) { set[e.domain] = (set[e.domain] || 0) + 1; });
      return set;
    } catch (e) { return undefined; }
  }

  function ensureStyle() {
    if (document.getElementById('the-threshold-style')) return;
    var s = document.createElement('style');
    s.id = 'the-threshold-style';
    s.textContent =
      '@keyframes ttFadeUp{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:translateY(0);}}' +
      '.tt-node{transition:transform .15s ease;}' +
      '.tt-node:hover{transform:scale(1.18);}' +
      '.tt-node:focus-visible{outline:2px solid #57E2CE; outline-offset:2px;}' +
      (REDUCE_MOTION ? '' : '@keyframes ttGlow{0%,100%{filter:drop-shadow(0 0 2px rgba(167,139,250,.5));}50%{filter:drop-shadow(0 0 7px rgba(167,139,250,.9));}} .tt-node{animation:ttGlow 3.2s ease-in-out infinite;}');
    document.head.appendChild(s);
  }

  function openTheThreshold() {
    ensureStyle();
    var prior = document.getElementById('the-threshold-veil');
    if (prior) prior.remove();

    var state = { active: null, reflected: undefined, closed: false, returning: false };
    var positions = nodePositions();

    var veil = document.createElement('div');
    veil.id = 'the-threshold-veil';
    veil.setAttribute('role', 'dialog');
    veil.setAttribute('aria-modal', 'true');
    veil.setAttribute('aria-label', 'The Threshold — map of your Mirror aspects');
    veil.style.cssText = 'position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; padding:16px; ' +
      'background:radial-gradient(120% 90% at 50% 0%, rgba(36,26,85,0.96), rgba(18,12,42,0.98)); backdrop-filter:blur(8px); overflow:hidden;';
    veil.innerHTML =
      '<canvas id="tt-stars" style="position:absolute; inset:0; width:100%; height:100%;"></canvas>' +
      '<div class="glass-panel" style="position:relative; width:460px; max-width:100%; max-height:92vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden; animation:' + (REDUCE_MOTION ? 'none' : 'ttFadeUp .4s ease') + ';">' +
        '<div style="padding:18px 24px 8px;">' +
          '<div style="display:flex; justify-content:space-between; align-items:baseline; gap:10px; margin:0 0 10px;">' +
            '<span style="font-family:ui-monospace,Menlo,Consolas,monospace; font-size:0.6rem; letter-spacing:0.22em; text-transform:uppercase; color:#57E2CE;">Page 1 &middot; The Threshold</span>' +
            '<span id="tt-status" style="font-family:ui-monospace,Menlo,Consolas,monospace; font-size:0.6rem; letter-spacing:0.08em; color:var(--text-muted);">◉ calibrating…</span>' +
          '</div>' +
          '<h2 style="margin:0 0 8px; font-size:1.3rem; text-align:center;">One system, nine aspects</h2>' +
          '<p style="margin:0; font-size:0.8rem; color:var(--text-muted); line-height:1.5; text-align:center;">This is the shape of what’s ahead — not a test, a map. Tap any aspect below to see what it holds before you cross.</p>' +
        '</div>' +
        '<div style="position:relative; width:' + MAP_SIZE + 'px; height:' + MAP_SIZE + 'px; margin:8px auto;">' +
          '<canvas id="tt-canvas" width="' + MAP_SIZE + '" height="' + MAP_SIZE + '"></canvas>' +
          '<div id="tt-nodes" style="position:absolute; inset:0;"></div>' +
        '</div>' +
        '<div style="display:flex; justify-content:center; gap:14px; font-size:0.62rem; color:var(--text-muted); margin:0 0 4px;">' +
          '<span><span style="color:#57E2CE;">●</span> reflected</span>' +
          '<span><span style="color:#a78bfa;">○</span> open</span>' +
        '</div>' +
        '<div id="tt-blurb" style="min-height:52px; padding:0 24px; text-align:center; font-size:0.78rem; color:var(--text-muted); line-height:1.5;">Tap an aspect to see what it holds.</div>' +
        '<div style="display:flex; gap:8px; justify-content:center; padding:18px 24px 22px;">' +
          '<button class="btn btn-secondary btn-sm" id="tt-skip">Not yet</button>' +
          '<button class="btn btn-primary glow-btn btn-sm" id="tt-start">Cross the Threshold →</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(veil);

    function close() { state.closed = true; veil.remove(); }
    veil.addEventListener('click', function (e) { if (e.target === veil) close(); });

    // starfield — decorative only, cancels itself the moment the veil leaves the DOM
    var starsCanvas = veil.querySelector('#tt-stars');
    function sizeStars() { starsCanvas.width = veil.clientWidth; starsCanvas.height = veil.clientHeight; }
    sizeStars();
    var stars = [];
    for (var i = 0; i < 60; i++) {
      stars.push({ x: Math.random() * starsCanvas.width, y: Math.random() * starsCanvas.height, r: Math.random() * 1.2 + 0.3, base: Math.random() * 0.4 + 0.15, speed: Math.random() * 0.6 + 0.2, phase: Math.random() * Math.PI * 2 });
    }
    function starLoop(t) {
      if (state.closed || !document.body.contains(veil)) return;
      drawStarfield(starsCanvas, stars, t);
      if (!REDUCE_MOTION) requestAnimationFrame(starLoop);
    }
    requestAnimationFrame(starLoop);
    if (REDUCE_MOTION) drawStarfield(starsCanvas, stars, 0);

    var canvas = veil.querySelector('#tt-canvas');
    var nodesLayer = veil.querySelector('#tt-nodes');
    var blurb = veil.querySelector('#tt-blurb');
    var statusEl = veil.querySelector('#tt-status');

    function renderNode(a, p, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tt-node';
      btn.setAttribute('aria-label', a.label);
      btn.title = a.label;
      btn.textContent = a.glyph;
      btn.style.cssText = 'position:absolute; left:' + (p.x - 15) + 'px; top:' + (p.y - 15) + 'px; width:30px; height:30px; ' +
        'border-radius:50%; border:none; background:transparent; cursor:pointer; font-size:0.95rem; ' +
        'display:flex; align-items:center; justify-content:center; line-height:1; ' +
        (REDUCE_MOTION ? 'opacity:1; transition:transform .15s ease;' : 'opacity:0; transition:opacity .35s ease ' + (0.15 + index * 0.05) + 's, transform .15s ease;');
      if (!REDUCE_MOTION) requestAnimationFrame(function () { requestAnimationFrame(function () { btn.style.opacity = '1'; }); });
      btn.addEventListener('click', function () {
        state.active = a.key;
        var count = state.reflected && state.reflected[a.key];
        blurb.innerHTML = '<b style="color:var(--text-primary);">' + a.glyph + ' ' + esc(a.label) + '</b> — ' + esc(a.blurb) +
          (count ? '<div style="margin-top:4px; font-size:0.68rem; color:#57E2CE;">You’ve reflected here ' + count + (count === 1 ? ' time.' : ' times.') + '</div>' : '') +
          '<br><button type="button" id="tt-guide" style="margin-top:8px; background:none; border:1px solid var(--border-color); border-radius:999px; padding:4px 12px; font-size:0.68rem; color:#57E2CE; cursor:pointer;">🔮 Ask the Guide</button>' +
          '<div id="tt-guide-reply" style="margin-top:8px; font-style:italic; color:var(--text-primary); display:none;"></div>';
        drawLattice(canvas, positions, state.active, 1, state.reflected);
        var guideBtn = blurb.querySelector('#tt-guide');
        var guideReply = blurb.querySelector('#tt-guide-reply');
        guideBtn.addEventListener('click', function () {
          guideBtn.disabled = true; guideBtn.textContent = 'listening…';
          var prompt = 'A traveler is standing before the "' + a.label + '" aspect of their own Mirror, described as: "' + a.blurb + '". ' +
            'As the Threshold\'s guide, offer ONE short, warm invitation or reflective question (max 2 sentences) to help them enter this aspect. Do not diagnose or lecture.';
          fetch('/api/merlin/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: prompt }) })
            .then(function (r) { return r.json(); })
            .then(function (j) {
              // Unlike the chat tab, this asked for something SPECIFIC — a reflective question about the
              // aspect the traveler is standing in. Merlin's stored fallback is a generic capability blurb;
              // it does not answer this prompt at all, so labelling it would still put a non-answer in the
              // guide's mouth. When the live model is gone, the honest output is the quiet one.
              var quiet = 'The guide is quiet for now — try again shortly.';
              guideReply.textContent = '🔮 ' + ((j && !j.fallback && j.text) || quiet);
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
    }

    positions.forEach(function (p, i) {
      var a = ASPECTS.filter(function (x) { return x.key === p.key; })[0];
      renderNode(a, p, i);
    });

    // constellation draw-in
    if (REDUCE_MOTION) {
      drawLattice(canvas, positions, null, 1, undefined);
    } else {
      var start = null;
      function latticeLoop(t) {
        if (state.closed || !document.body.contains(veil)) return;
        if (start === null) start = t;
        var prog = Math.min(1, (t - start) / 650);
        drawLattice(canvas, positions, state.active, prog, state.reflected);
        if (prog < 1) requestAnimationFrame(latticeLoop);
      }
      requestAnimationFrame(latticeLoop);
    }

    fetchReflectedSet().then(function (set) {
      if (state.closed) return;
      state.reflected = set;
      drawLattice(canvas, positions, state.active, 1, set);
      if (!set) {
        statusEl.textContent = '○ unsynced';
        statusEl.title = 'Sign in with your IdentiKey to see which aspects you’ve already reflected on.';
      } else {
        var n = Object.keys(set).length;
        statusEl.textContent = '● ' + n + '/9 reflected';
      }
    });

    // One listener, driven by state — not two competing ones. A returning traveler flips
    // state.returning + the button's own label; the click handler just reads it at click time.
    veil.querySelector('#tt-skip').addEventListener('click', close);
    veil.querySelector('#tt-start').addEventListener('click', function () {
      close();
      if (state.returning && typeof window.openHypersigilEditor === 'function') window.openHypersigilEditor();
      else if (typeof window.openTheUnconcealing === 'function') window.openTheUnconcealing();
    });

    fetchExistingHypersigil().then(function (hs) {
      if (state.closed || !hs) return;
      state.returning = true;
      var sub = veil.querySelector('.glass-panel p');   // the "shape of what's ahead" line
      if (sub) sub.textContent = 'Welcome back, ' + hs.ren + '. Your map hasn’t changed shape — you have.';
      var startBtn = veil.querySelector('#tt-start');
      if (startBtn) startBtn.textContent = '✎ Refine your Hypersigil';
    });
  }

  window.openTheThreshold = openTheThreshold;

  // Single delegated listener, not one per open — avoids accumulating a document-level
  // keydown handler each time a stale veil gets force-removed on reopen rather than closed.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var v = document.getElementById('the-threshold-veil');
    if (v) v.remove();
  });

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
