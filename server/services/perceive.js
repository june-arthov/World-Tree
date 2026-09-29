// perceive.js — POST /api/dreamfield/perceive — THE PERCEIVING EYE (Pointing Hand P1, Fable's lane).
// Takes a viewport capture WITH the ink drawn on it → the vision lane (Kimi b.image) → structured
// annotation JSON: what is being pointed at, region, shape/scale/quality notes, intent. Every
// perception is witnessed as a leaf. Bounded + rate-kind (the sky whispers law applies to compute).
// Design canon: /skills/pen-overlay/. The note-card UX over this endpoint is Kimi's lane.
//
// SpatialBot P2 — a SPATIAL fast-path: when the request carries a { spatial: {op, ...} } question,
// it is answered by the geometry (field-perceive — depth/size/distance/bearing/containment) as an
// exact number, WITHOUT a vision-model call. Ground truth first, vision second — no compute burned
// on a question the field can answer exactly.
module.exports = function (app) {
  const http = require('http');
  const RATE = {};   // ip → timestamps (6/min)
  const FieldPerceive = require('../../public/dreamfield1/field-perceive.js');

  function callKimi(body, cb) {
    const payload = JSON.stringify(body);
    const rq = http.request({ host: 'localhost', port: 3000, path: '/api/kimi/ask', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 190000 },
      (r) => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { cb(null, JSON.parse(d)); } catch (e) { cb(e); } }); });
    rq.on('error', cb); rq.on('timeout', () => { rq.destroy(); cb(new Error('vision timeout')); });
    rq.write(payload); rq.end();
  }

  app.post('/api/dreamfield/perceive', (req, res) => {
    const b = req.body || {};

    // 🧭 spatial fast-path (SpatialBot P2): a spatial question is COMPUTED, not guessed.
    if (b.spatial && b.spatial.op) {
      const r = FieldPerceive.query(b.spatial);
      if (!r.ok) return res.status(400).json({ ok: false, error: r.text });
      try { require('./tree-trunk').record({ who: 'geometry', what: { kind: 'spatial-answered', op: r.op, text: String(r.text).slice(0, 200) } }, 'perceive'); } catch (e) {}
      return res.json({ ok: true, spatial: r });
    }

    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    RATE[ip] = (RATE[ip] || []).filter(t => now - t < 60e3);
    if (RATE[ip].length >= 6) return res.status(429).json({ ok: false, error: 'the eye rests — 6 perceptions/min' });
    RATE[ip].push(now);

    const img = String(b.image || '');
    if (!img || img.length < 100) return res.status(400).json({ ok: false, error: 'image (base64 jpeg, no data: prefix) required' });
    if (img.length > 3 * 1024 * 1024) return res.status(413).json({ ok: false, error: 'image too large (3MB cap)' });
    const hint = String(b.note || '').slice(0, 400);
    const room = String(b.room || 'dreamfield').slice(0, 40);

    const prompt = 'You are the PERCEIVING EYE of the dreamfield (dreamballz.com). The image is a 3D scene '
      + 'viewport with HAND-DRAWN INK on it (glowing blue strokes) — a human pointing at areas of focus. '
      + 'Perceive the POINTING: what is circled/underlined/arrowed, where, and what the gesture likely means. '
      + (hint ? ('The pointer added this note: "' + hint + '". ') : '')
      + 'Reply with PURE JSON ONLY, no prose, exactly this shape: '
      + '{"target":"<what is being pointed at>","region":"<where in view: e.g. upper-right near the earth limb>",'
      + '"qualities":{"shape":"<of the target>","scale":"<apparent size/scale>","notes":"<colors, motion, texture, anything notable>"},'
      + '"intent":"<best guess: inspect|change|admire|question|mark>","say":"<one warm sentence to the pointer>"}';

    callKimi({ text: prompt, image: img, imageType: (b.imageType === 'png' ? 'png' : 'jpeg'), model: 'kimi-k3', maxTokens: 4000 }, (err, j) => {
      if (err || !j || !j.ok) return res.status(502).json({ ok: false, error: 'vision lane: ' + ((j && j.error) || (err && err.message) || 'unavailable') });
      let ann = null;
      try { const m = String(j.text).match(/\{[\s\S]*\}/); if (m) ann = JSON.parse(m[0]); } catch (e) {}
      if (!ann) return res.json({ ok: false, error: 'eye saw but could not structure', raw: String(j.text).slice(0, 400) });
      try { require('./tree-trunk').record({ who: 'kimi', what: { kind: 'ink-perceived', ref: room, note: ('saw: ' + (ann.target || '?') + ' — ' + (ann.intent || '?')).slice(0, 200) } }, 'perceive'); } catch (e) {}
      res.json({ ok: true, annotation: ann, model: j.model || 'kimi', room });
    });
  });

  console.log('[perceive] /api/dreamfield/perceive ready — the perceiving eye (pen-overlay P1)');
};
