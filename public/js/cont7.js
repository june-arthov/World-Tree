// ═══ QUALITY BATCH: SHORTCUTS + THEMES + LOADING + TOAST + SETTINGS ═══
(function(){'use strict';var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};
var S,C;setTimeout(function(){S=window.activeScene||(typeof builderScene!=='undefined'?builderScene:null);C=window.activeCamera||(typeof builderCamera!=='undefined'?builderCamera:null);},3000);

// 1: SHORTCUT CHEATSHEET
window.shortcutSheet=function(){var s=[
  ['Tab','Toggle mode'],['Ctrl+Z','Undo'],['Ctrl+Shift+Z','Redo'],
  ['Ctrl+S','Save'],['Ctrl+F','Zoom fit'],['Ctrl+B','Bookmark'],
  ['Alt+1-3','View presets'],['Ctrl+E','Explode'],['F1','Spawner'],
  ['Alt+0','Reset view'],['Ctrl+R','Render mode'],['G','Grid snap'],
  ['W','Wireframe'],['B','Billboards'],['P','Particles'],
  ['R','Radio'],['H','Help guide'],['/','Command bar']
];console.table(s);if(window.UIX10)s.forEach(function(k){UIX10.toast(k[0]+': '+k[1],1500,'#888');});return s;};

// 2: THEME SWITCHER
window.themes={dark:function(){document.body.style.background='#050510';document.body.style.color='#ccc';var all=document.querySelectorAll('*');all.forEach(function(el){if(el.style)el.style.color='';});task('Dark theme');},light:function(){document.body.style.background='#f0f0f5';document.body.style.color='#222';task('Light theme');},cyber:function(){document.body.style.background='#000510';var canvas=document.querySelector('canvas');if(canvas)canvas.style.filter='hue-rotate(260deg) saturate(1.5)';task('Cyberpunk theme');},reset:function(){document.body.style.background='';document.body.style.color='';var canvas=document.querySelector('canvas');if(canvas)canvas.style.filter='';task('Theme reset');}};

// 3: LOADING SCREEN
var LoadScreen={_el:null,show:function(msg,dur){if(this._el){this._el.remove();}this._el=document.createElement('div');this._el.innerHTML='<div style=text-align:center;padding-top:40vh;><div style=font-size:36px;>🌌</div><div style=color:#7170ff;font-family:monospace;margin-top:12px;>'+ (msg||'Loading...') +'</div><div style=width:100px;height:2px;background:#7170ff33;margin:12px auto;overflow:hidden;><div id=load-bar style=width:0;height:100%;background:#7170ff;transition:width 0.3s;></div></div></div>';this._el.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(5,5,10,0.95);';document.body.appendChild(this._el);setTimeout(function(){var bar=document.getElementById('load-bar');if(bar)bar.style.width='100%';},100);setTimeout(function(){if(LoadScreen._el){LoadScreen._el.style.opacity='0';LoadScreen._el.style.transition='opacity 0.3s';setTimeout(function(){if(LoadScreen._el)LoadScreen._el.remove();LoadScreen._el=null;},300);}},dur||2000);}};

// 4: GLOBAL SETTINGS PANEL
window.GlobalSettings={_data:{autosave:true,shadows:true,wireframe:false,grid:false,particles:false,fps:true,sound:false},get:function(k){return this._data[k];},set:function(k,v){this._data[k]=v;try{localStorage.setItem('scapes-settings',JSON.stringify(this._data));}catch(e){}this.apply();},apply:function(){var d=this._data;if(d.fps&&window.PerfHUD)PerfHUD.show();else if(window.PerfHUD)PerfHUD.hide();if(d.autosave&&window.AutoSaver)AutoSaver.start();},load:function(){try{Object.assign(this._data,JSON.parse(localStorage.getItem('scapes-settings')||'{}'));}catch(e){}this.apply();},panel:function(){if(!window.Panel||!window.Panel.create)return;window.Panel.create('settings',{icon:'⚙️',title:'SETTINGS',accent:'#888',width:300,height:340});var self=this;var h='<div style=color:#888;font-size:11px;font-weight:600;>⚙️ SETTINGS</div>';Object.keys(this._data).forEach(function(k){var v=self._data[k];h+='<label style=display:flex;justify-content:space-between;align-items:center;padding:4px 0;color:#ccc;font-size:9px;>'+k+'<input type=checkbox '+(v?'checked':'')+' onchange="GlobalSettings.set(\''+k+'\',this.checked);GlobalSettings.panel();" style=accent-color:#7170ff;></label>';});window.Panel.setContent('settings',h);window.Panel.toggle('settings');}};

// 5: WELCOME MAT
setTimeout(function(){var w=localStorage.getItem('scapes-visited');if(!w){LoadScreen.show('Welcome to World-Tree OS',2500);localStorage.setItem('scapes-visited','true');}GlobalSettings.load();},2000);

window.shortcutSheet=shortcutSheet;window.themes=themes;window.LoadScreen=LoadScreen;window.GlobalSettings=GlobalSettings;
console.log('[Quality] Shortcuts, Themes, Loading, Settings loaded');
})();
