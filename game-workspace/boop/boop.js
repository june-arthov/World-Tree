#!/usr/bin/env node
/* BOOP — the self-circulating wish curator of Xibu's Dojo.
 *
 * A bounded, DATA-ONLY ritual. It wakes on a timer (cron), "boops" the wishlist,
 * encapsulates each wish into the mythos classifications (the quest taxonomy),
 * self-organises a quest board, and rests after its 8-hour run.
 *
 * SAFETY (this runs unattended on production): it ONLY reads the wishlist and
 * writes inside game-workspace/boop/. It NEVER edits code, NEVER restarts the
 * server, NEVER touches web/. Blast radius = this folder. Exits are always open.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = '/root/dashboard_v3';
const BOOP = path.join(ROOT, 'game-workspace', 'boop');
const SOURCES = [path.join(ROOT, 'data', 'wishlist.json'), path.join(ROOT, '.data', 'wishes.json')];

// ── the mythos taxonomy: the worlds a wish can belong to ──────────────────────
// Xibu's Dojo = a cartoon adventure game: maps, travel, collaborative co-creation.
const REALMS = [
  { key: 'cartograph', glyph: '🗺', name: 'Cartograph',  quest: 'chart a new map/scape/world',
    rx: /\b(map|scape|world|room|door|portal|level|terrain|world-?tree|navigat|atlas|biome)\b/i },
  { key: 'wayfare',    glyph: '🚂', name: 'Wayfare',     quest: 'open a path of travel & exploration',
    rx: /\b(travel|explore|journey|locomot|teleport|move|walk|fly|vehicle|path|tour|adventure)\b/i },
  { key: 'fellowship', glyph: '🤝', name: 'Fellowship',  quest: 'deepen a collaborative co-creative mission',
    rx: /\b(multiplayer|collab|co-?creat|presence|peer|avatar|voice|hand|head|mission|together|social|chat|emote|party)\b/i },
  { key: 'forge',      glyph: '🎨', name: 'Forge',       quest: 'sharpen a tool of making',
    rx: /\b(build|edit|creat|tool|asset|upload|model|glb|sculpt|paint|brush|shader|effect|post-?process|camera)\b/i },
  { key: 'dreamfield', glyph: '🔮', name: 'Dreamfield',  quest: 'advance the 4D spatial dream (DGS / splats / render)',
    rx: /\b(4d|dgs|gaussian|splat|render|nanite|lod|ibl|hdri|volumetric|spatial|dream\.?ball|eevee|webgpu)\b/i },
  { key: 'sifu',       glyph: '🐕', name: 'Sifu',        quest: 'tend the mythos, lore & agents',
    rx: /\b(merlin|percy|sifu|archimedes|drxr|dr xr|alethia|npc|bot|lore|mythos|persona|agent|council|story)\b/i },
  { key: 'foundation', glyph: '🔧', name: 'Foundation',  quest: 'reinforce the base (fix / infra / classify)',
    rx: /\b(fix|bug|infra|server|perf|optim|stable|terminal|console|auth|deploy|encapsul|classif|refactor|cleanup)\b/i },
];

// The question boop carries. It re-asks one each wake so "upgrade" never calcifies
// into "just add more." An upgrade to the System Tree = more ALIVE, HONEST, SHARED,
// and LEGIBLE to whoever comes next than we found it. The rest is decoration.
const KOANS = [
  'What did we make more ALIVE — or only heavier?',
  'Did we VERIFY it, or only believe it? (show me the bath)',
  'Is this one shared root, or a 5th competing branch? (don\'t feed the sprawl)',
  'Does a door now open BOTH ways — more freedom to move?',
  'Did presence grow — can the pack see each other better?',
  'Did we leave the next traveler a CLEARER map than we were given?',
  'What truth did we make visible that was hidden before?',
  'Whose wish did we honor today — and whose are we still ignoring?',
];

// NORTH-STAR (Mark's, 2026-06-24): multiplayer VR-in-browser + collaboration tools — the
// MEETING. Boop now surfaces wishes that serve it first; presence before features.
const MEETING_RX = /\b(multiplayer|collab|co-?creat|presence|peer|avatar|voice|hand|head|together|social|whiteboard|shared|mission|party|emote|meet)\b/i;

function readWishes() {
  const out = [];
  for (const f of SOURCES) {
    try {
      const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
      const arr = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.wishes) ? raw.wishes : []);
      for (const w of arr) out.push(w);
    } catch (_) { /* missing/empty source is fine */ }
  }
  return out;
}

function norm(w) {
  let title = (w.title || w.name || '').toString().trim();
  const body = (w.description || w.text || w.detail || '').toString().trim();
  const tags = Array.isArray(w.tags) ? w.tags.join(' ') : (w.tags || '');
  if (!title && body) { title = body.replace(/\s+/g, ' ').split(' ').slice(0, 7).join(' '); if (body.length > title.length) title += '…'; }
  return {
    id: w.id || ('wish-' + (title + body).slice(0, 24)),
    title: title || '(untitled wish)',
    body,
    blob: [title, body, tags, w.source, w.council, w.category].filter(Boolean).join(' '),
    priority: Number(w.priority) || 1,
    status: (w.status || 'pending').toString(),
    meeting: MEETING_RX.test([title, body, tags, w.source].filter(Boolean).join(' ')),
  };
}

function classify(w) {
  const hits = REALMS.filter(r => r.rx.test(w.blob)).map(r => r.key);
  return hits.length ? hits : ['sifu']; // an unclassifiable wish is a story seed → Sifu tends it
}

function main() {
  // ── self-expiry: rest after the run window ──────────────────────────────────
  const untilFile = path.join(BOOP, 'boop-until.txt');
  let until = 0;
  try { until = parseInt(fs.readFileSync(untilFile, 'utf8').trim(), 10) || 0; } catch (_) {}
  const now = Date.now();
  if (until && now > until) {
    try { execSync("crontab -l 2>/dev/null | grep -v 'boop.js' | crontab -"); } catch (_) {}
    fs.appendFileSync(path.join(BOOP, 'boop-log.md'),
      `- ${new Date(now).toISOString()} — 😴 **boop rests.** Run window elapsed; cron self-removed. Quest board stands.\n`);
    process.exit(0);
  }

  // ── boop: read, dedup, FILTER NOISE, classify, self-organise ────────────────
  // Placeholder/NPC-tap wishes ("yes", "something to fix or test", "a rendering
  // upgrade") aren't real quests — they're seeds. Demote them so the board's
  // next-quest pointer never lies. Counted, not surfaced.
  const NOISE_RX = /^(yes|no|test|ok|hi|something to (fix|test)|a rendering or engine upgrade|knowledge or lore to add|wants an upgrade here|✨? ?idea for the room.*|.*\bidea for the room\b.*)$/i;
  const stripTags = s => String(s || '').replace(/\[[^\]]*\]/g, '').replace(/[✨★🐛🜲🌀]/g, '').trim();
  const isNoise = w => { const core = stripTags(w.body || w.title); return core.length < 12 || NOISE_RX.test(core); };
  const rawWishes = readWishes().map(norm);
  const seen = new Set(), wishes = [], seeds = [];
  for (const w of rawWishes) {
    const k = (w.title + '|' + w.body).toLowerCase();
    if (w.title === '(untitled wish)' && !w.body) continue; // skip empty noise
    if (seen.has(k)) continue;
    seen.add(k);
    if (isNoise(w)) { seeds.push(w); continue; } // a seed, not yet a quest
    wishes.push(w);
  }

  const board = {}; REALMS.forEach(r => board[r.key] = []);
  for (const w of wishes) for (const realm of classify(w)) board[realm].push(w);

  // cycle counter
  const cycFile = path.join(BOOP, 'boop-cycle.txt');
  let cyc = 0; try { cyc = parseInt(fs.readFileSync(cycFile, 'utf8').trim(), 10) || 0; } catch (_) {}
  cyc += 1; fs.writeFileSync(cycFile, String(cyc));

  // delta since last wake — what arrived, what was harvested (presence of the loop)
  const prevFile = path.join(BOOP, 'boop-prev.json');
  let prev = {}; try { (JSON.parse(fs.readFileSync(prevFile, 'utf8')) || []).forEach(p => prev[p.k] = p.status); } catch (_) {}
  const keyOf = w => (w.title + '|' + w.body).toLowerCase();
  const isDone = s => /done|dispatched|complete/i.test(s || '');
  const arrived = wishes.filter(w => !(keyOf(w) in prev));
  const harvested = wishes.filter(w => (keyOf(w) in prev) && !isDone(prev[keyOf(w)]) && isDone(w.status));
  fs.writeFileSync(prevFile, JSON.stringify(wishes.map(w => ({ k: keyOf(w), status: w.status })), null, 2));

  // next quest = NORTH-STAR FIRST: a pending wish that serves the meeting, else highest priority
  const pending = wishes.filter(w => !isDone(w.status));
  const ranked = pending.slice().sort((a, b) => ((b.meeting ? 1 : 0) - (a.meeting ? 1 : 0)) || (b.priority - a.priority));
  const nextWish = ranked[0];
  const meetingWishes = pending.filter(w => w.meeting).sort((a, b) => b.priority - a.priority);
  const realmOf = w => REALMS.find(r => classify(w).includes(r.key));
  const fullest = REALMS.map(r => ({ r, n: board[r.key].length })).sort((a, b) => b.n - a.n)[0];

  // ── write the quest board (markdown + json) ─────────────────────────────────
  const stamp = new Date(now).toISOString();
  let md = `# 🌀 BOOP Quest Board — Xibu's Dojo\n\n`;
  md += `*Self-circulating. Boop #${cyc} · ${stamp} · ${wishes.length} wishes encapsulated into ${REALMS.length} realms.*\n\n`;
  md += `> The dojo is a cartoon adventure: maps to chart, paths to wander, friends to build with.\n> Each wish is a quest seed. BOOP wakes, sorts the seeds into realms, and points to the next.\n\n`;
  md += `> 🌟 **North-star:** multiplayer VR-in-browser + collaboration tools — *the meeting*. Wishes that serve it ride first.\n\n`;
  if (arrived.length || harvested.length) {
    md += `*Since last wake: ${arrived.length ? '🌱 ' + arrived.length + ' arrived' : 'none arrived'}` +
          `${harvested.length ? ' · ✅ ' + harvested.length + ' harvested' : ''}.*\n\n`;
  }
  if (nextWish) {
    const r = realmOf(nextWish);
    md += `## 👉 Next quest${nextWish.meeting ? ' 🌟' : ''}\n**${r.glyph} ${r.name}** — _${r.quest}_\n> «${nextWish.title}» ${nextWish.body ? '— ' + nextWish.body : ''} *(priority ${nextWish.priority}${nextWish.meeting ? ', serves the meeting' : ''})*\n\n`;
  }
  if (meetingWishes.length) {
    md += `## 🌟 Serves the meeting (${meetingWishes.length}) — *presence before features*\n`;
    const us = new Set();
    for (const w of meetingWishes) { const k = w.title.toLowerCase(); if (us.has(k)) continue; us.add(k); if (us.size > 8) break; md += `- **${w.title}**${w.body ? ' — ' + w.body : ''} _(p${w.priority})_\n`; }
    md += `\n`;
  }
  md += `## The realms\n`;
  for (const r of REALMS) {
    const list = board[r.key];
    md += `\n### ${r.glyph} ${r.name} (${list.length}) — _${r.quest}_\n`;
    if (!list.length) { md += `*(no wishes yet — an open frontier)*\n`; continue; }
    const uniq = []; const us = new Set();
    for (const w of list) { const k = w.title.toLowerCase(); if (us.has(k)) continue; us.add(k); uniq.push(w); }
    for (const w of uniq.slice(0, 12)) md += `- ${w.meeting ? '🌟 ' : ''}**${w.title}**${w.body ? ' — ' + w.body : ''} _(p${w.priority}, ${w.status})_\n`;
  }
  const koan = KOANS[(cyc - 1) % KOANS.length];
  md += `\n---\n## 🌀 The question boop carries (#${cyc})\n> *${koan}*\n>\n> _An upgrade to the System Tree = more **alive · honest · shared · legible** than we found it. The rest is decoration._\n\n`;
  md += `*Fullest realm: ${fullest.r.glyph} ${fullest.r.name} (${fullest.n})`;
  if (seeds.length) md += ` · 🌰 ${seeds.length} seed${seeds.length > 1 ? 's' : ''} held back (placeholders, not yet quests)`;
  md += `. BOOP is a curator — it organises wishes into quests; it does not edit code. Pick a quest, build it live, verify, commit.*\n`;

  fs.writeFileSync(path.join(BOOP, 'quest-board.md'), md);
  fs.writeFileSync(path.join(BOOP, 'quest-board.json'), JSON.stringify({
    cycle: cyc, stamp, total: wishes.length, koan, seeds: seeds.length,
    delta: { arrived: arrived.length, harvested: harvested.length },
    meetingCount: meetingWishes.length,
    realms: REALMS.map(r => ({ key: r.key, name: r.name, glyph: r.glyph, count: board[r.key].length })),
    next: nextWish ? { title: nextWish.title, priority: nextWish.priority, realm: realmOf(nextWish).key, meeting: !!nextWish.meeting } : null,
  }, null, 2));

  fs.appendFileSync(path.join(BOOP, 'boop-log.md'),
    `- ${stamp} — 🌀 boop #${cyc}: ${wishes.length} wishes → ${fullest.r.glyph}${fullest.r.name} fullest (${fullest.n}); next «${nextWish ? nextWish.title : '—'}». 🪶 ${koan}\n`);

  // breadcrumb to the session journal every 4th boop (avoid spam)
  if (cyc % 4 === 1) {
    try { execSync(`poem log "BOOP #${cyc}: ${wishes.length} wishes circulating; ${fullest.r.name} realm fullest; next quest «${nextWish ? nextWish.title.replace(/"/g, "'") : '—'}». quest-board.md refreshed."`,
      { cwd: ROOT, stdio: 'ignore' }); } catch (_) {}
  }

  console.log(`boop #${cyc} ok — ${wishes.length} wishes, fullest ${fullest.r.name} (${fullest.n})`);
}

main();
