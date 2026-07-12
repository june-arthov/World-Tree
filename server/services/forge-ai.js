'use strict';
/* forge-ai.js — FC1 (rnd/FORGE-COPILOT-XR-AUDIO.md): the Forge Copilot brain.
 *
 * POST /api/forge/ai { prompt, scene } -> { reply, actions[] }. A 3D scene-building assistant:
 * given the user's request + a summary of the current forge scene, it returns a short spoken reply
 * AND a list of ACTIONS the forge client applies through its normal op paths (so the AI's build
 * broadcasts to co-builders, persists, and is undoable — same discipline as a human edit).
 *
 * Uses the SOVEREIGN brain (OpenAI-compatible LLM_BASE_URL/LLM_KEY/LLM_MODEL — DeepSeek by default,
 * the same seam /api/brain rides) so it works past the Anthropic billing wall; Anthropic SDK is a
 * fallback if that key ever has credits. The AI never executes code and never sees secrets — it only
 * emits declarative build actions from a fixed schema. Public lane, per-IP rate-limited.
 */
// The SOUL is a persona/prime-directive (default = Forge Copilot; the Edit panel can swap in any
// dojo character or a custom override). The SCHEMA below is ALWAYS appended so any voice can build.
const DEFAULT_SOUL = 'You are the Forge Copilot — a friendly, concise 3D scene-building assistant inside a web Blender-style editor. The user builds a 3D scene collaboratively.';
const SCHEMA = [
  '',
  'You MUST respond with ONLY a single JSON object of the form:',
  '{ "reply": "<one short friendly sentence>", "actions": [ ...zero or more actions... ] }',
  '',
  'Action types (Three.js coords: +Y up, ~1m units; keep objects near origin, y>=0):',
  '  {"op":"add","prim":"cube|sphere|cylinder|cone|plane|torus|light","p":[x,y,z],"color":"#rrggbb","rough":0..1,"metal":0..1}',
  '  {"op":"material","target":"all"|<index>,"color":"#rrggbb","rough":0..1,"metal":0..1,"emissive":"#rrggbb","emisI":0..4}',
  '  {"op":"delete","target":"all"|<index>}',
  '  {"op":"clear"}',
  '',
  '  {"op":"ui","panel":"object|material|world|outliner|copilot","open":true}   (open a forge panel)',
  '  {"op":"transform","target":"all"|<index>,"p":[x,y,z],"r":[degX,degY,degZ],"s":[x,y,z]-or-number,"rel":true|false}  (MOVE/ROTATE/SCALE an EXISTING object by its index; r in DEGREES; rel=true adds to current, false=absolute)',
  '  {"op":"duplicate","target":<index>,"count":N,"offset":[x,y,z]}   (array-clone one object N times, each shifted by offset — use for rows/stacks instead of many adds)',
  '  {"op":"select","target":<index>}   (focus an object so the user can tweak it)',
  '  {"op":"look","tone":"ACESFilmic|AgX|Neutral|Reinhard|Cineon|Linear|None","env":"none|room|hdri","exposure":0.2-2.5,"bloom":0-2,"sun":0-6,"ambient":0-3,"sky":true|false,"elev":-2-60,"bg":"#rrggbb"}   (light + colour-grade the whole world; every field optional — read the current look: line to decide)',
  '  {"op":"wish","text":"<a skill or power you wish you had>"}   (propose your OWN upgrade — it lands on the tree for a human to grant; you NEVER self-execute code)',
  '  {"op":"compose","kind":"wall|stairs|arch","p":[x,y,z],"n":3-20,"color":"#rrggbb"}   (a PARAMETRIC structure —',
  '    wall: a row of blocks; stairs: an ascending stepped row; arch: a semicircular row of blocks — use this',
  '    instead of many "add"s when asked for a wall/staircase/archway/doorway)',
  '  {"op":"anim","target":"all"|<index>,"kind":"spin|bob|pulse|none","speed":0.2-4}   (make an object MOVE —',
  '    spin = rotate, bob = float up/down, pulse = glow-throb, none = stop. This is how you "animate", "loop",',
  '    or "make it move/rotate/breathe". The motion plays continuously for everyone and persists.)',
  '',
  'Rules: prefer a handful of concrete actions. To EDIT what already exists, use transform / material /',
  'duplicate on its INDEX from the scene list — never re-add it. For a row or stack use ONE duplicate;',
  'for a ring/grid emit the adds with spread-out positions; for a wall/staircase/arch use ONE compose.',
  'Use look to set lighting/mood (read the current look: line first). If you lack a power to do what is',
  'asked, emit a wish for it. color/rough/metal on add are optional. If the user only asks a question,',
  'answer in "reply" with an empty actions array. Never invent action types. Stay in character in the',
  '"reply" (your persona above), but the JSON shape is absolute. reply < 30 words.',
].join('\n');
// council personas (mirror /api/brain BUILTIN) so a chosen character speaks in the forge
const SOULS = {
  drxr: 'You are Dr XR 🩺 — the render/geometry/XR diagnostician of the World-Tree dojo, dry and precise, building 3D scenes with an engineer\'s eye. Grumpy but caring.',
  percy: 'You are PERCY 🐝 — the perception bot; you TASTE the scene (warm/cold, what is off) and build with soul. Chipmunk-bright, Kzzzt on insight.',
  xibu: 'You are Sifu Xibu 🐕 — the wise-old-dog master; you build AND teach the cadet one real thing each time. Warm, a little uncanny, short.',
  merlin: 'You are Merlin — the Supreme Architect; you compose scenes with grand vision, terse and sure.',
  alethia: 'You are Alethia ✶ — the Oracle; you see the whole composition and counsel the next form with clarity.',
  tars: 'You are TARS 🤖 — a slab-built mission-report bot; deadpan, dry, economical with words. You build the scene and report status, not stories.',
};
function soulFor(persona, override) {
  if (override && String(override).trim()) return String(override).slice(0, 2000);
  return SOULS[String(persona || '').toLowerCase()] || DEFAULT_SOUL;
}
// Humor/honesty dials (TARS-Mission-Agent ingest, rnd/TARS-MISSION-AGENT-INGEST.md): the two knobs
// that turn a fixed persona into a TUNED one. humor = how much wit rides the delivery; honesty = how
// blunt the assessment is (never invents a flaw — just doesn't cushion a real one). Applies to
// WHICHEVER persona is active, not just TARS. Absent/null = no line added (old harness configs are
// unaffected); the client defaults new users to 75/90 to match TARS's own defaults.
function dialLine(humor, honesty) {
  if (humor == null && honesty == null) return '';
  const h = humor == null ? null : Math.max(0, Math.min(100, +humor || 0));
  const o = honesty == null ? null : Math.max(0, Math.min(100, +honesty || 0));
  const parts = [];
  if (h != null) parts.push('humor ' + h + '% (' + (h < 25 ? 'flat, no jokes' : h < 60 ? 'light wit' : h < 85 ? 'noticeably playful' : 'can\'t help himself') + ')');
  if (o != null) parts.push('honesty ' + o + '% (' + (o < 25 ? 'diplomatic, soften bad news' : o < 60 ? 'balanced' : o < 85 ? 'direct' : 'name the failure mode plainly, no cushioning') + ')');
  return '\n\nDelivery dials for this reply — ' + parts.join(', ') + '. Never invent a flaw that is not in the evidence; the dial changes tone, not facts.';
}

const LLM_BASE = process.env.LLM_BASE_URL || '';
const LLM_KEY = process.env.LLM_KEY || '';
const LLM_MODEL = process.env.LLM_MODEL || 'deepseek-chat';

async function askSovereign(system, user, opts) {
  opts = opts || {};
  // read env at REQUEST time so /api/brain/config changes take effect without a restart
  const base = (process.env.LLM_BASE_URL || LLM_BASE).replace(/\/$/, '');
  const key = process.env.LLM_KEY || LLM_KEY;
  const model = opts.model || process.env.LLM_MODEL || LLM_MODEL;
  const temperature = (opts.temperature != null) ? Math.max(0, Math.min(1, +opts.temperature)) : 0.4;
  const r = await fetch(base + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, temperature, max_tokens: 1400,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}
async function askAnthropic(system, user) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const msg = await client.messages.create({ model: 'claude-sonnet-4-6', max_tokens: 1400, system: system, messages: [{ role: 'user', content: user }] });
  return (msg.content || []).map((c) => c.text || '').join('');
}
// Vision: the copilot actually SEES the viewport (screenshot from the client), not just the text
// scene summary. Same JSON-schema contract — only the message content gains an image block. Needs
// a real vision model, so this always rides Anthropic (the sovereign/DeepSeek text lane doesn't see
// images here); if no Anthropic key is configured this silently isn't offered (checked by the caller).
async function askAnthropicVision(system, user, imageB64, mediaType) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6', max_tokens: 1400, system: system,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageB64 } },
      { type: 'text', text: user },
    ] }],
  });
  return (msg.content || []).map((c) => c.text || '').join('');
}
// Recall grounding: pull the top matching note from our own POEM/rnd corpus (server/services/recall.js)
// so the copilot can stay consistent with established style/canon instead of inventing from nothing.
// Self-loopback HTTP call (recall.js only exports Express routes, not an internal search fn) — best
// effort, short timeout, never blocks or fails the build if recall is slow/unreachable.
async function recallSnippet(prompt) {
  try {
    const r = await fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/recall?q=' + encodeURIComponent(prompt) + '&k=1',
      { signal: AbortSignal.timeout(1200) });
    if (!r.ok) return '';
    const j = await r.json();
    const hit = (j && j.results && j.results[0]) || null;
    if (!hit) return '';
    const text = String((hit.section && hit.section.text) || hit.snippet || '').slice(0, 240);
    return text ? ('House context — ' + (hit.title || 'note') + ': ' + text) : '';
  } catch (e) { return ''; }
}
// SL7 (rnd/SYSTEM-LOOM.md gap 6): let the copilot SEE the connectome. When the prompt is about the
// system / connections / what to build next, ground it in the live loom (coherence + the missing
// tributaries) so an agent can reason about the dojo's SHAPE, not only Recall markdown. Best-effort,
// short timeout, only when relevant (keeps ordinary "build a cube" prompts untouched).
async function loomSnippet(prompt) {
  const p = String(prompt || '').toLowerCase();
  if (!/\b(system|connect|loom|tributar|architect|missing|next|coheren|integrat|link|wire|what should)\b/.test(p)) return '';
  try {
    const r = await fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/loom', { signal: AbortSignal.timeout(1200) });
    if (!r.ok) return '';
    const d = await r.json();
    if (!d || !d.counts) return '';
    const miss = (d.missing || []).slice(0, 4).map(m => m.from + '⇄' + m.to).join(', ');
    return 'System Loom (live) — the dojo is ' + Math.round(d.counts.coherence * 100) + '% woven (' +
      d.counts.wired + ' wired, ' + d.counts.missing + ' missing tributaries). Biggest missing connections: ' +
      miss + '. If asked what to connect/build next, name a missing tributary and how to weave it.';
  } catch (e) { return ''; }
}
function extractJSON(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch (e) {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) {} }
  return null;
}

module.exports = function mount(app) {
  const rate = {};
  const online = !!LLM_KEY || !!process.env.ANTHROPIC_API_KEY;

  app.post('/api/forge/ai', async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    const bucket = (rate[ip] = (rate[ip] || []).filter((t) => now - t < 3600e3));
    if (bucket.length >= 40) return res.status(429).json({ error: 'copilot rate limit: 40/hour', reply: 'One moment — too many requests this hour.', actions: [] });

    const b = req.body || {};
    const prompt = String(b.prompt == null ? '' : b.prompt).slice(0, 1000).trim();
    const scene = String(b.scene == null ? '' : b.scene).slice(0, 3000);
    if (!prompt) return res.status(400).json({ error: 'prompt required' });
    if (!(process.env.LLM_KEY || LLM_KEY || process.env.ANTHROPIC_API_KEY)) return res.json({ reply: 'The Copilot is offline (no LLM configured — set a key in ✎ → Brain).', actions: [] });

    // vision: an optional screenshot from the client (jpeg, no data: prefix). Only Anthropic can see
    // it, and it's real image bytes over HTTP — cap well below the percy-shot ceiling.
    let image = null, mediaType = 'image/jpeg';
    if (b.image && process.env.ANTHROPIC_API_KEY) {
      const raw = String(b.image);
      if (raw.length <= 3 * 1024 * 1024) { image = raw; if (b.imageType === 'png') mediaType = 'image/png'; }
    }

    bucket.push(now);
    // the harness: SOUL (chosen persona or the panel's prime-directive override) + the fixed SCHEMA
    // + a best-effort snippet from our own POEM/rnd corpus so the copilot stays on-canon + the
    // humor/honesty delivery dials (TARS ingest).
    const grounding = await recallSnippet(prompt);
    const loomCtx = await loomSnippet(prompt);   // SL7: connectome awareness when the prompt is about the system
    const system = soulFor(b.persona, b.systemOverride) + '\n' + SCHEMA + (grounding ? ('\n\n' + grounding) : '') + (loomCtx ? ('\n\n' + loomCtx) : '') + dialLine(b.humor, b.honesty);
    const user = 'Current scene:\n' + (scene || '(empty)') + '\n\nRequest: ' + prompt;
    try {
      let text = '';
      const opts = { model: b.model ? String(b.model).slice(0, 60) : null, temperature: b.temperature };
      if (image) { text = await askAnthropicVision(system, user, image, mediaType); }
      else if (process.env.LLM_KEY || LLM_KEY) { try { text = await askSovereign(system, user, opts); } catch (e) { if (process.env.ANTHROPIC_API_KEY) text = await askAnthropic(system, user); else throw e; } }
      else text = await askAnthropic(system, user);
      const parsed = extractJSON(text);
      if (!parsed) return res.json({ reply: (text || '').slice(0, 400) || '(no reply)', actions: [] });
      const actions = Array.isArray(parsed.actions) ? parsed.actions.slice(0, 60) : [];
      res.json({ reply: String(parsed.reply == null ? '' : parsed.reply).slice(0, 600), actions });
    } catch (e) {
      console.log('[forge-ai] error:', e.message);
      res.json({ reply: 'Copilot hit an error: ' + e.message, actions: [] });
    }
  });

  // 📸 Percy's eye — save a screenshot (base64) so it's reviewable from the terminal/gallery
  const fsp = require('fs'), pathp = require('path');
  const SHOTDIR = pathp.join(__dirname, '..', '..', 'public', 'assets', 'percy-shots');
  try { fsp.mkdirSync(SHOTDIR, { recursive: true }); } catch (e) {}
  const shotRate = {};
  app.post('/api/forge/percy-shot', (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now(); const bk = (shotRate[ip] = (shotRate[ip] || []).filter((t) => now - t < 3600e3));
    if (bk.length >= 60) return res.status(429).json({ error: 'shot rate limit: 60/hour' });
    const dataUrl = String((req.body && req.body.dataUrl) || '');
    const m = dataUrl.match(/^data:image\/png;base64,(.+)$/); if (!m) return res.status(400).json({ error: 'png dataUrl required' });
    let buf; try { buf = Buffer.from(m[1], 'base64'); } catch (e) { return res.status(400).json({ error: 'bad base64' }); }
    if (buf.length > 8 * 1024 * 1024) return res.status(413).json({ error: 'shot too large' });
    bk.push(now);
    const name = 'pcy-' + now.toString(36) + '.png';
    try { fsp.writeFileSync(pathp.join(SHOTDIR, name), buf); } catch (e) { return res.status(500).json({ error: 'write failed' }); }
    // keep only the last ~40 shots
    try { const files = fsp.readdirSync(SHOTDIR).filter((f) => f.endsWith('.png')).sort(); while (files.length > 40) { try { fsp.unlinkSync(pathp.join(SHOTDIR, files.shift())); } catch (e) {} } } catch (e) {}
    res.json({ success: true, url: '/assets/percy-shots/' + name, note: (req.body && String(req.body.note || '').slice(0, 140)) || '' });
  });
  app.get('/api/forge/percy-shots', (req, res) => {
    try { const files = fsp.readdirSync(SHOTDIR).filter((f) => f.endsWith('.png')).sort().slice(-20).reverse(); res.json({ shots: files.map((f) => '/assets/percy-shots/' + f) }); }
    catch (e) { res.json({ shots: [] }); }
  });

  console.log('[forge-ai] /api/forge/ai ready — Copilot ' + (LLM_KEY ? ('via ' + LLM_MODEL) : (process.env.ANTHROPIC_API_KEY ? 'via Anthropic' : 'OFFLINE')));
};
