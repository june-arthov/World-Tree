/* browser.mjs — the ONE headless-browser resolver for the dev tools (eyecheck/facecheck/glbperf).
 * Debian's chromium 150 (apt upgrade 2026-07-06) SIGTRAPs on ANY headless run — Chrome-for-Testing
 * is the working browser (same version, different build). Install/refresh it with:
 *   npx @puppeteer/browsers install chrome@stable --path /root/.cache/chrome-testing
 * resolveChrome() picks the NEWEST installed CfT (no version pin to go stale) and warns loudly
 * before falling back to the system chromium, so a future breakage is named, not mysterious.
 * Also exports the launch args that survive chromium 150 (--use-angle=swiftshader replaced the
 * removed --use-gl=swiftshader; headless must be `true`, not 'new').
 */
import { existsSync, readdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

/* ─── Leak guard (added 2026-07-28 after a 21-hour outage) ───────────────────
 * Three orphaned Chrome instances (33 processes, 4.48 GB, PPID=1) had the forge
 * page open for 21 hours rendering WebGL through swiftshader on the CPU. Load
 * average on this 2-core box was 47 and 52% of CPU was being stolen.
 * Cause: 22 of the 28 tools here call browser.close() on the happy path only -
 * no try/finally - so any throw (protocolTimeout, failed assertion, page error)
 * leaves the browser running after node exits.
 *
 * Rather than edit 22 heterogeneous scripts (and still lose the next one that
 * gets written), we patch puppeteer.launch here. ESM modules are singletons per
 * resolved specifier, so the `puppeteer-core` object below is the SAME object
 * every tool imports - and browser.mjs is evaluated before their bodies run.
 * Every launch is therefore tracked and force-killed on any exit path.
 *
 * A SIGKILLed node cannot run these handlers; /root/reap-chrome.sh covers that.
 * ─────────────────────────────────────────────────────────────────────────── */
const __open = new Set();
const __launch = puppeteer.launch.bind(puppeteer);

function __reapBrowsers() {
  for (const b of __open) {
    try { const p = b.process && b.process(); if (p) p.kill('SIGKILL'); } catch (e) { /* already gone */ }
  }
  __open.clear();
}

if (!puppeteer.__leakGuard) {
  puppeteer.__leakGuard = true;
  puppeteer.launch = async function (...args) {
    // a caller that did not name a timeout inherits the raised one — the old 30s default is
    // what turned a slow cold start into "the browser is broken"
    if (args[0] && typeof args[0] === 'object' && args[0].timeout == null) args[0].timeout = LAUNCH_TIMEOUT;
    const b = await __launch(...args);
    __open.add(b);
    try { b.on('disconnected', () => __open.delete(b)); } catch (e) { /* older api */ }
    return b;
  };
  // 'exit' must stay synchronous - kill() is, close() is not.
  process.on('exit', __reapBrowsers);
  process.on('uncaughtException', (e) => { console.error(e); __reapBrowsers(); process.exit(1); });
  process.on('unhandledRejection', (e) => { console.error(e); __reapBrowsers(); process.exit(1); });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => { __reapBrowsers(); process.exit(130); });
  }
}

const CFT_ROOT = '/root/.cache/chrome-testing/chrome';

export function resolveChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  try {
    const versions = readdirSync(CFT_ROOT).filter(d => d.startsWith('linux-')).sort(
      (a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      const bin = `${CFT_ROOT}/${v}/chrome-linux64/chrome`;
      if (existsSync(bin)) return bin;
    }
  } catch (e) { /* fall through */ }
  console.error('⚠ browser.mjs: no Chrome-for-Testing under ' + CFT_ROOT +
    ' — falling back to /usr/bin/chromium, which is KNOWN to crash headless (SIGTRAP).' +
    ' Fix: npx @puppeteer/browsers install chrome@stable --path /root/.cache/chrome-testing');
  return '/usr/bin/chromium';
}

/* DBUS IS WHY LAUNCHES SUDDENLY STARTED TIMING OUT (2026-08-20). With no session bus on this
 * box, chromium retries the connection with backoff and floods stderr:
 *   "Failed to connect to the bus: Could not parse server address"
 * The retries are NOT fatal — run directly, chrome still dumps the DOM — but they push first
 * paint past puppeteer's 30s launch window, so every check died with "Timed out waiting for the
 * WS endpoint URL" and looked like a broken browser rather than a slow one. That took out ALL
 * headless verification on this box, including Percy's daily patrol, which is the tool we rely
 * on to notice things breaking.
 *
 * Pointing the bus address at /dev/null makes the lookup fail INSTANTLY instead of retrying, and
 * the launch timeout is raised so a slow cold start is never mistaken for a dead one. Same class
 * as proofcraft Truth 4: a lived-in environment outgrows a default budget, and the symptom
 * accuses the wrong thing. */
if (!process.env.DBUS_SESSION_BUS_ADDRESS) process.env.DBUS_SESSION_BUS_ADDRESS = '/dev/null';

export const LAUNCH_TIMEOUT = 120000;

export const HEADLESS_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl',
  // no session bus here: skip the subsystems that go looking for one
  '--disable-features=MediaSessionService', '--disable-notifications'];
