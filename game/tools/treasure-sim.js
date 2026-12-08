#!/usr/bin/env node
/* TIMURAJI · Treasure («Сокровища», V8) balance sim — headless AI v AI matches through the public engine API.
 *   node tools/treasure-sim.js [n=200] [p1=veteran] [p2=veteran] [base=1] [deploy]  → JSON metrics (contract §18)
 *   node tools/treasure-sim.js fixture                                          → rewrites tests/fixtures/v8-treasure-golden.json
 *   node tools/treasure-sim.js gates [n=500]                                    → every gate row of §18 with pass / fail
 *   node tools/treasure-sim.js templates [n=20] [level=veteran]                 → deploy-phase games: every AI deployment template
 *                                                                                 against every other (both seats), win rate per template
 * The 5:00 match clock (ADDENDUM 19) is played as TURNS.clock rounds: after that many full rounds the sim calls timeUp(rs)
 * (points decide). `deploy` (or play(…, { deploy: true })) starts with cfg.deployPhase and lets both AIs deploy via their
 * templates (BC.ai.treasure.deploy), then beginBattle.
 * p1 / p2 = rookie | veteran | warlord | footOnly (a veteran that buys only foot).
 * Knob override without editing data.js: TREASURE='{"MOVE":{"foot":75}}' node tools/treasure-sim.js 300
 * The AI never reads the dice seed; seeds are base + k × 7919. */
'use strict';
const path = require('path');
const BC = require(path.join(__dirname, '..', 'tests', 'load.js'));
const D = require(path.join(__dirname, '..', 'js', 'data.js')).data;
const TR = require(path.join(__dirname, '..', 'js', 'treasure.js')).treasure;
const AIT = require(path.join(__dirname, '..', 'js', 'ai-treasure.js')).aitreasure;
function merge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) merge(a[k], b[k]); else a[k] = b[k]; } }
if (process.env.TREASURE) merge(D.TREASURE_V8, JSON.parse(process.env.TREASURE));

const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
const pct = (a, q) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * q))] : null; };
const now = () => { const t = process.hrtime(); return t[0] * 1000 + t[1] / 1e6; };

/** a policy: plan(rs, side) → inputs */
function policy(name) {
  if (name === 'footOnly') {
    return function (rs, side) {
      // the veteran's plan without its buys; every gold and elixir goes on footmen (bought first, as the veteran would)
      const out = [], sim = TR.clone(rs);
      ['gold', 'elixir'].forEach(pay => {
        const b = { kind: 'buy', unit: 'foot', pay, side };
        while (!TR.check(sim, b)) { TR.apply(sim, b); out.push(Object.assign({}, b)); }
      });
      const ins = AIT.plan(sim, side, 'veteran').filter(i => i.kind !== 'buy');
      return out.concat(ins);
    };
  }
  return function (rs, side) { return AIT.plan(rs, side, name); };
}

const levelOf = name => (AIT.LEVELS.indexOf(name) >= 0 ? name : 'veteran');
/** play one match; returns { rs, rejects, ms: [plan times], fights, log, templates }
 *  o = { deploy: bool (deployment phase, both AIs deploy by template), templates: { p1, p2 } (force), clock: rounds (default
 *  TURNS.clock; 0 = no clock, only the round cap), verbose } */
function play(seed, p1, p2, o) {
  o = o || {};
  const cfg = { seed, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: p1, p2: p2 }, human: [], deployPhase: !!o.deploy };
  const rs = TR.create(cfg);
  const pol = { p1: policy(p1), p2: policy(p2) };
  const templates = { p1: null, p2: null };
  if (o.deploy) {
    // both choose blind (as in the UI, where the AI deploys before the player is done), then deploy
    const tp = o.templates || {}, pick = {};
    ['p1', 'p2'].forEach(s => { pick[s] = tp[s] || AIT.chooseTemplate(rs, s, levelOf(s === 'p1' ? p1 : p2)); });
    ['p1', 'p2'].forEach(s => { templates[s] = AIT.deploy(rs, s, { template: pick[s] }).template; });
    TR.beginBattle(rs);
  }
  const clock = o.clock != null ? o.clock : (D.TREASURE_V8.TURNS.clock || 0);
  const fall = { p1: null, p2: null };   // round each General fell
  const mapGold0 = rs.islands.reduce((s, i) => s + i.gold, 0);
  let rejects = 0, fights = 0, guard = 0, goldBy12 = null, maxUnits = 0;
  const ms = [];
  const hpLoss = { cannon: 0, fight: 0 };
  while (!rs.over && guard++ < 200) {
    const side = rs.side;
    const t0 = now();
    const ins = pol[side](rs, side);
    ms.push(now() - t0);
    for (const inp of ins) {
      if (rs.over) break;
      const r = TR.apply(rs, inp);
      if (!r.ok) { rejects++; if (o.verbose) console.error('reject', seed, rs.round, side, JSON.stringify(inp), r.why); continue; }
      for (const e of r.events) {
        if (e.t === 'generalFall') fall[e.side] = rs.round;
        if (e.t === 'fight') fights++;
        if (e.t === 'damage' && e.by === 'cannon') hpLoss.cannon++;
        if (e.t === 'casualty') hpLoss.fight += e.hits;
      }
    }
    maxUnits = Math.max(maxUnits, rs.units.length);
    if (rs.round === 13 && goldBy12 == null) goldBy12 = mapGold0 - rs.islands.reduce((s, i) => s + i.gold, 0);
    // the 5:00 clock: after `clock` full rounds the time is up (points decide)
    if (!rs.over && clock && rs.round > clock) TR.timeUp(rs);
  }
  if (goldBy12 == null) goldBy12 = mapGold0 - rs.islands.reduce((s, i) => s + i.gold, 0);
  return { rs, rejects, ms, fights, hpLoss, goldBy12, cfg, maxUnits, templates, fall };
}

function sim(n, p1, p2, base, o) {
  o = o || {};
  const gf = { any: 0, both: 0, fellerWon: 0, rounds: [] };
  const out = { n: 0, p1: p1, p2: p2, wins: { p1: 0, p2: 0 }, draws: 0, reasons: {}, rounds: [], fights: [], firstGold: { p1: [], p2: [] },
    firstBuy: { p1: [], p2: [] }, lootBuyBy8: { p1: 0, p2: 0 }, goldBy12: [], buys: { p1: [], p2: [] }, cannonHp: 0, allHp: 0, guardsKilled: 0,
    guardsByCannon: 0, castle: 0, rejects: 0, ms: [], unfinished: 0, banked: { p1: [], p2: [] }, bounty: { p1: [], p2: [] },
    elixirBuys: { p1: [], p2: [] }, goldBuys: { p1: [], p2: [] }, crews: 0, units: [], purseEnd: [], elixirEnd: [] };
  for (let k = 0; k < n; k++) {
    const seed = (base || 1) + k * 7919;
    const r = play(seed, p1, p2, o);
    const rs = r.rs, ov = rs.over;
    out.n++;
    if (!ov) { out.unfinished++; continue; }
    const fs = ['p1', 'p2'].filter(s => r.fall[s] != null);
    if (fs.length) {
      gf.any++; if (fs.length === 2) gf.both++;
      const first = fs.sort((a, b) => r.fall[a] - r.fall[b])[0];   // the side whose General fell first
      gf.rounds.push(r.fall[first]);
      if (ov.winner && ov.winner !== first) gf.fellerWon++;
    }
    if (ov.winner) out.wins[ov.winner]++; else out.draws++;
    out.reasons[ov.reason] = (out.reasons[ov.reason] || 0) + 1;
    out.rounds.push(ov.round);
    out.fights.push(r.fights);
    ['p1', 'p2'].forEach(s => {
      const st = rs.stats[s];
      out.firstGold[s].push(st.firstGoldRound == null ? 99 : st.firstGoldRound);
      out.firstBuy[s].push(st.firstBuyRound == null ? 99 : st.firstBuyRound);
      if (st.firstLootBuyRound != null && st.firstLootBuyRound <= 8) out.lootBuyBy8[s]++;
      out.buys[s].push(st.buys.foot + st.buys.horse + (st.buys.archer || 0) + (st.buys.cart || 0) + st.buys.cannon);
      out.banked[s].push(rs.banked[s]);
      out.bounty[s].push(st.bounty);
      out.purseEnd.push(rs.purse[s]); out.elixirEnd.push(rs.elixir[s]);
      out.elixirBuys[s].push(st.elixirBuys);
      out.goldBuys[s].push(st.buys.foot + st.buys.horse + (st.buys.archer || 0) + (st.buys.cart || 0) + st.buys.cannon - st.elixirBuys);
      out.crews += st.crews;
      out.guardsKilled += st.guardsKilled; out.guardsByCannon += st.guardsByCannon;
      out.cannonHp += st.dmgCannon; out.allHp += st.dmgCannon + st.dmgFight;
    });
    if (rs.stats.p1.captures.island + rs.stats.p2.captures.island > 0 && (rs.islands.find(i => i.id === 'big').owner !== 'npc' || rs.castleChangedAt != null)) out.castle++;
    out.goldBy12.push(r.goldBy12);
    out.units.push(r.maxUnits);
    out.rejects += r.rejects;
    out.ms = out.ms.concat(r.ms);
  }
  const N = out.n - out.unfinished, dec = out.wins.p1 + out.wins.p2;
  const reasonsPct = {}; Object.keys(out.reasons).forEach(k => { reasonsPct[k] = +(out.reasons[k] / N * 100).toFixed(1); });
  const ends = { wipe: 0, time: 0, limit: 0, rout: 0, draw: 0, other: 0 };
  Object.keys(out.reasons).forEach(k => {
    const c = out.reasons[k];
    if (ends[k] != null) ends[k] += c; else if (/^limit/.test(k)) ends.limit += c; else ends.other += c;
  });
  Object.keys(ends).forEach(k => { ends[k] = +(ends[k] / N * 100).toFixed(1); });
  return {
    n: out.n, p1: p1, p2: p2, p1Win: +(out.wins.p1 / N * 100).toFixed(1), p2Win: +(out.wins.p2 / N * 100).toFixed(1), draws: +(out.draws / N * 100).toFixed(1),
    p1ShareDecisive: dec ? +(out.wins.p1 / dec * 100).toFixed(1) : null,
    ends, reasons: reasonsPct,
    // ADDENDUM 19: matches where a General fell (either side / both), how often the side that felled the first one won, its round
    generalFall: { any: +(gf.any / N * 100).toFixed(1), both: +(gf.both / N * 100).toFixed(1), fellerWon: gf.any ? +(gf.fellerWon / gf.any * 100).toFixed(1) : null, round: med(gf.rounds) },
    rounds: { median: med(out.rounds), p90: pct(out.rounds, 0.9), max: Math.max.apply(null, out.rounds) },
    fights: { median: med(out.fights), p90: pct(out.fights, 0.9) },
    firstGold: { p1: med(out.firstGold.p1), p2: med(out.firstGold.p2) }, firstBuy: { p1: med(out.firstBuy.p1), p2: med(out.firstBuy.p2) },
    lootBuyBy8: { p1: +(out.lootBuyBy8.p1 / N * 100).toFixed(1), p2: +(out.lootBuyBy8.p2 / N * 100).toFixed(1) },
    goldBy12: { median: med(out.goldBy12), pct: +(med(out.goldBy12) / (D.TREASURE_V8.GOLD.big + 2 * D.TREASURE_V8.GOLD.small) * 100).toFixed(1) },
    buys: { p1: med(out.buys.p1), p2: med(out.buys.p2) }, banked: { p1: med(out.banked.p1), p2: med(out.banked.p2) },
    bounty: { p1: med(out.bounty.p1), p2: med(out.bounty.p2) }, goldBuys: { p1: med(out.goldBuys.p1), p2: med(out.goldBuys.p2) },
    elixirBuys: { p1: med(out.elixirBuys.p1), p2: med(out.elixirBuys.p2) },
    purseEnd: med(out.purseEnd), elixirEnd: med(out.elixirEnd), crewsPerMatch: +(out.crews / Math.max(1, N)).toFixed(2),
    figuresOnField: { median: med(out.units), max: Math.max.apply(null, out.units) },
    cannonShare: +(out.cannonHp / Math.max(1, out.allHp) * 100).toFixed(1),
    guardsByCannon: +(out.guardsByCannon / Math.max(1, out.guardsKilled) * 100).toFixed(1),
    castle: +(out.castle / N * 100).toFixed(1), rejects: out.rejects, unfinished: out.unfinished,
    aiMs: { median: +med(out.ms).toFixed(2), max: +Math.max.apply(null, out.ms).toFixed(2) }
  };
}

function fixture() {
  const fs = require('fs');
  const rows = [];
  for (let k = 0; k < 20; k++) {
    const seed = 101 + k * 37;
    const r = play(seed, 'veteran', 'veteran');
    rows.push({ seed, hash: TR.hash(r.rs), rounds: r.rs.over ? r.rs.over.round : null, reason: r.rs.over ? r.rs.over.reason : null, winner: r.rs.over ? r.rs.over.winner : null, fights: r.fights, inputs: r.rs.log.length });
  }
  const file = path.join(__dirname, '..', 'tests', 'fixtures', 'v8-treasure-golden.json');
  fs.writeFileSync(file, JSON.stringify({ v: 8, note: 'veteran v veteran, seeds 101 + 37k; regenerate: node tools/treasure-sim.js fixture', rows }, null, 1) + '\n');
  console.log('wrote', file, rows.length, 'rows');
}

function gates(n) {
  const rows = [];
  const ok = (name, val, pass, target) => rows.push({ gate: name, value: val, target, pass: !!pass });
  const wr = sim(n, 'warlord', 'rookie', 1), rw = sim(n, 'rookie', 'warlord', 5);
  const vr = sim(n, 'veteran', 'rookie', 1), rv = sim(n, 'rookie', 'veteran', 5);
  const wv = sim(n, 'warlord', 'veteran', 1), vw = sim(n, 'veteran', 'warlord', 5);
  const vv = sim(n, 'veteran', 'veteran', 1);
  const fv = sim(n, 'footOnly', 'veteran', 1), vf = sim(n, 'veteran', 'footOnly', 5);
  const both = (a, b) => +((a.p1Win + b.p2Win) / 2).toFixed(1);
  ok('warlord v rookie (both seats)', both(wr, rw), both(wr, rw) >= 85, '≥ 85 %');
  ok('veteran v rookie (both seats)', both(vr, rv), both(vr, rv) >= 70, '≥ 70 %');
  ok('warlord v veteran (both seats)', both(wv, vw), both(wv, vw) >= 60, '≥ 60 %');
  ok('veteran mirror: P1 share of decisive', vv.p1ShareDecisive, vv.p1ShareDecisive >= 45 && vv.p1ShareDecisive <= 55, '45–55 %');
  // ADDENDUM 19: the match runs until a wipe-out or the 5:00 clock (TURNS.clock rounds here); the round cap must never bite
  const CLK = D.TREASURE_V8.TURNS.clock, LIM = D.TREASURE_V8.TURNS.limit;
  ok('rounds median / max (clock ' + CLK + ', cap ' + LIM + ')', vv.rounds.median + ' / ' + vv.rounds.max, vv.rounds.max <= CLK + 1, '≤ clock + 1');
  ok('endings wipe / time / rout / limit (report)', [vv.ends.wipe, vv.ends.time, vv.ends.rout, vv.ends.limit].join(' / '), vv.ends.limit === 0, 'cap never reached');
  ok('General falls: any / both / feller won / round (report)', [vv.generalFall.any, vv.generalFall.both, vv.generalFall.fellerWon, vv.generalFall.round].join(' / '), true, 'report');
  ok('draws', vv.ends.draw, vv.ends.draw <= 5, '≤ 5 %');
  ok('fights per match (median)', vv.fights.median, vv.fights.median >= 18 && vv.fights.median <= 30, '18–30');
  ok('first gold banked median (p1 / p2)', vv.firstGold.p1 + ' / ' + vv.firstGold.p2, vv.firstGold.p1 >= 4 && vv.firstGold.p1 <= 7 && vv.firstGold.p2 >= 4 && vv.firstGold.p2 <= 7, 'round 4–7');
  ok('map gold collected by round 12', vv.goldBy12.pct, vv.goldBy12.pct >= 70, '≥ 70 %');
  ok('kill bounty earned per side (median)', vv.bounty.p1 + ' / ' + vv.bounty.p2, vv.bounty.p1 >= 5 && vv.bounty.p2 >= 5, '≥ 5 gold');
  ok('elixir buys rarer than gold buys (median, p1 / p2)', vv.elixirBuys.p1 + ':' + vv.goldBuys.p1 + ' / ' + vv.elixirBuys.p2 + ':' + vv.goldBuys.p2,
    vv.elixirBuys.p1 >= 1 && vv.elixirBuys.p2 >= 1 && vv.elixirBuys.p1 < vv.goldBuys.p1 && vv.elixirBuys.p2 < vv.goldBuys.p2, '1 ≤ elixir < gold');
  ok('purchases per side (median)', vv.buys.p1 + ' / ' + vv.buys.p2, vv.buys.p1 >= 2 && vv.buys.p2 >= 2, '≥ 2');
  ok('first loot-funded buy by round 8', vv.lootBuyBy8.p1 + ' / ' + vv.lootBuyBy8.p2, vv.lootBuyBy8.p1 >= 90 && vv.lootBuyBy8.p2 >= 90, '≥ 90 %');
  ok('cannon share of HP losses', vv.cannonShare, vv.cannonShare >= 10 && vv.cannonShare <= 30, '10–30 %');
  ok('guards killed by cannons', vv.guardsByCannon, vv.guardsByCannon <= 40, '≤ 40 %');
  ok('big castle captured', vv.castle, vv.castle >= 90, '≥ 90 %');
  // the deployment-phase path (both veterans deploy by their own template choice) stays fair
  const dd = sim(n, 'veteran', 'veteran', 1, { deploy: true });
  ok('deploy-phase veteran mirror: P1 share of decisive', dd.p1ShareDecisive, dd.p1ShareDecisive >= 42 && dd.p1ShareDecisive <= 58, '42–58 %');
  ok('footOnly v veteran (both seats)', both(fv, vf), both(fv, vf) <= 45, '≤ 45 %');
  ok('figures on the field (median / max, both sides)', vv.figuresOnField.median + ' / ' + vv.figuresOnField.max, vv.figuresOnField.median <= 42, 'median ≤ 42');
  ok('AI plan ms median / max', vv.aiMs.median + ' / ' + vv.aiMs.max, vv.aiMs.median <= 30 && vv.aiMs.max <= 100, '≤ 30 / ≤ 100');
  ok('rejected inputs (all pairings)', [wr, rw, vr, rv, wv, vw, vv, fv, vf].reduce((s, x) => s + x.rejects, 0), [wr, rw, vr, rv, wv, vw, vv, fv, vf].every(x => x.rejects === 0), '0');
  return { n, rows, mirror: vv, deploy: dd };
}

/** every AI deployment template against every other (deploy phase, both seats, n games per ordered pair, `level` mirror):
 *  win rate per template over its decisive games against the OTHER templates (same-template games left out) */
function templates(n, level) {
  level = level || 'veteran';
  const T = AIT.TEMPLATES, w = {}, g = {}, pair = {};
  T.forEach(t => { w[t] = 0; g[t] = 0; });
  let k = 0;
  T.forEach(a => T.forEach(b => {
    if (a === b) return;
    for (let i = 0; i < n; i++) {
      const r = play(11 + (k++) * 7919, level, level, { deploy: true, templates: { p1: a, p2: b } }), ov = r.rs.over;
      if (!ov || !ov.winner) continue;
      g[a]++; g[b]++;
      const win = ov.winner === 'p1' ? a : b;
      w[win]++;
      const key = a < b ? a + '|' + b : b + '|' + a;
      pair[key] = pair[key] || { [a]: 0, [b]: 0 }; pair[key][win]++;
    }
  }));
  const rate = {}; T.forEach(t => { rate[t] = g[t] ? +(w[t] / g[t] * 100).toFixed(1) : null; });
  return { n, level, rate, games: g, pairs: pair };
}

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === 'fixture') fixture();
  else if (a[0] === 'gates') console.log(JSON.stringify(gates(+(a[1] || 500)), null, 1));
  else if (a[0] === 'templates') console.log(JSON.stringify(templates(+(a[1] || 20), a[2] || 'veteran'), null, 1));
  else console.log(JSON.stringify(sim(+(a[0] || 200), a[1] || 'veteran', a[2] || 'veteran', +(a[3] || 1), { deploy: a[4] === 'deploy' }), null, 1));
}
module.exports = { play, sim, gates, policy, templates };
