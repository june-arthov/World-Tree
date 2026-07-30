/* ══════════════════════════════════════════════════════════════
   check-galaxy.node.js — one gate for the rebuilt dreamfield's maths.
   Runs each module's own self-test (they live beside the code they check, so a change and its proof
   are never separated) and reports a single verdict.
   The RENDER is verified separately, in the browser: tools/check-dreamfield-live.mjs
   Run: node tools/check-galaxy.node.js   →  GALAXY-CHECKS-OK
   ══════════════════════════════════════════════════════════════ */
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

const SUITES = [
  ['field-galaxy-core.js', 'units, the scale ladder, Milky Way structure, the Sun\'s constants, blackbody colour'],
  ['field-galaxy.js',      'disc sampling against the exponential-disc law, spiral geometry, arm membership'],
  ['field-sun.js',         'differential rotation, the shear, granulation scale, limb darkening'],
  ['field-planets.js',     'drawn size vs true size, screen rotation periods, retrograde direction'],
  ['field-stars.js',       'the BSC5P frame by naming Sirius/Canopus/Arcturus, magnitudes, sizes, colours'],
  ['field-moons.js',       "22 moons: every (a,T) against Kepler with the parent's GM, locking, libration"],
  ['field-smallbodies.js', 'Kirkwood gaps derived from Jupiter resonances, shower radiants and rates by date'],
  ['field-blackhole.js',   "Sgr A*: Rs from mass, shadow at 2.598 Rs = the EHT's 52 μas, Doppler beaming"],
  ['field-nearstars.js',   '26 neighbours: every distance cross-checked against its own distance modulus'],
  ['field-visitor.js',     'surface geometry and the view angles that place a visitor under the camera'],
  ['field-atmosphere.js',  "Bruneton scattering: derived coefficients, airmass, phase normalisation, the sunset"],
  ['field-jelbean.js',     "master's Blender export: scenery separation, fit factor, loader extension support"]
];

let failed = 0;
for (const [file, what] of SUITES) {
  const p = path.join(__dirname, '..', 'public', 'dreamfield', file);
  try {
    const out = execFileSync(process.execPath, [p], { encoding: 'utf8' }).trim();
    console.log('  ' + out.replace(/^🟢 /, '✓ ') + '   — ' + what);
  } catch (e) {
    failed++;
    console.error('  ✗ ' + file + ' FAILED');
    console.error(String(e.stdout || '') + String(e.stderr || ''));
  }
}
console.log('');
if (failed === 0) console.log('GALAXY-CHECKS-OK');
else { console.error(failed + ' suite(s) failed'); process.exit(1); }
