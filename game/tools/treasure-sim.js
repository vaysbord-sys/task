#!/usr/bin/env node
/* TIMURAJI · Treasure («Сокровища», V8 BASH BATTLE) balance sim — headless AI v AI matches through the public engine API.
 *
 *   node tools/treasure-sim.js [n=200] [p1=veteran] [p2=veteran] [base=1] [deploy]   → JSON metrics of one pairing
 *   node tools/treasure-sim.js gates [n=500]                    → every gate row with pass / fail
 *   node tools/treasure-sim.js templates [n=20] [level=veteran] → deploy-phase games: every AI deployment template against every
 *                                                                 other (both seats), win rate per template
 *   node tools/treasure-sim.js fun [n=400]                      → the ADDENDUM 20 FUN / COMPETITIVE report: every target metric with
 *                                                                 PASS / FAIL, the owner-pattern checks and the timing
 *   node tools/treasure-sim.js log <seed> [p1] [p2] [deploy]    → a readable play-by-play of ONE match (shots with distance, odds,
 *                                                                 q and damage; fights; forts; the General's fall; the score timeline)
 *   node tools/treasure-sim.js tune [n=120]                     → the real-time tuning table (ladder, pace, endings, artillery
 *                                                                 share, seats; n per pairing, cross pairings split over seats)
 *   node tools/treasure-sim.js head [n=80]                      → the V2 headline table (mirror n; vet v rookie, flank-only and
 *                                                                 cards-only v veteran n each over both seats), with ± noise
 *   node tools/treasure-sim.js fixture                          → rewrites tests/fixtures/v8-treasure-golden.json
 *
 * Every command takes  --params <file.json>  : the JSON is DEEP-MERGED over BC.data.TREASURE_V8 for that run (objects merge key by
 * key, arrays and numbers replace) — e.g. {"CANNON":{"CURVE":[[0,45],[440,85],[760,5]]},"AI":{"BRAIN":{"grenKeep":3}}}.
 * (The older TREASURE='{…}' environment variable still works and is applied first.) `--json` makes `fun` print JSON instead of the
 * table; `--jobs k` sets the worker threads of `fun` / `gates` / `templates` (default: CPU count, max 8; 1 = in-process).
 *
 * ADDENDUM 22: matches run in REAL TIME — each AI plans every AI.think[level] ms of battle time and the battle is ticked in
 * TIME.stepMs steps; the 5:00 clock is TIME.clockMs of battle time, then timeUp(rs) (points decide). `deploy` starts with cfg.deployPhase and both AIs deploy via their templates (BC.ai.treasure.deploy), then beginBattle.
 * Players (p1 / p2): rookie | veteran | warlord | footOnly (a veteran that buys only foot) | grenOnly (only grenadiers) | spam (only
 * archers and cannons). The AI never reads the dice seed; seeds are base + k × 7919.
 * design21 flank-layer policies: idle (no input at all: the default flank command «Атаковать» only) | cards (the veteran's buys only,
 * never an order or a flank command) | flank (cards + BC.ai.treasure.flankPlan at the veteran cadence, style 'player' = the
 * FLANK.ai.player block: «Атаковать» + «Обстрел» in own forts; no personal orders) |
 * flankLazy (the same, re-decided only every 10 s) | fortHold (cards + every flank «Атаковать» until its fort is ours, then
 * «Держать»; never storms) | assist (cards + cfg.assist on: engine auto-retreat + BC.ai.treasure.assist auto-deploy).
 * Extra counters: flank command changes per side (flank events by input), capture completions, rookie survival seconds; tuning
 * round 2 STALL: battle time with a lane where opposing figures stand (moved < 20 in 1 s) within 150 of each other and no fight /
 * shot (stall.pct) or no melee fight (stall.meleePct) touched that lane for 4 s. */
'use strict';
const path = require('path');
const fs = require('fs');
const BC = require(path.join(__dirname, '..', 'tests', 'load.js'));
const D = require(path.join(__dirname, '..', 'js', 'data.js')).data;
const TR = require(path.join(__dirname, '..', 'js', 'treasure.js')).treasure;
const AIT = require(path.join(__dirname, '..', 'js', 'ai-treasure.js')).aitreasure;
// ADDENDUM 29: TREASURE_V9=0 in the environment runs the old (pre-V9, elixir-buy) real-time rules for a comparison
if (process.env.TREASURE_V9 === "0" && D.TREASURE_V8.V9) D.TREASURE_V8.V9.on = false;
void BC;

/** deep merge b over a: plain objects merge recursively, everything else (numbers, strings, arrays, null) replaces */
function merge(a, b) {
  for (const k in b) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
/** the --params overrides of this run (also handed to worker threads) */
let PARAMS = null;
function applyParams(obj) { if (obj) merge(D.TREASURE_V8, JSON.parse(JSON.stringify(obj))); }
/** load and apply a params file (JSON); returns the parsed object */
function loadParams(file) {
  const obj = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
  applyParams(obj);
  PARAMS = merge(PARAMS || {}, obj);
  return obj;
}
if (process.env.TREASURE) { const e = JSON.parse(process.env.TREASURE); applyParams(e); PARAMS = merge(PARAMS || {}, e); }

const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
const pct = (a, q) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * q))] : null; };
const now = () => { const t = process.hrtime(); return t[0] * 1000 + t[1] / 1e6; };
const r1 = v => (v == null || isNaN(v) ? null : +(+v).toFixed(1));

/** a policy: plan(rs, side) → inputs */
function onlyBuyer(types) {
  return function (rs, side) {
    // the veteran's plan without its buys; every gold and elixir goes on `types` (cycled, the first affordable), bought first
    const out = [], sim = TR.clone(rs);
    let guard = 0, i = 0;
    ['gold', 'elixir'].forEach(pay => {
      let tries = 0;
      while (guard++ < 40 && tries < types.length) {
        const b = { kind: 'buy', unit: types[i % types.length], pay, side };
        i++;
        if (!TR.check(sim, b)) { TR.apply(sim, b); out.push(Object.assign({}, b)); tries = 0; } else tries++;
      }
    });
    // the leftover money is hidden from the veteran so it plans no buys (its orders would name units that never exist)
    sim.purse[side] = 0; sim.elixir[side] = 0;
    return out.concat(AIT.plan(sim, side, 'veteran').filter(x => x.kind !== 'buy'));
  };
}
/** ADDENDUM 30: a V9 auto-reinforcement toggler — each plan it flips rs.spawnAuto so only the given `on` types reinforce (only
 *  diffs are pushed, so no churn / rejects). A genuinely naive bot: it buys nothing by hand, picks no counters, sends no orders —
 *  its one lever is WHICH troop types auto-spawn; the engine's default «Атаковать» + auto-march pushes them forward. */
function toggler(onTypes) {
  const want = {}; onTypes.forEach(t => { want[t] = true; });
  return function (rs, side) {
    const out = [];
    if (!rs.spawnAuto || !rs.spawnAuto[side]) return out;
    TR.TYPES.forEach(t => {
      const on = !!want[t], cur = rs.spawnAuto[side][t] !== false;
      if (on !== cur) out.push({ kind: 'auto', side: side, type: t, on: on });
    });
    return out;
  };
}
function policy(name) {
  // ADDENDUM 30 anti-blob proof bots (V9): a single-type spam and a naive "most soldiers" accumulator must lose to a mixed veteran
  if (name === 'allFoot') return toggler(['foot']);
  if (name === 'allHorse') return toggler(['horse']);
  if (name === 'allArcher') return toggler(['archer']);
  if (name === 'mostSoldiers') return toggler(['foot', 'horse', 'archer', 'shield', 'skirmisher']);   // bodies only, no AoE / specials
  if (name === 'footOnly') return onlyBuyer(['foot']);
  if (name === 'grenOnly') return onlyBuyer(['grenadier']);
  if (name === 'spam') return onlyBuyer(['cannon', 'archer']);
  if (name === 'idle') return function () { return []; };   // a player who never orders or buys (the engine's auto-march only)
  // design21 flank-layer policies (see the header)
  const cards = (rs, side) => AIT.plan(rs, side, 'veteran').filter(x => x.kind === 'buy');
  if (name === 'cards') return cards;
  if (name === 'flank') return (rs, side) => AIT.flankPlan(rs, side, 'veteran', null, false, 'player').concat(cards(rs, side));
  if (name === 'flankLazy') return (rs, side) => AIT.flankPlan(rs, side, 'veteran', 10000).concat(cards(rs, side));
  if (name === 'fortHold') return (rs, side) => {
    const out = [];
    if (TR.flankOn(rs)) ['L', 'C', 'R'].forEach(l => {
      const f = rs.flank[side][l], isl = TR._.laneFort(rs, l), want = isl && (isl.owner === side || isl.rubble) ? 'hold' : 'attack';
      if (f.cmd !== want) out.push({ kind: 'flank', side, lane: l, cmd: want });
    });
    return out.concat(cards(rs, side));
  };
  if (name === 'assist') return (rs, side) => AIT.assist(rs, side).concat(cards(rs, side));
  // diagnostics: the veteran's buys only (no orders) / the veteran's orders only (no buys)
  if (name === 'vetBuys') return function (rs, side) { return AIT.plan(rs, side, 'veteran').filter(x => x.kind === 'buy'); };
  // diagnostics (tuning pass): the veteran's plan keeping only some input kinds — flank + buys + shots (no personal orders) /
  // everything but the shots
  if (name === 'flankAI') return (rs, side) => AIT.flankPlan(rs, side, 'veteran').concat(cards(rs, side));   // flank, but cfg.ai set (the AI's auto q)
  if (name === 'vetShots') return function (rs, side) { return AIT.plan(rs, side, 'veteran').filter(x => x.kind === 'flank' || x.kind === 'buy' || x.kind === 'fire'); };
  if (name === 'vetNoShots') return function (rs, side) { return AIT.plan(rs, side, 'veteran').filter(x => x.kind !== 'fire'); };
  if (name === 'vetNoBuy') return function (rs, side) { const c = TR.clone(rs); c.purse[side] = 0; c.elixir[side] = 0; return AIT.plan(c, side, 'veteran'); };
  return function (rs, side) { return AIT.plan(rs, side, name); };
}

const levelOf = name => (AIT.LEVELS.indexOf(name) >= 0 ? name : 'veteran');
const NO_AI = { idle: 1, cards: 1, flank: 1, flankLazy: 1, fortHold: 1, assist: 1 };
/** play one match; returns { rs, rejects, ms: [plan times], fights, hpLoss, timeline, leadChanges, templates, fall, … }
 *  o = { deploy: bool, templates: { p1, p2 } (force), clockMs: battle ms (default TIME.clockMs; 0 = only the engine cap), verbose,
 *  onEvents(rs, side, input, events) — a hook for the play-by-play log } */
function play(seed, p1, p2, o) {
  o = o || {};
  const cfg = { seed, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: NO_AI[p1] ? null : levelOf(p1), p2: NO_AI[p2] ? null : levelOf(p2) }, human: [], deployPhase: !!o.deploy, rt: true,
    assist: { p1: p1 === 'assist', p2: p2 === 'assist' } };
  const rs = TR.create(cfg);
  const pol = { p1: policy(p1), p2: policy(p2) };
  const templates = { p1: null, p2: null };
  if (o.deploy) {
    // both choose blind (as in the UI, where the AI deploys before the player is done), then deploy
    const tp = o.templates || {}, pick = {};
    ['p1', 'p2'].forEach(s => { pick[s] = tp[s] || AIT.chooseTemplate(rs, s, levelOf(s === 'p1' ? p1 : p2)); });
    ['p1', 'p2'].forEach(s => { templates[s] = AIT.deploy(rs, s, { template: pick[s] }).template; });
    TR.beginBattle(rs, true);   // ADDENDUM 21: forced (the sims auto-place anything left)
  }
  // ADDENDUM 22: REAL TIME — the battle is ticked in TIME.stepMs steps; each AI plans every AI.think[level] ms of battle time
  // (p1 first on the same step); the 5:00 clock = TIME.clockMs of battle time, then timeUp (points); TIME.capMs is the engine's cap
  const T = D.TREASURE_V8.TIME, step = T.stepMs;
  const clockMs = o.clockMs != null ? o.clockMs : T.clockMs;
  const fall = { p1: null, p2: null };   // battle second each General fell
  const mapGold0 = rs.islands.reduce((s, i) => s + i.gold, 0);
  let whistled = false, structHits = 0, firstTowerT = null;
  let rejects = 0, fights = 0, guard = 0, goldBy12 = null, maxUnits = 0, leader = 0, leadChanges = 0, firstFight = null, flips = 0, captures = 0, lateLead = null, stale = 0;
  const cmds = { p1: 0, p2: 0 };
  // tuning round 2 STALL metric: battle seconds in which some lane has opposing mobile figures within STALL_R of each other and no
  // fight / shot touched that lane in the last STALL_MS ("armies standing next to each other")
  const lastAct = { L: -1e9, C: -1e9, R: -1e9 }, lastMelee = { L: -1e9, C: -1e9, R: -1e9 };
  let stallMs = 0, stallMeleeMs = 0, prevPos = null, curPos = null;
  const laneAt = id => { const u = typeof id === 'string' ? TR.unit(rs, id) : null; return u ? TR.laneOf(u.x) : null; };
  const ms = [], timeline = [];
  const hpLoss = { cannon: 0, archer: 0, fight: 0 };
  const forts = { hits: 0, destroyed: [], blocked: 0, razed: [], wear: 0 };
  // owner, after Stage B — the PUSH metrics: every battle second, the share of each side's mobile figures within CENTRE_R of the
  // field's centre line (the fort line, y 500) and past it on the enemy side (own y > PAST_Y); reach = a figure of the side got
  // to own y ≥ REACH_Y (the enemy back third); sHits = enemy structure hits by side
  const push = { n: 0, centre: 0, past: 0, reach: { p1: false, p2: false }, sHits: { p1: 0, p2: 0 } };
  const owner = {}; rs.islands.forEach(i => { owner[i.id] = i.owner; });
  const next = { p1: 0, p2: 0 }, lv = { p1: levelOf(p1), p2: levelOf(p2) };
  // ADDENDUM 29 V9: area-seconds each side held villages / rice fields (of both halves), sampled every battle second
  const areaHold = { n: 0, p1: { village: 0, rice: 0, stolen: 0 }, p2: { village: 0, rice: 0, stolen: 0 } };
  const maxSteps = Math.ceil((T.capMs + 2 * step) / step);
  function feed(side, inp, r) {
    if (!r.ok) { rejects++; if (o.verbose) console.error('reject', seed, rs.t, side, JSON.stringify(inp), r.why); return; }
    for (const e of r.events) {
      if (e.t === 'generalFall') fall[e.side] = Math.round(rs.t / 1000);
      if (e.t === 'fight') { fights++; if (firstFight == null) firstFight = rs.t; const l = laneAt(e.att); if (l) lastAct[l] = lastMelee[l] = rs.t; const l2 = laneAt(e.def); if (l2) lastAct[l2] = lastMelee[l2] = rs.t; }
      if (e.t === 'fire') { const l = laneAt(e.cannon); if (l) lastAct[l] = rs.t; const l2 = laneAt(e.target); if (l2) lastAct[l2] = rs.t; }
      if (e.t === 'damage' && e.by === 'cannon') hpLoss.cannon += e.dmg || 0;
      if (e.t === 'damage' && e.by === 'archer') hpLoss.archer += e.dmg || 0;
      if (e.t === 'casualty') hpLoss.fight += e.dmg || 0;
      if (e.t === 'fortHit') { forts.hits++; if (e.blocked) forts.blocked++; }
      if (e.t === 'fortDestroyed') { forts.destroyed.push(e.island); if (e.cause === 'wear') forts.razed.push(Math.round(rs.t / 1000)); }
      if (e.t === 'fortWear') forts.wear++;
      if (e.t === 'towerHit' && (e.bySide === 'p1' || e.bySide === 'p2')) push.sHits[e.bySide]++;
      if (e.t === 'towerHit') structHits++;
      if ((e.t === 'towerDown' || e.t === 'hqDown') && firstTowerT == null) firstTowerT = rs.t;
      if (e.t === 'capture') { captures++; if (owner[e.island] && owner[e.island] !== 'npc' && owner[e.island] !== e.side) flips++; owner[e.island] = e.side; }
      if (e.t === 'flank' && e.by === 'input') cmds[e.side]++;
      if (e.t === 'x2') { const a = TR.score(rs, 'p1').total, b = TR.score(rs, 'p2').total; lateLead = a > b ? 'p1' : a < b ? 'p2' : null; }
    }
    if (o.onEvents) o.onEvents(rs, side, inp, r.events);
  }
  while (!rs.over && guard++ < maxSteps) {
    // design21 seat-asymmetry fix: both sides plan on the SAME snapshot (before, p2 planned after p1's inputs of the same step were
    // applied — it saw p1's fresh buys / orders and answered them at once); the plans are then applied in a seeded coin order.
    // An input that was valid on the snapshot but no longer is (the other side's input of the same step changed the state, e.g.
    // its shot felled the target) is dropped and counted as `stale`, not as a reject.
    const plans = {};
    for (const side of ['p1', 'p2']) {
      if (rs.over || rs.t < next[side]) continue;
      const t0 = now();
      plans[side] = pol[side](rs, side);
      ms.push(now() - t0);
      next[side] = rs.t + AIT.thinkMs(lv[side]);
    }
    const first = plans.p1 && plans.p2 && ((seed * 31 + rs.t / step) * 2654435761 >>> 0) % 2 ? ['p2', 'p1'] : ['p1', 'p2'];
    for (const side of first) {
      if (!plans[side]) continue;
      const fresh = plans.p1 && plans.p2 && side === first[1];
      for (const inp of plans[side]) {
        if (rs.over) break;
        if (fresh && TR.check(rs, inp)) { stale++; continue; }
        feed(side, inp, TR.apply(rs, inp));
      }
    }
    if (rs.over) break;
    feed(null, { kind: 'tick', ms: step }, TR.apply(rs, { kind: 'tick', ms: step }));
    if (rs.t % 5000 === 0) {
      // the score every 5 s: the leader (+1 p1, −1 p2, 0 level) and how often the lead flips
      const a = TR.score(rs, 'p1').total, b = TR.score(rs, 'p2').total, l = a > b ? 1 : a < b ? -1 : 0;
      timeline.push([rs.t / 1000, a, b]);
      if (l && leader && l !== leader) leadChanges++;
      if (l) leader = l;
    }
    maxUnits = Math.max(maxUnits, rs.units.length);
    if (rs.t % 1000 === 0 && rs.v9 && rs.areas && !rs.over) {
      areaHold.n++;
      rs.areas.forEach(a => { if (a.kind !== 'forest' && areaHold[a.owner] && a.owner !== a.side) { areaHold[a.owner][a.kind]++; areaHold[a.owner].stolen++; } });
    }
    if (rs.t % 1000 === 0) { prevPos = curPos; curPos = {}; rs.units.forEach(u => { curPos[u.id] = [u.x, u.y]; }); }
    if (rs.t % 1000 === 0 && !rs.over) rs.units.forEach(u => {
      if (!TR.onField(u) || !TR.mobile(u) || !(u.hp > 0)) return;
      const oy = u.side === 'p1' ? u.y : D.TREASURE_V8.FIELD.h - u.y;
      push.n++; if (Math.abs(u.y - D.TREASURE_V8.FIELD.h / 2) <= CENTRE_R) push.centre++; if (oy > PAST_Y) push.past++; if (oy >= REACH_Y) push.reach[u.side] = true;
    });
    if (!rs.over && stallAt(rs, lastAct, prevPos)) stallMs += step;
    if (!rs.over && stallAt(rs, lastMelee, prevPos)) stallMeleeMs += step;
    if (rs.round === 13 && goldBy12 == null) goldBy12 = mapGold0 - rs.islands.reduce((s, i) => s + i.gold, 0);
    // ADDENDUM 27 STAGE B: the whistle once — an even tower count starts the overtimes, which the engine runs and ends itself
    if (!rs.over && clockMs && rs.t >= clockMs && !whistled) { whistled = true; feed(null, { kind: 'timeUp' }, TR.apply(rs, { kind: 'timeUp' })); }
  }
  if (goldBy12 == null) goldBy12 = mapGold0 - rs.islands.reduce((s, i) => s + i.gold, 0);
  return { rs, structHits, firstTowerT, stallMs, stallMeleeMs, rejects, ms, fights, hpLoss, goldBy12, cfg, maxUnits, templates, fall, timeline, leadChanges, forts, firstFight, flips, captures, cmds, lateLead, stale, push, areaHold };
}
const CENTRE_R = 120, PAST_Y = 580, REACH_Y = 700;

const STALL_R = 150, STALL_MS = 4000, STALL_STILL = 20;
/** is some lane stalled now: opposing mobile figures within STALL_R of each other, BOTH standing (moved < STALL_STILL in the
 *  last second: a rider riding past an archer is not a stall), no fight (/ shot) in that lane for STALL_MS? */
function stallAt(rs, lastAct, prev) {
  if (!prev) return false;
  const still = u => { const p = prev[u.id]; return !!p && Math.hypot(u.x - p[0], u.y - p[1]) < STALL_STILL; };
  for (const l of ['L', 'C', 'R']) {
    if (rs.t - lastAct[l] < STALL_MS) continue;
    const a = rs.units.filter(u => TR.onField(u) && TR.mobile(u) && u.hp > 0 && TR.laneOf(u.x) === l && still(u));
    const p1 = a.filter(u => u.side === 'p1'), p2 = a.filter(u => u.side === 'p2');
    if (p1.some(u => p2.some(v => Math.hypot(u.x - v.x, u.y - v.y) <= STALL_R))) return true;
  }
  return false;
}
/** the compact per-game record every report aggregates (also what a worker thread sends back) */
function record(r, p1, p2) {
  const rs = r.rs, ov = rs.over;
  const rec = { seed: r.cfg.seed, p1, p2, over: !!ov, winner: ov ? ov.winner : null, reason: ov ? ov.reason : null, round: ov ? ov.round : null,
    fights: r.fights, stall: r.stallMs, stallMelee: r.stallMeleeMs, fall: r.fall, firstFight: r.firstFight, flips: r.flips, captures: r.captures, cmds: r.cmds, lateLead: r.lateLead, stale: r.stale,
    figs: { p1: rs.units.filter(u => u.side === 'p1' && TR.onField(u) && TR.mobile(u)).length, p2: rs.units.filter(u => u.side === 'p2' && TR.onField(u) && TR.mobile(u)).length },
    secs: ov ? Math.round(rs.t / 1000) : null, hp: r.hpLoss, leadChanges: r.leadChanges, goldBy12: r.goldBy12, maxUnits: r.maxUnits,
    rejects: r.rejects, msMed: med(r.ms), msMax: Math.max.apply(null, r.ms), templates: r.templates, forts: { hits: r.forts.hits, destroyed: r.forts.destroyed.length, blocked: r.forts.blocked, razed: r.forts.razed.length, firstRaze: r.forts.razed.length ? r.forts.razed[0] : null },
    push: r.push ? { n: r.push.n, centre: r.push.centre, past: r.push.past, reach: r.push.reach, sHits: r.push.sHits } : null,
    score: ov ? { p1: ov.score.p1.total, p2: ov.score.p2.total } : null,
    // ADDENDUM 27 STAGE B: enemy towers each side felled, the overtime reached (0 / 1 / 2), the Ставка destroyed, structure hits
    towers: ov && ov.towers ? ov.towers : { p1: 0, p2: 0 }, ot: ov && ov.ot ? ov.ot : 0, hqDown: !!(ov && ov.reason === 'hq'),
    structHits: r.structHits, firstTowerT: r.firstTowerT,
    // ADDENDUM 29 V9: area holding (area-seconds), the match's battle seconds sampled
    v9: rs.v9 ? { hold: r.areaHold } : null,
    castle: rs.stats.p1.captures.island + rs.stats.p2.captures.island > 0 && (rs.islands.find(i => i.id === 'big').owner !== 'npc' || rs.castleChangedAt != null),
    side: {} };
  ['p1', 'p2'].forEach(s => {
    const st = rs.stats[s], b = st.buys;
    const nb = b.foot + b.horse + (b.archer || 0) + (b.grenadier || 0) + (b.cart || 0) + b.cannon;
    rec.side[s] = { firstGold: st.firstGoldRound == null ? 99 : st.firstGoldRound, firstBuy: st.firstBuyRound == null ? 99 : st.firstBuyRound,
      lootBy8: st.firstLootBuyRound != null && st.firstLootBuyRound <= 8, buys: nb, buysBy: Object.assign({}, b), banked: rs.banked[s], bounty: st.bounty,
      purse: rs.purse[s], elixir: rs.elixir[s], elixirBuys: st.elixirBuys, goldBuys: nb - st.elixirBuys, crews: st.crews,
      guardsKilled: st.guardsKilled, guardsByCannon: st.guardsByCannon, shots: st.shots, hits: st.hits, kills: st.kills,
      v9: rs.v9 ? { earn: Object.assign({}, st.earn), earnBy: Object.assign({}, st.earnBy), spawns: st.spawns || 0, goldSpawns: st.goldSpawns || 0, extraSpawns: st.extraSpawns || 0, specials: (st.buys.grenadier || 0) + (st.buys.cannon || 0), merges: st.merges || 0, ambush: st.ambush || 0, areaCaptures: st.areaCaptures || 0 } : null };
  });
  return rec;
}
/** ADDENDUM 29 V9 rows: resources earned per type (median per side per match), by source, spawns per match (per side) and the
 *  seconds per spawn, stolen areas (% of battle time a side held the enemy's village / rice field; any = of both), forest ambush
 *  kills, merged groups formed and area captures per match */
function v9agg(fin) {
  const v = fin.filter(x => x.v9 && x.side.p1.v9);
  if (!v.length) return null;
  const both = f => v.map(x => f(x.side.p1.v9, x)).concat(v.map(x => f(x.side.p2.v9, x)));
  const sum = a => a.reduce((p, q) => p + q, 0);
  // the share of battle time a side held the ENEMY's village / rice field (its own: 100 − the enemy's figure), mean of both sides
  const hold = (k) => r1(sum(v.map(x => (x.v9.hold.p1[k] + x.v9.hold.p2[k]) / 2 / Math.max(1, x.v9.hold.n * (k === 'stolen' ? 2 : 1)))) / v.length * 100);
  const spawns = both(s => s.spawns);
  return {
    // hybrid economy: elixir (the fill) and gold (locations, kills, captures); gold buys = specials + extra regulars
    earn: { elixir: r1(med(both(s => s.earn.elixir || 0))), gold: r1(med(both(s => s.earn.gold))) },
    goldSpawns: r1(med(both(s => s.goldSpawns || 0))), extraSpawns: r1(med(both(s => s.extraSpawns || 0))),
    earnBy: { base: r1(med(both(s => s.earnBy.base))), area: r1(med(both(s => s.earnBy.area))), fort: r1(med(both(s => s.earnBy.fort))), kill: r1(med(both(s => s.earnBy.kill))), capture: r1(med(both(s => s.earnBy.capture))) },
    spawns: med(spawns), secsPerSpawn: r1(sum(v.map(x => x.secs || 0)) * 2 / Math.max(1, sum(spawns))),
    stolen: { village: hold('village'), rice: hold('rice'), any: hold('stolen') },
    ambush: r1(sum(both(s => s.ambush)) / v.length), merges: r1(sum(both(s => s.merges)) / v.length), areaCaptures: r1(sum(both(s => s.areaCaptures)) / v.length)
  };
}
/** aggregate per-game records into the metrics of one pairing (the sim JSON) */
function aggregate(recs, p1, p2) {
  const gf = { any: 0, both: 0, fellerWon: 0, rounds: [] };
  const fin = recs.filter(x => x.over), N = Math.max(1, fin.length);
  const wins = { p1: 0, p2: 0 }, reasons = {};
  let draws = 0, cHp = 0, aHp = 0, fHp = 0, gk = 0, gbc = 0, castle = 0, rejects = 0, crews = 0, lead1 = 0, fortsAny = 0, grenAny = 0;
  const margins = [], blow = [], leads = [];
  recs.forEach(x => { rejects += x.rejects; });
  fin.forEach(x => {
    const fs2 = ['p1', 'p2'].filter(s => x.fall[s] != null);
    if (fs2.length) {
      gf.any++; if (fs2.length === 2) gf.both++;
      const first = fs2.sort((a, b) => x.fall[a] - x.fall[b])[0];   // the side whose General fell first
      gf.rounds.push(x.fall[first]);
      if (x.winner && x.winner !== first) gf.fellerWon++;
    }
    if (x.winner) wins[x.winner]++; else draws++;
    reasons[x.reason] = (reasons[x.reason] || 0) + 1;
    cHp += x.hp.cannon; aHp += x.hp.archer; fHp += x.hp.fight;
    if (x.score) {
      const a = x.score.p1, b = x.score.p2, hi = Math.max(a, b), lo = Math.min(a, b);
      margins.push({ m: hi - lo, t: a + b });
      blow.push(lo <= 0 ? (hi > 0 ? 99 : 1) : hi / lo);
    }
    leads.push(x.leadChanges); if (x.leadChanges >= 1) lead1++;
    if (x.forts.destroyed > 0) fortsAny++;
    if (x.side.p1.buysBy.grenadier + x.side.p2.buysBy.grenadier > 0) grenAny++;
    ['p1', 'p2'].forEach(s => { gk += x.side[s].guardsKilled; gbc += x.side[s].guardsByCannon; crews += x.side[s].crews; });
    if (x.castle) castle++;
  });
  const dec = wins.p1 + wins.p2;
  const reasonsPct = {}; Object.keys(reasons).forEach(k => { reasonsPct[k] = r1(reasons[k] / N * 100); });
  const ends = { wipe: 0, time: 0, limit: 0, rout: 0, draw: 0, hq: 0, towers: 0, otTower: 0, points: 0, other: 0 };
  Object.keys(reasons).forEach(k => { const c = reasons[k]; if (ends[k] != null) ends[k] += c; else if (/^limit/.test(k)) ends.limit += c; else ends.other += c; });
  Object.keys(ends).forEach(k => { ends[k] = r1(ends[k] / N * 100); });
  const S = (f, s) => fin.map(x => f(x.side[s]));
  const both = f => fin.map(x => f(x.side.p1)).concat(fin.map(x => f(x.side.p2)));
  const allHp = Math.max(1, cHp + aHp + fHp);
  const mm = margins.map(z => z.m), rel = margins.map(z => (z.t > 0 ? z.m / z.t : 0));
  return {
    n: recs.length, p1, p2, p1Win: r1(wins.p1 / N * 100), p2Win: r1(wins.p2 / N * 100), draws: r1(draws / N * 100),
    p1ShareDecisive: dec ? r1(wins.p1 / dec * 100) : null,
    ends, reasons: reasonsPct,
    // ADDENDUM 19: matches where a General fell (either side / both), how often the side that felled the first one won, its round
    generalFall: { any: r1(gf.any / N * 100), both: r1(gf.both / N * 100), fellerWon: gf.any ? r1(gf.fellerWon / gf.any * 100) : null, round: med(gf.rounds) },
    rounds: { median: med(fin.map(x => x.round)), p90: pct(fin.map(x => x.round), 0.9), max: Math.max.apply(null, fin.map(x => x.round)) },
    // ADDENDUM 22: battle seconds per match, the first melee contact (s), fort ownership flips (captures from the other side)
    secs: { median: med(fin.map(x => x.secs)), max: Math.max.apply(null, fin.map(x => x.secs)) },
    firstFight: med(recs.filter(x => x.firstFight != null).map(x => x.firstFight / 1000)),
    fortFlips: { perMatch: r1(fin.reduce((a, x) => a + (x.flips || 0), 0) / N), anyPct: r1(fin.filter(x => x.flips > 0).length / N * 100) },
    // design21: capture-ring completions and flank command changes (by input, per side) per match; survival: the share of games a
    // side was not wiped before 120 s (p1 / p2); comeback: the side behind when the double-elixir minute starts wins
    captures: r1(fin.reduce((a, x) => a + (x.captures || 0), 0) / N), stale: recs.reduce((a, x) => a + (x.stale || 0), 0),
    cmds: { p1: med(fin.map(x => (x.cmds || {}).p1 || 0)), p2: med(fin.map(x => (x.cmds || {}).p2 || 0)) },
    survive120: { p1: r1(fin.filter(x => !(x.reason === 'wipe' && x.winner === 'p2' && x.secs < 120)).length / N * 100), p2: r1(fin.filter(x => !(x.reason === 'wipe' && x.winner === 'p1' && x.secs < 120)).length / N * 100) },
    lateComeback: r1(fin.filter(x => x.lateLead && x.winner && x.winner !== x.lateLead).length / Math.max(1, fin.filter(x => x.lateLead).length) * 100),
    fights: { median: med(fin.map(x => x.fights)), p90: pct(fin.map(x => x.fights), 0.9) },
    // tuning round 2: stalled battle time (share of all battle time, %) and seconds per match (median)
    stall: { pct: r1(fin.reduce((a, x) => a + (x.stall || 0), 0) / Math.max(1, fin.reduce((a, x) => a + (x.secs || 0) * 1000, 0)) * 100), secs: med(fin.map(x => Math.round((x.stall || 0) / 1000))),
      meleePct: r1(fin.reduce((a, x) => a + (x.stallMelee || 0), 0) / Math.max(1, fin.reduce((a, x) => a + (x.secs || 0) * 1000, 0)) * 100) },
    firstGold: { p1: med(S(s => s.firstGold, 'p1')), p2: med(S(s => s.firstGold, 'p2')) }, firstBuy: { p1: med(S(s => s.firstBuy, 'p1')), p2: med(S(s => s.firstBuy, 'p2')) },
    lootBuyBy8: { p1: r1(S(s => s.lootBy8 ? 1 : 0, 'p1').reduce((a, b) => a + b, 0) / N * 100), p2: r1(S(s => s.lootBy8 ? 1 : 0, 'p2').reduce((a, b) => a + b, 0) / N * 100) },
    goldBy12: { median: med(fin.map(x => x.goldBy12)), pct: r1(med(fin.map(x => x.goldBy12)) / (D.TREASURE_V8.GOLD.big + 2 * D.TREASURE_V8.GOLD.small) * 100) },
    buys: { p1: med(S(s => s.buys, 'p1')), p2: med(S(s => s.buys, 'p2')) }, banked: { p1: med(S(s => s.banked, 'p1')), p2: med(S(s => s.banked, 'p2')) },
    bounty: { p1: med(S(s => s.bounty, 'p1')), p2: med(S(s => s.bounty, 'p2')) }, goldBuys: { p1: med(S(s => s.goldBuys, 'p1')), p2: med(S(s => s.goldBuys, 'p2')) },
    elixirBuys: { p1: med(S(s => s.elixirBuys, 'p1')), p2: med(S(s => s.elixirBuys, 'p2')) },
    purseEnd: med(both(s => s.purse)), elixirEnd: med(both(s => s.elixir)), crewsPerMatch: r1(crews / N),
    figuresOnField: { median: med(fin.map(x => x.maxUnits)), max: Math.max.apply(null, fin.map(x => x.maxUnits)) },
    // ADDENDUM 20: shares of all HP points lost (cannon / arrows / melee)
    cannonShare: r1(cHp / allHp * 100), archerShare: r1(aHp / allHp * 100), meleeShare: r1(fHp / allHp * 100),
    hpPerMatch: { cannon: Math.round(cHp / N), archer: Math.round(aHp / N), melee: Math.round(fHp / N) },
    accuracy: { shots: med(both(s => s.shots)), hitRate: r1(both(s => s.hits).reduce((a, b) => a + b, 0) / Math.max(1, both(s => s.shots).reduce((a, b) => a + b, 0)) * 100) },
    margin: { median: med(mm), relMedian: r1(med(rel) * 100), blowout3x: r1(blow.filter(v => v > 3).length / Math.max(1, blow.length) * 100) },
    leadChange: { atLeastOne: r1(lead1 / N * 100), median: med(leads) },
    forts: { destroyedPct: r1(fortsAny / N * 100), hitsPerMatch: r1(fin.reduce((a, x) => a + x.forts.hits, 0) / N), blockedPerMatch: r1(fin.reduce((a, x) => a + x.forts.blocked, 0) / N),
      // owner, after Stage B (FORTS.wear): forts worn to rubble per match, matches with one, the first one (median s)
      razedPerMatch: r1(fin.reduce((a, x) => a + (x.forts.razed || 0), 0) / N), razedPct: r1(fin.filter(x => x.forts.razed > 0).length / N * 100),
      firstRazeS: med(fin.filter(x => x.forts.firstRaze != null).map(x => x.forts.firstRaze)) },
    // owner, after Stage B — the PUSH: % of figure-seconds within 120 of the centre line / past the fort line (own y > 580); the
    // matches where both sides got a figure to the enemy back third (own y ≥ 700) and both hit an enemy structure
    push: (function () {
      const ps = fin.filter(x => x.push && x.push.n), n2 = Math.max(1, ps.length), sum = k => ps.reduce((a, x) => a + x.push[k], 0), nn = Math.max(1, sum('n'));
      return { centrePct: r1(sum('centre') / nn * 100), pastPct: r1(sum('past') / nn * 100),
        reachBothPct: r1(ps.filter(x => x.push.reach.p1 && x.push.reach.p2).length / n2 * 100),
        hitBothPct: r1(ps.filter(x => x.push.sHits.p1 > 0 && x.push.sHits.p2 > 0).length / n2 * 100) };
    })(),
    grenadierBought: r1(grenAny / N * 100),
    // ADDENDUM 27 STAGE B: towers felled per match, matches with a structure destroyed (a tower or the Ставка, any time), overtime
    // reached (1+ / 2), the Ставка destroyed (the win), the first structure's fall (median s), structure hits per match
    structs: { towersPerMatch: r1(fin.reduce((a, x) => a + x.towers.p1 + x.towers.p2, 0) / N),
      anyPct: r1(fin.filter(x => x.towers.p1 + x.towers.p2 > 0 || x.hqDown).length / N * 100),
      regularPct: r1(fin.filter(x => x.firstTowerT != null && x.firstTowerT <= D.TREASURE_V8.TIME.clockMs).length / N * 100),
      otPct: r1(fin.filter(x => x.ot >= 1).length / N * 100), ot2Pct: r1(fin.filter(x => x.ot >= 2).length / N * 100),
      hqPct: r1(fin.filter(x => x.hqDown).length / N * 100), firstS: med(fin.filter(x => x.firstTowerT != null).map(x => Math.round(x.firstTowerT / 1000))),
      hitsPerMatch: r1(fin.reduce((a, x) => a + (x.structHits || 0), 0) / N) },
    guardsByCannon: r1(gbc / Math.max(1, gk) * 100),
    v9: v9agg(fin),
    castle: r1(castle / N * 100), rejects, unfinished: recs.length - fin.length,
    aiMs: { median: r1(med(recs.map(x => x.msMed))), max: r1(Math.max.apply(null, recs.map(x => x.msMax))) }
  };
}
function sim(n, p1, p2, base, o) {
  const recs = [];
  for (let k = 0; k < n; k++) { const seed = (base || 1) + k * 7919; recs.push(record(play(seed, p1, p2, o), p1, p2)); }
  return aggregate(recs, p1, p2);
}

// ---------------------------------------------------------------- parallel runs (worker threads; every worker applies PARAMS)
function jobsOf(n) { const os = require('os'); const c = (os.cpus() || []).length || 1; return Math.max(1, Math.min(8, n || c)); }
/** specs [{ seed, p1, p2, o }] → records, in order; jobs 1 = in-process */
function runSpecs(specs, jobs) {
  jobs = jobsOf(jobs);
  if (jobs <= 1 || specs.length < 8) return Promise.resolve(specs.map(s => record(play(s.seed, s.p1, s.p2, s.o), s.p1, s.p2)));
  const { Worker } = require('worker_threads');
  const chunks = []; for (let j = 0; j < jobs; j++) chunks.push([]);
  specs.forEach((s, i) => chunks[i % jobs].push(Object.assign({ i }, s)));
  return Promise.all(chunks.filter(c => c.length).map(c => new Promise((res, rej) => {
    const w = new Worker(__filename, { workerData: { params: PARAMS, specs: c } });
    w.once('message', res); w.once('error', rej);
  }))).then(parts => { const out = new Array(specs.length); parts.forEach(p => p.forEach(x => { out[x.i] = x.rec; })); return out; });
}
function specsFor(n, p1, p2, base, o) { const out = []; for (let k = 0; k < n; k++) out.push({ seed: (base || 1) + k * 7919, p1, p2, o: o || {} }); return out; }

function fixture() {
  const rows = [];
  D.TREASURE_V8.V9.on = true;                    // ADDENDUM 29: the golden fixture is recorded with V9 on
  for (let k = 0; k < 20; k++) {
    const seed = 101 + k * 37;
    const r = play(seed, 'veteran', 'veteran');
    rows.push({ seed, hash: TR.hash(r.rs), rounds: r.rs.over ? r.rs.over.round : null, reason: r.rs.over ? r.rs.over.reason : null, winner: r.rs.over ? r.rs.over.winner : null, fights: r.fights, inputs: r.rs.log.length });
  }
  const file = path.join(__dirname, '..', 'tests', 'fixtures', 'v8-treasure-golden.json');
  fs.writeFileSync(file, JSON.stringify({ v: 8, note: 'veteran v veteran, seeds 101 + 37k; regenerate: node tools/treasure-sim.js fixture', rows }, null, 1) + '\n');
  console.log('wrote', file, rows.length, 'rows');
}

/** the pairings both gates and fun need, run in parallel: { key: aggregate } */
async function pairings(list, jobs) {
  const specs = [], idx = [];
  list.forEach(L => { const sp = specsFor(L.n, L.p1, L.p2, L.base, L.o); idx.push([L.key, specs.length, sp.length, L.p1, L.p2]); sp.forEach(s => specs.push(s)); });
  const recs = await runSpecs(specs, jobs), out = {};
  idx.forEach(([key, a, len, p1, p2]) => { out[key] = aggregate(recs.slice(a, a + len), p1, p2); });
  return out;
}
const both = (a, b) => r1((a.p1Win + b.p2Win) / 2);
async function gates(n, jobs) {
  const rows = [];
  const ok = (name, val, pass, target) => rows.push({ gate: name, value: val, target, pass: !!pass });
  const P = await pairings([
    { key: 'wr', n, p1: 'warlord', p2: 'rookie', base: 1 }, { key: 'rw', n, p1: 'rookie', p2: 'warlord', base: 5 },
    { key: 'vr', n, p1: 'veteran', p2: 'rookie', base: 1 }, { key: 'rv', n, p1: 'rookie', p2: 'veteran', base: 5 },
    { key: 'wv', n, p1: 'warlord', p2: 'veteran', base: 1 }, { key: 'vw', n, p1: 'veteran', p2: 'warlord', base: 5 },
    { key: 'vv', n, p1: 'veteran', p2: 'veteran', base: 1 },
    { key: 'fv', n, p1: 'footOnly', p2: 'veteran', base: 1 }, { key: 'vf', n, p1: 'veteran', p2: 'footOnly', base: 5 },
    { key: 'dd', n, p1: 'veteran', p2: 'veteran', base: 1, o: { deploy: true } }], jobs);
  const { wr, rw, vr, rv, wv, vw, vv, fv, vf, dd } = P;
  ok('warlord v rookie (both seats)', both(wr, rw), both(wr, rw) >= 75, '≥ 75 %');
  ok('veteran v rookie (both seats)', both(vr, rv), both(vr, rv) >= 65, '≥ 65 %');
  ok('warlord v veteran (both seats)', both(wv, vw), both(wv, vw) >= 56, '≥ 56 %');
  ok('veteran mirror: P1 share of decisive', vv.p1ShareDecisive, vv.p1ShareDecisive >= 45 && vv.p1ShareDecisive <= 55, '45–55 %');
  // ADDENDUM 22: real time — the match runs until a wipe-out or the 5:00 clock (TIME.clockMs); the battle-time cap must never bite
  const CLK = D.TREASURE_V8.TIME.clockMs / 1000, LIM = D.TREASURE_V8.TIME.capMs / 1000;
  ok('match seconds median / max (clock ' + CLK + ' s, cap ' + LIM + ' s)', vv.secs.median + ' / ' + vv.secs.max, vv.secs.max <= CLK + 1, '≤ clock');
  ok('first melee contact (median s)', vv.firstFight, vv.firstFight >= 6 && vv.firstFight <= 10, '6–10 s');
  ok('forts change hands (flips per match / matches with a flip)', vv.fortFlips.perMatch + ' / ' + vv.fortFlips.anyPct + ' %', vv.fortFlips.anyPct >= 50, '≥ 50 % of matches');
  ok('endings wipe / time / rout / limit (report)', [vv.ends.wipe, vv.ends.time, vv.ends.rout, vv.ends.limit].join(' / '), vv.ends.limit === 0, 'cap never reached');
  ok('General falls: any / both / feller won / round (report)', [vv.generalFall.any, vv.generalFall.both, vv.generalFall.fellerWon, vv.generalFall.round].join(' / '), true, 'report');
  ok('draws', vv.ends.draw, vv.ends.draw <= 5, '≤ 5 %');
  ok('fights per match (median)', vv.fights.median, vv.fights.median >= 18 && vv.fights.median <= 30, '18–30');
  ok('first gold banked median (p1 / p2; a round = TIME.roundMs)', vv.firstGold.p1 + ' / ' + vv.firstGold.p2, vv.firstGold.p1 >= 4 && vv.firstGold.p1 <= 7 && vv.firstGold.p2 >= 4 && vv.firstGold.p2 <= 7, 'round 4–7');
  ok('map gold collected by round 12', vv.goldBy12.pct, vv.goldBy12.pct >= 70, '≥ 70 %');
  ok('kill bounty earned per side (median)', vv.bounty.p1 + ' / ' + vv.bounty.p2, vv.bounty.p1 >= 5 && vv.bounty.p2 >= 5, '≥ 5 gold');
  // ADDENDUM 24: real-time battles buy with elixir only (BUY.gold false) — gold only scores
  const elixirOnly = D.TREASURE_V8.BUY && D.TREASURE_V8.BUY.gold === false;
  if (elixirOnly) ok('buys are elixir-only (median elixir:gold, p1 / p2)', vv.elixirBuys.p1 + ':' + vv.goldBuys.p1 + ' / ' + vv.elixirBuys.p2 + ':' + vv.goldBuys.p2,
    vv.goldBuys.p1 === 0 && vv.goldBuys.p2 === 0 && vv.elixirBuys.p1 >= 2, 'gold 0, elixir ≥ 2');
  else ok('elixir buys rarer than gold buys (median, p1 / p2)', vv.elixirBuys.p1 + ':' + vv.goldBuys.p1 + ' / ' + vv.elixirBuys.p2 + ':' + vv.goldBuys.p2,
    vv.elixirBuys.p1 >= 1 && vv.elixirBuys.p2 >= 1 && vv.elixirBuys.p1 < vv.goldBuys.p1 && vv.elixirBuys.p2 < vv.goldBuys.p2, '1 ≤ elixir < gold');
  ok('purchases per side (median)', vv.buys.p1 + ' / ' + vv.buys.p2, vv.buys.p1 >= 2 && vv.buys.p2 >= 2, '≥ 2');
  if (!elixirOnly) ok('first loot-funded buy by round 8', vv.lootBuyBy8.p1 + ' / ' + vv.lootBuyBy8.p2, vv.lootBuyBy8.p1 >= 90 && vv.lootBuyBy8.p2 >= 90, '≥ 90 %');
  ok('cannon share of HP losses', vv.cannonShare, vv.cannonShare >= 15 && vv.cannonShare <= 25, '15–25 %');
  ok('archer share of HP losses', vv.archerShare, vv.archerShare <= 30, '≤ 30 %');
  ok('guards killed by cannons', vv.guardsByCannon, vv.guardsByCannon <= 40, '≤ 40 %');
  ok('big castle captured', vv.castle, vv.castle >= 90, '≥ 90 %');
  ok('deploy-phase veteran mirror: P1 share of decisive', dd.p1ShareDecisive, dd.p1ShareDecisive >= 45 && dd.p1ShareDecisive <= 55, '45–55 %');
  ok('footOnly v veteran (both seats)', both(fv, vf), both(fv, vf) <= 45, '≤ 45 %');
  ok('figures on the field (median / max, both sides)', vv.figuresOnField.median + ' / ' + vv.figuresOnField.max, vv.figuresOnField.median <= 44, 'median ≤ 44');
  ok('AI plan ms median / max', vv.aiMs.median + ' / ' + vv.aiMs.max, vv.aiMs.median <= 30 && vv.aiMs.max <= 100, '≤ 30 / ≤ 100');
  const all = [wr, rw, vr, rv, wv, vw, vv, fv, vf, dd];
  ok('rejected inputs (all pairings)', all.reduce((s, x) => s + x.rejects, 0), all.every(x => x.rejects === 0), '0');
  return { n, rows, mirror: vv, deploy: dd };
}

/** every AI deployment template against every other (deploy phase, both seats, n games per ordered pair, `level` mirror):
 *  win rate per template over its decisive games against the OTHER templates (same-template games left out) */
async function templates(n, level, jobs) {
  level = level || 'veteran';
  const T = AIT.TEMPLATES, w = {}, g = {}, pair = {}, specs = [];
  T.forEach(t => { w[t] = 0; g[t] = 0; });
  let k = 0;
  T.forEach(a => T.forEach(b => {
    if (a === b) return;
    for (let i = 0; i < n; i++) specs.push({ seed: 11 + (k++) * 7919, p1: level, p2: level, o: { deploy: true, templates: { p1: a, p2: b } }, a, b });
  }));
  const recs = await runSpecs(specs, jobs);
  recs.forEach((x, i) => {
    const { a, b } = specs[i];
    if (!x.over || !x.winner) return;
    g[a]++; g[b]++;
    const win = x.winner === 'p1' ? a : b;
    w[win]++;
    const key = a < b ? a + '|' + b : b + '|' + a;
    pair[key] = pair[key] || { [a]: 0, [b]: 0 }; pair[key][win]++;
  });
  const rate = {}; T.forEach(t => { rate[t] = g[t] ? r1(w[t] / g[t] * 100) : null; });
  return { n, level, rate, games: g, pairs: pair };
}

/** ADDENDUM 30 anti-blob PROOF: a single-type spam (all foot / all horse / all archer) and a naive "most soldiers" accumulator
 *  (bodies only — every cheap regular, no AoE / specials / counters) must each LOSE to a mixed veteran (< 40 % over both seats).
 *  Mixed vs mixed (the veteran mirror) stays swingy (45–55). Proves numbers alone no longer decide. */
async function spamProof(n, jobs) {
  const bots = ['allFoot', 'allHorse', 'allArcher', 'mostSoldiers'], h = Math.max(2, Math.round(n / 2));
  const list = [{ key: 'vv', n, p1: 'veteran', p2: 'veteran', base: 1, o: { deploy: true } }];
  bots.forEach((b, i) => {
    list.push({ key: b + '_a', n: h, p1: b, p2: 'veteran', base: 1 + i, o: { deploy: true } });
    list.push({ key: b + '_b', n: h, p1: 'veteran', p2: b, base: 100 + i, o: { deploy: true } });
  });
  const P = await pairings(list, jobs);
  const rows = bots.map(b => {
    const win = both(P[b + '_a'], P[b + '_b']);   // the bot's win% over both seats vs the veteran
    return { bot: b, winPct: win, pass: win < 40, target: '< 40 %' };
  });
  rows.push({ bot: 'veteran mirror (swingy)', winPct: P.vv.p1ShareDecisive, pass: P.vv.p1ShareDecisive >= 40 && P.vv.p1ShareDecisive <= 60, target: '40–60 %' });
  // ADDENDUM 30 (QA): match-length distribution + how often a game runs to the 5:00 clock / into an overtime (the veteran mirror)
  const vv = P.vv, CLK = D.TREASURE_V8.TIME.clockMs / 1000;
  const matchLength = { medianS: vv.secs.median, maxS: vv.secs.max, reach5minPct: r1(100 - vv.structs.regularPct), otPct: vv.structs.otPct, ot2Pct: vv.structs.ot2Pct, hqPct: vv.structs.hqPct, firstStructS: vv.structs.firstS, ends: vv.ends };
  const gold = { earnPerMatch: vv.v9 ? vv.v9.earn.gold : null, goldSpawns: vv.v9 ? vv.v9.goldSpawns : null, extraSpawns: vv.v9 ? vv.v9.extraSpawns : null, specialBuysMedian: vv.buys };
  return { n, rows, matchLength, gold, cannonShare: vv.cannonShare, figuresMedian: vv.figuresOnField.median,
    pass: rows.every(r => r.pass), rejects: Object.keys(P).reduce((s, k) => s + P[k].rejects, 0), seconds: null };
}

// ---------------------------------------------------------------- the ADDENDUM 20 FUN / COMPETITIVE report
/** the owner's patterns, checked on the CURRENT knobs (no games needed) */
function ownerPatterns() {
  const X = D.TREASURE_V8, rows = [];
  const acc = d => Math.round(TR.accuracy('cannon', d, X.AIM.q).p0);
  // anchors measured from a gun at y 125 on the centre file: the fort line (y ≈ 420–580), beyond it, the enemy half
  const gy = 125;
  const at = y => acc(y - gy);
  const close = at(350), peak = Math.max.apply(null, [520, 540, 560, 580, 600].map(at)), far = at(685), mid = at(750), deep = at(875);
  const ok = (name, val, pass, target) => rows.push({ check: name, value: val, target, pass: !!pass });
  ok('cannon ~50 % short of the forts (target y 350, d 225)', close + ' %', close >= 40 && close <= 60, '40–60 %');
  ok('cannon sweet spot just beyond the forts (y 520–600)', peak + ' %', peak >= 72 && peak <= 88, '72–88 %');
  ok('cannon ~30 % further (y 685, d 560)', far + ' %', far >= 22 && far <= 38, '22–38 %');
  ok('cannon 15–20 % mid enemy half (y 750, d 625)', mid + ' %', mid >= 13 && mid <= 22, '13–22 %');
  ok('cannon rare deep (enemy rows y 875, d 750)', (X.CANNON.range >= 750 ? deep + ' %' : 'out of range'), X.CANNON.range < 750 || deep <= 15, '≤ 15 % or out of range');
  const top = Math.round(TR.accuracy('cannon', 440, 1).p0), cap = Math.min(X.CANNON.cap, 99);
  ok('never 100 %: best release at the sweet spot, capped', Math.min(top, cap) + ' % (cap ' + cap + ')', cap < 100, '< 100 %');
  const frac = t => { const pts = TR.dmgPts('cannon', t), full = TR.hpMax(t); return pts + '/' + full + (pts >= full ? ' KILLS' : ''); };
  ok('cannon hit never kills a full-HP unit', ['foot', 'horse', 'archer', 'grenadier', 'general'].map(t => t + ' ' + frac(t)).join(' · '),
    ['foot', 'horse', 'archer', 'grenadier', 'general', 'gunner'].every(t => TR.dmgPts('cannon', t) < TR.hpMax(t)), 'all < full');
  const f = t => TR.dmgPts('cannon', t) / TR.hpMax(t);
  ok('owner fractions foot ½ · horse ⅓ · archer ½ · General ¼', [f('foot'), f('horse'), f('archer'), f('general')].map(v => v.toFixed(2)).join(' / '),
    Math.abs(f('foot') - 0.5) < 0.02 && Math.abs(f('horse') - 1 / 3) < 0.02 && Math.abs(f('archer') - 0.5) < 0.02 && Math.abs(f('general') - 0.25) < 0.02, '0.50 / 0.33 / 0.50 / 0.25');
  ok('grenadier tougher vs cannon than foot', f('grenadier').toFixed(2) + ' < ' + f('foot').toFixed(2), f('grenadier') < f('foot'), 'less');
  ok('grenadier slower than foot', X.MOVE.grenadier + ' < ' + X.MOVE.foot, X.MOVE.grenadier < X.MOVE.foot, 'less');
  ok('grenadier melee ≈ cavalry', 'power ' + X.POWER.grenadier + ' v rider ' + X.POWER.rider, Math.abs(X.POWER.grenadier - X.POWER.rider) <= 0.5, '±0.5');
  const effHp = t => TR.hpMax(t) / TR.dmgPts('melee', t);
  ok('grenadier more HP (melee hits to fall)', effHp('grenadier') + ' v foot ' + effHp('foot'), effHp('grenadier') > effHp('foot'), 'more');
  ok('grenadier a bit pricier than foot', X.PRICE.grenadier + ' gold v ' + X.PRICE.foot, X.PRICE.grenadier > X.PRICE.foot && X.PRICE.grenadier <= X.PRICE.foot + 2, 'foot +1..2');
  return rows;
}
async function fun(n, jobs, o) {
  const t0 = now();
  n = n || 400; o = o || {};
  // o.perSeat / o.perTemplate: a fast mode (tests) — games per seat of the cross pairings / per ordered template pair
  const m = o.perSeat || Math.max(40, Math.round(n / 4));       // per seat for the cross pairings
  const tn = o.perTemplate || Math.max(2, Math.round(n / 40));   // per ordered template pair
  const P = await pairings([
    { key: 'vv', n, p1: 'veteran', p2: 'veteran', base: 1 },
    { key: 'dd', n, p1: 'veteran', p2: 'veteran', base: 3, o: { deploy: true } },
    { key: 'wr', n: m, p1: 'warlord', p2: 'rookie', base: 1 }, { key: 'rw', n: m, p1: 'rookie', p2: 'warlord', base: 5 },
    { key: 'vr', n: m, p1: 'veteran', p2: 'rookie', base: 1 }, { key: 'rv', n: m, p1: 'rookie', p2: 'veteran', base: 5 },
    { key: 'wv', n: m, p1: 'warlord', p2: 'veteran', base: 1 }, { key: 'vw', n: m, p1: 'veteran', p2: 'warlord', base: 5 },
    { key: 'fv', n: m, p1: 'footOnly', p2: 'veteran', base: 1 }, { key: 'vf', n: m, p1: 'veteran', p2: 'footOnly', base: 5 },
    { key: 'gv', n: m, p1: 'grenOnly', p2: 'veteran', base: 1 }, { key: 'vg', n: m, p1: 'veteran', p2: 'grenOnly', base: 5 },
    { key: 'sv', n: m, p1: 'spam', p2: 'veteran', base: 1 }, { key: 'vs', n: m, p1: 'veteran', p2: 'spam', base: 5 },
    // design21 flank layer probes
    { key: 'kv', n: m, p1: 'flank', p2: 'veteran', base: 1 }, { key: 'vk', n: m, p1: 'veteran', p2: 'flank', base: 5 },
    { key: 'cv', n: m, p1: 'cards', p2: 'veteran', base: 1 }, { key: 'vc', n: m, p1: 'veteran', p2: 'cards', base: 5 },
    { key: 'ir', n: m, p1: 'idle', p2: 'rookie', base: 1 }, { key: 'ri', n: m, p1: 'rookie', p2: 'idle', base: 5 }], jobs);
  const tp = o.templates === false ? { rate: {}, games: {} } : await templates(tn, 'veteran', jobs);   // fast mode may skip the template table
  const vv = P.vv, dd = P.dd, rows = [];
  const ok = (group, name, val, pass, target) => rows.push({ group, metric: name, value: val, target, pass: !!pass });
  ok('fights', 'melee fights per match (median)', vv.fights.median, vv.fights.median >= 18 && vv.fights.median <= 30, '18–30');
  // ADDENDUM 22: real time
  ok('time', 'first melee contact (median s)', vv.firstFight + ' s', vv.firstFight >= 6 && vv.firstFight <= 10, '6–10 s');
  ok('time', 'match length (median / max s)', vv.secs.median + ' / ' + vv.secs.max + ' s', vv.secs.max <= (D.TREASURE_V8.TIME.clockMs + 2 * ((D.TREASURE_V8.STRUCT || {}).ot || { ms: 0 }).ms) / 1000, '≤ 5:00 + the two overtimes');
  ok('time', 'forts change hands (flips per match)', vv.fortFlips.perMatch + ' (' + vv.fortFlips.anyPct + ' % of matches)', vv.fortFlips.anyPct >= 50, '≥ 50 % of matches');
  ok('fights', 'stalled battle time (lanes with armies ≤ 150 apart, no fight / shot for 4 s)', vv.stall.pct + ' % (median ' + vv.stall.secs + ' s; no MELEE for 4 s: ' + vv.stall.meleePct + ' %)', vv.stall.pct <= 5, '≤ 5 %');
  ok('fights', 'cannon share of HP losses', vv.cannonShare + ' %', vv.cannonShare >= 15 && vv.cannonShare <= 25, '15–25 %');
  ok('fights', 'archer share of HP losses', vv.archerShare + ' %', vv.archerShare > 5 && vv.archerShare <= 30, '5–30 % (meaningful, not dominant)');
  ok('fights', 'melee share of HP losses (report)', vv.meleeShare + ' %', true, 'report');
  // ADDENDUM 27 STAGE B: no wipe-out ending any more (a wiped army keeps its Ставка) — the towers / overtime rows replace it
  ok('endings', 'a tower / the Ставка falls in the 5:00', vv.structs.regularPct + ' % (any time ' + vv.structs.anyPct + ' %, towers/match ' + vv.structs.towersPerMatch + ', first at ' + vv.structs.firstS + ' s)', vv.structs.regularPct >= 40 && vv.structs.regularPct <= 70, '40–70 %');
  ok('endings', 'overtime reached / overtime 2', vv.structs.otPct + ' % / ' + vv.structs.ot2Pct + ' %', vv.structs.otPct >= 20 && vv.structs.otPct <= 40, '20–40 %');
  ok('endings', 'end reasons hq / towers / otTower / points (report)', [vv.ends.hq, vv.ends.towers, vv.ends.otTower, vv.ends.points].join(' / '), true, 'report');
  ok('endings', 'time-outs / draws (report)', vv.ends.time + ' % / ' + vv.ends.draw + ' %', vv.ends.draw <= 5, 'draws ≤ 5 %');
  ok('endings', 'median |score margin| / total score', vv.margin.relMedian + ' % (margin ' + vv.margin.median + ')', vv.margin.relMedian <= 20, '≤ 20 %');
  ok('endings', 'blowouts (winner > 3× loser score)', vv.margin.blowout3x + ' %', vv.margin.blowout3x <= 10, '≤ 10 %');
  ok('drama', 'the enemy General falls (any side)', vv.generalFall.any + ' %', vv.generalFall.any >= 30 && vv.generalFall.any <= 60, '30–60 %');
  ok('drama', 'the side that fells him first wins', vv.generalFall.fellerWon == null ? 'n/a' : vv.generalFall.fellerWon + ' %',
    vv.generalFall.fellerWon != null && vv.generalFall.fellerWon >= 70 && vv.generalFall.fellerWon <= 90, '70–90 %');
  ok('drama', 'at least one lead change', vv.leadChange.atLeastOne + ' % (median ' + vv.leadChange.median + ')', vv.leadChange.atLeastOne >= 40, '≥ 40 %');
  ok('seats', 'P1 share of decisive, default start', vv.p1ShareDecisive + ' %', vv.p1ShareDecisive >= 45 && vv.p1ShareDecisive <= 55, '45–55 %');
  ok('seats', 'P1 share of decisive, both deploy by AI template', dd.p1ShareDecisive + ' %', dd.p1ShareDecisive >= 45 && dd.p1ShareDecisive <= 55, '45–55 %');
  ok('skill', 'warlord v rookie (both seats)', both(P.wr, P.rw) + ' %', both(P.wr, P.rw) >= 75, '≥ 75 %');
  ok('skill', 'veteran v rookie (both seats)', both(P.vr, P.rv) + ' %', both(P.vr, P.rv) >= 65, '≥ 65 %');
  ok('skill', 'warlord v veteran (both seats)', both(P.wv, P.vw) + ' %', both(P.wv, P.vw) >= 56, '≥ 56 %');
  const tr = Object.keys(tp.rate).map(k => k + ' ' + tp.rate[k]).join(' · ');
  const tAll = Object.keys(tp.rate).every(k => tp.rate[k] == null || (tp.rate[k] >= 40 && tp.rate[k] <= 60));
  ok('strategy', 'every deploy template 40–60 % (' + tn + ' games per ordered pair)', tr, tAll, '40–60 % each');
  ok('strategy', 'foot-only buyer v veteran (both seats)', both(P.fv, P.vf) + ' %', both(P.fv, P.vf) <= 45, '≤ 45 %');
  ok('strategy', 'grenadier-only buyer v veteran (both seats)', both(P.gv, P.vg) + ' %', both(P.gv, P.vg) <= 50, '≤ 50 %');
  ok('strategy', 'cannon/archer-spam buyer v veteran (both seats)', both(P.sv, P.vs) + ' %', both(P.sv, P.vs) <= 45, '≤ 45 %');
  ok('choices', 'grenadiers bought (veteran mirror games)', vv.grenadierBought + ' %', vv.grenadierBought >= 25 && vv.grenadierBought <= 75, '25–75 %');
  ok('choices', 'a fort destroyed (matches)', vv.forts.destroyedPct + ' % (hits/match ' + vv.forts.hitsPerMatch + ', blocked shots/match ' + vv.forts.blockedPerMatch + ')',
    vv.forts.destroyedPct > 0 && vv.forts.destroyedPct < 50, 'some, not most (0–50 %)');
  // design21 flank-layer rows (§2.5 / §3 V2 targets)
  const fk = both(P.kv, P.vk), ck = both(P.cv, P.vc);
  ok('flank', 'flank-only v veteran (both seats)', fk + ' %', fk >= 40 && fk <= 50, '40–50 %');
  ok('flank', 'cards-only v veteran (both seats)', ck + ' % (gap ' + r1(fk - ck) + ')', ck <= fk - 10, '≤ flank-only − 10');
  const surv = r1((P.ir.survive120.p1 + P.ri.survive120.p2) / 2);
  ok('flank', 'idle v rookie: not wiped before 120 s', surv + ' % (median ' + P.ir.secs.median + ' s)', surv >= 95, '≥ 95 %');
  ok('flank', 'flank command changes per match (veteran, median p1 / p2)', vv.cmds.p1 + ' / ' + vv.cmds.p2, vv.cmds.p1 >= 10 && vv.cmds.p1 <= 30, '10–30');
  ok('flank', 'fort flips per match (V2 target)', vv.fortFlips.perMatch, vv.fortFlips.perMatch >= 4 && vv.fortFlips.perMatch <= 12, '4–12');
  ok('flank', 'capture-ring completions per match (report)', vv.captures, true, 'report');
  ok('flank', 'double-elixir comebacks (behind at 4:00, won; report)', vv.lateComeback + ' %', true, 'report');
  ok('clean', 'rejected inputs / unfinished (all runs)', Object.keys(P).reduce((s, k) => s + P[k].rejects, 0) + ' / ' + Object.keys(P).reduce((s, k) => s + P[k].unfinished, 0),
    Object.keys(P).every(k => P[k].rejects === 0 && P[k].unfinished === 0), '0 / 0');
  const games = Object.keys(P).reduce((s, k) => s + P[k].n, 0) + Object.keys(tp.games).reduce((s, k) => s + tp.games[k], 0) / 2;
  const ms = now() - t0;
  return { n, perSeat: m, perTemplatePair: tn, rows, owner: ownerPatterns(), pass: rows.filter(r => r.pass).length, of: rows.length,
    extra: { mirror: { secs: vv.secs, firstFight: vv.firstFight, fortFlips: vv.fortFlips, rounds: vv.rounds, ends: vv.ends, hpPerMatch: vv.hpPerMatch, accuracy: vv.accuracy, buys: vv.buys, banked: vv.banked, generalFall: vv.generalFall, aiMs: vv.aiMs },
      deploy: { p1Win: dd.p1Win, p2Win: dd.p2Win, draws: dd.draws }, templates: tp.rate },
    timing: { games: Math.round(games), seconds: r1(ms / 1000), msPerGame: r1(ms / Math.max(1, games)), jobs: jobsOf(jobsArg) } };
}
/** the real-time TUNE report (pace / artillery / ladder targets of the ADDENDUM 22 tuning pass): n games per pairing (the cross
 *  pairings split n over both seats); prints one compact table */
async function tune(n, jobs) {
  const t0 = now(), h = Math.max(2, Math.round(n / 2));
  const P = await pairings([
    { key: 'vv', n, p1: 'veteran', p2: 'veteran', base: 1 },
    { key: 'dd', n, p1: 'veteran', p2: 'veteran', base: 3, o: { deploy: true } },
    { key: 'rv', n: h, p1: 'rookie', p2: 'veteran', base: 5 }, { key: 'vr', n: h, p1: 'veteran', p2: 'rookie', base: 1 },
    { key: 'vw', n: h, p1: 'veteran', p2: 'warlord', base: 5 }, { key: 'wv', n: h, p1: 'warlord', p2: 'veteran', base: 1 },
    { key: 'rw', n: h, p1: 'rookie', p2: 'warlord', base: 5 }, { key: 'wr', n: h, p1: 'warlord', p2: 'rookie', base: 1 },
    { key: 'ir', n: h, p1: 'idle', p2: 'rookie', base: 5 }, { key: 'ri', n: h, p1: 'rookie', p2: 'idle', base: 1 },
    { key: 'iv', n: h, p1: 'idle', p2: 'veteran', base: 5 }, { key: 'vi', n: h, p1: 'veteran', p2: 'idle', base: 1 }], jobs);
  const vv = P.vv, dd = P.dd;
  const all = Object.keys(P).map(k => P[k]);
  return {
    n, rookieVvet: both(P.rv, P.vr), vetVwar: both(P.vw, P.wv), rookieVwar: both(P.rw, P.wr),
    idleVrookie: both(P.ir, P.ri), idleVvet: both(P.iv, P.vi), idleSecs: { rookie: P.ir.secs.median, veteran: P.iv.secs.median },
    p1Mirror: vv.p1ShareDecisive, p1Deploy: dd.p1ShareDecisive, firstFight: vv.firstFight, secsMedian: vv.secs.median,
    ends: vv.ends, generalFall: vv.generalFall, fortFlips: vv.fortFlips.perMatch, fights: vv.fights.median,
    cannonShare: vv.cannonShare, archerShare: vv.archerShare, meleeShare: vv.meleeShare, hpPerMatch: vv.hpPerMatch, accuracy: vv.accuracy,
    banked: vv.banked, buys: vv.buys, crossSecs: { rv: P.rv.secs.median, vw: P.vw.secs.median },
    cannonShareCross: { vw: P.vw.cannonShare, wv: P.wv.cannonShare },
    rejects: all.reduce((s, x) => s + x.rejects, 0), unfinished: all.reduce((s, x) => s + x.unfinished, 0),
    aiMs: { median: r1(Math.max.apply(null, all.map(x => x.aiMs.median))), max: r1(Math.max.apply(null, all.map(x => x.aiMs.max))) },
    seconds: r1((now() - t0) / 1000)
  };
}
/** the design21 V2 HEADLINE table (tuning passes): veteran mirror n games; veteran v rookie, flank-only v veteran and cards-only v
 *  veteran n games each split over both seats; every row with its ± (1 σ binomial) noise */
async function head(n, jobs) {
  const t0 = now(), h = Math.max(2, Math.round(n / 2));
  const P = await pairings([
    { key: 'vv', n, p1: 'veteran', p2: 'veteran', base: 1 },
    { key: 'vr', n: h, p1: 'veteran', p2: 'rookie', base: 1 }, { key: 'rv', n: h, p1: 'rookie', p2: 'veteran', base: 5 },
    { key: 'kv', n: h, p1: 'flank', p2: 'veteran', base: 1 }, { key: 'vk', n: h, p1: 'veteran', p2: 'flank', base: 5 },
    { key: 'cv', n: h, p1: 'cards', p2: 'veteran', base: 1 }, { key: 'vc', n: h, p1: 'veteran', p2: 'cards', base: 5 }], jobs);
  const vv = P.vv, sd = (p, k) => r1(Math.sqrt(Math.max(1, p) * Math.max(1, 100 - p) / Math.max(1, k)));
  const nf = Math.round(vv.generalFall.any * vv.n / 100);
  const row = (name, v, k, target) => ({ metric: name, value: v, pm: sd(v, k), n: k, target });
  const rows = [
    row('cannon share of HP losses', vv.cannonShare, vv.n, '18–28'),
    row('a tower falls in the 5:00 (matches)', vv.structs.regularPct, vv.n, '40–70'),
    row('a tower falls any time (incl. OT)', vv.structs.anyPct, vv.n, 'report'),
    row('overtime reached', vv.structs.otPct, vv.n, '20–40'),
    row('overtime 2 reached', vv.structs.ot2Pct, vv.n, 'report'),
    row('the Ставка destroyed (hq wins)', vv.structs.hqPct, vv.n, 'report'),
    row('stalled battle time %', vv.stall.pct, vv.n, '≤ 5'),
    row('the General falls (any)', vv.generalFall.any, vv.n, '20–35'),
    row('feller wins', vv.generalFall.fellerWon, nf, '65–85'),
    row('grenadiers bought (mirror)', vv.grenadierBought, vv.n, '25–75'),
    row('veteran v rookie (both seats)', both(P.vr, P.rv), 2 * h, '65–85'),
    row('flank-only v veteran (both seats)', both(P.kv, P.vk), 2 * h, '40–50'),
    row('cards-only v veteran (both seats)', both(P.cv, P.vc), 2 * h, '≤ flank − 10'),
    row('P1 share of decisive (mirror)', vv.p1ShareDecisive, vv.n, '45–55'),
    // owner, after Stage B: the troops go past the fort line (the mirror)
    row('figures within 120 of the centre line %', vv.push.centrePct, vv.n, 'modest (≤ 30)'),
    row('figures past the fort line %', vv.push.pastPct, vv.n, 'report'),
    row('both sides reach the enemy back third', vv.push.reachBothPct, vv.n, '≥ 80'),
    row('both sides hit an enemy structure', vv.push.hitBothPct, vv.n, '≥ 80'),
    row('a fort worn to rubble (matches)', vv.forts.razedPct, vv.n, 'report')];
  return { n, rows, extra: { structs: vv.structs, stall: vv.stall, fights: vv.fights.median, flips: vv.fortFlips.perMatch, archerShare: vv.archerShare, margin: vv.margin.relMedian, ends: vv.ends,
    fallRound: vv.generalFall.round, cmds: vv.cmds, destroyed: vv.forts.destroyedPct, razed: { perMatch: vv.forts.razedPerMatch, firstS: vv.forts.firstRazeS }, push: vv.push, kvPush: P.kv.push, kvEnds: P.kv.ends, vkEnds: P.vk.ends, kvFall: P.kv.generalFall, vkFall: P.vk.generalFall,
    rejects: Object.keys(P).reduce((s, k) => s + P[k].rejects, 0) }, seconds: r1((now() - t0) / 1000) };
}
function printFun(r) {
  const L = [];
  L.push('BASH BATTLE — FUN / COMPETITIVE report (ADDENDUM 20) · veteran mirror n=' + r.n + ', cross pairings ' + r.perSeat + ' per seat, templates ' + r.perTemplatePair + ' per ordered pair');
  if (PARAMS) L.push('params override: ' + JSON.stringify(PARAMS));
  L.push('');
  let g = null;
  r.rows.forEach(x => {
    if (x.group !== g) { g = x.group; L.push('[' + g + ']'); }
    L.push('  ' + (x.pass ? 'PASS' : 'FAIL') + '  ' + x.metric + ': ' + x.value + '   (target ' + x.target + ')');
  });
  L.push('');
  L.push('[owner patterns — the current knobs]');
  r.owner.forEach(x => L.push('  ' + (x.pass ? 'PASS' : 'FAIL') + '  ' + x.check + ': ' + x.value + '   (target ' + x.target + ')'));
  L.push('');
  L.push('score: ' + r.pass + ' / ' + r.of + ' targets pass; owner patterns ' + r.owner.filter(x => x.pass).length + ' / ' + r.owner.length);
  L.push('mirror extras: ' + JSON.stringify(r.extra.mirror));
  L.push('timing: ' + r.timing.games + ' games in ' + r.timing.seconds + ' s (' + r.timing.msPerGame + ' ms / game wall, ' + r.timing.jobs + ' worker(s))');
  return L.join('\n');
}

// ---------------------------------------------------------------- log: one match, play by play
function logMatch(seed, p1, p2, deploy) {
  p1 = p1 || 'veteran'; p2 = p2 || 'veteran';
  const L = [], X = D.TREASURE_V8;
  let rsRef = null;
  const nm = id => String(id);
  const hp = (u) => u ? u.hp + '/' + TR.hpMax(u.type) : '';
  // ADDENDUM 22: real time — every line is stamped with the battle clock (m:ss.s); a score line every 10 s
  const clock = t => Math.floor(t / 60000) + ':' + ('0' + ((t % 60000) / 1000).toFixed(1)).slice(-4);
  function onEvents(rs, side, inp, evs) {
    rsRef = rs;
    const turn = 'R' + rs.round + ' ' + side;
    const n0 = L.length;
    evs.forEach(e => {
      if (e.t === 'turnEnd') { scoreLine(rs); return; }
      if (e.t === 'turnStart') { L.push(''); L.push('── R' + e.round + ' ' + e.side + ' to move · gold ' + e.gold + ' · elixir ' + e.elixir); return; }
      if (e.t === 'buy') L.push('  BUY   ' + e.side + ' ' + e.unit + ' (' + e.cost + ' ' + e.pay + ') → ' + e.id);
      else if (e.t === 'fire') {
        const so = '  FIRE  ' + nm(e.cannon) + ' → ' + nm(e.target) + '  d ' + e.d + '  curve ' + e.curve + '%  q ' + (e.q != null ? e.q.toFixed(2) : '-') + '  p ' + e.p + '%';
        if (e.blocked) L.push(so + '  BLOCKED by fort ' + e.blocked);
        else L.push(so + '  roll ' + e.roll + '  ' + (e.hit ? 'HIT' : 'miss'));
      } else if (e.t === 'damage') L.push('        ' + (e.by || '') + ' hit ' + nm(e.target) + ' −' + (e.dmg != null ? e.dmg : e.hits) + ' HP → ' + e.hp + (e.hpMax ? '/' + e.hpMax : '') + (e.sheltered ? ' (sheltered)' : '') + (e.killed ? '  KILLED' : ''));
      else if (e.t === 'fortHit') L.push('        fort ' + e.island + ' hit → ' + e.hp + '/' + e.hpMax + (e.blocked ? ' (the ball was blocked)' : ''));
      else if (e.t === 'fortDestroyed') L.push('  FORT  ' + e.island + ' DESTROYED by ' + e.side + ' (rubble: passable, no shelter)');
      else if (e.t === 'fight') {
        const a = e.sides.att, d = e.sides.def;
        L.push('  FIGHT ' + e.att + (e.joinA.length ? ' +' + e.joinA.length : '') + ' (F' + e.Fa + ' b' + e.bA + (e.riderBonus ? ' +' + e.riderBonus + 'rider' : '') + (e.moraleA ? ' morale' + e.moraleA : '') + ') v ' +
          e.def + (e.joinD.length ? ' +' + e.joinD.length : '') + ' (F' + e.Fd + ' b' + e.bD + (e.terrain ? ' +' + e.terrain + 'terrain' : '') + (e.moraleD ? ' morale' + e.moraleD : '') + ')  d20 ' +
          a.roll + ' v ' + d.roll + ' = ' + a.total + ' v ' + d.total + ' (odds ' + Math.round(e.p * 100) + '%) → ' + (e.winner ? e.winner + ' wins by ' + e.m : 'clash') +
          ' · hits att ' + e.hitsAtt + ' def ' + e.hitsDef);
      } else if (e.t === 'casualty') L.push('        ' + nm(e.id) + ' −' + (e.dmg != null ? e.dmg : e.hits) + ' HP → ' + e.hp + (e.hpMax ? '/' + e.hpMax : '') + (e.killed ? '  KILLED' : ''));
      else if (e.t === 'capture') L.push('  TAKE  ' + e.side + ' captures ' + e.island + (e.by ? ' (' + e.by + ')' : ''));
      else if (e.t === 'unload') L.push('  BANK  ' + nm(e.id) + ' banks ' + e.gold + ' gold (banked ' + e.banked + ')');
      else if (e.t === 'generalFall') L.push('  !!!   THE ' + e.side + ' GENERAL FALLS (struck by ' + (e.from || e.by) + ') — ' + e.ids.length + ' units routed: ' + e.ids.join(', ') + ' · morale ' + JSON.stringify(e.morale));
      else if (e.t === 'cannonWreck') L.push('  WRECK ' + e.cannon + ' wrecked');
      else if (e.t === 'silenced') L.push('        ' + e.cannon + ' silenced (no gunner)');
      else if (e.t === 'over') L.push('  OVER  winner ' + (e.winner || 'none') + ' · ' + e.reason + ' · ' + clock(rs.t));
    });
    for (let i = n0; i < L.length; i++) if (/^  \S/.test(L[i])) L[i] = clock(rs.t).padStart(6) + L[i];
    if (inp && inp.kind === 'tick' && rs.t % 10000 === 0 && !rs.over) { L.push(''); L.push('── ' + clock(rs.t) + ' · gold ' + rs.purse.p1 + ' / ' + rs.purse.p2 + ' · elixir ' + rs.elixir.p1 + ' / ' + rs.elixir.p2); scoreLine(rs); }
    void turn;
  }
  function scoreLine(rs) {
    const a = TR.score(rs, 'p1'), b = TR.score(rs, 'p2');
    const n1 = rs.units.filter(u => u.side === 'p1').length, n2 = rs.units.filter(u => u.side === 'p2').length;
    L.push('  = score p1 ' + a.total + ' (gold ' + a.gold + ', kills ' + a.kills + (a.general ? ', General' : '') + ') v p2 ' + b.total + ' (gold ' + b.gold + ', kills ' + b.kills + (b.general ? ', General' : '') +
      ') · figures ' + n1 + ' v ' + n2 + ' · Generals ' + rs.camps.p1.hp + ' / ' + rs.camps.p2.hp + ' HP · forts ' + rs.islands.map(i => i.id + ' ' + (i.rubble ? 'rubble' : i.hp + '/' + i.hpMax) + ' (' + i.owner + ')').join(', '));
  }
  L.push('── 0:00.0 battle starts (real time)');
  const r = play(seed, p1, p2, { deploy: !!deploy, onEvents });
  const rs = r.rs, ov = rs.over;
  const head = '=== seed ' + seed + ' · ' + p1 + ' (p1, ' + rs.cfg.armies.p1 + ') v ' + p2 + ' (p2, ' + rs.cfg.armies.p2 + ') · ' + (deploy ? 'deploy phase, templates ' + r.templates.p1 + ' v ' + r.templates.p2 : 'default start') + ' ===';
  const tot = Math.max(1, r.hpLoss.cannon + r.hpLoss.archer + r.hpLoss.fight);
  const tail = ['', '=== result: ' + (ov ? (ov.winner || 'draw') + ' · ' + ov.reason + ' · ' + clock(rs.t) + ' · score p1 ' + ov.score.p1.total + ' v p2 ' + ov.score.p2.total : 'unfinished') + ' ===',
    'fights ' + r.fights + ' · lead changes ' + r.leadChanges + ' · HP lost: cannon ' + r.hpLoss.cannon + ' (' + Math.round(r.hpLoss.cannon / tot * 100) + '%), arrows ' + r.hpLoss.archer +
    ' (' + Math.round(r.hpLoss.archer / tot * 100) + '%), melee ' + r.hpLoss.fight + ' (' + Math.round(r.hpLoss.fight / tot * 100) + '%) · forts hit ' + r.forts.hits + ' (blocked shots ' + r.forts.blocked + '), destroyed ' + (r.forts.destroyed.join(', ') || 'none') +
    ' · Generals fallen: ' + (['p1', 'p2'].filter(s => r.fall[s] != null).map(s => s + ' (' + r.fall[s] + ' s)').join(', ') || 'none'),
    'score timeline (every 5 s, second: p1-p2): ' + r.timeline.map(x => x[0] + ':' + x[1] + '-' + x[2]).join(' '),
    'buys p1 ' + JSON.stringify(rs.stats.p1.buys) + ' · p2 ' + JSON.stringify(rs.stats.p2.buys)];
  void X; void rsRef; void hp;
  return [head].concat(L, tail).join('\n');
}

// ---------------------------------------------------------------- CLI / worker entry
let jobsArg = 0;
function cli() {
  const raw = process.argv.slice(2), a = [];
  let json = false;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '--params') { loadParams(raw[++i]); continue; }
    if (raw[i] === '--jobs') { jobsArg = +raw[++i] || 0; continue; }
    if (raw[i] === '--json') { json = true; continue; }
    a.push(raw[i]);
  }
  const out = v => console.log(JSON.stringify(v, null, 1));
  if (a[0] === 'fixture') fixture();
  else if (a[0] === 'gates') gates(+(a[1] || 500), jobsArg).then(out);
  else if (a[0] === 'templates') templates(+(a[1] || 20), a[2] || 'veteran', jobsArg).then(out);
  else if (a[0] === 'spam') spamProof(+(a[1] || 120), jobsArg).then(out);
  else if (a[0] === 'fun') fun(+(a[1] || 400), jobsArg).then(r => console.log(json ? JSON.stringify(r, null, 1) : printFun(r)));
  else if (a[0] === 'head') head(+(a[1] || 80), jobsArg).then(r => { r.rows.forEach(x => console.log(x.metric.padEnd(36) + String(x.value).padStart(6) + ' ± ' + String(x.pm).padEnd(5) + ' n=' + String(x.n).padEnd(4) + ' target ' + x.target)); console.log(JSON.stringify(r.extra)); console.log('seconds', r.seconds); });
  else if (a[0] === 'tune') tune(+(a[1] || 120), jobsArg).then(r => console.log(JSON.stringify(r)));
  else if (a[0] === 'log') console.log(logMatch(+(a[1] || 1), a[2], a[3], a[4] === 'deploy'));
  else {
    const t0 = now(), r = sim(+(a[0] || 200), a[1] || 'veteran', a[2] || 'veteran', +(a[3] || 1), { deploy: a[4] === 'deploy' });
    r.seconds = r1((now() - t0) / 1000);
    out(r);
  }
}
const wt = (() => { try { return require('worker_threads'); } catch (e) { return null; } })();
if (wt && !wt.isMainThread && wt.workerData && wt.workerData.specs) {
  applyParams(wt.workerData.params);
  const res = wt.workerData.specs.map(s => ({ i: s.i, rec: record(play(s.seed, s.p1, s.p2, s.o), s.p1, s.p2) }));
  wt.parentPort.postMessage(res);
} else if (require.main === module) cli();

module.exports = { play, sim, gates, tune, head, pairings, policy, templates, fun, logMatch, merge, loadParams, applyParams, aggregate, record, ownerPatterns, spamProof };
