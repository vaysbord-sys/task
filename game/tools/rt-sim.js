#!/usr/bin/env node
/* TIMURAJI · real-time Auto Battle balance sim (V5 §11): node tools/rt-sim.js [seeds=40] [player=handsOff] [ai=veteran]
 * Prints the match shape (first contact, K.O.s, King kills, double tempo, overtime, duel, live fights) and the win rate of the
 * player policy against the AI level. Knobs are D.RT_V5 (js/data.js); never the dice bands, the King's 2 ❤ or the score.
 * Since 2026-12-06 (×2 slower pace, 16 v 16) the gate rows pool 3 × 150 seeds: bases 5 / 77777 / 123456 (5th argument). */
'use strict';
const path = require('path');
require(path.join(__dirname, '..', 'tests', 'load.js'));
const RT = require(path.join(__dirname, '..', 'js', 'rt.js')).rt;
require(path.join(__dirname, '..', 'js', 'ai-rt.js'));
// RTV5='{"TOKENS":{"ms":1100}}' node tools/rt-sim.js … tries a knob without editing data.js
function RT_V5() { return require(path.join(__dirname, '..', 'js', 'data.js')).data.RT_V5; }
function merge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) merge(a[k], b[k]); else a[k] = b[k]; } }
if (process.env.RTV5) merge(require(path.join(__dirname, "..", "js", "data.js")).data.RT_V5, JSON.parse(process.env.RTV5));

function sim(n, player, ai, base) {
  const out = { n: 0, win: 0, reasons: {}, kos: [], contact: [], dbl: 0, fightsMax: 0, fightSum: 0, ticks: 0, cards: [], acts: 0, len: [], errors: 0, side: { p1: {}, p2: {} } };
  for (let k = 0; k < n; k++) {
    const seed = (base || 1000) + k * 7919;
    let contact = null;
    const r = RT.run({ seed, ai: { p1: null, p2: ai }, human: ['p1'] }, { p1: player }, null, { noEvents: true, onStep: function (rs, evs) {
      for (const e of evs) { if (e.t === 'rtFight' && contact == null) contact = rs.t; if (e.t === 'rtMove' || e.t === 'rtFight') out.acts++; }
      const lf = RT.liveFights(rs, null); out.fightSum += lf; out.ticks++; if (lf > out.fightsMax) out.fightsMax = lf;
    } });
    const o = r.rs.over;
    out.n++;
    if (o.winner === 'p1') out.win++;
    out.reasons[o.reason] = (out.reasons[o.reason] || 0) + 1;
    out.kos.push(o.score.p1, o.score.p2);
    if (contact != null) out.contact.push(contact / 1000);
    if (r.rs.t >= RT_V5().CLOCK.doubleAt) out.dbl++;
    out.cards.push(r.rs.stats.p1.cards, r.rs.stats.p2.cards);
    out.len.push(r.rs.t / 1000);
    out.errors += r.rs.errors;
    ['p1', 'p2'].forEach(function (sd) { ['cards', 'orders', 'autoCards', 'wasted', 'kills', 'kingHits'].forEach(function (key) { out.side[sd][key] = (out.side[sd][key] || 0) + (+r.rs.stats[sd][key] || 0) / n; }); });
  }
  const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
  return { player, ai, n: out.n, winP1: +(out.win / out.n).toFixed(2), reasons: out.reasons, kosMed: med(out.kos), contactMed: med(out.contact),
    dbl: +(out.dbl / out.n).toFixed(2), fightsMean: +(out.fightSum / out.ticks).toFixed(2), fightsMax: out.fightsMax, cardsMed: med(out.cards),
    actsPerS: +(out.acts / (out.ticks / 10)).toFixed(2), lenMed: med(out.len), errors: out.errors,
    side: JSON.parse(JSON.stringify(out.side, function (k, v) { return typeof v === 'number' ? +v.toFixed(1) : v; })) };
}
if (require.main === module) {
  const n = +(process.argv[2] || 40), player = process.argv[3] || 'handsOff', ai = process.argv[4] || 'veteran';
  console.log(JSON.stringify(sim(n, player, ai, +(process.argv[5] || 1000))));
}
module.exports = { sim };
