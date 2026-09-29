/* ══════════════════════════════════════════════════════════════
   field-orbits.js — 🛰 THE RIGGING: the live GNSS constellation + the
   stations (ISS et al) above the real Earth, at true altitude.
   Spec: rnd/SPLAT-EARTH-RESEARCH.md — LANE B pillar 1, BUILDABLE-NOW #1
   ("every navigation satellite a slow-drifting splat above /dreamfield1/ —
   the GPS that anchors our addresses, made visible").

   REBUILT 2026-07-29 (the original was lost uncommitted — bd bug filed).
   Maths lives in field-orbits-core.js and is verified by
   tools/check-orbits.node.js → ALL-CHECKS-OK, pinned to physical
   invariants (GPS 20,180 km / 11h58m / 55°, ISS 420 km / 92.9 min /
   51.6°, prograde node must regress).

   RATE-LIMIT LAW (rnd/SPLAT-EARTH-RESEARCH.md:27): CelesTrak enforcement
   tightened twice in 2026 — clients NEVER poll it. We read our own VPS
   cache (server/services/orbits.js, GET /api/dreamfield/orbits) once per
   session and refresh at most every 30 min.

   NOT SGP4 — Keplerian + J2 secular. See the header of the core file for
   exactly what that costs. The HUD says so too; no one should read metre
   precision into these dots.

   Exposes window.__fieldOrbits for the HUD layer panel. Adds no panel of
   its own, so it claims no LAYOUT CHARTER slot.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  var PLANET_R_KM = 6371.0;        // the page's Earth-radius convention (matches field-shells.js)
  var REFRESH_MS = 30 * 60 * 1000; // ≥ the server cache TTL; never hammer our own box either
  var STEP_MS = 200;               // 5 Hz position update — satellites are slow; the loop is sacred
  var MAX_SATS = 220;              // hard cap so a bad cache can never spawn an unbounded cloud

  var built = false, tries = 0;
  var group = null, T = null, sc = null, earthObj = null, RU = null;
  var sets = {                     // one Points cloud per group, styled differently
    gnss: { sats: [], pts: null, color: 0x66ccff, size: 0.055, label: 'GNSS' },
    stations: { sats: [], pts: null, color: 0xffdd55, size: 0.085, label: 'STATIONS' }
  };
  var core = null, lastFetch = 0, lastStep = 0, warpGet = null, visible = true;
  var status = { gnss: 'idle', stations: 'idle', fetched: null, stale: false, error: null };

  function kmToUnits(km) { return km * (RU / PLANET_R_KM); }

  // ── data: our own cache only ────────────────────────────────────────────────────────────────
  function load(groupName) {
    status[groupName] = 'loading';
    return fetch('/api/dreamfield/orbits?group=' + encodeURIComponent(groupName))
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('http ' + r.status)); })
      .then(function (j) {
        if (!j || !j.ok || !j.tle) throw new Error((j && j.error) || 'no tle');
        var parsed = core.parseTLESet(j.tle, MAX_SATS);
        sets[groupName].sats = parsed;
        status[groupName] = parsed.length + ' sats';
        status.fetched = j.fetched; status.stale = !!j.stale;
        buildCloud(groupName);
        console.log('[field-orbits] ' + groupName + ': ' + parsed.length + ' objects from cache (fetched ' + j.fetched + (j.stale ? ', STALE' : '') + ')');
      })
      .catch(function (e) {
        status[groupName] = 'failed';
        status.error = e.message;
        // A dead sky is honest — we do not invent orbits. Say it once, in the console and the API.
        console.warn('[field-orbits] ' + groupName + ' unavailable: ' + e.message + ' — no satellites drawn for it');
      });
  }

  function buildCloud(groupName) {
    var s = sets[groupName];
    if (!s.sats.length || !group) return;
    if (s.pts) { group.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); s.pts = null; }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(s.sats.length * 3), 3));
    var mat = new T.PointsMaterial({
      color: s.color, size: s.size, sizeAttenuation: true,
      transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending, fog: false
    });
    s.pts = new T.Points(geo, mat);
    s.pts.name = 'field-orbits-' + groupName;
    s.pts.frustumCulled = false;                  // the cloud spans the whole sky; culling it flickers
    s.pts.renderOrder = -2;
    group.add(s.pts);
  }

  // ── per-tick: propagate + write positions ───────────────────────────────────────────────────
  function step(now) {
    if (!built || !visible) return;
    // honour the page's timewarp clock when the orrery is driving time (field-orrery exposes it)
    var when = now;
    try { if (warpGet) { var w = warpGet(); if (w instanceof Date) when = w; } } catch (e) {}
    Object.keys(sets).forEach(function (k) {
      var s = sets[k];
      if (!s.pts || !s.sats.length) return;
      var arr = s.pts.geometry.attributes.position.array;
      for (var i = 0; i < s.sats.length; i++) {
        var p = core.propagate(s.sats[i], when);
        arr[i * 3] = kmToUnits(p.x);
        arr[i * 3 + 1] = kmToUnits(p.z);          // page is Y-up; ECI z (spin axis) → world Y
        arr[i * 3 + 2] = -kmToUnits(p.y);
      }
      s.pts.geometry.attributes.position.needsUpdate = true;
      s.pts.geometry.computeBoundingSphere();
    });
  }

  function loop() {
    var t = Date.now();
    if (t - lastStep >= STEP_MS) { lastStep = t; step(new Date(t)); }
    if (t - lastFetch >= REFRESH_MS) { lastFetch = t; load('gnss'); load('stations'); }
    requestAnimationFrame(loop);
  }

  function boot() {
    if (built) return;
    T = window.THREE;
    core = window.FieldOrbitsCore;
    try { sc = (window.__earthRoot || scene); earthObj = earth; RU = R; } catch (e) {}     // page-scope vars (field-shells pattern) — Plan 23 P3: target earthRoot
    if (!T || !core || !sc || !RU) { if (tries++ < 240) setTimeout(boot, 250); return; }

    group = new T.Group();
    group.name = 'field-orbits';
    try { if (earthObj) group.position.copy(earthObj.position); } catch (e) {}
    sc.add(group);
    built = true;

    try { warpGet = (window.__fieldOrrery && window.__fieldOrrery.now) ? window.__fieldOrrery.now : null; } catch (e) {}

    lastFetch = Date.now();
    load('gnss'); load('stations');
    requestAnimationFrame(loop);

    // ── public API (HUD layer panel drives this; no panel of our own) ──
    window.__fieldOrbits = {
      group: group,
      setVisible: function (v) { visible = !!v; group.visible = !!v; },
      // An explicit toggle is a USER choice: flag it realismKeep so the photographic sweep in
      // field-realism.js stops re-hiding it (measured: it silently undid this after ~7s).
      setGroupVisible: function (k, v) {
        if (!sets[k] || !sets[k].pts) return;
        sets[k].pts.visible = !!v;
        sets[k].pts.userData.realismKeep = !!v;
      },
      // Read-back so a HUD can show what IS, not what it last asked for (the cockpit's lamps use this).
      groupVisible: function (k) { return !!(sets[k] && sets[k].pts && sets[k].pts.visible); },
      isVisible: function () { return !!(group && group.visible); },
      setSize: function (k, px) { if (sets[k] && sets[k].pts) sets[k].pts.material.size = Math.max(0.005, +px || 0.05); },
      refresh: function () { lastFetch = Date.now(); return Promise.all([load('gnss'), load('stations')]); },
      count: function () { return { gnss: sets.gnss.sats.length, stations: sets.stations.sats.length }; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      // one honest line for any HUD that wants to state what it is showing
      caption: function () {
        var c = this.count();
        return c.gnss + ' GNSS + ' + c.stations + ' stations · Keplerian+J2 (not SGP4) · cache '
          + (status.fetched ? status.fetched.replace('T', ' ').slice(0, 16) + 'Z' : '—') + (status.stale ? ' STALE' : '');
      },
      // find one object by name substring — for "where is the ISS" style questions
      find: function (needle) {
        var n = String(needle || '').toUpperCase(), hit = null;
        Object.keys(sets).forEach(function (k) {
          sets[k].sats.forEach(function (s, i) {
            if (!hit && s.name.toUpperCase().indexOf(n) >= 0) {
              var p = core.propagate(s, new Date());
              hit = { name: s.name, norad: s.norad, group: k, index: i, altKm: Math.round(p.altKm), eciKm: p };
            }
          });
        });
        return hit;
      },
      core: core
    };
    console.log('[field-orbits] rigging up — reading our own CelesTrak cache (never the upstream API); Keplerian+J2, verified by tools/check-orbits.node.js');
  }

  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
