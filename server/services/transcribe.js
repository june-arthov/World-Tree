// transcribe.js — SOVEREIGN EARS (plan 63 E14). The client's webkitSpeechRecognition ships mic
// audio to Google's cloud; this endpoint replaces those rented ears with OUR OWN: Vosk small-en
// (68MB model at /root/vosk-model, offline) via ffmpeg -> 16k mono wav -> tools/transcribe.py
// (/root/vosk-env). Audio is written to a tmp file, transcribed, and DELETED — nothing retained,
// nothing leaves the box.
//
//   POST /api/transcribe          raw audio body (webm/ogg/wav/mp3, <=10MB, <=30s practical)
//                                 -> { text, engine:'vosk', sovereign:true, ms }
//   GET  /api/transcribe/health   -> { ok, engine, model } (devterm-mobile already probes this path)
//
// Bounded: 10MB cap, 12/hour/IP (CPU is shared with the world tree — 2 cores), 30s ffmpeg timeout.
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const { execFile } = require('child_process');

const PY = '/root/vosk-env/bin/python';
const SCRIPT = path.join(__dirname, '..', '..', 'tools', 'transcribe.py');
const MODEL = '/root/vosk-model';
const MAX_BYTES = 10 * 1024 * 1024;
const RATE_PER_HOUR = 12;

module.exports = function (app) {
  const ready = fs.existsSync(PY) && fs.existsSync(SCRIPT) && fs.existsSync(MODEL);
  const rate = {};
  function allow(ip) {
    const now = Date.now(); const b = rate[ip] = (rate[ip] || []).filter(t => now - t < 3600e3);
    if (b.length >= RATE_PER_HOUR) return false; b.push(now); return true;
  }

  app.get('/api/transcribe/health', (req, res) => res.json({ ok: ready, engine: 'vosk-small-en', sovereign: true, model: ready ? MODEL : null }));

  app.post('/api/transcribe', express.raw({ type: () => true, limit: MAX_BYTES }), (req, res) => {
    if (!ready) return res.status(503).json({ error: 'transcriber not installed' });
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    if (!allow(ip)) return res.status(429).json({ error: 'rate limit: ' + RATE_PER_HOUR + '/hour' });
    if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'raw audio body required' });
    const t0 = Date.now();
    const stem = path.join(os.tmpdir(), 'ears-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
    const inF = stem + '.in', wavF = stem + '.wav';
    const cleanup = () => { [inF, wavF].forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }); };
    try { fs.writeFileSync(inF, req.body); } catch (e) { return res.status(500).json({ error: 'tmp write failed' }); }
    execFile('ffmpeg', ['-y', '-i', inF, '-ar', '16000', '-ac', '1', '-f', 'wav', wavF], { timeout: 30000 }, (fe) => {
      if (fe) { cleanup(); return res.status(400).json({ error: 'audio decode failed' }); }
      execFile(PY, [SCRIPT, wavF], { timeout: 60000 }, (pe, stdout) => {
        cleanup();
        if (pe) return res.status(500).json({ error: 'transcription failed' });
        let out = {}; try { out = JSON.parse(stdout); } catch (e) {}
        if (out.error) return res.status(400).json({ error: out.error });
        res.json({ text: out.text || '', engine: 'vosk-small-en', sovereign: true, ms: Date.now() - t0 });
      });
    });
  });

  console.log('[ears] /api/transcribe ' + (ready ? 'ready — sovereign vosk (' + MODEL + ')' : 'NOT ready (missing vosk-env/model)'));
};
