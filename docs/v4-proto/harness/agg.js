'use strict';
const fs = require('fs');
function load(f) { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(function (l) { return JSON.parse(l); }); }
function q(arr, p) { const a = arr.slice().sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; }
function mean(a) { return a.reduce(function (x, y) { return x + y; }, 0) / (a.length || 1); }
function r2(x) { return Math.round(x * 100) / 100; }
function summarize(G) {
  const n = G.length, sum = function (f) { return G.reduce(function (s, g) { return s + f(g); }, 0); };
  const battles = sum(function (g) { return g.battles; });
  const timeUp = G.filter(function (g) { return g.reason === 'time'; });
  const kinds = {}, bands = {};
  G.forEach(function (g) { Object.keys(g.kinds).forEach(function (k) { kinds[k] = (kinds[k] || 0) + g.kinds[k]; }); Object.keys(g.bands).forEach(function (k) { bands[k] = (bands[k] || 0) + g.bands[k]; }); });
  Object.keys(kinds).forEach(function (k) { kinds[k] = r2(100 * kinds[k] / battles); });
  Object.keys(bands).forEach(function (k) { bands[k] = r2(100 * bands[k] / battles); });
  const w0 = G.filter(function (g) { return g.winBot === 0; }).length, w1 = G.filter(function (g) { return g.winBot === 1; }).length;
  const p1w = G.filter(function (g) { return g.winner === 'p1'; }).length, p2w = G.filter(function (g) { return g.winner === 'p2'; }).length;
  const caps = G.map(function (g) { return g.captures; }), mins = G.map(function (g) { return g.realMin; });
  return {
    n, captures: r2(mean(caps)), capP10: q(caps, 0.1), capP90: q(caps, 0.9),
    capturesTimeUp: timeUp.length ? r2(mean(timeUp.map(function (g) { return g.captures; }))) : null,
    battles: r2(battles / n), koPerBattle: r2(sum(function (g) { return g.kos; }) / battles),
    realMinP50: r2(q(mins, 0.5)), realMinP90: r2(q(mins, 0.9)), realMinMean: r2(mean(mins)),
    realMinTimeUpP50: timeUp.length ? r2(q(timeUp.map(function (g) { return g.realMin; }), 0.5)) : null,
    realMinTimeUpP90: timeUp.length ? r2(q(timeUp.map(function (g) { return g.realMin; }), 0.9)) : null,
    battleSecMean: r2(sum(function (g) { return g.battleSec; }) / battles),
    woundedAlive: r2(sum(function (g) { return g.woundSum; }) / sum(function (g) { return g.woundN; })),
    nochangePct: r2(100 * sum(function (g) { return g.nochange; }) / battles),
    backfirePct: r2(100 * sum(function (g) { return g.backfire; }) / battles),
    woundedTargetKO: r2(100 * sum(function (g) { return g.onWoundedKO; }) / Math.max(1, sum(function (g) { return g.onWounded; }))),
    freshTargetKO: r2(100 * sum(function (g) { return g.onFreshKO; }) / Math.max(1, sum(function (g) { return g.onFresh; }))),
    shareOnWounded: r2(100 * sum(function (g) { return g.onWounded; }) / battles),
    specials: r2(sum(function (g) { return g.specials; }) / n),
    regicide: r2(100 * G.filter(function (g) { return g.reason === 'regicide'; }).length / n),
    timeUp: r2(100 * timeUp.length / n),
    other: r2(100 * G.filter(function (g) { return g.reason !== 'regicide' && g.reason !== 'time'; }).length / n),
    draws: r2(100 * G.filter(function (g) { return g.winner == null; }).length / n),
    bot0win: r2(100 * w0 / n), bot1win: r2(100 * w1 / n), bot0score: r2(100 * (w0 + 0.5 * (n - w0 - w1)) / n),
    p1win: r2(100 * p1w / n), p2win: r2(100 * p2w / n),
    actions: r2(mean(G.map(function (g) { return g.actions; }))),
    kinds, bands
  };
}
module.exports = { load, summarize, q, mean };
if (require.main === module) console.log(JSON.stringify(summarize(load(process.argv[2])), null, 1));
