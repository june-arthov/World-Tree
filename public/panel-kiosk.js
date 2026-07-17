/* panel-kiosk.js — a floating, adjustable iframe panel ("kiosk") for the scenes,
 * with golden-★ wishlist buttons wired to the three perspectives (Percy / Dr XR /
 * Alethia). Shared across /dojo/ and /egg/.
 *
 * HONEST CONSTRAINT: a live <iframe> is real DOM — it works as a floating overlay
 * in FLAT view (desktop / phone / headset-browser-flat). Immersive WebXR is WebGL-
 * only, so in-session it can't show the iframe; the in-VR texture version is the
 * next phase. The kiosk hides itself if opened from an immersive session.
 */
window.PanelKiosk = (function () {
  var root, frame, urlIn, dragging = null;
  function el(tag, css, html){ var e = document.createElement(tag); if (css) e.style.cssText = css; if (html != null) e.innerHTML = html; return e; }
  var BTN = 'background:#1b2230;color:#cfe9ff;border:1px solid #2f3a4a;border-radius:7px;padding:6px 10px;font-size:12px;cursor:pointer;';
  var STAR = 'background:#3a2f12;color:#F5BE4F;border:1px solid #F5BE4F;border-radius:14px;padding:5px 10px;font-size:12px;cursor:pointer;';

  function mount(){
    if (root) return;
    root = el('div', 'position:fixed;z-index:14;left:50%;top:16%;transform:translateX(-50%);width:min(88vw,560px);height:min(66vh,440px);min-width:240px;min-height:200px;display:none;flex-direction:column;background:#0c0f17;border:1px solid #2a3550;border-radius:14px;overflow:hidden;resize:both;box-shadow:0 16px 50px rgba(0,0,0,.6);font-family:system-ui,sans-serif;');
    var tb = el('div', 'display:flex;gap:6px;align-items:center;padding:7px 8px;background:#121826;cursor:move;flex:0 0 auto;');
    tb.appendChild(el('span', 'color:#9fe8ff;font-size:13px;font-weight:600;padding:0 4px;', '🖼 Kiosk'));
    urlIn = el('input'); urlIn.type = 'text'; urlIn.placeholder = 'https://… page / video / doc'; urlIn.value = 'https://dreamballz.com/';
    urlIn.style.cssText = 'flex:1;min-width:0;background:#0e1018;color:#cfe9ff;border:1px solid #2f3a4a;border-radius:7px;padding:6px 8px;font-size:12px;';
    var go = el('button', BTN, 'load'), close = el('button', BTN, '✕');
    tb.appendChild(urlIn); tb.appendChild(go); tb.appendChild(close);

    frame = el('iframe', 'flex:1;border:0;width:100%;background:#fff;'); frame.setAttribute('referrerpolicy', 'no-referrer');

    var wb = el('div', 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:7px 8px;background:#121826;flex:0 0 auto;');
    wb.appendChild(el('span', 'color:#F5BE4F;font-size:12px;', '★ wish via:'));
    [['percy','🐝 Percy'],['drxr','⚙ Dr XR'],['alethia','🔥 Alethia']].forEach(function(p){
      var b = el('button', STAR, p[1]); b.onclick = function(){ wish(p[0]); }; wb.appendChild(b);
    });

    root.appendChild(tb); root.appendChild(frame); root.appendChild(wb); document.body.appendChild(root);
    go.onclick = function(){ load(urlIn.value); };
    close.onclick = function(){ root.style.display = 'none'; };
    urlIn.addEventListener('keydown', function(e){ if (e.key === 'Enter') load(urlIn.value); });
    dragWire(tb);
  }

  function load(u){ if (!u) return; if (!/^https?:/i.test(u)) u = 'https://' + u; frame.src = u; }
  function inImmersive(){ try { return !!(window.__xrPresenting); } catch(e){ return false; } }
  function open(u){
    mount();
    if (inImmersive()){ alert('Kiosk is a flat-screen panel — exit VR to use it (in-VR kiosk is the next phase).'); return; }
    root.style.display = 'flex';
    if (u) load(u); else if (!frame.src) load('https://dreamballz.com/');
  }
  function wish(persp){
    var t = null; try { t = window.prompt('★ ' + persp + " — what should we add or fix? (their lens)"); } catch(e){}
    if (t === null) return;
    var text = (t && t.trim()) ? t.trim() : '(starred a kiosk view)';
    fetch('/api/wishlist', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ agent: persp, text: '[kiosk·' + persp + '] ' + text, priority: 3 }) }).catch(function(){});
  }
  function dragWire(h){
    h.addEventListener('pointerdown', function(e){ if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return; dragging = { x:e.clientX, y:e.clientY, l:root.offsetLeft, t:root.offsetTop }; root.style.transform = 'none'; try { h.setPointerCapture(e.pointerId); } catch(_){ } });
    h.addEventListener('pointermove', function(e){ if (!dragging) return; root.style.left = (dragging.l + e.clientX - dragging.x) + 'px'; root.style.top = (dragging.t + e.clientY - dragging.y) + 'px'; });
    h.addEventListener('pointerup', function(e){ dragging = null; try { h.releasePointerCapture(e.pointerId); } catch(_){ } });
  }
  return { open: open, mount: mount };
})();
