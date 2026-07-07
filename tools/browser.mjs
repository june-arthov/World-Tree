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
