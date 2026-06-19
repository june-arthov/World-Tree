// ═══ X10-200: FINAL PUSH TO 200 — QUICK ACTIONS + TEMPLATES + GUIDES + VALIDATION + CLEANUP ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// ═══════════════════════════════════════════ 1: QUICK ACTION BAR (floating bottom) ════════════════════════
var QuickBar={_bar:null,_btns:[],
  create:function(){if(this._bar)return;this._bar=document.createElement('div');this._bar.id='quick-bar';this._bar.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:99993;display:flex;gap:8px;padding:6px 14px;background:rgba(5,5,10,0.95);border-radius:20px;border:1px solid rgba(255,255,255,0.05);';
    var items=[{icon:'💾',label:'Save',fn:function(){if(window.saveAll)saveAll();UIX10.toast('Saved');}},{icon:'📸',label:'Snap',fn:function(){if(ExportX10)ExportX10.png();}},{icon:'🔄',label:'Reset',fn:function(){if(window.resetCam)resetCam();}},{icon:'✨',label:'Bloom',fn:function(){CameraX10.setBloom(true);}},{icon:'🌱',label:'Seed',fn:function(){if(window.Grove)Grove.scatter(10);}},{icon:'📋',label:'All',fn:function(){if(window._councilPanel)window._councilPanel();}}];
    var self=this;items.forEach(function(it){var b=document.createElement('button');b.textContent=it.icon;b.title=it.label;b.style.cssText='width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.03);color:#ccc;font-size:14px;cursor:pointer;transition:all 0.2s;';b.onmouseenter=function(){b.style.background='rgba(113,112,255,0.15)';b.style.transform='scale(1.1)';b.style.borderColor='#7170ff40';};b.onmouseleave=function(){b.style.background='rgba(255,255,255,0.03)';b.style.transform='scale(1)';b.style.borderColor='rgba(255,255,255,0.08)';};b.onclick=function(){it.fn();b.style.transform='scale(0.9)';setTimeout(function(){b.style.transform='scale(1)';},100);};self._bar.appendChild(b);self._btns.push(b);});
    document.body.appendChild(this._bar);console.log('[QuickBar] Floating actions bar created');
  }
};

// ═══════════════════════════════════════════ 2: SCENE TEMPLATE CARDS ═══════════════════════════════════════
var TemplateCards={_cards:[{name:'Forest',icon:'🌲',desc:'30 trees + terrain',fn:function(){if(window.SceneTemplates)window.SceneTemplates.apply('forest');}},{name:'City',icon:'🏙️',desc:'20 buildings',fn:function(){if(window.SceneTemplates)window.SceneTemplates.apply('city');}},{name:'Void',icon:'🌌',desc:'50 stars + dark',fn:function(){if(window.SceneTemplates)window.SceneTemplates.apply('void');}},{name:'Desert',icon:'🏜️',desc:'15 dunes',fn:function(){if(window.SceneTemplates)window.SceneTemplates.apply('desert');}},{name:'Arena',icon:'🏟️',desc:'12 pillars',fn:function(){if(window.SceneTemplates)window.SceneTemplates.apply('arena');}},{name:'Empty',icon:'⬜',desc:'Clean slate',fn:function(){if(window.removeAll)removeAll();}},],
  panel:function(){if(!window.Panel||!window.Panel.create)return;window.Panel.create('templates',{icon:'🎴',title:'TEMPLATES',accent:'#d4af37',width:360,height:340});
    var h='<div style=color:#d4af37;font-size:12px;font-weight:600;margin-bottom:8px;>🎴 SCENE TEMPLATES</div><div style=display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;>';
    this._cards.forEach(function(c){h+='<div style=padding:10px 6px;background:rgba(255,255,255,0.02);border-radius:8px;cursor:pointer;text-align:center;'+(c.name==='Empty'?'border:1px dashed rgba(255,85,85,0.2);':'')+' onclick="var c=TemplateCards._cards.find(function(x){return x.name===\''+c.name+'\'});if(c&&c.fn)c.fn();TemplateCards.panel();"><div style=font-size:24px;>'+c.icon+'</div><div style=color:#ccc;font-size:8px;margin-top:4px;>'+c.name+'</div><div style=color:#555;font-size:7px;>'+c.desc+'</div></div>';});
    h+='</div>';window.Panel.setContent('templates',h);window.Panel.toggle('templates');}
};

// ═══════════════════════════════════════════ 3: GUIDE OVERLAY — tutorial steps ════════════════════════════
var Guide={_step:0,_steps:[{title:'Welcome',text:'This is your 3D scape. Explore with mouse. Press Tab to change modes.',pos:'center'},{title:'Objects',text:'Press F1 to spawn objects. Right-click for radial menu.',pos:'bottom'},{title:'Camera',text:'Ctrl+Shift+V for camera settings. Bloom, wireframe, fog.',pos:'top-right'},{title:'Council',text:'Click 🔮 bottom-left for Percy, Dr XR, and Alethia.',pos:'bottom-left'},{title:'Ready',text:'Press H for help anytime. Press / for command bar.',pos:'center'}],
  start:function(){this._step=0;this.show();},
  show:function(){var s=this._steps[this._step];if(!s)return;var el=document.createElement('div');el.id='guide-overlay';el.style.cssText='position:fixed;z-index:100010;padding:14px 20px;background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.3);border-radius:12px;font-family:monospace;max-width:280px;';
    if(s.pos==='center')el.style.cssText+='top:50%;left:50%;transform:translate(-50%,-50%);';else if(s.pos==='bottom')el.style.cssText+='bottom:80px;left:50%;transform:translateX(-50%);';else if(s.pos==='top-right')el.style.cssText+='top:40px;right:16px;';else if(s.pos==='bottom-left')el.style.cssText+='bottom:60px;left:16px;';
    el.innerHTML='<div style=color:#7170ff;font-size:11px;font-weight:600;>'+s.title+'</div><div style=color:#ccc;font-size:9px;margin:6px 0;>'+s.text+'</div><div style=display:flex;justify-content:space-between;align-items:center;><span style=color:#555;font-size:7px;>'+(this._step+1)+'/'+this._steps.length+'</span><span style=display:flex;gap:4px;>'+(this._step>0?'<button class=scape-btn style=font-size:8px; onclick="Guide.prev()">◀ Back</button>':'')+'<button class=scape-btn green style=font-size:8px; onclick="Guide.next()">'+(this._step<this._steps.length-1?'Next ▶':'Done ✅')+'</button></span></div>';
    var old=document.getElementById('guide-overlay');if(old)old.remove();
    document.body.appendChild(el);},
  next:function(){if(this._step<this._steps.length-1){this._step++;this.show();}else{var el=document.getElementById('guide-overlay');if(el)el.remove();UIX10.toast('Guide complete! ✅','#55bb77');}},
  prev:function(){if(this._step>0){this._step--;this.show();}}
};

// ═══════════════════════════════════════════ 4: VALIDATION ════════════════════════════════════════════════
var Validate={_checks:[{name:'Scene exists',test:function(){return typeof S!=='undefined'&&S!==null;}},{name:'Camera exists',test:function(){return typeof C!=='undefined'&&C!==null;}},{name:'Renderer exists',test:function(){return typeof builderRenderer!=='undefined';}},{name:'Active scene loaded',test:function(){return typeof window.activeScene!=='undefined';}},{name:'Bots loaded',test:function(){return typeof window.BotsX10!=='undefined';}},{name:'Export ready',test:function(){return typeof window.ExportX10!=='undefined';}},{name:'MyScape ready',test:function(){return typeof window.MyScape!=='undefined';}},],
  run:function(){var report=['✅ VALIDATION CHECK',''];var pass=0,fail=0;this._checks.forEach(function(c){var ok=c.test();if(ok)pass++;else fail++;report.push((ok?'✅':'❌')+' '+c.name);});report.push('');report.push(pass+' passed · '+fail+' failed');var t=report.join('\n');console.log(t);if(window.TaskBar)window.TaskBar.done(pass+'/'+(pass+fail)+' checks passed');return{pass:pass,fail:fail,report:report};},
  panel:function(){var r=this.run();if(!window.Panel||!window.Panel.create)return;window.Panel.create('validate',{icon:'✅',title:'VALIDATION',accent:'#55bb77',width:320,height:300});window.Panel.setContent('validate','<pre style=color:#ccc;font-size:9px;font-family:monospace;white-space:pre-wrap;>'+r.report.join('\n')+'</pre>');window.Panel.toggle('validate');}
};

// ═══════════════════════════════════════════ 5: HEALTH SCORE ═════════════════════════════════════════════
var HealthScore={score:0,
  calculate:function(){var s=0;var v=Validate.run();s+=v.pass*10;if(window.memReport){var m=window.memReport();if(m.memory&&m.memory.used<200)s+=20;}var mods=document.querySelectorAll('script[src*=js/]').length;if(mods>50)s+=10;if(mods>80)s+=10;var fps=window.HEVEN&&window.HEVEN._lastMetrics?window.HEVEN._lastMetrics().fps:60;if(fps>55)s+=30;else if(fps>30)s+=15;this.score=Math.min(100,s);return this.score;},
  panel:function(){var s=this.calculate();if(!window.Panel||!window.Panel.create)return;window.Panel.create('health',{icon:'💚',title:'HEALTH SCORE',accent:s>70?'#55bb77':s>40?'#ffaa44':'#ff5577',width:300,height:200});var h='<div style=text-align:center;padding:16px;><div style=font-size:48px;color:'+(s>70?'#55bb77':s>40?'#ffaa44':'#ff5577')+';">'+s+'</div><div style=color:#888;font-size:9px;>/100 — '+(s>70?'Healthy':s>40?'Fair':'Needs attention')+'</div></div>';window.Panel.setContent('health',h);window.Panel.toggle('health');}
};

// ═══════════════════════════════════════════ KEYBOARD + INIT ═════════════════════════════════════════════
document.addEventListener('keydown',function(e){if(e.target.closest('input,textarea'))return;
  if(e.key==='H'&&!e.ctrlKey){e.preventDefault();Guide.start();}
  if(e.ctrlKey&&e.shiftKey&&e.key==='V'){e.preventDefault();Validate.panel();}
  if(e.ctrlKey&&e.shiftKey&&e.key==='H'){e.preventDefault();HealthScore.panel();}
});

setTimeout(function(){QuickBar.create();Validate.run();console.log('[Health] Score: '+HealthScore.calculate()+'/100');},8000);

window.QuickBar=QuickBar;window.TemplateCards=TemplateCards;window.Guide=Guide;window.Validate=Validate;window.HealthScore=HealthScore;

console.log('[200 PUSH] QuickBar, Templates, Guide, Validation, HealthScore loaded');
})();
