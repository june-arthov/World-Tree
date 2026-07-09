/* behavior.js — 🧩 K11: THE CREATOR NODE-GRAPH (rnd/FUTURE-ARCHITECTURE-UTOPIA.md; the
 * Blueprints/Dreams/Rec-Room convergence). Non-coder dreamers wire behavior from a CURATED
 * vocabulary — engineers harden the nodes, creators compose them. Three laws from the research:
 *
 *   1. THE GRAPH IS DATA. A behavior is a kinded object {kind:'behavior', nodes, wires} — it
 *      syncs over room-object-sync, persists (CA5), rides ownership tokens, exports (K9), and
 *      can be spawned by skills (K7) — ZERO new sync machinery.
 *   2. THE RUNTIME IS AN INTERPRETER. tick() is pure: (graph, world-facts, state) -> fired
 *      actions. The scape executes actions through injected CAPABILITIES (toast/tone/say) —
 *      nodes are the boundary; user JS is never evaluated.
 *   3. LIVE + IMMEDIATE + REMIXABLE. Graphs run where you stand the moment they're saved;
 *      fire-counts are visible on the editor's wires; any graph in the room can be copied.
 *
 * Vocabulary v1 (each hardened, each bounded):
 *   triggers: near {position,radius}    — a dreamer stands close
 *             every {seconds>=2}        — a heartbeat
 *   actions:  tone {freq 80..2000}      — one bell into THE EAR's sfx bus
 *             toast {text<=120}         — a whisper on screen
 *             say  {text<=120, as}      — one line into room chat (rate-limited 1/10s/graph)
 *
 *   var bh = Behavior.mount(THREE, { scape, selfPos(), send, toast, say });
 *   bh.onObject(n) · bh.update(dt) · bh.openEditor() · bh.list() · bh.graphs
 * Pure tick/validateGraph are node-testable: `node behavior.js`.
 */
(function (root) {
  'use strict';

  var TRIGGERS = { near: 1, every: 1 };
  var ACTIONS = { tone: 1, toast: 1, say: 1 };

  // pure: shape-check a graph (curated vocabulary only; bounded sizes)
  function validateGraph(g) {
    if (!g || !Array.isArray(g.nodes) || !Array.isArray(g.wires)) return { ok: false, error: 'nodes+wires required' };
    if (g.nodes.length > 12 || g.wires.length > 12) return { ok: false, error: 'max 12 nodes/wires' };
    var ids = {};
    for (var i = 0; i < g.nodes.length; i++) {
      var n = g.nodes[i];
      if (!n.id || ids[n.id]) return { ok: false, error: 'node ids must be unique' };
      ids[n.id] = n;
      if (!TRIGGERS[n.type] && !ACTIONS[n.type]) return { ok: false, error: 'unknown node type: ' + n.type };
      if (n.type === 'every' && !(+((n.params || {}).seconds) >= 2)) return { ok: false, error: 'every.seconds must be >= 2' };
      if (n.type === 'near' && !((n.params || {}).position)) return { ok: false, error: 'near needs a position' };
      if (n.type === 'tone') { var f = +((n.params || {}).freq); if (!(f >= 80 && f <= 2000)) return { ok: false, error: 'tone.freq 80..2000' }; }
      if ((n.type === 'toast' || n.type === 'say') && !String((n.params || {}).text || '').trim()) return { ok: false, error: n.type + ' needs text' };
    }
    for (var j = 0; j < g.wires.length; j++) {
      var w = g.wires[j];
      var a = ids[w[0]], b = ids[w[1]];
      if (!a || !b || !TRIGGERS[a.type] || !ACTIONS[b.type]) return { ok: false, error: 'wires go trigger -> action' };
    }
    return { ok: true };
  }

  // pure: one interpreter step. facts = {me:{x,y,z}, now:ms}; state = per-graph memory (mutated).
  // returns fired actions [{type, params, wire:[t,a]}].
  function tick(g, facts, state) {
    var fired = [];
    if (!g || !facts) return fired;
    var ids = {}; (g.nodes || []).forEach(function (n) { ids[n.id] = n; });
    (g.wires || []).forEach(function (w) {
      var t = ids[w[0]], act = ids[w[1]]; if (!t || !act) return;
      var st = state[w[0] + '>' + w[1]] = state[w[0] + '>' + w[1]] || { count: 0 };
      var go = false;
      if (t.type === 'every') {
        var period = Math.max(2, +((t.params || {}).seconds) || 5) * 1000;
        if (!st.last || facts.now - st.last >= period) { st.last = facts.now; go = true; }
      } else if (t.type === 'near' && facts.me) {
        var p = (t.params || {}).position || {}, r = Math.max(0.5, Math.min(20, +((t.params || {}).radius) || 2.5));
        var dx = facts.me.x - (+p.x || 0), dz = facts.me.z - (+p.z || 0);
        var inside = (dx * dx + dz * dz) < r * r;
        if (inside && !st.was) go = true;   // edge-triggered: fires on ENTER, re-arms on leave
        st.was = inside;
      }
      if (go) { st.count++; fired.push({ type: act.type, params: act.params || {}, wire: w, count: st.count }); }
    });
    return fired;
  }

  var API = { tick: tick, validateGraph: validateGraph, TRIGGERS: TRIGGERS, ACTIONS: ACTIONS };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var g = { nodes: [{ id: 't1', type: 'every', params: { seconds: 2 } }, { id: 'a1', type: 'toast', params: { text: 'hi' } }], wires: [['t1', 'a1']] };
      assert.strictEqual(validateGraph(g).ok, true);
      assert.strictEqual(validateGraph({ nodes: [{ id: 'x', type: 'evil' }], wires: [] }).ok, false, 'vocabulary is closed');
      assert.strictEqual(validateGraph({ nodes: [{ id: 't', type: 'every', params: { seconds: 0.1 } }], wires: [] }).ok, false, 'interval floor');
      assert.strictEqual(validateGraph({ nodes: g.nodes, wires: [['a1', 't1']] }).ok, false, 'wires only trigger->action');
      var st = {};
      var f1 = tick(g, { now: 10000 }, st);
      assert.strictEqual(f1.length, 1, 'every fires at first tick');
      assert.strictEqual(tick(g, { now: 10500 }, st).length, 0, 'not before period');
      assert.strictEqual(tick(g, { now: 12100 }, st).length, 1, 'fires again after period');
      var g2 = { nodes: [{ id: 'n', type: 'near', params: { position: { x: 0, z: 0 }, radius: 2 } }, { id: 'a', type: 'tone', params: { freq: 440 } }], wires: [['n', 'a']] };
      var s2 = {};
      assert.strictEqual(tick(g2, { now: 1, me: { x: 5, y: 0, z: 0 } }, s2).length, 0, 'far = silent');
      assert.strictEqual(tick(g2, { now: 2, me: { x: 1, y: 0, z: 0 } }, s2).length, 1, 'ENTER fires');
      assert.strictEqual(tick(g2, { now: 3, me: { x: 1, y: 0, z: 0 } }, s2).length, 0, 'staying does not re-fire');
      assert.strictEqual(tick(g2, { now: 4, me: { x: 9, y: 0, z: 0 } }, s2).length, 0, 'leave re-arms');
      assert.strictEqual(tick(g2, { now: 5, me: { x: 0.5, y: 0, z: 0 } }, s2).length, 1, 're-enter fires again');
      console.log('behavior self-test: 12/12 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var scape = opts.scape || 'scape';
    var selfPos = opts.selfPos || function () { return null; };
    var send = opts.send || function () {};
    var toast = opts.toast || function () {};
    var say = opts.say || null;   // optional chat capability
    var graphs = {};              // id -> {g, state}
    var lastSay = {};             // graph id -> ts (1/10s rate limit)

    function onObject(n) {
      var od = n && n.objectData; if (!od || od.kind !== 'behavior') return false;
      if (od.scape && od.scape !== scape) return true;
      if (n.action === 'remove' || n.action === 'delete') { delete graphs[od.id]; return true; }
      if (validateGraph(od).ok) graphs[od.id] = { g: od, state: (graphs[od.id] && graphs[od.id].state) || {} };
      return true;
    }

    function doAction(gid, a) {
      if (a.type === 'toast') toast(String(a.params.text || '').slice(0, 120));
      else if (a.type === 'tone') {
        try {
          var AB = root.Audiobus; if (!AB) return;
          var ctx = AB.ctx(), o = ctx.createOscillator(), gn = ctx.createGain();
          o.frequency.value = Math.max(80, Math.min(2000, +a.params.freq || 440)); o.type = 'sine';
          var t0 = ctx.currentTime;
          gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(0.12, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
          o.connect(gn); gn.connect(AB.bus('sfx')); o.start(t0); o.stop(t0 + 1.3);
        } catch (e) {}
      } else if (a.type === 'say' && say) {
        var now = Date.now();
        if (!lastSay[gid] || now - lastSay[gid] > 10000) { lastSay[gid] = now; say(String(a.params.text || '').slice(0, 120), String(a.params.as || 'a graph').slice(0, 30)); }
      }
    }

    var _acc = 0;
    function update(dt) {
      _acc += dt; if (_acc < 0.25) return; _acc = 0;   // interpreter breathes at 4Hz — plenty for this vocabulary
      var me = selfPos(); var facts = { now: Date.now(), me: me ? { x: me.x, y: me.y, z: me.z } : null };
      for (var id in graphs) {
        var gr = graphs[id];
        var fired = tick(gr.g, facts, gr.state);
        for (var i = 0; i < fired.length; i++) doAction(id, fired[i]);
      }
    }

    // ── the tiny editor: compose one wire (trigger -> action), run where you stand, remix ──
    function openEditor() {
      var v = document.createElement('div');
      v.style.cssText = 'position:fixed;inset:0;z-index:2147481300;background:rgba(4,8,16,.72);display:flex;align-items:center;justify-content:center;';
      var have = Object.keys(graphs).map(function (id) {
        var gr = graphs[id]; var counts = Object.keys(gr.state).map(function (k) { return gr.state[k].count || 0; });
        return '<div style="border-left:3px solid #c9b3ff66;padding:4px 10px;margin:5px 0;font-size:12px;">🧩 ' + id + ' · fired <b class="bh-live" data-id="' + id + '">' + counts.reduce(function (a, b) { return a + b; }, 0) + '</b>× <span class="bh-remix" data-id="' + id + '" style="cursor:pointer;color:#9effa0;">⧉ remix</span></div>';
      }).join('') || '<div style="color:#5a86a0;font-size:12px;font-style:italic;padding:6px;">no graphs here yet — wire the first one.</div>';
      v.innerHTML = '<div style="background:rgba(10,16,30,.97);border:1px solid #c9b3ff55;border-radius:18px;padding:18px 20px;color:#dfeeff;font:14px/1.6 system-ui;width:min(92vw,440px);max-height:80vh;overflow:auto;">' +
        '<h3 style="margin:0 0 8px;font-size:15px;color:#c9b3ff;">🧩 wire a behavior <span style="float:right;cursor:pointer;color:#6a8faa;" id="bh-x">✕</span></h3>' +
        '<div style="font-size:11px;color:#8fb0cc;margin-bottom:10px;">when <b>this</b> happens → <b>that</b> follows. it runs right here, for everyone, and the world remembers.</div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin:8px 0;"><span style="font-size:12px;color:#8fb0cc;">WHEN</span>' +
        '<select id="bh-t" style="flex:1;background:#0a1322;border:1px solid #24405e;border-radius:8px;color:#dfeeff;padding:7px;">' +
        '<option value="near">someone comes near me (here, 2.5m)</option><option value="every">every N seconds</option></select>' +
        '<input id="bh-ts" type="number" min="2" value="10" style="width:54px;background:#0a1322;border:1px solid #24405e;border-radius:8px;color:#dfeeff;padding:7px;" title="seconds (for every)"></div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin:8px 0;"><span style="font-size:12px;color:#8fb0cc;">THEN</span>' +
        '<select id="bh-a" style="flex:1;background:#0a1322;border:1px solid #24405e;border-radius:8px;color:#dfeeff;padding:7px;">' +
        '<option value="tone">ring a tone</option><option value="toast">whisper a message</option><option value="say">speak into the room chat</option></select>' +
        '<input id="bh-af" type="text" placeholder="440 (freq) or your words" style="flex:1;background:#0a1322;border:1px solid #24405e;border-radius:8px;color:#dfeeff;padding:7px;"></div>' +
        '<button id="bh-save" style="width:100%;margin-top:8px;padding:11px;border-radius:12px;border:1px solid #c9b3ff66;background:rgba(150,120,220,.18);color:#e2d6ff;font:800 14px system-ui;cursor:pointer;">🧩 wire it — live, for everyone</button>' +
        '<div style="margin-top:12px;font-size:11px;color:#8fb0cc;letter-spacing:.06em;">GRAPHS IN THIS SCAPE (live fire-counts)</div>' + have + '</div>';
      document.body.appendChild(v);
      v.addEventListener('click', function (e) { if (e.target === v || e.target.id === 'bh-x') v.remove(); });
      var live = setInterval(function () {
        if (!document.body.contains(v)) { clearInterval(live); return; }
        Array.prototype.forEach.call(v.querySelectorAll('.bh-live'), function (el) {
          var gr = graphs[el.dataset.id]; if (!gr) return;
          el.textContent = Object.keys(gr.state).map(function (k) { return gr.state[k].count || 0; }).reduce(function (a, b) { return a + b; }, 0);
        });
      }, 800);
      Array.prototype.forEach.call(v.querySelectorAll('.bh-remix'), function (el) {
        el.onclick = function () { var src = graphs[el.dataset.id]; if (!src) return; saveGraph(JSON.parse(JSON.stringify(src.g.nodes)), JSON.parse(JSON.stringify(src.g.wires))); toast('⧉ remixed — a copy of ' + el.dataset.id + ' is yours'); v.remove(); };
      });
      v.querySelector('#bh-save').onclick = function () {
        var tt = v.querySelector('#bh-t').value, aa = v.querySelector('#bh-a').value, af = v.querySelector('#bh-af').value.trim();
        var me = selfPos() || { x: 0, y: 0, z: 0 };
        var tp = tt === 'near' ? { position: { x: +me.x.toFixed(1), y: 0, z: +me.z.toFixed(1) }, radius: 2.5 } : { seconds: Math.max(2, +v.querySelector('#bh-ts').value || 10) };
        var ap = aa === 'tone' ? { freq: Math.max(80, Math.min(2000, +af || 440)) } : { text: (af || 'the graph fires').slice(0, 120), as: 'a graph' };
        saveGraph([{ id: 't1', type: tt, params: tp }, { id: 'a1', type: aa, params: ap }], [['t1', 'a1']]);
        v.remove();
      };
    }
    function saveGraph(nodes, wires) {
      var od = { kind: 'behavior', scape: scape, id: 'bh-' + Math.random().toString(36).slice(2, 8), nodes: nodes, wires: wires };
      var val = validateGraph(od);
      if (!val.ok) { toast('🧩 ' + val.error); return null; }
      onObject({ action: 'add', objectData: od });   // run where you stand, NOW
      try { send(root.Net ? Net.buildObjectSync('add', od) : { type: 'room-object-sync', action: 'add', objectData: od }); } catch (e) {}
      toast('🧩 wired — it lives here now');
      return od.id;
    }

    return { onObject: onObject, update: update, openEditor: openEditor, saveGraph: saveGraph, list: function () { return Object.keys(graphs); }, graphs: graphs };
  }

  API.mount = mount;
  root.Behavior = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
