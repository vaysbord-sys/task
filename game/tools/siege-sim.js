#!/usr/bin/env node
/* TIMURAJI · V6 Siege («Осада») balance sim: node tools/siege-sim.js [n=40] [player=realistic] [ai=veteran] [base=1000]
 * player = a policy of BC.ai.siege.policies (realistic, good, spam, handsOff) or ai:<level> for an AI mirror (p1 played by that
 * AI level). Prints JSON: win rate, reasons, the late share, first-blood wins, decisions / min, time at max elixir, towers felled,
 * match length, and the beat-queue metrics (beats / min, fights / moves / shots per match, pass and wait shares, max live fights);
 * also the AI's time at max elixir (fullShareAi; fullShareAiBuy = at max while something was buyable; rushFullShareAi = at max in
 * the double-elixir rush / overtime), tower shots per match per side (shotsP1 / shotsP2) and how matches end (ends: towers /
 * regicide / time = timeTowers + timeKing + timeEaten + ot + draw). node tools/siege-sim.js fixture regenerates
 * tests/fixtures/siege-events.json.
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
    fullAi: 0, fullAiBuy: 0, rushMs: 0, rushFullAi: 0, rushFull: 0, shotSide: { p1: 0, p2: 0 }, ends: { towers: 0, regicide: 0, time: 0, other: 0 },
    beats: 0, fights: [], moves: [], shots: [], passes: 0, waits: 0, slots: 0, maxLive: 0, replayBad: 0, side: { p1: {}, p2: {} } };
  const mirror = /^ai:/.test(player || '');
  for (let k = 0; k < n; k++) {
    const seed = (base || 1000) + k * 7919;
    const cfg = { seed, ai: { p1: mirror ? player.slice(3) : null, p2: ai }, human: mirror ? [] : ['p1'] };
    let beats = 0, fights = 0, moves = 0, shots = 0, passes = 0, waits = 0, slots = 0;
    const r = SG.run(cfg, mirror ? {} : { p1: player }, null, { noEvents: true, onStep: function (rs, evs) {
      for (const e of evs) {
        if (e.t === 'beatStart') { beats++; if (rs.t >= 20000) slots++; if (e.kind === 'fight') fights++; else if (e.kind === 'move') moves++; else { shots++; out.shotSide[e.side]++; } }
        else if (e.t === 'pass' && rs.t >= 20000) { passes++; slots++; }
        else if (e.t === 'waitOrder' && rs.t >= 20000) waits++;
      }
      if (rs.t > 0 && SG.elixir(rs, 'p2') >= D.SIEGE_V6.ELIXIR.max && ['P', 'N', 'B', 'Q'].some(c => SG.costOf(rs, 'p2', c) != null && SG.legalDeploySquares(rs, 'p2', c).length)) out.fullAiBuy += 100;
      if (rs.phase === 'rush' || rs.phase === 'ot') { out.rushMs += 100; if (SG.elixir(rs, 'p2') >= D.SIEGE_V6.ELIXIR.max) out.rushFullAi += 100; if (SG.elixir(rs, 'p1') >= D.SIEGE_V6.ELIXIR.max) out.rushFull += 100; }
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
    out.full += rs.fullMs.p1; out.fullAi += rs.fullMs.p2; out.ms += Math.max(rs.t, 100);
    out.ends[ov.reason === 'towers' ? 'towers' : ov.reason === 'regicide' ? 'regicide' : /^time|^ot$|^draw$/.test(ov.reason) ? 'time' : 'other']++;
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
    decisionsPerMin: +(out.dec / out.mins).toFixed(2), fullShare: +(out.full / out.ms).toFixed(3), fullShareAi: +(out.fullAi / out.ms).toFixed(3), fullShareAiBuy: +(out.fullAiBuy / out.ms).toFixed(3),
    rushFullShare: out.rushMs ? +(out.rushFull / out.rushMs).toFixed(3) : 0, rushFullShareAi: out.rushMs ? +(out.rushFullAi / out.rushMs).toFixed(3) : 0, shotsP1: +(out.shotSide.p1 / out.n).toFixed(2), shotsP2: +(out.shotSide.p2 / out.n).toFixed(2), ends: out.ends, towersDownMed: med(out.towersDown),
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
  const ends = {}; rows.forEach(r => Object.keys(r.ends).forEach(k => { ends[k] = (ends[k] || 0) + r.ends[k]; }));
  const endsPct = {}; Object.keys(ends).forEach(k => { endsPct[k] = +(ends[k] / all).toFixed(3); });
  const fbN = rows.reduce((a, r) => a + r.firstBloodN, 0), fbW = rows.reduce((a, r) => a + r.firstBloodWins, 0);
  return { player, ai, n: all, winP1: +w('winP1').toFixed(3), draws: +w('draws').toFixed(3), lateShare: +w('lateShare').toFixed(3),
    firstBloodWin: fbN ? +(fbW / fbN).toFixed(3) : 0, firstBloodN: fbN, firstBloodWins: fbW, decisionsPerMin: +w('decisionsPerMin').toFixed(2), fullShare: +w('fullShare').toFixed(3), fullShareAi: +w('fullShareAi').toFixed(3), fullShareAiBuy: +w('fullShareAiBuy').toFixed(3), rushFullShareAi: +w('rushFullShareAi').toFixed(3),
    shotsP1: +w('shotsP1').toFixed(2), shotsP2: +w('shotsP2').toFixed(2), ends: endsPct, towersDownMed: med([].concat.apply([], rows.map(r => r.towersAll))), towersDownMean: +w('towersDownMean').toFixed(2),
    lenMed: med([].concat.apply([], rows.map(r => r.lenAll))),
    beatsPerMin: +w('beatsPerMin').toFixed(1), passShare: +w('passShare').toFixed(3), waitShare: +w('waitShare').toFixed(3),
    maxLiveFights: Math.max.apply(null, rows.map(r => r.maxLiveFights)), errors: rows.reduce((a, r) => a + r.errors, 0), reasons,
    replayBad: o && o.replay ? rows.reduce((a, r) => a + r.replayBad, 0) : undefined };
}
/** node tools/siege-sim.js fixture → writes tests/fixtures/siege-events.json from a real seed-7 run (realistic p1 with a pilot flip
 *  off at 20 s / on at 30 s vs the Veteran); variants the run does not reach come from seeds 8.. of the same config */
function fixture() {
  const fs = require('fs'), A = require(path.join(__dirname, '..', 'js', 'ai-siege.js')).aisiege, armies = { p1: 'tokugawa', p2: 'maurya' };
  const towerId = id => /^p[12]-[cg][18]$/.test(id || '');
  const variant = e => {
    if (e.t === 'rtStatus') return e.st === 'grace' ? 'grace' : (e.st === 'land' && e.on === false ? 'landOff' : null);
    if (e.t === 'beatStart') return e.kind === 'fight' || e.kind === 'shot' ? e.kind : null;
    if (e.t === 'beatEnd') return e.result === 'cut' ? 'cut' : (e.kind === 'fight' || e.kind === 'shot' ? e.kind : null);
    if (e.t === 'pass') return e.why === 'noOrder' ? 'noOrder' : null;
    if (e.t === 'rtFight') return e.defCls === 'K' ? 'king' : (towerId(e.defId) ? 'towerHit' : null);
    if (e.t === 'sgElixir') return e.reason === 'towerFall' ? (e.gained === 0 ? 'towerFallCapped' : 'towerFall') : null;
    if (e.t === 'sgPhase') return e.phase === 'rush' || e.phase === 'ot' ? e.phase : null;
    if (e.t === 'sgRate') return e.fast ? 'rush' : null;
    return null;
  };
  const clean = e => { const o = Object.assign({}, e); delete o.ev; return o; };
  const play = (seed, rej) => SG.run({ seed, armies, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 20000) { out.push({ kind: 'pilot', on: false }); if (rej) out.push({ kind: 'deploy', cls: 'P', sq: 'e1' }); }
    if (rs.t === 30000) out.push({ kind: 'pilot', on: true });
    return out;
  } });
  const r = play(7, false), counts = {}, samples = {};
  r.events.forEach(e => {
    counts[e.t] = (counts[e.t] || 0) + 1;
    const v = variant(e), k = v ? e.t + '_' + v : e.t;
    if (!samples[k]) samples[k] = clean(e);
  });
  const want = ['sgRate', 'sgTowerDown', 'sgElixir_towerFall', 'sgElixir_towerFallCapped', 'sgPhase_rush', 'sgRate_rush', 'rtReject', 'beatEnd_cut', 'sgPhase_ot',
    'rtKingHit', 'rtStatus_grace', 'rtFight_king'];
  const more = { note: 'Variants the seed-7 run does not reach, each the first such event of another real run with the same config and policy (seed in seeds[key]; odd seeds also try a deploy on the own King square e1 at 20 s for the rtReject sample).', seeds: {}, samples: {} };
  for (let seed = 8; seed < 400 && want.some(k => !samples[k] && !more.samples[k]); seed++) {
    play(seed, seed % 2 === 1).events.forEach(e => {
      const v = variant(e), k = v ? e.t + '_' + v : e.t;
      if (want.indexOf(k) >= 0 && !samples[k] && !more.samples[k]) { more.samples[k] = clean(e); more.seeds[k] = seed; }
    });
  }
  const keep = { sgPhase: 1, pass: 1, sgDeploy: 1, sgElixir: 1, rtDrop: 1, rtStatus: 1, beatStart: 1, rtMove: 1, beatEnd: 1, rtPilot: 1, waitOrder: 1, rtFight: 1, rtOrder: 1, rtReject: 1 };
  const o = r.rs.over;
  const fx = {
    note: 'V6 Siege («Осада») event contract — generated from a real run (node tools/siege-sim.js fixture): BC.siege.run({seed:7, armies:{p1:"tokugawa",p2:"maurya"}, ai:{p1:null,p2:"veteran"}, human:["p1"]}, {p1: "realistic" + {kind:"pilot",on:false} at 20 s and {kind:"pilot",on:true} at 30 s}). Every event has t (type) and at (sim ms). rtFight.ev (the raw engine combat event) is omitted. samples holds the first event of each kind; a suffixed key (beatStart_shot, rtFight_towerHit, pass_noOrder, ...) is the first event of that variant. beats is the in-order timeline of the beat / action / deploy events of the first 40 s. Regenerate when the engine changes: the hash test in tests/v6-siege-sched.test.js names the stale fixture.',
    seed: 7, armies, hash: SG.hash(r.rs),
    over: { winner: o.winner, draw: o.draw, reason: o.reason, t: o.t, late: o.late, firstBlood: o.firstBlood },
    counts, samples, more,
    beats: { note: 'In-order beat timeline of the first 40 s of the same run (beatStart / beatEnd / pass / waitOrder, the action events at actAt, deploys and their elixir / drop / status events, orders, pilot flips, rejects).',
      events: r.events.filter(e => e.at <= 40000 && keep[e.t]).map(clean) }
  };
  const file = path.join(__dirname, '..', 'tests', 'fixtures', 'siege-events.json');
  fs.writeFileSync(file, JSON.stringify(fx, null, 1) + '\n');
  return { file, hash: fx.hash, over: fx.over, missing: want.filter(k => !samples[k] && !more.samples[k]) };
}
if (require.main === module && process.argv[2] === 'fixture') console.log(JSON.stringify(fixture()));
else if (require.main === module) {
  const n = +(process.argv[2] || 40), player = process.argv[3] || 'realistic', ai = process.argv[4] || 'veteran';
  const strip = r => { delete r.towersAll; delete r.lenAll; return r; };
  if (process.argv[5] === 'gate') console.log(JSON.stringify(pooled(n, player, ai, [5, 77777, 123456])));
  else console.log(JSON.stringify(strip(sim(n, player, ai, +(process.argv[5] || 1000)))));
}
module.exports = { sim, pooled, fixture };
