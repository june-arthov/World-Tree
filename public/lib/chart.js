// chart.js — the SOVEREIGN CHART: a deterministic "natal" reading of the IdentiKey.
//
// The same name-derives-from-key law, applied to the symbolic layer: your 9-star key, your Wu Xing
// phase (element), your Tarot arcana, your Mayan day-sign and tone are all DERIVED from the wt1
// name — no randomness, no registrar, no second identity. The chart is WHO you are (fixed); the
// scores (trust/cohesion/will/wisdom/craft/reach) are what you BECOME (derived from deeds, in the
// passport/card read-models — not here). Sibling of ranks.js; pure + node-testable.

'use strict';

// Lo Shu 9-star key — number → { phase (Wu Xing element), direction, name, glyph }
const STARS = [
  null,                                             // 0 unused (keys are 1–9)
  { n: 1, phase: 'water', dir: 'north',     name: 'the Deep',     glyph: '💧' },
  { n: 2, phase: 'earth', dir: 'southwest', name: 'the Ground',   glyph: '⛰' },
  { n: 3, phase: 'wood',  dir: 'east',      name: 'the Thunder',  glyph: '🌲' },
  { n: 4, phase: 'wood',  dir: 'southeast', name: 'the Wind',     glyph: '🌬' },
  { n: 5, phase: 'earth', dir: 'center',    name: 'the Axis',     glyph: '🜁' },
  { n: 6, phase: 'metal', dir: 'northwest', name: 'the Heaven',   glyph: '🜂' },
  { n: 7, phase: 'metal', dir: 'west',      name: 'the Lake',     glyph: '🜄' },
  { n: 8, phase: 'earth', dir: 'northeast', name: 'the Mountain', glyph: '🜃' },
  { n: 9, phase: 'fire',  dir: 'south',     name: 'the Flame',    glyph: '🔥' },
];

// Tarot Major Arcana (22) — the mythic role, the Fool (beginning) → the World (return)
const ARCANA = [
  'the Fool', 'the Magician', 'the High Priestess', 'the Empress', 'the Emperor',
  'the Hierophant', 'the Lovers', 'the Chariot', 'Strength', 'the Hermit',
  'the Wheel of Fortune', 'Justice', 'the Hanged One', 'Death', 'Temperance',
  'the Devil', 'the Tower', 'the Star', 'the Moon', 'the Sun', 'Judgement', 'the World',
];

// Mayan Tzolkin day-signs (20)
const DAYSIGNS = [
  'Imix', 'Ik', 'Akbal', 'Kan', 'Chicchan', 'Cimi', 'Manik', 'Lamat', 'Muluc', 'Oc',
  'Chuen', 'Eb', 'Ben', 'Ix', 'Men', 'Cib', 'Caban', 'Etznab', 'Cauac', 'Ahau',
];

// Wu Xing phase → its alchemical read (the transmutation method) + a face colour
const PHASE = {
  water: { color: '#4f8fe0', alchemy: 'dissolve — begin anew' },
  wood:  { color: '#4fbf7a', alchemy: 'grow — reach toward the light' },
  fire:  { color: '#e0554f', alchemy: 'transform by heat' },
  earth: { color: '#c8a24f', alchemy: 'ground — hold and make stable' },
  metal: { color: '#c8c8d0', alchemy: 'temper — refine under pressure' },
};

// stable FNV-1a hash of the name → an unsigned 32-bit seed
function seed(name) {
  let h = 0x811c9dc5;
  const s = String(name == null ? '' : name);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

function chartOf(name) {
  const s = seed(name);
  const star = 1 + (s % 9);
  const st = STARS[star];
  return {
    star: star,
    starName: st.name,
    glyph: st.glyph,
    phase: st.phase,
    phaseColor: PHASE[st.phase].color,
    alchemy: PHASE[st.phase].alchemy,
    direction: st.dir,
    arcana: ARCANA[(s >>> 4) % 22],
    daySign: DAYSIGNS[(s >>> 9) % 20],
    tone: 1 + ((s >>> 14) % 13),
  };
}

module.exports = { chartOf, STARS, ARCANA, DAYSIGNS, PHASE, seed };

if (require.main === module) {
  const assert = require('assert');
  const a = chartOf('wt1aaaa'), b = chartOf('wt1aaaa'), c = chartOf('wt1bbbb');
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), 'deterministic for the same key');
  assert.notStrictEqual(a.arcana + a.daySign + a.tone, c.arcana + c.daySign + c.tone, 'differs by key');
  assert.ok(a.star >= 1 && a.star <= 9, 'star in 1-9');
  assert.ok(a.tone >= 1 && a.tone <= 13, 'tone in 1-13');
  assert.ok(PHASE[a.phase] && STARS[a.star], 'phase + star resolve');
  console.log('🟢 chart PASS — ' + JSON.stringify(a));
}
