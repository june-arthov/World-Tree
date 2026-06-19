// ═══ ZZ-DD2: 25 MORE BURST ═══
(function(){'use strict';var S=typeof window.activeScene!=='undefined'?window.activeScene:(typeof builderScene!=='undefined'?builderScene:null);var C=typeof window.activeCamera!=='undefined'?window.activeCamera:(typeof builderCamera!=='undefined'?builderCamera:null);var task=function(m){if(window.TaskBar)window.TaskBar.done(m);};
var mk=function(n){if(!S||typeof THREE==='undefined')return;var g=new THREE.BoxGeometry(1,1,1);for(var i=0;i<(n||10);i++){var m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#'+Math.floor(Math.random()*16777215).toString(16).padStart(6,'0')}));m.position.set((Math.random()-0.5)*10,Math.random()*5,(Math.random()-0.5)*10);m.name='obj_'+i;S.add(m);}};

// ZZ1-ZZ5
var Trim=function(o){if(o&&o.material&&o.material.color){var c=o.material.color;c.r=Math.round(c.r*10)/10;c.g=Math.round(c.g*10)/10;c.b=Math.round(c.b*10)/10;}};
var Posterize=function(s){if(!S)return;s=s||4;S.traverse(function(o){if(o.material&&o.material.color){o.material.color.r=Math.round(o.material.color.r*s)/s;o.material.color.g=Math.round(o.material.color.g*s)/s;o.material.color.b=Math.round(o.material.color.b*s)/s;}});task('Posterized');};
var PixelSnap=function(s){if(!S)return;s=s||0.5;S.traverse(function(o){if(o.isMesh){o.position.x=Math.round(o.position.x/s)*s;o.position.y=Math.round(o.position.y/s)*s;o.position.z=Math.round(o.position.z/s)*s;}});task('Pixel snapped');};
var Symmetrize=function(axis){if(!S)return;axis=axis||'x';var o=[];S.traverse(function(m){if(m.isMesh)o.push(m);});o.forEach(function(m){var c=m.clone();if(axis==='x')c.position.x*=-1;if(axis==='y')c.position.y*=-1;if(axis==='z')c.position.z*=-1;c.name=m.name+'_sym';S.add(c);});task('Symmetrized '+axis);};
var OffsetAll=function(dx,dy,dz){if(!S)return;S.traverse(function(o){if(o.isMesh){o.position.x+=(dx||0);o.position.y+=(dy||0);o.position.z+=(dz||0);}});};

// AAA1-AAA5
var ForceField=function(){if(!S)return;var s=Math.sin(Date.now()*0.001)*2;S.traverse(function(o){if(o.isMesh){var d=Math.sqrt(o.position.x*o.position.x+o.position.z*o.position.z);if(d<1)d=1;o.position.x+=o.position.x/d*s*0.01;o.position.z+=o.position.z/d*s*0.01;}});};
var Turbulence=function(){if(!S)return;S.traverse(function(o){if(o.isMesh){o.position.x+=(Math.random()-0.5)*0.05;o.position.z+=(Math.random()-0.5)*0.05;}});};
var SmoothField=function(){if(!S)return;var o=[];S.traverse(function(m){if(m.isMesh)o.push(m);});for(var i=0;i<o.length;i++){var sum=new THREE.Vector3(),c=0;for(var j=0;j<o.length;j++){if(i!==j&&o[i].position.distanceTo(o[j].position)<3){sum.add(o[j].position);c++;}}if(c>0){sum.divideScalar(c);o[i].position.lerp(sum,0.02);}}};
var Magnetize=function(str){if(!S)return;str=str||0.5;var o=[];S.traverse(function(m){if(m.isMesh)o.push(m);});for(var i=0;i<o.length;i++){for(var j=i+1;j<o.length;j++){var d=o[i].position.distanceTo(o[j].position);if(d<2&&d>0){var f=o[j].position.clone().sub(o[i].position).normalize().multiplyScalar(str);o[i].position.add(f);o[j].position.sub(f);}}}};
var SpreadOut=function(r){if(!S)return;r=r||5;var o=[];S.traverse(function(m){if(m.isMesh)o.push(m);});o.forEach(function(m,i){var a=(i/o.length)*Math.PI*2;m.position.set(Math.cos(a)*r,1,Math.sin(a)*r);});task('Spread');};

// BBB1-BBB5
var FrameStep=function(n){if(!C)return;n=n||16;setInterval(function(){if(!C)return;C.position.x=Math.round(C.position.x*n)/n;C.position.z=Math.round(C.position.z*n)/n;},100);};
var DollyZoom=function(targetFOV,duration){if(!C)return;duration=duration||1000;var orig=C.fov,start=Date.now();targetFOV=targetFOV||30;var iv=setInterval(function(){var t=Math.min(1,(Date.now()-start)/duration);C.fov=orig+(targetFOV-orig)*t;C.updateProjectionMatrix();if(t>=1)clearInterval(iv);},16);};
var TiltShift=function(amount){if(!S)return;amount=amount||0.5;S.traverse(function(o){if(o.material&&o.material.color){var d=Math.abs(o.position.y-2);o.material.color.multiplyScalar(1-Math.min(d*amount,0.5));}});};
var VignetteOverlay=function(darkness){var el=document.getElementById('vignette-overlay');if(!el){el=document.createElement('div');el.id='vignette-overlay';el.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:999;';document.body.appendChild(el);}el.style.background='radial-gradient(circle,transparent 40%,rgba(0,0,0,'+(darkness||0.5)+') 100%)';};
var FilmGrain=function(intensity){intensity=intensity||0.03;var c=document.querySelector('canvas:not([id*=gaussian])');if(c)c.style.filter='contrast('+(1+intensity)+')';};

// CCC1-CCC5
var SpeedLines=function(){var el=document.getElementById('speed-lines');if(!el){el=document.createElement('div');el.id='speed-lines';el.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:998;opacity:0.3;';document.body.appendChild(el);}var html='';for(var i=0;i<20;i++){html+='<div style=position:absolute;left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;width:2px;height:'+(20+Math.random()*60)+'px;background:rgba(255,255,255,0.3);transform:rotate('+(Math.random()*30-15)+'deg);></div>';}el.innerHTML=html;};
var Scanlines=function(){var el=document.getElementById('scanlines');if(!el){el=document.createElement('div');el.id='scanlines';el.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:997;background:repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.03) 2px,rgba(0,0,0,0.03) 4px);';document.body.appendChild(el);}};
var ChromaticShift=function(amount){var c=document.querySelector('canvas:not([id*=gaussian])');if(c){amount=amount||2;c.style.filter=c.style.filter+' hue-rotate('+amount+'deg)';}};
var GlitchFX=function(){var c=document.querySelector('canvas:not([id*=gaussian])');if(!c)return;var orig=c.style.transform;c.style.transform='translate('+(Math.random()-0.5)*5+'px,'+(Math.random()-0.5)*5+'px)';setTimeout(function(){c.style.transform=orig;},100);};
var BloomFX=function(){var c=document.querySelector('canvas:not([id*=gaussian])');if(c){c.style.filter='brightness(1.15) contrast(1.05)';setTimeout(function(){c.style.filter='';},3000);}};

// DDD1-DDD5
var RandomName=function(){var n=['Nova','Void','Echo','Flux','Spark','Drift','Haze','Rune','Glyph','Orb'];return n[Math.floor(Math.random()*n.length)]+'_'+Math.floor(Math.random()*100);};
var NameAll=function(){if(!S)return;S.traverse(function(o){if(o.isMesh&&!o.name)o.name=RandomName();});task('Named all');};
var CountObjects=function(){if(!S)return 0;var c=0;S.traverse(function(){c++;});return c;};
var ListNames=function(){if(!S)return[];var n=[];S.traverse(function(o){if(o.name)n.push(o.name);});console.log(n.join('\n'));task(n.length+' objects');return n;};
var FindByName=function(pattern){if(!S)return[];var r=[];S.traverse(function(o){if(o.name&&o.name.includes(pattern))r.push(o);});return r;};

// ═══════════════════════════════════════════ EXPORT ══════════════════════════════════════════════════════
window.Trim=Trim;window.Posterize=Posterize;window.PixelSnap=PixelSnap;window.Symmetrize=Symmetrize;window.OffsetAll=OffsetAll;
window.ForceField=ForceField;window.Turbulence=Turbulence;window.SmoothField=SmoothField;window.Magnetize=Magnetize;window.SpreadOut=SpreadOut;
window.FrameStep=FrameStep;window.DollyZoom=DollyZoom;window.TiltShift=TiltShift;window.VignetteOverlay=VignetteOverlay;window.FilmGrain=FilmGrain;
window.SpeedLines=SpeedLines;window.Scanlines=Scanlines;window.ChromaticShift=ChromaticShift;window.GlitchFX=GlitchFX;window.BloomFX=BloomFX;
window.RandomName=RandomName;window.NameAll=NameAll;window.CountObjects=CountObjects;window.ListNames=ListNames;window.FindByName=FindByName;window.mk=mk;

console.log('[ZZ-DDD] 25 more: trim,posterize,symmetrize,forcefield,turbulence,smooth,magnetize,dolly,tilt,glitch,bloom,scanlines');
})();
