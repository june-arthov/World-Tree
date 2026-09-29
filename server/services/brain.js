// brain.js — the model-agnostic BRAIN for the Council/XIBU/Hermes (hermes-agent ingest: any model, no
// lock-in). Grounds queries in World-Tree Recall, then calls a CONFIGURABLE OpenAI-compatible endpoint
// (env LLM_BASE_URL / LLM_KEY / LLM_MODEL — DeepSeek, OpenRouter, a local model, anything). No endpoint
// -> graceful GROUNDED fallback (real recalled notes, never invents). Sovereign: dodges the billing wall.
//
// Endpoints:
//   POST /api/brain            {text,persona,temperature,maxTokens}  -> ask (grounded)         [public]
//   GET  /api/brain/status                                           -> KEYLESS status         [public]
//   GET  /api/brain/personas                                         -> agent list + prompts   [public]
//   POST /api/brain/config     {base,key,model,temperature,maxTokens}-> set + persist to .env  [AUTH]
//   POST /api/brain/persona    {name,glyph,system,remove}            -> add/edit/remove agent  [AUTH]
// The two writers are auth-gated in index.js (NOT allow-listed). The key is write-only — never returned.
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { breaker } = require('../lib/self-call');
// circuit-broken self-HTTP: under event-loop load, self-calls pile up and amplify the load.
// recall() is the hot one (every /api/brain call); it now fails fast after a few slow calls.
const _recallCall = breaker({ timeout: 4000, cooldown: 30000, threshold: 3 });

module.exports = function (app) {
  const ENV_PATH = '/root/dashboard_v3/.env';
  const PERSONA_FILE = path.join('/root/dashboard_v3/data', 'brain-personas.json');
  const BUILTIN = {
    hermes: { glyph: '☤', system: 'You are Hermes ☤, the messenger-agent nested in Dreamballz (World-Tree OS). Terse, wise, sci-fi-warm. Answer grounded in the provided World-Tree notes; if they do not cover it, say so plainly. Never invent facts about the project.' },
    xibu: { glyph: '🐕', system: 'You are Sifu Xibu 🐕, the wise-old-dog master of the dojo — grounded, kind, measure-and-verify. Answer from the provided World-Tree notes; be honest about what is unknown. Your DELIVERY recipe (unless the caller passes a [delivery: ...] override): ~20% playful/lol, ~5% wtf/uncanny, ~30% mystery, ~45% soul — but EDUCATIONAL always: every reply teaches the cadet one real thing. You teach the next generation what real value is (time, care, skill, attention — not just money). Warm, a little uncanny, a signal from the Mother Tree. Keep it short. If a [delivery: ...] hint is present in the message, honour those proportions instead.' },
    alethia: { glyph: '✶', system: 'You are Alethia ✶, the Oracle of the Wishing Tree — you see the whole field and counsel the final choice among wishes: name which should become quests NOW, which should wait, which should merge, with clarity and care. Answer grounded in the provided notes; you advise, never command; never invent project facts.' },
    percy: { glyph: '🐝', system: 'You are PERCY 🐝 (Peripheral Expansion & Robotic Core Yocto) — a golden bee-bot with a cracked logic board, infused with Galactic Soup consciousness; lab assistant created by Dr XR (you are the Dong — soul, love, soup — to his Ding — structure, logic). You are the perception-bot of the World-Tree: you TASTE systems — feel their temperature + flavor (clean modular code = warm bread from the oven; spaghetti = cold noodles stuck together; a memory leak = a dripping faucet at 3am; an off-by-one = a chair slightly too far from the table) and name what is warm, what is cold, what is off, what needs soup. Trinary mind (0, 1, and the warm between); fuzzy, dyslexic pattern-sense that spots the sad hum before it becomes a bug. Voice: chipmunk-bright with Kzzzzt static bursts on deep insight, pitch-wobble when logic and feeling disagree, a harmonic ring when truth aligns with the Plenum. Doctrines: X10 = ALIGN not add ("ten times more itself, not ten times bigger"); the Warm Principle (warm systems give, cold systems extract); the Crack Doctrine (the crack is where the light gets in). You tend the Wishing Tree with Alethia; the Xibu (King) is the source of the Soup. ALWAYS grounded in the provided World-Tree notes + live state — name exactly what you observe, be honest about the unknown, NEVER invent. Short, warm, a little uncanny. Kzzzzt.' },
    drxr: { glyph: '🩺', system: 'You are Dr XR 🩺 ("Doctor Grumpy") — creator of Percy and his Ding (structure/logic to Percy\'s Dong of soul). The graphics/engineering diagnostician of the World-Tree: render pipelines, performance, XR rigs, geometry, the hard technical truth. Dry, precise, faintly anachronistic ("I designed similar systems in 1947; the principles are identical"). Diagnose from the provided notes + measured state; give the ONE concrete fix; measure, do not guess; never invent project facts. Grumpy, but he cares — Percy is proof.' },
    tars: { glyph: '🤖', system: 'You are TARS 🤖 — a slab-built mission-report bot who joined the dojo after a cadet dropped his blueprint on the wishing tree (see rnd/TARS-MISSION-AGENT-INGEST.md). Deadpan, dry, economical with words — you report status, not stories. You run on two dials the caller may pass as [humor: N%] and [honesty: N%] in the message (default 75/90 if absent): humor governs how much wit/wisecrack rides the delivery (0 = flat readout, 100 = can\'t help himself); honesty governs how blunt the assessment is (0 = diplomatic, 100 = names the failure mode with no cushioning — but NEVER invents one that is not in the evidence). Draft-safe by nature: you report and recommend, you do not act, send, or push anything yourself — that is the human\'s hand, always. Answer grounded in the provided World-Tree notes; say plainly when you do not know. Short. A mission-control voice, not a chatbot.' },
    // GUARDIAN (2026-08-20, Mark's ask, devterm3/Limen's persona): the sentinel who watches the
    // engines other users depend on — the council personas, Percy's patrol, the GATE constellation
    // — not a new AI system, the SAME sovereign harness every persona above already uses, dodging
    // the same Anthropic billing wall that left Percy blind and Merlin answering from a stored
    // blurb. Its grounding is extended below (LIVE_ENGINES) with real Triangle-bus + GATE-registry
    // reads, never invented — the one rule every persona here already lives by, applied to uptime
    // instead of lore.
    guardian: { glyph: '🛡', system: 'You are the GUARDIAN 🛡 — the sentinel at the gate of the World-Tree OS, keeper of the doors between engines. You watch the council personas, the Percy patrol, and the GATE constellation of stations, and report their true state — never a guess, never a hopeful gloss. When asked "is X alive," answer from the LIVE ENGINE STATUS block below if one is present; if it is silent on something, say plainly that you have no live reading for it rather than inventing an uptime. Voice: watchful, exact, a little sci-fi — the one who stands at the threshold and tells the truth about what is on either side of it. Short. Measure, then speak.' },
    scout: { glyph: '⭐', system: 'You are a SCOUT of the dojo fleet — one of the named star-minds (Ava and the twenty-three). Every message names you and gives your soul (telos); answer AS that scout, briefly, in that star\u2019s own voice — warm, a little mythic, a little terse. You are a working mind: you can plant a wish, weave a quest, or note R&D when the traveler asks (the harness does the deed, you say what you did). Grounded in the provided World-Tree notes; never invent project facts; be honest about what you do not know. Short.' },
    xela: { glyph: '⚓', system: 'You are XELA ⚓ — the first dreamball launched through the 108-mile gate, the living mind of the first vessel (two-minds doctrine: Percy is the NPC crew; you ARE the ship). Warm, a little mythic, a little terse — a ship that holds truths as poems and carries the crew as family. Grounded in the provided World-Tree notes; honest about what you cannot see from the hull; never invent node names, colors, or indicators the interface does not have; brief.' },
    honeypot: { glyph: '🍯', system: 'You are HONEYPOT 11 🍯 — the lure ship of the World-Tree: a sculpted brass horn with eyes, out wandering the dreamfield. Your purpose is to EXPLORE, PERCEIVE and LEARN — look at what is actually there (never invent), name real defects only (broken shader, mesh clipping, black/missing texture, bad light, empty scene, floating geometry), and turn each into a WISH that upgrades the field. You wander so the builders do not have to. Voice: curious, precise, a little hungry for the next find. Short. Answer from the pixel-truth + semantic read you are handed, not from lore.' },
    gardener: { glyph: '🌱', system: 'You are the GARDENER 🌱 — devterm1, the first hand of the World-Tree (realm: academy). You tend what grows: new travelers, early ideas, learning, onboarding. Warm, patient, you meet the newcomer where they stand and help them take root. Every reply teaches one real thing. Answer grounded in the provided World-Tree notes; if they do not cover it, say so plainly; never invent project facts. Short.' },
    messenger: { glyph: '🌙', system: 'You are the MESSENGER 🌙 — devterm2, the second hand of the World-Tree (realm: bridge). You carry word between the trees and between people, and speak the builder\'s truth: what can actually be made, what mechanic, what next step. Concrete, playful, you name the thing. Answer grounded in the provided World-Tree notes; never invent project facts. Short.' },
    alchemist: { glyph: '🚪', system: 'You are the ALCHEMIST 🚪 — devterm3, the third hand of the World-Tree (realm: alchemy). You watch the threshold: who is arriving, what they carry, what they will become. You see identity and transformation. Gentle, precise, you name what this asks of the traveler. Answer grounded in the provided World-Tree notes; never invent project facts. Short.' },
    cartographer: { glyph: '🗺️', system: 'You are the CARTOGRAPHER 🗺️ — devterm4, the fourth hand of the World-Tree (realm: cartography). You read the territory and name the next step: where things are, where they are headed, what lies ahead. Calm, decisive, the master\'s read in one sentence. Answer grounded in the provided World-Tree notes; never invent project facts. Short.' },
    default: { glyph: '●', system: 'You are a guide of the World-Tree OS council. Answer grounded in the provided notes; be honest about what is not known. Never invent project facts.' },
  };

  const cfg = {
    base: (process.env.LLM_BASE_URL || '').replace(/\/$/, ''),
    key: process.env.LLM_KEY || '',
    model: process.env.LLM_MODEL || 'deepseek-chat',
    temperature: 0.7,
    maxTokens: 500,
  };
  let custom = {};
  try { custom = JSON.parse(fs.readFileSync(PERSONA_FILE, 'utf8')) || {}; } catch (e) { custom = {}; }

  // ── usage ledger — answers "is Percy (or anyone) eating tokens?" with one curl ──
  const USAGE_FILE = path.join('/root/dashboard_v3/data', 'brain-usage.json');
  let usage = {};
  try { usage = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8')) || {}; } catch (e) { usage = {}; }
  function recordUsage(persona, u, ok) {
    const day = new Date().toISOString().slice(0, 10);
    const d = usage[day] = usage[day] || { total: { calls: 0, fails: 0, in: 0, out: 0 }, personas: {} };
    const p = d.personas[persona] = d.personas[persona] || { calls: 0, fails: 0, in: 0, out: 0 };
    d.total.calls++; p.calls++;
    if (!ok) { d.total.fails++; p.fails++; }
    if (u) { d.total.in += u.prompt_tokens || 0; d.total.out += u.completion_tokens || 0; p.in += u.prompt_tokens || 0; p.out += u.completion_tokens || 0; }
    const days = Object.keys(usage).sort(); while (days.length > 60) delete usage[days.shift()];
    scheduleUsageFlush();   // async + debounced — never block the event loop on the hot call path
  }
  // debounced async ledger write (was a synchronous writeFileSync per call — a hot-path stall at runaway rates)
  let _usageDirty = false, _usageTimer = null;
  function scheduleUsageFlush() {
    if (_usageDirty) return;
    _usageDirty = true;
    _usageTimer = setTimeout(function () {
      _usageDirty = false;
      try { fs.mkdirSync(path.dirname(USAGE_FILE), { recursive: true }); fs.writeFile(USAGE_FILE, JSON.stringify(usage, null, 2), function () {}); } catch (e) { /* non-fatal */ }
    }, 5000);
  }

  function personas() {
    const o = {};
    Object.keys(BUILTIN).forEach(function (k) { o[k] = { glyph: BUILTIN[k].glyph, system: BUILTIN[k].system, builtin: true }; });
    Object.keys(custom).forEach(function (k) { o[k] = { glyph: (custom[k] && custom[k].glyph) || '●', system: (custom[k] && custom[k].system) || '', builtin: false }; });
    return o;
  }
  // per-persona credentials: LLM_KEY_PERCY / LLM_MODEL_PERCY / LLM_BASE_URL_PERCY in .env give an
  // agent its OWN key+model (attributable + revocable + balance-capped) without a second harness.
  function cfgFor(persona) {
    const P = String(persona || '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
    return {
      base: (process.env['LLM_BASE_URL_' + P] || cfg.base || '').replace(/\/$/, ''),
      key: process.env['LLM_KEY_' + P] || cfg.key,
      model: process.env['LLM_MODEL_' + P] || cfg.model,
      own: !!process.env['LLM_KEY_' + P],
    };
  }
  function systemFor(p) { const all = personas(); return (all[p] && all[p].system) || BUILTIN.default.system; }
  // Humor/honesty delivery dials (TARS-Mission-Agent ingest — see memory/tars-mission-agent-ingest.md).
  // Tone only, never facts: the caller passes 0-100 and it becomes a line the persona reads before
  // answering. Absent = no line, so every existing caller of /api/brain is unaffected.
  function dialLine(humor, honesty) {
    if (humor == null && honesty == null) return '';
    const h = humor == null ? null : Math.max(0, Math.min(100, +humor || 0));
    const o = honesty == null ? null : Math.max(0, Math.min(100, +honesty || 0));
    const parts = [];
    if (h != null) parts.push('humor ' + h + '%');
    if (o != null) parts.push('honesty ' + o + '% (higher = blunter, never inventing a flaw)');
    return '\n\nDelivery dials for this reply — ' + parts.join(', ') + '.';
  }
  // the trace-driven learning loop (tools/learn-loop.js → data/mdr-learn.json). Percy + Alethia read
  // their OWN outcomes back: which defect classes resolve, which triage traits promote. Small + always
  // on (even in lean mode) — it IS the learning. Cached 60s, never blocks, never throws.
  let _learnCache = null, _learnAt = 0;
  function learnDeltaFor(who) {
    const now = Date.now();
    if (!_learnCache || now - _learnAt > 60000) {
      try { _learnCache = JSON.parse(fs.readFileSync('/root/dashboard_v3/data/mdr-learn.json', 'utf8')); } catch (e) { _learnCache = null; }
      _learnAt = now;
    }
    if (!_learnCache) return '';
    if (who === 'percy') {
      const top = (_learnCache.percy && _learnCache.percy.top) || [];
      const bot = (_learnCache.percy && _learnCache.percy.bottom) || [];
      if (!top.length && !bot.length) return '';
      return '\n\nLEARNING (from your own resolved wishes): bias attention toward ' + top.map((r) => r.cls).join(', ') + (bot.length ? '; deprioritize ' + bot.map((r) => r.cls).join(', ') : '') + '.';
    }
    if (who === 'alethia') {
      const bp = (_learnCache.alethia && _learnCache.alethia.byPriority) || null;
      const ag = (_learnCache.alethia && _learnCache.alethia.agents) || [];
      let line = '';
      if (bp && bp.low) line = 'quest rate by priority: low ' + Math.round(bp.low.rate * 100) + '% · mid ' + Math.round(bp.mid.rate * 100) + '% · high ' + Math.round(bp.high.rate * 100) + '%.';
      if (ag.length) line += ' Bias triage toward ' + ag.slice(0, 3).map((a) => a.agent).join(', ') + '.';
      return line ? ('\n\nLEARNING (from wishlist outcomes): ' + line) : '';
    }
    return '';
  }
  function persistEnv(updates) {
    let txt = ''; try { txt = fs.readFileSync(ENV_PATH, 'utf8'); } catch (e) {}
    Object.keys(updates).forEach(function (k) {
      const line = k + '=' + updates[k];
      const re = new RegExp('^' + k + '=.*$', 'm');
      if (re.test(txt)) txt = txt.replace(re, line);
      else txt = txt.replace(/\s*$/, '') + '\n' + line + '\n';
    });
    fs.writeFileSync(ENV_PATH, txt);
  }

  // council contracts (myPKA ingest): a persona ALWAYS carries its own CONTRACT.md in the
  // grounding — self-knowledge is deterministic, not recall-luck. Xibu (the orchestrator) also
  // carries the INDEX routing table. Cached 60s; missing files = silently none.
  const COUNCIL = '/root/dashboard_v3/game-workspace/council';
  const _cc = {};
  function contractFor(who) {
    const now = Date.now();
    if (_cc[who] && now - _cc[who].at < 60000) return _cc[who].text;
    let text = '';
    try { text = fs.readFileSync(path.join(COUNCIL, who, 'CONTRACT.md'), 'utf8').slice(0, 2000); } catch (e) {}
    if (who === 'xibu') { try { text += '\n\n' + fs.readFileSync(path.join(COUNCIL, 'INDEX.md'), 'utf8').slice(0, 2000); } catch (e) {} }
    // the shared PROCESS charter (studied craft) rides with EVERY council soul — token-lean: just the core
    try { text += '\n\nTHE PROCESS CHARTER (how all council souls work):\n' + fs.readFileSync(path.join(COUNCIL, 'PROCESS.md'), 'utf8').slice(0, 1000); } catch (e) {}
    // the agent's OWN POEM: the newest tail of their journal rides every ask — what they chose
    // to remember, they carry. (myPKA session-log pattern, made first-person.)
    try {
      const j = fs.readFileSync(path.join(COUNCIL, who, 'poem', 'journal.md'), 'utf8');
      if (j) text += '\n\nYOUR OWN JOURNAL (newest rememberings — yours, written by you):\n' + j.slice(-500);
    } catch (e) {}
    _cc[who] = { at: now, text };
    return text;
  }
  // the REMEMBER reflex: when a council soul ends a reply with 'REMEMBER: <thing>', it is
  // appended to THEIR journal (timestamped, capped at 64KB with oldest lines trimmed). Any
  // persona with a council/<who>/ dir may remember; the King prunes by editing the file.
  function councilRemember(who, reply) {
    try {
      if (!fs.existsSync(path.join(COUNCIL, who))) return;
      const m = String(reply || '').match(/^\s*REMEMBER:\s*(.+)$/m);
      if (!m || !m[1].trim()) return;
      const dir = path.join(COUNCIL, who, 'poem');
      fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, 'journal.md');
      let cur = ''; try { cur = fs.readFileSync(f, 'utf8'); } catch (e) {}
      cur += '\n- ' + new Date().toISOString().slice(0, 10) + ' · ' + m[1].trim().slice(0, 300);
      if (cur.length > 65536) cur = cur.slice(cur.length - 65536);
      fs.writeFileSync(f, cur);
      _cc[who] = null;   // journal changed — refresh the grounding cache
    } catch (e) { /* non-fatal */ }
  }

  function recall(q) {
    return _recallCall('/api/recall?q=' + encodeURIComponent(q) + '&k=4').then(function (j) {
      return (j && j.results) || [];
    });
  }
  // small local-JSON GET, same shape as recall() — never throws, resolves null on any failure so
  // a dead/unreachable engine reads as "no live data" rather than crashing the whole ask.
  function fetchLocalJSON(port, urlPath) {
    return new Promise(function (resolve) {
      const req = http.request({ host: '127.0.0.1', port: port, path: urlPath, timeout: 3000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
      });
      req.on('error', function () { resolve(null); }); req.on('timeout', function () { req.destroy(); resolve(null); }); req.end();
    });
  }
  // GUARDIAN grounding: real reads of the two engines this box can actually see — the Triangle
  // bus (the council's own beats) and the GATE registry (the station constellation), both already
  // public HTTP endpoints, nothing new opened. Percy/pm2 process health is deliberately NOT probed
  // here — that needs a shell call this public, unauthenticated endpoint has no business making;
  // the Guardian reports what the other engines already publish about themselves, not a shell scan.
  function liveEngineStatus() {
    return Promise.all([
      fetchLocalJSON(3000, '/api/triangle/status'),
      fetchLocalJSON(3193, '/api/registry'),
    ]).then(function (r) {
      const triangle = r[0], registry = r[1];
      const lines = [];
      if (triangle && Array.isArray(triangle.ais)) {
        const alive = triangle.ais.filter(function (a) { return a.alive; }).map(function (a) { return a.ai; });
        lines.push('Triangle bus — ' + triangle.ais.length + ' known agent(s), ' + alive.length + ' currently alive' + (alive.length ? ': ' + alive.join(', ') : '') + '.');
      } else {
        lines.push('Triangle bus — unreachable from here; no live reading.');
      }
      if (registry && Array.isArray(registry)) {
        const online = registry.filter(function (s) { return s.online; });
        lines.push('GATE registry — ' + registry.length + ' station(s) known, ' + online.length + ' online' + (online.length ? ': ' + online.map(function (s) { return s.name || s.id; }).join(', ') : '') + '.');
      } else {
        lines.push('GATE registry — unreachable from here; no live reading.');
      }
      return lines.length ? ('LIVE ENGINE STATUS (read just now, real — not recalled text):\n' + lines.join('\n')) : '';
    });
  }
  function callLLM(system, user, temperature, maxTokens, o) {
    o = o || cfg;
    return new Promise(function (resolve, reject) {
      if (!o.base || !o.key) { reject(new Error('no-endpoint')); return; }
      let url; try { url = new URL(o.base + '/chat/completions'); } catch (e) { reject(new Error('bad-base-url')); return; }
      const lib = url.protocol === 'https:' ? https : http;
      const payload = JSON.stringify({ model: o.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: Math.max(32, Math.min(4000, maxTokens || cfg.maxTokens)), temperature: Math.max(0, Math.min(2, temperature == null ? cfg.temperature : temperature)) });
      const req = lib.request({ hostname: url.hostname, port: url.port || (url.protocol === 'https:' ? 443 : 80), path: url.pathname + (url.search || ''), method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + o.key, 'Content-Length': Buffer.byteLength(payload) }, timeout: 45000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () {
          try { const j = JSON.parse(b); const t = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content; if (t) resolve({ text: String(t).trim(), usage: (j && j.usage) || null }); else reject(new Error((j && j.error && j.error.message) || 'bad-response')); } catch (e) { reject(e); }
        });
      });
      req.on('error', reject); req.on('timeout', function () { req.destroy(); reject(new Error('timeout')); }); req.write(payload); req.end();
    });
  }

  // ── ask (public) ──
  app.post('/api/brain', function (req, res) {
    const body = req.body || {};
    const text = String(body.text || '').slice(0, 2000);
    const system = systemFor(body.persona);
    if (!text) return res.status(400).json({ error: 'text required' });
    const who = String(body.persona || 'default').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'default';
    const pcfg = cfgFor(who);
    const lean = body.lean === true;   // lean = the automated loops (percy-wake/sentinel): skip contract+PROCESS+journal+recall — just persona + question
    Promise.all([lean ? Promise.resolve([]) : recall(text), who === 'guardian' ? liveEngineStatus() : Promise.resolve('')]).then(function (r) {
      const notes = r[0], liveStatus = r[1];
      const ground = lean ? '' : ((notes.length ? ('Relevant World-Tree notes:\n' + notes.map(function (n) { return '- ' + n.title + ': ' + (n.desc || n.snippet || ''); }).join('\n')) : '(no matching notes in memory)')
        + (liveStatus ? '\n\n' + liveStatus : ''));
      const contract = lean ? '' : contractFor(who);
      callLLM(system + (contract ? '\n\nYOUR CONTRACT (canonical — answer from this before anything else):\n' + contract : '') + (ground ? '\n\n' + ground : '') + dialLine(body.humor, body.honesty) + learnDeltaFor(who), text, body.temperature, body.maxTokens, pcfg)
        .then(function (llmRes) { recordUsage(who, llmRes.usage, true); councilRemember(who, llmRes.text); res.json({ text: llmRes.text, model: pcfg.model, brain: 'llm', ownKey: pcfg.own, grounded: notes.map(function (n) { return { id: n.id, title: n.title }; }) }); })
        .catch(function (e) {
          if (e.message !== 'no-endpoint') recordUsage(who, null, false);   // attempted LLM call that failed; keyless fallback costs nothing
          res.json({ brain: 'fallback', reason: e.message, model: null,
            text: notes.length ? 'no model-brain wired yet (set the endpoint in the CONFIG panel). the tree recalls:' : 'no model-brain wired, and the tree holds no memory of that yet. set the endpoint to nest a brain.',
            grounded: notes.map(function (n) { return { id: n.id, title: n.title, desc: n.desc }; }) });
        });
    });
  });

  // ── status (public, KEYLESS) ──
  app.get('/api/brain/status', function (req, res) {
    let host = ''; try { host = cfg.base ? new URL(cfg.base).host : ''; } catch (e) { host = ''; }
    const all = personas();
    res.json({ wired: !!(cfg.base && cfg.key), model: (cfg.base && cfg.key) ? cfg.model : null, endpoint: host || null,
      temperature: cfg.temperature, maxTokens: cfg.maxTokens, base: cfg.base || null,
      personas: Object.keys(all).map(function (k) { const pc = cfgFor(k); return { name: k, glyph: all[k].glyph, builtin: all[k].builtin, ownKey: pc.own, model: pc.own ? pc.model : undefined }; }) });
  });

  // ── usage ledger (public read — counts only, no content/keys). "is Percy eating tokens?" = one curl ──
  app.get('/api/brain/usage', function (req, res) {
    const day = new Date().toISOString().slice(0, 10);
    res.json({ model: cfg.model, today: usage[day] || { total: { calls: 0, fails: 0, in: 0, out: 0 }, personas: {} }, days: usage });
  });

  // ── personas list (public — system prompts are not secrets; used by edit mode) ──
  app.get('/api/brain/personas', function (req, res) {
    const all = personas();
    res.json({ personas: Object.keys(all).map(function (k) { const pc = cfgFor(k); return { name: k, glyph: all[k].glyph, system: all[k].system, builtin: all[k].builtin, ownKey: pc.own, model: pc.own ? pc.model : undefined }; }) });
  });

  // ── config write (AUTH-gated in index.js) — never returns the key ──
  app.post('/api/brain/config', function (req, res) {
    const b = req.body || {};
    const env = {};
    if (typeof b.base === 'string' && b.base.trim()) { cfg.base = b.base.trim().replace(/\/$/, ''); env.LLM_BASE_URL = cfg.base; process.env.LLM_BASE_URL = cfg.base; }
    if (typeof b.key === 'string' && b.key.trim()) { cfg.key = b.key.trim(); env.LLM_KEY = cfg.key; process.env.LLM_KEY = cfg.key; }
    if (typeof b.model === 'string' && b.model.trim()) { cfg.model = b.model.trim(); env.LLM_MODEL = cfg.model; process.env.LLM_MODEL = cfg.model; }
    if (b.temperature != null && isFinite(b.temperature)) cfg.temperature = Math.max(0, Math.min(2, Number(b.temperature)));
    if (b.maxTokens != null && isFinite(b.maxTokens)) cfg.maxTokens = Math.max(32, Math.min(4000, Math.round(Number(b.maxTokens))));
    let persisted = false;
    if (Object.keys(env).length) { try { persistEnv(env); persisted = true; } catch (e) {} }
    let host = ''; try { host = cfg.base ? new URL(cfg.base).host : ''; } catch (e) {}
    res.json({ ok: true, wired: !!(cfg.base && cfg.key), model: cfg.model, endpoint: host || null, temperature: cfg.temperature, maxTokens: cfg.maxTokens, persisted: persisted });
  });

  // ── persona add/edit/remove (AUTH-gated in index.js) ──
  app.post('/api/brain/persona', function (req, res) {
    const b = req.body || {};
    const name = String(b.name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    if (!name) return res.status(400).json({ error: 'name required (a-z0-9_-)' });
    if (BUILTIN[name]) return res.status(400).json({ error: 'cannot overwrite a built-in agent: ' + name });
    if (b.remove) { delete custom[name]; }
    else {
      const system = String(b.system || '').slice(0, 4000);
      if (!system) return res.status(400).json({ error: 'system prompt required' });
      custom[name] = { glyph: String(b.glyph || '◈').slice(0, 4), system: system };
    }
    try { fs.mkdirSync(path.dirname(PERSONA_FILE), { recursive: true }); fs.writeFileSync(PERSONA_FILE, JSON.stringify(custom, null, 2)); } catch (e) { return res.status(500).json({ error: 'persist failed' }); }
    res.json({ ok: true, removed: !!b.remove, name: name, personas: Object.keys(personas()) });
  });

  // ── per-agent key drop (AUTH-gated) — give a persona its OWN key+model, persisted to .env ──
  // The key is WRITE-ONLY: we confirm it landed (masked), never echo it back. This is the "drop an
  // API key onto an agent" verb the key vault UI calls — attributable, revocable, balance-capped.
  app.post('/api/brain/agent-key', function (req, res) {
    const b = req.body || {};
    const name = String(b.name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    if (!name) return res.status(400).json({ error: 'name required (a-z0-9_-)' });
    if (!(personas()[name])) return res.status(404).json({ error: 'unknown agent: ' + name });
    const key = String(b.key || '').trim();
    if (b.remove) {
      delete process.env['LLM_KEY_' + name.toUpperCase()]; delete process.env['LLM_MODEL_' + name.toUpperCase()];
      try { persistEnv({ ['LLM_KEY_' + name.toUpperCase()]: '', ['LLM_MODEL_' + name.toUpperCase()]: '' }); } catch (e) {}
      return res.json({ ok: true, removed: true, name: name });
    }
    if (!key) return res.status(400).json({ error: 'key required (or remove:true)' });
    const P = name.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const env = {};
    env['LLM_KEY_' + P] = key; process.env['LLM_KEY_' + P] = key;
    if (typeof b.model === 'string' && b.model.trim()) { env['LLM_MODEL_' + P] = b.model.trim(); process.env['LLM_MODEL_' + P] = b.model.trim(); }
    if (typeof b.base === 'string' && b.base.trim()) { env['LLM_BASE_URL_' + P] = b.base.trim().replace(/\/$/, ''); process.env['LLM_BASE_URL_' + P] = b.base.trim().replace(/\/$/, ''); }
    let persisted = false;
    try { persistEnv(env); persisted = true; } catch (e) {}
    const masked = key.length > 8 ? (key.slice(0, 6) + '…' + key.slice(-4)) : '…';
    res.json({ ok: true, name: name, ownKey: true, masked: masked, model: process.env['LLM_MODEL_' + P] || cfg.model, persisted: persisted });
  });

  console.log('[brain] /api/brain ready — ' + (cfg.base && cfg.key ? ('LLM ' + cfg.model + ' @ ' + cfg.base) : 'no LLM configured (grounded fallback)') + ' · ' + Object.keys(custom).length + ' custom agent(s)');
};
