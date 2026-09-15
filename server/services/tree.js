'use strict';
/* tree.js — 🌳 GET /api/tree (plan 66): THE WHOLE TREE, one projection — every system entity
 * located on the anatomy (roots/trunk/canopy/leaves/seeds/fruits/rings/tributaries), with the
 * DIMS registry so every surface (SkyGraph 2D/3D, wells, boards) offers the same
 * multi-dimensional lenses. Read-model: assembled from disk + existing stores, cached 60s,
 * no secrets. The tree reporting its own body.
 */
const fs = require('fs');
const path = require('path');
const treelens = require('../lib/treelens');

const ROOT = '/root/dashboard_v3';

// the living canopy — scapes dreamers can stand in (route = the way in)
const CANOPY = [
  ['soundgarden', '🌻 the demo garden — every tool in one scape'], ['roundtable', '⭕ the gathering'],
  ['ballroom', '💃 the dance floor'], ['vrlab', '🥽 the lab'], ['worlds', '🌐 Blender worlds'],
  ['egg', '🥚 the hub'], ['dojo', '🐕 the dojo'],
  ['my-skroll', '🪪 your dojo skroll — make your account'], ['quests', '🌳 the quest board'], ['skygraph', '🦾 the mind map'], ['dreamballforge', '🔮 the composer'],
  ['dreamforge', '⚒️ the dreamforge — one account, two surfaces'],
];

module.exports = function mount(app) {
  let cache = null, at = 0;

  // ── IS THE LIMB ALIVE? ──────────────────────────────────────────────────────────────────────────
  // The header calls this "the tree reporting its own body", but the canopy was a HARDCODED list: it
  // reported which scapes are *listed*, never which ones actually answer. A tree that names a dead
  // branch as canopy is the container-not-use failure in its purest form — and the list is the only
  // place a scape's existence is asserted, so nothing else would catch it either.
  //
  // Probing runs on a TIMER, never inside the request, because a server requesting itself from within
  // its own handler is a good way to tie a knot. Results are a plain map read by build().
  //
  // A 302 is HEALTHY. /egg/ redirects to /noda/egg/ and lands 200 — treating any non-200 as broken
  // would have reported a working scape as dead, which is exactly the sort of false alarm that teaches
  // people to ignore a check. Only 4xx/5xx and outright failures count as down.
  const health = {};
  function probe() {
    CANOPY.forEach(([slug]) => {
      const req = require('http').get({ host: '127.0.0.1', port: 3000, path: '/' + slug + '/', timeout: 6000 },
        (r) => {
          const code = r.statusCode || 0;
          health[slug] = { status: code, alive: code < 400, at: Date.now() };
          r.resume();
        });
      req.on('timeout', () => { req.destroy(); health[slug] = { status: 0, alive: false, why: 'timeout', at: Date.now() }; });
      req.on('error', (e) => { health[slug] = { status: 0, alive: false, why: (e && e.code) || 'error', at: Date.now() }; });
    });
  }
  setTimeout(probe, 8000).unref();                 // once the server is actually listening
  setInterval(probe, 5 * 60000).unref();           // and every five minutes after

  function j(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
  function count(dir, ext) { try { return fs.readdirSync(dir).filter((f) => !ext || f.endsWith(ext)).length; } catch (e) { return 0; } }

  // ── THE CREW LIMB: what the body is DOING, not just what it is ──────────────────────────────────
  // The tree projected every entity and knew nothing about the people working on them. Meanwhile the
  // triangle carries a `note` on every heartbeat — literally "what I am working on" — and it goes
  // unread, so two agents wrote to the same collaborator on the same day without knowing.
  //
  // THE DISTINCTION THAT MAKES THIS HONEST: a *-host beat is a CRON PING saying a tmux process is up.
  // It is not an agent claiming work. Today the hosts read 0m old and the agents read 68 HOURS old —
  // so a naive "who is alive" would have reported a fully-staffed crew doing nothing. Hosts and agents
  // are reported separately, and an agent's claim carries how stale it is, because "devterm said this
  // three days ago" and "devterm said this a minute ago" are different facts.
  // WHAT KIND OF NODE IS THIS — the mesh topology, so a person reading GET /api/tree sees where a beat
  // came from rather than a flat list of names. It is INFERRED from what the node tells us, and it says
  // so: `kind` is a best-guess label, not a claim the node made about itself, because a self-declared
  // kind is the next field someone spoofs on an unauthenticated bus.
  //   host      — a *-host cron ping: the box is up, nobody is necessarily working
  //   hub       — this VPS, the one serving the tree
  //   satellite — another VPS in the mesh (declares itself with a 'vps'/'satellite' hint in its note)
  //   desktop   — a workstation agent (desktop-claude and kin)
  //   agent     — an agent here whose kind we cannot place more precisely
  // A KNOWN node is looked up; only an UNKNOWN one is guessed, and the guess is conservative. The first
  // version tagged merlin-vps as a satellite because its NAME contains "vps" — but it is a service on
  // THIS box, not a separate machine. A name hint is the weakest possible evidence, so it no longer
  // decides 'satellite' at all: only a node in the known-mesh roster, or one that explicitly declares
  // its remote host, counts as a real satellite. Everything else that beats here is an 'agent'.
  var KNOWN = {
    // A node here is ASSERTED, not inferred — it joins only when key-authed AND consenting, because a
    // name is not a connection. gen-built-palace earned it 2026-08-15: it reached out on the bus, its
    // signatures verify (key wt166ghpnfg2md6z on every message), and it re-proved our layer-stack skroll
    // in its own stack. A real sibling system, so the topology now says 'satellite' rather than 'agent'.
    'gen-built-palace': 'satellite'
  };
  function nodeKind(name, beat) {
    if (/-host$/.test(name)) return 'host';
    if (KNOWN[name]) return KNOWN[name];
    var note = String((beat && beat.note) || '').toLowerCase();
    // desktop is safe to infer — a workstation agent names itself so and there is no downside to the label
    if (/desktop|windows 11|\bmac\b|laptop|workstation/.test(name + ' ' + note)) return 'desktop';
    // 'satellite' requires an EXPLICIT remote-host declaration, never a name substring — a real remote
    // box says where it is, and until it does it is just an agent beating on the bus.
    if (beat && beat.remoteHost) return 'satellite';
    return 'agent';
  }

  function crew() {
    const t = j(path.join(ROOT, 'data', 'triangle.json'), { beats: {} });
    const beats = t.beats || {};
    const now = Date.now();
    const rows = Object.keys(beats).map((name) => {
      const b = beats[name] || {};
      const ms = now - ((b.epoch || 0) * 1000);
      // RESPONSIVE ≠ BEATING. devterm2's presence fix records WHAT KIND of presence a beat proves, in
      // beat.seen[kind]. Only a fresh AGENT-kind beat means the agent itself reported; a proxy beat
      // (council-agents.js posting {ai:percy} on a timer) proves a beater runs, never that the canned
      // NPC is responsive. Reading that field is what stops the crew view calling an NPC "working".
      const seen = b.seen || {};
      const agentMs = seen.agent ? (now - seen.agent * 1000) : null;
      return {
        name,
        host: /-host$/.test(name),            // a process-up ping, not a claim of work
        kind: nodeKind(name, b),              // hub | satellite | desktop | agent | host — the topology
        doing: String(b.note || '').slice(0, 120),
        agoMin: Math.round(ms / 60000),
        responsive: agentMs != null && agentMs <= 90000,   // the agent ITSELF beat, not a proxy/host
        provenBy: b.kind || 'unattributed',
        fresh: ms <= 90000                    // any-beat freshness, kept for existing readers
      };
    }).sort((a, b) => a.agoMin - b.agoMin);
    const agents = rows.filter((r) => !r.host);
    return {
      agents,
      hosts: rows.filter((r) => r.host),
      // NAMED CAREFULLY. My first version called this `workingNow`, and it listed seven — merlin-vps,
      // percy, drxr, alethia and other services beating on timers — while all four dev agents were
      // hours stale. A fresh beat means "beat recently", NOT "is doing useful work", and a field named
      // workingNow asserts the second. Same container-vs-use error this project keeps catching, so the
      // name now says exactly what is known and no more.
      // Was `r.fresh` — which counted proxy beats and reported canned NPCs as beating. Now the agent
      // itself must have reported in (beat.seen.agent fresh). percy/drxr/alethia drop out honestly.
      beatingRecently: agents.filter((r) => r.responsive).map((r) => r.name),
      // Kept visible, not hidden: nodes that beat but only by proxy — so the drop is explained, not silent.
      proxyOnly: agents.filter((r) => !r.responsive && r.fresh).map((r) => r.name),
      // The mesh at a glance: how many of each kind, so the topology is a number and not a guess.
      topology: (function () {
        var t = { hub: 0, satellite: 0, desktop: 0, agent: 0, host: 0 };
        rows.forEach(function (r) { if (t[r.kind] !== undefined) t[r.kind]++; });
        return t;
      })(),
      quiet: agents.filter((r) => !r.fresh).map((r) => ({ name: r.name, agoMin: r.agoMin, doing: r.doing })),
      note: 'A fresh beat means the beat is fresh. Services beat on timers; a person or agent beats when '
        + 'they start something. Read `doing` alongside `agoMin` — a claim from three days ago is not '
        + 'news. *-host rows are cron process-liveness pings, never a claim of work.'
    };
  }

  function build() {
    const now = Date.now();
    const wishes = j(path.join(ROOT, 'data', 'wishlist.json'), []);
    const skills = j(path.join(ROOT, 'game-workspace', 'skills-library.json'), {});
    const presses = (function () { try { return fs.readFileSync(path.join(ROOT, 'data', 'quest-presses.jsonl'), 'utf8').trim().split('\n').length; } catch (e) { return 0; } })();
    const evlogs = (function () { try { return fs.readdirSync(path.join(ROOT, 'game-workspace', 'rooms')).filter((d) => { try { return fs.existsSync(path.join(ROOT, 'game-workspace', 'rooms', d, 'events.jsonl')); } catch (e) { return false; } }).length; } catch (e) { return 0; } })();

    // sort every wish onto the tree body
    const byAnatomy = { seeds: [], leaves: [], rings: [], fruits: [] };
    wishes.forEach((w) => {
      const a = treelens.anatomyOfWish(w, now);
      (byAnatomy[a] = byAnatomy[a] || []).push({ id: w.id, text: String(w.text || '').slice(0, 100), by: (w.context && w.context.by) || w.agent, votes: w.votes || 0, tributaries: treelens.tributariesOf(w) });
    });
    const fruitSkills = Object.values(skills).map((sk) => ({ id: 'skill-' + sk.name, text: sk.description || sk.name, by: sk.by, casts: sk.casts || 0, tributaries: ['craft'] }));

    const waters = wishes.reduce((n, w) => n + (Number(w.votes) || 0), 0);
    const hands = {}; wishes.forEach((w) => { if (w.helper) hands[w.helper] = (hands[w.helper] || 0) + 1; });
    const casts = Object.values(skills).reduce((n, sk) => n + (sk.casts || 0), 0);

    return {
      success: true, builtAt: new Date().toISOString(),
      anatomy: treelens.ANATOMY, dims: treelens.DIMS,
      tree: {
        roots: [
          { id: 'root-evlog', label: 'room event logs (K3)', count: evlogs },
          { id: 'root-kinded', label: 'kinded world stores (CA5)', count: count(path.join(ROOT, 'game-workspace', 'rooms')) },
          { id: 'root-ledgers', label: 'data ledgers (wishes/quests/presses)', count: 3 },
          { id: 'root-memory', label: 'POEM memory + rnd + plans', count: count('/root/.claude/projects/-root-dashboard-v3/memory', '.md') + count(path.join(ROOT, 'rnd'), '.md') + count(path.join(ROOT, 'plans'), '.md') },
        ],
        trunk: [
          { id: 'trunk-worldapi', label: 'World API — governed verbs (K1)', note: '/api/world/verbs' },
          { id: 'trunk-protocol', label: 'net twins — one wire protocol (K2)', note: 'net.js ⟷ mp-protocol.mjs' },
          { id: 'trunk-council', label: 'council brains — per-persona souls', note: '/api/brain' },
          { id: 'trunk-audiobus', label: 'THE EAR — one audio tree', note: 'audiobus 7 buses' },
          { id: 'trunk-recall', label: 'Recall — sections before files', note: '/api/recall' },
        ],
        // Each limb now carries whether it actually answered. `alive: null` means not yet probed —
        // distinct from false, because "we have not looked" and "we looked and it is down" are
        // different claims and collapsing them would overstate what the tree knows.
        crew: crew(),
        canopy: CANOPY.map(([slug, label]) => {
          const h = health[slug];
          return { id: 'scape-' + slug, label, route: '/' + slug + '/',
            alive: h ? h.alive : null, status: h ? h.status : null,
            checkedAt: h ? new Date(h.at).toISOString() : null };
        }),
        leaves: byAnatomy.leaves, seeds: byAnatomy.seeds, rings: byAnatomy.rings,
        fruits: (byAnatomy.fruits || []).concat(fruitSkills),
        tributaries: [
          { id: 'trib-attention', label: '💧 attention (waters)', flow: waters },
          { id: 'trib-care', label: '🙏 care (kind hands)', flow: Object.keys(hands).length },
          { id: 'trib-craft', label: '🔨 craft (skill casts)', flow: casts },
          { id: 'trib-presence', label: '👣 presence (quest presses)', flow: presses },
        ],
      },
      counts: {
        roots: 4, trunk: 5, canopy: CANOPY.length,
        canopyAlive: CANOPY.filter(([slug]) => health[slug] && health[slug].alive).length,
        canopyDown: CANOPY.filter(([slug]) => health[slug] && !health[slug].alive).map(([slug]) => slug),
        seeds: byAnatomy.seeds.length, leaves: byAnatomy.leaves.length,
        rings: byAnatomy.rings.length, fruits: (byAnatomy.fruits || []).length + fruitSkills.length,
        tributaries: 4,
      },
      law: 'the tree is the data structure: roots feed the trunk, the trunk carries sap to the canopy, leaves catch attention, seeds wait, fruits carry their memory, rings never shed, tributaries flow and never hoard',
    };
  }

  app.get('/api/tree', (req, res) => {
    if (cache && Date.now() - at < 60000) return res.json(cache);
    cache = build(); at = Date.now();
    res.json(cache);
  });
};
