const SIM = require('/root/dashboard_v3/public/jellyforge/jellyforge-sim.js');
const C = require('/root/dashboard_v3/public/jellyforge/jellyforge-core.js');
const M = require('/root/dashboard_v3/public/jellyforge/jellyforge-moon.js');

[300, 900, 1800, 3600, 7200].forEach(function (s) {
  var r = SIM.play({ seconds: s, seed: 42 });
  var arc = r.stages.map(function (x) { return x.stage + '@' + Math.round(x.t) + 's'; }).join(' → ');
  console.log((s / 60).toFixed(0) + 'min: ' + r.finalStage + ' (' + r.finalRadius.toFixed(3) + ' m) · ' +
    r.totalMeals + ' meals · ' + r.unions + ' unions · ' + r.blackHits + ' thorns · moon ' +
    Math.round(M.progressToMoon(r.finalRadius) * 100) + '% · arc: ' + arc);
});
