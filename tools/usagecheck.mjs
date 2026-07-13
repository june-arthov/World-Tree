#!/usr/bin/env node
/* tools/usagecheck.mjs — SV4 (rnd/SUPERVISION-CV-INGEST.md): real-usage report from the MP eventlog.
 * supervision's tracker/zone/dwell concepts over data we ALREADY log — zero ML, zero keys.
 *
 * Reads game-workspace/rooms/<slug>/events.jsonl ({ts,lam,type,from,data} per line) and
 * kinded-objects.json, and reports per room:
 *   - sessions (join→leave pairing per player id), unique players, median/total dwell
 *   - activity mix: chat / object-sync (builds) / voice joins, last-seen age
 *   - build-density heatmap: 8×8 XZ grid over kinded-object positions = WHERE the tribe
 *     actually plants/builds (the honest spatial signal — player-move isn't persisted)
 *   - verdicts: HOT (active this week) / QUIET / DEAD (no activity 14d+)
 * Use it to prioritize wishes by REAL usage. --wish files dead/hot findings (source:usage).
 *
 * Usage: node tools/usagecheck.mjs [roomSlug...]   (default: every room with events.jsonl)
 *        node tools/usagecheck.mjs --wish          # file findings
 *        node tools/usagecheck.mjs --selftest      # pure-math self-test, no files needed
 */
import { readFileSync, readdirSync, existsSync } from 'fs';

const ROOMS_DIR = '/root/dashboard_v3/game-workspace/rooms';
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const argv = process.argv.slice(2);
const FILE = argv.includes('--wish');
const DAY = 86400e3;

// pure: pair join→leave per player id into sessions; open sessions close at `now`
export function sessionize(events, now) {
  const open = {}, sessions = [];
  for (const e of events) {
    if (e.type === 'player-join') { const id = e.data && e.data.player && e.data.player.id; if (id && !open[id]) open[id] = { id, name: (e.data.player.name || '?'), start: e.ts }; }
    else if (e.type === 'player-leave') {
      const id = (e.data && (e.data.playerId || e.data.id)) || e.from;
      if (id && open[id]) { sessions.push({ ...open[id], end: e.ts, dwell: e.ts - open[id].start }); delete open[id]; }
    }
  }
  for (const id in open) sessions.push({ ...open[id], end: now, dwell: now - open[id].start, openEnded: true });
  return sessions;
}
export function median(a) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }
// pure: 8×8 XZ density grid over positions → top cells
export function density(positions, G = 8) {
  if (!positions.length) return { top: [], total: 0 };
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const p of positions) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]); }
  const w = Math.max(1e-6, maxX - minX), h = Math.max(1e-6, maxZ - minZ), cells = {};
  for (const p of positions) {
    const cx = Math.min(G - 1, Math.floor((p[0] - minX) / w * G)), cz = Math.min(G - 1, Math.floor((p[2] - minZ) / h * G));
    const k = cx + ',' + cz; cells[k] = (cells[k] || 0) + 1;
  }
  const top = Object.entries(cells).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([k, n]) => ({ cell: k, n, pct: Math.round(n / positions.length * 100) }));
  return { top, total: positions.length };
}

function fmtDur(ms) { if (ms < 60e3) return Math.round(ms / 1e3) + 's'; if (ms < 3600e3) return Math.round(ms / 60e3) + 'm'; return (ms / 3600e3).toFixed(1) + 'h'; }

if (argv.includes('--selftest')) {
  const now = 1000000;
  const ev = [
    { ts: 1000, type: 'player-join', data: { player: { id: 'a', name: 'A' } } },
    { ts: 61000, type: 'player-leave', data: { playerId: 'a' } },
    { ts: 2000, type: 'player-join', data: { player: { id: 'b', name: 'B' } } }
  ];
  const s = sessionize(ev, now);
  const d = density([[0, 0, 0], [0.1, 0, 0.1], [10, 0, 10]], 8);
  const ok = s.length === 2 && s[0].dwell === 60000 && s[1].openEnded && median([1, 5, 9]) === 5 && d.total === 3 && d.top[0].n === 2;
  console.log(ok ? 'usagecheck self-test: OK' : 'usagecheck self-test: FAIL ' + JSON.stringify({ s, d }));
  process.exit(ok ? 0 : 1);
}

async function fileWish(room, text) {
  const r = await fetch(`${BASE}/api/wishlist`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent: 'usagecheck', text: '[usage] ' + text, priority: 3, source: 'usage',
      tags: ['usage', 'scape:' + room],
      context: { origin: 'usage-report', scape: room, by: 'usagecheck', why: 'real-usage eventlog analytics', route: 'council' } }) });
  return r.ok;
}

(async () => {
  const asked = argv.filter(a => !a.startsWith('--'));
  const rooms = (asked.length ? asked : readdirSync(ROOMS_DIR).filter(d => existsSync(`${ROOMS_DIR}/${d}/events.jsonl`)));
  const now = Date.now();
  console.log(`👣 usagecheck (SV4) — ${rooms.length} room(s) with eventlogs`);
  let filed = 0;
  const rows = [];
  for (const room of rooms) {
    let lines;
    try { lines = readFileSync(`${ROOMS_DIR}/${room}/events.jsonl`, 'utf8').trim().split('\n'); } catch (e) { continue; }
    const events = []; for (const l of lines) { try { events.push(JSON.parse(l)); } catch (e) {} }
    if (!events.length) continue;
    const sessions = sessionize(events, now).filter(s => s.dwell > 3000); // ignore sub-3s blips (probes)
    const names = new Set(sessions.map(s => s.name));
    const chat = events.filter(e => e.type === 'room-chat').length;
    const builds = events.filter(e => e.type === 'room-object-sync').length;
    const voice = events.filter(e => e.type === 'voice-peer-joined').length;
    const lastTs = Math.max(...events.map(e => e.ts || 0));
    const ageD = (now - lastTs) / DAY;
    const weekSessions = sessions.filter(s => now - s.end < 7 * DAY).length;
    // dwell from CLOSED sessions only — open-ended ones (missing leave events on socket
    // drops) close at `now` and inflate the median to days.
    const med = median(sessions.filter(s => !s.openEnded).map(s => s.dwell));
    // build-density from kinded objects (where the tribe plants)
    let dens = { top: [], total: 0 };
    try {
      const ko = JSON.parse(readFileSync(`${ROOMS_DIR}/${room}/kinded-objects.json`, 'utf8'));
      const store = ko.objects || ko;
      const pos = Object.values(store).map(o => o && o.pos).filter(p => Array.isArray(p) && p.length === 3);
      dens = density(pos);
    } catch (e) {}
    // AMBIENT = no avatar sessions but live chat/build activity this week (agents, relays)
    const verdict = ageD > 14 ? 'DEAD' : (weekSessions > 0 ? 'HOT' : (ageD < 7 && (chat + builds) > 0 ? 'AMBIENT' : 'QUIET'));
    rows.push({ room, verdict, sessions: sessions.length, weekSessions, players: names.size, med, chat, builds, voice, ageD, dens });
  }
  rows.sort((a, b) => b.weekSessions - a.weekSessions);
  for (const r of rows) {
    const icon = { HOT: '🔥', AMBIENT: '🤖', QUIET: '🌙', DEAD: '💀' }[r.verdict] || '·';
    console.log(`\n  ${icon} ${r.room.padEnd(20)} ${r.verdict.padEnd(6)} ${r.sessions} sessions (${r.weekSessions} this wk) · ${r.players} players · median dwell ${fmtDur(r.med)}`);
    console.log(`     activity  chat:${r.chat}  builds:${r.builds}  voice:${r.voice}  last-seen ${r.ageD < 1 ? 'today' : Math.round(r.ageD) + 'd ago'}`);
    if (r.dens.total) console.log(`     build-density  ${r.dens.total} placed objects · top cells ${r.dens.top.map(t => `[${t.cell}]=${t.pct}%`).join(' ')}`);
    const findings = [];
    if (r.verdict === 'DEAD') findings.push(`room '${r.room}' dead ${Math.round(r.ageD)}d — archive it or give it a quest/portal`);
    if (r.verdict === 'HOT' && r.med < 90e3 && r.sessions >= 5) findings.push(`room '${r.room}' is visited but median dwell only ${fmtDur(r.med)} — arrivals leave fast, needs a hook (quest/first-build-guide)`);
    if (r.dens.top[0] && r.dens.top[0].pct >= 60 && r.dens.total >= 10) findings.push(`room '${r.room}': ${r.dens.top[0].pct}% of builds in ONE cell — space unused, seed attractions elsewhere`);
    for (const f of findings) {
      if (FILE) { const ok = await fileWish(r.room, f); if (ok) filed++; console.log(`     ${ok ? '✦ filed' : '✗'}: ${f}`); }
      else console.log(`     ✦ ${f}`);
    }
  }
  console.log(`\n👣 done${FILE ? ` — ${filed} wishes filed` : ' (dry-run; --wish to file)'}.`);
})();
