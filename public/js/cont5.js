// ═══ BATCH: AUTO-SAVE + BACKUP CLOUD + UNDO + HISTORY + SESSION ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: AUTO-SAVE every 2 minutes
var AutoSaver={_iv:null,_interval:120000,start:function(){var self=this;this._iv=setInterval(function(){if(self._save)self._save();},this._interval);console.log('[AutoSave] Every '+this._interval/60000+'min');},_save:function(){if(!S)return;var d=[];S.traverse(function(o){if(o.isMesh)d.push({n:o.name,p:[o.position.x,o.position.y,o.position.z],r:[o.rotation.x,o.rotation.y,o.rotation.z],s:[o.scale.x,o.scale.y,o.scale.z]});});try{localStorage.setItem('scape-autosave',JSON.stringify({t:Date.now(),c:d.length,d:d}));task('Auto-saved '+d.length);}catch(e){}}};

// 2: BACKUP SLOTS — multiple backups
var BackupSlots={MAX:5,_list:[],save:function(){if(!S)return;var d={t:Date.now(),o:[]};S.traverse(function(o){if(o.isMesh)d.o.push({n:o.name,u:o.uuid,p:[o.position.x,o.position.y,o.position.z]});});this._list.unshift(d);if(this._list.length>this.MAX)this._list.pop();try{localStorage.setItem('scape-backups',JSON.stringify(this._list));task('Backup saved ('+this._list.length+'/'+this.MAX+')');}catch(e){}},load:function(){try{this._list=JSON.parse(localStorage.getItem('scape-backups')||'[]');}catch(e){this._list=[];}return this._list;},restore:function(idx){var d=this._list[idx];if(!d)return;if(!S)return;var map={};S.traverse(function(o){if(o.uuid)map[o.uuid]=o;});d.o.forEach(function(so){var o=map[so.uuid];if(o){o.position.set(so.p[0],so.p[1],so.p[2]);}});task('Restored backup '+idx);}};

// 3: UNDO/REDO with max depth
var UndoStack={_undo:[],_redo:[],MAX:50,push:function(){if(!S)return;var d=[];S.traverse(function(o){if(o.isMesh)d.push({u:o.uuid,p:[o.position.x,o.position.y,o.position.z],r:[o.rotation.x,o.rotation.y,o.rotation.z],s:[o.scale.x,o.scale.y,o.scale.z]});});this._undo.push(d);this._redo=[];if(this._undo.length>this.MAX)this._undo.shift();},undo:function(){if(this._undo.length===0)return;var cur=[];S.traverse(function(o){if(o.isMesh)cur.push(o);});this._redo.push(cur);var prev=this._undo.pop();if(!S)return;var map={};S.traverse(function(o){if(o.uuid)map[o.uuid]=o;});prev.forEach(function(s){var o=map[s.u];if(o){o.position.set(s.p[0],s.p[1],s.p[2]);o.rotation.set(s.r[0],s.r[1],s.r[2]);o.scale.set(s.s[0],s.s[1],s.s[2]);}});task('Undo ('+this._undo.length+' left)');},redo:function(){if(this._redo.length===0)return;var cur=[];S.traverse(function(o){if(o.isMesh)cur.push(o);});this._undo.push(cur);var next=this._redo.pop();var map={};S.traverse(function(o){if(o.uuid)map[o.uuid]=o;});next.forEach(function(s){var o=map[s.uuid];if(o){o.position.set(s.p[0],s.p[1],s.p[2]);o.rotation.set(s.r[0],s.r[1],s.r[2]);o.scale.set(s.s[0],s.s[1],s.s[2]);}});task('Redo');}};

// 4: COMMAND HISTORY — track what happened
var CmdLog={_log:[],MAX:200,add:function(cmd){this._log.push({t:Date.now(),cmd:cmd});if(this._log.length>this.MAX)this._log.shift();try{localStorage.setItem('scape-cmdlog',JSON.stringify(this._log.slice(-50)));}catch(e){}},get:function(){return this._log;},panel:function(){var self=this;if(!window.Panel||!window.Panel.create)return;window.Panel.create('cmdlog',{icon:'📜',title:'COMMAND LOG',accent:'#888',width:340,height:320});var h='';self._log.slice(-20).reverse().forEach(function(c){h+='<div style=padding:2px 0;font-size:8px;border-bottom:1px solid rgba(255,255,255,0.01);><span style=color:#555;>'+new Date(c.t).toLocaleTimeString()+'</span> <span style=color:#ccc;>'+c.cmd+'</span></div>';});window.Panel.setContent('cmdlog',h);window.Panel.toggle('cmdlog');}};

// 5: SESSION STATS
var SessionStats={_start:Date.now(),uptime:function(){return Math.floor((Date.now()-this._start)/1000);},report:function(){var s={uptime:this.uptime(),modules:document.querySelectorAll('script[src*=js/]').length,objects:S?S.children.length:0,undoLen:UndoStack._undo.length,cmdLen:CmdLog._log.length};console.log('Session:',JSON.stringify(s));return s;}};

// Keyboard
document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.ctrlKey&&e.key==='z'&&!e.shiftKey){e.preventDefault();UndoStack.undo();}
  if(e.ctrlKey&&e.shiftKey&&e.key==='Z'){e.preventDefault();UndoStack.redo();}
  if(e.ctrlKey&&e.key==='s'){e.preventDefault();BackupSlots.save();}
});

setTimeout(function(){AutoSaver.start();BackupSlots.load();},5000);

window.AutoSaver=AutoSaver;window.BackupSlots=BackupSlots;window.UndoStack=UndoStack;window.CmdLog=CmdLog;window.SessionStats=SessionStats;
console.log('[Batch] AutoSave, Backups, Undo/Redo, CmdLog, SessionStats loaded');
console.log('  Ctrl+Z: Undo · Ctrl+Shift+Z: Redo · Ctrl+S: Save backup');
})();
