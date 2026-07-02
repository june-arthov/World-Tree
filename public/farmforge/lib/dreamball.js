/* dreamball.js — DE6 (plan 40): THE FRUIT. Compose several Dream Seeds (+ a wish) into ONE sealed
 * DREAMBALL — the crown of the dream economy. The fruit carries its ingredient seeds' story and the
 * sum of their magic power, is sealed via the SAME single-owner transfer (drops as a seed others can
 * take), and the Council blesses the making (voices + a 🍑 deed on the Golden Thread).
 *
 * Member-only (composing = authoring); the tool is 🔒 for guests via modes.js. Rides dreamseeds:
 * reads your bag, consumes the chosen seeds, drops the fruit back into the world.
 *
 *   var db = Dreamball.mount(THREE, { seeds, name, scape, toast });   // seeds = a Dreamseeds instance
 *   db.open()   // the compose panel   ·   db.el
 *
 * Pure helpers sumMP / fruitMP / fruitName / canCompose are node-testable: `node dreamball.js`.
 */
(function (root) {
  'use strict';

  function sumMP(items) { var s = 0; (items || []).forEach(function (it) { s += (+(it && it.mp) || 0); }); return s; }
  // the fruit's power: the seeds' MP + a blend bonus (1 per ingredient beyond the first), clamped 1..99
  function fruitMP(items) { var n = (items || []).length; var v = sumMP(items) + Math.max(0, n - 1); return Math.min(99, Math.max(1, v || 1)); }
  function fruitName(wish, fallback) { var w = String(wish == null ? '' : wish).replace(/\s+/g, ' ').trim(); return (w || fallback || 'a Dreamball').slice(0, 48); }
  function canCompose(items) { return (items || []).length >= 2; }   // a fruit is a BLEND — at least two dreams

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var seeds = opts.seeds;                 // a Dreamseeds instance (inventory / setInventory / drop)
    var myName = opts.name || 'a dreamer';
    var scape = opts.scape || '';
    var toast = opts.toast || function (m) { try { console.log('[dreamball]', m); } catch (e) {} };
    if (typeof document === 'undefined' || !seeds) return null;

    var kg = (root.Dreamseeds && root.Dreamseeds.kindGlyph) || function () { return '🌰'; };
    var chosen = {};

    var css = document.createElement('style');
    css.textContent = [
      '#wt-fruit{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483642;display:none;width:min(92vw,360px);max-height:80vh;overflow:auto;',
        'background:radial-gradient(120% 90% at 50% 0,#241a06,#0c0a04);border:2px solid #ffd700;border-radius:20px;padding:16px;',
        'font-family:system-ui,sans-serif;color:#ffedc2;box-shadow:0 22px 66px rgba(0,0,0,.75),0 0 30px rgba(255,215,0,.16) inset;}',
      '#wt-fruit.show{display:block;}',
      '#wt-fruit h4{margin:0 0 3px;font-size:16px;color:#ffd700;display:flex;align-items:center;gap:8px;}',
      '#wt-fruit .sub{font-size:11px;color:#b39355;margin:0 0 11px;}',
      '#wt-fruit .list{display:flex;flex-direction:column;gap:5px;max-height:34vh;overflow:auto;margin-bottom:10px;}',
      '#wt-fruit .s{display:flex;align-items:center;gap:9px;padding:8px 9px;border-radius:11px;border:1px solid #3a3020;background:#160f04;cursor:pointer;font-size:13px;transition:.1s;}',
      '#wt-fruit .s.on{border-color:#ffd700;background:#241a06;}',
      '#wt-fruit .s .g{font-size:18px;}',
      '#wt-fruit .s .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '#wt-fruit .s .mp{font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a8853f;}',
      '#wt-fruit input{width:100%;background:#0c0a04;border:1px solid #3a3020;border-radius:10px;padding:10px;color:#ffedc2;font-size:13px;margin-bottom:10px;}',
      '#wt-fruit input:focus{outline:none;border-color:#ffd700;}',
      '#wt-fruit .power{text-align:center;font-size:12px;color:#ffd700;margin-bottom:10px;}',
      '#wt-fruit .bar{display:flex;gap:8px;}',
      '#wt-fruit .bar button{flex:1;cursor:pointer;border-radius:12px;padding:11px;font-weight:800;font-size:13px;border:1px solid #3a3020;background:#160f04;color:#ffedc2;}',
      '#wt-fruit .bar button.go{background:linear-gradient(#ffd700,#caa000);color:#241a00;border-color:#fff0b0;}',
      '#wt-fruit .bar button:disabled{opacity:.4;cursor:not-allowed;}',
      '#wt-fruit .empty{color:#8a7a4a;font-size:12px;text-align:center;padding:14px;font-style:italic;}'
    ].join('');
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id = 'wt-fruit'; document.body.appendChild(el);
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, ''); }

    function render() {
      var bag = seeds.inventory() || [];
      var picked = []; Object.keys(chosen).forEach(function (i) { if (chosen[i] && bag[i]) picked.push(bag[i]); });
      var h = '<h4>🍑 Compose the Fruit</h4><div class="sub">choose 2+ seeds — their dreams fuse into one Dreamball you can gift.</div>';
      if (!bag.length) { h += '<div class="empty">your dream-bag is empty — gather or receive seeds first (🎒).</div>'; }
      else {
        h += '<div class="list">';
        bag.forEach(function (it, i) {
          h += '<div class="s' + (chosen[i] ? ' on' : '') + '" data-i="' + i + '"><span class="g">' + (it.seedKind ? kg(it.seedKind) : '🌰') + '</span><span class="nm">' + esc(it.name) + '</span><span class="mp">' + (+it.mp || 0) + 'mp</span></div>';
        });
        h += '</div>';
        h += '<input id="wt-fruit-name" maxlength="48" placeholder="name your dream / a wish it carries…" />';
        h += '<div class="power">✨ fruit power: <b>' + fruitMP(picked) + ' mp</b> · ' + picked.length + ' seed' + (picked.length === 1 ? '' : 's') + '</div>';
      }
      h += '<div class="bar"><button data-a="x">close</button><button class="go" data-a="go"' + (canCompose(picked) ? '' : ' disabled') + '>🍑 seal the fruit</button></div>';
      el.innerHTML = h;
      Array.prototype.forEach.call(el.querySelectorAll('.s'), function (s) { s.onclick = function () { var i = s.dataset.i; chosen[i] = !chosen[i]; render(); }; });
      var ni = el.querySelector('#wt-fruit-name'); if (ni) { ni.value = el._wish || ''; ni.oninput = function () { el._wish = ni.value; }; }
      el.querySelector('[data-a="x"]').onclick = function () { el.classList.remove('show'); };
      var go = el.querySelector('[data-a="go"]'); if (go) go.onclick = compose;
    }

    function compose() {
      var bag = seeds.inventory() || [];
      var picked = [], keep = [];
      bag.forEach(function (it, i) { if (chosen[i]) picked.push(it); else keep.push(it); });
      if (!canCompose(picked)) { toast('🍑 choose at least two seeds to fuse'); return; }
      var mp = fruitMP(picked), name = fruitName(el._wish, 'Dreamball by ' + myName);
      var ingredients = picked.map(function (it) { return { name: it.name, seedKind: it.seedKind || 'item', mp: +it.mp || 0 }; });
      seeds.setInventory(keep);                                   // the ingredient seeds are consumed into the fruit
      var mk = (root.Dreamseeds && root.Dreamseeds.makeItem) || function (t, n, d) { return { type: t, name: n, data: d }; };
      var fruit = mk('3D_MODEL', name, { dreamball: true, ingredients: ingredients, wish: el._wish || '', by: myName, orbs: picked.length }, 'dream', mp);
      seeds.drop(fruit);                                          // sealed + hung in the world via the single-owner transfer
      el.classList.remove('show'); chosen = {}; el._wish = '';
      toast('🍑 the fruit is sealed — "' + name + '" (' + mp + ' mp) hangs for a dreamer to take');
      try { if (root.Councilvoices) root.Councilvoices.speak('merlin', 'From ' + ingredients.length + ' dreams, one fruit is sealed. The structure is the spell.'); } catch (e) {}
      try { if (root.Loomfeed) root.Loomfeed.note('🍑', myName + ' composed a Dreamball — "' + name.slice(0, 34) + '" (' + mp + ' mp)'); } catch (e) {}
      try { if (root.Chime) root.Chime.summon(); } catch (e) {}
      try { if (opts.onCompose) opts.onCompose(fruit); } catch (e) {}
    }

    function open() { chosen = {}; render(); el.classList.add('show'); }
    return { open: open, compose: compose, el: el };
  }

  var API = { mount: mount, sumMP: sumMP, fruitMP: fruitMP, fruitName: fruitName, canCompose: canCompose };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Dreamball = API;

  // ── self-test (node): `node dreamball.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(sumMP([{ mp: 3 }, { mp: 5 }]), 8);
    assert.strictEqual(sumMP([]), 0);
    assert.strictEqual(sumMP(null), 0);
    assert.strictEqual(sumMP([{ mp: 'x' }, { mp: 4 }]), 4);            // bad mp ignored
    assert.strictEqual(fruitMP([{ mp: 3 }, { mp: 5 }]), 9);            // 8 + blend bonus (2 seeds -> +1)
    assert.strictEqual(fruitMP([{ mp: 50 }, { mp: 50 }, { mp: 50 }]), 99);  // clamped
    assert.strictEqual(fruitMP([]), 1);                               // floor
    assert.strictEqual(fruitName('  a bright wish ', 'x'), 'a bright wish');
    assert.strictEqual(fruitName('', 'Dreamball by Mark'), 'Dreamball by Mark');
    assert.strictEqual(fruitName('w'.repeat(80), 'x').length, 48);    // trimmed
    assert.strictEqual(canCompose([1, 2]), true);
    assert.strictEqual(canCompose([1]), false);                       // a fruit needs a blend
    assert.strictEqual(canCompose([]), false);
    assert.strictEqual(mount({}), null);                              // headless / no seeds -> null
    console.log('dreamball self-test: 14/14 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
