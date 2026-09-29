/* dreamfield1-ui-fx.js — Animated transitions for Dreamfield1 UI.
 * Slide, fade, scale, spring animations for panels.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  /* ═══ EASING FUNCTIONS ═══ */
  var Easing = {
    easeOutCubic: function(t) { return 1 - Math.pow(1 - t, 3); },
    easeOutBack: function(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    easeOutElastic: function(t) { var c4 = (2 * Math.PI) / 3; return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1; },
    easeInOutQuad: function(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    spring: function(t) { return 1 + Math.pow(2, -10 * t) * Math.sin((t - .1) * 5 * Math.PI); }
  };

  /* ═══ ANIMATE ANY PROPERTY ═══ */
  function animate(el, props, duration, easing, onDone) {
    duration = duration || 300;
    easing = easing || Easing.easeOutCubic;
    var start = {};
    var from = {};
    Object.keys(props).forEach(function(key) {
      from[key] = parseFloat(el.style[key]) || 0;
      start[key] = from[key];
    });
    var startTime = Date.now();

    function tick() {
      var now = Date.now();
      var p = Math.min(1, (now - startTime) / duration);
      var e = easing(p);
      Object.keys(props).forEach(function(key) {
        var target = props[key];
        var val = start[key] + (target - start[key]) * e;
        el.style[key] = val + (key === 'opacity' ? '' : 'px');
      });
      if (p < 1) requestAnimationFrame(tick);
      else if (onDone) onDone();
    }
    tick();
  }

  /* ═══ PANEL TRANSITIONS ═══ */
  function slideIn(el, fromSide, duration) {
    fromSide = fromSide || 'bottom';
    duration = duration || 400;
    var W = window.innerWidth, H = window.innerHeight;
    var startX = 0, startY = 0;
    if (fromSide === 'left') startX = -el.offsetWidth;
    if (fromSide === 'right') startX = W;
    if (fromSide === 'top') startY = -el.offsetHeight;
    if (fromSide === 'bottom') startY = H;
    el.style.transform = 'translate(' + startX + 'px, ' + startY + 'px)';
    el.style.opacity = '0';
    animate(el, { opacity: 1 }, duration, Easing.easeOutBack);
    el.style.transition = 'transform ' + duration + 'ms cubic-bezier(0.34, 1.56, 0.64, 1)';
    el.style.transform = 'translate(0, 0)';
  }

  function slideOut(el, toSide, duration) {
    toSide = toSide || 'bottom';
    duration = duration || 300;
    var W = window.innerWidth, H = window.innerHeight;
    var endX = 0, endY = 0;
    if (toSide === 'left') endX = -el.offsetWidth;
    if (toSide === 'right') endX = W;
    if (toSide === 'top') endY = -el.offsetHeight;
    if (toSide === 'bottom') endY = H;
    el.style.transition = 'transform ' + duration + 'ms cubic-bezier(0.4, 0, 0.2, 1), opacity ' + duration + 'ms';
    el.style.transform = 'translate(' + endX + 'px, ' + endY + 'px)';
    el.style.opacity = '0';
    setTimeout(function() { el.style.display = 'none'; }, duration);
  }

  function scaleIn(el, duration) {
    duration = duration || 350;
    el.style.transform = 'scale(0.85)';
    el.style.opacity = '0';
    el.style.transition = 'transform ' + duration + 'ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity ' + duration + 'ms';
    requestAnimationFrame(function() {
      el.style.transform = 'scale(1)';
      el.style.opacity = '1';
    });
  }

  function fadeIn(el, duration) {
    duration = duration || 250;
    el.style.opacity = '0';
    el.style.transition = 'opacity ' + duration + 'ms';
    requestAnimationFrame(function() { el.style.opacity = '1'; });
  }

  function pulse(el, duration) {
    duration = duration || 600;
    el.style.transition = 'transform ' + (duration/3) + 'ms';
    el.style.transform = 'scale(1.05)';
    setTimeout(function() {
      el.style.transform = 'scale(1)';
      setTimeout(function() {
        el.style.transform = 'scale(1.02)';
        setTimeout(function() { el.style.transform = 'scale(1)'; }, duration/3);
      }, duration/3);
    }, duration/3);
  }

  function shake(el, duration) {
    duration = duration || 400;
    var start = Date.now();
    function tick() {
      var p = (Date.now() - start) / duration;
      if (p >= 1) { el.style.transform = 'translateX(0)'; return; }
      var x = Math.sin(p * Math.PI * 6) * (1 - p) * 8;
      el.style.transform = 'translateX(' + x + 'px)';
      requestAnimationFrame(tick);
    }
    tick();
  }

  /* ═══ APPLY TO UI PANELS ═══ */
  function initFX() {
    var style = document.createElement('style');
    style.textContent = ''
      + '.ui-panel-enter { animation: uiSlideIn .4s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }'
      + '.ui-panel-exit { animation: uiSlideOut .3s ease-in forwards; }'
      + '.ui-panel-scale { animation: uiScaleIn .35s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }'
      + '.ui-panel-pulse { animation: uiPulse .6s ease; }'
      + '.ui-panel-shake { animation: uiShake .4s ease; }'
      + '@keyframes uiSlideIn { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:none; } }'
      + '@keyframes uiSlideOut { from { opacity:1; transform:none; } to { opacity:0; transform:translateY(20px); } }'
      + '@keyframes uiScaleIn { from { opacity:0; transform:scale(.85); } to { opacity:1; transform:scale(1); } }'
      + '@keyframes uiPulse { 0%,100% { transform:scale(1); } 50% { transform:scale(1.03); } }'
      + '@keyframes uiShake { 0%,100% { transform:translateX(0); } 20% { transform:translateX(-4px); } 40% { transform:translateX(4px); } 60% { transform:translateX(-2px); } 80% { transform:translateX(2px); } }'
      + '.ui-btn-press { transition: transform .1s; }'
      + '.ui-btn-press:active { transform: scale(.95); }'
      + '';
    document.head.appendChild(style);
  }

  root.Dreamfield1FX = {
    init: initFX,
    slideIn: slideIn,
    slideOut: slideOut,
    scaleIn: scaleIn,
    fadeIn: fadeIn,
    pulse: pulse,
    shake: shake,
    Easing: Easing
  };
})(typeof window !== 'undefined' ? window : globalThis);
