#!/usr/bin/env node
/* TIMURAJI · Siege («Осада») balance sim: node tools/siege-sim.js [n=40] [player=realistic] [ai=veteran] [base=1000|gate]
 * player = a policy of BC.ai.siege.policies (realistic, good, spam, handsOff) or ai:<level> for an AI mirror (p1 played by that
 * AI level). Prints JSON: win rate, reasons, how matches end (ends: regicide = the King killed / time = timeKing + timeEaten + ot +
 * draw / other), King kills per match, the late share, first-blood wins, decisions / min (p1: deploys + orders + pilot flips +
 * end-turns), time at max elixir (p1 fullShare, the AI fullShareAi), match length, the turn metrics (turns / min, beats / min,
 * fights / moves per match, pass share, max live fights) and the chess-logic stats of each side's automatic moves (chess.p1 /
 * chess.p2 per match: hang = turns an own piece hung, saved = turns the move saved it, saveRate = saved / hang, badAvoided = turns
 * the best positional pick was a losing capture and the chess logic chose otherwise, badMade = losing captures made (0 for the
 * brains), winCaps / freeCaps / evenCaps, kingDef = King defences).
 * node tools/siege-sim.js fixture regenerates tests/fixtures/siege-events.json.
 * SIEGE='{"CHESS":{"notice":{"rookie":0.4}}}' node tools/siege-sim.js … tries a knob without editing data.js. Gate rows pool
 * 3 × 150 seeds: bases 5 / 77777 / 123456. Knobs: D.SIEGE_V6 (js/data.js); never the dice bands, the King's 2 HP or RT_V5. */
'use strict';
const path = require('path');
require(path.join(__dirname, '..', 'tests', 'load.js'));
const D = require(path.join(__dirname, '..', 'js', 'data.js')).data;
const SG = require(path.join(__dirname, '..', 'js', 'siege.js')).siege;
require(path.join(__dirname, '..', 'js', 'ai-siege.js'));
function merge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) merge(a[k], b[k]); else a[k] = b[k]; } }
if (process.env.SIEGE) merge(D.SIEGE_V6, JSON.parse(process.env.SIEGE));

const CHK = ['hang', 'saved', 'badAvoided', 'badMade', 'winCaps', 'freeCaps', 'evenCaps', 'kingDef'];
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
function endOf(reason) { return reason === 'regicide' ? 'regicide' : /^time|^ot$|^draw$/.test(reason) ? 'time' : 'other'; }
function sim(n, player, ai, base, o) {
  o = o || {};
  const out = { n: 0, win: 0, draws: 0, reasons: {}, late: 0, fb: 0, fbWin: 0, dec: 0, mins: 0, full: 0, ms: 0, len: [], kingKills: 0, errors: 0,
    fullAi: 0, ends: { regicide: 0, time: 0, other: 0 }, beats: 0, turns: 0, fights: [], moves: [], passes: 0, timeouts: 0, maxLive: 0,
    replayBad: 0, side: { p1: {}, p2: {} }, chess: { p1: {}, p2: {} }, kingBlows: 0 };
  const mirror = /^ai:/.test(player || '');
  for (let k = 0; k < n; k++) {
    const seed = (base || 1000) + k * 7919;
    const cfg = { seed, ai: { p1: mirror ? player.slice(3) : null, p2: ai }, human: mirror ? [] : ['p1'] };
    let beats = 0, fights = 0, moves = 0, turns = 0, passes = 0;
    const r = SG.run(cfg, mirror ? {} : { p1: player }, null, { noEvents: true, onStep: function (rs, evs) {
      for (const e of evs) {
        if (e.t === 'beatStart') { beats++; if (e.kind === 'fight') fights++; else moves++; }
        else if (e.t === 'turnStart') turns++;
        else if (e.t === 'pass') passes++;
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
    out.full += rs.fullMs.p1; out.fullAi += rs.fullMs.p2; out.ms += Math.max(rs.t, 100);
    out.ends[endOf(ov.reason)]++;
    out.len.push(rs.t / 1000);
    if (ov.reason === 'regicide') out.kingKills++;
    out.kingBlows += rs.stats.p1.kingBlows + rs.stats.p2.kingBlows;
    out.errors += rs.errors;
    out.beats += beats; out.turns += turns; out.fights.push(fights); out.moves.push(moves); out.passes += passes;
    out.timeouts += rs.stats.p1.timeouts + rs.stats.p2.timeouts;
    if (o.replay && !mirror) { if (SG.hash(SG.replay(cfg, rs.log)) !== SG.hash(rs)) out.replayBad++; }
    ['p1', 'p2'].forEach(function (sd) {
      ['deploys', 'orders', 'wasted', 'kills', 'kingBlows', 'turns', 'moved', 'passes'].forEach(function (key) { out.side[sd][key] = (out.side[sd][key] || 0) + (+rs.stats[sd][key] || 0) / n; });
      CHK.forEach(function (key) { out.chess[sd][key] = (out.chess[sd][key] || 0) + (rs.stats[sd].chess[key] || 0); });
    });
  }
  const chess = {};
  ['p1', 'p2'].forEach(function (sd) {
    const c = out.chess[sd], o2 = {};
    CHK.forEach(function (key) { o2[key] = +(c[key] / out.n).toFixed(2); });
    o2.saveRate = c.hang ? +(c.saved / c.hang).toFixed(3) : 0;
    o2.raw = c;
    chess[sd] = o2;
  });
  return { player, ai, n: out.n, winP1: +(out.win / out.n).toFixed(3), draws: +(out.draws / out.n).toFixed(3), reasons: out.reasons,
    ends: out.ends, endsPct: { regicide: +(out.ends.regicide / out.n).toFixed(3), time: +(out.ends.time / out.n).toFixed(3), other: +(out.ends.other / out.n).toFixed(3) },
    kingKills: out.kingKills, kingKillShare: +(out.kingKills / out.n).toFixed(3), kingBlowsPerMatch: +(out.kingBlows / out.n).toFixed(2),
    lateShare: +(out.late / out.n).toFixed(3), firstBloodWin: out.fb ? +(out.fbWin / out.fb).toFixed(3) : 0, firstBloodN: out.fb, firstBloodWins: out.fbWin,
    decisionsPerMin: +(out.dec / out.mins).toFixed(2), fullShare: +(out.full / out.ms).toFixed(3), fullShareAi: +(out.fullAi / out.ms).toFixed(3),
    lenMed: med(out.len), errors: out.errors,
    turnsPerMin: +(out.turns / out.mins).toFixed(1), beatsPerMin: +(out.beats / out.mins).toFixed(1), fightsMed: med(out.fights), movesMed: med(out.moves),
    passShare: out.turns ? +(out.passes / out.turns).toFixed(3) : 0, timeouts: out.timeouts, maxLiveFights: out.maxLive,
    chess, replayBad: o.replay ? out.replayBad : undefined, lenAll: out.len,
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
  const chess = {};
  ['p1', 'p2'].forEach(function (sd) {
    const raw = {}; CHK.forEach(function (key) { raw[key] = rows.reduce((a, r) => a + r.chess[sd].raw[key], 0); });
    const o2 = {}; CHK.forEach(function (key) { o2[key] = +(raw[key] / all).toFixed(2); });
    o2.saveRate = raw.hang ? +(raw.saved / raw.hang).toFixed(3) : 0;
    o2.raw = raw;
    chess[sd] = o2;
  });
  return { player, ai, n: all, winP1: +w('winP1').toFixed(3), draws: +w('draws').toFixed(3), lateShare: +w('lateShare').toFixed(3),
    firstBloodWin: fbN ? +(fbW / fbN).toFixed(3) : 0, firstBloodN: fbN, firstBloodWins: fbW, decisionsPerMin: +w('decisionsPerMin').toFixed(2),
    fullShare: +w('fullShare').toFixed(3), fullShareAi: +w('fullShareAi').toFixed(3), ends: endsPct,
    kingKills: rows.reduce((a, r) => a + r.kingKills, 0), kingKillShare: +w('kingKillShare').toFixed(3), kingBlowsPerMatch: +w('kingBlowsPerMatch').toFixed(2),
    lenMed: med([].concat.apply([], rows.map(r => r.lenAll))), turnsPerMin: +w('turnsPerMin').toFixed(1), beatsPerMin: +w('beatsPerMin').toFixed(1),
    passShare: +w('passShare').toFixed(3), timeouts: rows.reduce((a, r) => a + r.timeouts, 0),
    maxLiveFights: Math.max.apply(null, rows.map(r => r.maxLiveFights)), errors: rows.reduce((a, r) => a + r.errors, 0), reasons, chess,
    replayBad: o && o.replay ? rows.reduce((a, r) => a + r.replayBad, 0) : undefined };
}
/** node tools/siege-sim.js fixture → writes tests/fixtures/siege-events.json from a real seed-7 run (realistic p1 with a pilot flip
 *  off at 20 s / on at 50 s vs the Veteran — the Manual stretch waits, hints idle and times out); variants the run does not reach
 *  come from seeds 8.. of the same config */
function fixture() {
  const fs = require('fs'), A = require(path.join(__dirname, '..', 'js', 'ai-siege.js')).aisiege, armies = { p1: 'tokugawa', p2: 'maurya' };
  const variant = e => {
    if (e.t === 'rtStatus') return e.st === 'grace' ? 'grace' : (e.st === 'land' && e.on === false ? 'landOff' : null);
    if (e.t === 'beatStart') return e.kind === 'fight' ? 'fight' : null;
    if (e.t === 'beatEnd') return e.result === 'cut' ? 'cut' : (e.kind === 'fight' ? 'fight' : null);
    if (e.t === 'pass') return e.why !== 'noMove' ? e.why : null;
    if (e.t === 'turnEnd') return e.why !== 'move' ? e.why : (e.deployed ? 'deployed' : null);
    if (e.t === 'rtFight') return e.defCls === 'K' ? 'king' : null;
    if (e.t === 'sgPhase') return e.phase === 'rush' || e.phase === 'ot' ? e.phase : null;
    if (e.t === 'sgRate') return e.fast ? 'rush' : null;
    if (e.t === 'sgEnd') return e.reason !== 'regicide' ? e.reason : null;
    return null;
  };
  const clean = e => { const o = Object.assign({}, e); delete o.ev; return o; };
  const play = (seed, rej) => SG.run({ seed, armies, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 20000) { out.push({ kind: 'pilot', on: false }); if (rej) out.push({ kind: 'deploy', cls: 'P', sq: 'e1' }); }
    if (rs.t === 50000) out.push({ kind: 'pilot', on: true });
    if (rej && rs.t >= 30000 && rs.t < 50000 && !rs.pol.p1.fxEnd) {     // odd seeds: one ⏭ end turn while Manual (the endTurn samples)
      const T = SG.turn(rs);
      if (T.side === side && T.phase === 'turn' && T.manual && rs.t - T.startAt >= 1000) { out.push({ kind: 'endTurn' }); rs.pol.p1.fxEnd = true; }
    }
    return out;
  } });
  const r = play(7, false), counts = {}, samples = {};
  r.events.forEach(e => {
    counts[e.t] = (counts[e.t] || 0) + 1;
    const v = variant(e), k = v ? e.t + '_' + v : e.t;
    if (!samples[k]) samples[k] = clean(e);
  });
  const want = ['sgPhase_rush', 'sgRate_rush', 'rtReject', 'beatEnd_cut', 'sgPhase_ot', 'rtKingHit', 'rtStatus_grace', 'rtFight_king', 'turnIdle',
    'pass_timeout', 'turnEnd_timeout', 'pass_endTurn', 'turnEnd_endTurn', 'pass', 'turnEnd', 'sgFall', 'sgReturn', 'sgFirstBlood', 'sgEnd_timeKing', 'sgEnd_timeEaten'];
  const more = { note: 'Variants the seed-7 run does not reach, each the first such event of another real run with the same config and policy (seed in seeds[key]; odd seeds also try a deploy on the own King square e1 at 20 s for the rtReject sample, and send one {kind:"endTurn"} in a Manual turn between 30 and 50 s for the endTurn samples).', seeds: {}, samples: {} };
  for (let seed = 8; seed < 400 && want.some(k => !samples[k] && !more.samples[k]); seed++) {
    play(seed, seed % 2 === 1).events.forEach(e => {
      const v = variant(e), k = v ? e.t + '_' + v : e.t;
      if (want.indexOf(k) >= 0 && !samples[k] && !more.samples[k]) { more.samples[k] = clean(e); more.seeds[k] = seed; }
    });
  }
  const keep = { sgPhase: 1, pass: 1, sgDeploy: 1, sgElixir: 1, rtDrop: 1, rtStatus: 1, beatStart: 1, rtMove: 1, beatEnd: 1, rtPilot: 1, waitOrder: 1,
    rtFight: 1, rtOrder: 1, rtReject: 1, turnStart: 1, turnIdle: 1, turnEnd: 1 };
  const o = r.rs.over;
  const fx = {
    note: 'Siege («Осада») V7 event contract — generated from a real run (node tools/siege-sim.js fixture): BC.siege.run({seed:7, armies:{p1:"tokugawa",p2:"maurya"}, ai:{p1:null,p2:"veteran"}, human:["p1"]}, {p1: "realistic" + {kind:"pilot",on:false} at 20 s and {kind:"pilot",on:true} at 50 s}). Every event has t (type) and at (sim ms). rtFight.ev (the raw engine combat event) is omitted. samples holds the first event of each kind; a suffixed key (beatStart_fight, pass_timeout, turnEnd_deployed, ...) is the first event of that variant. beats is the in-order timeline of the turn / beat / action / deploy events of the first 60 s. Regenerate when the engine changes: the hash test in tests/v6-siege-sched.test.js names the stale fixture.',
    seed: 7, armies, hash: SG.hash(r.rs),
    over: { winner: o.winner, draw: o.draw, reason: o.reason, t: o.t, late: o.late, firstBlood: o.firstBlood },
    counts, samples, more,
    beats: { note: 'In-order timeline of the first 60 s of the same run (turnStart / turnIdle / turnEnd, beatStart / beatEnd / pass / waitOrder, the action events at actAt, deploys and their elixir / drop / status events, orders, pilot flips, rejects).',
      events: r.events.filter(e => e.at <= 60000 && keep[e.t]).map(clean) }
  };
  const file = path.join(__dirname, '..', 'tests', 'fixtures', 'siege-events.json');
  fs.writeFileSync(file, JSON.stringify(fx, null, 1) + '\n');
  return { file, hash: fx.hash, over: fx.over, missing: want.filter(k => !samples[k] && !more.samples[k]) };
}
if (require.main === module && process.argv[2] === 'fixture') console.log(JSON.stringify(fixture()));
else if (require.main === module) {
  const n = +(process.argv[2] || 40), player = process.argv[3] || 'realistic', ai = process.argv[4] || 'veteran';
  const strip = r => { delete r.lenAll; ['p1', 'p2'].forEach(sd => { if (r.chess && r.chess[sd]) delete r.chess[sd].raw; }); return r; };
  if (process.argv[5] === 'gate') console.log(JSON.stringify(strip(pooled(n, player, ai, [5, 77777, 123456]))));
  else console.log(JSON.stringify(strip(sim(n, player, ai, +(process.argv[5] || 1000)))));
}
module.exports = { sim, pooled, fixture };
