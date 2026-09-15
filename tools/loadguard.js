'use strict';
// loadguard.js — the ONE throttle for the headless-capture cron agents (percy-sweep,
// honeypot-sweep, percy-seek-honeypot, percy-field-patrol). On this 2-core box a SwiftShader
// capture pegs a full CPU; when two agents (or one + hermes) stack, loadavg climbs past 3 and
// starves the production Node server — cornerstones.sh comm-tests go 🔴 because WS round-trips
// miss their 300ms window. That red is scheduling contention, not a code regression.
//
//   const { boxTooBusy, loadSummary } = require('./loadguard');
//   if (boxTooBusy()) { console.log(`[x] load-guard: box busy (${loadSummary()}) — skipping beat`); process.exit(0); }
//
// Default limit = os.cpus().length (2 here): a capture runs only when the 1-min load average is
// already below full CPU capacity. Override with CAPTURE_MAX_LOAD (e.g. =1 to be stricter).
// Pair with `nice -n 10` on the chromium spawn so a running capture is preemptible by the server.
const os = require('os');

const CORES = Math.max(1, os.cpus().length);
const MAX_LOAD = +(process.env.CAPTURE_MAX_LOAD || CORES);

function boxTooBusy() { return os.loadavg()[0] > MAX_LOAD; }
function loadSummary() { return `load1=${os.loadavg()[0].toFixed(2)} limit=${MAX_LOAD} cores=${CORES}`; }

module.exports = { boxTooBusy, loadSummary, CORES, MAX_LOAD };

// self-test: node tools/loadguard.js   (exit 1 = busy, 0 = idle)
if (require.main === module) {
  console.log('[load-guard] ' + loadSummary() + (boxTooBusy() ? ' — BUSY (skip a capture)' : ' — idle (capture may run)'));
  process.exit(boxTooBusy() ? 1 : 0);
}
