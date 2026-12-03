/* v6-checkers.test.js — V6 Russian draughts (docs/V6-hub.md §7) from known positions: opening, mandatory capture,
 * men capture backward, multi-jump with a free choice of line, flying kings, the king's forced landing, promotion
 * mid-capture, Turkish strike, loss by no moves, both draw rules, purity, and an AI that always returns a legal move. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/checkers.js').checkers;
const sq = i => C.idxToSq(i);
const show = m => m.path.map(sq).join('-') + (m.caps.length ? ' x' + m.caps.map(sq).join(',') : '') + (m.promote ? ' =K' : '');
const moves = st => C.legalMoves(st).map(show).sort();
const find = (st, text) => { const m = C.legalMoves(st).find(x => show(x) === text); assert.ok(m, 'no move ' + text + ' in ' + moves(st)); return m; };

test('v6 checkers 1: the opening — 12 men each on dark squares, white moves first with 7 quiet moves', () => {
  const s = C.newGame({ seed: 1 });
  assert.deepEqual(C.count(s), { w: 12, wk: 0, b: 12, bk: 0 });
  s.board.forEach((v, i) => { if (v) assert.ok(C.dark(i), sq(i) + ' is dark'); });
  assert.equal(s.turn, 'w');
  assert.deepEqual(moves(s), ['a3-b4', 'c3-b4', 'c3-d4', 'e3-d4', 'e3-f4', 'g3-f4', 'g3-h4']);
  assert.ok(C.legalMoves(s).every(m => m.caps.length === 0));
});

test('v6 checkers 2: capture is mandatory — quiet moves vanish when any capture exists', () => {
  const s = C.fromPosition({ w: ['c3', 'g3'], b: ['d4'], turn: 'w' });
  assert.deepEqual(moves(s), ['c3-e5 xd4']);
  assert.equal(C.mustCapture(s), true);
  assert.deepEqual(C.movable(s).map(sq), ['c3']);
});

test('v6 checkers 3: men capture backward as well as forward', () => {
  const s = C.fromPosition({ w: ['d4'], b: ['c3', 'e5'], turn: 'w' });
  assert.deepEqual(moves(s), ['d4-b2 xc3', 'd4-f6 xe5']);
  const b = C.fromPosition({ b: ['e5'], w: ['f6'], turn: 'b' });        // black man captures toward its own home
  assert.deepEqual(moves(b), ['e5-g7 xf6']);
});

test('v6 checkers 4: multi-jump continues to the end and the player chooses ANY line (not the longest)', () => {
  const s = C.fromPosition({ w: ['c3'], b: ['d4', 'f6', 'b6', 'd6'], turn: 'w' });
  assert.deepEqual(moves(s), ['c3-e5-c7-a5 xd4,d6,b6', 'c3-e5-g7 xd4,f6']);
  const after = C.apply(s, find(s, 'c3-e5-g7 xd4,f6'));                 // the shorter line is legal
  assert.equal(after.board[C.sqToIdx('g7')], 1);
  assert.equal(after.board[C.sqToIdx('d4')], 0); assert.equal(after.board[C.sqToIdx('f6')], 0);
  assert.equal(after.board[C.sqToIdx('d6')], -1); assert.equal(after.board[C.sqToIdx('b6')], -1);
  assert.equal(after.turn, 'b');
});

test('v6 checkers 5: flying kings move and capture at distance, landing on any square beyond', () => {
  const q = C.fromPosition({ wk: ['a1'], b: ['h8'], turn: 'w' });
  assert.ok(moves(q).includes('a1-g7'), 'a king moves any distance');
  const s = C.fromPosition({ wk: ['a1'], b: ['d4'], turn: 'w' });
  assert.deepEqual(moves(s), ['a1-e5 xd4', 'a1-f6 xd4', 'a1-g7 xd4', 'a1-h8 xd4']);
  assert.ok(C.legalMoves(s).every(m => m.king && !m.promote));
  // two pieces in a row cannot be jumped: no capture, only the quiet step remains
  assert.deepEqual(moves(C.fromPosition({ wk: ['a1'], b: ['c3', 'd4'], turn: 'w' })), ['a1-b2']);
});

test('v6 checkers 6: a capturing king must land on a square from which the capture continues', () => {
  // a1 takes c3; landing d4 or e5 lets it take f6 next, so neither may stop there — the move goes on
  const s = C.fromPosition({ wk: ['a1'], b: ['c3', 'f6'], turn: 'w' });
  const ms = C.legalMoves(s);
  assert.ok(ms.length > 0 && ms.every(m => m.caps.length === 2), moves(s).join(' | '));
  // landing choice: b2... king e1 takes c3 → b4 or a5; only a5? no continuation → both legal
  const t = C.fromPosition({ wk: ['e1'], b: ['c3'], turn: 'w' });
  assert.deepEqual(moves(t), ['e1-a5 xc3', 'e1-b4 xc3']);
  // restricted landing: after h2 x f4 the king could land e5, d6, c7 or b8 — only d6 continues (x c5), so only d6 is legal
  const u = C.fromPosition({ wk: ['h2'], b: ['f4', 'c5'], turn: 'w' });
  assert.deepEqual(moves(u), ['h2-d6-a3 xf4,c5', 'h2-d6-b4 xf4,c5']);
});

test('v6 checkers 7: a man crowned during a capture continues capturing as a king', () => {
  const s = C.fromPosition({ w: ['f6'], b: ['e7', 'b6'], turn: 'w' });
  assert.deepEqual(moves(s), ['f6-d8-a5 xe7,b6 =K']);                 // b6 is two squares away: only a king can take it
  const a = C.apply(s, C.legalMoves(s)[0]);
  assert.equal(a.board[C.sqToIdx('a5')], 2);
  // a black man too
  const b = C.fromPosition({ b: ['c3'], w: ['d2', 'f2'], turn: 'b' });
  assert.ok(moves(b).includes('c3-e1-g3 xd2,f2 =K'));
  // a plain promotion by a quiet move
  const p = C.fromPosition({ w: ['a7'], b: ['h4'], turn: 'w' });
  assert.ok(C.legalMoves(p).some(m => m.promote && sq(m.to) === 'b8'));
});

test('v6 checkers 8: Turkish strike — captured pieces stay until the move ends, block, and are never jumped twice', () => {
  // king c1: x d2 → e3, x f4 → g5/h6; it may not come back over d2, and the board is cleaned only after the move
  const s = C.fromPosition({ wk: ['c1'], b: ['d2', 'f4', 'f6', 'd6'], turn: 'w' });
  C.legalMoves(s).forEach(m => assert.equal(new Set(m.caps).size, m.caps.length, 'no piece taken twice'));
  assert.deepEqual(moves(s), ['c1-e3-g5-e7-a3 xd2,f4,f6,d6', 'c1-e3-g5-e7-b4 xd2,f4,f6,d6', 'c1-e3-g5-e7-c5 xd2,f4,f6,d6']);
  // the loop ends next to d2's diagonal: d2 is still on the board during the move (blocks), and gone after it
  const after = C.apply(s, C.legalMoves(s)[0]);
  ['d2', 'f4', 'f6', 'd6'].forEach(x => assert.equal(after.board[C.sqToIdx(x)], 0, x + ' removed after the move'));
  assert.deepEqual(C.count(after), { w: 0, wk: 1, b: 0, bk: 0 });
});

test('v6 checkers 9: a side with no legal move loses', () => {
  const s = C.fromPosition({ w: ['a1'], b: ['b2', 'c3'], turn: 'w' });   // blocked and nothing to take
  assert.deepEqual(s.over, { winner: 'b', reason: 'no-moves' });
  const t = C.fromPosition({ w: ['c3'], b: ['d4'], turn: 'w' });
  const a = C.apply(t, C.legalMoves(t)[0]);
  assert.deepEqual(a.over, { winner: 'w', reason: 'no-moves' });
  assert.throws(() => C.apply(a, { from: 0, to: 9, path: [0, 9], caps: [] }));
});

test('v6 checkers 10: draw after 15 king-only moves by each side (30 plies) without a capture; a man move resets it', () => {
  // c1↔a3 against f8↔h6: the kings never share a line with room to capture. Repetition would end that shuttle first,
  // so the run is primed to 26 plies and the last 4 king moves are played for real.
  let s = C.fromPosition({ wk: ['c1'], bk: ['f8'], turn: 'w' });
  s.kingRun = C.KING_RUN_DRAW - 4;
  const seq = [['c1', 'a3'], ['f8', 'h6'], ['a3', 'c1'], ['h6', 'f8']];
  seq.forEach(([f, t], i) => {
    assert.equal(s.over, null, 'still playing before move ' + i);
    s = C.apply(s, C.legalMoves(s).find(m => sq(m.from) === f && sq(m.to) === t));
  });
  assert.equal(s.kingRun, C.KING_RUN_DRAW);
  assert.equal(C.KING_RUN_DRAW, 30, '15 moves by each side');
  assert.deepEqual(s.over, { winner: null, reason: 'kings15' });
  // the counter: +1 per king move, back to 0 on a man move or a capture
  let t = C.fromPosition({ wk: ['c1'], w: ['g1'], bk: ['f8'], turn: 'w' });
  const play = (f, to) => { t = C.apply(t, C.legalMoves(t).find(m => sq(m.from) === f && sq(m.to) === to)); };
  play('c1', 'a3'); assert.equal(t.kingRun, 1);
  play('f8', 'h6'); assert.equal(t.kingRun, 2);
  play('g1', 'f2'); assert.equal(t.kingRun, 0, 'a man moved');
});

test('v6 checkers 11: draw by threefold repetition of the same position with the same side to move', () => {
  let s = C.fromPosition({ wk: ['c1'], bk: ['f8'], turn: 'w' });
  const seq = [['c1', 'a3'], ['f8', 'h6'], ['a3', 'c1'], ['h6', 'f8'], ['c1', 'a3'], ['f8', 'h6'], ['a3', 'c1'], ['h6', 'f8']];
  for (const [f, t] of seq) {
    assert.equal(s.over, null);
    s = C.apply(s, C.legalMoves(s).find(m => sq(m.from) === f && sq(m.to) === t));
  }
  assert.deepEqual(s.over, { winner: null, reason: 'repetition' });
  assert.equal(s.ply, 8, 'the start position seen for the 3rd time after 8 plies');
});

test('v6 checkers 12: apply() is pure and rejects illegal moves', () => {
  const s = C.newGame({ seed: 5 }), snap = JSON.stringify(s);
  const a = C.apply(s, C.legalMoves(s)[0]);
  assert.equal(JSON.stringify(s), snap);
  assert.notEqual(a.board, s.board);
  assert.throws(() => C.apply(s, { from: C.sqToIdx('c3'), to: C.sqToIdx('c5'), path: [C.sqToIdx('c3'), C.sqToIdx('c5')], caps: [] }), /illegal/);
  const f = C.fromPosition({ w: ['c3', 'g3'], b: ['d4'], turn: 'w' });
  assert.throws(() => C.apply(f, find(C.fromPosition({ w: ['g3'], b: ['a7'] }), 'g3-h4')), /illegal/, 'a quiet move while a capture is due');
});

test('v6 checkers 13: the AI returns a legal move at every level, takes free material, and is deterministic per seed', () => {
  ['easy', 'normal', 'hard'].forEach(d => {
    let s = C.newGame({ seed: 42 });
    for (let k = 0; k < 16 && !s.over; k++) {
      const m = C.chooseMove(s, { difficulty: d, seed: 7 });
      assert.ok(C.legalMoves(s).some(x => C.sameMove(x, m)), d + ' legal at ply ' + s.ply);
      s = C.apply(s, m);
    }
  });
  const s = C.newGame({ seed: 9 });
  assert.ok(C.sameMove(C.chooseMove(s, { difficulty: 'normal', seed: 3 }), C.chooseMove(s, { difficulty: 'normal', seed: 3 })));
  // hard prefers the double capture of a king over a single man
  const t = C.fromPosition({ w: ['c3', 'h2'], b: ['d4', 'f6', 'g3'], bk: [], turn: 'w' });
  const m = C.chooseMove(t, { difficulty: 'hard', seed: 1 });
  assert.equal(m.caps.length, 2, 'hard takes two: ' + show(m));
  assert.equal(C.chooseMove(C.fromPosition({ w: ['a1'], b: ['b2', 'c3'] }), { difficulty: 'hard' }), null, 'no move → null');
  // a whole game finishes
  let g = C.newGame({ seed: 11 }), n = 0;
  while (!g.over && n < 300) { g = C.apply(g, C.chooseMove(g, { difficulty: n % 2 ? 'easy' : 'normal', seed: 2 })); n++; }
  assert.ok(g.over, 'game over after ' + n + ' plies');
});
