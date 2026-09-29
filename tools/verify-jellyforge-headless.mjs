#!/usr/bin/env node
/* verify-jellyforge-headless.mjs — headless proof the Jellyforge scape wires up end-to-end:
 * all five modules served, the jelly spawns, steering + gestures + hud + audio all work in a real browser. */
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--enable-unsafe-swiftshader', '--use-gl=swiftshader'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('http://127.0.0.1:3000/jellyforge/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise((r) => setTimeout(r, 3000));

const state = await page.evaluate(() => {
  const C = window.JellyforgeCore, S = window.JellyforgeSteer, G = window.JellyforgeGestures,
        H = window.JellyforgeHud, A = window.JellyforgeAudio, HZ = window.JellyforgeHazards, M = window.JellyforgeMoon,
        FR = window.JellyforgeFriends, WV = window.JellyforgeWeave, WH = window.JellyforgeWhispers,
        SP = window.JellyforgeSpawn, Q = window.JellyforgeQuests, CM = window.JellyforgeCinematics, LV = window.JellyforgeLevels, OA = window.JellyforgeOasis, WD = window.JellyforgeWisdom, SV = window.JellyforgeSave, FF = window.JellyforgeForge;
  const mods = { core: !!C, steer: !!S, gestures: !!G, hud: !!H, audio: !!A, hazards: !!HZ, moon: !!M, friends: !!FR, weave: !!WV, whispers: !!WH, spawn: !!SP, quests: !!Q, cinematics: !!CM, levels: !!LV, oasis: !!OA, wisdom: !!WD, save: !!SV, forge: !!FF };

  // absorption + union (core)
  const j = C.makeJelly({ radius: 0.02 });
  C.absorb(j, C.makeWisp('gold', 0.01));
  C.absorb(j, C.makeWisp('violet', 0.01));
  const a = C.makeJelly({ radius: 0.5, frequency: 'azure', unionCharge: 100 });
  const b = C.makeJelly({ radius: 0.4, frequency: 'green', unionCharge: 100 });
  const u = C.tryUnion(a, b);
  const s = u && !u.error ? C.resolveUnion(u) : null;

  // steering (analogue)
  const st = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  S.steerTick(st, { x: 5, y: 0, z: 0 }, 0.1);

  // gestures
  const tap = G.classify({ points: [{ x: 0, y: 0, t: 0 }, { x: 4, y: 3, t: 90 }] });

  return {
    mods,
    canvas: !!document.querySelector('canvas'),
    hudRendered: !!document.querySelector('.jf-stage'),
    hudStage: document.querySelector('.jf-stage') ? document.querySelector('.jf-stage').textContent : null,
    grew: j.radius > 0.02,
    intel: j.intelligence,
    union60: s ? Math.abs(s.a.mass - s.total * 0.6) < 1e-9 : false,
    steered: st.vel.x > 0,
    tapRecognised: tap === 'tap',
    humPitch: A.freqForRadius(0.02) > A.freqForRadius(1),
    thornPursues: HZ.thornTick(HZ.makeThorn({ x: 5, z: 0 }, 0.03, 0.6), { x: 0, z: 0 }, 1).pos.x < 5,
    moonProgress: M.progressToMoon(M.MOON_EAT_RADIUS) === 1,
    crimsonEatsSilver: FR.makeFriend('crimson').eats === 'silver',
    weaveAwake: WV.weaveState(100).state === 'awake',
    whisperLeverage: WH.whisperFor('Shaper').indexOf('leverage') >= 0,
    foodScales: SP.wispRange('gold', 10)[1] < 10,
    questShown: document.getElementById('quest') ? document.getElementById('quest').textContent.indexOf('Grow') >= 0 : false,
    cinemaScripted: CM.script('Spark').beats.length === 4,
    krakenEscalates: WV.tendrilCount(10000) > WV.tendrilCount(50),
    levelsEscalate: LV.foodDensity('World-Jelly') > LV.foodDensity('Spark'),
    oasisLoops: (function () { var wj = C.makeJelly({ radius: 100000, intelligence: 400 }); return Math.abs(OA.shrinkByChoice(wj).kept.wisdom - 400) < 1e-9; })(),
    wisdomPerceives: !WD.canSee(0, 'silver') && WD.canSee(100, 'anything'),
    transmutes: WD.transmute({ mass: 100, intelligence: 10 }, { frequency: 'black', mass: 20 }).converted === 'black',
    saves: (function () { var j = C.makeJelly({ radius: 0.02 }); j.intelligence = 9; var s = SV.serialize(j); var j2 = C.makeJelly({ radius: 0.02 }); return SV.restore(j2, s) === j2 && j2.intelligence === 9; })(),
    composes: (function () { var c = FF.compose({ player: { frequency: 'violet', radius: 0.5, pos: { x: 0, y: 0, z: 0 } }, wisps: [{ frequency: 'gold', radius: 0.01, pos: { x: 1, z: 1 } }] }); return FF.validate(c) && c.items.length === 2; })(),
    howto: !!document.getElementById('howto'),
  };
});
console.log('STATE  ' + JSON.stringify(state));
console.log('ERRORS ' + (errors.length ? JSON.stringify(errors.slice(0, 5)) : 'none'));
await browser.close();
