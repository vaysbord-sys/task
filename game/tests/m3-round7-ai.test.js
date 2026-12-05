/* V3 round 7 AI (owner: «ходы по шахматным правилам: дебют, миттельшпиль, эндшпиль — и чаще мат / цареубийство»): opening
 * principles and the book for every level, King-danger knobs, determinism */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { BC, E, mk, phase } = require('./m3-helpers.js');
const AI = BC.ai, T3 = AI._m3.TUNE3, openAdj3 = AI._m3.openAdj3;

function aiMatch(seed, level) {
  return E.newMatch({ tier: 'v4', mech: 'v3', seed, first: 'p1', mode: 'ai', ai: { p1: level, p2: level }, clock: { ms: 240000 } });
}

test('m3 round 7: the King-hunt / opening knobs', function () {
  ['kdW', 'kdCap', 'kAgg', 'kLate', 'mop', 'r7', 'outpost', 'chk', 'open', 'rookieOpen', 'rookieBook'].forEach(function (k) { assert.strictEqual(typeof T3[k], 'number', k); });
  assert.ok(T3.kAgg >= 1 && T3.kdW > 0 && T3.rookieBook >= 2);
});

test('m3 round 7: opening principles — develop and castle (+), early Queen / King walk / rim pawn / rook lift (−)', function () {
  const s = mk();
  const mv = function (from, to) { return openAdj3(s, { type: 'move', from, to }); };
  assert.ok(mv('g1', 'f3') > 0, 'knight development');
  assert.ok(mv('e2', 'e4') > 0, 'centre pawn');
  assert.ok(mv('h2', 'h4') < 0, 'rim pawn');
  assert.ok(mv('g1', 'h3') < mv('g1', 'f3'), 'knight on the rim is worse');
  s.board[BC.util.sqToIdx('e2', 8)] = null; s.board[BC.util.sqToIdx('f1', 8)] = null; s.board[BC.util.sqToIdx('g1', 8)] = null;
  assert.ok(mv('d1', 'g4') < 0, 'early Queen');
  assert.ok(mv('e1', 'e2') < 0, 'King walk');
  assert.ok(mv('e1', 'g1') > 0, 'castling');
  assert.ok(mv('h1', 'f1') < 0, 'rook lift before castling');
  phase(s, 'brawl');
  assert.strictEqual(mv('e1', 'e2'), 0, 'only in the chess minute');
});

test('m3 round 7: AI-vs-AI openings look human at every level (book first, no King walk, no rim pawns, no early Queen)', function () {
  ['rookie', 'veteran', 'warlord'].forEach(function (level) {
    [3, 17].forEach(function (seed) {
      let s = aiMatch(seed, level);
      for (let k = 0; k < 10 && !s.over; k++) {
        const pl = AI.plan(s, level, null, { deterministic: true }), a = pl.action;
        if (k < 2) assert.ok(pl.book, level + ' opens by the book');
        if (a.type === 'move') {
          const p = s.board[E._.I(s, a.from)], fc = a.from.charCodeAt(0) - 97, tc = a.to.charCodeAt(0) - 97;
          if (p.cls === 'K') assert.strictEqual(Math.abs(tc - fc), 2, level + ' King moves only to castle: ' + a.from + a.to);
          if (p.cls === 'P') assert.ok(fc !== 0 && fc !== 7, level + ' no rim pawn: ' + a.from + a.to);
          if (p.cls === 'Q') assert.ok(k >= 6, level + ' no Queen before move 4: ' + a.from + a.to);
        }
        s = E.apply(s, a).state;
      }
    });
  });
});

test('m3 round 7: the V3 decision stays deterministic in a fight position (same state, same action)', function () {
  let s = aiMatch(29, 'veteran');
  for (let k = 0; k < 24 && !s.over; k++) s = E.apply(s, AI.choose(s, 'veteran', null, { deterministic: true })).state;
  if (s.over) return;
  const a1 = AI.choose(s, 'warlord', null, { deterministic: true }), a2 = AI.choose(s, 'warlord', null, { deterministic: true });
  assert.deepStrictEqual(a1, a2);
});
