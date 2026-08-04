/* ══════════════════════════════════════════════════════════════
   field-cockpit.js — ✈ THE COCKPIT: an aircraft instrument six-pack + PERSONAL PROFILE.

   Master: "Give me an example of an airplane cockpit along with (Personal Profile) such as my profile or
   player ID in Dreamfield and my level."

   A field-cockpit.js exists under legacy/, written for the old field. This is the one for the current page.

   ── WHY THIS IS NOT A MOCKUP ──────────────────────────────────────────────────────────────────────
   Every needle reads a number that already exists. A real aircraft panel is six instruments, and the
   dreamfield already produces all six from the piloting work:

     AIRSPEED       jelbean.shipState().speedMetresPerSec   — Newtonian, no drag in vacuum
     ALTIMETER      jelbean.targets()[0].altitudeKm         — above the ELLIPSOID, not a sphere
     ATTITUDE       the craft's quaternion vs the local surface normal (pitch / roll)
     HEADING        yaw about the local vertical
     VERTICAL SPEED closing rate on the surface, the same figure the P66 descent law holds
     G / GRAVITY    the body's published GM/R², so the g-meter is real gravity not a guess

   When there is nothing to read, an instrument shows "—". It never shows 0, because a zero is a reading and
   an absence is not. That is the whole difference between an instrument and a decoration.

   ── AND THE PROFILE IS REAL TOO, INCLUDING WHAT IS MISSING ────────────────────────────────────────
   The profile is the IDENTIKEY — this box's sovereign identity, 8 keys live, each carrying a `short` (a
   natural player ID: wt1jkqikfsbs), a self-declared `statement`, `firstSeen`/`lastSeen`, and a `seen` count.

   THERE IS NO LEVEL ANYWHERE ON THIS BOX. Checked identikey, inventory and dreamball: no level, xp, rank or
   prestige field exists. So rather than invent a number and print it as though it were tracked, the level is
   DERIVED from countable signals and every input is shown beside it —
       tenure days · announces · dreamballs held · forge scenes · assets contributed · milestones reached
   A bare "LEVEL 7" is unfalsifiable. "LEVEL 7 — 24 days, 8 announces, 2 dreamballs, 50 scenes" can be
   argued with, which is the point. rnd/FOUNDATIONS-BUILD-PHASES.md P4: state the factors.

   Exposes window.__fieldCockpit. Node self-test: `node public/dreamfield/field-cockpit.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── LEVEL, derived from countable things ──────────────────────────────────────────────────────
  // Weights are declared here rather than buried, so the curve can be argued with. Logarithmic, so early
  // progress is visible and later levels are actually earned instead of arriving on a treadmill.
  var LEVEL_WEIGHTS = {
    tenureDays: 1.0,      // one point per day known to the box
    announces: 3.0,       // each identikey announce — an act of showing up
    dreamballs: 25.0,     // holding a sealed asset is worth far more than a visit
    forgeScenes: 8.0,     // authoring a composition
    assets: 1.5,          // uploading usable content
    milestones: 40.0      // boarded a ship · landed on a world · flew under power
  };

  function levelPoints(sig) {
    var s = sig || {}, total = 0, parts = [];
    Object.keys(LEVEL_WEIGHTS).forEach(function (k) {
      var n = +s[k];
      if (!isFinite(n) || n <= 0) return;
      var pts = n * LEVEL_WEIGHTS[k];
      total += pts;
      parts.push({ key: k, count: n, weight: LEVEL_WEIGHTS[k], points: +pts.toFixed(1) });
    });
    parts.sort(function (a, b) { return b.points - a.points; });
    return { total: +total.toFixed(1), parts: parts };
  }
  // Level from points. log2-based: level 1 at 0 points, and each level needs ~40% more than the last.
  function levelFromPoints(points) {
    var p = +points;
    if (!isFinite(p) || p <= 0) return 1;
    return Math.max(1, Math.floor(Math.log(1 + p / 20) / Math.log(1.4)) + 1);
  }
  function pointsForLevel(level) {
    var L = Math.max(1, Math.floor(level));
    if (L <= 1) return 0;
    // CEIL, not toFixed. Rounding a threshold DOWN understates the requirement: level 5's true boundary is
    // 56.832 and toFixed(1) displayed 56.8 — which is BELOW it, so a player shown "56.8 needed" would reach
    // 56.8 and still be level 4. The self-test caught it as a round-trip failure at levels 5, 8 and 10.
    // A displayed requirement must be reachable.
    return Math.ceil(20 * (Math.pow(1.4, L - 1) - 1) * 10) / 10;
  }
  function levelProgress(points) {
    var lv = levelFromPoints(points);
    var here = pointsForLevel(lv), next = pointsForLevel(lv + 1);
    var span = next - here;
    return { level: lv, points: +(+points).toFixed(1), nextAt: next,
      pct: span > 0 ? Math.max(0, Math.min(100, Math.round((points - here) / span * 100))) : 100 };
  }

  // ── INSTRUMENT MATHS ──────────────────────────────────────────────────────────────────────────
  // Pitch and roll of a craft against the LOCAL surface normal — which is what an attitude indicator shows.
  // In space there is no local vertical, so it falls back to the ecliptic normal and says so.
  function pitchRollDeg(forward, up, localUp) {
    if (!forward || !localUp) return null;
    var f = norm(forward), u = norm(localUp);
    var pitch = Math.asin(Math.max(-1, Math.min(1, dot(f, u)))) * 180 / Math.PI;
    // roll: the craft's own up, measured against the plane containing local up and forward
    var right = norm(cross(u, f));
    var lvlUp = cross(f, right);
    var cu = norm(up || lvlUp);
    var roll = Math.atan2(dot(cu, right), dot(cu, norm(lvlUp))) * 180 / Math.PI;
    return { pitchDeg: +pitch.toFixed(1), rollDeg: +roll.toFixed(1) };
  }
  function headingDeg(forward, localUp, north) {
    if (!forward || !localUp) return null;
    var u = norm(localUp), f = norm(forward);
    // project forward onto the local horizontal plane
    var fh = sub(f, scale(u, dot(f, u)));
    if (len(fh) < 1e-9) return null;                 // pointing straight up or down: no heading
    fh = norm(fh);
    var n = north ? norm(sub(north, scale(u, dot(north, u)))) : null;
    if (!n || len(n) < 1e-9) n = anyPerp(u);
    var e = cross(u, n);
    var deg = Math.atan2(dot(fh, e), dot(fh, n)) * 180 / Math.PI;
    return +((deg + 360) % 360).toFixed(1);
  }
  // tiny vector helpers, so this file needs no THREE in node
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a); return l > 0 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 0 }; }
  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
  function scale(a, k) { return { x: a.x * k, y: a.y * k, z: a.z * k }; }
  function cross(a, b) {
    return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  }
  function anyPerp(u) {
    var t = Math.abs(u.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
    return norm(cross(u, t));
  }
  // AN ABSENCE IS NOT A ZERO. Every instrument formats through this.
  function reading(v, digits, unit) {
    if (v == null || !isFinite(v)) return '—';
    return (+v).toFixed(digits == null ? 0 : digits) + (unit ? ' ' + unit : '');
  }
  // Altitude reads in metres close in and kilometres far out, the way a real altimeter switches scale.
  function altitudeLabel(metres) {
    if (metres == null || !isFinite(metres)) return '—';
    if (Math.abs(metres) < 10000) return Math.round(metres) + ' m';
    if (Math.abs(metres) < 1e7) return (metres / 1000).toFixed(1) + ' km';
    return (metres / 1000).toExponential(2) + ' km';
  }
  function tenureDays(firstSeenIso, nowMs) {
    if (!firstSeenIso) return null;
    var t = Date.parse(firstSeenIso);
    if (!isFinite(t)) return null;
    return Math.max(0, Math.floor(((nowMs || 0) - t) / 86400000));
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof window === 'undefined') {
    var bad = 0;
    var A = function (ok, m) { if (!ok) { console.log('FAIL ' + m); bad++; } };

    // ── AN ABSENCE MUST NEVER READ AS A ZERO ──────────────────────────────────────────────────
    A(reading(null) === '—' && reading(undefined) === '—' && reading(NaN) === '—',
      'no data reads as an em dash, never as 0 — a zero is a reading and an absence is not');
    A(reading(0) === '0', 'but a real zero still reads as zero');
    A(reading(12.34, 1, 'm/s') === '12.3 m/s', 'and a real value carries its unit');
    A(altitudeLabel(null) === '—', 'an unknown altitude is a dash');
    A(altitudeLabel(0) === '0 m' && altitudeLabel(430) === '430 m', 'metres close in');
    A(altitudeLabel(400000) === '400.0 km', 'kilometres far out');
    A(altitudeLabel(2e8).indexOf('e') > 0, 'and exponential when it leaves the atmosphere entirely');
    A(altitudeLabel(-120) === '-120 m', 'a negative altitude is shown, not clamped — being underground is '
      + 'information, and it is how the jelbean-inside-the-Earth bug was caught');

    // ── LEVEL: derived, and every input visible ───────────────────────────────────────────────
    var sig = { tenureDays: 24, announces: 8, dreamballs: 2, forgeScenes: 50, assets: 115, milestones: 3 };
    var lp = levelPoints(sig);
    A(lp.total > 0, 'real signals produce points');
    A(lp.parts.length === 6, 'and every contributing signal is itemised, not just summed');
    A(lp.parts[0].points >= lp.parts[1].points, 'itemised largest-first, so the dominant factor is obvious');
    A(lp.parts.every(function (p) { return p.weight === LEVEL_WEIGHTS[p.key]; }),
      'each item carries the weight used, so the curve can be argued with');
    var expect = 24 * 1 + 8 * 3 + 2 * 25 + 50 * 8 + 115 * 1.5 + 3 * 40;
    A(Math.abs(lp.total - expect) < 0.05, 'the total is exactly the weighted sum (' + expect + ')');
    A(levelPoints({}).total === 0 && levelPoints({}).parts.length === 0, 'no signals, no points, no items');
    A(levelPoints({ tenureDays: -5, announces: 'x' }).total === 0,
      'negative and non-numeric signals contribute nothing rather than NaN');

    A(levelFromPoints(0) === 1 && levelFromPoints(-10) === 1, 'everyone starts at level 1');
    A(levelFromPoints(1e9) > levelFromPoints(1000), 'and the curve keeps going');
    // monotonic: more points must never mean a lower level
    var prev = 0, mono = true;
    for (var pp = 0; pp < 5000; pp += 37) { var L = levelFromPoints(pp); if (L < prev) mono = false; prev = L; }
    A(mono, 'level is MONOTONIC in points — more work can never lower a level');
    // round-trip: the threshold for a level must actually produce that level
    var rt = true;
    for (var lv = 1; lv <= 20; lv++) { if (levelFromPoints(pointsForLevel(lv)) !== lv) rt = false; }
    A(rt, 'pointsForLevel and levelFromPoints round-trip exactly for levels 1-20');
    A(pointsForLevel(1) === 0, 'level 1 costs nothing');
    A(pointsForLevel(6) > pointsForLevel(5), 'and each level costs more than the last');
    var prog = levelProgress(lp.total);
    A(prog.level >= 1 && prog.pct >= 0 && prog.pct <= 100, 'progress is a percentage inside its own level');
    A(prog.nextAt > prog.points, 'and the next threshold is always ahead');
    A(levelProgress(0).level === 1 && levelProgress(0).pct === 0, 'a new arrival is level 1 at 0%');

    // ── ATTITUDE ──────────────────────────────────────────────────────────────────────────────
    var up = { x: 0, y: 1, z: 0 };
    var level0 = pitchRollDeg({ x: 0, y: 0, z: 1 }, up, up);
    A(Math.abs(level0.pitchDeg) < 1e-6, 'flying level against local up reads pitch 0');
    var climb = pitchRollDeg({ x: 0, y: 1, z: 0 }, up, up);
    A(Math.abs(climb.pitchDeg - 90) < 1e-6, 'straight up reads +90');
    var dive = pitchRollDeg({ x: 0, y: -1, z: 0 }, up, up);
    A(Math.abs(dive.pitchDeg + 90) < 1e-6, 'straight down reads -90');
    A(pitchRollDeg(null, up, up) === null, 'no attitude data returns null rather than a fake horizon');
    // heading
    var north = { x: 0, y: 0, z: 1 };
    A(Math.abs(headingDeg({ x: 0, y: 0, z: 1 }, up, north)) < 1e-6, 'facing north reads 000');
    var east = headingDeg({ x: 1, y: 0, z: 0 }, up, north);
    A(east > 0 && east < 360, 'facing east reads a bearing in range (' + east.toFixed(0) + ')');
    A(headingDeg({ x: 0, y: 1, z: 0 }, up, north) === null,
      'pointing straight UP has no heading, and says null instead of pretending to 000');
    A(headingDeg(null, up, north) === null, 'and no data is null');

    // ── TENURE ────────────────────────────────────────────────────────────────────────────────
    var now = Date.parse('2026-08-04T00:00:00Z');
    A(tenureDays('2026-07-11T06:14:18Z', now) === 23, 'tenure counts whole days since first seen');
    A(tenureDays('2026-08-04T00:00:00Z', now) === 0, 'first day is day 0, not day 1');
    A(tenureDays(null, now) === null && tenureDays('nonsense', now) === null,
      'a missing or unparseable date is null, not 0 — an unknown tenure is not a new arrival');

    console.log(bad ? '🔴 field-cockpit core FAIL' : '🟢 field-cockpit core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { levelPoints: levelPoints, levelFromPoints: levelFromPoints,
        pointsForLevel: pointsForLevel, levelProgress: levelProgress, LEVEL_WEIGHTS: LEVEL_WEIGHTS,
        pitchRollDeg: pitchRollDeg, headingDeg: headingDeg, reading: reading,
        altitudeLabel: altitudeLabel, tenureDays: tenureDays };
    }
    if (bad) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var T = null, tries = 0, panel = null, open = false, profile = null, sigCache = null;
  var milestones = { boarded: false, landed: false, piloted: false };

  function css() {
    return [
      '#df-ckpt{position:fixed;z-index:63;left:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 120px);',
      '  width:min(360px,calc(100vw - 32px));display:none;background:rgba(4,9,12,.95);',
      '  border:1px solid var(--hair);border-radius:13px;padding:13px;backdrop-filter:blur(9px);',
      '  box-shadow:0 22px 60px rgba(0,0,0,.7);font-size:10px;max-height:min(72vh,620px);overflow-y:auto}',
      '#df-ckpt.on{display:block}',
      'body.df-phone #df-ckpt{left:8px;right:8px;width:auto;max-height:56vh;',
      '  bottom:calc(env(safe-area-inset-bottom,0px) + 120px)}',
      '#df-ckpt h4{margin:0 0 9px;font-size:9px;letter-spacing:.2em;color:var(--dim);font-weight:400}',
      '#df-ckpt h4.sec{margin-top:14px;padding-top:10px;border-top:1px solid var(--hair)}',
      /* the six-pack: two rows of three, as a real panel is laid out */
      '#df-ckpt .six{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}',
      '#df-ckpt .inst{border:1px solid var(--hair);border-radius:9px;padding:8px 7px;text-align:center;',
      '  min-width:0}',
      '#df-ckpt .inst .lab{font-size:7px;letter-spacing:.16em;color:var(--dim);opacity:.85}',
      '#df-ckpt .inst .val{font-size:15px;color:var(--warm);margin-top:3px;letter-spacing:.02em;',
      '  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#df-ckpt .inst .sub{font-size:7px;color:var(--dim);margin-top:2px}',
      /* the artificial horizon — an actual moving horizon, drawn with two divs and a rotation */
      '#df-ckpt .adi{grid-column:1 / -1;height:96px;border:1px solid var(--hair);border-radius:9px;',
      '  overflow:hidden;position:relative;background:#04121a}',
      '#df-ckpt .adi .ball{position:absolute;inset:-60%;transform-origin:50% 50%;',
      '  background:linear-gradient(to bottom,#0a2b3a 0%,#0a2b3a 50%,#3a2a12 50%,#3a2a12 100%);',
      '  transition:transform .12s linear}',
      '#df-ckpt .adi .horiz{position:absolute;left:0;right:0;top:50%;height:1px;background:var(--ink);',
      '  opacity:.5}',
      '#df-ckpt .adi .wings{position:absolute;left:50%;top:50%;width:74px;height:2px;margin:-1px 0 0 -37px;',
      '  background:var(--warm);box-shadow:0 0 8px var(--glow)}',
      '#df-ckpt .adi .rd{position:absolute;right:7px;top:6px;font-size:7.5px;color:var(--dim);',
      '  text-align:right;line-height:1.5}',
      /* the profile */
      '#df-ckpt .pid{font-size:13px;color:var(--ink);letter-spacing:.06em;word-break:break-all}',
      '#df-ckpt .say{font-size:9.5px;color:var(--dim);font-style:italic;margin:3px 0 8px}',
      '#df-ckpt .lvl{display:flex;align-items:baseline;gap:9px;margin:2px 0 6px}',
      '#df-ckpt .lvl b{font-size:26px;color:var(--warm);line-height:1}',
      '#df-ckpt .bar{height:6px;border-radius:3px;background:rgba(94,230,216,.16);overflow:hidden;',
      '  margin:5px 0 9px}',
      '#df-ckpt .bar i{display:block;height:100%;background:var(--ink);border-radius:3px;',
      '  transition:width .4s cubic-bezier(.2,.9,.3,1)}',
      '#df-ckpt .fac{display:flex;gap:8px;align-items:center;padding:6px 4px;min-height:30px;font-size:9.5px}',
      '#df-ckpt .fac .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      '  color:var(--dim)}',
      '#df-ckpt .fac .p{color:var(--warm);flex:0 0 auto}',
      '#df-ckpt .miss{color:#ffb38a;font-size:9px;line-height:1.6;padding:5px 3px}',
      'body.df-phone #df-ckpt .fac{min-height:44px}',
      'body.df-phone #df-ckpt .inst{padding:11px 7px}'
    ].join('\n');
  }

  // ── READ THE REAL PROFILE ─────────────────────────────────────────────────────────────────────
  // The identikey with the most recent lastSeen is taken as "you" — this box has no session binding between
  // a browser and a key, and inventing one would be a fiction. Stated in the panel rather than implied.
  function loadProfile() {
    return fetch('/api/identikey').then(function (r) { return r.json(); }).then(function (j) {
      var keys = (j && j.keys) || [];
      keys.sort(function (a, b) { return Date.parse(b.lastSeen || 0) - Date.parse(a.lastSeen || 0); });
      profile = keys[0] || null;
      return profile;
    }).catch(function () { profile = null; return null; });
  }

  // Countable signals, each from a real endpoint. A source that fails contributes nothing rather than a guess.
  function loadSignals() {
    var out = { tenureDays: 0, announces: 0, dreamballs: 0, forgeScenes: 0, assets: 0, milestones: 0,
      sources: {} };
    var jobs = [
      fetch('/api/dreamball/list').then(function (r) { return r.json(); }).then(function (j) {
        out.dreamballs = ((j && j.dreamballs) || []).length; out.sources.dreamballs = 'ok';
      }).catch(function () { out.sources.dreamballs = 'unreachable'; }),
      fetch('/api/forge/scenes').then(function (r) { return r.json(); }).then(function (j) {
        out.forgeScenes = ((j && (j.scenes || j.items)) || []).length; out.sources.forgeScenes = 'ok';
      }).catch(function () { out.sources.forgeScenes = 'unreachable'; }),
      fetch('/api/public/env-library').then(function (r) { return r.json(); }).then(function (j) {
        out.assets = (j && j.uploads) || 0; out.sources.assets = 'ok';
      }).catch(function () { out.sources.assets = 'unreachable'; })
    ];
    return Promise.all(jobs).then(function () {
      if (profile) {
        out.announces = profile.seen || 0;
        out.tenureDays = tenureDays(profile.firstSeen, Date.now()) || 0;
        out.sources.identity = 'ok';
      } else { out.sources.identity = 'no identikey'; }
      out.milestones = (milestones.boarded ? 1 : 0) + (milestones.landed ? 1 : 0)
        + (milestones.piloted ? 1 : 0);
      sigCache = out;
      return out;
    });
  }

  // ── LIVE TELEMETRY, from whichever craft is engaged ───────────────────────────────────────────
  function telemetry() {
    var t = { craft: null, speed: null, altitude: null, vspeed: null, gravity: null,
      pitch: null, roll: null, heading: null, frame: 'space', body: null, note: null };
    var J = root.__fieldJelbean, X = root.__fieldXela;

    // aboard XELA: a walking frame, so it reports the deck rather than pretending to fly
    if (X && X.isAboard && X.isAboard()) {
      var ab = X.aboardState();
      t.craft = 'XELA · aboard';
      t.frame = 'deck';
      t.altitude = ab ? ab.eyeHeightMetres : null;
      t.heading = ab ? ((ab.yawDeg + 360) % 360) : null;
      t.pitch = ab ? ab.pitchDeg : null;
      t.roll = 0;
      t.note = 'standing on her ' + (ab ? ab.deck : 'deck') + ' — walking frame, not flight';
      milestones.boarded = true;
      return t;
    }
    if (!J || !J.model || !J.model()) { t.note = 'no craft engaged'; return t; }

    var m = J.model();
    var st = J.shipState ? J.shipState() : null;
    t.craft = 'JELBEAN';
    t.speed = st ? st.speedMetresPerSec : null;
    if (J.isPiloting && J.isPiloting()) milestones.piloted = true;

    // the nearest body gives altitude, gravity and a local vertical
    var tg = (J.targets && J.targets()) || [];
    var near = tg[0] || null;
    if (near) {
      t.body = near.name;
      t.gravity = near.gravityMps2;
      t.altitude = near.altitudeKm != null ? near.altitudeKm * 1000 : null;
    }
    if (J.isLanded && J.isLanded()) {
      var lo = J.landedOn();
      milestones.landed = true;
      t.frame = 'landed';
      t.altitude = 0;
      t.gravity = lo ? lo.gravityMps2 : t.gravity;
      t.note = 'on the ground at ' + (lo ? lo.latDeg.toFixed(2) + '°, ' + lo.lonDeg.toFixed(2) + '°' : '?');
    }

    // ATTITUDE against the local vertical, which is what an ADI shows. In space there is no local vertical,
    // so the ecliptic normal stands in and the panel says which frame it used.
    var fwd = new T.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
    var cUp = new T.Vector3(0, 1, 0).applyQuaternion(m.quaternion);
    // THE LOCAL VERTICAL MUST COME FROM A BODY IN THE SHIP'S OWN FRAME. The ladder scales frames against each
    // other by up to 1e6, so a body one rung away gives a direction that is not a vertical at all. I made the
    // same mistake here that field-jelbean's targets() made — it showed up as frame reading "orbit" on the
    // system rung where targets() had already correctly returned zero bodies.
    var localUp = null;
    var scene = root.__dfScene;
    var frameRoot = function (o) { var n = o; while (n && n.parent && n.parent !== scene) n = n.parent; return n; };
    var myFrame = frameRoot(m);
    var lb = (root.__fieldMoons && root.__fieldMoons.landables) ? root.__fieldMoons.landables() : [];
    for (var i = 0; i < lb.length; i++) {
      if (!lb[i].isParent || !lb[i].node || !lb[i].node.parent) continue;
      if (frameRoot(lb[i].node) !== myFrame) continue;            // another rung: not a vertical
      localUp = m.position.clone().sub(lb[i].node.getWorldPosition(new T.Vector3()));
      if (localUp.lengthSq() > 1e-20) {
        localUp.normalize();
        t.frame = (t.frame === 'landed') ? 'landed' : 'orbit';
      } else localUp = null;
      break;
    }
    if (!localUp) {
      // no body in this frame — attitude is measured against the ecliptic normal, and the panel SAYS so
      localUp = new T.Vector3(0, 1, 0);
      t.frame = 'ecliptic';
      if (!t.note) t.note = 'no body in this frame — attitude is against the ecliptic, not a local vertical';
    }

    var pr = pitchRollDeg({ x: fwd.x, y: fwd.y, z: fwd.z }, { x: cUp.x, y: cUp.y, z: cUp.z },
      { x: localUp.x, y: localUp.y, z: localUp.z });
    if (pr) { t.pitch = pr.pitchDeg; t.roll = pr.rollDeg; }
    t.heading = headingDeg({ x: fwd.x, y: fwd.y, z: fwd.z },
      { x: localUp.x, y: localUp.y, z: localUp.z }, { x: 0, y: 1, z: 0 });

    // VERTICAL SPEED — the component of velocity along the local vertical, positive climbing
    if (J.velocityMps) {
      var v = J.velocityMps();
      if (v) t.vspeed = -(v.x * localUp.x + v.y * localUp.y + v.z * localUp.z) * -1;
    }
    return t;
  }

  function render() {
    if (!panel) return;
    var t = telemetry();
    var sig = sigCache;
    var lp = sig ? levelPoints(sig) : null;
    var prog = lp ? levelProgress(lp.total) : null;
    var NAMES = { tenureDays: 'days known to this box', announces: 'identikey announces',
      dreamballs: 'dreamballs held', forgeScenes: 'forge scenes authored',
      assets: 'assets contributed', milestones: 'dreamfield milestones' };

    panel.innerHTML =
      '<h4>✈ FLIGHT INSTRUMENTS' + (t.craft ? ' · ' + t.craft : '') + '</h4>'
      + '<div class="six">'
      // the artificial horizon spans the row, as it does on a real panel
      + '<div class="adi"><div class="ball" style="transform:rotate(' + (-(t.roll || 0)) + 'deg) '
      + 'translateY(' + ((t.pitch || 0) * 0.7) + 'px)"></div>'
      + '<div class="horiz"></div><div class="wings"></div>'
      + '<div class="rd">PITCH ' + reading(t.pitch, 1, '°') + '<br>ROLL ' + reading(t.roll, 1, '°')
      + '<br><span style="opacity:.7">' + t.frame + ' frame</span></div></div>'
      + inst('AIRSPEED', reading(t.speed, 1), 'm/s · vacuum, no drag')
      + inst('ALTITUDE', altitudeLabel(t.altitude), t.body ? 'above ' + t.body : 'no body near')
      + inst('HEADING', t.heading == null ? '—' : pad3(Math.round(t.heading)), 'about local vertical')
      + inst('V/SPEED', reading(t.vspeed, 1), 'm/s climb +')
      + inst('GRAVITY', reading(t.gravity, 2), t.body ? 'm/s² · GM/R²' : 'm/s²')
      + inst('FRAME', t.frame.toUpperCase(), t.note ? '' : 'reference')
      + '</div>'
      + (t.note ? '<div class="say">' + esc(t.note) + '</div>' : '')

      // ── PERSONAL PROFILE ─────────────────────────────────────────────────────────────────────
      + '<h4 class="sec">👤 PERSONAL PROFILE</h4>'
      + (profile
          ? '<div class="pid">' + esc(profile.short || '?') + '</div>'
            + '<div class="say">“' + esc(profile.statement || 'no statement') + '”</div>'
          : '<div class="miss">No IdentiKey found. The profile IS the identikey on this box — there is no '
            + 'separate account system — so without one there is no player to show.</div>')
      + (prog
          ? '<div class="lvl"><b>LVL ' + prog.level + '</b><span style="color:var(--dim)">'
            + prog.points + ' pts · ' + prog.pct + '% to ' + (prog.level + 1)
            + ' at ' + prog.nextAt + '</span></div>'
            + '<div class="bar"><i style="width:' + prog.pct + '%"></i></div>'
            + '<div style="font-size:8.5px;color:var(--dim);opacity:.9;line-height:1.6;margin-bottom:4px">'
            + 'DERIVED — there is no level field anywhere on this box. Every input is shown so the number '
            + 'can be argued with rather than believed.</div>'
            + lp.parts.map(function (p) {
                return '<div class="fac"><span class="n">' + esc(NAMES[p.key] || p.key) + ' × '
                  + p.count + '</span><span class="p">' + p.points + '</span></div>';
              }).join('')
            + (lp.parts.length ? '' : '<div class="miss">No countable signals yet.</div>')
          : '<div class="miss">reading signals…</div>')
      + (sig && sig.sources
          ? '<div style="font-size:8px;color:var(--dim);opacity:.75;margin-top:7px;line-height:1.6">'
            + 'sources: ' + Object.keys(sig.sources).map(function (k) {
                return k + '=' + sig.sources[k]; }).join(' · ')
            + '<br>The most recently seen IdentiKey is taken as you — this box has no session binding '
            + 'between a browser and a key, and inventing one would be a fiction.</div>'
          : '');
  }

  function inst(lab, val, sub) {
    return '<div class="inst"><div class="lab">' + lab + '</div><div class="val">' + val + '</div>'
      + '<div class="sub">' + (sub || '') + '</div></div>';
  }
  function pad3(n) { return ('00' + n).slice(-3) + '°'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) {
    return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }

  function boot() {
    T = root.THREE;
    if (!T || !root.__dfScene) { if (tries++ < 300) setTimeout(boot, 120); return; }
    var st = document.createElement('style'); st.textContent = css(); document.head.appendChild(st);
    panel = document.createElement('div'); panel.id = 'df-ckpt'; document.body.appendChild(panel);

    loadProfile().then(loadSignals).then(render);

    // the instruments refresh on a slow timer, NOT per frame — a needle does not need 60 Hz, and this page
    // already carries 150k triangles of ship interior
    setInterval(function () { if (open) render(); }, 400);

    root.__fieldCockpit = {
      open: function (want) {
        open = (want == null) ? !open : !!want;
        panel.classList.toggle('on', open);
        // one bottom overlay at a time on a phone — the lesson from the HDRI panel
        if (open && root.__fieldMobile && root.__fieldMobile.isPhone()) {
          try { root.__fieldMobile.toggleSheet(false); } catch (e) {}
          try { if (root.__fieldHdri) root.__fieldHdri.open(false); } catch (e) {}
          try { if (root.__fieldComms) root.__fieldComms.open(false); } catch (e) {}
        }
        var b = document.getElementById('btn-cockpit');
        if (b) b.classList.toggle('on', open);
        if (open) { loadSignals().then(render); }
        return open;
      },
      isOpen: function () { return open; },
      profile: function () { return profile ? JSON.parse(JSON.stringify(profile)) : null; },
      signals: function () { return sigCache ? JSON.parse(JSON.stringify(sigCache)) : null; },
      level: function () {
        if (!sigCache) return null;
        var lp = levelPoints(sigCache);
        return Object.assign(levelProgress(lp.total), { factors: lp.parts });
      },
      telemetry: telemetry,
      milestones: function () { return JSON.parse(JSON.stringify(milestones)); },
      refresh: function () { return loadProfile().then(loadSignals).then(render); }
    };
    console.log('[field-cockpit] ready — instruments read live telemetry; level is derived and itemised');
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);
