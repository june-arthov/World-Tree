// self-call.js — circuit-broken self-HTTP helper.
//
// Under event-loop load, a self-HTTP call (to 127.0.0.1:3000) that would normally take
// milliseconds gets queued behind the backlog and can take seconds — and MANY such calls
// pile up and amplify the load (self-HTTP amplification). This wraps those calls with:
//   - a short timeout (fail fast, never hang)
//   - a circuit breaker: after `threshold` consecutive slow/failed calls, the call
//     short-circuits to `null` for `cooldown` ms — so the pile collapses instead of growing.
// On success the breaker resets. resolve(null) on any failure/circuit-open — callers already
// treat null as "no data", so nothing downstream changes.
'use strict';
const http = require('http');

function breaker(opts) {
  const timeout = (opts && opts.timeout) || 3000;
  const cooldown = (opts && opts.cooldown) || 30000;
  const threshold = (opts && opts.threshold) || 3;
  const port = (opts && opts.port) || 3000;
  const state = { fails: 0, openUntil: 0 };

  return function selfCall(path) {
    return new Promise((resolve) => {
      const now = Date.now();
      if (state.openUntil > now) return resolve(null);            // circuit open — fail fast, no I/O

      const req = http.request({ host: '127.0.0.1', port: port, path: path, timeout: timeout }, (res) => {
        let b = '';
        res.on('data', (c) => (b += c));
        res.on('end', () => {
          state.fails = 0;                                        // success resets the breaker
          try { resolve(JSON.parse(b)); } catch (e) { resolve(null); }
        });
      });
      req.on('timeout', () => { req.destroy(); trip(); resolve(null); });
      req.on('error', () => { trip(); resolve(null); });
      function trip() {
        state.fails++;
        if (state.fails >= threshold) { state.openUntil = Date.now() + cooldown; state.fails = 0; }
      }
      req.end();
    });
  };
}

module.exports = { breaker };
