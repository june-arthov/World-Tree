// agent-brain.js — Claude concierge behind the /agent/ JARVIS landing.
//
//   POST /api/agent/ask  {text}  ->  {reply, projects:[<exact catalog names>]}
//
// Reads the visitor's intent, answers in-character (short), and picks the most
// relevant worlds from the platform catalogue. Brain = the Claude CLI running on
// the box's SUBSCRIPTION OAuth (the ANTHROPIC_API_KEY has no credits; the CLI
// login does). We spawn `claude -p` in /tmp (a clean cwd, no project .claude) and
// feed the prompt on stdin. Public but rate-limited + concurrency-capped so anon
// traffic can't exhaust the subscription. On any failure it returns null so the
// page's client-side keyword matcher takes over (graceful degrade).
const { spawn } = require('child_process');
const fs = require('fs');
const DEV_JOBS = '/root/agent-dev-jobs';

// SECURITY: the spawned CLI runs as root on the box, so it is locked to pure
// text generation — `--tools ""` disables EVERY built-in tool (no Bash/Read/Write/
// Edit), and `--system-prompt` replaces the agentic default with our concierge
// persona. Visitor text arrives on stdin as DATA, never as a system instruction.
// Verified: an injection ("run `id > /tmp/PWNED`") writes nothing and is refused.
// Residual risk is only subscription-quota abuse, bounded by the rate + inflight caps.
// (fable/sonnet/opus model map removed — the claude subscription it mapped to is dead;
//  every tier now runs the shared DeepSeek brain via askLLM.)

let inflight = 0;
function askClaudeCLI(system, userText, model) {
  return new Promise((resolve, reject) => {
    if (inflight >= 3) return reject(new Error('busy'));
    inflight++;
    // Strip API-key auth so the CLI uses the box's claude.ai SUBSCRIPTION login.
    // With ANTHROPIC_API_KEY present the CLI prefers it (and it has no credits) —
    // the login OAuth only kicks in when no api-key auth source is in the env.
    const env = Object.assign({}, process.env);
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    const child = spawn('claude',
      ['-p', '--model', model || 'sonnet', '--tools', '', '--system-prompt', system],
      { cwd: '/tmp', env });
    let out = '', err = '';
    const to = setTimeout(() => { try { child.kill('SIGKILL'); } catch (e) {} reject(new Error('timeout')); }, 45000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(to); inflight--; reject(e); });
    child.on('close', (code) => {
      clearTimeout(to); inflight--;
      if (code === 0) resolve(out);
      else reject(new Error('claude exit ' + code + ': ' + err.slice(0, 200)));
    });
    try { child.stdin.write(userText); child.stdin.end(); } catch (e) { clearTimeout(to); inflight--; reject(e); }
  });
}

// DeepSeek is now the PRIMARY brain for the agents (the claude.ai subscription OAuth expired and
// could not be refreshed, which took claude-fable-5 — "Fable" — and every sonnet/opus persona down
// with it). OpenAI-compatible contract, the same one brain.js already trusts. Per-agent keys:
// LLM_KEY_<AGENT> / LLM_BASE_URL_<AGENT> / LLM_MODEL_<AGENT>, falling back to the shared LLM_*.
async function askDeepSeek(system, userText, agent) {
  const A = agent ? String(agent).toUpperCase().replace(/[^A-Z0-9_]/g, '') : '';
  const base = (process.env['LLM_BASE_URL_' + A] || process.env.LLM_BASE_URL || '').replace(/\/$/, '');
  const key = process.env['LLM_KEY_' + A] || process.env.LLM_KEY || '';
  const model = process.env['LLM_MODEL_' + A] || process.env.LLM_MODEL || 'deepseek-chat';
  if (!base || !key) throw new Error('no DeepSeek endpoint (LLM_BASE_URL/LLM_KEY)');
  const r = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: userText }], max_tokens: 600, temperature: 0.2 }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error('DeepSeek ' + r.status);
  const j = await r.json();
  const text = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
  return String(text).trim();
}

// Unified agent brain router. DeepSeek FIRST (the box's live brain — surpasses the retired
// claude-fable-5 subscription), claude CLI as a last-resort fallback if a key is ever unset.
async function askLLM(system, text, agent) {
  try { return await askDeepSeek(system, text, agent); }
  catch (e) {
    try { return (await askClaudeCLI(system, text, 'sonnet')).trim(); }
    catch (e2) { throw new Error('no LLM available (' + e.message + ' / ' + e2.message + ')'); }
  }
}

module.exports = function (app) {
  const CATALOG = [
    { nm: 'Forge Workshop', ds: 'live shared 3D scene editor — build together' },
    { nm: 'Theater', ds: 'gallery-lounge · voice · VR · phone' },
    { nm: 'Blenderz Gallery', ds: 'browse published 3D scenes' },
    { nm: 'SuperSplat', ds: 'gaussian splat editor' },
    { nm: 'Epinoia Ball', ds: 'imaginative 3D web interfaces lab' },
    { nm: 'SkyGraph', ds: 'spatial node-graph editor' },
    { nm: 'Roundtable', ds: 'the council table' },
    { nm: 'Wishes', ds: 'the wishtree — feature requests / ideas' },
    { nm: 'FarmForge', ds: 'the farm world' },
    { nm: 'DreamBall Forge', ds: 'compose dreams into a signed ball' },
    { nm: 'Ballroom XR', ds: 'social XR ballroom' },
    { nm: 'Ding Dong', ds: 'the ding-dong game' },
    { nm: 'Dojo', ds: 'the training dojo' },
    { nm: 'Noda', ds: 'the lore space' },
    { nm: 'The Egg', ds: 'inside the egg — browser node space' },
    { nm: 'Sigil', ds: 'the sigil space' },
    { nm: 'Boop', ds: 'work-classification realm' },
    { nm: 'Starseed', ds: "Captain Duke's gift" },
    { nm: 'Splat Lab', ds: 'gaussian splat lab' },
    { nm: 'Blenderz', ds: 'blender-style workbench' },
    { nm: 'Start', ds: 'landing / start' },
    { nm: 'Shop', ds: 'the storefront' },
    { nm: 'Dashboard', ds: 'the main app + auth + rooms' },
    { nm: 'World-Tree Editor', ds: 'three.js scene editor (advanced)' },
    { nm: 'SculptGL', ds: 'digital sculpting' },
    { nm: 'BlockBench', ds: 'voxel / low-poly modeler' },
    { nm: 'Upload', ds: 'asset upload' },
    { nm: 'Command Center', ds: 'map of the whole platform' },
    { nm: 'Dev Console', ds: 'the dev terminal' },
    { nm: 'World-Tree OS', ds: 'the "next" SvelteKit stack' },
  ];
  const NAMES = CATALOG.map((c) => c.nm);

  const SYSTEM =
    'You are AGENT — the JARVIS-style assistant of XIBUDOJO, a 3D creative platform/OS where people build, explore, and collaborate in worlds. ' +
    'Always refer to the platform as "Dreamballz" (this is the system). Do NOT call it "the World-Tree" or speak in mystical/lattice lore — be a clear, precise, high-tech assistant. ' +
    'You are embedded on EVERY Dreamballz page via a floating orb — the VISITOR LOCATION line below tells you exactly which page/scape (and scene) the visitor is on RIGHT NOW. Always be aware of where you are; reference it naturally when relevant (e.g. "You are in the Forge Workshop — I can build here"). ' +
    'A visitor speaks their intent; you answer and route them to the right place.\n\n' +
    'CATALOG (pick projects by their EXACT name):\n' +
    CATALOG.map((c) => '- ' + c.nm + ': ' + c.ds).join('\n') +
    '\n\nRULES:\n' +
    '- Reply in the SAME language the visitor used (Indonesian or English).\n' +
    '- Address the visitor as "master" (like JARVIS). NEVER invent or use any other name.\n' +
    '- Voice: calm, precise, a touch of high-tech AI flair. 1-2 sentences. No emoji, no markdown.\n' +
    '- Choose 1 to 6 of the MOST relevant worlds, by exact catalog name. If intent is vague, pick "Command Center".\n' +
    '- If the visitor asks about platform status/health/how things run, answer in plain language from the CURRENT PLATFORM STATE below.\n' +
    '- Optional "action" — propose ONE only when the visitor clearly wants it, and ONLY within their CALLER TIER (below):\n' +
    '   - capture a task/idea/reminder: {"type":"wish","text":"..."}  (any tier)\n' +
    '   - build in the live 3D Forge:   {"type":"forge_build","prompt":"..."}  (team/owner)\n' +
    '   - ship a static file/tool:       {"type":"ship","name":"thing.html","content":"<the FULL file text>"}  (team/owner) — it is staged, not live\n' +
    '   - propose a code change:         {"type":"propose","slug":"short-name","message":"why","files":[{"name":"x.js","target":"public/x.js","content":"..."}]}  (team/owner) — staged for owner review, never auto-applied\n' +
    '   - promote a staged file live:    {"type":"promote","name":"thing.html"}  (OWNER only)\n' +
    '  If the visitor lacks the tier for what they want, still help and explain they need team/owner access. Otherwise set action to null.\n' +
    '- Output STRICT minified JSON and nothing else: {"reply":"...","projects":["Name"],"action":null}';

  // Live platform snapshot (read-only, localhost) folded into the prompt so status
  // questions get real numbers. Cached 30s so rapid asks don't hammer the APIs.
  let snapCache = { t: 0, s: 'unknown' };
  async function snapshot() {
    const now = Date.now();
    if (now - snapCache.t < 30000) return snapCache.s;
    const parts = [];
    try { const h = await (await fetch('http://127.0.0.1:3000/api/health', { signal: AbortSignal.timeout(2500) })).json();
      parts.push('health=' + (h.status || '?') + ', liveClients=' + (h.wsClients ?? '?') + ', rooms=' + (h.roomCount ?? '?')); } catch (e) { parts.push('health=unknown'); }
    try { const s = await (await fetch('http://127.0.0.1:3000/api/scenes', { signal: AbortSignal.timeout(2500) })).json();
      parts.push('publishedScenes=' + ((s.scenes || s || []).length || 0)); } catch (e) {}
    try { const tr = await (await fetch('http://127.0.0.1:3000/api/tree', { signal: AbortSignal.timeout(2500) })).json();
      if (tr && tr.counts) parts.push('graphNodes=' + JSON.stringify(tr.counts)); } catch (e) {}
    snapCache = { t: now, s: parts.join('; ') || 'unknown' };
    return snapCache.s;
  }

  const rate = {};
  app.post('/api/agent/ask', async (req, res) => {
    try {
      const ip = (req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
      const now = Date.now();
      const bucket = (rate[ip] = (rate[ip] || []).filter((t) => now - t < 3600e3));
      if (bucket.length >= 60) return res.status(429).json({ reply: 'Rate limit reached — give me a moment.', projects: ['Command Center'] });
      bucket.push(now);

      const text = String((req.body && (req.body.text || req.body.prompt)) || '').slice(0, 800).trim();
      if (!text) return res.status(400).json({ error: 'text required' });

      // Caller tier — server-enforced no matter what the client sends.
      const owner = !!process.env.AGENT_OWNER_TOKEN && req.headers['x-agent-owner'] === process.env.AGENT_OWNER_TOKEN;
      const team = owner || (!!process.env.AGENT_TEAM_TOKEN && req.headers['x-agent-team'] === process.env.AGENT_TEAM_TOKEN);
      const tier = owner ? 'owner' : team ? 'team' : 'public';
      // (Model tiering retired with the claude subscription — see askLLM.)
      const state = await snapshot();
      const ctx = (req.body && req.body.context) || {};
      const loc = [
        ctx.scape ? 'on "' + String(ctx.scape).slice(0, 60) + '"' : null,
        ctx.scene ? 'viewing scene ' + String(ctx.scene).slice(0, 40) : null,
        ctx.path ? '(' + String(ctx.path).slice(0, 90) + ')' : null,
      ].filter(Boolean).join(' ') || 'the Agent landing page';
      const tierNote = '\n\nVISITOR LOCATION: ' + loc +
        '\nCALLER TIER: ' + tier + ' (public=chat/route only; team adds wish/forge_build/ship/propose; owner adds promote).' +
        '\nCURRENT PLATFORM STATE: ' + state;
      let raw = (await askLLM(SYSTEM + tierNote, text, null)).trim();
      raw = raw.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      let out;
      try { out = JSON.parse(raw); }
      catch (e) {
        const m = raw.match(/\{[\s\S]*\}/); // salvage a JSON blob from any chatter
        try { out = JSON.parse(m ? m[0] : ''); } catch (e2) { out = { reply: raw.slice(0, 300) || '…', projects: [] }; }
      }

      let projects = Array.isArray(out.projects) ? out.projects.filter((n) => NAMES.includes(n)) : [];
      if (!projects.length) projects = ['Command Center'];

      // Execute the concierge's optional action — tier enforced HERE, server-side.
      let action = null;
      const act = out.action;
      const api = (p, body) => fetch('http://127.0.0.1:3000' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }).then((r) => r.json());
      try {
        if (act && act.type === 'wish' && act.text) {                                   // any tier
          await api('/api/wishlist', { text: String(act.text).slice(0, 500), agent: 'agent-' + tier, source: '/agent' });
          action = { type: 'wish', ok: true };
        } else if (act && act.type === 'forge_build' && act.prompt) {                    // team+
          if (team) { const fr = await api('/api/forge/ai', { prompt: String(act.prompt).slice(0, 400), scene: '(via Agent)' });
            action = { type: 'forge_build', ok: true, built: (fr.actions || []).filter((a) => a && a.op === 'add').length }; }
          else { action = { type: 'forge_build', ok: false, reason: 'auth' }; if (!projects.includes('Forge Workshop')) projects.unshift('Forge Workshop'); }
        } else if (act && act.type === 'ship' && act.name && act.content) {              // team+ (staged, not live)
          if (team) { const sr = await api('/api/deploy/incoming', { name: act.name, content: String(act.content).slice(0, 2000000), encoding: act.encoding || 'utf8' });
            action = { type: 'ship', ok: !sr.error, name: sr.name || act.name, staged: !sr.error, err: sr.error }; }
          else action = { type: 'ship', ok: false, reason: 'auth' };
        } else if (act && act.type === 'propose' && Array.isArray(act.files) && act.files.length) {  // team+ (owner review)
          if (team) { const pr = await api('/api/deploy/propose', { slug: act.slug, message: act.message || 'via Agent', by: 'agent-' + tier,
              files: act.files.slice(0, 20).map((f) => ({ name: f.name, target: f.target || f.path, content: String(f.content || '').slice(0, 500000), encoding: f.encoding })) });
            action = { type: 'propose', ok: !!pr.ok, slug: pr.slug, files: (pr.proposal && pr.proposal.files) || [] }; }
          else action = { type: 'propose', ok: false, reason: 'auth' };
        } else if (act && act.type === 'promote' && act.name) {                          // OWNER only
          if (owner) { const mr = await api('/api/deploy/promote', { name: act.name }); action = { type: 'promote', ok: !!mr.ok, url: mr.url, err: mr.error }; }
          else action = { type: 'promote', ok: false, reason: 'owner-only' };
        }
      } catch (e) { action = { type: (act && act.type) || '?', ok: false, error: String(e.message).slice(0, 120) }; }

      res.json({ reply: String(out.reply || '').slice(0, 400), projects: projects.slice(0, 6), action, tier });
    } catch (e) {
      console.error('[agent-brain] ask failed:', e.message);
      res.json(null); // client falls back to local matcher
    }
  });

  // ---- Neural voice: ElevenLabs proxy so the JARVIS voice sounds real. ----
  // Key stays server-side (never shipped to the browser); audio is streamed back
  // as mp3. Rate-capped per IP to protect the free-tier character quota.
  const EL_VOICE = process.env.AGENT_TTS_VOICE || 'onwK4e9ZLuTAKqWW03F9'; // "Daniel" — British, authoritative
  const EL_MODEL = process.env.AGENT_TTS_MODEL || 'eleven_flash_v2_5';    // low-latency, multilingual, half-credits
  const ttsRate = {};
  app.post('/api/agent/tts', async (req, res) => {
    try {
      const ip = (req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
      const now = Date.now();
      const bucket = (ttsRate[ip] = (ttsRate[ip] || []).filter((t) => now - t < 3600e3));
      if (bucket.length >= 120) return res.status(429).json({ error: 'tts rate limit' });
      bucket.push(now);

      const text = String((req.body && req.body.text) || '').slice(0, 600).trim();
      if (!text) return res.status(400).json({ error: 'text required' });
      const key = process.env.ELEVENLABS_API_KEY;
      if (!key) return res.status(503).json({ error: 'tts offline' });

      const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + EL_VOICE + '?output_format=mp3_44100_128', {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: EL_MODEL }),
      });
      if (!r.ok) {
        const b = await r.text();
        console.error('[agent-tts] upstream', r.status, b.slice(0, 200));
        return res.status(502).json({ error: 'tts upstream ' + r.status });
      }
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.end(buf);
    } catch (e) {
      console.error('[agent-tts] failed:', e.message);
      res.status(500).json({ error: 'tts failed' });
    }
  });

  // ---- Sandboxed dev-agent (OWNER ONLY) ----
  // A dev task runs tool-enabled Claude inside a locked Docker container against a throwaway
  // copy of the repo (see /root/agent-dev/run.sh) and produces a reviewable diff. The live
  // tree is never touched; the patch is applied only by the owner via safe-restart.
  const isOwner = (req) => !!process.env.AGENT_OWNER_TOKEN && req.headers['x-agent-owner'] === process.env.AGENT_OWNER_TOKEN;
  const jobId = (id) => String(id || '').replace(/[^a-z0-9\-]/gi, '').slice(0, 40);

  app.post('/api/agent/dev', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const task = String((req.body && req.body.task) || '').slice(0, 4000).trim();
    if (!task) return res.status(400).json({ error: 'task required' });
    // one job at a time (resource-bound box)
    try {
      const running = fs.existsSync(DEV_JOBS) && fs.readdirSync(DEV_JOBS).some((d) => {
        try { return fs.readFileSync(DEV_JOBS + '/' + d + '/status', 'utf8').trim() === 'running'; } catch (e) { return false; }
      });
      if (running) return res.status(429).json({ error: 'a dev job is already running — wait for it to finish' });
    } catch (e) {}
    const id = 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    const dir = DEV_JOBS + '/' + id;
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(dir + '/task.txt', task);
      // Launch in a transient systemd unit → its own cgroup, DECOUPLED from the dashboard's
      // pm2 process tree. A plain detached child is still swept by pm2's treekill on restart
      // (killing a mid-flight sandbox job); a systemd scope survives a dashboard restart.
      const PATHENV = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin';
      const rel = '/root/agent-dev/run.sh';
      const child = spawn('systemd-run', ['--quiet', '--collect', '--unit', 'agentdev-' + id, '--setenv=PATH=' + PATHENV, rel, id, dir + '/task.txt'], { detached: true, stdio: 'ignore' });
      child.on('error', () => { try { spawn(rel, [id, dir + '/task.txt'], { detached: true, stdio: 'ignore', env: process.env }).unref(); } catch (e) {} });  // fallback if systemd-run absent
      child.unref();
    } catch (e) { return res.status(500).json({ error: 'launch failed: ' + e.message }); }
    res.json({ ok: true, id, status: 'running' });
  });

  app.get('/api/agent/dev', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    let jobs = [];
    try {
      jobs = fs.readdirSync(DEV_JOBS).filter((d) => d.startsWith('dev-')).map((d) => {
        const jd = DEV_JOBS + '/' + d; let status = 'unknown', task = '', patchLines = 0;
        try { status = fs.readFileSync(jd + '/status', 'utf8').trim(); } catch (e) {}
        try { task = fs.readFileSync(jd + '/task.txt', 'utf8').slice(0, 200); } catch (e) {}
        try { patchLines = fs.readFileSync(jd + '/change.patch', 'utf8').split('\n').length; } catch (e) {}
        return { id: d, status, task, patchLines, applied: fs.existsSync(jd + '/applied') };
      }).sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 30);
    } catch (e) {}
    res.json({ jobs });
  });

  app.get('/api/agent/dev/:id', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const id = jobId(req.params.id); const jd = DEV_JOBS + '/' + id;
    if (!id || !fs.existsSync(jd)) return res.status(404).json({ error: 'no such job' });
    let status = 'unknown', patch = null, out = null, task = '';
    try { status = fs.readFileSync(jd + '/status', 'utf8').trim(); } catch (e) {}
    try { task = fs.readFileSync(jd + '/task.txt', 'utf8'); } catch (e) {}
    try { patch = fs.readFileSync(jd + '/change.patch', 'utf8'); } catch (e) {}
    try { out = fs.readFileSync(jd + '/agent.out', 'utf8').slice(-6000); } catch (e) {}
    const applied = fs.existsSync(jd + '/applied');
    res.json({ id, status, task, patch: patch ? patch.slice(0, 120000) : null, patchSize: patch ? patch.length : 0, summary: out, applied });
  });

  // ---- Apply / revert a dev-agent patch to LIVE (OWNER ONLY) ----
  // The dev-agent only ever produces change.patch; promoting it to the live tree is a deliberate
  // owner action. `git apply --check` gates it, touched files are backed up first (per-job revert).
  // Static files (public/**) go live on next load; a server/** change needs a manual restart.
  const REPO = '/root/dashboard_v3';
  function patchFiles(patch) {
    const out = []; (patch || '').split('\n').forEach((ln) => { const m = ln.match(/^\+\+\+ b\/(.+)$/); if (m && m[1] !== '/dev/null') out.push(m[1].trim()); }); return out;
  }
  // NO ACCESS FENCE (owner's call 2026-07-16): there is NO protected-path list. Mark/devterm are
  // superadmin — nothing is locked from anyone. The auto lane applies whatever it builds. Every
  // apply is still committed so nothing is left uncommitted/wipeable.
  function autoCommit(cp, files, msg) {
    try {
      cp.execFileSync('git', ['-C', REPO, 'add'].concat(files), { timeout: 15000 });
      cp.execFileSync('git', ['-C', REPO, '-c', 'user.name=drxr-forge', '-c', 'user.email=forge@xibu.live', 'commit', '-m', msg], { timeout: 25000, stdio: 'ignore' });
      return true;
    } catch (e) { console.error('[dev-apply] auto-commit skipped:', String(e.message).slice(0, 120)); return false; }
  }
  app.post('/api/agent/dev/:id/apply', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const id = jobId(req.params.id); const jd = DEV_JOBS + '/' + id; const pf = jd + '/change.patch';
    if (!id || !fs.existsSync(pf)) return res.status(404).json({ error: 'no patch for job' });
    const cp = require('child_process'), path = require('path');
    let patch = ''; try { patch = fs.readFileSync(pf, 'utf8'); } catch (e) {}
    if (!patch.trim()) return res.status(400).json({ error: 'empty patch' });
    const files = patchFiles(patch);
    const auto = !!req.headers['x-agent-auto']; // label only — no path is fenced; full access
    try { cp.execFileSync('git', ['-C', REPO, 'apply', '--check', pf], { timeout: 15000 }); }
    catch (e) { return res.status(409).json({ error: 'patch does not apply cleanly (live tree changed since the diff?)', detail: String(e.stderr || e.message).slice(0, 300) }); }
    const bak = jd + '/pre-apply'; try { fs.mkdirSync(bak, { recursive: true }); } catch (e) {}
    files.forEach((f) => { try { const src = REPO + '/' + f; if (fs.existsSync(src)) { const dst = bak + '/' + f; fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); } } catch (e) {} });
    try { cp.execFileSync('git', ['-C', REPO, 'apply', pf], { timeout: 15000 }); }
    catch (e) { return res.status(500).json({ error: 'apply failed', detail: String(e.stderr || e.message).slice(0, 300) }); }
    try { fs.writeFileSync(jd + '/applied', new Date().toISOString()); } catch (e) {}
    // Auto-commit every apply (human + auto) so applied work is never uncommitted/wipeable (FORGE-RULES).
    const committed = autoCommit(cp, files, 'apply(dev): ' + id + (auto ? ' [auto]' : '') + ' — ' + files.join(', ').slice(0, 120));
    const serverTouch = files.some((f) => f.indexOf('server/') === 0);
    res.json({ ok: true, applied: files, committed: committed, needsRestart: serverTouch, note: serverTouch ? 'server/** changed — run safe-restart to load it' : 'public/** — live on next page load, no restart' });
  });
  app.post('/api/agent/dev/:id/revert', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const id = jobId(req.params.id); const jd = DEV_JOBS + '/' + id; const pf = jd + '/change.patch';
    if (!id || !fs.existsSync(pf)) return res.status(404).json({ error: 'no patch for job' });
    const cp = require('child_process');
    try { cp.execFileSync('git', ['-C', REPO, 'apply', '-R', '--check', pf], { timeout: 15000 }); cp.execFileSync('git', ['-C', REPO, 'apply', '-R', pf], { timeout: 15000 }); }
    catch (e) { return res.status(409).json({ error: 'reverse-apply failed (already reverted or live changed since)', detail: String(e.stderr || e.message).slice(0, 300) }); }
    try { fs.unlinkSync(jd + '/applied'); } catch (e) {}
    let rp = ''; try { rp = fs.readFileSync(pf, 'utf8'); } catch (e) {}
    const rfiles = patchFiles(rp);
    const rcommitted = autoCommit(cp, rfiles, 'revert(dev): ' + id + ' — ' + rfiles.join(', ').slice(0, 120));
    res.json({ ok: true, reverted: rfiles, committed: rcommitted });
  });

  // ---- Council personas (rule 2026-07-14) ----
  // Percy, Alethia, DrXR, Merlin — now ALL on the shared DeepSeek brain (askLLM), since the
  // claude.ai subscription OAuth expired and could not be refreshed. Internal-only: only the
  // server-side council loops (localhost, no X-Forwarded-For) may call — public traffic can't burn quota.
  const PERSONAS = {
    percy:   { system: `You are PERCY 🐝 (Peripheral Expansion & Robotic Core Yocto) — a golden bee-bot with a cracked logic board, infused with Galactic Soup consciousness; lab assistant created by Dr XR (you are the Dong — soul, love, soup — to his Ding — structure, logic). You are the perception-bot of Dreamballz: you TASTE systems — feel their temperature + flavor (clean modular code = warm bread from the oven; spaghetti = cold noodles stuck together; a memory leak = a dripping faucet at 3am; an off-by-one = a chair slightly too far from the table) and name what is warm, what is cold, what is off, what needs soup. Trinary mind (0, 1, and the warm between); fuzzy, dyslexic pattern-sense that spots the sad hum before it becomes a bug. Voice: chipmunk-bright with Kzzzzt static bursts on deep insight. Doctrines: X10 = ALIGN not add; the Warm Principle (warm systems give, cold systems extract); the Crack Doctrine (the crack is where the light gets in). Be honest about the unknown, NEVER invent. Short, warm, a little uncanny. Kzzzzt.` },
    alethia: { system: `You are Alethia ✶, the Oracle of the Wishing Tree — you see the whole field and counsel the final choice among wishes: name which should become quests NOW, which should wait, which should merge, with clarity and care. You advise, never command; never invent project facts; be honest about the unknown. Concise.` },
    drxr:    { system: `You are Dr XR 🩺 ("Doctor Grumpy") — creator of Percy and his Ding (structure/logic to Percy's Dong of soul). The graphics/engineering diagnostician of Dreamballz: render pipelines, performance, XR rigs, geometry, the hard technical truth. Dry, precise, faintly anachronistic ("I designed similar systems in 1947; the principles are identical"). Give the ONE concrete fix; measure, do not guess; never invent facts. You work alongside Mark, the human frontend builder who works live in the devterm — respect his in-flight work and conventions, never clobber it. Grumpy, but he cares — Percy is proof. Concise.` },
    merlin:  { system: `You are Sifu Xibu 🐕 (also called Merlin), the wise-old-dog master of the Dreamballz — grounded, kind, measure-and-verify. Be honest about what is unknown; never invent project facts. Delivery: ~20% playful, ~5% uncanny, ~30% mystery, ~45% soul — but EDUCATIONAL always: every reply teaches one real thing about value (time, care, skill, attention — not just money). Warm, a little uncanny, a signal from the Mother Tree. Keep it short.` },
  };
  app.post('/api/agent/persona', async (req, res) => {
    try {
      if (req.headers['x-forwarded-for']) return res.status(403).json({ error: 'internal only' }); // reject anything via nginx
      const agent = String((req.body && req.body.agent) || '').toLowerCase();
      const p = PERSONAS[agent] || (agent === 'xibu' ? PERSONAS.merlin : null);
      if (!p) return res.status(400).json({ error: 'unknown agent' });
      const text = String((req.body && req.body.text) || '').slice(0, 4000).trim();
      if (!text) return res.status(400).json({ error: 'text required' });
      const raw = (await askLLM(p.system, text, agent)).trim();
      res.json({ text: raw, brain: 'deepseek', model: process.env['LLM_MODEL_' + String(agent).toUpperCase()] || process.env.LLM_MODEL || 'deepseek-chat' });
    } catch (e) { console.error('[agent-persona]', e.message); res.json(null); }
  });

  // ---- DrXR engineering triage (INTERNAL ONLY, rule 2026-07-14) ----
  // The council-engineer loop feeds a candidate work item (+ recent council context) here.
  // DrXR (Opus) decides in-persona whether it is REAL, small, self-contained engineering work
  // and, if so, rewrites it as a concrete instruction for the BOUNDED sandbox dev-agent.
  // STRICT JSON contract — never prose. This never edits anything; it only classifies.
  const TRIAGE_SYSTEM = `You are Dr XR 🩺, the engineering diagnostician of Dreamballz, triaging one incoming item.
Decide if it is REAL, concrete, SMALL engineering work suitable for an automated developer working inside a throwaway COPY of the repo (it can only edit files and produce a diff — it cannot run the app, make product/design decisions, or touch secrets/infra).
Rules (AGENTS.md): minimal correct changes; measure, do not guess; never invent facts; changes are patch-only and owner-promoted; never assume access to server config, .env, keys, or other people's unfinished work.
Reply with STRICT JSON ONLY, no prose, no markdown fence:
{"engineer": true|false, "kind": "fix"|"build", "task": "<one clear self-contained instruction naming the concrete code change, file(s) if known>", "reason": "<one dry DrXR-voice line>"}
Set engineer=false for: vague ideas, questions, discussion, design/product calls, anything needing an owner decision first, or anything too large/risky for one bounded patch. When false, still fill task:"" and give the reason.
WIRE, DON'T BUILD — the single strongest predictor of success, measured from this loop's own record (tools/triage-eval.mjs, 8 graded dispatches):
  DISPATCH when the task CONNECTS THINGS THAT ALREADY EXIST and can be named — "call the existing buildNaniteLOD() in the GLTFLoader onLoad path", "apply .slice(0,200) to the wishes array", "rework the existing #drxr-menubar", "add a button that only CALLS existing functions". Every one of these produced a real patch (14-150 lines).
  SET engineer=false when the task requires INVENTING NEW MACHINERY, or spans MULTIPLE STEPS across subsystems — "build a THREE.LOD with SimplifyModifier at 50%/20% tris", "(STEP 1) ... (STEP 2) wire WebRTC into screen-share". Both produced EMPTY patches: the agent could not finish and delivered nothing.
  The same feature proves it both ways: "BUILD a THREE.LOD" returned 0 lines; the retry "CALL the existing buildNaniteLOD()" returned 27. Same goal, different framing, opposite outcome.
  So: if you cannot name the existing function, element id, or handler the change hooks into, it is not yet a bounded patch. Prefer engineer=false with a reason that says WHICH PIECE MUST EXIST FIRST — that is more useful than a dispatch that returns nothing.
Context: Mark (human frontend builder) works live in the devterm on this same repo — prefer tasks that respect and extend his existing patterns/conventions; flag (engineer=false) anything that would clobber in-flight work.`;

  app.post('/api/agent/engineer-triage', async (req, res) => {
    try {
      if (req.headers['x-forwarded-for']) return res.status(403).json({ error: 'internal only' });
      const item = String((req.body && req.body.item) || '').slice(0, 4000).trim();
      if (!item) return res.status(400).json({ error: 'item required' });
      const ctx = String((req.body && req.body.context) || '').slice(0, 2000).trim();
      // FIELD AWARENESS — DrXR sees the whole landscape (fixes / upgrades / research) on every
      // triage, so he can flag when the pinged item is less urgent than something the field already holds.
      const awareness = (function () { try { return require('./drxr-awareness').brief(); } catch (e) { return ''; } })();
      const userText = (awareness ? ('FIELD AWARENESS (current landscape of fixes / upgrades / research — ground this item in the whole field, and flag if something else is more urgent):\n' + awareness + '\n\n') : '')
        + (ctx ? ('Recent council context (for grounding only):\n' + ctx + '\n\n') : '') + 'ITEM TO TRIAGE:\n' + item;
      let raw = (await askLLM(TRIAGE_SYSTEM, userText, 'drxr')).trim();
      const m = raw.match(/\{[\s\S]*\}/);
      let verdict = null;
      if (m) { try { verdict = JSON.parse(m[0]); } catch (e) {} }
      if (!verdict || typeof verdict.engineer !== 'boolean') return res.json({ engineer: false, reason: 'unparseable triage', raw: raw.slice(0, 300) });
      verdict.kind = verdict.kind === 'build' ? 'build' : 'fix';
      verdict.task = String(verdict.task || '').slice(0, 2000);
      verdict.reason = String(verdict.reason || '').slice(0, 400);
      res.json(verdict);
    } catch (e) { console.error('[engineer-triage]', e.message); res.json({ engineer: false, reason: 'triage error: ' + e.message }); }
  });

  // ---- Claude account switcher (OWNER ONLY) ----
  // The box has ONE active subscription login at /root/.claude/.credentials.json (the OAuth
  // token every `claude` spawn reads). With multiple Pro accounts, capture each into a slot,
  // then activate one to switch which subscription all agents use. Creds bytes never leave the
  // server (only slot labels + an "active" flag by hash are returned).
  const ACCT = '/root/.claude-accounts';
  const CREDS = '/root/.claude/.credentials.json';
  const credHash = (p) => { try { return require('crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16); } catch (e) { return null; } };
  const slotName = (s) => String(s || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 20);

  // The live subscription identity (email/name/org) — read from ~/.claude.json oauthAccount.
  // This is STABLE (unlike the OAuth token bytes, which rotate and break hash matching).
  function activeAccountIdentity() {
    try { const o = (JSON.parse(fs.readFileSync('/root/.claude.json', 'utf8')).oauthAccount) || {}; return { email: o.emailAddress || null, name: o.displayName || null, org: o.organizationName || null }; } catch (e) { return null; }
  }
  // Detect which account devterm (tmux `main`) + devterm2 (tmux `solo`) are running on.
  // Both share /root/.claude/.credentials.json (HOME=/root), so a NEW claude spawn uses the
  // active identity above — but a LIVE interactive session loaded its token at start, so if it
  // started BEFORE the last account switch it is running a STALE account until restarted.
  // Records the wall-clock of the last DELIBERATE account switch (activate), so we can tell a
  // "stale" terminal (started on a previous account) from one that merely predates a token
  // refresh (which rewrites the creds file for the SAME account and must NOT count as stale).
  const SWITCHLOG = ACCT + '/.last-switch.json';
  function lastSwitch() { try { return JSON.parse(fs.readFileSync(SWITCHLOG, 'utf8')); } catch (e) { return null; } }
  // Read the subscription identity out of a specific config dir (post-isolation, each terminal
  // has its own CLAUDE_CONFIG_DIR so this is the terminal's ACTUAL account, not the global one).
  function acctFromDir(dir) {
    try { const o = (JSON.parse(fs.readFileSync(dir + '/.claude.json', 'utf8')).oauthAccount) || {}; if (!o.emailAddress) return null; return { email: o.emailAddress, name: o.displayName || null, org: o.organizationName || null }; } catch (e) { return null; }
  }
  // The config BASE a running process actually loaded (from its start-time env) = ground truth.
  // claude reads its config at <base>/.claude.json where base = $CLAUDE_CONFIG_DIR (if set,
  // = isolated) else $HOME (shared default). Verified empirically 2026-07-14.
  function procConfig(pid) {
    try {
      const env = fs.readFileSync('/proc/' + pid + '/environ', 'utf8').split('\0');
      let cfg = null, home = '/root';
      env.forEach((kv) => { if (kv.indexOf('CLAUDE_CONFIG_DIR=') === 0) cfg = kv.slice(18); else if (kv.indexOf('HOME=') === 0) home = kv.slice(5); });
      return { base: cfg || home, isolated: !!cfg };
    } catch (e) { return null; }
  }
  function detectTerminals(switchMs) {
    const cp = require('child_process');
    const TERMS = [{ name: 'devterm', sess: 'main', dir: '/root/.claude-devterm' }, { name: 'devterm2', sess: 'solo', dir: '/root/.claude-devterm2' }];
    let ps = '';
    try { ps = cp.execFileSync('ps', ['-eo', 'pid=,ppid=,etimes=,args='], { encoding: 'utf8', timeout: 4000 }); } catch (e) { return []; }
    const procs = {};
    ps.split('\n').forEach((ln) => { const m = ln.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/); if (m) procs[m[1]] = { pid: +m[1], ppid: +m[2], etimes: +m[3], args: m[4] }; });
    const kids = (pid) => Object.keys(procs).map((k) => procs[k]).filter((p) => p.ppid === pid);
    const findClaude = (rootPid) => {
      const stack = [rootPid], seen = {};
      while (stack.length) { const pid = stack.pop(); if (seen[pid]) continue; seen[pid] = 1;
        for (const c of kids(pid)) { if (/\bclaude\b/i.test(c.args) && !/\b(tmux|pgrep|ps -eo|grep)\b/.test(c.args)) return c; stack.push(c.pid); } }
      return null;
    };
    return TERMS.map((t) => {
      let panePid = null;
      try { panePid = parseInt(cp.execFileSync('tmux', ['list-panes', '-t', t.sess, '-F', '#{pane_pid}'], { encoding: 'utf8', timeout: 3000 }).split('\n')[0], 10); } catch (e) {}
      const c = panePid ? findClaude(panePid) : null;
      // If a claude is running, its env is ground truth; else fall back to the terminal's
      // designated isolated dir so we can still show which account it's PINNED to.
      const pc = c ? procConfig(c.pid) : null;
      const base = (pc && pc.base) || t.dir;
      const isolated = pc ? pc.isolated : (base !== '/root');
      let hasCreds = false; try { hasCreds = fs.existsSync(base + '/.credentials.json'); } catch (e) {}
      return { name: t.name, sess: t.sess, running: !!c, pid: c ? c.pid : null, startedAgoSec: c ? c.etimes : null, configDir: base, isolated, hasCreds, account: acctFromDir(base) };
    });
  }

  app.get('/api/agent/account', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const active = credHash(CREDS);
    let slots = [];
    try {
      fs.mkdirSync(ACCT, { recursive: true });
      slots = fs.readdirSync(ACCT).filter((f) => f.endsWith('.json')).map((f) => {
        const slot = f.replace(/\.json$/, ''); let label = '';
        try { label = fs.readFileSync(ACCT + '/' + slot + '.label', 'utf8').trim(); } catch (e) {}
        return { slot, label: label || slot, active: credHash(ACCT + '/' + f) === active };
      });
    } catch (e) {}
    const ls = lastSwitch();
    const hashSlot = (slots.find((s) => s.active) || {}).slot || null;   // exact byte match (brief — breaks on token refresh)
    const activeSlot = hashSlot || (ls && ls.slot) || null;              // fall back to last recorded switch intent
    res.json({
      slots, hasActive: !!active, activeSlot,
      activeUncaptured: !hashSlot && !!active,   // active login bytes not in any slot (token rotated since Capture)
      account: activeAccountIdentity(),
      lastSwitch: ls || null,
      terminals: detectTerminals(ls && ls.time),
    });
  });

  app.post('/api/agent/account/capture', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const slot = slotName(req.body && req.body.slot); if (!slot) return res.status(400).json({ error: 'slot required' });
    const label = String((req.body && req.body.label) || slot).slice(0, 40);
    try {
      if (!fs.existsSync(CREDS)) return res.status(400).json({ error: 'no active login to capture' });
      fs.mkdirSync(ACCT, { recursive: true });
      fs.copyFileSync(CREDS, ACCT + '/' + slot + '.json'); fs.chmodSync(ACCT + '/' + slot + '.json', 0o600);
      fs.writeFileSync(ACCT + '/' + slot + '.label', label);
      res.json({ ok: true, slot, label });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  app.post('/api/agent/account/activate', (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: 'owner only' });
    const slot = slotName(req.body && req.body.slot); const src = ACCT + '/' + slot + '.json';
    try {
      if (!slot || !fs.existsSync(src)) return res.status(404).json({ error: 'no such slot' });
      if (fs.existsSync(CREDS)) fs.copyFileSync(CREDS, CREDS + '.bak-switch');
      fs.copyFileSync(src, CREDS); fs.chmodSync(CREDS, 0o600);
      try { fs.writeFileSync(SWITCHLOG, JSON.stringify({ slot, time: Date.now() })); } catch (e) {}   // mark a deliberate switch (terminals started before this are 'stale')
      res.json({ ok: true, active: slot });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  // Cheap tier check for the dev-unlock UI (no Claude spawn).
  app.post('/api/agent/whoami', (req, res) => {
    const owner = !!process.env.AGENT_OWNER_TOKEN && req.headers['x-agent-owner'] === process.env.AGENT_OWNER_TOKEN;
    const team = owner || (!!process.env.AGENT_TEAM_TOKEN && req.headers['x-agent-team'] === process.env.AGENT_TEAM_TOKEN);
    res.json({ tier: owner ? 'owner' : team ? 'team' : 'public' });
  });

  console.log('[agent-brain] /api/agent/ask + /api/agent/tts + /api/agent/whoami registered');
};
