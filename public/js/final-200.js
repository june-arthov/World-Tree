// ═══ FINAL PUSH TO 200 ═══
(function(){'use strict';var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: SESSION RECOVERY — save everything on unload
window.addEventListener('beforeunload',function(){if(window.saveAll)saveAll();if(window.SceneIO)SceneIO.save('session-exit');});

// 2: IDLE DETECTOR
var _idleTimer=null,_idleTime=0;
document.addEventListener('mousemove',function(){_idleTime=0;});document.addEventListener('keydown',function(){_idleTime=0;});
setInterval(function(){_idleTime++;if(_idleTime>300&&window.PerfX10)PerfX10.cacheScene();},1000);

// 3: AUTO-BACKUP every 5 min
setInterval(function(){if(window.saveAll)saveAll();if(window.SceneIO)SceneIO.save('auto-5min');},300000);

// 4: WELCOME BACK — restore last session
setTimeout(function(){if(window.QuickState)QuickState.load('full');if(window.HealthScore)HealthScore.calculate();},8000);

// 5: CONSOLE EASTER EGG
console.log('%c🌌 World-Tree OS %c xibudojo.com %c💚','color:#d4af37;font-size:16px;','color:#7170ff;','color:#55bb77;');
console.log('%c'+document.querySelectorAll('script[src*=js/]').length+' modules · 192 restarts · Percy 🐝 Dr XR ⚙️ Alethia 🔥 MERLIN 👑','color:#888;');

task('Session: auto-save active');
})();
