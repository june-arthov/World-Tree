/* vrscreen.js — a movable "floating screen" window that loads a URL in an iframe. The pattern every
 * XR desktop uses (Meta Horizon Workrooms panels, Immersed monitors, visionOS windows, the pmndrs
 * uikit / Babylon GUI examples): a titlebar you grab to move, a close button, a resizable body. It
 * renders as a DOM panel so it shows on flatscreen AND inside a headset via the WebXR dom-overlay.
 *
 * Used to bring the devterm (/devterm/) into VR: VRScreen.open('/devterm/','🖥 Devterm'). Same-origin
 * only by default (the devterm is same-origin + its own basic-auth) — a cross-origin URL is refused
 * unless allowExternal is set, since you cannot texture/scrape a cross-origin frame anyway.
 *
 *   var w = VRScreen.open(url, title, { w, h, x, y });   // open (or focus if already open for that url)
 *   VRScreen.toggle(url, title, opts);                   // open/close
 *   VRScreen.close(url);  ·  VRScreen.closeAll();
 *
 * Pure helper clampToViewport(x,y,w,h,vw,vh) is node-testable: `node vrscreen.js`.
 */
(function (root) {
  'use strict';
  // keep a panel on-screen: clamp its top-left so it stays within the viewport (with a small margin)
  function clampToViewport(x, y, w, h, vw, vh, margin) {
    margin = margin || 8;
    var mx = Math.max(margin, vw - w - margin), my = Math.max(margin, vh - h - margin);
    return { x: Math.max(margin, Math.min(x, mx)), y: Math.max(margin, Math.min(y, my)) };
  }
  function sameOrigin(url) {
    try { if (/^\//.test(url)) return true; var u = new URL(url, root.location && root.location.href); return u.origin === (root.location && root.location.origin); } catch (e) { return false; }
  }

  if (typeof document === 'undefined') {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var c = clampToViewport(-50, 5000, 300, 200, 1000, 800);
    A(c.x === 8 && c.y === 800 - 200 - 8, 'clamp into viewport');
    A(clampToViewport(100, 100, 300, 200, 1000, 800).x === 100, 'in-bounds unchanged');
    A(clampToViewport(0, 0, 2000, 2000, 1000, 800).x === 8, 'oversized → margin');
    console.log(ok ? '🟢 VRScreen core PASS' : '🔴 VRScreen core FAIL');
    module.exports = { clampToViewport: clampToViewport, sameOrigin: sameOrigin };
    return;
  }

  var screens = {};   // url -> { el, iframe }
  var Z = 1100;

  function open(url, title, opts) {
    opts = opts || {};
    if (!url) return null;
    if (!sameOrigin(url) && !opts.allowExternal) { try { console.warn('[vrscreen] refused cross-origin url', url); } catch (e) {} return null; }
    if (screens[url]) { screens[url].el.style.zIndex = ++Z; return screens[url]; }   // focus existing

    var w = opts.w || 720, h = opts.h || 460;
    var vw = window.innerWidth || 1000, vh = window.innerHeight || 800;
    var pos = clampToViewport(opts.x != null ? opts.x : (vw - w) / 2, opts.y != null ? opts.y : (vh - h) / 2, w, h, vw, vh);

    var el = document.createElement('div');
    el.className = 'vrscreen';
    el.style.cssText = 'position:fixed;left:' + pos.x + 'px;top:' + pos.y + 'px;width:' + w + 'px;height:' + h + 'px;z-index:' + (++Z) + ';' +
      'background:#0d1117;border:1px solid #30363d;border-radius:12px;box-shadow:0 16px 60px rgba(0,0,0,.6);overflow:hidden;' +
      'display:flex;flex-direction:column;resize:both;min-width:280px;min-height:200px';

    var bar = document.createElement('div');
    bar.style.cssText = 'flex:0 0 auto;height:34px;display:flex;align-items:center;gap:8px;padding:0 10px;cursor:move;' +
      'background:linear-gradient(90deg,#161b22,#1b2230);border-bottom:1px solid #30363d;color:#e6edf3;font:13px/1 system-ui;user-select:none';
    bar.innerHTML = '<span style="font-weight:600">' + String(title || 'Screen').replace(/</g, '&lt;') + '</span>' +
      '<span style="flex:1"></span>' +
      '<button class="vrs-reload" title="reload" style="background:none;border:none;color:#8b949e;cursor:pointer;font-size:14px">↻</button>' +
      '<button class="vrs-close" title="close" style="background:none;border:none;color:#f0883e;cursor:pointer;font-size:16px">✕</button>';

    var frame = document.createElement('iframe');
    frame.src = url; frame.style.cssText = 'flex:1;width:100%;border:0;background:#000';
    frame.setAttribute('allow', 'microphone; camera; clipboard-read; clipboard-write');

    el.appendChild(bar); el.appendChild(frame);
    (document.body || document.documentElement).appendChild(el);

    // drag the titlebar to move (pointer events → works with mouse, touch, and the VR dom-overlay pointer)
    var dragging = false, ox = 0, oy = 0;
    bar.addEventListener('pointerdown', function (e) { if (e.target.tagName === 'BUTTON') return; dragging = true; ox = e.clientX - el.offsetLeft; oy = e.clientY - el.offsetTop; el.style.zIndex = ++Z; try { bar.setPointerCapture(e.pointerId); } catch (x) {} });
    bar.addEventListener('pointermove', function (e) { if (!dragging) return; var np = clampToViewport(e.clientX - ox, e.clientY - oy, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight); el.style.left = np.x + 'px'; el.style.top = np.y + 'px'; });
    bar.addEventListener('pointerup', function () { dragging = false; });
    bar.querySelector('.vrs-close').onclick = function () { close(url); };
    bar.querySelector('.vrs-reload').onclick = function () { try { frame.src = frame.src; } catch (e) {} };

    screens[url] = { el: el, iframe: frame, url: url };
    return screens[url];
  }
  function close(url) { var s = screens[url]; if (!s) return; try { s.el.parentNode.removeChild(s.el); } catch (e) {} delete screens[url]; }
  function toggle(url, title, opts) { if (screens[url]) { close(url); return null; } return open(url, title, opts); }
  function closeAll() { Object.keys(screens).forEach(close); }
  function isOpen(url) { return !!screens[url]; }

  var API = { open: open, close: close, toggle: toggle, closeAll: closeAll, isOpen: isOpen, clampToViewport: clampToViewport, sameOrigin: sameOrigin };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VRScreen = API;
})(typeof window !== 'undefined' ? window : globalThis);
