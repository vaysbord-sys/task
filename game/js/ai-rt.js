/* TIMURAJI · Battle Chess — ai-rt.js (BC.ai.rt): the brains of the real-time «Автобитва» (V5, js/rt.js).
 *   piece(rs, id, level, cands, o) → {act, score} | null (hold)  one ply, ~0.1–0.4 ms: exact engine odds, a cached attack map
 *   cards(rs, side, level) → {card, sq?, targetId?, score, urgent?} | null   the AI's card play (§5); reads ONLY public info:
 *                              the board, its own hand, its own elixir, the clock (a test proxies the rest and throws)
 *   attackersOf(s, side, i)    how many of `side`'s pieces could strike square index i (pseudo: statuses but bound ignored)
 *   dropSquare(rs, side, cls)  the best legal drop square (the leak guard and the AI)
 *   policies {handsOff, good, realistic, spam}   sim players for tests/v5-rt-balance (run(cfg, policies))
 * Levels: 'auto' (the human's autopilot: top-2 random 10 %), rookie (±0.35 noise, 10 % of holds become a step), veteran (±0.12),
 * warlord (exact). Noise comes from RNG.hash32 keyed by (seed ^ 0x5254, tick, side, k): no hidden stream, so replays agree. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './i18n.js', './rng.js', './data.js', './engine.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* optional */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function E() { return BC.engine; }
  function D() { return BC.data; }
  function R() { return BC.data.RT_V5; }
  var RT_ = null;
  function RT() {
    if (BC.rt) return BC.rt;
    if (RT_) return RT_;
    if (typeof require === 'function') { try { RT_ = require('./rt.js').rt; } catch (e) { RT_ = null; } }
    return RT_;
  }
  function other(x) { return x === 'p1' ? 'p2' : 'p1'; }
  var KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  var K8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  var DG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], OR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function sqI(s, sq) { return BC.util.sqToIdx(sq, s.size); }
  function sqN(s, i) { return BC.util.idxToSq(i, s.size); }
  function findI(s, id) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return i; } return -1; }
  function kingI(s, side) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.cls === 'K' && p.side === side) return i; } return -1; }
  function cheb(s, a, b) { var N = s.size; return Math.max(Math.abs(a % N - b % N), Math.abs(Math.floor(a / N) - Math.floor(b / N))); }
  function val(p) { var CM = D().COMBAT_M3; return (CM.VALUE[p.cls] || 0) + 0.5 * ((p.m3 && p.m3.rank) || 0); }
  function rnd(rs, side, k) { return BC.rng.hash32((rs.cfg.seed ^ 0x5254) >>> 0, (rs.tick * 64 + k) >>> 0, side === 'p1' ? 1 : 2) / 4294967296; }

  // ---------------------------------------------------------------- the attack map (cached per state object)
  var MAPS = typeof WeakMap === 'function' ? new WeakMap() : null;
  /** {p1:[n per square], p2:[…]}: how many pieces of each side could strike each square (sliders stop at the first piece and
   *  count its square: a guard counts as a defender). Bishops reach BISHOP.range; bound pieces strike nothing. */
  function maps(s) {
    var m = MAPS && MAPS.get(s);
    if (m) return m;
    var N = s.size, n = N * N, out = { p1: new Array(n).fill(0), p2: new Array(n).fill(0) }, br = (R().BISHOP && R().BISHOP.range) || 3;
    for (var i = 0; i < n; i++) {
      var p = s.board[i];
      if (!p || p.npc || (p.m3 && p.m3.st.bound)) continue;
      var A = out[p.side], c = i % N, r = (i - c) / N;
      var add = function (cc, rr) { if (cc >= 0 && rr >= 0 && cc < N && rr < N) A[rr * N + cc]++; };
      if (p.cls === 'P') { var dir = p.side === 'p1' ? 1 : -1; add(c - 1, r + dir); add(c + 1, r + dir); }
      else if (p.cls === 'N') KN.forEach(function (d) { add(c + d[0], r + d[1]); });
      else if (p.cls === 'K') K8.forEach(function (d) { add(c + d[0], r + d[1]); });
      else {
        var dirs = p.cls === 'B' ? DG : (p.cls === 'R' ? OR : K8), lim = p.cls === 'B' ? br : 8;
        for (var d = 0; d < dirs.length; d++) for (var k = 1; k <= lim; k++) {
          var cc = c + dirs[d][0] * k, rr = r + dirs[d][1] * k;
          if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
          A[rr * N + cc]++;
          if (s.board[rr * N + cc]) break;
        }
      }
    }
    if (MAPS) MAPS.set(s, out);
    return out;
  }
  function attackersOf(s, side, i) { return maps(s)[side][i] || 0; }
  /** does the piece on index a reach square index b (pseudo-attack, same rules as the map)? */
  function covers(s, a, b) {
    var p = s.board[a]; if (!p) return false;
    var N = s.size, dc = b % N - a % N, dr = Math.floor(b / N) - Math.floor(a / N), ad = Math.max(Math.abs(dc), Math.abs(dr));
    if (ad === 0) return false;
    if (p.cls === 'P') return Math.abs(dc) === 1 && dr === (p.side === 'p1' ? 1 : -1);
    if (p.cls === 'N') return (Math.abs(dc) === 1 && Math.abs(dr) === 2) || (Math.abs(dc) === 2 && Math.abs(dr) === 1);
    if (p.cls === 'K') return ad === 1;
    var diag = Math.abs(dc) === Math.abs(dr), orth = dc === 0 || dr === 0;
    if (p.cls === 'B' && (!diag || ad > ((R().BISHOP && R().BISHOP.range) || 3))) return false;
    if (p.cls === 'R' && !orth) return false;
    if (p.cls === 'Q' && !diag && !orth) return false;
    var sc = Math.sign(dc), sr = Math.sign(dr);
    for (var k = 1; k < ad; k++) if (s.board[a + (sr * k) * N + sc * k]) return false;
    return true;
  }
  /** can the piece on a strike piece on b now (the rt legality, statuses honoured)? */
  function canStrike(s, a, b) {
    var sq = sqN(s, b);
    return E().rt.targets(s, a).some(function (m) { return m.type === 'attack' && m.to === sq; });
  }

  // ---------------------------------------------------------------- the piece brain
  function nearestEnemy(s, side, i, foes) {
    var best = 99;
    for (var k = 0; k < foes.length; k++) { var d = cheb(s, i, foes[k]); if (d < best) best = d; }
    return best;
  }
  function risk(M, side, opp, i, selfCover) {
    var a = M[opp][i]; if (!a) return 0;
    var d = M[side][i] - (selfCover ? 1 : 0);
    return d <= 0 ? 1 : (a > d ? 0.5 : 0.15);
  }
  function volleyFrom(s, side, i) {
    var N = s.size, c = i % N, r = (i - c) / N, br = (R().BISHOP && R().BISHOP.range) || 3;
    for (var d = 0; d < 4; d++) for (var k = 1; k <= br; k++) {
      var cc = c + DG[d][0] * k, rr = r + DG[d][1] * k;
      if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
      var q = s.board[rr * N + cc];
      if (q) { if (q.side !== side && k >= 2) return true; break; }
    }
    return false;
  }
  var NOISE = { auto: 0, rookie: 0.35, veteran: 0.12, warlord: 0 };
  /** urgency(rs, side) → 0..1: how hard the side must push now. All of overtime = 1 (any kill wins); the last URGENCY.leftMs
   *  of normal time while level or behind = 0.5 → 1; a board with no fight anywhere for stallMs ramps up to 0.6 over
   *  stallRampMs (no more minute-long standoffs). Public information only (the clock, the score, the board). */
  function urgency(rs, side) {
    var X = R(), U = X.URGENCY;
    if (!U || rs.t <= 0) return 0;
    if (rs.phase === 'ot') return 1;
    var u = 0, left = X.CLOCK.ms - rs.t, opp = other(side);
    if (left <= U.leftMs && rs.score[side] <= rs.score[opp]) u = 0.5 + 0.5 * Math.max(0, Math.min(1, 1 - left / U.leftMs));
    var idle = rs.t - (rs.lastClash || 0);
    if (U.stallMs && idle > U.stallMs) u = Math.max(u, 0.6 * Math.min(1, (idle - U.stallMs) / (U.stallRampMs || 15000)));
    return u;
  }
  function piece(rs, id, level, cands, o) {
    o = o || {};
    var s = rs.s, X = R(), i = findI(s, id);
    if (i < 0 || !cands || !cands.length) return null;
    var p = s.board[i], side = p.side, opp = other(side), M = maps(s), N = s.size, t = rs.t;
    var bf = rs.buffs[side], charge = bf.charge > t, huntId = bf.hunt && bf.hunt.until > t ? bf.hunt.id : null, wall = bf.wall > t;
    var pull = wall && bf.wallPull.indexOf(id) >= 0;
    var ki = kingI(s, side), kAdj = 0, foes = [];
    for (var j = 0; j < s.board.length; j++) {
      var q = s.board[j]; if (!q) continue;
      if (q.side === opp) foes.push(j);
      else if (q.side === side && q.cls !== 'K' && ki >= 0 && cheb(s, j, ki) === 1) kAdj++;
    }
    var guardNeed = ki >= 0 && p.cls !== 'K' && kAdj < X.KING.guardMin;
    var V = val(p), dNow = nearestEnemy(s, side, i, foes), rNow = side === 'p1' ? Math.floor(i / N) : N - 1 - Math.floor(i / N);
    var armed = !!(p.m3 && p.m3.rtSuper), noise = NOISE[level] || 0;
    var u = urgency(rs, side), rk = 1 - 0.75 * u, ek = kingI(s, opp);
    var scored = [];
    for (var k = 0; k < cands.length; k++) {
      var a = cands[k], d = sqI(s, a.to), sc = null;
      if (a.type === 'attack') {
        var df = s.board[d]; if (!df) continue;
        var od = E().odds(s, a.from, a.to, { super: armed, skill2: a.ranged ? 'volley' : null });
        if (!od) continue;
        var pKO = od.ko, pW = od.wound, pBF = od.backfire, pLand = pKO + pW;
        // a King strikes only at full ❤, with a near-sure blow and nobody to answer (no royal suicides)
        if (p.cls === 'K' && (p.hp < Math.max(2, p.maxHp || 2) || pLand < (X.KING.attackMin || 0.85) || M[opp][d] > 0)) continue;
        if (df.cls === 'K') { sc = 6 * pLand; if (df.hp <= 1) sc += 100 * pLand; sc += 3 * u * pLand; }
        else sc = pKO * val(df) + pW * 0.4 * val(df) + 2 * u * pKO;
        sc -= pBF * 0.5 * V * rk;
        if (!a.ranged) { var ex = Math.max(0, M[opp][d] - 0.5 * (M[side][d] - (covers(s, i, d) ? 1 : 0))); sc -= ex * 0.5 * V * pKO * rk; }
        if (huntId && df.id === huntId) sc += 3;
        if (wall && ki >= 0 && covers(s, d, ki)) sc += 2;
        if (armed && val(df) >= 3) sc += 1;
        if (o.hold) sc += 0.2;
      } else {
        if (o.hold) continue;
        if (p.cls === 'K') {
          if (wall) continue;
          var aNow = M[opp][i], aTo = M[opp][d];
          if (aTo >= 2 || aNow === 0 || aTo >= aNow) continue;
          sc = 1.5 * (aNow - aTo) + 0.5;
        } else {
          var dD = nearestEnemy(s, side, d, foes), rTo = side === 'p1' ? Math.floor(d / N) : N - 1 - Math.floor(d / N);
          sc = (0.6 + 0.6 * u) * Math.max(-2, Math.min(2, dNow - dD)) + (rTo > rNow ? 0.15 : 0);
          if (u && ek >= 0) sc += 0.5 * u * Math.max(-2, Math.min(2, cheb(s, i, ek) - cheb(s, d, ek)));
          sc -= 0.5 * V * risk(M, side, opp, d, covers(s, i, d)) * rk;
          sc += 0.4 * V * risk(M, side, opp, i, false);
          if (guardNeed) { if (cheb(s, d, ki) === 1) sc += 3; else if (cheb(s, i, ki) === 1) sc -= 3; }
          if (pull) sc += cheb(s, d, ki) === 1 ? 3 : (cheb(s, d, ki) < cheb(s, i, ki) ? 1 : -1);
          if (p.cls === 'P') {
            if (charge) sc += rTo > rNow ? 0.5 : 0;
            else if (rTo >= 4) {
              var open = true, dir = side === 'p1' ? 1 : -1, c0 = d % N;
              for (var rr = Math.floor(d / N) + dir; rr >= 0 && rr < N; rr += dir) if (s.board[rr * N + c0]) { open = false; break; }
              if (!open) sc -= 1.0;
            }
          } else if (p.cls === 'N') {
            if (rTo >= N - 2) sc += 0.5;
            else if (KN.some(function (dd) { var cc = d % N + dd[0], r2 = Math.floor(d / N) + dd[1]; if (cc < 0 || r2 < 0 || cc >= N || r2 >= N) return false; var w = s.board[r2 * N + cc]; return w && w.side === opp && w.hp < w.maxHp; })) sc += 0.5;
          } else if (p.cls === 'B') {
            sc += volleyFrom(s, side, d) ? 0.4 : -0.2;
            if (volleyFrom(s, side, i)) sc -= 0.4;
          } else if (p.cls === 'R') {
            var own = false;
            for (var r3 = 0; r3 < N; r3++) { var w2 = s.board[r3 * N + d % N]; if (w2 && w2.side === side && w2.cls === 'P') { own = true; break; } }
            if (!own) sc += 0.3;
          } else if (p.cls === 'Q') {
            if (M[opp][d] >= 2) sc -= 5 * rk;
          }
        }
      }
      if (sc == null) continue;
      if (noise) sc += (rnd(rs, side, k) * 2 - 1) * noise;
      scored.push({ act: a, score: sc });
    }
    scored.sort(function (x, y) { return (y.score - x.score) || (x.act.to < y.act.to ? -1 : 1); });
    var best = scored[0] || null;
    if (best && level === 'auto' && !o.quiet && scored[1] && scored[1].score >= X.IDLE.min && rnd(rs, side, 61) < 0.1) best = scored[1];
    if (!best || best.score < X.IDLE.min) {
      if (level === 'rookie' && !o.quiet && !o.hold && rnd(rs, side, 62) < 0.1) {
        var steps = cands.filter(function (x) { return x.type === 'move' && p.cls !== 'K'; });
        if (steps.length) return { act: steps[Math.floor(rnd(rs, side, 63) * steps.length)], score: 0 };
      }
      return null;
    }
    return best;
  }

  // ---------------------------------------------------------------- the card brain (§5): public information only
  function cardsIn(rs, side) { return rs.hand[side].slice(0, R().HAND); }
  function myElixir(rs, side) { var X = R().ELIXIR; return Math.min(X.max, Math.floor(rs.elix[side] / X.regenMs)); }
  function strikersOn(s, side, ti) {
    var n = [], sq = sqN(s, ti);
    for (var i = 0; i < s.board.length; i++) {
      var p = s.board[i];
      if (!p || p.side !== side) continue;
      if (E().rt.targets(s, i).some(function (m) { return m.type === 'attack' && m.to === sq; })) n.push(i);
    }
    return n;
  }
  function inGrace(rs, p) { return p.cls === 'K' && rs.grace[p.side] > rs.t; }
  /** the best centre of an area / plus spell for `side` → {sq, score, n} */
  function bestArea(rs, side, card, scoreFn) {
    var s = rs.s, best = null, list = RT().cardTargets(rs, side, card).list;
    list.forEach(function (sq) {
      var tg = E().rt.spellTargets(s, side, card, sq).map(function (x) { return sqI(s, x); });
      var sc = scoreFn(tg, sq);
      if (sc != null && (!best || sc > best.score)) best = { sq: sq, score: sc, n: tg.length };
    });
    return best;
  }
  function dropSquare(rs, side, cls, near) {
    var s = rs.s, M = maps(s), N = s.size, opp = other(side), list = RT().cardTargets(rs, side, D().RT_CARDS[{ P: 'pawn', N: 'knight', R: 'rook', Q: 'queen' }[cls] || 'pawn'].id).list;
    var best = null, bs = -1e9;
    list.forEach(function (sq) {
      var i = sqI(s, sq), r = side === 'p1' ? Math.floor(i / N) : N - 1 - Math.floor(i / N), c = i % N;
      var sc = -1.0 * (M[opp][i] > M[side][i] ? 1 : (M[opp][i] ? 0.4 : 0));
      sc += near != null ? -0.6 * cheb(s, i, near) : (cls === 'P' ? (r === 2 ? 0.5 : r === 3 ? 0.3 : 0) : (r >= 1 && r <= 2 ? 0.3 : 0));
      var facing = false;
      for (var r2 = 0; r2 < N; r2++) { var q = s.board[r2 * N + c]; if (q && q.side === opp) { facing = true; break; } }
      if (facing) sc += 0.4;
      if (cls === 'R') { for (var r3 = 0; r3 < N; r3++) { var w = s.board[r3 * N + c]; if (w && w.side === opp && (w.cls === 'R' || w.cls === 'Q')) { sc += 0.5; break; } } }
      sc -= Math.abs(c - 3.5) * 0.05;
      if (sc > bs) { bs = sc; best = sq; }
    });
    return best;
  }
  function cards(rs, side, level) {
    var s = rs.s, X = R(), C = D().RT_CARDS, opp = other(side), t = rs.t;
    var hand = cardsIn(rs, side), el = myElixir(rs, side), L = X.AI[level] || X.AI.veteran;
    var can = function (inp) { inp.side = side; inp.kind = 'card'; return hand.indexOf(inp.card) >= 0 && C[inp.card].cost <= el && !RT().validate(rs, inp); };
    var rookie = level === 'rookie', warlord = level === 'warlord';
    var ki = kingI(s, side), ek = kingI(s, opp), K = ki >= 0 ? s.board[ki] : null, EK = ek >= 0 ? s.board[ek] : null;
    var opts = [];
    var push = function (inp, score, tag) { if (can(inp)) opts.push({ card: inp.card, sq: inp.sq || null, targetId: inp.targetId || null, score: score, tag: tag }); };
    // 1. emergency
    if (K) {
      var kAtt = strikersOn(s, opp, ki);
      if (kAtt.length >= 2 || (K.hp <= 1 && kAtt.length >= 1)) {
        var em = [];
        if (can({ card: 'wall' })) em.push({ card: 'wall', score: 9 });
        var bnd = bestArea(rs, side, 'bind', function (tg) { var n = tg.filter(function (x) { return kAtt.indexOf(x) >= 0; }).length; return n ? n : null; });
        if (bnd && can({ card: 'bind', sq: bnd.sq })) em.push({ card: 'bind', sq: bnd.sq, score: 8 });
        var fb = bestArea(rs, side, 'fireball', function (tg) { return tg.some(function (x) { return kAtt.indexOf(x) >= 0 && s.board[x].hp <= 1; }) ? 1 : null; });
        if (fb && can({ card: 'fireball', sq: fb.sq })) em.push({ card: 'fireball', sq: fb.sq, score: 7 });
        var pd = dropSquare(rs, side, 'P', ki);
        if (pd && cheb(s, sqI(s, pd), ki) === 1 && can({ card: 'pawn', sq: pd })) em.push({ card: 'pawn', sq: pd, score: 6 });
        if (em.length) return Object.assign(em[0], { urgent: true });
      }
    }
    // 2. finish: the enemy King at 1 ❤, out of grace, ≥ 2 of ours can reach him → Hunt (warlord: Bind his guards first)
    if (!rookie && EK && EK.hp <= 1 && !inGrace(rs, EK)) {
      var reach = strikersOn(s, side, ek);
      if (reach.length >= 2 || (reach.length >= 1 && warlord)) {
        if (warlord) { var gb = bestArea(rs, side, 'bind', function (tg) { return tg.length >= 2 ? tg.length : null; }); if (gb && el >= 6 && can({ card: 'bind', sq: gb.sq })) return { card: 'bind', sq: gb.sq, score: 6, urgent: true }; }
        if (can({ card: 'hunt', targetId: EK.id }) && !(rs.buffs[side].hunt && rs.buffs[side].hunt.until > t)) return { card: 'hunt', targetId: EK.id, score: 7, urgent: true };
      }
    }
    // 3. value kill: Fireball on 1-❤ pieces (HP removed + 4 per kill + 2 for a Queen / Rook)
    var fbest = bestArea(rs, side, 'fireball', function (tg) {
      var sc = 0, kill = false;
      tg.forEach(function (x) { var q = s.board[x]; sc += 1; if (q.hp <= 1) { sc += 4; kill = true; if (q.cls === 'Q' || q.cls === 'R') sc += 2; } });
      return kill ? sc : (tg.length >= 3 ? tg.length * 0.6 : null);
    });
    if (fbest) push({ card: 'fireball', sq: fbest.sq }, fbest.score * 0.5, 'value');
    {
      // 4. area
      var need = rookie ? 4 : 3;
      var vb = bestArea(rs, side, 'volley', function (tg) { return tg.length >= need ? tg.length * 0.65 : null; });
      if (vb) {
        var vsq = vb.sq;
        if (rookie && rnd(rs, side, 71) < 0.3) { var vi = sqI(s, vsq), cc = vi % 8 + (rnd(rs, side, 72) < 0.5 ? -1 : 1); if (cc >= 1 && cc <= 6) vsq = sqN(s, Math.floor(vi / 8) * 8 + cc); }
        push({ card: 'volley', sq: vsq }, vb.score, 'area');
      }
      if (!rookie) {
        var hb = bestArea(rs, side, 'heal', function (tg) { if (tg.length < 3) return null; var near = ki >= 0 && tg.some(function (x) { return cheb(s, x, ki) <= 1; }); return tg.length * 0.6 * (near ? 1.5 : 1); });
        if (hb) push({ card: 'heal', sq: hb.sq }, hb.score, 'area');
        var bb = bestArea(rs, side, 'bind', function (tg) {
          var sc = 0;
          tg.forEach(function (x) { var hit = E().rt.targets(s, x).some(function (m) { return m.type === 'attack'; }); if (hit) sc += 1.2 * (ki >= 0 && covers(s, x, ki) ? 2 : 1); });
          return sc >= 1.2 ? sc : null;
        });
        if (bb) push({ card: 'bind', sq: bb.sq }, bb.score, 'area');
      }
    }
    // 5. tempo: Charge with ≥ 4 pawns that can advance or strike; Super on a piece with a good shot at a big target
    if (!rookie) {
      var pawns = 0;
      s.board.forEach(function (q, i) { if (q && q.side === side && q.cls === 'P' && E().rt.targets(s, i).length) pawns++; });
      if (pawns >= 4 && el >= 6) push({ card: 'charge' }, 1.6 + 0.1 * pawns, 'tempo');
      if (hand.indexOf('super') >= 0) {
        var sb = null;
        s.board.forEach(function (q, i) {
          if (!q || q.side !== side || q.cls === 'K' || (q.m3 && q.m3.rtSuper)) return;
          E().rt.targets(s, i).forEach(function (m) {
            if (m.type !== 'attack') return;
            var df = s.board[sqI(s, m.to)], od = E().odds(s, sqN(s, i), m.to, { super: true });
            if (od && od.ko + od.wound >= 0.5 && (val(df) >= 3 || df.cls === 'K')) { var sc = 1.2 + 0.3 * val(df); if (!sb || sc > sb.score) sb = { id: q.id, score: sc }; }
          });
        });
        if (sb) push({ card: 'super', targetId: sb.id }, sb.score, 'tempo');
      }
      // Hunt on a wounded big piece two of ours can reach
      var hb2 = null;
      s.board.forEach(function (q, i) {
        if (!q || q.side !== opp || inGrace(rs, q)) return;
        var n = strikersOn(s, side, i).length;
        if (n >= 2 && (q.hp < q.maxHp || val(q) >= 5)) { var sc = 0.8 + 0.25 * val(q) + (q.cls === 'K' ? 2 : 0); if (!hb2 || sc > hb2.score) hb2 = { id: q.id, score: sc }; }
      });
      if (hb2 && !(rs.buffs[side].hunt && rs.buffs[side].hunt.until > t)) push({ card: 'hunt', targetId: hb2.id }, hb2.score, 'tempo');
    }
    // 6. reinforce while under the army cap
    var reserve = rookie ? 0 : 3;
    ['pawn', 'knight', 'rook', 'queen'].forEach(function (id) {
      if (hand.indexOf(id) < 0) return;
      if (id === 'queen' && el < 8) return;
      if (el - C[id].cost < reserve && el < 9) return;
      var sq = dropSquare(rs, side, C[id].cls);
      if (sq) push({ card: id, sq: sq }, { pawn: 1.0, knight: 1.4, rook: 1.6, queen: 2.4 }[id], 'reinforce');
    });
    if (!opts.length) return el >= X.ELIXIR.max ? cycle(rs, side) : null;      // a full bar never sits on a clogged hand
    opts.sort(function (a, b) { return (b.score - a.score) || (a.card < b.card ? -1 : 1); });
    var pick = opts[0];
    if (rookie && opts.length > 1) pick = opts[Math.floor(rnd(rs, side, 73) * Math.min(3, opts.length))];
    if (el >= 9) return pick;                                         // 7. leak: always play at ≥ 9
    return pick.score >= L.threshold ? pick : null;
  }
  /** cycle(rs, side) → a legal play of ANY affordable card with its simplest useful target (drops on the best square, spells
   *  on the centre that touches most, Hunt on the most valuable reachable enemy, Super on the strongest piece, Wall / Charge
   *  as they are) — the full-bar fallback, so spells and orders cycle too. null only when no card in hand has a target. */
  function cycle(rs, side) {
    var s = rs.s, C = D().RT_CARDS, el = myElixir(rs, side), best = null;
    cardsIn(rs, side).forEach(function (id) {
      var c = C[id]; if (!c || c.cost > el) return;
      var tg = RT().cardTargets(rs, side, id);
      if (tg.reason) return;
      var inp = { side: side, kind: 'card', card: id }, sc = 1;
      if (c.type === 'drop') { var dq = dropSquare(rs, side, c.cls); if (!dq) return; inp.sq = dq; sc = 3 + 0.3 * c.cost; }
      else if (tg.kind === 'squares') { var b = bestArea(rs, side, id, function (t) { return t.length; }); if (!b) return; inp.sq = b.sq; sc = 1 + b.n; }
      else if (tg.kind === 'pieces') {
        var bp = null;
        tg.list.forEach(function (pid) { var i = findI(s, pid); if (i < 0) return; var q = s.board[i], v = val(q) + (id === 'hunt' && strikersOn(s, side, i).length ? 2 : 0); if (!bp || v > bp.v) bp = { id: pid, v: v }; });
        if (!bp) return; inp.targetId = bp.id; sc = 1.5;
      }
      if (RT().validate(rs, inp)) return;
      if (!best || sc > best.score) best = { card: id, sq: inp.sq || null, targetId: inp.targetId || null, score: sc, tag: 'cycle' };
    });
    return best;
  }
  /** the human's autopilot never plays cards except through rt's leak guard; this is the picker the AI and the policies use */

  // ---------------------------------------------------------------- sim policies (tests/v5-rt-balance)
  var policies = {
    handsOff: function () { return []; },
    /** the warlord card brain for the player (thinks every 600 ms), plus one manual attack order every 5 s on the best K.O. ≥ 60 % */
    good: function (rs, side) {
      var st = rs.pol[side], out = [];
      if (rs.phase === 'count') return out;
      if (st.nextCard == null || rs.t >= st.nextCard) {
        st.nextCard = rs.t + 600;
        var pk = cards(rs, side, 'warlord');
        if (pk) out.push({ kind: 'card', card: pk.card, sq: pk.sq, targetId: pk.targetId });
      }
      if (st.nextOrder == null || rs.t >= st.nextOrder) {
        st.nextOrder = rs.t + 2500;
        var s = rs.s, best = null;
        s.board.forEach(function (p, i) {
          if (!p || p.side !== side) return;
          E().rt.targets(s, i).forEach(function (m) {
            if (m.type !== 'attack') return;
            var od = E().odds(s, sqN(s, i), m.to, { skill2: m.ranged ? 'volley' : null });
            var df = s.board[sqI(s, m.to)];
            if (od && od.ko >= 0.5) { var sc = od.ko * val(df) + (df.cls === 'K' ? 10 : 0); if (!best || sc > best.sc) best = { id: p.id, to: m.to, sc: sc }; }
          });
        });
        if (best) out.push({ kind: 'order', id: best.id, to: best.to });
      }
      return out;
    },
    /** a realistic good human (the balance gate's "good play"): the Veteran card brain with ~1.2 s to decide plus 0.8 s to
     *  drag the card (no exact odds), and one tap-tap order every 4 s: strike the enemy King, else the most valuable piece any
     *  of ours can hit now (worth more than the striker risks) */
    realistic: function (rs, side) {
      var st = rs.pol[side], out = [];
      if (rs.phase === 'count') return out;
      if (st.pend && rs.t >= st.pend.at) { out.push(st.pend.inp); st.pend = null; }
      if (!st.pend && (st.next == null || rs.t >= st.next)) {
        st.next = rs.t + 1200;
        var pk = cards(rs, side, 'veteran');
        if (pk) st.pend = { at: rs.t + 800, inp: { kind: 'card', card: pk.card, sq: pk.sq, targetId: pk.targetId } };
      }
      if (st.nextO == null || rs.t >= st.nextO) {
        st.nextO = rs.t + 4000;
        var s = rs.s, CM = D().COMBAT_M3, best = null;
        s.board.forEach(function (p, i) {
          if (!p || p.side !== side) return;
          E().rt.targets(s, i).forEach(function (m) {
            if (m.type !== 'attack') return;
            var d = s.board[sqI(s, m.to)], sc = (d.cls === 'K' ? 20 : (CM.VALUE[d.cls] || 0)) - (CM.VALUE[p.cls] || 0) * 0.3;
            if (!best || sc > best.sc) best = { id: p.id, to: m.to, sc: sc };
          });
        });
        if (best) out.push({ kind: 'order', id: best.id, to: best.to });
      }
      return out;
    },
    /** plays the first affordable card at once, at a seeded random legal target */
    spam: function (rs, side) {
      if (rs.phase === 'count') return [];
      var hand = cardsIn(rs, side), el = myElixir(rs, side), C = D().RT_CARDS;
      for (var k = 0; k < hand.length; k++) {
        var id = hand[k]; if (C[id].cost > el) continue;
        var tg = RT().cardTargets(rs, side, id);
        if (tg.reason) continue;
        var inp = { kind: 'card', card: id };
        if (tg.kind === 'squares') inp.sq = tg.list[Math.floor(rnd(rs, side, 80 + k) * tg.list.length)];
        if (tg.kind === 'pieces') inp.targetId = tg.list[Math.floor(rnd(rs, side, 90 + k) * tg.list.length)];
        return [inp];
      }
      return [];
    }
  };

  var API = { piece: piece, cards: cards, cycle: cycle, urgency: urgency, attackersOf: attackersOf, maps: maps, covers: covers, canStrike: canStrike, dropSquare: dropSquare, policies: policies, val: val };
  if (BC.ai) BC.ai.rt = API;
  return { airt: API };
});
