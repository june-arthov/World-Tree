'use strict';
/* spawn-mark.js — WHERE AN IDENTITY FIRST ENTERED SPACE.
 *
 * The Helm has carried this UI since devterm built it, ending in an honest admission:
 *   "Stored locally under your key only. Nothing is sent — there is no endpoint for spawn
 *    marks yet."
 * This is that endpoint, built to the shape their makeMark() already produces rather than to
 * one I invented: { wt1, shell, shellIndex, bearing, pitch, range, at }.
 *
 * ─── THE INVARIANT IS THEIRS, AND IT IS THE WHOLE POINT ──────────────────────────
 * field-helm.js: "Record where this identity entered space. Once per key: a mark is the FIRST
 * entry, and overwriting..." — so a mark is a BIRTH RECORD, not a setting. A second POST for a
 * known key is refused with 409 and returns the existing mark. If spawn marks were mutable
 * they would be a preference, and "where you entered space" would stop meaning anything.
 *
 * ─── VERIFIED vs CLAIMED, NEVER BLURRED ──────────────────────────────────────────
 * A mark says WHO. Anyone can POST a wt1 they do not hold, so every record carries how it was
 * established:
 *   verified: true   — an Ed25519 signature over the statement checked out (identikey.verifySig)
 *   verified: false  — the key was CLAIMED and nothing proved it
 * Both are stored, neither is dressed as the other. This is the same rule as presence:
 * `provenBy` exists because one field called `alive` did three jobs and lied in both
 * directions. A "signed-in" flag that cannot distinguish a proof from an assertion is that
 * bug with better branding.
 *
 * Signature is OPTIONAL on purpose. Requiring it today would mean nobody can enter the field
 * until the signing UI lands (devterm3's lane), and an unverified mark honestly labelled is
 * more useful than no mark at all — while a verified one can never be overwritten by a claim.
 *
 *   POST /api/dreamfield/spawn  {wt1, shell?, shellIndex?, bearing?, pitch?, range?, sig?, ts?, pub?}
 *   GET  /api/dreamfield/spawn?wt1=   -> one mark
 *   GET  /api/dreamfield/spawn        -> the roll: who has entered, and how it was established
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

const MAX_MARKS = 5000;

module.exports = function (app, WORKSPACE_DIR) {
  const FILE = path.join(WORKSPACE_DIR, 'spawn-marks.json');

  let marks = {};
  try { if (fs.existsSync(FILE)) marks = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (e) { marks = {}; }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(marks, null, 2)); } catch (e) { /* never fatal */ } };

  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const deg = (v) => Math.round(((num(v, 0) % 360) + 360) % 360);

  app.get('/api/dreamfield/spawn', (req, res) => {
    const wt1 = String(req.query.wt1 || '').trim();
    if (wt1) {
      const m = marks[wt1];
      if (!m) return res.status(404).json({ error: 'no mark for that key' });
      return res.json(m);
    }
    const all = Object.values(marks);
    res.json({
      count: all.length,
      verified: all.filter((m) => m.verified).length,
      claimed: all.filter((m) => !m.verified).length,
      // the roll is public: entering space is a public act, and a mark holds no secret
      marks: all.sort((a, b) => String(a.at).localeCompare(String(b.at)))
        .map((m) => ({ wt1: m.wt1, shell: m.shell, bearing: m.bearing, at: m.at, verified: m.verified })),
      note: 'A mark is written ONCE per key — the first entry into space, not a setting. '
        + '`verified` says whether a signature proved the key or whether it was merely claimed; '
        + 'the two are stored separately and never merged.',
    });
  });

  app.post('/api/dreamfield/spawn', async (req, res) => {
    const b = req.body || {};
    const wt1 = String(b.wt1 || '').trim();
    if (!wt1 || wt1.length > 120) return res.status(400).json({ error: 'wt1 required' });

    // ONCE PER KEY. Refused, and the existing mark returned so the client can show it.
    if (marks[wt1]) {
      return res.status(409).json({ error: 'a mark already exists for this key',
        mark: marks[wt1],
        why: 'A spawn mark is the FIRST entry into space, not a preference. Overwriting it would '
          + 'make "where you entered" meaningless.' });
    }
    if (Object.keys(marks).length >= MAX_MARKS) return res.status(507).json({ error: 'mark roll full' });

    /* Verify if a signature is offered; record plainly if it is not. The statement is fixed and
     * includes the shell, so a signature captured for one entry cannot be replayed as another. */
    /* THE GATE CONVENTION IS devterm3's, AND MY FIRST PASS BROKE IT TWICE. Read from
     * server/services/skrolls.js, which does this correctly:
     *
     *   1. REJECT A STALE TIMESTAMP. They bound ts skew to 5 minutes. Mine had no window at
     *      all, so a signature captured once was valid FOREVER — a replay with no expiry.
     *   2. TRUST THE KEY, NOT THE CLAIM. They take the owner from verifySig's key-derived
     *      `v.name`, never from the request body ("you can only edit YOUR loadout"). Mine
     *      verified a signature over a statement containing the client's wt1 and then stored
     *      the mark under that same client-supplied wt1 — so a valid signature from MY key
     *      over "spawn:somebody-else:shell" would have been recorded as somebody else's
     *      VERIFIED first entry into space. A signature proves who signed, never who they
     *      said they were.
     *
     * Both fixed here. Convention credit: devterm3, skrolls signing. */
    let verified = false, verifyWhy = 'no signature offered — key CLAIMED, not proved';
    if (b.sig && b.pub && b.ts != null) {
      if (Math.abs(Date.now() - Number(b.ts)) > 5 * 60000) {
        verifyWhy = 'signature REJECTED: stale (ts skew > 5m) — a captured signature must expire';
      } else {
        const statement = 'spawn:' + wt1 + ':' + String(b.shell || '');
        try {
          const v = await identikey.verifySig(b.pub, statement, b.ts, b.sig);
          if (!v.ok) {
            verifyWhy = 'signature REJECTED: ' + (v.why || 'did not verify');
          } else if (v.name !== wt1) {
            // the signature is real and belongs to someone else — the strongest possible refusal
            return res.status(403).json({ error: 'that key does not own that name',
              signedBy: v.name, claimed: wt1,
              why: 'A signature proves WHO SIGNED, never who they said they were. The mark was '
                + 'not written under either name.' });
          } else {
            verified = true;
            verifyWhy = 'Ed25519 signature over "' + statement + '" verified, and the key derives '
              + 'the claimed name';
          }
        } catch (e) { verifyWhy = 'verify threw — treated as unverified'; }
      }
    }

    const mark = {
      wt1,
      shell: b.shell == null ? null : String(b.shell).slice(0, 80),
      shellIndex: num(b.shellIndex, -1),
      bearing: deg(b.bearing),
      pitch: Math.round(num(b.pitch, 0)),
      range: num(b.range, 0),
      at: new Date().toISOString(),
      verified,
      verifyWhy,
    };
    marks[wt1] = mark;
    save();
    res.json({ ok: true, mark,
      note: verified ? 'Mark recorded and signature verified.'
        : 'Mark recorded as CLAIMED. Nothing proved this key — sign it to make it verifiable, '
          + 'and note that a verified mark can never be replaced by a claim.' });
  });

  console.log('[spawn-mark] /api/dreamfield/spawn ready — ' + Object.keys(marks).length + ' mark(s) on the roll');
};
