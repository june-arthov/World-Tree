// ═══ C: BOT SPEECH BUBBLES — spatial anchoring in 3D ═══
// Bubbles track bot positions in world space
// Different styles per bot personality. Fade on distance.

(function() {
  'use strict';

  var _bubbles = {};
  var _container = null;

  function build() {
    if (document.getElementById('bubble-layer')) return;
    _container = document.createElement('div');
    _container.id = 'bubble-layer';
    _container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99990;';
    document.body.appendChild(_container);
  }

  function getOrCreateBubble(botId, personality) {
    if (_bubbles[botId]) return _bubbles[botId];

    var styles = {
      percy:    { bg:'rgba(85,187,119,0.85)', color:'#fff', border:'1px solid rgba(85,187,119,0.5)' },
      drxr:     { bg:'rgba(192,112,48,0.85)', color:'#fff', border:'1px solid rgba(192,112,48,0.5)' },
      alethia:  { bg:'rgba(212,175,55,0.85)', color:'#111', border:'1px solid rgba(212,175,55,0.5)' },
      watcher:  { bg:'rgba(113,112,255,0.85)', color:'#fff', border:'1px solid rgba(113,112,255,0.5)' },
    };
    var s = styles[personality] || styles.percy;

    var bubble = document.createElement('div');
    bubble.style.cssText = 
      'position:fixed;padding:4px 10px;border-radius:12px;max-width:200px;font-size:8px;' +
      'transition:opacity 0.3s,transform 0.2s;opacity:0;font-family:monospace;display:none;' +
      'background:' + s.bg + ';color:' + s.color + ';border:' + s.border + ';' +
      'box-shadow:0 2px 8px rgba(0,0,0,0.3);';
    // Speech tail
    bubble.style.setProperty('--tail-color', s.bg.replace('0.85','1'));

    _container.appendChild(bubble);
    _bubbles[botId] = { el: bubble, personality: personality, text: '', timer: null };
    return _bubbles[botId];
  }

  function show(botId, personality, text, duration) {
    if (!_container) build();
    duration = duration || 5000;
    var b = getOrCreateBubble(botId, personality);
    b.text = text;
    b.el.textContent = text;
    b.el.style.display = 'block';
    b.el.style.opacity = '1';
    b.el.style.transform = 'translateY(0)';

    clearTimeout(b.timer);
    b.timer = setTimeout(function() {
      b.el.style.opacity = '0';
      setTimeout(function() { b.el.style.display = 'none'; }, 300);
    }, duration);
  }

  function updatePositions() {
    if (typeof builderCamera === 'undefined' || !builderCamera || typeof builderScene === 'undefined' || !builderScene) return;

    builderScene.traverse(function(o) {
      var botId = o.userData ? (o.userData.personality || o.userData.npcId) : null;
      if (!botId || !_bubbles[botId] || _bubbles[botId].el.style.display === 'none') return;

      var b = _bubbles[botId];
      var pos = o.position.clone();
      pos.y += 1.6; // Above the sphere

      var projected = pos.clone().project(builderCamera);
      if (projected.z > 1 || projected.z < 0) { b.el.style.opacity = '0'; return; }

      var sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
      var sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;

      b.el.style.left = sx + 'px';
      b.el.style.top = sy + 'px';
      b.el.style.transform = 'translate(-50%, -100%)';
    });
  }

  // Hook into bot swarm — show bubbles when bots speak
  setInterval(function() {
    if (window.BotSwarm && window.BotSwarm._conversationHistory) {
      var h = window.BotSwarm._conversationHistory;
      if (h.length > 0) {
        var last = h[h.length - 1];
        if (!last._bubbled) {
          last._bubbled = true;
          var id = last.speaker || 'percy';
          show(id, id, last.text || '...', 4000);
        }
      }
    }
  }, 2000);

  // Update positions every frame
  setInterval(updatePositions, 100);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(build, 2000); });
  } else { setTimeout(build, 1500); }

  window.SpeechBubbles = { show: show, hide: function(id) { if(_bubbles[id]){_bubbles[id].el.style.opacity='0';} } };
  console.log('[C] Bot speech bubbles loaded — spatial anchored');
})();
