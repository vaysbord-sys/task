// Re-time pace-harness games (recorded with the 'cut' timeline: tap minor 4.2 / wound 4.8 / ko 5.5 s after the throw)
// to the judge's binding V4 timeline (V4-combat.md §3.2): minor 4.2 / wound 4.8 / ko 6.2 s. Exact: per-game kinds counts.
const agg = require(process.argv[2] + '/agg.js');
const D = { minor: +process.argv[4] || 0, wound: +process.argv[5] || 0, ko: +process.argv[6] || 0.7 };
for (const f of process.argv.slice(3, 4)) {
  const G = agg.load(f);
  G.forEach(g => { g.rt = g.realMin + ((g.kinds.minor||0)*D.minor + (g.kinds.wound||0)*D.wound + (g.kinds.ko||0)*D.ko) / 60; });
  const tu = G.filter(g => g.reason === 'time');
  const b = G.reduce((s,g)=>s+g.battles,0), bs = G.reduce((s,g)=>s+g.battleSec+(g.kinds.minor||0)*D.minor+(g.kinds.wound||0)*D.wound+(g.kinds.ko||0)*D.ko,0);
  console.log(f.split('/').pop(), JSON.stringify({ n: G.length, allP50: +agg.q(G.map(g=>g.rt),.5).toFixed(2), allP90: +agg.q(G.map(g=>g.rt),.9).toFixed(2),
    timeUpP50: +agg.q(tu.map(g=>g.rt),.5).toFixed(2), timeUpP90: +agg.q(tu.map(g=>g.rt),.9).toFixed(2), timeUpMax: +Math.max(...tu.map(g=>g.rt)).toFixed(2), battleSecMean: +(bs/b).toFixed(2) }));
}
