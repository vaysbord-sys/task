/* TIMURAJI · Battle Chess — ai-siege.js (BC.ai.siege): the brains of the «Осада» / Siege mode (js/siege.js).
 *   attackMap(rs, side) → Uint8Array(64)   squares `side` could strike now (pawns diagonally forward, knights, bishops ≤ RT_V5
 *                              BISHOP.range, rooks and queens full slides; sliders stop at the first piece and count its square;
 *                              landing pieces count; Kings never count) — the deploy rule and every brain use it
 *   see(b, N, t, side, first) → the static exchange (chess values P1 N3 B3 R5 Q9) of `side` capturing on t; threatOn / hanging
 *   piece(rs, id, level, cands, o) → {act, score} | null   one piece's best action by the positional score (exact engine odds)
 *   beat(rs, side, level, {eligible, n}) → {kind, id, act, score, by, chess} | null   the ONE move of a turn, with chess logic:
 *                              (1) the King attacked → capture the attacker / interpose; (2) an own piece hanging (attacked and
 *                              undefended, or by a cheaper piece: SEE > 0 for the enemy), the most valuable first → capture the
 *                              attacker when SEE ≥ 0, else move it to a safe square (keeping pressure); (3) otherwise no capture
 *                              with SEE < 0 and no quiet move onto a square where the piece hangs; winning captures beat quiet
 *                              moves, free captures are good, even trades are allowed
 *   deploy(rs, side, level) → {cls, sq, score, urgent?} | null   what / where to deploy in the side's turn (defend, push, line)
 *   urgency(rs, side), policies {handsOff, spam, good, realistic}   sim players for tools/siege-sim.js and the tests
 * Public information only: the board, both reserves (visible), the side's own elixir, the clock, the score, whose turn it is.
 * Noise comes from RNG.hash32 keyed by the seed: no hidden stream, so replays agree. */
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
  var CLS = ['P', 'N', 'B', 'R', 'Q'];
  function sqI(s, sq) { return BC.util.sqToIdx(sq, s.size); }
  function sqN(s, i) { return BC.util.idxToSq(i, s.size); }
  function findI(s, id) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return i; } return -1; }
  function cheb(N, a, b) { return Math.max(Math.abs(a % N - b % N), Math.abs(Math.floor(a / N) - Math.floor(b / N))); }
  function val(p) { return (D().COMBAT_M3.VALUE[p.cls] || 0) + 0.5 * ((p.m3 && p.m3.rank) || 0); }
  function br() { return (R().BISHOP && R().BISHOP.range) || 3; }
  function rnd(rs, side, k) { return BC.rng.hash32((rs.cfg.seed ^ 0x5347) >>> 0, (rs.tick * 64 + k) >>> 0, side === 'p1' ? 1 : 2) / 4294967296; }
  function myElixir(rs, side) { var K = X().ELIXIR; return Math.min(K.max, Math.floor(rs.elix[side] / K.regenMs)); }
  function ownRow(N, side, i) { var r = Math.floor(i / N); return side === 'p1' ? r : N - 1 - r; }
  function bound(p) { return !!(p && p.m3 && p.m3.st && p.m3.st.bound); }

  // ---------------------------------------------------------------- the Siege attack map (cached per engine state)
  var MAPS = typeof WeakMap === 'function' ? new WeakMap() : null;
  /** marks every square the piece on i could strike (see the header) through fn(t) */
  function reach(s, i, fn) {
    var p = s.board[i], N = s.size, c = i % N, r = (i - c) / N;
    if (!p || p.npc || p.cls === 'K' || bound(p)) return;
    var add = function (cc, rr) { if (cc >= 0 && rr >= 0 && cc < N && rr < N) fn(rr * N + cc); };
    if (p.cls === 'P') { var dir = p.side === 'p1' ? 1 : -1; add(c - 1, r + dir); add(c + 1, r + dir); return; }
    if (p.cls === 'N') { KN.forEach(function (d) { add(c + d[0], r + d[1]); }); return; }
    var dirs = p.cls === 'B' ? DG : (p.cls === 'R' ? OR : K8), lim = p.cls === 'B' ? br() : N;
    for (var d = 0; d < dirs.length; d++) for (var k = 1; k <= lim; k++) {
      var cc = c + dirs[d][0] * k, rr = r + dirs[d][1] * k;
      if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
      fn(rr * N + cc);
      if (s.board[rr * N + cc]) break;
    }
  }
  /** {p1:[n], p2:[n]}: how many pieces of each side could strike each square */
  function counts(s) {
    var m = MAPS && MAPS.get(s);
    if (m) return m;
    var n = s.board.length, out = { p1: new Int8Array(n), p2: new Int8Array(n) };
    for (var i = 0; i < n; i++) {
      var p = s.board[i]; if (!p || !out[p.side]) continue;
      var A = out[p.side];
      reach(s, i, function (t) { A[t]++; });
    }
    if (MAPS) MAPS.set(s, out);
    return out;
  }
  function attackMap(rs, side) {
    var s = rs.s, c = counts(s)[side], out = new Uint8Array(s.board.length);
    for (var i = 0; i < out.length; i++) out[i] = c[i] > 0 ? 1 : 0;
    return out;
  }
  /** could a piece of `cls` of `side` standing on `from` strike square `to` on board b (geometry + line of sight)? */
  function hitsB(b, N, cls, side, from, to, ignore) {
    var dc = to % N - from % N, dr = Math.floor(to / N) - Math.floor(from / N), ad = Math.max(Math.abs(dc), Math.abs(dr));
    if (ad === 0) return false;
    if (cls === 'P') return Math.abs(dc) === 1 && dr === (side === 'p1' ? 1 : -1);
    if (cls === 'N') return (Math.abs(dc) === 1 && Math.abs(dr) === 2) || (Math.abs(dc) === 2 && Math.abs(dr) === 1);
    if (cls === 'K') return false;
    var diag = Math.abs(dc) === Math.abs(dr), orth = dc === 0 || dr === 0;
    if (cls === 'B' && (!diag || ad > br())) return false;
    if (cls === 'R' && !orth) return false;
    if (cls === 'Q' && !diag && !orth) return false;
    var sc = Math.sign(dc), sr = Math.sign(dr);
    for (var k = 1; k < ad; k++) { var j = from + (sr * k) * N + sc * k; if (b[j] && j !== ignore) return false; }
    return true;
  }
  function strikesFrom(s, cls, side, from, to, ignore) { return hitsB(s.board, s.size, cls, side, from, to, ignore); }
  function covers(s, a, b) { var p = s.board[a]; return !!p && strikesFrom(s, p.cls, p.side, a, b); }
  /** 0..1 danger of square i for `side` (enemy strikers vs own cover) */
  function risk(M, side, opp, i, selfCover) {
    var a = M[opp][i]; if (!a) return 0;
    var d = M[side][i] - (selfCover ? 1 : 0);
    return d <= 0 ? 1 : (a > d ? 0.5 : 0.15);
  }

  // ---------------------------------------------------------------- chess logic: values, attackers, the static exchange
  function CV() { return X().CHESS.value; }
  function cv(p) { return p ? (CV()[p.cls] || 0) : 0; }
  function striker(q) { return !!q && !q.npc && q.cls !== 'K' && !bound(q); }
  /** squares of `side`'s pieces that could strike t on board b → [index] */
  function attackersB(b, N, side, t) {
    var out = [];
    for (var j = 0; j < b.length; j++) { var q = b[j]; if (q && q.side === side && j !== t && striker(q) && hitsB(b, N, q.cls, side, j, t)) out.push(j); }
    return out;
  }
  function leastAttacker(b, N, side, t) {
    var best = -1, bv = 1e9;
    for (var j = 0; j < b.length; j++) {
      var q = b[j]; if (!q || q.side !== side || j === t || !striker(q)) continue;
      var v = cv(q); if (v >= bv) continue;
      if (hitsB(b, N, q.cls, side, j, t)) { bv = v; best = j; }
    }
    return best;
  }
  function rangedAt(b, N, j, t) { var q = b[j]; return !!q && q.cls === 'B' && cheb(N, j, t) >= 2; }
  /** the static exchange: `side` captures the piece on t, first with the piece on `first` (−1 / null: its cheapest attacker),
   *  then both sides recapture with their cheapest attacker while it pays; a bishop's volley from 2+ squares never moves in, so
   *  the exchange stops there. → the net gain of `side` in chess values (0: nothing to capture with) */
  function see(b0, N, t, side, first) {
    var tgt = b0[t]; if (!tgt) return 0;
    var b = b0.slice();
    if (first == null || first < 0) first = leastAttacker(b, N, side, t);
    if (first < 0) return 0;
    var gain = [cv(tgt)], cur = side, from = first, d = 0;
    for (var guard = 0; guard < 32; guard++) {
      var pc = b[from];
      if (rangedAt(b, N, from, t)) { b[t] = null; break; }
      b[t] = pc; b[from] = null;
      cur = other(cur);
      var nx = leastAttacker(b, N, cur, t);
      if (nx < 0) break;
      d++; gain[d] = cv(pc) - gain[d - 1];
      from = nx;
    }
    for (var k = gain.length - 1; k > 0; k--) gain[k - 1] = -Math.max(-gain[k - 1], gain[k]);
    return gain[0];
  }
  /** what the enemy of the piece on t (of `side`) wins by capturing it now (≥ 0; > 0 = the piece hangs) */
  function threatOn(b, N, side, t) { var g = see(b, N, t, other(side), -1); return g > 0 ? g : 0; }
  /** own non-King pieces of `side` that hang (the enemy wins material by taking them), most valuable first → [{i, id, v, thr}] */
  function hanging(s, side, b) {
    b = b || s.board;
    var N = s.size, out = [];
    for (var i = 0; i < b.length; i++) {
      var p = b[i]; if (!p || p.side !== side || p.cls === 'K' || p.npc) continue;
      var thr = threatOn(b, N, side, i);
      if (thr > 0) out.push({ i: i, id: p.id, v: cv(p), thr: thr });
    }
    out.sort(function (x, y) { return (y.v - x.v) || (y.thr - x.thr) || (x.i - y.i); });
    return out;
  }
  /** the board after the action of the piece on i to t (a capture assumed to land: a volley empties t, a blow moves in) */
  function after(b, N, i, t, attack) {
    var b2 = b.slice();
    if (attack && rangedAt(b, N, i, t)) { b2[t] = null; return b2; }
    b2[t] = b2[i]; b2[i] = null;
    return b2;
  }
  function between(N, a, k, t) {
    var dc = k % N - a % N, dr = Math.floor(k / N) - Math.floor(a / N);
    if (!(dc === 0 || dr === 0 || Math.abs(dc) === Math.abs(dr))) return false;
    var sc = Math.sign(dc), sr = Math.sign(dr), n = Math.max(Math.abs(dc), Math.abs(dr));
    for (var s = 1; s < n; s++) if (a + (sr * s) * N + sc * s === t) return true;
    return false;
  }

  // ---------------------------------------------------------------- objectives and distances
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
    var dirs = cls === 'B' ? DG : (cls === 'R' ? OR : K8), lim = cls === 'B' ? br() : N;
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
    var s = rs.s, opp = other(side);
    var kh = function (sd) { var ki = E()._.kingIdx(s, sd); return ki >= 0 ? s.board[ki].hp : 0; };
    var a = [kh(side), rs.eaten[side].value], b = [kh(opp), rs.eaten[opp].value];
    for (var k = 0; k < 2; k++) if (a[k] !== b[k]) return a[k] > b[k] ? 1 : -1;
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

  // ---------------------------------------------------------------- the piece brain (positional score)
  var NOISE = { auto: 0, rookie: 0.35, veteran: 0.12, warlord: 0 };
  /** how much of the tactical extras a level uses (the safe-strike deploy, removing a King's attacker): BRAIN.skill */
  function skill(level) { var S = X().BRAIN.skill || {}; return S[level] != null ? S[level] : 0.5; }
  function attackScore(s, p, df, od, u, rk, M, side, opp, i, d, ranged) {
    var B = X().BRAIN, pKO = od.ko, pW = od.wound, pBF = od.backfire, pLand = pKO + pW, V = val(p), sc;
    if (df.cls === 'K') { sc = B.kingW * pLand; if (df.hp <= 1) sc += 100 * pLand; sc += 3 * u * pLand; }
    else sc = (B.atkW || 1) * (pKO * val(df) + pW * 0.4 * val(df)) + 2 * u * pKO;
    sc -= pBF * 0.5 * V * rk;
    if (!ranged) { var ex = Math.max(0, M[opp][d] - 0.5 * (M[side][d] - (covers(s, i, d) ? 1 : 0))); sc -= ex * 0.5 * V * pKO * rk; }
    return sc;
  }
  /** every candidate of piece `id` with its positional score (noise included) → [{act, score}] */
  function scoreCands(rs, id, level, cands, o) {
    o = o || {};
    var s = rs.s, i = findI(s, id), out = [];
    if (i < 0 || !cands || !cands.length) return out;
    var p = s.board[i], side = p.side, opp = other(side), M = counts(s), N = s.size, B = X().BRAIN;
    if (p.cls === 'K' || p.tower) return out;
    var V = val(p), noise = NOISE[level] || 0, u = urgency(rs, side), rk = 1 - 0.75 * u, sk = skill(level), kth = null;
    var ek = E()._.kingIdx(s, opp), goal = ek;
    var foes = [], ki = E()._.kingIdx(s, side), kAdj = 0;
    s.board.forEach(function (q, j) {
      if (q && q.side === opp && q.cls !== 'K') foes.push(j);
      else if (q && q.side === side && q.cls !== 'K' && ki >= 0 && cheb(N, j, ki) === 1) kAdj++;
    });
    var guardNeed = ki >= 0 && kAdj <= (B.guardMin || 0);
    var near = function (x) { var b = 99; for (var k = 0; k < foes.length; k++) { var dd = cheb(N, x, foes[k]); if (dd < b) b = dd; } return b; };
    var gNow = goal >= 0 ? goalDist(s, p.cls, side, i, goal) : 0, dNow = near(i), rNow = ownRow(N, side, i);
    for (var k = 0; k < cands.length; k++) {
      var a = cands[k], d = sqI(s, a.to), sc = null;
      if (a.type === 'attack') {
        var df = s.board[d]; if (!df) continue;
        var od = E().odds(s, a.from, a.to, { skill2: a.ranged ? 'volley' : null });
        if (!od) continue;
        sc = attackScore(s, p, df, od, u, rk, M, side, opp, i, d, a.ranged);
        if (sk && df.cls !== 'K' && ki >= 0) {                        // removing a piece that strikes the own King
          kth = kth || threats(s, side);
          if (kth.some(function (t) { return t.j === d; })) sc += sk * B.rescueW * (od.ko + 0.4 * od.wound);
        }
        if (o.hold) sc += 0.2;
      } else {
        if (o.hold) continue;
        var gTo = goal >= 0 ? goalDist(s, p.cls, side, d, goal) : 0, dTo = near(d), rTo = ownRow(N, side, d);
        sc = (B.appr + 0.6 * u + (p.cls === 'Q' ? B.huntQ : 0)) * Math.max(-2, Math.min(2, gNow - gTo));
        if (foes.length && p.cls !== 'P') sc += 0.2 * Math.max(-2, Math.min(2, dNow - dTo));
        sc -= 0.5 * V * risk(M, side, opp, d, covers(s, i, d)) * rk;
        sc += 0.4 * V * risk(M, side, opp, i, false);
        if (guardNeed && ki >= 0 && cheb(N, i, ki) === 1 && cheb(N, d, ki) > 1) sc -= B.guardW;    // the King's guard stays
        if (ek >= 0 && strikesFrom(s, p.cls, side, d, ek, i)) sc += B.kingStrikeW || 0;
        var c0 = d % N, r0 = (d - c0) / N;
        if (p.cls === 'P') {
          var beside = false;
          [-1, 1].forEach(function (dc) { var cc = c0 + dc; if (cc < 0 || cc >= N) return; var q = s.board[r0 * N + cc]; if (q && q.side === side && q.cls === 'P') beside = true; });
          if (rTo > rNow) sc += 0.15;
          if (beside) sc += 0.2;
        } else if (p.cls === 'N') {
          if (c0 <= 1 || c0 >= N - 2) sc += B.flankW * 0.5;
        } else if (p.cls === 'B') {
          if (volleyFrom(s, side, d)) sc += B.keepDistB;
          if (volleyFrom(s, side, i)) sc -= B.keepDistB;
          if (foes.length && dTo < 2) sc -= B.keepDistB;
        }
      }
      if (sc == null) continue;
      if (noise) sc += (rnd(rs, side, k + 7 * (i % 9)) * 2 - 1) * noise;
      out.push({ act: a, score: sc });
    }
    return out;
  }
  function sortCands(l) { l.sort(function (x, y) { return (y.score - x.score) || (x.act.type === y.act.type ? 0 : (x.act.type === 'attack' ? -1 : 1)) || (x.act.to < y.act.to ? -1 : 1); }); return l; }
  function piece(rs, id, level, cands, o) {
    var l = sortCands(scoreCands(rs, id, level, cands, o)), best = l[0] || null;
    if (!best || best.score < X().BRAIN.min) return null;
    return best;
  }

  // ---------------------------------------------------------------- the turn's move: chess logic over every candidate
  /** annotates a candidate {i, to, act} with its chess facts: capture / king / see / free (attack); thr / unsafe / press (move) */
  function annotate(c, b, N, side) {
    var opp = other(side), tgt = b[c.to];
    if (c.act.type === 'attack') {
      c.capture = true; c.king = !!tgt && tgt.cls === 'K';
      if (!c.king && tgt) {
        c.see = see(b, N, c.to, side, c.i);
        c.free = attackersB(b, N, opp, c.to).length === 0;
        c.tv = cv(tgt);
      }
      return;
    }
    var b2 = after(b, N, c.i, c.to, false), p = b[c.i];
    c.thr = threatOn(b2, N, side, c.to);
    c.unsafe = c.thr > 0;
    var pr = 0;
    for (var j = 0; j < b2.length; j++) {
      var q = b2[j]; if (!q || q.side !== opp) continue;
      if (hitsB(b2, N, p.cls, side, c.to, j)) pr += q.cls === 'K' ? 4 : cv(q);
    }
    c.press = pr;
  }
  /** material that newly hangs after candidate c (own pieces other than the mover that were safe and are not any more) */
  function newHang(c, b, N, side, thr0) {
    var b2 = after(b, N, c.i, c.to, c.capture), lost = 0;
    for (var j = 0; j < b2.length; j++) {
      var q = b2[j]; if (!q || q.side !== side || q.cls === 'K' || j === c.to || j === c.i) continue;
      if (thr0[j] > 0) continue;
      var t = threatOn(b2, N, side, j);
      if (t > lost) lost = t;
    }
    return lost;
  }
  function chessInfo(c, tag, o) {
    return Object.assign({ tag: tag, capture: !!c.capture, king: !!c.king, see: c.see == null ? null : c.see, free: !!c.free }, o || {});
  }
  function beat(rs, side, level, o) {
    o = o || {};
    var s = rs.s, elig = o.eligible || [], K = X(), CH = K.CHESS, N = s.size, b = s.board, opp = other(side), Bk = K.BRAIN;
    var list = [];
    elig.forEach(function (id) {
      var i = findI(s, id); if (i < 0) return;
      var cl = RT().candidates(rs, id);
      if (o.noAttack) cl = cl.filter(function (a) { return a.type !== 'attack'; });     // the opening truce
      scoreCands(rs, id, level, cl, { hold: !!rs.hold[id] }).forEach(function (x) {
        list.push({ id: id, i: i, act: x.act, base: x.score, score: x.score, to: sqI(s, x.act.to) });
      });
    });
    if (!list.length) return null;
    list.forEach(function (c) { annotate(c, b, N, side); });
    var nR = BC.rng.hash32((rs.cfg.seed ^ 0xC4E5) >>> 0, (o.n || rs.beat.n) >>> 0, side === 'p1' ? 1 : 2) / 4294967296;
    var notice = nR < (CH.notice[level] != null ? CH.notice[level] : 1);
    var rawBest = list.slice().sort(function (x, y) { return (y.base - x.base) || (x.i - y.i); })[0];
    var hangL = hanging(s, side, b), thr0 = new Float32Array(b.length);
    hangL.forEach(function (h) { thr0[h.i] = h.thr; });
    var flags = { hang: hangL.length > 0 };
    var by = function (f) { return function (x, y) { return (f(y) - f(x)) || (x.i - y.i) || (x.to - y.to); }; };
    var done = function (c, tag, extra) {
      var info = chessInfo(c, tag, Object.assign({}, flags, extra || {}));
      if (rawBest && rawBest.capture && !rawBest.king && rawBest.see < 0 && rawBest !== c) info.badAvoided = true;
      return { kind: c.act.type === 'attack' ? 'fight' : 'move', id: c.id, act: c.act, score: c.score, by: 'brain', chess: info };
    };
    var winScore = function (c) { return CH.seeW * (c.see || 0) + c.base + (c.free ? CH.freeW * (c.tv || 0) : 0); };
    // 0. a blow on the enemy King (the win condition): always at 1 ❤ (a landed blow wins), else the level's press share
    var press = (Bk.press && Bk.press[level]) || 0, kAll = list.filter(function (c) { return c.king; }).sort(by(function (c) { return c.base; }));
    if (kAll.length) {
      var kv = b[kAll[0].to];
      if ((kv && kv.hp <= 1) || press >= 1 || (press && BC.rng.hash32((rs.cfg.seed ^ 0x9E55) >>> 0, (o.n || rs.beat.n) >>> 0, side === 'p1' ? 1 : 2) / 4294967296 < press))
        return done(kAll[0], 'kingStrike');
    }
    // 1. the own King attacked (and not shielded past the enemy's next turn): take the attacker, else block the line
    var ki = E()._.kingIdx(s, side);
    if (notice && ki >= 0 && !(rs.grace[side] > rs.t + 4000)) {
      var kAtt = attackersB(b, N, opp, ki);
      if (kAtt.length) {
        var kHp = b[ki].hp, kc = list.filter(function (c) { return c.capture && !c.king && kAtt.indexOf(c.to) >= 0 && (c.see >= CH.kingCapMin || kHp <= 1); });
        if (!kc.length && kAtt.length === 1 && b[kAtt[0]].cls !== 'N' && b[kAtt[0]].cls !== 'P')     // block the line (at 1 ❤ even at a loss)
          kc = list.filter(function (c) { return !c.capture && between(N, kAtt[0], ki, c.to) && (!c.unsafe || kHp <= 1); });
        if (kc.length) return done(kc.sort(by(function (c) { return (c.capture ? 10 + winScore(c) : 0) + c.base; }))[0], 'king');
      }
    }
    // 2. own pieces hanging, the most valuable first: a bigger win elsewhere, else take the attacker (SEE ≥ 0) if that saves it,
    //    else move it to a safe square (captures with SEE ≥ 0 or quiet squares where it does not hang), keeping pressure
    if (notice) {
      for (var h = 0; h < hangL.length; h++) {
        var hp = hangL[h], atts = attackersB(b, N, opp, hp.i);
        var big = list.filter(function (c) { return c.capture && (c.king ? false : c.see > hp.thr); }).sort(by(winScore))[0];
        if (big) return done(big, 'win', { saved: false });
        var caps = list.filter(function (c) {
          if (!c.capture || c.king || c.see < 0 || atts.indexOf(c.to) < 0) return false;
          var b2 = after(b, N, c.i, c.to, true), at = c.i === hp.i ? (rangedAt(b, N, c.i, c.to) ? c.i : c.to) : hp.i;
          return threatOn(b2, N, side, at) <= 0;
        });
        if (caps.length) return done(caps.sort(by(winScore))[0], 'save', { saved: true });
        var flee = list.filter(function (c) { return c.i === hp.i && (c.capture ? !c.king && c.see >= 0 : !c.unsafe); });
        if (flee.length) {
          var fs = function (c) { return c.capture ? 1 + winScore(c) : c.base + CH.pressW * Math.min(9, c.press || 0); };
          var ok = flee.sort(by(fs)).filter(function (c) { return newHang(c, b, N, side, thr0) < hp.v; });
          if (ok.length) return done(ok[0], 'save', { saved: true });
        }
      }
    }
    // 3. the normal move: no losing capture, no quiet move onto a square where the piece hangs; winning / free captures first
    var allowed = list.filter(function (c) { return c.capture ? (c.king || c.see >= 0) : !c.unsafe; });
    allowed.forEach(function (c) {
      if (c.capture && !c.king) c.score = winScore(c) + (c.see > 0 ? 10 : 0);     // a winning / free capture beats any quiet move
      else if (!c.capture) c.score = c.base + CH.pressW * 0.2 * Math.min(9, c.press || 0);
    });
    allowed.sort(by(function (c) { return c.score; }));
    var pool = [];
    for (var k = 0; k < allowed.length && pool.length < 6 && k < 14; k++) {
      var c = allowed[k];
      if (c.score < Bk.min && !(c.capture && (c.king || c.see > 0))) break;
      var lost = newHang(c, b, N, side, thr0);
      if (lost > (c.capture && !c.king ? Math.max(0, c.see) : 0)) continue;
      pool.push(c);
    }
    if (!pool.length) return null;
    var L = K.AI[level], pick = pool[0];
    // a winning / free capture (or a King blow) on top is never swapped by the noise for a quiet move: the noise only picks among them
    var gain = function (c) { return c.capture && (c.king || c.see > 0); };
    if (gain(pool[0])) pool = pool.filter(gain);
    if (L && L.top > 1 && pool.length > 1) {
      var r = BC.rng.hash32((rs.cfg.seed ^ 0xBEA7) >>> 0, (o.n || rs.beat.n) >>> 0, side === 'p1' ? 1 : 2) / 4294967296;
      if (r < L.noise) pick = pool[Math.floor((r / L.noise) * Math.min(L.top, pool.length))];
    }
    var tag = pick.capture ? (pick.king ? 'kingStrike' : pick.free ? 'free' : pick.see > 0 ? 'win' : 'trade') : 'quiet';
    return done(pick, tag);
  }

  // ---------------------------------------------------------------- the deploy brain
  /** enemy pieces that strike (now) or could strike after one move (next) the own King → [{j, now, target}] */
  function threats(s, side) {
    var opp = other(side), out = [], ki = E()._.kingIdx(s, side);
    if (ki < 0) return out;
    s.board.forEach(function (q, j) {
      if (!q || q.side !== opp || q.cls === 'K' || !striker(q)) return;
      if (strikesFrom(s, q.cls, opp, j, ki)) { out.push({ j: j, now: true, target: ki }); return; }
      var nxt = false;
      E().rt.targets(s, j).forEach(function (mv) {
        if (nxt || mv.type !== 'move') return;
        if (strikesFrom(s, q.cls, opp, sqI(s, mv.to), ki, j)) nxt = true;
      });
      if (nxt) out.push({ j: j, now: false, target: ki });
    });
    return out;
  }
  /** every scored deploy option of `side` now, best first → [{cls, sq, score, urgent}] */
  function deployList(rs, side, level) {
    var SGA = SG(), s = rs.s, N = s.size, K = X(), B = K.BRAIN;
    if (!SGA || rs.over || rs.phase === 'count') return [];
    var el = myElixir(rs, side), L = K.AI[level] || K.AI.veteran, keep = L.keep || 0, opp = other(side), sk = skill(level);
    var pLine = L.pawnLine != null ? L.pawnLine : B.pawnLine;          // a level may keep its own pawn line (Rookie walls up)
    var th = threats(s, side), ki = E()._.kingIdx(s, side), ek = E()._.kingIdx(s, opp), guards = 0;
    var kc = ki >= 0 ? ki % N : 4, ekc = ek >= 0 ? ek % N : 4;
    if (ki >= 0) s.board.forEach(function (q, j) { if (q && q.side === side && q.cls !== 'K' && cheb(N, j, ki) === 1) guards++; });
    var hangs = hanging(s, side), mine = { P: 0, N: 0, B: 0, R: 0, Q: 0 }, foeN = 0;
    s.board.forEach(function (p) { if (p && p.side === side && mine[p.cls] != null) mine[p.cls]++; if (p && p.side === opp && p.cls !== 'K') foeN++; });
    var out = [];
    CLS.forEach(function (cls) {
      var cost = SGA.costOf(rs, side, cls);
      if (cost == null || cost > el) return;
      var sqs = SGA.legalDeploySquares(rs, side, cls);
      sqs.forEach(function (sq) {
        var i = sqI(s, sq), c = i % N, r = ownRow(N, side, i), sc = 0, urgent = false;
        // 1. defend: strike a piece that threatens the own King
        th.forEach(function (t) {
          if (!strikesFrom(s, cls, side, i, t.j)) return;
          var v = t.now ? B.defNow : B.defNext;
          if (v > sc) { sc = v; urgent = urgent || t.now; }
        });
        if (sc) sc -= 0.25 * cost;
        // 1b. cover: a piece that makes a hanging own piece safe (chess logic: defend it so the enemy cannot win material by taking)
        if (hangs.length) {
          var b3 = s.board.slice(), cov = 0;
          b3[i] = { id: '?', cls: cls, side: side, hp: 2 };
          for (var hk = 0; hk < hangs.length; hk++) if (hangs[hk].v > cov && threatOn(b3, N, side, hangs[hk].i) <= 0) cov = hangs[hk].v;
          if (cov) { var cs = (B.coverW || 1.6) + 0.45 * cov - 0.25 * cost; if (cs > sc) { sc = cs; urgent = urgent || cov >= 3; } }
        }
        // 2. the push toward the enemy King; 3. the line
        if (!sc) {
          var tf = Math.abs(c - ekc);
          if (cls === 'P') sc = 1.0 + 0.35 * r - 0.12 * Math.abs(c - kc) + (mine.P < 3 ? 0.4 : 0);
          else if (cls === 'N') sc = 1.2 + 0.25 * r - 0.15 * Math.min(3, tf) + (c <= 1 || c >= N - 2 ? B.flankW * 0.5 : 0) + (mine.N ? 0 : 0.3);
          else if (cls === 'B') sc = 1.1 + 0.15 * r - 0.1 * Math.min(3, tf) + (mine.P >= 2 ? 0.3 : -0.3);
          else if (cls === 'R') {
            if (el < 5 + keep) return;
            var open = true;
            for (var rr = 0; rr < N; rr++) { var q0 = s.board[rr * N + c]; if (q0 && q0.side === side && q0.cls === 'P') open = false; }
            sc = 1.6 + (open ? 0.3 : 0) + 0.05 * r;
          } else if (cls === 'Q') { if (el < 6 + keep) return; sc = 1.9 - 0.1 * Math.min(3, tf) + 0.2 * r; }
          if (foeN === 0 && cls !== 'P') sc -= 0.2;
          // the King's guard: cheap pieces next to the own King while fewer than guardMin stand there
          if (ki >= 0 && cheb(N, i, ki) === 1 && guards < (B.guardMin || 0)) sc = Math.max(sc, (cls === 'P' ? B.guardW : B.guardW - 0.5) + 0.1 * r);
          // do not crowd the pieces in front: a square whose forward file square is own-occupied
          var fwd = i + (side === 'p1' ? N : -N);
          if (fwd >= 0 && fwd < N * N && s.board[fwd] && s.board[fwd].side === side) sc -= 0.4;
          sc -= 0.12 * (cost - 1);
          // a safe strike: the square is not attacked (deploy rule), so a piece that hits an enemy from it threatens first — counted
          // only when taking that enemy next turn would not lose material (SEE ≥ 0 with the new piece on the board)
          if (sk) {
            var bs = 0, b2 = s.board.slice();
            b2[i] = { id: '?', cls: cls, side: side, hp: 2 };
            s.board.forEach(function (q, j) {
              if (!q || q.side !== opp || q.cls === 'K' || !strikesFrom(s, cls, side, i, j)) return;
              if (see(b2, N, j, side, i) >= 0) bs = Math.max(bs, val(q));
            });
            if (bs) sc += sk * B.strikeW * Math.min(bs, 5) / 3;
          }
        }
        // the pawn line: with pawnLine own pawns already up, a non-urgent pawn (not a King's guard) is skipped below 8 elixir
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
  /** the deploy pick of a level; o.avoid = {sq:true} squares to keep free (the lanes of the side's own pending orders) */
  function deploy(rs, side, level, o) {
    var l = deployList(rs, side, level), av = o && o.avoid;
    if (av) l = l.filter(function (x) { return !av[x.sq]; });
    if (!l.length) return null;
    var L = X().AI[level], pick = l[0];
    if (L && L.top > 1 && l.length > 1 && !pick.urgent) pick = l[Math.floor(rnd(rs, side, 77) * Math.min(L.top, l.length))];
    return { cls: pick.cls, sq: pick.sq, score: pick.score, urgent: pick.urgent || undefined };
  }

  // ---------------------------------------------------------------- sim policies (tools/siege-sim.js, tests)
  function bestOrder(rs, side, minKo) {
    var s = rs.s, CM = D().COMBAT_M3, best = null;
    s.board.forEach(function (p, i) {
      if (!p || p.side !== side || p.cls === 'K') return;
      E().rt.targets(s, i).forEach(function (m) {
        if (m.type !== 'attack') return;
        var d = s.board[sqI(s, m.to)], sc;
        if (minKo != null) {
          var od = E().odds(s, sqN(s, i), m.to, { skill2: m.ranged ? 'volley' : null });
          if (!od) return;
          var land = d.cls === 'K' ? od.ko + od.wound : od.ko;
          if (land < minKo) return;
          sc = land * (d.cls === 'K' ? 10 : val(d));
        } else sc = (d.cls === 'K' ? 20 : (CM.VALUE[d.cls] || 0)) - (CM.VALUE[p.cls] || 0) * 0.3;
        if (!best || sc > best.sc) best = { id: p.id, to: m.to, sc: sc };
      });
    });
    return best;
  }
  /** the side's open turn where a deploy is still possible → its number, else null */
  function deployTurn(rs, side) { var T = rs.turn; return T && T.side === side && T.phase === 'turn' && !T.deployed ? T.n : null; }
  var policies = {
    handsOff: function () { return []; },
    /** the cheapest affordable unit at the start of each own turn on a seeded random legal square */
    spam: function (rs, side) {
      var SGA = SG(); if (!SGA || rs.phase === 'count' || deployTurn(rs, side) == null) return [];
      var el = myElixir(rs, side), opts = CLS.map(function (c) { return { c: c, cost: SGA.costOf(rs, side, c) }; })
        .filter(function (x) { return x.cost != null && x.cost <= el; }).sort(function (a, b) { return a.cost - b.cost; });
      for (var k = 0; k < opts.length; k++) {
        var l = SGA.legalDeploySquares(rs, side, opts[k].c);
        if (l.length) return [{ kind: 'deploy', cls: opts[k].c, sq: l[Math.floor(rnd(rs, side, 80 + k) * l.length)] }];
      }
      return [];
    },
    /** the warlord deploy brain 300 ms into each own turn + one order every 2.5 s on the best blow landing ≥ 60 % */
    good: function (rs, side) {
      var st = rs.pol[side], out = [], n = deployTurn(rs, side);
      if (rs.phase === 'count') return out;
      if (n != null && st.turnD !== n && rs.t - rs.turn.startAt >= 300) {
        st.turnD = n;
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
    /** the balance gate's player (the pilot stays Auto): 800 ms into each own turn the veteran deploy brain's pick, the second best
     *  25 % of the time (no exact odds); one tap-tap order every 8 s (the enemy King in reach, else the most valuable reachable
     *  piece — a human order, never checked by the chess logic) */
    realistic: function (rs, side) {
      var st = rs.pol[side], out = [], n = deployTurn(rs, side);
      if (rs.phase === 'count') return out;
      if (n != null && st.turnD !== n && rs.t - rs.turn.startAt >= 800) {
        st.turnD = n;
        var l = deployList(rs, side, 'veteran'), pk = l[0];
        if (pk && !pk.urgent && l[1] && rnd(rs, side, 91) < 0.25) pk = l[1];
        if (pk) out.push({ kind: 'deploy', cls: pk.cls, sq: pk.sq });
      }
      if (st.nextO == null || rs.t >= st.nextO) {
        st.nextO = rs.t + 8000;
        var b = bestOrder(rs, side, null);
        if (b) out.push({ kind: 'order', id: b.id, to: b.to });
      }
      return out;
    }
  };

  var API = { attackMap: attackMap, counts: counts, strikesFrom: strikesFrom, piece: piece, scoreCands: scoreCands, beat: beat,
    deploy: deploy, deployList: deployList, threats: threats, urgency: urgency, goalDist: goalDist, policies: policies, val: val,
    see: see, threatOn: threatOn, hanging: hanging, attackersB: attackersB, cv: cv, bestOrder: bestOrder,
    /** V7: there are no tower shots any more — kept for old callers */
    bestShot: function () { return null; }, shots: function () { return []; } };
  if (BC.ai) BC.ai.siege = API;
  return { aisiege: API };
});
