/* radio.js — the sci-fi jukebox / radio for a scape (Round Table audio themes, per Juna).
 * A 3D console object in the scene + a 2D sci-fi control frame, two layers of the same radio:
 *   • streams a default station, plays/pauses, prev/next, volume
 *   • add a custom song by direct URL (audio OR video) + UPLOAD a local audio/video file
 *   • a live WAVEFORM / signal indicator (real Web-Audio AnalyserNode bars when the source is
 *     analysable — uploads & CORS-clean URLs; a decorative sci-fi sweep otherwise — never faked)
 *   • video sources also paint onto the console screen (VideoTexture)
 *
 * HONEST on the default Suno share link: suno.com/s/<code> is an HTML page, NOT a direct audio
 * stream, and a cross-origin share page can't feed an AnalyserNode. So the radio TRIES to play it
 * and, if the browser can't (it isn't audio), falls back to OPENING the Suno page + a note. Paste a
 * direct .mp3/.m4a/.ogg (or upload a file) for true in-scene streaming + a real waveform.
 *
 *   var radio = Radio.mount(THREE, { scene, camera(), position:[x,y,z], stations:[...], toast });
 *   radio.openUI() · radio.hitObject(raycaster) · radio.update() · radio.el · radio.object
 *
 * Pure helpers nextIdx / barHeights / fmtTime are node-testable: `node radio.js`.
 */
(function (root) {
  'use strict';

  // ── pure helpers ──
  function nextIdx(i, n, dir){ if (!n) return 0; return ((i + (dir||1)) % n + n) % n; }
  // downsample an FFT byte array (0..255) into nBars heights scaled to maxH
  function barHeights(freq, nBars, maxH){
    nBars = nBars || 16; maxH = maxH || 1;
    var out = [], len = (freq && freq.length) || 0;
    if (!len){ for (var z=0;z<nBars;z++) out.push(0); return out; }
    var per = Math.max(1, Math.floor(len / nBars));
    for (var b=0;b<nBars;b++){ var s=0, c=0; for (var k=b*per;k<(b+1)*per && k<len;k++){ s+=freq[k]; c++; } out.push(c ? (s/c/255)*maxH : 0); }
    return out;
  }
  function fmtTime(sec){ sec = Math.max(0, Math.floor(sec||0)); var m=Math.floor(sec/60), s=sec%60; return m+':'+(s<10?'0':'')+s; }
  function isVideo(kind, src){ if (kind) return kind==='video'; return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(src||''); }
  // RX1 — channels: serialize a station for persistence; keep only re-loadable (non-blob) tracks; dedupe by src.
  function serializeStation(st){ return st ? { title:st.title, src:st.src, kind:st.kind, cors:st.cors, link:st.link } : null; }
  function saveableStations(list){ var out=[]; for (var i=0;i<(list||[]).length;i++){ var s=list[i]; if (s && s.src && !/^blob:/.test(s.src)) out.push(serializeStation(s)); } return out; }
  function dedupeBySrc(list){ var seen={}, out=[]; for (var i=0;i<(list||[]).length;i++){ var s=list[i]; if (!s||!s.src||seen[s.src]) continue; seen[s.src]=1; out.push(s); } return out; }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, camGet = opts.camera || function(){ return null; };
    var toast = opts.toast || function(m){ try { console.log('[radio]', m); } catch(e){} };
    var onTrack = opts.onTrack || function(){};   // RX6: (station) -> AI-voice DJ announces the track
    if (typeof document === 'undefined' || !THREE) return null;

    var stations = (opts.stations || []).slice();
    // default = the DIRECT Suno CDN mp3 (resolved from the share page) so it STREAMS in-scene, not a
    // link-out. CDN sends no CORS header, so it plays in a plain <audio> but can't feed the analyser
    // (and wiring a non-CORS element through WebAudio would MUTE it) -> cors:false = stream + decorative
    // waveform. link kept as the human source / error fallback.
    if (!stations.length) stations.push({ title:'Round Table — AETHER PUNK', src:'https://audiopipe.suno.ai/?item_id=90f5d113-121a-4846-b50f-d4a568431118&transport=bus', kind:'audio', cors:false, link:'https://suno.com/s/n7tZrd9YK1vV2D7h' });
    var idx = 0, playing = false;
    // E16 sovereign radio: OUR LIBRARY first — the tribe's own uploads (loop seeds, mixes, tracks).
    // Same-origin => cors:true => these tracks feed the analyser: REAL waveforms, unlike the CDN.
    try {
      fetch('/api/public/uploads').then(function(r){ return r.json(); }).then(function(j){
        var libs = ((j && j.files) || []).map(function(f){
          return { title:'🌳 ' + String(f.name).replace(/^\d+-/, '').replace(/\.[a-z0-9]+$/i, ''), src: f.url, kind:'audio', cors:true };
        });
        var have = {}; stations.forEach(function(st){ have[st.src] = 1; });
        libs = libs.filter(function(st){ return !have[st.src]; });
        if (!libs.length) return;
        if (!playing) { Array.prototype.unshift.apply(stations, libs); idx = 0; try { refresh(); } catch(e){} try { load(0); } catch(e){} }
        else Array.prototype.push.apply(stations, libs);
        toast('🌳 library on air — ' + libs.length + ' of our own tracks');
      }).catch(function(){});
    } catch(e){}

    // ── audio/video element + Web Audio graph (crossOrigin set per-station in load(), NOT here) ──
    var media = document.createElement('audio'); media.loop = false; media.preload = 'none';
    media.addEventListener('error', function(){ if (!playing) return; var st=station(); toast('📻 stream error'+(st&&st.link?' — opening source':'')); if (st&&st.link) openLink(st.link); });
    var vid = null;   // lazily created for video stations (also used as VideoTexture)
    var actx = null, analyser = null, gain = null, freqData = null, tdata = null, analysable = false;
    var eqLow = null, eqMid = null, eqHigh = null;   // RX3 audio dials
    function ensureCtx(){ if (actx) return; try {
      actx = (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext||window.webkitAudioContext)();   // plan 63: share THE audio tree
      gain = actx.createGain(); gain.gain.value = (opts.volume==null?0.7:opts.volume);
      eqLow  = actx.createBiquadFilter(); eqLow.type='lowshelf';  eqLow.frequency.value=200;
      eqMid  = actx.createBiquadFilter(); eqMid.type='peaking';   eqMid.frequency.value=1000; eqMid.Q.value=1;
      eqHigh = actx.createBiquadFilter(); eqHigh.type='highshelf'; eqHigh.frequency.value=4000;
      analyser = actx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8;
      freqData = new Uint8Array(analyser.frequencyBinCount); tdata = new Uint8Array(analyser.fftSize);
      // source -> gain -> EQ(bass/mid/treble) -> analyser -> out  (EQ only shapes CORS-clean sources)
      gain.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh); eqHigh.connect(analyser); analyser.connect((window.Audiobus && window.Audiobus.bus('music')) || actx.destination);   // plan 63: music bus
    } catch(e){ actx=null; } }
    function setEQ(band, db){ ensureCtx(); var n = band==='bass'?eqLow : band==='mid'?eqMid : band==='treble'?eqHigh : null; if (n) n.gain.value = +db; }
    var shuffle=false, loopAll=true;
    // RX5 — the pirate network: a 📡 broadcaster pushes its station to the scape; listeners auto-tune.
    var broadcasting=false, bsend = opts.send || function(){};
    var serialize = serializeStation;
    // RX1 — named channels persisted to this browser (localStorage). A channel = a saved playlist of
    // re-loadable stations (uploads/blob are local-only, so they're excluded from what's saved).
    var CH_KEY = 'wt_radio_channels';
    function loadChannels(){ try { return JSON.parse(localStorage.getItem(CH_KEY)||'{}') || {}; } catch(e){ return {}; } }
    function saveChannels(o){ try { localStorage.setItem(CH_KEY, JSON.stringify(o)); } catch(e){} }
    function channelNames(){ return Object.keys(loadChannels()); }
    function saveChannel(name){ name=String(name||'').trim().slice(0,40); if(!name) return; var st=saveableStations(stations);
      if(!st.length){ toast('📻 nothing saveable — add a URL/Suno station (uploads are local-only)'); return; }
      var all=loadChannels(); all[name]=st; saveChannels(all); toast('💾 saved channel "'+name+'" ('+st.length+' tracks)'); renderChannels(); }
    function loadChannelByName(name){ var list=loadChannels()[name]; if(!list||!list.length){ toast('📻 channel empty'); return; }
      stations.length=0; dedupeBySrc(list).forEach(function(s){ stations.push(s); }); idx=0; refresh(); load(0);
      if(opts.autoplay!==false){ try { play(); } catch(e){} } toast('📻 tuned to "'+name+'"'); emitState(); }
    function deleteChannel(name){ var all=loadChannels(); if(all[name]){ delete all[name]; saveChannels(all); toast('🗑 removed channel "'+name+'"'); renderChannels(); } }
    function emitState(){ if (!broadcasting) return; var st=station(); if (st && !/^blob:/.test(st.src)) { try { bsend({ station: serialize(st), playing: playing }); } catch(e){} } }
    function setBroadcast(b){ broadcasting=!!b; if (broadcasting){ var st=station(); if (st && /^blob:/.test(st.src)) toast('📡 uploaded tracks are local — broadcast a URL/Suno station'); toast('📡 broadcasting — the room tunes to you'); try { if (root.Loomfeed) root.Loomfeed.note('📡', 'a DJ went on-air — "' + String((station() && station().title) || 'a station').slice(0, 30) + '"'); } catch (e) {} emitState(); } else toast('📡 broadcast off'); }
    function onRadioSync(m){ if (broadcasting || !m || !m.station || !m.station.src) return; var st=m.station, found=-1;
      for (var i=0;i<stations.length;i++){ if (stations[i].src===st.src){ found=i; break; } }
      if (found<0){ stations.push(st); found=stations.length-1; }
      if (found!==idx) load(found);
      if (m.playing){ if (!playing) play(); } else if (playing) pause();
    }
    function wireAnalyser(el){
      // only wire the graph when the element is CORS-clean (uploads/object-URL/anonymous OK) — a
      // tainted cross-origin element would throw or analyse to silence, so we leave it plain + decorative.
      // createMediaElementSource throws InvalidStateError if called twice for the same element, so we
      // create it ONCE per element (cached on el._srcNode) and reuse — the graph stays connected.
      ensureCtx(); if (!actx) return false;
      try { if (!el._srcNode){ el._srcNode = actx.createMediaElementSource(el); el._srcNode.connect(gain); }
        analysable = true; return true;
      } catch(e){ analysable = false; return false; }
    }

    function station(){ return stations[idx] || null; }
    function load(i){
      idx = nextIdx(i, stations.length, 0); var st = station(); if (!st) return;
      stop();
      if (st.external){ refresh(); return; }   // a link-out station isn't streamed until Play is pressed
      var v = isVideo(st.kind, st.src);
      var el;
      if (v){ if (!vid){ vid = document.createElement('video'); vid.playsInline=true; vid.loop=false; vid.addEventListener('error',function(){ if(playing) toast('📻 video stream error'); }); } el = vid; }
      else el = media;
      // only CORS-clean sources (uploads/blob, or a host that sends ACAO) get crossOrigin + the analyser;
      // everything else streams as a plain element (audible) with a decorative waveform — wiring a
      // non-CORS source through createMediaElementSource would silence it.
      var corsClean = st.cors === true || /^blob:/.test(st.src);
      if (corsClean) el.crossOrigin = 'anonymous'; else el.removeAttribute('crossorigin');
      el.src = st.src; el.load && el.load();
      if (v && screenMat){ if (screenTex) screenTex.dispose(); screenTex = new THREE.VideoTexture(vid); screenMat.map = screenTex; screenMat.color.setHex(0xffffff); screenMat.needsUpdate = true; }
      else if (screenMat){ if (screenTex){ screenTex.dispose(); screenTex = null; } screenMat.map = null; screenMat.color.setHex(0x081420); screenMat.needsUpdate = true; }   // audio: clear any frozen video frame
      curEl = el; analysable = false; if (corsClean) wireAnalyser(el);
      refresh(); try { onTrack(st); } catch(e){} emitState();
    }
    var curEl = media, screenTex = null;

    function play(){
      var st = station(); if (!st) return;
      if (st.external){ // can't stream an HTML share page — try, else open it
        media.crossOrigin='anonymous'; media.src = st.src; curEl = media;   // keep curEl coherent (no desync on toggle back to a real track)
        media.play().then(function(){ playing=true; refresh(); }).catch(function(){ openLink(st.link||st.src); toast('▶ opened "'+st.title+'" (not a direct stream — paste an .mp3 URL to play in-scene)'); });
        return;
      }
      ensureCtx(); if (actx && actx.resume) actx.resume();
      curEl.play().then(function(){ playing=true; if (root.Chime) root.Chime.ping(); refresh(); emitState(); }).catch(function(){ toast('couldn\'t play — try a direct .mp3/.mp4 URL'); });
    }
    function pause(){ try { curEl.pause(); } catch(e){} playing=false; refresh(); emitState(); }
    function stop(){ try { media.pause(); if (vid) vid.pause(); } catch(e){} playing=false; }
    function togglePlay(){ if (playing) pause(); else play(); }
    function go(dir){ var ni = shuffle && stations.length>1 ? (function(){var r;do{r=Math.floor(Math.random()*stations.length);}while(r===idx);return r;})() : nextIdx(idx, stations.length, dir); load(ni); var s = station(); if (s && !s.external) play(); }
    function setVolume(v){ ensureCtx(); if (gain) gain.gain.value = v; media.volume = v; if (vid) vid.volume = v; }
    function openLink(u){ try { window.open(u, '_blank', 'noopener'); } catch(e){} }
    media.addEventListener('ended', function(){ if (loopAll || shuffle || idx < stations.length-1) go(1); else pause(); });

    function addStation(st){ if (!st || !st.src) return; stations.push({ title: st.title||'custom', src: st.src, kind: st.kind||(isVideo(null,st.src)?'video':'audio') }); idx = stations.length-1; refresh(); load(idx); play(); toast('📻 added "'+stations[idx].title+'"'); }
    var objUrls = [];   // blob URLs kept alive for playlist replay; revoked in dispose()
    function uploadFile(){
      var inp = document.createElement('input'); inp.type='file'; inp.accept='audio/*,video/*';
      inp.onchange = function(e){ var f = e.target.files && e.target.files[0]; if (!f) return; var u = URL.createObjectURL(f); objUrls.push(u);
        addStation({ title: f.name.replace(/\.[^.]+$/,'').slice(0,28), src: u, kind: f.type.indexOf('video')===0?'video':'audio' }); };
      inp.click();
    }

    // ── the 3D jukebox console (sci-fi) ──
    var object = new THREE.Group(); object.name = 'radio';
    var screenMat = null, bars3d = [];
    (function build(){
      var pos = opts.position || [0,0.9,-2.2];
      object.position.set(pos[0], pos[1], pos[2]);
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.55,0.3), new THREE.MeshStandardMaterial({ color:0x0e1a26, metalness:0.6, roughness:0.35, emissive:0x06222e, emissiveIntensity:0.5 }));
      object.add(body);
      var edge = new THREE.Mesh(new THREE.BoxGeometry(0.94,0.59,0.05), new THREE.MeshBasicMaterial({ color:0x36e6ff, transparent:true, opacity:0.4 })); edge.position.z=-0.16; object.add(edge);
      screenMat = new THREE.MeshBasicMaterial({ color:0x081420, side:THREE.DoubleSide });
      var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62,0.3), screenMat); screen.position.set(0,0.07,0.16); object.add(screen);
      // a row of EQ bars in front of the screen
      for (var i=0;i<12;i++){ var bar = new THREE.Mesh(new THREE.BoxGeometry(0.035,0.02,0.02), new THREE.MeshBasicMaterial({ color:0x6fd8ff })); bar.position.set(-0.27+i*0.05, -0.12, 0.17); object.add(bar); bars3d.push(bar); }
      object.userData = { radio:true };
      scene.add(object);
    })();
    function hitObject(raycaster){ if (!raycaster) return false; var h = raycaster.intersectObject(object, true); if (h && h.length){ openUI(); return true; } return false; }

    // ── the 2D sci-fi control frame ──
    var css = document.createElement('style');
    css.textContent = [
      '#wt-radio{position:fixed;left:14px;bottom:74px;z-index:47;display:none;width:min(92vw,320px);',
        'background:linear-gradient(180deg,rgba(8,20,30,.98),rgba(6,14,22,.98));border:1px solid rgba(54,230,255,.5);',
        'border-radius:14px;padding:12px;font-family:ui-monospace,Menlo,monospace;color:#cfe9ff;box-shadow:0 18px 50px rgba(0,0,0,.7),0 0 30px rgba(54,230,255,.12) inset;}',
      '#wt-radio.show{display:block;}',
      '#wt-radio h4{margin:0 0 6px;font-size:12px;color:#36e6ff;letter-spacing:2px;display:flex;justify-content:space-between;}',
      '#wt-radio .now{font-size:13px;color:#9effa0;margin:2px 0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '#wt-radio canvas{width:100%;height:46px;display:block;background:rgba(4,12,20,.6);border:1px solid rgba(54,230,255,.25);border-radius:8px;margin-bottom:8px;}',
      '#wt-radio .ctrl{display:flex;gap:6px;align-items:center;}',
      '#wt-radio .ctrl button{flex:1;cursor:pointer;border:1px solid #2f4a5a;background:#0e2230;color:#9fe6ff;border-radius:9px;padding:9px 0;font-size:15px;}',
      '#wt-radio .ctrl button.play{background:linear-gradient(#36e6ff,#2b7fd0);color:#042634;border-color:#bfefff;font-weight:800;}',
      '#wt-radio .vol{width:100%;margin:8px 0;}',
      '#wt-radio .add{display:flex;gap:6px;margin-top:4px;}',
      '#wt-radio .add button{flex:1;cursor:pointer;border:1px solid #2f4a5a;background:#10202c;color:#9effa0;border-radius:9px;padding:8px;font-size:11px;}',
      '#wt-radio .tgl{display:flex;gap:6px;margin-top:6px;}',
      '#wt-radio .tgl button{flex:1;cursor:pointer;border:1px solid #2f4a5a;background:#0e2230;color:#9fe6ff;border-radius:9px;padding:6px;font-size:11px;}',
      '#wt-radio .tgl button.on{background:linear-gradient(#9effa0,#3fb87e);color:#052012;border-color:#cfffe0;}',
      '#wt-radio .chan{display:flex;gap:6px;margin-top:6px;}',
      '#wt-radio .chan select{flex:1;min-width:0;background:#0e2230;color:#9fe6ff;border:1px solid #2f4a5a;border-radius:9px;padding:7px;font-size:11px;}',
      '#wt-radio .chan button{cursor:pointer;border:1px solid #2f4a5a;background:#10202c;color:#9effa0;border-radius:9px;padding:7px 10px;font-size:12px;}',
      '#wt-radio .list{max-height:132px;overflow:auto;margin-top:8px;border-top:1px solid #1d3040;}',
      '#wt-radio .list .row{cursor:pointer;padding:6px 5px;font-size:12px;color:#bcd6e6;border-bottom:1px solid #12242f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '#wt-radio .list .row.cur{color:#9effa0;background:rgba(54,230,255,.08);}',
      '#wt-radio .x{cursor:pointer;color:#6a8299;}'
    ].join('');
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id='wt-radio';
    // build the panel DOM + listeners ONCE (was rebuilt on every play/pause -> churn + dropped canvas)
    el.innerHTML =
      '<h4>📻 SUBSPACE RADIO <span class="x" id="wt-r-x">✕</span></h4>' +
      '<div class="now" id="wt-r-now">—</div>' +
      '<canvas id="wt-r-wave" width="300" height="46"></canvas>' +
      '<div class="ctrl"><button id="wt-r-prev">⏮</button><button class="play" id="wt-r-play">▶</button><button id="wt-r-next">⏭</button></div>' +
      '<input class="vol" type="range" id="wt-r-vol" min="0" max="1" step="0.02" value="'+(opts.volume==null?0.7:opts.volume)+'">' +
      '<div class="tgl"><button id="wt-r-shuf">🔀 shuffle</button><button id="wt-r-loop" class="on">🔁 loop</button><button id="wt-r-bcast">📡 broadcast</button></div>' +
      '<div class="eq" style="display:flex;gap:8px;align-items:center;margin:6px 0;font-size:10px;color:#7fb8cc">'+'<span>🎚</span>'+'<label style="flex:1">bass<input id="wt-r-bass" type="range" min="-12" max="12" step="1" value="0" style="width:100%"></label>'+'<label style="flex:1">mid<input id="wt-r-mid" type="range" min="-12" max="12" step="1" value="0" style="width:100%"></label>'+'<label style="flex:1">treble<input id="wt-r-treb" type="range" min="-12" max="12" step="1" value="0" style="width:100%"></label></div>' +
      '<div class="add"><button id="wt-r-url">+ song URL</button><button id="wt-r-up">⬆ upload audio/video</button></div>' +
      '<div class="chan"><select id="wt-r-chan"><option value="">— channels —</option></select><button id="wt-r-chsave" title="save current playlist as a channel">💾</button><button id="wt-r-chdel" title="remove selected channel">🗑</button></div>' +
      '<div class="list" id="wt-r-list"></div>';
    document.body.appendChild(el);
    el.querySelector('#wt-r-x').addEventListener('click', function(){ el.classList.remove('show'); });
    el.querySelector('#wt-r-play').addEventListener('click', togglePlay);
    el.querySelector('#wt-r-prev').addEventListener('click', function(){ go(-1); });
    el.querySelector('#wt-r-next').addEventListener('click', function(){ go(1); });
    el.querySelector('#wt-r-vol').addEventListener('input', function(e){ setVolume(+e.target.value); });
    el.querySelector('#wt-r-url').addEventListener('click', function(){ var u = prompt('🎵 direct audio/video URL (.mp3/.m4a/.ogg/.mp4):'); if (u && u.trim()) addStation({ src:u.trim() }); });
    el.querySelector('#wt-r-up').addEventListener('click', uploadFile);
    var shufBtn = el.querySelector('#wt-r-shuf'), loopBtn = el.querySelector('#wt-r-loop'), listEl = el.querySelector('#wt-r-list');
    shufBtn.addEventListener('click', function(){ shuffle=!shuffle; shufBtn.classList.toggle('on',shuffle); toast(shuffle?'🔀 shuffle on':'🔀 shuffle off'); });
    loopBtn.addEventListener('click', function(){ loopAll=!loopAll; loopBtn.classList.toggle('on',loopAll); toast(loopAll?'🔁 loop playlist':'🔁 loop off'); });
    el.querySelector('#wt-r-bass').addEventListener('input',function(e){setEQ('bass',e.target.value);});
    el.querySelector('#wt-r-mid').addEventListener('input',function(e){setEQ('mid',e.target.value);});
    el.querySelector('#wt-r-treb').addEventListener('input',function(e){setEQ('treble',e.target.value);});
    var bcastBtn = el.querySelector('#wt-r-bcast'); bcastBtn.addEventListener('click', function(){ setBroadcast(!broadcasting); bcastBtn.classList.toggle('on',broadcasting); });
    // RX1 — channel select + save/delete
    var chanSel = el.querySelector('#wt-r-chan');
    function renderChannels(){ var names=channelNames(); chanSel.innerHTML='<option value="">— channels ('+names.length+') —</option>'+names.map(function(n){ var e=String(n).replace(/[<>&"]/g,''); return '<option value="'+e+'">'+e+'</option>'; }).join(''); }
    chanSel.addEventListener('change', function(){ if (chanSel.value) loadChannelByName(chanSel.value); });
    el.querySelector('#wt-r-chsave').addEventListener('click', function(){ var n=prompt('💾 name this channel (saved to this browser):'); if (n) saveChannel(n); });
    el.querySelector('#wt-r-chdel').addEventListener('click', function(){ if (chanSel.value && confirm('remove channel "'+chanSel.value+'"?')) deleteChannel(chanSel.value); });
    renderChannels();
    // jukebox playlist — click a track to play it
    listEl.addEventListener('click', function(e){ var r=e.target.closest('[data-i]'); if(!r)return; var i=+r.dataset.i; load(i); var s=station(); if(s&&!s.external)play(); });
    function renderList(){ listEl.innerHTML = stations.map(function(s,i){ return '<div class="row'+(i===idx?' cur':'')+'" data-i="'+i+'">'+(i===idx?'▶ ':(i+1)+'. ')+String(s.title||'track').replace(/[<>&]/g,'')+'</div>'; }).join(''); }
    var nowEl = el.querySelector('#wt-r-now'), playBtn = el.querySelector('#wt-r-play');
    var wave = el.querySelector('#wt-r-wave'), wctx = wave.getContext('2d');
    function refresh(){   // only update the dynamic bits — no re-bind
      var st = station() || { title:'—' };
      nowEl.textContent = (playing?'▶ ':'❚❚ ') + (''+st.title) + (st.external?' · ↗ link':'');
      playBtn.textContent = playing ? '❚❚' : '▶';
      renderList();
    }
    function openUI(){ refresh(); el.classList.add('show'); }

    // ── per-frame: drive the waveform (real analyser, else decorative) + the 3D EQ bars ──
    // Gated + zero-alloc: skips entirely when idle (CLAUDE.md main-loop rule), reuses one buffer.
    var t = 0, _heights = new Array(12);
    function update(){
      var uiOpen = el.classList.contains('show');
      if (!playing && !uiOpen){ if (screenTex) screenTex.needsUpdate = true; return; }   // nothing animating
      t += 0.05;
      if (analysable && analyser){ analyser.getByteFrequencyData(freqData); var bh = barHeights(freqData, 12, 1); for (var i=0;i<12;i++) _heights[i] = bh[i]; }
      else { for (var j=0;j<12;j++){ _heights[j] = playing ? (0.35 + 0.35*Math.abs(Math.sin(t + j*0.5))) : 0.04; } }   // decorative sweep
      for (var b=0;b<bars3d.length;b++){ var h = Math.max(0.02, _heights[b]||0); bars3d[b].scale.y = h*6; bars3d[b].position.y = -0.12 + (h*6*0.02)/2; }
      if (wave && wctx && uiOpen){
        wctx.clearRect(0,0,300,46);
        // rich mirrored spectrum: real FFT (many bins) when analysable, else a decorative sweep
        var spec, n;
        if (analysable && analyser){ n=32; spec=barHeights(freqData, n, 1); }
        else { n=32; spec=[]; for (var q=0;q<n;q++) spec.push(playing ? (0.15+0.5*Math.abs(Math.sin(t*2 + q*0.35))*(1-q/n*0.6)) : 0.03); }
        var bw=300/n;
        for (var c=0;c<n;c++){ var hh=Math.max(1,(spec[c]||0)*44); var g=wctx.createLinearGradient(0,46,0,46-hh); g.addColorStop(0,'#0a6fa8'); g.addColorStop(1,'#8ff0ff'); wctx.fillStyle=g; wctx.fillRect(c*bw+1, 46-hh, bw-1.5, hh); wctx.fillRect(c*bw+1, 46, bw-1.5, hh*0.18); }
        // RX4: oscilloscope (time domain) + a VU meter, from the real analyser
        if (analysable && analyser && tdata){ analyser.getByteTimeDomainData(tdata); wctx.strokeStyle='rgba(158,255,160,.8)'; wctx.beginPath(); var rms=0; for (var s2=0;s2<tdata.length;s2++){ var yv=tdata[s2]/128-1; rms+=yv*yv; var x2=s2/tdata.length*300, y2=23+yv*20; s2?wctx.lineTo(x2,y2):wctx.moveTo(x2,y2); } wctx.stroke(); rms=Math.sqrt(rms/tdata.length); wctx.fillStyle='#9effa0'; wctx.fillRect(0,44,Math.min(300,rms*600),2); }
      }
      if (screenTex) screenTex.needsUpdate = true;
    }

    function dispose(){
      stop();
      try { if (actx && actx.close) actx.close(); } catch(e){}
      objUrls.forEach(function(u){ try { URL.revokeObjectURL(u); } catch(e){} }); objUrls = [];
      if (screenTex){ try { screenTex.dispose(); } catch(e){} screenTex = null; }
      try { object.traverse(function(o){ if (o.geometry) o.geometry.dispose(); var m=o.material; if (m){ if (m.map&&m.map.dispose) m.map.dispose(); if (m.dispose) m.dispose(); } }); } catch(e){}
      if (object.parent) object.parent.remove(object);
      if (el && el.parentNode) el.parentNode.removeChild(el);
      if (css && css.parentNode) css.parentNode.removeChild(css);
    }

    refresh(); load(0);
    // AUTOPLAY at the beginning (per Juna). Browsers block autoplay until a gesture, so we try now
    // AND arm a one-time gesture that starts it — either way it begins as soon as it's allowed.
    if (opts.autoplay !== false){
      setTimeout(function(){ if (!playing){ try { play(); } catch(e){} } }, 500);
      var armStart = function(){ if (!playing){ try { play(); } catch(e){} } document.removeEventListener('pointerdown', armStart); document.removeEventListener('keydown', armStart); };
      document.addEventListener('pointerdown', armStart); document.addEventListener('keydown', armStart);
    }
    return { openUI: openUI, hitObject: hitObject, update: update, play: play, pause: pause, go: go, addStation: addStation, setBroadcast: setBroadcast, onRadioSync: onRadioSync, setEQ: setEQ, isBroadcasting: function(){ return broadcasting; }, saveChannel: saveChannel, loadChannel: loadChannelByName, channels: channelNames, deleteChannel: deleteChannel, dispose: dispose, el: el, object: object, stations: stations };
  }

  var API = { mount: mount, nextIdx: nextIdx, barHeights: barHeights, fmtTime: fmtTime, isVideo: isVideo, serializeStation: serializeStation, saveableStations: saveableStations, dedupeBySrc: dedupeBySrc };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Radio = API;

  // ── self-test (node): `node radio.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(nextIdx(0,3,1), 1); assert.strictEqual(nextIdx(2,3,1), 0); assert.strictEqual(nextIdx(0,3,-1), 2);
    assert.strictEqual(nextIdx(0,0,1), 0);   // empty playlist -> 0, no divide-by-zero
    var bh = barHeights([255,255,0,0], 2, 1); assert.strictEqual(bh.length, 2); assert.ok(bh[0] > bh[1]);   // loud bin -> taller bar
    assert.deepStrictEqual(barHeights(null, 3, 1), [0,0,0]);   // no data -> zeros
    assert.ok(barHeights([255,255,255,255],4,1).every(function(h){ return h<=1; }));   // scaled to maxH
    assert.strictEqual(fmtTime(0), '0:00'); assert.strictEqual(fmtTime(65), '1:05'); assert.strictEqual(fmtTime(-9), '0:00');
    assert.strictEqual(isVideo('video','x'), true); assert.strictEqual(isVideo(null,'a.mp4'), true); assert.strictEqual(isVideo(null,'a.mp3'), false);
    // RX1 channels — pure helpers
    assert.strictEqual(serializeStation(null), null);
    assert.strictEqual(serializeStation({title:'A',src:'http://a',extra:9}).extra, undefined);  // only whitelisted fields
    assert.strictEqual(saveableStations([{src:'blob:x'},{src:'http://a',title:'A'}]).length, 1); // blob excluded
    assert.strictEqual(saveableStations([{src:'http://a'}])[0].src, 'http://a');
    assert.strictEqual(dedupeBySrc([{src:'a'},{src:'a'},{src:'b'}]).length, 2);                 // dedupe by src
    console.log('radio self-test: 17/17 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
