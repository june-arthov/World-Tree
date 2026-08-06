/* ══════════════════════════════════════════════════════════════
   field-cockpit.js — THE COCKPIT CONSOLE.
   One spaceship dash for the dreamfield's real systems: view attitude,
   the satellite rigging, the measured aurora, the Earth's skin, and the
   sun's true position. Brushed metal, bevelled glass, inset lamps.

   LAYOUT CHARTER (index.html:17) — this panel claims ONE slot:
   BOTTOM-CENTRE, stacked directly above the 🌗 timewarp strip (#orrery,
   bottom:150px). Bottom-left is the agent dock, bottom-right the flight
   pad, so centre is the free lane and it is the natural place for a dash.
   z-index 46 = the 40-49 "controls" tier. Draggable like every HUDL panel
   (position is a default, never !important).

   HONESTY RULE FOR THIS PANEL: every readout is a live measurement from a
   module that actually exists, or it is not drawn. No decorative dials, no
   invented telemetry. A missing subsystem shows a dark lamp and says
   "offline" — which is also how you diagnose a lost module at a glance.

   Wires: __fieldSuntrack (view + subsolar) · __fieldOrbits (GNSS/stations)
   · __fieldOvation (aurora) · __fieldEarthskin (GIBS date/layer)
   · __fieldCam (attitude) · __realism (photographic mode).

   Node self-test: `node public/dreamfield2/field-cockpit.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // GIBS date scrubbing: an offset in days back from the newest whole day (yesterday, NRT lag).
  function dateForOffset(daysBack, now) {
    var t = (now instanceof Date) ? new Date(now.getTime()) : new Date();
    t.setUTCDate(t.getUTCDate() - 1 - Math.max(0, Math.min(30, daysBack | 0)));
    return t.toISOString().slice(0, 10);
  }
  // A cache/observation age, spoken the way a cockpit speaks: t+ minutes.
  function ageLabel(iso, now) {
    if (!iso) return '—';
    var ms = ((now instanceof Date) ? now.getTime() : Date.now()) - Date.parse(iso);
    if (!isFinite(ms)) return '—';
    if (ms < 60000) return 'live';              // under a minute is 'live'; Math.round(0.5) would have said t+1m
    var m = Math.round(ms / 60000);
    if (m < 60) return 't+' + m + 'm';
    var h = Math.floor(m / 60);
    return 't+' + h + 'h' + (m % 60 ? (m % 60) + 'm' : '');
  }
  // Lamp state from a subsystem probe: green = live, amber = degraded/stale, dark = offline.
  function lampState(present, degraded) { return !present ? 'off' : (degraded ? 'warn' : 'ok'); }

  if (typeof window === 'undefined') {                    // ── node self-test ──
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var N = new Date(Date.UTC(2026, 6, 29, 12, 0, 0));
    A(dateForOffset(0, N) === '2026-07-28', 'offset 0 = yesterday (GIBS NRT lag)');
    A(dateForOffset(7, N) === '2026-07-21', 'offset 7 = a week further back');
    A(dateForOffset(-5, N) === '2026-07-28', 'negative offset clamps to yesterday');
    A(dateForOffset(999, N) === dateForOffset(30, N), 'offset clamps at 30 days');
    A(ageLabel(null) === '—', 'no timestamp → dash');
    A(ageLabel(new Date(N.getTime() - 30000).toISOString(), N) === 'live', 'under a minute reads live');
    A(ageLabel(new Date(N.getTime() - 25 * 60000).toISOString(), N) === 't+25m', 'minutes');
    A(ageLabel(new Date(N.getTime() - 130 * 60000).toISOString(), N) === 't+2h10m', 'hours + minutes');
    A(ageLabel(new Date(N.getTime() - 120 * 60000).toISOString(), N) === 't+2h', 'whole hours drop the minutes');
    A(ageLabel('rubbish') === '—', 'unparseable → dash, never NaN on the dash');
    A(lampState(false) === 'off' && lampState(true) === 'ok' && lampState(true, true) === 'warn', 'lamp states');
    console.log(ok ? '🟢 field-cockpit core PASS' : '🔴 field-cockpit core FAIL');
    if (typeof module !== 'undefined') module.exports = { dateForOffset: dateForOffset, ageLabel: ageLabel, lampState: lampState };
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var built = false, tries = 0, el = null, open = true, timer = null;
  var bGnss = null, bStn = null, bAur = null, bSpin = null, bPl = null, bPlLab = null, pickSel = null;   // toggles are MIRRORS of module state, never their own truth

  var CSS = [
    '#cockpit{position:fixed;left:50%;transform:translateX(-50%);bottom:196px;z-index:46;width:min(940px,96vw);',
    '  font:11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:#cfe3ea;pointer-events:auto;',
    '  background:linear-gradient(#1b2026,#0f1317 42%,#0b0e11);border:1px solid #2c3a44;border-radius:12px;',
    '  box-shadow:0 10px 34px rgba(0,0,0,.66),inset 0 1px 0 rgba(255,255,255,.07),inset 0 -2px 6px rgba(0,0,0,.5);}',
    '#cockpit .ck-bar{display:flex;align-items:center;gap:8px;padding:6px 10px;cursor:pointer;',
    '  border-bottom:1px solid #222c34;background:linear-gradient(#232a31,#161b20);border-radius:11px 11px 0 0;}',
    '#cockpit.ck-shut .ck-bar{border-bottom:none;border-radius:11px}',
    '#cockpit .ck-ttl{letter-spacing:.14em;color:#8fb6c6;font-weight:700;font-size:10px}',
    '#cockpit .ck-lamps{display:flex;gap:5px;margin-left:auto;align-items:center}',
    '#cockpit .ck-lamp{width:8px;height:8px;border-radius:50%;background:#2b3238;box-shadow:inset 0 0 3px #000}',
    '#cockpit .ck-lamp.ok{background:#39d98a;box-shadow:0 0 7px #39d98a99,inset 0 0 2px #0a3}',
    '#cockpit .ck-lamp.warn{background:#e8a33d;box-shadow:0 0 7px #e8a33d99}',
    '#cockpit .ck-body{padding:8px 10px 10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(196px,1fr));gap:8px}',
    '#cockpit.ck-shut .ck-body{display:none}',
    '#cockpit .ck-mod{background:linear-gradient(#14181c,#0d1114);border:1px solid #232d35;border-radius:8px;padding:7px 8px}',
    '#cockpit .ck-h{display:flex;align-items:center;gap:6px;color:#7fa8b8;font-size:9.5px;letter-spacing:.12em;margin-bottom:6px}',
    '#cockpit .ck-btns{display:flex;flex-wrap:wrap;gap:4px}',
    '#cockpit button{font:inherit;font-size:10px;color:#bcd6e0;background:linear-gradient(#232c33,#161c21);',
    '  border:1px solid #33414c;border-radius:5px;padding:3px 7px;cursor:pointer;letter-spacing:.06em}',
    '#cockpit button:hover{border-color:#4a6b7d;color:#e6f4fa}',
    '#cockpit button.on{background:linear-gradient(#1d4b5a,#12323d);border-color:#2f7f96;color:#dff6ff;box-shadow:0 0 8px #2f7f9655}',
    '#cockpit .ck-rd{display:flex;justify-content:space-between;gap:6px;color:#94a9b4;font-size:10px;margin-top:4px}',
    '#cockpit .ck-rd b{color:#e2b45f;font-weight:600}',
    '#cockpit input[type=range]{width:100%;accent-color:#2f7f96;height:14px}',
    '#cockpit .ck-off{color:#6d7a82;font-style:italic}'
  ].join('\n');

  function tag(kind, cls, html) { var e = document.createElement(kind); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(label, onClick, on) { var b = tag('button', on ? 'on' : '', label); b.onclick = function (ev) { ev.stopPropagation(); onClick(b); }; return b; }
  function sub(name) { try { return root[name] || null; } catch (e) { return null; } }

  function build() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = tag('div', 'hudl-panel'); el.id = 'cockpit';

    var bar = tag('div', 'ck-bar');
    bar.appendChild(tag('span', 'ck-ttl', '⬢ COCKPIT'));
    var lamps = tag('span', 'ck-lamps');
    ['view', 'sats', 'aurora', 'skin', 'bodies'].forEach(function (k) { var l = tag('i', 'ck-lamp'); l.id = 'ck-l-' + k; l.title = k; lamps.appendChild(l); });
    bar.appendChild(lamps);
    bar.onclick = function () {
      open = !open; el.classList.toggle('ck-shut', !open);
      // remember the user's intent: the tidy pass auto-shuts the dash in a cramped window, and must
      // not slam it closed again after the user has deliberately opened it there.
      if (open) el.dataset.userOpened = '1'; else delete el.dataset.userOpened;
    };
    el.appendChild(bar);

    var body = tag('div', 'ck-body');

    // ── ATTITUDE: the fix for "the earth is black" made into a control ──
    var mView = tag('div', 'ck-mod');
    mView.appendChild(tag('div', 'ck-h', '☀ ATTITUDE'));
    var vb = tag('div', 'ck-btns');
    vb.appendChild(btn('DAY', function () { var s = sub('__fieldSuntrack'); if (s) s.frameDaySide(); }));
    vb.appendChild(btn('NIGHT', function () { var s = sub('__fieldSuntrack'); if (s) s.frameNightSide(); }));
    vb.appendChild(btn('CLOSE', function () { var c = sub('__fieldCam'); if (c) c.look(null, null, 130); }));
    vb.appendChild(btn('WIDE', function () { var c = sub('__fieldCam'); if (c) c.look(null, null, 520); }));
    bSpin = btn('SPIN', function (b) { var c = sub('__fieldCam'); if (!c) return; c.setAutoSpin(!c.state().autoSpin); });
    vb.appendChild(bSpin);
    mView.appendChild(vb);
    mView.appendChild(tag('div', 'ck-rd', 'sun overhead <b id="ck-sun">—</b>'));
    body.appendChild(mView);

    // ── RIGGING: the live constellation ──
    var mSat = tag('div', 'ck-mod');
    mSat.appendChild(tag('div', 'ck-h', '🛰 RIGGING'));
    var sb = tag('div', 'ck-btns');
    bGnss = btn('GNSS', function () { var o = sub('__fieldOrbits'); if (o) o.setGroupVisible('gnss', !o.groupVisible('gnss')); });
    bStn = btn('STATIONS', function () { var o = sub('__fieldOrbits'); if (o) o.setGroupVisible('stations', !o.groupVisible('stations')); });
    sb.appendChild(bGnss); sb.appendChild(bStn);
    sb.appendChild(btn('↻', function () { var o = sub('__fieldOrbits'); if (o) o.refresh(); }));
    mSat.appendChild(sb);
    mSat.appendChild(tag('div', 'ck-rd', '<span id="ck-sat">—</span><span>cache <b id="ck-satage">—</b></span>'));
    body.appendChild(mSat);

    // ── AURORA: measured, with an honest gain ──
    var mAur = tag('div', 'ck-mod');
    mAur.appendChild(tag('div', 'ck-h', '🌌 AURORA'));
    var ab = tag('div', 'ck-btns');
    bAur = btn('ON', function () { var a = sub('__fieldOvation'); if (a) a.setVisible(!a.isVisible()); });
    ab.appendChild(bAur);
    ab.appendChild(btn('↻', function () { var a = sub('__fieldOvation'); if (a) a.refresh(); }));
    mAur.appendChild(ab);
    var gain = document.createElement('input'); gain.type = 'range'; gain.min = 0; gain.max = 4; gain.step = 0.1; gain.value = 1;
    gain.oninput = function () { var a = sub('__fieldOvation'); if (a) a.setGain(+gain.value); };
    gain.title = 'visual gain — the DATA is the measured probability; this only brightens the render';
    mAur.appendChild(gain);
    mAur.appendChild(tag('div', 'ck-rd', '<span>peak <b id="ck-aurpk">—</b></span><span id="ck-aurobs">—</span>'));
    body.appendChild(mAur);

    // ── SKIN: the real Earth, scrubbable ──
    var mSkin = tag('div', 'ck-mod');
    mSkin.appendChild(tag('div', 'ck-h', '🌍 EARTH SKIN'));
    var kb = tag('div', 'ck-btns');
    // VIIRS first: it is the seamless one (measured — MODIS leaves between-swath wedges at the equator)
    kb.appendChild(btn('VIIRS', function () { var s = sub('__fieldEarthskin'); if (s) Promise.resolve(s.setLayer('viirs')).catch(function(){}); }, true));
    kb.appendChild(btn('TERRA', function () { var s = sub('__fieldEarthskin'); if (s) Promise.resolve(s.setLayer('truecolor')).catch(function(){}); }));
    kb.appendChild(btn('AQUA', function () { var s = sub('__fieldEarthskin'); if (s) Promise.resolve(s.setLayer('truecolorAqua')).catch(function(){}); }));
    kb.appendChild(btn('FIRE', function () { var s = sub('__fieldEarthskin'); if (s) Promise.resolve(s.setLayer('bands721')).catch(function(){}); }));
    kb.appendChild(btn('SHIPPED', function () { var s = sub('__fieldEarthskin'); if (s) s.restore(); }));
    mSkin.appendChild(kb);
    var day = document.createElement('input'); day.type = 'range'; day.min = 0; day.max = 21; day.step = 1; day.value = 0;
    day.title = 'scrub real days — 0 = yesterday (GIBS near-real-time lag)';
    day.oninput = function () { var s = sub('__fieldEarthskin'); if (s) Promise.resolve(s.setDate(dateForOffset(21 - +day.value))).catch(function(){}); };
    day.value = 21;
    mSkin.appendChild(day);
    mSkin.appendChild(tag('div', 'ck-rd', '<span id="ck-skin">—</span>'));
    body.appendChild(mSkin);

    // ── PLANETS: the official bodies, with an HONEST telescope ──
    var mPl = tag('div', 'ck-mod');
    mPl.appendChild(tag('div', 'ck-h', '🪐 BODIES'));
    var pb = tag('div', 'ck-btns');
    bPl = btn('SHOW', function () { var q = sub('__fieldPlanets'); if (q) q.setVisible(!q.isVisible()); });
    bPlLab = btn('LABELS', function () { var q = sub('__fieldPlanets'); if (q) q.setLabels(!q.labelsOn()); });
    pb.appendChild(bPl); pb.appendChild(bPlLab);
    // a body picker: reads out where it is and how it spins — the numbers, not vibes
    var sel = document.createElement('select');
    sel.style.cssText = 'font:inherit;font-size:10px;color:#bcd6e0;background:#161c21;border:1px solid #33414c;border-radius:5px;margin-left:auto';
    ['sun','mercury','venus','mars','jupiter','saturn','uranus','neptune'].forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = k.toUpperCase(); sel.appendChild(o);
    });
    sel.value = 'jupiter';
    sel.onchange = refresh; sel.onclick = function (e) { e.stopPropagation(); };
    pb.appendChild(sel); pickSel = sel;
    mPl.appendChild(pb);
    // The telescope is EXPLICIT: 1x means the discs are at true angular size (Neptune really is 2.3
    // arcsec). Magnifying is the user's choice and the readout says so — no silent inflation.
    var mag = document.createElement('input'); mag.type = 'range'; mag.min = 1; mag.max = 200; mag.step = 1; mag.value = 1;
    mag.title = 'telescope — 1x is TRUE angular size; higher magnifies the discs only, never the positions';
    mag.oninput = function () { var q = sub('__fieldPlanets'); if (q) q.setMagnify(+mag.value); refresh(); };
    mPl.appendChild(mag);
    mPl.appendChild(tag('div', 'ck-rd', '<span id="ck-pl">—</span>'));
    mPl.appendChild(tag('div', 'ck-rd', '<span id="ck-plspin">—</span>'));
    body.appendChild(mPl);

    el.appendChild(body);
    document.body.appendChild(el);
  }

  function refresh() {
    if (!el) return;
    var s = sub('__fieldSuntrack'), o = sub('__fieldOrbits'), a = sub('__fieldOvation'), k = sub('__fieldEarthskin');
    var q = sub('__fieldPlanets');
    var g = function (id) { return document.getElementById(id); };
    var lamp = function (key, state) { var l = g('ck-l-' + key); if (l) l.className = 'ck-lamp' + (state === 'ok' ? ' ok' : state === 'warn' ? ' warn' : ''); };

    if (s && s.status()) { var st = s.status(); g('ck-sun').textContent = st.latDeg.toFixed(1) + '°, ' + st.lonDeg.toFixed(1) + '°'; lamp('view', 'ok'); }
    else { g('ck-sun').innerHTML = '<span class="ck-off">offline</span>'; lamp('view', 'off'); }

    var lit = function (b, on) { if (b) b.classList.toggle('on', !!on); };
    lit(bPl, q && q.isVisible()); lit(bPlLab, q && q.labelsOn());
    if (q && pickSel) {
      var bd = q.body(pickSel.value), ps = q.status();
      if (bd) {
        g('ck-pl').innerHTML = bd.designation + ' · <b>' + bd.angDiamArcsec + '&Prime;</b> · '
          + bd.distAU + ' AU · ' + bd.phasePct + '% lit'
          + (ps.magnify > 1 ? ' · <b>&times;' + ps.magnify + '</b>' : ' · true size');
        g('ck-plspin').innerHTML = 'spin <b>' + (bd.rotationHours < 48 ? bd.rotationHours + ' h' : (bd.rotationHours / 24).toFixed(2) + ' d')
          + '</b>' + (bd.retrograde ? ' retrograde' : '') + ' · tilt <b>' + bd.obliquityDeg + '°</b>'
          + (bd.orbitDays ? ' · year ' + (bd.orbitDays / 365.25).toFixed(2) + ' yr' : '');
      }
      lamp('bodies', 'ok');
    } else { lamp('bodies', 'off'); }
    var camS = sub('__fieldCam'); lit(bSpin, camS && camS.state().autoSpin);
    lit(bAur, a && a.isVisible());
    lit(bGnss, o && o.groupVisible('gnss')); lit(bStn, o && o.groupVisible('stations'));

    if (o) {
      var c = o.count(), os = o.status();
      g('ck-sat').innerHTML = c.gnss + ' gnss · ' + c.stations + ' stn';
      g('ck-satage').textContent = ageLabel(os.fetched);
      lamp('sats', lampState(true, !!os.stale || !!os.error));
    } else { g('ck-sat').innerHTML = '<span class="ck-off">offline</span>'; lamp('sats', 'off'); }

    if (a) {
      var as = a.status();
      g('ck-aurpk').textContent = (as.max != null ? as.max + '%' : '—');
      g('ck-aurobs').textContent = as.error ? 'no data' : ageLabel(as.obs);
      lamp('aurora', lampState(true, !!as.error));
    } else { g('ck-aurpk').textContent = '—'; lamp('aurora', 'off'); }

    if (k) {
      var ks = k.status();
      g('ck-skin').textContent = ks.applied ? (ks.layer.replace('truecolorAqua', 'aqua').replace('truecolor', 'terra') + ' · ' + ks.date + (ks.px ? ' · ' + ks.px : '')) : (ks.error ? 'GIBS failed — shipped map' : 'shipped map');
      lamp('skin', lampState(true, !!ks.error || !ks.applied));
    } else { g('ck-skin').innerHTML = '<span class="ck-off">offline</span>'; lamp('skin', 'off'); }
  }

  function boot() {
    if (built) return;
    if (!document.body) { if (tries++ < 240) setTimeout(boot, 250); return; }
    // wait until at least one subsystem exists, so the dash never comes up entirely dark
    if (!sub('__fieldSuntrack') && !sub('__fieldOrbits') && !sub('__fieldOvation') && !sub('__fieldEarthskin')) {
      if (tries++ < 240) { setTimeout(boot, 250); return; }
    }
    built = true;
    build(); refresh();
    timer = setInterval(refresh, 2000);

    root.__fieldCockpit = {
      el: function () { return el; },
      open: function (v) { open = (v == null ? true : !!v); el.classList.toggle('ck-shut', !open); return open; },
      refresh: refresh,
      dispose: function () { clearInterval(timer); if (el && el.parentNode) el.parentNode.removeChild(el); built = false; }
    };
    // The dash boots after its subsystems, long after tidyField's startup passes — ask for its slot.
    try { if (root.tidyField) { root.tidyField(); setTimeout(root.tidyField, 600); } } catch (e) {}
    console.log('[field-cockpit] console up — bottom-centre slot, above the timewarp strip; every readout is a live measurement or a dark lamp');
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
