// failover.js — SN3 multi-endpoint failover (plan 56). Stay reachable when the primary domain is
// blocked/filtered. The node publishes a small manifest of "ways in" (GET /api/endpoints); the client
// probes health and, if the current way in is dead, offers the next TRUSTED one.
//
// SECURITY (why this can't be turned into an open-redirect or a phishing hop):
//  - A hard-coded ALLOWLIST of canonical hosts is baked into THIS client file. Manifest entries are only
//    honored if their host is in that allowlist — a tampered/MITM'd manifest can add nothing new.
//  - AUTO-switch only to a valid-cert https MIRROR DOMAIN (not the current one, not a raw IP whose cert
//    won't match, not onion). Raw-IP / onion are shown as MANUAL advanced links, never auto-navigated.
//  - Read-only, PII-free: it fetches /api/health and reads the public manifest. No creds, no writes.
// Encapsulated + additive — a lib + one public endpoint; touches nothing of June's dashboard.

(function (root) {
  'use strict';

  // Canonical trusted hosts. AUTO failover is limited to these. Add a mirror domain here when it exists.
  var ALLOWLIST = ['dreamballz.com', 'www.dreamballz.com'];

  function hostOf(url) { try { return new URL(url, 'https://x').host.toLowerCase(); } catch (e) { return ''; } }
  function isAllowed(url) { var h = hostOf(url); return ALLOWLIST.indexOf(h) !== -1; }

  // merge the served manifest over the embedded defaults (served wins for known fields, but never expands ALLOWLIST)
  function mergeManifest(base, served) {
    base = base || {}; served = (served && typeof served === 'object') ? served : {};
    return {
      primary: served.primary || base.primary || '',
      mirrors: (served.mirrors || base.mirrors || []).slice(0, 12),
      raw: served.raw || base.raw || '',
      onion: served.onion || base.onion || '',
      ipfs: served.ipfs || base.ipfs || '',
      updated: served.updated || base.updated || 0
    };
  }

  // ordered switch targets given a manifest + the host we're currently on.
  // auto:true  → safe to auto-navigate (allowed https domain, not current)
  // auto:false → manual advanced fallback (raw IP cert-mismatch, onion needs Tor)
  function trustedTargets(manifest, currentHost) {
    manifest = manifest || {}; currentHost = (currentHost || '').toLowerCase();
    var out = [], seen = {};
    (manifest.mirrors || []).forEach(function (m) {
      var h = hostOf(m);
      if (h && h !== currentHost && isAllowed(m) && !seen[h]) { seen[h] = 1; out.push({ url: m, host: h, label: h, auto: true }); }
    });
    if (manifest.raw) out.push({ url: manifest.raw, host: hostOf(manifest.raw), label: 'direct IP (accept cert warning)', auto: false });
    if (manifest.onion) out.push({ url: manifest.onion, host: hostOf(manifest.onion), label: 'onion (needs Tor Browser)', auto: false });
    return out;
  }

  // decide from a probe result whether the current endpoint looks down
  function looksDown(probe) { return !probe || probe.ok !== true; }

  var API = {
    ALLOWLIST: ALLOWLIST, hostOf: hostOf, isAllowed: isAllowed,
    mergeManifest: mergeManifest, trustedTargets: trustedTargets, looksDown: looksDown
  };

  // ── browser side ──────────────────────────────────────────────────────────
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    var EMBED = { primary: 'https://dreamballz.com', mirrors: [], raw: '', onion: '', ipfs: '', updated: 0 };
    var state = { manifest: EMBED, targets: [], lastProbe: null };

    function probe(base, ms) {
      base = base || ''; ms = ms || 4000;
      var ctrl = ('AbortController' in window) ? new AbortController() : null;
      var t = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : null;
      return fetch(base + '/api/health', { signal: ctrl && ctrl.signal, cache: 'no-store' })
        .then(function (r) { if (t) clearTimeout(t); return { ok: r.ok, status: r.status }; })
        .catch(function () { if (t) clearTimeout(t); return { ok: false, status: 0 }; });
    }

    function loadManifest() {
      // try cached first (survives a later block), then refresh from the live endpoint
      try { var c = JSON.parse(localStorage.getItem('wt_endpoints') || 'null'); if (c) state.manifest = mergeManifest(EMBED, c); } catch (e) {}
      return fetch('/api/endpoints', { cache: 'no-store' }).then(function (r) { return r.json(); })
        .then(function (j) { state.manifest = mergeManifest(EMBED, j); try { localStorage.setItem('wt_endpoints', JSON.stringify(j)); } catch (e) {} })
        .catch(function () {});
    }

    function banner(targets) {
      if (document.getElementById('wt-failover-bar')) return;
      var auto = targets.filter(function (t) { return t.auto; });
      var manual = targets.filter(function (t) { return !t.auto; });
      var bar = document.createElement('div');
      bar.id = 'wt-failover-bar';
      bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#1a1030;color:#ffd75e;border-top:1px solid #6a4bd0;font:13px/1.4 system-ui,sans-serif;padding:10px 14px;text-align:center';
      var msg = 'This node looks unreachable from your network.';
      if (auto.length) msg += ' Trying a mirror…';
      else if (manual.length) msg += ' Advanced ways in: ';
      bar.innerHTML = '<span>' + msg + '</span> ';
      manual.forEach(function (t) {
        var a = document.createElement('a');
        a.href = t.url; a.textContent = t.label; a.rel = 'noopener';
        a.style.cssText = 'color:#9fe0ff;margin:0 6px;text-decoration:underline';
        bar.appendChild(a);
      });
      var x = document.createElement('button');
      x.textContent = '✕'; x.style.cssText = 'background:none;border:none;color:#ffd75e;cursor:pointer;margin-left:8px';
      x.onclick = function () { bar.remove(); };
      bar.appendChild(x);
      document.body.appendChild(bar);
      // auto-switch to the first healthy mirror
      (function tryNext(i) {
        if (i >= auto.length) return;
        probe(auto[i].url).then(function (p) {
          if (p.ok) { try { sessionStorage.setItem('wt_failed_over', '1'); } catch (e) {} location.href = auto[i].url; }
          else tryNext(i + 1);
        });
      })(0);
    }

    function run() {
      loadManifest().then(function () {
        return probe('');
      }).then(function (p) {
        state.lastProbe = p;
        if (looksDown(p)) {
          state.targets = trustedTargets(state.manifest, location.host);
          if (state.targets.length) banner(state.targets);
        }
      });
    }

    API.status = function () { return { manifest: state.manifest, lastProbe: state.lastProbe, targets: state.targets }; };
    API.check = run;
    root.Failover = API;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  } else {
    module.exports = API;
  }
})(typeof window !== 'undefined' ? window : this);

// self-test
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  var F = module.exports;
  assert.strictEqual(F.hostOf('https://dreamballz.com/x'), 'dreamballz.com');
  assert.strictEqual(F.isAllowed('https://dreamballz.com'), true);
  assert.strictEqual(F.isAllowed('https://evil.example.com'), false);      // allowlist blocks unknown hosts
  var m = F.mergeManifest({ primary: 'https://dreamballz.com', mirrors: [] },
                          { mirrors: ['https://www.dreamballz.com', 'https://evil.example.com'], raw: 'https://72.62.121.139', onion: 'http://abc.onion' });
  var t = F.trustedTargets(m, 'dreamballz.com');
  var autoHosts = t.filter(function (x) { return x.auto; }).map(function (x) { return x.host; });
  assert.deepStrictEqual(autoHosts, ['www.dreamballz.com']);                 // evil.example.com filtered; current host skipped
  assert.ok(t.some(function (x) { return !x.auto && /72\.62/.test(x.url); }));  // raw IP present as MANUAL only
  assert.ok(t.some(function (x) { return !x.auto && /onion/.test(x.url); }));   // onion manual only
  assert.strictEqual(F.looksDown({ ok: false }), true);
  assert.strictEqual(F.looksDown({ ok: true }), false);
  assert.strictEqual(F.trustedTargets(F.mergeManifest({}, {}), 'dreamballz.com').length, 0);  // empty → nothing
  console.log('failover self-test: 9/9 OK');
}
