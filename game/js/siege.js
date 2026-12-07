/* TIMURAJI · Battle Chess — siege.js (BC.siege): the V6 «Осада» / Siege mode on top of the ply engine and the V5 real-time helpers.
 * Pure: no DOM, no Math.random, no Date.now. One step() = one 100 ms tick of SIM time (the UI driver calls it from rAF, the tests
 * and tools/siege-sim.js call run() headless). Tempo comes from D.RT_V5 through the reused BC.rt helpers (the calm V5b pace);
 * the Siege rules and the beat queue come from D.SIEGE_V6.
 *
 * Rules: each side starts with its King (e1 / e8, never moves, never strikes) and two rook-towers (c / g, TOWER.hp, 1 HP per landed
 * blow, strike the 8 squares around them and ≤ 3 squares on their rook lines with +2; a tower never ranks up or promotes). Everything else is in a fully visible reserve (8 P, 2 N, 2 B, 1 Q) deployed with
 * elixir onto the side's own ranks 1–3 (empty, not attacked). A fallen piece returns to the reserve after RETURN.ms at +1 cost.
 * Win: the enemy King at 0 HP, or both enemy towers down; at the clock: towers, then King HP, then pieces eaten, then a 60 s
 * overtime (first landed blow on a tower / King), then a draw.
 *
 * ONE ACTION AT A TIME (the owner, 2026-12-06): a single global beat queue (beatStep) alternates sides; in a side's slot exactly one
 * piece moves, one piece attacks or one tower shoots (cue → action → gap), or the side waits for an order (Manual) or passes.
 * A ready tower with a target takes its side's slot first; a player order then runs on the side's next slot.
 * The clock, elixir, landings, returns and DEPLOYS (a free action of either side at any moment) run beside the queue.
 *
 * API: create step run replay hash validate surrender elixir elixirFrac rate reserveOf costOf legalDeploySquares deployWhy attacked
 *      towers king score clock isStatic result beat beatKnobs beatPath, re-exports ready orderFor orderKind pilot landing locked,
 *      SIDES other. Events: the reused V5 rt* events + sgPhase sgDeploy sgElixir sgRate sgShot sgTowerHit sgTowerDown sgFall sgReturn
 *      sgFirstBlood sgScore sgEnd + beatStart beatEnd pass waitOrder (contract §4). sgElixir carries gained (the real change of the
 *      bar in whole pips: 0 for a tower fall on a full bar), nominal (the intended change) and capped; sgTowerDown carries gained.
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
  var SIDES = ['p1', 'p2'], CLS = ['P', 'N', 'B', 'Q'];
  function other(x) { return x === 'p1' ? 'p2' : 'p1'; }
  function idx(s, sq) { return U().sqToIdx(sq, s.size); }
  function sqOf(s, i) { return U().idxToSq(i, s.size); }
  function findI(s, id) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return i; } return -1; }
  function pieceOf(s, id) { var i = findI(s, id); return i < 0 ? null : s.board[i]; }
  function ev(rs, out, e) { e.at = rs.t; out.push(e); return e; }
  function r1(x) { return Math.round(x * 10) / 10; }

  // ---------------------------------------------------------------- creation
  function stats0s() {
    var st = H().stats0();
    st.deploys = 0; st.spent = 0; st.wasted = 0; st.fullMs = 0; st.pilotFlips = 0; st.decisions = 0;
    st.towerKills = 0; st.towerHits = 0; st.kingBlows = 0;
    return st;
  }
  function clockMs(rs) { return rs.clockMs; }
  function rushAt(rs) { var C = X().CLOCK; return rs.clockMs - (C.ms - C.rushAt); }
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
      v: 6, mode: 'siege', cfg: cfg, s: s, t: -K.CLOCK.countMs, tick: 0, phase: 'count', seq: 0, fightSeq: 0, over: null, clockMs: cm,
      bars: {}, lock: {}, resv: {}, fights: [], st: {}, grace: { p1: 0, p2: 0 }, orders: {}, hold: {},
      buffs: { p1: H().buff0(), p2: H().buff0() }, tokens: { p1: 0, p2: 0 },
      ai: { p1: null, p2: null }, auto: { p1: { fullSince: null }, p2: { fullSince: null } },
      streak: { p1: [], p2: [] }, score: { p1: 0, p2: 0 }, last: { p1: null, p2: null },
      stats: { p1: stats0s(), p2: stats0s() }, log: [], errors: 0, lastError: null, pol: { p1: {}, p2: {} },
      lastClash: 0, emo: { p1: -1e9, p2: -1e9 }, pilot: { p1: true, p2: true }, hand: { p1: [], p2: [] },
      elix: { p1: el0, p2: el0 }, wasted: { p1: 0, p2: 0 }, fullMs: { p1: 0, p2: 0 },
      reserve: { p1: [], p2: [] }, deployed: {}, towerT: {},
      eaten: { p1: { n: 0, value: 0 }, p2: { n: 0, value: 0 } },
      catchUp: { p1: false, p2: false }, rate: { p1: { fast: false, catchUp: false }, p2: { fast: false, catchUp: false } },
      alive: {}, firstBlood: null, otWinner: null, sgScore: null,
      beat: { n: 0, side: null, next: K.BEAT.first || 'p1', phase: 'gap', kind: null, actor: null, targetId: null, from: null, to: null, by: null,
        act: null, oseq: null, startAt: 0, actAt: 0, endAt: 0, nextAt: K.BEAT.firstMs || 0, waitUntil: 0, passRun: 0 },
      born: {}
    };
    var res = Object.assign({}, K.RESERVE, cfg.reserve || {});
    SIDES.forEach(function (side) {
      var lvl = cfg.ai[side], u = 0;
      if (!lvl && cfg.pilot && cfg.pilot[side] === false) rs.pilot[side] = false;   // an AI side is always on
      if (lvl) rs.ai[side] = { level: lvl, nextThinkAt: 0, pending: null };
      CLS.forEach(function (cls) { for (var k = 0; k < (res[cls] || 0); k++) rs.reserve[side].push({ uid: side + '-u' + (++u), cls: cls, up: 0, backAt: 0 }); });
    });
    s.board.forEach(function (p) {
      if (!p) return;
      rs.alive[p.id] = p.cls;
      if (p.tower) rs.towerT[p.id] = { readyAt: K.TOWER.firstMs || 0 };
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
  function towersUp(s, side) { var n = 0; s.board.forEach(function (p) { if (p && p.tower && p.side === side) n++; }); return n; }
  function towers(rs, side) {
    var s = rs.s, K = X().TOWER, out = [];
    X().LINEUP.towers.forEach(function (f) {
      var sq = f + (side === 'p1' ? '1' : String(s.size)), id = side + '-' + sq, i = findI(s, id), p = i >= 0 ? s.board[i] : null, tt = rs.towerT[id];
      var readyAt = tt ? tt.readyAt : 0;
      out.push({ id: id, sq: sq, hp: p ? p.hp : 0, maxHp: p ? p.maxHp : K.hp, alive: !!p, readyAt: readyAt,
        ready: !p ? 0 : (readyAt <= rs.t ? 1 : Math.max(0, Math.min(1, 1 - (readyAt - rs.t) / K.everyMs))) });
    });
    return out;
  }
  function king(rs, side) {
    var s = rs.s, ki = E()._.kingIdx(s, side), p = ki >= 0 ? s.board[ki] : null;
    return { id: p ? p.id : side + '-' + X().LINEUP.K + (side === 'p1' ? '1' : String(s.size)), sq: p ? sqOf(s, ki) : null, hp: p ? p.hp : 0, maxHp: p ? p.maxHp : 2,
      grace: rs.grace[side] > rs.t, graceUntil: rs.grace[side] || 0, keep: towersUp(s, side) > 0 };
  }
  function score(rs) {
    var o = {};
    SIDES.forEach(function (side) { o[side] = { towers: towersUp(rs.s, side), kingHp: king(rs, side).hp, eaten: rs.eaten[side].n, eatenValue: rs.eaten[side].value }; });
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

  // ---------------------------------------------------------------- the beat queue knobs and reads
  function beatKnobs() {
    var B = X().BEAT, f = R().FIGHT.ms + B.settleMs;
    return { cueMs: B.cueMs, moveMs: B.moveMs, moveStepMs: B.moveStepMs, fightMs: f, shotMs: f, gapMs: B.gapMs, waitMs: B.waitMs, firstMs: B.firstMs || 0 };
  }
  function beat(rs) {
    var b = rs.beat, end = b.phase === 'cue' ? b.actAt : b.phase === 'act' ? b.endAt : b.phase === 'gap' ? b.nextAt : b.phase === 'wait' ? b.waitUntil : rs.t;
    return { n: b.n, side: b.side, next: b.next, phase: b.phase, kind: b.kind, actor: b.actor, targetId: b.targetId, from: b.from, to: b.to, by: b.by,
      startAt: b.startAt, actAt: b.actAt, endAt: b.endAt, nextAt: b.nextAt, waitUntil: b.waitUntil, left: Math.max(0, end - rs.t) };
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
  /** the square rules of a deploy (rank, occupied, reserved, attacked, engine) — no phase / elixir / unit checks */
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
  function validate(rs, inp) {
    if (!inp || (inp.side !== 'p1' && inp.side !== 'p2')) return 'side';
    var k = inp.kind;
    if (k === 'deploy') {
      if (rs.over) return 'over';
      if (rs.phase === 'count') return 'count';
      if (CLS.indexOf(inp.cls) < 0) return 'cls';
      var u = readyUnits(rs, inp.side, inp.cls)[0];
      if (!u) return 'none';
      if (elixir(rs, inp.side) < X().COST[inp.cls] + u.up) return 'elixir';
      return squareWhy(rs, inp.side, inp.cls, inp.sq);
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
    if (inp.kind === 'deploy') {
      var why = validate(rs, inp);
      if (why) { ev(rs, out, { t: 'rtReject', side: inp.side, kind: 'deploy', why: why, card: null, id: null, cls: inp.cls || null, sq: inp.sq || null }); return false; }
      if (logIt && !inp.ai) rs.log.push(Object.assign({ tick: rs.tick }, inp));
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
  /** a validated deploy: pay, take the cheapest ready unit, land with the V5b drop → sgDeploy, sgElixir, rtDrop, rtStatus */
  function doDeploy(rs, side, cls, sq, out, free) {
    var K = X(), u = readyUnits(rs, side, cls)[0];
    if (!u) return false;
    var cost = free ? 0 : K.COST[cls] + u.up, tmp = [];
    if (!H().placeDrop(rs, side, cls, sq, tmp, null)) return false;
    var dr = tmp.filter(function (e) { return e.t === 'rtDrop'; })[0];
    rs.elix[side] -= cost * K.ELIXIR.regenMs;
    rs.deployed[dr.id] = u.uid;
    rs.alive[dr.id] = cls;
    var st = rs.stats[side];
    st.deploys++; st.spent += cost; st.plays[cls] = (st.plays[cls] || 0) + 1;
    ev(rs, out, { t: 'sgDeploy', side: side, cls: cls, sq: sq, id: dr.id, uid: u.uid, cost: cost, elixir: elixir(rs, side) });
    if (cost) ev(rs, out, { t: 'sgElixir', side: side, delta: -cost, gained: -cost, nominal: -cost, capped: false, value: elixir(rs, side), reason: 'deploy' });
    tmp.forEach(function (e) { out.push(e); });
    return true;
  }

  // ---------------------------------------------------------------- the tick
  function step(rs, inputs) {
    var out = [], K = X(), T = R().TICK;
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
          else if (inp.kind === 'deploy') ev(rs, out, { t: 'rtReject', side: inp.side, kind: 'deploy', why: 'count', card: null, id: null, cls: inp.cls || null, sq: inp.sq || null });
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
    // 3. AI deploy brains
    SIDES.forEach(function (side) { if (rs.ai[side] && !rs.over) aiDeploy(rs, side, out); });
    // 4. expiries, landings, returns
    var landing = [];
    Object.keys(rs.st).forEach(function (id) { var st = rs.st[id]; if (st.land && st.land <= rs.t) landing.push(id); });
    H().expire(rs, out);
    landing.forEach(function (id) { if (pieceOf(rs.s, id)) rs.born[id] = rs.beat.n; });
    Object.keys(rs.born).forEach(function (id) { if (!rs.alive[id]) delete rs.born[id]; });
    returns(rs, out);
    // 5. elixir
    elixirTick(rs, out);
    // 6. the beat queue — the only place a Siege piece or tower acts
    beatStep(rs, out);
    // 8. post-scan
    postScan(rs, out);
    // 9. end checks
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
  function aiDeploy(rs, side, out) {
    var A = AIS(), st = rs.ai[side], L = X().AI[st.level] || X().AI.veteran, B = X().BEAT;
    if (!A || rs.phase === 'count') return;
    var inFight = rs.beat.phase === 'act' && (rs.beat.kind === 'fight' || rs.beat.kind === 'shot') && !B.aiDeployInFight;
    if (st.pending && L.capReactMs && elixir(rs, side) >= X().ELIXIR.max) st.pending.readyAt = Math.min(st.pending.readyAt, rs.t + L.capReactMs);   // a full bar hurries the hand
    if (st.pending && rs.t >= st.pending.readyAt && !inFight) {
      var pd = st.pending; st.pending = null;
      if (!deployWhy(rs, side, pd.cls, pd.sq)) doDeploy(rs, side, pd.cls, pd.sq, out, false);
    }
    if (!st.pending && rs.t >= st.nextThinkAt) {
      // the pace of the deploy brain: the double-elixir rush (and overtime) scales think / react by rushK; a bar about to cap
      // (≥ max − capAt) thinks again within capThinkMs and acts within capReactMs, so the AI spends instead of wasting
      var K = X().ELIXIR, el = elixir(rs, side), k = fastOn(rs) ? (L.rushK || 1) : 1, cap = el >= K.max - (L.capAt == null ? 1 : L.capAt);
      var think = Math.round(L.thinkMs * k), react = Math.round(L.reactMs * k);
      if (cap) { think = Math.min(think, L.capThinkMs || think); react = Math.min(react, L.capReactMs || react); }
      st.nextThinkAt = rs.t + think + Math.round((BC.rng.hash32((rs.cfg.seed ^ 0xA1C4) >>> 0, rs.tick >>> 0, side === 'p1' ? 1 : 2) % 5) * 200 * k);
      var pick = A.deploy(rs, side, st.level);
      if (pick) st.pending = { cls: pick.cls, sq: pick.sq, readyAt: rs.t + (pick.urgent ? Math.min(Math.round(L.reactMs / 2), react) : react) };
    }
  }

  // ---------------------------------------------------------------- the beat queue (§2.7)
  function levelOf(rs, side) { return rs.ai[side] ? rs.ai[side].level : 'auto'; }
  /** pieces of `side` that may act in slot n: bar full, not held / locked / landing / bound, landed before the slot, not static */
  function eligible(rs, side, n) {
    var s = rs.s, t = rs.t, out = [];
    s.board.forEach(function (p) {
      if (!p || p.side !== side || p.npc || p.cls === 'K' || p.tower) return;
      var b = rs.bars[p.id];
      if (!b || b.readyAt > t || b.hold > t) return;
      if (RT().locked(rs, p.id) || RT().landing(rs, p.id) || RT().bound(rs, p.id)) return;
      if (rs.born[p.id] != null && rs.born[p.id] >= n) return;
      out.push(p.id);
    });
    return out;
  }
  /** a ready tower's shot of `side` → [{id, act, targetId, adj, threat}]. A tower strikes the 8 squares around it (wall defence)
   *  and its rook lines ≤ TOWER.range with line of sight. Target: adjacent first, then the lines; inside each, an enemy that
   *  strikes an own tower / the King now first (the most dangerous), then the nearer, the higher value, the lower square */
  function towerShots(rs, side) {
    var s = rs.s, out = [], CM = D().COMBAT_M3, A = AIS(), mine = [];
    s.board.forEach(function (p, i) { if (p && p.side === side && (p.tower || p.cls === 'K')) mine.push(i); });
    var threat = function (q, j) {
      if (!A || !A.strikesFrom) return false;
      for (var k = 0; k < mine.length; k++) if (A.strikesFrom(s, q.tower ? 'T' : q.cls, q.side, j, mine[k])) return true;
      return false;
    };
    Object.keys(rs.towerT).forEach(function (id) {
      var i = findI(s, id); if (i < 0) return;
      var p = s.board[i]; if (p.side !== side || rs.towerT[id].readyAt > rs.t) return;
      var best = null, from = sqOf(s, i);
      E().rt.targets(s, i).forEach(function (m) {
        if (m.type !== 'attack') return;
        var a = { type: 'attack', from: from, to: m.to, id: id };
        if (H().actWhy(rs, side, a)) return;
        var j = idx(s, m.to), q = s.board[j], d = E()._.cheb(s, i, j), v = CM.VALUE[q.cls] || 0, adj = d === 1 ? 0 : 1, th = threat(q, j) ? 0 : 1;
        var c = { d: d, v: v, j: j, adj: adj, th: th, act: a, targetId: q.id };
        if (!best || adj < best.adj || (adj === best.adj && (th < best.th || (th === best.th && (d < best.d || (d === best.d && (v > best.v || (v === best.v && j < best.j)))))))) best = c;
      });
      if (best) out.push({ id: id, act: best.act, targetId: best.targetId, adj: !best.adj, threat: !best.th });
    });
    return out;
  }
  /** the ONE action of a slot for `side`: {kind, id, act, by, targetId, oseq?, pk?} | {wait:true} | null */
  function choose(rs, side, n, out, silent) {
    var elig = eligible(rs, side, n), X5 = R(), A = AIS();
    // 0. a ready tower with a target shoots first (wall defence); a player order then runs on the side's next beat
    var sh = A ? A.bestShot(rs, side) : null;
    if (sh) return pickOf(rs, sh.id, sh.act, 'tower', {});
    // 1. a player order (oldest first)
    var withO = elig.filter(function (id) { return rs.orders[id]; }).sort(function (a, b) { return rs.orders[a].seq - rs.orders[b].seq; });
    for (var k = 0; k < withO.length; k++) {
      var id = withO[k], cands = H().candidates(rs, id), oa = H().orderAction(rs, id, cands);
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
    if (RT().pilot(rs, side)) {
      // 2. Auto: the side's brain picks the single best of its pieces' picks
      var b = A ? A.beat(rs, side, levelOf(rs, side), { eligible: elig, n: n }) : null;
      if (b) return pickOf(rs, b.id, b.act, b.by || (b.kind === 'shot' ? 'tower' : 'brain'), {});
      return null;
    }
    // 3. Manual: wait for an order if some piece could act
    if (silent) return null;
    for (var j = 0; j < elig.length; j++) if (H().candidates(rs, elig[j]).length) return { wait: true };
    return null;
  }
  function pickOf(rs, id, act, by, o) {
    var s = rs.s, p = pieceOf(s, id), kind = p && p.tower ? 'shot' : (act.type === 'attack' ? 'fight' : 'move');
    var q = act.type === 'attack' ? s.board[idx(s, act.to)] : null;
    return { kind: kind, id: id, act: { type: act.type, from: act.from, to: act.to }, by: by, targetId: q ? q.id : null, oseq: o.oseq == null ? null : o.oseq, keep: !!o.keep };
  }
  function startBeat(rs, side, n, c, out) {
    var B = rs.beat, KB = beatKnobs(), p = pieceOf(rs.s, c.id);
    var path = c.kind === 'move' ? beatPath(rs, c.act.from, c.act.to, p ? p.cls : null) : [];
    var dur = c.kind === 'move' ? moveDur(path.length) : KB.fightMs;
    B.n = n; B.side = side; B.phase = 'cue'; B.kind = c.kind; B.actor = c.id; B.targetId = c.targetId; B.from = c.act.from; B.to = c.act.to;
    B.by = c.by; B.act = c.act; B.oseq = c.oseq; B.keep = c.keep;
    B.startAt = rs.t; B.actAt = rs.t + KB.cueMs; B.endAt = B.actAt + dur; B.nextAt = B.endAt + KB.gapMs; B.waitUntil = 0;
    B.next = other(side); B.passRun = 0;
    if (c.kind === 'move') rs.resv[c.act.to] = Math.max(rs.resv[c.act.to] || 0, B.endAt);
    ev(rs, out, { t: 'beatStart', side: side, n: n, actor: c.id, kind: c.kind, by: c.by, from: c.act.from, to: c.act.to, path: path,
      targetId: c.targetId, cueMs: KB.cueMs, durMs: dur, actAt: B.actAt, endAt: B.endAt });
  }
  function doPass(rs, side, n, why, out) {
    var B = rs.beat;
    B.n = n; B.side = side; B.kind = null; B.actor = null; B.targetId = null; B.from = null; B.to = null; B.by = null; B.act = null; B.oseq = null;
    B.next = other(side); B.passRun++; B.waitUntil = 0;
    ev(rs, out, { t: 'pass', side: side, n: n, why: why });
    if (B.passRun >= 2) { B.phase = 'idle'; B.side = null; return false; }
    return true;
  }
  /** opens the slot of `side` (a new n): a pick → beatStart; Manual with something to do → waitOrder; nothing → pass + the other side */
  function open(rs, side, out) {
    for (var g = 0; g < 3; g++) {
      var n = rs.beat.n + 1, c = choose(rs, side, n, out, false);
      if (c && c.act) { startBeat(rs, side, n, c, out); return; }
      if (c && c.wait) {
        var B = rs.beat, KB = beatKnobs();
        B.n = n; B.side = side; B.phase = 'wait'; B.kind = null; B.actor = null; B.targetId = null; B.from = null; B.to = null; B.by = null; B.act = null;
        B.startAt = rs.t; B.waitUntil = rs.t + KB.waitMs; B.next = other(side); B.passRun = 0;
        ev(rs, out, { t: 'waitOrder', side: side, n: n, until: B.waitUntil, ms: KB.waitMs });
        return;
      }
      if (!doPass(rs, side, n, 'nothing', out)) return;
      side = other(side);
    }
  }
  function releaseCue(rs) {
    var B = rs.beat;
    if (B.kind === 'move' && B.to && rs.resv[B.to] === B.endAt) delete rs.resv[B.to];
  }
  function act(rs, out) {
    var B = rs.beat, s = rs.s, side = B.side, ok = false;
    releaseCue(rs);
    var i = findI(s, B.actor), p = i >= 0 ? s.board[i] : null;
    if (p && sqOf(s, i) === B.from && !RT().locked(rs, p.id) && !RT().landing(rs, p.id) && !RT().bound(rs, p.id) && !rs.s.over) {
      if (B.kind === 'shot') {
        var q = s.board[idx(s, B.to)];
        var legal = q && q.id === B.targetId && !H().actWhy(rs, side, B.act) && E().rt.targets(s, i).some(function (m) { return m.type === 'attack' && m.to === B.to; });
        if (legal && H().applyE(rs, { type: 'attack', from: B.from, to: B.to }, side, out)) {
          ok = true;
          if (rs.towerT[B.actor]) rs.towerT[B.actor].readyAt = rs.t + X().TOWER.everyMs;
        }
      } else {
        var c = H().candidates(rs, p.id).filter(function (a) { return a.type === B.act.type && a.to === B.act.to; })[0];
        if (c && (B.kind !== 'fight' || (s.board[idx(s, B.to)] && s.board[idx(s, B.to)].id === B.targetId))) {
          var o = B.by === 'order' && rs.orders[p.id] && rs.orders[p.id].seq === B.oseq ? rs.orders[p.id] : null;
          var pk = B.by === 'order' ? { act: c, manual: true, o: o, keep: !!B.keep } : { act: c, brain: true };
          ok = H().doAct(rs, side, p.id, pk, out);
        }
      }
    }
    if (ok) {
      B.phase = 'act';
      if (B.kind === 'move') rs.resv[B.to] = Math.max(rs.resv[B.to] || 0, B.endAt);
    } else {
      B.phase = 'gap'; B.nextAt = rs.t;
      ev(rs, out, { t: 'beatEnd', side: side, n: B.n, actor: B.actor, kind: B.kind, result: 'stale', nextAt: B.nextAt });
    }
  }
  function beatStep(rs, out) {
    var B = rs.beat;
    for (var g = 0; g < 6 && !rs.over && !rs.s.over; g++) {
      if (B.phase === 'gap') { if (rs.t < B.nextAt) return; open(rs, B.next, out); if (B.phase !== 'gap') return; continue; }
      if (B.phase === 'cue') { if (rs.t < B.actAt) return; act(rs, out); if (B.phase === 'act') return; continue; }
      if (B.phase === 'act') {
        if (rs.t < B.endAt) return;
        B.phase = 'gap'; B.nextAt = B.endAt + beatKnobs().gapMs;
        ev(rs, out, { t: 'beatEnd', side: B.side, n: B.n, actor: B.actor, kind: B.kind, result: 'done', nextAt: B.nextAt });
        continue;
      }
      if (B.phase === 'wait') {
        var side = B.side;
        if (RT().pilot(rs, side)) { B.n--; open(rs, side, out); return; }       // switched to Auto: the same slot, picked again
        var c = choose(rs, side, B.n, out, true);
        if (c && c.act) { startBeat(rs, side, B.n, c, out); return; }
        if (rs.t < B.waitUntil) return;
        if (doPass(rs, side, B.n, 'noOrder', out)) open(rs, other(side), out);
        return;
      }
      if (B.phase === 'idle') {
        var first = B.next, sides = [first, other(first)];
        for (var k = 0; k < 2; k++) {
          var c2 = choose(rs, sides[k], B.n + 1, out, true);
          if (c2 && c2.act) { startBeat(rs, sides[k], B.n + 1, c2, out); return; }
        }
        return;
      }
      return;
    }
  }

  // ---------------------------------------------------------------- post-scan: towers, kings, falls, first blood, score
  function postScan(rs, out) {
    var s = rs.s, add = [], K = X(), n0 = out.length;
    for (var k = 0; k < n0; k++) {
      var e = out[k];
      if (e.t !== 'rtFight') continue;
      var atkSide = e.side, defSide = other(atkSide);
      if (rs.towerT[e.attId]) add.push({ t: 'sgShot', side: atkSide, towerId: e.attId, from: e.from, to: e.to, targetId: e.defId, fightId: e.fightId });
      if (rs.towerT[e.defId] && e.dmgDef > 0) {
        rs.stats[atkSide].towerHits++;
        if (e.killedDef) {
          rs.stats[atkSide].towerKills++;
          var cap = K.ELIXIR.max * K.ELIXIR.regenMs, before = elixir(rs, defSide);
          rs.elix[defSide] = Math.min(cap, rs.elix[defSide] + K.TOWER.fallElixir * K.ELIXIR.regenMs);
          var gained = elixir(rs, defSide) - before;            // the whole pips really added: 0 when the bar was already full
          add.push({ t: 'sgTowerDown', side: defSide, id: e.defId, sq: e.to, by: atkSide, attId: e.attId, fightId: e.fightId, elixir: K.TOWER.fallElixir, gained: gained, left: towersUp(s, defSide) });
          add.push({ t: 'sgElixir', side: defSide, delta: gained, gained: gained, nominal: K.TOWER.fallElixir, capped: gained < K.TOWER.fallElixir, value: elixir(rs, defSide), reason: 'towerFall' });
          delete rs.towerT[e.defId];
        } else {
          var tp = pieceOf(s, e.defId);
          add.push({ t: 'sgTowerHit', side: defSide, id: e.defId, sq: e.to, hp: tp ? tp.hp : 0, maxHp: tp ? tp.maxHp : K.TOWER.hp, by: atkSide, attId: e.attId, fightId: e.fightId });
        }
        if (rs.phase === 'ot' && !rs.otWinner) rs.otWinner = atkSide;
      }
      if (e.defCls === 'K' && e.dmgDef > 0) {
        rs.stats[atkSide].kingBlows++;
        if (rs.phase === 'ot' && !rs.otWinner) rs.otWinner = atkSide;
      }
      if (!rs.firstBlood && (e.killedDef || e.killedAtt)) {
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
      if (rs.towerT[id]) delete rs.towerT[id];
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
      if (cls !== 'K' && !isTowerId(rs, id)) {
        rs.eaten[killer].n++;
        rs.eaten[killer].value += K.MATERIAL[cls] || 0;
      }
    });
    rs.alive = now;
    // catch-up
    SIDES.forEach(function (side) { rs.catchUp[side] = rs.eaten[other(side)].value - rs.eaten[side].value >= K.CATCHUP.gap; });
    var key = scoreKey(rs);
    if (key !== rs.sgScore) { rs.sgScore = key; var sc = JSON.parse(key); ev(rs, out, { t: 'sgScore', p1: sc.p1, p2: sc.p2 }); }
  }
  function isTowerId(rs, id) {
    var side = id.slice(0, 2), N = rs.s.size;
    return X().LINEUP.towers.some(function (f) { return id === side + '-' + f + (side === 'p1' ? '1' : String(N)); });
  }

  // ---------------------------------------------------------------- end of the match
  function endChecks(rs, out) {
    if (rs.over) return;
    var s = rs.s, C = X().CLOCK, cm = clockMs(rs);
    if (s.over) { finish(rs, out, s.over.winner || null, s.over.reason === 'surrender' ? 'surrender' : 'regicide'); return; }
    var t1 = towersUp(s, 'p1'), t2 = towersUp(s, 'p2');
    if (t1 === 0 || t2 === 0) { finish(rs, out, t1 === 0 ? 'p2' : 'p1', 'towers'); return; }
    if (rs.phase === 'ot') {
      if (rs.otWinner) { finish(rs, out, rs.otWinner, 'ot'); return; }
      if (rs.t >= cm + C.otMs) finish(rs, out, null, 'draw');
      return;
    }
    if (rs.t >= cm) {
      var sc = score(rs);
      if (sc.p1.towers !== sc.p2.towers) { finish(rs, out, sc.p1.towers > sc.p2.towers ? 'p1' : 'p2', 'timeTowers'); return; }
      if (sc.p1.kingHp !== sc.p2.kingHp) { finish(rs, out, sc.p1.kingHp > sc.p2.kingHp ? 'p1' : 'p2', 'timeKing'); return; }
      if (sc.p1.eaten !== sc.p2.eaten) { finish(rs, out, sc.p1.eaten > sc.p2.eaten ? 'p1' : 'p2', 'timeEaten'); return; }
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
    B.phase = 'over';
    rs.phase = 'over';
    var sc = score(rs), draw = !winner;
    rs.over = { winner: winner || null, draw: draw, reason: reason, t: rs.t,
      towers: { p1: sc.p1.towers, p2: sc.p2.towers }, kingHp: { p1: sc.p1.kingHp, p2: sc.p2.kingHp },
      eaten: { p1: sc.p1.eaten, p2: sc.p2.eaten }, eatenValue: { p1: sc.p1.eatenValue, p2: sc.p2.eatenValue },
      firstBlood: rs.firstBlood, late: rs.t >= cm - 60000 || ['timeTowers', 'timeKing', 'timeEaten', 'ot', 'draw'].indexOf(reason) >= 0, holdMs: holdMs };
    SIDES.forEach(function (side) {
      var st = rs.stats[side];
      st.wasted = r1(rs.wasted[side] / K.ELIXIR.regenMs);
      st.fullMs = rs.fullMs[side];
      st.decisions = st.deploys + st.orders + st.pilotFlips;
    });
    if (!s.over) s.over = { winner: winner || null, draw: draw, reason: 'siege', siege: reason, score: E().rt.score(s) };
    if (reason !== 'surrender') SIDES.forEach(function (side) {
      if (rs.ai[side] && R().EMOTE) { rs.emo[side] = rs.t; ev(rs, out, { t: 'rtEmote', side: side, key: winner === side ? 'haha' : 'wp', ai: true }); }
    });
    var o = rs.over;
    ev(rs, out, { t: 'sgEnd', winner: o.winner, draw: o.draw, reason: o.reason, ms: o.t, towers: o.towers, kingHp: o.kingHp, eaten: o.eaten,
      eatenValue: o.eatenValue, firstBlood: o.firstBlood, late: o.late, holdMs: o.holdMs, stats: rs.stats });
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
    var s = rs.s, board = [], b = rs.beat;
    s.board.forEach(function (p, i) { if (p) board.push([i, p.id, p.cls, p.side, p.hp]); });
    var str = RT().canon({ t: rs.t, ph: rs.phase, board: board, bars: rs.bars, lock: rs.lock, resv: rs.resv, st: rs.st, gr: rs.grace, or: rs.orders, ho: rs.hold,
      el: rs.elix, tk: rs.tokens, rsv: rs.reserve, dep: rs.deployed, tw: rs.towerT, ea: rs.eaten, ai: rs.ai, pi: rs.pilot, ply: s.ply,
      bt: [b.n, b.side, b.next, b.phase, b.kind, b.actor, b.actAt, b.endAt, b.nextAt, b.waitUntil, b.passRun], born: rs.born,
      over: rs.over ? [rs.over.winner, rs.over.reason] : null });
    var h = 0x811C9DC5;
    for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  var API = {
    create: create, step: step, run: run, replay: replay, hash: hash, validate: validate, surrender: surrender,
    elixir: elixir, elixirFrac: elixirFrac, rate: rate, reserveOf: reserveOf, costOf: costOf, legalDeploySquares: legalDeploySquares,
    deployWhy: deployWhy, attacked: attacked, towers: towers, king: king, score: score, clock: clock, isStatic: isStatic, result: result,
    beat: beat, beatKnobs: beatKnobs, beatPath: beatPath,
    ready: function (rs, id) { return RT().ready(rs, id); }, orderFor: function (rs, id) { return RT().orderFor(rs, id); },
    orderKind: function (rs, id, sq) { return RT().orderKind(rs, id, sq); }, pilot: function (rs, side) { return RT().pilot(rs, side); },
    landing: function (rs, id) { return RT().landing(rs, id); }, locked: function (rs, id) { return RT().locked(rs, id); },
    SIDES: SIDES, other: other,
    _: { eligible: eligible, towerShots: towerShots, choose: choose, squareWhy: squareWhy, readyUnits: readyUnits, onBoard: onBoard, towersUp: towersUp }
  };
  return { siege: API };
});
