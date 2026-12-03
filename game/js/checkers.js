/* TIMURAJI · Battle Chess — checkers.js (BC.checkers)
 * V6 Russian draughts (docs/V6-hub.md §7). Pure rules + AI, no DOM, deterministic with a seed, loads in Node.
 *
 * Board: 64 cells, index = r*8 + c (r = rank − 1, c = file − 'a'); play happens on dark squares ((r + c) even, so a1 is
 * dark). Cell values: 1 white man, 2 white king, −1 black man, −2 black king, 0 empty. White sits on ranks 1–3 and moves first.
 *
 * Rules (Russian draughts):
 *  • men step diagonally forward; men CAPTURE forward AND backward; capturing is MANDATORY;
 *  • a capture continues while possible (multi-jump) and the player may pick ANY capturing line (not the longest);
 *  • kings fly: they move any distance and capture a piece at distance, landing on any empty square beyond it — if some
 *    landing squares allow the capture to continue, the king must pick one of those;
 *  • a man reaching the far rank during a capture is crowned at once and continues capturing as a king;
 *  • Turkish strike: captured pieces leave the board only after the whole move, so they can't be jumped twice and they block;
 *  • a side with no legal move (or no pieces) loses;
 *  • draw: 15 consecutive moves by EACH side (30 plies) made only with kings and without a capture, or the same
 *    position (with the same side to move) for the third time.
 * Move: { from, to, path:[from, …landing squares], caps:[captured indices in order], promote, king } (indices). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var N = 8, DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  var KING_RUN_DRAW = 30;          // plies: 15 king-only, capture-free moves by each side
  var FILES = 'abcdefgh';

  function sqToIdx(sq) {
    var c = String(sq).charCodeAt(0) - 97, r = parseInt(String(sq).slice(1), 10) - 1;
    return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : -1;
  }
  function idxToSq(i) { return FILES[i % N] + (Math.floor(i / N) + 1); }
  function dark(i) { return ((i % N) + Math.floor(i / N)) % 2 === 0; }
  function sgn(side) { return side === 'w' ? 1 : -1; }
  function other(side) { return side === 'w' ? 'b' : 'w'; }
  function key(board, turn) { return turn + board.join(','); }

  // ------------------------------------------------------------------ setup
  function initialBoard() {
    var b = new Array(64).fill(0);
    for (var i = 0; i < 64; i++) {
      if (!dark(i)) continue;
      var r = Math.floor(i / N);
      if (r <= 2) b[i] = 1; else if (r >= 5) b[i] = -1;
    }
    return b;
  }
  function makeState(board, turn, seed) {
    var st = { board: board, turn: turn || 'w', ply: 0, kingRun: 0, rep: {}, over: null, seed: (seed >>> 0) || 1, last: null };
    st.rep[key(board, st.turn)] = 1;
    st.over = gameOver(st);
    return st;
  }
  function newGame(opts) { opts = opts || {}; return makeState(initialBoard(), 'w', opts.seed); }
  /** a known position: { w:['c3'], wk:['a1'], b:['d4'], bk:[], turn:'w' } */
  function fromPosition(pos, seed) {
    var b = new Array(64).fill(0);
    [['w', 1], ['wk', 2], ['b', -1], ['bk', -2]].forEach(function (p) {
      (pos[p[0]] || []).forEach(function (sq) {
        var i = sqToIdx(sq);
        if (i < 0 || !dark(i)) throw new Error('checkers: ' + sq + ' is not a dark square');
        b[i] = p[1];
      });
    });
    return makeState(b, pos.turn || 'w', seed);
  }
  function clone(st) {
    return { board: st.board.slice(), turn: st.turn, ply: st.ply, kingRun: st.kingRun, rep: Object.assign({}, st.rep),
      over: st.over ? Object.assign({}, st.over) : null, seed: st.seed, last: st.last };
  }

  // ------------------------------------------------------------------ move generation
  function step(i, d) {
    var c = (i % N) + d[1], r = Math.floor(i / N) + d[0];
    return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : -1;
  }
  function promoRow(s) { return s > 0 ? N - 1 : 0; }

  /** all capture sequences for the piece on `from` (board unchanged; the mover is lifted off `from` during the search) */
  function capturesFrom(board, from) {
    var v = board[from], s = v > 0 ? 1 : -1, out = [];
    var b = board.slice(); b[from] = 0;
    var taken = {};
    function enemy(x) { return x !== 0 && (x > 0 ? 1 : -1) !== s; }
    /** jump options from `at` (king or man): [{ cap, lands:[…] }] */
    function jumps(at, king) {
      var res = [];
      DIRS.forEach(function (d) {
        var p = step(at, d);
        if (king) while (p >= 0 && b[p] === 0) p = step(p, d);
        if (p < 0 || !enemy(b[p]) || taken[p]) return;
        var lands = [], q = step(p, d);
        while (q >= 0 && b[q] === 0) { lands.push(q); if (!king) break; q = step(q, d); }
        if (lands.length) res.push({ cap: p, lands: lands });
      });
      return res;
    }
    function dfs(at, king, path, caps) {
      var opts = jumps(at, king);
      if (!opts.length) {
        if (caps.length) out.push({ from: from, to: at, path: path.slice(), caps: caps.slice(), promote: king && Math.abs(v) === 1, king: Math.abs(v) === 2 });
        return;
      }
      opts.forEach(function (o) {
        taken[o.cap] = true;
        var lands = o.lands.map(function (L) {
          var k2 = king || Math.floor(L / N) === promoRow(s);
          return { L: L, k: k2, more: jumps(L, k2).length > 0 };
        });
        var cont = lands.filter(function (x) { return x.more; });
        (cont.length ? cont : lands).forEach(function (x) {
          path.push(x.L); caps.push(o.cap);
          dfs(x.L, x.k, path, caps);
          path.pop(); caps.pop();
        });
        taken[o.cap] = false;
      });
    }
    dfs(from, Math.abs(v) === 2, [from], []);
    return out;
  }
  function quietFrom(board, from) {
    var v = board[from], s = v > 0 ? 1 : -1, king = Math.abs(v) === 2, out = [];
    DIRS.forEach(function (d) {
      if (!king && d[0] !== s) return;
      var p = step(from, d);
      while (p >= 0 && board[p] === 0) {
        out.push({ from: from, to: p, path: [from, p], caps: [], promote: !king && Math.floor(p / N) === promoRow(s), king: king });
        if (!king) break;
        p = step(p, d);
      }
    });
    return out;
  }
  function movesFor(board, side) {
    var s = sgn(side), caps = [], quiet = [];
    for (var i = 0; i < 64; i++) {
      var v = board[i];
      if (!v || (v > 0 ? 1 : -1) !== s) continue;
      var c = capturesFrom(board, i);
      if (c.length) caps.push.apply(caps, c);
      else if (!caps.length) quiet.push.apply(quiet, quietFrom(board, i));
    }
    return caps.length ? caps : quiet;
  }
  function legalMoves(st) { return st.over ? [] : movesFor(st.board, st.turn); }
  function mustCapture(st) { var m = legalMoves(st); return m.length > 0 && m[0].caps.length > 0; }
  /** squares of pieces that can move (for highlights) */
  function movable(st) {
    var seen = {}, out = [];
    legalMoves(st).forEach(function (m) { if (!seen[m.from]) { seen[m.from] = true; out.push(m.from); } });
    return out;
  }
  function sameMove(a, b) { return a.from === b.from && a.to === b.to && a.path.join() === b.path.join() && a.caps.join() === b.caps.join(); }

  // ------------------------------------------------------------------ apply
  function applyBoard(board, m) {
    var b = board.slice(), v = b[m.from];
    b[m.from] = 0;
    m.caps.forEach(function (c) { b[c] = 0; });     // Turkish strike: removed after the whole sequence
    b[m.to] = m.promote ? (v > 0 ? 2 : -2) : v;
    return b;
  }
  function gameOver(st) {
    if (!movesFor(st.board, st.turn).length) return { winner: other(st.turn), reason: 'no-moves' };
    if (st.kingRun >= KING_RUN_DRAW) return { winner: null, reason: 'kings15' };
    if ((st.rep[key(st.board, st.turn)] || 0) >= 3) return { winner: null, reason: 'repetition' };
    return null;
  }
  function apply(st, move) {
    if (st.over) throw new Error('checkers: game over');
    var legal = legalMoves(st).filter(function (m) { return sameMove(m, move); })[0];
    if (!legal) throw new Error('checkers: illegal move ' + JSON.stringify(move && move.path));
    var s = clone(st);
    s.board = applyBoard(st.board, legal);
    s.kingRun = legal.king && !legal.caps.length ? st.kingRun + 1 : 0;
    s.turn = other(st.turn); s.ply = st.ply + 1; s.last = legal;
    var k = key(s.board, s.turn);
    s.rep[k] = (s.rep[k] || 0) + 1;
    s.over = gameOver(s);
    return s;
  }
  function count(st) {
    var o = { w: 0, wk: 0, b: 0, bk: 0 };
    st.board.forEach(function (v) { if (v === 1) o.w++; else if (v === 2) o.wk++; else if (v === -1) o.b++; else if (v === -2) o.bk++; });
    return o;
  }

  // ------------------------------------------------------------------ AI: alpha-beta negamax + capture extension + seeded noise
  var LEVELS = {
    easy:   { depth: 2, noise: 90 },
    normal: { depth: 4, noise: 22 },
    hard:   { depth: 6, noise: 3 }
  };
  var MAN = 100, KING = 320, WIN = 100000;
  function evalWhite(b) {
    var sc = 0, wm = 0, bm = 0;
    for (var i = 0; i < 64; i++) {
      var v = b[i]; if (!v) continue;
      var r = Math.floor(i / N), c = i % N, center = (c >= 2 && c <= 5 && r >= 2 && r <= 5) ? 6 : 0;
      if (v === 1) { wm++; sc += MAN + r * 5 + (r >= 5 ? 10 : 0) + center + (r === 0 ? 8 : 0) + ((c === 0 || c === 7) ? -4 : 0); }
      else if (v === -1) { bm++; sc -= MAN + (7 - r) * 5 + (r <= 2 ? 10 : 0) + center + (r === 7 ? 8 : 0) + ((c === 0 || c === 7) ? -4 : 0); }
      else if (v === 2) sc += KING + (r === c || r + c === 7 ? 14 : 0);     // kings love the long diagonals
      else sc -= KING + (r === c || r + c === 7 ? 14 : 0);
    }
    return sc;
  }
  function dedupe(moves) {
    var seen = {}, out = [];
    moves.forEach(function (m) { var k = m.from + ':' + m.to + ':' + m.caps.slice().sort().join(','); if (!seen[k]) { seen[k] = true; out.push(m); } });
    return out;
  }
  function negamax(b, side, depth, alpha, beta, ext, ctx) {
    ctx.nodes++;
    var moves = movesFor(b, side);
    if (!moves.length) return -WIN + ctx.ply0;
    var capt = moves[0].caps.length > 0;
    if (depth <= 0 && (!capt || ext <= 0)) return sgn(side) * evalWhite(b);
    if (depth <= 0) ext--;
    moves = dedupe(moves);
    moves.sort(function (x, y) { return y.caps.length - x.caps.length || (y.promote ? 1 : 0) - (x.promote ? 1 : 0); });
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      ctx.ply0++;
      var v = -negamax(applyBoard(b, moves[i]), other(side), depth - 1, -beta, -alpha, ext, ctx);
      ctx.ply0--;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  /** pick a legal move for st.turn. opts: { difficulty:'easy'|'normal'|'hard', seed } — same inputs ⇒ same move */
  function chooseMove(st, opts) {
    opts = opts || {};
    var lv = LEVELS[opts.difficulty] || LEVELS.normal;
    var legal = legalMoves(st);
    if (!legal.length) return null;
    if (legal.length === 1) return legal[0];
    var rnd = mulberry32(((opts.seed != null ? opts.seed : st.seed) ^ Math.imul(st.ply + 1, 0x9E3779B1)) >>> 0);
    var ctx = { nodes: 0, ply0: 0 }, best = null, bestV = -Infinity;
    var cands = dedupe(legal);
    cands.forEach(function (m) {
      ctx.ply0 = 1;
      var v = -negamax(applyBoard(st.board, m), other(st.turn), lv.depth - 1, -Infinity, Infinity, 6, ctx);
      v += (rnd() * 2 - 1) * lv.noise;
      if (v > bestV) { bestV = v; best = m; }
    });
    return best;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  return { checkers: {
    N: N, KING_RUN_DRAW: KING_RUN_DRAW, LEVELS: LEVELS,
    newGame: newGame, fromPosition: fromPosition, initialBoard: initialBoard, clone: clone,
    legalMoves: legalMoves, mustCapture: mustCapture, movable: movable, sameMove: sameMove, apply: apply, count: count,
    chooseMove: chooseMove, evaluate: evalWhite, sqToIdx: sqToIdx, idxToSq: idxToSq, dark: dark, other: other
  } };
});
