/* chime.js — presence sound cues (team-assemble tooling). A short beep when a dreamer
 * arrives/leaves so the team HEARS the group forming without staring at the roster, plus a
 * 'summon' rally tone. Pure WebAudio (no assets). unlock() must be called from a user gesture
 * (the scape's START button) to satisfy autoplay policy. Default-on for every scape.
 *   Chime.unlock() · Chime.join() · Chime.leave() · Chime.summon()
 */
(function (root) {
  'use strict';
  var ctx = null, muted = false;
  try { muted = (typeof localStorage !== 'undefined') && localStorage.getItem('ff_muted') === '1'; } catch(e){}   // remembered pref
  function ac(){
    if (typeof window === 'undefined') return null;
    if (!ctx){ try { ctx = (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ ctx = null; } }   // plan 63: share THE audio tree
    return ctx;
  }
  function dest(c){ return (window.Audiobus && window.Audiobus.bus('sfx')) || c.destination; }   // route via the sfx bus when the tree exists
  function unlock(){ var c = ac(); if (c && c.state === 'suspended' && c.resume) c.resume(); }
  function setMuted(m){ muted = !!m; try { localStorage.setItem('ff_muted', muted ? '1' : '0'); } catch(e){} }
  function isMuted(){ return muted; }
  // one shaped tone
  function tone(freq, startAt, dur, type, gain){
    var c = ac(); if (!c || muted) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq; o.connect(g); g.connect(dest(c));
    var t = c.currentTime + (startAt || 0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain || 0.11, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function join(){ unlock(); tone(660, 0, 0.13, 'sine', 0.10); tone(990, 0.10, 0.17, 'sine', 0.10); }    // two-note rising
  function leave(){ unlock(); tone(560, 0, 0.14, 'sine', 0.09); tone(415, 0.12, 0.20, 'sine', 0.08); }   // falling
  function summon(){ unlock(); tone(880, 0, 0.12, 'triangle', 0.13); tone(880, 0.18, 0.12, 'triangle', 0.13); tone(1175, 0.36, 0.26, 'triangle', 0.14); } // rally
  function ping(){ unlock(); tone(1320, 0, 0.09, 'sine', 0.08); }   // soft generic

  var API = { unlock: unlock, join: join, leave: leave, summon: summon, ping: ping, setMuted: setMuted, isMuted: isMuted, tone: tone };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Chime = API;

  // self-test (node): functions exist + are no-ops without a browser AudioContext (no throw)
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    ['unlock','join','leave','summon','ping'].forEach(function(k){ assert.strictEqual(typeof API[k], 'function'); });
    API.join(); API.leave(); API.summon(); API.ping(); API.unlock();   // must not throw in node
    console.log('chime self-test: OK (no-throw headless)');
  }
})(typeof window !== 'undefined' ? window : globalThis);
