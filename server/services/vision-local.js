// vision-local.js — POST /api/dreamfield/see — Percy's PIXEL-TRUTH eye (local, no key, no model).
//
// Runs the agent-vision-toolkit's LOCAL tools over a viewport capture and returns structured
// perception that no model can hallucinate: the palette (dominant_colors), the exact shape
// geometry (trace → SVG), and what changed vs the previous frame (pixel_diff). The SEMANTIC lane
// — *what* is being pointed at — stays with /api/dreamfield/perceive (Kimi multimodal). This lane
// answers the questions a vision model rounds off: "exactly which colours, what shape, what moved".
//
// Public (allow-listed under /api/dreamfield/ in index.js) but rate-limited in-service, matching
// perceive.js. No API key required — only /root/vision-venv (Pillow + numpy + vtracer).
module.exports = function (app) {
  const { execFile } = require('child_process');
  const fs = require('fs');
  const path = require('path');
  const os = require('os');
  const VP = '/root/vision-venv/bin/python';
  const SK = path.join(__dirname, '..', '..', 'public', 'skills', 'vision-skills');
  const RATE = {};   // ip → timestamps (12/min)

  function runPy(args, cb) {
    execFile(VP, args, { timeout: 30000, maxBuffer: 3 * 1024 * 1024 }, cb);
  }

  function parsePalette(s) {
    const out = [];
    String(s).split('\n').forEach(function (ln) {
      const m = ln.match(/^\s*(#[0-9A-Fa-f]{6})\s+([\d.]+)%/);
      if (m) out.push({ hex: m[1], pct: parseFloat(m[2]) });
    });
    return out.slice(0, 6);
  }

  function parseDiff(s) {
    const om = String(s).match(/overall difference:\s*([\d.]+)%/);
    const boxes = [];
    String(s).split('\n').forEach(function (ln) {
      const m = ln.match(/x1:\s*(\d+),\s*y1:\s*(\d+),\s*x2:\s*(\d+),\s*y2:\s*(\d+)/);
      if (m) boxes.push({ x1: +m[1], y1: +m[2], x2: +m[3], y2: +m[4] });
    });
    return { overall: om ? parseFloat(om[1]) : null, boxes: boxes.slice(0, 8) };
  }

  app.post('/api/dreamfield/see', function (req, res) {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    RATE[ip] = (RATE[ip] || []).filter(function (t) { return now - t < 60e3; });
    if (RATE[ip].length >= 12) return res.status(429).json({ ok: false, error: 'the eye rests — 12 perceptions/min' });
    RATE[ip].push(now);

    const b = req.body || {};
    const img = String(b.image || '');
    if (!img || img.length < 100) return res.status(400).json({ ok: false, error: 'image (base64 jpeg, no data: prefix) required' });
    if (img.length > 3 * 1024 * 1024) return res.status(413).json({ ok: false, error: 'image too large (3MB cap)' });
    const prev = String(b.prevImage || '');
    const region = String(b.region || '').replace(/[^0-9,]/g, '').slice(0, 40);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dfsee-'));
    const imgPath = path.join(dir, 'in.png');
    try { fs.writeFileSync(imgPath, Buffer.from(img, 'base64')); }
    catch (e) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {} return res.status(400).json({ ok: false, error: 'bad base64' }); }
    let prevPath = null;
    if (prev && prev.length > 100) { prevPath = path.join(dir, 'prev.png'); try { fs.writeFileSync(prevPath, Buffer.from(prev, 'base64')); } catch (e) { prevPath = null; } }

    const out = { ok: true, palette: null, geometry: null, change: null, model: 'local-pixels' };
    let pending = 2 + (prevPath ? 1 : 0);
    const finish = function () {
      if (--pending === 0) {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
        res.json(out);
      }
    };

    // 1. palette — dominant colours (exact values, not prose)
    const dcArgs = [path.join(SK, 'scripts', 'dominant_colors.py'), imgPath];
    if (region) dcArgs.push('--region', region);
    runPy(dcArgs, function (err, so) { if (!err) out.palette = parsePalette(so); finish(); });

    // 2. geometry — trace to SVG (exact shape, from the pixels)
    const trArgs = [path.join(SK, 'bin', 'trace'), imgPath, '--polygon'];
    if (region) trArgs.push('--region', region);
    runPy(trArgs, function (err, so) { if (!err) out.geometry = { svg: String(so).slice(0, 6000) }; finish(); });

    // 3. change — pixel_diff vs the previous frame (exact where-it-moved)
    if (prevPath) runPy([path.join(SK, 'scripts', 'pixel_diff.py'), prevPath, imgPath], function (err, so) { if (!err) out.change = parseDiff(so); finish(); });
  });

  console.log('[vision-local] /api/dreamfield/see ready — Percy pixel-truth eye (local, no key)');
};
