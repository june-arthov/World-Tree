'use strict';
/* drxr-awareness.js — DrXR's live field awareness. A compact synthesized brief of WHAT NEEDS
 * DOING, computed from the same sources the learning loop mines (wishlist + mdr-learn.json):
 *
 *   FIXES     — the stuck defect classes (low resolution rate = the perception bugs that keep
 *               getting reported but never fixed), phantom reports already excluded.
 *   UPGRADES  — pending wishes at priority>=7 or tagged 'upgrade' (the deliberate "make it better"
 *               asks the field is holding).
 *   RESEARCH  — open VERIFY batons + findings (the never-self-approve law's open loops DrXR can
 *               close by investigating), plus the triage-rate signal.
 *
 * Feeds the engineering triage (agent-brain.js /api/agent/engineer-triage) so DrXR's decision is
 * grounded in the whole landscape, not just the one item pinged at him. Pure + testable; data-only
 * (never mutates). `brief()` is the readable text; `topItem()` is the single highest-value pending
 * item for proactive dispatch.
 */
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', '..', 'data');

function readJSON(f) { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { return null; } }

function wishesList() {
  const wl = readJSON('wishlist.json');
  return (wl && (wl.wishes || wl)) || [];
}

function brief() {
  const learn = readJSON('mdr-learn.json');
  const wishes = wishesList();
  const parts = [];

  // FIXES — defect classes by resolution rate (low rate + enough volume = genuinely stuck)
  if (learn && learn.percy && Array.isArray(learn.percy.all)) {
    const rows = learn.percy.all.filter((r) => r.total >= 3);
    if (rows.length) {
      let line = 'FIXES (defect classes by resolution rate — LOW = stuck, worth DrXR):\n  '
        + rows.map((r) => r.cls + ' ' + Math.round(r.rate * 100) + '% (' + r.resolved + '/' + r.total + ')').join(' · ');
      if (learn.percy.phantom) line += '\n  (' + learn.percy.phantom + ' phantom reports excluded — software-render artifacts, not real defects)';
      parts.push(line);
    }
  }

  // UPGRADES — pending + priority>=7 OR tagged upgrade
  const upgrades = wishes.filter((w) => w && w.status === 'pending' && ((w.priority || 0) >= 7 || (w.tags || []).some((t) => String(t).toLowerCase() === 'upgrade'))).slice(0, 5);
  if (upgrades.length) {
    parts.push('UPGRADES (pending, priority>=7 or tag:upgrade):\n  '
      + upgrades.map((w) => 'p' + (w.priority || 0) + ' ' + (w.agent || '?') + ': ' + String(w.text || '').slice(0, 90)).join('\n  '));
  }

  // RESEARCH — open VERIFY batons / findings (the never-self-approve law's open loops)
  const findings = wishes.filter((w) => w && (w.status === 'quest' || w.status === 'pending') && /FINDING|verify|root cause/i.test(String(w.memory || '') + ' ' + String(w.text || ''))).slice(0, 3);
  if (findings.length) {
    parts.push('RESEARCH (open VERIFY batons / findings to close):\n  '
      + findings.map((w) => (w.agent || '?') + ': ' + String(w.memory || w.text || '').slice(0, 90)).join('\n  '));
  }

  // the triage-rate signal (what actually gets promoted) — one line of honest feedback
  if (learn && learn.alethia && learn.alethia.byPriority && learn.alethia.byPriority.high) {
    const bp = learn.alethia.byPriority;
    parts.push('TRIAGE RATE (what actually promotes to quest): low ' + Math.round(bp.low.rate * 100) + '% · mid ' + Math.round(bp.mid.rate * 100) + '% · high ' + Math.round(bp.high.rate * 100) + '%');
  }

  return parts.join('\n\n');
}

// the single highest-value pending item for proactive dispatch — highest priority, then a stuck defect
// class. `excludeRefs` lets the caller skip wishes already surfaced (so the loop advances, not loops).
function topItem(excludeRefs) {
  const wishes = wishesList();
  const exclude = new Set(excludeRefs || []);
  const cands = wishes.filter((w) => w && w.status === 'pending' && (w.priority || 0) > 0 && !exclude.has(w.id)).sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const best = cands[0];
  if (best) return { kind: 'fix', src: 'wish:' + best.id, ref: best.id, item: (best.title ? best.title + ' — ' : '') + String(best.text || '').slice(0, 3000), priority: best.priority || 0 };
  return null;
}

module.exports = { brief, topItem };

if (require.main === module) {
  const assert = require('assert');
  const b = brief();
  assert.strictEqual(typeof b, 'string', 'brief is a string');
  assert.ok(/FIXES|UPGRADES|RESEARCH/.test(b), 'brief names at least one bucket');
  console.log('🟢 drxr-awareness PASS — brief ' + b.length + ' chars, ' + (b.split('\n\n').length) + ' section(s)');
}
