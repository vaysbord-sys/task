/* V3 "Brawl" — Rob, Recruit, reserves and drops, ranks / bounty / the rank-3 class promotion, the Queen cap
 * (docs/V3-mechanics.md §3, §4, §5, §14.5–14.8) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { E, CM, mk, at, phase, zone, idx, quietMove, undaze, K1, K2 } = require('./m3-helpers.js');
const WIN = [20, 1], LOSE = [1, 20];

function pass(s) { return E.apply(s, quietMove(s)).state; }        // the side to move makes a quiet move

test('m3 §14.5 (round 2): Theft — a neighbour or any piece it could strike, the thief stays, gold 2 + value + rank, once per victim, illegal before the Brawl', function () {
  let s = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'R', wins: 2 }, { sq: 'f5', cls: 'B' }, { sq: 'f7', cls: 'B' }] });
  assert.strictEqual(E.m3.canRob(s, 'd4', 'e5').why, 'locked');
  assert.throws(function () { E.apply(s, { type: 'rob', from: 'd4', to: 'e5', faces: WIN }); }, /locked/);
  assert.ok(!E.legalActions(s).some(function (a) { return a.type === 'rob'; }));
  phase(s, 'brawl');
  assert.strictEqual(E.m3.canRob(s, 'd4', 'e5').ok, true);
  assert.strictEqual(E.m3.canRob(s, 'd4', 'f5').ok, true, 'owner round 2: a knight may rob the pieces it could strike (its jump squares) too');
  assert.strictEqual(E.m3.canRob(s, 'd4', 'f7').why, 'range', 'not a neighbour, not a target');
  assert.strictEqual(E.m3.robOdds(s, 'd4', 'e5').gold, 2 + 5 + 2);
  assert.strictEqual(E.m3.robOdds(s, 'd4', 'e5').p, 345 / 400);
  const r = E.apply(s, { type: 'rob', from: 'd4', to: 'e5', faces: WIN });
  s = r.state;
  assert.strictEqual(at(s, 'd4').cls, 'N', 'the robber does not move'); assert.strictEqual(at(s, 'e5').side, 'p2');
  assert.strictEqual(at(s, 'e5').hp, 2, 'a rob deals no damage');
  assert.strictEqual(s.players.p1.m3.gold, 9); assert.strictEqual(at(s, 'e5').m3.robbed, true);
  assert.strictEqual(at(s, 'd4').m3.wins, 0, 'a rob is not a win');
  assert.ok(r.events.some(function (e) { return e.t === 'm3rob' && e.ok && e.gold === 9; }));
  assert.strictEqual(s.turn, 'p2', 'a rob is the whole turn');
  s = pass(s);
  if (at(s, 'e5') && at(s, 'e5').side === 'p2') assert.strictEqual(E.m3.canRob(s, 'd4', 'e5').why, 'robbed', 'once per victim');
  // a failed rob: no gold, the victim stays robbable; ≤ −15 the robber takes 1
  let f = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'B' }] }), 'brawl');
  const rf = E.apply(f, { type: 'rob', from: 'd4', to: 'e5', faces: LOSE });
  assert.strictEqual(rf.state.players.p1.m3.gold, 0); assert.strictEqual(at(rf.state, 'e5').m3.robbed, false);
  assert.strictEqual(at(rf.state, 'd4').hp, 1, 'backfire: the robber takes 1');
});

test('m3 §14.5: Rob — the King pays 8; gold is capped at 24 (the excess is lost); a King cannot rob', function () {
  let s = phase(mk({ p1: [{ sq: 'f6', cls: 'K' }, { sq: 'g7', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'R' }] }), 'brawl');
  assert.strictEqual(E.m3.robOdds(s, 'g7', 'h8').gold, 8);
  assert.strictEqual(E.m3.canRob(s, 'f6', 'e5').why, 'king');
  s.players.p1.m3.gold = 20;
  const r = E.apply(s, { type: 'rob', from: 'g7', to: 'h8', faces: WIN });
  assert.strictEqual(r.state.players.p1.m3.gold, CM.GOLD.cap);
  assert.strictEqual(CM.GOLD.cap, 24);
  const g = r.events.find(function (e) { return e.t === 'm3gold' && e.reason === 'rob'; });
  assert.deepStrictEqual({ delta: g.delta, lost: g.lost }, { delta: 4, lost: 4 });
});

test('m3 §14.6 (round 2): Recruit — locked before 1:30, never the King, need table 4/7/7/9/12, odds 136/91/91/66/36', function () {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [{ sq: 'c5', cls: 'K' }, { sq: 'e5', cls: 'P' }, { sq: 'e4', cls: 'R' }] }), 'brawl');
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'e5').why, 'locked');
  phase(s, 'recruit');
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'e5').ok, true);
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'c5').why, 'targetKing');
  assert.strictEqual(E.m3.recruitOdds(s, 'd4', 'e5').need, 4); assert.strictEqual(E.m3.recruitOdds(s, 'd4', 'e5').counts.ok, 136);
  assert.strictEqual(E.m3.recruitOdds(s, 'd4', 'e4').need, 9); assert.strictEqual(E.m3.recruitOdds(s, 'd4', 'e4').counts.ok, 66);
  // wounded −3, robbed −2, royal promise −2, +1 per rank
  const w = phase(mk({ p1: [{ sq: 'c3', cls: 'K' }, { sq: 'd4', cls: 'N', wins: 3, promoted3: true }], p2: [K2, { sq: 'e5', cls: 'P', hp: 1, robbed: true, wins: 1 }] }), 'recruit');
  const o = E.m3.recruitOdds(w, 'd4', 'e5');
  assert.strictEqual(o.need, 4 + 1 - 3 - 2 - 2);
  assert.deepStrictEqual(o.needLines.map(function (l) { return l.kind; }), ['base', 'rank', 'wounded', 'robbed', 'king']);
  const combo = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N', wins: 3, promoted3: true }], p2: [K2, { sq: 'e5', cls: 'P', hp: 1, robbed: true }] }), 'recruit');
  assert.strictEqual(E.m3.recruitOdds(combo, 'd4', 'e5').p, 280 / 400, 'the §3.2 combo line (need −1, +3 rank)');
});

test('m3 §14.6: Recruit success keeps HP, rank and name, flips the pawn direction, +1 win to the recruiter', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P', hp: 1, wins: 2, name: 'Ashoka' }] }), 'recruit');
  const r = E.apply(s, { type: 'recruit', from: 'd4', to: 'e5', faces: WIN });
  s = r.state;
  const p = at(s, 'e5');
  assert.strictEqual(p.side, 'p1'); assert.strictEqual(p.hp, 1); assert.strictEqual(p.m3.rank, 2); assert.strictEqual(p.name, 'Ashoka');
  assert.strictEqual(p.id, 'p2-e5', 'the same piece');
  assert.strictEqual(at(s, 'd4').m3.wins, 1); assert.strictEqual(s.players.p1.m3.recruits, 1);
  assert.ok(r.events.some(function (e) { return e.t === 'turncoat' && e.m3 && e.side === 'p1'; }));
  s = pass(s);
  const mv = E.legalActions(s).filter(function (a) { return a.from === 'e5' && a.type === 'move'; }).map(function (a) { return a.to; });
  assert.deepStrictEqual(mv, ['e6'], 'it now marches up the board (no double step)');
});

test('m3 §14.6: Recruit limits — 2 per side, the Queen cap, no second try after a failure (≤ −12 hurts the recruiter)', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }, { sq: 'b1', cls: 'Q' }, { sq: 'c1', cls: 'Q' }], p2: [K2, { sq: 'e5', cls: 'Q' }, { sq: 'c5', cls: 'P' }] }), 'recruit');
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'e5').why, 'queenCap');
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'c5').ok, true);
  s.players.p1.m3.recruits = 2;
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'c5').why, 'max');
  s.players.p1.m3.recruits = 0;
  const r = E.apply(s, { type: 'recruit', from: 'd4', to: 'c5', faces: LOSE });
  s = r.state;
  assert.strictEqual(at(s, 'c5').side, 'p2'); assert.strictEqual(at(s, 'd4').hp, 1);
  assert.ok(r.events.some(function (e) { return e.t === 'm3recruit' && e.band === 'backfire'; }));
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.strictEqual(E.m3.canRecruit(s, 'd4', 'c5').why, 'tried');
  // a plain failure (not ≤ −15) costs nothing
  const f = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'c5', cls: 'P' }] }), 'recruit');
  const rf = E.apply(f, { type: 'recruit', from: 'd4', to: 'c5', faces: [5, 10] });
  assert.strictEqual(at(rf.state, 'd4').hp, 2);
});

test('m3 §14.7 (round 2): reserves — prices 5/10/10/15, 3 slots, rank 0 at full HP, the drop ends the turn', function () {
  let s = mk({ p1: [K1, { sq: 'h2', cls: 'P' }], p2: [K2, { sq: 'a7', cls: 'P' }] });
  s.players.p1.m3.gold = 20;
  assert.strictEqual(E.m3.canDrop(s, 'N', 'd3').why, 'locked');
  phase(s, 'brawl');
  assert.deepStrictEqual(E.m3.reserves(s, 'p1').options.map(function (o) { return o.cls + o.price; }), ['P5', 'N10', 'B10', 'R15']);
  assert.strictEqual(s.players.p1.m3.slots, 3);
  s.players.p1.m3.gold = 36;
  assert.strictEqual(E.m3.canDrop(s, 'Q', 'd3').why, 'cls');
  let r = E.apply(s, { type: 'drop', cls: 'R', to: 'd3' });
  s = r.state;
  const p = at(s, 'd3');
  assert.deepStrictEqual({ cls: p.cls, side: p.side, hp: p.hp, rank: p.m3.rank, reserve: p.m3.reserve, id: p.id }, { cls: 'R', side: 'p1', hp: 2, rank: 0, reserve: true, id: 'p1-r1' });
  assert.strictEqual(s.players.p1.m3.gold, 21); assert.strictEqual(s.players.p1.m3.slots, 2);
  assert.strictEqual(s.turn, 'p2', 'it cannot act on its landing turn: the drop is the whole turn');
  assert.ok(r.events.some(function (e) { return e.t === 'm3drop' && e.cls === 'R' && e.to === 'd3'; }));
  s = pass(s);
  assert.strictEqual(E.m3.canDrop(s, 'B', 'e3').ok, true);
  assert.strictEqual(E.m3.canDrop(s, 'N', 'e3').ok, true);
  s = E.apply(s, { type: 'drop', cls: 'N', to: 'e3' }).state;
  s = pass(s);
  assert.strictEqual(E.m3.canDrop(s, 'R', 'f3').why, 'gold');
  s = E.apply(s, { type: 'drop', cls: 'P', to: 'f3' }).state;
  s = pass(s);
  assert.strictEqual(s.players.p1.m3.slots, 0);
  assert.strictEqual(E.m3.canDrop(s, 'P', 'g3').why, 'slots', 'slots do not refill');
  assert.strictEqual(E.m3.reserves(s, 'p1').options.some(function (o) { return o.affordable; }), false);
});

test('m3 §14.7: the drop zone — own half, empty, no active or telegraphed event tile, not next to the enemy King, no pawn on rank 1/8', function () {
  const s = phase(mk({ p1: [K1, { sq: 'b2', cls: 'N' }], p2: [{ sq: 'f5', cls: 'K' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  s.players.p1.m3.gold = 20;
  assert.strictEqual(E.m3.canDrop(s, 'N', 'c5').why, 'half');
  assert.strictEqual(E.m3.canDrop(s, 'N', 'b2').why, 'occupied');
  assert.strictEqual(E.m3.canDrop(s, 'N', 'f4').why, 'king');
  assert.strictEqual(E.m3.canDrop(s, 'N', 'e4').why, 'king');
  assert.strictEqual(E.m3.canDrop(s, 'N', 'd4').ok, true);
  assert.strictEqual(E.m3.canDrop(s, 'P', 'c1').why, 'pawnRank');
  assert.strictEqual(E.m3.canDrop(s, 'N', 'c1').ok, true);
  zone(s, 'storm', ['c2', 'c3', 'd2', 'd3']);
  assert.strictEqual(E.m3.canDrop(s, 'N', 'c3').why, 'event');
  s.m3.pending = { kind: 'storm', tiles: [idx('g3')], slot: 1, landsAt: 99 };
  E._.m3Cells(s);
  assert.strictEqual(E.m3.canDrop(s, 'N', 'g3').why, 'event', 'telegraphed tiles count');
  const sq = E.m3.dropSquares(s, 'P');
  assert.ok(sq.every(function (x) { return +x[1] >= 2 && +x[1] <= 4; }));
  assert.ok(sq.indexOf('d4') >= 0 && sq.indexOf('e4') < 0 && sq.indexOf('c3') < 0 && sq.indexOf('g3') < 0);
});

test('m3 §14.7: while in check only check-blocking drops are legal', function () {
  const s = phase(mk({ p1: [K1, { sq: 'h1', cls: 'P' }], p2: [K2, { sq: 'a7', cls: 'R' }] }), 'brawl');
  s.players.p1.m3.gold = 20;
  assert.strictEqual(E.m3.inCheck(s, 'p1'), true);
  assert.strictEqual(E.m3.canDrop(s, 'N', 'a3').ok, true);
  assert.strictEqual(E.m3.canDrop(s, 'N', 'c3').why, 'check');
  assert.deepStrictEqual(E.m3.dropSquares(s, 'N').sort(), ['a2', 'a3', 'a4']);
});

test('m3 §14.8: wins → rank, A +1 per rank like V2 (round 3: +4 / +5 too), rank 5 +1 D', function () {
  function mods(wAtt, wDef) {
    const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: wAtt, promoted3: true }], p2: [K2, { sq: 'd6', cls: 'R', wins: wDef, promoted3: true }] }), 'brawl');
    const c = E._.combatCtx3(s, idx('d4'), idx('d6'), {});
    return [c.atkMod, c.defMod];
  }
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map(function (w) { return mods(w, 0)[0]; }), [0, 1, 2, 3, 4, 5]);
  assert.deepStrictEqual([0, 3, 4, 5].map(function (w) { return mods(0, w)[1]; }), [0, 0, 0, 1]);
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 9 }], p2: [K2] });
  assert.strictEqual(at(s, 'd4').m3.rank, 5, 'rank is capped at 5');
});

test('m3 §14.8: rank 4 = Legend (max HP 3, heals 1); rank 5 = a historic name (+1 D); kills by the defender count', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 3, promoted3: true, hp: 1 }], p2: [K2, { sq: 'd6', cls: 'N' }, { sq: 'b8', cls: 'B' }] }), 'brawl');
  let r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: WIN });
  s = r.state;
  let p = at(s, 'd6');
  assert.deepStrictEqual({ rank: p.m3.rank, hp: p.hp, max: p.maxHp }, { rank: 4, hp: 2, max: 3 });
  assert.ok(r.events.some(function (e) { return e.t === 'm3legend'; }));
  assert.ok(!s.m3.promo, 'no second offer above rank 3');
  // rank 5: the next win (here: the defender wins on a backfire) gives the historic name
  r = E.apply(s, { type: 'attack', from: 'b8', to: 'd6', faces: LOSE });
  s = r.state;
  assert.strictEqual(at(s, 'b8').hp, 1, 'the attacker took the backfire');
  assert.strictEqual(at(s, 'd6').m3.rank, 4, 'surviving a backfire is not a win');
  // a second backfire kills the bishop → the defender gets the win
  s = undaze(E.apply(s, { type: 'move', from: 'a1', to: 'a2' }).state);   // round 4: the wounded bishop would sit out a turn
  r = E.apply(s, { type: 'attack', from: 'b8', to: 'd6', faces: LOSE });
  s = r.state;
  p = at(s, 'd6');
  assert.ok(!at(s, 'b8'));
  assert.strictEqual(p.m3.rank, 5);
  assert.strictEqual(typeof p.m3.hist, 'number');
  const h = r.events.find(function (e) { return e.t === 'm3hist'; });
  assert.ok(h && h.army === 'tokugawa' && h.idx === p.m3.hist);
  assert.strictEqual(s.m3.hist.tokugawa, 1);
});

test('m3 §14.8: the rank-3 promotion — pawn → B/N/R; heals to full; the only legal action; once per piece', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P', wins: 2, hp: 1 }], p2: [K2, { sq: 'e5', cls: 'N' }] }), 'brawl');
  let r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', faces: WIN });
  s = r.state;
  assert.deepStrictEqual(s.m3.promo, { side: 'p1', id: 'p1-d4', options: ['B', 'N', 'R'], free: false });
  assert.strictEqual(s.turn, 'p1', 'the turn waits for the choice');
  assert.deepStrictEqual(E.legalActions(s).map(function (a) { return a.type + ':' + a.cls; }), ['promo3:B', 'promo3:N', 'promo3:R']);
  assert.throws(function () { E.apply(s, { type: 'move', from: 'a1', to: 'a2' }); });
  r = E.apply(s, { type: 'promo3', id: 'p1-d4', cls: 'N' });
  s = r.state;
  const p = at(s, 'e5');
  assert.deepStrictEqual({ cls: p.cls, hp: p.hp, max: p.maxHp, promoted: p.m3.promoted, rank: p.m3.rank }, { cls: 'N', hp: 2, max: 2, promoted: true, rank: 3 });
  assert.strictEqual(s.turn, 'p2');
  assert.ok(r.events.some(function (e) { return e.t === 'm3promo' && e.from === 'P' && e.cls === 'N'; }));
  // B/N/R → Queen or stay (null): offered later, at QUEEN_RANK (4), not at rank 3
  assert.strictEqual(CM.QUEEN_RANK, 4);
  let q3 = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 2 }], p2: [K2, { sq: 'd6', cls: 'N' }] }), 'brawl');
  q3 = E.apply(q3, { type: 'attack', from: 'd4', to: 'd6', faces: WIN }).state;
  assert.strictEqual(at(q3, 'd6').m3.rank, 3); assert.strictEqual(q3.m3.promo, null, 'no Queen at rank 3'); assert.strictEqual(q3.turn, 'p2');
  let q = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 3 }], p2: [K2, { sq: 'd6', cls: 'N' }] }), 'brawl');
  q = E.apply(q, { type: 'attack', from: 'd4', to: 'd6', faces: WIN }).state;
  assert.deepStrictEqual(q.m3.promo.options, ['Q', null]);
  q = E.apply(q, { type: 'promo3', cls: null }).state;
  assert.strictEqual(at(q, 'd6').cls, 'R'); assert.strictEqual(at(q, 'd6').m3.promoted, true);
  // once per piece: a piece already promoted is not offered again
  let o = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 3, promoted3: true }], p2: [K2, { sq: 'd6', cls: 'N' }] }), 'brawl');
  o = E.apply(o, { type: 'attack', from: 'd4', to: 'd6', faces: WIN }).state;
  assert.strictEqual(o.m3.promo, null); assert.strictEqual(o.turn, 'p2');
});

test('m3 §5: a piece of the side not to move that reaches rank 3 is offered the promotion free at its next turn', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'B' }, { sq: 'h2', cls: 'P' }], p2: [K2, { sq: 'e5', cls: 'P', wins: 2 }] }), 'brawl');
  let r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', faces: LOSE });
  s = undaze(E.apply(r.state, { type: 'move', from: 'h8', to: 'h7' }).state);   // round 4: skip the daze of the wounded bishop
  r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', faces: LOSE });  // the second backfire kills the bishop
  s = r.state;
  assert.ok(!at(s, 'd4')); assert.strictEqual(at(s, 'e5').m3.rank, 3);
  assert.strictEqual(s.turn, 'p2');
  assert.ok(s.m3.promo && s.m3.promo.free && s.m3.promo.side === 'p2');
  s = E.apply(s, { type: 'promo3', cls: 'R' }).state;
  assert.strictEqual(at(s, 'e5').cls, 'R'); assert.strictEqual(s.turn, 'p2', 'a free choice does not cost the turn');
});

test('m3 §14.8: the Queen cap (2) — no Queen at rank 4, a last-rank pawn becomes a Rook', function () {
  let s = phase(mk({ p1: [K1, { sq: 'b1', cls: 'Q' }, { sq: 'c1', cls: 'Q' }, { sq: 'd4', cls: 'R', wins: 3 }, { sq: 'g7', cls: 'P' }], p2: [{ sq: 'a8', cls: 'K' }, { sq: 'd6', cls: 'N' }] }), 'brawl');
  const mv = E.legalActions(s).find(function (a) { return a.from === 'g7' && a.to === 'g8'; });
  assert.strictEqual(mv.promo, 'R');
  const a = E.apply(s, mv).state;
  assert.strictEqual(at(a, 'g8').cls, 'R');
  const b = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: WIN }).state;
  assert.strictEqual(b.m3.promo, null, 'B/N/R → Queen is not offered at the cap');
  const one = phase(mk({ p1: [K1, { sq: 'b1', cls: 'Q' }, { sq: 'g7', cls: 'P' }], p2: [{ sq: 'a8', cls: 'K' }] }), 'brawl');
  assert.strictEqual(at(E.apply(one, { type: 'move', from: 'g7', to: 'g8' }).state, 'g8').cls, 'Q');
});

test('m3 §14.8 (round 2): kill bounty — score = the victim\'s rank (a rank-5 pawn is worth 6); the coins come from the loot (1 + value/2 + rank)', function () {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd6', cls: 'P', wins: 5 }] }), 'brawl');
  const sc0 = E.m3.score(s);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: WIN });
  const sc1 = E.m3.score(r.state);
  assert.strictEqual(r.state.players.p1.m3.gold, 1 + 0 + 5, 'the loot: 1 + ⌊1/2⌋ + rank 5'); assert.strictEqual(r.state.players.p1.m3.bounty, 5);
  assert.ok(r.events.some(function (e) { return e.t === 'm3loot' && e.gold === 6 && !e.theft && e.by === 'p1-d4'; }));
  assert.strictEqual((sc1.p1.total - sc1.p2.total) - (sc0.p1.total - sc0.p2.total), 6);
});
