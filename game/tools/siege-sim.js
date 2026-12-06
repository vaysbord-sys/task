#!/usr/bin/env node
/* TIMURAJI · V6 Siege («Осада») balance sim: node tools/siege-sim.js [n=40] [player=realistic] [ai=veteran] [base=1000]
 * player = a policy of BC.ai.siege.policies (realistic, good, spam, handsOff) or ai:<level> for an AI mirror (p1 played by that
 * AI level). Prints JSON: win rate, reasons, the late share, first-blood wins, decisions / min, time at max elixir, towers felled,
 * match length, and the beat-queue metrics (beats / min, fights / moves / shots per match, pass and wait shares, max live fights).
 * SIEGE='{"TOWER":{"everyMs":7000}}' node tools/siege-sim.js … tries a knob without editing data.js. Gate rows pool 3 × 150
 * seeds: bases 5 / 77777 / 123456. Knobs: D.SIEGE_V6 (js/data.js); never the dice bands, the King's 2 HP, RT_V5 or the costs. */
'use strict';
const path = require('path');
require(path.join(__dirname, '..', 'tests', 'load.js'));
const D = require(path.join(__dirname, '..', 'js', 'data.js')).data;
const SG = require(path.join(__dirname, '..', 'js', 'siege.js')).siege;
require(path.join(__dirname, '..', 'js', 'ai-siege.js'));
function merge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) merge(a[k], b[k]); else a[k] = b[k]; } }
if (process.env.SIEGE) merge(D.SIEGE_V6, JSON.parse(process.env.SIEGE));

const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
function sim(n, player, ai, base, o) {
  o = o || {};
  const out = { n: 0, win: 0, draws: 0, reasons: {}, late: 0, fb: 0, fbWin: 0, dec: 0, mins: 0, full: 0, ms: 0, towersDown: [], len: [], kingKills: 0, errors: 0,
    beats: 0, fights: [], moves: [], shots: [], passes: 0, waits: 0, slots: 0, maxLive: 0, replayBad: 0, side: { p1: {}, p2: {} } };
  const mirror = /^ai:/.test(player || '');
  for (let k = 0; k < n; k++) {
    const seed = (base || 1000) + k * 7919;
    const cfg = { seed, ai: { p1: mirror ? player.slice(3) : null, p2: ai }, human: mirror ? [] : ['p1'] };
    let beats = 0, fights = 0, moves = 0, shots = 0, passes = 0, waits = 0, slots = 0;
    const r = SG.run(cfg, mirror ? {} : { p1: player }, null, { noEvents: true, onStep: function (rs, evs) {
      for (const e of evs) {
        if (e.t === 'beatStart') { beats++; if (rs.t >= 20000) slots++; if (e.kind === 'fight') fights++; else if (e.kind === 'move') moves++; else shots++; }
        else if (e.t === 'pass' && rs.t >= 20000) { passes++; slots++; }
        else if (e.t === 'waitOrder' && rs.t >= 20000) waits++;
      }
      let live = 0; rs.fights.forEach(f => { if (f.until > rs.t) live++; });
      if (live > out.maxLive) out.maxLive = live;
    } });
    const rs = r.rs, ov = rs.over;
    out.n++;
    if (ov.winner === 'p1') out.win++;
    if (ov.draw) out.draws++;
    out.reasons[ov.reason] = (out.reasons[ov.reason] || 0) + 1;
    if (ov.late) out.late++;
    if (ov.firstBlood) { out.fb++; if (ov.firstBlood === ov.winner) out.fbWin++; }
    const mins = Math.max(rs.t, 1000) / 60000;
    out.dec += rs.stats.p1.decisions; out.mins += mins;
    out.full += rs.fullMs.p1; out.ms += Math.max(rs.t, 100);
    out.towersDown.push(rs.stats.p1.towerKills + rs.stats.p2.towerKills);
    out.len.push(rs.t / 1000);
    if (ov.reason === 'regicide') out.kingKills++;
    out.errors += rs.errors;
    out.beats += beats; out.fights.push(fights); out.moves.push(moves); out.shots.push(shots); out.passes += passes; out.waits += waits; out.slots += slots;
    if (o.replay && !mirror) { if (SG.hash(SG.replay(cfg, rs.log)) !== SG.hash(rs)) out.replayBad++; }
    ['p1', 'p2'].forEach(function (sd) { ['deploys', 'orders', 'wasted', 'kills', 'towerKills', 'kingBlows'].forEach(function (key) { out.side[sd][key] = (out.side[sd][key] || 0) + (+rs.stats[sd][key] || 0) / n; }); });
  }
  return { player, ai, n: out.n, winP1: +(out.win / out.n).toFixed(3), draws: +(out.draws / out.n).toFixed(3), reasons: out.reasons,
    lateShare: +(out.late / out.n).toFixed(3), firstBloodWin: out.fb ? +(out.fbWin / out.fb).toFixed(3) : 0, firstBloodN: out.fb, firstBloodWins: out.fbWin,
    decisionsPerMin: +(out.dec / out.mins).toFixed(2), fullShare: +(out.full / out.ms).toFixed(3), towersDownMed: med(out.towersDown),
    towersDownMean: +(out.towersDown.reduce((a, b) => a + b, 0) / out.n).toFixed(2), lenMed: med(out.len), kingKills: out.kingKills, errors: out.errors,
    beatsPerMin: +(out.beats / out.mins).toFixed(1), fightsMed: med(out.fights), movesMed: med(out.moves), shotsMed: med(out.shots), towerShotsMed: med(out.shots),
    passShare: out.slots ? +(out.passes / out.slots).toFixed(3) : 0, waitShare: out.slots ? +(out.waits / out.slots).toFixed(3) : 0, maxLiveFights: out.maxLive,
    replayBad: o.replay ? out.replayBad : undefined, towersAll: out.towersDown, lenAll: out.len,
    side: JSON.parse(JSON.stringify(out.side, function (k, v) { return typeof v === 'number' ? +v.toFixed(1) : v; })) };
}
/** pools several bases (the gate: 3 × 150 seeds) */
function pooled(n, player, ai, bases, o) {
  const rows = bases.map(b => sim(n, player, ai, b, o)), all = rows.reduce((a, r) => a + r.n, 0);
  const w = k => rows.reduce((a, r) => a + r[k] * r.n, 0) / all;
  const reasons = {}; rows.forEach(r => Object.keys(r.reasons).forEach(k => { reasons[k] = (reasons[k] || 0) + r.reasons[k]; }));
  const fbN = rows.reduce((a, r) => a + r.firstBloodN, 0), fbW = rows.reduce((a, r) => a + r.firstBloodWins, 0);
  return { player, ai, n: all, winP1: +w('winP1').toFixed(3), draws: +w('draws').toFixed(3), lateShare: +w('lateShare').toFixed(3),
    firstBloodWin: fbN ? +(fbW / fbN).toFixed(3) : 0, firstBloodN: fbN, firstBloodWins: fbW, decisionsPerMin: +w('decisionsPerMin').toFixed(2), fullShare: +w('fullShare').toFixed(3),
    towersDownMed: med([].concat.apply([], rows.map(r => r.towersAll))), towersDownMean: +w('towersDownMean').toFixed(2),
    lenMed: med([].concat.apply([], rows.map(r => r.lenAll))),
    beatsPerMin: +w('beatsPerMin').toFixed(1), passShare: +w('passShare').toFixed(3), waitShare: +w('waitShare').toFixed(3),
    maxLiveFights: Math.max.apply(null, rows.map(r => r.maxLiveFights)), errors: rows.reduce((a, r) => a + r.errors, 0), reasons,
    replayBad: o && o.replay ? rows.reduce((a, r) => a + r.replayBad, 0) : undefined };
}
if (require.main === module) {
  const n = +(process.argv[2] || 40), player = process.argv[3] || 'realistic', ai = process.argv[4] || 'veteran';
  const strip = r => { delete r.towersAll; delete r.lenAll; return r; };
  if (process.argv[5] === 'gate') console.log(JSON.stringify(pooled(n, player, ai, [5, 77777, 123456])));
  else console.log(JSON.stringify(strip(sim(n, player, ai, +(process.argv[5] || 1000)))));
}
module.exports = { sim, pooled };
