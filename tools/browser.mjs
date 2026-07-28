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

export const HEADLESS_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
