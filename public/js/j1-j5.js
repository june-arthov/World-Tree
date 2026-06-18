// ═══ J1-J5: NOTES + COMMAND BAR + STATISTICS + BOT TASKS + PARTICLES ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ J1: PLAYER NOTES ═════════════════════════════════════════
  var Notes = {
    _notes: '',
    init: function() { this._notes = localStorage.getItem('scape-notes') || ''; },
    get: function() { return this._notes; },
    set: function(text) { this._notes = text; localStorage.setItem('scape-notes', text); if (window.TaskBar) window.TaskBar.done('📝 Saved'); },
  };
  Notes.init();

  function showNotes() {
    if (!window.Panel) return;
    window.Panel.create('notes', { icon:'📝', title:'PLAYER NOTES', accent:'#ffaa44', width:380, height:400 });
    var html = '<textarea id="notes-textarea" class="scape-input" style="width:100%;height:280px;resize:none;font-size:9px;color:#ccc;" placeholder="Write notes here...">'+Notes.get()+'</textarea>' +
      '<div style="margin-top:8px;"><button class="scape-btn green" onclick="Notes.set(document.getElementById(\"notes-textarea\").value);window.Panel.hide(\"notes\");">💾 Save & Close</button></div>';
    window.Panel.setContent('notes', html);
    window.Panel.toggle('notes');
  }

  // ═══════════════════════════════════════════ J2: QUICK COMMAND BAR ════════════════════════════════════
  function buildCommandBar() {
    if (document.getElementById('quick-cmd-bar')) return;
    var bar = document.createElement('input');
    bar.id = 'quick-cmd-bar';
    bar.type = 'text'; bar.placeholder = '⚡ Type command...';
    bar.style.cssText = 'position:fixed;bottom:8px;left:50%;transform:translateX(-50%);width:300px;z-index:99995;' +
      'background:rgba(5,5,10,0.9);border:1px solid rgba(113,112,255,0.2);border-radius:16px;' +
      'padding:6px 14px;color:#7170ff;font-size:10px;font-family:monospace;outline:none;display:none;';
    bar.onkeydown = function(e) {
      if (e.key === 'Enter') { execute(bar.value); bar.value = ''; bar.style.display = 'none'; }
      if (e.key === 'Escape') { bar.style.display = 'none'; }
    };
    bar.onblur = function() { setTimeout(function() { bar.style.display = 'none'; }, 200); };
    document.body.appendChild(bar);

    function execute(cmd) {
      var l = cmd.toLowerCase().trim();
      var map = {
        help: 'help, save, export, mode, lucid, edit, chat, build, floor, grid, sky, portal, docs, status, screenshot, dreamball, clean, organize, notes, reset, forest, city, void, desert, arena, wind, rain, space, memory, bots',
        save: function(){if(window.saveRoomScene)window.saveRoomScene();return'Saved';},
        export: function(){if(window.ExportScape)window.ExportScape();return'Exported';},
        mode: function(){if(window.ModeController)window.ModeController.toggleMode();return'Mode';},
        lucid: function(){if(window.ModeController)window.ModeController.setMode('lucid');return'Lucid';},
        edit: function(){if(window.ModeController)window.ModeController.setMode('edit');return'Edit';},
        chat: function(){if(window._showChat)window._showChat();return'Chat';},
        notes: function(){showNotes();return'Notes';},
        clean: function(){if(window._inspCleanSlop)window._inspCleanSlop();return'Cleaned';},
        organize: function(){if(window.UIField)window.UIField.organize(3);return'Organized';},
        reset: function(){if(window._quickReset)window._quickReset();return'Reset';},
        status: function(){return window.HEVEN?window.HEVEN.report().split('\n').slice(0,5).join(' | '):'?';},
        screenshot: function(){var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape.png';a.click();}return'Snap';},
        dreamball: function(){if(window.DreamballView)window.DreamballView.activate();return'Dreamball';},
        memory: function(){return window.BotMemory?Object.keys(window.BotMemory._memories).map(function(k){return k+':'+window.BotMemory._memories[k].length;}).join(' '):'?';},
        bots: '🐝 Percy · ⚙️ Dr XR · 🔥 Alethia · 👁️ Watcher',
        wind: function(){if(window.Soundscapes)window.Soundscapes.toggle('wind');return'Wind';},
        rain: function(){if(window.Soundscapes)window.Soundscapes.toggle('rain');return'Rain';},
        space: function(){if(window.Soundscapes)window.Soundscapes.toggle('space');return'Space';},
        forest: function(){if(window.SceneTemplates)window.SceneTemplates.apply('forest');return'Forest';},
        city: function(){if(window.SceneTemplates)window.SceneTemplates.apply('city');return'City';},
        void: function(){if(window.SceneTemplates)window.SceneTemplates.apply('void');return'Void';},
        desert: function(){if(window.SceneTemplates)window.SceneTemplates.apply('desert');return'Desert';},
        arena: function(){if(window.SceneTemplates)window.SceneTemplates.apply('arena');return'Arena';},
      };
      var out = '';
      if (map[l]) { out = typeof map[l] === 'function' ? map[l]() : map[l]; }
      else if (l.indexOf('build ')===0) { var d=cmd.slice(6); if(window.AIBuilder)window.AIBuilder.build(d); out='Building: '+d; }
      else { out = 'Unknown. Try help.'; }
      if (window.TaskBar && out) window.TaskBar.done(out.slice(0,40));
    }
  }

  // Toggle with /
  document.addEventListener('keydown', function(e) {
    if (e.key === '/' && !e.target.closest('input,textarea') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); var bar = document.getElementById('quick-cmd-bar');
      if (bar) { bar.style.display = 'block'; bar.focus(); }
    }
  });

  // ═══════════════════════════════════════════ J3: SCENE STATISTICS ═════════════════════════════════════
  function showStatistics() {
    if (!window.Panel) return;
    window.Panel.create('stats', { icon:'📊', title:'SCENE STATISTICS', accent:'#00bcd4', width:380, height:420 });

    function render() {
      var fps = window.HEVEN && window.HEVEN._lastMetrics() ? window.HEVEN._lastMetrics().fps : 0;
      var mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : 0;
      var objects = 0, meshes = 0, lights = 0;
      if (typeof builderScene !== 'undefined' && builderScene) builderScene.traverse(function(o) { objects++; if(o.isMesh)meshes++; if(o.isLight)lights++; });
      var bots = typeof BotSwarm !== 'undefined' && BotSwarm._bots ? Object.keys(BotSwarm._bots).length : 0;
      var memories = window.BotMemory ? Object.values(window.BotMemory._memories).reduce(function(s,a){return s+a.length;},0) : 0;

      // ASCII sparkline for FPS
      var spark = '';
      if (window.HEVEN && window.HEVEN._metrics) {
        var mets = window.HEVEN._metrics.slice(-20);
        spark = mets.map(function(m) { return m.fps > 50 ? '█' : m.fps > 30 ? '▄' : '_'; }).join('');
      }

      var html = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:9px;">' +
        '<div style="padding:8px;background:rgba(0,188,212,0.06);border-radius:8px;"><div style="color:#00bcd4;font-size:14px;">'+fps+'</div><div style="color:#555;font-size:7px;">FPS</div><div style="color:#0ff;font-size:7px;margin-top:4px;">'+spark+'</div></div>' +
        '<div style="padding:8px;background:rgba(113,112,255,0.06);border-radius:8px;"><div style="color:#7170ff;font-size:14px;">'+mem+'MB</div><div style="color:#555;font-size:7px;">Memory</div></div>' +
        '<div style="padding:8px;background:rgba(85,187,119,0.06);border-radius:8px;"><div style="color:#55bb77;font-size:14px;">'+objects+'</div><div style="color:#555;font-size:7px;">Objects ('+meshes+' meshes)</div></div>' +
        '<div style="padding:8px;background:rgba(255,170,68,0.06);border-radius:8px;"><div style="color:#ffaa44;font-size:14px;">'+lights+'</div><div style="color:#555;font-size:7px;">Lights</div></div>' +
        '<div style="padding:8px;background:rgba(212,175,55,0.06);border-radius:8px;"><div style="color:#d4af37;font-size:14px;">'+bots+'</div><div style="color:#555;font-size:7px;">Bots</div></div>' +
        '<div style="padding:8px;background:rgba(176,136,255,0.06);border-radius:8px;"><div style="color:#b388ff;font-size:14px;">'+memories+'</div><div style="color:#555;font-size:7px;">Memories</div></div>' +
        '</div>' +
        '<div style="margin-top:8px;color:#555;font-size:7px;">⚡ Commands: / to open · help · save · export · mode · build · forest · wind</div>';
      
      window.Panel.setContent('stats', html);
    }

    render();
    window.Panel.toggle('stats');
  }

  // ═══════════════════════════════════════════ J4: BOT TASK ASSIGNMENT ══════════════════════════════════
  var BotTasks = {
    _tasks: [],
    assign: function(botId, task, priority) {
      var t = { id: 'task-'+Date.now(), botId: botId, task: task, priority: priority||3, status: 'pending', created: Date.now() };
      this._tasks.push(t);
      if (window.TaskBar) window.TaskBar.done('📋 Task: ' + botId + ' → ' + task.slice(0,25));
      return t;
    },
    getFor: function(botId) { return this._tasks.filter(function(t) { return t.botId === botId; }); },
    getAll: function() { return this._tasks; },
    complete: function(taskId) { var t = this._tasks.find(function(t) { return t.id === taskId; }); if (t) t.status = 'completed'; }
  };

  function showBotTasks(botId) {
    botId = botId || 'percy';
    if (!window.Panel) return;
    var colors = { percy:'#55bb77', drxr:'#c07030', alethia:'#d4af37', watcher:'#7170ff' };
    window.Panel.create('bottasks', { icon:'📋', title:'BOT TASKS', accent:colors[botId]||'#7170ff', width:360, height:380,
      radial: [
        { icon:'🐝',label:'Percy',color:'#55bb77',fn:function(){showBotTasks('percy');}},
        { icon:'⚙️',label:'Dr XR',color:'#c07030',fn:function(){showBotTasks('drxr');}},
        { icon:'🔥',label:'Alethia',color:'#d4af37',fn:function(){showBotTasks('alethia');}},
        { icon:'👁️',label:'Watcher',color:'#7170ff',fn:function(){showBotTasks('watcher');}},
        { icon:'➕',label:'New Task',color:'#55bb77',fn:function(){var t=prompt('Task:');var p=parseInt(prompt('Priority (1-5):','3'));if(t)BotTasks.assign(botId,t,p);showBotTasks(botId);}},
      ]
    });

    var tasks = BotTasks.getFor(botId);
    var html = tasks.length === 0 ? '<div style="color:#555;text-align:center;padding:20px;">No tasks. Click ➕ to assign.</div>' :
      tasks.map(function(t) {
        var done = t.status === 'completed';
        return '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.01);display:flex;align-items:center;gap:4px;font-size:8px;">' +
          '<span style="color:'+(done?'#55bb77':'#ccc')+';">'+(done?'✅':'⭕')+'</span>' +
          '<span style="color:#d4af37;">'+('⭐'.repeat(t.priority))+'</span>' +
          '<span style="color:'+(done?'#555':'#ccc')+';flex:1;text-decoration:'+(done?'line-through':'none')+';">'+t.task.slice(0,50)+'</span>' +
          (!done?'<button onclick="BotTasks.complete(\''+t.id+'\');showBotTasks(\''+botId+'\');" style="background:none;border:none;color:#55bb77;cursor:pointer;font-size:10px;">✓</button>':'') +
          '</div>';
      }).join('');

    window.Panel.setContent('bottasks', html);
    window.Panel.toggle('bottasks');
  }

  // ═══════════════════════════════════════════ J5: AMBIENT PARTICLES ════════════════════════════════════
  var Particles = {
    _system: null, _type: null, _count: 200,

    init: function(type) {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
      this.clear();
      this._type = type;
      
      var count = this._count;
      var positions = new Float32Array(count * 3);
      var colors = new Float32Array(count * 3);
      var sizes = new Float32Array(count);

      for (var i = 0; i < count; i++) {
        positions[i*3] = (Math.random()-0.5)*20;
        positions[i*3+1] = type==='snow' ? 10+Math.random()*5 : Math.random()*8;
        positions[i*3+2] = (Math.random()-0.5)*20;
        var c = type==='dust' ? 0.3 : type==='sparkles' ? 0.8 : type==='snow' ? 0.9 : 0.5;
        colors[i*3]=c; colors[i*3+1]=c; colors[i*3+2]=type==='sparkles'?0.7:c;
        sizes[i] = type==='snow' ? 0.1+Math.random()*0.2 : type==='sparkles' ? 0.02+Math.random()*0.04 : 0.03+Math.random()*0.05;
      }

      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      var mat = new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
      this._system = new THREE.Points(geo, mat);
      this._system.name = 'Particles: ' + type;
      builderScene.add(this._system);
      if (window.TaskBar) window.TaskBar.done('✨ ' + type + ' particles');
    },

    update: function() {
      if (!this._system || !this._system.geometry) return;
      var pos = this._system.geometry.attributes.position.array;
      var type = this._type;
      for (var i = 0; i < pos.length; i += 3) {
        if (type === 'snow') { pos[i+1] -= 0.02; pos[i] += Math.sin(Date.now()*0.001+i)*0.01; if (pos[i+1] < -2) pos[i+1] = 12; }
        else if (type === 'dust') { pos[i+1] += Math.sin(Date.now()*0.002+i)*0.003; pos[i] += Math.cos(Date.now()*0.002+i)*0.003; }
        else if (type === 'sparkles') { pos[i+1] += (Math.random()-0.5)*0.02; pos[i] += (Math.random()-0.5)*0.02; pos[i+2] += (Math.random()-0.5)*0.02;
          if (pos[i+1] > 8 || pos[i+1] < -2) { pos[i+1] = Math.random()*6; pos[i]=(Math.random()-0.5)*12; pos[i+2]=(Math.random()-0.5)*12; }
        }
      }
      this._system.geometry.attributes.position.needsUpdate = true;
    },

    clear: function() { if (this._system && typeof builderScene!=='undefined' && builderScene) { builderScene.remove(this._system); } this._system = null; this._type = null; },
    toggle: function(type) { if (this._type === type) this.clear(); else this.init(type); }
  };
  setInterval(function() { Particles.update(); }, 33);

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════
  buildCommandBar();

  // Add to Ctrl+Space
  var _quickBase = window._showQuickAccess;
  window._showQuickAccess = function(x, y) {
    if (_quickBase) { _quickBase(x, y); return; }
    var items = [
      { icon:'📝',label:'Notes',fn:showNotes,color:'#ffaa44'},
      { icon:'📊',label:'Stats',fn:showStatistics,color:'#00bcd4'},
      { icon:'📋',label:'Tasks',fn:function(){showBotTasks('percy');},color:'#7170ff'},
      { icon:'💬',label:'Chat Log',fn:function(){if(window._showConversationLog)window._showConversationLog('percy');},color:'#55bb77'},
      { icon:'📤',label:'Export',fn:function(){if(window._showExportGallery)window._showExportGallery();},color:'#ffaa44'},
      { icon:'✨',label:'Dust',fn:function(){Particles.toggle('dust');},color:'#888'},
      { icon:'❄️',label:'Snow',fn:function(){Particles.toggle('snow');},color:'#ccf'},
      { icon:'💫',label:'Sparkles',fn:function(){Particles.toggle('sparkles');},color:'#ff0'},
    ];
    x = x || window.innerWidth/2; y = y || window.innerHeight/2;
    items.forEach(function(item, i) {
      var angle = (i/items.length)*Math.PI*2 - Math.PI/2;
      var btn = document.createElement('button');
      btn.textContent = item.icon; btn.title = item.label;
      btn.style.cssText = 'position:fixed;left:'+(x+Math.cos(angle)*110-20)+'px;top:'+(y+Math.sin(angle)*110-20)+'px;width:40px;height:40px;border-radius:50%;padding:0;font-size:16px;z-index:100005;background:rgba(5,5,10,0.9);border:1px solid '+item.color+'30;color:#ccc;cursor:pointer;';
      btn.onclick = function() { item.fn(); cleanup(); };
      btn.id = 'quick-j-'+i; document.body.appendChild(btn);
    });
    function cleanup() { items.forEach(function(_, i) { var b = document.getElementById('quick-j-'+i); if(b)b.remove(); }); }
    setTimeout(cleanup, 6000);
  };

  window.Notes = Notes;
  window._showNotes = showNotes;
  window._showStatistics = showStatistics;
  window.BotTasks = BotTasks;
  window._showBotTasks = showBotTasks;
  window.Particles = Particles;
  console.log('[J1-J5] Notes + Command Bar + Statistics + Tasks + Particles loaded');
  console.log('  Press / for commands · Ctrl+Space for quick access');
})();
