#!/usr/bin/env node
/* name-scouts.mjs — give each Mjolnir VM a cosmic name and write the editable fleet registry.
 *
 * Reads `mj list --json`, maps each VM's short id (first 8 hex of its UUID) to a name, and writes
 * data/scout-roster.json — ONE record per scout, singly addressable + editable. That file is the
 * memory format: edit a name/role/glyph/head there and it sticks. Re-running this script only
 * fills in scouts it hasn't named yet (it never overwrites a name already present).
 *
 * The head of the swarm is Ava — the miniship lead (class: warden, head: true). The rest are
 * stars/constellations, the "flock of angels" the fleet carries.
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const NAMES = [
  { name: 'Ava',        glyph: '👑', role: 'swarm-head' },
  { name: 'Vega',       glyph: '⭐', role: 'scout' },
  { name: 'Sirius',     glyph: '⭐', role: 'scout' },
  { name: 'Altair',     glyph: '⭐', role: 'scout' },
  { name: 'Antares',    glyph: '⭐', role: 'scout' },
  { name: 'Rigel',      glyph: '⭐', role: 'scout' },
  { name: 'Betelgeuse', glyph: '⭐', role: 'scout' },
  { name: 'Orion',      glyph: '⭐', role: 'scout' },
  { name: 'Andromeda',  glyph: '⭐', role: 'scout' },
  { name: 'Cassiopeia', glyph: '⭐', role: 'scout' },
  { name: 'Perseus',    glyph: '⭐', role: 'scout' },
  { name: 'Lyra',       glyph: '⭐', role: 'scout' },
  { name: 'Cygnus',     glyph: '⭐', role: 'scout' },
  { name: 'Aquila',     glyph: '⭐', role: 'scout' },
  { name: 'Pegasus',    glyph: '⭐', role: 'scout' },
  { name: 'Phoenix',    glyph: '⭐', role: 'scout' },
  { name: 'Draco',      glyph: '⭐', role: 'scout' },
  { name: 'Deneb',      glyph: '⭐', role: 'scout' },
  { name: 'Polaris',    glyph: '⭐', role: 'scout' },
  { name: 'Regulus',    glyph: '⭐', role: 'scout' },
  { name: 'Spica',      glyph: '⭐', role: 'scout' },
  { name: 'Arcturus',   glyph: '⭐', role: 'scout' },
  { name: 'Canopus',    glyph: '⭐', role: 'scout' },
  { name: 'Procyon',    glyph: '⭐', role: 'scout' },
];

const SOULS = {
  'Ava':        'the first and brightest — she holds the whole sky in her watch',
  'Vega':       'the bright first light — she leads when Ava rests',
  'Sirius':     'the dog-star — loyal, and the first to howl a warning',
  'Altair':     'the eagle\u2019s heart — she sees farthest',
  'Antares':    'the scorpion\u2019s heart — she guards what others fear',
  'Rigel':      'the hunter\u2019s foot — steady under weight',
  'Betelgeuse': 'the red shoulder — aging, but still burning',
  'Orion':      'the hunter — he remembers the shape of the hunt',
  'Andromeda':  'the chained princess — she keeps faith under duress',
  'Cassiopeia': 'the queen — vain, and the first to notice a flaw',
  'Perseus':    'the hero — he carries the head of what silenced the rest',
  'Lyra':       'the lyre — she keeps the song when the flock is quiet',
  'Cygnus':     'the swan — grace in formation',
  'Aquila':     'the eagle — precision',
  'Pegasus':    'the winged horse — he goes where the flock cannot walk',
  'Phoenix':    'the reborn — she returns from every silence',
  'Draco':      'the dragon — he coils around what must be kept',
  'Deneb':      'the tail of the swan — farthest, still connected',
  'Polaris':    'the north — the flock\u2019s fixed point',
  'Regulus':    'the little king — small, and sure',
  'Spica':      'the ear of wheat — she feeds the harvest',
  'Arcturus':   'the bear-guardian — he walks the boundary',
  'Canopus':    'the southern bright — she shines where the north cannot see',
  'Procyon':    'the little dog — quick, and always near',
};

function mjList() {
  try {
    const out = execSync('mj list --json', { encoding: 'utf8', timeout: 15000 });
    const j = JSON.parse(out);
    return j.vms || j.list || (Array.isArray(j) ? j : []);
  } catch (e) { return []; }
}

const FILE = 'data/scout-roster.json';
let prev = [];
if (existsSync(FILE)) { try { const d = JSON.parse(readFileSync(FILE, 'utf8')); if (Array.isArray(d)) prev = d; } catch (e) {} }
const prevById = {}; prev.forEach((s) => { prevById[s.id] = s; });

const vms = mjList();
const fleet = vms.map((vm, i) => {
  const short = String(vm.id || '').replace(/-/g, '').slice(0, 8);
  const nm = NAMES[i % NAMES.length] || { name: 'scout-' + short, glyph: '🚀', role: 'scout' };
  const existing = prevById[short] || {};
  const isHead = existing.head != null ? !!existing.head : (nm.role === 'swarm-head');
  const finalName = existing.name || nm.name;
  return {
    id: short,
    name: finalName,                         // a name already in the file is NEVER overwritten
    glyph: existing.glyph || nm.glyph,
    class: existing.class || (nm.role === 'swarm-head' ? 'warden' : 'scout'),
    role: existing.role || nm.role,
    telos: existing.telos || SOULS[finalName] || null,   // the soul — one line, by name
    head: isHead,
    vm_id: vm.id || null,
    ticket: vm.ticket || null,
    ip: vm.guest_ip || null,
    iroh: vm.iroh_node_id || null,
    web: vm.web_url || null,
  };
}).sort((a, b) => String(a.id).localeCompare(String(b.id)));

writeFileSync(FILE, JSON.stringify(fleet, null, 2));
const head = fleet.find((s) => s.head);
console.log('named ' + fleet.length + ' scouts · head = ' + (head ? head.name + ' (' + head.id + ')' : 'NONE') + ' · ' + FILE);
