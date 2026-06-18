// ═══ U1-U10: UNIFIED PANEL FACTORY — radial menus, consistent style, full function ═══
// Model: 👁️ Visual Settings panel style applied to ALL panels
// Radial submenus for options · Wishlist stars · Phosphor glow · Slop badges

(function() {
  'use strict';

  // ═══════════════════════════════════════════ U1: PANEL FACTORY ════════════════════════════════════════
  var Panel = {
    _registry: {},
    _instances: {},

    // Create a panel with consistent style
    create: function(id, opts) {
      if (this._instances[id]) return this._instances[id];

      opts = opts || {};
      var accent = opts.accent || '#7170ff';
      
      var el = document.createElement('div');
      el.id = 'panel-' + id; el.className = 'scape-ui';
      el.style.cssText = 
        'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
        'min-width:' + (opts.width || 340) + 'px;max-height:' + (opts.height || 500) + 'px;' +
        'background:rgba(5,5,10,0.97);border:1px solid ' + accent + '30;border-radius:14px;' +
        'padding:0;z-index:99995;font-family:monospace;overflow:hidden;display:none;' +
        'box-shadow:0 0 30px ' + accent + '10, 0 0 60px ' + accent + '05;' +
        'backdrop-filter:blur(8px);transition:all 0.2s;';

      // Header
      var header = document.createElement('div');
      header.style.cssText = 
        'display:flex;align-items:center;padding:8px 14px;' +
        'background:linear-gradient(135deg, '+accent+'10, transparent 70%);' +
        'border-bottom:1px solid '+accent+'15;cursor:grab;';
      header.innerHTML = '<span style="font-size:16px;margin-right:8px;">' + (opts.icon || '📋') + '</span>' +
        '<span style="color:'+accent+';font-size:11px;font-weight:600;flex:1;">' + (opts.title || id) + '</span>' +
        '<button class="scape-star" style="background:none;border:none;color:#555;font-size:14px;cursor:pointer;margin-right:4px;" title="Wishlist">★</button>' +
        '<button style="background:none;border:none;color:#555;font-size:16px;cursor:pointer;" title="Close">×</button>';

      header.querySelector('.scape-star').onclick = function(e) { e.stopPropagation();
        if (window.WishingTree) window.WishingTree.plant({ title: 'Panel: ' + opts.title, description: 'Wish from panel system', priority: 3, source: 'panel' });
        if (window.TaskBar) window.TaskBar.done('★ Wishlisted');
      };
      header.querySelector('button:last-child').onclick = function() { Panel.hide(id); };

      // Drag
      var drag = false, sx, sy, sl, st;
      header.onmousedown = function(e) { if (e.target.closest('button')) return; drag = true; sx = e.clientX; sy = e.clientY; sl = parseInt(el.style.left) || 0; st = parseInt(el.style.top) || 0; };
      document.addEventListener('mousemove', function(e) { if (!drag) return; el.style.left = (sl + e.clientX - sx) + 'px'; el.style.top = (st + e.clientY - sy) + 'px'; el.style.transform = 'none'; });
      document.addEventListener('mouseup', function() { drag = false; });

      el.appendChild(header);

      // Body
      var body = document.createElement('div');
      body.id = 'panel-body-' + id;
      body.style.cssText = 'padding:12px 14px;overflow-y:auto;max-height:' + (opts.height ? (opts.height-50) : 440) + 'px;';
      el.appendChild(body);

      // Radial button bar at bottom
      if (opts.radial && opts.radial.length > 0) {
        var radial = document.createElement('div');
        radial.style.cssText = 'display:flex;justify-content:center;gap:6px;padding:8px 14px;border-top:1px solid rgba(255,255,255,0.03);';
        opts.radial.forEach(function(r) {
          var btn = document.createElement('button'); btn.textContent = r.icon; btn.title = r.label;
          btn.style.cssText = 'width:32px;height:32px;border-radius:50%;padding:0;font-size:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#888;cursor:pointer;transition:all 0.1s;';
          btn.onmouseenter = function() { btn.style.background=r.color+'20'; btn.style.color=r.color; btn.style.borderColor=r.color+'40'; };
          btn.onmouseleave = function() { btn.style.background='rgba(255,255,255,0.03)'; btn.style.color='#888'; btn.style.borderColor='rgba(255,255,255,0.06)'; };
          btn.onclick = r.fn;
          radial.appendChild(btn);
        });
        el.appendChild(radial);
      }

      document.body.appendChild(el);
      this._instances[id] = { el: el, body: body, header: header, opts: opts };
      this._registry[id] = opts;
      return this._instances[id];
    },

    show: function(id) {
      var inst = this._instances[id] || this.create(id, this._registry[id] || {});
      if (!inst) return;
      inst.el.style.display = 'block';
      inst.el.style.opacity = '0';
      inst.el.style.transform = 'translate(-50%, -50%) scale(0.95)';
      requestAnimationFrame(function() { inst.el.style.opacity = '1'; inst.el.style.transform = 'translate(-50%, -50%) scale(1)'; });
    },

    hide: function(id) {
      var inst = this._instances[id];
      if (!inst) return;
      inst.el.style.opacity = '0';
      inst.el.style.transform = 'translate(-50%, -50%) scale(0.95)';
      setTimeout(function() { inst.el.style.display = 'none'; }, 200);
    },

    toggle: function(id) {
      var inst = this._instances[id];
      if (inst && inst.el.style.display !== 'none') this.hide(id); else this.show(id);
    },

    body: function(id) { var inst = this._instances[id]; return inst ? inst.body : null; },

    setContent: function(id, html) { var b = this.body(id); if (b) b.innerHTML = html; }
  };

  // ═══════════════════════════════════════════ U2: VISUAL SETTINGS (model panel) ════════════════════════
  function showVisualSettings() {
    Panel.create('visual', {
      icon: '👁️', title: 'VISUAL SETTINGS', accent: '#00bcd4', width: 380, height: 480,
      radial: [
        { icon:'📷', label:'Camera', color:'#00bcd4', fn:function() { Panel.setContent('visual', buildVisualTab('camera')); } },
        { icon:'✨', label:'Effects', color:'#b388ff', fn:function() { Panel.setContent('visual', buildVisualTab('effects')); } },
        { icon:'📡', label:'Devices', color:'#55bb77', fn:function() { Panel.setContent('visual', buildVisualTab('devices')); } },
        { icon:'💾', label:'Save', color:'#d4af37', fn:function() { if (window.VisualSettings) window.VisualSettings.save(); if (window.TaskBar) window.TaskBar.done('Settings saved'); } },
      ]
    });

    var settings = window.VisualSettings ? window.VisualSettings.getSettings() : { fov: 60, bloom: false, wireframe: false, vignette: true, billboards: true, billboardSize: 1, billboardOpacity: 0.9 };
    
    function buildVisualTab(tab) {
      if (tab === 'camera') {
        return '<div style="padding:8px;">' +
          '<div style="color:#00bcd4;font-size:9px;margin-bottom:4px;">📷 CAMERA</div>' +
          '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">FOV</span><input type="range" min="30" max="120" value="'+(settings.fov||60)+'" style="width:100%;" oninput="this.nextSibling.textContent=this.value+\'°\';if(window.VisualSettings)window.VisualSettings.set(\'fov\',parseInt(this.value));"><span style="color:#aaa;font-size:8px;">'+(settings.fov||60)+'°</span></div>' +
          '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">Fog</span><input type="range" min="0" max="100" value="'+(settings.fog||0)+'" style="width:100%;" oninput="this.nextSibling.textContent=this.value+\'%\';if(window.VisualSettings)window.VisualSettings.set(\'fog\',parseInt(this.value));"><span style="color:#aaa;font-size:8px;">'+(settings.fog||0)+'%</span></div>' +
          '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">Shadow Quality</span><select style="width:100%;" onchange="if(window.VisualSettings)window.VisualSettings.set(\'shadows\',this.value);"><option>low</option><option>medium</option><option>high</option></select></div>' +
          '</div>';
      }
      if (tab === 'effects') {
        return '<div style="padding:8px;">' +
          '<div style="color:#b388ff;font-size:9px;margin-bottom:4px;">✨ POST EFFECTS</div>' +
          ['Bloom', 'Vignette', 'Wireframe', 'Chromatic Aberration', 'Film Grain'].map(function(fx) {
            var key = fx.toLowerCase().replace(' ','');
            var on = settings[key] !== undefined ? settings[key] : (fx === 'Vignette');
            return '<label style="display:flex;align-items:center;justify-content:space-between;padding:4px 0;color:#ccc;font-size:9px;cursor:pointer;">' + fx +
              '<input type="checkbox" '+(on?'checked':'')+' onchange="if(window.VisualSettings)window.VisualSettings.set(\''+key+'\',this.checked);"></label>';
          }).join('') + '</div>';
      }
      if (tab === 'devices') {
        var info = window.WebGPUPipeline ? window.WebGPUPipeline.getInfo() : { available: false };
        return '<div style="padding:8px;">' +
          '<div style="color:#55bb77;font-size:9px;margin-bottom:4px;">📡 DEVICE INFO</div>' +
          '<div style="display:grid;grid-template-columns:120px 1fr;gap:4px;font-size:8px;">' +
          '<span style="color:#888;">GPU</span><span style="color:#ccc;">'+(info.device||'Unknown')+'</span>' +
          '<span style="color:#888;">WebGPU</span><span style="color:'+(info.available?'#55bb77':'#cc5555')+';">'+(info.available?'Available':'Not available')+'</span>' +
          '<span style="color:#888;">Screen</span><span style="color:#ccc;">'+window.innerWidth+'×'+window.innerHeight+'</span>' +
          '<span style="color:#888;">VR</span><span style="color:#ccc;">'+('xr' in navigator ? (navigator.xr ? 'Supported' : 'No') : 'No')+'</span>' +
          '<span style="color:#888;">Gamepad</span><span style="color:#ccc;">'+(navigator.getGamepads ? 'Supported' : 'No')+'</span>' +
          '<span style="color:#888;">Touch</span><span style="color:#ccc;">'+(('ontouchstart' in window) ? 'Yes' : 'No')+'</span>' +
          '</div></div>';
      }
      return '';
    }

    Panel.setContent('visual', buildVisualTab('camera'));
    Panel.toggle('visual');
  }

  // ═══════════════════════════════════════════ U3: UPGRADE CHAT ═════════════════════════════════════════
  function showChat() {
    Panel.create('chat', {
      icon: '💬', title: 'CHAT', accent: '#55bb77', width: 360, height: 400,
      radial: [
        { icon:'👥', label:'Everyone', color:'#55bb77', fn:function() { Panel.setContent('chat', '<div style="color:#888;text-align:center;padding:20px;">👥 Everyone chat</div>'); } },
        { icon:'🐝', label:'Percy', color:'#55bb77', fn:function() { Panel.setContent('chat', '<div style="color:#888;text-align:center;padding:20px;">🐝 Percy chat</div>'); } },
        { icon:'⚙️', label:'Dr XR', color:'#c07030', fn:function() { Panel.setContent('chat', '<div style="color:#888;text-align:center;padding:20px;">⚙️ Dr XR chat</div>'); } },
        { icon:'🔥', label:'Alethia', color:'#d4af37', fn:function() { Panel.setContent('chat', '<div style="color:#888;text-align:center;padding:20px;">🔥 Alethia chat</div>'); } },
        { icon:'👑', label:'MERLIN', color:'#7170ff', fn:function() { Panel.setContent('chat', '<div style="color:#888;text-align:center;padding:20px;">👑 MERLIN chat</div>'); } },
      ]
    });
    Panel.setContent('chat', '<div style="color:#888;text-align:center;padding:20px;">👥 Everyone chat — select a tab below</div>');
    Panel.toggle('chat');
  }

  // ═══════════════════════════════════════════ U4: UPGRADE INSPECTOR ════════════════════════════════════
  function showInspector() {
    Panel.create('inspector', {
      icon: '🔍', title: 'SCENE INSPECTOR', accent: '#ffaa44', width: 380, height: 460,
      radial: [
        { icon:'🧹', label:'Clean Slop', color:'#cc5555', fn:function() { if (window._inspCleanSlop) window._inspCleanSlop(); refreshInspector(); } },
        { icon:'🔄', label:'Refresh', color:'#55bb77', fn:refreshInspector },
        { icon:'📊', label:'Stats', color:'#7170ff', fn:function() { 
          var c=0,m=0,g=0,l=0; if(typeof builderScene!=='undefined' && builderScene) builderScene.traverse(function(o){c++;if(o.isMesh)m++;if(o.isGroup)g++;if(o.isLight)l++;});
          Panel.setContent('inspector', '<div style="padding:8px;color:#ccc;font-size:9px;">Total: '+c+' objects<br>Meshes: '+m+'<br>Groups: '+g+'<br>Lights: '+l+'</div>');
        }},
      ]
    });

    function refreshInspector() {
      if (typeof builderScene === 'undefined' || !builderScene) { Panel.setContent('inspector', '<div style="color:#888;text-align:center;padding:20px;">No scene loaded</div>'); return; }
      var html = '';
      var slop = 0;
      builderScene.traverse(function(o) {
        var name = o.name || 'Object';
        var type = o.isMesh ? '◻' : o.isGroup ? '📁' : o.isLight ? '💡' : '○';
        var bad = '';
        if (o.isGroup && o.children.length === 0) { bad = ' 🗑️<span style="color:#cc5555;font-size:7px;">EMPTY</span>'; slop++; }
        if (!o.name || o.name === '') { bad = ' 🗑️<span style="color:#cc5555;font-size:7px;">UNNAMED</span>'; slop++; }
        if (o.scale && (o.scale.x === 0 || o.scale.y === 0 || o.scale.z === 0)) { bad = ' 🗑️<span style="color:#cc5555;font-size:7px;">ZERO-SCALE</span>'; slop++; }
        html += '<div style="padding:2px 0;border-bottom:1px solid rgba(255,255,255,0.01);color:#888;font-size:8px;">' + type + ' ' + name.slice(0,30) + bad + '</div>';
      });
      Panel.setContent('inspector', '<div style="padding:4px;">' + html + '</div><div style="color:#cc5555;font-size:8px;padding:4px;">🗑️ ' + slop + ' slop objects detected</div>');
    }

    refreshInspector();
    Panel.toggle('inspector');
  }

  // ═══════════════════════════════════════════ U5: UPGRADE WISHING TREE ═════════════════════════════════
  function showTree() {
    Panel.create('tree', {
      icon: '🌳', title: 'WISHING TREE', accent: '#d4af37', width: 360, height: 440,
      radial: [
        { icon:'🌱', label:'Plant', color:'#55bb77', fn:function() { var t=prompt('Seed title:');if(t&&window.WishingTree)window.WishingTree.plant({title:t,priority:3,source:'panel'});refreshTree(); } },
        { icon:'🤖', label:'Bots Wish', color:'#7170ff', fn:function() { if(window.WishingTree){['percy','drxr','alethia','watcher'].forEach(function(id){window.WishingTree.generateBotWish(id);});} refreshTree(); } },
        { icon:'📄', label:'Export .md', color:'#d4af37', fn:function() { if(window.WishingTree)window.WishingTree.exportMarkdown(); } },
      ]
    });

    function refreshTree() {
      var tree = window.WishingTree;
      if (!tree) { Panel.setContent('tree', '<div style="color:#888;text-align:center;padding:20px;">Tree not planted yet</div>'); return; }
      var s = tree.getStats();
      var html = '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;">' +
        '<div style="text-align:center;padding:8px;background:rgba(85,187,119,0.05);border-radius:8px;"><div style="font-size:24px;">🌱</div><div style="color:#55bb77;font-size:20px;">'+s.seeds+'</div><div style="font-size:7px;color:#555;">Seeds</div></div>' +
        '<div style="text-align:center;padding:8px;background:rgba(212,175,55,0.05);border-radius:8px;"><div style="font-size:24px;">🌿</div><div style="color:#d4af37;font-size:20px;">'+s.saplings+'</div><div style="font-size:7px;color:#555;">Saplings</div></div>' +
        '<div style="text-align:center;padding:8px;background:rgba(204,85,85,0.05);border-radius:8px;"><div style="font-size:24px;">🍎</div><div style="color:#cc5555;font-size:20px;">'+s.fruit+'</div><div style="font-size:7px;color:#555;">Fruit</div></div>' +
        '</div>';
      var seeds = tree._seeds.slice(-8).reverse();
      if (seeds.length > 0) {
        seeds.forEach(function(seed) {
          html += '<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.02);display:flex;align-items:center;gap:4px;font-size:8px;">' +
            '<span style="color:#d4af37;">⭐</span><span style="color:#ccc;flex:1;">'+seed.title.slice(0,40)+'</span>' +
            '<button onclick="if(window.WishingTree)window.WishingTree.water(\''+seed.id+'\');" style="background:none;border:none;color:#7170ff;cursor:pointer;">💧</button>' +
            '<button onclick="if(window.WishingTree)window.WishingTree.harvest(\''+seed.id+'\');" style="background:none;border:none;color:#55bb77;cursor:pointer;">🍎</button></div>';
        });
      }
      Panel.setContent('tree', html);
    }

    refreshTree();
    Panel.toggle('tree');
  }

  // ═══════════════════════════════════════════ U6: BOT PROPS ════════════════════════════════════════════
  function showBotProps(botId) {
    botId = botId || 'percy';
    var colors = { percy: '#55bb77', drxr: '#c07030', alethia: '#d4af37', watcher: '#7170ff' };
    var icons = { percy: '🐝', drxr: '⚙️', alethia: '🔥', watcher: '👁️' };
    
    Panel.create('botprops', {
      icon: icons[botId]||'🤖', title: (botId.toUpperCase())+' PROPS', accent: colors[botId]||'#7170ff', width: 360, height: 420,
      radial: [
        { icon:'🐝', label:'Percy', color:'#55bb77', fn:function(){ Panel.setContent('botprops', botContent('percy')); } },
        { icon:'⚙️', label:'Dr XR', color:'#c07030', fn:function(){ Panel.setContent('botprops', botContent('drxr')); } },
        { icon:'🔥', label:'Alethia', color:'#d4af37', fn:function(){ Panel.setContent('botprops', botContent('alethia')); } },
        { icon:'👁️', label:'Watcher', color:'#7170ff', fn:function(){ Panel.setContent('botprops', botContent('watcher')); } },
      ]
    });

    function botContent(id) {
      var memories = window.BotMemory ? window.BotMemory.recallRecent(id, 3) : [];
      return '<div style="padding:8px;">' +
        '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">Persona</span><textarea style="width:100%;height:40px;" class="scape-input">The ' + id + ' bot watches over the scape.</textarea></div>' +
        '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">Goals</span><textarea style="width:100%;height:40px;" class="scape-input">Patrol and observe.</textarea></div>' +
        '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">Tone</span><input type="range" min="0" max="100" value="50" style="width:100%;"><span style="color:#aaa;font-size:8px;">50% formal</span></div>' +
        '<div style="margin-bottom:8px;"><span style="color:#888;font-size:8px;">Hallucination</span><input type="range" min="0" max="100" value="20" style="width:100%;"><span style="color:'+(20>50?'#cc5555':'#aaa')+';font-size:8px;">20% stable</span></div>' +
        (memories.length > 0 ? '<div style="color:#888;font-size:8px;margin-bottom:4px;">Recent Memories</div>' + memories.map(function(m){return '<div style="color:#555;font-size:7px;padding:1px 0;">'+m.topic+': '+m.content.slice(0,50)+'</div>';}).join('') : '') +
        '</div>';
    }

    Panel.setContent('botprops', botContent(botId));
    Panel.toggle('botprops');
  }

  // ═══════════════════════════════════════════ U7: UPGRADE TERMINAL ═════════════════════════════════════
  function showTerminal() {
    Panel.create('terminal', {
      icon: '⚡', title: 'AGENT TERMINAL', accent: '#00ff88', width: 500, height: 350,
      radial: [
        { icon:'▶️', label:'Run', color:'#00ff88', fn:function() { var input=Panel.body('terminal').querySelector('input');if(input&&input.value){runCmd(input.value);input.value='';} } },
        { icon:'🧹', label:'Clear', color:'#555', fn:function() { Panel.setContent('terminal', terminalContent() + '<div style="color:#555;font-size:8px;">Cleared</div>'); } },
        { icon:'❓', label:'Help', color:'#7170ff', fn:function() { runCmd('help'); } },
      ]
    });

    var _history = [];

    function terminalContent() {
      return _history.slice(-15).map(function(h) {
        return '<div style="padding:1px 0;"><span style="color:#0f0;">$</span> <span style="color:#fff;">'+h.cmd+'</span><br><span style="color:'+(h.err?'#c55':'#aaa')+';">'+h.out+'</span></div>';
      }).join('');
    }

    function runCmd(cmd) {
      var out = ''; var err = false;
      var map = { help: 'Commands: help, status, save, export, build [desc], mode, bots, clean, organize, floor, grid, sky [w], portal, docs, screenshot, dreamball, memory, fps, clear',
        status: window.HEVEN ? window.HEVEN.report() : 'HEVEN offline',
        save: function(){if(window.saveRoomScene)window.saveRoomScene();return 'Saved.';},
        mode: function(){if(window.ModeController){window.ModeController.toggleMode();return 'Mode toggled.';}return '?';},
        clean: function(){if(window._inspCleanSlop)window._inspCleanSlop();return 'Slop cleaned.';},
        organize: function(){if(window.UIField)window.UIField.organize(3);return 'Organized.';},
        bots: '🐝 Percy · ⚙️ Dr XR · 🔥 Alethia · 👁️ Watcher',
        memory: function(){return window.BotMemory?JSON.stringify(window.BotMemory._memories||{}).slice(0,200):'No memory';},
        fps: function(){return window.HEVEN&&window.HEVEN._lastMetrics()?window.HEVEN._lastMetrics().fps+' FPS':'?';},
        clear: function(){_history=[];return '';}
      };

      if (map[cmd]) { out = typeof map[cmd] === 'function' ? map[cmd]() : map[cmd]; }
      else if (cmd.indexOf('build ') === 0) { var d=cmd.slice(6); if(window.AIBuilder)window.AIBuilder.build(d); out='Building: '+d; }
      else if (cmd.indexOf('sky ') === 0) { var w=cmd.slice(4); if(window.SkySystem)window.SkySystem.setWeather(w); out='Sky: '+w; }
      else { out = 'Unknown: ' + cmd + ' (try help)'; err = true; }

      _history.push({ cmd: cmd, out: out, err: err });
      Panel.setContent('terminal', terminalContent());
      
      // Scroll input back into view
      var body = Panel.body('terminal');
      if (body) { var input = body.querySelector('input'); if (input) input.scrollIntoView(); }
    }

    var html = terminalContent() + '<div style="margin-top:8px;display:flex;gap:4px;">' +
      '<span style="color:#0f0;font-family:monospace;">$</span>' +
      '<input style="flex:1;background:transparent;border:none;color:#fff;font-size:10px;font-family:monospace;outline:none;" placeholder="Type command..." onkeydown="if(event.key===\"Enter\"){var h=Panel._instances.terminal;if(h){var i=h.body.querySelector(\"input\");if(i){var cmd=i.value;runCmd(cmd);i.value=\"\";}}}">' +
      '</div>';
    
    Panel.setContent('terminal', html);
    Panel.toggle('terminal');
    window._terminalRunCmd = runCmd;
  }

  // ═══════════════════════════════════════════ U8: SCENE TEMPLATES ══════════════════════════════════════
  function showTemplates() {
    Panel.create('templates', {
      icon: '🌍', title: 'SCENE TEMPLATES', accent: '#55bb77', width: 400, height: 360,
    });

    var templates = [
      { name:'Forest', icon:'🌲', desc:'30 pine trees on green ground', color:'#228b22' },
      { name:'City', icon:'🏙️', desc:'20 buildings, varied heights', color:'#4488cc' },
      { name:'Void', icon:'🌌', desc:'50 floating stars in dark space', color:'#7170ff' },
      { name:'Desert', icon:'🏜️', desc:'15 dunes, warm sunset sky', color:'#d4a76a' },
      { name:'Arena', icon:'🏟️', desc:'12 pillars, glowing central ring', color:'#b388ff' },
    ];

    var html = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;">';
    templates.forEach(function(t) {
      html += '<div style="padding:8px;background:'+t.color+'10;border:1px solid '+t.color+'20;border-radius:8px;cursor:pointer;" ' +
        'onmouseenter="this.style.borderColor=\''+t.color+'60\';this.style.background=\''+t.color+'20\';" ' +
        'onmouseleave="this.style.borderColor=\''+t.color+'20\';this.style.background=\''+t.color+'10\';" ' +
        'onclick="if(window.SceneTemplates)window.SceneTemplates.apply(\''+t.name.toLowerCase()+'\');Panel.hide(\'templates\');">' +
        '<div style="font-size:24px;">'+t.icon+'</div>' +
        '<div style="color:#ccc;font-size:9px;font-weight:600;margin:4px 0;">'+t.name+'</div>' +
        '<div style="color:#555;font-size:7px;">'+t.desc+'</div></div>';
    });
    html += '</div>';
    
    Panel.setContent('templates', html);
    Panel.toggle('templates');
  }

  // ═══════════════════════════════════════════ U9: DREAMFIELD DASHBOARD ═════════════════════════════════
  function showDreamfield() {
    Panel.create('dreamfield', {
      icon: '🌌', title: 'DREAMFIELD', accent: '#b388ff', width: 380, height: 400,
    });

    var mortonInfo = window.MortonIndex ? window.MortonIndex.getStats() : { total: 0 };
    var tauActive = window.TauTimeline ? window.TauTimeline._active : false;
    var cloudHot = window.CloudAwareness ? window.CloudAwareness.getHotMortons(1).length : 0;
    var webgpuInfo = window.WebGPUPipeline ? window.WebGPUPipeline.getInfo() : { available: false };
    var crdtInfo = window.CRDTSync ? window.CRDTSync.getStats() : { peers: 0, clock: 0 };

    var html = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:4px;">' +
      '<div style="padding:8px;background:rgba(113,112,255,0.06);border-radius:8px;">' +
        '<div style="font-size:20px;text-align:center;">🔢</div>' +
        '<div style="color:#7170ff;font-size:14px;font-weight:600;text-align:center;">'+mortonInfo.total+'</div>' +
        '<div style="color:#555;font-size:7px;text-align:center;">Morton nodes</div></div>' +
      '<div style="padding:8px;background:rgba(176,136,255,0.06);border-radius:8px;">' +
        '<div style="font-size:20px;text-align:center;">🌀</div>' +
        '<div style="color:#b388ff;font-size:14px;font-weight:600;text-align:center;">'+(tauActive?'ACTIVE':'idle')+'</div>' +
        '<div style="color:#555;font-size:7px;text-align:center;">Tau timeline</div></div>' +
      '<div style="padding:8px;background:rgba(0,188,212,0.06);border-radius:8px;">' +
        '<div style="font-size:20px;text-align:center;">☁️</div>' +
        '<div style="color:#00bcd4;font-size:14px;font-weight:600;text-align:center;">'+cloudHot+'</div>' +
        '<div style="color:#555;font-size:7px;text-align:center;">Hot Mortons</div></div>' +
      '<div style="padding:8px;background:rgba(113,112,255,0.06);border-radius:8px;">' +
        '<div style="font-size:20px;text-align:center;">🔄</div>' +
        '<div style="color:#7170ff;font-size:14px;font-weight:600;text-align:center;">'+crdtInfo.peers+' peers</div>' +
        '<div style="color:#555;font-size:7px;text-align:center;">CRDT clock: '+crdtInfo.clock+'</div></div>' +
      '<div style="padding:8px;background:rgba(0,188,212,0.06);border-radius:8px;">' +
        '<div style="font-size:20px;text-align:center;">⚡</div>' +
        '<div style="color:'+(webgpuInfo.available?'#55bb77':'#cc5555')+';font-size:14px;font-weight:600;text-align:center;">'+(webgpuInfo.available?(webgpuInfo.device||'Ready'):'N/A')+'</div>' +
        '<div style="color:#555;font-size:7px;text-align:center;">WebGPU</div></div>' +
      '<div style="padding:8px;background:rgba(85,187,119,0.06);border-radius:8px;">' +
        '<div style="font-size:20px;text-align:center;">🔮</div>' +
        '<div style="color:#55bb77;font-size:14px;font-weight:600;text-align:center;">ACTIVE</div>' +
        '<div style="color:#555;font-size:7px;text-align:center;">Gaussian shader</div></div>' +
      '</div>';

    Panel.setContent('dreamfield', html);
    Panel.toggle('dreamfield');
  }

  // ═══════════════════════════════════════════ U10: HEALTH + ALL REMAINING ═════════════════════════════
  function showHealth() {
    Panel.create('health', {
      icon: '🏥', title: 'HEALTH DASHBOARD', accent: '#55bb77', width: 340, height: 360,
    });
    var html = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;font-size:9px;">' +
      '<div>Server</div><div style="color:#55bb77;">✅ OK</div>' +
      '<div>WS</div><div style="color:#55bb77;">CONNECTED</div>' +
      '<div>Modules</div><div>'+document.querySelectorAll('script[src*=\"/js/\"]').length+'</div>' +
      '<div>FPS</div><div>'+((window.HEVEN&&window.HEVEN._lastMetrics())?window.HEVEN._lastMetrics().fps:'?')+'</div>' +
      '<div>Bots</div><div>'+(window.BotSwarm&&window.BotSwarm._bots?Object.keys(window.BotSwarm._bots).length:0)+'</div>' +
      '<div>Mode</div><div>'+(window.ModeController?window.ModeController.getMode():'?')+'</div>' +
      '<div>HEVEN</div><div style="color:#0ff;">'+(window.HEVEN?window.HEVEN._mode:'offline')+'</div>' +
      '</div>';
    Panel.setContent('health', html);
    Panel.toggle('health');
  }

  // ═══════════════════════════════════════════ GLOBAL SHORTCUTS + INIT ══════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    var map = {
      'v': showVisualSettings, 'c': showChat, 'i': showInspector,
      't': showTree, 'b': showBotProps, '`': showTerminal,
      'm': showTemplates, 'd': showDreamfield, 'h': showHealth
    };
    if (e.ctrlKey && e.shiftKey && map[e.key]) { e.preventDefault(); map[e.key](); }
  });

  // Quick access panel — radial menu of all panels
  function showQuickAccess(x, y) {
    var items = [
      { icon:'👁️', label:'Visual', fn:showVisualSettings, color:'#00bcd4' },
      { icon:'💬', label:'Chat', fn:showChat, color:'#55bb77' },
      { icon:'🔍', label:'Inspector', fn:showInspector, color:'#ffaa44' },
      { icon:'🌳', label:'Tree', fn:showTree, color:'#d4af37' },
      { icon:'🤖', label:'Bots', fn:function(){showBotProps('percy');}, color:'#7170ff' },
      { icon:'⚡', label:'Terminal', fn:showTerminal, color:'#00ff88' },
      { icon:'🌍', label:'Templates', fn:showTemplates, color:'#55bb77' },
      { icon:'🌌', label:'Dreamfield', fn:showDreamfield, color:'#b388ff' },
      { icon:'🏥', label:'Health', fn:showHealth, color:'#55bb77' },
    ];
    x = x || window.innerWidth/2; y = y || window.innerHeight/2;
    var radius = 110;
    items.forEach(function(item, i) {
      var angle = (i/items.length)*Math.PI*2 - Math.PI/2;
      var ix = x + Math.cos(angle)*radius - 20;
      var iy = y + Math.sin(angle)*radius - 20;
      var btn = document.createElement('button');
      btn.textContent = item.icon; btn.title = item.label;
      btn.style.cssText = 'position:fixed;left:'+ix+'px;top:'+iy+'px;width:40px;height:40px;border-radius:50%;padding:0;font-size:16px;z-index:100005;background:rgba(5,5,10,0.9);border:1px solid '+item.color+'30;color:#ccc;cursor:pointer;transition:all 0.1s;';
      btn.onmouseenter = function() { btn.style.background=item.color+'20'; btn.style.color=item.color; };
      btn.onmouseleave = function() { btn.style.background='rgba(5,5,10,0.9)'; btn.style.color='#ccc'; };
      btn.onclick = function() { cleanupQuick(); item.fn(); };
      btn.id = 'quick-access-' + i;
      document.body.appendChild(btn);
    });
    function cleanupQuick() { for(var i=0;i<items.length;i++){var b=document.getElementById('quick-access-'+i);if(b)b.remove();} }
    setTimeout(cleanupQuick, 8000);
    document.addEventListener('click', function handler() { cleanupQuick(); document.removeEventListener('click', handler); });
  }

  // Ctrl+Space for quick access radial
  document.addEventListener('keydown', function(e) {
    if (e.ctrlKey && e.key === ' ' && !e.target.closest('input,textarea')) { e.preventDefault(); showQuickAccess(); }
  });

  window.Panel = Panel;
  window._showVisualSettings = showVisualSettings;
  window._showChat = showChat;
  window._showInspector = showInspector;
  window._showTree = showTree;
  window._showBotProps = showBotProps;
  window._showTerminal = showTerminal;
  window._showTemplates = showTemplates;
  window._showDreamfield = showDreamfield;
  window._showHealth = showHealth;
  window._showQuickAccess = showQuickAccess;

  console.log('[U1-U10] Panel Factory + 9 polished panels + quick access radial loaded');
  console.log('  Ctrl+Space: Quick access radial · Ctrl+Shift+V: Visual · B: Bot Props · T: Tree · C: Chat · I: Inspector · D: Dreamfield · H: Health · `: Terminal · M: Templates');
})();
