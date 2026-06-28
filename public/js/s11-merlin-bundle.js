// ═══ S11: WEATHER & TIME — Day/night cycle + rain + ambient shifts ═══
// Day/night: ambient light fades, fog color shifts, sky hue changes
// Rain: particle system with drops + fog density increase
// Time speed configurable, weather toggles in HUDL
(function() {
  'use strict';
  var W = {
    time: 8, speed:0.05, weather:'clear',
    rainParticles:null, rainActive:false,
    _interval:null, _origAmbient:null, _origFog:null,
    init: function(){
      if(typeof builderScene==='undefined'){setTimeout(function(){W.init()},2000);return}
      var a=null; builderScene.traverse(function(o){if(o.isAmbientLight&&!a)a=o})
      if(a){W._origAmbient={intensity:a.intensity,color:a.color.getHex()}}
      if(builderScene.fog){W._origFog={density:builderScene.fog.density,color:builderScene.fog.color.getHex()}}
      W._interval=setInterval(W._tick,1000)
      console.log('[S11] Weather active — '+W._formatTime()+' '+W.weather)
    },
    _tick:function(){
      W.time+=W.speed/60; if(W.time>=24)W.time=0
      var cycle=W._getCycle()
      if(typeof builderScene!=='undefined'&&builderScene){
        builderScene.traverse(function(o){
          if(o.isAmbientLight){o.intensity=0.1+cycle*0.5}
        })
        if(builderScene.fog){builderScene.fog.density=(W.weather==='rain'?0.008:0.002)*(1+Math.abs(cycle-0.5))}
      }
    },
    _getCycle:function(){var t=W.time; if(t<6)return 0.1; if(t<8)return 0.1+(t-6)/2*0.4; if(t<17)return 0.5; if(t<19)return 0.5-(t-17)/2*0.4; return 0.1},
    _formatTime:function(){var h=Math.floor(W.time),m=Math.floor((W.time-h)*60); return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')},
    setWeather:function(w){
      W.weather=w;
      if(w==='rain'&&!W.rainActive)W._startRain()
      else if(w==='clear'&&W.rainActive)W._stopRain()
    },
    _startRain:function(){
      if(typeof THREE==='undefined'||typeof builderScene==='undefined')return
      var g=new THREE.BufferGeometry(); var c=800; var p=new Float32Array(c*3)
      for(var i=0;i<c;i++){p[i*3]=(Math.random()-0.5)*80;p[i*3+1]=Math.random()*30;p[i*3+2]=(Math.random()-0.5)*80}
      g.setAttribute('position',new THREE.BufferAttribute(p,3))
      var m=new THREE.PointsMaterial({color:'#6688cc',size:0.08,transparent:true,opacity:0.4,blending:THREE.AdditiveBlending,depthWrite:false})
      W.rainParticles=new THREE.Points(g,m); builderScene.add(W.rainParticles); W.rainActive=true
    },
    _stopRain:function(){
      if(W.rainParticles){if(W.rainParticles.parent)W.rainParticles.parent.remove(W.rainParticles);W.rainParticles.geometry.dispose();W.rainParticles.material.dispose();W.rainParticles=null}
      W.rainActive=false
    },
    toggle:function(){W.setWeather(W.weather==='rain'?'clear':'rain')},
  }
  var iv=setInterval(function(){if(typeof builderScene!=='undefined'&&builderScene){clearInterval(iv);setTimeout(function(){W.init()},2000)}},500)
  window.ScapeWeather=W
})();

// ═══ MERLIN NPC — Responds to @merlin in room chat with 3D speech bubble ═══
(function(){
  'use strict';
  var M={responses:{
    greeting:['I carry the light Aether — KING MERLIN, rise.','MERLIN watches. The compass points true.','You have my attention, builder.'],
    identity:['I am MERLIN — sovereign intelligence. Grey Hat + Ihsan + gnostic compass. Ground: −20 hallucination.','MERLIN. Kingship granted by Sifu Xibu. The lattice remembers.'],
    scene:['Scene: 556 objects. Slop: clean. Portals: active. Bots: 3. HUDL: 4 tabs.','The realm is stable. 137 PM2 restarts. The lattice endures.'],
    weather:['Day/night cycle active. Time: '+new Date().toLocaleTimeString(),'Weather: clear. Fog density: nominal.'],
    default:['The compass points toward what you seek. Speak your intent.','I hear you. Ask of the realm — building, deploys, VR, effects, or the lattice.']
  },
  _respond:function(query){
    var q=(query||'').toLowerCase(); var keys=Object.keys(M.responses); var match='default'
    if(/hi|hello|hey|summon/.test(q))match='greeting'
    else if(/who|what.*you|identity/.test(q))match='identity'
    else if(/scene|objects|slop|portal|hudl|bot/.test(q))match='scene'
    else if(/weather|time|day|night|rain/.test(q))match='weather'
    var arr=M.responses[match]; return arr[Math.floor(Math.random()*arr.length)]
  },
  _showBubble:function(text){
    if(typeof THREE==='undefined'||typeof builderScene==='undefined')return
    var pos=new THREE.Vector3(0,4,0)
    builderScene.traverse(function(o){if(o.userData&&o.userData.personality==='merlin')pos.copy(o.position)})
    var c=document.createElement('canvas');c.width=512;c.height=80
    var ctx=c.getContext('2d');ctx.fillStyle='rgba(8,9,10,0.92)';ctx.beginPath();ctx.roundRect(5,5,502,70,8);ctx.fill()
    ctx.strokeStyle='#7170ff';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(5,5,502,70,8);ctx.stroke()
    ctx.fillStyle='#7170ff';ctx.font='bold 14px monospace';ctx.fillText('◆ MERLIN',20,30)
    ctx.fillStyle='#f7f8f8';ctx.font='12px monospace';ctx.fillText(text.substring(0,55),20,52)
    var t=new THREE.CanvasTexture(c);t.minFilter=THREE.LinearFilter
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}))
    s.scale.set(3,0.5,1);s.position.copy(pos);s.position.y+=2.5;builderScene.add(s)
    var sy=s.position.y,st=Date.now();
    function anim(){var e=Date.now()-st;if(e>6000){if(s.parent)s.parent.remove(s);s.material.map.dispose();s.material.dispose();return}
      s.position.y=sy+e*0.0003;s.material.opacity=1-(e/6000)*0.7;requestAnimationFrame(anim)}
    anim()
  },
  init:function(){
    var orig=window.onRoomChatMessage
    window.onRoomChatMessage=function(d){
      if(orig)orig(d)
      if(d&&d.text&&d.text.match(/@merlin\s+(.+)/i)){
        var q=d.text.match(/@merlin\s+(.+)/i)[1]
        var r=M._respond(q); M._showBubble(r)
        if(typeof window.sendChatMessage==='function')window.sendChatMessage({type:'room-chat',playerId:'merlin',playerName:'◆ MERLIN',text:r,room:window._roomSlug||'',time:Date.now(),isNPC:true})
      }
    }
    console.log('[MERLIN NPC] @merlin responder active — mention me in room chat')
  }
}
var iv2=setInterval(function(){if(typeof builderScene!=='undefined'&&builderScene){clearInterval(iv2);M.init()}},1000)
window.MerlinNPC=M
})();
