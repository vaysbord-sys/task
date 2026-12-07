/* TIMURAJI · Battle Chess — ai-siege.js (BC.ai.siege): the brains of the V6 «Осада» / Siege mode (js/siege.js).
 *   attackMap(rs, side) → Uint8Array(64)   squares `side` could strike now (pawns diagonally forward, knights, bishops ≤ RT_V5
 *                              BISHOP.range, queens full slide, towers the 8 squares around + rook lines ≤ 3; sliders stop at the first piece and count its
 *                              square; landing pieces count; Kings never count) — the deploy rule and every brain use it
 *   piece(rs, id, level, cands, o) → {act, score} | null   one piece's best action (exact engine odds), roles: pawns hold / advance
 *                              the line, knights seek a flank and the towers, bishops keep distance and volley, the queen hunts the
 *                              weakest tower, then the King
 *   beat(rs, side, level, {eligible, n}) → {kind, id, act, score, by} | null   the ONE action of a beat slot (§2.7)
 *   bestShot(rs, side) → {id, act, score} | null   the best ready tower shot (Manual sides still shoot)
 *   deploy(rs, side, level) → {cls, sq, score, urgent?} | null   what / where to deploy (defend, push, line, pacing)
 *   urgency(rs, side), policies {handsOff, spam, good, realistic}   sim players for tools/siege-sim.js and the tests
 * Public information only: the board, both reserves (visible), the side's own elixir, the clock, the score. Noise comes from
 * RNG.hash32 keyed by the seed: no hidden stream, so replays agree. */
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
  var SG_ = null, RT_ = null;
  function SG() {
    if (BC.siege) return BC.siege;
    if (SG_) return SG_;
    if (typeof require === 'function') { try { SG_ = require('./siege.js').siege; } catch (e) { SG_ = null; } }
    return SG_;
  }
  function RT() {
    if (BC.rt) return BC.rt;
    if (RT_) return RT_;
    if (typeof require === 'function') { try { RT_ = require('./rt.js').rt; } catch (e) { RT_ = null; } }
    return RT_;
  }
  function other(x) { return x === 'p1' ? 'p2' : 'p1'; }
  var KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  var DG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], OR = [[1, 0], [-1, 0], [0, 1], [0, -1]], K8 = DG.concat(OR);
  var CLS = ['P', 'N', 'B', 'Q'];
  function sqI(s, sq) { return BC.util.sqToIdx(sq, s.size); }
  function sqN(s, i) { return BC.util.idxToSq(i, s.size); }
  function findI(s, id) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return i; } return -1; }
  function cheb(N, a, b) { return Math.max(Math.abs(a % N - b % N), Math.abs(Math.floor(a / N) - Math.floor(b / N))); }
  function val(p) { return p.tower ? 5 : (D().COMBAT_M3.VALUE[p.cls] || 0) + 0.5 * ((p.m3 && p.m3.rank) || 0); }
  function br() { return (R().BISHOP && R().BISHOP.range) || 3; }
  function trange() { return X().TOWER.range || 3; }
  function tring() { return X().TOWER.ring || 1; }
  function rnd(rs, side, k) { return BC.rng.hash32((rs.cfg.seed ^ 0x5347) >>> 0, (rs.tick * 64 + k) >>> 0, side === 'p1' ? 1 : 2) / 4294967296; }
  function myElixir(rs, side) { var K = X().ELIXIR; return Math.min(K.max, Math.floor(rs.elix[side] / K.regenMs)); }
  function ownRow(N, side, i) { var r = Math.floor(i / N); return side === 'p1' ? r : N - 1 - r; }

  // ---------------------------------------------------------------- the Siege attack map (cached per engine state)
  var MAPS = typeof WeakMap === 'function' ? new WeakMap() : null;
  /** marks every square the piece on i could strike (see the header) through fn(t) */
  function reach(s, i, fn) {
    var p = s.board[i], N = s.size, c = i % N, r = (i - c) / N;
    if (!p || p.npc || p.cls === 'K' || (p.m3 && p.m3.st.bound)) return;
    var add = function (cc, rr) { if (cc >= 0 && rr >= 0 && cc < N && rr < N) fn(rr * N + cc); };
    if (p.cls === 'P') { var dir = p.side === 'p1' ? 1 : -1; add(c - 1, r + dir); add(c + 1, r + dir); return; }
    if (p.cls === 'N') { KN.forEach(function (d) { add(c + d[0], r + d[1]); }); return; }
    if (p.tower) { var RG = tring(); for (var dr = -RG; dr <= RG; dr++) for (var dc = -RG; dc <= RG; dc++) if (dc && dr) add(c + dc, r + dr); }   // a tower's wall defence: every off-line square within TOWER.ring
    var dirs = p.cls === 'B' ? DG : (p.cls === 'R' ? OR : K8), lim = p.tower ? trange() : (p.cls === 'B' ? br() : N);
    for (var d = 0; d < dirs.length; d++) for (var k = 1; k <= lim; k++) {
      var cc = c + dirs[d][0] * k, rr = r + dirs[d][1] * k;
      if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
      fn(rr * N + cc);
      if (s.board[rr * N + cc]) break;
    }
  }
  /** {p1:[n], p2:[n], tw:{p1:[0/1], p2:[0/1]}}: how many pieces of each side could strike each square, and the tower lanes */
  function counts(s) {
    var m = MAPS && MAPS.get(s);
    if (m) return m;
    var n = s.board.length, out = { p1: new Int8Array(n), p2: new Int8Array(n), tw: { p1: new Uint8Array(n), p2: new Uint8Array(n) } };
    for (var i = 0; i < n; i++) {
      var p = s.board[i]; if (!p) continue;
      var A = out[p.side], T = p.tower ? out.tw[p.side] : null;
      reach(s, i, function (t) { A[t]++; if (T) T[t] = 1; });
    }
    if (MAPS) MAPS.set(s, out);
    return out;
  }
  function attackMap(rs, side) {
    var s = rs.s, c = counts(s)[side], out = new Uint8Array(s.board.length);
    for (var i = 0; i < out.length; i++) out[i] = c[i] > 0 ? 1 : 0;
    return out;
  }
  /** could a piece of `cls` of `side` standing on `from` strike square `to` (geometry + line of sight on the current board)? */
  function strikesFrom(s, cls, side, from, to, ignore) {
    var N = s.size, dc = to % N - from % N, dr = Math.floor(to / N) - Math.floor(from / N), ad = Math.max(Math.abs(dc), Math.abs(dr));
    if (ad === 0) return false;
    if (cls === 'P') return Math.abs(dc) === 1 && dr === (side === 'p1' ? 1 : -1);
    if (cls === 'N') return (Math.abs(dc) === 1 && Math.abs(dr) === 2) || (Math.abs(dc) === 2 && Math.abs(dr) === 1);
    if (cls === 'K') return false;
    var diag = Math.abs(dc) === Math.abs(dr), orth = dc === 0 || dr === 0;
    if (cls === 'B' && (!diag || ad > br())) return false;
    if (cls === 'R' && !orth) return false;
    if (cls === 'T' && !orth && ad <= tring()) return true;              // a tower strikes every off-line square within TOWER.ring (no line of sight)
    if (cls === 'T' && (!orth || ad > trange())) return false;
    if (cls === 'Q' && !diag && !orth) return false;
    var sc = Math.sign(dc), sr = Math.sign(dr);
    for (var k = 1; k < ad; k++) { var j = from + (sr * k) * N + sc * k; if (s.board[j] && j !== ignore) return false; }
    return true;
  }
  function covers(s, a, b) { var p = s.board[a]; return !!p && strikesFrom(s, p.tower ? 'T' : p.cls, p.side, a, b); }
  /** 0..1 danger of square i for `side`; a square only an enemy tower reaches is scaled by towerFear (BRAIN or the level's) */
  function risk(M, side, opp, i, selfCover, tf) {
    var a = M[opp][i]; if (!a) return 0;
    var d = M[side][i] - (selfCover ? 1 : 0), r = d <= 0 ? 1 : (a > d ? 0.5 : 0.15);
    return tf != null && a === 1 && M.tw[opp][i] ? r * tf : r;
  }

  // ---------------------------------------------------------------- objectives and distances
  /** the enemy targets of `side`: towers (weakest first) and the King → [{i, id, hp, tower, king}] */
  function targetsOf(s, side) {
    var opp = other(side), out = [];
    s.board.forEach(function (p, i) { if (p && p.side === opp && (p.tower || p.cls === 'K')) out.push({ i: i, id: p.id, hp: p.hp, tower: !!p.tower, king: p.cls === 'K' }); });
    return out;
  }
  /** the enemy tower `side` should press: lowest HP first, then the less defended one (enemy pieces within 3 squares count
   *  0.6 each, own pieces near it −0.4 each: commit where the army already stands), then the one nearer `near`, then the
   *  lower square — public board information only */
  function weakTower(s, side, near) {
    var best = null, N = s.size, opp = other(side);
    targetsOf(s, side).forEach(function (t) {
      if (!t.tower) return;
      var pr = t.hp * 1.5;
      s.board.forEach(function (q, j) {
        if (!q || q.tower || q.cls === 'K') return;
        if (cheb(N, j, t.i) <= 3) pr += q.side === opp ? 0.6 : -0.4;
      });
      var d = near != null ? cheb(N, near, t.i) : 0;
      if (!best || pr < best.pr - 1e-9 || (Math.abs(pr - best.pr) < 1e-9 && (d < best.d || (d === best.d && t.i < best.i)))) best = { i: t.i, id: t.id, hp: t.hp, d: d, pr: pr };
    });
    return best;
  }
  var KD = null;
  function knightDist(N, a, b) {
    if (!KD || KD.N !== N) {
      var n = N * N; KD = { N: N, t: new Int8Array(n * n).fill(9) };
      for (var s0 = 0; s0 < n; s0++) {
        var fr = [s0]; KD.t[s0 * n + s0] = 0;
        for (var dep = 1; dep <= 6 && fr.length; dep++) {
          var nx = [];
          fr.forEach(function (x) {
            var c = x % N, r = (x - c) / N;
            KN.forEach(function (d) { var cc = c + d[0], rr = r + d[1]; if (cc < 0 || rr < 0 || cc >= N || rr >= N) return; var t = rr * N + cc; if (KD.t[s0 * n + t] > dep) { KD.t[s0 * n + t] = dep; nx.push(t); } });
          });
          fr = nx;
        }
      }
    }
    return KD.t[a * N * N + b];
  }
  /** steps (roughly) a piece of `cls` on square d needs before it can strike the goal square g */
  function goalDist(s, cls, side, d, g) {
    var N = s.size, gc = g % N, gr = (g - gc) / N, c = d % N, r = (d - c) / N;
    if (cls === 'P') {
      var dir = side === 'p1' ? 1 : -1, rows = (gr - dir - r) * dir;
      if (rows < 0) return 9;
      return rows + 3 * Math.max(0, Math.abs(c - gc) - 1) + (c === gc ? 1 : 0);
    }
    var best = 9;
    if (cls === 'N') {
      KN.forEach(function (k) { var cc = gc + k[0], rr = gr + k[1]; if (cc < 0 || rr < 0 || cc >= N || rr >= N) return; var x = knightDist(N, d, rr * N + cc); if (x < best) best = x; });
      return best;
    }
    var dirs = cls === 'B' ? DG : K8, lim = cls === 'B' ? br() : N;
    for (var q = 0; q < dirs.length; q++) for (var k = 1; k <= lim; k++) {
      var cc2 = gc + dirs[q][0] * k, rr2 = gr + dirs[q][1] * k;
      if (cc2 < 0 || rr2 < 0 || cc2 >= N || rr2 >= N) break;
      var x2 = cheb(N, d, rr2 * N + cc2); if (x2 < best) best = x2;
    }
    return best === 9 ? cheb(N, d, g) + 2 : best;
  }
  function volleyFrom(s, side, i) {
    var N = s.size, c = i % N, r = (i - c) / N;
    for (var d = 0; d < 4; d++) for (var k = 1; k <= br(); k++) {
      var cc = c + DG[d][0] * k, rr = r + DG[d][1] * k;
      if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
      var q = s.board[rr * N + cc];
      if (q) { if (q.side !== side && q.cls !== 'K' && k >= 2) return true; break; }
    }
    return false;
  }

  // ---------------------------------------------------------------- urgency (public: the clock and the tiebreak score)
  function tiebreak(rs, side) {
    var s = rs.s, opp = other(side), tw = function (sd) { var n = 0; s.board.forEach(function (p) { if (p && p.tower && p.side === sd) n++; }); return n; };
    var kh = function (sd) { var ki = E()._.kingIdx(s, sd); return ki >= 0 ? s.board[ki].hp : 0; };
    var a = [tw(side), kh(side), rs.eaten[side].n], b = [tw(opp), kh(opp), rs.eaten[opp].n];
    for (var k = 0; k < 3; k++) if (a[k] !== b[k]) return a[k] > b[k] ? 1 : -1;
    return 0;
  }
  /** 0..1: the last 60 s while not ahead on the time tiebreak = 1, all of overtime = 1 */
  function urgency(rs, side) {
    if (rs.t <= 0) return 0;
    if (rs.phase === 'ot') return 1;
    var left = rs.clockMs - rs.t;
    if (left <= 60000 && tiebreak(rs, side) <= 0) return 1;
    return 0;
  }

  // ---------------------------------------------------------------- the piece brain
  var NOISE = { auto: 0, rookie: 0.35, veteran: 0.12, warlord: 0 };
  /** how much of the tactical extras a level uses (the safe-strike deploy, rescuing a threatened tower): BRAIN.skill */
  function skill(level) { var S = X().BRAIN.skill || {}; return S[level] != null ? S[level] : 0.5; }
  function attackScore(s, p, df, od, u, rk, M, side, opp, i, d, ranged) {
    var B = X().BRAIN, pKO = od.ko, pW = od.wound, pBF = od.backfire, pLand = pKO + pW, V = p.tower ? 0 : val(p), sc;
    if (df.tower) sc = pLand * (B.towerW + (df.hp <= 2 ? B.towerLowW : 0)) + (df.hp <= 1 ? 2 * pLand : 0) + u * pLand;
    else if (df.cls === 'K') { sc = B.kingW * pLand; if (df.hp <= 1) sc += 100 * pLand; sc += 3 * u * pLand; }
    else sc = (B.atkW || 1) * (pKO * val(df) + pW * 0.4 * val(df)) + 2 * u * pKO;
    sc -= pBF * 0.5 * V * rk;
    if (!ranged && !p.tower) { var ex = Math.max(0, M[opp][d] - 0.5 * (M[side][d] - (covers(s, i, d) ? 1 : 0))); sc -= ex * 0.5 * V * pKO * rk; }
    return sc;
  }
  function piece(rs, id, level, cands, o) {
    o = o || {};
    var s = rs.s, i = findI(s, id);
    if (i < 0 || !cands || !cands.length) return null;
    var p = s.board[i], side = p.side, opp = other(side), M = counts(s), N = s.size, B = X().BRAIN;
    if (p.cls === 'K' || p.tower) return null;
    var V = val(p), noise = NOISE[level] || 0, u = urgency(rs, side), rk = 1 - 0.75 * u, sk = skill(level), thr = null;
    var LV = X().AI[level] || {}, tf = LV.towerFear != null ? LV.towerFear : B.towerFear;
    var tg = targetsOf(s, side), wt = weakTower(s, side, i), ek = null;
    tg.forEach(function (t) { if (t.king) ek = t; });
    var goal = p.cls === 'Q' ? (wt ? wt.i : (ek ? ek.i : -1)) : (wt ? wt.i : (ek ? ek.i : -1));
    if (ek && (ek.hp <= 1 || u > 0.5) && wt && cheb(N, i, ek.i) < cheb(N, i, wt.i)) goal = ek.i;
    var foes = [], ki = E()._.kingIdx(s, side), kAdj = 0;
    s.board.forEach(function (q, j) {
      if (q && q.side === opp && !q.tower && q.cls !== 'K') foes.push(j);
      else if (q && q.side === side && !q.tower && q.cls !== 'K' && ki >= 0 && cheb(N, j, ki) === 1) kAdj++;
    });
    var guardNeed = ki >= 0 && kAdj <= (B.guardMin || 0);
    var near = function (x) { var b = 99; for (var k = 0; k < foes.length; k++) { var dd = cheb(N, x, foes[k]); if (dd < b) b = dd; } return b; };
    var gNow = goal >= 0 ? goalDist(s, p.cls, side, i, goal) : 0, dNow = near(i), rNow = ownRow(N, side, i);
    var scored = [];
    for (var k = 0; k < cands.length; k++) {
      var a = cands[k], d = sqI(s, a.to), sc = null;
      if (a.type === 'attack') {
        var df = s.board[d]; if (!df) continue;
        var od = E().odds(s, a.from, a.to, { skill2: a.ranged ? 'volley' : null });
        if (!od) continue;
        sc = attackScore(s, p, df, od, u, rk, M, side, opp, i, d, a.ranged);
        if (sk && !df.tower && df.cls !== 'K') {                       // removing a piece that threatens an own tower / the King
          thr = thr || threats(s, side);
          if (thr.some(function (t) { return t.j === d; })) sc += sk * B.rescueW * (od.ko + 0.4 * od.wound);
        }
        if (o.hold) sc += 0.2;
      } else {
        if (o.hold) continue;
        if (p.cls === 'Q' && M[opp][d] >= 2) continue;
        var gTo = goal >= 0 ? goalDist(s, p.cls, side, d, goal) : 0, dTo = near(d), rTo = ownRow(N, side, d);
        sc = (B.appr + 0.6 * u + (p.cls === 'Q' ? B.huntQ : 0)) * Math.max(-2, Math.min(2, gNow - gTo));
        if (foes.length && p.cls !== 'P') sc += 0.2 * Math.max(-2, Math.min(2, dNow - dTo));
        sc -= 0.5 * V * risk(M, side, opp, d, covers(s, i, d), tf) * rk;
        sc += 0.4 * V * risk(M, side, opp, i, false, tf);
        if (M.tw[opp][d]) sc -= B.laneRisk * rk * Math.min(V, 3);
        if (guardNeed && ki >= 0 && cheb(N, i, ki) === 1 && cheb(N, d, ki) > 1) sc -= B.guardW;    // the keep guard stays
        var c0 = d % N, r0 = (d - c0) / N;
        if (p.cls === 'P') {
          var beside = false;
          [-1, 1].forEach(function (dc) { var cc = c0 + dc; if (cc < 0 || cc >= N) return; var q = s.board[r0 * N + cc]; if (q && q.side === side && q.cls === 'P') beside = true; });
          if (rTo > rNow) sc += 0.15;
          if (beside) sc += 0.2;
        } else if (p.cls === 'N') {
          if (c0 <= 1 || c0 >= N - 2) sc += B.flankW * 0.5;
          if (tg.some(function (t) { return t.tower && strikesFrom(s, 'N', side, d, t.i); })) sc += B.flankW + 0.3;
        } else if (p.cls === 'B') {
          if (volleyFrom(s, side, d)) sc += B.keepDistB;
          if (volleyFrom(s, side, i)) sc -= B.keepDistB;
          if (foes.length && dTo < 2) sc -= B.keepDistB;
        }
      }
      if (sc == null) continue;
      if (noise) sc += (rnd(rs, side, k) * 2 - 1) * noise;
      scored.push({ act: a, score: sc });
    }
    scored.sort(function (x, y) { return (y.score - x.score) || (x.act.type === y.act.type ? 0 : (x.act.type === 'attack' ? -1 : 1)) || (x.act.to < y.act.to ? -1 : 1); });
    var best = scored[0] || null;
    if (best && level === 'auto' && scored[1] && scored[1].score >= B.min && rnd(rs, side, 61) < 0.1) best = scored[1];
    if (!best || best.score < B.min) return null;
    return best;
  }

  // ---------------------------------------------------------------- towers and the beat pick
  function shotsOf(rs, side) {
    var SGA = SG(); if (!SGA) return [];
    var s = rs.s, M = counts(s), out = [];
    SGA._.towerShots(rs, side).forEach(function (sh) {
      var i = findI(s, sh.id), d = sqI(s, sh.act.to), p = s.board[i], df = s.board[d];
      var od = E().odds(s, sh.act.from, sh.act.to, {});
      if (!od) return;
      var sc = attackScore(s, p, df, od, urgency(rs, side), 1, M, side, other(side), i, d, true);
      out.push({ kind: 'shot', id: sh.id, act: sh.act, score: sc, raw: sc, by: 'tower', i: i });
    });
    return out;
  }
  function bestShot(rs, side) {
    var l = shotsOf(rs, side);
    l.sort(function (a, b) { return (b.score - a.score) || (a.i - b.i); });
    return l[0] || null;
  }
  function beat(rs, side, level, o) {
    o = o || {};
    var s = rs.s, list = [], elig = o.eligible || [], K = X();
    var press = (K.BRAIN.press && K.BRAIN.press[level]) || 0, pr = null, CM = D().COMBAT_M3;
    elig.forEach(function (id) {
      var i = findI(s, id); if (i < 0) return;
      var cands = RT().candidates(rs, id);
      if (press) cands.forEach(function (a) {                           // the press: the commander's value-first strike (King > tower > piece)
        if (a.type !== 'attack') return;
        var df = s.board[sqI(s, a.to)], p = s.board[i]; if (!df) return;
        var v = (df.cls === 'K' ? 20 : df.tower ? 12 : (CM.VALUE[df.cls] || 0)) - (CM.VALUE[p.cls] || 0) * 0.3;
        if (!pr || v > pr.v) pr = { kind: 'fight', id: id, act: a, score: v, by: 'brain', i: i, v: v };
      });
      var pk = piece(rs, id, level, cands, { hold: !!rs.hold[id] });
      if (pk) list.push({ kind: pk.act.type === 'attack' ? 'fight' : 'move', id: id, act: pk.act, score: pk.score, by: 'brain', i: i });
    });
    shotsOf(rs, side).forEach(function (x) { x.score += K.BEAT.shotBonus; list.push(x); });
    if (pr && pr.v >= (K.BRAIN.pressMin || 0) && (press >= 1 || BC.rng.hash32((rs.cfg.seed ^ 0x9E55) >>> 0, (o.n || rs.beat.n) >>> 0, side === 'p1' ? 1 : 2) / 4294967296 < press))
      return { kind: pr.kind, id: pr.id, act: pr.act, score: pr.score, by: pr.by };
    if (!list.length) return null;
    var rankK = { fight: 0, shot: 1, move: 2 };
    list.sort(function (a, b) { return (b.score - a.score) || (rankK[a.kind] - rankK[b.kind]) || (a.i - b.i); });
    var L = K.AI[level], pick = list[0];
    if (L && L.top > 1 && list.length > 1) {
      var r = BC.rng.hash32((rs.cfg.seed ^ 0xBEA7) >>> 0, (o.n || rs.beat.n) >>> 0, side === 'p1' ? 1 : 2) / 4294967296;
      if (r < L.noise) pick = list[Math.floor((r / L.noise) * Math.min(L.top, list.length))];
    }
    return { kind: pick.kind, id: pick.id, act: pick.act, score: pick.score, by: pick.by };
  }

  // ---------------------------------------------------------------- the deploy brain
  /** enemy pieces that strike (now) or could strike after one move (next) an own tower or the King → [{j, now, target}] */
  function threats(s, side) {
    var opp = other(side), mine = [], out = [];
    s.board.forEach(function (p, i) { if (p && p.side === side && (p.tower || p.cls === 'K')) mine.push(i); });
    s.board.forEach(function (q, j) {
      if (!q || q.side !== opp || q.tower || q.cls === 'K') return;
      var now = null;
      mine.forEach(function (m) { if (now == null && strikesFrom(s, q.cls, opp, j, m)) now = m; });
      if (now != null) { out.push({ j: j, now: true, target: now }); return; }
      var nxt = null;
      E().rt.targets(s, j).forEach(function (mv) {
        if (nxt != null || mv.type !== 'move') return;
        var t = sqI(s, mv.to);
        mine.forEach(function (m) { if (nxt == null && strikesFrom(s, q.cls, opp, t, m, j)) nxt = m; });
      });
      if (nxt != null) out.push({ j: j, now: false, target: nxt });
    });
    return out;
  }
  /** every scored deploy option of `side` now, best first → [{cls, sq, score, urgent}] */
  function deployList(rs, side, level) {
    var SGA = SG(), s = rs.s, N = s.size, K = X(), B = K.BRAIN;
    if (!SGA || rs.over || rs.phase === 'count') return [];
    var el = myElixir(rs, side), L = K.AI[level] || K.AI.veteran, keep = L.keep || 0, opp = other(side), sk = skill(level);
    var pLine = L.pawnLine != null ? L.pawnLine : B.pawnLine;          // a level may keep its own pawn line (Rookie walls up)
    var th = threats(s, side), wt = weakTower(s, side, null), tg = targetsOf(s, side), ki = E()._.kingIdx(s, side), guards = 0;
    if (ki >= 0) s.board.forEach(function (q, j) { if (q && q.side === side && !q.tower && q.cls !== 'K' && cheb(N, j, ki) === 1) guards++; });
    var mine = { P: 0, N: 0, B: 0, Q: 0 }, foeN = 0;
    s.board.forEach(function (p) { if (p && p.side === side && mine[p.cls] != null) mine[p.cls]++; if (p && p.side === opp && !p.tower && p.cls !== 'K') foeN++; });
    var out = [];
    CLS.forEach(function (cls) {
      var cost = SGA.costOf(rs, side, cls);
      if (cost == null || cost > el) return;
      var sqs = SGA.legalDeploySquares(rs, side, cls);
      sqs.forEach(function (sq) {
        var i = sqI(s, sq), c = i % N, r = ownRow(N, side, i), sc = 0, urgent = false;
        // 1. defend: strike a piece that threatens an own tower / the King
        th.forEach(function (t) {
          if (!strikesFrom(s, cls, side, i, t.j)) return;
          var v = t.now ? B.defNow : B.defNext;
          if (v > sc) { sc = v; urgent = urgent || t.now; }
        });
        if (sc) sc -= 0.25 * cost;
        // 2. push toward the weakest enemy tower; 3. the line
        if (!sc) {
          var w = wt ? wt.i : -1, wc = w >= 0 ? w % N : 3.5, low = wt && wt.hp <= 2;
          var tf = Math.abs(c - wc), side2 = tf === 1 ? 0 : (tf === 0 ? 1.5 : tf - 1);   // the files beside the tower (out of its lane) first
          if (cls === 'P') sc = 1.0 + 0.35 * r - 0.3 * side2 + (mine.P < 3 ? 0.4 : 0);
          else if (cls === 'N') sc = 1.2 + 0.25 * r - 0.2 * Math.min(3, tf) + (c <= 1 || c >= N - 2 ? B.flankW : 0) + (mine.N ? 0 : 0.3);
          else if (cls === 'B') sc = 1.1 + 0.15 * r - 0.15 * Math.min(3, tf) + (mine.P >= 2 ? 0.3 : -0.3);
          else if (cls === 'Q') { if (el < 6 + keep) return; sc = 1.9 - 0.1 * Math.min(3, tf) + 0.2 * r; }
          if (low) sc += c < N / 2 === wc < N / 2 ? 1.2 : -0.8;
          if (foeN === 0 && cls !== 'P') sc -= 0.2;
          // the keep guard: cheap pieces next to the own King (V5 royal guard +1 each) while fewer than guardMin stand there
          if (ki >= 0 && cheb(N, i, ki) === 1 && guards < (B.guardMin || 0)) sc = Math.max(sc, (cls === 'P' ? B.guardW : B.guardW - 0.5) + 0.1 * r);
          // do not crowd the pieces in front: a square whose forward file square is own-occupied
          var fwd = i + (side === 'p1' ? N : -N);
          if (fwd >= 0 && fwd < N * N && s.board[fwd] && s.board[fwd].side === side) sc -= 0.4;
          sc -= 0.12 * (cost - 1);
          // knights / bishops that already strike an enemy target from here
          tg.forEach(function (t) { if (t.tower && strikesFrom(s, cls, side, i, t.i)) sc += 1.5; });
          // a safe strike: the square is not attacked (deploy rule), so a piece that hits an enemy from it strikes first
          if (sk) {
            var bs = 0;
            s.board.forEach(function (q, j) { if (q && q.side === opp && !q.tower && q.cls !== 'K' && strikesFrom(s, cls, side, i, j)) bs = Math.max(bs, val(q)); });
            if (bs) sc += sk * B.strikeW * Math.min(bs, 5) / 3;
          }
        }
        // the pawn line: with pawnLine own pawns already up, a non-urgent pawn (not a keep guard) is skipped below 8 elixir — the
        // brain saves for a knight / bishop / queen instead of walling the middle with 1-elixir pawns (walls stall the siege)
        if (cls === 'P' && !urgent && pLine != null && mine.P >= pLine && el < 8 && !(ki >= 0 && cheb(N, i, ki) === 1 && guards < (B.guardMin || 0))) return;
        // 4. pacing: keep `keep` elixir unless urgent or the bar is near full
        if (!urgent && el < 8 && el - cost < keep) return;
        out.push({ cls: cls, sq: sq, score: sc, urgent: urgent });
      });
    });
    var noise = (K.AI[level] && K.AI[level].noise) || 0;
    if (noise) out.forEach(function (x, k) { x.score += (BC.rng.hash32((rs.cfg.seed ^ 0xD3B1) >>> 0, (rs.tick * 97 + k) >>> 0, side === 'p1' ? 1 : 2) / 4294967296 * 2 - 1) * noise; });
    out.sort(function (a, b) { return (b.score - a.score) || (a.sq < b.sq ? -1 : a.sq > b.sq ? 1 : (a.cls < b.cls ? -1 : 1)); });
    return out;
  }
  function deploy(rs, side, level) {
    var l = deployList(rs, side, level);
    if (!l.length) return null;
    var L = X().AI[level], pick = l[0];
    if (L && L.top > 1 && l.length > 1 && !pick.urgent) pick = l[Math.floor(rnd(rs, side, 77) * Math.min(L.top, l.length))];
    return { cls: pick.cls, sq: pick.sq, score: pick.score, urgent: pick.urgent || undefined };
  }

  // ---------------------------------------------------------------- sim policies (tools/siege-sim.js, tests)
  function bestOrder(rs, side, minKo) {
    var s = rs.s, CM = D().COMBAT_M3, best = null;
    s.board.forEach(function (p, i) {
      if (!p || p.side !== side || p.tower || p.cls === 'K') return;
      E().rt.targets(s, i).forEach(function (m) {
        if (m.type !== 'attack') return;
        var d = s.board[sqI(s, m.to)], sc;
        if (minKo != null) {
          var od = E().odds(s, sqN(s, i), m.to, { skill2: m.ranged ? 'volley' : null });
          if (!od) return;
          var land = d.tower || d.cls === 'K' ? od.ko + od.wound : od.ko;
          if (land < minKo) return;
          sc = land * (d.tower ? 6 : d.cls === 'K' ? 10 : val(d));
        } else sc = (d.cls === 'K' ? 20 : d.tower ? 12 : (CM.VALUE[d.cls] || 0)) - (CM.VALUE[p.cls] || 0) * 0.3;
        if (!best || sc > best.sc) best = { id: p.id, to: m.to, sc: sc };
      });
    });
    return best;
  }
  var policies = {
    handsOff: function () { return []; },
    /** the cheapest affordable unit at once on a seeded random legal square */
    spam: function (rs, side) {
      var SGA = SG(); if (!SGA || rs.phase === 'count') return [];
      var el = myElixir(rs, side), opts = CLS.map(function (c) { return { c: c, cost: SGA.costOf(rs, side, c) }; })
        .filter(function (x) { return x.cost != null && x.cost <= el; }).sort(function (a, b) { return a.cost - b.cost; });
      for (var k = 0; k < opts.length; k++) {
        var l = SGA.legalDeploySquares(rs, side, opts[k].c);
        if (l.length) return [{ kind: 'deploy', cls: opts[k].c, sq: l[Math.floor(rnd(rs, side, 80 + k) * l.length)] }];
      }
      return [];
    },
    /** the warlord deploy brain every 600 ms + one order every 2.5 s on the best blow landing ≥ 60 % */
    good: function (rs, side) {
      var st = rs.pol[side], out = [];
      if (rs.phase === 'count') return out;
      if (st.nextD == null || rs.t >= st.nextD) {
        st.nextD = rs.t + 600;
        var pk = deploy(rs, side, 'warlord');
        if (pk) out.push({ kind: 'deploy', cls: pk.cls, sq: pk.sq });
      }
      if (st.nextO == null || rs.t >= st.nextO) {
        st.nextO = rs.t + 2500;
        var b = bestOrder(rs, side, 0.6);
        if (b) out.push({ kind: 'order', id: b.id, to: b.to });
      }
      return out;
    },
    /** the balance gate's player: the veteran deploy brain, thinks every 1200 ms and acts 800 ms later, takes the second best
     *  25 % of the time (no exact odds); one tap-tap order every 4 s (an enemy tower or King in reach, else the most valuable
     *  reachable piece); the pilot stays Auto */
    realistic: function (rs, side) {
      var st = rs.pol[side], out = [];
      if (rs.phase === 'count') return out;
      if (st.pend && rs.t >= st.pend.at) { out.push(st.pend.inp); st.pend = null; }
      if (!st.pend && (st.next == null || rs.t >= st.next)) {
        st.next = rs.t + 1200;
        var l = deployList(rs, side, 'veteran'), pk = l[0];
        if (pk && !pk.urgent && l[1] && rnd(rs, side, 91) < 0.25) pk = l[1];
        if (pk) st.pend = { at: rs.t + 800, inp: { kind: 'deploy', cls: pk.cls, sq: pk.sq } };
      }
      if (st.nextO == null || rs.t >= st.nextO) {
        st.nextO = rs.t + 4000;
        var b = bestOrder(rs, side, null);
        if (b) out.push({ kind: 'order', id: b.id, to: b.to });
      }
      return out;
    }
  };

  var API = { attackMap: attackMap, counts: counts, strikesFrom: strikesFrom, piece: piece, beat: beat, bestShot: bestShot, shots: shotsOf,
    deploy: deploy, deployList: deployList, threats: threats, urgency: urgency, goalDist: goalDist, policies: policies, val: val };
  if (BC.ai) BC.ai.siege = API;
  return { aisiege: API };
});
