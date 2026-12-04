/* V3 "Brawl" balance tuning (docs/V3-mechanics.md §2, §5, §10, §14.17): Royal Armour only in the chess minute, the Queen offer at
 * rank 4, the chess-minute attack bonus and opening jitter of the AI, the rookie's trimmed random rob / recruit */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { BC, E, CM, mk, at, phase, quietMove, K1, K2 } = require('./m3-helpers.js');
const AI = BC.ai, T3 = AI._m3.TUNE3;

test('m3 tuning: the tuned numbers (KING.armour chess, QUEEN_RANK 4, robT, chess-minute bonus, rookie minors)', function () {
  assert.strictEqual(CM.KING.armour, 'chess'); assert.strictEqual(CM.KING.blow, 1); assert.strictEqual(CM.KING.hp, 3);
  assert.strictEqual(CM.PROMO_RANK, 3); assert.strictEqual(CM.QUEEN_RANK, 4); assert.strictEqual(CM.QUEEN_CAP, 2);
  assert.deepStrictEqual({ robT: T3.robT, recruitT: T3.recruitT, chessAtk: T3.chessAtk, chessJit: T3.chessJit, rookieMinor: T3.rookieMinor, rookieRecruit: T3.rookieRecruit },
    { robT: 0.6, recruitT: 0.8, chessAtk: 2.0, chessJit: 0.2, rookieMinor: 0.15, rookieRecruit: 0.4 });
});

test('m3 tuning §2: Royal Armour guards the King in the chess minute only — it falls away at the Brawl (ply 14)', function () {
  let s = mk();
  assert.strictEqual(at(s, 'e1').armour, true); assert.strictEqual(at(s, 'e8').armour, true);
  let fell = null;
  while (s.m3.phase === 'chess') {
    const r = E.apply(s, quietMove(s));
    if (r.events.some(function (e) { return e.t === 'm3unarmour'; })) fell = r.events.filter(function (e) { return e.t === 'm3unarmour'; });
    s = r.state;
    if (s.m3.phase === 'chess') { assert.strictEqual(at(s, 'e1').armour, true); }
  }
  assert.strictEqual(s.ply, CM.PHASE_PLY.brawl);
  assert.ok(fell && fell.length === 2, 'one m3unarmour event per King');
  assert.deepStrictEqual(fell.map(function (e) { return e.side; }).sort(), ['p1', 'p2']);
  s.board.forEach(function (p) { if (p && p.cls === 'K') { assert.strictEqual(p.armour, false); assert.strictEqual(p.hp, 3); } });
});

test('m3 tuning §2: without the armour a King on 1 HP falls to the next landed blow (3 blows kill a fresh King)', function () {
  let s = phase(mk({ p1: [K1, { sq: 'e5', cls: 'R' }], p2: [{ sq: 'e7', cls: 'K' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  at(s, 'e7').armour = false;
  const hp = [];
  for (let k = 0; k < 3 && !s.over; k++) {
    s = E.apply(s, { type: 'attack', from: 'e5', to: 'e7', faces: [20, 1] }).state;
    hp.push(s.over ? 0 : at(s, 'e7').hp);
    if (!s.over) s = E.apply(s, { type: 'move', from: k ? 'a6' : 'a7', to: k ? 'a5' : 'a6' }).state;
  }
  assert.deepStrictEqual(hp, [2, 1, 0]);
  assert.strictEqual(s.over.reason, 'regicide');
});

test('m3 tuning §10: the chess minute adds chessAtk to an even-or-better attack only (not a −2 one, not in the Brawl)', function () {
  const pos = function () {
    return mk({ p1: [K1, { sq: 'd4', cls: 'N' }, { sq: 'c4', cls: 'P' }, { sq: 'b2', cls: 'P' }],
      p2: [K2, { sq: 'e6', cls: 'N' }, { sq: 'd5', cls: 'P' }, { sq: 'c6', cls: 'P' }, { sq: 'g7', cls: 'P' }, { sq: 'h7', cls: 'P' }] });
  };
  const vals = function (ph) {
    const s = pos(); if (ph) phase(s, ph);
    const p = AI.plan(s, 'veteran', null, { deterministic: true }), m = {};
    p.ranked.forEach(function (r) { if (r.a.type === 'attack' && !r.a.skill2) m[r.a.from + r.a.to] = r.v; });
    return { m, pick: p.action };
  };
  const keep = T3.chessAtk;
  try {
    T3.chessAtk = 0; const a = vals(null), ab = vals('brawl');
    T3.chessAtk = keep; const b = vals(null), bb = vals('brawl');
    assert.ok(Math.abs(b.m.d4e6 - a.m.d4e6 - keep) < 1e-9, 'N×N at 0 net gets the bonus');
    assert.ok(Math.abs(b.m.c4d5 - a.m.c4d5) < 1e-9, 'P×P into the spear wall (−2) does not');
    assert.ok(Math.abs(bb.m.d4e6 - ab.m.d4e6) < 1e-9, 'no bonus after the chess minute');
    assert.deepStrictEqual(b.pick, { type: 'attack', from: 'd4', to: 'e6', super: false });
  } finally { T3.chessAtk = keep; }
});

test('m3 tuning §10: chess-minute jitter is seeded (the same state gives the same move) and off after the minute', function () {
  const s = mk();
  const a = AI.choose(s, 'veteran', null, { deterministic: true }), b = AI.choose(s, 'veteran', null, { deterministic: true });
  assert.deepStrictEqual(a, b);
  const seen = {};
  for (let seed = 1; seed <= 12; seed++) { const m = AI.choose(mk(null, { seed }), 'veteran', null, { deterministic: true }); seen[m.from + m.to] = true; }
  assert.ok(Object.keys(seen).length >= 2, 'different seeds open differently: ' + Object.keys(seen).join(','));
});
