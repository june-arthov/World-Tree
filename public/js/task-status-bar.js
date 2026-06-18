// ═══ TASK STATUS BAR — thinking · doing · accomplished ═══
// Shows progress when MERLIN or agents are working on a task
(function() {
  'use strict';

  var _bar = null, _timer = null, _queue = [];
  var _statusEl, _taskEl, _progressEl, _pulseEl;
  var STATES = {
    standby:   { color: "#888", bg: "rgba(136,136,136,0.06)", icon: "☉", label: "standby" },
    idle:      { color: '#555', bg: 'rgba(255,255,255,0.02)', icon: '○', label: 'idle' },
    thinking:  { color: '#d4af37', bg: 'rgba(212,175,55,0.08)', icon: '◉', label: 'thinking' },
    doing:     { color: '#7170ff', bg: 'rgba(113,112,255,0.08)', icon: '◎', label: 'doing' },
    done:      { color: '#55bb77', bg: 'rgba(85,187,119,0.08)', icon: '●', label: 'done' },
    error:     { color: '#cc5555', bg: 'rgba(204,85,85,0.08)', icon: '✕', label: 'error' }
  };

  function build() {
    if (document.getElementById('task-status-bar')) return;
    
    _bar = document.createElement('div');
    _bar.id = 'task-status-bar';
    _bar.style.cssText = 
      'position:fixed;bottom:10px;left:50%;transform:translateX(-50%);' +
      'background:rgba(8,9,10,0.9);border:1px solid rgba(255,255,255,0.06);' +
      'border-radius:20px;padding:6px 16px;z-index:99994;font-family:monospace;' +
      'display:none;align-items:center;gap:10px;min-width:280px;' +
      'box-shadow:0 2px 16px rgba(0,0,0,0.4);transition:all 0.3s;';

    // Pulsing dot
    _pulseEl = document.createElement('span');
    _pulseEl.style.cssText = 'width:10px;height:10px;border-radius:50%;flex-shrink:0;transition:all 0.3s;';
    _bar.appendChild(_pulseEl);

    // Task name
    _taskEl = document.createElement('span');
    _taskEl.style.cssText = 'color:#ccc;font-size:10px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    _taskEl.textContent = 'Ready';
    _bar.appendChild(_taskEl);

    // Status label
    _statusEl = document.createElement('span');
    _statusEl.style.cssText = 'font-size:8px;padding:2px 8px;border-radius:10px;flex-shrink:0;';
    _bar.appendChild(_statusEl);

    // Progress dots
    _progressEl = document.createElement('span');
    _progressEl.style.cssText = 'display:flex;gap:3px;flex-shrink:0;';
    _bar.appendChild(_progressEl);

    document.body.appendChild(_bar);
  }

  function show(state, task, duration) {
    if (!_bar) build();
    var s = STATES[state] || STATES.idle;
    
    _bar.style.display = 'flex';
    _bar.style.borderColor = s.color;
    
    // Pulse dot
    _pulseEl.style.background = s.color;
    _pulseEl.style.boxShadow = state === 'thinking' ? '0 0 10px ' + s.color : '0 0 4px ' + s.color;
    if (state === 'thinking') { _pulseEl.style.animation = 'taskPulse 0.8s ease infinite'; }
    else { _pulseEl.style.animation = 'none'; }
    
    // Task text
    _taskEl.textContent = s.icon + ' ' + (task || '');
    _taskEl.style.color = s.color;
    
    // Status label
    _statusEl.textContent = s.label.toUpperCase();
    _statusEl.style.background = s.bg;
    _statusEl.style.color = s.color;
    
    // Progress dots (animated for thinking/doing)
    if (state === 'thinking') {
      _progressEl.innerHTML = 
        '<span style="width:4px;height:4px;background:' + s.color + ';border-radius:50%;animation:taskDot 1.2s ease infinite;"></span>' +
        '<span style="width:4px;height:4px;background:' + s.color + ';border-radius:50%;animation:taskDot 1.2s ease 0.2s infinite;"></span>' +
        '<span style="width:4px;height:4px;background:' + s.color + ';border-radius:50%;animation:taskDot 1.2s ease 0.4s infinite;"></span>';
    } else if (state === 'doing') {
      _progressEl.innerHTML = 
        '<span style="width:4px;height:4px;background:' + s.color + ';border-radius:50%;"></span>' +
        '<span style="width:4px;height:4px;background:' + s.color + ';border-radius:50%;animation:taskDot 1s ease infinite;"></span>' +
        '<span style="width:4px;height:4px;background:#555;border-radius:50%;"></span>';
    } else if (state === 'done') {
      _progressEl.innerHTML = 
        '<span style="color:' + s.color + ';font-size:10px;">✓</span>';
    } else {
      _progressEl.innerHTML = '';
    }

    // Animations CSS
    if (!document.getElementById('task-status-css')) {
      var style = document.createElement('style');
      style.id = 'task-status-css';
      style.textContent = 
        '@keyframes taskPulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.4);opacity:0.6} }' +
        '@keyframes taskDot { 0%,100%{opacity:0.3;transform:scale(0.8)} 50%{opacity:1;transform:scale(1.2)} }';
      document.head.appendChild(style);
    }

    // Auto-hide done after duration
    if (_timer) clearTimeout(_timer);
    if (state === 'done' && duration !== 0) {
      _timer = setTimeout(function() { hide(); }, duration || 3000);
    }
  }

  function hide() {
    if (_bar) {
      _bar.style.opacity = '0';
      _bar.style.transform = 'translate(-50%, 10px)';
      setTimeout(function() {
        if (_bar) { _bar.style.display = 'none'; _bar.style.opacity = '1'; _bar.style.transform = 'translateX(-50%)'; }
      }, 300);
    }
  }

  // Queue system — show multiple tasks in sequence
  function queue(task, duration) {
    _queue.push({ task: task, duration: duration || 2000 });
    if (_queue.length === 1) _processQueue();
  }

  function _processQueue() {
    if (_queue.length === 0) { hide(); return; }
    var item = _queue.shift();
    show('doing', item.task);
    setTimeout(function() {
      show('done', item.task, 1500);
      setTimeout(function() { _processQueue(); }, 1600);
    }, item.duration);
  }

  // Expose
  window.TaskBar = {
    thinking: function(task) { show('thinking', task); },
    doing: function(task) { show('doing', task); },
    done: function(task) { show('done', task, 3000); },
    error: function(task) { show('error', task, 5000); },
    queue: queue,
    hide: hide
  };

  // Wire to MERLIN chat — show "thinking" when user sends message
  var _origMerlinSend = null;
  var hookInterval = setInterval(function() {
    if (typeof window.RoomChat !== 'undefined' && window.RoomChat._activeTab === 'merlin') {
      // Already tried to hook
    }
    // Hook into RoomChat message sending
    if (window.RoomChat && !window.RoomChat._taskHooked) {
      window.RoomChat._taskHooked = true;
      var origSend = window.RoomChat.addMessage;
      // We can't easily hook internal functions, so use the poll-based approach
      clearInterval(hookInterval);
    }
  }, 2000);

  // Check poll responses and show done when MERLIN responds
  var _lastObserved = 0;
  setInterval(function() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/api/merlin/poll?since=' + _lastObserved, true);
      xhr.timeout = 2000;
      xhr.onload = function() {
        if (xhr.status !== 200) return;
        var d = JSON.parse(xhr.responseText);
        if (d.msgs) {
          var hasMerlin = d.msgs.some(function(m) { return m.from === 'merlin'; });
          if (hasMerlin && _lastObserved > 0) {
            window.TaskBar && window.TaskBar.done('Response received');
          }
        }
        _lastObserved = d.lastId || _lastObserved;
      };
      xhr.send();
    } catch(e) {}
  }, 5000);

  // Auto-init
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
  
  // Show initial idle briefly
  setTimeout(function() { show('idle', 'Ready'); setTimeout(hide, 1500); }, 1000);

  console.log('[TaskBar] Status bar loaded');
})();
