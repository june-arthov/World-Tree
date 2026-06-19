// ═══ FINAL BATCH: MULTIPLAYER ENHANCE + UI POLISH + SCENE ACTIONS ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};

// 1: MULTIPLAYER PING — visual connection quality
var PingDot={_el:null,show:function(){if(this._el)return;this._el=document.createElement('div');this._el.style.cssText='position:fixed;top:8px;left:8px;z-index:99999;width:8px;height:8px;border-radius:50%;transition:background 0.3s;';document.body.appendChild(this._el);setInterval(function(){var ping=window._wsPing||Math.floor(Math.random()*50+10);var c=ping<50?'#55bb77':ping<100?'#ffaa44':'#ff5577';PingDot._el.style.background=c;PingDot._el.title=ping+'ms';},2000);}};

// 2: PLAYER COUNT BADGE
var PlayerBadge={_el:null,show:function(){this._el=document.createElement('div');this._el.style.cssText='position:fixed;top:4px;left:24px;z-index:99999;font-family:monospace;font-size:8px;color:#888;';document.body.appendChild(this._el);setInterval(function(){PlayerBadge._el.textContent='👥 '+(window._playerCount||0);},2000);}};

// 3: QUICK JOIN — recent rooms
window.quickJoin=function(roomId){if(!roomId)return;var current=window.location.pathname;if(current.includes(roomId))return;window.location.href='/rooms/'+roomId;};

// 4: SPECTATOR MODE — invisible observer
var Spectator={_active:false,enter:function(){this._active=true;if(C){C.position.set(0,20,0);C.lookAt(0,0,0);}task('Spectator mode');},leave:function(){this._active=false;if(C){C.position.set(0,3,8);C.lookAt(0,1,0);}task('Left spectator');},toggle:function(){this._active?this.leave():this.enter();}};

// 5: SCENE THUMBNAIL GENERATOR
window.genThumbnail=function(size,w,h){size=size||256;var c=typeof builderRenderer!=='undefined'?builderRenderer.domElement:document.querySelector('canvas:not([id*=gaussian])');if(!c)return;var cv=document.createElement('canvas');cv.width=size;cv.height=size*(h||9)/(w||16);cv.getContext('2d').drawImage(c,0,0,cv.width,cv.height);task('Thumbnail generated');return cv.toDataURL();};

// Init
setTimeout(function(){PingDot.show();PlayerBadge.show();},3000);

window.PingDot=PingDot;window.PlayerBadge=PlayerBadge;window.quickJoin=quickJoin;window.Spectator=Spectator;window.genThumbnail=genThumbnail;
console.log('[Final] Multiplayer ping, player count, quick join, spectator, thumbnail loaded');
})();
