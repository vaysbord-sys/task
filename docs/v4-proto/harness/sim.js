'use strict';
// One match on the real engine with a pluggable combat model. Shared 5:00 clock, S s of clock per action,
// clock paused during battles; real time = clock used + battle durations (UX timeline + tap).
const core = require('./core');
const { E, AI, RNG } = core;

// UX timeline (ux.md): ms from the throw to the TAP button, by outcome group; intro before the throw; tap + fade after.
const TL = {
  normal: { introAI: 0.9, introHuman: 1.3, tap: { minor: 5.8, wound: 6.3, ko: 7.0 }, after: 1.1 },
  fast:   { introAI: 0.6, introHuman: 1.0, tap: { minor: 3.48, wound: 3.78, ko: 4.2 }, after: 1.0 },
  // proposed cut (report §6): no separate margin/compare beat, defender die 0.4 s after the attacker lands, short minor sequences
  cut:    { introAI: 0.6, introHuman: 1.0, tap: { minor: 4.2, wound: 4.8, ko: 5.5 }, after: 1.0 },
  cutfast: { introAI: 0.4, introHuman: 0.8, tap: { minor: 2.1, wound: 2.4, ko: 2.75 }, after: 0.9 }
};
function kindOf(ev) {
  if (ev.killedDef || ev.band === 'crit') return 'ko';
  if (ev.band === 'hit' || ev.band === 'heavy') return 'wound';
  return 'minor';
}
const PLAIN = { cards: false, strikes: false, fate: false, skills: false };
function randomBot(s, rnd) {
  const acts = E.legalActions(s, PLAIN);
  const a = acts[Math.floor(rnd() * acts.length)];
  if (a.type === 'attack') return Object.assign({}, a, { special: false, power: rnd() < 0.3 });
  return a;
}
function pickBot(kind) {
  if (kind === 'random') return function (s, ctx) { return randomBot(s, ctx.rnd); };
  if (kind === 'greedy') return function (s, ctx) {          // pure 1-ply expected value (no protection)
    const acts = E.legalActions(s, PLAIN);
    let best = null, bv = -Infinity;
    acts.forEach(function (a) { const v = AI.ev1(s, a, s.turn); if (v > bv) { bv = v; best = a; } });
    if (best.type === 'attack') best = Object.assign({}, best, { special: false, power: ctx.rnd() < 0.55 });
    return best;
  };
  return function (s, ctx) { return AI.plan(s, kind, null, { timeLeftMs: ctx.timeLeftMs, nodes: ctx.nodes }).action; };
}

function cfgFor(o) {
  const cfg = { tier: 'v3', board: 'sekigahara8', mode: 'ai', seed: o.seed, armies: { p1: 'tokugawa', p2: 'maurya' },
    ai: { p1: 'veteran', p2: 'veteran' }, human: [] };
  if (o.clockMs) cfg.clock = { ms: o.clockMs };
  return cfg;
}
/** o = { model, seed, bots:{p1,p2}, clockMs (null = play to King K.O. / round cap), secPerAction, tl, humanSide, handicap:{side, cls, n}, nodes } */
function runMatch(o) {
  core.setModel(o.model);
  let s = E.newMatch(cfgFor(o));
  if (o.handicap) {             // remove n pieces of class cls from side (the ones nearest the a-file)
    const h = o.handicap; let n = h.n || 1;
    for (let i = 0; i < s.board.length && n > 0; i++) { const p = s.board[i]; if (p && p.side === h.side && p.cls === h.cls) {
      s.board[i] = null; n--;
      if (h.credit) { const opp = h.side === 'p1' ? 'p2' : 'p1', v = core.D.MATERIAL[h.cls]; s.players[opp].captured.push({ cls: h.cls, stars: 0, wp: v, pts: v, id: p.id, name: '', promoted: false, rid: null }); s.players[opp].wp += v; }
    } }
  }
  const bots = { p1: pickBot(o.bots.p1), p2: pickBot(o.bots.p2) };
  const rnd = RNG.mulberry32((o.seed * 2654435761) >>> 0);
  const spa = (o.secPerAction || 4) * 1000, tl = TL[o.tl || 'normal'], human = o.humanSide || 'p1';
  let clock = o.clockMs || 0;
  const st = { actions: 0, battles: 0, captures: 0, kos: 0, backfireDeaths: 0, nochange: 0, backfire: 0, battleSec: 0, clockSec: 0,
    woundSum: 0, woundN: 0, kinds: {}, bands: {}, onWounded: 0, onWoundedKO: 0, onFresh: 0, onFreshKO: 0, specials: 0,
    byPair: {}, snaps: [], maxPly: 0 };
  let guard = 0;
  while (!s.over && guard++ < 2000) {
    if (o.clockMs && clock <= 0) { s = E.apply(s, { type: 'timeUp' }).state; break; }
    const side = s.turn;
    const act = bots[side](s, { rnd, timeLeftMs: o.clockMs ? clock : null, nodes: o.nodes });
    const res = E.apply(s, act);
    s = res.state;
    st.actions++;
    if (o.clockMs) { clock -= spa; st.clockSec += spa / 1000; }
    res.events.forEach(function (ev) {
      if (ev.t === 'death') st.captures++;
      if (ev.t !== 'combat') return;
      st.battles++;
      if (ev.special) st.specials++;
      const k = kindOf(ev);
      st.kinds[k] = (st.kinds[k] || 0) + 1;
      st.bands[ev.band] = (st.bands[ev.band] || 0) + 1;
      if (ev.killedDef) st.kos++;
      if (ev.killedAtt) st.backfireDeaths++;
      if (!ev.dmgDef && !ev.dmgAtt && !ev.killedDef) st.nochange++;
      if (ev.dmgAtt > 0 || ev.band === 'backfire') st.backfire++;
      if (ev.defWounded) { st.onWounded++; if (ev.killedDef) st.onWoundedKO++; } else { st.onFresh++; if (ev.killedDef) st.onFreshKO++; }
      const pk = ev.attCls + ev.defCls;
      const bp = st.byPair[pk] || (st.byPair[pk] = { n: 0, ko: 0 }); bp.n++; if (ev.killedDef) bp.ko++;
      st.battleSec += (side === human ? tl.introHuman : tl.introAI) + tl.tap[k] + tl.after;
    });
    // wounded pieces alive (both sides), sampled after every action
    let w = 0;
    for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.hp < p.maxHp) w++; }
    st.woundSum += w; st.woundN++;
    if (o.snaps && o.snaps.indexOf(st.actions) >= 0) st.snaps.push({ at: st.actions, cnt: counts(s) });
  }
  st.maxPly = s.ply;
  const over = s.over || {};
  st.reason = over.reason || 'unfinished';
  st.winner = over.winner == null ? null : over.winner;
  st.realMin = (st.clockSec + st.battleSec) / 60;
  st.score = over.score ? { p1: over.score.p1.total, p2: over.score.p2.total, m1: over.score.p1.material, m2: over.score.p2.material } : null;
  st.final = counts(s);
  return st;
}
function counts(s) {
  const c = { p1: { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 }, p2: { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 } };
  s.board.forEach(function (p) { if (p) c[p.side][p.cls]++; });
  return c;
}
module.exports = { runMatch, TL, kindOf };
