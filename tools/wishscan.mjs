/**
 * wishscan.mjs — the wish friction map (plan 46 P3): every wish-button across all projects, micro -> macro.
 * Two views: (1) CALL-SITES — which scapes raise wishes, and whether they carry context (Wish.raise = adopted)
 * or post raw; (2) LIVE wishes tallied by ORIGIN — where wishes actually come from (the friction map). Feeds
 * R&D + phasing + the Wish.raise adoption sweep. Read-only. `node tools/wishscan.mjs [--no-brain]`.
 * Pure scanAdoption()/tallyOrigins() are node-testable.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

// ── pure cores ──
export function scanAdoption(files) {
  // files: [{name, text}] -> per-file {raw, adopted} counts of wish call-sites
  return files.map((f) => {
    const raw = (f.text.match(/\/api\/wishlist/g) || []).length;
    const adopted = (f.text.match(/Wish\.raise/g) || []).length;
    return { name: f.name, raw: raw, adopted: adopted };
  }).filter((r) => r.raw || r.adopted);
}
export function tallyOrigins(wishes) {
  const t = {};
  (wishes || []).forEach((w) => { const c = w.context || {}; const o = c.origin || c.module || w.source || w.agent || 'unknown';
    t[o] = (t[o] || 0) + 1; });
  return Object.keys(t).map((k) => ({ origin: k, count: t[k] })).sort((a, b) => b.count - a.count);
}

// ── selftest ──
if (process.argv.includes('--selftest')) {
  const a = (await import('node:assert')).default;
  const s = scanAdoption([{ name: 'x', text: "fetch('/api/wishlist')" }, { name: 'y', text: 'Wish.raise("a"); Wish.raise("b")' }, { name: 'z', text: 'nothing' }]);
  a.strictEqual(s.length, 2); a.strictEqual(s.find((r) => r.name === 'y').adopted, 2); a.strictEqual(s.find((r) => r.name === 'x').raw, 1);
  const t = tallyOrigins([{ context: { origin: 'devterm' } }, { source: 'devterm' }, { context: { module: 'ballroom' } }, {}]);
  a.strictEqual(t[0].origin, 'devterm'); a.strictEqual(t[0].count, 2); a.ok(t.find((x) => x.origin === 'unknown'));
  console.log('wishscan self-test: OK');
  process.exit(0);
}

// ── CLI ──
const noBrain = process.argv.includes('--no-brain');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
function jget(p) { return new Promise((res) => { const r = http.request({ host: '127.0.0.1', port: 3000, path: p, timeout: 5000 }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }); r.on('error', () => res(null)); r.on('timeout', () => { r.destroy(); res(null); }); r.end(); }); }

// scan call-sites across the scape index.htmls
const pub = path.join(ROOT, 'public');
const files = [];
try { fs.readdirSync(pub).forEach((d) => { const f = path.join(pub, d, 'index.html'); try { if (fs.statSync(f).isFile()) files.push({ name: d, text: fs.readFileSync(f, 'utf8') }); } catch (e) {} }); } catch (e) {}
const sites = scanAdoption(files);
const adoptedN = sites.filter((s) => s.adopted && !s.raw).length;
const mixedN = sites.filter((s) => s.adopted && s.raw).length;
const rawN = sites.filter((s) => !s.adopted && s.raw).length;

// live origins
const wl = await jget('/api/wishlist');
const wishes = (wl && (wl.wishes || (Array.isArray(wl) ? wl : []))) || [];
const origins = tallyOrigins(wishes);

console.log('🌱 wishscan — call-sites:', sites.length, 'scapes raise wishes ·', adoptedN, 'adopted /', mixedN, 'mixed /', rawN, 'raw');
sites.sort((a, b) => (b.adopted + b.raw) - (a.adopted + a.raw)).forEach((s) => {
  const tag = s.adopted && !s.raw ? '✓ adopted' : (s.adopted ? '~ mixed' : '— raw (no context)');
  console.log('   ' + s.name.padEnd(18), tag, '  (Wish.raise ' + s.adopted + ' · raw ' + s.raw + ')');
});
console.log('\n🌱 live wishes by ORIGIN (the friction map — where wishes come from):');
origins.slice(0, 12).forEach((o) => console.log('   ' + String(o.count).padStart(3), o.origin));

let counsel = '';
if (!noBrain && origins.length) {
  const facts = 'Wish call-sites: ' + adoptedN + ' adopted, ' + rawN + ' raw (no context). Wishes by origin: ' + origins.slice(0, 8).map((o) => o.origin + '=' + o.count).join(', ');
  const j = await jget('/api/health'); // ensure core up before brain
  if (j) { const br = await new Promise((res) => { const payload = JSON.stringify({ text: 'You are Alethia, Oracle of the Wishing Tree. Given this wish friction map, in 2-4 terse lines: where is the friction, and which wish-sources should carry context next? Facts:\n' + facts, persona: 'alethia', maxTokens: 250 }); const r = http.request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 45000 }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }); r.on('error', () => res(null)); r.on('timeout', () => { r.destroy(); res(null); }); r.write(payload); r.end(); }); if (br && br.text) counsel = br.text; }
}
if (counsel) console.log('\n✶ Alethia reads the field:\n' + counsel.split('\n').map((l) => '   ' + l).join('\n'));
