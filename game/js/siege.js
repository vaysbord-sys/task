/* TIMURAJI · Battle Chess — siege.js (BC.siege): the «Осада» / Siege mode on top of the ply engine and the V5 real-time helpers.
 * Pure: no DOM, no Math.random, no Date.now. One step() = one 100 ms tick of SIM time (the UI driver calls it from rAF, the tests
 * and tools/siege-sim.js call run() headless). The fight lock, drops and King grace come from D.RT_V5 through the reused BC.rt
 * helpers; the Siege rules, the turns and the beat timings come from D.SIEGE_V6.
 *
 * Rules (V7, owner 2026-12-07): each side starts with its King (e1 / e8, never moves, never strikes) and two plain rooks
 * (a1 / h1, a8 / h8: they move, capture, rank up and promote like any piece). Everything else is in a fully visible reserve
 * (8 P, 2 N, 2 B, 1 Q; a fallen rook joins it) deployed with elixir onto the side's own ranks 1–3 (empty, not attacked). A fallen
 * piece returns to the reserve after RETURN.ms at +1 cost.
 * Win: the enemy King at 0 HP; at the clock more King HP, then more material eaten (P1 N3 B3 R5 Q9), then a 60 s overtime (the
 * first side ahead on King HP / material wins), then a draw.
 *
 * TURNS: sides alternate (the beat queue). In its turn a side may deploy at most ONE unit from its reserve (elixir permitting)
 * and then makes ONE move / attack with a piece on the board (cue → action → gap); the turn ends when that beat finishes.
 * A unit deployed this turn cannot move this turn. Deploying is legal only in the own turn, before the move. No legal move after
 * the optional deploy (or at all) → the turn passes. Manual (pilot off) waits for the human: turnIdle after TURN.idleHintMs, again
 * every idleEveryMs, the turn passes after TURN.maxMs; {kind:'endTurn'} ends it early. Auto pilot and the AI think, deploy, think,
 * move (chess logic: BC.ai.siege). Elixir, landings and returns run in real time beside the turns.
 *
 * API: create step run replay hash validate surrender elixir elixirFrac rate reserveOf costOf legalDeploySquares deployWhy attacked
 *      towers (always [] since V7) king score clock isStatic result beat turn beatKnobs beatPath, re-exports ready orderFor
 *      orderKind pilot landing locked, SIDES other. Events: the reused V5 rt* events + sgPhase sgDeploy sgElixir sgRate sgFall
 *      sgReturn sgFirstBlood sgScore sgEnd + turnStart turnIdle turnEnd beatStart beatEnd pass waitOrder (contract v7).
 *      A replay = the seed + the human input log. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './i18n.js', './rng.js', './data.js', './engine.js', './rt.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* optional */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function E() { return BC.engine; }
  function D() { return BC.data; }
  function R() { return BC.data.RT_V5; }
  function X() { return BC.data.SIEGE_V6; }
  function U() { return BC.util; }
  var RT_ = null;
  function RT() {
    if (BC.rt) return BC.rt;
    if (RT_) return RT_;
    if (typeof require === 'function') { try { RT_ = require('./rt.js').rt; } catch (e) { RT_ = null; } }
    return RT_;
  }
  function H() { return RT()._; }
  var AIS_ = null;
  function AIS() {
    if (BC.ai && BC.ai.siege) return BC.ai.siege;
    if (AIS_) return AIS_;
    if (typeof require === 'function') { try { AIS_ = require('./ai-siege.js').aisiege; } catch (e) { AIS_ = null; } }
    return AIS_;
  }
  var SIDES = ['p1', 'p2'], CLS = ['P', 'N', 'B', 'R', 'Q'];
  function other(x) { return x === 'p1' ? 'p2' : 'p1'; }
  function idx(s, sq) { return U().sqToIdx(sq, s.size); }
  function sqOf(s, i) { return U().idxToSq(i, s.size); }
  function findI(s, id) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return i; } return -1; }
  function pieceOf(s, id) { var i = findI(s, id); return i < 0 ? null : s.board[i]; }
  function ev(rs, out, e) { e.at = rs.t; out.push(e); return e; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function hash32(a, b, c) { return BC.rng.hash32(a >>> 0, b >>> 0, c >>> 0); }

  // ---------------------------------------------------------------- creation
  function chess0() { return { hang: 0, saved: 0, badAvoided: 0, badMade: 0, winCaps: 0, freeCaps: 0, evenCaps: 0, kingDef: 0 }; }
  function stats0s() {
    var st = H().stats0();
    st.deploys = 0; st.spent = 0; st.wasted = 0; st.fullMs = 0; st.pilotFlips = 0; st.decisions = 0; st.endTurns = 0;
    st.kingBlows = 0; st.kingKill = 0; st.turns = 0; st.moved = 0; st.passes = 0; st.timeouts = 0; st.chess = chess0();
    return st;
  }
  function clockMs(rs) { return rs.clockMs; }
  function rushAt(rs) { var C = X().CLOCK; return rs.clockMs - (C.ms - C.rushAt); }
  function turn0() { return { n: 0, side: null, phase: 'none', startAt: 0, manual: false, deployed: null, moved: false, deployAt: null, moveAt: null, maxAt: 0, lastAt: 0, idleN: 0 }; }
  function create(cfg0) {
    var cfg = Object.assign({ seed: 1, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, cfg0 || {});
    cfg.seed = cfg.seed >>> 0;
    cfg.ai = Object.assign({ p1: null, p2: null }, cfg.ai || {});
    var K = X(), cm = cfg.clockMs || K.CLOCK.ms;
    var ecfg = { board: 'sekigahara8', tier: 'v4', mech: 'v3', mode: 'ai', armies: Object.assign({ p1: 'tokugawa', p2: 'maurya' }, cfg.armies),
      ai: cfg.ai, human: (cfg.human || ['p1']).slice(), seed: cfg.seed, clock: { ms: cm }, rt: { v: 6, siege: true }, setup: D().siegeLineup() };
    var s = E().newMatch(ecfg);
    var el0 = K.ELIXIR.start * K.ELIXIR.regenMs;
    var rs = {
      v: 7, mode: 'siege', cfg: cfg, s: s, t: -K.CLOCK.countMs, tick: 0, phase: 'count', seq: 0, fightSeq: 0, over: null, clockMs: cm,
      bars: {}, lock: {}, resv: {}, fights: [], st: {}, grace: { p1: 0, p2: 0 }, orders: {}, hold: {},
      buffs: { p1: H().buff0(), p2: H().buff0() }, tokens: { p1: 0, p2: 0 },
      ai: { p1: null, p2: null }, auto: { p1: { fullSince: null }, p2: { fullSince: null } },
      streak: { p1: [], p2: [] }, score: { p1: 0, p2: 0 }, last: { p1: null, p2: null },
      stats: { p1: stats0s(), p2: stats0s() }, log: [], errors: 0, lastError: null, pol: { p1: {}, p2: {} },
      lastClash: 0, emo: { p1: -1e9, p2: -1e9 }, pilot: { p1: true, p2: true }, hand: { p1: [], p2: [] },
      elix: { p1: el0, p2: el0 }, wasted: { p1: 0, p2: 0 }, fullMs: { p1: 0, p2: 0 },
      reserve: { p1: [], p2: [] }, deployed: {},
      eaten: { p1: { n: 0, value: 0 }, p2: { n: 0, value: 0 } },
      catchUp: { p1: false, p2: false }, rate: { p1: { fast: false, catchUp: false }, p2: { fast: false, catchUp: false } },
      alive: {}, firstBlood: null, otWinner: null, sgScore: null,
      beat: { n: 0, side: null, next: K.BEAT.first || 'p1', phase: 'gap', kind: null, actor: null, targetId: null, from: null, to: null, by: null,
        act: null, oseq: null, startAt: 0, actAt: 0, endAt: 0, nextAt: K.BEAT.firstMs || 0, passRun: 0, chess: null },
      turn: turn0(),
      born: {}
    };
    var res = Object.assign({}, K.RESERVE, cfg.reserve || {}), u = { p1: 0, p2: 0 };
    SIDES.forEach(function (side) {
      var lvl = cfg.ai[side];
      if (!lvl && cfg.pilot && cfg.pilot[side] === false) rs.pilot[side] = false;   // an AI side is always on
      if (lvl) rs.ai[side] = { level: lvl };
      CLS.forEach(function (cls) { for (var k = 0; k < (res[cls] || 0); k++) rs.reserve[side].push({ uid: side + '-u' + (++u[side]), cls: cls, up: 0, backAt: 0 }); });
    });
    s.board.forEach(function (p) {
      if (!p) return;
      rs.alive[p.id] = p.cls;
      if (p.cls === 'K' || (p.side !== 'p1' && p.side !== 'p2')) return;
      // a lineup piece (the rooks): a reserve unit that is on the board, so a fall sends it back like any deployed unit
      var uid = p.side + '-u' + (++u[p.side]);
      rs.reserve[p.side].push({ uid: uid, cls: p.cls, up: 0, backAt: 0 });
      rs.deployed[p.id] = uid;
      rs.bars[p.id] = { readyAt: 0, dur: R().READY[p.cls] || 2000, hold: 0, stag: 0, pre: null };
    });
    H().pushBuffs(rs);
    rs.sgScore = scoreKey(rs);
    return rs;
  }

  // ---------------------------------------------------------------- small reads
  function elixir(rs, side) { var K = X().ELIXIR; return Math.min(K.max, Math.floor(rs.elix[side] / K.regenMs)); }
  function elixirFrac(rs, side) {
    var K = X().ELIXIR; if (elixir(rs, side) >= K.max) return 1;
    return (rs.elix[side] % K.regenMs) / K.regenMs;
  }
  function fastOn(rs) { return rs.phase === 'rush' || rs.phase === 'ot'; }
  function rateK(rs, side) { var K = X(); return (fastOn(rs) ? K.ELIXIR.fastK : 1) * (rs.catchUp[side] ? K.CATCHUP.k : 1); }
  function rate(rs, side) { return { perMin: r1(60000 / X().ELIXIR.regenMs * rateK(rs, side)), fast: fastOn(rs), catchUp: !!rs.catchUp[side] }; }
  function isStatic(rs, id) { var p = pieceOf(rs.s, id); return !!p && (p.cls === 'K' || !!p.tower); }
  function onBoard(rs, side) {
    var o = {};
    Object.keys(rs.deployed).forEach(function (id) { var uid = rs.deployed[id]; if (uid.indexOf(side + '-') === 0) o[uid] = true; });
    return o;
  }
  function readyUnits(rs, side, cls) {
    var on = onBoard(rs, side), t = Math.max(0, rs.t);            // the countdown (t < 0) shows the full reserve, not 'back at 0'
    return rs.reserve[side].filter(function (u) { return u.cls === cls && !on[u.uid] && u.backAt <= t; })
      .sort(function (a, b) { return (a.up - b.up) || (num(a.uid) - num(b.uid)); });
  }
  function num(uid) { return +uid.slice(uid.lastIndexOf('u') + 1); }
  function costOf(rs, side, cls) { var u = readyUnits(rs, side, cls)[0]; return u ? X().COST[cls] + u.up : null; }
  function reserveOf(rs, side) {
    var on = onBoard(rs, side), t = Math.max(0, rs.t), C = X().COST;
    return CLS.map(function (cls) {
      var ready = readyUnits(rs, side, cls), back = [];
      rs.reserve[side].forEach(function (u) { if (u.cls === cls && !on[u.uid] && u.backAt > t) back.push({ uid: u.uid, at: u.backAt, cost: C[cls] + u.up }); });
      back.sort(function (a, b) { return a.at - b.at; });
      var costs = ready.map(function (u) { return C[cls] + u.up; }).sort(function (a, b) { return a - b; });
      return { cls: cls, n: ready.length, cost: costs.length ? costs[0] : null, costs: costs, back: back };
    });
  }
  /** V7: there are no towers any more (the rooks are plain pieces) — kept for old callers, always [] */
  function towers() { return []; }
  function king(rs, side) {
    var s = rs.s, ki = E()._.kingIdx(s, side), p = ki >= 0 ? s.board[ki] : null;
    return { id: p ? p.id : side + '-' + X().LINEUP.K + (side === 'p1' ? '1' : String(s.size)), sq: p ? sqOf(s, ki) : null, hp: p ? p.hp : 0, maxHp: p ? p.maxHp : 2,
      grace: rs.grace[side] > rs.t, graceUntil: rs.grace[side] || 0 };
  }
  function score(rs) {
    var o = {};
    SIDES.forEach(function (side) { o[side] = { kingHp: king(rs, side).hp, eaten: rs.eaten[side].n, eatenValue: rs.eaten[side].value }; });
    return o;
  }
  function scoreKey(rs) { return JSON.stringify(score(rs)); }
  function clock(rs) {
    var cm = clockMs(rs);
    return { phase: rs.phase, t: rs.t, left: rs.phase === 'ot' || rs.phase === 'over' ? 0 : Math.max(0, cm - Math.max(0, rs.t)),
      otLeft: rs.phase === 'ot' ? Math.max(0, cm + X().CLOCK.otMs - rs.t) : null };
  }
  function attacked(rs, bySide) { var A = AIS(); return A ? A.attackMap(rs, bySide) : new Uint8Array(rs.s.board.length); }
  function ownRank(s, side, i) { var r = Math.floor(i / s.size); return side === 'p1' ? r : s.size - 1 - r; }

  // ---------------------------------------------------------------- the beat / turn knobs and reads
  function beatKnobs() {
    var B = X().BEAT, T = X().TURN, f = R().FIGHT.ms + B.settleMs;
    return { cueMs: B.cueMs, moveMs: B.moveMs, moveStepMs: B.moveStepMs, fightMs: f, gapMs: B.gapMs, firstMs: B.firstMs || 0,
      idleHintMs: T.idleHintMs, idleEveryMs: T.idleEveryMs, turnMaxMs: T.maxMs };
  }
  function beat(rs) {
    var b = rs.beat, end = b.phase === 'cue' ? b.actAt : b.phase === 'act' ? b.endAt : b.phase === 'gap' ? b.nextAt : b.phase === 'turn' ? (rs.turn.maxAt || rs.t) : rs.t;
    return { n: b.n, side: b.side, next: b.next, phase: b.phase, kind: b.kind, actor: b.actor, targetId: b.targetId, from: b.from, to: b.to, by: b.by,
      startAt: b.startAt, actAt: b.actAt, endAt: b.endAt, nextAt: b.nextAt, left: Math.max(0, end - rs.t) };
  }
  /** the open turn: {n, side, phase:'turn'|'move'|'done'|'none', manual, startAt, deployed:{cls,sq,id}|null, moved, canDeploy,
   *  maxAt (Manual: when it passes), idleAt (Manual: the next turnIdle), left} */
  function turn(rs) {
    var T = rs.turn, K = X().TURN;
    return { n: T.n, side: T.side, phase: T.phase, manual: T.manual, startAt: T.startAt, deployed: T.deployed ? Object.assign({}, T.deployed) : null,
      moved: T.moved, canDeploy: T.phase === 'turn' && !T.deployed && canDeployNow(rs, T.side),
      maxAt: T.manual ? T.maxAt : null, idleAt: T.manual && T.phase === 'turn' ? T.lastAt + K.idleHintMs + T.idleN * K.idleEveryMs : null,
      left: T.manual && T.phase === 'turn' ? Math.max(0, T.maxAt - rs.t) : null, truce: T.n > 0 && truce(T.n) };
  }
  /** the squares a move crosses in travel order, `to` last (sliders: every square of the line; knight: the long leg, then the turn) */
  function beatPath(rs, from, to, cls) {
    var s = rs.s, N = s.size, a = idx(s, from), b = idx(s, to);
    if (a < 0 || b < 0 || a === b) return [];
    var ac = a % N, ar = (a - ac) / N, bc = b % N, br = (b - bc) / N, dc = bc - ac, dr = br - ar, out = [];
    var knight = cls === 'N' || ((Math.abs(dc) === 1 && Math.abs(dr) === 2) || (Math.abs(dc) === 2 && Math.abs(dr) === 1));
    if (knight && !(dc === 0 || dr === 0 || Math.abs(dc) === Math.abs(dr))) {
      if (Math.abs(dr) === 2) { out.push(U().crToSq(ac, ar + Math.sign(dr))); out.push(U().crToSq(ac, br)); }
      else { out.push(U().crToSq(ac + Math.sign(dc), ar)); out.push(U().crToSq(bc, ar)); }
      out.push(to);
      return out;
    }
    var n = Math.max(Math.abs(dc), Math.abs(dr)), sc = Math.sign(dc), sr = Math.sign(dr);
    for (var k = 1; k <= n; k++) out.push(U().crToSq(ac + sc * k, ar + sr * k));
    return out;
  }
  function moveDur(nsq) { var B = X().BEAT; return Math.min(B.moveMaxMs || 1800, B.moveMs + (B.moveStepMs || 0) * Math.max(0, nsq - 2)); }

  // ---------------------------------------------------------------- inputs
  function deployWhy(rs, side, cls, sq) { return validate(rs, { side: side, kind: 'deploy', cls: cls, sq: sq }); }
  /** the square rules of a deploy (rank, occupied, reserved, attacked, engine) — no phase / turn / elixir / unit checks */
  function squareWhy(rs, side, cls, sq, map) {
    var s = rs.s, i = typeof sq === 'string' ? idx(s, sq) : -1;
    if (i < 0) return 'square';
    if (ownRank(s, side, i) >= X().DEPLOY.ranks) return 'rank';
    if (s.board[i]) return 'occupied';
    if (RT().reserved(rs, sq)) return 'reserved';
    if ((map || attacked(rs, other(side)))[i]) return 'attacked';
    return E().rt.dropWhy(s, side, cls, sq) || null;
  }
  function legalDeploySquares(rs, side, cls) {
    var s = rs.s, out = [], map = attacked(rs, other(side));
    if (CLS.indexOf(cls) < 0) return out;
    for (var i = 0; i < s.board.length; i++) { var sq = sqOf(s, i); if (!squareWhy(rs, side, cls, sq, map)) out.push(sq); }
    return out;
  }
  /** can `side` deploy anything right now (a ready unit it can pay, with a legal square)? turn rules aside */
  function canDeployNow(rs, side) {
    if (!side || rs.over || rs.phase === 'count') return false;
    var el = elixir(rs, side), map = null, s = rs.s;
    for (var k = 0; k < CLS.length; k++) {
      var c = costOf(rs, side, CLS[k]);
      if (c == null || c > el) continue;
      map = map || attacked(rs, other(side));
      for (var i = 0; i < s.board.length; i++) if (!squareWhy(rs, side, CLS[k], sqOf(s, i), map)) return true;
    }
    return false;
  }
  function turnWhy(rs, side) {
    var T = rs.turn;
    if (T.side !== side || T.phase !== 'turn') return 'turn';
    return null;
  }
  function validate(rs, inp) {
    if (!inp || (inp.side !== 'p1' && inp.side !== 'p2')) return 'side';
    var k = inp.kind;
    if (k === 'deploy') {
      if (rs.over) return 'over';
      if (rs.phase === 'count') return 'count';
      if (CLS.indexOf(inp.cls) < 0) return 'cls';
      var tw = turnWhy(rs, inp.side); if (tw) return tw;
      if (rs.turn.deployed) return 'deployed';
      var u = readyUnits(rs, inp.side, inp.cls)[0];
      if (!u) return 'none';
      if (elixir(rs, inp.side) < X().COST[inp.cls] + u.up) return 'elixir';
      return squareWhy(rs, inp.side, inp.cls, inp.sq);
    }
    if (k === 'endTurn') {
      if (rs.over) return 'over';
      if (rs.phase === 'count') return 'count';
      return turnWhy(rs, inp.side);
    }
    if (k === 'order' || k === 'cancel' || k === 'hold') {
      if (rs.over) return 'over';
      var p = pieceOf(rs.s, inp.id);
      if (!p || p.side !== inp.side) return 'piece';
      if (p.cls === 'K' || p.tower) return 'static';
      return RT().validate(rs, inp);
    }
    if (k === 'pilot' || k === 'emote') return RT().validate(rs, inp);
    return 'kind';
  }
  function input(rs, inp, out, logIt) {
    if (!inp || rs.over) return false;
    if (inp.kind === 'deploy' || inp.kind === 'endTurn') {
      var why = validate(rs, inp);
      if (why) { ev(rs, out, { t: 'rtReject', side: inp.side, kind: inp.kind, why: why, card: null, id: null, cls: inp.cls || null, sq: inp.sq || null }); return false; }
      if (logIt && !inp.ai) rs.log.push(Object.assign({ tick: rs.tick }, inp));
      if (inp.kind === 'endTurn') { rs.stats[inp.side].endTurns++; passTurn(rs, 'endTurn', out); return true; }
      return doDeploy(rs, inp.side, inp.cls, inp.sq, out, false);
    }
    var w = validate(rs, inp);
    if (w) {
      if (inp.kind === 'order' || inp.kind === 'pilot' || inp.kind === 'card' || inp.kind === 'cancel' || inp.kind === 'hold') ev(rs, out, { t: 'rtReject', side: inp.side, kind: inp.kind, why: w, card: inp.card || null, id: inp.id || null });
      return false;
    }
    var ok = H().input(rs, inp, out, logIt);
    if (ok && inp.kind === 'pilot' && !inp.ai) rs.stats[inp.side].pilotFlips++;
    return ok;
  }
  /** a validated deploy: pay, take the cheapest ready unit, land with the V5b drop → sgDeploy, sgElixir, rtDrop, rtStatus. In a
   *  turn it is the turn's one deploy: the unit is born in this turn (it cannot move until the side's next turn) */
  function doDeploy(rs, side, cls, sq, out, free) {
    var K = X(), u = readyUnits(rs, side, cls)[0];
    if (!u) return false;
    var cost = free ? 0 : K.COST[cls] + u.up, tmp = [];
    if (!H().placeDrop(rs, side, cls, sq, tmp, null)) return false;
    var dr = tmp.filter(function (e) { return e.t === 'rtDrop'; })[0];
    rs.elix[side] -= cost * K.ELIXIR.regenMs;
    rs.deployed[dr.id] = u.uid;
    rs.alive[dr.id] = cls;
    var T = rs.turn, inTurn = !free && T.side === side && T.phase === 'turn';
    rs.born[dr.id] = inTurn ? T.n : rs.beat.n;
    var st = rs.stats[side];
    st.deploys++; st.spent += cost; st.plays[cls] = (st.plays[cls] || 0) + 1;
    ev(rs, out, { t: 'sgDeploy', side: side, cls: cls, sq: sq, id: dr.id, uid: u.uid, cost: cost, elixir: elixir(rs, side), n: inTurn ? T.n : null });
    if (cost) ev(rs, out, { t: 'sgElixir', side: side, delta: -cost, gained: -cost, nominal: -cost, capped: false, value: elixir(rs, side), reason: 'deploy' });
    tmp.forEach(function (e) { out.push(e); });
    if (inTurn) {
      T.deployed = { cls: cls, sq: sq, id: dr.id };
      T.lastAt = rs.t; T.idleN = 0;                                  // a deploy is activity: the idle hint restarts
      if (!T.manual) { T.deployAt = null; T.moveAt = Math.max(T.moveAt || 0, rs.t + think(rs, side).move); }
    }
    return true;
  }

  // ---------------------------------------------------------------- the tick
  function step(rs, inputs) {
    var out = [], T = R().TICK;
    if (rs.over) return { rs: rs, events: out };
    // 1. clock
    rs.tick++; rs.t += T;
    if (rs.phase === 'count') {
      if (rs.t >= 0) {
        rs.t = 0; rs.phase = 'normal'; ev(rs, out, { t: 'sgPhase', phase: 'normal' });
        prePlace(rs, out);
      } else {
        (inputs || []).forEach(function (inp) {
          if (!inp) return;
          if (inp.kind === 'pilot') input(rs, inp, out, true);
          else if (inp.kind === 'deploy' || inp.kind === 'endTurn') ev(rs, out, { t: 'rtReject', side: inp.side, kind: inp.kind, why: 'count', card: null, id: null, cls: inp.cls || null, sq: inp.sq || null });
        });
        return { rs: rs, events: out };
      }
    }
    if (rs.phase === 'normal' && rs.t >= rushAt(rs)) { rs.phase = 'rush'; ev(rs, out, { t: 'sgPhase', phase: 'rush' }); }
    // 2. human inputs: (tick, priority side, seq)
    var pri = H().priSide(rs);
    (inputs || []).slice().sort(function (a, b) {
      return ((a.tick || 0) - (b.tick || 0)) || ((a.side === pri ? 0 : 1) - (b.side === pri ? 0 : 1)) || ((a.seq || 0) - (b.seq || 0));
    }).forEach(function (inp) { input(rs, inp, out, true); });
    // 3. expiries, returns
    H().expire(rs, out);
    Object.keys(rs.born).forEach(function (id) { if (!rs.alive[id]) delete rs.born[id]; });
    returns(rs, out);
    // 4. elixir
    elixirTick(rs, out);
    // 5. the turns — the only place a Siege piece acts (and where the AI / Auto pilot deploys)
    turnStep(rs, out);
    // 6. post-scan
    postScan(rs, out);
    // 7. end checks
    endChecks(rs, out);
    if (!rs.over) rateCheck(rs, out);
    return { rs: rs, events: out };
  }
  function prePlace(rs, out) {
    var pp = rs.cfg.prePlace;
    if (!pp) return;
    SIDES.forEach(function (side) {
      (pp[side] || []).forEach(function (x) { if (!squareWhy(rs, side, x.cls, x.sq) && readyUnits(rs, side, x.cls).length) doDeploy(rs, side, x.cls, x.sq, out, true); });
    });
  }
  function returns(rs, out) {
    var on, t = rs.t, C = X().COST;
    SIDES.forEach(function (side) {
      on = null;
      rs.reserve[side].forEach(function (u) {
        if (u.backAt > 0 && u.backAt <= t) {
          on = on || onBoard(rs, side);
          if (on[u.uid]) return;
          u.backAt = 0;
          ev(rs, out, { t: 'sgReturn', side: side, uid: u.uid, cls: u.cls, cost: C[u.cls] + u.up });
        }
      });
    });
  }
  function elixirTick(rs, out) {
    var K = X(), T = R().TICK, cap = K.ELIXIR.max * K.ELIXIR.regenMs;
    rateCheck(rs, out);
    SIDES.forEach(function (side) {
      var add = Math.round(T * rateK(rs, side)), a = rs.elix[side] + add;
      if (a >= cap) { rs.wasted[side] += a - cap; a = cap; rs.fullMs[side] += T; }
      rs.elix[side] = a;
    });
  }
  function rateCheck(rs, out) {
    SIDES.forEach(function (side) {
      var r = rs.rate[side], f = fastOn(rs), c = !!rs.catchUp[side];
      if (r.fast !== f || r.catchUp !== c) {
        rs.rate[side] = { fast: f, catchUp: c };
        var rr = rate(rs, side);
        ev(rs, out, { t: 'sgRate', side: side, perMin: rr.perMin, fast: f, catchUp: c });
      }
    });
  }

  // ---------------------------------------------------------------- the turns
  function levelOf(rs, side) { return rs.ai[side] ? rs.ai[side].level : 'auto'; }
  /** the think times of an automatic side ({deploy, move} ms): the level's, × rushK in the rush / overtime, + a seeded jitter */
  function think(rs, side) {
    var K = X(), lvl = levelOf(rs, side), th = K.TURN.think[lvl] || K.TURN.think.veteran, L = K.AI[lvl] || {};
    var k = fastOn(rs) ? (L.rushK || 1) : 1, j = (hash32(rs.cfg.seed ^ 0xA1C4, rs.turn.n, side === 'p1' ? 1 : 2) % 5) * (K.TURN.jitterMs || 0);
    return { deploy: Math.round(th.deploy * k) + j, move: Math.round(th.move * k) };
  }
  /** pieces of `side` that may act in turn n: not static, not held by an error, not locked / landing / bound, not born in this turn */
  function eligible(rs, side, n) {
    var s = rs.s, t = rs.t, out = [];
    s.board.forEach(function (p) {
      if (!p || p.side !== side || p.npc || p.cls === 'K' || p.tower) return;
      var b = rs.bars[p.id];
      if (b && b.hold > t) return;
      if (RT().locked(rs, p.id) || RT().landing(rs, p.id) || RT().bound(rs, p.id)) return;
      if (rs.born[p.id] != null && rs.born[p.id] >= n) return;
      out.push(p.id);
    });
    return out;
  }
  /** is turn n inside the opening truce (no attacks)? */
  function truce(n) { return n <= (X().TURN.truce || 0); }
  /** the legal and available actions of piece `id` in turn n (the truce strips the attacks) */
  function candsOf(rs, id, n) {
    var l = H().candidates(rs, id);
    return truce(n) ? l.filter(function (a) { return a.type !== 'attack'; }) : l;
  }
  function anyMove(rs, side, n) {
    var el = eligible(rs, side, n);
    for (var k = 0; k < el.length; k++) if (candsOf(rs, el[k], n).length) return true;
    return false;
  }
  /** the ONE move of a turn for `side`: {kind, id, act, by, targetId, oseq?, keep?, chess?} | null. A player order first (oldest
   *  first); then, unless ordersOnly (Manual), the side's brain (chess logic) */
  function choose(rs, side, n, out, ordersOnly) {
    var elig = eligible(rs, side, n), X5 = R(), A = AIS();
    var withO = elig.filter(function (id) { return rs.orders[id]; }).sort(function (a, b) { return rs.orders[a].seq - rs.orders[b].seq; });
    for (var k = 0; k < withO.length; k++) {
      var id = withO[k], cands = candsOf(rs, id, n), oa = H().orderAction(rs, id, cands);
      if (!oa) continue;
      if (oa.fail) { H().endOrder(rs, oa.o, 'fail', out); continue; }
      if (oa.blocked) {
        if (oa.o.blockedAt == null) oa.o.blockedAt = rs.t;
        if (rs.t - oa.o.blockedAt >= X5.ORDERS.blockedMs) H().endOrder(rs, oa.o, 'fail', out);
        continue;
      }
      oa.o.blockedAt = null;
      return pickOf(rs, id, oa.act, 'order', { oseq: oa.o.seq, keep: !!oa.keep });
    }
    if (ordersOnly || !RT().pilot(rs, side) || !A) return null;
    var b = A.beat(rs, side, levelOf(rs, side), { eligible: elig, n: n, noAttack: truce(n) });
    return b ? pickOf(rs, b.id, b.act, b.by || 'brain', { chess: b.chess || null }) : null;
  }
  function pickOf(rs, id, act, by, o) {
    var s = rs.s, kind = act.type === 'attack' ? 'fight' : 'move';
    var q = act.type === 'attack' ? s.board[idx(s, act.to)] : null;
    return { kind: kind, id: id, act: { type: act.type, from: act.from, to: act.to }, by: by, targetId: q ? q.id : null, oseq: o.oseq == null ? null : o.oseq, keep: !!o.keep, chess: o.chess || null };
  }
  /** a new turn of `side` → turnStart (+ waitOrder for a Manual side); nothing to do at all → an instant pass */
  function startTurn(rs, side, out) {
    var B = rs.beat, K = X(), n = B.n + 1, manual = !RT().pilot(rs, side);
    B.n = n; B.side = side; B.phase = 'turn'; B.next = other(side); B.kind = null; B.actor = null; B.targetId = null; B.from = null; B.to = null;
    B.by = null; B.act = null; B.oseq = null; B.chess = null; B.startAt = rs.t;
    var T = rs.turn = turn0();
    T.n = n; T.side = side; T.phase = 'turn'; T.startAt = rs.t; T.lastAt = rs.t; T.manual = manual;
    rs.stats[side].turns++;
    var canDep = canDeployNow(rs, side), hasMove = anyMove(rs, side, n);
    if (manual) T.maxAt = rs.t + K.TURN.maxMs;
    else schedule(rs, side, canDep);
    ev(rs, out, { t: 'turnStart', side: side, n: n, canDeploy: canDep, canMove: hasMove, elixir: elixir(rs, side), manual: manual, maxAt: manual ? T.maxAt : null, truce: truce(n) });
    if (manual) ev(rs, out, { t: 'waitOrder', side: side, n: n, until: T.maxAt, ms: K.TURN.maxMs });
    if (!hasMove && !canDep) passTurn(rs, 'noMove', out);
  }
  function schedule(rs, side, canDep) {
    var T = rs.turn, th = think(rs, side), human = !rs.ai[side];
    if (canDep) { T.deployAt = rs.t + (human ? Math.max(th.deploy, X().TURN.humanDeployMs || 0) : th.deploy); T.moveAt = T.deployAt + th.move; }
    else { T.deployAt = null; T.moveAt = rs.t + th.move; }
  }
  /** the turn ends without a move → pass {side, n, why} + turnEnd; two passes in a row with nothing done → the queue idles */
  function passTurn(rs, why, out) {
    var B = rs.beat, T = rs.turn, side = T.side;
    if (T.phase !== 'turn') return;
    T.phase = 'done';
    var st = rs.stats[side]; st.passes++; if (why === 'timeout') st.timeouts++;
    ev(rs, out, { t: 'pass', side: side, n: T.n, why: why });
    ev(rs, out, { t: 'turnEnd', side: side, n: T.n, deployed: !!T.deployed, deploy: T.deployed ? Object.assign({}, T.deployed) : null, moved: false, why: why });
    B.side = null; B.next = other(side);
    if (T.deployed) { B.passRun = 0; B.phase = 'gap'; B.nextAt = rs.t + X().BEAT.gapMs; return; }
    B.passRun++;
    if (B.passRun >= 2) { B.phase = 'idle'; return; }
    B.phase = 'gap'; B.nextAt = rs.t;
  }
  /** one tick of an open turn: Manual waits (orders / endTurn / idle hints / the timeout), Auto deploys then moves on its timers.
   *  → true when the turn moved on (a beat started or the turn ended) */
  function turnTick(rs, out) {
    var T = rs.turn, side = T.side, K = X().TURN, manual = !RT().pilot(rs, side);
    if (manual !== T.manual) {                                        // the pilot flipped mid-turn
      T.manual = manual; T.lastAt = rs.t; T.idleN = 0;
      if (manual) { T.maxAt = rs.t + K.maxMs; T.deployAt = null; T.moveAt = null; ev(rs, out, { t: 'waitOrder', side: side, n: T.n, until: T.maxAt, ms: K.maxMs }); }
      else { T.maxAt = 0; schedule(rs, side, !T.deployed && canDeployNow(rs, side)); }
    }
    if (manual) {
      var c = choose(rs, side, T.n, out, true);
      if (c) { startBeat(rs, side, T.n, c, out); return true; }
      if (!anyMove(rs, side, T.n) && (T.deployed || !canDeployNow(rs, side))) { passTurn(rs, 'noMove', out); return true; }
      if (rs.t >= T.maxAt) { passTurn(rs, 'timeout', out); return true; }
      var idleAt = T.lastAt + K.idleHintMs + T.idleN * K.idleEveryMs;
      if (rs.t >= idleAt) { T.idleN++; ev(rs, out, { t: 'turnIdle', side: side, n: T.n, ms: rs.t - T.lastAt, k: T.idleN, left: Math.max(0, T.maxAt - rs.t) }); }
      return false;
    }
    if (T.deployAt != null && !T.deployed && rs.t >= T.deployAt) {
      T.deployAt = null;
      var A = AIS(), lvl = levelOf(rs, side), L = X().AI[lvl] || {};
      var skip = L.skipDeploy && hash32(rs.cfg.seed ^ 0x5D3F, T.n, side === 'p1' ? 1 : 2) / 4294967296 < L.skipDeploy;
      var pk = A && !skip ? A.deploy(rs, side, lvl, { avoid: orderLanes(rs, side) }) : null;
      if (pk && !deployWhy(rs, side, pk.cls, pk.sq)) doDeploy(rs, side, pk.cls, pk.sq, out, false);
    }
    if (T.deployAt == null && T.moveAt != null && rs.t >= T.moveAt) {
      var c2 = choose(rs, side, T.n, out, false);
      if (c2) { startBeat(rs, side, T.n, c2, out); return true; }
      passTurn(rs, 'noMove', out);
      return true;
    }
    return false;
  }
  /** the squares an Auto deploy must keep free: the line (and the target square) of each pending order of `side`, so the
   *  pilot never blocks the player's own order */
  function orderLanes(rs, side) {
    var s = rs.s, lane = {};
    Object.keys(rs.orders).forEach(function (id) {
      var o = rs.orders[id], i = findI(s, id);
      if (!o || o.side !== side || i < 0) return;
      var p = s.board[i], ti = o.targetId ? findI(s, o.targetId) : idx(s, o.to);
      if (ti < 0) return;
      var a = sqOf(s, i), b = sqOf(s, ti), N = s.size, dc = Math.abs(i % N - ti % N), dr = Math.abs(Math.floor(i / N) - Math.floor(ti / N));
      lane[b] = true;
      if (p.cls !== 'N' && (dc === 0 || dr === 0 || dc === dr)) beatPath(rs, a, b, p.cls).forEach(function (q) { lane[q] = true; });
    });
    return lane;
  }
  function startBeat(rs, side, n, c, out) {
    var B = rs.beat, KB = beatKnobs(), p = pieceOf(rs.s, c.id), T = rs.turn;
    var path = c.kind === 'move' ? beatPath(rs, c.act.from, c.act.to, p ? p.cls : null) : [];
    var dur = c.kind === 'move' ? moveDur(path.length) : KB.fightMs;
    B.n = n; B.side = side; B.phase = 'cue'; B.kind = c.kind; B.actor = c.id; B.targetId = c.targetId; B.from = c.act.from; B.to = c.act.to;
    B.by = c.by; B.act = c.act; B.oseq = c.oseq; B.keep = c.keep; B.chess = c.chess || null;
    B.startAt = rs.t; B.actAt = rs.t + KB.cueMs; B.endAt = B.actAt + dur; B.nextAt = B.endAt + KB.gapMs;
    B.next = other(side); B.passRun = 0;
    T.phase = 'move';
    if (c.kind === 'move') rs.resv[c.act.to] = Math.max(rs.resv[c.act.to] || 0, B.endAt);
    ev(rs, out, { t: 'beatStart', side: side, n: n, actor: c.id, kind: c.kind, by: c.by, from: c.act.from, to: c.act.to, path: path,
      targetId: c.targetId, cueMs: KB.cueMs, durMs: dur, actAt: B.actAt, endAt: B.endAt, chess: c.chess ? c.chess.tag : null });
  }
  function releaseCue(rs) {
    var B = rs.beat;
    if (B.kind === 'move' && B.to && rs.resv[B.to] === B.endAt) delete rs.resv[B.to];
  }
  function chessNote(rs, side, ch) {
    if (!ch) return;
    var c = rs.stats[side].chess;
    if (ch.hang) c.hang++;
    if (ch.saved) c.saved++;
    if (ch.badAvoided) c.badAvoided++;
    if (ch.see != null && ch.capture) { if (ch.see < 0) { if (ch.tag !== 'king') c.badMade++; } else if (ch.free) c.freeCaps++; else if (ch.see > 0) c.winCaps++; else c.evenCaps++; }
    if (ch.tag === 'king') c.kingDef++;
  }
  function act(rs, out) {
    var B = rs.beat, s = rs.s, side = B.side, ok = false;
    releaseCue(rs);
    var i = findI(s, B.actor), p = i >= 0 ? s.board[i] : null;
    if (p && sqOf(s, i) === B.from && !RT().locked(rs, p.id) && !RT().landing(rs, p.id) && !RT().bound(rs, p.id) && !rs.s.over) {
      var c = candsOf(rs, p.id, B.n).filter(function (a) { return a.type === B.act.type && a.to === B.act.to; })[0];
      if (c && (B.kind !== 'fight' || (s.board[idx(s, B.to)] && s.board[idx(s, B.to)].id === B.targetId))) {
        var o = B.by === 'order' && rs.orders[p.id] && rs.orders[p.id].seq === B.oseq ? rs.orders[p.id] : null;
        var pk = B.by === 'order' ? { act: c, manual: true, o: o, keep: !!B.keep } : { act: c, brain: true };
        ok = H().doAct(rs, side, p.id, pk, out);
      }
    }
    if (ok) {
      B.phase = 'act';
      rs.turn.moved = true; rs.stats[side].moved++;
      if (B.by !== 'order') chessNote(rs, side, B.chess);
      if (B.kind === 'move') rs.resv[B.to] = Math.max(rs.resv[B.to] || 0, B.endAt);
    } else {
      B.phase = 'gap'; B.nextAt = rs.t;
      ev(rs, out, { t: 'beatEnd', side: side, n: B.n, actor: B.actor, kind: B.kind, result: 'stale', nextAt: B.nextAt });
      endTurn(rs, 'stale', out);
    }
  }
  function endTurn(rs, why, out) {
    var T = rs.turn;
    if (T.phase === 'done' || T.phase === 'none') return;
    T.phase = 'done';
    ev(rs, out, { t: 'turnEnd', side: T.side, n: T.n, deployed: !!T.deployed, deploy: T.deployed ? Object.assign({}, T.deployed) : null, moved: !!T.moved, why: why });
  }
  function turnStep(rs, out) {
    var B = rs.beat;
    for (var g = 0; g < 8 && !rs.over && !rs.s.over; g++) {
      if (B.phase === 'gap') { if (rs.t < B.nextAt) return; startTurn(rs, B.next, out); continue; }
      if (B.phase === 'turn') { if (!turnTick(rs, out)) return; continue; }
      if (B.phase === 'cue') { if (rs.t < B.actAt) return; act(rs, out); if (B.phase === 'act') return; continue; }
      if (B.phase === 'act') {
        if (rs.t < B.endAt) return;
        B.phase = 'gap'; B.nextAt = B.endAt + beatKnobs().gapMs;
        ev(rs, out, { t: 'beatEnd', side: B.side, n: B.n, actor: B.actor, kind: B.kind, result: 'done', nextAt: B.nextAt });
        endTurn(rs, 'move', out);
        continue;
      }
      if (B.phase === 'idle') {
        // both sides passed with nothing to do: the next side that can act (a move, or a deploy it can pay) opens a turn
        var first = B.next, sides = [first, other(first)];
        for (var k = 0; k < 2; k++) {
          if (anyMove(rs, sides[k], B.n + 1) || canDeployNow(rs, sides[k])) { B.passRun = 0; startTurn(rs, sides[k], out); break; }
        }
        return;
      }
      return;
    }
  }

  // ---------------------------------------------------------------- post-scan: King blows, falls, first blood, score, overtime
  function postScan(rs, out) {
    var s = rs.s, add = [], K = X(), n0 = out.length;
    var gms = K.KING.graceMs;
    for (var k = 0; k < n0; k++) {
      var e = out[k];
      // the Siege King's shield after a landed blow (KING.graceMs, the V5 value in overtime): rt set it, the event carries the new end
      if (gms && rs.phase !== 'ot' && ((e.t === 'rtKingHit' && e.hp > 0) || (e.t === 'rtStatus' && e.st === 'grace' && e.on))) {
        var gs = e.t === 'rtKingHit' ? e.side : (pieceOf(s, e.id) || {}).side;
        if (gs && rs.grace[gs] > rs.t) { rs.grace[gs] = Math.max(rs.grace[gs], e.at + gms); if (e.t === 'rtKingHit') e.graceUntil = rs.grace[gs]; else e.until = rs.grace[gs]; }
      }
      if (e.t !== 'rtFight') continue;
      var atkSide = e.side, defSide = other(atkSide);
      if (e.defCls === 'K' && e.dmgDef > 0) { rs.stats[atkSide].kingBlows++; if (e.killedDef) rs.stats[atkSide].kingKill++; }
      if (!rs.firstBlood && (e.killedDef || e.killedAtt) && !(e.killedDef && e.defCls === 'K')) {
        rs.firstBlood = e.killedDef ? atkSide : defSide;
        add.push({ t: 'sgFirstBlood', side: rs.firstBlood, id: e.killedDef ? e.attId : e.defId, victimId: e.killedDef ? e.defId : e.attId });
      }
    }
    add.forEach(function (x) { ev(rs, out, x); });
    // the death diff
    var now = {};
    s.board.forEach(function (p) { if (p) now[p.id] = p.cls; });
    Object.keys(rs.alive).forEach(function (id) {
      if (now[id]) return;
      var cls = rs.alive[id], victimSide = id.slice(0, 2), killer = other(victimSide), uid = rs.deployed[id];
      if (uid) {
        var u = null;
        rs.reserve[victimSide].forEach(function (x) { if (x.uid === uid) u = x; });
        delete rs.deployed[id];
        if (u) {
          u.up = Math.min(u.up + K.RETURN.up, K.RETURN.maxUp);
          u.backAt = rs.t + K.RETURN.ms;
          ev(rs, out, { t: 'sgFall', side: victimSide, id: id, cls: u.cls, uid: uid, returnAt: u.backAt });
        }
      }
      if (cls !== 'K') {
        rs.eaten[killer].n++;
        rs.eaten[killer].value += K.MATERIAL[cls] || 0;
      }
    });
    rs.alive = now;
    // catch-up
    SIDES.forEach(function (side) { rs.catchUp[side] = rs.eaten[other(side)].value - rs.eaten[side].value >= K.CATCHUP.gap; });
    var key = scoreKey(rs);
    if (key !== rs.sgScore) { rs.sgScore = key; var sc = JSON.parse(key); ev(rs, out, { t: 'sgScore', p1: sc.p1, p2: sc.p2 }); }
    // overtime: the first side ahead on the tiebreak (King HP, then material) wins
    if (rs.phase === 'ot' && !rs.otWinner) { var w = leader(rs); if (w) rs.otWinner = w.side; }
  }
  /** who leads the time tiebreak: {side, by:'king'|'eaten'} | null (level) */
  function leader(rs) {
    var sc = score(rs);
    if (sc.p1.kingHp !== sc.p2.kingHp) return { side: sc.p1.kingHp > sc.p2.kingHp ? 'p1' : 'p2', by: 'king' };
    if (sc.p1.eatenValue !== sc.p2.eatenValue) return { side: sc.p1.eatenValue > sc.p2.eatenValue ? 'p1' : 'p2', by: 'eaten' };
    return null;
  }

  // ---------------------------------------------------------------- end of the match
  function endChecks(rs, out) {
    if (rs.over) return;
    var s = rs.s, C = X().CLOCK, cm = clockMs(rs);
    if (s.over) { finish(rs, out, s.over.winner || null, s.over.reason === 'surrender' ? 'surrender' : 'regicide'); return; }
    if (rs.phase === 'ot') {
      if (rs.otWinner) { finish(rs, out, rs.otWinner, 'ot'); return; }
      if (rs.t >= cm + C.otMs) finish(rs, out, null, 'draw');
      return;
    }
    if (rs.t >= cm) {
      var w = leader(rs);
      if (w) { finish(rs, out, w.side, w.by === 'king' ? 'timeKing' : 'timeEaten'); return; }
      rs.phase = 'ot'; rs.otWinner = null;
      SIDES.forEach(function (side) { rs.grace[side] = Math.min(rs.grace[side] || 0, rs.t); });   // sudden death: no King shield carries over
      ev(rs, out, { t: 'sgPhase', phase: 'ot' });
    }
  }
  function finish(rs, out, winner, reason) {
    var B = rs.beat, s = rs.s, cm = clockMs(rs), K = X();
    if (B.phase === 'cue') {
      releaseCue(rs);
      ev(rs, out, { t: 'beatEnd', side: B.side, n: B.n, actor: B.actor, kind: B.kind, result: 'cut', nextAt: 0 });
    }
    var holdMs = B.phase === 'act' ? Math.max(0, B.endAt - rs.t) : 0;
    if (rs.turn.phase === 'turn' || rs.turn.phase === 'move') endTurn(rs, 'over', out);
    B.phase = 'over';
    rs.phase = 'over';
    var sc = score(rs), draw = !winner;
    rs.over = { winner: winner || null, draw: draw, reason: reason, t: rs.t,
      kingHp: { p1: sc.p1.kingHp, p2: sc.p2.kingHp }, kingKill: reason === 'regicide',
      eaten: { p1: sc.p1.eaten, p2: sc.p2.eaten }, eatenValue: { p1: sc.p1.eatenValue, p2: sc.p2.eatenValue },
      firstBlood: rs.firstBlood, late: rs.t >= cm - 60000 || ['timeKing', 'timeEaten', 'ot', 'draw'].indexOf(reason) >= 0, holdMs: holdMs,
      turns: rs.turn.n };
    SIDES.forEach(function (side) {
      var st = rs.stats[side];
      st.wasted = r1(rs.wasted[side] / K.ELIXIR.regenMs);
      st.fullMs = rs.fullMs[side];
      st.decisions = st.deploys + st.orders + st.pilotFlips + st.endTurns;
    });
    if (!s.over) s.over = { winner: winner || null, draw: draw, reason: 'siege', siege: reason, score: E().rt.score(s) };
    if (reason !== 'surrender') SIDES.forEach(function (side) {
      if (rs.ai[side] && R().EMOTE) { rs.emo[side] = rs.t; ev(rs, out, { t: 'rtEmote', side: side, key: winner === side ? 'haha' : 'wp', ai: true }); }
    });
    var o = rs.over;
    ev(rs, out, { t: 'sgEnd', winner: o.winner, draw: o.draw, reason: o.reason, ms: o.t, kingHp: o.kingHp, kingKill: o.kingKill, eaten: o.eaten,
      eatenValue: o.eatenValue, firstBlood: o.firstBlood, late: o.late, holdMs: o.holdMs, turns: o.turns, stats: rs.stats });
  }
  /** a side gives up (☰ Quit and the ⚑ flag both use it; Quit = a loss) */
  function surrender(rs, side) {
    var out = [];
    if (rs.over) return out;
    try { var r = E().apply(rs.s, { type: 'surrender' }, { rt: true, side: side }); rs.s = r.state; } catch (e) { rs.errors++; }
    finish(rs, out, other(side), 'surrender');
    return out;
  }
  function result(rs) { return rs.over ? Object.assign({}, rs.over, { stats: { p1: rs.stats.p1, p2: rs.stats.p2 } }) : null; }

  // ---------------------------------------------------------------- headless run, replay, hash
  function run(cfg, policies, ms, o) {
    o = o || {};
    var rs = create(cfg), all = [], limit = ms == null ? (rs.clockMs + X().CLOCK.otMs + 1000) : ms, seq = 0;
    policies = policies || {};
    while (!rs.over && rs.t < limit) {
      var inputs = [];
      SIDES.forEach(function (side) {
        var f = policies[side];
        if (typeof f === 'string') f = AIS() && AIS().policies[f];
        if (typeof f === 'function') (f(rs, side) || []).forEach(function (x) { x.side = side; if (x.tick == null) x.tick = rs.tick + 1; if (x.seq == null) x.seq = ++seq; inputs.push(x); });
      });
      var r = step(rs, inputs);
      if (!o.noEvents) for (var k = 0; k < r.events.length; k++) all.push(r.events[k]);
      if (o.onStep) o.onStep(rs, r.events);
    }
    return { rs: rs, events: all };
  }
  function replay(cfg, log, ms) {
    var rs = create(cfg), byTick = {}, limit = ms == null ? (rs.clockMs + X().CLOCK.otMs + 1000) : ms;
    (log || []).forEach(function (x) { (byTick[x.tick] = byTick[x.tick] || []).push(x); });
    while (!rs.over && rs.t < limit) step(rs, (byTick[rs.tick + 1] || []).map(function (x) { return Object.assign({}, x); }));
    return rs;
  }
  function hash(rs) {
    var s = rs.s, board = [], b = rs.beat, T = rs.turn;
    s.board.forEach(function (p, i) { if (p) board.push([i, p.id, p.cls, p.side, p.hp]); });
    var str = RT().canon({ t: rs.t, ph: rs.phase, board: board, bars: rs.bars, lock: rs.lock, resv: rs.resv, st: rs.st, gr: rs.grace, or: rs.orders, ho: rs.hold,
      el: rs.elix, tk: rs.tokens, rsv: rs.reserve, dep: rs.deployed, ea: rs.eaten, ai: rs.ai, pi: rs.pilot, ply: s.ply,
      bt: [b.n, b.side, b.next, b.phase, b.kind, b.actor, b.actAt, b.endAt, b.nextAt, b.passRun], born: rs.born,
      tn: [T.n, T.side, T.phase, T.deployed ? T.deployed.id : null, T.moved, T.deployAt, T.moveAt, T.maxAt, T.lastAt, T.idleN],
      over: rs.over ? [rs.over.winner, rs.over.reason] : null });
    var h = 0x811C9DC5;
    for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  /** Siege readiness for the UI ring: 1 when the piece could act in its side's next turn (not landing / locked / bound / static) */
  function ready(rs, id) {
    var p = pieceOf(rs.s, id);
    if (!p || p.cls === 'K' || p.tower) return 0;
    if (RT().locked(rs, id) || RT().landing(rs, id) || RT().bound(rs, id)) return 0;
    var T = rs.turn;
    if (T.side === p.side && T.phase === 'turn' && rs.born[id] != null && rs.born[id] >= T.n) return 0;
    return 1;
  }

  var API = {
    create: create, step: step, run: run, replay: replay, hash: hash, validate: validate, surrender: surrender,
    elixir: elixir, elixirFrac: elixirFrac, rate: rate, reserveOf: reserveOf, costOf: costOf, legalDeploySquares: legalDeploySquares,
    deployWhy: deployWhy, attacked: attacked, towers: towers, king: king, score: score, clock: clock, isStatic: isStatic, result: result,
    beat: beat, turn: turn, beatKnobs: beatKnobs, beatPath: beatPath, canDeploy: canDeployNow, leader: leader,
    ready: ready, orderFor: function (rs, id) { return RT().orderFor(rs, id); },
    orderKind: function (rs, id, sq) { return RT().orderKind(rs, id, sq); }, pilot: function (rs, side) { return RT().pilot(rs, side); },
    landing: function (rs, id) { return RT().landing(rs, id); }, locked: function (rs, id) { return RT().locked(rs, id); },
    SIDES: SIDES, other: other, CLS: CLS,
    _: { eligible: eligible, choose: choose, squareWhy: squareWhy, readyUnits: readyUnits, onBoard: onBoard, anyMove: anyMove, think: think }
  };
  return { siege: API };
});
